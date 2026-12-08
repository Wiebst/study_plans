import { BadRequestException, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';

export interface ParsedRow {
  code: string;
  name: string;
  parentCode: string | null;
  typeCode: string | null;
  subtypeCode: string | null;
  totalHours: number;
  hours: number[];
  forms: { semester: number; raw: string; kind: string }[];
}

export interface ParsedPlan {
  specialty: string;
  academicYear: string;
  rows: ParsedRow[];
  warnings: string[];
}

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8 };

const KIND_MAP: Record<string, string> = {
  'Э': 'EXAM',
  'ДЗ': 'DIFF_CREDIT',
  'КДЗ': 'COMPLEX_DIFF_CREDIT',
  'КЭ': 'COMPLEX_EXAM',
  'ЭМ': 'MODULE_EXAM',
  'З': 'CREDIT',
  'ЗМ': 'CREDIT_GRADED',
  'ЗАЩ': 'DEFENSE',
  'ЗАЩИТА': 'DEFENSE',
};

function text(v: any): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.text) return String(v.text);
    if (v.result !== undefined) return String(v.result);
    if (v.richText) return v.richText.map((t: any) => t.text).join('');
  }
  return String(v);
}

function num(v: any): number {
  const s = text(v).replace(/\s+/g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/** Приводит шифр к виду «ПМ.01», «МДК.01.01», «БУП.01». */
function normalizeCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/([А-ЯЁA-Z])\s+(\d)/g, '$1.$2')
    .replace(/(\d)\s+(\d)/g, '$1.$2')
    .replace(/\s+/g, '')
    .replace(/^(ПМ\.\d+)(ЭМ)$/, '$1 $2');
}

function isUpperName(name: string): boolean {
  const letters = name.replace(/[^А-ЯЁA-Zа-яёa-z]/g, '');
  if (!letters) return false;
  return letters === letters.toUpperCase();
}

