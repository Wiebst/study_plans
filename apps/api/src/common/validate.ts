import { BadRequestException } from '@nestjs/common';
import { z, ZodTypeAny } from 'zod';

/** Проверка входных данных по zod-схеме с понятным сообщением об ошибке. */
export function parse<S extends ZodTypeAny>(schema: S, data: unknown): any {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new BadRequestException({
      message: 'Ошибка валидации данных',
      issues: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    });
  }
  return result.data;
}
