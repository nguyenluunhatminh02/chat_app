import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

export interface JwtPayload {
  sub: string; // userId
  email: string;
  type: 'access' | 'refresh';
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

@Injectable()
export class AuthService {
  private readonly BCRYPT_ROUNDS = 12;
  private readonly REFRESH_EXPIRY_DAYS: number;

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
  ) {
    this.REFRESH_EXPIRY_DAYS = parseInt(
      this.config.get('JWT_REFRESH_EXPIRY_DAYS', '7'),
      10,
    );
  }

  /* ============ REGISTER ============ */
  async register(dto: {
    email: string;
    password: string;
    name?: string;
  }): Promise<
    AuthTokens & { user: { id: string; email: string; name: string | null } }
  > {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(dto.password, this.BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase().trim(),
        passwordHash,
        name: dto.name?.trim() || null,
      },
    });

    // Auto-join default workspace (create if needed)
    await this.ensureDefaultWorkspaceMember(user.id);

    const tokens = await this.generateTokens(user.id, user.email);
    return {
      ...tokens,
      user: { id: user.id, email: user.email, name: user.name },
    };
  }

  /* ============ LOGIN ============ */
  async login(dto: { email: string; password: string }): Promise<
    AuthTokens & {
      user: {
        id: string;
        email: string;
        name: string | null;
        avatarUrl: string | null;
      };
    }
  > {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    if (!user.passwordHash) {
      throw new UnauthorizedException(
        'Account exists but has no password. Please use the migration endpoint.',
      );
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    // Auto-join default workspace on login (for existing users)
    await this.ensureDefaultWorkspaceMember(user.id);

    const tokens = await this.generateTokens(user.id, user.email);
    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
      },
    };
  }

  /* ============ REFRESH ============ */
  async refreshTokens(refreshToken: string): Promise<AuthTokens> {
    let payload: JwtPayload;
    try {
      payload = this.jwt.verify<JwtPayload>(refreshToken, {
        secret: this.getRefreshSecret(),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('Invalid token type');
    }

    const tokenHash = this.hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired or revoked');
    }

    // Revoke old refresh token (rotation)
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user) throw new UnauthorizedException('User not found');

    return this.generateTokens(user.id, user.email);
  }

  /* ============ LOGOUT ============ */
  async logout(refreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken
      .update({
        where: { tokenHash },
        data: { revokedAt: new Date() },
      })
      .catch(() => {
        // Token might not exist, that's ok
      });
  }

  /* ============ LOGOUT ALL ============ */
  async logoutAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /* ============ CHANGE PASSWORD ============ */
  async changePassword(
    userId: string,
    dto: { currentPassword: string; newPassword: string },
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.passwordHash) {
      throw new BadRequestException('Cannot change password');
    }

    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid)
      throw new UnauthorizedException('Current password is incorrect');

    const passwordHash = await bcrypt.hash(dto.newPassword, this.BCRYPT_ROUNDS);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      }),
      // Revoke all refresh tokens on password change
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  /* ============ VALIDATE USER (for JWT strategy) ============ */
  async validateUser(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, avatarUrl: true },
    });
  }

  /* ============ GET PROFILE ============ */
  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) throw new UnauthorizedException('User not found');
    return user;
  }

  /* ============ UPDATE PROFILE ============ */
  async updateProfile(
    userId: string,
    dto: { name?: string; avatarUrl?: string },
  ) {
    return this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /* ============ INTERNAL TOKEN HELPERS ============ */
  private async generateTokens(
    userId: string,
    email: string,
  ): Promise<AuthTokens> {
    const accessPayload: JwtPayload = {
      sub: userId,
      email,
      type: 'access',
    };
    const refreshPayload: JwtPayload = {
      sub: userId,
      email,
      type: 'refresh',
    };

    const accessToken = this.jwt.sign(accessPayload);
    const refreshToken = this.jwt.sign(refreshPayload, {
      secret: this.getRefreshSecret(),
      expiresIn: `${this.REFRESH_EXPIRY_DAYS}d`,
    });

    // Store refresh token hash in DB
    const tokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + this.REFRESH_EXPIRY_DAYS);

    await this.prisma.refreshToken.create({
      data: { userId, tokenHash, expiresAt },
    });

    // Cleanup expired tokens periodically
    await this.prisma.refreshToken
      .deleteMany({
        where: { expiresAt: { lt: new Date() } },
      })
      .catch(() => {});

    return {
      accessToken,
      refreshToken,
      expiresIn: 900, // 15 minutes in seconds
    };
  }

  private getRefreshSecret(): string {
    return (
      this.config.get<string>('JWT_REFRESH_SECRET') ||
      this.config.get<string>(
        'JWT_SECRET',
        'super-secret-change-in-production',
      ) + '-refresh'
    );
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /** Auto-create a default workspace if needed, and add user as member */
  private async ensureDefaultWorkspaceMember(userId: string): Promise<void> {
    const DEFAULT_WS_ID = 'ws_default';
    try {
      // Upsert default workspace
      await this.prisma.workspace.upsert({
        where: { id: DEFAULT_WS_ID },
        create: { id: DEFAULT_WS_ID, name: 'Default' },
        update: {},
      });

      // Upsert membership
      await this.prisma.workspaceMember.upsert({
        where: { workspaceId_userId: { workspaceId: DEFAULT_WS_ID, userId } },
        create: { workspaceId: DEFAULT_WS_ID, userId, role: 'MEMBER' },
        update: {},
      });
    } catch {
      // Non-critical: don't block auth if workspace setup fails
    }
  }
}
