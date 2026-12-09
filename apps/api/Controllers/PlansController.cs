using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using StudyPlans.Api.Data;
using StudyPlans.Api.Dtos;
using StudyPlans.Api.Models;
using StudyPlans.Api.Services;

namespace StudyPlans.Api.Controllers;

public class ImportForm
{
    public IFormFile? File { get; set; }
    public string? Specialty { get; set; }
    public string? AcademicYear { get; set; }
}

[ApiController]
[Route("api/plans")]
public class PlansController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly XlsxService _xlsx;
    private readonly AuditService _audit;

    public PlansController(AppDbContext db, XlsxService xlsx, AuditService audit)
    {
        _db = db;
        _xlsx = xlsx;
        _audit = audit;
    }

    // ------------------------------------------------------------------ список и карточка
    [HttpGet]
    public IActionResult List([FromQuery] string? search, [FromQuery] string? year, [FromQuery] string? archived)
    {
        var query = _db.StudyPlans.AsNoTracking().AsQueryable();

        if (archived == "true") query = query.Where(p => p.IsArchived);
        else if (archived == "false") query = query.Where(p => !p.IsArchived);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(p => p.Specialty.ToLower().Contains(s));
        }
        if (!string.IsNullOrWhiteSpace(year))
        {
            var y = year.Trim();
            query = query.Where(p => p.AcademicYear.Contains(y));
        }

        var plans = query.OrderByDescending(p => p.UpdatedAt)
            .Select(p => new
            {
                id = p.Id,
                specialty = p.Specialty,
                academicYear = p.AcademicYear,
                isArchived = p.IsArchived,
                createdAt = p.CreatedAt,
                updatedAt = p.UpdatedAt,
                elementsCount = p.Elements.Count
            })
            .ToList();

        return Ok(plans);
    }

    [HttpGet("{id:int}")]
    public IActionResult Get(int id)
    {
        var plan = _db.StudyPlans
            .AsNoTracking()
            .Include(p => p.Elements).ThenInclude(e => e.SemesterHours)
            .Include(p => p.Elements).ThenInclude(e => e.Attestations)
            .Include(p => p.Elements).ThenInclude(e => e.Type)
            .Include(p => p.Elements).ThenInclude(e => e.Subtype)
            .AsSplitQuery()
            .FirstOrDefault(p => p.Id == id);

        if (plan == null) return NotFound(new { message = "Учебный план не найден" });

        return Ok(new
        {
            id = plan.Id,
            specialty = plan.Specialty,
            academicYear = plan.AcademicYear,
            isArchived = plan.IsArchived,
            createdAt = plan.CreatedAt,
            updatedAt = plan.UpdatedAt,
            elements = plan.Elements.OrderBy(e => e.SortOrder).ThenBy(e => e.Id).Select(MapElement)
        });
    }

    private static object MapElement(PlanElement e) => new
    {
        id = e.Id,
        parentId = e.ParentId,
        code = e.Code,
        name = e.Name,
        typeId = e.TypeId,
        subtypeId = e.SubtypeId,
        type = e.Type == null ? (object?)null : new { id = e.Type.Id, code = e.Type.Code, name = e.Type.Name },
        subtype = e.Subtype == null ? (object?)null : new { id = e.Subtype.Id, code = e.Subtype.Code, name = e.Subtype.Name },
        totalHours = e.TotalHours,
        sortOrder = e.SortOrder,
        hours = e.SemesterHours.OrderBy(h => h.Semester).Select(h => new { semester = h.Semester, hours = h.Hours }),
        attestations = e.Attestations.OrderBy(a => a.Semester)
            .Select(a => new { semester = a.Semester, kind = a.Kind.ToString(), raw = a.Raw })
    };

    // ------------------------------------------------------------------ CRUD плана
    [Authorize(Roles = "ADMIN,EDITOR")]
    [HttpPost]
    public IActionResult Create([FromBody] PlanCreateRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Specialty))
            return BadRequest(new { message = "Укажите специальность" });
        if (string.IsNullOrWhiteSpace(request.AcademicYear))
            return BadRequest(new { message = "Укажите учебный год" });

        var plan = new StudyPlan
        {
            Specialty = request.Specialty.Trim(),
            AcademicYear = request.AcademicYear.Trim()
        };
        _db.StudyPlans.Add(plan);
        _db.SaveChanges();
        Log(plan.Id, "plan", plan.Id, "create", new { specialty = plan.Specialty });
        return Ok(new { id = plan.Id });
    }

    [Authorize(Roles = "ADMIN,EDITOR")]
    [HttpPatch("{id:int}")]
    public IActionResult Update(int id, [FromBody] PlanPatchRequest request)
    {
        var plan = _db.StudyPlans.FirstOrDefault(p => p.Id == id);
        if (plan == null) return NotFound(new { message = "Учебный план не найден" });

        if (request.Specialty != null) plan.Specialty = request.Specialty.Trim();
        if (request.AcademicYear != null) plan.AcademicYear = request.AcademicYear.Trim();
        if (request.IsArchived.HasValue) plan.IsArchived = request.IsArchived.Value;
        plan.UpdatedAt = DateTime.UtcNow;
        _db.SaveChanges();
        Log(id, "plan", id, "update", new { request.Specialty, request.AcademicYear, request.IsArchived });

        return Ok(new
        {
            id = plan.Id,
            specialty = plan.Specialty,
            academicYear = plan.AcademicYear,
            isArchived = plan.IsArchived
        });
    }

    [Authorize(Roles = "ADMIN,EDITOR")]
    [HttpDelete("{id:int}")]
    public IActionResult Delete(int id)
    {
        var plan = _db.StudyPlans.FirstOrDefault(p => p.Id == id);
        if (plan == null) return NotFound(new { message = "Учебный план не найден" });

        _db.StudyPlans.Remove(plan);
        _db.SaveChanges();
        Log(null, "plan", id, "delete", null);
        return Ok(new { ok = true });
    }

    [Authorize(Roles = "ADMIN,EDITOR")]
    [HttpPost("{id:int}/copy")]
    public IActionResult Copy(int id)
    {
        var source = _db.StudyPlans
            .AsNoTracking()
            .Include(p => p.Elements).ThenInclude(e => e.SemesterHours)
            .Include(p => p.Elements).ThenInclude(e => e.Attestations)
            .AsSplitQuery()
            .FirstOrDefault(p => p.Id == id);
        if (source == null) return NotFound(new { message = "Учебный план не найден" });

        var copy = new StudyPlan { Specialty = source.Specialty, AcademicYear = source.AcademicYear };
        _db.StudyPlans.Add(copy);
        _db.SaveChanges();

        var map = new Dictionary<int, int>();
        foreach (var el in source.Elements.OrderBy(e => e.Id))
        {
            int? parentId = null;
            if (el.ParentId.HasValue && map.TryGetValue(el.ParentId.Value, out var pid)) parentId = pid;

            var clone = new PlanElement
            {
                PlanId = copy.Id,
                ParentId = parentId,
                Code = el.Code,
                Name = el.Name,
                TypeId = el.TypeId,
                SubtypeId = el.SubtypeId,
                TotalHours = el.TotalHours,
                SortOrder = el.SortOrder
            };
            _db.PlanElements.Add(clone);
            _db.SaveChanges();
            map[el.Id] = clone.Id;

            foreach (var h in el.SemesterHours)
                _db.SemesterHours.Add(new SemesterHour { ElementId = clone.Id, Semester = h.Semester, Hours = h.Hours });
            foreach (var f in el.Attestations)
                _db.AttestationForms.Add(new AttestationForm { ElementId = clone.Id, Semester = f.Semester, Kind = f.Kind, Raw = f.Raw });
        }
        _db.SaveChanges();

        Log(copy.Id, "plan", copy.Id, "copy", new { from = id });
        return Ok(new { id = copy.Id });
    }

    [HttpGet("{id:int}/history")]
    public IActionResult History(int id)
    {
        var logs = _db.ChangeLogs
            .AsNoTracking()
            .Where(l => l.PlanId == id)
            .OrderByDescending(l => l.CreatedAt)
            .Take(200)
            .Select(l => new
            {
                id = l.Id,
                userId = l.UserId,
                entity = l.Entity,
                entityId = l.EntityId,
                action = l.Action,
                details = l.Details,
                createdAt = l.CreatedAt,
                user = l.User == null ? null : new { fullName = l.User.FullName, login = l.User.Login }
            })
            .ToList();

        return Ok(logs);
    }

    // ------------------------------------------------------------------ элементы
    [Authorize(Roles = "ADMIN,EDITOR")]
    [HttpPost("{id:int}/elements")]
    public IActionResult AddElement(int id, [FromBody] ElementCreateRequest request)
    {
        var plan = _db.StudyPlans.FirstOrDefault(p => p.Id == id);
        if (plan == null) return NotFound(new { message = "Учебный план не найден" });
        if (string.IsNullOrWhiteSpace(request.Code) || string.IsNullOrWhiteSpace(request.Name))
            return BadRequest(new { message = "Укажите шифр и наименование" });

        PlanElement? parent = null;
        if (request.ParentId.HasValue)
        {
            parent = _db.PlanElements.FirstOrDefault(e => e.Id == request.ParentId.Value);
            if (parent == null || parent.PlanId != id)
                return BadRequest(new { message = "Родительский элемент относится к другому плану" });
        }

        var sortOrder = _db.PlanElements
            .Where(e => e.PlanId == id && e.ParentId == request.ParentId)
            .Select(e => (int?)e.SortOrder).Max() ?? -1;

        var element = new PlanElement
        {
            PlanId = id,
            ParentId = request.ParentId,
            Code = request.Code.Trim(),
            Name = request.Name.Trim(),
            TypeId = request.TypeId ?? parent?.TypeId,
            SubtypeId = request.SubtypeId ?? parent?.SubtypeId,
            TotalHours = 0,
            SortOrder = sortOrder + 1
        };

        try
        {
            _db.PlanElements.Add(element);
            _db.SaveChanges();
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return BadRequest(new { message = "Шифр уже используется в этом учебном плане" });
        }

        plan.UpdatedAt = DateTime.UtcNow;
        _db.SaveChanges();
        RecalcParentHours(_db, id);
        Log(id, "element", element.Id, "create", new { code = element.Code });

        return Ok(new
        {
            id = element.Id,
            parentId = element.ParentId,
            code = element.Code,
            name = element.Name,
            totalHours = element.TotalHours,
            sortOrder = element.SortOrder
        });
    }

    // ------------------------------------------------------------------ импорт / экспорт
    [Authorize(Roles = "ADMIN,EDITOR")]
    [HttpPost("import")]
    [RequestSizeLimit(50_000_000)]
    public IActionResult Import([FromForm] ImportForm form)
    {
        if (form.File == null || form.File.Length == 0)
            return BadRequest(new { message = "Файл не загружен" });
        if (!form.File.FileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { message = "Поддерживается только формат .xlsx" });

        ParsedPlan parsed;
        try
        {
            using var stream = form.File.OpenReadStream();
            parsed = _xlsx.Parse(stream);
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }

        var plan = new StudyPlan
        {
            Specialty = string.IsNullOrWhiteSpace(form.Specialty) ? parsed.Specialty : form.Specialty!.Trim(),
            AcademicYear = string.IsNullOrWhiteSpace(form.AcademicYear) ? parsed.AcademicYear : form.AcademicYear!.Trim()
        };
        _db.StudyPlans.Add(plan);
        _db.SaveChanges();

        try
        {
            var typeIds = new Dictionary<string, int>();
            var subtypeIds = new Dictionary<string, int>();

            foreach (var row in parsed.Rows)
            {
                if (row.TypeCode != null && !typeIds.ContainsKey(row.TypeCode))
                {
                    var type = _db.ElementTypes.FirstOrDefault(t => t.Code == row.TypeCode);
                    if (type == null)
                    {
                        type = new ElementType
                        {
                            Code = row.TypeCode,
                            Name = CleanTypeName(row.Name),
                            SortOrder = typeIds.Count
                        };
                        _db.ElementTypes.Add(type);
                        _db.SaveChanges();
                    }
                    typeIds[row.TypeCode] = type.Id;
                }

                if (row.SubtypeCode != null && !subtypeIds.ContainsKey(row.SubtypeCode))
                {
                    var subtype = _db.ElementSubtypes.FirstOrDefault(s => s.Code == row.SubtypeCode);
                    if (subtype == null)
                    {
                        subtype = new ElementSubtype
                        {
                            Code = row.SubtypeCode,
                            Name = row.Name,
                            TypeId = typeIds.TryGetValue(row.TypeCode ?? "", out var tid) ? tid : 0,
                            SortOrder = subtypeIds.Count
                        };
                        _db.ElementSubtypes.Add(subtype);
                        _db.SaveChanges();
                    }
                    subtypeIds[row.SubtypeCode] = subtype.Id;
                }
            }

            var idByCode = new Dictionary<string, int>();
            var counters = new Dictionary<string, int>();
            var created = 0;

            foreach (var row in parsed.Rows)
            {
                int? parentId = null;
                if (row.ParentCode != null && idByCode.TryGetValue(row.ParentCode, out var pid)) parentId = pid;

                var key = parentId?.ToString() ?? "root";
                counters.TryGetValue(key, out var order);

                var code = row.Code;
                if (idByCode.ContainsKey(code)) code = $"{code}-{created + 1}";

                var element = new PlanElement
                {
                    PlanId = plan.Id,
                    ParentId = parentId,
                    Code = code,
                    Name = row.Name,
                    TypeId = row.TypeCode != null && typeIds.TryGetValue(row.TypeCode, out var t) ? t : null,
                    SubtypeId = row.SubtypeCode != null && subtypeIds.TryGetValue(row.SubtypeCode, out var st) ? st : null,
                    TotalHours = row.TotalHours,
                    SortOrder = order
                };
                _db.PlanElements.Add(element);
                _db.SaveChanges();
                counters[key] = order + 1;
                idByCode[row.Code] = element.Id;
                created++;

                for (var i = 0; i < 8; i++)
                {
                    if (row.Hours[i] > 0)
                        _db.SemesterHours.Add(new SemesterHour { ElementId = element.Id, Semester = i + 1, Hours = row.Hours[i] });
                }

                // по предмету допускается только одна форма аттестации — берём первую по семестру;
                // разделам и циклам (шифр оканчивается на .00) аттестация не назначается
                var isSectionRow = row.Code.Trim().EndsWith(".00");
                var singleForm = isSectionRow ? default : row.Forms.OrderBy(f => f.Semester).FirstOrDefault();
                if (singleForm != default)
                    _db.AttestationForms.Add(new AttestationForm
                    {
                        ElementId = element.Id,
                        Semester = singleForm.Semester,
                        Kind = singleForm.Kind,
                        Raw = singleForm.Raw
                    });

                _db.SaveChanges();
            }

            RecalcParentHours(_db, plan.Id);

            _db.UploadedFiles.Add(new UploadedFile
            {
                PlanId = plan.Id,
                FileName = form.File.FileName,
                Size = (int)form.File.Length
            });
            _db.SaveChanges();

            Log(plan.Id, "plan", plan.Id, "import", new { file = form.File.FileName, rows = created });

            return Ok(new
            {
                planId = plan.Id,
                elementsCount = created,
                specialty = plan.Specialty,
                academicYear = plan.AcademicYear,
                warnings = parsed.Warnings.Take(20)
            });
        }
        catch (Exception ex)
        {
            _db.StudyPlans.Remove(plan);
            _db.SaveChanges();
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("{id:int}/export")]
    public IActionResult Export(int id)
    {
        var plan = _db.StudyPlans
            .AsNoTracking()
            .Include(p => p.Elements).ThenInclude(e => e.SemesterHours)
            .Include(p => p.Elements).ThenInclude(e => e.Attestations)
            .AsSplitQuery()
            .FirstOrDefault(p => p.Id == id);
        if (plan == null) return NotFound(new { message = "Учебный план не найден" });

        var ordered = FlattenTree(plan.Elements.ToList());
        var bytes = _xlsx.Build(plan, ordered, XlsxService.KindLabel);
        var safe = string.Join("_", plan.Specialty.Split(Path.GetInvalidFileNameChars()));

        return File(
            bytes,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            $"Учебный план {plan.AcademicYear} {safe}.xlsx");
    }

    // ------------------------------------------------------------------ вспомогательное
    internal static List<PlanElement> FlattenTree(List<PlanElement> elements)
    {
        var byParent = elements.GroupBy(e => e.ParentId ?? 0).ToDictionary(g => g.Key, g => g.OrderBy(e => e.SortOrder).ThenBy(e => e.Id).ToList());
        var result = new List<PlanElement>();

        void Walk(int parentId)
        {
            if (!byParent.TryGetValue(parentId, out var children)) return;
            foreach (var child in children)
            {
                result.Add(child);
                Walk(child.Id);
            }
        }

        Walk(0);
        return result;
    }

    /// <summary>
    /// Пересчитывает часы по семестрам и общую нагрузку для всех разделов плана
    /// как сумму дочерних элементов. Вызывается после любого изменения часов,
    /// создания, удаления или перемещения элемента.
    /// </summary>
    internal static void RecalcParentHours(AppDbContext db, int planId)
    {
        var elements = db.PlanElements
            .Include(e => e.SemesterHours)
            .Where(e => e.PlanId == planId)
            .ToList();

        var byParent = elements.GroupBy(e => e.ParentId ?? 0).ToDictionary(g => g.Key, g => g.ToList());
        var byId = elements.ToDictionary(e => e.Id);
        var updates = new List<(int Id, int[] Hours, int Total)>();

        (int[] Hours, int Total) Compute(PlanElement el)
        {
            if (!byParent.TryGetValue(el.Id, out var kids) || kids.Count == 0)
            {
                var own = new int[8];
                foreach (var h in el.SemesterHours)
                    if (h.Semester is >= 1 and <= 8) own[h.Semester - 1] = h.Hours;

                // общая нагрузка предмета = сумма его часов по семестрам
                var ownTotal = own.Sum();
                if (el.TotalHours != ownTotal) el.TotalHours = ownTotal;
                return (own, ownTotal);
            }

            var sum = new int[8];
            var total = 0;
            foreach (var kid in kids)
            {
                var kidResult = Compute(kid);
                for (var i = 0; i < 8; i++) sum[i] += kidResult.Hours[i];
                total += kidResult.Total;
            }

            updates.Add((el.Id, sum, total));
            return (sum, total);
        }

        foreach (var root in byParent.TryGetValue(0, out var r) ? r : new List<PlanElement>())
            Compute(root);

        foreach (var (id, hours, total) in updates)
        {
            var existing = db.SemesterHours.Where(h => h.ElementId == id).ToList();
            var current = existing.ToDictionary(h => h.Semester, h => h.Hours);

            var same = true;
            for (var i = 0; i < 8; i++)
            {
                var value = hours[i] > 0 ? hours[i] : 0;
                var old = current.TryGetValue(i + 1, out var v) ? v : 0;
                if (value != old) { same = false; break; }
            }

            if (!same)
            {
                db.SemesterHours.RemoveRange(existing);
                for (var i = 0; i < 8; i++)
                    if (hours[i] > 0)
                        db.SemesterHours.Add(new SemesterHour { ElementId = id, Semester = i + 1, Hours = hours[i] });
            }

            if (byId.TryGetValue(id, out var el) && el.TotalHours != total) el.TotalHours = total;
        }
        db.SaveChanges();
    }

    private static string CleanTypeName(string name) => name.Length > 120 ? name[..120] : name;

    internal static bool IsUniqueViolation(DbUpdateException ex)
        => ex.InnerException is Npgsql.PostgresException pg && pg.SqlState == "23505";

    private void Log(int? planId, string entity, int? entityId, string action, object? details)
        => _audit.Log(User.UserId(), planId, entity, entityId, action, details);
}

