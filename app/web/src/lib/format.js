export const nf = new Intl.NumberFormat('fr-FR')

export const num = (value) => nf.format(Number(value) || 0)

export function percent(value, total) {
  if (!total) return 0
  return Math.min(100, Math.round((Number(value) / Number(total)) * 100))
}

export function dateFr(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('fr-FR', options)
}

export function dateTimeFr(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function relative(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const diff = Date.now() - date.getTime()
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return 'à l’instant'
  if (diff < hour) return `il y a ${Math.round(diff / minute)} min`
  if (diff < day) return `il y a ${Math.round(diff / hour)} h`
  if (diff < 7 * day) return `il y a ${Math.round(diff / day)} j`
  return dateFr(value)
}

export function words(text) {
  const clean = String(text ?? '').trim()
  if (!clean) return 0
  return clean.split(/\s+/).length
}

export function minutesLabel(minutes) {
  const value = Math.round(Number(minutes) || 0)
  if (value < 60) return `${value} min`
  const hours = Math.floor(value / 60)
  const rest = value % 60
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`
}

export function truncate(text, max = 120) {
  const value = String(text ?? '')
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

export function todayISO() {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}
