import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AccessTokenGuard } from './access-token.guard';
import { authError } from './auth-errors';
import { AuthErrorResponseDto, MeResponseDto } from './auth.dto';
import type { AuthPrincipal } from './auth.interface';
import { AuthService } from './auth.service';
import { CurrentUser } from './current-user.decorator';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('me')
@UseGuards(AccessTokenGuard)
export class MeController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  @ApiOkResponse({ type: MeResponseDto })
  @ApiUnauthorizedResponse({
    type: AuthErrorResponseDto,
    description: 'AUTH_REQUIRED, AUTH_TOKEN_EXPIRED or AUTH_TOKEN_INVALID',
  })
  getProfile(
    @CurrentUser() principal: AuthPrincipal | null,
  ): Promise<MeResponseDto> {
    if (principal === null) {
      throw authError('AUTH_REQUIRED');
    }
    return this.auth.getProfile(principal);
  }
}
