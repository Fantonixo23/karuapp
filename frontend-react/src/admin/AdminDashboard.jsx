import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { getApiUrl } from '../utils/api'

const API = getApiUrl()

const ESTADO_STYLES = {
  pendiente: { bg: 'rgba(229,57,53,0.15)', color: 'var(--k-warning)', label: 'Pendiente' },
  activo: { bg: 'rgba(76,175,80,0.15)', color: '#81C784', label: 'Activo' },
  suspendido: { bg: 'rgba(229,57,53,0.15)', color: 'var(--k-primary-hover)', label: 'Suspendido' },
}

const PLAN_STYLES = {
  basico: { bg: 'rgba(76,175,80,0.12)', color: '#81C784', label: 'Básico' },
  estandar: { bg: 'rgba(229,57,53,0.12)', color: 'var(--k-warning)', label: 'Estándar' },
  pro: { bg: 'rgba(156,39,176,0.12)', color: '#CE93D8', label: 'Pro' },
}
const PLAN_OPTIONS = ['basico', 'estandar', 'pro']

export default function AdminDashboard() {
  const navigate = useNavigate()
  const [restaurantes, setRestaurantes] = useState([])
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) { navigate('/admin/login', { replace: true }); return }
    fetch(`${API}/admin/restaurantes`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => { if (!r.ok) throw new Error('No autorizado'); return r.json() })
      .then(data => { setRestaurantes(data); setLoading(false) })
      .catch(() => { localStorage.removeItem('token'); localStorage.removeItem('user'); navigate('/admin/login', { replace: true }) })
  }, [])

  const filtrados = restaurantes.filter(r =>
    r.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
    r.usuarios?.[0]?.email?.toLowerCase().includes(busqueda.toLowerCase())
  )

  const cambiarPlan = async (id, plan) => {
    const token = localStorage.getItem('token')
    if (!token) return
    try {
      const res = await fetch(`${API}/admin/restaurantes/${id}/licencia`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ plan }),
      })
      if (!res.ok) throw new Error('Error')
      setRestaurantes(prev => prev.map(r => r.id === id ? { ...r, plan } : r))
    } catch (e) { console.error('Error cambiando plan:', e) }
  }

  const pendientes = filtrados.filter(r => r.estado_licencia === 'pendiente')
  const activos = filtrados.filter(r => r.estado_licencia === 'activo')
  const suspendidos = filtrados.filter(r => r.estado_licencia === 'suspendido')

  const logout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    navigate('/admin/login', { replace: true })
  }

  const adminEmail = (() => {
    try { return JSON.parse(localStorage.getItem('user') || '{}').email } catch { return '' }
  })()

  if (loading) return <PantallaCarga />

  return (
    <div style={s.container}>
      <Header
        adminEmail={adminEmail}
        logout={logout}
        busqueda={busqueda}
        setBusqueda={setBusqueda}
        total={restaurantes.length}
      />

      <div style={s.body}>
        <Resumen restaurantes={restaurantes} />

        {pendientes.length > 0 && (
          <Seccion titulo="Solicitudes de ingreso" count={pendientes.length} color="#FFB74D" icon="hourglass_empty">
            {pendientes.map(r => <CardRestaurante key={r.id} r={r} onCambiarPlan={cambiarPlan} />)}
          </Seccion>
        )}

        <Seccion titulo="Activos" count={activos.length} color="#81C784" icon="check_circle">
          {activos.map(r => <CardRestaurante key={r.id} r={r} onCambiarPlan={cambiarPlan} />)}
        </Seccion>

        {suspendidos.length > 0 && (
          <Seccion titulo="Suspendidos" count={suspendidos.length} color="#EF5350" icon="block">
            {suspendidos.map(r => <CardRestaurante key={r.id} r={r} onCambiarPlan={cambiarPlan} />)}
          </Seccion>
        )}

        {filtrados.length === 0 && (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--k-text-secondary)' }}>
            <span className="material-icons" style={{ fontSize: '48px' }}>search_off</span>
            <p style={{ marginTop: '12px', fontSize: '14px' }}>No se encontraron restaurantes</p>
          </div>
        )}
      </div>
    </div>
  )
}

