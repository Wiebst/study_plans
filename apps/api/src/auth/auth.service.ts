import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login({ login, password }: { login: string; password: string }) {
    const user = await this.prisma.user.findUnique({ where: { login: login.trim() } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Неверный логин или пароль');
    }
    const ok = bcrypt.compareSync(password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Неверный логин или пароль');

    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    return {
      accessToken,
      user: { id: user.id, login: user.login, fullName: user.fullName, role: user.role },
    };
  }
}
