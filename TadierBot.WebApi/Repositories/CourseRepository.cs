using Dapper;
using TadierBot.WebApi.Data;
using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Repositories;

public class CourseRepository : ICourseRepository
{
    private const string VideoSelectColumns = """
        Id, [Level], Title, [FileName], VideoUrl, VideoFormat, OrderIndex, IsActive,
        DurationText, ThumbnailUrl, Notes, RememberRules, HomeworkText, HomeworkUrl, MentorUrl,
        CreatedAt, UpdatedAt
        """;

    private readonly IDbConnectionFactory _connectionFactory;

    public CourseRepository(IDbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    public async Task<IEnumerable<CourseVideo>> GetActiveVideosByLevelAsync(string level)
    {
        using var connection = _connectionFactory.CreateConnection();
        string sql = $"""
            SELECT {VideoSelectColumns}
            FROM CourseVideos
            WHERE [Level] = @Level AND IsActive = 1
            ORDER BY OrderIndex ASC, Id ASC;
        """;
        return await connection.QueryAsync<CourseVideo>(sql, new { Level = level });
    }

    public async Task<IEnumerable<CourseVideo>> GetAllActiveVideosAsync()
    {
        using var connection = _connectionFactory.CreateConnection();
        string sql = $"""
            SELECT {VideoSelectColumns}
            FROM CourseVideos
            WHERE IsActive = 1
            ORDER BY [Level] ASC, OrderIndex ASC, Id ASC;
        """;
        return await connection.QueryAsync<CourseVideo>(sql);
    }

    public async Task<IEnumerable<CourseVideo>> GetAllVideosAdminAsync(string? level = null)
    {
        using var connection = _connectionFactory.CreateConnection();
        string sql = $"""
            SELECT {VideoSelectColumns}
            FROM CourseVideos
            WHERE (@Level IS NULL OR [Level] = @Level)
            ORDER BY [Level] ASC, OrderIndex ASC, Id ASC;
        """;
        return await connection.QueryAsync<CourseVideo>(sql, new { Level = level });
    }

    public async Task<CourseVideo?> GetVideoByIdAsync(int id)
    {
        using var connection = _connectionFactory.CreateConnection();
        string sql = $"""
            SELECT {VideoSelectColumns}
            FROM CourseVideos
            WHERE Id = @Id;
        """;
        return await connection.QuerySingleOrDefaultAsync<CourseVideo>(sql, new { Id = id });
    }

    public async Task<int> AddVideoAsync(CourseVideo video)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            INSERT INTO CourseVideos (
                [Level], Title, [FileName], VideoUrl, VideoFormat, OrderIndex, IsActive,
                DurationText, ThumbnailUrl, Notes, RememberRules, HomeworkText, HomeworkUrl, MentorUrl, CreatedAt
            )
            OUTPUT INSERTED.Id
            VALUES (
                @Level, @Title, @FileName, @VideoUrl, @VideoFormat, @OrderIndex, @IsActive,
                @DurationText, @ThumbnailUrl, @Notes, @RememberRules, @HomeworkText, @HomeworkUrl, @MentorUrl, SYSUTCDATETIME()
            );
        """;
        return await connection.ExecuteScalarAsync<int>(sql, video);
    }

    public async Task<bool> UpdateVideoAsync(CourseVideo video)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            UPDATE CourseVideos
            SET [Level] = @Level,
                Title = @Title,
                OrderIndex = @OrderIndex,
                IsActive = @IsActive,
                DurationText = @DurationText,
                ThumbnailUrl = @ThumbnailUrl,
                Notes = @Notes,
                RememberRules = @RememberRules,
                HomeworkText = @HomeworkText,
                HomeworkUrl = @HomeworkUrl,
                MentorUrl = @MentorUrl,
                UpdatedAt = SYSUTCDATETIME()
            WHERE Id = @Id;
        """;
        int affected = await connection.ExecuteAsync(sql, video);
        return affected > 0;
    }

