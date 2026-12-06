using Dapper;
using TadierBot.WebApi.Data;
using TadierBot.WebApi.Models;

namespace TadierBot.WebApi.Repositories;

public class QuizRepository : IQuizRepository
{
    private readonly IDbConnectionFactory _connectionFactory;

    public QuizRepository(IDbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    public async Task<int> AddPassageAsync(QuizPassage passage)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            INSERT INTO QuizPassages (Type, Title, Content, FileUrl, Level, CreatedAt)
            OUTPUT INSERTED.Id
            VALUES (@Type, @Title, @Content, @FileUrl, @Level, SYSUTCDATETIME());
        """;
        return await connection.ExecuteScalarAsync<int>(sql, passage);
    }

    public async Task<QuizPassage?> GetPassageByIdAsync(int id)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT Id, Type, Title, Content, FileUrl, Level, CreatedAt
            FROM QuizPassages
            WHERE Id = @Id;
        """;
        return await connection.QuerySingleOrDefaultAsync<QuizPassage>(sql, new { Id = id });
    }

    public async Task<IEnumerable<QuizPassage>> GetAllPassagesAsync(string? type = null)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = """
            SELECT Id, Type, Title, Content, FileUrl, Level, CreatedAt
            FROM QuizPassages
            WHERE (@Type IS NULL OR Type = @Type)
            ORDER BY Id DESC;
        """;
        return await connection.QueryAsync<QuizPassage>(sql, new { Type = type });
    }

    public async Task<bool> DeletePassageAsync(int id)
    {
        using var connection = _connectionFactory.CreateConnection();
        const string sql = "DELETE FROM QuizPassages WHERE Id = @Id;";
        int rows = await connection.ExecuteAsync(sql, new { Id = id });
        return rows > 0;
    }
}
