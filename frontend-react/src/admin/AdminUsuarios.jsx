import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { getApiUrl } from '../utils/api'

const API = getApiUrl()

const ROL_STYLES = {
  superadmin: { color: 'var(--k-primary)', label: 'Superadmin' },
  administrador: { color: 'var(--k-primary)', label: 'Administrador' },
  cajero: { color: 'var(--k-info)', label: 'Cajero' },
  cocina: { color: '#9C27B0', label: 'Cocina' },
  mesero: { color: 'var(--k-success)', label: 'Mesero' },
}

const ROLES = Object.keys(ROL_STYLES)

const FILTROS = [
  { id: 'todos', label: 'Todos' },
  { id: 'activos', label: 'Activos' },
  { id: 'bloqueados', label: 'Bloqueados' },
]

const FORM_VACIO = {
  nombre: '',
  email: '',
  password: '',
  rol: 'administrador',
  restaurante_id: '',
  telefono: '',
  pin: '',
  activo: true,
}

export default function AdminUsuarios() {
  const navigate = useNavigate()
  const [usuarios, setUsuarios] = useState([])
  const [restaurantes, setRestaurantes] = useState([])
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [filtroRol, setFiltroRol] = useState('todos')
  const [filtroRest, setFiltroRest] = useState('todos')
  const [msg, setMsg] = useState({ text: '', type: '' })
  const [ocupado, setOcupado] = useState(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editando, setEditando] = useState(null)
  const [form, setForm] = useState(FORM_VACIO)
  const [formError, setFormError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const [resetUser, setResetUser] = useState(null)
  const [resetPassword, setResetPassword] = useState('')
  const [resetError, setResetError] = useState('')
  const [reseteando, setReseteando] = useState(false)

  const token = localStorage.getItem('token')
  const currentUser = (() => {
    try { return JSON.parse(localStorage.getItem('user') || 'null') } catch { return null }
  })()

  useEffect(() => {
    if (!token) { navigate('/admin/login', { replace: true }); return }
    cargar()
  }, [])

  const cargar = async () => {
    try {
      const [resUsuarios, resRest] = await Promise.all([
        fetch(`${API}/admin/usuarios`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API}/admin/restaurantes`, { headers: { Authorization: `Bearer ${token}` } }),
      ])
      if (!resUsuarios.ok) throw new Error('No autorizado')
      const data = await resUsuarios.json()
      setUsuarios(Array.isArray(data) ? data : [])
      if (resRest.ok) {
        const rests = await resRest.json()
        setRestaurantes(Array.isArray(rests) ? rests : [])
      }
    } catch {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      navigate('/admin/login', { replace: true })
    } finally {
      setLoading(false)
    }
  }

  const mostrarMsg = (text, type = 'success') => {
    setMsg({ text, type })
    setTimeout(() => setMsg({ text: '', type: '' }), 3000)
  }

  const logout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    navigate('/admin/login', { replace: true })
  }

  const abrirCrear = () => {
    const primerRest = restaurantes[0]?.id ?? ''
    setEditando(null)
    setForm({ ...FORM_VACIO, restaurante_id: primerRest === '' ? '' : String(primerRest) })
    setFormError('')
    setFormOpen(true)
  }

  const abrirEditar = (u) => {
    setEditando(u)
    setForm({
      nombre: u.nombre || '',
      email: u.email || '',
      password: '',
      rol: u.rol || 'mesero',
      restaurante_id: u.restaurante_id === null || u.restaurante_id === undefined ? '' : String(u.restaurante_id),
      telefono: u.telefono || '',
      pin: '',
      activo: u.activo !== false,
    })
    setFormError('')
    setFormOpen(true)
  }

  const cerrarForm = () => {
    if (guardando) return
    setFormOpen(false)
    setEditando(null)
    setFormError('')
  }

  const guardar = async () => {
    setFormError('')
    if (!form.nombre.trim()) { setFormError('El nombre es requerido'); return }
    if (!form.email.trim()) { setFormError('El email es requerido'); return }
    if (!editando && form.password.length < 8) { setFormError('La contraseña debe tener al menos 8 caracteres'); return }
    if (editando && form.password && form.password.length < 8) { setFormError('La contraseña debe tener al menos 8 caracteres'); return }

    const esSuper = form.rol === 'superadmin'
    const restauranteId = esSuper ? null : (form.restaurante_id === '' ? null : Number(form.restaurante_id))
    if (!esSuper && restauranteId === null) { setFormError('Seleccioná un restaurante'); return }

    const body = {
      nombre: form.nombre.trim(),
      email: form.email.trim(),
      rol: form.rol,
      restaurante_id: restauranteId,
      telefono: form.telefono.trim() || null,
      activo: form.activo,
    }
    if (form.password) body.password = form.password
    if (form.pin.trim()) body.pin = form.pin.trim()

    setGuardando(true)
    try {
      const url = editando ? `${API}/admin/usuarios/${editando.id}` : `${API}/admin/usuarios`
      const res = await fetch(url, {
        method: editando ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || 'No se pudo guardar')
      setFormOpen(false)
      setEditando(null)
      mostrarMsg(editando ? 'Usuario actualizado correctamente' : 'Usuario creado correctamente')
      await cargar()
    } catch (e) {
      setFormError(e.message || 'Error de conexión')
    } finally {
      setGuardando(false)
    }
  }

  const abrirReset = (u) => {
    setResetUser(u)
    setResetPassword('')
    setResetError('')
  }

  const cerrarReset = () => {
    if (reseteando) return
    setResetUser(null)
    setResetPassword('')
    setResetError('')
  }

  const confirmarReset = async () => {
    setResetError('')
    if (resetPassword.length < 8) { setResetError('La contraseña debe tener al menos 8 caracteres'); return }
    setReseteando(true)
    try {
      const res = await fetch(`${API}/admin/usuarios/${resetUser.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ password: resetPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || 'No se pudo restablecer')
      setResetUser(null)
      setResetPassword('')
      mostrarMsg(`Contraseña de "${resetUser.nombre}" actualizada`)
    } catch (e) {
      setResetError(e.message || 'Error de conexión')
    } finally {
      setReseteando(false)
    }
  }

  const cambiarEstado = async (u) => {
    setOcupado(u.id)
    try {
      const res = await fetch(`${API}/admin/usuarios/${u.id}/estado`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ activo: !u.activo }),
      })
      if (!res.ok) throw new Error((await res.json()).message || 'Error')
      setUsuarios(prev => prev.map(x => x.id === u.id ? { ...x, activo: !u.activo } : x))
      mostrarMsg(u.activo ? `Usuario "${u.nombre}" bloqueado` : `Usuario "${u.nombre}" desbloqueado`)
    } catch (e) {
      mostrarMsg('Error: ' + e.message, 'error')
    } finally {
      setOcupado(null)
    }
  }

  const eliminar = async (u) => {
    if (!window.confirm(`Eliminar permanentemente al usuario "${u.nombre}"? Esta acción no se puede deshacer.`)) return
    setOcupado(u.id)
    try {
      const res = await fetch(`${API}/admin/usuarios/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error((await res.json()).message || 'Error')
      setUsuarios(prev => prev.filter(x => x.id !== u.id))
      mostrarMsg(`Usuario "${u.nombre}" eliminado`)
    } catch (e) {
      mostrarMsg('Error: ' + e.message, 'error')
    } finally {
      setOcupado(null)
    }
  }

  const activos = usuarios.filter(u => u.activo).length
  const bloqueados = usuarios.length - activos

  const filtrados = usuarios.filter(u => {
    if (filtro === 'activos' && !u.activo) return false
    if (filtro === 'bloqueados' && u.activo) return false
    if (filtroRol !== 'todos' && u.rol !== filtroRol) return false
    if (filtroRest !== 'todos') {
      if (filtroRest === 'sin' && u.restaurante_id !== null && u.restaurante_id !== undefined) return false
      if (filtroRest !== 'sin' && String(u.restaurante_id) !== filtroRest) return false
    }
    const t = busqueda.toLowerCase()
    if (!t) return true
    return (
      u.nombre?.toLowerCase().includes(t) ||
      u.email?.toLowerCase().includes(t) ||
      u.restaurante_nombre?.toLowerCase().includes(t)
    )
  })

  if (loading) return <PantallaCarga />

  return (
    <div style={s.container}>
      <header style={s.header}>
        <div style={{ maxWidth: '900px', margin: '0 auto', padding: '14px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Link to="/admin" style={{ color: 'var(--k-text-secondary)', fontSize: '20px', textDecoration: 'none' }}>←</Link>
              <div>
                <span style={{ fontSize: '20px', fontWeight: '700', color: 'var(--k-primary)' }}>KaruApp</span>
                <span style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginLeft: '8px' }}>Usuarios</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={abrirCrear} style={s.btnPrimario}>
                <span className="material-icons" style={{ fontSize: '18px' }}>add</span>
                Crear usuario
              </button>
              <button onClick={logout} style={{
                padding: '7px 14px', borderRadius: '8px', border: '1px solid rgba(229,57,53,0.3)',
                background: 'transparent', color: 'var(--k-primary-hover)', fontWeight: '600', fontSize: '12px', cursor: 'pointer',
              }}>Salir</button>
            </div>
          </div>
          <input type="text" value={busqueda} onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, email o restaurante..."
            style={s.search} />
        </div>
      </header>

      <div style={s.body}>
        {msg.text && (
          <div style={{
            padding: '12px', borderRadius: '10px', marginBottom: '16px', textAlign: 'center',
            background: msg.type === 'error' ? 'rgba(229,57,53,0.12)' : 'rgba(76,175,80,0.12)',
            color: msg.type === 'error' ? '#EF5350' : '#81C784', fontSize: '13px', fontWeight: '600',
          }}>{msg.text}</div>
        )}

        <Resumen total={usuarios.length} activos={activos} bloqueados={bloqueados} />

        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
          {FILTROS.map(f => (
            <button key={f.id} onClick={() => setFiltro(f.id)} style={{
              padding: '7px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
              border: filtro === f.id ? '1px solid #E53935' : '1px solid var(--k-overlay-strong)',
              background: filtro === f.id ? 'rgba(229,57,53,0.12)' : 'transparent',
              color: filtro === f.id ? '#EF5350' : 'var(--k-text-secondary)',
            }}>{f.label}</button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <select value={filtroRest} onChange={e => setFiltroRest(e.target.value)} style={s.select}>
            <option value="todos">Todos los establecimientos</option>
            <option value="sin">Sin establecimiento</option>
            {restaurantes.map(r => <option key={r.id} value={String(r.id)}>{r.nombre}</option>)}
          </select>
          <select value={filtroRol} onChange={e => setFiltroRol(e.target.value)} style={s.select}>
            <option value="todos">Todos los roles</option>
            {ROLES.map(r => <option key={r} value={r}>{ROL_STYLES[r].label}</option>)}
          </select>
        </div>

        {filtrados.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--k-text-secondary)' }}>
            <span className="material-icons" style={{ fontSize: '48px' }}>person_off</span>
            <p style={{ marginTop: '12px', fontSize: '14px' }}>No se encontraron usuarios</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {filtrados.map(u => (
              <CardUsuario
                key={u.id}
                u={u}
                ocupado={ocupado === u.id}
                esYo={currentUser?.id === u.id}
                onEstado={() => cambiarEstado(u)}
                onEditar={() => abrirEditar(u)}
                onReset={() => abrirReset(u)}
                onEliminar={() => eliminar(u)}
              />
            ))}
          </div>
        )}
      </div>

      {formOpen && (
        <div style={s.overlay} onClick={cerrarForm}>
          <div style={s.modal} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h2 style={{ margin: 0, fontSize: '18px' }}>{editando ? 'Editar usuario' : 'Crear usuario'}</h2>
              <button onClick={cerrarForm} style={s.btnCerrar}>&times;</button>
            </div>

            {formError && (
              <div style={{
                padding: '10px 12px', borderRadius: '8px', marginBottom: '14px',
                background: 'rgba(229,57,53,0.12)', color: '#EF5350', fontSize: '13px',
              }}>{formError}</div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={{ ...s.field, gridColumn: '1 / -1' }}>
                <label style={s.label}>Nombre *</label>
                <input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })}
                  placeholder="Nombre y apellido" style={s.input} autoFocus />
              </div>
              <div style={s.field}>
                <label style={s.label}>Email *</label>
                <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}
                  placeholder="usuario@correo.com" style={s.input} />
              </div>
              <div style={s.field}>
                <label style={s.label}>Teléfono</label>
                <input value={form.telefono} onChange={e => setForm({ ...form, telefono: e.target.value })}
                  placeholder="Opcional" style={s.input} />
              </div>
              <div style={s.field}>
                <label style={s.label}>{editando ? 'Nueva contraseña (opcional)' : 'Contraseña *'}</label>
                <input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}
                  placeholder="Mínimo 8 caracteres" style={s.input} autoComplete="new-password" />
              </div>
              <div style={s.field}>
                <label style={s.label}>Rol *</label>
                <select value={form.rol} onChange={e => setForm({ ...form, rol: e.target.value })} style={s.input}>
                  {ROLES.map(r => <option key={r} value={r}>{ROL_STYLES[r].label}</option>)}
                </select>
              </div>
              <div style={{ ...s.field, gridColumn: '1 / -1' }}>
                <label style={s.label}>Establecimiento {form.rol !== 'superadmin' && '*'}</label>
                <select
                  value={form.rol === 'superadmin' ? '' : form.restaurante_id}
                  onChange={e => setForm({ ...form, restaurante_id: e.target.value })}
                  disabled={form.rol === 'superadmin'}
                  style={{ ...s.input, opacity: form.rol === 'superadmin' ? 0.5 : 1 }}
                >
                  <option value="">{form.rol === 'superadmin' ? 'Sin establecimiento (superadmin)' : 'Seleccionar establecimiento'}</option>
                  {restaurantes.map(r => <option key={r.id} value={String(r.id)}>{r.nombre}</option>)}
                </select>
              </div>
              {form.rol !== 'superadmin' && (
                <div style={s.field}>
                  <label style={s.label}>PIN de acceso (opcional)</label>
                  <input value={form.pin} onChange={e => setForm({ ...form, pin: e.target.value })}
                    placeholder="Para login en el local" style={s.input} />
                </div>
              )}
              <div style={{ ...s.field, display: 'flex', alignItems: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.activo} onChange={e => setForm({ ...form, activo: e.target.checked })} />
                  Usuario activo
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
              <button onClick={cerrarForm} disabled={guardando} style={s.btnSecundario}>Cancelar</button>
              <button onClick={guardar} disabled={guardando} style={{ ...s.btnPrimario, opacity: guardando ? 0.6 : 1 }}>
                {guardando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Crear usuario'}
              </button>
            </div>
          </div>
        </div>
      )}

      {resetUser && (
        <div style={s.overlay} onClick={cerrarReset}>
          <div style={{ ...s.modal, maxWidth: '400px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 style={{ margin: 0, fontSize: '18px' }}>Restablecer contraseña</h2>
              <button onClick={cerrarReset} style={s.btnCerrar}>&times;</button>
            </div>
            <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--k-text-secondary)' }}>
              Nueva contraseña para <strong style={{ color: 'var(--k-text)' }}>{resetUser.nombre}</strong>.
            </p>
            {resetError && (
              <div style={{
                padding: '10px 12px', borderRadius: '8px', marginBottom: '14px',
                background: 'rgba(229,57,53,0.12)', color: '#EF5350', fontSize: '13px',
              }}>{resetError}</div>
            )}
            <input type="password" value={resetPassword} onChange={e => setResetPassword(e.target.value)}
              placeholder="Mínimo 8 caracteres" style={s.input} autoComplete="new-password" autoFocus />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '18px' }}>
              <button onClick={cerrarReset} disabled={reseteando} style={s.btnSecundario}>Cancelar</button>
              <button onClick={confirmarReset} disabled={reseteando} style={{ ...s.btnPrimario, opacity: reseteando ? 0.6 : 1 }}>
                {reseteando ? 'Guardando...' : 'Actualizar contraseña'}
              </button>
            </div>
          </div>
        </div>
      )}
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
        <div style={{ fontSize: '13px', color: 'var(--k-text-secondary)' }}>Cargando usuarios...</div>
      </div>
    </div>
  )
}

function Resumen({ total, activos, bloqueados }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px', marginBottom: '24px' }}>
      {[
        { label: 'Total', count: total, color: 'var(--k-text)', bg: 'var(--k-overlay)' },
        { label: 'Activos', count: activos, color: '#81C784', bg: 'rgba(76,175,80,0.1)' },
        { label: 'Bloqueados', count: bloqueados, color: 'var(--k-primary-hover)', bg: 'rgba(229,57,53,0.1)' },
      ].map((item, i) => (
        <div key={i} style={{ borderRadius: '12px', padding: '16px', background: item.bg, border: '1px solid var(--k-border)', textAlign: 'center' }}>
          <div style={{ fontSize: '24px', fontWeight: '700', color: item.color }}>{item.count}</div>
          <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', marginTop: '2px' }}>{item.label}</div>
        </div>
      ))}
    </div>
  )
}

function CardUsuario({ u, ocupado, esYo, onEstado, onEditar, onReset, onEliminar }) {
  const rol = ROL_STYLES[u.rol] || { color: 'var(--k-text-secondary)', label: u.rol }

  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '14px 16px', borderRadius: '12px',
      background: 'var(--k-surface)', border: '1px solid var(--k-border)',
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: '700', fontSize: '14px' }}>{u.nombre}</span>
          <span style={{
            padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '700',
            background: `${rol.color}22`, color: rol.color,
          }}>{rol.label}</span>
          <span style={{
            padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '700',
            background: u.activo ? 'rgba(76,175,80,0.15)' : 'rgba(229,57,53,0.15)',
            color: u.activo ? '#81C784' : '#EF5350',
          }}>{u.activo ? 'Activo' : 'Bloqueado'}</span>
          {esYo && (
            <span style={{
              padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '700',
              background: 'var(--k-overlay-strong)', color: 'var(--k-text-secondary)',
            }}>Vos</span>
          )}
        </div>
        <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {u.email && <span>{u.email}</span>}
          {u.restaurante_nombre && <span>{u.restaurante_nombre}</span>}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '6px', flexShrink: 0, marginLeft: '12px' }}>
        <button onClick={onEstado} disabled={ocupado || (esYo && u.activo)} title={u.activo ? 'Bloquear' : 'Desbloquear'} style={{
          ...s.btnAccion,
          cursor: ocupado ? 'wait' : 'pointer',
          border: u.activo ? '1px solid rgba(229,57,53,0.3)' : '1px solid rgba(76,175,80,0.3)',
          background: u.activo ? 'rgba(229,57,53,0.1)' : 'rgba(76,175,80,0.1)',
          color: u.activo ? '#FFB74D' : '#81C784',
          opacity: ocupado || (esYo && u.activo) ? 0.4 : 1,
        }}>
          <span className="material-icons" style={{ fontSize: '18px' }}>{u.activo ? 'lock' : 'lock_open'}</span>
        </button>
        <button onClick={onEditar} disabled={ocupado} title="Editar" style={{
          ...s.btnAccion, border: '1px solid rgba(33,150,243,0.3)',
          background: 'rgba(33,150,243,0.1)', color: 'var(--k-info)',
          cursor: ocupado ? 'wait' : 'pointer', opacity: ocupado ? 0.5 : 1,
        }}>
          <span className="material-icons" style={{ fontSize: '18px' }}>edit</span>
        </button>
        <button onClick={onReset} disabled={ocupado} title="Restablecer contraseña" style={{
          ...s.btnAccion, border: '1px solid rgba(255,183,77,0.3)',
          background: 'rgba(255,183,77,0.1)', color: '#FFB74D',
          cursor: ocupado ? 'wait' : 'pointer', opacity: ocupado ? 0.5 : 1,
        }}>
          <span className="material-icons" style={{ fontSize: '18px' }}>key</span>
        </button>
        <button onClick={onEliminar} disabled={ocupado || esYo} title="Eliminar" style={{
          ...s.btnAccion, border: '1px solid rgba(229,57,53,0.3)',
          background: 'rgba(229,57,53,0.1)', color: 'var(--k-primary-hover)',
          cursor: ocupado ? 'wait' : 'pointer', opacity: ocupado || esYo ? 0.4 : 1,
        }}>
          <span className="material-icons" style={{ fontSize: '18px' }}>delete</span>
        </button>
      </div>
    </div>
  )
}

const s = {
  container: {
    minHeight: '100vh', background: 'var(--k-surface)', color: 'var(--k-text)',
    fontFamily: "'Inter', 'Roboto', sans-serif",
  },
  header: {
    background: 'var(--k-surface)', borderBottom: '1px solid var(--k-border)',
    position: 'sticky', top: 0, zIndex: 100,
  },
  search: {
    width: '100%', padding: '10px 14px', fontSize: '13px', borderRadius: '10px',
    border: '1px solid var(--k-border)', background: 'var(--k-surface)',
    color: 'var(--k-text)', outline: 'none', boxSizing: 'border-box',
  },
  select: {
    padding: '8px 12px', fontSize: '12px', borderRadius: '8px',
    border: '1px solid var(--k-border)', background: 'var(--k-surface)',
    color: 'var(--k-text)', outline: 'none',
  },
  body: { maxWidth: '900px', margin: '0 auto', padding: '20px' },
  btnPrimario: {
    display: 'flex', alignItems: 'center', gap: '6px',
    padding: '8px 14px', borderRadius: '8px', border: 'none',
    background: 'var(--k-primary)', color: '#fff', fontWeight: '700', fontSize: '12px', cursor: 'pointer',
  },
  btnSecundario: {
    padding: '9px 16px', borderRadius: '8px', border: '1px solid var(--k-border)',
    background: 'transparent', color: 'var(--k-text-muted)', fontWeight: '600', fontSize: '13px', cursor: 'pointer',
  },
  btnCerrar: {
    background: 'none', border: 'none', color: 'var(--k-text-secondary)',
    fontSize: '24px', lineHeight: 1, cursor: 'pointer', padding: 0,
  },
  btnAccion: {
    width: '36px', height: '36px', borderRadius: '8px',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  overlay: {
    position: 'fixed', inset: 0, zIndex: 9999,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(0,0,0,0.7)', padding: '16px',
  },
  modal: {
    width: '100%', maxWidth: '560px', maxHeight: '90vh', overflowY: 'auto',
    background: '#1E1E1E', borderRadius: '14px', padding: '22px',
    border: '1px solid var(--k-border)',
  },
  field: { display: 'flex', flexDirection: 'column' },
  label: { marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--k-text-secondary)' },
  input: {
    width: '100%', padding: '10px 12px', fontSize: '13px', borderRadius: '8px',
    border: '1px solid var(--k-border)', background: '#121212', color: 'var(--k-text)',
    outline: 'none', boxSizing: 'border-box',
  },
}