@Injectable()
export class XlsxService {
  async parse(buffer: Buffer): Promise<ParsedPlan> {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buffer as any);
    } catch {
      throw new BadRequestException('Не удалось прочитать файл. Нужен формат .xlsx');
    }

    const sheet = this.findPlanSheet(wb);
    if (!sheet) {
      throw new BadRequestException(
        'В файле не найден учебный план: не обнаружена колонка «Индекс». Проверьте структуру файла.',
      );
    }

    const { ws, idxCol, headerRow } = sheet;
    const nameCol = idxCol + 1;

    // колонки семестров (часы)
    const semesterCols: { col: number; sem: number }[] = [];
    const attestationCols: { col: number; sem: number }[] = [];
    let totalCol = 0;

    for (let r = headerRow; r <= Math.min(headerRow + 6, ws.rowCount); r++) {
      for (let c = 1; c <= ws.columnCount; c++) {
        const t = text(ws.getRow(r).getCell(c).value).replace(/\s+/g, ' ').trim();
        if (!t) continue;
        const low = t.toLowerCase();

        let m = low.match(/^семестр\s*(\d+)$/);
        if (m) {
          semesterCols.push({ col: c, sem: Number(m[1]) });
          continue;
        }
        if (low === 'всего в семестр' && !semesterCols.some((x) => x.col === c)) {
          semesterCols.push({ col: c, sem: 0 });
          continue;
        }
        m = low.match(/^аттестация\s*(\d+)$/);
        if (m) {
          attestationCols.push({ col: c, sem: Number(m[1]) });
          continue;
        }
        m = t.match(/^([IVX]+)\s+семестр$/i);
        if (m) {
          const sem = ROMAN[m[1].toUpperCase()];
          if (sem) attestationCols.push({ col: c, sem });
          continue;
        }
        if ((low.includes('объем образовательной нагрузки') || low === 'всего часов') && !totalCol) {
          totalCol = c;
        }
      }
    }

    // колонки «Всего в семестр» идут по порядку — присваиваем номера
    const hoursCols = semesterCols
      .filter((x) => x.sem > 0)
      .sort((a, b) => a.sem - b.sem);
    if (hoursCols.length === 0) {
      semesterCols.sort((a, b) => a.col - b.col).forEach((x, i) => hoursCols.push({ col: x.col, sem: i + 1 }));
    }
    if (hoursCols.length === 0) {
      throw new BadRequestException('В файле не найдены колонки семестров (часы)');
    }
    if (!totalCol) {
      totalCol = hoursCols[0].col - 1; // резервный вариант
    }

    const rows: ParsedRow[] = [];
    const warnings: string[] = [];
    let lastRoot: string | null = null;
    let last00: string | null = null;
    let autoCode = 1;

    for (let r = headerRow + 1; r <= ws.rowCount; r++) {
      const rawCode = text(ws.getRow(r).getCell(idxCol).value).trim();
      const rawName = text(ws.getRow(r).getCell(nameCol).value).replace(/\s+/g, ' ').trim();

      if (rawCode.toUpperCase() === 'ИТОГО') break;
      if (!rawCode && !rawName) continue;
      if (!rawName) continue;
      // служебные строки шапки (объединённые ячейки ExcelJS отдают значение во всех строках)
      if (/^индекс$/i.test(rawCode.trim())) continue;
      if (/^наименование циклов/i.test(rawName)) continue;
      if (/^(промежуточная|итого|всего)/i.test(rawCode)) break;

      let code = normalizeCode(rawCode);
      if (!code) {
        code = `Б/К-${autoCode++}`;
        warnings.push(`Строка ${r}: не указан индекс, присвоен ${code}`);
      }

      const isSection = /^[А-ЯЁ]+\.00$/.test(code);
      let parentCode: string | null = null;
      let typeCode: string | null = lastRoot;
      let subtypeCode: string | null = null;

      if (isSection) {
        if (isUpperName(rawName)) {
          lastRoot = code;
          typeCode = code;
          parentCode = null;
        } else {
          parentCode = lastRoot;
          subtypeCode = code;
          typeCode = lastRoot;
        }
        last00 = code;
      } else {
        const pm = code.match(/^ПМ\.(\d+)(ЭМ)?$/);
        const mdk = code.match(/^МДК\.(\d+)\.(\d+)$/);
        const pr = code.match(/^(УП|ПП)\.(\d+)$/);
        if (pm) {
          parentCode = pm[2] ? `ПМ.${pm[1]}` : lastRoot;
        } else if (mdk) {
          parentCode = `ПМ.${mdk[1]}`;
        } else if (pr) {
          parentCode = `ПМ.${pr[2]}`;
        } else {
          parentCode = last00;
          if (last00 && !/^[А-ЯЁ]+\.00$/.test(last00)) subtypeCode = last00;
        }
        if (last00) {
          const sectionRow = rows.find((x) => x.code === last00);
          if (sectionRow && sectionRow.subtypeCode) subtypeCode = last00;
        }
        typeCode = lastRoot;
      }

      const hours = new Array(8).fill(0);
      hoursCols.forEach((hc, i) => {
        const sem = hc.sem || i + 1;
        if (sem >= 1 && sem <= 8) hours[sem - 1] = num(ws.getRow(r).getCell(hc.col).value);
      });

      const forms: ParsedRow['forms'] = [];
      attestationCols.forEach((ac) => {
        const v = text(ws.getRow(r).getCell(ac.col).value).trim();
        if (!v) return;
        const clean = v.replace(/[*\s]/g, '').toUpperCase();
        forms.push({ semester: ac.sem, raw: v, kind: KIND_MAP[clean] || 'OTHER' });
      });

      const total = totalCol ? num(ws.getRow(r).getCell(totalCol).value) : 0;
      rows.push({
        code,
        name: rawName,
        parentCode,
        typeCode,
        subtypeCode,
        totalHours: total || hours.reduce((a, b) => a + b, 0),
        hours,
        forms,
      });
    }

    if (rows.length === 0) {
      throw new BadRequestException('В файле не найдено ни одной строки учебного плана');
    }

    const meta = this.parseTitleSheet(wb);
    return { ...meta, rows, warnings };
  }

  /** Метаданные с титульного листа: специальность и год начала подготовки. */
  private parseTitleSheet(wb: ExcelJS.Workbook): { specialty: string; academicYear: string } {
    let specialty = '';
    let year = '';
    for (const ws of wb.worksheets) {
      for (let r = 1; r <= Math.min(ws.rowCount, 60); r++) {
        for (let c = 1; c <= Math.min(ws.columnCount, 30); c++) {
          const v = text(ws.getRow(r).getCell(c).value).trim();
          if (!v) continue;
          if (!specialty) {
            const m = v.match(/(\d{2}\.\d{2}\.\d{2})\s+(.{3,150})/);
            if (m) {
              specialty = `${m[1]} ${m[2].trim()}`;
            } else if (/^\d{2}\.\d{2}\.\d{2}$/.test(v)) {
              let nm = '';
              for (let k = c + 1; k <= Math.min(ws.columnCount, c + 5); k++) {
                const nv = text(ws.getRow(r).getCell(k).value).trim();
                if (nv && !/^\d{2}\.\d{2}\.\d{2}$/.test(nv) && !/^код$/i.test(nv)) {
                  nm = nv;
                  break;
                }
              }
              specialty = nm ? `${v} ${nm}` : v;
            }
          }
          if (!year && (/год начала подготовки/i.test(v) || /^учебный год/i.test(v))) {
            for (let k = c + 1; k <= Math.min(ws.columnCount, c + 6); k++) {
              const y = text(ws.getRow(r).getCell(k).value).trim();
              if (/^\d{4}$/.test(y)) {
                year = y;
                break;
              }
            }
          }
        }
      }
      if (specialty && year) break;
    }
    return {
      specialty: specialty || 'Специальность не указана',
      academicYear: year ? `${year}/${Number(year) + 1}` : '2024/2025',
    };
  }

  private findPlanSheet(wb: ExcelJS.Workbook) {
    for (const ws of wb.worksheets) {
      for (let r = 1; r <= Math.min(ws.rowCount, 40); r++) {
        for (let c = 1; c <= Math.min(ws.columnCount, 10); c++) {
          const t = text(ws.getRow(r).getCell(c).value).replace(/\s+/g, ' ').trim().toLowerCase();
          if (t === 'индекс') {
            return { ws, idxCol: c, headerRow: r };
          }
        }
      }
    }
    return null;
  }

  /** Выгрузка плана в упрощённом формате (полностью совместим с импортом). */
  async build(plan: any, elements: any[], kindLabel: (k: string) => string): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('УП');

    ws.mergeCells('A1:R1');
    ws.getCell('A1').value = `Учебный план — ${plan.specialty}`;
    ws.mergeCells('A2:R2');
    ws.getCell('A2').value = `Учебный год: ${plan.academicYear}`;
    ws.getCell('A1').font = { bold: true, size: 12 };

    const header = ['Индекс', 'Наименование'];
    for (let s = 1; s <= 8; s++) header.push(`Семестр ${s}`);
    header.push('Всего часов');
    for (let s = 1; s <= 8; s++) header.push(`Аттестация ${s}`);

    const hr = ws.addRow(header);
    hr.font = { bold: true };
    hr.eachCell((cell) => {
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    });

    for (const el of elements) {
      const row: (string | number)[] = [el.code, el.name];
      for (let s = 1; s <= 8; s++) {
        const h = el.hours.find((x: any) => x.semester === s);
        row.push(h ? h.hours : 0);
      }
      row.push(el.totalHours);
      for (let s = 1; s <= 8; s++) {
        const f = el.attestations.find((x: any) => x.semester === s);
        row.push(f ? f.raw || kindLabel(f.kind) : '');
      }
      const added = ws.addRow(row);
      added.eachCell((cell, col) => {
        cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        if (col >= 3) cell.alignment = { horizontal: 'center' };
      });
    }

    ws.getColumn(1).width = 14;
    ws.getColumn(2).width = 60;
    for (let c = 3; c <= 19; c++) ws.getColumn(c).width = 9;

    const buf = await wb.xlsx.writeBuffer();
    return Buffer.from(buf as any);
  }
}
