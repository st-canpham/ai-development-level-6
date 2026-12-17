import { Global, Module } from '@nestjs/common';
import { CLOCK, type Clock } from './clock.interface';

const systemClock: Clock = () => new Date();

@Global()
@Module({
  providers: [{ provide: CLOCK, useValue: systemClock }],
  exports: [CLOCK],
})
export class ClockModule {}
