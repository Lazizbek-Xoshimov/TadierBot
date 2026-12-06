using TadierBot.WebApi.Data;
using TadierBot.WebApi.Repositories;
using TadierBot.WebApi.Repositories.Concrete;
using TadierBot.WebApi.Services;
using TadierBot.WebApi.Services.Concrete;
using TadierBot.WebApi.Services.Storage;

namespace TadierBot.WebApi.Extensions;

public static class ServiceExtensions
{
    public static IServiceCollection AddApplicationServices(this IServiceCollection services)
    {
        // 1. Database Connection Factory va File Storage
        services.AddSingleton<IDbConnectionFactory, DbConnectionFactory>();
        services.AddSingleton<IFileStorageService, S3FileStorageService>();

        // 2. Repositories
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IAdminRepository, AdminRepository>();
        services.AddScoped<ICategoryRepository, CategoryRepository>();
        services.AddScoped<IResourceRepository, ResourceRepository>();
        services.AddScoped<IStatisticsRepository, StatisticsRepository>();
        services.AddScoped<ISearchHistoryRepository, SearchHistoryRepository>();
        services.AddScoped<IWordRepository, WordRepository>();
        services.AddScoped<IEventRepository, EventRepository>();
        services.AddScoped<IQuizRepository, QuizRepository>();
        services.AddScoped<ICourseRepository, CourseRepository>();

        // 3. Services
        services.AddScoped<IResourceService, ResourceService>();
        services.AddScoped<IStatisticsService, StatisticsService>();
        services.AddScoped<IBroadcastService, BroadcastService>();
        services.AddScoped<ISearchService, SearchService>();
        services.AddScoped<ICategoryService, CategoryService>();
        services.AddScoped<ILanguageService, LanguageService>();
        services.AddScoped<IUserService, UserService>();
        services.AddScoped<IAdminService, AdminService>();
        services.AddScoped<IUpdateHandlerService, UpdateHandlerService>();
        services.AddScoped<IWordService, WordService>();
        services.AddScoped<IEventService, EventService>();
        services.AddScoped<IQuizService, QuizService>();
        services.AddScoped<ICourseService, CourseService>();

        return services;
    }
}
