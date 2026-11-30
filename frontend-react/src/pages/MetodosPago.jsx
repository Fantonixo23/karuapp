import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/useStore'
import Sidebar from '../components/Sidebar'
import UserButton from '../components/UserButton'
import FullscreenButton from '../components/FullscreenButton'
import { getApiUrl } from '../utils/api'
import { formatGuarani } from '../utils/currency'

const API_URL = getApiUrl()

const TIPOS = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta_credito', label: 'Tarjeta de crédito' },
  { value: 'tarjeta_debito', label: 'Tarjeta de débito' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'qr', label: 'QR' },
  { value: 'electronico', label: 'Electrónico' },
  { value: 'otro', label: 'Otro' },
]

const ICONOS = ['payments', 'credit_card', 'account_balance', 'qr_code', 'qr_code_scanner', 'wallet', 'money', 'receipt', 'smartphone', 'paid', 'contactless', 'point_of_sale']

const FORM_VACIO = {
  nombre: '', etiqueta: '', tipo: 'otro', icono: 'payments', color: '#4CAF50', orden: 0,
  descripcion: '', instrucciones: '', banco: '', cuenta: '', qr_url: '', terminal: '', proveedor: '',
  activo: true, disponible_interno: true, disponible_online: false, requiere_verificacion: false,
  es_efectivo: false, permite_vuelto: false,
}

const st = {
  page: { minHeight: '100vh', background: 'transparent', fontFamily: "'Inter', 'Roboto', sans-serif" },
  header: { background: 'var(--k-surface)', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(229,57,53,0.2)' },
  content: { padding: '24px', maxWidth: '1500px', margin: '0 auto', overflow: 'auto', height: 'calc(100vh - 64px)' },
  card: { background: 'var(--k-surface-2)', borderRadius: '14px', padding: '16px', border: '1px solid var(--k-border)' },
  input: { width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--k-border)', background: 'var(--k-surface)', color: 'var(--k-text)', fontSize: '13px', boxSizing: 'border-box' },
  btn: { padding: '9px 14px', border: '1px solid var(--k-border)', borderRadius: '10px', background: 'var(--k-surface)', color: 'var(--k-text)', cursor: 'pointer', fontSize: '12px', fontWeight: '600' },
  btnPrimary: { padding: '10px 16px', border: 'none', borderRadius: '10px', background: 'linear-gradient(135deg, #E53935, #F57C00)', color: 'var(--k-text)', cursor: 'pointer', fontSize: '13px', fontWeight: '700' },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' },
  modal: { background: 'var(--k-surface-2)', borderRadius: '14px', padding: '24px', width: '92%', maxWidth: '720px', maxHeight: '90vh', overflow: 'auto' },
}

async function api(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  })
  return res.json()
}

