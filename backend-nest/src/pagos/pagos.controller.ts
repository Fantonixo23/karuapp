import {
  Body,
  Controller,
  Delete,
  Get,
  InternalServerErrorException,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { extname } from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { PagosService } from './pagos.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';

let supabaseClient: SupabaseClient | null = null;
function getSupabase(): SupabaseClient {
  if (!supabaseClient) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) {
      throw new InternalServerErrorException('Supabase Storage no configurado (falta SUPABASE_URL o SUPABASE_SERVICE_KEY)');
    }
    supabaseClient = createClient(url, key);
  }
  return supabaseClient;
}

@Controller('api')
export class PagosController {
  constructor(private service: PagosService) {}

  @Get('metodos-pago')
  async listarMetodos(@CurrentUser('restauranteId') rid: number, @Query() filtros: any) {
    return { success: true, metodos_pago: await this.service.listarMetodos(rid, filtros) };
  }

  @Public()
  @Get('public/metodos-pago/:slug')
  async listarPublicos(@Param('slug') slug: string) {
    return { success: true, metodos_pago: await this.service.listarPublicosPorSlug(slug) };
  }

  @Post('metodos-pago/crear')
  @Roles('administrador')
  async crearMetodo(@CurrentUser('restauranteId') rid: number, @Body() body: any) {
    return { success: true, metodo_pago: await this.service.crearMetodo(rid, body) };
  }

  @Put('metodos-pago/:id/editar')
  @Roles('administrador')
  async editarMetodo(@CurrentUser('restauranteId') rid: number, @Param('id') id: string, @Body() body: any) {
    return { success: true, metodo_pago: await this.service.actualizarMetodo(rid, +id, body) };
  }

  @Delete('metodos-pago/:id/eliminar')
  @Roles('administrador')
  async eliminarMetodo(@CurrentUser('restauranteId') rid: number, @Param('id') id: string) {
    return this.service.eliminarMetodo(rid, +id);
  }

  @Post('metodos-pago/:id/qr')
  @Roles('administrador')
  @UseInterceptors(
    FileInterceptor('qr', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const permitido = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype);
        cb(permitido ? null : new BadRequestException('Tipo de archivo no permitido (solo jpg, png, webp, gif)'), permitido);
      },
    }),
  )
  async subirQr(
    @CurrentUser('restauranteId') rid: number,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) return { success: false, error: 'No se recibió ninguna imagen' };
    const supabase = getSupabase();
    const ext = extname(file.originalname) || '.png';
    const fileName = `tenant/${rid}/metodos-pago/${id}/qr-${Date.now()}${ext}`;
    const { error } = await supabase.storage
      .from('productos')
      .upload(fileName, file.buffer, { contentType: file.mimetype, upsert: true });
    if (error) return { success: false, error: error.message };
    const { data } = supabase.storage.from('productos').getPublicUrl(fileName);
    const metodo = await this.service.guardarQrUrl(rid, +id, data.publicUrl);
    return { success: true, url: data.publicUrl, metodo_pago: metodo };
  }

  @Get('pagos')
  @Roles('administrador', 'cajero')
  async listarPagos(@CurrentUser('restauranteId') rid: number, @Query() filtros: any) {
    return { success: true, ...(await this.service.listarPagos(rid, filtros)) };
  }

  @Get('pagos/reporte')
  @Roles('administrador', 'cajero')
  async reporte(@CurrentUser('restauranteId') rid: number, @Query() filtros: any) {
    return { success: true, ...(await this.service.reporte(rid, filtros)) };
  }

  @Get('pagos/:id/historial')
  @Roles('administrador', 'cajero')
  async historial(@CurrentUser('restauranteId') rid: number, @Param('id') id: string) {
    return { success: true, historial: await this.service.historial(rid, +id) };
  }

  @Post('pagos/:id/confirmar')
  @Roles('administrador', 'cajero')
  async confirmar(
    @CurrentUser('restauranteId') rid: number,
    @CurrentUser('sub') uid: number,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.service.confirmar(rid, +id, uid, body?.observacion || '');
  }

  @Post('pagos/:id/rechazar')
  @Roles('administrador', 'cajero')
  async rechazar(
    @CurrentUser('restauranteId') rid: number,
    @CurrentUser('sub') uid: number,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.service.rechazar(rid, +id, uid, body?.observacion || '');
  }

  @Post('pagos/:id/cancelar')
  @Roles('administrador', 'cajero')
  async cancelar(
    @CurrentUser('restauranteId') rid: number,
    @CurrentUser('sub') uid: number,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.service.cancelar(rid, +id, uid, body?.observacion || '');
  }

  @Post('pagos/:id/reembolsar')
  @Roles('administrador')
  async reembolsar(
    @CurrentUser('restauranteId') rid: number,
    @CurrentUser('sub') uid: number,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.service.reembolsar(rid, +id, uid, body);
  }
}
