import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

const JERARQUIA_ROLES = {
  superadmin: 3,
  administrador: 2,
  cajero: 1,
  mesero: 1,
  cocina: 1,
}

export default function RequireRole({ rol, children }) {
  const navigate = useNavigate()

  useEffect(() => {
    const user = (() => {
      try { return JSON.parse(localStorage.getItem('user') || '{}') }
      catch { return {} }
    })()
    const token = localStorage.getItem('token')
    const nivelRol = JERARQUIA_ROLES[user.rol] || 0
    const nivelRequerido = JERARQUIA_ROLES[rol] || 0
    if (!token || nivelRol < nivelRequerido) {
      navigate(rol === 'superadmin' ? '/admin/login' : '/app/inicio', { replace: true })
    }
  }, [rol, navigate])

  return children
}
