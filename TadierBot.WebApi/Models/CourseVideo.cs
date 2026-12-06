namespace TadierBot.WebApi.Models;

/// <summary>
/// Kurslar bo'limidagi video dars modeli
/// </summary>
public class CourseVideo
{
    public int Id { get; set; }
    public string Level { get; set; } = "A1";
    public string Title { get; set; } = string.Empty;
    public string FileName { get; set; } = string.Empty;
    public string VideoUrl { get; set; } = string.Empty;
    public string VideoFormat { get; set; } = "mp4"; // 'mp4' yoki 'hls'
    public int OrderIndex { get; set; } = 1;
    public bool IsActive { get; set; } = true;
    public string? DurationText { get; set; }
    public string? ThumbnailUrl { get; set; }
    public string? Notes { get; set; }
    public string? RememberRules { get; set; }
    public string? HomeworkText { get; set; }
    public string? HomeworkUrl { get; set; }
    public string? MentorUrl { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
}
