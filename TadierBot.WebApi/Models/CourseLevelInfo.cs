namespace TadierBot.WebApi.Models;

/// <summary>
/// A1-B2 kurs darajalarining umumiy ma'lumotlari (sarlavha, tavsif, o'qituvchi)
/// </summary>
public class CourseLevelInfo
{
    public string Level { get; set; } = "A1";
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? TeacherName { get; set; }
    public int OrderIndex { get; set; } = 1;
    public bool IsActive { get; set; } = true;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
