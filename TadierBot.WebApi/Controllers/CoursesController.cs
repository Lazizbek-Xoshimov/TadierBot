using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using TadierBot.WebApi.Configurations;
using TadierBot.WebApi.DTOs.Course;
using TadierBot.WebApi.Repositories.Concrete;
using TadierBot.WebApi.Services;

namespace TadierBot.WebApi.Controllers;

[Route("api/[controller]")]
public class CoursesController : BaseController
{
    private readonly ICourseService _courseService;
    private readonly ILogger<CoursesController> _logger;

    public CoursesController(
        ICourseService courseService,
        IAdminRepository adminRepository,
        IOptions<BotConfiguration> botConfig,
        ILogger<CoursesController> logger)
        : base(adminRepository, botConfig)
    {
        _courseService = courseService;
        _logger = logger;
    }

    // ==========================================
    // 1. Foydalanuvchi: Kurs darslari va progress
    // ==========================================

    /// <summary>
    /// Barcha darajalar (A1-B2) umumiy ma'lumotlari va foydalanuvchi progressini olish
    /// URL: GET /api/courses/levels
    /// </summary>
    [HttpGet("levels")]
    public async Task<IActionResult> GetCourseLevels(
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromQuery] string? initData)
    {
        long? telegramId = null;
        string? rawInitData = !string.IsNullOrWhiteSpace(initDataHeader) ? initDataHeader : initData;
        if (!string.IsNullOrWhiteSpace(rawInitData) && ValidateTelegramInitData(rawInitData, out var user) && user != null)
        {
            telegramId = user.Id;
        }

        var levels = await _courseService.GetCourseLevelsAsync(telegramId);
        return Ok(levels);
    }

    /// <summary>
    /// Tanlangan daraja bo'yicha video darslar ro'yxatini (qulf va progress holati bilan) olish
    /// URL: GET /api/courses?level=A1
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> GetCourses(
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromQuery] string? initData,
        [FromQuery] string level = "A1")
    {
        long? telegramId = null;
        string? rawInitData = !string.IsNullOrWhiteSpace(initDataHeader) ? initDataHeader : initData;

        if (!string.IsNullOrWhiteSpace(rawInitData) && ValidateTelegramInitData(rawInitData, out var user) && user != null)
        {
            telegramId = user.Id;
        }

        var videos = await _courseService.GetCoursesByLevelAsync(telegramId, level);
        return Ok(videos);
    }

    /// <summary>
    /// Foydalanuvchining haqiqiy ko'rgan video segmentlarini saqlash va 80% dan oshganda keyingi darsni ochish
    /// URL: POST /api/courses/progress
    /// </summary>
    [HttpPost("progress")]
    public async Task<IActionResult> UpdateProgress(
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromBody] CourseProgressUpdateRequest request)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(request.InitData) ? request.InitData : initDataHeader;
        if (!ValidateTelegramInitData(rawInitData, out var user) || user == null)
        {
            return Unauthorized(new { Message = "Telegram avtorizatsiyasi tasdiqlanmadi." });
        }

        if (request.VideoId <= 0)
        {
            return BadRequest(new { Message = "Noto'g'ri VideoId." });
        }

        try
        {
            var result = await _courseService.UpdateProgressAsync(user.Id, request);
            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { Message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return StatusCode(403, new { Message = ex.Message });
        }
    }

    // ==========================================
    // 2. Dars izohlari va Dars testi
    // ==========================================

    /// <summary>
    /// Video dars izohlarini olish
    /// URL: GET /api/courses/{videoId}/comments
    /// </summary>
    [HttpGet("{videoId:int}/comments")]
    public async Task<IActionResult> GetComments(int videoId)
    {
        try
        {
            var comments = await _courseService.GetCommentsAsync(videoId);
            return Ok(comments);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { Message = ex.Message });
        }
    }

    /// <summary>
    /// Video darsga yangi izoh qo'shish
    /// URL: POST /api/courses/{videoId}/comments
    /// </summary>
    [HttpPost("{videoId:int}/comments")]
    public async Task<IActionResult> AddComment(
        int videoId,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromBody] CreateCourseCommentRequest request)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(request.InitData) ? request.InitData : initDataHeader;
        if (!ValidateTelegramInitData(rawInitData, out var user) || user == null)
        {
            return Unauthorized(new { Message = "Telegram avtorizatsiyasi tasdiqlanmadi." });
        }

        string authorName = $"{user.FirstName} {user.LastName}".Trim();
        if (string.IsNullOrWhiteSpace(authorName))
        {
            authorName = user.Username ?? "O'quvchi";
        }

        try
        {
            var comment = await _courseService.AddCommentAsync(videoId, user.Id, authorName, request.Text);
            return Ok(comment);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { Message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
    }

    /// <summary>
    /// Video dars 80%+ ko'rilgandan keyin ochiladigan dars testi savollarini olish
    /// URL: GET /api/courses/{videoId}/quiz
    /// </summary>
    [HttpGet("{videoId:int}/quiz")]
    public async Task<IActionResult> GetLessonQuiz(
        int videoId,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromQuery] string? initData)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(initDataHeader) ? initDataHeader : initData;
        if (!ValidateTelegramInitData(rawInitData, out var user) || user == null)
        {
            return Unauthorized(new { Message = "Telegram avtorizatsiyasi tasdiqlanmadi." });
        }

        try
        {
            var questions = await _courseService.GetLessonQuizAsync(videoId, user.Id);
            return Ok(questions);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { Message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return StatusCode(403, new { Message = ex.Message });
        }
    }

    /// <summary>
    /// Video dars testi javoblarini tekshirish va saqlash
    /// URL: POST /api/courses/{videoId}/quiz/submit
    /// </summary>
    [HttpPost("{videoId:int}/quiz/submit")]
    public async Task<IActionResult> SubmitLessonQuiz(
        int videoId,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromBody] CourseLessonQuizSubmitRequest request)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(request.InitData) ? request.InitData : initDataHeader;
        if (!ValidateTelegramInitData(rawInitData, out var user) || user == null)
        {
            return Unauthorized(new { Message = "Telegram avtorizatsiyasi tasdiqlanmadi." });
        }

        try
        {
            var result = await _courseService.SubmitLessonQuizAsync(videoId, user.Id, request);
            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { Message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return StatusCode(403, new { Message = ex.Message });
        }
    }

    // ==========================================
    // 3. Admin Boshqaruv Paneli
    // ==========================================

    /// <summary>
    /// Kurs darajasi (A1-B2) sarlavhasi, tavsifi va o'qituvchisini yangilash (Faqat admin)
    /// URL: PUT /api/courses/levels/{level}
    /// </summary>
    [HttpPut("levels/{level}")]
    public async Task<IActionResult> UpdateCourseLevel(
        string level,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromBody] CourseLevelUpdateRequest request)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(request.InitData) ? request.InitData : initDataHeader;
        if (!await AuthorizeAdminAsync(rawInitData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        if (string.IsNullOrWhiteSpace(request.Title))
        {
            return BadRequest(new { Message = "Kurs sarlavhasi kiritilishi shart." });
        }

        await _courseService.UpdateCourseLevelAsync(level, request);
        return Ok(new { Message = "Kurs darajasi ma'lumotlari yangilandi." });
    }

    /// <summary>
    /// Admin uchun video dars testi savollari ro'yxatini olish (to'g'ri javobi bilan)
    /// URL: GET /api/courses/{videoId}/quiz/admin
    /// </summary>
    [HttpGet("{videoId:int}/quiz/admin")]
    public async Task<IActionResult> GetQuizQuestionsAdmin(
        int videoId,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromQuery] string? initData)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(initDataHeader) ? initDataHeader : initData;
        if (!await AuthorizeAdminAsync(rawInitData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        try
        {
            var questions = await _courseService.GetQuizQuestionsAdminAsync(videoId);
            return Ok(questions);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { Message = ex.Message });
        }
    }

    /// <summary>
    /// Video darsga test savoli qo'shish (Faqat admin)
    /// URL: POST /api/courses/{videoId}/quiz/questions
    /// </summary>
    [HttpPost("{videoId:int}/quiz/questions")]
    public async Task<IActionResult> AddQuizQuestion(
        int videoId,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromBody] AdminCreateCourseQuizQuestionRequest request)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(request.InitData) ? request.InitData : initDataHeader;
        if (!await AuthorizeAdminAsync(rawInitData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        if (string.IsNullOrWhiteSpace(request.Question) || string.IsNullOrWhiteSpace(request.OptionA) || string.IsNullOrWhiteSpace(request.OptionB))
        {
            return BadRequest(new { Message = "Savol va kamida 2 ta javob varianti kiritilishi shart." });
        }

        try
        {
            int id = await _courseService.AddQuizQuestionAsync(videoId, request);
            return Ok(new { Id = id, Message = "Test savoli qo'shildi." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { Message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
    }

    /// <summary>
    /// Dars testi savolini o'chirish (Faqat admin)
    /// URL: DELETE /api/courses/quiz/questions/{questionId}
    /// </summary>
    [HttpDelete("quiz/questions/{questionId:int}")]
    public async Task<IActionResult> DeleteQuizQuestion(
        int questionId,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromQuery] string? initData)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(initDataHeader) ? initDataHeader : initData;
        if (!await AuthorizeAdminAsync(rawInitData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        bool deleted = await _courseService.DeleteQuizQuestionAsync(questionId);
        if (!deleted)
        {
            return NotFound(new { Message = "Test savoli topilmadi." });
        }

        return Ok(new { Message = "Test savoli o'chirildi." });
    }

    /// <summary>
    /// Admin uchun barcha video darslar ro'yxatini olish
    /// URL: GET /api/courses/admin?level=A1
    /// </summary>
    [HttpGet("admin")]
    public async Task<IActionResult> GetAllAdmin(
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromQuery] string? initData,
        [FromQuery] string? level = null)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(initDataHeader) ? initDataHeader : initData;
        if (!await AuthorizeAdminAsync(rawInitData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        var videos = await _courseService.GetAllVideosAdminAsync(level);
        return Ok(videos);
    }

    /// <summary>
    /// Fayl serveridagi (S3 / Backblaze B2) videos papkasini baza bilan sinxronlash (Faqat admin uchun)
    /// URL: POST /api/courses/sync
    /// </summary>
    [HttpPost("sync")]
    public async Task<IActionResult> SyncVideos(
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromQuery] string? initData)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(initDataHeader) ? initDataHeader : initData;
        if (!await AuthorizeAdminAsync(rawInitData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        try
        {
            var result = await _courseService.SyncVideosFromFolderAsync();
            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Videolarni sinxronlashda xatolik yuz berdi.");
            return StatusCode(500, new { Message = "Videolarni sinxronlashda server xatoligi yuz berdi." });
        }
    }

    /// <summary>
    /// Video dars nomi, darajasi va tartib raqamini tahrirlash (Faqat admin uchun)
    /// URL: PUT /api/courses/{id}
    /// </summary>
    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateVideo(
        int id,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromBody] CourseVideoUpdateRequest request)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(request.InitData) ? request.InitData : initDataHeader;
        if (!await AuthorizeAdminAsync(rawInitData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        if (string.IsNullOrWhiteSpace(request.Title))
        {
            return BadRequest(new { Message = "Video dars nomi kiritilishi shart." });
        }

        bool updated = await _courseService.UpdateVideoAsync(id, request);
        if (!updated)
        {
            return NotFound(new { Message = "Video dars topilmadi." });
        }

        return Ok(new { Message = "Video dars muvaffaqiyatli yangilandi." });
    }

    /// <summary>
    /// Video darsni bazadan o'chirish (Faqat admin uchun)
    /// URL: DELETE /api/courses/{id}
    /// </summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteVideo(
        int id,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromQuery] string? initData)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(initDataHeader) ? initDataHeader : initData;
        if (!await AuthorizeAdminAsync(rawInitData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        bool deleted = await _courseService.DeleteVideoAsync(id);
        if (!deleted)
        {
            return NotFound(new { Message = "Video dars topilmadi." });
        }

        return Ok(new { Message = "Video dars muvaffaqiyatli o'chirildi." });
    }
}
