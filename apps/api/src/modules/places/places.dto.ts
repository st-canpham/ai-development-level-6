import {
  PlaceAutocompleteQuerySchema,
  PlaceAutocompleteResponseSchema,
  PlaceDetailsParamsSchema,
  PlaceErrorResponseSchema,
  PlaceResponseSchema,
} from '@travel/shared';
import { createZodDto } from 'nestjs-zod';

export class PlaceAutocompleteQueryDto extends createZodDto(
  PlaceAutocompleteQuerySchema,
) {}
export class PlaceAutocompleteResponseDto extends createZodDto(
  PlaceAutocompleteResponseSchema,
) {}
export class PlaceDetailsParamsDto extends createZodDto(
  PlaceDetailsParamsSchema,
) {}
export class PlaceResponseDto extends createZodDto(PlaceResponseSchema) {}
export class PlaceErrorResponseDto extends createZodDto(
  PlaceErrorResponseSchema,
) {}
