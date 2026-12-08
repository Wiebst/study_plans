using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.Tokens;
using StudyPlans.Api.Data;
using StudyPlans.Api.Dtos;
using StudyPlans.Api.Models;

namespace StudyPlans.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IConfiguration _config;

    public AuthController(AppDbContext db, IConfiguration config)
    {
        _db = db;
        _config = config;
    }

    [AllowAnonymous]
    [HttpPost("login")]
    public IActionResult Login([FromBody] LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Login) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new { message = "Укажите логин и пароль" });

        var user = _db.Users.FirstOrDefault(u => u.Login == request.Login.Trim());
        if (user == null || !user.IsActive || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
            return Unauthorized(new { message = "Неверный логин или пароль" });

        var token = CreateToken(user);
        return Ok(new
        {
            accessToken = token,
            user = new { id = user.Id, login = user.Login, fullName = user.FullName, role = user.Role.ToString() }
        });
    }

    [HttpGet("me")]
    public IActionResult Me()
    {
        var id = User.UserId();
        var user = _db.Users.FirstOrDefault(u => u.Id == id);
        if (user == null) return Unauthorized();
        return Ok(new { id = user.Id, login = user.Login, fullName = user.FullName, role = user.Role.ToString() });
    }

    private string CreateToken(User user)
    {
        var key = Environment.GetEnvironmentVariable("JWT_SECRET")
                  ?? _config["Jwt:Key"]
                  ?? "dev-secret-change-me-study-plans";

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.Name, user.Login),
            new(ClaimTypes.Role, user.Role.ToString())
        };

        var creds = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),
            SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            claims: claims,
            expires: DateTime.UtcNow.AddDays(7),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}

public static class ClaimsExtensions
{
    public static int UserId(this ClaimsPrincipal principal)
    {
        var value = principal.FindFirstValue(ClaimTypes.NameIdentifier)
                    ?? principal.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return int.TryParse(value, out var id) ? id : 0;
    }
}
