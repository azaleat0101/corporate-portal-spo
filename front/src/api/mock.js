import { DEMO_PASSWORD } from '../demoAccounts'
import { PROFILE_FIELDS, ROLE_LABEL, ROLES } from '../domain'
import { ApiError } from './errors'
import { getToken } from './storage'

// Временная замена backend. Пароли здесь лежат открытым текстом только в браузере,
// чтобы можно было войти без сервера. На сервере их нужно хранить как bcrypt-хеш.
const DB_KEY = 'portal_mock_db_v1'
const NEWS_ROLES = ['department_head', 'senior_manager', 'admin']

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function shiftDate(days, hours) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  if (hours !== undefined) date.setHours(hours, 15, 0, 0)
  return date
}

function daysAgo(days, hours = 10) {
  return shiftDate(-days, hours).toISOString()
}

function isoDate(offset) {
  const date = shiftDate(offset)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function text(value) {
  return String(value ?? '').trim()
}

function nextId(items) {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1
}

function employee(partial) {
  return {
    password: DEMO_PASSWORD,
    phone: '',
    position: '',
    department_id: null,
    manager_id: null,
    is_active: true,
    created_at: daysAgo(90),
    updated_at: daysAgo(3),
    ...partial,
  }
}

function seed() {
  return {
    departments: [
      { id: 1, name: 'Разработка', head_id: 3 },
      { id: 2, name: 'Кадры', head_id: 4 },
      { id: 3, name: 'Финансы', head_id: 5 },
      { id: 4, name: 'Маркетинг', head_id: 6 },
    ],
    users: [
      employee({
        id: 1,
        full_name: 'Орлов Павел Андреевич',
        email: 'admin@portal.test',
        phone: '+7 495 100-00-01',
        position: 'Администратор',
        role: 'admin',
      }),
      employee({
        id: 2,
        full_name: 'Иванова Мария Сергеевна',
        email: 'senior@portal.test',
        phone: '+7 495 100-00-02',
        position: 'Генеральный директор',
        role: 'senior_manager',
      }),
      employee({
        id: 3,
        full_name: 'Петров Алексей Дмитриевич',
        email: 'head@portal.test',
        phone: '+7 495 100-10-03',
        position: 'Руководитель отдела разработки',
        role: 'department_head',
        department_id: 1,
        manager_id: 2,
      }),
      employee({
        id: 4,
        full_name: 'Смирнова Ольга Игоревна',
        email: 'hr@portal.test',
        phone: '+7 495 100-20-04',
        position: 'Руководитель отдела кадров',
        role: 'department_head',
        department_id: 2,
        manager_id: 2,
      }),
      employee({
        id: 5,
        full_name: 'Волкова Елена Викторовна',
        email: 'finance@portal.test',
        phone: '+7 495 100-30-05',
        position: 'Руководитель финансового отдела',
        role: 'department_head',
        department_id: 3,
        manager_id: 2,
      }),
      employee({
        id: 6,
        full_name: 'Соколов Никита Романович',
        email: 'market@portal.test',
        phone: '+7 495 100-40-06',
        position: 'Руководитель отдела маркетинга',
        role: 'department_head',
        department_id: 4,
        manager_id: 2,
      }),
      employee({
        id: 7,
        full_name: 'Козлов Игорь Павлович',
        email: 'employee@portal.test',
        phone: '+7 495 110-07-07',
        position: 'Инженер-программист',
        role: 'employee',
        department_id: 1,
        manager_id: 3,
      }),
      employee({
        id: 8,
        full_name: 'Новикова Анна Сергеевна',
        email: 'anna@portal.test',
        phone: '+7 495 110-08-08',
        position: 'Инженер-программист',
        role: 'employee',
        department_id: 1,
        manager_id: 3,
      }),
      employee({
        id: 9,
        full_name: 'Белов Дмитрий Олегович',
        email: 'dmitry@portal.test',
        phone: '+7 495 110-09-09',
        position: 'Тестировщик',
        role: 'employee',
        department_id: 1,
        manager_id: 3,
      }),
      employee({
        id: 10,
        full_name: 'Кузнецова Ирина Михайловна',
        email: 'irina@portal.test',
        phone: '+7 495 120-10-10',
        position: 'Специалист по кадрам',
        role: 'employee',
        department_id: 2,
        manager_id: 4,
      }),
      employee({
        id: 11,
        full_name: 'Морозов Сергей Алексеевич',
        email: 'sergey@portal.test',
        phone: '+7 495 130-11-11',
        position: 'Бухгалтер',
        role: 'employee',
        department_id: 3,
        manager_id: 5,
      }),
      employee({
        id: 12,
        full_name: 'Лебедева Татьяна Юрьевна',
        email: 'tatiana@portal.test',
        phone: '+7 495 140-12-12',
        position: 'Маркетолог',
        role: 'employee',
        department_id: 4,
        manager_id: 6,
      }),
    ],
    news: [
      {
        id: 1,
        title: 'График отпусков на лето',
        content:
          'Просьба до пятницы отправить руководителю желаемые даты летнего отпуска. Согласование идёт заявкой в портале, отдельные бумажные заявления больше не нужны.\n\nЕсли даты пересекаются внутри команды, руководитель предложит сдвиг и напишет об этом в комментарии к заявке.',
        author_id: 3,
        created_at: daysAgo(2, 9),
        updated_at: daysAgo(2, 9),
      },
      {
        id: 2,
        title: 'Обновление регламента удалённой работы',
        content:
          'С понедельника удалённый день согласуется заранее, не позднее чем за сутки. В регламенте уточнены часы, когда сотрудник на связи, и короткий отчёт в конце дня.\n\nТекст регламента есть у руководителей отделов.',
        author_id: 2,
        created_at: daysAgo(1, 12),
        updated_at: daysAgo(1, 12),
      },
      {
        id: 3,
        title: 'Проверьте руководителя в профиле',
        content:
          'Заявки на отпуск и изменение данных уходят непосредственному руководителю. Если в профиле руководитель не указан, заявку сможет разобрать только администратор.\n\nНапишите в отдел кадров, если связка в справочнике неверная.',
        author_id: 4,
        created_at: daysAgo(6, 11),
        updated_at: daysAgo(6, 11),
      },
      {
        id: 4,
        title: 'Корпоративное обучение в декабре',
        content:
          'Открыта запись на короткий курс по рабочей переписке и на воркшоп по постановке задач. Мест немного, запись собирают руководители отделов до конца недели.',
        author_id: 6,
        created_at: daysAgo(0, 8),
        updated_at: daysAgo(0, 8),
      },
      {
        id: 5,
        title: 'Плановые работы портала',
        content:
          'В субботу с 22:00 до 23:00 портал может не открываться: обновляем сервер базы данных. Заявки, отправленные заранее, сохранятся. Если после работ страница не загрузится, обновите её через несколько минут.',
        author_id: 1,
        created_at: daysAgo(12, 16),
        updated_at: daysAgo(12, 16),
      },
    ],
    comments: [
      {
        id: 1,
        news_id: 1,
        author_id: 7,
        content: 'Можно ли разбить отпуск на две части?',
        created_at: daysAgo(2, 14),
      },
      {
        id: 2,
        news_id: 1,
        author_id: 3,
        content: 'Да, двумя заявками. Главное, чтобы не пересекались дежурства команды.',
        created_at: daysAgo(2, 16),
      },
      {
        id: 3,
        news_id: 2,
        author_id: 8,
        content: 'Подскажите, относится ли это к дням на больничном?',
        created_at: daysAgo(1, 15),
      },
      {
        id: 4,
        news_id: 4,
        author_id: 12,
        content: 'Запишите, пожалуйста, отдел маркетинга на воркшоп.',
        created_at: daysAgo(0, 10),
      },
    ],
    requests: [
      {
        id: 1,
        employee_id: 7,
        approver_id: 3,
        type: 'leave',
        status: 'pending',
        comment: null,
        created_at: daysAgo(1, 11),
        decided_at: null,
        leave: { leave_type: 'vacation', start_date: isoDate(14), end_date: isoDate(28) },
        profile_change: null,
      },
      {
        id: 2,
        employee_id: 8,
        approver_id: 3,
        type: 'leave',
        status: 'approved',
        comment: 'Выздоравливайте.',
        created_at: daysAgo(12, 9),
        decided_at: daysAgo(11, 18),
        leave: { leave_type: 'sick_leave', start_date: isoDate(-10), end_date: isoDate(-6) },
        profile_change: null,
      },
      {
        id: 3,
        employee_id: 9,
        approver_id: 3,
        type: 'profile_change',
        status: 'rejected',
        comment: 'Укажите корпоративный номер, личный телефон в справочник не ставим.',
        created_at: daysAgo(5, 13),
        decided_at: daysAgo(3, 10),
        leave: null,
        profile_change: {
          field_name: 'phone',
          old_value: '+7 495 110-09-09',
          new_value: '+7 903 000-00-00',
        },
      },
      {
        id: 4,
        employee_id: 10,
        approver_id: 4,
        type: 'profile_change',
        status: 'pending',
        comment: null,
        created_at: daysAgo(2, 15),
        decided_at: null,
        leave: null,
        profile_change: {
          field_name: 'position',
          old_value: 'Специалист по кадрам',
          new_value: 'Ведущий специалист по кадрам',
        },
      },
      {
        id: 5,
        employee_id: 11,
        approver_id: 5,
        type: 'leave',
        status: 'pending',
        comment: null,
        created_at: daysAgo(0, 9),
        decided_at: null,
        leave: { leave_type: 'vacation', start_date: isoDate(5), end_date: isoDate(12) },
        profile_change: null,
      },
      {
        id: 6,
        employee_id: 7,
        approver_id: 3,
        type: 'leave',
        status: 'approved',
        comment: null,
        created_at: daysAgo(50, 10),
        decided_at: daysAgo(40, 12),
        leave: { leave_type: 'vacation', start_date: isoDate(-40), end_date: isoDate(-26) },
        profile_change: null,
      },
      {
        id: 7,
        employee_id: 3,
        approver_id: 2,
        type: 'leave',
        status: 'pending',
        comment: null,
        created_at: daysAgo(1, 17),
        decided_at: null,
        leave: { leave_type: 'vacation', start_date: isoDate(30), end_date: isoDate(37) },
        profile_change: null,
      },
    ],
  }
}

function load() {
  const raw = localStorage.getItem(DB_KEY)
  if (raw) {
    try {
      return JSON.parse(raw)
    } catch {
      // Повреждённые демо-данные пересоздаём ниже.
    }
  }
  const db = seed()
  save(db)
  return db
}

function save(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db))
}

