using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using StudyPlans.Api.Data;
using StudyPlans.Api.Models;
using StudyPlans.Api.Services;

var builder = WebApplication.CreateBuilder(args);

// ---------------------------------------------------------------- строка подключения
static string BuildConnectionString(IConfiguration config)
{
    var url = Environment.GetEnvironmentVariable("DATABASE_URL");
    if (!string.IsNullOrWhiteSpace(url) && url.StartsWith("postgres://") || url?.StartsWith("postgresql://") == true)
    {
        // postgresql://user:pass@host:port/db?schema=public
        var uri = new Uri(url!);
        var userInfo = uri.UserInfo.Split(':', 2);
        var db = uri.AbsolutePath.Trim('/');
        var sb = new StringBuilder();
        sb.Append($"Host={uri.Host};Port={(uri.Port > 0 ? uri.Port : 5432)};");
        sb.Append($"Database={db};Username={userInfo[0]};");
        sb.Append($"Password={(userInfo.Length > 1 ? userInfo[1] : "")};");
        return sb.ToString();
    }
    return config.GetConnectionString("Default")
           ?? "Host=localhost;Database=study_plans_net;Username=shylushal";
}

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(BuildConnectionString(builder.Configuration)));

builder.Services.AddControllers().AddJsonOptions(o =>
{
    o.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter());
});

var jwtKey = Environment.GetEnvironmentVariable("JWT_SECRET")
             ?? builder.Configuration["Jwt:Key"]
             ?? "dev-secret-change-me-study-plans";

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = false,
            ValidateAudience = false,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ClockSkew = TimeSpan.FromMinutes(1)
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.FallbackPolicy = new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build();
});

builder.Services.AddCors(options =>
{
    options.AddPolicy("web", policy => policy
        .WithOrigins("http://localhost:5173", "http://localhost:8080", "http://127.0.0.1:5173")
        .AllowAnyHeader()
        .AllowAnyMethod());
});

builder.Services.AddScoped<XlsxService>();
builder.Services.AddScoped<AuditService>();

var app = builder.Build();

app.UseCors("web");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

// ---------------------------------------------------------------- схема и начальные данные
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    for (var attempt = 1; attempt <= 10; attempt++)
    {
        try
        {
            db.Database.EnsureCreated();
            break;
        }
        catch (Exception ex) when (attempt < 10)
        {
            Console.WriteLine($"БД недоступна (попытка {attempt}): {ex.Message}");
            Thread.Sleep(3000);
        }
    }
    DbSeeder.Seed(db);
}

app.Run();
