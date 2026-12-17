import { Controller, Get, Post, Put, Param, Body, Query } from '@nestjs/common';
import { ReservasService } from './reservas.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('api/reservas')
export class ReservasController {
  constructor(private service: ReservasService) {}

  @Get()
  async listar(
    @CurrentUser('restauranteId') rid: number,
    @Query('fecha') fecha?: string,
    @Query('estado') estado?: string,
  ) {
    const reservas = await this.service.listar(rid, fecha, estado);
    return { success: true, reservas };
  }

  @Get('resumen')
  async resumen(@CurrentUser('restauranteId') rid: number, @Query('fecha') fecha?: string) {
    return this.service.resumenDia(rid, fecha);
  }

  @Post('crear')
  async crear(@CurrentUser('restauranteId') rid: number, @Body() body: any) {
    const reserva = await this.service.crear(rid, body);
    return { success: true, reserva };
  }

  @Put(':id/editar')
  async actualizar(
    @CurrentUser('restauranteId') rid: number,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const reserva = await this.service.actualizar(rid, +id, body);
    return { success: true, reserva };
  }

  @Post(':id/estado')
  async cambiarEstado(
    @CurrentUser('restauranteId') rid: number,
    @Param('id') id: string,
    @Body() body: { estado: string },
  ) {
    const reserva = await this.service.cambiarEstado(rid, +id, body.estado);
    return { success: true, reserva };
  }
}
