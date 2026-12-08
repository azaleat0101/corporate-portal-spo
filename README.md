# Корпоративный портал

Корпоративный портал — веб-приложение для сотрудников и руководителей. Учебный проект РТУ МИРЭА.

## Возможности и роли

Портал объединяет новости и комментарии, справочник сотрудников, личный профиль, заявки на отпуск, больничный и изменение личных данных. Администратор управляет учётными записями и подразделениями.

| Роль | Возможности |
|---|---|
| Сотрудник | Лента и комментарии, справочник, свой профиль и заявки |
| Руководитель отдела | Возможности сотрудника, управление новостями, рассмотрение назначенных заявок |
| Вышестоящий руководитель | Те же полномочия для своих прямых подчинённых, включая руководителей отделов |
| Администратор | Управление новостями, пользователями и отделами, просмотр всех заявок и решения по чужим заявкам |

## Технологический стек

- Клиент — React 18, React Router и Vite.
- Сервер — Python 3.13, FastAPI и Uvicorn. Доступ защищают JWT и проверка ролей.
- Данные — PostgreSQL 17, SQLAlchemy, psycopg и миграции Alembic.
- Запуск и выпуск — Docker Compose, Nginx, GitHub Actions и GHCR.

## Архитектура

Nginx раздаёт SPA и проксирует `/api` в монолитный backend. Backend работает с PostgreSQL по внутренней сети Compose, а состояние базы хранится в постоянном томе. [Архитектура портала](docs/architecture.md)

## Требования и быстрый запуск

Требуются Docker Engine или Docker Desktop и Docker Compose с поддержкой `up --wait`. Следующие команды PowerShell запускайте из корня репозитория. Существующий `.env` используется как есть.

```powershell
cd deploy
if (-not (Test-Path -LiteralPath .env)) {
    $portalDbPassword = [guid]::NewGuid().ToString('N')
    $portalJwtKey = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    (Get-Content -Raw -LiteralPath .env.example).Replace("DB_PASSWORD=", "DB_PASSWORD=$portalDbPassword").Replace("SECRET_KEY=", "SECRET_KEY=$portalJwtKey") |
        Out-File -LiteralPath .env -Encoding ascii -NoClobber -ErrorAction Stop
}
docker compose up -d --wait --build
```

В Bash перейдите в `deploy`. Если `.env` ещё отсутствует, выполните `(umask 077; cp -n .env.example .env)` и заполните `DB_PASSWORD` и `SECRET_KEY` результатами отдельных вызовов `openssl rand -hex 32`. Затем выполните `docker compose up -d --wait --build`. Для существующего тома используйте действующие настройки его базы. Замена JWT-ключа завершает действие старых токенов.

Миграции применяются при запуске бэкенда. Для диагностики и ручного применения:

```bash
docker compose exec -T backend alembic current
docker compose run --rm backend alembic upgrade head
docker compose ps
docker compose logs -f --tail=100
```

Обычная установка создаёт только роли. Первый администратор создаётся интерактивно:

```bash
docker compose exec backend python -m app.cli create-admin admin@example.org "Имя администратора"
```

| Ресурс | Адрес |
|---|---|
| Портал | http://127.0.0.1:8081/ |
| REST API | http://127.0.0.1:8081/api/ |
| Swagger | http://127.0.0.1:8081/api/docs |
| Готовность API и БД | http://127.0.0.1:8081/api/ready |

## Демонстрационные данные

Для локальной демонстрации установите `DEMO_MODE=true` в `deploy/.env`, пересоберите стек и загрузите данные:

```bash
docker compose up -d --wait --build
docker compose exec -T backend python -m app.cli seed-demo
```

Демонстрационные учётные записи `employee@portal.test`, `head@portal.test`, `senior@portal.test` и `admin@portal.test` используют локальный пароль `portal123`. Кнопки быстрого входа показываются в локальной demo-сборке. Скрипт создаёт 5 отделов, 24 пользователя, 12 новостей, 24 комментария и 30 заявок и при повторном запуске пропускает загрузку.

## Тестирование

Из `back` под Python 3.13 выполните `python -m pip install -r requirements-dev.txt`. Задайте `PORTAL_TEST_DATABASE_URL` в формате `postgresql+psycopg://user:password@127.0.0.1:port/database` для отдельной PostgreSQL 17. Тесты создают собственную схему и удаляют её после прогона.

```bash
python -m ruff check
python -m ruff format --check
python -m pytest --junitxml=test-results.xml
```

Для отдельного нагрузочного прогона установите `PORTAL_LOAD_TEST=1` и выполните `python -m pytest -q -s` из `back` с отдельной тестовой PostgreSQL. Сценарий проверяет чтение справочника, ленты, профиля и заявок при 100 одновременных сессиях.

Из `front` под Node.js 24 выполните `npm ci`, `npm run lint`, `npm audit --audit-level=moderate` и `npm run build`. Для браузерной приёмки из корня выполните `python -m pip install playwright==1.65.3`, `python -m playwright install chromium` и `python front/tests/browser_smoke.py` против запущенного локального demo-стека. Этот сценарий добавляет тестовые записи.

## CI/CD и локальные окружения

GitHub Actions проверяет push и pull request в `main` и `dev`. После успешных проверок в `main` job `publish` публикует backend и frontend в GHCR с тегом полного SHA коммита.

Отдельный приватный репозиторий CD проверяет выпуск и доставляет образы через Windows self-hosted runner. Сначала обновляется staging на порту 8082. После повторной проверки staging тот же SHA развёртывается в демонстрационном production на порту 8083. Оба окружения доступны локально и используют отдельные тома PostgreSQL. Для самостоятельного запуска портала достаточно этого репозитория. [Схема, результаты приёмки и ограничения CI/CD](docs/ci-cd.md)

## Документация

- [Архитектура портала](docs/architecture.md).
- [REST API](docs/api.md) и [интеграция React](docs/frontend-integration.md).
- [Развёртывание](docs/deployment.md) и [CI/CD](docs/ci-cd.md).
