using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using StudyPlans.Api.Data;
using StudyPlans.Api.Dtos;
using StudyPlans.Api.Models;

namespace StudyPlans.Api.Controllers;

[ApiController]
[Route("api/users")]
[Authorize(Roles = "ADMIN")]
public class UsersController : ControllerBase
{
    private readonly AppDbContext _db;

    public UsersController(AppDbContext db) => _db = db;

    [HttpGet]
    public IActionResult List()
    {
        var users = _db.Users.OrderBy(u => u.Id).ToList();
        return Ok(users.Select(u => new
        {
            id = u.Id,
            login = u.Login,
            fullName = u.FullName,
            role = u.Role.ToString(),
            isActive = u.IsActive,
            createdAt = u.CreatedAt
        }));
    }

    [HttpPost]
    public IActionResult Create([FromBody] UserCreateRequest request)
    {
        if (request.Login.Trim().Length < 3) return BadRequest(new { message = "Логин не короче 3 символов" });
        if (request.FullName.Trim().Length == 0) return BadRequest(new { message = "Укажите ФИО" });
        if (request.Password.Length < 5) return BadRequest(new { message = "Пароль не короче 5 символов" });
        if (_db.Users.Any(u => u.Login == request.Login.Trim()))
            return BadRequest(new { message = "Пользователь с таким логином уже существует" });

        var user = new User
        {
            Login = request.Login.Trim(),
            FullName = request.FullName.Trim(),
            Role = request.Role,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password)
        };
        _db.Users.Add(user);
        _db.SaveChanges();

        return Ok(new { id = user.Id, login = user.Login, fullName = user.FullName, role = user.Role.ToString() });
    }

    [HttpPatch("{id:int}")]
    public IActionResult Update(int id, [FromBody] UserPatchRequest request)
    {
        var user = _db.Users.FirstOrDefault(u => u.Id == id);
        if (user == null) return NotFound(new { message = "Пользователь не найден" });

        if (request.FullName != null) user.FullName = request.FullName;
        if (request.Role.HasValue) user.Role = request.Role.Value;
        if (request.IsActive.HasValue) user.IsActive = request.IsActive.Value;
        if (!string.IsNullOrWhiteSpace(request.Password)) user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password);

        _db.SaveChanges();
        return Ok(new
        {
            id = user.Id,
            login = user.Login,
            fullName = user.FullName,
            role = user.Role.ToString(),
            isActive = user.IsActive
        });
    }

    [HttpDelete("{id:int}")]
    public IActionResult Remove(int id)
    {
        var user = _db.Users.FirstOrDefault(u => u.Id == id);
        if (user == null) return NotFound(new { message = "Пользователь не найден" });
        user.IsActive = false;
        _db.SaveChanges();
        return Ok(new { ok = true });
    }
}
