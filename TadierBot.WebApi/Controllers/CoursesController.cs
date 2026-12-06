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
    // 2. Admin Boshqaruv Paneli
    // ==========================================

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
