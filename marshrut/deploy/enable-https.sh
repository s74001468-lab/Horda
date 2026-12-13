#!/usr/bin/env bash
# HTTPS для Хорды через Let's Encrypt. Запускать на сервере от root после setup-server.sh:
#   ssh root@АДРЕС 'bash -s' -- ДОМЕН [ЕЩЁ_ИМЯ ...] < marshrut/deploy/enable-https.sh
#   пример: ... -- horda.tech www.horda.tech
# Первое имя главное: на него смотрит SITE_URL. Остальные (www) попадают в тот же сертификат, если уже указывают на сервер.
# Внимание: скрипт принимает условия Let's Encrypt (--agree-tos) от имени владельца сервера.
# Запускать только после согласия владельца на эти условия.
# Повторный запуск безопасен: имена и сертификат обновляются, вход по адресу сервера остаётся.
set -euo pipefail

[ $# -ge 1 ] || { echo "Укажи домен: example.ru [www.example.ru]"; exit 1; }
for name in "$@"; do
  printf '%s' "$name" | grep -Eq '^[A-Za-z0-9.-]+$' || { echo "Странный домен: $name"; exit 1; }
done
MAIN=$1
SITE=/etc/nginx/sites-available/horda
IP_SITE=/etc/nginx/sites-available/horda-ip
ENV_FILE=/etc/horda/env
[ -f "$SITE" ] && [ -f "$ENV_FILE" ] || { echo "Сначала setup-server.sh"; exit 1; }

# 1. Имя уже должно указывать на этот сервер, иначе certbot не получит сертификат.
#    Спрашиваем серверы зоны напрямую: кэш чужих серверов имён может помнить старый адрес до суток
zone_ns() {
  local zone=$1 ns=""
  while [ -z "$ns" ] && printf '%s' "$zone" | grep -q '\.'; do
    ns=$(dig +short NS "$zone" 2>/dev/null | head -1 || true)
    [ -n "$ns" ] || zone=${zone#*.}
  done
  printf '%s' "$ns"
}
points_here() {
  local name=$1 ns ips ip my
  ns=$(zone_ns "$name")
  if [ -n "$ns" ]; then ips=$(dig +short @"$ns" "$name" A 2>/dev/null || true); else ips=$(getent ahostsv4 "$name" | awk '{print $1}' | sort -u || true); fi
  for ip in $ips; do
    for my in $(hostname -I); do [ "$ip" = "$my" ] && return 0; done
  done
  echo "  $name указывает на: ${ips:-никуда}, а у сервера адреса: $(hostname -I)"
  return 1
}
if ! points_here "$MAIN"; then
  echo "Поставь A-запись $MAIN на адрес сервера и запусти снова. Ничего не изменено."
  exit 1
fi
NAMES=("$MAIN")
for name in "${@:2}"; do
  if points_here "$name"; then NAMES+=("$name"); else echo "  $name пропущен: в сертификат не попадёт"; fi
done

# 2. Вход по адресу сервера остаётся: отдельный блок по умолчанию на 80 порту.
#    Без него certbot оставит на 80 порту только переадресацию домена, и ссылка с адресом ответит 404
if [ ! -f "$IP_SITE" ]; then
  cat > "$IP_SITE" <<'NGINX'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    include snippets/horda-locations.conf;
}
NGINX
  ln -sf "$IP_SITE" /etc/nginx/sites-enabled/horda-ip
  # В блоке домена default_server убираем: он теперь у блока выше
  sed -i -E 's/^([[:space:]]*listen [^;]*) default_server;/\1;/' "$SITE"
fi

# 3. Имена домена в nginx. Блок 443, который дописал certbot при прошлом запуске, получает те же имена
sed -i -E "s|^([[:space:]]*)server_name [^;]*;|\1server_name ${NAMES[*]};|" "$SITE"
nginx -t -q && systemctl reload nginx

# 4. Сертификат и переадресация с http на https
DOMAIN_ARGS=()
for name in "${NAMES[@]}"; do DOMAIN_ARGS+=(-d "$name"); done
certbot --nginx "${DOMAIN_ARGS[@]}" --cert-name "$MAIN" --expand --redirect --non-interactive --agree-tos --register-unsafely-without-email
# Остальные имена (www) ведут на главное: кука посетителя привязана к одному имени, иначе избранное на www и без www разное
if [ ${#NAMES[@]} -gt 1 ] && ! grep -q 'horda-www-redirect' "$SITE"; then
  COND=""
  for name in "${NAMES[@]:1}"; do
    COND="${COND}    if (\$host = ${name}) { return 301 https://${MAIN}\$request_uri; } # horda-www-redirect\n"
  done
  sed -i "0,/include snippets\/horda-locations.conf;/s||${COND}    include snippets/horda-locations.conf;|" "$SITE"
fi
nginx -t -q && systemctl reload nginx

# 5. Адрес сайта для сервера
if grep -q '^SITE_URL=' "$ENV_FILE"; then
  sed -i "s|^SITE_URL=.*|SITE_URL=https://${MAIN}|" "$ENV_FILE"
else
  echo "SITE_URL=https://${MAIN}" >> "$ENV_FILE"
fi
chown root:horda "$ENV_FILE" && chmod 640 "$ENV_FILE"
systemctl restart horda

# 6. Проверка. Идём на свой же сервер мимо DNS: кэш имён на этой машине может ещё помнить старый адрес
for i in $(seq 1 30); do
  curl -fsS --resolve "${MAIN}:443:127.0.0.1" "https://${MAIN}/api/v12/health" >/dev/null 2>&1 && break
  sleep 1
done
curl -fsS --resolve "${MAIN}:443:127.0.0.1" "https://${MAIN}/api/v12/health" && echo
echo "http по адресу сервера: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/)"
echo "Готово: https://${MAIN} (в сертификате: ${NAMES[*]})"
