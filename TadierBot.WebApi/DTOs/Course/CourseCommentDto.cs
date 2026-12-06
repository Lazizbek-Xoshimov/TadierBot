namespace TadierBot.WebApi.DTOs.Course;

/// <summary>
/// Video dars izohi DTO
/// </summary>
public class CourseCommentDto
{
    public int Id { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    public string CreatedAt { get; set; } = string.Empty;
}

/// <summary>
/// Video darsga yangi izoh qo'shish so'rovi
/// </summary>
public class CreateCourseCommentRequest
{
    public string? InitData { get; set; }
    public string Text { get; set; } = string.Empty;
}
