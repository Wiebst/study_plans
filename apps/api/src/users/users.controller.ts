import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { Roles } from '../common/auth.decorators';
import { parse } from '../common/validate';
import { UsersService } from './users.service';

const createSchema = z.object({
  login: z.string().min(3, 'Логин не короче 3 символов'),
  fullName: z.string().min(1, 'Укажите ФИО'),
  password: z.string().min(5, 'Пароль не короче 5 символов'),
  role: z.nativeEnum(Role).default(Role.EDITOR),
});

const updateSchema = z.object({
  fullName: z.string().min(1).optional(),
  role: z.nativeEnum(Role).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(5).optional(),
});

@Controller('users')
@Roles(Role.ADMIN)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  create(@Body() body: unknown) {
    return this.users.create(parse(createSchema, body) as any);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.users.update(Number(id), parse(updateSchema, body));
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.users.remove(Number(id));
  }
}