export function resetMockDb() {
  localStorage.removeItem(DB_KEY)
}

function requireUser(db) {
  const token = getToken()
  if (!token?.startsWith('mock.')) {
    throw new ApiError(401, 'Требуется авторизация')
  }
  const id = Number(token.slice(5))
  const user = db.users.find((item) => item.id === id && item.is_active)
  if (!user) throw new ApiError(401, 'Сессия недействительна')
  return user
}

function publicUser(db, user) {
  const department = db.departments.find((item) => item.id === user.department_id)
  const manager = db.users.find((item) => item.id === user.manager_id)
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone || '',
    position: user.position || '',
    role: user.role,
    role_name: ROLE_LABEL[user.role] || user.role,
    department_id: user.department_id,
    department_name: department?.name || null,
    manager_id: user.manager_id,
    manager_name: manager?.full_name || null,
    is_active: user.is_active,
  }
}

function publicComment(db, comment) {
  const author = db.users.find((item) => item.id === comment.author_id)
  return {
    id: comment.id,
    news_id: comment.news_id,
    author_id: comment.author_id,
    author_name: author?.full_name || 'Сотрудник',
    content: comment.content,
    created_at: comment.created_at,
  }
}

function publicNews(db, news, withComments) {
  const author = db.users.find((item) => item.id === news.author_id)
  const comments = db.comments
    .filter((item) => item.news_id === news.id)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  return {
    id: news.id,
    title: news.title,
    content: news.content,
    author_id: news.author_id,
    author_name: author?.full_name || 'Сотрудник',
    created_at: news.created_at,
    updated_at: news.updated_at,
    comments_count: comments.length,
    ...(withComments ? { comments: comments.map((item) => publicComment(db, item)) } : {}),
  }
}

