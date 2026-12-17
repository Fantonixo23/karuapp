import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { MesasService } from '../mesas/mesas.service';
import { RealtimeService } from '../realtime/realtime.service';

const ESTADOS_ACTIVOS = ['pendiente', 'confirmada'];

@Injectable()
export class ReservasService {
  constructor(
    private db: DatabaseService,
    private mesasService: MesasService,
    private realtime: RealtimeService,
  ) {}

  private hoy(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private normalizarHora(hora: string): string {
    const m = String(hora || '').match(/^(\d{1,2}):(\d{2})/);
    if (!m) throw new BadRequestException('Hora inválida');
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) throw new BadRequestException('Hora inválida');
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  private horaAMinutos(hora: string): number {
    const [h, m] = this.normalizarHora(hora).split(':').map(Number);
    return h * 60 + m;
  }

  private validarEstado(estado: string) {
    const ok = ['pendiente', 'confirmada', 'sentada', 'cancelada', 'no_presento'];
    if (!ok.includes(estado)) throw new BadRequestException('Estado de reserva inválido');
    return estado;
  }

  async listar(restauranteId: number, fecha?: string, estado?: string) {
    const dia = fecha || this.hoy();
    return this.db.run(async (db) => {
      let q = db
        .selectFrom('reservas')
        .leftJoin('mesas', 'mesas.id', 'reservas.mesa_id')
        .select([
          'reservas.id', 'reservas.restaurante_id', 'reservas.mesa_id', 'reservas.nombre_cliente',
          'reservas.telefono', 'reservas.cantidad_personas', 'reservas.fecha', 'reservas.hora',
          'reservas.notas', 'reservas.estado', 'reservas.created_at', 'reservas.updated_at',
          'mesas.numero as mesa_numero', 'mesas.nombre as mesa_nombre', 'mesas.capacidad as mesa_capacidad',
        ])
        .where('reservas.restaurante_id', '=', restauranteId)
        .where('reservas.fecha', '=', dia as any)
        .orderBy('reservas.hora', 'asc')
        .orderBy('reservas.created_at', 'asc');
      if (estado) q = q.where('reservas.estado', '=', estado);
      return q.execute();
    });
  }

  async resumenDia(restauranteId: number, fecha?: string) {
    const dia = fecha || this.hoy();
    const rows = await this.db.run(async (db) =>
      db.selectFrom('reservas').select(['id', 'estado']).where('restaurante_id', '=', restauranteId).where('fecha', '=', dia as any).execute(),
    );
    return {
      success: true,
      fecha: dia,
      total: rows.length,
      pendientes: rows.filter((r: any) => r.estado === 'pendiente').length,
      confirmadas: rows.filter((r: any) => r.estado === 'confirmada').length,
      sentadas: rows.filter((r: any) => r.estado === 'sentada').length,
    };
  }

  private async obtenerMesa(restauranteId: number, mesaId: number) {
    const mesa = await this.db.run(async (db) =>
      db.selectFrom('mesas').select(['id', 'numero', 'capacidad', 'estado']).where('id', '=', mesaId).where('restaurante_id', '=', restauranteId).executeTakeFirst(),
    );
    if (!mesa) throw new NotFoundException('Mesa no encontrada');
    return mesa;
  }

  private async verificarConflicto(restauranteId: number, mesaId: number, fecha: string, hora: string, excluirId?: number) {
    const reservas = await this.db.run(async (db) => {
      let q = db.selectFrom('reservas').select(['id', 'hora', 'estado'])
        .where('restaurante_id', '=', restauranteId)
        .where('mesa_id', '=', mesaId)
        .where('fecha', '=', fecha as any)
        .where('estado', 'in', ESTADOS_ACTIVOS);
      if (excluirId) q = q.where('id', '!=', excluirId);
      return q.execute();
    });
    const nueva = this.horaAMinutos(hora);
    const conflicto = (reservas as any[]).find((r) => Math.abs(this.horaAMinutos(r.hora) - nueva) < 120);
    if (conflicto) throw new BadRequestException(`La mesa ya tiene una reserva a las ${conflicto.hora} en ese horario`);
  }

  async crear(restauranteId: number, data: any) {
    const nombre = String(data.nombre_cliente || '').trim();
    if (!nombre) throw new BadRequestException('El nombre del cliente es obligatorio');
    const fecha = String(data.fecha || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new BadRequestException('Fecha inválida');
    const hora = this.normalizarHora(data.hora);
    const cantidad = Number(data.cantidad_personas || 0);
    if (!Number.isInteger(cantidad) || cantidad <= 0) throw new BadRequestException('Cantidad de personas inválida');
    const estado = data.estado ? this.validarEstado(String(data.estado)) : 'pendiente';
    if (!['pendiente', 'confirmada'].includes(estado)) throw new BadRequestException('La reserva nueva debe iniciar como pendiente o confirmada');

    let mesaId: number | null = null;
    if (data.mesa_id !== undefined && data.mesa_id !== null && data.mesa_id !== '') {
      mesaId = Number(data.mesa_id);
      const mesa = await this.obtenerMesa(restauranteId, mesaId);
      if (cantidad > Number(mesa.capacidad)) throw new BadRequestException(`La mesa ${mesa.numero} tiene capacidad para ${mesa.capacidad} personas`);
      await this.verificarConflicto(restauranteId, mesaId, fecha, hora);
    }

    return this.db.run(async (db) =>
      db.insertInto('reservas').values({
        restaurante_id: restauranteId, mesa_id: mesaId, nombre_cliente: nombre,
        telefono: data.telefono ? String(data.telefono).trim() : null,
        cantidad_personas: cantidad, fecha: fecha as any, hora,
        notas: data.notas ? String(data.notas).trim() : null, estado, updated_at: new Date(),
      }).returningAll().executeTakeFirstOrThrow(),
    );
  }

  async actualizar(restauranteId: number, id: number, data: any) {
    const actual = await this.db.run(async (db) =>
      db.selectFrom('reservas').selectAll().where('id', '=', id).where('restaurante_id', '=', restauranteId).executeTakeFirst(),
    );
    if (!actual) throw new NotFoundException('Reserva no encontrada');

    const nombre = data.nombre_cliente !== undefined ? String(data.nombre_cliente).trim() : (actual as any).nombre_cliente;
    if (!nombre) throw new BadRequestException('El nombre del cliente es obligatorio');
    const fecha = data.fecha !== undefined ? String(data.fecha).slice(0, 10) : String((actual as any).fecha).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new BadRequestException('Fecha inválida');
    const hora = data.hora !== undefined ? this.normalizarHora(data.hora) : (actual as any).hora;
    const cantidad = data.cantidad_personas !== undefined ? Number(data.cantidad_personas) : Number((actual as any).cantidad_personas);
    if (!Number.isInteger(cantidad) || cantidad <= 0) throw new BadRequestException('Cantidad de personas inválida');

    let mesaId: number | null = (actual as any).mesa_id ?? null;
    if (data.mesa_id !== undefined) mesaId = data.mesa_id === null || data.mesa_id === '' ? null : Number(data.mesa_id);
    if (mesaId) {
      const mesa = await this.obtenerMesa(restauranteId, mesaId);
      if (cantidad > Number(mesa.capacidad)) throw new BadRequestException(`La mesa ${mesa.numero} tiene capacidad para ${mesa.capacidad} personas`);
      await this.verificarConflicto(restauranteId, mesaId, fecha, hora, id);
    }

    return this.db.run(async (db) =>
      db.updateTable('reservas').set({
        nombre_cliente: nombre,
        telefono: data.telefono !== undefined ? (data.telefono ? String(data.telefono).trim() : null) : (actual as any).telefono,
        cantidad_personas: cantidad, fecha: fecha as any, hora, mesa_id: mesaId,
        notas: data.notas !== undefined ? (data.notas ? String(data.notas).trim() : null) : (actual as any).notas,
        estado: data.estado !== undefined ? this.validarEstado(String(data.estado)) : (actual as any).estado,
        updated_at: new Date(),
      }).where('id', '=', id).where('restaurante_id', '=', restauranteId).returningAll().executeTakeFirstOrThrow(),
    );
  }

  async cambiarEstado(restauranteId: number, id: number, estado: string) {
    const nuevo = this.validarEstado(String(estado));
    const actual = await this.db.run(async (db) =>
      db.selectFrom('reservas').selectAll().where('id', '=', id).where('restaurante_id', '=', restauranteId).executeTakeFirst(),
    );
    if (!actual) throw new NotFoundException('Reserva no encontrada');

    if (nuevo === 'sentada') {
      const mesaId = (actual as any).mesa_id;
      if (!mesaId) throw new BadRequestException('Asigná una mesa antes de marcar como sentada');
      // Reutiliza flujo existente de Mesas: marca ocupada y emite realtime
      const mesa = await this.mesasService.cambiarEstado(restauranteId, mesaId, 'ocupada', (actual as any).cantidad_personas);
      await this.realtime.emitMesaUpdate(restauranteId, { id: (mesa as any).id, numero: (mesa as any).numero, estado: (mesa as any).estado });
    }

    return this.db.run(async (db) =>
      db.updateTable('reservas').set({ estado: nuevo, updated_at: new Date() })
        .where('id', '=', id).where('restaurante_id', '=', restauranteId).returningAll().executeTakeFirstOrThrow(),
    );
  }
}