export default function MetodosPago() {
  const initDarkMode = useStore((s) => s.initDarkMode)
  const isMobile = useStore((s) => s.isMobile)

  const [tab, setTab] = useState('config')
  const [metodos, setMetodos] = useState([])
  const [pagos, setPagos] = useState([])
  const [totalPagos, setTotalPagos] = useState(0)
  const [reporte, setReporte] = useState(null)
  const [historial, setHistorial] = useState([])
  const [filtros, setFiltros] = useState({ estado: '', tipo: '', metodo_id: '', desde: '', hasta: '' })
  const [form, setForm] = useState(FORM_VACIO)
  const [editId, setEditId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [showReembolso, setShowReembolso] = useState(null)
  const [showHistorial, setShowHistorial] = useState(null)
  const [reembolso, setReembolso] = useState({ monto: '', motivo: '', referencia: '' })
  const [msg, setMsg] = useState('')
  const [cargando, setCargando] = useState(false)

  useEffect(() => { initDarkMode(); cargarMetodos() }, [])

  const cargarMetodos = async () => {
    try {
      const data = await api('/metodos-pago')
      if (data.success) setMetodos(data.metodos_pago || [])
    } catch { setMsg('No se pudieron cargar los métodos de pago') }
  }

  const cargarPagos = async () => {
    setCargando(true)
    try {
      const params = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v))
      const data = await api(`/pagos?${params}`)
      if (data.success) {
        setPagos(data.pagos || [])
        setTotalPagos(Number(data.total || 0))
      }
    } catch { setMsg('No se pudieron cargar los pagos') }
    setCargando(false)
  }

  const cargarReporte = async () => {
    setCargando(true)
    try {
      const params = new URLSearchParams(Object.entries(filtros).filter(([k, v]) => v && ['desde', 'hasta'].includes(k)))
      const data = await api(`/pagos/reporte?${params}`)
      if (data.success) setReporte(data)
    } catch { setMsg('No se pudo cargar el reporte') }
    setCargando(false)
  }

  useEffect(() => {
    if (tab === 'config') cargarMetodos()
    if (tab === 'pagos') cargarPagos()
    if (tab === 'reportes') cargarReporte()
  }, [tab])

  const abrirForm = (metodo) => {
    const config = typeof metodo?.datos_config === 'string'
      ? JSON.parse(metodo.datos_config || '{}')
      : (metodo?.datos_config || {})
    setForm({
      nombre: metodo?.nombre || '',
      etiqueta: metodo?.etiqueta || '',
      tipo: metodo?.tipo || 'otro',
      icono: metodo?.icono || 'payments',
      color: metodo?.color || '#4CAF50',
      orden: Number(metodo?.orden || 0),
      descripcion: metodo?.descripcion || '',
      instrucciones: metodo?.instrucciones || '',
      banco: config.banco || '',
      cuenta: config.cuenta || '',
      qr_url: config.qr_url || '',
      terminal: config.terminal || '',
      proveedor: config.proveedor || '',
      activo: metodo ? Boolean(metodo.activo) : true,
      disponible_interno: metodo ? Boolean(metodo.disponible_interno) : true,
      disponible_online: metodo ? Boolean(metodo.disponible_online) : false,
      requiere_verificacion: metodo ? Boolean(metodo.requiere_verificacion) : false,
      es_efectivo: metodo ? Boolean(metodo.es_efectivo) : false,
      permite_vuelto: metodo ? Boolean(metodo.permite_vuelto) : false,
    })
    setEditId(metodo?.id || null)
    setMsg('')
    setShowForm(true)
  }

  const guardar = async () => {
    if (!form.nombre.trim() || !form.etiqueta.trim()) {
      setMsg('Nombre y etiqueta son requeridos')
      return
    }
    setCargando(true)
    try {
      const data = await api(editId ? `/metodos-pago/${editId}/editar` : '/metodos-pago/crear', {
        method: editId ? 'PUT' : 'POST',
        body: JSON.stringify({ ...form, orden: Number(form.orden) || 0 }),
      })
      if (!data.success) throw new Error(data.error || 'Error al guardar')
      setShowForm(false)
      setMsg('Método guardado correctamente')
      await cargarMetodos()
    } catch (e) { setMsg(e.message) }
    setCargando(false)
  }

  const eliminar = async (metodo) => {
    if (!window.confirm(`¿Eliminar "${metodo.etiqueta}"? Si tiene historial se desactivará.`)) return
    const data = await api(`/metodos-pago/${metodo.id}/eliminar`, { method: 'DELETE' })
    setMsg(data.message || 'Método eliminado o desactivado')
    await cargarMetodos()
  }

  const subirQr = async (metodo, file) => {
    if (!file) return
    const body = new FormData()
    body.append('qr', file)
    const res = await fetch(`${API_URL}/metodos-pago/${metodo.id}/qr`, { method: 'POST', body })
    const data = await res.json()
    setMsg(data.success ? 'QR actualizado' : (data.error || 'No se pudo subir el QR'))
    await cargarMetodos()
  }

  const cambiarEstado = async (id, accion, observacion = '') => {
    const data = await api(`/pagos/${id}/${accion}`, { method: 'POST', body: JSON.stringify({ observacion }) })
    setMsg(data.success ? `Pago #${id} actualizado` : (data.error || 'No se pudo actualizar'))
    await cargarPagos()
  }

  const confirmarReembolso = async () => {
    const monto = Number(reembolso.monto)
    if (!monto || monto <= 0) { setMsg('Ingrese un monto válido'); return }
    const data = await api(`/pagos/${showReembolso.id}/reembolsar`, {
      method: 'POST',
      body: JSON.stringify({ monto, motivo: reembolso.motivo, referencia: reembolso.referencia }),
    })
    setMsg(data.success ? 'Reembolso registrado' : (data.error || 'No se pudo reembolsar'))
    setShowReembolso(null)
    await cargarPagos()
  }

  const verHistorial = async (pago) => {
    const data = await api(`/pagos/${pago.id}/historial`)
    setHistorial(data.historial || [])
    setShowHistorial(pago)
  }

  const campo = (label, key, type = 'text') => (
    <div style={{ marginBottom: '10px' }}>
      <label style={{ display: 'block', fontSize: '11px', color: 'var(--k-text-secondary)', marginBottom: '4px' }}>{label}</label>
      <input type={type} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} style={st.input} />
    </div>
  )

  const checkCampo = (label, key) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--k-text-secondary)', cursor: 'pointer' }}>
      <input type="checkbox" checked={Boolean(form[key])} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} style={{ width: '16px', height: '16px' }} />
      {label}
    </label>
  )

  return (
    <div style={st.page}>
      <div style={st.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link to="/app/configuracion" style={{ width: '36px', height: '36px', border: '1px solid var(--k-border)', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
            <span className="material-icons">arrow_back</span>
          </Link>
          <span className="material-icons" style={{ color: 'var(--k-primary)' }}>payments</span>
          <span style={{ fontSize: '20px', fontWeight: '700', color: 'var(--k-text)' }}>MÉTODOS DE PAGO</span>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {!isMobile && <FullscreenButton />}
          <UserButton />
        </div>
      </div>

      <div style={{ display: 'grid', height: 'calc(100vh - 64px)', gridTemplateColumns: isMobile ? '1fr' : '70px 1fr', paddingBottom: isMobile ? '60px' : 0 }}>
        <Sidebar activePath="/app/configuracion" />
        <div style={st.content}>
          {msg && <div style={{ ...st.card, marginBottom: '12px', color: msg.includes('Error') || msg.includes('No se') ? 'var(--k-primary)' : 'var(--k-success)', fontSize: '13px' }}>{msg}</div>}

          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
            {[['config', 'Configuración'], ['pagos', 'Registros de pago'], ['reportes', 'Reportes']].map(([key, label]) => (
              <button key={key} onClick={() => { setTab(key); setMsg('') }} style={{ ...st.btn, borderColor: tab === key ? 'var(--k-primary)' : 'var(--k-border)', color: tab === key ? 'var(--k-primary)' : 'var(--k-text)' }}>
                {label}
              </button>
            ))}
          </div>

          {tab === 'config' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <p style={{ color: 'var(--k-text-secondary)', fontSize: '13px', margin: 0 }}>Catálogo por restaurante. Los cambios se reflejan en Caja y en el cobro online.</p>
                <button onClick={() => abrirForm(null)} style={st.btnPrimary}>+ Nuevo método</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                {metodos.map((m) => {
                  const config = typeof m.datos_config === 'string' ? JSON.parse(m.datos_config || '{}') : (m.datos_config || {})
                  return (
                    <div key={m.id} style={{ ...st.card, opacity: m.activo ? 1 : 0.6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                        <span className="material-icons" style={{ color: m.color || 'var(--k-primary)', fontSize: '28px' }}>{m.icono || 'payments'}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ color: 'var(--k-text)', fontWeight: '700', fontSize: '14px' }}>{m.etiqueta}</div>
                          <div style={{ color: 'var(--k-text-secondary)', fontSize: '11px' }}>{m.tipo} · orden {m.orden}</div>
                        </div>
                        <span style={{ color: m.activo ? 'var(--k-success)' : 'var(--k-text-secondary)', fontSize: '11px' }}>{m.activo ? 'ACTIVO' : 'INACTIVO'}</span>
                      </div>
                      <p style={{ color: 'var(--k-text-secondary)', fontSize: '12px', minHeight: '30px', margin: '0 0 8px' }}>{m.descripcion || 'Sin descripción'}</p>
                      {config.qr_url && <img src={config.qr_url} alt={`QR ${m.etiqueta}`} style={{ width: '64px', height: '64px', objectFit: 'contain', background: '#fff', borderRadius: '8px', marginBottom: '8px' }} />}
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button onClick={() => abrirForm(m)} style={st.btn}>Editar</button>
                        <label style={{ ...st.btn, cursor: 'pointer' }}>
                          Subir QR
                          <input type="file" accept="image/*" hidden onChange={(e) => subirQr(m, e.target.files?.[0])} />
                        </label>
                        <button onClick={() => eliminar(m)} style={{ ...st.btn, color: 'var(--k-primary)' }}>Eliminar</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {tab === 'pagos' && (
            <div style={st.card}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                <select value={filtros.estado} onChange={(e) => setFiltros({ ...filtros, estado: e.target.value })} style={st.input}>
                  <option value="">Todos los estados</option>
                  {['confirmado', 'pendiente_verificacion', 'parcial', 'rechazado', 'cancelado', 'reembolsado'].map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
                <select value={filtros.tipo} onChange={(e) => setFiltros({ ...filtros, tipo: e.target.value })} style={st.input}>
                  <option value="">Todos los tipos</option>
                  <option value="cobro">Cobro</option>
                  <option value="reembolso">Reembolso</option>
                </select>
                <select value={filtros.metodo_id} onChange={(e) => setFiltros({ ...filtros, metodo_id: e.target.value })} style={st.input}>
                  <option value="">Todos los métodos</option>
                  {metodos.map((m) => <option key={m.id} value={m.id}>{m.etiqueta}</option>)}
                </select>
                <input type="date" value={filtros.desde} onChange={(e) => setFiltros({ ...filtros, desde: e.target.value })} style={st.input} />
                <input type="date" value={filtros.hasta} onChange={(e) => setFiltros({ ...filtros, hasta: e.target.value })} style={st.input} />
                <button onClick={cargarPagos} style={st.btnPrimary}>Filtrar</button>
              </div>
              <p style={{ color: 'var(--k-text-secondary)', fontSize: '12px' }}>{totalPagos} registros {cargando ? '(cargando...)' : ''}</p>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                  <thead>
                    <tr>
                      {['ID', 'Pedido', 'Método', 'Tipo', 'Monto', 'Estado', 'Referencia', 'Operador', 'Acciones'].map((h) => (
                        <th key={h} style={{ textAlign: 'left', padding: '8px', borderBottom: '1px solid var(--k-border)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pagos.map((p) => (
                      <tr key={p.id}>
                        <td style={{ padding: '8px', borderBottom: '1px solid var(--k-border)' }}>#{p.id}</td>
                        <td style={{ padding: '8px', borderBottom: '1px solid var(--k-border)' }}>#{p.pedido_id}</td>
                        <td style={{ padding: '8px', borderBottom: '1px solid var(--k-border)' }}>{p.metodo_etiqueta || p.metodo_pago}</td>
                        <td style={{ padding: '8px', borderBottom: '1px solid var(--k-border)' }}>{p.tipo}</td>
                        <td style={{ padding: '8px', borderBottom: '1px solid var(--k-border)' }}>{formatGuarani(p.monto_pyg || 0)}</td>
                        <td style={{ padding: '8px', borderBottom: '1px solid var(--k-border)' }}>{p.estado}</td>
                        <td style={{ padding: '8px', borderBottom: '1px solid var(--k-border)' }}>{p.referencia || '-'}</td>
                        <td style={{ padding: '8px', borderBottom: '1px solid var(--k-border)' }}>{p.operador_nombre || '-'}</td>
                        <td style={{ padding: '8px', borderBottom: '1px solid var(--k-border)' }}>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {['pendiente', 'pendiente_verificacion', 'parcial'].includes(p.estado) && p.tipo === 'cobro' && (
                              <>
                                <button onClick={() => cambiarEstado(p.id, 'confirmar')} style={st.btn}>Confirmar</button>
                                <button onClick={() => cambiarEstado(p.id, 'rechazar')} style={{ ...st.btn, color: 'var(--k-primary)' }}>Rechazar</button>
                              </>
                            )}
                            {!['confirmado', 'pagado', 'reembolsado', 'cancelado'].includes(p.estado) && (
                              <button onClick={() => cambiarEstado(p.id, 'cancelar')} style={st.btn}>Cancelar</button>
                            )}
                            {['confirmado', 'pagado'].includes(p.estado) && p.tipo === 'cobro' && (
                              <button onClick={() => { setShowReembolso(p); setReembolso({ monto: '', motivo: '', referencia: '' }) }} style={{ ...st.btn, color: 'var(--k-primary)' }}>Reembolsar</button>
                            )}
                            <button onClick={() => verHistorial(p)} style={st.btn}>Historial</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'reportes' && reporte && (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                {[
                  ['Confirmado', reporte.resumen.total_confirmado],
                  ['Pendiente', reporte.resumen.total_pendiente],
                  ['Reembolsado', reporte.resumen.total_reembolsado],
                  ['Neto', reporte.resumen.total_neto],
                ].map(([label, valor]) => (
                  <div key={label} style={st.card}>
                    <p style={{ color: 'var(--k-text-secondary)', fontSize: '11px', margin: '0 0 6px' }}>{label}</p>
                    <p style={{ color: 'var(--k-text)', fontSize: '18px', fontWeight: '700', margin: 0 }}>{formatGuarani(valor || 0)}</p>
                  </div>
                ))}
              </div>
              <div style={st.card}>
                {reporte.metodos.map((m) => (
                  <div key={m.metodo} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--k-border)', color: 'var(--k-text-secondary)', fontSize: '13px' }}>
                    <span>{m.etiqueta || m.metodo}</span>
                    <span>{formatGuarani(m.confirmado)} · {m.cantidad} pagos</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showForm && (
            <div style={st.overlay}>
              <div style={st.modal}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ color: 'var(--k-text)', fontSize: '18px', margin: 0 }}>{editId ? 'Editar método' : 'Nuevo método de pago'}</h3>
                  <span className="material-icons" style={{ cursor: 'pointer', color: 'var(--k-text-secondary)' }} onClick={() => setShowForm(false)}>close</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0 12px' }}>
                  {campo('Nombre (clave)', 'nombre')}
                  {campo('Etiqueta visible', 'etiqueta')}
                  <div style={{ marginBottom: '10px' }}>
                    <label style={{ display: 'block', fontSize: '11px', color: 'var(--k-text-secondary)', marginBottom: '4px' }}>Tipo</label>
                    <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} style={st.input}>
                      {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </div>
                  <div style={{ marginBottom: '10px' }}>
                    <label style={{ display: 'block', fontSize: '11px', color: 'var(--k-text-secondary)', marginBottom: '4px' }}>Icono</label>
                    <select value={form.icono} onChange={(e) => setForm({ ...form, icono: e.target.value })} style={st.input}>
                      {ICONOS.map((i) => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </div>
                  {campo('Color', 'color', 'color')}
                  {campo('Orden', 'orden', 'number')}
                  {campo('Banco', 'banco')}
                  {campo('Cuenta', 'cuenta')}
                  {campo('QR URL', 'qr_url')}
                  {campo('Terminal', 'terminal')}
                  {campo('Proveedor', 'proveedor')}
                </div>
                {campo('Descripción', 'descripcion')}
                <div style={{ marginBottom: '12px' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--k-text-secondary)', marginBottom: '4px' }}>Instrucciones para el cliente</label>
                  <textarea value={form.instrucciones} onChange={(e) => setForm({ ...form, instrucciones: e.target.value })} rows={3} style={st.input} />
                </div>
                <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginBottom: '16px' }}>
                  {checkCampo('Activo', 'activo')}
                  {checkCampo('Disponible en Caja', 'disponible_interno')}
                  {checkCampo('Disponible online', 'disponible_online')}
                  {checkCampo('Requiere verificación', 'requiere_verificacion')}
                  {checkCampo('Es efectivo', 'es_efectivo')}
                  {checkCampo('Permite vuelto', 'permite_vuelto')}
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={() => setShowForm(false)} style={{ ...st.btn, flex: 1 }}>Cancelar</button>
                  <button onClick={guardar} disabled={cargando} style={{ ...st.btnPrimary, flex: 2 }}>{cargando ? 'Guardando...' : 'Guardar'}</button>
                </div>
              </div>
            </div>
          )}

          {showReembolso && (
            <div style={st.overlay}>
              <div style={{ ...st.modal, maxWidth: '420px' }}>
                <h3 style={{ color: 'var(--k-text)', fontSize: '18px', margin: '0 0 12px' }}>Reembolsar pago #{showReembolso.id}</h3>
                <p style={{ color: 'var(--k-text-secondary)', fontSize: '13px' }}>Monto original: {formatGuarani(showReembolso.monto_pyg || 0)}</p>
                <div style={{ marginBottom: '10px' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--k-text-secondary)', marginBottom: '4px' }}>Monto a reembolsar</label>
                  <input type="number" value={reembolso.monto} onChange={(e) => setReembolso({ ...reembolso, monto: e.target.value })} style={st.input} />
                </div>
                <div style={{ marginBottom: '10px' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--k-text-secondary)', marginBottom: '4px' }}>Motivo</label>
                  <input type="text" value={reembolso.motivo} onChange={(e) => setReembolso({ ...reembolso, motivo: e.target.value })} style={st.input} />
                </div>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--k-text-secondary)', marginBottom: '4px' }}>Referencia</label>
                  <input type="text" value={reembolso.referencia} onChange={(e) => setReembolso({ ...reembolso, referencia: e.target.value })} style={st.input} />
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={() => setShowReembolso(null)} style={{ ...st.btn, flex: 1 }}>Cancelar</button>
                  <button onClick={confirmarReembolso} style={{ ...st.btnPrimary, flex: 2 }}>Registrar reembolso</button>
                </div>
              </div>
            </div>
          )}

          {showHistorial && (
            <div style={st.overlay}>
              <div style={{ ...st.modal, maxWidth: '520px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <h3 style={{ color: 'var(--k-text)', fontSize: '18px', margin: 0 }}>Historial del pago #{showHistorial.id}</h3>
                  <span className="material-icons" style={{ cursor: 'pointer', color: 'var(--k-text-secondary)' }} onClick={() => setShowHistorial(null)}>close</span>
                </div>
                {historial.map((h) => (
                  <div key={h.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--k-border)', color: 'var(--k-text-secondary)', fontSize: '12px' }}>
                    <div>{h.estado_anterior || '—'} → <strong style={{ color: 'var(--k-text)' }}>{h.estado_nuevo}</strong></div>
                    <div>{formatGuarani(h.monto || 0)} · {h.operador_nombre || 'sistema'} · {new Date(h.created_at).toLocaleString('es-PY')}</div>
                    {h.observacion && <div>{h.observacion}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
