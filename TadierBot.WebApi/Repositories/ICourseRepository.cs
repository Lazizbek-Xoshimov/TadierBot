using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Repositories;

public interface ICourseRepository
{
    Task<IEnumerable<CourseVideo>> GetActiveVideosByLevelAsync(string level);
    Task<IEnumerable<CourseVideo>> GetAllActiveVideosAsync();
    Task<IEnumerable<CourseVideo>> GetAllVideosAdminAsync(string? level = null);
    Task<CourseVideo?> GetVideoByIdAsync(int id);
    Task<int> AddVideoAsync(CourseVideo video);
    Task<bool> UpdateVideoAsync(CourseVideo video);
    Task<bool> SetVideoActiveAsync(int id, bool isActive);
    Task<bool> DeleteVideoAsync(int id);

    // Kurs darajalari metadata
    Task<IEnumerable<CourseLevelInfo>> GetAllLevelsAsync();
    Task<CourseLevelInfo?> GetLevelAsync(string level);
    Task<bool> UpsertLevelAsync(CourseLevelInfo info);
    Task<HashSet<int>> GetCompletedVideoIdsByTelegramIdAsync(long telegramId);

    // Dars izohlari
    Task<Dictionary<int, int>> GetCommentsCountByLevelAsync(string level);
    Task<IEnumerable<CourseComment>> GetCommentsByVideoIdAsync(int videoId);
    Task<CourseComment> AddCommentAsync(CourseComment comment);

    // Dars testlari
    Task<Dictionary<int, int>> GetQuizCountsByLevelAsync(string level);
    Task<IEnumerable<CourseQuizQuestion>> GetQuizQuestionsByVideoIdAsync(int videoId);
    Task<int> AddQuizQuestionAsync(CourseQuizQuestion question);
    Task<bool> DeleteQuizQuestionAsync(int questionId);
    Task<bool> HasPassedLessonQuizAsync(long telegramId, int videoId);
    Task RecordQuizAttemptAsync(UserCourseQuizAttempt attempt);
}
