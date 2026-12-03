using System.Text.RegularExpressions;
using TadierBot.WebApi.DTOs.Course;
using TadierBot.WebApi.Models;
using TadierBot.WebApi.Repositories;
using TadierBot.WebApi.Repositories.Concrete;
using TadierBot.WebApi.Services.Concrete;

namespace TadierBot.WebApi.Services;

public partial class CourseService : ICourseService
{
    private const int BitmapLength = 100;

    private static readonly string[] SupportedLevels = ["A1", "A2", "B1", "B2"];
    private static readonly string[] SupportedVideoExtensions = [".mp4", ".m4v", ".webm", ".mov"];

    private readonly ICourseRepository _courseRepository;
    private readonly IAdminRepository _adminRepository;
    private readonly IUserService _userService;
    private readonly IWebHostEnvironment _webHostEnvironment;
    private readonly ILogger<CourseService> _logger;

    public CourseService(
        ICourseRepository courseRepository,
        IAdminRepository adminRepository,
        IUserService userService,
        IWebHostEnvironment webHostEnvironment,
        ILogger<CourseService> logger)
    {
        _courseRepository = courseRepository;
        _adminRepository = adminRepository;
        _userService = userService;
        _webHostEnvironment = webHostEnvironment;
        _logger = logger;
    }

    // ==========================================
    // 1. Foydalanuvchi: Kurs darslari va ochilish holati
    // ==========================================

    public async Task<List<CourseVideoDto>> GetCoursesByLevelAsync(long? telegramId, string level)
    {
        string normalizedLevel = NormalizeLevel(level);
        var videos = (await _courseRepository.GetActiveVideosByLevelAsync(normalizedLevel)).ToList();
        if (videos.Count == 0)
        {
            return new List<CourseVideoDto>();
        }

        bool isAdmin = telegramId.HasValue && await _adminRepository.IsAdminAsync(telegramId.Value);
        var progressMap = telegramId.HasValue
            ? await _userService.GetCourseProgressMapAsync(telegramId.Value, normalizedLevel)
            : new Dictionary<int, UserCourseProgress>();

        return BuildCourseDtos(videos, progressMap, isAdmin);
    }

    public async Task<CourseProgressUpdateResponse> UpdateProgressAsync(long telegramId, CourseProgressUpdateRequest request)
    {
        var video = await _courseRepository.GetVideoByIdAsync(request.VideoId)
            ?? throw new KeyNotFoundException("Video dars topilmadi.");

        if (!video.IsActive)
        {
            throw new InvalidOperationException("Ushbu video dars hozircha faol emas.");
        }

        bool isAdmin = await _adminRepository.IsAdminAsync(telegramId);
        var levelVideos = (await _courseRepository.GetActiveVideosByLevelAsync(video.Level)).ToList();
        var progressMap = await _userService.GetCourseProgressMapAsync(telegramId, video.Level);

        var currentCourseState = BuildCourseDtos(levelVideos, progressMap, isAdmin);
        int videoIdx = currentCourseState.FindIndex(v => v.Id == video.Id);
        if (videoIdx < 0 || !currentCourseState[videoIdx].IsUnlocked)
        {
            throw new InvalidOperationException("Oldingi video darsni kamida 80% ko'rmaguningizcha bu dars yopiq.");
        }

        var (savedProgress, scoreEarned, updatedStats) = await _userService.RecordCourseProgressAsync(
            telegramId,
            video.Id,
            request.WatchedSegments);

        int? nextVideoId = videoIdx + 1 < currentCourseState.Count ? currentCourseState[videoIdx + 1].Id : null;
        bool nextVideoUnlocked = nextVideoId.HasValue && (isAdmin || savedProgress.IsCompleted);

        return new CourseProgressUpdateResponse
        {
            VideoId = video.Id,
            WatchedPercent = savedProgress.WatchedPercent,
            WatchedBitmap = savedProgress.WatchedBitmap,
            IsCompleted = savedProgress.IsCompleted,
            NextVideoUnlocked = nextVideoUnlocked,
            NextVideoId = nextVideoId,
            ScoreEarned = scoreEarned,
            UserStats = updatedStats
        };
    }

