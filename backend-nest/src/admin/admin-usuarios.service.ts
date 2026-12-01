import { Injectable, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Actualizar } from '../database/database.types';
import { DatabaseService } from '../database/database.service';

const ROLES_VALIDOS = ['superadmin', 'administrador', 'cajero', 'cocina', 'mesero'];
const CAMPOS_PUBLICOS = [
  'id',
  'restaurante_id',
  'nombre',
  'email',
  'rol',
  'telefono',
  'activo',
  'verificado',
  'ultimo_acceso',
  'created_at',
] as const;

type CrearUsuarioInput = {
  nombre?: string;
  email?: string;
  password?: string;
  rol?: string;
  restaurante_id?: number | null;
  telefono?: string | null;
  pin?: string | null;
  activo?: boolean;
};

type EditarUsuarioInput = {
  nombre?: string;
  email?: string;
  password?: string;
  rol?: string;
  restaurante_id?: number | null;
  telefono?: string | null;
  pin?: string | null;
  activo?: boolean;
};

@Injectable()
export class AdminUsuariosService {
  constructor(private db: DatabaseService) {}

  private normalizarEmail(email: string | null | undefined): string {
    const valor = (email ?? '').trim().toLowerCase();
    if (!valor) throw new BadRequestException('El email es requerido');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) {
      throw new BadRequestException('El email no es válido');
    }
    return valor;
  }

  private validarPassword(password: string | null | undefined): string {
    if (!password || password.length < 8) {
      throw new BadRequestException('La contraseña debe tener al menos 8 caracteres');
    }
    return password;
  }

  private validarRol(rol: string | null | undefined): string {
    if (!rol || !ROLES_VALIDOS.includes(rol)) {
      throw new BadRequestException(`Rol inválido. Permitidos: ${ROLES_VALIDOS.join(', ')}`);
    }
    return rol;
  }

  private async validarTenant(db: any, rol: string, restauranteId: number | null): Promise<void> {
    if (rol === 'superadmin') {
      if (restauranteId !== null) {
        throw new BadRequestException('Un superadmin no puede pertenecer a un restaurante');
      }
      return;
    }
    if (restauranteId === null || restauranteId === undefined) {
      throw new BadRequestException('El restaurante es obligatorio para este rol');
    }
    const restaurante = await db
      .selectFrom('restaurantes')
      .select('id')
      .where('id', '=', restauranteId)
      .executeTakeFirst();
    if (!restaurante) throw new BadRequestException('El restaurante no existe');
  }

  private async assertEmailLibre(db: any, email: string, excluirId?: number): Promise<void> {
    let query = db.selectFrom('usuarios').select('id').where('email', '=', email);
    if (excluirId !== undefined) query = query.where('id', '!=', excluirId);
    const existente = await query.executeTakeFirst();
    if (existente) throw new ConflictException('El email ya está registrado');
  }

  private async assertPinLibre(db: any, restauranteId: number, pin: string, excluirId?: number): Promise<void> {
    const candidatos = await db
      .selectFrom('usuarios')
      .select(['id', 'pin'])
      .where('restaurante_id', '=', restauranteId)
      .where('pin', 'is not', null)
      .execute();

    for (const c of candidatos) {
      if (excluirId !== undefined && c.id === excluirId) continue;
      if (c.pin && (await bcrypt.compare(pin, c.pin))) {
        throw new ConflictException('El PIN ya está en uso por otro usuario');
      }
    }
  }

  private async hashearPin(db: any, restauranteId: number, pin: string, excluirId?: number): Promise<string> {
    await this.assertPinLibre(db, restauranteId, pin, excluirId);
    return bcrypt.hash(pin, 10);
  }

  async crear(input: CrearUsuarioInput, creadoPorId: number) {
    const nombre = (input?.nombre ?? '').trim();
    if (!nombre) throw new BadRequestException('El nombre es requerido');

    const email = this.normalizarEmail(input?.email);
    const password = this.validarPassword(input?.password);
    const rol = this.validarRol(input?.rol);
    const restauranteId = input?.restaurante_id ?? null;
    const telefono = input?.telefono?.trim() || null;
    const pin = input?.pin?.trim() || null;
    const activo = input?.activo ?? true;

    if (pin && rol === 'superadmin') {
      throw new BadRequestException('Un superadmin no usa PIN de acceso');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    return this.db.run(async (db) => {
      await this.validarTenant(db, rol, restauranteId);
      await this.assertEmailLibre(db, email);
      const pinHash = pin && restauranteId !== null ? await this.hashearPin(db, restauranteId, pin) : null;

      try {
        return await db
          .insertInto('usuarios')
          .values({
            nombre,
            email,
            password_hash: passwordHash,
            rol,
            restaurante_id: restauranteId,
            telefono,
            pin: pinHash,
            activo,
            verificado: true,
            creado_por_id: creadoPorId ?? null,
          })
          .returning(CAMPOS_PUBLICOS)
          .executeTakeFirstOrThrow();
      } catch (e: any) {
        if (e?.code === '23505') throw new ConflictException('El email ya está registrado');
        throw e;
      }
    });
  }

  async editar(id: number, input: EditarUsuarioInput, actorId: number) {
    return this.db.run(async (db) => {
      const actual = await db
        .selectFrom('usuarios')
        .select(['id', 'email', 'rol', 'restaurante_id', 'activo'])
        .where('id', '=', id)
        .executeTakeFirst();
      if (!actual) throw new NotFoundException('Usuario no encontrado');

      const data: Actualizar<'usuarios'> = { updated_at: new Date() };

      if (input.nombre !== undefined) {
        const nombre = (input.nombre ?? '').trim();
        if (!nombre) throw new BadRequestException('El nombre no puede estar vacío');
        data.nombre = nombre;
      }

      if (input.email !== undefined) {
        const email = this.normalizarEmail(input.email);
        if (email !== actual.email) await this.assertEmailLibre(db, email, id);
        data.email = email;
      }

      if (input.rol !== undefined) data.rol = this.validarRol(input.rol);
      if (input.telefono !== undefined) data.telefono = input.telefono?.trim() || null;
      if (input.restaurante_id !== undefined) data.restaurante_id = input.restaurante_id ?? null;
      if (input.activo !== undefined) data.activo = Boolean(input.activo);

      const rolFinal = data.rol ?? actual.rol;
      const restauranteFinal = data.restaurante_id !== undefined ? data.restaurante_id : actual.restaurante_id;

      await this.validarTenant(db, rolFinal, restauranteFinal);

      if (actorId === id) {
        if (data.activo === false) {
          throw new BadRequestException('No podés desactivar tu propia cuenta');
        }
        if (rolFinal !== 'superadmin') {
          throw new BadRequestException('No podés quitarte el rol de superadmin');
        }
      }

      if (input.password !== undefined) {
        data.password_hash = await bcrypt.hash(this.validarPassword(input.password), 10);
      }

      if (input.pin !== undefined) {
        const pin = input.pin?.trim() || null;
        if (!pin) {
          data.pin = null;
        } else {
          if (restauranteFinal === null) {
            throw new BadRequestException('Un superadmin no usa PIN de acceso');
          }
          data.pin = await this.hashearPin(db, restauranteFinal, pin, id);
        }
      }

      try {
        return await db
          .updateTable('usuarios')
          .set(data)
          .where('id', '=', id)
          .returning(CAMPOS_PUBLICOS)
          .executeTakeFirstOrThrow();
      } catch (e: any) {
        if (e?.code === '23505') throw new ConflictException('El email ya está registrado');
        throw e;
      }
    });
  }

  async resetPassword(id: number, password: string | undefined) {
    const passwordHash = await bcrypt.hash(this.validarPassword(password), 10);

    const usuario = await this.db.run(async (db) =>
      db
        .updateTable('usuarios')
        .set({ password_hash: passwordHash, updated_at: new Date() })
        .where('id', '=', id)
        .returning(['id', 'nombre', 'email'])
        .executeTakeFirst(),
    );
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    return usuario;
  }
}
