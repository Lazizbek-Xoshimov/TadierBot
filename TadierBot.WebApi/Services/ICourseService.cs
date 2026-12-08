using TadierBot.WebApi.DTOs.Course;
using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Services;

public interface ICourseService
{
    // 1. Foydalanuvchi uchun kurs darajalari, darslari va progress
    Task<List<CourseLevelSummaryDto>> GetCourseLevelsAsync(long? telegramId);
    Task<List<CourseVideoDto>> GetCoursesByLevelAsync(long? telegramId, string level);
    Task<CourseProgressUpdateResponse> UpdateProgressAsync(long telegramId, CourseProgressUpdateRequest request);

    // 2. Dars izohlari va dars testi
    Task<List<CourseCommentDto>> GetCommentsAsync(int videoId);
    Task<CourseCommentDto> AddCommentAsync(int videoId, long telegramId, string authorName, string text);
    Task<List<CourseLessonQuizQuestionDto>> GetLessonQuizAsync(int videoId, long telegramId);
    Task<CourseLessonQuizSubmitResponse> SubmitLessonQuizAsync(int videoId, long telegramId, CourseLessonQuizSubmitRequest request);

    // 3. Admin boshqaruv paneli
    Task<IEnumerable<CourseVideo>> GetAllVideosAdminAsync(string? level = null);
    Task<CourseSyncResultDto> SyncVideosFromFolderAsync();
    Task<bool> UpdateVideoAsync(int id, CourseVideoUpdateRequest request);
    Task<bool> DeleteVideoAsync(int id);
    Task<bool> UpdateCourseLevelAsync(string level, CourseLevelUpdateRequest request);
    Task<List<AdminCourseLessonQuizQuestionDto>> GetQuizQuestionsAdminAsync(int videoId);
    Task<int> AddQuizQuestionAsync(int videoId, AdminCreateCourseQuizQuestionRequest request);
    Task<bool> DeleteQuizQuestionAsync(int questionId);
}
