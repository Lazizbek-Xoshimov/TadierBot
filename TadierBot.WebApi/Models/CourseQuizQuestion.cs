namespace TadierBot.WebApi.Models;

/// <summary>
/// Video dars ichidagi qisqa test savoli modeli
/// </summary>
public class CourseQuizQuestion
{
    public int Id { get; set; }
    public int VideoId { get; set; }
    public string Question { get; set; } = string.Empty;
    public string OptionA { get; set; } = string.Empty;
    public string OptionB { get; set; } = string.Empty;
    public string? OptionC { get; set; }
    public string? OptionD { get; set; }
    public int CorrectOption { get; set; } // 0=A, 1=B, 2=C, 3=D
    public int OrderIndex { get; set; } = 1;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
