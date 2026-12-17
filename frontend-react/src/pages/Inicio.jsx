import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/useStore'
import { ALL_AREAS, MODULOS_POR_ROL } from '../constants'
import { getApiUrl } from '../utils/api'
import { formatGuarani } from '../utils/currency'
import Sidebar from '../components/Sidebar'
import UserButton from '../components/UserButton'

const API_URL = getApiUrl()

const s = {
  container: (dm) => ({
    minHeight: '100vh',
    background: 'transparent',
    color: 'var(--k-text)'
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
    background: 'var(--k-overlay)',
    color: 'var(--k-text-muted)',
    fontSize: '18px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textDecoration: 'none',
    transition: 'all 0.15s'
  },
}

import { MOBILE_HIDDEN_MODULES } from '../constants'

export default function Inicio() {
  const darkMode = useStore((state) => state.darkMode)
  const toggleDarkMode = useStore((state) => state.toggleDarkMode)
  const initDarkMode = useStore((state) => state.initDarkMode)
  const syncDarkMode = useStore((state) => state.syncDarkMode)
  const isMobile = useStore((state) => state.isMobile)
  const user = useStore((s) => s.user)
  const hiddenModules = useStore((s) => s.hiddenModules)
  useEffect(() => { initDarkMode(); syncDarkMode() }, [])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [hora, setHora] = useState(new Date())
  const [stats, setStats] = useState(null)

  useEffect(() => {
    const t = setInterval(() => setHora(new Date()), 1000)
    cargarStats()
    return () => clearInterval(t)
  }, [])

  const cargarStats = async () => {
    const [ventasRes, mesasRes, pedidosRes, reservasRes] = await Promise.all([
      fetch(`${API_URL}/informes/ventas-hoy`).catch(() => null),
      fetch(`${API_URL}/mesas`).catch(() => null),
      fetch(`${API_URL}/cocina/pedidos/`).catch(() => null),
      fetch(`${API_URL}/reservas/resumen`).catch(() => null),
    ])
    const ventas = ventasRes?.ok ? await ventasRes.json() : null
    const mesas = mesasRes?.ok ? await mesasRes.json() : null
    const pedidos = pedidosRes?.ok ? await pedidosRes.json() : null
    const reservas = reservasRes?.ok ? await reservasRes.json() : null
    setStats({
      total_hoy: ventas?.data?.monto_total || 0,
      ordenes_hoy: ventas?.data?.total_ordenes || 0,
      mesas_ocupadas: mesas?.mesas?.filter(m => m.estado === 'ocupada')?.length || 0,
      pedidos_pendientes: pedidos?.pedidos?.length || 0,
      reservas_hoy: reservas?.total ?? 0,
    })
  }

  const horas = hora.getHours()
  const saludo = horas < 12 ? 'Buenos dias' : horas < 18 ? 'Buenas tardes' : 'Buenas noches'
  const fechaStr = hora.toLocaleDateString('es-PY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const horaStr = hora.toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' })
  const allowedModulos = MODULOS_POR_ROL[user?.rol] || MODULOS_POR_ROL['administrador']
  const areaVisibles = (area) => allowedModulos.includes(area.modulo) && !hiddenModules.includes(area.modulo) && (!isMobile || !MOBILE_HIDDEN_MODULES.includes(area.modulo))

  return (
    <div style={s.container(darkMode)}>
      <header style={s.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img src="/logo.png" alt="KaruApp" style={{ width: '36px', height: '36px', borderRadius: '8px' }} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '18px', fontWeight: '700', letterSpacing: '0.5px' }}>KaruApp</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ textAlign: 'right', marginRight: '4px' }}>
            <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--k-primary)', lineHeight: 1.2 }}>{horaStr}</div>
            <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', textTransform: 'capitalize' }}>{fechaStr}</div>
          </div>
          <UserButton />
          <button onClick={toggleDarkMode} style={s.btnHeader}>
            <span className="material-icons">{darkMode ? 'light_mode' : 'dark_mode'}</span>
          </button>
          <button onClick={() => setSidebarOpen(true)} style={s.btnHeader}>
            <span className="material-icons">menu</span>
          </button>
        </div>
      </header>

      <div style={{ padding: isMobile ? '60px 12px 80px' : '70px 20px 20px', maxWidth: '700px', margin: '0 auto' }}>
        <h2 style={{ fontSize: '22px', fontWeight: '700', margin: '20px 0 4px', color: 'var(--k-text)' }}>
          {saludo}
        </h2>
        <p style={{ fontSize: '13px', color: '#A3A3A3', margin: '0 0 20px' }}>
          Selecciona un area para comenzar
        </p>

        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '10px', marginBottom: '24px' }}>
            <div style={{
              borderRadius: '14px', padding: '14px', textAlign: 'center',
              border: '1px solid rgba(76,175,80,0.25)',
              background: 'var(--k-surface-2)',
            }}>
              <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--k-success)' }}>{formatGuarani(stats.total_hoy)}</div>
              <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', marginTop: '2px' }}>Ventas hoy</div>
            </div>
            <div style={{
              borderRadius: '14px', padding: '14px', textAlign: 'center',
              border: '1px solid rgba(229,57,53,0.25)',
              background: 'var(--k-surface-2)',
            }}>
              <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--k-primary)' }}>{stats.mesas_ocupadas}</div>
              <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', marginTop: '2px' }}>Mesas ocupadas</div>
            </div>
            <div style={{
              borderRadius: '14px', padding: '14px', textAlign: 'center',
              border: '1px solid rgba(33,150,243,0.25)',
              background: 'var(--k-surface-2)',
            }}>
              <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--k-info)' }}>{stats.pedidos_pendientes}</div>
              <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', marginTop: '2px' }}>Pendientes</div>
            </div>
            <div style={{
              borderRadius: '14px', padding: '14px', textAlign: 'center',
              border: '1px solid rgba(245,158,11,0.25)',
              background: 'var(--k-surface-2)',
            }}>
              <div style={{ fontSize: '20px', fontWeight: '700', color: '#F59E0B' }}>{stats.reservas_hoy ?? 0}</div>
              <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', marginTop: '2px' }}>Reservas hoy</div>
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '12px' }}>
          {ALL_AREAS.filter(areaVisibles).map((area, i) => (
            <Link key={i} to={area.path} style={{
              borderRadius: '14px', padding: '18px 10px',
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', gap: '8px', cursor: 'pointer',
              textDecoration: 'none', transition: 'all 0.15s',
              minHeight: '100px',
              border: `1px solid ${'var(--k-border)'}`,
              background: 'var(--k-surface)',
            }}>
              <div style={{
                width: '44px', height: '44px', borderRadius: '12px',
                background: 'rgba(229,57,53,0.12)',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <span className="material-icons" style={{ fontSize: '22px', color: 'var(--k-primary)' }}>{area.icon}</span>
              </div>
              <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--k-text)', textAlign: 'center', lineHeight: 1.2 }}>{area.label}</span>
            </Link>
          ))}
        </div>

        <div style={{ textAlign: 'center', padding: '40px 20px 80px', color: '#A3A3A3' }}>
          <p style={{ fontSize: '12px', margin: 0 }}>
            ¿Tienes dudas o sugerencias? Contáctenos al <strong>+0992609484</strong>
          </p>
        </div>
      </div>

      {sidebarOpen && (
        <>
          <div onClick={() => setSidebarOpen(false)} style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.6)', zIndex: 150
          }} />
          <div style={{
            position: 'fixed', top: 0, right: 0, width: '280px', height: '100vh',
            background: 'linear-gradient(180deg, #1a1a1a, #0d0d0d)', zIndex: 200,
            borderLeft: '1px solid rgba(229,57,53,0.2)',
            display: 'flex', flexDirection: 'column',
            transform: 'translateX(0)', transition: 'transform 0.25s'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 20px', borderBottom: '1px solid var(--k-border)' }}>
              <span style={{ color: 'var(--k-primary)', fontSize: '13px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '1px' }}>Menu</span>
              <button onClick={() => setSidebarOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--k-text-secondary)', fontSize: '24px', cursor: 'pointer', padding: 0 }}>&times;</button>
            </div>

            {ALL_AREAS.filter(areaVisibles).map((area, i) => (
              <Link key={i} to={area.path} onClick={() => setSidebarOpen(false)} style={{
                display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 20px',
                border: 'none', background: 'none', color: 'var(--k-text-secondary)', fontSize: '14px',
                cursor: 'pointer', width: '100%', textAlign: 'left', textDecoration: 'none',
                borderBottom: '1px solid var(--k-border)',
                transition: 'background 0.15s'
              }}>
                <span className="material-icons" style={{ fontSize: '20px', color: 'var(--k-primary)' }}>{area.icon}</span>
                <div>
                  <div style={{ fontWeight: '600' }}>{area.label}</div>
                  <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)' }}>{area.desc}</div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
      {isMobile && <Sidebar activePath="/app/inicio" />}
    </div>
  )
}