    // ==========================================
    // 2. Admin: Boshqaruv va papka sinxronlash
    // ==========================================

    public async Task<IEnumerable<CourseVideo>> GetAllVideosAdminAsync(string? level = null)
    {
        string? normalized = string.IsNullOrWhiteSpace(level) ? null : NormalizeLevel(level);
        return await _courseRepository.GetAllVideosAdminAsync(normalized);
    }

    public async Task<CourseSyncResultDto> SyncVideosFromFolderAsync()
    {
        string webRoot = _webHostEnvironment.WebRootPath
            ?? Path.Combine(_webHostEnvironment.ContentRootPath, "wwwroot");
        string videosRoot = Path.Combine(webRoot, "videos");

        foreach (string lvl in SupportedLevels)
        {
            Directory.CreateDirectory(Path.Combine(videosRoot, lvl));
        }

        var existingVideos = (await _courseRepository.GetAllVideosAdminAsync()).ToList();
        var existingByUrl = existingVideos.ToDictionary(v => v.VideoUrl, StringComparer.OrdinalIgnoreCase);
        var foundUrls = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        int addedCount = 0;
        int reactivatedCount = 0;
        int deactivatedCount = 0;

        foreach (string level in SupportedLevels)
        {
            string levelDir = Path.Combine(videosRoot, level);
            var discovered = DiscoverLevelVideos(level, levelDir);

            foreach (var item in discovered)
            {
                foundUrls.Add(item.VideoUrl);

                if (existingByUrl.TryGetValue(item.VideoUrl, out var existing))
                {
                    if (!existing.IsActive)
                    {
                        await _courseRepository.SetVideoActiveAsync(existing.Id, true);
                        reactivatedCount++;
                    }
                }
                else
                {
                    await _courseRepository.AddVideoAsync(item);
                    addedCount++;
                }
            }
        }

        // Serverdagi /videos papkasidan o'chirilgan lokal fayllarni nofaol qilamiz (progress saqlanadi)
        foreach (var existing in existingVideos)
        {
            if (existing.IsActive &&
                existing.VideoUrl.StartsWith("/videos/", StringComparison.OrdinalIgnoreCase) &&
                !foundUrls.Contains(existing.VideoUrl))
            {
                await _courseRepository.SetVideoActiveAsync(existing.Id, false);
                deactivatedCount++;
            }
        }

        var activeCount = (await _courseRepository.GetAllVideosAdminAsync()).Count(v => v.IsActive);
        _logger.LogInformation(
            "Kurs videolari sinxronlandi: +{Added}, qayta faollashtirildi: {Reactivated}, nofaol: {Deactivated}, jami faol: {Total}",
            addedCount, reactivatedCount, deactivatedCount, activeCount);

        return new CourseSyncResultDto
        {
            AddedCount = addedCount,
            ReactivatedCount = reactivatedCount,
            DeactivatedCount = deactivatedCount,
            TotalActiveCount = activeCount
        };
    }

    public async Task<bool> UpdateVideoAsync(int id, CourseVideoUpdateRequest request)
    {
        var existing = await _courseRepository.GetVideoByIdAsync(id);
        if (existing == null)
        {
            return false;
        }

        existing.Level = NormalizeLevel(request.Level);
        existing.Title = request.Title.Trim();
        existing.OrderIndex = request.OrderIndex > 0 ? request.OrderIndex : 1;
        existing.IsActive = request.IsActive;

        return await _courseRepository.UpdateVideoAsync(existing);
    }

    public async Task<bool> DeleteVideoAsync(int id)
    {
        return await _courseRepository.DeleteVideoAsync(id);
    }

    // ==========================================
    // 3. Yordamchi metodlar
    // ==========================================

