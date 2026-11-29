# Контекст проекта TG Forwarder — продолжение работы

> Файл-хендофф: скопируй содержимое целиком как первое сообщение в новый чат OpenCode
> (на телефоне или другой машине), чтобы агент подхватил контекст.
>
> ⚠️ Секреты здесь НЕ хранятся. JWT_SECRET, пароли и приватные ключи лежат только
> в `.env` на сервере (`~/tg-forwarder/.env`).

## Что за проект

TG Forwarder — self-hosted сервис: собирает посты из Telegram-каналов, обрабатывает
(шаблоны, ИИ-редактор Gemini, генерация картинок) и публикует в целевые каналы. Есть:

- Telegram-бот (лицензии, `/key`, `/trial`, `/keys`)
- FastAPI backend + React (Vite) веб-панель
- Коллектор (Telethon), Postgres, Redis, MinIO
- Лендинг на GitHub Pages (`osdal.github.io/tg-forwarder`), автодеплой через Actions
  при изменениях в `landing/**`
- Self-hosted Umami на `plausibl.duckdns.org` (порт 3003)

Живой сервер: `https://tg-forwarder.duckdns.org` (веб-панель, порт 8080 → Caddy).

## Доступы и пути

- Сервер: `ssh oracle-bot`, рабочая папка `~/tg-forwarder`
  (все docker-команды ТОЛЬКО оттуда)
- Локальная копия (Windows): `C:\DATA\bots\tg-forwarder`
- GitHub: `https://github.com/osdal/tg-forwarder`, ветка `main`
- Деплой лендинга: GitHub Actions `deploy-landing.yml`, проверять
  `https://api.github.com/repos/osdal/tg-forwarder/actions/runs?per_page=5`
- Push с сервера НЕ работает (нет credentials). Схема: правим локально →
  `git push origin main`; либо `git bundle` с сервера → `git fetch` локально → push
- GitHub отвечает «Changes must be made through a pull request», но push проходит —
  это нормально, не ошибка

## Правила работы (важно, уже набиты шишки)

- Все ответы и интерфейс — по-русски
- Пользователь в Украине: цены только в USD, никаких российских сервисов/упоминаний
- Платные внешние сервисы отклоняются по умолчанию — только бесплатные/self-hosted
- Оплату публично не светить (автовыдача «для друзей», публичный платёж позже)
- Диалоги в приложении — только кастомные (`showAlert` / `showConfirm`),
  никаких нативных `alert` / `confirm`
- Публикация в живой Telegram-канал — только после явного разрешения пользователя
- PowerShell ломает кириллицу, JSON и кавычки. Сложные SQL/JSON/python — только через
  файл + `scp` + `docker cp` + запуск внутри контейнера. Не пиши длинные inline
  `python -c "..."` через ssh — не сработает
- Файлы после `scp` с сервера имеют CRLF → обязательно `sed -i 's/\r$//'`
- `/tmp` хоста НЕ виден внутри контейнера → нужен `docker cp`
- Если контейнер пересобирается не из свежего образа, правки кода не попадают внутрь.
  Проверка: `docker exec tgf-fastapi grep -n 'partner' /app/web/backend/app/main.py`
- `docker compose` из любой папки кроме `~/tg-forwarder` падает с
  `service "api-live" has neither an image...`
- `latest.zip` (`landing/latest.zip`) пересобирать через `bash make_release.sh` после
  изменений кода, сверять SHA256 с live-копией
- Headless Chrome отменяет скачивание ZIP — артефакт харнесса, не баг

## Тарифы (актуальные)

| Тариф | Цена | Источники | Целевые каналы | Особенности |
|---|---|---|---|---|
| Free | $0 | 5 | 1 | без аналитики и рефералок |
| Starter | $7 → $9/мес | 15 | 3 | Gemini, реферальные ссылки |
| Pro | $15 → $19/мес | 50 | 10 | генерация картинок, реферальные ссылки *(highlight)* |
| Business | $39 → $49/мес | ∞ | ∞ | помощь с развёртыванием, реферальные ссылки |

- Год = 10 месяцев по цене 12
- Pro Lifetime $299 (первые 10)
- 14 дней Pro бесплатно

## Что уже сделано (закоммичено и запушено)

- Мульти-целевые каналы: `Source.target_channel_id`, `/api/targets` CRUD,
  `/api/sources/{id}/target`, вкладка «Целевые каналы», лимиты по тарифам
  (коммит `928bf66`)
- Замена Яндекс.Метрики на универсальный `initAnalytics`
  (plausible / matomo / ga / umami / custom)
