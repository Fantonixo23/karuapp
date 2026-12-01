import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { countInt } from '../database/agg';

const TIPOS_PERMITIDOS = [
  'efectivo',
  'tarjeta_credito',
  'tarjeta_debito',
  'transferencia',
  'qr',
  'electronico',
  'otro',
];

@Injectable()
export class PagosService {
  constructor(private db: DatabaseService) {}

  private entero(valor: unknown, nombre: string): number {
    const n = Math.round(Number(valor));
    if (!Number.isFinite(n) || n < 0) throw new BadRequestException(`${nombre} debe ser un número entero no negativo`);
    return n;
  }

  private texto(valor: unknown, max = 500): string {
    return String(valor ?? '').trim().slice(0, max);
  }

  private datosConfig(body: any, actual: any = {}) {
    return {
      banco: this.texto(body?.banco ?? actual.banco ?? '', 120),
      cuenta: this.texto(body?.cuenta ?? actual.cuenta ?? '', 120),
      qr_url: this.texto(body?.qr_url ?? actual.qr_url ?? '', 1000),
      terminal: this.texto(body?.terminal ?? actual.terminal ?? '', 120),
      proveedor: this.texto(body?.proveedor ?? actual.proveedor ?? '', 120),
    };
  }

  private verificarDatosSensibles(datos: any) {
    if (!datos) return;
    const texto = JSON.stringify(datos).toLowerCase();
    if (/\b\d{13,19}\b/.test(texto) || /\bcvv\b/.test(texto)) {
      throw new BadRequestException('No se permiten números completos de tarjeta ni CVV');
    }
  }

  async listarMetodos(restauranteId: number, filtros: any = {}) {
    const activos = filtros?.activos === 'true' || filtros?.activos === true;
    const disponibles = filtros?.disponibles === 'true' || filtros?.disponibles === true;
    const canal = filtros?.canal === 'online' ? 'online' : 'interno';

    return this.db.run(async (db) => {
      let qb = db
        .selectFrom('metodos_pago')
        .selectAll()
        .where('restaurante_id', '=', restauranteId);
      if (activos) qb = qb.where('activo', '=', true);
      if (disponibles) {
        qb = canal === 'online' ? qb.where('disponible_online', '=', true) : qb.where('disponible_interno', '=', true);
      }
      return qb.orderBy('orden', 'asc').orderBy('id', 'asc').execute();
    });
  }

  async listarPublicosPorSlug(slug: string) {
    const restaurante = await this.db.runBypassRls((db) =>
      db
        .selectFrom('restaurantes')
        .select(['id', 'activo', 'estado_licencia'])
        .where('slug', '=', slug)
        .executeTakeFirst(),
    );
    if (!restaurante || !restaurante.activo || restaurante.estado_licencia !== 'activo') {
      throw new NotFoundException('Restaurante no encontrado o sin licencia activa');
    }

    const metodos = await this.db.runBypassRls((db) =>
      db
        .selectFrom('metodos_pago')
        .select([
          'id',
          'nombre',
          'etiqueta',
          'icono',
          'color',
          'tipo',
          'descripcion',
          'instrucciones',
          'datos_config',
          'requiere_verificacion',
        ])
        .where('restaurante_id', '=', restaurante.id)
        .where('activo', '=', true)
        .where('disponible_online', '=', true)
        .orderBy('orden', 'asc')
        .execute(),
    );

    return metodos.map((m: any) => ({
      id: m.id,
      nombre: m.nombre,
      etiqueta: m.etiqueta,
      icono: m.icono,
      color: m.color,
      tipo: m.tipo,
      descripcion: m.descripcion,
      instrucciones: m.instrucciones,
      requiere_verificacion: m.requiere_verificacion,
      qr_url: m.datos_config?.qr_url || '',
    }));
  }

