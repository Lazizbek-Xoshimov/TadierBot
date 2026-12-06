namespace TadierBot.WebApi.DTOs.Course;

/// <summary>
/// Foydalanuvchiga ko'rsatiladigan kurs video darsi (ochiq/qulf va progress holati bilan)
/// </summary>
public class CourseVideoDto
{
    public int Id { get; set; }
    public string Level { get; set; } = "A1";
    public string Title { get; set; } = string.Empty;
    public string? VideoUrl { get; set; } // Qulflangan darslarda null qaytariladi
    public string VideoFormat { get; set; } = "mp4";
    public int OrderIndex { get; set; }
    public bool IsUnlocked { get; set; }
    public bool IsCompleted { get; set; }
    public int WatchedPercent { get; set; }
    public string WatchedBitmap { get; set; } = new('0', 100);
    public string? DurationText { get; set; }
    public string? ThumbnailUrl { get; set; }
    public string? Notes { get; set; }
    public string? RememberRules { get; set; }
    public string? HomeworkText { get; set; }
    public string? HomeworkUrl { get; set; }
    public string? MentorUrl { get; set; }
    public string? TeacherName { get; set; }
    public int CommentsCount { get; set; }
    public int QuizCount { get; set; }
}
