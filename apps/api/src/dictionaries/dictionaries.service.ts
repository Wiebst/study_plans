import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DictionariesService {
  constructor(private readonly prisma: PrismaService) {}

  async getAll() {
    const [types, subtypes] = await Promise.all([
      this.prisma.elementType.findMany({
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        include: { _count: { select: { elements: true } } },
      }),
      this.prisma.elementSubtype.findMany({
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        include: { _count: { select: { elements: true } } },
      }),
    ]);
    return {
      types: types.map((t) => ({ ...t, usedCount: t._count.elements })),
      subtypes: subtypes.map((s) => ({ ...s, usedCount: s._count.elements })),
    };
  }

  createType(data: { code: string; name: string; sortOrder?: number }) {
    return this.prisma.elementType.create({ data });
  }

  async updateType(id: number, data: { code?: string; name?: string; sortOrder?: number }) {
    await this.ensureType(id);
    return this.prisma.elementType.update({ where: { id }, data });
  }

  async removeType(id: number) {
    await this.ensureType(id);
    const used = await this.prisma.planElement.count({ where: { typeId: id } });
    if (used > 0) {
      throw new BadRequestException('Тип используется в учебных планах, удаление невозможно');
    }
    await this.prisma.elementType.delete({ where: { id } });
    return { ok: true };
  }

  async createSubtype(data: { typeId: number; code: string; name: string; sortOrder?: number }) {
    await this.ensureType(data.typeId);
    return this.prisma.elementSubtype.create({ data });
  }

  async updateSubtype(id: number, data: { typeId?: number; code?: string; name?: string; sortOrder?: number }) {
    const subtype = await this.prisma.elementSubtype.findUnique({ where: { id } });
    if (!subtype) throw new NotFoundException('Подтип не найден');
    if (data.typeId) await this.ensureType(data.typeId);
    return this.prisma.elementSubtype.update({ where: { id }, data });
  }

  async removeSubtype(id: number) {
    const subtype = await this.prisma.elementSubtype.findUnique({ where: { id } });
    if (!subtype) throw new NotFoundException('Подтип не найден');
    const used = await this.prisma.planElement.count({ where: { subtypeId: id } });
    if (used > 0) {
      throw new BadRequestException('Подтип используется в учебных планах, удаление невозможно');
    }
    await this.prisma.elementSubtype.delete({ where: { id } });
    return { ok: true };
  }

  private async ensureType(id: number) {
    const type = await this.prisma.elementType.findUnique({ where: { id } });
    if (!type) throw new NotFoundException('Тип не найден');
    return type;
  }
}
