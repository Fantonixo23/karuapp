import { Module } from '@nestjs/common';
import { BarraController } from './barra.controller';
import { BarraService } from './barra.service';

@Module({
  controllers: [BarraController],
  providers: [BarraService],
})
export class BarraModule {}
