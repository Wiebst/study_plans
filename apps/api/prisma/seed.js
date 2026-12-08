/* Начальные данные: пользователи, справочники, демонстрационный план. */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const hash = (p) => bcrypt.hashSync(p, 8);

  // повторный запуск контейнера не должен дублировать данные
  const usersCount = await prisma.user.count();
  if (usersCount > 0) {
    console.log('База уже инициализирована, seed пропущен');
    return;
  }

  await prisma.user.upsert({
    where: { login: 'admin' },
    update: {},
    create: { login: 'admin', passwordHash: hash('admin123'), fullName: 'Администратор', role: 'ADMIN' },
  });
  await prisma.user.upsert({
    where: { login: 'editor' },
    update: {},
    create: { login: 'editor', passwordHash: hash('editor123'), fullName: 'Сотрудник учебного отдела', role: 'EDITOR' },
  });
  await prisma.user.upsert({
    where: { login: 'viewer' },
    update: {},
    create: { login: 'viewer', passwordHash: hash('viewer123'), fullName: 'Методист', role: 'VIEWER' },
  });

  const types = [
    { code: 'О.00', name: 'Общеобразовательный цикл' },
    { code: 'ОГСЭ.00', name: 'Общий гуманитарный и социально-экономический цикл' },
    { code: 'ЕН.00', name: 'Математический и общий естественнонаучный цикл' },
    { code: 'ОП.00', name: 'Общепрофессиональный цикл' },
    { code: 'П.00', name: 'Профессиональный цикл' },
  ];
  const typeIds = {};
  for (let i = 0; i < types.length; i++) {
    const t = await prisma.elementType.create({ data: { ...types[i], sortOrder: i } });
    typeIds[t.code] = t.id;
  }

  const subtypes = [
    { typeCode: 'О.00', code: 'БУП.00', name: 'Базовые учебные предметы' },
    { typeCode: 'О.00', code: 'ПУП.00', name: 'Профильные учебные предметы' },
    { typeCode: 'О.00', code: 'ДУП.00', name: 'Дополнительные учебные предметы' },
  ];
  const subtypeIds = {};
  for (let i = 0; i < subtypes.length; i++) {
    const s = subtypes[i];
    const r = await prisma.elementSubtype.create({
      data: { typeId: typeIds[s.typeCode], code: s.code, name: s.name, sortOrder: i },
    });
    subtypeIds[s.code] = r.id;
  }

  // демонстрационный план
  const plan = await prisma.studyPlan.create({
    data: { specialty: '09.02.07 Информационные системы и программирование', academicYear: '2024/2025' },
  });

  const root = await prisma.planElement.create({
    data: { planId: plan.id, code: 'О.00', name: 'Общеобразовательный цикл', typeId: typeIds['О.00'], sortOrder: 0, totalHours: 540 },
  });
  const section = await prisma.planElement.create({
    data: { planId: plan.id, parentId: root.id, code: 'БУП.00', name: 'Базовые учебные предметы', typeId: typeIds['О.00'], subtypeId: subtypeIds['БУП.00'], sortOrder: 0, totalHours: 340 },
  });
  const rus = await prisma.planElement.create({
    data: { planId: plan.id, parentId: section.id, code: 'БУП.01', name: 'Русский язык', typeId: typeIds['О.00'], subtypeId: subtypeIds['БУП.00'], sortOrder: 0, totalHours: 170 },
  });
  await prisma.semesterHour.createMany({
    data: [{ elementId: rus.id, semester: 1, hours: 102 }, { elementId: rus.id, semester: 2, hours: 68 }],
  });
  await prisma.attestationForm.create({ data: { elementId: rus.id, semester: 2, kind: 'EXAM', raw: 'Э' } });

  const lit = await prisma.planElement.create({
    data: { planId: plan.id, parentId: section.id, code: 'БУП.02', name: 'Литература', typeId: typeIds['О.00'], subtypeId: subtypeIds['БУП.00'], sortOrder: 1, totalHours: 170 },
  });
  await prisma.semesterHour.createMany({
    data: [{ elementId: lit.id, semester: 1, hours: 102 }, { elementId: lit.id, semester: 2, hours: 68 }],
  });
  await prisma.attestationForm.create({ data: { elementId: lit.id, semester: 2, kind: 'DIFF_CREDIT', raw: 'ДЗ' } });

  const ops = await prisma.planElement.create({
    data: { planId: plan.id, code: 'ОП.00', name: 'Общепрофессиональный цикл', typeId: typeIds['ОП.00'], sortOrder: 1, totalHours: 200 },
  });
  const os = await prisma.planElement.create({
    data: { planId: plan.id, parentId: ops.id, code: 'ОП.01', name: 'Операционные системы и среды', typeId: typeIds['ОП.00'], sortOrder: 0, totalHours: 200 },
  });
  await prisma.semesterHour.createMany({
    data: [{ elementId: os.id, semester: 3, hours: 120 }, { elementId: os.id, semester: 4, hours: 80 }],
  });

  console.log('Seed готов: admin/admin123, editor/editor123, viewer/viewer123');
  console.log('Демо-план id =', plan.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
