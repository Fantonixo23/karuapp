export const ALL_AREAS = [
  { path: '/app/mesas', icon: 'table_restaurant', label: 'Mesas', desc: 'Gestionar mesas', modulo: 'mesas' },
  { path: '/app/reservas', icon: 'event_available', label: 'Reservas', desc: 'Reservas de mesas', modulo: 'reservas' },
  { path: '/app/cocina', icon: 'restaurant', label: 'Cocina', desc: 'Pedidos en cocina', modulo: 'cocina' },
  { path: '/app/barra', icon: 'local_bar', label: 'Barra', desc: 'Pedidos de barra', modulo: 'barra' },
  { path: '/app/caja', icon: 'point_of_sale', label: 'Caja', desc: 'Cobros y facturas', modulo: 'caja' },
  { path: '/app/delivery', icon: 'delivery_dining', label: 'Delivery', desc: 'Pedidos a domicilio', modulo: 'delivery' },
  { path: '/app/informes', icon: 'analytics', label: 'Informes', desc: 'Reportes y ventas', modulo: 'informes' },
  { path: '/app/productos', icon: 'inventory_2', label: 'Productos', desc: 'Catalogo y stock', modulo: 'productos' },
  { path: '/app/inventario', icon: 'warehouse', label: 'Inventario', desc: 'Control de stock', modulo: 'inventario' },
  { path: '/app/funcionarios', icon: 'badge', label: 'Funcionarios', desc: 'Gestionar empleados', modulo: 'funcionarios' },
  { path: '/app/carta', icon: 'menu_book', label: 'Carta', desc: 'Menu del local', modulo: 'carta' },
  { path: '/app/autoservicio', icon: 'storefront', label: 'Autoservicio', desc: 'Pedidos autoservicio', modulo: 'autoservicio' },
  { path: '/app/configuracion', icon: 'settings', label: 'Configuración', desc: 'Datos del negocio', modulo: 'configuracion' },
  { path: '/app/metodos-pago', icon: 'payments', label: 'Métodos de pago', desc: 'Cobros, QR y reembolsos', modulo: 'metodosPago' },
]

export const ROL_INFO = {
  superadmin: { label: 'Superadministrador', color: '#E53935' },
  administrador: { label: 'Administrador', color: '#E53935' },
  cajero: { label: 'Cajero', color: '#3B82F6' },
  mesero: { label: 'Mesero', color: '#22C55E' },
  cocina: { label: 'Cocina', color: '#E53935' },
}

export const MODULOS_POR_ROL = {
  superadmin: ['inicio', 'mesas', 'reservas', 'cocina', 'barra', 'caja', 'delivery', 'informes', 'productos', 'inventario', 'funcionarios', 'carta', 'autoservicio', 'configuracion', 'metodosPago'],
  administrador: ['inicio', 'mesas', 'reservas', 'cocina', 'barra', 'caja', 'delivery', 'informes', 'productos', 'inventario', 'funcionarios', 'carta', 'autoservicio', 'configuracion', 'metodosPago'],
  cajero:        ['inicio', 'mesas', 'reservas', 'caja', 'delivery', 'cocina', 'barra', 'carta'],
  mesero:        ['inicio', 'mesas', 'reservas', 'cocina', 'barra', 'carta'],
  cocina:        ['inicio', 'cocina', 'barra'],
}

export const MOBILE_HIDDEN_MODULES = ['caja', 'informes', 'configuracion', 'funcionarios', 'metodosPago']

export const LOGIN_HABILITADO = true
