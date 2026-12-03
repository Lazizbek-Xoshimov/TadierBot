namespace TadierBot.WebApi.DTOs.Course;

/// <summary>
/// Admin paneldan video dars ma'lumotlarini tahrirlash so'rovi
/// </summary>
public class CourseVideoUpdateRequest
{
    public string? InitData { get; set; }
    public string Level { get; set; } = "A1";
    public string Title { get; set; } = string.Empty;
    public int OrderIndex { get; set; } = 1;
    public bool IsActive { get; set; } = true;
}
