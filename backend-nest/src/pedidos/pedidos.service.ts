import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { countInt } from '../database/agg';
import { JsonValue } from '../database/database.types';
import { RealtimeService } from '../realtime/realtime.service';
import { rangoDiaParaguay } from '../common/fecha';
import { PagosService } from '../pagos/pagos.service';

const TRANSICIONES_VALIDAS: Record<string, string[]> = {
  pendiente: ['cocinando', 'cancelado'],
  cocinando: ['listo', 'cancelado'],
  listo: ['en_camino', 'entregado', 'cancelado'],
  en_camino: ['entregado', 'cancelado'],
  entregado: ['pagado', 'cancelado'],
  pagado: [],
  cancelado: [],
};

const ESTADOS_ACTIVOS = ['pendiente', 'cocinando', 'listo', 'en_camino', 'entregado'];

interface ItemPedido {
  producto_id: number | null;
  producto_nombre: string;
  categoria_nombre: string | null;
  cantidad: number;
  precio: number;
  variante: string | null;
  nota: string;
  gramos?: number; // autoservicio por peso: gramos declarados
  destino?: string; // 'cocina' | 'barra'
}

const PEDIDO_CON_RELACIONES = (qb: any) =>
  qb
    .leftJoin('mesas', 'mesas.id', 'pedidos.mesa_id')
    .leftJoin('usuarios', 'usuarios.id', 'pedidos.mesero_id')
    .select([
      'pedidos.id',
      'pedidos.restaurante_id',
      'pedidos.mesa_id',
      'pedidos.mesero_id',
      'pedidos.estado',
      'pedidos.delivery',
      'pedidos.nombre_cliente',
      'pedidos.telefono_cliente',
      'pedidos.direccion',
      'pedidos.tipo_pedido',
      'pedidos.notas',
      'pedidos.items',
      'pedidos.total',
      'pedidos.metodo_pago',
      'pedidos.sincronizado',
      'pedidos.numero_orden',
      'pedidos.propina',
      'pedidos.comprobante_nro',
      'pedidos.marca_tarjeta',
      'pedidos.marca_qr',
      'pedidos.cuotas',
      'pedidos.ultimos_4',
      'pedidos.detalle_pagos',
      'pedidos.cliente_tipo',
      'pedidos.cliente_ruc',
      'pedidos.cliente_nombre',
      'pedidos.generar_comanda',
      'pedidos.generar_factura',
      'pedidos.tipo_iva',
      'pedidos.estado_pago',
      'pedidos.motivo_cancelacion',
      'pedidos.cancelado_en_estado',
      'pedidos.created_at',
      'pedidos.updated_at',
      'mesas.numero as mesa_numero',
      'usuarios.nombre as mesero_nombre',
    ]);

@Injectable()
export class PedidosService {
  constructor(
    private db: DatabaseService,
    private realtime: RealtimeService,
    private pagos: PagosService,
  ) {}

  async listar(restauranteId: number, filtros?: { estado?: string; delivery?: string; tipo_pedido?: string }) {
    return this.db.run(async (db) => {
      let qb = PEDIDO_CON_RELACIONES(db.selectFrom('pedidos')).where('pedidos.restaurante_id', '=', restauranteId);
      if (filtros?.estado) qb = qb.where('pedidos.estado', '=', filtros.estado);
      if (filtros?.delivery) qb = qb.where('pedidos.delivery', '=', true);
      if (filtros?.tipo_pedido) qb = qb.where('pedidos.tipo_pedido', '=', filtros.tipo_pedido);
      return qb.orderBy('pedidos.created_at', 'desc').execute();
    });
  }

