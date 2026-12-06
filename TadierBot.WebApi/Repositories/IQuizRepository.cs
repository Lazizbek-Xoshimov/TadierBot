using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Repositories;

public interface IQuizRepository
{
    // Materiallar (QuizPassages - Reading matnlari va Listening audiolar)
    Task<int> AddPassageAsync(QuizPassage passage);
    Task<QuizPassage?> GetPassageByIdAsync(int id);
    Task<IEnumerable<QuizPassage>> GetAllPassagesAsync(string? type = null);
    Task<bool> DeletePassageAsync(int id);
}

