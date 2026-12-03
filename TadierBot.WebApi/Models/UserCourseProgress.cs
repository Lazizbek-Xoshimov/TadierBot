namespace TadierBot.WebApi.Models;

/// <summary>
/// Foydalanuvchining video dars bo'yicha noyob ko'rish progressi
/// </summary>
public class UserCourseProgress
{
    public long Id { get; set; }
    public long TelegramId { get; set; }
    public int VideoId { get; set; }
    public string WatchedBitmap { get; set; } = new('0', 100);
    public int WatchedPercent { get; set; }
    public bool IsCompleted { get; set; }
    public bool RewardGiven { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
