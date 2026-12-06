namespace TadierBot.WebApi.DTOs.Course;

/// <summary>
/// Kurs darajalari ro'yxati uchun umumiy progress va metadata DTO
/// </summary>
public class CourseLevelSummaryDto
{
    public string Level { get; set; } = "A1";
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? TeacherName { get; set; }
    public int TotalVideos { get; set; }
    public int CompletedVideos { get; set; }
    public int ProgressPercent { get; set; }
}
