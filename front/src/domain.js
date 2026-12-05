export const ROLES = ['employee', 'department_head', 'senior_manager', 'admin']

export const ROLE_LABEL = {
  employee: 'Сотрудник',
  department_head: 'Руководитель отдела',
  senior_manager: 'Вышестоящий руководитель',
  admin: 'Администратор',
}

const NEWS_ROLES = ['department_head', 'senior_manager', 'admin']
const APPROVER_ROLES = ['department_head', 'senior_manager', 'admin']

export function canPublishNews(user) {
  return NEWS_ROLES.includes(user?.role)
}

export function canApproveRequests(user) {
  return APPROVER_ROLES.includes(user?.role)
}

export function isAdmin(user) {
  return user?.role === 'admin'
}

export const STATUS_LABEL = {
  pending: 'На рассмотрении',
  approved: 'Одобрено',
  rejected: 'Отклонено',
}

export const LEAVE_LABEL = {
  vacation: 'Отпуск',
  sick_leave: 'Больничный',
}

export const REQUEST_LABEL = {
  leave: 'Отпуск / больничный',
  profile_change: 'Изменение данных',
}

export const FIELD_LABEL = {
  full_name: 'ФИО',
  phone: 'Телефон',
  position: 'Должность',
}

export const PROFILE_FIELDS = ['full_name', 'phone', 'position']
