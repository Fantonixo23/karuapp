const desdeEnv = (import.meta.env.VITE_ADMIN_ALLOWED_EMAILS || '')
  .split(',')
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean)

export const ADMIN_ALLOWLIST_ACTIVA = desdeEnv.length > 0
export const SUPERADMIN_EMAILS = desdeEnv
