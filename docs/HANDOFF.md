# Контекст проекта TG Forwarder — продолжение работы

> Файл-хендофф: скопируй содержимое целиком как первое сообщение в новый чат OpenCode
> (на телефоне или другой машине), чтобы агент подхватил контекст.
>
> ⚠️ Секреты здесь НЕ хранятся. JWT_SECRET, пароли и приватные ключи лежат только
> в `.env` на сервере (`~/tg-forwarder/.env`).
>
> Обновляй этот файл после каждой значимой вехи — он единственный источник правды
> для нового чата.

## Что за проект

TG Forwarder — self-hosted сервис: собирает посты из Telegram-каналов, обрабатывает
(шаблоны, ИИ-редактор Gemini, генерация картинок) и публикует в целевые каналы. Есть:

- Telegram-бот (лицензии, `/key`, `/trial`, `/keys`)
- FastAPI backend + React (Vite) веб-панель
- Коллектор (Telethon), Postgres, Redis, MinIO
- Лендинг на GitHub Pages (`osdal.github.io/tg-forwarder`), автодеплой через Actions
  при изменениях в `landing/**`
- Self-hosted Umami на `plausibl.duckdns.org` (порт 3003), хранит данные в Postgres
  (БД `umami`), ClickHouse отключён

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
- Если push отклонён (`fetch first`) — на remote есть работа из другой сессии
  (телефон/сервер). Делать `git pull --rebase origin main`, потом push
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
  (иначе ломается JSON и Python-код)
- `/tmp` хоста НЕ виден внутри контейнера → нужен `docker cp`
- Если контейнер пересобирается не из свежего образа, правки кода не попадают внутрь.
  Проверка: `docker exec tgf-fastapi grep -n 'partner' /app/web/backend/app/main.py`
- `docker compose` из любой папки кроме `~/tg-forwarder` падает с
  `service "api-live" has neither an image...`
- После `docker compose up -d --build` иногда остаётся конфликт имён контейнеров —
  помогает `docker rm -f tgf-migrate` и повторный `up -d --build`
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

## Что уже сделано

### Мульти-целевые каналы
`Source.target_channel_id`, `/api/targets` CRUD, `/api/sources/{id}/target`,
вкладка «Целевые каналы», лимиты по тарифам (коммит `928bf66`).

### Аналитика
- Замена Яндекс.Метрики на универсальный `initAnalytics`
  (plausible / matomo / ga / umami / custom)
- Umami self-hosted: сервис в `docker-compose.yml`, БД `umami` в существующем
  Postgres, Caddy `plausibl.duckdns.org → localhost:3003`,
  Website ID `1a128210-ce98-4590-a1f0-1581d1a81914`
- `fix(umami)`: отключены унаследованные ClickHouse-переменные, события пишутся
  в Postgres — проблема с отсутствующей таблицей `website_event_stats_hourly` снята
  (коммит `fba6d72`), таблица `website_event` существует, событий 0
- Вкладка «Аналитика» для платных тарифов: `AppSettings.umami_website_id` /
  `umami_url`, миграция `9e2a1b3c4d5f`, API `GET/POST /api/analytics/umami`
- На лендинге Umami отключён (`analytics.provider = ""`) — статистика самого
  лендинга не нужна

### Партнёрские / реферальные ссылки
- Модели `PartnerLanding`, `PartnerClick` в `shared/models.py`
- Миграция `alembic/versions/add_partner_landings.py`, revision `a1b2c3d4e5f6`
  (застамплена вручную, таблицы создавались через psql)
- API:
  - `GET/POST /api/partners`
  - `GET/PATCH/DELETE /api/partners/{id}`
  - `GET /api/partners/{id}/stats` — агрегация кликов и UTM (коммит `f84961a`)
  - публичный `GET /r/{partner_id}` — 302 + трекинг: UTM
    (source / medium / campaign / content / term), хеш IP, user_agent,
    referrer, постбэк
