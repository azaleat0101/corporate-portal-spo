# CI/CD

```mermaid
flowchart LR
    A["Push / PR"] --> B["Ruff и pytest с PostgreSQL 17"]
    A --> C["npm ci, ESLint, audit и Vite build"]
    B --> D["Docker Compose + Nginx + Playwright"]
    C --> D
    D -->|main| E["Сохранение проверенных образов"]
    E --> F["GHCR с тегом SHA"]
    F -->|включено| G["Staging через SSH"]
    G -->|включено| H["Production через SSH"]
    G --> I["При сбое предыдущие образы"]
    H --> I
```

Workflow `.github/workflows/ci.yml` запускается для push и pull request в `main` и `dev`, а также вручную. Jobs `backend` и `frontend` идут параллельно. Backend применяет Alembic к отдельной PostgreSQL 17 и выгружает JUnit XML. Frontend ставит зависимости по lock-файлу, запускает ESLint и npm audit, собирает Vite. Затем Compose поднимает контейнеры, проверяются SPA, 401 и API через Nginx, повторная загрузка демоданных и браузерные сценарии. Логи и состояния контейнеров выводятся даже при падении проверки.

Успешная сборка `main` сохраняет проверенные образы в короткоживущий артефакт. Job `publish` загружает его и присваивает обоим образам тег полного commit SHA. GHCR получает только уже проверенные образы. Право `packages: write` имеет job публикации; остальные jobs используют чтение репозитория. Соответствие workflow семантике GitHub проверяется отдельно от запуска на GitHub. [Публикация Docker-образов в GitHub Container Registry](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images).

## Включение внешнего обновления

| Где | Настройка | Назначение |
|---|---|---|
| Repository variables | `ENABLE_STAGING_DEPLOY=true` | Разрешить деплой после публикации SHA |
| Repository variables | `ENABLE_PRODUCTION_DEPLOY=true` | Разрешить production после успешного staging |
| Environment secrets | `DEPLOY_HOST`, `DEPLOY_USER` | SSH-адрес и пользователь соответствующего хоста |
| Environment secrets | `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` | Приватный ключ и заранее проверенная запись ключа сервера |
| Environment protection | Required reviewers для production | Подтверждение выпуска, если требуется |
| Сервер | `~/corporate-portal/.env` | База, JWT, локальный интерфейс Nginx и порт |
| Сервер | Авторизация GHCR на чтение | Скачивание приватных образов |

Workflow `deploy.yml` проверяет формат SSH-параметров и использует строгую проверку ключа хоста. Он передаёт файлы выпуска по SSH, запускает `deploy/rollout.sh`, мигрирует БД и проверяет доступность после обновления. Предыдущий SHA сохраняется до успешного smoke-теста. Резервное копирование и сценарий восстановления описаны в [инструкции развёртывания](deployment.md). Файлы GitHub Actions подготовлены локально. Для выполнения GHCR и SSH-деплоя нужны запуск workflow в GitHub и настроенные окружения.

Файлы workflow прошли `actionlint`. В отдельном локальном Compose-проекте запущен `rollout.sh` с двумя тестовыми SHA и локальными образами. Первый выпуск прошёл проверки. У второго намеренно задан отсутствующий пользователь Nginx. Запуск завершился ошибкой, скрипт вернул обе службы на первый выпуск, сохранил его активный SHA и повторно получил `{"status":"ready"}` через Nginx. Дамп перед обновлением восстановлен в отдельную БД. Проверены ревизия 0002 и четыре роли.

## Локальный контроль конфигурации

```bash
actionlint
bash -n deploy/rollout.sh
cd deploy
docker compose config --quiet
docker compose up -d --wait --build
docker compose exec -T backend python -m app.cli seed-demo
```
