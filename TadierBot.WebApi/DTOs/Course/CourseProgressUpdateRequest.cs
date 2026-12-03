namespace TadierBot.WebApi.DTOs.Course;

/// <summary>
/// Video dars davomida ko'rilgan noyob segmentlarni (0..99) yuborish so'rovi
/// </summary>
public class CourseProgressUpdateRequest
{
    public string? InitData { get; set; }
    public int VideoId { get; set; }
    public List<int> WatchedSegments { get; set; } = new();
}
