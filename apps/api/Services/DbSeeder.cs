using StudyPlans.Api.Data;
using StudyPlans.Api.Models;

namespace StudyPlans.Api.Services;

public static class DbSeeder
{
    public static void Seed(AppDbContext db)
    {
        if (db.Users.Any())
        {
            return;
        }

        db.Users.AddRange(
            new User { Login = "admin", FullName = "Администратор", Role = Role.ADMIN, PasswordHash = BCrypt.Net.BCrypt.HashPassword("admin123") },
            new User { Login = "editor", FullName = "Сотрудник учебного отдела", Role = Role.EDITOR, PasswordHash = BCrypt.Net.BCrypt.HashPassword("editor123") },
            new User { Login = "viewer", FullName = "Методист", Role = Role.VIEWER, PasswordHash = BCrypt.Net.BCrypt.HashPassword("viewer123") });

        var types = new[]
        {
            new ElementType { Code = "О.00", Name = "Общеобразовательный цикл", SortOrder = 0 },
            new ElementType { Code = "ОГСЭ.00", Name = "Общий гуманитарный и социально-экономический цикл", SortOrder = 1 },
            new ElementType { Code = "ЕН.00", Name = "Математический и общий естественнонаучный цикл", SortOrder = 2 },
            new ElementType { Code = "ОП.00", Name = "Общепрофессиональный цикл", SortOrder = 3 },
            new ElementType { Code = "П.00", Name = "Профессиональный цикл", SortOrder = 4 },
        };
        db.ElementTypes.AddRange(types);
        db.SaveChanges();

        var o = types[0];
        var op = types[3];
        db.ElementSubtypes.AddRange(
            new ElementSubtype { TypeId = o.Id, Code = "БУП.00", Name = "Базовые учебные предметы", SortOrder = 0 },
            new ElementSubtype { TypeId = o.Id, Code = "ПУП.00", Name = "Профильные учебные предметы", SortOrder = 1 },
            new ElementSubtype { TypeId = o.Id, Code = "ДУП.00", Name = "Дополнительные учебные предметы", SortOrder = 2 });
        db.SaveChanges();

        var plan = new StudyPlan { Specialty = "09.02.07 Информационные системы и программирование", AcademicYear = "2024/2025" };
        db.StudyPlans.Add(plan);
        db.SaveChanges();

        var root = new PlanElement { PlanId = plan.Id, Code = "О.00", Name = "ОБЩЕОБРАЗОВАТЕЛЬНЫЙ ЦИКЛ", TypeId = o.Id, TotalHours = 340, SortOrder = 0 };
        db.PlanElements.Add(root);
        db.SaveChanges();

        var bu = new PlanElement { PlanId = plan.Id, ParentId = root.Id, Code = "БУП.00", Name = "Базовые учебные предметы", TypeId = o.Id, TotalHours = 340, SortOrder = 0 };
        db.PlanElements.Add(bu);
        db.SaveChanges();

        var rus = new PlanElement { PlanId = plan.Id, ParentId = bu.Id, Code = "БУП.01", Name = "Русский язык", TypeId = o.Id, TotalHours = 170, SortOrder = 0 };
        var lit = new PlanElement { PlanId = plan.Id, ParentId = bu.Id, Code = "БУП.02", Name = "Литература", TypeId = o.Id, TotalHours = 170, SortOrder = 1 };
        db.PlanElements.AddRange(rus, lit);
        db.SaveChanges();

        db.SemesterHours.AddRange(
            new SemesterHour { ElementId = rus.Id, Semester = 1, Hours = 102 },
            new SemesterHour { ElementId = rus.Id, Semester = 2, Hours = 68 },
            new SemesterHour { ElementId = lit.Id, Semester = 1, Hours = 102 },
            new SemesterHour { ElementId = lit.Id, Semester = 2, Hours = 68 });
        db.AttestationForms.AddRange(
            new AttestationForm { ElementId = rus.Id, Semester = 2, Kind = AttestationKind.EXAM, Raw = "Э" },
            new AttestationForm { ElementId = lit.Id, Semester = 2, Kind = AttestationKind.DIFF_CREDIT, Raw = "ДЗ" });

        var opa = new PlanElement { PlanId = plan.Id, Code = "ОП.00", Name = "ОБЩЕПРОФЕССИОНАЛЬНЫЙ ЦИКЛ", TypeId = op.Id, TotalHours = 200, SortOrder = 1 };
        db.PlanElements.Add(opa);
        db.SaveChanges();

        db.SaveChanges();
    }
}