- Удаление партнёра каскадно чистит клики
- Caddy: `reverse_proxy /r/* localhost:8000` в `tg-forwarder.duckdns.org`
- Frontend: вкладка «Партнёрские ссылки» (видна при `analyticsEnabled`):
  CRUD, модалка редактирования, кнопка копирования tracking URL,
  счётчик кликов, блок UTM-статистики (коммит `f2d11a0`)
- Фикс реферальных ссылок: `tracking_url` теперь строится из `Host` /
  `X-Forwarded-Proto` / `X-Forwarded-Host` запроса (или из `PUBLIC_BASE_URL`
  в `.env`), а не захардкожен на `tg-forwarder.duckdns.org` — у клиента
  ссылки ведут на его инстанс. IP клиента берётся из `X-Forwarded-For`,
  поэтому «Уникальных» считается корректно (раньше все через Caddy имели
  хеш docker-шлюза `172.19.0.1` → всегда 1). Добавлена валидация URL
  лендинга: только `http://` / `https://`
- Проверено вживую: `/r/1` → 302 + `location`, клики и UTM писались в
  `partner_clicks`. Тестовый партнёр и клики удалены, сейчас таблицы пустые

### Публикация после ИИ
- **Баг:** после «Перевести» / «Рерайт» / «Написать с ИИ» пост не публиковался —
  Tiptap и Gemini возвращают HTML с `<p>`, а бот шлёт `parse_mode=HTML`,
  Telegram отвечал `can't parse entities: Unsupported start tag "p"` → `/approve` 400
- **Фикс:** `to_telegram_html()` в `shared/publisher.py` — блочные теги
  заменяются переводами строк, неподдерживаемые вырезаются, поддерживаемые
  (`b/i/code/a` и т.д.) сохраняются, «голые» амперсанды экранируются
- `handleAction` в `App.jsx` теперь показывает текст ошибки вместо молчаливого провала
- Проверено на реально зависших постах 644 и 639: `<p>` в результате отсутствует

### Очистка канала и диалоги
- Баг: после «Очистить канал» показывалось «Частично: удалено 9 из 10», хотя
  сообщений не видно. Причины: `pts_count` из ответа Telethon — это не число
  удалённых сообщений, а проверка остатков делалась через 2 сек и считала
  служебные сообщения Telegram (создание канала и т.п.), которые удалить нельзя
- Фикс в `scripts/clear_target_channel.py`: считаем `len(message_ids)`,
  пропускаем служебные сообщения (`msg.action`), делаем 4 попытки проверки
  с интервалом 3 сек и добиваем свежеопубликованные сообщения
- В `main.py` включён `logging.basicConfig` + INFO для `clear_channel` и `publisher`,
  теперь логи очистки реально видны в `docker compose logs`
- Баг: красная кнопка «ОК» в кастомном диалоге не закрывала окно —
  `showAlert` передавал `onConfirm: null`. Теперь кнопка использует
  `onConfirm || onCancel`, а `showAlert` задаёт оба обработчика

### Перевод с сохранением форматирования
- Было: «Перевести» отправлял весь текст в Gemini и заменял редактор ответом —
  жирный, курсив, ссылки, абзацы и переносы терялись
- Стало: новый эндпоинт `POST /api/ai/translate-formatted` →
  `translate_html()` в `shared/ai_helper.py`. HTML разбирается на токены,
  теги остаются нетронутыми, переводятся только текстовые узлы
  (одним запросом как JSON-массив, при ошибке — по одному фрагменту)
- Проверено с реальным Gemini: `<p>Hello <b>bold world</b> and
  <a href="...">a link</a>.</p>` → `<p>Привет <b>жирный мир</b> и
  <a href="...">ссылка</a>.</p>` — разметка сохранена полностью
- Тот же подход применён к «Рерайт» (`rewrite_html`) и «Написать с ИИ»
  (`generate_html`). Лимит слов в рерайте относится ко всему посту,
  а не к каждому фрагменту; если редактор пуст, новый пост создаётся в `<p>`.
  Модель не может вставить свою разметку внутрь текстового узла — теги
  из ответов вырезаются

