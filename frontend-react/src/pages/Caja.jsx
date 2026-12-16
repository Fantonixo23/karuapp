import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import FullscreenButton from '../components/FullscreenButton'
import UserButton from '../components/UserButton'
import CantidadInput from '../components/CantidadInput'
import { useStore } from '../store/useStore'

import { formatGuarani } from '../utils/currency'
import { TicketFactura } from '../components/Ticket'
import { printTicketFactura } from '../utils/qzPrint'

import { getApiUrl } from '../utils/api'
const API_URL = getApiUrl()

const PROPINAS = [
  { porcentaje: 0, label: 'Sin Propina' },
  { porcentaje: 5, label: '5%' },
  { porcentaje: 10, label: '10%' },
  { porcentaje: 15, label: '15%' },
  { porcentaje: 20, label: '20%' }
]

const METODOS_FALLBACK = [
  { nombre: 'efectivo', etiqueta: 'Efectivo', tipo: 'efectivo', activo: true, disponible_interno: true, es_efectivo: true, permite_vuelto: true },
  { nombre: 'tarjeta_credito', etiqueta: 'Tarjeta de crédito', tipo: 'tarjeta_credito', activo: true, disponible_interno: true },
  { nombre: 'tarjeta_debito', etiqueta: 'Tarjeta de débito', tipo: 'tarjeta_debito', activo: true, disponible_interno: true },
  { nombre: 'transferencia', etiqueta: 'Transferencia', tipo: 'transferencia', activo: true, disponible_interno: true, requiere_verificacion: true },
  { nombre: 'qr', etiqueta: 'QR', tipo: 'qr', activo: true, disponible_interno: true, requiere_verificacion: true },
  { nombre: 'electronico', etiqueta: 'Pago electrónico', tipo: 'electronico', activo: true, disponible_interno: true, requiere_verificacion: true },
  { nombre: 'otro', etiqueta: 'Otro', tipo: 'otro', activo: true, disponible_interno: true },
]

const DENOMINACIONES = [
  { valor: 100000, label: '100.000 Gs' },
  { valor: 50000, label: '50.000 Gs' },
  { valor: 20000, label: '20.000 Gs' },
  { valor: 10000, label: '10.000 Gs' },
  { valor: 5000, label: '5.000 Gs' },
  { valor: 2000, label: '2.000 Gs' },
  { valor: 1000, label: '1.000 Gs' },
  { valor: 500, label: '500 Gs' },
  { valor: 100, label: '100 Gs' },
  { valor: 50, label: '50 Gs' },
]

const s = (dm) => ({
  page: { minHeight: '100vh', background: 'transparent', fontFamily: "'Roboto', sans-serif" },
  header: { background: 'var(--k-surface)', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(229,57,53,0.2)' },
  headerTitle: { color: 'var(--k-primary)', fontSize: '22px', fontWeight: '700', margin: 0 },
  content: { padding: '24px', maxWidth: '1800px', margin: '0 auto' },
  overlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' },
  modal: { background: 'var(--k-surface-2)', borderRadius: '14px', padding: '25px', width: '90%', maxWidth: '500px', maxHeight: '90vh', overflow: 'auto' },
  modalLg: { background: 'var(--k-surface-2)', borderRadius: '14px', padding: '25px', width: '90%', maxWidth: '700px', maxHeight: '90vh', overflow: 'auto' },
  card: { background: 'var(--k-surface-2)', borderRadius: '14px', padding: '16px', boxShadow: 'var(--k-shadow-sm)' },
  input: { width: '100%', padding: '10px 14px', border: 'none', borderRadius: '10px', background: 'var(--k-surface-2)', color: 'var(--k-text)', fontSize: '14px', outline: 'none', boxSizing: 'border-box' },
  btn: { padding: '10px 20px', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '14px', fontWeight: '600' },
  btnPrimary: { padding: '12px 24px', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '16px', fontWeight: '700', background: 'linear-gradient(135deg, #E53935, #F57C00)', color: 'var(--k-text)' },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' },
  grid4: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '10px' },
})

