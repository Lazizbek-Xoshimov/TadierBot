using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Repositories;

public interface ICourseRepository
{
    Task<IEnumerable<CourseVideo>> GetActiveVideosByLevelAsync(string level);
    Task<IEnumerable<CourseVideo>> GetAllVideosAdminAsync(string? level = null);
    Task<CourseVideo?> GetVideoByIdAsync(int id);
    Task<int> AddVideoAsync(CourseVideo video);
    Task<bool> UpdateVideoAsync(CourseVideo video);
    Task<bool> SetVideoActiveAsync(int id, bool isActive);
    Task<bool> DeleteVideoAsync(int id);
}
