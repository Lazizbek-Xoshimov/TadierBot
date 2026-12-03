using Dapper;
using TadierBot.WebApi.Data;
using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Repositories;

public class CourseRepository : ICourseRepository
{
    private readonly IDbConnectionFactory _connectionFactory;

    public CourseRepository(IDbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    public async Task<IEnumerable<CourseVideo>> GetActiveVideosByLevelAsync(string level)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT Id, [Level], Title, [FileName], VideoUrl, VideoFormat, OrderIndex, IsActive, CreatedAt, UpdatedAt
            FROM CourseVideos
            WHERE [Level] = @Level AND IsActive = 1
            ORDER BY OrderIndex ASC, Id ASC;
        """;
        return await connection.QueryAsync<CourseVideo>(sql, new { Level = level });
    }

    public async Task<IEnumerable<CourseVideo>> GetAllVideosAdminAsync(string? level = null)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT Id, [Level], Title, [FileName], VideoUrl, VideoFormat, OrderIndex, IsActive, CreatedAt, UpdatedAt
            FROM CourseVideos
            WHERE (@Level IS NULL OR [Level] = @Level)
            ORDER BY [Level] ASC, OrderIndex ASC, Id ASC;
        """;
        return await connection.QueryAsync<CourseVideo>(sql, new { Level = level });
    }

    public async Task<CourseVideo?> GetVideoByIdAsync(int id)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT Id, [Level], Title, [FileName], VideoUrl, VideoFormat, OrderIndex, IsActive, CreatedAt, UpdatedAt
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
                [Level], Title, [FileName], VideoUrl, VideoFormat, OrderIndex, IsActive, CreatedAt
            )
            OUTPUT INSERTED.Id
            VALUES (
                @Level, @Title, @FileName, @VideoUrl, @VideoFormat, @OrderIndex, @IsActive, SYSUTCDATETIME()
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
}
