# Развёртывание

## Локальный Compose

Обычный запуск из исходников использует порт 8081. Поставка опубликованных образов в staging и демонстрационный production выполняется отдельным Windows CD. [Фактическая схема и результаты CI/CD](ci-cd.md)

Команды выполняются из `deploy`. Настройка окружения описана в [README](../README.md). PostgreSQL 17 использует том `postgres_data` и внутреннюю сеть Compose. Снаружи доступен только Nginx, по умолчанию на 127.0.0.1:8081. Python и Nginx работают под непривилегированными пользователями, штатный образ PostgreSQL запускает сам сервер базы от пользователя postgres.

```bash
docker compose config --quiet
docker compose up -d --wait --build
docker compose ps
docker compose logs -f --tail=100
curl -fsS http://127.0.0.1:8081/healthz
curl -fsS http://127.0.0.1:8081/api/ready
```

Контейнер БД проверяется `pg_isready`. Бэкенд перед стартом применяет Alembic и проверяет чтение таблицы ролей. Внешняя проверка обращается к API через Nginx. При перезапуске используйте `docker compose restart` или `docker compose stop` и `docker compose up -d --wait`. Стандартный запуск сохраняет том и записи базы.

Ревизия `0001` создаёт схему в новой или ранее созданной пустой базе, сохраняя посторонние таблицы. Ревизия `0002` добавляет роли и ограничения. Для базы с вручную созданными одноимёнными таблицами сначала нужна сверка схемы и отдельная миграция данных. Перед обновлением сделайте резервную копию.

## Ubuntu 24.04 LTS

Этот вариант предназначен для внешнего сервера и использует опциональный workflow SSH в основном репозитории. Внешний SSH и HTTPS пока не проверялись. Для staging и production подготовьте отдельные хосты или изолированные окружения.

1. Обновите пакеты Ubuntu. Создайте пользователя `portal-deploy` командой `sudo adduser portal-deploy`. Добавьте публичный ключ в его `~/.ssh/authorized_keys`, проверьте доступ во второй SSH-сессии, затем отключите вход root и парольный вход через конфигурацию sshd. Проверьте конфигурацию `sudo sshd -t` перед перезагрузкой службы SSH.
2. Установите Docker из [официального APT-репозитория](https://docs.docker.com/engine/install/ubuntu/). Нужны `docker-ce`, `docker-ce-cli`, `containerd.io`, `docker-buildx-plugin` и `docker-compose-plugin`. Проверьте `docker version` и `docker compose version`. Установите `curl`, `util-linux`, `nginx`, `certbot` и `python3-certbot-nginx`.
3. Настройте доступ пользователя к Docker, например `sudo usermod -aG docker portal-deploy`, и переподключитесь по SSH. Доступ к Docker эквивалентен административным полномочиям хоста. Используйте выделенного пользователя и ключ деплоя.
4. Ограничьте входящий трафик UFW. Разрешите действующий SSH-порт, HTTP и HTTPS. Проверьте вторую SSH-сессию и выполните `sudo ufw enable`. Порт Compose оставьте на `127.0.0.1`; PostgreSQL и Uvicorn остаются во внутренней сети Docker.
5. Создайте `~/corporate-portal/.env` по `.env.example` с правами `0600`. Укажите уникальные секреты и `DEMO_MODE=false`. Для частного GHCR настройте на сервере доступ на чтение пакетов, используя `docker login ghcr.io --password-stdin`. Создайте staging и production в GitHub Environments согласно [настройке CI/CD](ci-cd.md).
6. Для первого входа создайте администратора через контейнер текущего выпуска. Проверьте авторизацию и уберите открытый доступ к конфигурации и дампам.

## HTTPS

Привяжите DNS к серверу. Создайте отдельный виртуальный хост системного Nginx. Замените учебный домен своим.

```nginx
server {
    listen 80;
    server_name portal.example.org;
    client_max_body_size 256k;

    location / {
        proxy_pass http://127.0.0.1:8081;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

Проверьте `sudo nginx -t`, примените конфигурацию и выполните `sudo certbot --nginx --redirect -d portal.example.org`. Проверьте `sudo certbot renew --dry-run` и `curl -fsS https://portal.example.org/api/ready` со стороны клиента. HTTPS завершает системный Nginx. Клиент использует тот же origin для JWT-запросов.

## Резервная копия, восстановление и откат

Сделайте дамп и проверьте его каталог через `pg_restore -l`. Следующие команды показаны для Bash и проекта с открытым каталогом Compose.

```bash
umask 077
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > portal.dump
docker compose exec -T db sh -c 'pg_restore -l' < portal.dump
docker compose exec -T db sh -c 'createdb -U "$POSTGRES_USER" portal_restore'
docker compose exec -T db sh -c 'pg_restore --exit-on-error --no-owner -U "$POSTGRES_USER" -d portal_restore' < portal.dump
```

Проверьте восстановленную отдельную базу до смены `DB_NAME`. На релизном сервере используйте Compose-файлы активного выпуска, проект `portal` и его `--env-file`. Дамп содержит данные сотрудников, учётные хеши и сессии. Ограничьте доступ, храните отдельную защищённую копию и периодически проверяйте восстановление.

`rollout.sh` делает дамп перед миграцией, ждёт готовности контейнеров и проверяет маршруты через Nginx. При сбое он возвращает образы предыдущего активного выпуска. Автоматический откат рассчитан на совместимые миграции: во время переходного выпуска сначала добавляйте структуру, удаляйте старые поля в отдельном выпуске после проверки. При несовместимой миграции или повреждении данных остановите приём записей и восстановите дамп в отдельную БД по командам выше. Применение старого образа само по себе не восстанавливает данные.

Проверяйте `docker compose ps`, журнал приложения и Nginx, срок сертификата, свободное место и наличие свежих дампов. Секреты и тела запросов в журнале приложения не выводятся. Отдельные сервисы мониторинга и сбор ошибок для учебного стека не развёрнуты.
