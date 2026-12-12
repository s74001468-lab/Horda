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
rsync -az -e "$SSH" "$ROOT/marshrut-site/dist/index.html" "$HOST:/var/www/horda/index.html"
$SSH "$HOST" 'systemctl restart horda && sleep 3 && systemctl is-active horda'

echo "5/5 Проверяю"
$SSH "$HOST" 'curl -fsS http://127.0.0.1/api/v12/health && echo && curl -fsS -o /dev/null -w "главная: %{http_code}, %{size_download} байт\n" http://127.0.0.1/'
