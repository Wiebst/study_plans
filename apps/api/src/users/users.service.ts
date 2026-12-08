import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const users = await this.prisma.user.findMany({ orderBy: { id: 'asc' } });
    return users.map((u) => ({
      id: u.id,
      login: u.login,
      fullName: u.fullName,
      role: u.role,
      isActive: u.isActive,
      createdAt: u.createdAt,
    }));
  }

  async create(data: { login: string; fullName: string; password: string; role: Role }) {
    const exists = await this.prisma.user.findUnique({ where: { login: data.login } });
    if (exists) throw new BadRequestException('Пользователь с таким логином уже существует');

    const user = await this.prisma.user.create({
      data: {
        login: data.login.trim(),
        fullName: data.fullName,
        role: data.role,
        passwordHash: bcrypt.hashSync(data.password, 8),
      },
    });
    return { id: user.id, login: user.login, fullName: user.fullName, role: user.role };
  }

  async update(id: number, data: { fullName?: string; role?: Role; isActive?: boolean; password?: string }) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Пользователь не найден');

    const patch: any = { fullName: data.fullName, role: data.role, isActive: data.isActive };
    if (data.password) patch.passwordHash = bcrypt.hashSync(data.password, 8);

    const updated = await this.prisma.user.update({ where: { id }, data: patch });
    return { id: updated.id, login: updated.login, fullName: updated.fullName, role: updated.role, isActive: updated.isActive };
  }

  async remove(id: number) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Пользователь не найден');
    await this.prisma.user.update({ where: { id }, data: { isActive: false } });
    return { ok: true };
  }
}