function publicRequest(db, request) {
  const employee = db.users.find((item) => item.id === request.employee_id)
  const approver = db.users.find((item) => item.id === request.approver_id)
  const card = employee ? publicUser(db, employee) : null
  return {
    id: request.id,
    employee_id: request.employee_id,
    employee_name: employee?.full_name || 'Сотрудник',
    employee_position: card?.position || '',
    employee_department: card?.department_name || null,
    approver_id: request.approver_id,
    approver_name: approver?.full_name || null,
    type: request.type,
    status: request.status,
    comment: request.comment,
    created_at: request.created_at,
    decided_at: request.decided_at,
    leave: request.leave,
    profile_change: request.profile_change,
  }
}

function paginate(items, query, fallback) {
  const page = Math.max(1, Number.parseInt(query.get('page') || '1', 10) || 1)
  const pageSize = Math.max(1, Number.parseInt(query.get('page_size') || String(fallback), 10) || fallback)
  const start = (page - 1) * pageSize
  return {
    items: items.slice(start, start + pageSize),
    total: items.length,
    page,
    page_size: pageSize,
  }
}

function assertNewsEditor(user) {
  if (!NEWS_ROLES.includes(user.role)) {
    throw new ApiError(403, 'Публиковать новости могут руководители и администратор')
  }
}

