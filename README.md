# ИС «Учебные планы»

Веб-приложение (SPA) для ведения учебных планов образовательной организации: справочники,
редактор структуры плана, часы по семестрам, формы аттестации, импорт и выгрузка Excel,
автоматическое сохранение, роли и журнал изменений.

Репозиторий: <https://github.com/Wiebst/study_plans>

## Стек

- **Клиент:** React 18, TypeScript, Vite, Ant Design, Redux Toolkit / RTK Query
- **Сервер:** ASP.NET Core 9 (C#), Entity Framework Core 9, PostgreSQL 16
- **Excel:** ClosedXML (разбор реальных учебных планов и выгрузка)
- **Запуск:** Docker Compose (nginx + api + postgres)

## Быстрый старт (Docker)

```bash
git clone https://github.com/Wiebst/study_plans.git
cd study_plans
docker compose up --build -d
```

- Приложение: http://localhost:4200
- API: http://localhost:6200/api
- Postgres: localhost:5433 (plans / plans)

При первом запуске скачиваются образы и собирается приложение (5–15 минут),
затем автоматически создаётся схема и пользователи. Повторный запуск быстрый.
Порты и секреты можно переопределить в `.env` (шаблон — `.env.example`).

**Демо-доступы**

| Логин | Пароль | Роль |
|---|---|---|
| admin | admin123 | Администратор |
| editor | editor123 | Редактор |
| viewer | viewer123 | Наблюдатель |

## Запуск для разработки (без Docker)

Нужны .NET SDK 9+ и локальный PostgreSQL.

```bash
# 1. база
createdb study_plans_net

# 2. API (терминал 1) — http://localhost:6200
dotnet run --project apps/api --urls http://localhost:6200

# 3. клиент (терминал 2) — http://localhost:4200
npm install
npm run dev:web
```

Строка подключения — `apps/api/appsettings.json` (`ConnectionStrings:Default`)
или переменная окружения `DATABASE_URL` (`postgresql://user:pass@host:5432/db`).
В репозитории указан нейтральный пользователь `postgres` — подставьте своего
или задайте `DATABASE_URL`.

Схема создаётся при старте (`EnsureCreated`), начальные данные — `DbSeeder`.

Подробная инструкция по развёртыванию на другой машине (Docker и без Docker,
перенос данных, обновление, типовые проблемы): [`docs/РАЗВЁРТЫВАНИЕ.md`](docs/РАЗВЁРТЫВАНИЕ.md).

## Возможности

- **Роли:** администратор (пользователи, справочники), редактор (планы), наблюдатель (только чтение).
- **Учебные планы:** создание, копирование, архив, удаление, поиск и фильтр.
- **Редактор плана:** дерево циклов/дисциплин/модулей/практик, шифры, часы по 8 семестрам,
  формы аттестации (Э, ДЗ, КДЗ, КЭ, ЭМ, З, ЗМ, защита). Правка — прямо в ячейках таблицы.
- **Автоматические суммы:** общая нагрузка предмета считается из его часов по семестрам,
  а часы разделов и циклов — как сумма вложенных предметов.
- **Разделы и предметы:** разделы и циклы (шифр `.00` или наличие вложенных элементов) выделены
  цветом и шрифтом; им нельзя назначить форму аттестации.
- **Автосохранение:** изменения уходят на сервер через ~0,7 с после правки, индикатор состояния.
- **Импорт Excel:** распознаёт структуру реального учебного плана (колонка «Индекс», шапка из нескольких
  строк, блоки «Всего в семестр» для 8 семестров, формы аттестации, титульный лист со специальностью).
  Иерархия восстанавливается по шифрам: `О.00 → БУП.00 → БУП.01`, `П.00 → ПМ.01 → МДК.01.01`, `УП.01`.
  Часы родительских элементов пересчитываются как сумма дочерних.
- **Выгрузка Excel:** файл в формате, который система читает обратно без потерь.
- **Журнал изменений:** кто, что и когда менял.

## Структура репозитория

```
apps/
  api/            ASP.NET Core Web API (C#)
    Controllers/  Auth, Users, Dictionaries, Plans + Elements
    Data/         AppDbContext (EF Core)
    Models/       сущности и перечисления
    Services/     XlsxService, DbSeeder, AuditService
  web/            React SPA
    src/pages/    вход, список планов, редактор, справочники, пользователи
docs/ДЕМО.md      сценарий демонстрации на защите
```

## API (кратко)

```
POST   /api/auth/login          GET /api/auth/me
GET    /api/plans               POST /api/plans
GET    /api/plans/{id}          PATCH/DELETE /api/plans/{id}
POST   /api/plans/{id}/copy     POST /api/plans/import
GET    /api/plans/{id}/export   GET /api/plans/{id}/history
POST   /api/plans/{id}/elements PATCH/DELETE /api/elements/{id}
PUT    /api/elements/{id}/hours PUT /api/elements/{id}/attestation
GET    /api/dictionaries        (CRUD типов и подтипов — администратор)
GET    /api/users               (CRUD — администратор)
```
