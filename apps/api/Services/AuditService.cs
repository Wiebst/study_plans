using System.Text.Json;
using StudyPlans.Api.Data;
using StudyPlans.Api.Models;

namespace StudyPlans.Api.Services;

/// <summary>Запись действий пользователей в журнал изменений.</summary>
public class AuditService
{
    private readonly AppDbContext _db;

    public AuditService(AppDbContext db) => _db = db;

    public void Log(int userId, int? planId, string entity, int? entityId, string action, object? details = null)
    {
        _db.ChangeLogs.Add(new ChangeLog
        {
            UserId = userId == 0 ? null : userId,
            PlanId = planId,
            Entity = entity,
            EntityId = entityId,
            Action = action,
            Details = details == null ? null : JsonDocument.Parse(JsonSerializer.Serialize(details))
        });

        try
        {
            _db.SaveChanges();
        }
        catch
        {
            // журнал не должен ломать основную операцию
        }
    }
}