  async crearMetodo(restauranteId: number, body: any) {
    const tipo = this.texto(body?.tipo || 'otro', 40);
    if (!TIPOS_PERMITIDOS.includes(tipo)) throw new BadRequestException('Tipo de método de pago inválido');
    const nombre = this.texto(body?.nombre, 120);
    const etiqueta = this.texto(body?.etiqueta, 120) || nombre;
    if (!nombre) throw new BadRequestException('El nombre del método es requerido');

    const existente = await this.db.run((db) =>
      db
        .selectFrom('metodos_pago')
        .select('id')
        .where('restaurante_id', '=', restauranteId)
        .where('nombre', '=', nombre)
        .executeTakeFirst(),
    );
    if (existente) throw new BadRequestException('Ya existe un método de pago con ese nombre');

    const codigo = `custom-${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    const metodo = await this.db.run((db) =>
      db
        .insertInto('metodos_pago')
        .values({
          restaurante_id: restauranteId,
          nombre,
          etiqueta,
          icono: this.texto(body?.icono || 'payments', 80),
          color: this.texto(body?.color || '#4CAF50', 30),
          activo: body?.activo !== false,
          orden: this.entero(body?.orden ?? 0, 'Orden'),
          codigo,
          tipo,
          descripcion: this.texto(body?.descripcion, 1000),
          instrucciones: this.texto(body?.instrucciones, 2000),
          datos_config: JSON.stringify(this.datosConfig(body)),
          requiere_verificacion: body?.requiere_verificacion === true,
          disponible_interno: body?.disponible_interno !== false,
          disponible_online: body?.disponible_online === true,
          es_efectivo: tipo === 'efectivo' || body?.es_efectivo === true,
          permite_vuelto: tipo === 'efectivo' || body?.permite_vuelto === true,
        })
        .returningAll()
        .executeTakeFirstOrThrow(),
    );
    return metodo;
  }

  async actualizarMetodo(restauranteId: number, id: number, body: any) {
    const actual = await this.db.run((db) =>
      db
        .selectFrom('metodos_pago')
        .selectAll()
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst(),
    );
    if (!actual) throw new NotFoundException('Método de pago no encontrado');

    if (body?.nombre !== undefined && this.texto(body.nombre, 120) !== actual.nombre) {
      const duplicado = await this.db.run((db) =>
        db
          .selectFrom('metodos_pago')
          .select('id')
          .where('restaurante_id', '=', restauranteId)
          .where('nombre', '=', this.texto(body.nombre, 120))
          .where('id', '!=', id)
          .executeTakeFirst(),
      );
      if (duplicado) throw new BadRequestException('Ya existe un método de pago con ese nombre');
    }

    const tipo = body?.tipo !== undefined ? this.texto(body.tipo, 40) : actual.tipo;
    if (!TIPOS_PERMITIDOS.includes(tipo)) throw new BadRequestException('Tipo de método de pago inválido');

    const metodo = await this.db.run((db) =>
      db
        .updateTable('metodos_pago')
        .set({
          ...(body?.nombre !== undefined && { nombre: this.texto(body.nombre, 120) }),
          ...(body?.etiqueta !== undefined && { etiqueta: this.texto(body.etiqueta, 120) }),
          ...(body?.icono !== undefined && { icono: this.texto(body.icono, 80) }),
          ...(body?.color !== undefined && { color: this.texto(body.color, 30) }),
          ...(body?.activo !== undefined && { activo: body.activo === true }),
          ...(body?.orden !== undefined && { orden: this.entero(body.orden, 'Orden') }),
          ...(body?.tipo !== undefined && { tipo }),
          ...(body?.descripcion !== undefined && { descripcion: this.texto(body.descripcion, 1000) }),
          ...(body?.instrucciones !== undefined && { instrucciones: this.texto(body.instrucciones, 2000) }),
          ...(body?.banco !== undefined ||
          body?.cuenta !== undefined ||
          body?.qr_url !== undefined ||
          body?.terminal !== undefined ||
          body?.proveedor !== undefined
            ? { datos_config: JSON.stringify(this.datosConfig(body, actual.datos_config)) }
            : {}),
          ...(body?.requiere_verificacion !== undefined && { requiere_verificacion: body.requiere_verificacion === true }),
          ...(body?.disponible_interno !== undefined && { disponible_interno: body.disponible_interno === true }),
          ...(body?.disponible_online !== undefined && { disponible_online: body.disponible_online === true }),
          ...(body?.es_efectivo !== undefined && { es_efectivo: body.es_efectivo === true }),
          ...(body?.permite_vuelto !== undefined && { permite_vuelto: body.permite_vuelto === true }),
          updated_at: new Date(),
        })
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .returningAll()
        .executeTakeFirstOrThrow(),
    );
    return metodo;
  }

  async guardarQrUrl(restauranteId: number, id: number, url: string) {
    const actual = await this.db.run((db) =>
      db
        .selectFrom('metodos_pago')
        .select(['id', 'datos_config'])
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst(),
    );
    if (!actual) throw new NotFoundException('Método de pago no encontrado');
    const datos = this.datosConfig({ qr_url: url }, actual.datos_config);
    return this.db.run((db) =>
      db
        .updateTable('metodos_pago')
        .set({ datos_config: JSON.stringify(datos), updated_at: new Date() })
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .returningAll()
        .executeTakeFirstOrThrow(),
    );
  }

  async eliminarMetodo(restauranteId: number, id: number) {
    return this.db.transaction(async (tx) => {
      const metodo = await tx
        .selectFrom('metodos_pago')
        .select(['id', 'codigo'])
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst();
      if (!metodo) throw new NotFoundException('Método de pago no encontrado');

      const usos = await tx
        .selectFrom('pagos')
        .select(() => countInt())
        .where('restaurante_id', '=', restauranteId)
        .where('metodo_pago_id', '=', id)
        .executeTakeFirst();

      if ((usos?.c ?? 0) > 0 || String(metodo.codigo || '').startsWith('sistema-')) {
        await tx
          .updateTable('metodos_pago')
          .set({ activo: false, updated_at: new Date() })
          .where('id', '=', id)
          .execute();
        return { success: true, desactivado: true, message: 'El método tiene historial o es del sistema; se desactivó para conservar la trazabilidad' };
      }

      await tx.deleteFrom('metodos_pago').where('id', '=', id).execute();
      return { success: true, desactivado: false };
    });
  }

  private async recalcularEstadoPedido(tx: any, restauranteId: number, pedidoId: number) {
    const pedido = await tx
      .selectFrom('pedidos')
      .select(['id', 'estado', 'total'])
      .where('id', '=', pedidoId)
      .where('restaurante_id', '=', restauranteId)
      .executeTakeFirst();
    if (!pedido) return 'pendiente';

    const pagos = await tx
      .selectFrom('pagos')
      .select(['tipo', 'estado', 'monto_pyg'])
      .where('restaurante_id', '=', restauranteId)
      .where('pedido_id', '=', pedidoId)
      .execute();

    const confirmado = pagos
      .filter((p: any) => p.tipo === 'cobro' && ['confirmado', 'pagado'].includes(p.estado))
      .reduce((s: number, p: any) => s + Number(p.monto_pyg || 0), 0);
    const pendienteVerificacion = pagos
      .filter((p: any) => p.tipo === 'cobro' && p.estado === 'pendiente_verificacion')
      .reduce((s: number, p: any) => s + Number(p.monto_pyg || 0), 0);
    const reembolsado = pagos.some((p: any) => p.tipo === 'reembolso' && p.estado === 'reembolsado');

    let estadoPago = 'pendiente';
    if (confirmado >= Number(pedido.total || 0) && Number(pedido.total || 0) > 0) estadoPago = 'pagado';
    else if (pendienteVerificacion > 0) estadoPago = 'pendiente_verificacion';
    else if (confirmado > 0) estadoPago = 'parcial';
    else if (reembolsado) estadoPago = 'reembolsado';

    await tx
      .updateTable('pedidos')
      .set({ estado_pago: estadoPago, updated_at: new Date() })
      .where('id', '=', pedidoId)
      .where('restaurante_id', '=', restauranteId)
      .execute();

    return estadoPago;
  }

  async registrarCobros(
    tx: any,
    restauranteId: number,
    pedidoId: number,
    sessionId: number,
    movimientoId: number | null,
    datos: any,
    totalCobro: number,
    usuarioId: number,
  ) {
    const idempotencyKey = this.texto(datos?.idempotency_key, 120);
    const clavePorPago = (indice: number) => `${idempotencyKey}-${indice + 1}`;
    if (idempotencyKey) {
      const previo = await tx
        .selectFrom('pagos')
        .select(['id', 'monto_pyg', 'estado', 'metodo_pago'])
        .where('restaurante_id', '=', restauranteId)
        .where('idempotency_key', 'in', [idempotencyKey, clavePorPago(0)])
        .executeTakeFirst();
      if (previo) throw new BadRequestException('Este cobro ya fue registrado (clave de idempotencia duplicada)');
    }

    const metodos = await tx
      .selectFrom('metodos_pago')
      .selectAll()
      .where('restaurante_id', '=', restauranteId)
      .execute();
    const porNombre = new Map<string, any>();
    for (const m of metodos) {
      porNombre.set(String(m.nombre).toLowerCase(), m);
      if (m.codigo) porNombre.set(String(m.codigo).toLowerCase(), m);
      porNombre.set(String(m.tipo).toLowerCase(), m);
    }

    const crudos: any[] = Array.isArray(datos?.pagos) && datos.pagos.length > 0
      ? datos.pagos
      : [{
          metodo_pago: datos?.metodo_pago || 'efectivo',
          monto: totalCobro,
          monto_recibido: datos?.monto_recibido,
          referencia: datos?.comprobante_nro,
          marca_tarjeta: datos?.marca_tarjeta,
          ultimos_4: datos?.ultimos_4,
          cuotas: datos?.cuotas,
          marca_qr: datos?.marca_qr,
          terminal: datos?.terminal,
          proveedor: datos?.proveedor,
        }];

    if (crudos.length > 1 && datos?.permitir_mixto === false) {
      throw new BadRequestException('Este negocio no tiene habilitados los pagos mixtos');
    }

    const pagos: any[] = [];
    let suma = 0;
    let vueltoTotal = 0;
    let totalRecibido = 0;

    for (let indice = 0; indice < crudos.length; indice++) {
      const crudo = crudos[indice];
      const nombre = this.texto(crudo?.metodo_pago || crudo?.metodo || 'efectivo', 120);
      const metodo = porNombre.get(nombre.toLowerCase());
      if (metodo && (!metodo.activo || !metodo.disponible_interno)) {
        throw new BadRequestException(`El método ${metodo.etiqueta || nombre} no está disponible para pedidos internos`);
      }

      const monto = this.entero(crudo?.monto ?? totalCobro, 'Monto del pago');
      if (monto <= 0) throw new BadRequestException('Cada pago debe tener un monto mayor a 0');
      suma += monto;

      const esEfectivo = Boolean(metodo?.es_efectivo || nombre.toLowerCase().includes('efectivo'));
      const permiteVuelto = Boolean(metodo?.permite_vuelto || esEfectivo);
      const recibido = esEfectivo
        ? this.entero(crudo?.monto_recibido ?? datos?.monto_recibido ?? monto, 'Monto recibido')
        : 0;
      const vuelto = permiteVuelto ? Math.max(0, recibido - monto) : 0;
      vueltoTotal += vuelto;
      totalRecibido += recibido;

      if (esEfectivo && crudos.length === 1 && recibido > 0 && recibido < monto) {
        throw new BadRequestException('El monto recibido en efectivo no puede ser menor al importe a cobrar');
      }

      const requiereVerificacion = Boolean(metodo?.requiere_verificacion);
      const estado = requiereVerificacion ? 'pendiente_verificacion' : 'confirmado';
      const datosPago = {
        marca_tarjeta: this.texto(crudo?.marca_tarjeta, 60),
        ultimos_4: this.texto(crudo?.ultimos_4, 4),
        cuotas: this.entero(crudo?.cuotas ?? 1, 'Cuotas'),
        marca_qr: this.texto(crudo?.marca_qr, 120),
        instrucciones: this.texto(metodo?.instrucciones, 2000),
      };
      this.verificarDatosSensibles(datosPago);

      const pago = await tx
        .insertInto('pagos')
        .values({
          restaurante_id: restauranteId,
          pedido_id: pedidoId,
          session_id: sessionId,
          movimiento_id: movimientoId,
          metodo_pago_id: metodo?.id ?? null,
          metodo_pago: metodo?.nombre || nombre,
          tipo: 'cobro',
          monto,
          moneda: 'PYG',
          monto_pyg: monto,
          estado,
          monto_recibido: recibido,
          vuelto,
          referencia: this.texto(crudo?.referencia ?? crudo?.comprobante_nro, 160),
          terminal: this.texto(crudo?.terminal ?? datos?.terminal, 120),
          proveedor: this.texto(crudo?.proveedor ?? datos?.proveedor, 120),
          operador_id: usuarioId || null,
          observaciones: this.texto(crudo?.observaciones, 500),
          datos: JSON.stringify(datosPago),
          idempotency_key: idempotencyKey ? clavePorPago(indice) : null,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await tx
        .insertInto('pago_historial')
        .values({
          restaurante_id: restauranteId,
          pago_id: pago.id,
          estado_anterior: null,
          estado_nuevo: estado,
          monto,
          operador_id: usuarioId || null,
          observacion: 'Pago registrado',
        })
        .execute();

      pagos.push(pago);
    }

    if (suma > totalCobro) {
      throw new BadRequestException(`La suma de los pagos (${suma}) supera el total a cobrar (${totalCobro})`);
    }

    const estadoPago = await this.recalcularEstadoPedido(tx, restauranteId, pedidoId);

    return {
      pagos,
      totalPagado: suma,
      saldoPendiente: Math.max(0, totalCobro - suma),
      vueltoTotal,
      totalRecibido,
      estadoPago,
      esMixto: pagos.length > 1,
      metodoPrincipal: pagos[0]?.metodo_pago || 'efectivo',
    };
  }

  private async obtenerPago(restauranteId: number, id: number) {
    const pago = await this.db.run((db) =>
      db
        .selectFrom('pagos')
        .selectAll()
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst(),
    );
    if (!pago) throw new NotFoundException('Pago no encontrado');
    return pago;
  }

  private async cambiarEstado(
    restauranteId: number,
    id: number,
    estadoNuevo: string,
    usuarioId: number,
    observacion: string,
    verificado: boolean,
  ) {
    const resultado = await this.db.transaction(async (tx) => {
      const pago = await tx
        .selectFrom('pagos')
        .selectAll()
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst();
      if (!pago) throw new NotFoundException('Pago no encontrado');
      if (pago.tipo !== 'cobro') throw new BadRequestException('Solo se pueden cambiar estados de cobros');
      if (['reembolsado', 'cancelado'].includes(pago.estado)) {
        throw new BadRequestException(`El pago ya está ${pago.estado}`);
      }

      const actualizado = await tx
        .updateTable('pagos')
        .set({
          estado: estadoNuevo,
          verificado_por: verificado ? usuarioId || null : pago.verificado_por,
          verificado_en: verificado ? new Date() : pago.verificado_en,
          observaciones: observacion || pago.observaciones,
          updated_at: new Date(),
        })
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .returningAll()
        .executeTakeFirstOrThrow();

      await tx
        .insertInto('pago_historial')
        .values({
          restaurante_id: restauranteId,
          pago_id: id,
          estado_anterior: pago.estado,
          estado_nuevo: estadoNuevo,
          monto: pago.monto,
          operador_id: usuarioId || null,
          observacion: observacion || 'Cambio de estado',
        })
        .execute();

      const estadoPago = await this.recalcularEstadoPedido(tx, restauranteId, pago.pedido_id);
      return { pago: actualizado, estadoPago };
    });

    return { success: true, ...resultado };
  }

  async confirmar(restauranteId: number, id: number, usuarioId: number, observacion: string) {
    const pago = await this.obtenerPago(restauranteId, id);
    if (!['pendiente', 'pendiente_verificacion', 'parcial'].includes(pago.estado)) {
      throw new BadRequestException('Este pago no puede confirmarse en su estado actual');
    }
    return this.cambiarEstado(restauranteId, id, 'confirmado', usuarioId, observacion, true);
  }

  async rechazar(restauranteId: number, id: number, usuarioId: number, observacion: string) {
    const pago = await this.obtenerPago(restauranteId, id);
    if (!['pendiente', 'pendiente_verificacion'].includes(pago.estado)) {
      throw new BadRequestException('Este pago no puede rechazarse en su estado actual');
    }
    return this.cambiarEstado(restauranteId, id, 'rechazado', usuarioId, observacion, false);
  }

  async cancelar(restauranteId: number, id: number, usuarioId: number, observacion: string) {
    const pago = await this.obtenerPago(restauranteId, id);
    if (pago.estado === 'confirmado') {
      throw new ForbiddenException('Un pago confirmado no se puede cancelar; debe reembolsarse');
    }
    return this.cambiarEstado(restauranteId, id, 'cancelado', usuarioId, observacion, false);
  }

  async reembolsar(restauranteId: number, id: number, usuarioId: number, body: any) {
    return this.db.transaction(async (tx) => {
      const original = await tx
        .selectFrom('pagos')
        .selectAll()
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst();
      if (!original) throw new NotFoundException('Pago no encontrado');
      if (!['confirmado', 'pagado'].includes(original.estado)) {
        throw new BadRequestException('Solo se pueden reembolsar pagos confirmados');
      }

      const session = await tx
        .selectFrom('caja_sesiones')
        .select('id')
        .where('restaurante_id', '=', restauranteId)
        .where('estado', '=', 'abierta')
        .executeTakeFirst();
      if (!session) throw new BadRequestException('No hay una sesión de caja abierta para registrar el reembolso');

      const reembolsados = await tx
        .selectFrom('pagos')
        .select(['monto_pyg'])
        .where('restaurante_id', '=', restauranteId)
        .where('pago_original_id', '=', id)
        .where('estado', '=', 'reembolsado')
        .execute();
      const yaReembolsado = reembolsados.reduce((s: number, p: any) => s + Number(p.monto_pyg || 0), 0);
      const restante = Number(original.monto_pyg) - yaReembolsado;
      const monto = body?.monto === undefined ? restante : this.entero(body.monto, 'Monto a reembolsar');
      if (monto <= 0) throw new BadRequestException('El monto a reembolsar debe ser mayor a 0');
      if (monto > restante) throw new BadRequestException(`El monto máximo a reembolsar es ${restante}`);

      const motivo = this.texto(body?.motivo || 'Reembolso registrado', 500);
      const reembolso = await tx
        .insertInto('pagos')
        .values({
          restaurante_id: restauranteId,
          pedido_id: original.pedido_id,
          session_id: session.id,
          metodo_pago_id: original.metodo_pago_id,
          metodo_pago: original.metodo_pago,
          tipo: 'reembolso',
          monto,
          moneda: original.moneda,
          monto_pyg: monto,
          estado: 'reembolsado',
          referencia: this.texto(body?.referencia, 160),
          operador_id: usuarioId || null,
          observaciones: motivo,
          datos: JSON.stringify({ motivo, referencia: this.texto(body?.referencia, 160) }),
          pago_original_id: id,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await tx
        .insertInto('caja_movimientos')
        .values({
          restaurante_id: restauranteId,
          session_id: session.id,
          tipo: 'reembolso',
          metodo_pago: original.metodo_pago,
          monto,
          moneda: original.moneda,
          monto_pyg: monto,
          pedido_id: original.pedido_id,
          pago_id: reembolso.id,
          motivo,
          usuario_id: usuarioId || null,
        })
        .execute();

      await tx
        .insertInto('pago_historial')
        .values({
          restaurante_id: restauranteId,
          pago_id: reembolso.id,
          estado_anterior: null,
          estado_nuevo: 'reembolsado',
          monto,
          operador_id: usuarioId || null,
          observacion: `Reembolso del pago #${id}`,
        })
        .execute();

      await tx
        .insertInto('pago_historial')
        .values({
          restaurante_id: restauranteId,
          pago_id: id,
          estado_anterior: original.estado,
          estado_nuevo: yaReembolsado + monto >= Number(original.monto_pyg) ? 'reembolsado' : original.estado,
          monto,
          operador_id: usuarioId || null,
          observacion: `Reembolso de ${monto}: ${motivo}`,
        })
        .execute();

      const estadoPago = await this.recalcularEstadoPedido(tx, restauranteId, original.pedido_id);
      return { success: true, reembolso, estadoPago };
    });
  }

  async listarPagos(restauranteId: number, filtros: any = {}) {
    const limit = Math.min(500, Math.max(1, Number(filtros.limit || 100)));
    const offset = Math.max(0, Number(filtros.offset || 0));

    return this.db.run(async (db) => {
      let qb = db
        .selectFrom('pagos')
        .leftJoin('metodos_pago', 'metodos_pago.id', 'pagos.metodo_pago_id')
        .leftJoin('usuarios as operador', 'operador.id', 'pagos.operador_id')
        .select([
          'pagos.id',
          'pagos.pedido_id',
          'pagos.metodo_pago',
          'pagos.tipo',
          'pagos.monto',
          'pagos.monto_pyg',
          'pagos.estado',
          'pagos.monto_recibido',
          'pagos.vuelto',
          'pagos.referencia',
          'pagos.observaciones',
          'pagos.pago_original_id',
          'pagos.created_at',
          'metodos_pago.etiqueta as metodo_etiqueta',
          'metodos_pago.tipo as metodo_tipo',
          'operador.nombre as operador_nombre',
        ])
        .where('pagos.restaurante_id', '=', restauranteId);

      if (filtros.pedido_id) qb = qb.where('pagos.pedido_id', '=', Number(filtros.pedido_id));
      if (filtros.estado) qb = qb.where('pagos.estado', '=', String(filtros.estado));
      if (filtros.tipo) qb = qb.where('pagos.tipo', '=', String(filtros.tipo));
      if (filtros.metodo_id) qb = qb.where('pagos.metodo_pago_id', '=', Number(filtros.metodo_id));
      if (filtros.usuario_id) qb = qb.where('pagos.operador_id', '=', Number(filtros.usuario_id));
      if (filtros.desde) qb = qb.where('pagos.created_at', '>=', new Date(`${filtros.desde}T00:00:00-03:00`));
      if (filtros.hasta) qb = qb.where('pagos.created_at', '<', new Date(`${filtros.hasta}T23:59:59-03:00`));

      const total = await qb.clearSelect().select(countInt('total')).executeTakeFirst();
      const pagos = await qb.orderBy('pagos.created_at', 'desc').limit(limit).offset(offset).execute();
      return { pagos, total: Number((total as any)?.total || 0) };
    });
  }

  async historial(restauranteId: number, pagoId: number) {
    await this.obtenerPago(restauranteId, pagoId);
    return this.db.run(async (db) =>
      db
        .selectFrom('pago_historial')
        .leftJoin('usuarios as operador', 'operador.id', 'pago_historial.operador_id')
        .select([
          'pago_historial.id',
          'pago_historial.estado_anterior',
          'pago_historial.estado_nuevo',
          'pago_historial.monto',
          'pago_historial.observacion',
          'pago_historial.created_at',
          'operador.nombre as operador_nombre',
        ])
        .where('pago_historial.restaurante_id', '=', restauranteId)
        .where('pago_historial.pago_id', '=', pagoId)
        .orderBy('pago_historial.created_at', 'asc')
        .execute(),
    );
  }

  async reporte(restauranteId: number, filtros: any = {}) {
    const { pagos } = await this.listarPagos(restauranteId, { ...filtros, limit: 500, offset: 0 });
    const cobros = pagos.filter((p: any) => p.tipo === 'cobro');
    const reembolsos = pagos.filter((p: any) => p.tipo === 'reembolso');

    const porMetodo = new Map<string, any>();
    for (const p of cobros) {
      const key = String(p.metodo_pago || 'efectivo');
      const actual = porMetodo.get(key) || {
        metodo: key,
        etiqueta: (p as any).metodo_etiqueta || key,
        tipo: (p as any).metodo_tipo || 'otro',
        total: 0,
        cantidad: 0,
        confirmado: 0,
        pendiente: 0,
        rechazado: 0,
        reembolsado: 0,
      };
      actual.cantidad += 1;
      actual.total += Number(p.monto_pyg || 0);
      if (p.estado === 'confirmado' || p.estado === 'pagado') actual.confirmado += Number(p.monto_pyg || 0);
      else if (['pendiente', 'pendiente_verificacion', 'parcial'].includes(p.estado)) actual.pendiente += Number(p.monto_pyg || 0);
      else if (p.estado === 'rechazado' || p.estado === 'cancelado') actual.rechazado += Number(p.monto_pyg || 0);
      porMetodo.set(key, actual);
    }
    for (const r of reembolsos) {
      const key = String(r.metodo_pago || 'efectivo');
      const actual = porMetodo.get(key) || {
        metodo: key,
        etiqueta: (r as any).metodo_etiqueta || key,
        tipo: (r as any).metodo_tipo || 'otro',
        total: 0,
        cantidad: 0,
        confirmado: 0,
        pendiente: 0,
        rechazado: 0,
        reembolsado: 0,
      };
      actual.reembolsado += Number(r.monto_pyg || 0);
      porMetodo.set(key, actual);
    }

    const totalConfirmado = cobros
      .filter((p: any) => ['confirmado', 'pagado'].includes(p.estado))
      .reduce((s: number, p: any) => s + Number(p.monto_pyg || 0), 0);
    const totalPendiente = cobros
      .filter((p: any) => ['pendiente', 'pendiente_verificacion', 'parcial'].includes(p.estado))
      .reduce((s: number, p: any) => s + Number(p.monto_pyg || 0), 0);
    const totalReembolsado = reembolsos.reduce((s: number, p: any) => s + Number(p.monto_pyg || 0), 0);

    const porPedido = new Map<number, number>();
    for (const p of cobros) porPedido.set(p.pedido_id, (porPedido.get(p.pedido_id) || 0) + 1);

    const metodos = Array.from(porMetodo.values()).sort((a, b) => b.confirmado - a.confirmado);
    const estados: Record<string, number> = {};
    for (const p of pagos) estados[p.estado] = (estados[p.estado] || 0) + 1;

    return {
      exito: true,
      resumen: {
        total_confirmado: totalConfirmado,
        total_pendiente: totalPendiente,
        total_reembolsado: totalReembolsado,
        total_neto: totalConfirmado - totalReembolsado,
        cantidad_pagos: cobros.length,
        cantidad_reembolsos: reembolsos.length,
        pedidos_mixtos: Array.from(porPedido.values()).filter((n) => n > 1).length,
      },
      metodos,
      estados,
      pagos,
    };
  }

  async resumenMetodosPago(restauranteId: number, desde?: string, hasta?: string) {
    const reporte = await this.reporte(restauranteId, { desde, hasta });
    const plano: Record<string, string> = {};
    let totalGeneral = 0;
    for (const m of reporte.metodos) {
      plano[m.metodo] = String(m.confirmado);
      totalGeneral += m.confirmado;
    }
    return {
      ...plano,
      metodos: reporte.metodos.map((m: any) => ({
        metodo: m.metodo,
        total: String(m.confirmado),
        porcentaje: totalGeneral > 0 ? Math.round((m.confirmado / totalGeneral) * 100) : 0,
      })),
      efectivo: plano.efectivo || '0',
      tarjeta: String((reporte.metodos || [])
        .filter((m: any) => m.tipo === 'tarjeta_credito' || m.tipo === 'tarjeta_debito')
        .reduce((s: number, m: any) => s + m.confirmado, 0)),
      transferencia: plano.transferencia || '0',
      qr: plano.qr || '0',
      total_general: String(totalGeneral),
      detalle: reporte.resumen,
      estados: reporte.estados,
    };
  }
}
