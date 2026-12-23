import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthErrorResponseDto } from '../auth/auth.dto';
import {
  PlaceAutocompleteQueryDto,
  PlaceAutocompleteResponseDto,
  PlaceDetailsParamsDto,
  PlaceErrorResponseDto,
  PlaceResponseDto,
} from './places.dto';
import { PlacesService } from './places.service';

const UNAUTHORIZED = {
  type: AuthErrorResponseDto,
  description: 'AUTH_REQUIRED, AUTH_TOKEN_EXPIRED or AUTH_TOKEN_INVALID',
};
const PROVIDER_UNAVAILABLE = {
  type: PlaceErrorResponseDto,
  description: 'MAP_PROVIDER_UNAVAILABLE',
};

@ApiTags('places')
@ApiBearerAuth()
@Controller('places')
@UseGuards(AccessTokenGuard)
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  // Declared before `:placeId`, so "autocomplete" is not read as a place id.
  @Get('autocomplete')
  @ApiOkResponse({ type: PlaceAutocompleteResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid q, lat, lng or type' })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  @ApiBadGatewayResponse(PROVIDER_UNAVAILABLE)
  autocomplete(
    @Query() query: PlaceAutocompleteQueryDto,
  ): Promise<PlaceAutocompleteResponseDto> {
    return this.places.autocomplete(query);
  }

  @Get(':placeId')
  @ApiOkResponse({ type: PlaceResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid placeId' })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  @ApiNotFoundResponse({
    type: PlaceErrorResponseDto,
    description: 'PLACE_NOT_FOUND',
  })
  @ApiBadGatewayResponse(PROVIDER_UNAVAILABLE)
  getPlace(@Param() params: PlaceDetailsParamsDto): Promise<PlaceResponseDto> {
    return this.places.getPlace(params.placeId);
  }
}
