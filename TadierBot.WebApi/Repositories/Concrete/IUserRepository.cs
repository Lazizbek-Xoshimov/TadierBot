using TadierBot.WebApi.Common;
using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Repositories.Concrete;

public interface IUserRepository
{
    Task<User?> GetByIdAsync(int id);
    Task<User?> GetByTelegramIdAsync(long telegramId);
    Task<int> AddOrUpdateAsync(User user);
    Task<bool> IsBannedAsync(long telegramId);
    Task UpdateLastActiveAsync(long telegramId);
    Task<(int TotalUsers, int TodayActiveUsers, int BannedUsers)> GetUserCountsAsync();
    Task<PagedResult<User>> GetPagedUsersAsync(int pageNumber, int pageSize = 5);
    Task<bool> ToggleBanAsync(int userId);
    Task<IReadOnlyList<long>> GetActiveUserTelegramIdsAsync(long excludeTelegramId);
    Task<bool> UpdateStatsAsync(long telegramId, int score, int streakDays, string level, DateTime lastStreakDate);
    Task<(int TestsCount, int Rank)> GetUserTestStatsAndRankAsync(long telegramId, int userScore);
    Task<IEnumerable<DTOs.User.LeaderboardUserDto>> GetTopLeaderboardUsersAsync(int count = 20);

    // Kurs video darslari bo'yicha foydalanuvchi progressi
    Task<IEnumerable<UserCourseProgress>> GetUserCourseProgressByLevelAsync(long telegramId, string level);
    Task<UserCourseProgress?> GetUserCourseVideoProgressAsync(long telegramId, int videoId);
    Task<bool> UpsertUserCourseProgressAsync(UserCourseProgress progress);
}

