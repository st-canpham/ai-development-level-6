import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { OptionalAccessTokenGuard } from './access-token.guard';
import {
  clearRefreshCookie,
  readRefreshToken,
  sendTokens,
} from './auth-transport';
import {
  AuthErrorResponseDto,
  GoogleSignInRequestDto,
  LogoutRequestDto,
  RefreshRequestDto,
  TokenPairResponseDto,
} from './auth.dto';
import {
  AUTH_CONFIG,
  type AuthConfig,
  type AuthPrincipal,
  type IssuedTokens,
} from './auth.interface';
import { AuthService } from './auth.service';
import { CurrentUser } from './current-user.decorator';

const WEB_CLIENT_HEADER = {
  name: 'X-Auth-Client',
  required: false,
  description:
    '`web`: the refresh token travels only in the httpOnly `refresh_token` cookie',
};

@ApiTags('auth')
@ApiHeader(WEB_CLIENT_HEADER)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  @Post('guest')
  @HttpCode(201)
  @ApiCreatedResponse({ type: TokenPairResponseDto })
  startGuest(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TokenPairResponseDto> {
    return this.send(request, response, this.auth.startGuest());
  }

  @Post('google')
  @HttpCode(200)
  @UseGuards(OptionalAccessTokenGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: TokenPairResponseDto })
  @ApiBadRequestResponse({ description: 'No idToken' })
  @ApiUnauthorizedResponse({
    type: AuthErrorResponseDto,
    description:
      'GOOGLE_TOKEN_INVALID, GOOGLE_EMAIL_NOT_VERIFIED, or a bad guest access token',
  })
  signInWithGoogle(
    @Body() body: GoogleSignInRequestDto,
    @CurrentUser() caller: AuthPrincipal | null,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TokenPairResponseDto> {
    return this.send(
      request,
      response,
      this.auth.signInWithGoogle(body.idToken, caller),
    );
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOkResponse({ type: TokenPairResponseDto })
  @ApiUnauthorizedResponse({
    type: AuthErrorResponseDto,
    description: 'REFRESH_TOKEN_INVALID',
  })
  refresh(
    @Body() body: RefreshRequestDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TokenPairResponseDto> {
    return this.send(
      request,
      response,
      this.auth.refresh(readRefreshToken(request, body.refreshToken)),
    );
  }

  @Post('logout')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Session ended (or already gone)' })
  async logout(
    @Body() body: LogoutRequestDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(readRefreshToken(request, body.refreshToken));
    clearRefreshCookie(response, this.config);
  }

  private async send(
    request: Request,
    response: Response,
    tokens: Promise<IssuedTokens>,
  ): Promise<TokenPairResponseDto> {
    return sendTokens(request, response, await tokens, this.config);
  }
}
