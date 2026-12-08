using System.Text.Json;

namespace StudyPlans.Api.Models;

public enum Role { ADMIN, EDITOR, VIEWER }

public enum AttestationKind
{
    EXAM,
    DIFF_CREDIT,
    COMPLEX_DIFF_CREDIT,
    COMPLEX_EXAM,
    MODULE_EXAM,
    CREDIT,
    CREDIT_GRADED,
    DEFENSE,
    OTHER
}

public class User
{
    public int Id { get; set; }
    public string Login { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string FullName { get; set; } = "";
    public Role Role { get; set; } = Role.EDITOR;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class ElementType
{
    public int Id { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public int SortOrder { get; set; }
    public List<ElementSubtype> Subtypes { get; set; } = new();
    public List<PlanElement> Elements { get; set; } = new();
}

public class ElementSubtype
{
    public int Id { get; set; }
    public int TypeId { get; set; }
    public ElementType Type { get; set; } = null!;
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public int SortOrder { get; set; }
    public List<PlanElement> Elements { get; set; } = new();
}

public class StudyPlan
{
    public int Id { get; set; }
    public string Specialty { get; set; } = "";
    public string AcademicYear { get; set; } = "";
    public bool IsArchived { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public List<PlanElement> Elements { get; set; } = new();
}

public class PlanElement
{
    public int Id { get; set; }
    public int PlanId { get; set; }
    public StudyPlan Plan { get; set; } = null!;
    public int? ParentId { get; set; }
    public PlanElement? Parent { get; set; }
    public List<PlanElement> Children { get; set; } = new();
    public int? TypeId { get; set; }
    public ElementType? Type { get; set; }
    public int? SubtypeId { get; set; }
    public ElementSubtype? Subtype { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public int TotalHours { get; set; }
    public int SortOrder { get; set; }
    public List<SemesterHour> SemesterHours { get; set; } = new();
    public List<AttestationForm> Attestations { get; set; } = new();
}

public class SemesterHour
{
    public int Id { get; set; }
    public int ElementId { get; set; }
    public PlanElement Element { get; set; } = null!;
    public int Semester { get; set; }
    public int Hours { get; set; }
}

public class AttestationForm
{
    public int Id { get; set; }
    public int ElementId { get; set; }
    public PlanElement Element { get; set; } = null!;
    public int Semester { get; set; }
    public AttestationKind Kind { get; set; }
    public string? Raw { get; set; }
}

public class ChangeLog
{
    public int Id { get; set; }
    public int? UserId { get; set; }
    public User? User { get; set; }
    public int? PlanId { get; set; }
    public StudyPlan? Plan { get; set; }
    public string Entity { get; set; } = "";
    public int? EntityId { get; set; }
    public string Action { get; set; } = "";
    public JsonDocument? Details { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class UploadedFile
{
    public int Id { get; set; }
    public int PlanId { get; set; }
    public StudyPlan Plan { get; set; } = null!;
    public string FileName { get; set; } = "";
    public int Size { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