function PantallaCarga() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--k-surface)', color: 'var(--k-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Inter', 'Roboto', sans-serif" }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{
          width: '36px', height: '36px', border: '3px solid rgba(229,57,53,0.2)',
          borderTopColor: 'var(--k-primary)', borderRadius: '50%',
          animation: 'spin 0.8s linear infinite', margin: '0 auto 12px',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
        <div style={{ fontSize: '13px', color: 'var(--k-text-secondary)' }}>Cargando panel...</div>
      </div>
    </div>
  )
}

function Header({ adminEmail, logout, busqueda, setBusqueda, total }) {
  return (
    <header style={{
      background: 'var(--k-surface)', borderBottom: '1px solid var(--k-border)',
      position: 'sticky', top: 0, zIndex: 100,
    }}>
      <div style={{ maxWidth: '900px', margin: '0 auto', padding: '14px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <div>
            <span style={{ fontSize: '20px', fontWeight: '700', color: 'var(--k-primary)' }}>KaruApp</span>
            <span style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginLeft: '8px' }}>Admin Panel</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '12px', color: 'var(--k-text-secondary)' }}>{adminEmail}</span>
            <Link to="/app/admin" style={{
              padding: '7px 14px', borderRadius: '8px', border: '1px solid rgba(33,150,243,0.3)',
              background: 'rgba(33,150,243,0.1)', color: '#64B5F6', textDecoration: 'none',
              fontWeight: '600', fontSize: '12px',
            }}>Usuarios</Link>
            <button onClick={logout} style={{
              padding: '7px 14px', borderRadius: '8px', border: '1px solid rgba(229,57,53,0.3)',
              background: 'transparent', color: 'var(--k-primary-hover)',
              fontWeight: '600', fontSize: '12px', cursor: 'pointer',
            }}>Salir</button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <div style={{ flex: 1, position: 'relative' }}>
            <span className="material-icons" style={{
              position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)',
              fontSize: '18px', color: 'var(--k-text-secondary)',
            }}>search</span>
            <input type="text" value={busqueda} onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o email..."
              style={{
                width: '100%', padding: '10px 14px 10px 38px', fontSize: '13px', borderRadius: '10px',
                border: '1px solid var(--k-border)', background: 'var(--k-surface)',
                color: 'var(--k-text)', outline: 'none', boxSizing: 'border-box',
              }} />
          </div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', whiteSpace: 'nowrap' }}>
            {total} restaurantes
          </div>
        </div>
      </div>
    </header>
  )
}

function Resumen({ restaurantes }) {
  const counts = {
    pendiente: restaurantes.filter(r => r.estado_licencia === 'pendiente').length,
    activo: restaurantes.filter(r => r.estado_licencia === 'activo').length,
    suspendido: restaurantes.filter(r => r.estado_licencia === 'suspendido').length,
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px', marginBottom: '24px' }}>
      {[
        { label: 'Pendientes', count: counts.pendiente, color: 'var(--k-warning)', bg: 'rgba(229,57,53,0.1)' },
        { label: 'Activos', count: counts.activo, color: '#81C784', bg: 'rgba(76,175,80,0.1)' },
        { label: 'Suspendidos', count: counts.suspendido, color: 'var(--k-primary-hover)', bg: 'rgba(229,57,53,0.1)' },
        { label: 'Total', count: restaurantes.length, color: 'var(--k-text)', bg: 'var(--k-overlay)' },
      ].map((item, i) => (
        <div key={i} style={{ borderRadius: '12px', padding: '16px', background: item.bg, border: '1px solid var(--k-border)', textAlign: 'center' }}>
          <div style={{ fontSize: '24px', fontWeight: '700', color: item.color }}>{item.count}</div>
          <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', marginTop: '2px' }}>{item.label}</div>
        </div>
      ))}
    </div>
  )
}

