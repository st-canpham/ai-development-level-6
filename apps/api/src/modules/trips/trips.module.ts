import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TripsDataModule } from './trips-data.module';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';

@Module({
  // AuthModule exports AccessTokenGuard and the TokenService it needs;
  // TripsDataModule gives the repository AuthModule's transfer also uses.
  imports: [AuthModule, TripsDataModule],
  controllers: [TripsController],
  providers: [TripsService],
})
export class TripsModule {}
