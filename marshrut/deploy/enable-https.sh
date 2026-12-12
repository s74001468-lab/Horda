#!/usr/bin/env bash
# HTTPS для Хорды через Let's Encrypt. Запускать на сервере от root после setup-server.sh:
#   ssh root@АДРЕС 'bash -s' -- ДОМЕН < marshrut/deploy/enable-https.sh
# Внимание: скрипт принимает условия Let's Encrypt (--agree-tos) от имени владельца сервера.
# Запускать только после согласия владельца на эти условия.
set -euo pipefail

DOMAIN=${1:?Укажи домен: example.ru}
if ! printf '%s' "$DOMAIN" | grep -Eq '^[A-Za-z0-9.-]+$'; then
  echo "Странный домен: $DOMAIN"; exit 1
fi
SITE=/etc/nginx/sites-available/horda
ENV_FILE=/etc/horda/env
[ -f "$SITE" ] && [ -f "$ENV_FILE" ] || { echo "Сначала setup-server.sh"; exit 1; }

# 1. Домен уже должен указывать на этот сервер, иначе certbot не получит сертификат
DNS_IPS=$(getent hosts "$DOMAIN" | awk '{print $1}' | sort -u || true)
MY_IPS=$(hostname -I)
MATCH=""
for ip in $DNS_IPS; do
  for my in $MY_IPS; do [ "$ip" = "$my" ] && MATCH=$ip; done
done
if [ -z "$MATCH" ]; then
  echo "Домен $DOMAIN указывает на: ${DNS_IPS:-никуда}. У этого сервера адреса: $MY_IPS."
  echo "Поставь A-запись домена на адрес сервера, подожди обновления DNS и запусти снова. Ничего не изменено."
  exit 1
fi

# 2. Имя сервера в nginx
sed -i -E "s|^([[:space:]]*)server_name [^;]*;|\1server_name ${DOMAIN};|" "$SITE"
nginx -t -q && systemctl reload nginx

# 3. Сертификат и переадресация с http на https
certbot --nginx -d "$DOMAIN" --redirect --non-interactive --agree-tos --register-unsafely-without-email

# 4. Адрес сайта для сервера
if grep -q '^SITE_URL=' "$ENV_FILE"; then
  sed -i "s|^SITE_URL=.*|SITE_URL=https://${DOMAIN}|" "$ENV_FILE"
else
  echo "SITE_URL=https://${DOMAIN}" >> "$ENV_FILE"
fi
chown root:horda "$ENV_FILE" && chmod 640 "$ENV_FILE"
systemctl restart horda

# 5. Проверка: сервер поднимается не мгновенно
for i in $(seq 1 30); do
  curl -fsS "https://${DOMAIN}/api/v12/health" >/dev/null 2>&1 && break
  sleep 1
done
curl -fsS "https://${DOMAIN}/api/v12/health" && echo && echo "Готово: https://${DOMAIN}"
