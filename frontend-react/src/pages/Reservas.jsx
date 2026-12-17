import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import FullscreenButton from '../components/FullscreenButton'
import UserButton from '../components/UserButton'
import { useStore } from '../store/useStore'
import { useRealTime } from '../store/useSocketStore'
import { getApiUrl } from '../utils/api'

const API_URL = getApiUrl()

const ESTADOS = [
  { key: 'todas', label: 'Todas' },
  { key: 'pendiente', label: 'Pendiente' },
  { key: 'confirmada', label: 'Confirmada' },
  { key: 'sentada', label: 'Sentada' },
  { key: 'cancelada', label: 'Cancelada' },
  { key: 'no_presento', label: 'No se presentó' },
]

const estadoInfo = (e) => ({
  pendiente: { label: 'Pendiente', color: '#F59E0B', bg: 'rgba(245,158,11,0.15)' },
  confirmada: { label: 'Confirmada', color: '#3B82F6', bg: 'rgba(59,130,246,0.15)' },
  sentada: { label: 'Sentada', color: '#22C55E', bg: 'rgba(34,197,94,0.15)' },
  cancelada: { label: 'Cancelada', color: '#9CA3AF', bg: 'rgba(156,163,175,0.15)' },
  no_presento: { label: 'No se presentó', color: '#EF4444', bg: 'rgba(239,68,68,0.15)' },
}[e] || { label: e, color: '#A3A3A3', bg: 'rgba(163,163,163,0.15)' })

