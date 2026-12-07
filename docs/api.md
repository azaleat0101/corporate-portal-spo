# REST API

URL операций начинается с `/api` при использовании Nginx. При прямом запуске Uvicorn без `--root-path` пути начинаются с `/auth`, `/news` и других групп. Интерактивная документация доступна в `/api/docs`.

| HTTP-метод | Эндпоинт | Назначение | Параметры | Доступные роли | Ответ |
|---|---|---|---|---|---|
| POST | /auth/login | Вход по email | `email`, `password` | Все | 200, JWT и пользователь |
| GET | /auth/me | Собственный профиль | Bearer JWT | Все роли | 200, карточка |
| POST | /auth/logout | Отзыв текущей сессии | Bearer JWT | Все роли | 204 |
| GET | /users | Рабочий справочник | `search`, `department_id`, `position`, `page`, `page_size`; `include_inactive` для администратора | Все роли | 200, страница карточек |
| GET | /users/{id} | Карточка сотрудника | ID, отключённые доступны администратору | Все роли | 200, карточка |
| POST | /users | Создать пользователя | `full_name`, `email`, `password`, `role`, `phone?`, `position?`, `department_id?`, `manager_id?` | Администратор | 201, карточка |
| PATCH | /users/{id} | Изменить учётную запись | ID и отдельные поля, в том числе `is_active`, кроме пароля | Администратор | 200, карточка |
| GET | /departments | Выдать каталог отделов | — | Все роли | 200, массив |
| POST | /departments | Создать отдел | `name` | Администратор | 201, отдел |
| PATCH | /departments/{id} | Изменить отдел и назначить руководителя | ID, `name`, `head_id?` | Администратор | 200, отдел |
| DELETE | /departments/{id} | Удалить отдел без сотрудников | ID | Администратор | 204 |
| GET | /positions | Список должностей в справочнике | — | Все роли | 200, массив строк |
| GET | /news | Лента, новые сверху | `page`, `page_size` | Все роли | 200, страница новостей |
| POST | /news | Публикация | `title`, `content` | Руководители, администратор | 201, новость |
| GET | /news/{id} | Новость с комментариями | ID | Все роли | 200, новость |
| PATCH | /news/{id} | Изменение новости | ID, `title`, `content` | Руководители, администратор | 200, новость |
| DELETE | /news/{id} | Удаление новости с комментариями | ID | Руководители, администратор | 204 |
| GET | /news/{id}/comments | Комментарии новости | ID новости | Все роли | 200, массив |
| POST | /news/{id}/comments | Добавить комментарий | ID новости, `content` | Все роли | 201, комментарий |
| DELETE | /comments/{id} | Удаление комментария | ID комментария | Автор или администратор | 204 |
| GET | /requests/mine | Собственные заявки | — | Все роли | 200, массив |
| GET | /requests/inbox | Заявки, ожидающие решения | — | Руководители и администратор | 200, массив |
| GET | /requests | История системы | `status?`, `page`, `page_size` | Администратор | 200, страница заявок |
| POST | /requests/leave | Подать заявку на отсутствие | `leave_type`, `start_date`, `end_date` | Все роли | 201, заявка |
| POST | /requests/profile-change | Подать заявку на изменение профиля | `field_name`, `new_value` | Все роли | 201, заявка |
| POST | /requests/{id}/approve | Одобрить заявку | ID, `comment?` | Назначенный руководитель или администратор | 200, заявка |
| POST | /requests/{id}/reject | Отклонить заявку | ID, `comment?` | Назначенный руководитель или администратор | 200, заявка |
| GET | /health | Доступность API | — | Без входа | 200, `{"status":"ok"}` |
| GET | /ready | Готовность API и БД | — | Без входа | 200 или 503 |

Постраничный ответ имеет поля `items`, `total`, `page` и `page_size`. Размер страницы ограничен сотней. В справочник входят рабочие контакты. История заявок, хеши паролей и данные сессий в ответе справочника отсутствуют.

### Пример подачи заявки

```http
POST /api/requests/profile-change
Authorization: Bearer <JWT сотрудника>
Content-Type: application/json

{"field_name":"phone","new_value":"+7 000 111-22-33"}
```

В ответе HTTP 201 ожидаются `status: "pending"`, `employee_id`, `approver_id`, `created_at`, `decided_at: null` и объект `profile_change` с полями `field_name`, `old_value` и `new_value`. Для отпуска используется `{"leave_type":"vacation","start_date":"2027-02-01","end_date":"2027-02-05"}`.

```http
POST /api/requests/123/approve
Authorization: Bearer <JWT согласующего>
Content-Type: application/json

{"comment":"Согласовано"}
```

Ответ HTTP 200 содержит `status: "approved"`, дату решения и `decided_by_id`. В профиле сотрудника новый телефон доступен через `GET /api/auth/me`. Повторное решение возвращает 409, чужой согласующий получает 403. При истёкшем JWT ответ 401 содержит `WWW-Authenticate: Bearer`. Ошибки 400, 403, 404 и 409 имеют строковое поле `detail`, ошибки валидации 422 — массив с `loc`, `msg` и `type`.
