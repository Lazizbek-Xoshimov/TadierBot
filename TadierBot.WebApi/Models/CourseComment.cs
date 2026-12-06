namespace TadierBot.WebApi.Models;

/// <summary>
/// Video darsga qoldirilgan izoh modeli
/// </summary>
public class CourseComment
{
    public int Id { get; set; }
    public int VideoId { get; set; }
    public long TelegramId { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public string CommentText { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
