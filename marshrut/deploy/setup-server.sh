#!/usr/bin/env bash
# Первичная настройка VPS под Хорду. Ubuntu 22.04 или 24.04, запускать от root:
#   ssh root@АДРЕС 'bash -s' < marshrut/deploy/setup-server.sh
# Повторный запуск безопасен: готовое не переделывается, пароль базы не меняется.
set -euo pipefail

NODE_MAJOR=22
APP_DIR=/opt/horda
WEB_DIR=/var/www/horda
ENV_FILE=/etc/horda/env

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq nginx postgresql curl rsync xz-utils ca-certificates certbot python3-certbot-nginx >/dev/null

# Подкачка: сборке Next нужно около 2 ГБ памяти
if [ "$(free -m | awk '/^Mem:/{print $2}')" -lt 3000 ] && ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Node с nodejs.org, с проверкой контрольной суммы
if ! command -v node >/dev/null || [ "$(node -v | cut -d. -f1)" != "v${NODE_MAJOR}" ]; then
  case "$(uname -m)" in x86_64) ARCH=x64 ;; aarch64) ARCH=arm64 ;; *) echo "Неизвестная архитектура"; exit 1 ;; esac
  BASE="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
  TMP=$(mktemp -d)
  curl -fsSL "$BASE/SHASUMS256.txt" -o "$TMP/sums"
  FILE=$(grep -oE "node-v[0-9.]+-linux-${ARCH}\.tar\.xz" "$TMP/sums" | head -1)
  curl -fsSL "$BASE/$FILE" -o "$TMP/$FILE"
  (cd "$TMP" && grep " $FILE\$" sums | sha256sum -c - >/dev/null)
  tar -xJf "$TMP/$FILE" -C /usr/local --strip-components=1
  rm -rf "$TMP"
fi

id horda >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin horda
mkdir -p "$APP_DIR/marshrut" "$WEB_DIR" /etc/horda /var/lib/horda
chown -R horda:horda "$APP_DIR" /var/lib/horda

# База и файл окружения: пароль создаётся здесь и никуда не выводится
if [ ! -f "$ENV_FILE" ]; then
  DB_PASS=$(openssl rand -hex 24)
  sudo -u postgres psql -qc "CREATE USER horda WITH PASSWORD '${DB_PASS}'" 2>/dev/null || sudo -u postgres psql -qc "ALTER USER horda WITH PASSWORD '${DB_PASS}'"
  sudo -u postgres psql -qc "CREATE DATABASE horda OWNER horda" 2>/dev/null || true
  cat > "$ENV_FILE" <<EOF
DATABASE_URL=postgres://horda:${DB_PASS}@127.0.0.1:5432/horda
DATABASE_PATH=/var/lib/horda/store.json
LLM_PROVIDERS=mock
ADMIN_TOKEN=$(openssl rand -hex 24)
EOF
  chown root:horda "$ENV_FILE" && chmod 640 "$ENV_FILE"
fi

cat > /etc/systemd/system/horda.service <<'EOF'
[Unit]
Description=Horda: сервер версии 12 (Next.js)
After=network.target postgresql.service

[Service]
User=horda
WorkingDirectory=/opt/horda/marshrut
EnvironmentFile=/etc/horda/env
Environment=NODE_ENV=production
Environment=PATH=/usr/local/bin:/usr/bin:/bin
ExecStart=/opt/horda/marshrut/node_modules/.bin/next start -H 127.0.0.1 -p 3000
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/nginx/sites-available/horda <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    root /var/www/horda;
    client_max_body_size 1m;

    gzip on;
    gzip_min_length 1024;
    gzip_types application/json text/css application/javascript image/svg+xml;

    # Наружу отдаём только маршруты версии 12
    location /api/v12/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }

    location / {
        add_header Cache-Control "no-cache";
        try_files $uri /index.html;
    }
}
EOF
ln -sf /etc/nginx/sites-available/horda /etc/nginx/sites-enabled/horda
rm -f /etc/nginx/sites-enabled/default
nginx -t -q && systemctl reload nginx
systemctl daemon-reload
systemctl enable -q horda

echo "Готово: node $(node -v), $(psql --version | cut -d' ' -f1-3), nginx настроен. Дальше deploy.sh."
