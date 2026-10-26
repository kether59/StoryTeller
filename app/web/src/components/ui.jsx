import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

/* ── Notifications ──────────────────────────────────────────────── */

const ToastContext = createContext({ notify: () => {}, confirm: () => {} })

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const notify = useCallback((message, tone = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((prev) => [...prev, { id, message, tone }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200)
  }, [])

  const dismiss = useCallback((id) => setToasts((prev) => prev.filter((t) => t.id !== id)), [])

  const value = useMemo(() => ({ notify }), [notify])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.tone}`} onClick={() => dismiss(toast.id)}>
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)

/* ── Primitives ─────────────────────────────────────────────────── */

export function Btn({ variant = 'primary', size = 'md', block = false, children, ...props }) {
  return (
    <button className={`btn btn-${variant} btn-${size}${block ? ' btn-block' : ''}`} type="button" {...props}>
      {children}
    </button>
  )
}

export function Badge({ tone = 'muted', children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function Panel({ title, subtitle, actions, children, className = '', flush = false }) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <header className="panel-head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p className="panel-sub">{subtitle}</p>}
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      <div className={flush ? 'panel-body flush' : 'panel-body'}>{children}</div>
    </section>
  )
}

export function Field({ label, hint, children, htmlFor }) {
  return (
    <label className="field" htmlFor={htmlFor}>
      {label && <span className="field-label">{label}</span>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function Input({ className = '', ...props }) {
  return <input className={`input ${className}`} {...props} />
}

export function TextArea({ className = '', rows = 5, ...props }) {
  return <textarea className={`input textarea ${className}`} rows={rows} {...props} />
}

export function Select({ options = [], className = '', children, ...props }) {
  return (
    <select className={`input select ${className}`} {...props}>
      {children ?? options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

export function Progress({ value = 0, tone = 'accent', label }) {
  const safe = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className={`progress progress-${tone}`} role="progressbar" aria-valuenow={safe} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${safe}%` }} />
      {label && <em>{label}</em>}
    </div>
  )
}

export function Stat({ label, value, hint, tone }) {
  return (
    <div className={`stat${tone ? ` stat-${tone}` : ''}`}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  )
}

export function Empty({ title, hint, action }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {hint && <p className="empty-hint">{hint}</p>}
      {action}
    </div>
  )
}

export function Loading({ label = 'Chargement…' }) {
  return (
    <div className="loading">
      <span className="dot" />
      <span className="dot" />
      <span className="dot" />
      <span>{label}</span>
    </div>
  )
}

export function TagInput({ value = [], onChange, placeholder = 'Ajouter une étiquette' }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const clean = draft.trim()
    if (!clean) return
    if (!value.includes(clean)) onChange([...value, clean])
    setDraft('')
  }
  return (
    <div className="tag-input">
      <div className="tag-list">
        {value.map((tag) => (
          <span className="tag" key={tag}>
            {tag}
            <button type="button" aria-label={`Retirer ${tag}`} onClick={() => onChange(value.filter((t) => t !== tag))}>
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="tag-row">
        <Input
          value={draft}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
        />
        <Btn variant="subtle" size="sm" onClick={add}>
          Ajouter
        </Btn>
      </div>
    </div>
  )
}

/** Barre de progression segmentée pour un graphique en barres simple. */
export function BarChart({ data = [], max, height = 120, tone = 'accent' }) {
  const ceiling = max ?? Math.max(1, ...data.map((d) => d.value))
  return (
    <div className={`bars bars-${tone}`} style={{ height }}>
      {data.map((item) => (
        <div className="bar-col" key={item.label} title={`${item.label} : ${item.value}`}>
          <div className="bar-track">
            <div className="bar-fill" style={{ height: `${Math.max(2, (item.value / ceiling) * 100)}%` }} />
          </div>
          <span className="bar-label">{item.label}</span>
        </div>
      ))}
    </div>
  )
}

/** Fenêtre modale générique (fermeture par Échap ou clic extérieur). */
export function Modal({ title, children, onClose, wide = false }) {
  useEffect(() => {
    const handler = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handler)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handler)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={wide ? { width: 'min(720px, 100%)' } : undefined}>
        <div className="spread">
          <h2 style={{ fontSize: 19 }}>{title}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