- Umami self-hosted: сервис в `docker-compose.yml`, БД `umami`,
  Caddy `plausibl.duckdns.org → localhost:3003`,
  Website ID `1a128210-ce98-4590-a1f0-1581d1a81914`
- Вкладка «Аналитика» для платных тарифов: `AppSettings.umami_website_id` /
  `umami_url`, миграция `9e2a1b3c4d5f`, API `GET/POST /api/analytics/umami`
- **Партнёрские/реферальные ссылки (главное, коммит `a36fc2b`):**
  - Модели `PartnerLanding`, `PartnerClick` в `shared/models.py`
  - Миграция `alembic/versions/add_partner_landings.py`, revision `a1b2c3d4e5f6`
    (застамплена вручную, таблицы созданы через psql)
  - API: `GET/POST /api/partners`, `GET/PATCH/DELETE /api/partners/{id}`
  - Публичный редирект `GET /r/{partner_id}` с трекингом:
    UTM (source / medium / campaign / content / term), хеш IP, user_agent,
    referrer, постбэк
  - Caddy: добавлен `reverse_proxy /r/* localhost:8000` в `tg-forwarder.duckdns.org`
  - Frontend: вкладка «Партнёрские ссылки» (видна при `analyticsEnabled`),
    CRUD, счётчик кликов, tracking URL
  - Проверено вживую: `POST /api/partners` → id 1, `/r/1` → 302 +
    `location: https://example.com/landing`, клики и UTM пишутся в `partner_clicks`
- Лендинг: тарифы содержат «Реферальные ссылки / Трекинг кликов» вместо
  «Аналитика сайта (Umami)», 3 новых FAQ про рефералки, `analytics.provider = ""`
  (Umami на лендинге отключён). Коммит `fbb3156`, деплой run 32 success
- `docker-compose.yml`: FastAPI проброшен на `127.0.0.1:8000` (коммит `c283585`)

## Текущее состояние сервера

- `tgf-fastapi` healthy, `tgf-frontend` up, `tgf-bot` up, `tgf-db` healthy
- Тестовый партнёр id=1 («Test Partner» → example.com) с ~8 кликами —
  его нужно удалить перед продом
- В БД head alembic = `a1b2c3d4e5f6`

## Что осталось сделать

1. **Удалить тестового партнёра** id=1 и тестовые клики
2. **Frontend-доработки вкладки «Партнёрские ссылки»:**
   - модалка редактирования партнёра (`editingPartner` / `savePartner` уже написаны
     в `App.jsx`, но UI-модалки может не быть — проверить)
   - кнопка «Копировать» рядом с tracking URL (сейчас просто `<code>`)
   - блок UTM-статистики по кликам (агрегация по `utm_source` / `utm_campaign`) —
     эндпоинт пока не сделан, нужен `GET /api/partners/{id}/stats`
   - после правок: `scp` → `sed -i 's/\r$//'` → `docker compose up -d --build frontend`
     → проверить, что код реально в контейнере
3. **Umami** — решить: либо починить схему ClickHouse (нет таблицы
   `website_event_stats_hourly`, дашборды падают, сбор через `/api/send` работает),
   либо оставить Umami только как источник для партнёрской аналитики
4. **Пересобрать `latest.zip`** (`bash make_release.sh`) и закоммитить `landing/latest.zip`
5. **Почистить локальный репо:** в `C:\DATA\bots\tg-forwarder` валяется мусор
   (`check_routes.py`, `check_routes2.py`, `create_partner_test.py`, `*.log`, `pids/`,
   `gen_hash.py`, `gen_token.py` и т.д.) — добавить в `.gitignore` или удалить
6. **Юридические страницы** (оферта / политика / возвраты) — ждём от пользователя
   реквизиты ФОП/ИП
7. Известные мелочи: `alembic check` даёт ложные `remove_table`; посты 19/20
   в статусе `new`; stale-license race после `viewAs`

## Известные значения

- `ADMIN_TELEGRAM_ID=313356208`
- `JWT_SECRET`, `LICENSE_PRIVATE_KEY`, `UMAMI_*`, `CLICKHOUSE_*` — только в `.env`
  сервера. JWT для API генерируется скриптом `gen_token.py`
- Umami: админ-логин в `.env` / менеджере паролей (не в репозитории)

## С чего начать

Скажи мне текущий статус и спроси, что делаем дальше. Не начинай с пересборки
контейнеров — сначала проверь `docker compose ps` и `git log --oneline -3` на сервере.
