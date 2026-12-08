import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { Roles } from '../common/auth.decorators';
import { parse } from '../common/validate';
import { DictionariesService } from './dictionaries.service';

const typeSchema = z.object({
  code: z.string().min(1, 'Укажите код'),
  name: z.string().min(1, 'Укажите наименование'),
  sortOrder: z.number().int().optional(),
});

const subtypeSchema = z.object({
  typeId: z.number().int().positive(),
  code: z.string().min(1, 'Укажите код'),
  name: z.string().min(1, 'Укажите наименование'),
  sortOrder: z.number().int().optional(),
});

@Controller('dictionaries')
export class DictionariesController {
  constructor(private readonly dictionaries: DictionariesService) {}

  @Get()
  getAll() {
    return this.dictionaries.getAll();
  }

  @Post('types')
  @Roles(Role.ADMIN)
  createType(@Body() body: unknown) {
    return this.dictionaries.createType(parse(typeSchema, body));
  }

  @Patch('types/:id')
  @Roles(Role.ADMIN)
  updateType(@Param('id') id: string, @Body() body: unknown) {
    return this.dictionaries.updateType(Number(id), parse(typeSchema.partial(), body));
  }

  @Delete('types/:id')
  @Roles(Role.ADMIN)
  removeType(@Param('id') id: string) {
    return this.dictionaries.removeType(Number(id));
  }

  @Post('subtypes')
  @Roles(Role.ADMIN)
  createSubtype(@Body() body: unknown) {
    return this.dictionaries.createSubtype(parse(subtypeSchema, body));
  }

  @Patch('subtypes/:id')
  @Roles(Role.ADMIN)
  updateSubtype(@Param('id') id: string, @Body() body: unknown) {
    return this.dictionaries.updateSubtype(Number(id), parse(subtypeSchema.partial(), body));
  }

  @Delete('subtypes/:id')
  @Roles(Role.ADMIN)
  removeSubtype(@Param('id') id: string) {
    return this.dictionaries.removeSubtype(Number(id));
  }
}