    private static List<CourseVideoDto> BuildCourseDtos(
        List<CourseVideo> videos,
        Dictionary<int, UserCourseProgress> progressMap,
        bool isAdmin)
    {
        var result = new List<CourseVideoDto>(videos.Count);
        bool previousCompleted = true; // 1-video har doim ochiq

        foreach (var video in videos)
        {
            progressMap.TryGetValue(video.Id, out var progress);
            bool isCompleted = progress?.IsCompleted ?? false;
            bool isUnlocked = isAdmin || previousCompleted;

            result.Add(new CourseVideoDto
            {
                Id = video.Id,
                Level = video.Level,
                Title = video.Title,
                VideoUrl = isUnlocked ? video.VideoUrl : null,
                VideoFormat = video.VideoFormat,
                OrderIndex = video.OrderIndex,
                IsUnlocked = isUnlocked,
                IsCompleted = isCompleted,
                WatchedPercent = progress?.WatchedPercent ?? 0,
                WatchedBitmap = string.IsNullOrEmpty(progress?.WatchedBitmap)
                    ? new string('0', BitmapLength)
                    : progress.WatchedBitmap
            });

            previousCompleted = isCompleted;
        }

        return result;
    }

    private static List<CourseVideo> DiscoverLevelVideos(string level, string levelDir)
    {
        var rawItems = new List<(string FileName, string VideoUrl, string Format, int ParsedOrder, string ParsedTitle)>();

        // 1. HLS papkalar (ichida index.m3u8 bor papkalar)
        foreach (string subDir in Directory.GetDirectories(levelDir))
        {
            string m3u8Path = Path.Combine(subDir, "index.m3u8");
            if (!File.Exists(m3u8Path))
            {
                continue;
            }

            string dirName = Path.GetFileName(subDir);
            var (order, title) = ParseOrderAndTitle(dirName);
            rawItems.Add((dirName, $"/videos/{level}/{dirName}/index.m3u8", "hls", order, title));
        }

        // 2. Oddiy video fayllar (.mp4, .m4v, .webm, .mov)
        foreach (string filePath in Directory.GetFiles(levelDir))
        {
            string ext = Path.GetExtension(filePath).ToLowerInvariant();
            if (!SupportedVideoExtensions.Contains(ext))
            {
                continue;
            }

            string fileName = Path.GetFileName(filePath);
            string baseName = Path.GetFileNameWithoutExtension(filePath);
            var (order, title) = ParseOrderAndTitle(baseName);
            rawItems.Add((fileName, $"/videos/{level}/{fileName}", "mp4", order, title));
        }

        var ordered = rawItems
            .OrderBy(x => x.ParsedOrder == int.MaxValue ? 1 : 0)
            .ThenBy(x => x.ParsedOrder)
            .ThenBy(x => x.FileName, StringComparer.OrdinalIgnoreCase)
            .ToList();

        int nextFallbackOrder = ordered
            .Where(x => x.ParsedOrder != int.MaxValue)
            .Select(x => x.ParsedOrder)
            .DefaultIfEmpty(0)
            .Max() + 1;

        var videos = new List<CourseVideo>(ordered.Count);
        foreach (var item in ordered)
        {
            int orderIndex = item.ParsedOrder != int.MaxValue
                ? item.ParsedOrder
                : nextFallbackOrder++;

            videos.Add(new CourseVideo
            {
                Level = level,
                Title = item.ParsedTitle,
                FileName = item.FileName,
                VideoUrl = item.VideoUrl,
                VideoFormat = item.Format,
                OrderIndex = orderIndex,
                IsActive = true
            });
        }

        return videos;
    }

    private static (int Order, string Title) ParseOrderAndTitle(string rawName)
    {
        var match = OrderPrefixRegex().Match(rawName);
        if (match.Success && int.TryParse(match.Groups[1].Value, out int order) && order > 0)
        {
            string cleanTitle = CleanDisplayTitle(match.Groups[2].Value);
            return (order, string.IsNullOrWhiteSpace(cleanTitle) ? $"{order}-dars" : cleanTitle);
        }

        string fallbackTitle = CleanDisplayTitle(rawName);
        return (int.MaxValue, string.IsNullOrWhiteSpace(fallbackTitle) ? rawName : fallbackTitle);
    }

    private static string CleanDisplayTitle(string value)
    {
        return value.Replace('_', ' ').Trim(' ', '-', '.', '_');
    }

    private static string NormalizeLevel(string? level)
    {
        string upper = (level ?? "A1").Trim().ToUpperInvariant();
        return SupportedLevels.Contains(upper) ? upper : "A1";
    }

    [GeneratedRegex(@"^(\d+)[\s._-]+(.+)$")]
    private static partial Regex OrderPrefixRegex();
}