### Инфраструктура и релизы
- `docker-compose.yml`: FastAPI проброшен на `127.0.0.1:8000` (`c283585`)
- Клиентская установка приведена в рабочее состояние:
  - из `docker-compose.yml` убраны мёртвые `plausible`, `plausible-db`, `clickhouse`
    (из-за отсутствия `.env.plausible` в архиве `docker compose up` у клиента падал)
  - `scripts/db-init/01-create-umami-db.sql` — автосоздание БД `umami` на чистой установке
  - `install.sh` / `install.ps1`: правильный адрес панели `http://<IP>:8080`,
    `BOT_USERNAME` спрашивается у клиента (раньше был захардкожен `tel_forw_bot`),
    добавлен `UMAMI_HASH_SALT`, убран мёртвый `WEB_PUBLIC_URL`
  - `Caddyfile.example` + `docker-compose.caddy.yml` — HTTPS на своём домене одной командой
  - `make_release.sh` больше не кладёт в архив личный `Caddyfile` с доменами разработчика
- `.dockerignore` — меньше контекст сборки (`f84961a`)
- `landing/latest.zip` пересобран с партнёрской аналитикой и фиксом Umami (`8a60788`)
- Changelog на лендинге обновлён (`291ca48`)
- CI Pages: выданы права `actions: read`, закреплено имя артефакта (`47543e2`)
- `.gitignore`: legacy-копии, `releases/*.zip`, `*.log`, `pids/` (`df0e0ee`)

## Текущее состояние

- Сервер на коммите `df0e0ee` (мой док-коммит `e9af6f5` — только docs, сервер
  можно не обновлять)
- Контейнеры: `tgf-fastapi` healthy, `tgf-frontend` up, `tgf-bot` up,
  `tgf-db` healthy, `tgf-umami` healthy
- `tgf-plausible` — **unhealthy** (старый Plausible, заменён на Umami)
- БД: `partner_landings` пусто, `partner_clicks` 0 строк
- Alembic head = `a1b2c3d4e5f6`
- Лендинг: тарифы с «Реферальные ссылки / Трекинг кликов», 3 FAQ про рефералки

## Что осталось сделать

1. **Убрать мёртвую инфраструктуру:** `tgf-plausible`, `tgf-plausible-db`,
   `tgf-clickhouse` (Umami перешёл на Postgres), возможно `tgf-minio` —
   проверить, что не используется, и вычистить из `docker-compose.yml`
2. **Починить `.gitignore`** — русские комментарии и часть паттернов
   побиты кодировкой (cp1251/utf8), читается как кракозябры
3. **Юридические страницы** (оферта / политика / возвраты) — ждём от пользователя
   реквизиты ФОП/ИП
4. **Проверка с телефона** — реальный сценарий: вход в панель, создание
   партнёрской ссылки, переход по ней, появление клика в статистике
5. **Закоммитить скриншоты** `docs/screenshots/demo-*.png` (7 файлов, сейчас
   untracked) или удалить
6. Известные мелочи:
   - `alembic check` даёт ложные `remove_table`
   - посты 19/20 висят в статусе `new`
   - stale-license race после переключения `viewAs`
7. **Публичный платёж** — отложен, сейчас автовыдача лицензий «для друзей»

## Известные значения

- `ADMIN_TELEGRAM_ID=313356208`
- `JWT_SECRET`, `LICENSE_PRIVATE_KEY`, `UMAMI_*` — только в `.env` сервера.
  JWT для API генерируется скриптом `gen_token.py`
- Umami: админ-логин в `.env` / менеджере паролей (не в репозитории)
- Website ID Umami: `1a128210-ce98-4590-a1f0-1581d1a81914`

## С чего начать

Скажи мне текущий статус и спроси, что делаем дальше. Не начинай с пересборки
контейнеров — сначала проверь `docker compose ps` и `git log --oneline -3` на сервере,
а также `git fetch origin && git status` локально (могли быть коммиты из другой сессии).
