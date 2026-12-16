import { Controller, Get, Post, Param, Body } from '@nestjs/common';
import { BarraService } from './barra.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('api/barra')
export class BarraController {
  constructor(private service: BarraService) {}

  @Get('pedidos')
  async listar(@CurrentUser('restauranteId') rid: number) {
    const pedidos = await this.service.listarPedidos(rid);
    return { success: true, pedidos };
  }

  @Post('pedidos/:id/estado')
  async cambiarEstado(
    @CurrentUser('restauranteId') rid: number,
    @Param('id') id: string,
    @Body() body: { estado: string },
  ) {
    const pedido = await this.service.cambiarEstado(rid, +id, body.estado);
    return { success: true, pedido };
  }
}