const hoyStr = () => {
  const d = new Date(); const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const vacia = () => ({ nombre_cliente: '', telefono: '', cantidad_personas: '2', fecha: hoyStr(), hora: '', mesa_id: '', notas: '', estado: 'pendiente' })

export default function Reservas() {
  const darkMode = useStore((s) => s.darkMode)
  const toggleDarkMode = useStore((s) => s.toggleDarkMode)
  const initDarkMode = useStore((s) => s.initDarkMode)
  const syncDarkMode = useStore((s) => s.syncDarkMode)
  const isMobile = useStore((s) => s.isMobile)
  const { initSocket, lastUpdate } = useRealTime()

  const [fecha, setFecha] = useState(hoyStr())
  const [filtroEstado, setFiltroEstado] = useState('todas')
  const [reservas, setReservas] = useState([])
  const [mesas, setMesas] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [modal, setModal] = useState(false)
  const [editId, setEditId] = useState(null)
  const [form, setForm] = useState(vacia())
  const [guardando, setGuardando] = useState(false)

  const cargar = async () => {
    setLoading(true); setError(null)
    try {
      const qs = new URLSearchParams({ fecha })
      if (filtroEstado !== 'todas') qs.set('estado', filtroEstado)
      const res = await fetch(`${API_URL}/reservas?${qs.toString()}`)
      const data = await res.json()
      if (data.success) setReservas(data.reservas || [])
      else setError(data.error || 'Error al cargar reservas')
    } catch { setError('Error de conexión') }
    setLoading(false)
  }

  const cargarMesas = async () => {
    try {
      const res = await fetch(`${API_URL}/mesas`)
      const data = await res.json()
      if (data.success) setMesas(data.mesas || [])
    } catch {}
  }

  useEffect(() => { initSocket(); initDarkMode(); syncDarkMode(); cargarMesas() }, [])
  useEffect(() => { cargar() }, [fecha, filtroEstado])
  useEffect(() => { if (lastUpdate?.type === 'mesa') { cargar(); cargarMesas() } }, [lastUpdate])

  const abrirNueva = () => { setEditId(null); setForm({ ...vacia(), fecha }); setModal(true); setError(null) }
  const abrirEditar = (r) => {
    setEditId(r.id)
    setForm({
      nombre_cliente: r.nombre_cliente || '',
      telefono: r.telefono || '',
      cantidad_personas: String(r.cantidad_personas || 2),
      fecha: String(r.fecha).slice(0, 10),
      hora: r.hora || '',
      mesa_id: r.mesa_id ? String(r.mesa_id) : '',
      notas: r.notas || '',
      estado: r.estado || 'pendiente',
    })
    setModal(true); setError(null)
  }

  const guardar = async () => {
    if (!form.nombre_cliente.trim() || !form.fecha || !form.hora) { setError('Nombre, fecha y hora son obligatorios'); return }
    setGuardando(true); setError(null)
    try {
      const body = {
        ...form,
        cantidad_personas: parseInt(form.cantidad_personas, 10) || 0,
        mesa_id: form.mesa_id ? parseInt(form.mesa_id, 10) : null,
      }
      const url = editId ? `${API_URL}/reservas/${editId}/editar` : `${API_URL}/reservas/crear`
      const method = editId ? 'PUT' : 'POST'
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json()
      if (data.success) { setModal(false); cargar(); cargarMesas() }
      else setError(data.error || 'No se pudo guardar')
    } catch { setError('Error de conexión') }
    setGuardando(false)
  }

  const cambiarEstado = async (r, estado) => {
    setError(null)
    try {
      const res = await fetch(`${API_URL}/reservas/${r.id}/estado`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado }) })
      const data = await res.json()
      if (data.success) { cargar(); cargarMesas() }
      else setError(data.error || 'No se pudo actualizar')
    } catch { setError('Error de conexión') }
  }

  const input = { width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--k-border)', background: 'var(--k-surface-2)', color: 'var(--k-text)', fontSize: '13px', outline: 'none', boxSizing: 'border-box' }
  const label = { fontSize: '12px', color: 'var(--k-text-secondary)', marginBottom: '4px', display: 'block', fontWeight: '600' }
  const btn = (bg, color = 'white') => ({ padding: '8px 12px', border: 'none', borderRadius: '8px', background: bg, color, fontWeight: '700', fontSize: '12px', cursor: 'pointer' })

  return (
    <div style={{ minHeight: '100vh', background: 'transparent', color: 'var(--k-text)', overflow: 'hidden' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 20px', background: 'var(--k-surface)', borderBottom: '1px solid rgba(229,57,53,0.2)', boxShadow: 'var(--k-shadow-sm)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link to="/app/inicio" style={{ width: '36px', height: '36px', border: '1px solid var(--k-border)', borderRadius: '8px', background: 'var(--k-overlay)', color: 'var(--k-text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
            <span className="material-icons">home</span>
          </Link>
          <img src="/logo.png" alt="KaruApp" style={{ width: '28px', height: '28px', borderRadius: '10px' }} />
          <span style={{ fontSize: '22px', fontWeight: '700' }}>Reservas</span>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {!isMobile && <FullscreenButton />}
          <UserButton />
          <button onClick={toggleDarkMode} style={{ width: '36px', height: '36px', border: '1px solid var(--k-border)', borderRadius: '8px', background: 'var(--k-overlay)', color: 'var(--k-text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span className="material-icons">{darkMode ? 'light_mode' : 'dark_mode'}</span>
          </button>
        </div>
      </header>

      <div style={{ display: 'flex', minHeight: 'calc(100vh - 64px)', paddingBottom: isMobile ? '60px' : '0' }}>
        <Sidebar activePath="/app/reservas" />
        <div style={{ flex: 1, padding: isMobile ? '12px' : '20px', maxWidth: '1100px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '14px' }}>
            <div>
              <label style={label}>Fecha</label>
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} style={{ ...input, width: '180px' }} />
            </div>
            <div style={{ flex: 1, minWidth: '180px' }}>
              <label style={label}>Estado</label>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {ESTADOS.map((e) => (
                  <button key={e.key} onClick={() => setFiltroEstado(e.key)} style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: '700', background: filtroEstado === e.key ? '#E53935' : 'var(--k-surface-2)', color: filtroEstado === e.key ? 'white' : 'var(--k-text-secondary)' }}>{e.label}</button>
                ))}
              </div>
            </div>
            <div style={{ marginLeft: 'auto', alignSelf: 'flex-end' }}>
              <button onClick={abrirNueva} style={{ ...btn('linear-gradient(135deg, #22C55E, #388E3C)'), padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="material-icons" style={{ fontSize: '18px' }}>add</span>Nueva reserva
              </button>
            </div>
          </div>

          {error && <div style={{ marginBottom: '12px', padding: '10px 14px', borderRadius: '10px', background: 'rgba(239,68,68,0.12)', color: '#EF4444', fontSize: '13px' }}>{error}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(320px, 1fr))', gap: '12px' }}>
            {loading ? (
              <div style={{ color: 'var(--k-text-secondary)', padding: '20px' }}>Cargando...</div>
            ) : reservas.length === 0 ? (
              <div style={{ color: 'var(--k-text-secondary)', padding: '30px', textAlign: 'center', background: 'var(--k-surface)', borderRadius: '14px', border: '1px solid var(--k-border)' }}>
                <span className="material-icons" style={{ fontSize: '40px', color: 'var(--k-primary)' }}>event_busy</span>
                <div style={{ marginTop: '8px' }}>No hay reservas para esta fecha</div>
              </div>
            ) : reservas.map((r) => {
              const ei = estadoInfo(r.estado)
              return (
                <div key={r.id} style={{ background: 'var(--k-surface)', border: '1px solid var(--k-border)', borderRadius: '14px', padding: '14px', boxShadow: 'var(--k-shadow-sm)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: '16px', fontWeight: '700', color: 'var(--k-text)' }}>{r.nombre_cliente}</div>
                      <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginTop: '2px' }}>{r.telefono || 'Sin teléfono'}</div>
                    </div>
                    <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', background: ei.bg, color: ei.color, whiteSpace: 'nowrap' }}>{ei.label}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '10px', fontSize: '13px' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--k-text)' }}><span className="material-icons" style={{ fontSize: '16px', color: 'var(--k-primary)' }}>schedule</span>{r.hora}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--k-text)' }}><span className="material-icons" style={{ fontSize: '16px', color: 'var(--k-primary)' }}>group</span>{r.cantidad_personas} pers.</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--k-text)' }}><span className="material-icons" style={{ fontSize: '16px', color: 'var(--k-primary)' }}>table_restaurant</span>{r.mesa_numero ? `Mesa ${r.mesa_numero}` : 'Sin mesa'}</span>
                  </div>
                  {r.notas && <div style={{ marginTop: '8px', fontSize: '12px', color: 'var(--k-text-secondary)', fontStyle: 'italic' }}>Nota: {r.notas}</div>}
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '12px' }}>
                    <button onClick={() => abrirEditar(r)} style={btn('var(--k-surface-2)', 'var(--k-text)')}>Editar</button>
                    {r.estado !== 'sentada' && r.estado !== 'cancelada' && r.estado !== 'no_presento' && (
                      <>
                        {r.estado === 'pendiente' && <button onClick={() => cambiarEstado(r, 'confirmada')} style={btn('#3B82F6')}>Confirmar</button>}
                        <button onClick={() => cambiarEstado(r, 'sentada')} style={btn('#22C55E')}>Sentada</button>
                        <button onClick={() => cambiarEstado(r, 'no_presento')} style={btn('#F59E0B', '#1a1a1a')}>No se presentó</button>
                        <button onClick={() => cambiarEstado(r, 'cancelada')} style={btn('#EF4444')}>Cancelar</button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {modal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }} onClick={() => setModal(false)}>
          <div style={{ background: 'var(--k-surface)', borderRadius: '14px', width: '92%', maxWidth: '520px', maxHeight: '85vh', overflow: 'auto', padding: '22px', boxShadow: 'var(--k-shadow-sm)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '18px' }}>{editId ? 'Editar reserva' : 'Nueva reserva'}</h3>
              <button onClick={() => setModal(false)} style={{ background: 'none', border: 'none', color: 'var(--k-text-secondary)', fontSize: '22px', cursor: 'pointer' }}>&times;</button>
            </div>
            {error && <div style={{ marginBottom: '10px', padding: '8px 10px', borderRadius: '8px', background: 'rgba(239,68,68,0.12)', color: '#EF4444', fontSize: '12px' }}>{error}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px' }}>
              <div style={{ gridColumn: isMobile ? 'auto' : '1 / -1' }}>
                <label style={label}>Nombre del cliente *</label>
                <input style={input} value={form.nombre_cliente} onChange={(e) => setForm({ ...form, nombre_cliente: e.target.value })} placeholder="Nombre y apellido" />
              </div>
              <div>
                <label style={label}>Teléfono</label>
                <input style={input} value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} placeholder="0981..." />
              </div>
              <div>
                <label style={label}>Cantidad de personas *</label>
                <input style={input} type="number" min="1" value={form.cantidad_personas} onChange={(e) => setForm({ ...form, cantidad_personas: e.target.value })} />
              </div>
              <div>
                <label style={label}>Fecha *</label>
                <input style={input} type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} />
              </div>
              <div>
                <label style={label}>Hora *</label>
                <input style={input} type="time" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} />
              </div>
              <div style={{ gridColumn: isMobile ? 'auto' : '1 / -1' }}>
                <label style={label}>Mesa (opcional)</label>
                <select style={input} value={form.mesa_id} onChange={(e) => setForm({ ...form, mesa_id: e.target.value })}>
                  <option value="">Sin mesa asignada</option>
                  {mesas.map((m) => (
                    <option key={m.id} value={m.id}>Mesa {m.numero}{m.nombre ? ` - ${m.nombre}` : ''} (cap. {m.capacidad})</option>
                  ))}
                </select>
              </div>
              {editId && (
                <div style={{ gridColumn: isMobile ? 'auto' : '1 / -1' }}>
                  <label style={label}>Estado</label>
                  <select style={input} value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
                    <option value="pendiente">Pendiente</option>
                    <option value="confirmada">Confirmada</option>
                    <option value="sentada">Sentada</option>
                    <option value="cancelada">Cancelada</option>
                    <option value="no_presento">No se presentó</option>
                  </select>
                </div>
              )}
              <div style={{ gridColumn: isMobile ? 'auto' : '1 / -1' }}>
                <label style={label}>Notas</label>
                <textarea style={{ ...input, minHeight: '70px', resize: 'vertical' }} value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} placeholder="Ej: cumpleaños, silla de bebé..." />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button onClick={() => setModal(false)} style={{ ...btn('var(--k-surface-2)', 'var(--k-text)'), flex: 1, padding: '12px' }}>Cancelar</button>
              <button onClick={guardar} disabled={guardando} style={{ ...btn('linear-gradient(135deg, #22C55E, #388E3C)'), flex: 1, padding: '12px', opacity: guardando ? 0.7 : 1 }}>{guardando ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
