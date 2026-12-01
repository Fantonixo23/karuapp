import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/useStore'
import Sidebar from '../components/Sidebar'
import UserButton from '../components/UserButton'
import { formatGuarani } from '../utils/currency'
import { getApiUrl } from '../utils/api'
import { ALL_AREAS } from '../constants'

const API_URL = getApiUrl()
const DEPARTAMENTOS = {
  '1': { nombre: 'Capital', ciudades: { '1': 'ASUNCION (DISTRITO)' } },
  '2': { nombre: 'Concepción', ciudades: { '1': 'CONCEPCION', '2': 'HORQUETA', '3': 'LORETO', '4': 'YBY YAU' } },
  '3': { nombre: 'San Pedro', ciudades: { '1': 'SAN PEDRO DE YCUAMANDIYU', '2': 'SANTA ROSA', '3': 'CHORE' } },
  '4': { nombre: 'Cordillera', ciudades: { '1': 'CAACUPE', '2': 'PIRIBEBUY', '3': 'TOBATI', '4': 'ALTOS' } },
  '5': { nombre: 'Guairá', ciudades: { '1': 'VILLARRICA', '2': 'INDEPENDENCIA', '3': 'MBOCAYATY' } },
  '6': { nombre: 'Caaguazú', ciudades: { '1': 'CORONEL OVIEDO', '2': 'CAAGUAZU', '3': 'REPATRIACION' } },
  '7': { nombre: 'Caazapá', ciudades: { '1': 'CAAZAPA', '2': 'YUTY', '3': 'SAN JUAN NEPOMUCENO' } },
  '8': { nombre: 'Itapúa', ciudades: { '1': 'ENCARNACION', '2': 'CAMBYRETA', '3': 'CARMEN DEL PARANA' } },
  '9': { nombre: 'Misiones', ciudades: { '1': 'SAN JUAN BAUTISTA', '2': 'SANTA MARIA', '3': 'AYOLAS' } },
  '10': { nombre: 'Paraguarí', ciudades: { '1': 'PARAGUARI', '2': 'PIRAYU', '3': 'YAGUARON', '4': 'CARAPEGUA' } },
  '11': { nombre: 'Alto Paraná', ciudades: { '1': 'CIUDAD DEL ESTE', '2': 'PRESIDENTE FRANCO', '3': 'HERNANDARIAS', '4': 'MINGA GUAZU', '5': 'MINGA PORA', '6': 'SANTA RITA' } },
  '12': { nombre: 'Central', ciudades: { '1': 'AREGUA', '2': 'LUQUE', '3': 'CAPIATA', '4': 'ITAGUA', '5': 'LAMBARE', '6': 'FERNANDO DE LA MORA', '7': 'SAN LORENZO' } },
  '13': { nombre: 'Ñeembucú', ciudades: { '1': 'PILAR' } },
  '14': { nombre: 'Amambay', ciudades: { '1': 'PEDRO JUAN CABALLERO', '2': 'BELLA VISTA' } },
  '15': { nombre: 'Canindeyú', ciudades: { '1': 'SALTO DEL GUAIRA', '2': 'YPEJHU', '3': 'CURUGUATY' } },
  '16': { nombre: 'Presidente Hayes', ciudades: { '1': 'VILLA HAYES', '2': 'BENJAMIN ACEVAL', '3': 'NANAWA' } },
  '17': { nombre: 'Boquerón', ciudades: { '1': 'FILADELFIA', '2': 'LOMA PLATA', '3': 'MARISCAL ESTIGARRIBIA' } },
  '18': { nombre: 'Alto Paraguay', ciudades: { '1': 'FUERTE OLIMPO' } },
}

