using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using StudyPlans.Api.Data;
using StudyPlans.Api.Dtos;

namespace StudyPlans.Api.Controllers;

[ApiController]
[Route("api/dictionaries")]
public class DictionariesController : ControllerBase
{
    private readonly AppDbContext _db;

    public DictionariesController(AppDbContext db) => _db = db;

    [HttpGet]
    public IActionResult GetAll()
    {
        var types = _db.ElementTypes
            .Include(t => t.Elements)
            .OrderBy(t => t.SortOrder).ThenBy(t => t.Id)
            .Select(t => new
            {
                id = t.Id,
                code = t.Code,
                name = t.Name,
                sortOrder = t.SortOrder,
                usedCount = t.Elements.Count
            })
            .ToList();

        var subtypes = _db.ElementSubtypes
            .Include(s => s.Elements)
            .OrderBy(s => s.SortOrder).ThenBy(s => s.Id)
            .Select(s => new
            {
                id = s.Id,
                typeId = s.TypeId,
                code = s.Code,
                name = s.Name,
                sortOrder = s.SortOrder,
                usedCount = s.Elements.Count
            })
            .ToList();

        return Ok(new { types, subtypes });
    }

    [Authorize(Roles = "ADMIN")]
    [HttpPost("types")]
    public IActionResult CreateType([FromBody] TypeRequest request)
    {
        var type = new Models.ElementType
        {
            Code = request.Code.Trim(),
            Name = request.Name.Trim(),
            SortOrder = request.SortOrder ?? 0
        };
        _db.ElementTypes.Add(type);
        _db.SaveChanges();
        return Ok(new { id = type.Id, code = type.Code, name = type.Name, sortOrder = type.SortOrder });
    }

    [Authorize(Roles = "ADMIN")]
    [HttpPatch("types/{id:int}")]
    public IActionResult UpdateType(int id, [FromBody] TypeRequest request)
    {
        var type = _db.ElementTypes.FirstOrDefault(t => t.Id == id);
        if (type == null) return NotFound(new { message = "Тип не найден" });
        if (request.Code.Length > 0) type.Code = request.Code.Trim();
        if (request.Name.Length > 0) type.Name = request.Name.Trim();
        if (request.SortOrder.HasValue) type.SortOrder = request.SortOrder.Value;
        _db.SaveChanges();
        return Ok(new { id = type.Id, code = type.Code, name = type.Name, sortOrder = type.SortOrder });
    }

    [Authorize(Roles = "ADMIN")]
    [HttpDelete("types/{id:int}")]
    public IActionResult RemoveType(int id)
    {
        var type = _db.ElementTypes.FirstOrDefault(t => t.Id == id);
        if (type == null) return NotFound(new { message = "Тип не найден" });
        if (_db.PlanElements.Any(e => e.TypeId == id))
            return BadRequest(new { message = "Тип используется в учебных планах, удаление невозможно" });
        _db.ElementTypes.Remove(type);
        _db.SaveChanges();
        return Ok(new { ok = true });
    }

    [Authorize(Roles = "ADMIN")]
    [HttpPost("subtypes")]
    public IActionResult CreateSubtype([FromBody] SubtypeRequest request)
    {
        if (!_db.ElementTypes.Any(t => t.Id == request.TypeId))
            return NotFound(new { message = "Тип не найден" });

        var subtype = new Models.ElementSubtype
        {
            TypeId = request.TypeId,
            Code = request.Code.Trim(),
            Name = request.Name.Trim(),
            SortOrder = request.SortOrder ?? 0
        };
        _db.ElementSubtypes.Add(subtype);
        _db.SaveChanges();
        return Ok(new { id = subtype.Id, typeId = subtype.TypeId, code = subtype.Code, name = subtype.Name });
    }

    [Authorize(Roles = "ADMIN")]
    [HttpPatch("subtypes/{id:int}")]
    public IActionResult UpdateSubtype(int id, [FromBody] SubtypeRequest request)
    {
        var subtype = _db.ElementSubtypes.FirstOrDefault(s => s.Id == id);
        if (subtype == null) return NotFound(new { message = "Подтип не найден" });
        if (request.TypeId > 0) subtype.TypeId = request.TypeId;
        if (request.Code.Length > 0) subtype.Code = request.Code.Trim();
        if (request.Name.Length > 0) subtype.Name = request.Name.Trim();
        if (request.SortOrder.HasValue) subtype.SortOrder = request.SortOrder.Value;
        _db.SaveChanges();
        return Ok(new { id = subtype.Id, typeId = subtype.TypeId, code = subtype.Code, name = subtype.Name });
    }

    [Authorize(Roles = "ADMIN")]
    [HttpDelete("subtypes/{id:int}")]
    public IActionResult RemoveSubtype(int id)
    {
        var subtype = _db.ElementSubtypes.FirstOrDefault(s => s.Id == id);
        if (subtype == null) return NotFound(new { message = "Подтип не найден" });
        if (_db.PlanElements.Any(e => e.SubtypeId == id))
            return BadRequest(new { message = "Подтип используется в учебных планах, удаление невозможно" });
        _db.ElementSubtypes.Remove(subtype);
        _db.SaveChanges();
        return Ok(new { ok = true });
    }
}
