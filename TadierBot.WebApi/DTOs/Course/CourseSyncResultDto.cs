namespace TadierBot.WebApi.DTOs.Course;

/// <summary>
/// Serverdagi videos papkasini baza bilan sinxronlash natijasi
/// </summary>
public class CourseSyncResultDto
{
    public int AddedCount { get; set; }
    public int ReactivatedCount { get; set; }
    public int DeactivatedCount { get; set; }
    public int TotalActiveCount { get; set; }
}
