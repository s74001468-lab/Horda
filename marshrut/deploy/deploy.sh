#!/usr/bin/env bash
# Выкладка с мака на VPS: код сервера, сборка, сайт версии 12, перезапуск, проверка.
#   marshrut/deploy/deploy.sh root@АДРЕС [путь к ключу]
# Сервер должен быть настроен скриптом setup-server.sh.
set -euo pipefail

HOST=${1:?Укажи адрес: root@1.2.3.4}
KEY=${2:-}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SSH="ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new ${KEY:+-i $KEY}"

echo "1/5 Собираю сайт версии 12"
(cd "$ROOT/marshrut-site" && python3 build.py >/dev/null && cp dist/index.html index.html)

echo "2/5 Копирую код сервера"
rsync -az --delete -e "$SSH" \
  --exclude node_modules --exclude .next --exclude '.env*' --exclude .data --exclude '*.pdf' --exclude .claude \
  "$ROOT/marshrut/" "$HOST:/opt/horda/marshrut/"

echo "3/5 Ставлю зависимости и собираю на сервере"
$SSH "$HOST" 'chown -R horda:horda /opt/horda && cd /opt/horda/marshrut \
  && sudo -u horda env PATH=/usr/local/bin:/usr/bin:/bin HOME=/home/horda npm ci --no-audit --no-fund --loglevel=error \
  && sudo -u horda env PATH=/usr/local/bin:/usr/bin:/bin HOME=/home/horda NODE_ENV=production npm run build >/tmp/horda-build.log 2>&1 \
  || { tail -30 /tmp/horda-build.log; exit 1; }'

echo "4/5 Кладу сайт и перезапускаю сервер"
# права задаём явно: с мака файл приходит закрытым для чтения, и nginx отвечает 403
rsync -az --chmod=F644 --chown=root:root -e "$SSH" "$ROOT/marshrut-site/dist/index.html" "$HOST:/var/www/horda/index.html"
$SSH "$HOST" 'systemctl restart horda
  for i in $(seq 1 30); do curl -fsS -o /dev/null http://127.0.0.1:3000/api/v12/health 2>/dev/null && { echo "сервер отвечает"; exit 0; }; sleep 1; done
  echo "Сервер не ответил за 30 секунд"; journalctl -u horda -n 30 --no-pager; exit 1'

echo "5/5 Проверяю"
# после enable-https.sh порт 80 отдаёт только переадресацию по домену, проверяем через 443
$SSH "$HOST" 'B=http://127.0.0.1; K=; grep -q "listen 443" /etc/nginx/sites-available/horda && { B=https://127.0.0.1; K=-k; }
  curl -fsS $K $B/api/v12/health && echo && curl -fsS $K -o /dev/null -w "главная: %{http_code}, %{size_download} байт\n" $B/'
