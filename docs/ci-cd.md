# CI/CD

```mermaid
flowchart LR
    A["Push / PR"] --> B["Ruff и pytest с PostgreSQL 17"]
    A --> C["npm ci, ESLint, audit и Vite build"]
    B --> D["Docker Compose + Nginx + Playwright"]
    C --> D
    D -->|main| E["Сохранение проверенных образов"]
    E --> F["GHCR с тегом SHA"]
    F --> G["Приватный CD · проверка выпуска"]
    G --> H["Windows runner · staging"]
    H -->|повторная проверка staging| I["Windows runner · production"]
```

Workflow `.github/workflows/ci.yml` запускается для push и pull request в `main` и `dev`, а также вручную. Jobs `backend` и `frontend` идут параллельно. Backend применяет Alembic к отдельной PostgreSQL 17 и выгружает JUnit XML. Frontend ставит зависимости по lock-файлу, запускает ESLint и npm audit, собирает Vite. Затем Compose поднимает контейнеры, проверяются SPA, 401 и API через Nginx, повторная загрузка демоданных и браузерные сценарии. Логи и состояния контейнеров выводятся даже при падении проверки.

После успешных проверок `push` или ручного запуска на `main` job `publish` берёт проверенные образы из артефакта и публикует их с полным SHA коммита. Образы доступны в `ghcr.io/azaleat0101/corporate-portal-spo/backend` и `ghcr.io/azaleat0101/corporate-portal-spo/frontend`. Право `packages: write` нужно только задаче публикации. [Workflow CI](../.github/workflows/ci.yml)

## Локальная доставка

Workflow `Local portal CD` в отдельном приватном репозитории находит успешный `publish` исходной ветки `main` и проверяет наличие двух манифестов GHCR. Подтверждённый SHA получает Windows self-hosted runner с Docker Desktop. Он обновляет staging (`127.0.0.1:8082`), затем повторно проверяет его и выкладывает те же образы в демонстрационный production (`127.0.0.1:8083`). Окружения используют отдельные проекты Compose, сети и тома PostgreSQL. Доступ к приватной конфигурации нужен операторам CD.

Rollout создаёт дамп до миграции и записывает активный SHA после проверки образов и HTTP. Для уже активного здорового SHA обновление пропускается. Автоматический откат возвращает предыдущие образы и сохраняет текущую схему PostgreSQL. При необходимости вернуть схему или данные требуется отдельное восстановление.

### Подтверждённые результаты

- CI и публикация в GHCR подтверждены для `2e906b14b84356b1ad9e67c13921dd46bcfed406` и `621a51d3b0075e3d9d0e24650bde0142e15593d3`. Staging и production обновились между этими SHA через ручной запуск `workflow_dispatch` на Windows runner. В обоих окружениях проверены активный SHA, образы и HTTP. [Первый выпуск](https://github.com/azaleat0101/corporate-portal-spo/actions/runs/47933981995) · [Второй выпуск](https://github.com/azaleat0101/corporate-portal-spo/actions/runs/47951001101)
- В staging на опубликованных образах проверены ручной возврат версии и локальный автоматический откат при контролируемом сбое. После теста staging вернулся на второй SHA.
- Дампы обоих окружений восстановлены в изолированном PostgreSQL. Сравнение строк публичных таблиц подтвердило сохранность существовавших записей. Таблицы пользователей и сессий были пусты, поэтому их сохранность при обновлении не проверена.
- Плановый триггер настроен на четыре запуска в час. Фактический запуск от события `schedule` пока не подтверждён.

## Опциональный путь для внешнего сервера по SSH

Этот workflow входит в основной репозиторий и требует отдельного внешнего окружения. Приёмка Windows CD относится к локальному staging и демонстрационному production. Внешнее развёртывание по SSH и HTTPS не проверялись.

| Где | Настройка | Назначение |
|---|---|---|
| Repository variables | `ENABLE_STAGING_DEPLOY=true` | Разрешить деплой после публикации SHA |
| Repository variables | `ENABLE_PRODUCTION_DEPLOY=true` | Разрешить production после успешного staging |
| Environment secrets | `DEPLOY_HOST`, `DEPLOY_USER` | SSH-адрес и пользователь соответствующего хоста |
| Environment secrets | `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` | Приватный ключ и заранее проверенная запись ключа сервера |
| Environment protection | Required reviewers для production | Подтверждение выпуска, если требуется |
| Сервер | `~/corporate-portal/.env` | База, JWT, локальный интерфейс Nginx и порт |
| Сервер | Авторизация GHCR на чтение | Скачивание приватных образов |

Workflow `deploy.yml` проверяет формат SSH-параметров и ключ хоста. Он передаёт файлы выпуска по SSH, запускает `deploy/rollout.sh`, мигрирует БД и проверяет доступность после обновления. Предыдущий SHA сохраняется до успешного smoke-теста. [Инструкция развёртывания и восстановления](deployment.md)

Сценарий `rollout.sh` проверен отдельно с локальными образами. При ошибке запуска Nginx восстановлены предыдущие образы и готовность API. Дамп восстановлен в отдельную БД с ревизией `0002` и четырьмя ролями.

## Локальный контроль конфигурации

```bash
actionlint
bash -n deploy/rollout.sh
cd deploy
docker compose config --quiet
docker compose up -d --wait --build
docker compose exec -T backend python -m app.cli seed-demo
```
