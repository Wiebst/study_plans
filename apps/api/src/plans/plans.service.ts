import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { XlsxService } from './xlsx.service';

const KIND_LABEL: Record<string, string> = {
  EXAM: 'Э',
  DIFF_CREDIT: 'ДЗ',
  COMPLEX_DIFF_CREDIT: 'КДЗ',
  COMPLEX_EXAM: 'КЭ',
  MODULE_EXAM: 'ЭМ',
  CREDIT: 'З',
  CREDIT_GRADED: 'ЗМ',
  DEFENSE: 'Защита',
  OTHER: '—',
};

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly xlsx: XlsxService,
  ) {}

  // ---------------------------------------------------------------- планы
  async list(q: { search?: string; year?: string; archived?: string }) {
    const where: Prisma.StudyPlanWhereInput = {};
    if (q.archived === 'true') where.isArchived = true;
    else if (q.archived === 'false') where.isArchived = false;
    if (q.search) where.specialty = { contains: q.search, mode: 'insensitive' };
    if (q.year) where.academicYear = { contains: q.year };

    const plans = await this.prisma.studyPlan.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: { _count: { select: { elements: true } } },
    });
    return plans.map((p) => ({
      id: p.id,
      specialty: p.specialty,
      academicYear: p.academicYear,
      isArchived: p.isArchived,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      elementsCount: p._count.elements,
    }));
  }

  async get(id: number) {
    const plan = await this.prisma.studyPlan.findUnique({
      where: { id },
      include: {
        elements: {
          orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
          include: {
            semesterHours: { orderBy: { semester: 'asc' } },
            attestations: { orderBy: { semester: 'asc' } },
            subtype: true,
            type: true,
          },
        },
      },
    });
    if (!plan) throw new NotFoundException('Учебный план не найден');

    return {
      id: plan.id,
      specialty: plan.specialty,
      academicYear: plan.academicYear,
      isArchived: plan.isArchived,
      createdAt: plan.createdAt,
      updatedAt: plan.updatedAt,
      elements: plan.elements.map((e) => ({
        id: e.id,
        parentId: e.parentId,
        code: e.code,
        name: e.name,
        typeId: e.typeId,
        subtypeId: e.subtypeId,
        type: e.type ? { id: e.type.id, code: e.type.code, name: e.type.name } : null,
        subtype: e.subtype ? { id: e.subtype.id, code: e.subtype.code, name: e.subtype.name } : null,
        totalHours: e.totalHours,
        sortOrder: e.sortOrder,
        hours: e.semesterHours.map((h) => ({ semester: h.semester, hours: h.hours })),
        attestations: e.attestations.map((a) => ({ semester: a.semester, kind: a.kind, raw: a.raw })),
      })),
    };
  }

  async create(data: { specialty: string; academicYear: string }, userId: number) {
    const plan = await this.prisma.studyPlan.create({ data });
    await this.log(userId, plan.id, 'plan', plan.id, 'create', { specialty: plan.specialty });
    return { id: plan.id };
  }

  async update(id: number, data: { specialty?: string; academicYear?: string; isArchived?: boolean }, userId: number) {
    await this.ensurePlan(id);
    const plan = await this.prisma.studyPlan.update({ where: { id }, data });
    await this.log(userId, id, 'plan', id, 'update', data);
    return { id: plan.id, specialty: plan.specialty, academicYear: plan.academicYear, isArchived: plan.isArchived };
  }

  async remove(id: number, userId: number) {
    await this.ensurePlan(id);
    await this.prisma.studyPlan.delete({ where: { id } });
    await this.log(userId, null, 'plan', id, 'delete', null);
    return { ok: true };
  }

  async copy(id: number, userId: number) {
    const source = await this.prisma.studyPlan.findUnique({
      where: { id },
      include: {
        elements: {
          orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }],
          include: { semesterHours: true, attestations: true },
        },
      },
    });
    if (!source) throw new NotFoundException('Учебный план не найден');

    const copy = await this.prisma.studyPlan.create({
      data: {
        specialty: source.specialty,
        academicYear: source.academicYear,
      },
    });

    const idMap = new Map<number, number>();
    for (const el of source.elements) {
      const created = await this.prisma.planElement.create({
        data: {
          planId: copy.id,
          parentId: el.parentId ? idMap.get(el.parentId) ?? null : null,
          code: el.code,
          name: el.name,
          typeId: el.typeId,
          subtypeId: el.subtypeId,
          totalHours: el.totalHours,
          sortOrder: el.sortOrder,
        },
      });
      idMap.set(el.id, created.id);
      if (el.semesterHours.length) {
        await this.prisma.semesterHour.createMany({
          data: el.semesterHours.map((h) => ({ elementId: created.id, semester: h.semester, hours: h.hours })),
        });
      }
      if (el.attestations.length) {
        await this.prisma.attestationForm.createMany({
          data: el.attestations.map((a) => ({ elementId: created.id, semester: a.semester, kind: a.kind, raw: a.raw })),
        });
      }
    }

    await this.log(userId, copy.id, 'plan', copy.id, 'copy', { from: id });
    return { id: copy.id };
  }

  // ---------------------------------------------------------------- элементы
  async createElement(
    planId: number,
    data: { code: string; name: string; parentId?: number | null; typeId?: number | null; subtypeId?: number | null; totalHours?: number },
    userId: number,
  ) {
    await this.ensurePlan(planId);
    if (data.parentId) await this.ensureElementInPlan(data.parentId, planId);

    const siblings = await this.prisma.planElement.aggregate({
      where: { planId, parentId: data.parentId ?? null },
      _max: { sortOrder: true },
    });

    try {
      const el = await this.prisma.planElement.create({
        data: {
          planId,
          parentId: data.parentId ?? null,
          code: data.code.trim(),
          name: data.name.trim(),
          typeId: data.typeId ?? null,
          subtypeId: data.subtypeId ?? null,
          totalHours: data.totalHours ?? 0,
          sortOrder: (siblings._max.sortOrder ?? -1) + 1,
        },
      });
      await this.log(userId, planId, 'element', el.id, 'create', { code: el.code });
      return el;
    } catch (e) {
      this.handleUniqueCode(e);
    }
  }

  async updateElement(
    id: number,
    data: { code?: string; name?: string; parentId?: number | null; typeId?: number | null; subtypeId?: number | null; totalHours?: number; sortOrder?: number },
    userId: number,
  ) {
    const element = await this.prisma.planElement.findUnique({ where: { id } });
    if (!element) throw new NotFoundException('Элемент не найден');

    if (data.parentId !== undefined && data.parentId !== element.parentId) {
      if (data.parentId !== null) {
        await this.ensureElementInPlan(data.parentId, element.planId);
        await this.assertNoCycle(id, data.parentId);
      }
    }

    try {
      const updated = await this.prisma.planElement.update({
        where: { id },
        data: {
          code: data.code?.trim(),
          name: data.name?.trim(),
          parentId: data.parentId === undefined ? undefined : data.parentId,
          typeId: data.typeId === undefined ? undefined : data.typeId,
          subtypeId: data.subtypeId === undefined ? undefined : data.subtypeId,
          totalHours: data.totalHours,
          sortOrder: data.sortOrder,
        },
      });
      await this.log(userId, element.planId, 'element', id, 'update', data);
      return updated;
    } catch (e) {
      this.handleUniqueCode(e);
    }
  }

  async removeElement(id: number, userId: number) {
    const element = await this.prisma.planElement.findUnique({ where: { id } });
    if (!element) throw new NotFoundException('Элемент не найден');
    await this.prisma.planElement.delete({ where: { id } });
    await this.log(userId, element.planId, 'element', id, 'delete', { code: element.code });
    return { ok: true };
  }

  async saveHours(id: number, hours: { semester: number; hours: number }[]) {
    const element = await this.prisma.planElement.findUnique({ where: { id } });
    if (!element) throw new NotFoundException('Элемент не найден');

    for (const h of hours) {
      if (h.semester < 1 || h.semester > 8) throw new BadRequestException('Семестр должен быть от 1 до 8');
      if (h.hours < 0 || h.hours > 5000) throw new BadRequestException('Некорректное количество часов');
    }

    await this.prisma.$transaction(
      hours.map((h) =>
        h.hours > 0
          ? this.prisma.semesterHour.upsert({
              where: { elementId_semester: { elementId: id, semester: h.semester } },
              update: { hours: h.hours },
              create: { elementId: id, semester: h.semester, hours: h.hours },
            })
          : this.prisma.semesterHour.deleteMany({ where: { elementId: id, semester: h.semester } }),
      ),
    );

    const saved = await this.prisma.semesterHour.findMany({ where: { elementId: id }, orderBy: { semester: 'asc' } });
    return { hours: saved.map((h) => ({ semester: h.semester, hours: h.hours })) };
  }

  async saveAttestation(id: number, forms: { semester: number; kind: string; raw?: string }[]) {
    const element = await this.prisma.planElement.findUnique({ where: { id } });
    if (!element) throw new NotFoundException('Элемент не найден');

    for (const f of forms) {
      if (f.semester < 1 || f.semester > 8) throw new BadRequestException('Семестр должен быть от 1 до 8');
    }

    await this.prisma.attestationForm.deleteMany({ where: { elementId: id } });
    if (forms.length) {
      await this.prisma.attestationForm.createMany({
        data: forms.map((f) => ({ elementId: id, semester: f.semester, kind: f.kind as any, raw: f.raw || null })),
      });
    }
    const saved = await this.prisma.attestationForm.findMany({ where: { elementId: id }, orderBy: { semester: 'asc' } });
    return { attestations: saved.map((a) => ({ semester: a.semester, kind: a.kind, raw: a.raw })) };
  }

  // ---------------------------------------------------------------- журнал
  async history(planId: number) {
    return this.prisma.changeLog.findMany({
      where: { planId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { user: { select: { fullName: true, login: true } } },
    });
  }

  // ---------------------------------------------------------------- импорт/экспорт
  async import(file: Buffer, fileName: string, overrides: { specialty?: string; academicYear?: string }, userId: number) {
    const parsed = await this.xlsx.parse(file);

    const plan = await this.prisma.studyPlan.create({
      data: {
        specialty: overrides.specialty?.trim() || parsed.specialty,
        academicYear: overrides.academicYear?.trim() || parsed.academicYear,
      },
    });

    try {
      const typeIds = new Map<string, number>();
      const subtypeIds = new Map<string, number>();

      for (const row of parsed.rows) {
        if (row.typeCode && !typeIds.has(row.typeCode)) {
          const existing = await this.prisma.elementType.findFirst({ where: { code: row.typeCode } });
          const type =
            existing ||
            (await this.prisma.elementType.create({
              data: { code: row.typeCode, name: this.cleanTypeName(row.name), sortOrder: typeIds.size },
            }));
          typeIds.set(row.typeCode, type.id);
        }
        if (row.subtypeCode && !subtypeIds.has(row.subtypeCode)) {
          const existing = await this.prisma.elementSubtype.findFirst({ where: { code: row.subtypeCode } });
          const subtype =
            existing ||
            (await this.prisma.elementSubtype.create({
              data: {
                code: row.subtypeCode,
                name: row.name,
                typeId: typeIds.get(row.typeCode) || typeIds.get(parsed.rows.find((x) => x.subtypeCode === row.subtypeCode)?.typeCode) || 0,
              },
            }));
          subtypeIds.set(row.subtypeCode, subtype.id);
        }
      }

      const idByCode = new Map<string, number>();
      const sortCounters = new Map<string, number>();
      let created = 0;

      for (const row of parsed.rows) {
        const parentId = row.parentCode ? idByCode.get(row.parentCode) ?? null : null;
        const key = String(parentId ?? 'root');
        const order = sortCounters.get(key) ?? 0;
        sortCounters.set(key, order + 1);

        const typeId = row.typeCode ? typeIds.get(row.typeCode) ?? null : null;
        const subtypeId = row.subtypeCode ? subtypeIds.get(row.subtypeCode) ?? null : null;

        let code = row.code;
        if (idByCode.has(code)) code = `${code}-${created + 1}`;

        const el = await this.prisma.planElement.create({
          data: {
            planId: plan.id,
            parentId,
            code,
            name: row.name,
            typeId,
            subtypeId,
            totalHours: row.totalHours,
            sortOrder: order,
          },
        });
        idByCode.set(row.code, el.id);
        created++;

        const hours = row.hours.map((h, i) => ({ elementId: el.id, semester: i + 1, hours: h })).filter((h) => h.hours > 0);
        if (hours.length) await this.prisma.semesterHour.createMany({ data: hours });

        if (row.forms.length) {
          await this.prisma.attestationForm.createMany({
            data: row.forms.map((f) => ({ elementId: el.id, semester: f.semester, kind: f.kind as any, raw: f.raw })),
          });
        }
      }

      await this.recalcParentHours(plan.id);

      await this.prisma.uploadedFile.create({
        data: { planId: plan.id, fileName: fileName || 'upload.xlsx', size: file.length },
      });
      await this.log(userId, plan.id, 'plan', plan.id, 'import', { file: fileName, rows: created });

      return {
        planId: plan.id,
        elementsCount: created,
        specialty: plan.specialty,
        academicYear: plan.academicYear,
        warnings: parsed.warnings.slice(0, 20),
      };
    } catch (e) {
      await this.prisma.studyPlan.delete({ where: { id: plan.id } }).catch(() => undefined);
      throw e;
    }
  }

  async export(id: number) {
    const plan = await this.get(id);
    const ordered = this.flattenTree(plan.elements);
    return this.xlsx.build(plan, ordered, (k) => KIND_LABEL[k] || k);
  }


  /** Для элементов с потомками часы по семестрам = сумма часов потомков. */
  private async recalcParentHours(planId: number) {
    const els: any[] = await this.prisma.planElement.findMany({
      where: { planId },
      include: { semesterHours: true },
    });
    const byParent = new Map<number | null, any[]>();
    for (const el of els) {
      const key = el.parentId ?? null;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key)!.push(el);
    }

    const updates: { id: number; hours: number[] }[] = [];
    const compute = (el: any): number[] => {
      const kids = byParent.get(el.id) || [];
      if (kids.length === 0) {
        const arr = new Array(8).fill(0);
        for (const h of el.semesterHours) if (h.semester >= 1 && h.semester <= 8) arr[h.semester - 1] = h.hours;
        return arr;
      }
      const arr = new Array(8).fill(0);
      for (const kid of kids) {
        const kidArr = compute(kid);
        for (let i = 0; i < 8; i++) arr[i] += kidArr[i];
      }
      updates.push({ id: el.id, hours: arr });
      return arr;
    };

    for (const root of byParent.get(null) || []) compute(root);

    for (const u of updates) {
      await this.prisma.semesterHour.deleteMany({ where: { elementId: u.id } });
      const rows = u.hours
        .map((h, i) => ({ elementId: u.id, semester: i + 1, hours: h }))
        .filter((r) => r.hours > 0);
      if (rows.length) await this.prisma.semesterHour.createMany({ data: rows });
    }
  }

  // ---------------------------------------------------------------- вспомогательное
  private flattenTree(elements: any[]) {
    const byParent = new Map<number | null, any[]>();
    for (const el of elements) {
      const key = el.parentId ?? null;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(el);
    }
    for (const list of byParent.values()) list.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

    const out: any[] = [];
    const walk = (parentId: number | null) => {
      for (const el of byParent.get(parentId) || []) {
        out.push(el);
        walk(el.id);
      }
    };
    walk(null);
    return out;
  }

  private cleanTypeName(name: string) {
    const trimmed = name.trim();
    return trimmed.length > 120 ? trimmed.slice(0, 120) : trimmed;
  }

  private async ensurePlan(id: number) {
    const plan = await this.prisma.studyPlan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException('Учебный план не найден');
    return plan;
  }

  private async ensureElementInPlan(elementId: number, planId: number) {
    const el = await this.prisma.planElement.findUnique({ where: { id: elementId }, select: { planId: true } });
    if (!el || el.planId !== planId) throw new BadRequestException('Родительский элемент относится к другому плану');
  }

  private async assertNoCycle(elementId: number, newParentId: number) {
    let current: number | null = newParentId;
    let guard = 0;
    while (current && guard++ < 100) {
      if (current === elementId) {
        throw new BadRequestException('Нельзя переместить элемент внутрь самого себя или своего потомка');
      }
      const parent = await this.prisma.planElement.findUnique({ where: { id: current }, select: { parentId: true } });
      current = parent?.parentId ?? null;
    }
  }

  private handleUniqueCode(e: any): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new BadRequestException('Шифр уже используется в этом учебном плане');
    }
    throw e;
  }

  private async log(userId: number | null, planId: number | null, entity: string, entityId: number | null, action: string, details: any) {
    await this.prisma.changeLog
      .create({
        data: { userId: userId ?? null, planId, entity, entityId, action, details: details ?? undefined },
      })
      .catch(() => undefined);
  }
}
