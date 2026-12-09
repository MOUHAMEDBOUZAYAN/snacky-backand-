import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  GoogleLoginDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateMeDto,
} from './dto/auth.schemas';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import type { AuthUser } from './types/auth.types';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({
    summary: 'Register a new customer',
    description:
      'Creates a CUSTOMER. Body: fullName, email, phone, password. Returns user + nested tokens.',
  })
  @ApiCreatedResponse({ description: 'User created with nested tokens' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @ApiOperation({
    summary: 'Login with email and password',
    description:
      'Returns user + nested tokens ({ accessToken, refreshToken, tokenType, expiresIn }).',
  })
  @ApiOkResponse({ description: 'User and nested tokens' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('google')
  @ApiOperation({
    summary: 'Sign in with Google ID token',
    description:
      'Verifies a Google ID token (Web or Android audience), finds or creates a CUSTOMER (phone null for new Google users), and returns the same shape as email login.',
  })
  @ApiOkResponse({ description: 'User and nested tokens' })
  async google(@Body() dto: GoogleLoginDto) {
    // TODO: remove [google-auth] diagnostic logs after Google sign-in is stable.
    const idToken = dto?.idToken;
    const hasIdToken = typeof idToken === 'string' && idToken.length > 0;
    console.log('[google-auth] request received', {
      hasIdToken,
      length: hasIdToken ? idToken.length : 0,
      preview: hasIdToken
        ? `${idToken.slice(0, 10)}…${idToken.slice(-10)}`
        : null,
    });

    try {
      return await this.authService.googleLogin(dto);
    } catch (err) {
      console.error('[google-auth] handler error:', err);
      throw err;
    }
  }

  @Post('refresh')
  @ApiOperation({
    summary: 'Issue new tokens from a refresh token',
    description:
      'Returns { tokens: { accessToken, refreshToken, tokenType, expiresIn } }.',
  })
  @ApiOkResponse({ description: 'Nested tokens only' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get the current authenticated user (includes role)',
  })
  @ApiOkResponse({ description: 'Current user profile' })
  me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update current user profile (phone and/or fullName)',
    description:
      'Updates phone (unique check → 409 if taken) and/or fullName. Returns the same shape as GET /auth/me.',
  })
  @ApiOkResponse({ description: 'Updated user profile' })
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.authService.updateMe(user, dto);
  }

  @Post('forgot-password')
  @ApiOperation({
    summary: 'Request a 6-digit password reset code by email',
    description:
      'Always returns { success: true } without revealing whether the email exists. Throttled (60s cooldown, max 5/hour).',
  })
  @ApiOkResponse({ description: 'Request accepted' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @ApiOperation({
    summary: 'Reset password using a 6-digit code',
    description:
      'Validates the latest unexpired code (max 5 attempts) and sets the new password.',
  })
  @ApiOkResponse({ description: 'Password reset' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Patch('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change password for the authenticated user',
    description: 'Verifies currentPassword and updates passwordHash.',
  })
  @ApiOkResponse({ description: 'Password updated' })
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user, dto);
  }
}
