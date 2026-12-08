using System.Text.Json;
using StudyPlans.Api.Models;

namespace StudyPlans.Api.Dtos;

public record LoginRequest(string Login, string Password);

public record PlanCreateRequest(string Specialty, string AcademicYear);

public class PlanPatchRequest
{
    public string? Specialty { get; set; }
    public string? AcademicYear { get; set; }
    public bool? IsArchived { get; set; }
}

public class ElementCreateRequest
{
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public int? ParentId { get; set; }
    public int? TypeId { get; set; }
    public int? SubtypeId { get; set; }
    public int? TotalHours { get; set; }
}

public class ElementPatchRequest
{
    public string? Code { get; set; }
    public string? Name { get; set; }
    public int? TotalHours { get; set; }
    public int? SortOrder { get; set; }
    public int? TypeId { get; set; }
    public int? SubtypeId { get; set; }

    /// <summary>Присутствует в JSON — значит родителя нужно изменить (null = корень).</summary>
    public JsonElement? ParentId { get; set; }
}

public class HourItem
{
    public int Semester { get; set; }
    public int Hours { get; set; }
}

public class HoursRequest
{
    public List<HourItem> Hours { get; set; } = new();
}

public class FormItem
{
    public int Semester { get; set; }
    public string Kind { get; set; } = "";
    public string? Raw { get; set; }
}

public class AttestationRequest
{
    public List<FormItem> Forms { get; set; } = new();
}

public class UserCreateRequest
{
    public string Login { get; set; } = "";
    public string FullName { get; set; } = "";
    public string Password { get; set; } = "";
    public Role Role { get; set; } = Role.EDITOR;
}

public class UserPatchRequest
{
    public string? FullName { get; set; }
    public Role? Role { get; set; }
    public bool? IsActive { get; set; }
    public string? Password { get; set; }
}

public class TypeRequest
{
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public int? SortOrder { get; set; }
}

public class SubtypeRequest
{
    public int TypeId { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public int? SortOrder { get; set; }
}