    public async Task<bool> SetVideoActiveAsync(int id, bool isActive)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            UPDATE CourseVideos
            SET IsActive = @IsActive,
                UpdatedAt = SYSUTCDATETIME()
            WHERE Id = @Id;
        """;
        int affected = await connection.ExecuteAsync(sql, new { Id = id, IsActive = isActive });
        return affected > 0;
    }

    public async Task<bool> DeleteVideoAsync(int id)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = "DELETE FROM CourseVideos WHERE Id = @Id;";
        int affected = await connection.ExecuteAsync(sql, new { Id = id });
        return affected > 0;
    }

    public async Task<IEnumerable<CourseLevelInfo>> GetAllLevelsAsync()
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT [Level], Title, [Description], TeacherName, OrderIndex, IsActive, UpdatedAt
            FROM CourseLevels
            WHERE IsActive = 1
            ORDER BY OrderIndex ASC, [Level] ASC;
        """;
        return await connection.QueryAsync<CourseLevelInfo>(sql);
    }

    public async Task<CourseLevelInfo?> GetLevelAsync(string level)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT [Level], Title, [Description], TeacherName, OrderIndex, IsActive, UpdatedAt
            FROM CourseLevels
            WHERE [Level] = @Level;
        """;
        return await connection.QuerySingleOrDefaultAsync<CourseLevelInfo>(sql, new { Level = level });
    }

    public async Task<bool> UpsertLevelAsync(CourseLevelInfo info)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            MERGE INTO CourseLevels AS target
            USING (SELECT @Level AS [Level]) AS source
            ON (target.[Level] = source.[Level])
            WHEN MATCHED THEN
                UPDATE SET
                    Title = @Title,
                    [Description] = @Description,
                    TeacherName = @TeacherName,
                    UpdatedAt = SYSUTCDATETIME()
            WHEN NOT MATCHED THEN
                INSERT ([Level], Title, [Description], TeacherName, OrderIndex, IsActive, UpdatedAt)
                VALUES (@Level, @Title, @Description, @TeacherName, @OrderIndex, @IsActive, SYSUTCDATETIME());
        """;
        int affected = await connection.ExecuteAsync(sql, info);
        return affected > 0;
    }

    public async Task<HashSet<int>> GetCompletedVideoIdsByTelegramIdAsync(long telegramId)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT VideoId
            FROM UserCourseProgress
            WHERE TelegramId = @TelegramId AND IsCompleted = 1;
        """;
        var ids = await connection.QueryAsync<int>(sql, new { TelegramId = telegramId });
        return ids.ToHashSet();
    }

    public async Task<Dictionary<int, int>> GetCommentsCountByLevelAsync(string level)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT c.VideoId AS [Key], COUNT(1) AS [Value]
            FROM CourseComments c
            INNER JOIN CourseVideos v ON v.Id = c.VideoId
            WHERE v.[Level] = @Level AND v.IsActive = 1
            GROUP BY c.VideoId;
        """;
        var rows = await connection.QueryAsync<KeyValuePair<int, int>>(sql, new { Level = level });
        return rows.ToDictionary(r => r.Key, r => r.Value);
    }

    public async Task<IEnumerable<CourseComment>> GetCommentsByVideoIdAsync(int videoId)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT Id, VideoId, TelegramId, AuthorName, CommentText, CreatedAt
            FROM CourseComments
            WHERE VideoId = @VideoId
            ORDER BY CreatedAt DESC, Id DESC;
        """;
        return await connection.QueryAsync<CourseComment>(sql, new { VideoId = videoId });
    }

    public async Task<CourseComment> AddCommentAsync(CourseComment comment)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            INSERT INTO CourseComments (VideoId, TelegramId, AuthorName, CommentText, CreatedAt)
            OUTPUT INSERTED.Id, INSERTED.VideoId, INSERTED.TelegramId, INSERTED.AuthorName, INSERTED.CommentText, INSERTED.CreatedAt
            VALUES (@VideoId, @TelegramId, @AuthorName, @CommentText, SYSUTCDATETIME());
        """;
        return await connection.QuerySingleAsync<CourseComment>(sql, comment);
    }

    public async Task<Dictionary<int, int>> GetQuizCountsByLevelAsync(string level)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT q.VideoId AS [Key], COUNT(1) AS [Value]
            FROM CourseQuizQuestions q
            INNER JOIN CourseVideos v ON v.Id = q.VideoId
            WHERE v.[Level] = @Level AND v.IsActive = 1
            GROUP BY q.VideoId;
        """;
        var rows = await connection.QueryAsync<KeyValuePair<int, int>>(sql, new { Level = level });
        return rows.ToDictionary(r => r.Key, r => r.Value);
    }

    public async Task<IEnumerable<CourseQuizQuestion>> GetQuizQuestionsByVideoIdAsync(int videoId)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT Id, VideoId, Question, OptionA, OptionB, OptionC, OptionD, CorrectOption, OrderIndex, CreatedAt
            FROM CourseQuizQuestions
            WHERE VideoId = @VideoId
            ORDER BY OrderIndex ASC, Id ASC;
        """;
        return await connection.QueryAsync<CourseQuizQuestion>(sql, new { VideoId = videoId });
    }

    public async Task<int> AddQuizQuestionAsync(CourseQuizQuestion question)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            INSERT INTO CourseQuizQuestions (VideoId, Question, OptionA, OptionB, OptionC, OptionD, CorrectOption, OrderIndex, CreatedAt)
            OUTPUT INSERTED.Id
            VALUES (@VideoId, @Question, @OptionA, @OptionB, @OptionC, @OptionD, @CorrectOption, @OrderIndex, SYSUTCDATETIME());
        """;
        return await connection.ExecuteScalarAsync<int>(sql, question);
    }

    public async Task<bool> DeleteQuizQuestionAsync(int questionId)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = "DELETE FROM CourseQuizQuestions WHERE Id = @Id;";
        int affected = await connection.ExecuteAsync(sql, new { Id = questionId });
        return affected > 0;
    }

    public async Task<bool> HasPassedLessonQuizAsync(long telegramId, int videoId)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT COUNT(1)
            FROM UserCourseQuizAttempts
            WHERE TelegramId = @TelegramId AND VideoId = @VideoId AND IsPassed = 1;
        """;
        return await connection.ExecuteScalarAsync<int>(sql, new { TelegramId = telegramId, VideoId = videoId }) > 0;
    }

    public async Task RecordQuizAttemptAsync(UserCourseQuizAttempt attempt)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            INSERT INTO UserCourseQuizAttempts (TelegramId, VideoId, CorrectCount, TotalQuestions, IsPassed, ScoreEarned, AttemptedAt)
            VALUES (@TelegramId, @VideoId, @CorrectCount, @TotalQuestions, @IsPassed, @ScoreEarned, SYSUTCDATETIME());
        """;
        await connection.ExecuteAsync(sql, attempt);
    }
}
