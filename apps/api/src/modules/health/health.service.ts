import { Injectable } from '@nestjs/common';
import type { HealthResponse } from '@travel/shared';

@Injectable()
export class HealthService {
  check(): HealthResponse {
    return { status: 'ok', uptimeSeconds: Math.floor(process.uptime()) };
  }
}
