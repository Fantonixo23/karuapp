import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminOnlyGuard } from './admin-only.guard';
import { AdminUsuariosService } from './admin-usuarios.service';

@Module({
  controllers: [AdminController],
  providers: [AdminOnlyGuard, AdminUsuariosService],
})
export class AdminModule {}
