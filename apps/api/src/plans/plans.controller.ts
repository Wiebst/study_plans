import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentUser, Roles } from '../common/auth.decorators';
import { parse } from '../common/validate';
import { PlansService } from './plans.service';

const planSchema = z.object({
  specialty: z.string().min(1, 'Укажите специальность'),
  academicYear: z.string().min(4, 'Укажите учебный год'),
});

const planPatchSchema = z.object({
  specialty: z.string().min(1).optional(),
  academicYear: z.string().min(4).optional(),
  isArchived: z.boolean().optional(),
});

const elementSchema = z.object({
  code: z.string().min(1, 'Укажите шифр'),
  name: z.string().min(1, 'Укажите наименование'),
  parentId: z.number().int().positive().nullable().optional(),
  typeId: z.number().int().positive().nullable().optional(),
  subtypeId: z.number().int().positive().nullable().optional(),
  totalHours: z.number().int().min(0).optional(),
});

const elementPatchSchema = elementSchema.partial().extend({
  sortOrder: z.number().int().optional(),
});

const hoursSchema = z.object({
  hours: z.array(
    z.object({
      semester: z.number().int().min(1).max(8),
      hours: z.number().int().min(0).max(5000),
    }),
  ),
});

const attestationSchema = z.object({
  forms: z.array(
    z.object({
      semester: z.number().int().min(1).max(8),
      kind: z.string().min(1),
      raw: z.string().optional(),
    }),
  ),
});

const importSchema = z.object({
  specialty: z.string().optional(),
  academicYear: z.string().optional(),
});

const EDIT = [Role.ADMIN, Role.EDITOR];

@Controller('plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  list(@Query() query: { search?: string; year?: string; archived?: string }) {
    return this.plans.list(query);
  }

  @Post()
  @Roles(...EDIT)
  create(@Body() body: unknown, @CurrentUser() user: any) {
    return this.plans.create(parse(planSchema, body), user.id);
  }

  @Post('import')
  @Roles(...EDIT)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  async import(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: unknown,
    @CurrentUser() user: any,
  ) {
    if (!file) throw new BadRequestException('Файл не загружен');
    if (!/\.xlsx$/i.test(file.originalname)) {
      throw new BadRequestException('Поддерживается только формат .xlsx');
    }
    return this.plans.import(file.buffer, file.originalname, parse(importSchema, body), user.id);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.plans.get(Number(id));
  }

  @Patch(':id')
  @Roles(...EDIT)
  update(@Param('id') id: string, @Body() body: unknown, @CurrentUser() user: any) {
    return this.plans.update(Number(id), parse(planPatchSchema, body), user.id);
  }

  @Delete(':id')
  @Roles(...EDIT)
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.plans.remove(Number(id), user.id);
  }

  @Post(':id/copy')
  @Roles(...EDIT)
  copy(@Param('id') id: string, @CurrentUser() user: any) {
    return this.plans.copy(Number(id), user.id);
  }

  @Get(':id/history')
  history(@Param('id') id: string) {
    return this.plans.history(Number(id));
  }

  @Get(':id/export')
  async export(@Param('id') id: string, @Res() res: Response) {
    const plan = await this.plans.get(Number(id));
    const buffer = await this.plans.export(Number(id));
    const safe = `${plan.specialty}_${plan.academicYear}`.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="plan-${id}.xlsx"; filename*=UTF-8''${encodeURIComponent(safe)}.xlsx`,
    });
    res.end(buffer);
  }

  @Post(':id/elements')
  @Roles(...EDIT)
  addElement(@Param('id') id: string, @Body() body: unknown, @CurrentUser() user: any) {
    return this.plans.createElement(Number(id), parse(elementSchema, body), user.id);
  }
}

@Controller('elements')
export class ElementsController {
  constructor(private readonly plans: PlansService) {}

  @Patch(':id')
  @Roles(...EDIT)
  update(@Param('id') id: string, @Body() body: unknown, @CurrentUser() user: any) {
    return this.plans.updateElement(Number(id), parse(elementPatchSchema, body), user.id);
  }

  @Delete(':id')
  @Roles(...EDIT)
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.plans.removeElement(Number(id), user.id);
  }

  @Put(':id/hours')
  @Roles(...EDIT)
  saveHours(@Param('id') id: string, @Body() body: unknown) {
    return this.plans.saveHours(Number(id), parse(hoursSchema, body).hours as any);
  }

  @Put(':id/attestation')
  @Roles(...EDIT)
  saveAttestation(@Param('id') id: string, @Body() body: unknown) {
    return this.plans.saveAttestation(Number(id), parse(attestationSchema, body).forms as any);
  }
}
