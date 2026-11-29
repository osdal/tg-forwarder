#!/bin/bash

echo -e "\033[0;36m=============================================\033[0m"
echo -e "\033[0;36m  Установка TG Forwarder\033[0m"
echo -e "\033[0;36m=============================================\033[0m"

if ! command -v docker &> /dev/null; then
    echo -e "\033[0;31m❌ ОШИБКА: Docker не установлен!\033[0m"
    echo -e "\033[0;33mУстановите Docker: https://docs.docker.com/engine/install/\033[0m"
    exit 1
fi

if ! docker ps &> /dev/null; then
    echo -e "\033[0;31m❌ ОШИБКА: Docker не запущен или нет прав. Попробуйте sudo ./install.sh\033[0m"
    exit 1
fi

echo -e "\033[0;32m✅ Docker найден и работает.\033[0m"

echo -e "\n\033[0;36mВведите данные вашего Telegram-бота и аккаунта:\033[0m"
read -p "API_ID (из my.telegram.org): " API_ID
read -p "API_HASH (из my.telegram.org): " API_HASH
read -p "BOT_TOKEN (от @BotFather): " BOT_TOKEN
read -p "ADMIN_TELEGRAM_ID (узнать у @userinfobot): " ADMIN_ID
read -p "BOT_USERNAME (имя вашего бота без @, например my_forwarder_bot): " BOT_USERNAME
read -p "LICENSE_KEY (лицензионный ключ от разработчика): " LICENSE_KEY

if [ -z "$LICENSE_KEY" ]; then
    echo -e "\033[0;31m❌ ОШИБКА: Без лицензионного ключа установка невозможна!\033[0m"
    exit 1
fi

POSTGRES_PASS=$(openssl rand -hex 16)
JWT_SECRET=$(openssl rand -hex 32)
MINIO_PASS=$(openssl rand -hex 16)
UMAMI_SALT=$(openssl rand -hex 32)

echo -e "\n\033[0;36mСоздаем файл конфигурации .env...\033[0m"
cat > .env <<EOL
# ============ Telegram ============
API_ID=${API_ID}
API_HASH=${API_HASH}
COLLECTOR_SESSION=
BOT_TOKEN=${BOT_TOKEN}
ADMIN_TELEGRAM_ID=${ADMIN_ID}

# ============ Database ============
POSTGRES_USER=tgforwarder
POSTGRES_PASSWORD=${POSTGRES_PASS}
POSTGRES_DB=tgforwarder
DATABASE_URL=postgresql+asyncpg://tgforwarder:${POSTGRES_PASS}@db:5432/tgforwarder

# ============ MinIO ============
MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=${MINIO_PASS}
MINIO_ENDPOINT=minio:9000
MINIO_BUCKET=media
MINIO_PUBLIC_URL=http://localhost:9000

# ============ Web ============
JWT_SECRET=${JWT_SECRET}
BOT_USERNAME=${BOT_USERNAME}

# ============ Analytics (Umami, self-hosted) ============
UMAMI_HASH_SALT=${UMAMI_SALT}

# ============ AI ============
# Ключ Google Gemini (необязательно, можно добавить позже в .env)
GEMINI_API_KEY=

# ============ License ============
LICENSE_KEY=${LICENSE_KEY}
EOL

echo -e "\033[0;32m✅ Файл .env создан!\033[0m"

echo -e "\n\033[0;36mЗапускаем сборку и старт контейнеров (5-10 минут)...\033[0m"
docker compose up -d --build

echo -e "\n\033[0;36m=============================================\033[0m"
echo -e "\033[0;32m✅ УСТАНОВКА ЗАВЕРШЕНА!\033[0m"
echo -e "\033[0;36m=============================================\033[0m"
SERVER_IP=$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)
if [ -z "$SERVER_IP" ]; then
    SERVER_IP=$(hostname -I 2>/dev/null | awk '{print $1}')
fi
if [ -z "$SERVER_IP" ]; then
    SERVER_IP="<IP-вашего-сервера>"
fi

echo -e "\n🌐 Откройте веб-панель в браузере:"
echo -e "\033[0;36mhttp://${SERVER_IP}:8080\033[0m"
echo -e "\nПароль для входа (сохраните его!):"
echo -e "\033[0;35m${JWT_SECRET}\033[0m"
echo -e "\n⚠️  Порт 8080 работает по HTTP без шифрования."
echo -e "    Для HTTPS на своём домене:"
echo -e "    1) добавьте в .env строку  DOMAIN=ваш-домен.com"
echo -e "    2) docker compose -f docker-compose.yml -f docker-compose.caddy.yml up -d"
echo -e "\nПоследний шаг: авторизуйте аккаунт-сборщик."
echo -e "Выполните:"
echo -e "\033[0;37mdocker compose run --rm collector python -m scripts.generate_session\033[0m"
echo -e "\nСкопируйте полученную строку COLLECTOR_SESSION в файл .env и перезапустите: docker compose up -d collector"