function findNews(db, id) {
  const news = db.news.find((item) => item.id === id)
  if (!news) throw new ApiError(404, 'Новость не найдена')
  return news
}

function login(db, body) {
  const email = text(body?.email).toLowerCase()
  const password = String(body?.password || '')
  const user = db.users.find((item) => item.email.toLowerCase() === email)
  if (!user || user.password !== password) {
    throw new ApiError(401, 'Неверный email или пароль')
  }
  if (!user.is_active) throw new ApiError(403, 'Учётная запись отключена')
  return {
    access_token: `mock.${user.id}`,
    token_type: 'bearer',
    user: publicUser(db, user),
  }
}

function listUsers(db, query) {
  const search = text(query.get('search')).toLowerCase()
  const departmentId = query.get('department_id')
  const position = text(query.get('position'))
  let users = [...db.users]
  if (search) users = users.filter((item) => item.full_name.toLowerCase().includes(search))
  if (departmentId) users = users.filter((item) => String(item.department_id) === departmentId)
  if (position) users = users.filter((item) => item.position === position)
  users.sort((a, b) => a.full_name.localeCompare(b.full_name, 'ru'))
  const page = paginate(users, query, 20)
  return { ...page, items: page.items.map((item) => publicUser(db, item)) }
}

function createUser(db, actor, body) {
  if (actor.role !== 'admin') throw new ApiError(403, 'Создавать сотрудников может только администратор')
  const fullName = text(body.full_name)
  const email = text(body.email).toLowerCase()
  const password = String(body.password || '')
  const role = body.role
  if (!fullName || !email || !password || !role) {
    throw new ApiError(400, 'Заполните ФИО, email, пароль и роль')
  }
  if (!email.includes('@')) throw new ApiError(400, 'Укажите корректный email')
  if (password.length < 6) throw new ApiError(400, 'Пароль должен быть не короче 6 символов')
  if (!ROLES.includes(role)) throw new ApiError(400, 'Неизвестная роль')
  if (db.users.some((item) => item.email.toLowerCase() === email)) {
    throw new ApiError(400, 'Сотрудник с таким email уже есть')
  }

  const departmentId = body.department_id ? Number(body.department_id) : null
  const managerId = body.manager_id ? Number(body.manager_id) : null
  if (departmentId && !db.departments.some((item) => item.id === departmentId)) {
    throw new ApiError(400, 'Отдел не найден')
  }
  if (managerId && !db.users.some((item) => item.id === managerId)) {
    throw new ApiError(400, 'Руководитель не найден')
  }

  const user = employee({
    id: nextId(db.users),
    full_name: fullName,
    email,
    password,
    phone: text(body.phone),
    position: text(body.position),
    role,
    department_id: departmentId,
    manager_id: managerId,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
  db.users.push(user)
  if (role === 'department_head' && departmentId) {
    const department = db.departments.find((item) => item.id === departmentId)
    if (department && !department.head_id) department.head_id = user.id
  }
  return publicUser(db, user)
}

function readNewsText(body) {
  const title = text(body.title)
  const content = text(body.content)
  if (!title || !content) throw new ApiError(400, 'Заполните заголовок и текст')
  if (title.length > 200) throw new ApiError(400, 'Заголовок не длиннее 200 символов')
  return { title, content }
}

function createNews(db, user, body) {
  assertNewsEditor(user)
  const { title, content } = readNewsText(body)
  const now = new Date().toISOString()
  const news = {
    id: nextId(db.news),
    title,
    content,
    author_id: user.id,
    created_at: now,
    updated_at: now,
  }
  db.news.push(news)
  return publicNews(db, news, true)
}

function updateNews(db, user, id, body) {
  assertNewsEditor(user)
  const news = findNews(db, id)
  const { title, content } = readNewsText(body)
  news.title = title
  news.content = content
  news.updated_at = new Date().toISOString()
  return publicNews(db, news, true)
}

function deleteNews(db, user, id) {
  assertNewsEditor(user)
  const index = db.news.findIndex((item) => item.id === id)
  if (index === -1) throw new ApiError(404, 'Новость не найдена')
  db.news.splice(index, 1)
  db.comments = db.comments.filter((item) => item.news_id !== id)
  return { ok: true }
}

function createComment(db, user, newsId, body) {
  findNews(db, newsId)
  const content = text(body.content)
  if (!content) throw new ApiError(400, 'Введите текст комментария')
  if (content.length > 2000) throw new ApiError(400, 'Комментарий слишком длинный')
  db.comments.push({
    id: nextId(db.comments),
    news_id: newsId,
    author_id: user.id,
    content,
    created_at: new Date().toISOString(),
  })
  return publicNews(db, findNews(db, newsId), true)
}

function deleteComment(db, user, id) {
  const comment = db.comments.find((item) => item.id === id)
  if (!comment) throw new ApiError(404, 'Комментарий не найден')
  if (comment.author_id !== user.id && user.role !== 'admin') {
    throw new ApiError(403, 'Удалить комментарий может автор или администратор')
  }
  db.comments = db.comments.filter((item) => item.id !== id)
  return { ok: true }
}

function sortedRequests(items) {
  return [...items].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
}

function createLeave(db, user, body) {
  const leaveType = body.leave_type
  const startDate = text(body.start_date)
  const endDate = text(body.end_date)
  if (!['vacation', 'sick_leave'].includes(leaveType)) {
    throw new ApiError(400, 'Выберите тип: отпуск или больничный')
  }
  if (!startDate || !endDate) throw new ApiError(400, 'Укажите даты начала и окончания')
  if (endDate < startDate) {
    throw new ApiError(400, 'Дата окончания не может быть раньше даты начала')
  }
  const request = {
    id: nextId(db.requests),
    employee_id: user.id,
    approver_id: user.manager_id,
    type: 'leave',
    status: 'pending',
    comment: null,
    created_at: new Date().toISOString(),
    decided_at: null,
    leave: { leave_type: leaveType, start_date: startDate, end_date: endDate },
    profile_change: null,
  }
  db.requests.push(request)
  return publicRequest(db, request)
}

function createProfileChange(db, user, body) {
  const fieldName = body.field_name
  const newValue = text(body.new_value)
  if (!PROFILE_FIELDS.includes(fieldName)) throw new ApiError(400, 'Это поле нельзя изменить заявкой')
  if (!newValue) throw new ApiError(400, 'Введите новое значение')
  const oldValue = text(user[fieldName])
  if (oldValue === newValue) throw new ApiError(400, 'Новое значение совпадает с текущим')
  const request = {
    id: nextId(db.requests),
    employee_id: user.id,
    approver_id: user.manager_id,
    type: 'profile_change',
    status: 'pending',
    comment: null,
    created_at: new Date().toISOString(),
    decided_at: null,
    leave: null,
    profile_change: { field_name: fieldName, old_value: oldValue, new_value: newValue },
  }
  db.requests.push(request)
  return publicRequest(db, request)
}

function decide(db, user, id, action, body) {
  const request = db.requests.find((item) => item.id === id)
  if (!request) throw new ApiError(404, 'Заявка не найдена')
  if (request.status !== 'pending') throw new ApiError(400, 'Заявка уже рассмотрена')
  const isAssignee = request.approver_id === user.id
  if (!isAssignee && user.role !== 'admin') {
    throw new ApiError(403, 'Эту заявку может согласовать её руководитель или администратор')
  }
  request.status = action === 'approve' ? 'approved' : 'rejected'
  request.comment = text(body?.comment) || null
  request.decided_at = new Date().toISOString()
  if (action === 'approve' && request.type === 'profile_change' && request.profile_change) {
    const employee = db.users.find((item) => item.id === request.employee_id)
    const field = request.profile_change.field_name
    if (employee && PROFILE_FIELDS.includes(field)) {
      employee[field] = request.profile_change.new_value
      employee.updated_at = request.decided_at
    }
  }
  return publicRequest(db, request)
}

function dispatch(db, method, pathname, query, body = {}) {
  if (method === 'POST' && pathname === '/auth/login') return login(db, body)
  if (method === 'POST' && pathname === '/auth/logout') return { ok: true }

  const user = requireUser(db)

  if (method === 'GET' && pathname === '/auth/me') return publicUser(db, user)
  if (method === 'GET' && pathname === '/departments') {
    return db.departments.map((department) => ({
      id: department.id,
      name: department.name,
      head_id: department.head_id,
      head_name: db.users.find((item) => item.id === department.head_id)?.full_name || null,
    }))
  }
  if (method === 'GET' && pathname === '/positions') {
    return [...new Set(db.users.map((item) => item.position).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'ru'),
    )
  }
  if (method === 'GET' && pathname === '/users') return listUsers(db, query)
  if (method === 'POST' && pathname === '/users') return createUser(db, user, body)

  const userMatch = pathname.match(/^\/users\/(\d+)$/)
  if (method === 'GET' && userMatch) {
    const found = db.users.find((item) => item.id === Number(userMatch[1]))
    if (!found) throw new ApiError(404, 'Сотрудник не найден')
    return publicUser(db, found)
  }

  if (method === 'GET' && pathname === '/news') {
    const news = [...db.news].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    const page = paginate(news, query, 10)
    return { ...page, items: page.items.map((item) => publicNews(db, item, false)) }
  }
  if (method === 'POST' && pathname === '/news') return createNews(db, user, body)

  const newsMatch = pathname.match(/^\/news\/(\d+)$/)
  if (newsMatch && method === 'GET') return publicNews(db, findNews(db, Number(newsMatch[1])), true)
  if (newsMatch && method === 'PATCH') return updateNews(db, user, Number(newsMatch[1]), body)
  if (newsMatch && method === 'DELETE') return deleteNews(db, user, Number(newsMatch[1]))

  const commentMatch = pathname.match(/^\/news\/(\d+)\/comments$/)
  if (commentMatch && method === 'POST') return createComment(db, user, Number(commentMatch[1]), body)

  const deleteCommentMatch = pathname.match(/^\/comments\/(\d+)$/)
  if (deleteCommentMatch && method === 'DELETE') return deleteComment(db, user, Number(deleteCommentMatch[1]))

  if (method === 'GET' && pathname === '/requests/mine') {
    return sortedRequests(db.requests.filter((item) => item.employee_id === user.id)).map((item) =>
      publicRequest(db, item),
    )
  }
  if (method === 'GET' && pathname === '/requests/inbox') {
    let items = db.requests.filter((item) => item.status === 'pending')
    if (user.role !== 'admin') items = items.filter((item) => item.approver_id === user.id)
    return sortedRequests(items).map((item) => publicRequest(db, item))
  }
  if (method === 'POST' && pathname === '/requests/leave') return createLeave(db, user, body)
  if (method === 'POST' && pathname === '/requests/profile-change') return createProfileChange(db, user, body)

  const decisionMatch = pathname.match(/^\/requests\/(\d+)\/(approve|reject)$/)
  if (decisionMatch && method === 'POST') {
    return decide(db, user, Number(decisionMatch[1]), decisionMatch[2], body)
  }

  throw new ApiError(404, 'Маршрут не найден')
}

export async function mockRequest(path, { method = 'GET', body } = {}) {
  await wait(240)
  const url = new URL(path, 'http://portal.local')
  const db = load()
  const result = dispatch(db, method.toUpperCase(), url.pathname, url.searchParams, body || {})
  if (method.toUpperCase() !== 'GET') save(db)
  return result
}
