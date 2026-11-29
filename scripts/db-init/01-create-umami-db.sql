-- Выполняется один раз при первой инициализации Postgres (пустой volume pgdata).
-- Создаёт отдельную базу для self-hosted Umami.
-- Для уже установленного инстанса скрипт не запустится:
-- создайте БД вручную: CREATE DATABASE umami;
CREATE DATABASE umami;
