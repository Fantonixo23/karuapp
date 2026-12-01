import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { DatabaseService } from '../../database/database.service';
import { tenantContext } from '../../database/tenant-context';

@Injectable()
export class RlsContextInterceptor implements NestInterceptor {
  constructor(private db: DatabaseService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();
    let restauranteId = request.user?.restauranteId ?? null;
    const isSuperadmin = request.user?.rol === 'superadmin';

    if (!restauranteId) {
      const tenant = this.extraerTenant(request);
      try {
        let restaurante: { id: number } | null | undefined = null;
        if (tenant.id) {
          restaurante = await this.db.raw
            .selectFrom('restaurantes')
            .select('id')
            .where('id', '=', tenant.id)
            .executeTakeFirst();
        }
        if (!restaurante && tenant.slug) {
          restaurante = await this.db.raw
            .selectFrom('restaurantes')
            .select('id')
            .where('slug', '=', tenant.slug)
            .executeTakeFirst();
        }
        if (restaurante) restauranteId = restaurante.id;
      } catch {}
      if (restauranteId && request.user) {
        request.user = { ...request.user, restauranteId };
      }
    }

    return new Observable((subscriber) => {
      tenantContext.run({ restauranteId, isSuperadmin }, () => {
        next.handle().subscribe({
          next: (val) => subscriber.next(val),
          error: (err) => subscriber.error(err),
          complete: () => subscriber.complete(),
        });
      });
    });
  }

  private extraerTenant(request: any): { id: number | null; slug: string | null } {
    const headers = request.headers || {};
    const query = request.query || {};
    const body = request.body || {};

    const idBruto =
      headers['x-restaurante-id'] ??
      query.restaurante_id ??
      query.restauranteId ??
      body.restaurante_id ??
      body.restauranteId;
    const idNumero = Number(idBruto);

    const slugBruto =
      headers['x-restaurant-slug'] ??
      query.restaurante ??
      body.restaurante_slug ??
      body.restauranteSlug ??
      body.restaurante;

    return {
      id: Number.isInteger(idNumero) && idNumero > 0 ? idNumero : null,
      slug: slugBruto ? String(slugBruto) : null,
    };
  }
}
