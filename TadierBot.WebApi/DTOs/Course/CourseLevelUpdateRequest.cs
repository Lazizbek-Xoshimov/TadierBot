namespace TadierBot.WebApi.DTOs.Course;

/// <summary>
/// Admin paneldan kurs darajasi metadata ma'lumotlarini tahrirlash so'rovi
/// </summary>
public class CourseLevelUpdateRequest
{
    public string? InitData { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? TeacherName { get; set; }
}
