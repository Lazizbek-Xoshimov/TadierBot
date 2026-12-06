using TadierBot.WebApi.DTOs.Quiz;
using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Services;

public interface IQuizService
{
    // 1. Admin va Foydalanuvchi: Matn va Audio materiallar (QuizPassages)
    Task<QuizPassage> CreatePassageAsync(QuizPassageCreateRequest request);
    Task<IEnumerable<QuizPassage>> GetAllPassagesAsync(string? type = null);
    Task<bool> DeletePassageAsync(int id);

    // 2. Audio va Matn fayllarni serverga saqlash
    Task<string> SaveAudioFileAsync(IFormFile file);
    Task<QuizFileUploadResponse> SaveTextFileAsync(IFormFile file);

    // 3. Material faylini Telegram bot orqali foydalanuvchi chatiga yuborish
    Task<bool> SendPassageFileToBotAsync(long telegramId, int passageId);
}

