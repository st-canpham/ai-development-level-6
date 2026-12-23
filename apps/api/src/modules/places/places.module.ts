import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlacesController } from './places.controller';
import { PlacesService } from './places.service';

@Module({
  // AuthModule exports AccessTokenGuard and the TokenService it needs.
  imports: [AuthModule],
  controllers: [PlacesController],
  providers: [PlacesService],
})
export class PlacesModule {}