function Seccion({ titulo, count, color, icon, children }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
        <span className="material-icons" style={{ fontSize: '18px', color }}>{icon}</span>
        <h2 style={{ fontSize: '14px', fontWeight: '700', color, margin: 0 }}>{titulo}</h2>
        <span style={{ fontSize: '11px', color: 'var(--k-text-secondary)', marginLeft: '4px' }}>({count})</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>{children}</div>
    </div>
  )
}

function CardRestaurante({ r, onCambiarPlan }) {
  const navigate = useNavigate()
  const es = ESTADO_STYLES[r.estado_licencia] || { bg: 'var(--k-overlay)', color: 'var(--k-text-secondary)', label: r.estado_licencia }
  const ps = PLAN_STYLES[r.plan] || { bg: 'var(--k-overlay)', color: 'var(--k-text-secondary)', label: '—' }
  const admin = r.usuarios?.[0]
  const diasRestantes = r.fecha_expiracion
    ? Math.ceil((new Date(r.fecha_expiracion) - new Date()) / (1000 * 60 * 60 * 24))
    : null

  return (
    <div onClick={() => navigate(`/admin/restaurantes/${r.id}`)} style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
      background: 'var(--k-surface)', border: '1px solid var(--k-border)',
      transition: 'all 0.15s', color: 'var(--k-text)',
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: '700', fontSize: '14px' }}>{r.nombre}</span>
          <span style={{
            padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '700',
            background: es.bg, color: es.color,
          }}>{es.label}</span>
          <span onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: '4px', background: ps.bg, borderRadius: '10px', padding: '1px 6px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', color: ps.color }}>Plan:</span>
            <select
              value={PLAN_OPTIONS.includes(r.plan) ? r.plan : 'basico'}
              onChange={e => onCambiarPlan(r.id, e.target.value)}
              onClick={e => e.stopPropagation()}
              title="Cambiar plan"
              style={{
                fontSize: '11px', fontWeight: '700', color: ps.color,
                background: 'transparent', border: 'none', outline: 'none', cursor: 'pointer',
                padding: '2px 0',
              }}
            >
              {PLAN_OPTIONS.map(p => <option key={p} value={p} style={{ color: '#000' }}>{PLAN_STYLES[p].label}</option>)}
            </select>
          </span>
        </div>
        <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {r.estado_licencia === 'pendiente' && (
            <span style={{ color: 'var(--k-warning)', fontWeight: '700', fontSize: '13px', width: '100%' }}>
               {r.nombre} quiere ingresar a KaruApp
            </span>
          )}
          {admin?.email && <span>{admin.email}</span>}
          {admin?.telefono && <span>{admin.telefono}</span>}
          <span>{r._count?.usuarios || 0} usuarios</span>
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        {diasRestantes !== null && (
          <div style={{
            fontSize: '11px', fontWeight: '600',
            color: diasRestantes <= 7 ? '#EF5350' : diasRestantes <= 30 ? '#FFB74D' : 'var(--k-text-secondary)',
          }}>
            {diasRestantes > 0 ? `${diasRestantes} días` : 'Vencido'}
          </div>
        )}
        {r.fecha_expiracion && (
          <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', marginTop: '2px' }}>
            {new Date(r.fecha_expiracion).toLocaleDateString('es-PY')}
          </div>
        )}
      </div>
    </div>
  )
}

const s = {
  container: {
    minHeight: '100vh', background: 'var(--k-surface)', color: 'var(--k-text)',
    fontFamily: "'Inter', 'Roboto', sans-serif",
  },
  body: {
    maxWidth: '900px', margin: '0 auto', padding: '20px',
  },
}
