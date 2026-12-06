using TadierBot.WebApi.DTOs.User;

namespace TadierBot.WebApi.DTOs.Course;

/// <summary>
/// Video progressi saqlangandan keyin qaytariladigan javob
/// </summary>
public class CourseProgressUpdateResponse
{
    public int VideoId { get; set; }
    public int WatchedPercent { get; set; }
    public string WatchedBitmap { get; set; } = new('0', 100);
    public bool IsCompleted { get; set; }
    public bool NextVideoUnlocked { get; set; }
    public int? NextVideoId { get; set; }
    public int ScoreEarned { get; set; }
    public string? HomeworkText { get; set; }
    public string? HomeworkUrl { get; set; }
    public UserStatsResponse? UserStats { get; set; }
}