  async crear(restauranteId: number, data: any, usuarioId: number) {
    const items = data.items || [];
    if (!items.length) throw new BadRequestException('El pedido debe tener al menos un item');

    const itemsValidados = await this.validarItems(restauranteId, items, {
      permitirPrecioManual: data.tipo_pedido === 'autoservicio',
    });
    const total = Math.round(itemsValidados.reduce((sum, item) => sum + item.cantidad * item.precio, 0));

    const pedido = await this.db.transaction(async (tx) => {
      const { hoy, manana } = rangoDiaParaguay();

      // Serializa la numeracion por restaurante: sin el lock, dos meseros que
      // crean a la vez leen el mismo maximo y repiten numero_orden.
      await sql`select pg_advisory_xact_lock(hashtext('karuapp_numero_orden')::int, ${restauranteId}::int)`.execute(tx);

      const ultimo = await tx
        .selectFrom('pedidos')
        .select('numero_orden')
        .where('restaurante_id', '=', restauranteId)
        .where('created_at', '>=', hoy)
        .where('created_at', '<', manana)
        .orderBy('numero_orden', 'desc')
        .limit(1)
        .executeTakeFirst();

      let numeroOrden = '001';
      if (ultimo) {
        const last = parseInt(ultimo.numero_orden || '0', 10);
        numeroOrden = String(last + 1).padStart(3, '0');
      }

      const creado = await tx
        .insertInto('pedidos')
        .values({
          restaurante_id: restauranteId,
          mesa_id: data.mesa_id || null,
          mesero_id: data.mesero_id || usuarioId || null,
          items: JSON.stringify(itemsValidados),
          total,
          notas: data.notas || data.nota || null,
          tipo_pedido: data.tipo_pedido || 'mesa',
          delivery: data.delivery || false,
          nombre_cliente: data.nombre_cliente || null,
          telefono_cliente: data.telefono_cliente || null,
          direccion: data.direccion || null,
          numero_orden: numeroOrden,
        })
        .returning(['id', 'numero_orden', 'estado', 'items', 'total', 'delivery', 'tipo_pedido', 'nombre_cliente', 'mesa_id'])
        .executeTakeFirstOrThrow();

      let mesaNumero: number | null = null;
      if (data.mesa_id) {
        await tx
          .updateTable('mesas')
          .set({ estado: 'ocupada', updated_at: new Date() })
          .where('id', '=', data.mesa_id)
          .where('restaurante_id', '=', restauranteId)
          .execute();

        mesaNumero = (
          await tx.selectFrom('mesas').select('numero').where('id', '=', data.mesa_id).executeTakeFirst()
        )?.numero ?? null;
      }

      return { ...creado, mesa_numero: mesaNumero };
    });

    if (data.mesa_id) {
      await this.realtime.emitMesaUpdate(restauranteId, { id: data.mesa_id, estado: 'ocupada' });
    }

    await this.realtime.emitNuevoPedidoCocina(restauranteId, {
      id: pedido.id,
      numero_orden: pedido.numero_orden,
      estado: pedido.estado,
      mesa: pedido.mesa_numero,
      delivery: pedido.delivery,
      tipo_pedido: pedido.tipo_pedido,
      nombre_cliente: pedido.nombre_cliente,
      items: pedido.items,
      total: String(pedido.total),
    });

    return pedido;
  }

  async cambiarEstado(restauranteId: number, id: number, nuevoEstado: string) {
    const updated = await this.db.transaction(async (tx) => {
      const pedido = await tx
        .selectFrom('pedidos')
        .select(['id', 'estado'])
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst();
      if (!pedido) throw new NotFoundException('Pedido no encontrado');

      const transiciones = TRANSICIONES_VALIDAS[pedido.estado] || [];
      if (!transiciones.includes(nuevoEstado)) {
        throw new BadRequestException(`Transición inválida: ${pedido.estado} → ${nuevoEstado}`);
      }

      return tx
        .updateTable('pedidos')
        .set({ estado: nuevoEstado, updated_at: new Date() })
        .where('id', '=', id)
        .returning(['id', 'numero_orden', 'estado'])
        .executeTakeFirstOrThrow();
    });

    await this.realtime.emitPedidoUpdate(restauranteId, {
      id: updated.id,
      numero_orden: updated.numero_orden,
      estado: updated.estado,
    });

    return updated;
  }

  async agregarItems(restauranteId: number, id: number, items: any[]) {
    if (!items.length) throw new BadRequestException('No hay items para agregar');

    const tipoPedido = await this.obtenerTipoPedido(restauranteId, id);
    if (!tipoPedido) throw new NotFoundException('Pedido no encontrado');

    const itemsValidados = await this.validarItems(restauranteId, items, {
      permitirPrecioManual: tipoPedido === 'autoservicio',
    });
    const updated = await this.actualizarItemsYTotal(restauranteId, id, itemsValidados, 'agregar');

    await this.realtime.emitPedidoModificado(restauranteId, {
      id: updated.id,
      numero_orden: updated.numero_orden,
      items: updated.items,
      total: String(updated.total),
    });

    return updated;
  }

  async reemplazarItems(restauranteId: number, id: number, items: any[]) {
    if (!items.length) throw new BadRequestException('El pedido debe tener al menos un item');

    const tipoPedido = await this.obtenerTipoPedido(restauranteId, id);
    if (!tipoPedido) throw new NotFoundException('Pedido no encontrado');

    const itemsValidados = await this.validarItems(restauranteId, items, {
      permitirPrecioManual: tipoPedido === 'autoservicio',
    });
    const updated = await this.actualizarItemsYTotal(restauranteId, id, itemsValidados, 'reemplazar');

    await this.realtime.emitPedidoModificado(restauranteId, {
      id: updated.id,
      numero_orden: updated.numero_orden,
      items: updated.items,
      total: String(updated.total),
    });

    return updated;
  }

  async eliminarItem(restauranteId: number, id: number, idx: number) {
    const itemsActuales = await this.cargarItemsParaEditar(restauranteId, id, 'No se puede modificar un pedido pagado o cancelado');

    if (idx < 0 || idx >= itemsActuales.length) throw new NotFoundException('Item no encontrado');

    const restantes = itemsActuales.filter((_, i) => i !== idx);
    if (!restantes.length) throw new BadRequestException('No se puede eliminar el único item. Cancele el pedido.');

    const updated = await this.actualizarItemsYTotal(restauranteId, id, restantes, 'reemplazar');

    await this.realtime.emitPedidoModificado(restauranteId, {
      id: updated.id,
      numero_orden: updated.numero_orden,
      items: updated.items,
      total: String(updated.total),
    });

    return updated;
  }

