using TadierBot.WebApi.DTOs.Course;
using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Services;

public interface ICourseService
{
    // 1. Foydalanuvchi uchun kurs darslari va progress
    Task<List<CourseVideoDto>> GetCoursesByLevelAsync(long? telegramId, string level);
    Task<CourseProgressUpdateResponse> UpdateProgressAsync(long telegramId, CourseProgressUpdateRequest request);

    // 2. Admin boshqaruv paneli
    Task<IEnumerable<CourseVideo>> GetAllVideosAdminAsync(string? level = null);
    Task<CourseSyncResultDto> SyncVideosFromFolderAsync();
    Task<bool> UpdateVideoAsync(int id, CourseVideoUpdateRequest request);
    Task<bool> DeleteVideoAsync(int id);
}
