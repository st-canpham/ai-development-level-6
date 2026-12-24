import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { authError } from '../auth/auth-errors';
import { AuthErrorResponseDto } from '../auth/auth.dto';
import type { AuthPrincipal } from '../auth/auth.interface';
import { CurrentUser } from '../auth/current-user.decorator';
import { PlaceErrorResponseDto } from '../places/places.dto';
import {
  CreateTripRequestDto,
  TripListResponseDto,
  TripResponseDto,
  UpdateTripRequestDto,
} from './trips.dto';
import { TripsService } from './trips.service';

const UNAUTHORIZED = {
  type: AuthErrorResponseDto,
  description: 'AUTH_REQUIRED, AUTH_TOKEN_EXPIRED or AUTH_TOKEN_INVALID',
};
const TRIP_NOT_FOUND = {
  type: AuthErrorResponseDto,
  description:
    'RESOURCE_NOT_FOUND: no trip with that id, or it belongs to someone else',
};
const TRIP_ID = { name: 'tripId', description: 'Trip id (UUID)' };

/** AccessTokenGuard always sets the principal; this narrows the type. */
const requirePrincipal = (principal: AuthPrincipal | null): AuthPrincipal => {
  if (principal === null) {
    throw authError('AUTH_REQUIRED');
  }
  return principal;
};

@ApiTags('trips')
@ApiBearerAuth()
@Controller('trips')
@UseGuards(AccessTokenGuard)
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Post()
  @ApiCreatedResponse({ type: TripResponseDto })
  @ApiBadRequestResponse({
    description: 'Invalid destinationPlaceId, dayCount, name or startDate',
  })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  @ApiNotFoundResponse({
    type: PlaceErrorResponseDto,
    description: 'PLACE_NOT_FOUND',
  })
  @ApiBadGatewayResponse({
    type: PlaceErrorResponseDto,
    description: 'MAP_PROVIDER_UNAVAILABLE',
  })
  create(
    @CurrentUser() principal: AuthPrincipal | null,
    @Body() body: CreateTripRequestDto,
  ): Promise<TripResponseDto> {
    return this.trips.create(requirePrincipal(principal), body);
  }

  @Get()
  @ApiOkResponse({ type: TripListResponseDto })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  list(
    @CurrentUser() principal: AuthPrincipal | null,
  ): Promise<TripListResponseDto> {
    return this.trips.list(requirePrincipal(principal));
  }

  // `tripId` reaches the service as raw text: an id that is not a UUID gets
  // the 404 of a trip that does not exist, not a 400 from the validation pipe.
  @Get(':tripId')
  @ApiParam(TRIP_ID)
  @ApiOkResponse({ type: TripResponseDto })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  @ApiNotFoundResponse(TRIP_NOT_FOUND)
  get(
    @CurrentUser() principal: AuthPrincipal | null,
    @Param('tripId') tripId: string,
  ): Promise<TripResponseDto> {
    return this.trips.get(requirePrincipal(principal), tripId);
  }

  // The body is typed `unknown` so the validation pipe leaves it alone: the
  // service checks ownership (404) before the body (400).
  @Patch(':tripId')
  @ApiParam(TRIP_ID)
  @ApiBody({ type: UpdateTripRequestDto })
  @ApiOkResponse({ type: TripResponseDto })
  @ApiBadRequestResponse({
    description: 'Invalid name, dayCount or startDate, or no field at all',
  })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  @ApiNotFoundResponse(TRIP_NOT_FOUND)
  update(
    @CurrentUser() principal: AuthPrincipal | null,
    @Param('tripId') tripId: string,
    @Body() body: unknown,
  ): Promise<TripResponseDto> {
    return this.trips.update(requirePrincipal(principal), tripId, body);
  }

  @Delete(':tripId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam(TRIP_ID)
  @ApiNoContentResponse({ description: 'Trip deleted' })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  @ApiNotFoundResponse(TRIP_NOT_FOUND)
  remove(
    @CurrentUser() principal: AuthPrincipal | null,
    @Param('tripId') tripId: string,
  ): Promise<void> {
    return this.trips.remove(requirePrincipal(principal), tripId);
  }
}