  async pagar(restauranteId: number, id: number, data: any, usuarioId: number) {
    const resultado = await this.db.transaction(async (tx) => {
      const pedido = await tx
        .selectFrom('pedidos')
        .select(['id', 'estado', 'total', 'mesa_id', 'numero_orden', 'items'])
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst();
      if (!pedido) throw new NotFoundException('Pedido no encontrado');

      const transiciones = TRANSICIONES_VALIDAS[pedido.estado] || [];
      if (!transiciones.includes('pagado')) {
        throw new BadRequestException(`No se puede pagar un pedido en estado ${pedido.estado}`);
      }

      const session = await tx
        .selectFrom('caja_sesiones')
        .select('id')
        .where('restaurante_id', '=', restauranteId)
        .where('estado', '=', 'abierta')
        .executeTakeFirst();
      if (!session) throw new BadRequestException('No hay una sesión de caja abierta');

      const propina = this.normalizarPropina(data.propina);
      const totalConPropina = pedido.total + propina;
      const cobro = await this.pagos.registrarCobros(
        tx,
        restauranteId,
        id,
        session.id,
        null,
        data,
        totalConPropina,
        usuarioId,
      );
      const pagoCompleto = ['pagado', 'pendiente_verificacion'].includes(cobro.estadoPago);
      const estadoPedido = pagoCompleto ? 'pagado' : pedido.estado;
      const detallePagos = JSON.stringify(
        cobro.pagos.map((p: any) => ({
          metodo: p.metodo_pago,
          moneda: p.moneda,
          monto_pyg: p.monto_pyg,
          vuelto: p.vuelto,
          estado: p.estado, referencia: p.referencia || null,
        })),
      );

      const updated = await tx
        .updateTable('pedidos')
        .set({
          estado: estadoPedido,
          metodo_pago: cobro.metodoPrincipal,
          propina,
          detalle_pagos: detallePagos,
          marca_tarjeta: data.marca_tarjeta || '',
          ultimos_4: data.ultimos_4 || '',
          comprobante_nro: data.comprobante_nro || '',
          marca_qr: data.marca_qr || '',
          cuotas: data.cuotas || 1,
          tipo_iva: data.tipo_iva || 10,
          updated_at: new Date(),
        })
        .where('id', '=', id)
        .returning(['id', 'numero_orden', 'estado', 'metodo_pago', 'propina', 'total', 'estado_pago'])
        .executeTakeFirstOrThrow();

      const movimiento = await tx
        .insertInto('caja_movimientos')
        .values({
          restaurante_id: restauranteId,
          session_id: session.id,
          tipo: 'venta',
          metodo_pago: cobro.metodoPrincipal,
          monto: totalConPropina,
          moneda: 'PYG',
          monto_pyg: totalConPropina,
          pedido_id: id,
          pago_id: cobro.pagos[0]?.id ?? null,
          detalle_pagos: detallePagos,
          propina,
          vuelto: cobro.vueltoTotal,
          usuario_id: usuarioId || null,
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      if (cobro.pagos.length > 0) {
        await tx
          .updateTable('pagos')
          .set({ movimiento_id: movimiento.id })
          .where('id', 'in', cobro.pagos.map((p: any) => p.id))
          .execute();
      }

      let liberadaMesa = false;
      if (pagoCompleto && pedido.mesa_id) {
        const otrosActivos = await tx
          .selectFrom('pedidos')
          .select(() => countInt())
          .where('mesa_id', '=', pedido.mesa_id)
          .where('estado', 'in', ESTADOS_ACTIVOS)
          .where('id', '!=', id)
          .executeTakeFirst();

        if ((otrosActivos?.c ?? 0) === 0) {
          await tx
            .updateTable('mesas')
            .set({ estado: 'disponible', updated_at: new Date() })
            .where('id', '=', pedido.mesa_id)
            .execute();
          liberadaMesa = true;
        }
      }

      if (pagoCompleto) await this.descontarInventario(tx, restauranteId, id, pedido.items);

      return {
        updated: {
          ...updated,
          estado_pago: cobro.estadoPago,
          pagos: cobro.pagos,
          saldo_pendiente: cobro.saldoPendiente,
          vuelto: cobro.vueltoTotal,
        },
        totalConPropina,
        metodoPago: cobro.metodoPrincipal,
        mesaId: pedido.mesa_id,
        liberadaMesa,
      };
    });

    await this.realtime.emitPedidoUpdate(restauranteId, {
      id: resultado.updated.id,
      numero_orden: resultado.updated.numero_orden,
      estado: resultado.updated.estado,
    });

    if (resultado.liberadaMesa) {
      await this.realtime.emitMesaUpdate(restauranteId, { id: resultado.mesaId, estado: 'disponible' });
    }

    await this.realtime.emitCobro(restauranteId, {
      pedido_id: id,
      total: resultado.totalConPropina,
      metodo_pago: resultado.metodoPago,
    });

    return resultado.updated;
  }

  async pedidosPorMesa(restauranteId: number, mesaId: number) {
    const pedidos = await this.db.run(async (db) =>
      PEDIDO_CON_RELACIONES(db.selectFrom('pedidos'))
        .where('pedidos.restaurante_id', '=', restauranteId)
        .where('pedidos.mesa_id', '=', mesaId)
        .where('pedidos.estado', 'not in', ['pagado', 'cancelado'])
        .orderBy('pedidos.created_at', 'asc')
        .execute(),
    );

    const totalMesa = pedidos.reduce((sum, p) => sum + p.total, 0);

    return { pedidos, total_mesa: totalMesa, cantidad: pedidos.length };
  }

  async cobrarMesa(restauranteId: number, mesaId: number, body: any, usuarioId: number) {
    const resultado = await this.db.transaction(async (tx) => {
      const session = await tx
        .selectFrom('caja_sesiones')
        .select('id')
        .where('restaurante_id', '=', restauranteId)
        .where('estado', '=', 'abierta')
        .executeTakeFirst();
      if (!session) return { error: 'No hay una sesión de caja abierta' as const, need_apertura: true };

      const pedidos = await tx
        .selectFrom('pedidos')
        .select(['id', 'estado', 'total', 'numero_orden', 'items'])
        .where('restaurante_id', '=', restauranteId)
        .where('mesa_id', '=', mesaId)
        .where('estado', 'not in', ['pagado', 'cancelado'])
        .orderBy('created_at', 'asc')
        .execute();

      if (!pedidos.length) return { error: 'No hay pedidos en esta mesa' as const };

      const propinas = this.normalizarPropina(body.propina);
      const totalPedidos = pedidos.reduce((s, p) => s + p.total, 0);
      const totalConPropina = totalPedidos + propinas;
      const cobro = await this.pagos.registrarCobros(
        tx,
        restauranteId,
        pedidos[0].id,
        session.id,
        null,
        body,
        totalConPropina,
        usuarioId,
      );
      const pagoCompleto = ['pagado', 'pendiente_verificacion'].includes(cobro.estadoPago);
      const detallePagos = JSON.stringify(
        cobro.pagos.map((p: any) => ({
          metodo: p.metodo_pago,
          moneda: p.moneda,
          monto_pyg: p.monto_pyg,
          vuelto: p.vuelto,
          estado: p.estado, referencia: p.referencia || null,
        })),
      );
      const idsCobrados: number[] = [];
      let primerMovimientoId: number | null = null;

      for (const pedido of pedidos) {
        const propinaPedido = totalPedidos > 0 ? Math.round((propinas * pedido.total) / totalPedidos) : 0;
        const monto = pedido.total + propinaPedido;

        await tx
          .updateTable('pedidos')
          .set({
            estado: pagoCompleto ? 'pagado' : pedido.estado,
            estado_pago: cobro.estadoPago,
            metodo_pago: cobro.metodoPrincipal,
            propina: propinaPedido,
            detalle_pagos: detallePagos,
            cliente_tipo: body.cliente_tipo || 'consumidor',
            cliente_ruc: body.cliente_ruc || '44444444-7',
            cliente_nombre: body.cliente_nombre || 'Consumidor Final',
            tipo_iva: body.tipo_iva || 10,
            updated_at: new Date(),
          })
          .where('id', '=', pedido.id)
          .execute();

        const movimiento = await tx
          .insertInto('caja_movimientos')
          .values({
            restaurante_id: restauranteId,
            session_id: session.id,
            tipo: 'venta',
            metodo_pago: cobro.metodoPrincipal,
            monto,
            moneda: 'PYG',
            monto_pyg: monto,
            pedido_id: pedido.id,
            pago_id: primerMovimientoId === null ? cobro.pagos[0]?.id ?? null : null,
            detalle_pagos: detallePagos,
            propina: propinaPedido,
            vuelto: primerMovimientoId === null ? cobro.vueltoTotal : 0,
            usuario_id: usuarioId,
          })
          .returning('id')
          .executeTakeFirstOrThrow();

        if (primerMovimientoId === null) primerMovimientoId = movimiento.id;

        if (pagoCompleto) await this.descontarInventario(tx, restauranteId, pedido.id, pedido.items);

        idsCobrados.push(pedido.id);
      }

      if (cobro.pagos.length > 0 && primerMovimientoId !== null) {
        await tx
          .updateTable('pagos')
          .set({ movimiento_id: primerMovimientoId })
          .where('id', 'in', cobro.pagos.map((p: any) => p.id))
          .execute();
      }

      const restantes = await tx
        .selectFrom('pedidos')
        .select(() => countInt())
        .where('mesa_id', '=', mesaId)
        .where('estado', 'not in', ['pagado', 'cancelado'])
        .executeTakeFirst();

      const liberada = pagoCompleto && (restantes?.c ?? 0) === 0;
      if (liberada) {
        await tx.updateTable('mesas').set({ estado: 'disponible', updated_at: new Date() }).where('id', '=', mesaId).execute();
      }

      return {
        cobrados: idsCobrados,
        totalPedidos,
        totalConPropina,
        metodoPago: cobro.metodoPrincipal,
        estadoPago: cobro.estadoPago,
        saldoPendiente: cobro.saldoPendiente,
        vuelto: cobro.vueltoTotal,
        montoRecibido: cobro.totalRecibido,
        detallePagos,
        liberado: liberada,
        pedidos,
        numeroFactura: pedidos[0]?.numero_orden ?? null,
      };
    });

    if ('error' in resultado) {
      return { success: false as const, error: resultado.error, need_apertura: 'need_apertura' in resultado ? true : undefined };
    }

    await this.realtime.emitCobro(restauranteId, {
      mesa_id: mesaId,
      total: resultado.totalConPropina,
      metodo_pago: resultado.metodoPago,
    });

    return {
      success: true as const,
      cobrados: resultado.cobrados,
      total_cobrado: String(resultado.totalPedidos),
      total_con_propina: String(resultado.totalConPropina),
      vuelto: resultado.vuelto,
      monto_recibido: resultado.montoRecibido,
      estado_pago: resultado.estadoPago,
      saldo_pendiente: resultado.saldoPendiente,
      numero_factura: resultado.numeroFactura,
      factura: null,
      detalle_pagos: JSON.parse(resultado.detallePagos),
      pedidos: resultado.pedidos,
    };
  }

  /**
   * Cobra un ticket de autoservicio desde Caja. A diferencia de `pagar`, no
   * exige que el ticket haya pasado por cocina: el cliente se sirve y paga,
   * y el estado de preparacion es independiente. Registra la venta en la caja
   * abierta y descuenta inventario igual que el cobro de una mesa.
   */
  async cobrarAutoservicio(restauranteId: number, id: number, body: any, usuarioId: number) {
    const resultado = await this.db.transaction(async (tx) => {
      const session = await tx
        .selectFrom('caja_sesiones')
        .select('id')
        .where('restaurante_id', '=', restauranteId)
        .where('estado', '=', 'abierta')
        .executeTakeFirst();
      if (!session) return { error: 'No hay una sesión de caja abierta' as const, need_apertura: true };

      const pedido = await tx
        .selectFrom('pedidos')
        .select(['id', 'estado', 'total', 'tipo_pedido', 'numero_orden', 'items'])
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst();
      if (!pedido) return { error: 'Pedido no encontrado' as const };
      if (pedido.tipo_pedido !== 'autoservicio') return { error: 'Este pedido no es de autoservicio' as const };
      if (pedido.estado === 'pagado') return { error: 'Este ticket ya fue cobrado' as const };
      if (pedido.estado === 'cancelado') return { error: 'No se puede cobrar un ticket cancelado' as const };

      const propina = this.normalizarPropina(body.propina);
      const totalConPropina = pedido.total + propina;
      const cobro = await this.pagos.registrarCobros(
        tx,
        restauranteId,
        id,
        session.id,
        null,
        body,
        totalConPropina,
        usuarioId,
      );
      const pagoCompleto = ['pagado', 'pendiente_verificacion'].includes(cobro.estadoPago);
      const estadoPedido = pagoCompleto ? 'pagado' : pedido.estado;
      const detallePagos = JSON.stringify(
        cobro.pagos.map((p: any) => ({
          metodo: p.metodo_pago,
          moneda: p.moneda,
          monto_pyg: p.monto_pyg,
          vuelto: p.vuelto,
          estado: p.estado, referencia: p.referencia || null,
        })),
      );

      await tx
        .updateTable('pedidos')
        .set({
          estado: estadoPedido,
          estado_pago: cobro.estadoPago,
          metodo_pago: cobro.metodoPrincipal,
          propina,
          detalle_pagos: detallePagos,
          cliente_tipo: body.cliente_tipo || 'consumidor',
          cliente_ruc: body.cliente_ruc || '44444444-7',
          cliente_nombre: body.cliente_nombre || 'Consumidor Final',
          tipo_iva: body.tipo_iva || 10,
          updated_at: new Date(),
        })
        .where('id', '=', id)
        .execute();

      const movimiento = await tx
        .insertInto('caja_movimientos')
        .values({
          restaurante_id: restauranteId,
          session_id: session.id,
          tipo: 'venta',
          metodo_pago: cobro.metodoPrincipal,
          monto: totalConPropina,
          moneda: 'PYG',
          monto_pyg: totalConPropina,
          pedido_id: id,
          pago_id: cobro.pagos[0]?.id ?? null,
          detalle_pagos: detallePagos,
          propina,
          vuelto: cobro.vueltoTotal,
          usuario_id: usuarioId || null,
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      if (cobro.pagos.length > 0) {
        await tx
          .updateTable('pagos')
          .set({ movimiento_id: movimiento.id })
          .where('id', 'in', cobro.pagos.map((p: any) => p.id))
          .execute();
      }

      if (pagoCompleto) await this.descontarInventario(tx, restauranteId, id, pedido.items);

      return {
        pedido,
        estadoPedido,
        totalConPropina,
        metodoPago: cobro.metodoPrincipal,
        estadoPago: cobro.estadoPago,
        saldoPendiente: cobro.saldoPendiente,
        vuelto: cobro.vueltoTotal,
        montoRecibido: cobro.totalRecibido,
        detallePagos,
      };
    });

    if ('error' in resultado) {
      return { success: false as const, error: resultado.error, need_apertura: 'need_apertura' in resultado ? true : undefined };
    }

    await this.realtime.emitPedidoUpdate(restauranteId, {
      id,
      numero_orden: resultado.pedido.numero_orden,
      estado: resultado.estadoPedido,
    });

    await this.realtime.emitCobro(restauranteId, {
      pedido_id: id,
      total: resultado.totalConPropina,
      metodo_pago: resultado.metodoPago,
    });

    return {
      success: true as const,
      cobrados: [id],
      total_cobrado: String(resultado.pedido.total),
      total_con_propina: String(resultado.totalConPropina),
      vuelto: resultado.vuelto,
      monto_recibido: resultado.montoRecibido,
      estado_pago: resultado.estadoPago,
      saldo_pendiente: resultado.saldoPendiente,
      numero_factura: resultado.pedido.numero_orden,
      factura: null,
      detalle_pagos: JSON.parse(resultado.detallePagos),
      pedidos: [resultado.pedido],
    };
  }

  async dashboardDelivery(restauranteId: number) {
    return this.db.run(async (db) => {
      const { hoy, manana } = rangoDiaParaguay();

      const base = db
        .selectFrom('pedidos')
        .where('restaurante_id', '=', restauranteId)
        .where('delivery', '=', true)
        .where('created_at', '>=', hoy)
        .where('created_at', '<', manana);

      const conteos = await base
        .select([
          'estado',
          countInt(),
          (eb) =>
            sql<string>`coalesce(sum(case when pedidos.estado in ('pagado', 'entregado') then pedidos.total else 0 end), 0)`.as(
              'total_hoy',
            ),
        ])
        .groupBy('estado')
        .execute();

      const ultimos = await db
        .selectFrom('pedidos')
        .select(['id', 'numero_orden', 'estado', 'nombre_cliente', 'items', 'total', 'created_at'])
        .where('restaurante_id', '=', restauranteId)
        .where('delivery', '=', true)
        .orderBy('created_at', 'desc')
        .limit(15)
        .execute();

      const porEstado = (estado: string) => conteos.find((c) => c.estado === estado)?.c ?? 0;
      const totalHoy = conteos.reduce((s, c) => s + Number(c.total_hoy ?? 0), 0);

      return {
        success: true,
        data: {
          pendientes: porEstado('pendiente'),
          cocinando: porEstado('cocinando'),
          listos: porEstado('listo'),
          en_camino: porEstado('en_camino'),
          entregados: porEstado('entregado'),
          cancelados: porEstado('cancelado'),
          total_hoy: String(totalHoy),
          pedidos: ultimos.map((p) => ({
            id: p.id,
            numero_orden: p.numero_orden,
            estado: p.estado,
            nombre_cliente: p.nombre_cliente,
            items: p.items,
            total: String(p.total),
            created_at: p.created_at,
          })),
        },
      };
    });
  }

  async historialCaja(restauranteId: number) {
    return this.db.run(async (db) => {
      const { hoy, manana } = rangoDiaParaguay();

      const filas = await db
        .selectFrom('pedidos')
        .select(['metodo_pago', (eb) => eb.fn.sum('total').as('total'), (eb) => eb.fn.sum('propina').as('propinas')])
        .where('restaurante_id', '=', restauranteId)
        .where('estado', 'in', ['pagado', 'entregado'])
        .where('created_at', '>=', hoy)
        .where('created_at', '<', manana)
        .groupBy('metodo_pago')
        .execute();

      const resumen: Record<string, string> = {};
      let totalPropinas = 0;
      let totalGeneral = 0;

      for (const f of filas) {
        const mp = f.metodo_pago || 'efectivo';
        const monto = Number(f.total ?? 0);
        resumen[mp] = String((resumen[mp] ? Number(resumen[mp]) : 0) + monto);
        totalPropinas += Number(f.propinas ?? 0);
        totalGeneral += monto;
      }

      resumen['propinas'] = String(totalPropinas);
      resumen['total'] = String(totalGeneral);

      return { success: true, resumen };
    });
  }

  async pedidosPagados(
    restauranteId: number,
    filtros: {
      fecha_desde?: string;
      fecha_hasta?: string;
      cliente_nombre?: string;
      cliente_ruc?: string;
      numero_orden?: string;
      numero_factura?: string;
      limit?: string;
      offset?: string;
    },
  ) {
    const escapeLike = (v: string) => `%${v.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

    return this.db.run(async (db) => {
      // Todas las columnas se califican con `pedidos.`: el listado trae JOINs a
      // mesas y usuarios y cualquiera de ellas quedaria ambigua.
      const aplicar = (qb: any) => {
        let q = qb.where('pedidos.restaurante_id', '=', restauranteId).where('pedidos.estado', '=', 'pagado');
        if (filtros.fecha_desde) q = q.where('pedidos.created_at', '>=', new Date(filtros.fecha_desde!));
        if (filtros.fecha_hasta) q = q.where('pedidos.created_at', '<=', new Date(`${filtros.fecha_hasta}T23:59:59`));
        if (filtros.cliente_nombre) q = q.where('pedidos.cliente_nombre', 'ilike', escapeLike(filtros.cliente_nombre));
        if (filtros.cliente_ruc) q = q.where('pedidos.cliente_ruc', 'ilike', escapeLike(filtros.cliente_ruc));
        if (filtros.numero_orden) q = q.where('pedidos.numero_orden', 'ilike', escapeLike(filtros.numero_orden));
        if (filtros.numero_factura) q = q.where('pedidos.comprobante_nro', 'ilike', escapeLike(filtros.numero_factura));
        return q;
      };

      const total = await aplicar(db.selectFrom('pedidos').select(() => countInt()))
        .executeTakeFirst();

      const pedidos = await aplicar(
        PEDIDO_CON_RELACIONES(db.selectFrom('pedidos')).select([
          'pedidos.id',
          'pedidos.numero_orden',
          'pedidos.estado',
          'pedidos.items',
          'pedidos.total',
          'pedidos.metodo_pago',
          'pedidos.propina',
          'pedidos.cliente_nombre',
          'pedidos.created_at',
          'mesas.numero as mesa_numero',
          'usuarios.nombre as mesero_nombre',
        ]),
      )
        .orderBy('pedidos.created_at', 'desc')
        .limit(+(filtros.limit || 20))
        .offset(+(filtros.offset || 0))
        .execute();

      return {
        success: true,
        pedidos: pedidos.map((p) => ({
          id: p.id,
          numero_orden: p.numero_orden,
          mesa_numero: p.mesa_numero,
          mesero_nombre: p.mesero_nombre,
          estado: p.estado, referencia: p.referencia || null,
          items: p.items,
          total: String(p.total),
          metodo_pago: p.metodo_pago,
          propina: String(p.propina),
          cliente_nombre: p.cliente_nombre,
          created_at: p.created_at,
        })),
        total: total?.c ?? 0,
      };
    });
  }

  private async cargarItemsParaEditar(restauranteId: number, id: number, mensajeEstado: string) {
    const pedido = await this.db.run(async (db) =>
      db
        .selectFrom('pedidos')
        .select(['estado', 'items'])
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst(),
    );
    if (!pedido) throw new NotFoundException('Pedido no encontrado');
    if (pedido.estado === 'pagado' || pedido.estado === 'cancelado') throw new BadRequestException(mensajeEstado);

    return ((pedido.items as unknown as ItemPedido[]) || []) as ItemPedido[];
  }

  private async actualizarItemsYTotal(
    restauranteId: number,
    id: number,
    itemsValidados: ItemPedido[],
    modo: 'agregar' | 'reemplazar',
  ) {
    return this.db.transaction(async (tx) => {
      const pedido = await tx
        .selectFrom('pedidos')
        .select(['estado', 'items'])
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst();
      if (!pedido) throw new NotFoundException('Pedido no encontrado');
      if (pedido.estado === 'pagado' || pedido.estado === 'cancelado') {
        throw new BadRequestException('No se puede modificar un pedido pagado o cancelado');
      }

      const itemsActuales = ((pedido.items as unknown as ItemPedido[]) || []) as ItemPedido[];
      const itemsFinales = modo === 'agregar' ? [...itemsActuales, ...itemsValidados] : itemsValidados;
      const total = Math.round(itemsFinales.reduce((sum, item) => sum + item.cantidad * item.precio, 0));

      return tx
        .updateTable('pedidos')
        .set({ items: JSON.stringify(itemsFinales), total, updated_at: new Date() })
        .where('id', '=', id)
        .returning(['id', 'numero_orden', 'estado', 'items', 'total'])
        .executeTakeFirstOrThrow();
    });
  }

  private async obtenerTipoPedido(restauranteId: number, id: number): Promise<string | null> {
    const pedido = await this.db.run(async (db) =>
      db
        .selectFrom('pedidos')
        .select('tipo_pedido')
        .where('id', '=', id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst(),
    );
    return pedido?.tipo_pedido ?? null;
  }

  private async validarItems(
    restauranteId: number,
    items: any[],
    opciones: { permitirPrecioManual?: boolean } = {},
  ) {
    const itemsValidados: ItemPedido[] = [];
    for (const item of items) {
      // Autoservicio vende el menu por peso sin un producto de catalogo: se
      // acepta una linea libre con nombre y precio manual (el ticket la respalda).
      if (!item.producto_id) {
        if (!opciones.permitirPrecioManual || item.precio_manual !== true) {
          throw new BadRequestException('Cada item debe tener producto_id');
        }

        const cantidad = Number(item.cantidad);
        if (!Number.isFinite(cantidad) || cantidad <= 0) {
          throw new BadRequestException('La cantidad del menu debe ser mayor a 0');
        }

        const precioManual = Number(item.precio);
        if (!Number.isFinite(precioManual) || precioManual < 0) {
          throw new BadRequestException('El precio del menu no es valido');
        }

        const gramosManual = Number(item.gramos);
        itemsValidados.push({
          producto_id: null,
          producto_nombre: item.producto_nombre || 'Autoservicio',
          categoria_nombre: item.categoria_nombre || 'Autoservicio',
          cantidad: Math.round(cantidad * 1000) / 1000,
          precio: Math.round(precioManual * 100) / 100,
          variante: item.variante || null,
          nota: item.nota || '',
          gramos: Number.isFinite(gramosManual) && gramosManual > 0 ? Math.round(gramosManual) : undefined,
          destino: 'cocina',
        });
        continue;
      }

      const producto = await this.db.run(async (db) =>
        db
          .selectFrom('productos')
          .leftJoin('categorias', 'categorias.id', 'productos.categoria_id')
          .select(['productos.id', 'productos.nombre', 'productos.precio', 'productos.disponible', 'productos.destino', 'categorias.nombre as categoria_nombre'])
          .where('productos.id', '=', item.producto_id)
          .where('productos.restaurante_id', '=', restauranteId)
          .executeTakeFirst(),
      );
      if (!producto) throw new NotFoundException(`Producto ${item.producto_id} no encontrado`);
      if (!producto.disponible) throw new BadRequestException(`El producto ${producto.nombre} no estǭ disponible`);

      const cantidad = Number(item.cantidad);
      if (!Number.isFinite(cantidad) || cantidad <= 0) {
        throw new BadRequestException(`La cantidad del producto ${producto.nombre} debe ser mayor a 0`);
      }
      const cantidadRedondeada = Math.round(cantidad * 1000) / 1000;

      // El precio sale del catalogo, salvo en autoservicio donde se cobra por kg
      // y quien opera puede fijarlo manualmente (el ticket lo respalda).
      let precio = producto.precio;
      if (opciones.permitirPrecioManual && item.precio_manual === true) {
        const precioManual = Number(item.precio);
        if (!Number.isFinite(precioManual) || precioManual < 0) {
          throw new BadRequestException(`El precio manual del producto ${producto.nombre} no es vǭlido`);
        }
        precio = Math.round(precioManual * 100) / 100;
      }

      const destinoItem = item.destino === 'barra' || item.destino === 'cocina'
        ? item.destino
        : ((producto as any).destino === 'barra' ? 'barra' : 'cocina');
      itemsValidados.push({
        producto_id: producto.id,
        producto_nombre: (producto as any).nombre || '',
        categoria_nombre: (producto.categoria_nombre as string | null) ?? null,
        cantidad: cantidadRedondeada,
        precio,
        variante: item.variante || null,
        nota: item.nota || '',
        destino: destinoItem,
      });
    }
    return itemsValidados;
  }

  /** La propina la decide quien cobra, pero nunca puede ser negativa. */
  private normalizarPropina(valor: unknown): number {
    const n = Math.round(Number(valor));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  /**
   * Descuenta del inventario los productos del pedido cobrado. Solo toca los
   * productos que tienen fila en `inventario`: el resto se vende sin control de
   * stock. Corre dentro de la misma transaccion del cobro.
   */
  private async descontarInventario(tx: any, restauranteId: number, pedidoId: number, itemsRaw: unknown): Promise<void> {
    const items = (Array.isArray(itemsRaw) ? itemsRaw : []) as ItemPedido[];
    for (const item of items) {
      if (!item?.producto_id || !item.cantidad) continue;

      const inv = await tx
        .selectFrom('inventario')
        .select(['id', 'stock_actual'])
        .where('producto_id', '=', item.producto_id)
        .where('restaurante_id', '=', restauranteId)
        .executeTakeFirst();
      if (!inv) continue;

      await tx
        .updateTable('inventario')
        .set({ stock_actual: inv.stock_actual - item.cantidad, fecha_actualizacion: new Date() })
        .where('id', '=', inv.id)
        .execute();

      await tx
        .insertInto('movimientos_inventario')
        .values({
          restaurante_id: restauranteId,
          inventario_id: inv.id,
          tipo: 'venta',
          cantidad: -item.cantidad,
          motivo: `Pedido #${pedidoId}`,
        })
        .execute();
    }
  }
}