export default function Configuracion() {
  const darkMode = useStore((state) => state.darkMode)
  const toggleDarkMode = useStore((state) => state.toggleDarkMode)
  const initDarkMode = useStore((state) => state.initDarkMode)
  const syncDarkMode = useStore((state) => state.syncDarkMode)
  const isMobile = useStore((state) => state.isMobile)
  const hiddenModules = useStore((state) => state.hiddenModules)
  const toggleModuloOculto = useStore((state) => state.toggleModuloOculto)

  useEffect(() => { initDarkMode(); syncDarkMode() }, [])

  const [datos, setDatos] = useState({
    nombre_empresa: '',
    ruc: '',
    direccion: '',
    telefono: '',
    timbrado_numero: '',
    establecimiento: '001',
    punto_expedicion: '001'
  })
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')

  const [logoPreview, setLogoPreview] = useState(() => localStorage.getItem('pipper_logo_base64') || '')
  const logoInputRef = useRef(null)
  const [printerName, setPrinterName] = useState(() => localStorage.getItem('pipper_printer_name') || localStorage.getItem('qz_printer_name') || '')
  const [paperSize, setPaperSize] = useState(() => localStorage.getItem('pipper_paper_size') || '58mm')
  const [printServerCaja, setPrintServerCaja] = useState(() => localStorage.getItem('pipper_print_server_caja') || 'http://localhost:5123')
  const [printerCaja, setPrinterCaja] = useState(() => localStorage.getItem('pipper_printer_caja') || '')
  const [printServerCocina, setPrintServerCocina] = useState(() => localStorage.getItem('pipper_print_server_cocina') || 'http://localhost:5123')
  const [printerCocina, setPrinterCocina] = useState(() => localStorage.getItem('pipper_printer_cocina') || '')

  useEffect(() => {
    cargarDatos()
  }, [])

  const cargarDatos = async () => {
    try {
      const res = await fetch(`${API_URL}/facturacion/config`)
      const data = await res.json()
      if (data.success && data.config) {
        setDatos({
          nombre_empresa: data.config.nombre_empresa || '',
          ruc: data.config.ruc || '',
          direccion: data.config.direccion || '',
          telefono: data.config.telefono || '',
          timbrado_numero: data.config.timbrado_numero || '001-001-0000001',
          establecimiento: data.config.establecimiento || '001',
          punto_expedicion: data.config.punto_expedicion || '001',
          tamano_papel: data.config.tamano_papel || '58mm'
        })
        if (data.config.tamano_papel) {
          setPaperSize(data.config.tamano_papel)
          localStorage.setItem('pipper_paper_size', data.config.tamano_papel)
        }
      }
    } catch (e) {
      console.error('Error:', e)
    }
  }

  const guardar = async () => {
    if (!datos.nombre_empresa || !datos.ruc) {
      setMensaje('Complete los campos requeridos')
      return
    }

    setGuardando(true)
    setMensaje('')

    try {
      const res = await fetch(`${API_URL}/facturacion/config/actualizar`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...datos, tamano_papel: paperSize })
      })
      const data = await res.json()

      if (data.success) {
        setMensaje('Datos guardados correctamente')
      } else {
        setMensaje(data.error || 'Error al guardar')
      }
    } catch (e) {
      setMensaje('Error de conexión')
    }

    setGuardando(false)
  }

  return (
    <div style={{ ...s.container(darkMode), display: 'flex', flexDirection: 'column' }}>
      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .animate { animation: fadeIn 0.3s ease-out; }
        .cfg-input, .cfg-select, .cfg-textarea {
          width: 100%; padding: 11px 14px; font-size: 14px; border-radius: 10px;
          border: 1px solid var(--k-border);
          background: var(--k-surface);
          color: var(--k-text);
          outline: none; box-sizing: border-box; transition: border 0.15s;
        }
        .cfg-input:focus, .cfg-select:focus, .cfg-textarea:focus { border-color: var(--k-primary); }
      `}</style>

      <header style={{ ...s.header, flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link to="/app/inicio" style={s.btnHeader}><span className="material-icons">home</span></Link>
          <img src="/logo.png" alt="KaruApp" style={{ width: '28px', height: '28px', borderRadius: '10px' }} />
          <span style={s.title}>Configuracion</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <UserButton />
          <button onClick={toggleDarkMode} style={s.btnHeader}><span className="material-icons">{darkMode ? 'dark_mode' : 'light_mode'}</span></button>
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, paddingBottom: isMobile ? '60px' : '0' }}>
        <Sidebar activePath="/app/configuracion" />
        <div style={{ flex: 1, overflow: 'auto' }}>
          <div style={s.content}>
        <div style={s.card(darkMode)} className="animate">
          <h2 style={s.cardTitle(darkMode)}>Datos de la Empresa</h2>
          <p style={s.subtitle(darkMode)}>Estos datos aparecen en los tickets y facturas</p>

          <div style={s.field}>
            <label style={s.label(darkMode)}>Nombre del Restaurante *</label>
            <input
              type="text"
              value={datos.nombre_empresa}
              onChange={(e) => setDatos({...datos, nombre_empresa: e.target.value})}
              placeholder="Mi Restaurante"
              style={s.input(darkMode)}
            />
          </div>

          <div style={s.field}>
            <label style={s.label(darkMode)}>RUC *</label>
            <input
              type="text"
              value={datos.ruc}
              onChange={(e) => setDatos({...datos, ruc: e.target.value})}
              placeholder="80012345-7"
              style={s.input(darkMode)}
            />
          </div>

          <div style={s.field}>
            <label style={s.label(darkMode)}>Dirección</label>
            <input
              type="text"
              value={datos.direccion}
              onChange={(e) => setDatos({...datos, direccion: e.target.value})}
              placeholder="Ciudad, Paraguay"
              style={s.input(darkMode)}
            />
          </div>

          <div style={s.field}>
            <label style={s.label(darkMode)}>Teléfono</label>
            <input
              type="text"
              value={datos.telefono}
              onChange={(e) => setDatos({...datos, telefono: e.target.value})}
              placeholder="021-123456"
              style={s.input(darkMode)}
            />
          </div>
        </div>

        <div style={s.card(darkMode)} className="animate">
          <h2 style={s.cardTitle(darkMode)}>Datos de Facturacion</h2>
          <p style={s.subtitle(darkMode)}>Configuracion del timbrado SET</p>

          <div style={s.field}>
            <label style={s.label(darkMode)}>Numero de Timbrado</label>
            <input
              type="text"
              value={datos.timbrado_numero}
              onChange={(e) => setDatos({...datos, timbrado_numero: e.target.value})}
              placeholder="001-001-0000001"
              style={s.input(darkMode)}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <div style={{...s.field, flex: 1}}>
              <label style={s.label(darkMode)}>Establecimiento</label>
              <input
                type="text"
                value={datos.establecimiento}
                onChange={(e) => setDatos({...datos, establecimiento: e.target.value})}
                placeholder="001"
                style={s.input(darkMode)}
              />
            </div>
            <div style={{...s.field, flex: 1}}>
              <label style={s.label(darkMode)}>Punto Expedicion</label>
              <input
                type="text"
                value={datos.punto_expedicion}
                onChange={(e) => setDatos({...datos, punto_expedicion: e.target.value})}
                placeholder="001"
                style={s.input(darkMode)}
              />
            </div>
          </div>
        </div>

        <div style={s.card(darkMode)} className="animate">
          <h2 style={s.cardTitle(darkMode)}>Métodos de pago</h2>
          <p style={s.subtitle(darkMode)}>Configurá efectivo, tarjetas, transferencias, QR y registros de cobro.</p>
          <Link to="/app/metodos-pago" style={{
            display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '10px', padding: '10px 16px',
            borderRadius: '10px', background: 'linear-gradient(135deg, #E53935, #F57C00)',
            color: 'var(--k-text)', fontWeight: '700', fontSize: '13px', textDecoration: 'none'
          }}>
            <span className="material-icons" style={{ fontSize: '18px' }}>payments</span> Abrir configuración
          </Link>
        </div>

        {/* MODULOS VISIBLES */}
        <div style={s.card(darkMode)} className="animate">
          <h2 style={s.cardTitle(darkMode)}>Modulos del sistema</h2>
          <p style={s.subtitle(darkMode)}>Ocultá los modulos que no uses. Se aplica inmediatamente.</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {ALL_AREAS.filter((a) => a.modulo !== 'configuracion').map((a) => {
              const oculto = hiddenModules.includes(a.modulo)
              return (
                <div key={a.modulo} style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  padding: '10px 14px', borderRadius: '10px',
                  background: 'var(--k-surface-2)',
                  border: `1px solid ${'var(--k-border)'}`,
                  opacity: oculto ? 0.5 : 1,
                }}>
                  <span className="material-icons" style={{ color: 'var(--k-primary)', fontSize: '22px' }}>{a.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--k-text)' }}>{a.label}</div>
                    <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)' }}>{a.desc}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: oculto ? '#ef5350' : '#22C55E' }}>
                      {oculto ? 'Oculto' : 'Visible'}
                    </span>
                    <button
                      onClick={() => toggleModuloOculto(a.modulo)}
                      aria-pressed={!oculto}
                      style={{
                        width: '44px', height: '24px', borderRadius: '12px', border: 'none', cursor: 'pointer',
                        padding: '2px', display: 'flex', alignItems: 'center',
                        background: oculto ? '#666' : '#22C55E',
                        justifyContent: oculto ? 'flex-start' : 'flex-end',
                        transition: 'all 0.15s',
                      }}
                    >
                      <span style={{
                        width: '20px', height: '20px', borderRadius: '50%', background: 'var(--k-surface)',
                        boxShadow: 'var(--k-shadow-sm)', display: 'block',
                      }} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* CONFIGURACION DE IMPRESION TERMICA */}
        <div style={s.card(darkMode)} className="animate">
          <h2 style={s.cardTitle(darkMode)}>Impresion Termica</h2>
          <p style={s.subtitle(darkMode)}>Configura las impresoras de Caja (tickets/facturas) y Cocina (comandas)</p>

          {/* --- IMPRESORA DE CAJA --- */}
          <div style={{ ...s.field, padding: '12px', borderRadius: '10px', border: `1px solid ${'var(--k-border)'}`, marginBottom: '16px' }}>
            <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', fontWeight: '700', color: 'var(--k-warning)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-icons" style={{ fontSize: '18px' }}>point_of_sale</span> Impresora de Caja
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--k-text-secondary)', margin: '0 0 12px 0' }}>Para tickets de factura, cuenta y delivery</p>

            <div style={s.field}>
              <label style={s.label(darkMode)}>Servidor de impresion (IP:Puerto)</label>
              <input
                type="text"
                value={printServerCaja}
                onChange={(e) => {
                  setPrintServerCaja(e.target.value)
                  localStorage.setItem('pipper_print_server_caja', e.target.value)
                }}
                placeholder="http://192.168.100.10:5123"
                style={s.input(darkMode)}
              />
            </div>

            <div style={s.field}>
              <label style={s.label(darkMode)}>Nombre de la impresora</label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={printerCaja}
                  onChange={(e) => {
                    setPrinterCaja(e.target.value)
                    localStorage.setItem('pipper_printer_caja', e.target.value)
                  }}
                  placeholder="Dejar vacío = predeterminada"
                  style={{ ...s.input(darkMode), flex: 1 }}
                />
                <button
                  onClick={async () => {
                    try {
                      const { listPrinters } = await import('../utils/qzPrint')
                      const data = await listPrinters(printServerCaja)
                      if (data.success && data.impresoras && data.impresoras.length > 0) {
                        const nombres = data.impresoras.map(i => i.nombre || i)
                        alert('Impresoras en ' + printServerCaja + ':\n\n' + nombres.join('\n'))
                      } else {
                        alert('No se encontraron impresoras en ' + printServerCaja + '\nVerifica que el Servicio de Impresion este iniciado.')
                      }
                    } catch (e) {
                      alert('Error al conectar con ' + printServerCaja + ':\n' + e.message)
                    }
                  }}
                  style={{
                    padding: '10px 14px', border: 'none', borderRadius: '10px',
                    background: 'var(--k-primary)', color: 'var(--k-text)', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  Buscar
                </button>
              </div>
            </div>
          </div>

          {/* --- IMPRESORA DE COCINA --- */}
          <div style={{ ...s.field, padding: '12px', borderRadius: '10px', border: `1px solid ${'var(--k-border)'}`, marginBottom: '16px' }}>
            <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', fontWeight: '700', color: '#81C784', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-icons" style={{ fontSize: '18px' }}>restaurant</span> Impresora de Cocina
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--k-text-secondary)', margin: '0 0 12px 0' }}>Para comandas de cocina</p>

            <div style={s.field}>
              <label style={s.label(darkMode)}>Servidor de impresion (IP:Puerto)</label>
              <input
                type="text"
                value={printServerCocina}
                onChange={(e) => {
                  setPrintServerCocina(e.target.value)
                  localStorage.setItem('pipper_print_server_cocina', e.target.value)
                }}
                placeholder="http://192.168.100.5:5123"
                style={s.input(darkMode)}
              />
            </div>

            <div style={s.field}>
              <label style={s.label(darkMode)}>Nombre de la impresora</label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={printerCocina}
                  onChange={(e) => {
                    setPrinterCocina(e.target.value)
                    localStorage.setItem('pipper_printer_cocina', e.target.value)
                  }}
                  placeholder="Dejar vacío = predeterminada"
                  style={{ ...s.input(darkMode), flex: 1 }}
                />
                <button
                  onClick={async () => {
                    try {
                      const { listPrinters } = await import('../utils/qzPrint')
                      const data = await listPrinters(printServerCocina)
                      if (data.success && data.impresoras && data.impresoras.length > 0) {
                        const nombres = data.impresoras.map(i => i.nombre || i)
                        alert('Impresoras en ' + printServerCocina + ':\n\n' + nombres.join('\n'))
                      } else {
                        alert('No se encontraron impresoras en ' + printServerCocina + '\nVerifica que el Servicio de Impresion este iniciado.')
                      }
                    } catch (e) {
                      alert('Error al conectar con ' + printServerCocina + ':\n' + e.message)
                    }
                  }}
                  style={{
                    padding: '10px 14px', border: 'none', borderRadius: '10px',
                    background: 'var(--k-primary)', color: 'var(--k-text)', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  Buscar
                </button>
              </div>
            </div>
          </div>

          {/* --- CONFIGURACION COMPARTIDA --- */}
          <div style={s.field}>
            <label style={s.label(darkMode)}>Tamano del papel</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => {
                  setPaperSize('58mm')
                  localStorage.setItem('pipper_paper_size', '58mm')
                }}
                style={{
                  flex: 1, padding: '10px', border: 'none', borderRadius: '10px',
                  background: paperSize === '58mm' ? '#E53935' : ('#333'),
                  color: paperSize === '58mm' ? 'white' : ('#ccc'),
                  fontWeight: '700', fontSize: '13px', cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                {'58mm (2")'}
              </button>
              <button
                onClick={() => {
                  setPaperSize('80mm')
                  localStorage.setItem('pipper_paper_size', '80mm')
                }}
                style={{
                  flex: 1, padding: '10px', border: 'none', borderRadius: '10px',
                  background: paperSize === '80mm' ? '#E53935' : ('#333'),
                  color: paperSize === '80mm' ? 'white' : ('#ccc'),
                  fontWeight: '700', fontSize: '13px', cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                {'80mm (3")'}
              </button>
            </div>
          </div>

          {/* --- BOTONES DE PRUEBA --- */}
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <button
              onClick={async () => {
                try {
                  const { printDeliveryTicket } = await import('../utils/qzPrint')
                  const pedidoPrueba = {
                    numero_orden: 'TEST',
                    nombre_cliente: 'Cliente de Prueba',
                    telefono_cliente: '0981 123 456',
                    direccion: 'Calle Prueba 123',
                    created_at: new Date().toISOString(),
                    items: [
                      { producto_nombre: 'Hamburguesa Simple', cantidad: 2, precio: 25000 },
                      { producto_nombre: 'Coca Cola 500ml', cantidad: 1, precio: 8000 },
                    ],
                    total: 58000,
                  }
                  const empresaPrueba = { nombre: datos.nombre_empresa || 'Mi Restaurante' }
                  await printDeliveryTicket(pedidoPrueba, empresaPrueba)
                  alert('Impresion de Caja enviada correctamente')
                } catch (e) {
                  alert('Error (Caja): ' + e.message)
                }
              }}
              style={{
                flex: 1, padding: '10px', border: 'none', borderRadius: '10px',
                background: '#E65100', color: 'var(--k-text)', fontWeight: '700', fontSize: '12px', cursor: 'pointer'
              }}
            >
              Probar Caja
            </button>
            <button
              onClick={async () => {
                try {
                  const { printComanda } = await import('../utils/qzPrint')
                  const pedidoPrueba = {
                    numero_orden: 'TEST',
                    mesa: 99,
                    mesero_nombre: 'Prueba',
                    tipo_pedido: 'local',
                    created_at: new Date().toISOString(),
                    items: [
                      { producto_nombre: 'Milanesa con papas', categoria_nombre: 'PLATO PRINCIPAL', cantidad: 2, precio: 35000 },
                      { producto_nombre: 'Ensalada', categoria_nombre: 'ENTRADA', cantidad: 1, precio: 15000 },
                    ],
                  }
                  await printComanda(pedidoPrueba)
                  alert('Impresion de Cocina enviada correctamente')
                } catch (e) {
                  alert('Error (Cocina): ' + e.message)
                }
              }}
              style={{
                flex: 1, padding: '10px', border: 'none', borderRadius: '10px',
                background: '#2E7D32', color: 'var(--k-text)', fontWeight: '700', fontSize: '12px', cursor: 'pointer'
              }}
            >
              Probar Cocina
            </button>
          </div>
        </div>

        {mensaje && (
          <div style={{
            ...s.mensaje,
            background: '#d4edda',
            color: '#155724'
          }}>
            {mensaje}
          </div>
        )}

        <button
          onClick={guardar}
          disabled={guardando}
          style={{
            ...s.btn,
            opacity: guardando ? 0.7 : 1
          }}
        >
          {guardando ? 'Guardando...' : 'Guardar Cambios'}
        </button>

        <div style={s.info}>
          <p>Los cambios se aplican inmediatamente a los tickets.</p>
        </div>
        </div>
      </div>
      </div>
    </div>
  )
}

const s = {
  container: (dm) => ({
    minHeight: '100vh',
    background: 'transparent',
    color: 'var(--k-text)',
    overflow: 'hidden',
  }),
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 20px',
    background: 'var(--k-surface)',
    color: 'var(--k-text)',
    borderBottom: '1px solid rgba(229,57,53,0.2)',
    boxShadow: 'var(--k-shadow-sm)'
  },
  btnHeader: {
    width: '36px',
    height: '36px',
    border: '1px solid var(--k-border)',
    borderRadius: '8px',
    background: 'rgba(255,255,255,0.06)',
    color: 'rgba(255,255,255,0.8)',
    fontSize: '18px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textDecoration: 'none',
    transition: 'all 0.15s'
  },
  title: { fontSize: '22px', fontWeight: '700', letterSpacing: '0.5px' },
  content: {
    padding: '20px',
    maxWidth: '600px',
    margin: '0 auto'
  },
  card: (dm) => ({
    borderRadius: '14px',
    padding: '20px',
    marginBottom: '20px',
    border: `1px solid ${'var(--k-border)'}`,
    background: 'var(--k-surface)',
    boxShadow: 'var(--k-shadow-sm)',
  }),
  cardTitle: (dm) => ({
    margin: '0 0 5px 0',
    fontSize: '16px',
    fontWeight: '700',
    color: 'var(--k-text)'
  }),
  subtitle: (dm) => ({
    margin: '0 0 20px 0',
    fontSize: '13px',
    color: 'var(--k-text-secondary)'
  }),
  field: {
    marginBottom: '15px'
  },
  label: (dm) => ({
    display: 'block',
    marginBottom: '5px',
    fontSize: '13px',
    fontWeight: '600',
    color: 'var(--k-text-secondary)'
  }),
  mensaje: {
    padding: '12px',
    borderRadius: '10px',
    marginBottom: '15px',
    textAlign: 'center',
    fontWeight: '600',
    fontSize: '13px'
  },
  btn: {
    width: '100%',
    padding: '12px',
    border: 'none',
    borderRadius: '10px',
    background: 'linear-gradient(135deg, #22C55E, #388E3C)',
    color: 'var(--k-text)',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  input: (dm) => ({
    width: '100%',
    padding: '11px 14px',
    fontSize: '14px',
    borderRadius: '10px',
    border: `1px solid ${'var(--k-border)'}`,
    background: 'var(--k-surface-2)',
    color: 'var(--k-text)',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'border 0.15s',
  }),
}