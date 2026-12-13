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
# Исходники сайта правит ещё один человек: не выкладываем сборку с ошибкой в скрипте или без подключения к серверу
node -e '
const h = require("fs").readFileSync(process.argv[1], "utf8");
const js = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).sort((x, y) => y.length - x.length)[0] || "";
try { new Function(js); } catch (e) { console.error("Ошибка в скрипте сайта: " + e.message); process.exit(1); }
if (!js.includes("/api/v12")) { console.error("В сборке нет подключения к серверу (x-z-api.js)"); process.exit(1); }
' "$ROOT/marshrut-site/dist/index.html"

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
# Файлы рядом со страницей: значок сайта (favicon.ico, favicon.svg, apple-touch-icon.png) из marshrut-site/static/.
# Без --delete: в папке на сервере лежит сама страница. Браузер спрашивает /favicon.ico сам, nginx отдаёт файл по try_files.
if [ -d "$ROOT/marshrut-site/static" ]; then
  # только сами файлы, без свойств папки: иначе права и владелец папки с мака лягут на /var/www/horda
  rsync -z -e "$SSH" "$ROOT"/marshrut-site/static/* "$HOST:/var/www/horda/"
fi
# права задаём на сервере: с мака файл приходит закрытым для чтения, и nginx отвечает 403.
# Рядом кладём сжатую копию: nginx отдаёт её через gzip_static и не сжимает страницу на каждый запрос.
$SSH "$HOST" 'chown root:root /var/www/horda /var/www/horda/index.html && chmod 755 /var/www/horda && chmod 644 /var/www/horda/index.html
  find /var/www/horda -maxdepth 1 -type f \( -name "favicon.*" -o -name "apple-touch-icon.png" \) -exec chown root:root {} + -exec chmod 644 {} +
  gzip -9 -k -f /var/www/horda/index.html && chmod 644 /var/www/horda/index.html.gz
  systemctl restart horda
  for i in $(seq 1 30); do curl -fsS -o /dev/null http://127.0.0.1:3000/api/v12/health 2>/dev/null && { echo "сервер отвечает"; exit 0; }; sleep 1; done
  echo "Сервер не ответил за 30 секунд"; journalctl -u horda -n 30 --no-pager; exit 1'

echo "5/5 Проверяю"
# после enable-https.sh порт 80 отдаёт только переадресацию по домену, проверяем через 443
$SSH "$HOST" 'B=http://127.0.0.1; K=; grep -q "listen 443" /etc/nginx/sites-available/horda && { B=https://127.0.0.1; K=-k; }
  curl -fsS $K $B/api/v12/health && echo && curl -fsS $K -o /dev/null -w "главная: %{http_code}, %{size_download} байт\n" $B/'
