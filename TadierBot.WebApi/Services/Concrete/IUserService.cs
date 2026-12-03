using TadierBot.WebApi.DTOs.User;
using TadierBot.WebApi.Models;
using Telegram.Bot.Types;

namespace TadierBot.WebApi.Services.Concrete;

public interface IUserService
{
    Task ShowPagedUsersAsync(long chatId, int? messageId, int pageNumber, CancellationToken cancellationToken);
    Task ShowUserDetailsAsync(long chatId, int messageId, int userId, int returnPage, CancellationToken cancellationToken);
    Task HandleCallbackAsync(CallbackQuery callbackQuery, CancellationToken cancellationToken);

    // Mini App foydalanuvchi faolligi va statistikasi (Streak, Ball, Daraja)
    Task SyncUserActivityAsync(TelegramUserDto telegramUser);
    Task<UserStatsResponse> GetStatsAsync(long telegramId);
    Task<UserStatsResponse> AddScoreAndStreakAsync(long telegramId, int earnedScore);
    Task<UserStatsResponse> SetPlacementTestResultAsync(long telegramId, string assignedLevel, int earnedScore);
    Task<LeaderboardResponse> GetLeaderboardAsync(long? currentTelegramId = null);

    // Kurs video darslari bo'yicha foydalanuvchi progressi
    Task<Dictionary<int, UserCourseProgress>> GetCourseProgressMapAsync(long telegramId, string level);
    Task<(UserCourseProgress Progress, int ScoreEarned, UserStatsResponse? UserStats)> RecordCourseProgressAsync(
        long telegramId,
        int videoId,
        IEnumerable<int>? watchedSegments);
}

