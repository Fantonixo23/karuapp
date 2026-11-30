import { Module } from '@nestjs/common';
import { PedidosController } from './pedidos.controller';
import { PedidosService } from './pedidos.service';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { PagosModule } from '../pagos/pagos.module';

@Module({
  imports: [UsuariosModule, PagosModule],
  controllers: [PedidosController],
  providers: [PedidosService],
  exports: [PedidosService],
})
export class PedidosModule {}
