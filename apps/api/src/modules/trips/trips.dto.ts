import {
  CreateTripRequestSchema,
  TripListResponseSchema,
  TripSchema,
  UpdateTripRequestSchema,
} from '@travel/shared';
import { createZodDto } from 'nestjs-zod';

export class CreateTripRequestDto extends createZodDto(
  CreateTripRequestSchema,
) {}
export class UpdateTripRequestDto extends createZodDto(
  UpdateTripRequestSchema,
) {}
export class TripResponseDto extends createZodDto(TripSchema) {}
export class TripListResponseDto extends createZodDto(TripListResponseSchema) {}
