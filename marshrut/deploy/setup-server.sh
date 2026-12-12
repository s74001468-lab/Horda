#!/usr/bin/env bash
# Первичная настройка VPS под Хорду. Ubuntu 22.04 или 24.04, запускать от root:
#   ssh root@АДРЕС 'bash -s' -- [ДОМЕН] < marshrut/deploy/setup-server.sh
# Домен необязателен: без него nginx отвечает на любой адрес (server_name _).
# Повторный запуск: пароль базы и /etc/horda/env не меняются, блок nginx не перезаписывается
# (туда certbot допишет 443). Файл службы systemd пишется заново при каждом запуске, поэтому
# NODE_EXTRA_CA_CERTS и ключи модели задаются в /etc/horda/env, а не в horda.service.
set -euo pipefail

DOMAIN=${1:-}
if [ -n "$DOMAIN" ] && ! printf '%s' "$DOMAIN" | grep -Eq '^[A-Za-z0-9.-]+$'; then
  echo "Странный домен: $DOMAIN"; exit 1
fi

NODE_MAJOR=22
APP_DIR=/opt/horda
WEB_DIR=/var/www/horda
ENV_FILE=/etc/horda/env

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq nginx postgresql curl rsync xz-utils ca-certificates certbot python3-certbot-nginx sudo openssl >/dev/null

# Подкачка: сборке Next нужно около 2 ГБ памяти
if [ "$(free -m | awk '/^Mem:/{print $2}')" -lt 3000 ] && ! swapon --show | grep -q /swapfile; then
  if fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile; then
    grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  else
    echo "Подкачку включить не удалось, работаю без подкачки"
    rm -f /swapfile
  fi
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
  cd /tmp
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

# Ограничение частоты для API: зона в http-контексте (conf.d подключается оттуда)
cat > /etc/nginx/conf.d/horda-limits.conf <<'EOF'
limit_req_zone $binary_remote_addr zone=hordaapi:1m rate=10r/s;
EOF

# Блок сайта пишется только один раз: при повторном запуске не стираем то, что дописал certbot
if [ ! -f /etc/nginx/sites-available/horda ]; then
cat > /etc/nginx/sites-available/horda <<EOF
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name ${DOMAIN:-_};

    root /var/www/horda;
    client_max_body_size 1m;

    gzip on;
    gzip_min_length 1024;
    gzip_types application/json text/css application/javascript image/svg+xml;

    # Наружу отдаём только маршруты версии 12
    location /api/v12/ {
        limit_req zone=hordaapi burst=40 nodelay;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 30s;
    }

    location / {
        add_header Cache-Control "no-cache";
        try_files \$uri /index.html;
    }
}
EOF
fi
ln -sf /etc/nginx/sites-available/horda /etc/nginx/sites-enabled/horda
rm -f /etc/nginx/sites-enabled/default
nginx -t -q && systemctl reload nginx
systemctl daemon-reload
systemctl enable -q horda

echo "Готово: node $(node -v), $(psql --version | cut -d' ' -f1-3), nginx настроен. Дальше deploy.sh."
