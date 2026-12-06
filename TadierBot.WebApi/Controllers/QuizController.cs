using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using TadierBot.WebApi.Configurations;
using TadierBot.WebApi.DTOs.Quiz;
using TadierBot.WebApi.Repositories.Concrete;
using TadierBot.WebApi.Services;

namespace TadierBot.WebApi.Controllers;

[Route("api/[controller]")]
public class QuizController : BaseController
{
    private readonly IQuizService _quizService;
    private readonly ILogger<QuizController> _logger;

    public QuizController(
        IQuizService quizService,
        IAdminRepository adminRepository,
        IOptions<BotConfiguration> botConfig,
        ILogger<QuizController> logger)
        : base(adminRepository, botConfig)
    {
        _quizService = quizService;
        _logger = logger;
    }

    // ==========================================
    // 1. Admin: Matn va Audio materiallar (QuizPassages)
    // ==========================================

    /// <summary>
    /// Yangi matn yoki audio material yaratish (Faqat admin uchun)
    /// URL: POST /api/quiz/passages
    /// </summary>
    [HttpPost("passages")]
    public async Task<IActionResult> CreatePassage(
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initData,
        [FromBody] QuizPassageCreateRequest request)
    {
        if (!await AuthorizeAdminAsync(initData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        if (string.IsNullOrWhiteSpace(request.Title))
        {
            return BadRequest(new { Message = "Material sarlavhasi kiritilishi shart." });
        }

        var passage = await _quizService.CreatePassageAsync(request);
        return Ok(passage);
    }

    /// <summary>
    /// Barcha matn va audio materiallar ro'yxatini olish (Admin uchun)
    /// URL: GET /api/quiz/passages?type=Reading
    /// </summary>
    [HttpGet("passages")]
    public async Task<IActionResult> GetAllPassages([FromQuery] string? type = null)
    {
        var passages = await _quizService.GetAllPassagesAsync(type);
        return Ok(passages);
    }

    /// <summary>
    /// Materialni o'chirish (Faqat admin uchun)
    /// URL: DELETE /api/quiz/passages/{id}
    /// </summary>
    [HttpDelete("passages/{id:int}")]
    public async Task<IActionResult> DeletePassage(
        int id,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initData)
    {
        if (!await AuthorizeAdminAsync(initData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        bool deleted = await _quizService.DeletePassageAsync(id);
        if (!deleted)
        {
            return NotFound(new { Message = "Material topilmadi." });
        }

        return Ok(new { Message = "Material va unga tegishli savollar muvaffaqiyatli o'chirildi." });
    }

    /// <summary>
    /// Material faylini (yoki matnini) foydalanuvchining shaxsiy Telegram bot chatiga yuborish
    /// URL: POST /api/quiz/passages/{id}/send-to-bot
    /// </summary>
    [HttpPost("passages/{id:int}/send-to-bot")]
    public async Task<IActionResult> SendPassageToBot(
        int id,
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initDataHeader,
        [FromQuery] string? initData)
    {
        string? rawInitData = !string.IsNullOrWhiteSpace(initDataHeader) ? initDataHeader : initData;
        if (string.IsNullOrWhiteSpace(rawInitData) || !ValidateTelegramInitData(rawInitData, out var user) || user == null)
        {
            return Unauthorized(new { Message = "Telegram avtorizatsiyasi tasdiqlanmadi." });
        }

        try
        {
            bool sent = await _quizService.SendPassageFileToBotAsync(user.Id, id);
            if (!sent)
            {
                return BadRequest(new { Message = "Faylni yuborib bo‘lmadi. Fayl serverda topilmadi." });
            }

            return Ok(new { Success = true, Message = "Fayl Telegram botingizga muvaffaqiyatli yuborildi!" });
        }
        catch (KeyNotFoundException)
        {
            return NotFound(new { Message = "Bunday material topilmadi." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Faylni botga yuborishda xatolik: passageId={PassageId}, userId={UserId}", id, user.Id);
            return StatusCode(500, new { Message = "Faylni botga yuborishda server xatoligi yuz berdi." });
        }
    }

    // ==========================================
    // 2. Audio va Matn fayl yuklash (Fayl upload)
    // ==========================================

    /// <summary>
    /// Listening uchun audio (.mp3) fayl yuklash (Faqat admin uchun)
    /// URL: POST /api/quiz/upload-audio
    /// </summary>
    [HttpPost("upload-audio")]
    public async Task<IActionResult> UploadAudio(
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initData,
        IFormFile file)
    {
        if (!await AuthorizeAdminAsync(initData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        try
        {
            string audioUrl = await _quizService.SaveAudioFileAsync(file);
            return Ok(new { AudioUrl = audioUrl, Message = "Audio muvaffaqiyatli yuklandi." });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Audio faylni saqlashda xatolik yuz berdi.");
            return StatusCode(500, new { Message = "Faylni saqlashda server xatoligi yuz berdi." });
        }
    }

    /// <summary>
    /// Lesen uchun matn (.txt) fayl yuklash (Faqat admin uchun)
    /// URL: POST /api/quiz/upload-text
    /// </summary>
    [HttpPost("upload-text")]
    public async Task<IActionResult> UploadText(
        [FromHeader(Name = "X-Telegram-Init-Data")] string? initData,
        IFormFile file)
    {
        if (!await AuthorizeAdminAsync(initData))
        {
            return StatusCode(403, new { Message = "Admin huquqi talab qilinadi." });
        }

        try
        {
            var result = await _quizService.SaveTextFileAsync(file);
            return Ok(new 
            { 
                FileUrl = result.FileUrl, 
                FileName = result.FileName, 
                Content = result.Content, 
                Message = "Matn fayli muvaffaqiyatli yuklandi." 
            });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Matn faylini saqlashda xatolik yuz berdi.");
            return StatusCode(500, new { Message = "Faylni saqlashda server xatoligi yuz berdi." });
        }
    }
}

