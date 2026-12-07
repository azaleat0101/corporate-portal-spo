# Корпоративный портал

Учебный проект РТУ МИРЭА объединяет новости и комментарии, справочник сотрудников, личный профиль, заявки на отпуск и больничный, изменение личных данных и администрирование. React обращается к монолитному FastAPI через REST. SQLAlchemy работает с PostgreSQL 17, Alembic версионирует схему, Nginx раздаёт SPA и проксирует `/api`.

| Роль | Возможности |
|---|---|
| Сотрудник | Лента и комментарии, справочник, свой профиль и заявки |
| Руководитель отдела | Возможности сотрудника, управление новостями, рассмотрение назначенных заявок |
| Вышестоящий руководитель | Те же полномочия для своих прямых подчинённых, включая руководителей отделов |
| Администратор | Управление новостями, пользователями и отделами, просмотр всех заявок и решения по чужим заявкам |

## Быстрый запуск

Требуются Docker Engine или Docker Desktop и плагин Docker Compose с поддержкой `up --wait`. Из корня репозитория выполните `cd deploy`. В PowerShell создайте локальный конфиг с уникальными значениями:

```powershell
Copy-Item .env.example .env
$portalDbPassword = [guid]::NewGuid().ToString('N')
$portalJwtKey = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
(Get-Content -Raw .env).Replace("DB_PASSWORD=", "DB_PASSWORD=$portalDbPassword").Replace("SECRET_KEY=", "SECRET_KEY=$portalJwtKey") | Set-Content -Encoding ascii .env
docker compose up -d --wait --build
```

В Bash используйте `cp .env.example .env` и заполните `DB_PASSWORD` и `SECRET_KEY` результатами отдельных вызовов `openssl rand -hex 32`. Пользователь и база PostgreSQL задаются через `DB_USER` и `DB_NAME`. Порт по умолчанию — 8081, адрес — 127.0.0.1. Для существующего тома используйте действующие настройки его базы. При замене JWT-ключа старые сессии перестают проходить проверку.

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

Для локальной демонстрации установите `DEMO_MODE=true` в `deploy/.env`, пересоберите стек и загрузите данные:

```bash
docker compose up -d --wait --build
docker compose exec -T backend python -m app.cli seed-demo
```

Демонстрационные учётные записи `employee@portal.test`, `head@portal.test`, `senior@portal.test` и `admin@portal.test` используют локальный пароль `portal123`. Кнопки быстрого входа показываются в локальной demo-сборке. Скрипт создаёт 5 отделов, 24 пользователя, 12 новостей, 24 комментария и 30 заявок и при повторном запуске пропускает загрузку.

| Ресурс | Адрес |
|---|---|
| Портал | http://127.0.0.1:8081/ |
| REST API | http://127.0.0.1:8081/api/ |
| Swagger | http://127.0.0.1:8081/api/docs |
| Готовность API и БД | http://127.0.0.1:8081/api/ready |

## Тестирование

Из `back` под Python 3.13 выполните `python -m pip install -r requirements-dev.txt`. Задайте `PORTAL_TEST_DATABASE_URL` в формате `postgresql+psycopg://user:password@127.0.0.1:port/database` для отдельной PostgreSQL 17. Тесты создают собственную схему и удаляют её после прогона.

```bash
python -m ruff check
python -m ruff format --check
python -m pytest --junitxml=test-results.xml
```

Из `front` под Node.js 24 выполните `npm ci`, `npm run lint`, `npm audit --audit-level=moderate` и `npm run build`. Для браузерной приёмки из корня выполните `python -m pip install playwright==1.65.3`, `python -m playwright install chromium` и `python front/tests/browser_smoke.py` против запущенного локального demo-стека. Этот сценарий добавляет тестовые записи.

## CI/CD и локальные окружения

В командном репозитории GitHub Actions запускает проверки на push в `main` и `dev` и на pull request в эти ветки. CI проверяет Python, миграции и API на PostgreSQL, запускает линтинг и сборку React, затем выполняет smoke-тесты и браузерную проверку в Docker Compose. После успешного CI на `main` job `publish` публикует `ghcr.io/azaleat0101/corporate-portal-spo/backend:<SHA>` и `ghcr.io/azaleat0101/corporate-portal-spo/frontend:<SHA>`, используя полный SHA коммита как тег. Изменения README проходят тот же CI, поскольку workflow запускается для всех путей. После слияния в `main` образы публикуются по результатам успешных проверок.

Доставкой управляет workflow `Local portal CD` в отдельном приватном репозитории. Он проверяет публикации в `main` каждые 15 минут и запускается вручную. Workflow выбирает SHA с успешной job `publish` и подтверждает наличие обоих образов. Выкладку выполняет self-hosted runner на Windows с Docker Desktop. [bergks/corporate-portal-deployment](https://github.com/bergks/corporate-portal-deployment)

| Окружение | Локальный адрес | Проект Compose | Том PostgreSQL |
|---|---|---|---|
| Staging | http://127.0.0.1:8082 | `portal-staging` | `portal-staging_postgres_data` |
| Production для демонстрации | http://127.0.0.1:8083 | `portal-production` | `portal-production_postgres_data` |

У окружений отдельные сети, конфигурации и базы. При новом SHA runner обновляет staging и проверяет образы, готовность API и БД, прямой маршрут React и ожидаемый ответ 401 без токена. Production получает тот же SHA только после успешной повторной проверки staging. При обновлении runner делает резервную копию БД и использует существующий том. Для приёмки следующего выпуска сравните активный SHA обоих окружений с SHA опубликованного коммита и убедитесь, что ранее созданные записи доступны после обновления.

## Документация

- [Аудит](docs/audit.md), [план](docs/implementation-plan.md), [матрица требований](docs/requirements-checklist.md) и [решения](docs/decisions.md).
- [REST API](docs/api.md) и [интеграция React](docs/frontend-integration.md).
- [Развёртывание](docs/deployment.md) и [CI/CD](docs/ci-cd.md).
- [Итоговая приёмка](docs/acceptance-checklist.md) и [сценарий демонстрации](docs/demo-guide.md).
- [Отчёт №21](docs/reports/practice-21.docx), [отчёт №27](docs/reports/practice-27.docx) и [перечень скриншотов](docs/reports/screenshots-checklist.md).
