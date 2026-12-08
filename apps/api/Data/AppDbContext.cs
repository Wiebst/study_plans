using Microsoft.EntityFrameworkCore;
using StudyPlans.Api.Models;

namespace StudyPlans.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<ElementType> ElementTypes => Set<ElementType>();
    public DbSet<ElementSubtype> ElementSubtypes => Set<ElementSubtype>();
    public DbSet<StudyPlan> StudyPlans => Set<StudyPlan>();
    public DbSet<PlanElement> PlanElements => Set<PlanElement>();
    public DbSet<SemesterHour> SemesterHours => Set<SemesterHour>();
    public DbSet<AttestationForm> AttestationForms => Set<AttestationForm>();
    public DbSet<ChangeLog> ChangeLogs => Set<ChangeLog>();
    public DbSet<UploadedFile> UploadedFiles => Set<UploadedFile>();

    protected override void OnModelCreating(ModelBuilder mb)
    {
        mb.Entity<User>(e =>
        {
            e.HasIndex(x => x.Login).IsUnique();
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Login).HasMaxLength(100);
            e.Property(x => x.FullName).HasMaxLength(200);
        });

        mb.Entity<ElementType>(e =>
        {
            e.Property(x => x.Code).HasMaxLength(50);
            e.Property(x => x.Name).HasMaxLength(255);
        });

        mb.Entity<ElementSubtype>(e =>
        {
            e.Property(x => x.Code).HasMaxLength(50);
            e.Property(x => x.Name).HasMaxLength(255);
            e.HasOne(x => x.Type).WithMany(t => t.Subtypes).HasForeignKey(x => x.TypeId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<StudyPlan>(e =>
        {
            e.Property(x => x.Specialty).HasMaxLength(300);
            e.Property(x => x.AcademicYear).HasMaxLength(20);
        });

        mb.Entity<PlanElement>(e =>
        {
            e.Property(x => x.Code).HasMaxLength(50);
            e.Property(x => x.Name).HasMaxLength(500);
            e.HasIndex(x => new { x.PlanId, x.Code }).IsUnique();
            e.HasOne(x => x.Plan).WithMany(p => p.Elements).HasForeignKey(x => x.PlanId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Parent).WithMany(p => p.Children).HasForeignKey(x => x.ParentId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Type).WithMany(t => t.Elements).HasForeignKey(x => x.TypeId)
                .OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.Subtype).WithMany(t => t.Elements).HasForeignKey(x => x.SubtypeId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        mb.Entity<SemesterHour>(e =>
        {
            e.HasIndex(x => new { x.ElementId, x.Semester }).IsUnique();
            e.HasOne(x => x.Element).WithMany(p => p.SemesterHours).HasForeignKey(x => x.ElementId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<AttestationForm>(e =>
        {
            e.HasIndex(x => new { x.ElementId, x.Semester }).IsUnique();
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(30);
            e.HasOne(x => x.Element).WithMany(p => p.Attestations).HasForeignKey(x => x.ElementId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<ChangeLog>(e =>
        {
            e.Property(x => x.Details).HasColumnType("jsonb");
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.Plan).WithMany().HasForeignKey(x => x.PlanId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.PlanId, x.CreatedAt });
        });

        mb.Entity<UploadedFile>(e =>
        {
            e.HasOne(x => x.Plan).WithMany().HasForeignKey(x => x.PlanId).OnDelete(DeleteBehavior.Cascade);
        });

        base.OnModelCreating(mb);
    }
}
