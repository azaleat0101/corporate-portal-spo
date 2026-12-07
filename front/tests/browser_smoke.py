"""Run against an isolated Compose demo database. This creates demo records."""

import argparse
from datetime import datetime
from pathlib import Path
from time import perf_counter
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright


def exercise(browser, url, screenshots):
    page = browser.new_page(viewport={"width": 1440, "height": 1000}, base_url=url)
    code = uuid4().hex[:6]
    phone = f"+7 000 700-{datetime.now():%M-%S}-{int(code, 16) % 100:02d}"
    title = f"Встреча проектной команды {code}"
    comment = f"Записался на встречу {code}"
    department_name = f"Проектный отдел {code}"
    email = f"tester-{code}@portal.test"

    def capture(name, *, clip=None):
        if screenshots:
            page.screenshot(path=screenshots / f"{name}.png", clip=clip)

    def navigate(path, heading):
        page.goto(path)
        expect(page.get_by_role("heading", name=heading, exact=True)).to_be_visible()

    def login(role):
        navigate("/login", "Вход")
        page.get_by_label("Email").fill(f"{role}@portal.test")
        page.get_by_label("Пароль").fill("portal123")
        page.get_by_role("button", name="Войти", exact=True).click()
        expect(page.get_by_role("heading", name="Новости", exact=True)).to_be_visible()
        expect(page.locator(".news-card").first).to_be_visible()

    def logout():
        page.get_by_role("button", name="Выйти", exact=True).click()
        expect(page.get_by_role("heading", name="Вход", exact=True)).to_be_visible()

    def submit_leave(kind="vacation"):
        page.get_by_role("combobox").select_option(kind)
        page.get_by_label("Начало", exact=True).fill("2027-02-01")
        page.get_by_label("Окончание", exact=True).fill("2027-02-05")
        with page.expect_response(
            lambda response: response.url.endswith("/api/requests/leave")
        ) as sent:
            page.get_by_role("button", name="Отправить заявку", exact=True).click()
        assert sent.value.status == 201
        return sent.value.json()["id"]

    def approve(request_id, employee, action="approve"):
        navigate("/approvals", "Согласование")
        card = page.locator(f'[data-request-id="{request_id}"]')
        expect(card.get_by_text(employee, exact=False)).to_be_visible()
        card.get_by_label("Комментарий, если нужен").fill("Решение по итогам проверки")
        with page.expect_response(
            lambda response: response.url.endswith(
                f"/api/requests/{request_id}/{action}"
            )
        ) as result:
            card.get_by_role(
                "button", name="Одобрить" if action == "approve" else "Отклонить"
            ).click()
        assert result.value.status == 200
        expect(page.get_by_role("status").filter(has_text="Заявка")).to_be_visible()
        return result.value.json()

    navigate("/", "Вход")
    capture("21-01-login")
    page.get_by_label("Email").fill("employee@portal.test")
    page.get_by_label("Пароль").fill("incorrect")
    page.get_by_role("button", name="Войти", exact=True).click()
    expect(page.get_by_role("alert")).to_have_text("Неверный email или пароль")

    start = perf_counter()
    login("employee")
    load_ms = (perf_counter() - start) * 1000
    capture("21-02-news")
    page.route("**/api/news?*", lambda route: route.abort())
    navigate("/", "Новости")
    expect(page.get_by_role("alert")).to_contain_text("Нет связи с сервером")
    page.unroute("**/api/news?*")
    page.reload()
    expect(page.locator(".news-card").first).to_be_visible()
    page.locator(".news-card").first.click()
    with page.expect_response(
        lambda response: (
            response.request.method == "POST" and response.url.endswith("/comments")
        )
    ) as sent:
        page.get_by_placeholder("Напишите комментарий").fill(comment)
        page.get_by_role("button", name="Отправить", exact=True).click()
    assert sent.value.status == 201
    expect(page.get_by_text(comment, exact=True)).to_be_visible()
    capture("21-03-comment")

    navigate("/directory", "Сотрудники")
    page.get_by_label("Имя", exact=True).fill("Козлов")
    page.get_by_role("combobox").nth(0).select_option(label="Разработка")
    page.get_by_role("combobox").nth(1).select_option(label="Инженер")
    page.get_by_role("button", name="Найти", exact=True).click()
    expect(page.get_by_text("Найдено: 1")).to_be_visible()
    page.get_by_role("row").filter(has_text="Козлов Игорь").click()
    expect(
        page.get_by_role("complementary").get_by_text("employee@portal.test")
    ).to_be_visible()
    capture("21-04-directory")

    navigate("/requests", "Заявки")
    leave_id = submit_leave()
    sick_id = submit_leave("sick_leave")
    navigate("/requests?tab=profile", "Заявки")
    page.get_by_label("Новое значение").fill(phone)
    with page.expect_response(
        lambda response: response.url.endswith("/api/requests/profile-change")
    ) as sent:
        page.get_by_role("button", name="Отправить заявку", exact=True).click()
    assert sent.value.status == 201
    profile_id = sent.value.json()["id"]
    expect(page.get_by_text(phone, exact=False)).to_be_visible()
    capture("21-05-profile-request")
    navigate("/admin/users", "Недостаточно прав")
    status = page.evaluate("""async () => {
      const token = localStorage.getItem('portal_token');
      const response = await fetch('/api/requests', {headers: {Authorization: 'Bearer ' + token}});
      return response.status;
    }""")
    assert status == 403
    capture("21-08-forbidden")
    logout()

    login("head")
    page.get_by_role("button", name="Новая новость").click()
    page.get_by_label("Заголовок").fill(title)
    page.get_by_label("Текст", exact=True).fill(
        "Повестка встречи опубликована для сотрудников."
    )
    page.get_by_role("button", name="Опубликовать").click()
    page.get_by_role("link").filter(has_text=title).click()
    page.get_by_role("button", name="Редактировать").click()
    page.get_by_label("Заголовок").fill(f"{title} — обновлено")
    page.get_by_role("button", name="Сохранить", exact=True).click()
    expect(page.get_by_role("heading", name=f"{title} — обновлено")).to_be_visible()
    assert approve(leave_id, "Козлов Игорь")["status"] == "approved"
    assert approve(sick_id, "Козлов Игорь", "reject")["status"] == "rejected"
    assert approve(profile_id, "Козлов Игорь")["status"] == "approved"
    capture("21-06-approval")
    navigate("/requests", "Заявки")
    head_item = submit_leave()
    admin_item = submit_leave("sick_leave")
    logout()

    login("senior")
    assert approve(head_item, "Петров Алексей")["status"] == "approved"
    logout()

    login("employee")
    navigate("/profile", "Мой профиль")
    expect(page.locator(".profile-grid").get_by_text(phone, exact=True)).to_be_visible()
    page.reload()
    expect(page.locator(".profile-grid").get_by_text(phone, exact=True)).to_be_visible()
    capture("21-07-profile-updated")
    before = page.evaluate("async () => (await fetch('/api/ready')).status")
    assert before == 200
    logout()

    login("admin")
    assert approve(admin_item, "Петров Алексей")["status"] == "approved"
    navigate("/admin/users", "Учётные записи")
    page.get_by_label("Название отдела").fill(department_name)
    page.get_by_role("button", name="Добавить отдел").click()
    expect(page.get_by_text("Отдел сохранён.")).to_be_visible()
    user_form = page.locator("form").first
    user_form.get_by_label("ФИО").fill(f"Тестовый сотрудник {code}")
    user_form.get_by_label("Email").fill(email)
    user_form.get_by_label("Пароль").fill("temporaryDemo123")
    user_form.get_by_label("Должность").fill("Координатор проекта")
    user_form.get_by_role("combobox").nth(0).select_option("department_head")
    user_form.get_by_role("combobox").nth(1).select_option(label=department_name)
    user_form.get_by_role("combobox").nth(2).select_option(label="Петров Алексей")
    user_form.get_by_role("button", name="Добавить сотрудника").click()
    person = page.get_by_role("row").filter(has_text=email)
    expect(person).to_be_visible()
    department = page.get_by_role("row").filter(has_text=department_name).last
    department.get_by_role("button", name="Изменить").click()
    page.get_by_role("combobox").last.select_option(label=f"Тестовый сотрудник {code}")
    page.get_by_role("button", name="Сохранить отдел").click()
    expect(department).to_contain_text(f"Тестовый сотрудник {code}")
    department.get_by_role("button", name="Изменить").click()
    page.get_by_role("combobox").last.select_option("")
    page.get_by_role("button", name="Сохранить отдел").click()
    expect(department).not_to_contain_text(f"Тестовый сотрудник {code}")
    person.get_by_role("button", name="Изменить").click()
    user_form.get_by_role("combobox").nth(3).select_option("false")
    user_form.get_by_role("button", name="Сохранить сотрудника").click()
    expect(person.get_by_role("button", name="Изменить (отключена)")).to_be_visible()
    navigate("/approvals", "Согласование")
    page.get_by_role("button", name="Все заявки").click()
    expect(page.locator(".request-card").first).to_be_visible()
    if screenshots:
        page.goto("/api/ready")
        expect(page.get_by_text('"status":"ready"', exact=False)).to_be_visible()
        capture("27-01-ready", clip={"x": 0, "y": 0, "width": 840, "height": 105})
    print(
        f"PASS browser={browser.version} profile_request={profile_id} phone={phone} first_flow_ms={load_ms:.0f}"
    )
    page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8081")
    parser.add_argument(
        "--channel", choices=("chrome", "msedge", "chromium"), default="chromium"
    )
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with (
        sync_playwright() as playwright,
        playwright.chromium.launch(channel=args.channel) as browser,
    ):
        exercise(browser, args.url, args.screenshots)


if __name__ == "__main__":
    main()