[ApiController]
[Route("api/elements")]
[Authorize(Roles = "ADMIN,EDITOR")]
public class ElementsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly AuditService _audit;

    public ElementsController(AppDbContext db, AuditService audit)
    {
        _db = db;
        _audit = audit;
    }

    [HttpPatch("{id:int}")]
    public IActionResult Update(int id, [FromBody] ElementPatchRequest request)
    {
        var element = _db.PlanElements.FirstOrDefault(e => e.Id == id);
        if (element == null) return NotFound(new { message = "Элемент не найден" });

        if (request.ParentId.HasValue)
        {
            int? newParentId = request.ParentId.Value.ValueKind == JsonValueKind.Null
                ? null
                : request.ParentId.Value.GetInt32();

            if (newParentId.HasValue)
            {
                if (newParentId.Value == id)
                    return BadRequest(new { message = "Нельзя переместить элемент внутрь самого себя" });

                var parent = _db.PlanElements.FirstOrDefault(e => e.Id == newParentId.Value);
                if (parent == null || parent.PlanId != element.PlanId)
                    return BadRequest(new { message = "Родительский элемент относится к другому плану" });

                var cursor = parent;
                var guard = 0;
                while (cursor != null && guard++ < 100)
                {
                    if (cursor.Id == id)
                        return BadRequest(new { message = "Нельзя переместить элемент внутрь самого себя или своего потомка" });
                    cursor = cursor.ParentId.HasValue ? _db.PlanElements.FirstOrDefault(e => e.Id == cursor.ParentId.Value) : null;
                }
            }

            element.ParentId = newParentId;
        }

        if (request.Code != null) element.Code = request.Code.Trim();
        if (request.Name != null) element.Name = request.Name.Trim();
        if (request.SortOrder.HasValue) element.SortOrder = request.SortOrder.Value;
        if (request.TypeId.HasValue) element.TypeId = request.TypeId;
        if (request.SubtypeId.HasValue) element.SubtypeId = request.SubtypeId;

        try
        {
            _db.SaveChanges();
        }
        catch (DbUpdateException ex) when (PlansController.IsUniqueViolation(ex))
        {
            return BadRequest(new { message = "Шифр уже используется в этом учебном плане" });
        }

        // суммы меняются только при перемещении элемента; переименование не требует пересчёта
        if (request.ParentId.HasValue)
            PlansController.RecalcParentHours(_db, element.PlanId);

        _audit.Log(User.UserId(), element.PlanId, "element", element.Id, "update", new
        {
            code = element.Code,
            name = element.Name,
            parentId = element.ParentId,
            sortOrder = element.SortOrder
        });

        return Ok(new { id = element.Id, code = element.Code, name = element.Name, parentId = element.ParentId });
    }

    [HttpDelete("{id:int}")]
    public IActionResult Delete(int id)
    {
        var element = _db.PlanElements.FirstOrDefault(e => e.Id == id);
        if (element == null) return NotFound(new { message = "Элемент не найден" });
        var planId = element.PlanId;
        var code = element.Code;
        _db.PlanElements.Remove(element);
        _db.SaveChanges();
        PlansController.RecalcParentHours(_db, planId);
        _audit.Log(User.UserId(), planId, "element", id, "delete", new { code });
        return Ok(new { ok = true });
    }

    [HttpPut("{id:int}/hours")]
    public IActionResult SaveHours(int id, [FromBody] HoursRequest request)
    {
        var element = _db.PlanElements.FirstOrDefault(e => e.Id == id);
        if (element == null) return NotFound(new { message = "Элемент не найден" });

        foreach (var item in request.Hours)
        {
            if (item.Semester is < 1 or > 8) return BadRequest(new { message = "Семестр должен быть от 1 до 8" });
            if (item.Hours is < 0 or > 5000) return BadRequest(new { message = "Некорректное количество часов" });
        }

        foreach (var item in request.Hours)
        {
            var existing = _db.SemesterHours.FirstOrDefault(h => h.ElementId == id && h.Semester == item.Semester);
            if (item.Hours > 0)
            {
                if (existing == null)
                    _db.SemesterHours.Add(new SemesterHour { ElementId = id, Semester = item.Semester, Hours = item.Hours });
                else
                    existing.Hours = item.Hours;
            }
            else if (existing != null)
            {
                _db.SemesterHours.Remove(existing);
            }
        }
        _db.SaveChanges();
        PlansController.RecalcParentHours(_db, element.PlanId);

        var hours = _db.SemesterHours.Where(h => h.ElementId == id).OrderBy(h => h.Semester)
            .Select(h => new { semester = h.Semester, hours = h.Hours }).ToList();
        return Ok(new { hours });
    }

    [HttpPut("{id:int}/attestation")]
    public IActionResult SaveAttestation(int id, [FromBody] AttestationRequest request)
    {
        var element = _db.PlanElements.FirstOrDefault(e => e.Id == id);
        if (element == null) return NotFound(new { message = "Элемент не найден" });

        foreach (var item in request.Forms)
            if (item.Semester is < 1 or > 8) return BadRequest(new { message = "Семестр должен быть от 1 до 8" });

        var isSection = element.Code.Trim().EndsWith(".00") || _db.PlanElements.Any(e => e.ParentId == id);
        if (isSection && request.Forms.Count > 0)
            return BadRequest(new { message = "Разделам и циклам аттестация не назначается" });

        var existing = _db.AttestationForms.Where(a => a.ElementId == id).ToList();
        _db.AttestationForms.RemoveRange(existing);

        // у предмета может быть только одна форма аттестации
        var form = request.Forms.OrderBy(f => f.Semester).FirstOrDefault();
        if (form != null)
        {
            var kind = Enum.TryParse<AttestationKind>(form.Kind, true, out var parsed) ? parsed : AttestationKind.OTHER;
            _db.AttestationForms.Add(new AttestationForm
            {
                ElementId = id,
                Semester = form.Semester,
                Kind = kind,
                Raw = form.Raw
            });
        }
        _db.SaveChanges();

        var attestations = _db.AttestationForms.Where(a => a.ElementId == id).OrderBy(a => a.Semester)
            .Select(a => new { semester = a.Semester, kind = a.Kind.ToString(), raw = a.Raw }).ToList();
        return Ok(new { attestations });
    }
}
