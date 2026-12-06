namespace TadierBot.WebApi.Models;

/// <summary>
/// Foydalanuvchining dars testi urinishi natijasi
/// </summary>
public class UserCourseQuizAttempt
{
    public long Id { get; set; }
    public long TelegramId { get; set; }
    public int VideoId { get; set; }
    public int CorrectCount { get; set; }
    public int TotalQuestions { get; set; }
    public bool IsPassed { get; set; }
    public int ScoreEarned { get; set; }
    public DateTime AttemptedAt { get; set; } = DateTime.UtcNow;
}