export default function Caja() {

  const darkMode = useStore((s) => s.darkMode)
  const toggleDarkMode = useStore((s) => s.toggleDarkMode)
  const initDarkMode = useStore((s) => s.initDarkMode)
  const isMobile = useStore((s) => s.isMobile)
  const user = useStore((s) => s.user)
  const setUser = useStore((s) => s.setUser)

  const [hora, setHora] = useState(new Date())

  const [filtroMesas, setFiltroMesas] = useState('todos')
  const [deliveryPedidos, setDeliveryPedidos] = useState([])
  const [deliveryPedidoSeleccionado, setDeliveryPedidoSeleccionado] = useState(null)
  const [mostrarDelivery, setMostrarDelivery] = useState(false)
  const [autoservicioPedidos, setAutoservicioPedidos] = useState([])
  const [autoservicioPedidoSeleccionado, setAutoservicioPedidoSeleccionado] = useState(null)
  const [mostrarAutoservicio, setMostrarAutoservicio] = useState(false)

  // Caja session
  const [session, setSession] = useState(null)
  const [loadingSession, setLoadingSession] = useState(true)
  const [showApertura, setShowApertura] = useState(false)
  const [fondoInicial, setFondoInicial] = useState('')
  const [restaurantesAdmin, setRestaurantesAdmin] = useState([])
  const [restauranteSlug, setRestauranteSlug] = useState(user?.restauranteSlug || '')


  // Mesas & cobro
  const [mesas, setMesas] = useState([])
  const [mesaSeleccionada, setMesaSeleccionada] = useState(null)
  const [pedidosMesa, setPedidosMesa] = useState([])
  const [cargando, setCargando] = useState(false)
  const [pagosCaja, setPagosCaja] = useState([{ metodo_pago: 'efectivo', monto: '', monto_recibido: '', referencia: '', marca_tarjeta: '', ultimos_4: '', cuotas: '1', terminal: '', proveedor: '' }])
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const [propina, setPropina] = useState(0)
  const [propinaCustom, setPropinaCustom] = useState('')
  const [modalCobrar, setModalCobrar] = useState(false)
  const [modalConfirmarCobro, setModalConfirmarCobro] = useState(false)
  const [clienteDatos, setClienteDatos] = useState({ nombre: '', ruc: '', tipo: 'consumidor' })
  const [rucResults, setRucResults] = useState([])
  const [rucSearching, setRucSearching] = useState(false)
  const [rucShowDropdown, setRucShowDropdown] = useState(false)
  const [rucError, setRucError] = useState('')
  const rucDebounceRef = useRef(null)
  const buscarRuc = (query) => {
    if (rucDebounceRef.current) clearTimeout(rucDebounceRef.current)
    if (query.length < 3) { setRucResults([]); setRucShowDropdown(false); return }
    rucDebounceRef.current = setTimeout(async () => {
      setRucSearching(true)
      setRucError('')
      try {
        const res = await fetch(`${API_URL}/facturacion/buscar-ruc?q=${encodeURIComponent(query)}`)
        const data = await res.json()
        if (data.success) {
          setRucResults(data.resultados || [])
          setRucShowDropdown(data.resultados?.length > 0)
        } else {
          setRucResults([])
          setRucShowDropdown(false)
          setRucError(data.error || 'Error al consultar RUC')
        }
      } catch { setRucResults([]); setRucShowDropdown(false); setRucError('Error de conexión') }
      setRucSearching(false)
    }, 300)
  }

  // ====================== BUSQUEDA REIMPRESION ======================

  const LIMITE_PAGINA = 15

  const buscarHistorial = async (pagina = 1) => {
    setBuscando(true)
    setResultadoExpandido(null)
    try {
      const params = new URLSearchParams({
        limit: String(LIMITE_PAGINA),
        offset: String((pagina - 1) * LIMITE_PAGINA),
        fecha_desde: fechaDesde || '',
        fecha_hasta: fechaHasta || '',
        cliente_nombre: buscarCliente,
        cliente_ruc: buscarRucInput,
        numero_orden: buscarOrden,
        numero_factura: buscarFactura,
        timbrado: buscarTimbrado,
      })
      const res = await fetch(`${API_URL}/pedidos/pagados?${params}`)
      const data = await res.json()
      if (data.success) {
        setResultadosBusqueda(data.pedidos || [])
        setTotalResultados(data.total || 0)
        setPaginaActual(pagina)
      }
    } catch { }
    setBuscando(false)
  }

  const buscarRucReimpresion = (query) => {
    if (rucDebounceRef.current) clearTimeout(rucDebounceRef.current)
    if (query.length < 3) { setRucResults([]); setRucShowDropdown(false); return }
    rucDebounceRef.current = setTimeout(async () => {
      setRucSearching(true)
      setRucError('')
      try {
        const res = await fetch(`${API_URL}/facturacion/buscar-ruc?q=${encodeURIComponent(query)}`)
        const data = await res.json()
        if (data.success) {
          setRucResults(data.resultados || [])
          setRucShowDropdown(data.resultados?.length > 0)
        } else {
          setRucResults([])
          setRucShowDropdown(false)
          setRucError(data.error || 'Error al consultar RUC')
        }
      } catch { setRucResults([]); setRucShowDropdown(false); setRucError('Error de conexión') }
      setRucSearching(false)
    }, 300)
  }

  const limpiarFiltros = () => {
    setBuscarCliente('')
    setBuscarRucInput('')
    setBuscarOrden('')
    setBuscarFactura('')
    setBuscarTimbrado('')
    setFechaDesde('')
    setFechaHasta('')
    setResultadosBusqueda([])
    setTotalResultados(0)
    setPaginaActual(1)
    setResultadoExpandido(null)
  }

  const formatearFecha = (iso) => {
    if (!iso) return ''
    const d = new Date(iso)
    return d.toLocaleDateString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  const [generarFactura, setGenerarFactura] = useState(false)
  const [tipoIva, setTipoIva] = useState(10)
  const [showTicket, setShowTicket] = useState(false)
  const [ticketData, setTicketData] = useState(null)
  const [empresa, setEmpresa] = useState({ nombre: '', ruc: '', direccion: '', telefono: '', timbrado: '', establecimiento: '001' })
  const [metodosApi, setMetodosApi] = useState([])
  const [vuelto, setVuelto] = useState(0)
  const [entregando, setEntregando] = useState({})

  // Ingreso / Retiro
  const [showMovimiento, setShowMovimiento] = useState(false)
  const [movTipo, setMovTipo] = useState('ingreso_extra')
  const [movMonto, setMovMonto] = useState('')
  const [movMotivo, setMovMotivo] = useState('')

  // Cierre
  const [showCierre, setShowCierre] = useState(false)
  const [denominaciones, setDenominaciones] = useState(DENOMINACIONES.map(d => ({ ...d, cantidad: '' })))
  const [obsCierre, setObsCierre] = useState('')
  const [resultadoCierre, setResultadoCierre] = useState(null)
  const [showCorteTicket, setShowCorteTicket] = useState(false)

  // Reimpresion
  const [modalReimpresion, setModalReimpresion] = useState(false)
  const [buscarCliente, setBuscarCliente] = useState('')
  const [buscarRucInput, setBuscarRucInput] = useState('')
  const [buscarOrden, setBuscarOrden] = useState('')
  const [buscarFactura, setBuscarFactura] = useState('')
  const [buscarTimbrado, setBuscarTimbrado] = useState('')
  const [fechaDesde, setFechaDesde] = useState('')
  const [fechaHasta, setFechaHasta] = useState('')
  const [resultadosBusqueda, setResultadosBusqueda] = useState([])
  const [totalResultados, setTotalResultados] = useState(0)
  const [paginaActual, setPaginaActual] = useState(1)
  const [resultadoExpandido, setResultadoExpandido] = useState(null)
  const [buscando, setBuscando] = useState(false)
  const [reimprimiendoId, setReimprimiendoId] = useState(null)

  const totalPaginas = Math.max(1, Math.ceil(totalResultados / LIMITE_PAGINA))

  const st = s(darkMode)

  const fechaStr = hora.toLocaleDateString('es-PY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const horaStr = hora.toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' })

  const seleccionarRestauranteAdmin = (slug) => {
    setRestauranteSlug(slug)
    if (user) setUser({ ...user, restauranteSlug: slug })
  }

  const cargarRestaurantesAdmin = async () => {
    if (user?.rol !== 'superadmin') return
    try {
      const res = await fetch(`${API_URL}/admin/restaurantes`)
      const data = await res.json()
      const lista = Array.isArray(data) ? data : data.restaurantes || []
      const activos = lista.filter((r) => r.activo && !['bloqueada', 'suspendido'].includes(r.estado_licencia))
      setRestaurantesAdmin(activos)
      const inicial = activos.find((r) => r.slug === restauranteSlug) || activos[0]
      if (inicial && inicial.slug !== restauranteSlug) seleccionarRestauranteAdmin(inicial.slug)
    } catch {}
  }

  // ====================== APERTURA DE CAJA ======================
  const verificarSesion = async () => {
    setLoadingSession(true)
    try {
      const res = await fetch(`${API_URL}/caja/sesion-actual`)
      const data = await res.json()
      if (data.success && data.session) {
        setSession(data.session)
        setShowApertura(false)
      } else {
        setSession(null)
        setShowApertura(true)
      }
    } catch { setSession(null); setShowApertura(true) }
    setLoadingSession(false)
  }

  const abrirCaja = async () => {
    if (user?.rol === 'superadmin' && !restauranteSlug) {
      alert('Elegí un establecimiento antes de abrir la caja')
      return
    }
    const fondo = parseFloat(fondoInicial) || 0
    try {
      const res = await fetch(`${API_URL}/caja/apertura`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fondo_inicial: fondo })
      })
      const data = await res.json()
      if (data.success) {
        setSession(data.session)
        setShowApertura(false)
        setFondoInicial('')
        await cargarDatos()
      } else alert(data.error || 'Error al abrir caja')
    } catch (e) { alert('Error de conexión') }
  }

  // ====================== DATOS INICIALES ======================

  const cargarDatos = async () => {
    try {
      const [resMesas, resHistorial, resMetodos, resDelivery, resAutoservicio] = await Promise.all([
        fetch(`${API_URL}/mesas`),
        fetch(`${API_URL}/caja/movimientos`),
        fetch(`${API_URL}/facturacion/metodos-pago`),
        fetch(`${API_URL}/pedidos?delivery=true`),
        fetch(`${API_URL}/pedidos?tipo_pedido=autoservicio`),
      ])
      const dataMesas = await resMesas.json()
      if (dataMesas.success) setMesas(dataMesas.mesas || [])
      const dataMetodos = await resMetodos.json()
      if (dataMetodos.success) setMetodosApi(dataMetodos.metodos_pago || [])
      const dataDelivery = await resDelivery.json()
      if (dataDelivery.success) setDeliveryPedidos(dataDelivery.pedidos || [])
      const dataAutoservicio = await resAutoservicio.json()
      if (dataAutoservicio.success) setAutoservicioPedidos(dataAutoservicio.pedidos || [])
    } catch {}
  }

  const cargarDatosEmpresa = async () => {
    try {
      const res = await fetch(`${API_URL}/facturacion/config`)
      const data = await res.json()
      if (data.success) {
        const c = data.config
        setEmpresa({ nombre: c.nombre_empresa || '', ruc: c.ruc || '', direccion: c.direccion || '', telefono: c.telefono || '', timbrado: c.timbrado_numero || '', establecimiento: c.establecimiento || '001' })
      }
    } catch {}
  }

  useEffect(() => {
    initDarkMode(); cargarRestaurantesAdmin(); verificarSesion(); cargarDatosEmpresa()
  }, [])
  useEffect(() => {
    const t = setInterval(() => setHora(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (session) { cargarDatos() }
  }, [session])

  // ====================== CALCULOS ======================

  const redondearGs = (valor) => Math.round(valor / 50) * 50
  const formatearNumero = (val) => {
    if (!val) return ''
    const num = parseInt(val.replace(/[^0-9]/g, ''), 10)
    if (isNaN(num)) return ''
    return num.toLocaleString('es-PY')
  }
  const handleMontoChange = (setter) => (e) => {
    setter(e.target.value.replace(/[^0-9]/g, ''))
  }

  const calcularTotal = () => {
    if (!pedidosMesa || pedidosMesa.length === 0) return 0
    return redondearGs(pedidosMesa.reduce((sum, p) => sum + parseFloat(p.total || 0), 0))
  }

  const calcularPropina = () => {
    const total = calcularTotal()
    if (propinaCustom) return parseFloat(propinaCustom) || 0
    return total * (propina / 100)
  }

  const calcularIva = () => {
    const total = calcularTotal()
    if (tipoIva === 0) return { monto: 0, subtotal: total }
    const ivaMonto = total * tipoIva / (100 + tipoIva)
    return { monto: ivaMonto, subtotal: total - ivaMonto }
  }

  const totalConPropina = calcularTotal() + calcularPropina()

  const metodoPago = pagosCaja[0]?.metodo_pago || 'efectivo'
  const totalPagosCaja = () => pagosCaja.reduce((sum, p) => sum + (Math.round(Number(p.monto)) || 0), 0)
  const metodosDisponibles = metodosApi.length
    ? metodosApi.filter((m) => m.activo && m.disponible_interno !== false)
    : METODOS_FALLBACK
  const datosMetodo = (metodo) => {
    const datos = metodo?.datos_config
    if (!datos) return {}
    if (typeof datos === 'string') {
      try { return JSON.parse(datos) || {} } catch { return {} }
    }
    return datos
  }
  const infoMetodo = (nombre) => metodosDisponibles.find((m) => m.nombre === nombre || m.etiqueta === nombre || m.codigo === nombre)
  const tipoMetodo = (nombre) => {
    const metodo = infoMetodo(nombre)
    const tipo = String(metodo?.tipo || nombre || '').toLowerCase()
    if (tipo.includes('tarjeta')) return 'tarjeta'
    if (tipo.includes('qr')) return 'qr'
    if (tipo.includes('transferencia')) return 'transferencia'
    return 'otro'
  }
  const esEfectivo = (nombre) => {
    const m = infoMetodo(nombre)
    return Boolean(m?.es_efectivo || m?.tipo === 'efectivo' || String(nombre).toLowerCase() === 'efectivo')
  }
  const requiereReferencia = (nombre) => {
    const m = infoMetodo(nombre)
    return Boolean(m?.requiere_verificacion || ['transferencia', 'qr', 'electronico'].includes(String(nombre).toLowerCase()))
  }
  const iniciarPagos = (total = 0) => {
    const monto = Math.round(Number(total) || 0)
    setPagosCaja([{ metodo_pago: 'efectivo', monto: String(monto), monto_recibido: String(monto), referencia: '', marca_tarjeta: '', ultimos_4: '', cuotas: '1', terminal: '', proveedor: '' }])
    setVuelto(0)
    setIdempotencyKey('')
  }
  const cambiarPago = (idx, key, value) => {
    setPagosCaja((prev) => {
      const next = prev.map((p, i) => (i === idx ? { ...p, [key]: value } : p))
      if (key === 'monto' && next.length >= 2) {
        const total = Math.round(totalConPropina)
        // Ajustar la última fila (o la otra, si son 2) como sobrante de las demás.
        const targetIdx = idx === next.length - 1 ? 0 : next.length - 1
        const sumaOtros = next.reduce((sum, p, i) => i === targetIdx ? sum : sum + (Math.round(Number(p.monto)) || 0), 0)
        const restante = Math.max(0, total - sumaOtros)
        next[targetIdx] = { ...next[targetIdx], monto: String(restante) }
        if (esEfectivo(next[targetIdx].metodo_pago)) {
          const rec = Math.round(Number(next[targetIdx].monto_recibido) || 0)
          if (rec === 0 || rec === Math.round(Number(prev[targetIdx]?.monto) || 0)) {
            next[targetIdx].monto_recibido = String(restante)
          }
        }
      }
      return next
    })
  }
  const agregarPago = () => {
    const total = Math.round(totalConPropina)
    const actual = totalPagosCaja()
    const restante = Math.max(0, total - actual)
    const siguiente = metodosDisponibles.find((m) => !esEfectivo(m.nombre))?.nombre || 'tarjeta_credito'
    setPagosCaja((prev) => {
      if (prev.length === 1) {
        const montoActual = Math.round(Number(prev[0]?.monto) || 0)
        // Si la primera fila ya cubre el total, partir a la mitad para facilitar el pago mixto.
        // Si el usuario ya ingresó un monto parcial, el segundo método toma el sobrante.
        if (montoActual >= total && total > 0) {
          const mitad = Math.floor(total / 2)
          const resto = Math.max(0, total - mitad)
          const primera = { ...prev[0], monto: String(mitad) }
          if (esEfectivo(primera.metodo_pago)) primera.monto_recibido = String(mitad)
          return [primera, { metodo_pago: siguiente, monto: String(resto), monto_recibido: '', referencia: '', marca_tarjeta: '', ultimos_4: '', cuotas: '1', terminal: '', proveedor: '' }]
        }
        const resto = Math.max(0, total - montoActual)
        return [...prev, { metodo_pago: siguiente, monto: String(resto), monto_recibido: '', referencia: '', marca_tarjeta: '', ultimos_4: '', cuotas: '1', terminal: '', proveedor: '' }]
      }
      return [...prev, { metodo_pago: siguiente, monto: String(restante), monto_recibido: '', referencia: '', marca_tarjeta: '', ultimos_4: '', cuotas: '1', terminal: '', proveedor: '' }]
    })
  }
  const quitarPago = (idx) => {
    setPagosCaja((prev) => {
      if (prev.length <= 1) return prev
      const next = prev.filter((_, i) => i !== idx)
      // Si queda una sola fila, se le asigna el total completo.
      if (next.length === 1) {
        const total = Math.round(totalConPropina)
        next[0] = { ...next[0], monto: String(total) }
        if (esEfectivo(next[0].metodo_pago)) next[0].monto_recibido = String(total)
      }
      return next
    })
  }
  const nuevaClaveIdempotencia = () => `${Date.now()}-${Math.floor(Math.random() * 1000000)}`
  const hayErrorPagos = () => {
    const total = Math.round(totalConPropina)
    if (totalPagosCaja() !== total) return `La suma de los pagos debe ser ${formatGuarani(total)}`
    for (const p of pagosCaja) {
      const monto = Math.round(Number(p.monto) || 0)
      if (monto <= 0) return 'Cada método debe tener un monto mayor a 0'
      if (esEfectivo(p.metodo_pago) && (Number(p.monto_recibido) || 0) < monto) return 'El monto recibido en efectivo no puede ser menor al importe'
      if (requiereReferencia(p.metodo_pago) && !String(p.referencia || '').trim()) return `Ingrese la referencia de ${p.metodo_pago}`
      if (tipoMetodo(p.metodo_pago) === 'tarjeta' && Number(p.cuotas) < 1) return 'Las cuotas deben ser al menos 1'
      if (tipoMetodo(p.metodo_pago) === 'tarjeta' && p.ultimos_4 && !/^\d{4}$/.test(String(p.ultimos_4))) return 'Ingrese solo los últimos 4 dígitos de la tarjeta'
    }
    return ''
  }

  // ====================== SELECCIONAR MESA Y COBRAR ======================

  const seleccionarMesa = async (mesa) => {
    setMesaSeleccionada(mesa)
    setPropina(0)
    setPropinaCustom('')
    setDeliveryPedidoSeleccionado(null)
    setGenerarFactura(false)
    setClienteDatos({ nombre: '', ruc: '', tipo: 'consumidor' })
    iniciarPagos(0)
    try {
      const res = await fetch(`${API_URL}/pedidos/mesa/${mesa.id}`)
      const data = await res.json()
      const pedidos = data.pedidos || []
      setPedidosMesa(pedidos)
      iniciarPagos(pedidos.reduce((sum, p) => sum + Number(p.total || 0), 0))
      setModalCobrar(true)
    } catch {}
  }

  const seleccionarAutoservicio = (pedido) => {
    setAutoservicioPedidoSeleccionado(pedido)
    setMesaSeleccionada(null)
    setDeliveryPedidoSeleccionado(null)
    setPedidosMesa([pedido])
    setPropina(0)
    setPropinaCustom('')
    setGenerarFactura(false)
    setClienteDatos({ nombre: '', ruc: '', tipo: 'consumidor' })
    iniciarPagos(pedido.total || 0)
    setModalCobrar(true)
  }

  // ====================== ENTREGAR PEDIDO ======================

  const marcarEntregado = async (pedido) => {
    setEntregando(prev => ({ ...prev, [pedido.id]: true }))
    try {
      const res = await fetch(`${API_URL}/pedidos/${pedido.id}/estado`, {
        method: 'POST', body: JSON.stringify({ estado: 'entregado' })
      })
      const data = await res.json()
      if (data.success) {
        setPedidosMesa(prev => prev.map(p => p.id === pedido.id ? { ...p, estado: 'entregado' } : p))
      }
    } catch { }
    setEntregando(prev => ({ ...prev, [pedido.id]: false }))
  }

  // ====================== PROCESAR COBRO ======================

  const procesarCobro = async () => {
    const esDelivery = !!deliveryPedidoSeleccionado
    const esAutoservicio = !!autoservicioPedidoSeleccionado
    if (cargando || (!mesaSeleccionada && !esDelivery && !esAutoservicio)) return
    const errorPagos = hayErrorPagos()
    if (errorPagos) { alert(errorPagos); return }

    setCargando(true)
    const pagos = pagosCaja.map((p) => ({
      metodo_pago: p.metodo_pago,
      monto: Math.round(Number(p.monto) || 0),
      monto_recibido: esEfectivo(p.metodo_pago) ? Math.round(Number(p.monto_recibido) || 0) : 0,
      referencia: String(p.referencia || '').trim(),
      marca_tarjeta: String(p.marca_tarjeta || '').trim(),
      ultimos_4: String(p.ultimos_4 || '').trim(),
      cuotas: Math.max(1, Number(p.cuotas) || 1),
      terminal: String(p.terminal || '').trim(),
      proveedor: String(p.proveedor || '').trim(),
    }))
    const clave = idempotencyKey || nuevaClaveIdempotencia()
    setIdempotencyKey(clave)
    const body = {
      metodo_pago: pagos[0].metodo_pago,
      pagos,
      idempotency_key: clave,
      propina: calcularPropina(),
      tipo_iva: tipoIva,
      cliente_tipo: clienteDatos.tipo,
      cliente_ruc: clienteDatos.ruc || '44444444-7',
      cliente_nombre: clienteDatos.nombre || 'Consumidor Final',
      generar_factura: generarFactura,
      monto_recibido: pagos.filter((p) => esEfectivo(p.metodo_pago)).reduce((sum, p) => sum + p.monto_recibido, 0),
      comprobante_nro: pagos.find((p) => String(p.metodo_pago).toLowerCase() === 'transferencia')?.referencia || '',
      marca_tarjeta: pagos.find((p) => tipoMetodo(p.metodo_pago) === 'tarjeta')?.marca_tarjeta || '',
      ultimos_4: pagos.find((p) => tipoMetodo(p.metodo_pago) === 'tarjeta')?.ultimos_4 || '',
      cuotas: pagos.find((p) => tipoMetodo(p.metodo_pago) === 'tarjeta')?.cuotas || 1,
      marca_qr: pagos.find((p) => tipoMetodo(p.metodo_pago) === 'qr')?.referencia || '',
      terminal: pagos.find((p) => tipoMetodo(p.metodo_pago) === 'tarjeta')?.terminal || '',
      proveedor: pagos.find((p) => tipoMetodo(p.metodo_pago) === 'qr')?.proveedor || '',
      usuario_id: session?.usuario_id,
    }

    try {
      const url = esAutoservicio
        ? `${API_URL}/pedidos/autoservicio/${autoservicioPedidoSeleccionado.id}/cobrar`
        : esDelivery
          ? `${API_URL}/pedidos/${deliveryPedidoSeleccionado.id}/pagar`
          : `${API_URL}/pedidos/mesa/${mesaSeleccionada.id}/cobrar`
      const res = await fetch(url, {
        method: 'POST', body: JSON.stringify(body)
      })
      const data = await res.json()
      if (!data.success) {
        if (data.need_apertura) {
          setModalCobrar(false)
          setShowApertura(true)
          alert(data.error)
          setCargando(false)
          return
        }
        alert(data.error || 'Error al cobrar'); setCargando(false); return
      }

      setVuelto(data.vuelto || 0)

      const itemsCompletos = esDelivery
        ? (deliveryPedidoSeleccionado.items || [])
        : esAutoservicio
          ? (autoservicioPedidoSeleccionado.items || [])
          : (data.pedidos?.flatMap(p => p.items || []) || pedidosMesa)
      const totalFinal = data.total_con_propina || calcularTotal()
      const ticketInfo = {
        id: esDelivery
          ? deliveryPedidoSeleccionado.id
          : esAutoservicio
            ? autoservicioPedidoSeleccionado.id
            : (data.cobrados?.[0] || mesaSeleccionada?.id || 1),
        numero_orden: esDelivery
          ? (deliveryPedidoSeleccionado.numero_orden || deliveryPedidoSeleccionado.id)
          : esAutoservicio
            ? (autoservicioPedidoSeleccionado.numero_orden || autoservicioPedidoSeleccionado.id)
            : (data.numero_factura || 1),
        fecha: new Date(), items: itemsCompletos,
        total: totalFinal,
        detalle_pagos: data.detalle_pagos || [],
        metodo_pago: data.detalle_pagos?.[0]?.metodo_pago || data.metodo_pago || metodoPago,
        tipo_iva: tipoIva,
        propina: calcularPropina(),
        mesa: esDelivery ? 'Delivery' : esAutoservicio ? 'Autoservicio' : mesaSeleccionada.numero, delivery: esDelivery, vuelto: data.vuelto || 0,
        monto_recibido: data.monto_recibido || 0,
        nombre_cliente: esDelivery ? (deliveryPedidoSeleccionado.cliente_nombre || deliveryPedidoSeleccionado.nombre_cliente || '') : '',
        telefono_cliente: esDelivery ? (deliveryPedidoSeleccionado.telefono_cliente || '') : '',
        direccion: esDelivery ? (deliveryPedidoSeleccionado.direccion || '') : '',
      }

      const facturaData = data.factura || null
      const sifenError = data.sifen_error || null
      setTicketData({
        type: 'factura', vuelto: data.vuelto || 0, monto_recibido: data.monto_recibido || 0,
        pedido: { ...ticketInfo, cliente: clienteDatos, cdc: facturaData?.cdc || '', kude: facturaData?.kude || '', qr_base64: facturaData?.qr_base64 || '' },
        negocio: empresa, numero: data.numero_factura || null,
        factura: facturaData,
        sifen_error: sifenError,
        cliente: {
          nombre: clienteDatos.tipo === 'consumidor' ? 'Consumidor Final' : clienteDatos.nombre,
          ruc: clienteDatos.tipo === 'consumidor' ? '44444444-7' : clienteDatos.ruc,
          telefono: esDelivery ? (deliveryPedidoSeleccionado.telefono_cliente || '') : '',
          direccion: esDelivery ? (deliveryPedidoSeleccionado.direccion || '') : '-',
        }
      })
      setShowTicket(true)
      setGenerarFactura(false)
      setModalConfirmarCobro(false)
      setCargando(false)
      setDeliveryPedidoSeleccionado(null)
      setAutoservicioPedidoSeleccionado(null)
      setSession(prev => ({ ...prev }))
      setTimeout(() => cargarDatos(), 500)
    } catch (e) { alert('Error de conexión'); setCargando(false) }
  }

  // ====================== INGRESO / RETIRO ======================

  const registrarMovimiento = async () => {
    const monto = parseFloat(movMonto)
    if (!monto || monto <= 0) { alert('Ingrese un monto válido'); return }
    if (!movMotivo.trim()) { alert('Ingrese un motivo'); return }
    try {
      const res = await fetch(`${API_URL}/caja/movimiento`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: movTipo, monto, motivo: movMotivo, usuario_id: session?.usuario_id })
      })
      const data = await res.json()
      if (data.success) {
        setShowMovimiento(false); setMovMonto(''); setMovMotivo('')
        setSession(prev => ({ ...prev }))
        alert('Movimiento registrado')
      } else { alert(data.error) }
    } catch { alert('Error de conexión') }
  }

  // ====================== ARQUEO Y CIERRE ======================

  const totalContado = () => denominaciones.reduce((sum, d) => sum + (parseInt(d.valor) * (parseInt(d.cantidad) || 0)), 0)

  const cerrarCaja = async () => {
    try {
      const res = await fetch(`${API_URL}/caja/cierre`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          denominaciones: denominaciones.filter(d => d.cantidad),
          observaciones: obsCierre,
      usuario_id: session?.usuario_id,
        })
      })
      const data = await res.json()
      if (data.success) {
        setResultadoCierre(data.corte)
        setShowCierre(false)
        setShowCorteTicket(true)
      } else alert(data.error)
    } catch { alert('Error de conexión') }
  }

  // ====================== RENDER ======================

  if (loadingSession) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'transparent' }}>
        <p style={{ color: 'var(--k-primary)', fontSize: '18px' }}>Verificando sesión de caja...</p>
      </div>
    )
  }

  // ==================== MODAL APERTURA ====================
  if (showApertura) {
    return (
      <div style={{ minHeight: '100vh', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ background: 'var(--k-surface-2)', borderRadius: '14px', padding: '40px', width: '90%', maxWidth: '420px', textAlign: 'center' }}>
          <span className="material-icons" style={{ fontSize: '64px', color: 'var(--k-primary)', marginBottom: '16px' }}>point_of_sale</span>
          <h2 style={{ color: 'var(--k-text)', fontSize: '24px', margin: '0 0 6px' }}>Apertura de Caja</h2>
          <p style={{ color: 'var(--k-text-secondary)', fontSize: '14px', margin: '0 0 24px' }}>Ingrese el fondo inicial para comenzar el turno</p>

          {user?.rol === 'superadmin' && restaurantesAdmin.length > 0 && (
            <div style={{ marginBottom: '20px', textAlign: 'left' }}>
              <label style={{ color: 'var(--k-text-secondary)', fontSize: '13px', marginBottom: '6px', display: 'block' }}>Establecimiento</label>
              <select value={restauranteSlug} onChange={(e) => seleccionarRestauranteAdmin(e.target.value)}
                style={{ width: '100%', padding: '12px', border: '2px solid var(--k-border)', borderRadius: '12px', background: 'var(--k-surface-2)', color: 'var(--k-text)', fontSize: '14px', boxSizing: 'border-box' }}>
                {restaurantesAdmin.map((r) => <option key={r.id} value={r.slug}>{r.nombre}</option>)}
              </select>
            </div>
          )}

          <div style={{ marginBottom: '20px', textAlign: 'left' }}>
            <label style={{ color: 'var(--k-text-secondary)', fontSize: '13px', marginBottom: '6px', display: 'block' }}>Fondo Inicial (Gs.)</label>
            <input type="text" inputMode="numeric" placeholder="0" value={formatearNumero(fondoInicial)} onChange={handleMontoChange(setFondoInicial)}
              style={{ width: '100%', padding: '14px', border: '2px solid var(--k-border)', borderRadius: '12px', background: 'var(--k-surface-2)', color: 'var(--k-text)', fontSize: '18px', textAlign: 'center', outline: 'none', boxSizing: 'border-box' }} />
          </div>

          <button onClick={abrirCaja} style={{
            width: '100%', padding: '14px', border: 'none', borderRadius: '12px', cursor: 'pointer',
            fontSize: '16px', fontWeight: '700', background: 'linear-gradient(135deg, #E53935, #F57C00)', color: 'var(--k-text)',
          }}>
            ABRIR CAJA
          </button>

          <p style={{ color: 'var(--k-text-secondary)', fontSize: '11px', marginTop: '16px' }}>Debe abrir la caja antes de poder cobrar</p>
        </div>
      </div>
    )
  }



  // ==================== DASHBOARD PRINCIPAL ====================
  const sesion = session
  const sTotales = sesion?.totales || {}
  const efectivoEsperado = sTotales.efectivo_esperado || 0

  return (
    <div style={st.page}>


      <div style={st.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link to="/app/inicio" style={{ width: '36px', height: '36px', border: '1px solid var(--k-border)', borderRadius: '8px', background: 'var(--k-overlay)', color: 'var(--k-text)', fontSize: '18px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
            <span className="material-icons">home</span>
          </Link>
          <img src="/logo.png" alt="KaruApp" style={{ width: '28px', height: '28px', borderRadius: '10px' }} />
          <span style={{ fontSize: '22px', fontWeight: '700', letterSpacing: '0.5px', color: 'var(--k-text)', flex: 1 }}>CAJA</span>

        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ color: 'var(--k-text-secondary)', fontSize: '12px' }}>Fondo: {formatGuarani(sTotales.fondo_inicial || 0)}</span>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <div style={{ textAlign: 'right', marginRight: '4px' }}>
            <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--k-primary)', lineHeight: 1.2 }}>{horaStr}</div>
            <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', textTransform: 'capitalize' }}>{fechaStr}</div>
          </div>
          {!isMobile && <FullscreenButton />}
          <UserButton />
          <span className="material-icons" title={darkMode ? 'Modo claro' : 'Modo oscuro'} style={{ color: 'var(--k-text-secondary)', cursor: 'pointer' }} onClick={toggleDarkMode}>{darkMode ? 'light_mode' : 'dark_mode'}</span>

        </div>
      </div>

      <div style={{
          display: 'grid',
          height: 'calc(100vh - 64px)', overflow: 'hidden',
          gridTemplateColumns: isMobile ? '1fr' : '70px 1fr',
          paddingBottom: isMobile ? '60px' : '0',
        }}>
        <Sidebar activePath="/app/caja" />
        <div style={st.content}>
        {/* TARJETAS RESUMEN */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
          <div style={{ ...st.card, borderLeft: '4px solid var(--k-success)' }}>
            <p style={{ color: 'var(--k-text-secondary)', fontSize: '11px', margin: '0 0 4px' }}>EFECTIVO</p>
            <p style={{ color: '#81C784', fontSize: '18px', fontWeight: '700', margin: 0 }}>{formatGuarani(sTotales.ventas_efectivo || 0)}</p>
            <p style={{ color: 'var(--k-text-secondary)', fontSize: '11px', margin: '2px 0 0' }}>En caja: {formatGuarani(efectivoEsperado)}</p>
          </div>
          <div style={{ ...st.card, borderLeft: '4px solid var(--k-info)' }}>
            <p style={{ color: 'var(--k-text-secondary)', fontSize: '11px', margin: '0 0 4px' }}>TRANSFERENCIA</p>
            <p style={{ color: '#64B5F6', fontSize: '18px', fontWeight: '700', margin: 0 }}>{formatGuarani(sTotales.ventas_transferencia || 0)}</p>
          </div>
          <div style={{ ...st.card, borderLeft: '4px solid var(--k-primary)' }}>
            <p style={{ color: 'var(--k-text-secondary)', fontSize: '11px', margin: '0 0 4px' }}>TOTAL VENTAS</p>
            <p style={{ color: 'var(--k-warning)', fontSize: '18px', fontWeight: '700', margin: 0 }}>{formatGuarani(sTotales.total_general || 0)}</p>
            <p style={{ color: 'var(--k-text-secondary)', fontSize: '11px', margin: '2px 0 0' }}>{sTotales.total_pedidos || 0} pedidos</p>
          </div>
          <div style={{ ...st.card, borderLeft: '4px solid #E91E63' }}>
            <p style={{ color: 'var(--k-text-secondary)', fontSize: '11px', margin: '0 0 4px' }}>PROPINAS</p>
            <p style={{ color: '#F48FB1', fontSize: '18px', fontWeight: '700', margin: 0 }}>{formatGuarani(sTotales.propinas || 0)}</p>
          </div>
        </div>
        {Object.values(sTotales.detalle_metodos || {}).length > 0 && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
            {Object.values(sTotales.detalle_metodos || {}).map((m) => (
              <div key={m.metodo} style={{ ...st.card, padding: '8px 12px', minWidth: '130px' }}>
                <p style={{ color: 'var(--k-text-secondary)', fontSize: '11px', margin: '0 0 2px' }}>{m.etiqueta || m.metodo}</p>
                <p style={{ color: 'var(--k-text)', fontSize: '14px', fontWeight: '700', margin: 0 }}>{formatGuarani(m.total || 0)}</p>
                <p style={{ color: 'var(--k-text-secondary)', fontSize: '10px', margin: '2px 0 0' }}>{m.cantidad || 0} cobros</p>
              </div>
            ))}
          </div>
        )}

        {/* BOTONES ACCION */}
        <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <button onClick={() => { setMovTipo('ingreso_extra'); setMovMonto(''); setMovMotivo(''); setShowMovimiento(true) }}
            style={{ ...st.btnPrimary, background: 'linear-gradient(135deg, #22C55E, #388E3C)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-icons" style={{ fontSize: '18px' }}>add_circle</span> Ingreso
          </button>
          <button onClick={() => { setMovTipo('retiro'); setMovMonto(''); setMovMotivo(''); setShowMovimiento(true) }}
            style={{ ...st.btnPrimary, background: 'linear-gradient(135deg, #E53935, #C62828)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-icons" style={{ fontSize: '18px' }}>remove_circle</span> Retiro
          </button>
          <button onClick={() => { setShowCierre(true); setDenominaciones(DENOMINACIONES.map(d => ({ ...d, cantidad: '' }))); setObsCierre('') }}
            style={{ ...st.btnPrimary, background: 'linear-gradient(135deg, #E53935, #B71C1C)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-icons" style={{ fontSize: '18px' }}>logout</span> Cerrar Caja
          </button>
          <button onClick={() => setModalReimpresion(true)}
            style={{ ...st.btnPrimary, background: 'linear-gradient(135deg, #607D8B, #455A64)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-icons" style={{ fontSize: '18px' }}>print</span> Reimprimir
          </button>
        </div>

        {/* TABS: MESAS / DELIVERY / AUTOSERVICIO */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
          <button onClick={() => { setMostrarDelivery(false); setMostrarAutoservicio(false) }} style={{
            padding: '8px 18px', borderRadius: '8px', border: 'none', fontSize: '14px', fontWeight: '700',
            cursor: 'pointer', background: !mostrarDelivery && !mostrarAutoservicio ? '#E53935' : 'var(--k-surface-2)',
            color: !mostrarDelivery && !mostrarAutoservicio ? 'white' : ('#ccc'),
          }}>
            <span className="material-icons" style={{ fontSize: '16px', verticalAlign: 'middle', marginRight: '6px' }}>table_restaurant</span>
            Mesas
          </button>
          <button onClick={() => { setMostrarDelivery(true); setMostrarAutoservicio(false) }} style={{
            padding: '8px 18px', borderRadius: '8px', border: 'none', fontSize: '14px', fontWeight: '700',
            cursor: 'pointer', background: mostrarDelivery ? '#E53935' : 'var(--k-surface-2)',
            color: mostrarDelivery ? 'white' : ('#ccc'),
          }}>
            <span className="material-icons" style={{ fontSize: '16px', verticalAlign: 'middle', marginRight: '6px' }}>delivery_dining</span>
            Delivery
            {deliveryPedidos.filter(p => ['listo', 'entregado'].includes(p.estado)).length > 0 && (
              <span style={{ marginLeft: '6px', background: 'var(--k-primary)', color: 'var(--k-text)', borderRadius: '50%', padding: '1px 6px', fontSize: '11px' }}>
                {deliveryPedidos.filter(p => ['listo', 'entregado'].includes(p.estado)).length}
              </span>
            )}
          </button>
          <button onClick={() => { setMostrarDelivery(false); setMostrarAutoservicio(true) }} style={{
            padding: '8px 18px', borderRadius: '8px', border: 'none', fontSize: '14px', fontWeight: '700',
            cursor: 'pointer', background: mostrarAutoservicio ? '#3B82F6' : 'var(--k-surface-2)',
            color: mostrarAutoservicio ? 'white' : ('#ccc'),
          }}>
            <span className="material-icons" style={{ fontSize: '16px', verticalAlign: 'middle', marginRight: '6px' }}>restaurant</span>
            Autoservicio
            {autoservicioPedidos.filter(p => !['pagado', 'cancelado'].includes(p.estado)).length > 0 && (
              <span style={{ marginLeft: '6px', background: 'var(--k-info)', color: 'var(--k-text)', borderRadius: '50%', padding: '1px 6px', fontSize: '11px' }}>
                {autoservicioPedidos.filter(p => !['pagado', 'cancelado'].includes(p.estado)).length}
              </span>
            )}
          </button>
        </div>

        {!mostrarDelivery && !mostrarAutoservicio ? (
          <>
            {/* FILTRO DE MESAS */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <span style={{ color: 'var(--k-text-secondary)', fontSize: '16px', fontWeight: '600' }}>Mesas</span>
              {['todos', 'libres', 'para_cobrar'].map(f => (
                <button key={f} onClick={() => setFiltroMesas(f)} style={{
                  padding: '6px 14px', borderRadius: '8px', border: 'none', fontSize: '12px', fontWeight: '600',
                  cursor: 'pointer', background: filtroMesas === f ? '#E53935' : 'var(--k-surface-2)',
                  color: filtroMesas === f ? 'white' : ('#ccc'), transition: 'all 0.15s'
                }}>
                  {f === 'todos' ? 'Todos' : f === 'libres' ? 'Libres' : 'Para cobrar'}
                </button>
              ))}
            </div>
            {/* GRILLA DE MESAS */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '12px' }}>
              {mesas.filter(m => filtroMesas === 'todos' || (filtroMesas === 'libres' && m.estado !== 'ocupada') || (filtroMesas === 'para_cobrar' && m.estado === 'ocupada')).map((mesa, i) => {
                const ocupada = mesa.estado === 'ocupada'
                return (
                  <div key={mesa.id} onClick={() => ocupada && seleccionarMesa(mesa)} style={{
                    animationDelay: `${i * 0.05}s`, cursor: ocupada ? 'pointer' : 'default',
                    ...st.card, textAlign: 'center',
                    border: ocupada ? '2px solid #E53935' : '2px solid rgba(76,175,80,0.3)',
                    opacity: ocupada ? 1 : 0.7, transition: 'transform 0.2s',
                  }} onMouseEnter={e => { if (ocupada) e.currentTarget.style.transform = 'scale(1.03)' }}
                  onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}>
                    <span className="material-icons" style={{ fontSize: '36px', color: ocupada ? '#E53935' : '#22C55E', marginBottom: '4px' }}>table_restaurant</span>
                    <p style={{ fontSize: '20px', fontWeight: '700', margin: '0', color: 'var(--k-text)' }}>Mesa {mesa.numero}</p>
                    <p style={{ fontSize: '11px', color: ocupada ? '#E53935' : '#22C55E', margin: '2px 0 0' }}>{ocupada ? 'OCUPADA' : 'LIBRE'}</p>
                  </div>
                )
              })}
              {mesas.filter(m => filtroMesas === 'todos' || (filtroMesas === 'libres' && m.estado !== 'ocupada') || (filtroMesas === 'para_cobrar' && m.estado === 'ocupada')).length === 0 && (
                <div style={{ ...st.card, textAlign: 'center', padding: '40px', gridColumn: '1 / -1' }}>
                  <span className="material-icons" style={{ fontSize: '48px', color: 'var(--k-text-secondary)' }}>check_circle</span>
                  <p style={{ color: 'var(--k-text-secondary)', margin: '8px 0 0' }}>
                    {filtroMesas === 'todos' ? 'No hay mesas' : filtroMesas === 'libres' ? 'No hay mesas libres' : 'No hay mesas para cobrar'}
                  </p>
                </div>
              )}
            </div>
          </>
        ) : mostrarDelivery ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <span style={{ color: 'var(--k-text-secondary)', fontSize: '16px', fontWeight: '600' }}>
                Delivery para cobrar ({deliveryPedidos.filter(p => ['listo', 'entregado'].includes(p.estado)).length})
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' }}>
              {deliveryPedidos.filter(p => ['listo', 'entregado'].includes(p.estado)).map((pedido, i) => (
                <div key={pedido.id} onClick={async () => {
                  if (pedido.estado === 'listo') {
                    try {
                      await fetch(`${API_URL}/pedidos/${pedido.id}/estado`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ estado: 'entregado' })
                      })
                      setDeliveryPedidos(prev => prev.map(p => p.id === pedido.id ? { ...p, estado: 'entregado' } : p))
                    } catch (e) { console.error('Error:', e) }
                  }
                  setDeliveryPedidoSeleccionado(pedido); setMesaSeleccionada(null); setAutoservicioPedidoSeleccionado(null); setPedidosMesa([pedido]); setPropina(0); setPropinaCustom(''); setGenerarFactura(false); setClienteDatos({ nombre: pedido.cliente_nombre || '', ruc: pedido.cliente_ruc || '', tipo: pedido.cliente_ruc ? 'factura' : 'consumidor' }); iniciarPagos(pedido.total || 0); setModalCobrar(true)
                }} style={{
                  animationDelay: `${i * 0.05}s`, cursor: 'pointer',
                  ...st.card, border: `2px solid ${pedido.estado === 'listo' ? '#22C55E' : '#E53935'}`, transition: 'transform 0.2s',
                }} onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.03)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span className="material-icons" style={{ fontSize: '28px', color: 'var(--k-primary)' }}>delivery_dining</span>
                    <span style={{ fontSize: '11px', color: pedido.estado === 'listo' ? '#22C55E' : '#E53935', fontWeight: '600' }}>{pedido.estado === 'listo' ? 'LISTO' : 'ENTREGADO'}</span>
                  </div>
                  <p style={{ fontSize: '16px', fontWeight: '700', margin: '6px 0 2px', color: 'var(--k-text)' }}>
                    {pedido.cliente_nombre || 'Cliente'}
                  </p>
                  <p style={{ fontSize: '12px', color: 'var(--k-text-secondary)', margin: '0' }}>
                    #{pedido.numero_orden || pedido.id}
                  </p>
                  <p style={{ fontSize: '18px', fontWeight: '700', margin: '8px 0 0', color: 'var(--k-primary)' }}>
                    {formatGuarani(pedido.total || 0)}
                  </p>
                </div>
              ))}
              {deliveryPedidos.filter(p => ['listo', 'entregado'].includes(p.estado)).length === 0 && (
                <div style={{ ...st.card, textAlign: 'center', padding: '40px', gridColumn: '1 / -1' }}>
                  <span className="material-icons" style={{ fontSize: '48px', color: 'var(--k-text-secondary)' }}>check_circle</span>
                  <p style={{ color: 'var(--k-text-secondary)', margin: '8px 0 0' }}>No hay entregas pendientes de cobro</p>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--k-text-secondary)', fontSize: '16px', fontWeight: '600' }}>
                Autoservicio pendiente de cobro ({autoservicioPedidos.filter(p => !['pagado', 'cancelado'].includes(p.estado)).length})
              </span>
              <span style={{ fontSize: '12px', color: 'var(--k-text-secondary)' }}>Se cobran por ticket, independientes de las mesas.</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' }}>
              {autoservicioPedidos.filter(p => !['pagado', 'cancelado'].includes(p.estado)).map((pedido, i) => (
                <div key={pedido.id} onClick={() => seleccionarAutoservicio(pedido)} style={{
                  animationDelay: `${i * 0.05}s`, cursor: 'pointer',
                  ...st.card, border: '2px solid var(--k-info)', transition: 'transform 0.2s',
                }} onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.03)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span className="material-icons" style={{ fontSize: '28px', color: 'var(--k-info)' }}>restaurant</span>
                    <span style={{ fontSize: '11px', color: 'var(--k-info)', fontWeight: '600', textTransform: 'uppercase' }}>
                      {pedido.estado}
                    </span>
                  </div>
                  <p style={{ fontSize: '16px', fontWeight: '700', margin: '6px 0 2px', color: 'var(--k-text)' }}>
                    Ticket #{pedido.numero_orden || pedido.id}
                  </p>
                  <p style={{ fontSize: '12px', color: 'var(--k-text-secondary)', margin: '0' }}>
                    {(pedido.items || []).length} item(s)
                    {pedido.created_at ? ` · ${new Date(pedido.created_at).toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' })}` : ''}
                  </p>
                  <p style={{ fontSize: '18px', fontWeight: '700', margin: '8px 0 0', color: 'var(--k-info)' }}>
                    {formatGuarani(pedido.total || 0)}
                  </p>
                </div>
              ))}
              {autoservicioPedidos.filter(p => !['pagado', 'cancelado'].includes(p.estado)).length === 0 && (
                <div style={{ ...st.card, textAlign: 'center', padding: '40px', gridColumn: '1 / -1' }}>
                  <span className="material-icons" style={{ fontSize: '48px', color: 'var(--k-text-secondary)' }}>check_circle</span>
                  <p style={{ color: 'var(--k-text-secondary)', margin: '8px 0 0' }}>No hay tickets de autoservicio pendientes de cobro</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ==================== MODAL COBRAR ==================== */}
      {modalCobrar && (
        <div style={st.overlay}>
          <div style={st.modalLg} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ margin: 0, color: 'var(--k-text)', fontSize: '20px' }}>
                {deliveryPedidoSeleccionado
                  ? `Cobrar Delivery #${deliveryPedidoSeleccionado.numero_orden || deliveryPedidoSeleccionado.id}`
                  : autoservicioPedidoSeleccionado
                    ? `Cobrar Autoservicio #${autoservicioPedidoSeleccionado.numero_orden || autoservicioPedidoSeleccionado.id}`
                    : `Cobrar Mesa ${mesaSeleccionada?.numero}`}
              </h2>
              <span className="material-icons" style={{ cursor: 'pointer', color: 'var(--k-text-secondary)' }}
                onClick={() => {
                  setModalCobrar(false)
                  setMesaSeleccionada(null)
                  setDeliveryPedidoSeleccionado(null)
                  setAutoservicioPedidoSeleccionado(null)
                }}>close</span>
            </div>

            {/* Items del pedido */}
            <div style={{ marginBottom: '16px' }}>
              {pedidosMesa.map((p, i) => (
                <div key={p.id} style={{ marginBottom: '8px' }}>
                  <p style={{ fontWeight: '600', color: '#ddd', fontSize: '13px', margin: '0 0 4px' }}>
                    Pedido #{p.numero_orden} - {formatGuarani(p.total || 0)}
                    {p.estado === 'entregado' ? (
                      <span style={{ color: 'var(--k-success)', fontSize: '12px', marginLeft: '8px' }}>✓ Entregado</span>
                    ) : p.estado === 'listo' ? (
                      <button onClick={() => marcarEntregado(p)} disabled={entregando[p.id]}
                        style={{ marginLeft: '8px', padding: '4px 12px', border: 'none', borderRadius: '10px', cursor: entregando[p.id] ? 'not-allowed' : 'pointer', background: 'var(--k-success)', color: 'var(--k-text)', fontSize: '12px', fontWeight: '600' }}>
                        {entregando[p.id] ? '...' : 'Entregar'}
                      </button>
                    ) : (
                      <span style={{ color: 'var(--k-text-secondary)', fontSize: '12px', marginLeft: '8px' }}>({p.estado})</span>
                    )}
                  </p>
                  {(p.items || []).map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--k-text-secondary)', padding: '2px 8px' }}>
                      <span>
                        {item.producto_id == null && item.categoria_nombre === 'Autoservicio'
                          ? `${Number(item.gramos) > 0 ? Math.round(Number(item.gramos)) : Math.round((item.cantidad || 0) * 1000)} g`
                          : `${item.cantidad}x`}{' '}
                        {item.producto_nombre || item.nombre || item.producto}{item.variante ? ` (${item.variante})` : ''}
                      </span>
                      <span>{formatGuarani((item.cantidad || 1) * (item.precio || 0))}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {/* Factura Electrónica */}
            <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input type="checkbox" checked={generarFactura} onChange={e => setGenerarFactura(e.target.checked)} style={{ width: '18px', height: '18px' }} />
                <span style={{ color: '#ddd', fontSize: '14px' }}>Generar Factura</span>
              </label>
            </div>

            {generarFactura && (
              <div style={{ marginBottom: '16px', padding: '12px', background: 'var(--k-surface-2)', borderRadius: '10px' }}>
                <div style={{ marginBottom: '8px', position: 'relative' }}>
                  <label style={{ color: 'var(--k-text-secondary)', fontSize: '12px', display: 'block', marginBottom: '4px' }}>RUC Cliente</label>
                  <input type="text" placeholder="44444444-7" value={clienteDatos.ruc}
                    onChange={e => {
                      setClienteDatos({ ...clienteDatos, ruc: e.target.value, tipo: e.target.value ? 'factura' : 'consumidor' })
                      buscarRuc(e.target.value)
                    }}
                    onFocus={() => rucResults.length > 0 && setRucShowDropdown(true)}
                    onBlur={() => setTimeout(() => setRucShowDropdown(false), 200)}
                    style={{ ...st.input, fontSize: '13px' }} />
                  {rucSearching && <span style={{ position: 'absolute', right: '10px', top: '32px', color: 'var(--k-text-secondary)' }}>...</span>}
                  {rucError && <div style={{ color: 'var(--k-primary)', fontSize: '12px', marginTop: '4px' }}>{rucError}</div>}
                  {rucShowDropdown && (
                    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'var(--k-surface-2)', border: '1px solid rgba(229,57,53,0.3)', borderRadius: '8px', zIndex: 10, maxHeight: '200px', overflow: 'auto' }}>
                      {rucResults.map((r, i) => (
                        <div key={i} onMouseDown={() => { setClienteDatos({ ...clienteDatos, ruc: r.ruc, nombre: r.nombre, tipo: 'factura' }); setRucShowDropdown(false); setRucResults([]) }} style={{ padding: '10px 12px', cursor: 'pointer', borderBottom: '1px solid var(--k-border)', display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'var(--k-text)', fontSize: '13px', fontWeight: '600' }}>{r.nombre}</span>
                          <span style={{ color: 'var(--k-primary)', fontSize: '12px' }}>{r.ruc}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label style={{ color: 'var(--k-text-secondary)', fontSize: '12px', display: 'block', marginBottom: '4px' }}>Razón Social</label>
                  <input type="text" placeholder="Nombre del cliente" value={clienteDatos.nombre}
                    onChange={e => setClienteDatos({ ...clienteDatos, nombre: e.target.value })}
                    style={{ ...st.input, fontSize: '13px' }} />
                </div>
              </div>
            )}

            {/* Métodos de Pago */}
            <div style={{ marginBottom: '16px' }}>
              <p style={{ color: 'var(--k-text-secondary)', fontSize: '13px', fontWeight: '600', margin: '0 0 8px' }}>Métodos de Pago</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {pagosCaja.map((pago, i) => {
                  const efectivo = esEfectivo(pago.metodo_pago)
                  const recibido = Math.round(Number(pago.monto_recibido) || 0)
                  const monto = Math.round(Number(pago.monto) || 0)
                  return (
                    <div key={i} style={{ padding: '12px', background: 'var(--k-surface-2)', borderRadius: '10px', border: '1px solid var(--k-border)' }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <select value={pago.metodo_pago} onChange={e => cambiarPago(i, 'metodo_pago', e.target.value)}
                          style={{ ...st.input, fontSize: '13px', flex: 1, minWidth: '150px' }}>
                          {metodosDisponibles.map(m => (
                            <option key={m.nombre} value={m.nombre}>{m.etiqueta}</option>
                          ))}
                        </select>
                        {pagosCaja.length > 1 && (
                          <button onClick={() => quitarPago(i)} className="material-icons"
                            style={{ background: 'transparent', border: 'none', color: 'var(--k-primary)', cursor: 'pointer', fontSize: '20px' }}>close</button>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                        <div style={{ flex: 1, minWidth: '120px' }}>
                          <label style={{ fontSize: '11px', color: 'var(--k-text-secondary)', display: 'block', marginBottom: '4px' }}>Importe</label>
                          <input type="text" inputMode="numeric" placeholder="0" value={formatearNumero(pago.monto)}
                            onChange={handleMontoChange(v => cambiarPago(i, 'monto', v))}
                            style={{ ...st.input, fontSize: '16px', fontWeight: '700', textAlign: 'center', padding: '10px' }} />
                        </div>
                        {efectivo && (
                          <div style={{ flex: 1, minWidth: '120px' }}>
                            <label style={{ fontSize: '11px', color: 'var(--k-text-secondary)', display: 'block', marginBottom: '4px' }}>Recibido</label>
                            <input type="text" inputMode="numeric" placeholder="0" value={formatearNumero(pago.monto_recibido)}
                              onChange={handleMontoChange(v => cambiarPago(i, 'monto_recibido', v))}
                              style={{ ...st.input, fontSize: '16px', fontWeight: '700', textAlign: 'center', padding: '10px' }} />
                          </div>
                        )}
                      </div>
                      {efectivo && recibido > 0 && (
                        <p style={{ color: recibido >= monto ? 'var(--k-success)' : 'var(--k-primary)', fontSize: '12px', margin: '6px 0 0' }}>
                          {recibido >= monto ? `Vuelto: ${formatGuarani(recibido - monto)}` : `Faltan: ${formatGuarani(monto - recibido)}`}
                        </p>
                      )}
                      {requiereReferencia(pago.metodo_pago) && (
                        <div style={{ marginTop: '8px' }}>
                          <label style={{ fontSize: '11px', color: 'var(--k-text-secondary)', display: 'block', marginBottom: '4px' }}>
                            Referencia / comprobante <span style={{ color: 'var(--k-primary)' }}>*</span>
                          </label>
                          <input type="text" placeholder="Ej: TRANS-123456" value={pago.referencia}
                            onChange={e => cambiarPago(i, 'referencia', e.target.value)}
                            style={{ ...st.input, fontSize: '13px' }} />
                        </div>
                      )}
                      {(() => {
                        const metodo = infoMetodo(pago.metodo_pago)
                        const cfg = datosMetodo(metodo)
                        const tipo = tipoMetodo(pago.metodo_pago)
                        return (
                          <>
                            {tipo === 'tarjeta' && (
                              <div style={{ marginTop: '8px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <div style={{ flex: 1, minWidth: '110px' }}>
                                  <label style={{ fontSize: '11px', color: 'var(--k-text-secondary)', display: 'block', marginBottom: '4px' }}>Marca</label>
                                  <input list={`marcas-tarjeta-${i}`} placeholder="Visa" value={pago.marca_tarjeta || ''}
                                    onChange={e => cambiarPago(i, 'marca_tarjeta', e.target.value)}
                                    style={{ ...st.input, fontSize: '13px' }} />
                                  <datalist id={`marcas-tarjeta-${i}`}>
                                    <option value="Visa" /><option value="Mastercard" /><option value="American Express" />
                                  </datalist>
                                </div>
                                <div style={{ flex: 1, minWidth: '90px' }}>
                                  <label style={{ fontSize: '11px', color: 'var(--k-text-secondary)', display: 'block', marginBottom: '4px' }}>Últimos 4</label>
                                  <input inputMode="numeric" maxLength={4} placeholder="1234" value={pago.ultimos_4 || ''}
                                    onChange={e => cambiarPago(i, 'ultimos_4', e.target.value.replace(/\D/g, '').slice(0, 4))}
                                    style={{ ...st.input, fontSize: '13px' }} />
                                </div>
                                <div style={{ flex: 1, minWidth: '80px' }}>
                                  <label style={{ fontSize: '11px', color: 'var(--k-text-secondary)', display: 'block', marginBottom: '4px' }}>Cuotas</label>
                                  <input type="number" min="1" value={pago.cuotas ?? '1'}
                                    onChange={e => cambiarPago(i, 'cuotas', e.target.value)}
                                    style={{ ...st.input, fontSize: '13px' }} />
                                </div>
                                <div style={{ flex: 1, minWidth: '100px' }}>
                                  <label style={{ fontSize: '11px', color: 'var(--k-text-secondary)', display: 'block', marginBottom: '4px' }}>Terminal</label>
                                  <input type="text" placeholder="Opcional" value={pago.terminal || ''}
                                    onChange={e => cambiarPago(i, 'terminal', e.target.value)}
                                    style={{ ...st.input, fontSize: '13px' }} />
                                </div>
                              </div>
                            )}
                            {tipo === 'qr' && (cfg.qr_url || metodo?.instrucciones) && (
                              <div style={{ marginTop: '8px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                                {cfg.qr_url && <img src={cfg.qr_url} alt="QR de pago" style={{ width: '120px', height: '120px', objectFit: 'contain', background: '#FFFFFF', padding: '6px', borderRadius: '8px' }} />}
                                <div style={{ flex: 1, minWidth: '160px', color: 'var(--k-text-secondary)', fontSize: '12px', lineHeight: 1.5 }}>
                                  {cfg.proveedor && <div><strong>Proveedor:</strong> {cfg.proveedor}</div>}
                                  {cfg.cuenta && <div><strong>Cuenta:</strong> {cfg.cuenta}</div>}
                                  {metodo?.instrucciones && <div style={{ marginTop: '4px' }}>{metodo.instrucciones}</div>}
                                </div>
                              </div>
                            )}
                            {tipo === 'transferencia' && (cfg.banco || cfg.cuenta || metodo?.instrucciones) && (
                              <div style={{ marginTop: '8px', color: 'var(--k-text-secondary)', fontSize: '12px', lineHeight: 1.5 }}>
                                {cfg.banco && <div><strong>Banco:</strong> {cfg.banco}</div>}
                                {cfg.cuenta && <div><strong>Cuenta:</strong> {cfg.cuenta}</div>}
                                {metodo?.instrucciones && <div style={{ marginTop: '4px' }}>{metodo.instrucciones}</div>}
                              </div>
                            )}
                          </>
                        )
                      })()}
                    </div>
                  )
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                <button onClick={agregarPago}
                  style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--k-border)', background: 'transparent', color: 'var(--k-text)', cursor: 'pointer', fontSize: '12px' }}>
                  + Agregar otro método (pago mixto)
                </button>
                <span style={{ color: totalPagosCaja() === Math.round(totalConPropina) ? 'var(--k-success)' : 'var(--k-primary)', fontSize: '13px', fontWeight: '700' }}>
                  Suma: {formatGuarani(totalPagosCaja())} / {formatGuarani(Math.round(totalConPropina))}
                </span>
              </div>
            </div>

            {/* Propinas */}
            <div style={{ marginBottom: '16px' }}>
              <p style={{ color: 'var(--k-text-secondary)', fontSize: '13px', fontWeight: '600', margin: '0 0 8px' }}>Propina</p>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {PROPINAS.map(p => (
                  <button key={p.porcentaje} onClick={() => { setPropina(p.porcentaje); setPropinaCustom('') }}
                    style={{
                      padding: '6px 14px', border: propina === p.porcentaje && !propinaCustom ? '2px solid #E53935' : '2px solid transparent',
                      borderRadius: '8px', background: propina === p.porcentaje && !propinaCustom ? 'var(--k-surface-3)' : 'var(--k-surface-2)',
                      cursor: 'pointer', color: 'var(--k-text-secondary)', fontSize: '12px',
                    }}>{p.label}</button>
                ))}
                <input type="number" placeholder="Otra" value={propinaCustom} onChange={e => { setPropinaCustom(e.target.value); setPropina(0) }}
                  style={{ ...st.input, width: '80px', padding: '6px', fontSize: '12px' }} />
              </div>
            </div>

            {/* IVA */}
            <div style={{ marginBottom: '16px' }}>
              <p style={{ color: 'var(--k-text-secondary)', fontSize: '13px', fontWeight: '600', margin: '0 0 8px' }}>Tipo de IVA</p>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[0, 5, 10].map(iva => (
                  <button key={iva} onClick={() => setTipoIva(iva)}
                    style={{
                      padding: '6px 14px', border: tipoIva === iva ? '2px solid #E53935' : '2px solid transparent',
                      borderRadius: '8px', background: tipoIva === iva ? 'var(--k-surface-3)' : 'var(--k-surface-2)',
                      cursor: 'pointer', color: 'var(--k-text-secondary)', fontSize: '12px',
                    }}>{iva === 0 ? 'Exento' : `${iva}%`}</button>
                ))}
              </div>
            </div>

            {/* Totales */}
            <div style={{ background: 'linear-gradient(135deg, #E53935, #F57C00)', borderRadius: '12px', padding: '14px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(255,255,255,0.8)', fontSize: '13px' }}>
                <span>Subtotal sin IVA</span>
                <span>{formatGuarani(Math.round(calcularIva().subtotal))}</span>
              </div>
              {calcularIva().monto > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(255,255,255,0.8)', fontSize: '13px' }}>
                  <span>IVA {tipoIva}%</span>
                  <span>{formatGuarani(Math.round(calcularIva().monto))}</span>
                </div>
              )}
              {calcularPropina() > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(255,255,255,0.8)', fontSize: '13px' }}>
                  <span>Propina</span>
                  <span>{formatGuarani(calcularPropina())}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--k-text)', fontSize: '18px', fontWeight: '700', borderTop: '1px solid var(--k-border)', paddingTop: '6px', marginTop: '6px' }}>
                <span>TOTAL</span>
                <span>{formatGuarani(totalConPropina)}</span>
              </div>
            </div>

            {/* Botones acción */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => {
                setModalCobrar(false)
                setMesaSeleccionada(null)
                setDeliveryPedidoSeleccionado(null)
                setAutoservicioPedidoSeleccionado(null)
              }}
                style={{ ...st.btn, background: 'var(--k-surface-2)', color: 'var(--k-text-secondary)', flex: 1 }}>Cancelar</button>
              <button onClick={() => { setIdempotencyKey(nuevaClaveIdempotencia()); setModalConfirmarCobro(true) }}
                disabled={cargando || Boolean(hayErrorPagos())}
                style={{ ...st.btnPrimary, flex: 2, opacity: (cargando || Boolean(hayErrorPagos())) ? 0.5 : 1 }}>
                {cargando ? 'PROCESANDO...' : `COBRAR ${formatGuarani(totalConPropina)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL CONFIRMAR COBRO ==================== */}
      {modalConfirmarCobro && (
        <div style={st.overlay}>
          <div style={st.modal} onClick={e => e.stopPropagation()}>
            <h3 style={{ color: 'var(--k-text)', margin: '0 0 12px', textAlign: 'center' }}>Confirmar Cobro</h3>
            <div style={{ marginBottom: '16px' }}>
              <p style={{ color: 'var(--k-text-secondary)', fontSize: '14px', margin: '4px 0' }}>
                {deliveryPedidoSeleccionado
                  ? `Delivery #${deliveryPedidoSeleccionado.numero_orden || deliveryPedidoSeleccionado.id}`
                  : autoservicioPedidoSeleccionado
                    ? `Autoservicio #${autoservicioPedidoSeleccionado.numero_orden || autoservicioPedidoSeleccionado.id}`
                    : `Mesa ${mesaSeleccionada?.numero || ''}`}
              </p>
              <p style={{ color: 'var(--k-text-secondary)', fontSize: '14px', margin: '4px 0' }}>Total: <strong>{formatGuarani(totalConPropina)}</strong></p>
              {pagosCaja.map((pago, i) => (
                <p key={i} style={{ color: 'var(--k-text-secondary)', fontSize: '14px', margin: '4px 0' }}>
                  {infoMetodo(pago.metodo_pago)?.etiqueta || pago.metodo_pago}: {formatGuarani(Number(pago.monto) || 0)}
                  {esEfectivo(pago.metodo_pago) && Number(pago.monto_recibido) > 0 && ` (recibido ${formatGuarani(Number(pago.monto_recibido))})`}
                  {pago.referencia && ` · ref. ${pago.referencia}`}
                </p>
              ))}
              {pagosCaja.filter(p => esEfectivo(p.metodo_pago)).reduce((sum, p) => sum + (Number(p.monto_recibido) || 0), 0) > totalConPropina && (
                <p style={{ color: 'var(--k-success)', fontSize: '16px', fontWeight: '700', margin: '4px 0', textAlign: 'center' }}>
                  Vuelto a entregar: {formatGuarani(pagosCaja.filter(p => esEfectivo(p.metodo_pago)).reduce((sum, p) => sum + (Number(p.monto_recibido) || 0), 0) - totalConPropina)}
                </p>
              )}
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setModalConfirmarCobro(false)} style={{ ...st.btn, background: 'var(--k-surface-2)', color: 'var(--k-text-secondary)', flex: 1 }}>Cancelar</button>
              <button onClick={() => { setModalConfirmarCobro(false); procesarCobro() }} style={{ ...st.btnPrimary, flex: 2 }}>CONFIRMAR</button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TICKET ==================== */}
      {showTicket && ticketData && (
        <TicketFactura
          pedido={ticketData.pedido}
          negocio={ticketData.negocio}
          cliente={ticketData.cliente}
          numero={ticketData.numero}
          factura={ticketData.factura}
          vuelto={ticketData.vuelto}
          montoRecibido={ticketData.monto_recibido}
          sifen_error={ticketData.sifen_error}
          onClose={() => {
            setShowTicket(false)
            setModalCobrar(false)
            setMesaSeleccionada(null)
            setDeliveryPedidoSeleccionado(null)
            setAutoservicioPedidoSeleccionado(null)
            setPedidosMesa([])
            setClienteDatos({ nombre: '', ruc: '', tipo: 'consumidor' })
            verificarSesion()
            cargarDatos()
          }}
        />
      )}

      {/* ==================== MODAL INGRESO / RETIRO ==================== */}
      {showMovimiento && (
        <div style={st.overlay} onClick={() => setShowMovimiento(false)}>
          <div style={st.modal} onClick={e => e.stopPropagation()}>
            <h3 style={{ color: 'var(--k-text)', margin: '0 0 16px' }}>
              {movTipo === 'ingreso_extra' ? 'Ingreso Extra' : 'Retiro de Efectivo'}
            </h3>
            <div style={{ marginBottom: '12px' }}>
              <label style={{ color: 'var(--k-text-secondary)', fontSize: '12px', display: 'block', marginBottom: '4px' }}>Monto (Gs.)</label>
              <input type="text" inputMode="numeric" placeholder="0" value={formatearNumero(movMonto)} onChange={handleMontoChange(setMovMonto)}
                style={st.input} />
            </div>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ color: 'var(--k-text-secondary)', fontSize: '12px', display: 'block', marginBottom: '4px' }}>Motivo</label>
              <input type="text" placeholder={movTipo === 'ingreso_extra' ? 'Ej: Pago de cuenta anterior' : 'Ej: Compra de insumos'}
                value={movMotivo} onChange={e => setMovMotivo(e.target.value)} style={st.input} />
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setShowMovimiento(false)} style={{ ...st.btn, background: 'var(--k-surface-2)', color: 'var(--k-text-secondary)', flex: 1 }}>Cancelar</button>
              <button onClick={registrarMovimiento} style={{ ...st.btnPrimary, flex: 2 }}>REGISTRAR</button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL CIERRE DE CAJA ==================== */}
      {showCierre && (
        <div style={st.overlay} onClick={() => setShowCierre(false)}>
          <div style={{ ...st.modalLg, maxWidth: '500px' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ color: 'var(--k-text)', margin: '0 0 16px', textAlign: 'center' }}>
              Cierre de Caja
            </h3>

            {/* Denomminaciones */}
            <p style={{ color: 'var(--k-text-secondary)', fontSize: '14px', fontWeight: '600', margin: '0 0 8px' }}>Conteo de Billetes / Monedas</p>
            <div style={{ marginBottom: '16px' }}>
              {denominaciones.map((d, idx) => (
                <div key={d.valor} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--k-text-secondary)', width: '90px', fontSize: '13px', textAlign: 'right' }}>{d.label}</span>
                  <span style={{ color: 'var(--k-text-secondary)', fontSize: '13px' }}>×</span>
                  <CantidadInput
                    value={d.cantidad}
                    onChange={(valor) => { const newD = [...denominaciones]; newD[idx] = { ...newD[idx], cantidad: valor }; setDenominaciones(newD) }}
                    min={0}
                    step={1}
                    placeholder="0"
                    ariaLabel={`Cantidad de ${d.label}`}
                    buttonWidth={24}
                    containerStyle={{ width: 'auto' }}
                    inputStyle={{ ...st.input, width: '60px', padding: '6px', fontSize: '13px', textAlign: 'center' }}
                  />
                  <span style={{ color: 'var(--k-text-secondary)', fontSize: '12px' }}>= {formatGuarani((parseInt(d.valor) * (parseInt(d.cantidad) || 0)))}</span>
                </div>
              ))}
              <p style={{ textAlign: 'right', color: 'var(--k-primary)', fontSize: '16px', fontWeight: '700', margin: '8px 0 0' }}>
                Total: {formatGuarani(totalContado())}
              </p>
            </div>

            {/* Observaciones */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ color: 'var(--k-text-secondary)', fontSize: '12px', display: 'block', marginBottom: '4px' }}>Observaciones</label>
              <textarea value={obsCierre} onChange={e => setObsCierre(e.target.value)} rows="2"
                style={{ ...st.input, resize: 'none' }} placeholder="Notas sobre el cierre..." />
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setShowCierre(false)} style={{ ...st.btn, background: 'var(--k-surface-2)', color: 'var(--k-text-secondary)', flex: 1 }}>Cancelar</button>
              <button onClick={cerrarCaja} disabled={totalContado() === 0}
                style={{ ...st.btnPrimary, flex: 2, opacity: totalContado() === 0 ? 0.5 : 1 }}>
                CERRAR CAJA
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CORTE TICKET ==================== */}
      {showCorteTicket && resultadoCierre && (
        <div style={st.overlay} onClick={() => { setShowCorteTicket(false); setSession(null); setShowApertura(true) }}>
          <div style={{ background: 'var(--k-surface)', maxWidth: '450px', width: '95%', padding: '25px', borderRadius: '14px', fontFamily: "'Courier New', monospace", maxHeight: '90vh', overflow: 'auto' }} onClick={e => e.stopPropagation()}>
            <div style={{ textAlign: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 'bold', color: '#000' }}>{empresa.nombre || 'RESTAURANTE'}</h3>
              <p style={{ fontSize: '12px', fontWeight: 'bold', margin: '0', color: '#000' }}>RUC: {empresa.ruc}</p>
              <p style={{ fontSize: '12px', fontWeight: 'bold', margin: '0', color: '#000' }}>CORTE DE CAJA</p>
              <p style={{ fontSize: '11px', fontWeight: 'bold', margin: '0', color: '#000' }}>{new Date(resultadoCierre.created_at).toLocaleString('es-PY')}</p>
            </div>
            <div style={{ borderTop: '1px dashed #000', borderBottom: '1px dashed #000', padding: '10px 0', marginBottom: '10px', color: '#000', fontWeight: 'bold' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 'bold' }}><span>Cajero:</span><span>{session?.usuario || 'Sin asignar'}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 'bold' }}><span>Fondo Inicial:</span><span>{formatGuarani(resultadoCierre.fondo_inicial)}</span></div>
            </div>
            <div style={{ marginBottom: '10px', color: '#000', fontWeight: 'bold' }}>
              <p style={{ fontSize: '12px', fontWeight: 'bold', margin: '0 0 6px', color: '#000' }}>VENTAS</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 'bold' }}><span>Efectivo:</span><span>{formatGuarani(resultadoCierre.total_ventas_efectivo)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 'bold' }}><span>Transferencia:</span><span>{formatGuarani(resultadoCierre.total_ventas_transferencia)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 'bold', borderTop: '1px solid var(--k-border)', paddingTop: '3px', marginTop: '3px', color: '#000' }}><span>Total Ventas:</span><span>{formatGuarani(resultadoCierre.total_ventas)}</span></div>
            </div>
            <div style={{ marginBottom: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 'bold', color: 'var(--k-success)' }}><span>+ Ingresos:</span><span>{formatGuarani(resultadoCierre.total_ingresos_extra)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 'bold', color: 'var(--k-primary)' }}><span>- Retiros:</span><span>{formatGuarani(resultadoCierre.total_retiros)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 'bold', color: '#E91E63' }}><span>Propinas:</span><span>{formatGuarani(resultadoCierre.total_propinas)}</span></div>
            </div>
            <div style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000', padding: '8px 0', marginBottom: '12px', color: '#000' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 'bold', color: '#000' }}><span>ESPERADO:</span><span>{formatGuarani(resultadoCierre.total_esperado)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 'bold', color: '#000' }}><span>CONTADO:</span><span>{formatGuarani(resultadoCierre.total_contado_efectivo)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', fontWeight: 'bold', paddingTop: '4px', color: '#000' }}>
                <span>{resultadoCierre.tipo_diferencia === 'sobrante' ? 'SOBRANTE' : resultadoCierre.tipo_diferencia === 'faltante' ? 'FALTANTE' : 'DIFERENCIA'}:</span>
                <span style={{ color: resultadoCierre.diferencia > 0 ? '#22C55E' : resultadoCierre.diferencia < 0 ? '#E53935' : '#000', fontWeight: 'bold' }}>
                  {resultadoCierre.diferencia > 0 ? '+' : ''}{formatGuarani(resultadoCierre.diferencia)}
                </span>
              </div>
            </div>
            {resultadoCierre.observaciones && <p style={{ fontSize: '11px', fontWeight: 'bold', color: '#000', textAlign: 'center', margin: '0 0 12px' }}>Obs: {resultadoCierre.observaciones}</p>}
            <button
              onClick={() => { setShowCorteTicket(false); setSession(null); setShowApertura(true) }}
              style={{
                width: '100%', padding: '14px', border: 'none', borderRadius: '12px',
                background: 'linear-gradient(135deg, #E53935, #F57C00)',
                color: 'var(--k-text)', fontWeight: '700', fontSize: '15px', cursor: 'pointer'
              }}
            >
              Aceptar
            </button>
          </div>
        </div>
      )}

      {/* ==================== MODAL REIMPRESION AVANZADO ==================== */}
      {modalReimpresion && (
        <div style={st.overlay} onClick={() => setModalReimpresion(false)}>
          <div style={{ ...st.modalLg, maxWidth: '900px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ color: 'var(--k-text)', margin: 0 }}>Reimprimir Ticket</h3>
              <button onClick={() => { setModalReimpresion(false); limpiarFiltros() }} style={{ background: 'none', border: 'none', color: 'var(--k-text-secondary)', fontSize: '24px', cursor: 'pointer', padding: 0 }}>&times;</button>
            </div>

            {/* Filtros */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : '1fr 1fr 1fr 1fr', gap: '8px', marginBottom: '12px' }}>
              <input type="text" placeholder="Cliente" value={buscarCliente} onChange={e => setBuscarCliente(e.target.value)} style={st.input} />
              <div style={{ position: 'relative' }}>
                <input type="text" placeholder="RUC" value={buscarRucInput} onChange={e => { setBuscarRucInput(e.target.value); buscarRucReimpresion(e.target.value) }}
                  onFocus={() => rucResults.length > 0 && setRucShowDropdown(true)}
                  onBlur={() => setTimeout(() => setRucShowDropdown(false), 200)}
                  style={st.input} />
                {rucSearching && <span style={{ position: 'absolute', right: '8px', top: '10px', color: 'var(--k-text-secondary)', fontSize: '12px' }}>...</span>}
                {rucShowDropdown && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'var(--k-surface-2)', border: '1px solid rgba(229,57,53,0.3)', borderRadius: '8px', zIndex: 10, maxHeight: '150px', overflow: 'auto' }}>
                    {rucResults.map((r, i) => (
                      <div key={i} onMouseDown={() => { setBuscarRucInput(r.ruc); setBuscarCliente(r.nombre); setRucShowDropdown(false) }}
                        style={{ padding: '8px 10px', cursor: 'pointer', borderBottom: '1px solid var(--k-border)', fontSize: '13px' }}>
                        <span style={{ color: 'var(--k-text)' }}>{r.nombre}</span>
                        <span style={{ color: 'var(--k-primary)', marginLeft: '8px', fontSize: '12px' }}>{r.ruc}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <input type="text" placeholder="N° Orden" value={buscarOrden} onChange={e => setBuscarOrden(e.target.value)} style={st.input} />
              <input type="text" placeholder="N° Factura" value={buscarFactura} onChange={e => setBuscarFactura(e.target.value)} style={st.input} />
              <input type="text" placeholder="N° Timbrado" value={buscarTimbrado} onChange={e => setBuscarTimbrado(e.target.value)} style={st.input} />
              <input type="date" value={fechaDesde} onChange={e => setFechaDesde(e.target.value)} style={st.input} title="Desde" />
              <input type="date" value={fechaHasta} onChange={e => setFechaHasta(e.target.value)} style={st.input} title="Hasta" />
              <div style={{ display: 'flex', gap: '6px' }}>
                <button onClick={() => buscarHistorial(1)} disabled={buscando} style={{ ...st.btnPrimary, flex: 2, opacity: buscando ? 0.5 : 1 }}>
                  {buscando ? 'Buscando...' : 'Buscar'}
                </button>
                <button onClick={limpiarFiltros} style={{ ...st.btn, background: 'var(--k-surface-2)', color: 'var(--k-text-secondary)', flex: 1, padding: '8px' }}>Limpiar</button>
              </div>
            </div>

            {/* Resultados */}
            <div style={{ maxHeight: '420px', overflow: 'auto', borderRadius: '8px', border: `1px solid ${'var(--k-border)'}` }}>
              {resultadosBusqueda.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--k-text-secondary)', fontSize: '14px' }}>
                  {buscando ? 'Buscando...' : 'Use los filtros y haga clic en Buscar'}
                </div>
              ) : (
                <div style={{ minWidth: isMobile ? '600px' : 'auto' }}>
                  {/* Header tabla */}
                  <div style={{ display: 'grid', gridTemplateColumns: '80px 100px 1fr 100px 100px 60px', padding: '8px 12px', background: 'var(--k-surface-2)', fontSize: '11px', fontWeight: '700', color: 'var(--k-text-secondary)', borderBottom: `1px solid ${'var(--k-border)'}` }}>
                    <span>Fecha</span>
                    <span>N° Orden</span>
                    <span>Cliente</span>
                    <span>Total</span>
                    <span>Factura</span>
                    <span></span>
                  </div>
                  {resultadosBusqueda.map((p) => (
                    <div key={p.id}>
                      <div onClick={() => setResultadoExpandido(resultadoExpandido === p.id ? null : p.id)}
                        style={{ display: 'grid', gridTemplateColumns: '80px 100px 1fr 100px 100px 60px', padding: '10px 12px', cursor: 'pointer', borderBottom: `1px solid ${'var(--k-border)'}`, background: resultadoExpandido === p.id ? 'var(--k-surface-2)' : 'transparent', alignItems: 'center' }}>
                        <span style={{ fontSize: '11px', color: 'var(--k-text-secondary)' }}>{formatearFecha(p.created_at)}</span>
                        <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--k-text)' }}>#{p.numero_orden}</span>
                        <div>
                          <span style={{ fontSize: '12px', color: '#ddd' }}>{p.cliente_nombre}</span>
                          {p.cliente_ruc && p.cliente_ruc !== '44444444-7' && (
                            <span style={{ fontSize: '11px', color: 'var(--k-text-secondary)', marginLeft: '6px' }}>({p.cliente_ruc})</span>
                          )}
                        </div>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--k-success)' }}>{formatGuarani(p.total)}</span>
                        <span style={{ fontSize: '11px', color: p.factura?.numero ? '#E53935' : '#888' }}>{p.factura?.numero || '-'}</span>
                        <button onClick={async (e) => { e.stopPropagation(); setReimprimiendoId(p.id); try { await printTicketFactura(p, empresa, { nombre: p.cliente_nombre, ruc: p.cliente_ruc }, p.factura?.numero || p.numero_orden) } catch (e) { console.error(e) } setReimprimiendoId(null) }}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px', padding: '4px' }}>
                          {reimprimiendoId === p.id ? '' : ''}
                        </button>
                      </div>
                      {/* Expandido: items y detalles */}
                      {resultadoExpandido === p.id && (
                        <div style={{ padding: '12px 12px 12px 24px', background: '#222', borderBottom: `1px solid ${'var(--k-border)'}` }}>
                          <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--k-text-secondary)', marginBottom: '6px' }}>Productos:</div>
                          {(p.items || []).map((item, idx) => (
                            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--k-text-secondary)', padding: '2px 0' }}>
                              <span>
                                {item.producto_id == null && item.categoria_nombre === 'Autoservicio'
                                  ? `${Number(item.gramos) > 0 ? Math.round(Number(item.gramos)) : Math.round((item.cantidad || 0) * 1000)} g`
                                  : `${item.cantidad || 1}x`}{' '}
                                {item.producto_nombre || item.nombre || item.producto}
                              </span>
                              <span>{formatGuarani((item.cantidad || 1) * (item.precio || 0))}</span>
                            </div>
                          ))}
                          {p.propina && parseFloat(p.propina) > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--k-primary)', padding: '2px 0', marginTop: '4px', borderTop: `1px solid ${'var(--k-border)'}`, paddingTop: '4px' }}>
                              <span>Propina:</span>
                              <span>{formatGuarani(p.propina)}</span>
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: '12px', marginTop: '8px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--k-text-secondary)' }}>
                            <span>Método: {p.metodo_pago}</span>
                            {p.mesa && <span>Mesa: {p.mesa}</span>}
                            <span>Mesero: {p.mesero_nombre || '-'}</span>
                            {p.factura?.cdc && <span style={{ wordBreak: 'break-all', maxWidth: '300px' }}>CDC: {p.factura.cdc}</span>}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Paginacion */}
            {totalResultados > 0 && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '12px' }}>
                <button onClick={() => buscarHistorial(paginaActual - 1)} disabled={paginaActual <= 1 || buscando}
                  style={{ ...st.btn, padding: '6px 12px', fontSize: '12px', opacity: paginaActual <= 1 ? 0.4 : 1 }}>◀ Anterior</button>
                <span style={{ fontSize: '13px', color: 'var(--k-text-secondary)' }}>Página {paginaActual} de {totalPaginas}</span>
                <button onClick={() => buscarHistorial(paginaActual + 1)} disabled={paginaActual >= totalPaginas || buscando}
                  style={{ ...st.btn, padding: '6px 12px', fontSize: '12px', opacity: paginaActual >= totalPaginas ? 0.4 : 1 }}>Siguiente ▶</button>
              </div>
            )}
          </div>
        </div>
      )}
      </div>


    </div>
  )
}
