using System.Text.RegularExpressions;
using TadierBot.WebApi.DTOs.Course;
using TadierBot.WebApi.Helpers;
using TadierBot.WebApi.Models;
using TadierBot.WebApi.Repositories;
using TadierBot.WebApi.Repositories.Concrete;
using TadierBot.WebApi.Services.Concrete;
using TadierBot.WebApi.Services.Storage;

namespace TadierBot.WebApi.Services;

public partial class CourseService : ICourseService
{
    private const int BitmapLength = 100;
    private const int LessonQuizPassThresholdPercent = 70;
    private const int LessonQuizRewardScore = 15;

    private static readonly string[] SupportedVideoExtensions = [".mp4", ".m4v", ".webm", ".mov"];

    private readonly ICourseRepository _courseRepository;
    private readonly IAdminRepository _adminRepository;
    private readonly IUserService _userService;
    private readonly IFileStorageService _fileStorageService;
    private readonly ILogger<CourseService> _logger;

    public CourseService(
        ICourseRepository courseRepository,
        IAdminRepository adminRepository,
        IUserService userService,
        IFileStorageService fileStorageService,
        ILogger<CourseService> logger)
    {
        _courseRepository = courseRepository;
        _adminRepository = adminRepository;
        _userService = userService;
        _fileStorageService = fileStorageService;
        _logger = logger;
    }

    // ==========================================
    // 1. Foydalanuvchi: Kurs darslari va ochilish holati
    // ==========================================

    public async Task<List<CourseLevelSummaryDto>> GetCourseLevelsAsync(long? telegramId)
    {
        var dbLevels = (await _courseRepository.GetAllLevelsAsync()).ToList();
        if (dbLevels.Count == 0)
        {
            return new List<CourseLevelSummaryDto>();
        }

        var activeVideos = (await _courseRepository.GetAllActiveVideosAsync()).ToList();
        var completedIds = telegramId.HasValue
            ? await _courseRepository.GetCompletedVideoIdsByTelegramIdAsync(telegramId.Value)
            : new HashSet<int>();

        var result = new List<CourseLevelSummaryDto>(dbLevels.Count);
        foreach (var info in dbLevels)
        {
            var levelVideos = activeVideos.Where(v => v.Level.Equals(info.Level, StringComparison.OrdinalIgnoreCase)).ToList();
            int total = levelVideos.Count;
            int completed = levelVideos.Count(v => completedIds.Contains(v.Id));
            int pct = total > 0 ? (int)Math.Round(completed * 100.0 / total) : 0;

            result.Add(new CourseLevelSummaryDto
            {
                Level = info.Level,
                Title = info.Title,
                Description = info.Description,
                TeacherName = info.TeacherName,
                TotalVideos = total,
                CompletedVideos = completed,
                ProgressPercent = pct
            });
        }

        return result;
    }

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
        var levelInfo = await _courseRepository.GetLevelAsync(normalizedLevel);
        var commentsCounts = await _courseRepository.GetCommentsCountByLevelAsync(normalizedLevel);
        var quizCounts = await _courseRepository.GetQuizCountsByLevelAsync(normalizedLevel);

        return BuildCourseDtos(videos, progressMap, isAdmin, levelInfo?.TeacherName, commentsCounts, quizCounts);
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

        var currentCourseState = BuildCourseDtos(levelVideos, progressMap, isAdmin, resolveUrls: false);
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
        bool canAccessHomework = isAdmin || savedProgress.IsCompleted;

        return new CourseProgressUpdateResponse
        {
            VideoId = video.Id,
            WatchedPercent = savedProgress.WatchedPercent,
            WatchedBitmap = savedProgress.WatchedBitmap,
            IsCompleted = savedProgress.IsCompleted,
            NextVideoUnlocked = nextVideoUnlocked,
            NextVideoId = nextVideoId,
            ScoreEarned = scoreEarned,
            HomeworkText = canAccessHomework ? video.HomeworkText : null,
            HomeworkUrl = canAccessHomework ? video.HomeworkUrl : null,
            UserStats = updatedStats
        };
    }

    public async Task<List<CourseCommentDto>> GetCommentsAsync(int videoId)
    {
        var video = await _courseRepository.GetVideoByIdAsync(videoId);
        if (video == null || !video.IsActive)
        {
            throw new KeyNotFoundException("Video dars topilmadi.");
        }

        var comments = await _courseRepository.GetCommentsByVideoIdAsync(videoId);
        return comments.Select(MapCommentToDto).ToList();
    }

    public async Task<CourseCommentDto> AddCommentAsync(int videoId, long telegramId, string authorName, string text)
    {
        var video = await _courseRepository.GetVideoByIdAsync(videoId);
        if (video == null || !video.IsActive)
        {
            throw new KeyNotFoundException("Video dars topilmadi.");
        }

        string cleanedText = text.Trim();
        if (string.IsNullOrWhiteSpace(cleanedText))
        {
            throw new ArgumentException("Izoh matni bo'sh bo'lishi mumkin emas.");
        }
        if (cleanedText.Length > 1000)
        {
            cleanedText = cleanedText[..1000];
        }

        string safeAuthor = string.IsNullOrWhiteSpace(authorName) ? "O'quvchi" : authorName.Trim();
        if (safeAuthor.Length > 150)
        {
            safeAuthor = safeAuthor[..150];
        }

        var created = await _courseRepository.AddCommentAsync(new CourseComment
        {
            VideoId = videoId,
            TelegramId = telegramId,
            AuthorName = safeAuthor,
            CommentText = cleanedText
        });

        return MapCommentToDto(created);
    }

    public async Task<List<CourseLessonQuizQuestionDto>> GetLessonQuizAsync(int videoId, long telegramId)
    {
        await EnsureLessonTasksUnlockedAsync(videoId, telegramId);

        var questions = await _courseRepository.GetQuizQuestionsByVideoIdAsync(videoId);
        return questions.Select(q =>
        {
            var opts = new List<string>(4) { q.OptionA, q.OptionB };
            if (!string.IsNullOrWhiteSpace(q.OptionC)) opts.Add(q.OptionC);
            if (!string.IsNullOrWhiteSpace(q.OptionD)) opts.Add(q.OptionD);

            return new CourseLessonQuizQuestionDto
            {
                Id = q.Id,
                Question = q.Question,
                Options = opts,
                OrderIndex = q.OrderIndex
            };
        }).ToList();
    }

    public async Task<CourseLessonQuizSubmitResponse> SubmitLessonQuizAsync(int videoId, long telegramId, CourseLessonQuizSubmitRequest request)
    {
        await EnsureLessonTasksUnlockedAsync(videoId, telegramId);

        var questions = (await _courseRepository.GetQuizQuestionsByVideoIdAsync(videoId)).ToList();
        if (questions.Count == 0)
        {
            throw new KeyNotFoundException("Ushbu dars uchun test savollari topilmadi.");
        }

        int correctCount = 0;
        foreach (var q in questions)
        {
            if (request.Answers != null && request.Answers.TryGetValue(q.Id, out int selectedIdx) && selectedIdx == q.CorrectOption)
            {
                correctCount++;
            }
        }

        int total = questions.Count;
        int pct = (int)Math.Round(correctCount * 100.0 / total);
        bool isPassed = pct >= LessonQuizPassThresholdPercent;

        int scoreEarned = 0;
        if (isPassed && !await _courseRepository.HasPassedLessonQuizAsync(telegramId, videoId))
        {
            scoreEarned = LessonQuizRewardScore;
            await _userService.AddScoreAndStreakAsync(telegramId, LessonQuizRewardScore);
        }

        await _courseRepository.RecordQuizAttemptAsync(new UserCourseQuizAttempt
        {
            TelegramId = telegramId,
            VideoId = videoId,
            CorrectCount = correctCount,
            TotalQuestions = total,
            IsPassed = isPassed,
            ScoreEarned = scoreEarned
        });

        return new CourseLessonQuizSubmitResponse
        {
            VideoId = videoId,
            CorrectCount = correctCount,
            TotalQuestions = total,
            Percent = pct,
            IsPassed = isPassed,
            ScoreEarned = scoreEarned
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
        _fileStorageService.EnsureConfigured();

        var allKeys = await _fileStorageService.ListKeysAsync("videos/");
        var existingVideos = (await _courseRepository.GetAllVideosAdminAsync()).ToList();
        var existingByUrl = existingVideos.ToDictionary(v => v.VideoUrl, StringComparer.OrdinalIgnoreCase);
        var foundUrls = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        int addedCount = 0;
        int reactivatedCount = 0;
        int deactivatedCount = 0;

        var dbLevels = (await _courseRepository.GetAllLevelsAsync()).Select(l => l.Level).ToList();
        foreach (string level in dbLevels)
        {
            var discovered = DiscoverLevelVideosFromKeys(level, allKeys);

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

        // Fayl serveridan o'chirilgan (yoki eski /videos lokal yo'lidagi) darslarni nofaol qilamiz (progress saqlanadi)
        foreach (var existing in existingVideos)
        {
            bool isManagedStorageOrLegacy =
                _fileStorageService.IsStorageKey(existing.VideoUrl) ||
                existing.VideoUrl.StartsWith("/videos/", StringComparison.OrdinalIgnoreCase);

            if (existing.IsActive && isManagedStorageOrLegacy && !foundUrls.Contains(existing.VideoUrl))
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
        if (request.DurationText != null) existing.DurationText = TrimToNull(request.DurationText);
        if (request.ThumbnailUrl != null) existing.ThumbnailUrl = TrimToNull(request.ThumbnailUrl);
        if (request.Notes != null) existing.Notes = TrimToNull(request.Notes);
        if (request.RememberRules != null) existing.RememberRules = TrimToNull(request.RememberRules);
        if (request.HomeworkText != null) existing.HomeworkText = TrimToNull(request.HomeworkText);
        if (request.HomeworkUrl != null) existing.HomeworkUrl = TrimToNull(request.HomeworkUrl);
        if (request.MentorUrl != null) existing.MentorUrl = TrimToNull(request.MentorUrl);

        return await _courseRepository.UpdateVideoAsync(existing);
    }

    public async Task<bool> DeleteVideoAsync(int id)
    {
        return await _courseRepository.DeleteVideoAsync(id);
    }

    public async Task<bool> UpdateCourseLevelAsync(string level, CourseLevelUpdateRequest request)
    {
        string normalized = NormalizeLevel(level);
        var existing = await _courseRepository.GetLevelAsync(normalized);
        int nextOrderIndex = existing?.OrderIndex ?? ((await _courseRepository.GetAllLevelsAsync()).Count() + 1);

        return await _courseRepository.UpsertLevelAsync(new CourseLevelInfo
        {
            Level = normalized,
            Title = request.Title.Trim(),
            Description = request.Description != null ? TrimToNull(request.Description) : existing?.Description,
            TeacherName = request.TeacherName != null ? TrimToNull(request.TeacherName) : existing?.TeacherName,
            OrderIndex = nextOrderIndex,
            IsActive = true
        });
    }

    public async Task<List<AdminCourseLessonQuizQuestionDto>> GetQuizQuestionsAdminAsync(int videoId)
    {
        var video = await _courseRepository.GetVideoByIdAsync(videoId)
            ?? throw new KeyNotFoundException("Video dars topilmadi.");

        var questions = await _courseRepository.GetQuizQuestionsByVideoIdAsync(video.Id);
        return questions.Select(q => new AdminCourseLessonQuizQuestionDto
        {
            Id = q.Id,
            VideoId = q.VideoId,
            Question = q.Question,
            OptionA = q.OptionA,
            OptionB = q.OptionB,
            OptionC = q.OptionC,
            OptionD = q.OptionD,
            CorrectOption = q.CorrectOption,
            OrderIndex = q.OrderIndex
        }).ToList();
    }

    public async Task<int> AddQuizQuestionAsync(int videoId, AdminCreateCourseQuizQuestionRequest request)
    {
        var video = await _courseRepository.GetVideoByIdAsync(videoId)
            ?? throw new KeyNotFoundException("Video dars topilmadi.");

        if (request.CorrectOption < 0 || request.CorrectOption > 3)
        {
            throw new ArgumentException("To'g'ri javob indeksi 0 dan 3 gacha bo'lishi kerak.");
        }

        string? optC = TrimToNull(request.OptionC);
        string? optD = TrimToNull(request.OptionD);
        if ((request.CorrectOption == 2 && optC == null) || (request.CorrectOption == 3 && optD == null))
        {
            throw new ArgumentException("Tanlangan to'g'ri javob varianti bo'sh bo'lishi mumkin emas.");
        }

        return await _courseRepository.AddQuizQuestionAsync(new CourseQuizQuestion
        {
            VideoId = video.Id,
            Question = request.Question.Trim(),
            OptionA = request.OptionA.Trim(),
            OptionB = request.OptionB.Trim(),
            OptionC = optC,
            OptionD = optD,
            CorrectOption = request.CorrectOption,
            OrderIndex = request.OrderIndex > 0 ? request.OrderIndex : 1
        });
    }

    public async Task<bool> DeleteQuizQuestionAsync(int questionId)
    {
        return await _courseRepository.DeleteQuizQuestionAsync(questionId);
    }

    // ==========================================
    // 3. Yordamchi metodlar
    // ==========================================

    private async Task EnsureLessonTasksUnlockedAsync(int videoId, long telegramId)
    {
        var video = await _courseRepository.GetVideoByIdAsync(videoId)
            ?? throw new KeyNotFoundException("Video dars topilmadi.");

        if (!video.IsActive)
        {
            throw new InvalidOperationException("Ushbu video dars hozircha faol emas.");
        }

        bool isAdmin = await _adminRepository.IsAdminAsync(telegramId);
        if (isAdmin)
        {
            return;
        }

        var progressMap = await _userService.GetCourseProgressMapAsync(telegramId, video.Level);
        if (!progressMap.TryGetValue(videoId, out var progress) || !progress.IsCompleted)
        {
            throw new InvalidOperationException("Bu bo'limni ochish uchun avval video darsni kamida 80% ko'rishingiz kerak.");
        }
    }

    private static CourseCommentDto MapCommentToDto(CourseComment c) => new()
    {
        Id = c.Id,
        AuthorName = c.AuthorName,
        Text = c.CommentText,
        CreatedAt = c.CreatedAt.ToTashkentString()
    };

    private static string? TrimToNull(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private List<CourseVideoDto> BuildCourseDtos(
        List<CourseVideo> videos,
        Dictionary<int, UserCourseProgress> progressMap,
        bool isAdmin,
        string? teacherName = null,
        Dictionary<int, int>? commentsCounts = null,
        Dictionary<int, int>? quizCounts = null,
        bool resolveUrls = true)
    {
        var result = new List<CourseVideoDto>(videos.Count);
        bool previousCompleted = true; // 1-video har doim ochiq

        foreach (var video in videos)
        {
            progressMap.TryGetValue(video.Id, out var progress);
            bool isCompleted = progress?.IsCompleted ?? false;
            bool isUnlocked = isAdmin || previousCompleted;
            bool canAccessTasks = isAdmin || isCompleted;

            string? resolvedThumbnail = null;
            if (!string.IsNullOrWhiteSpace(video.ThumbnailUrl))
            {
                resolvedThumbnail = _fileStorageService.IsStorageKey(video.ThumbnailUrl)
                    ? _fileStorageService.ResolveReadUrl(video.ThumbnailUrl)
                    : video.ThumbnailUrl;
            }

            result.Add(new CourseVideoDto
            {
                Id = video.Id,
                Level = video.Level,
                Title = video.Title,
                VideoUrl = isUnlocked
                    ? (resolveUrls ? _fileStorageService.ResolveReadUrl(video.VideoUrl) : video.VideoUrl)
                    : null,
                VideoFormat = video.VideoFormat,
                OrderIndex = video.OrderIndex,
                IsUnlocked = isUnlocked,
                IsCompleted = isCompleted,
                WatchedPercent = progress?.WatchedPercent ?? 0,
                WatchedBitmap = string.IsNullOrEmpty(progress?.WatchedBitmap)
                    ? new string('0', BitmapLength)
                    : progress.WatchedBitmap,
                DurationText = video.DurationText,
                ThumbnailUrl = resolvedThumbnail,
                Notes = isUnlocked ? video.Notes : null,
                RememberRules = isUnlocked ? video.RememberRules : null,
                HomeworkText = canAccessTasks ? video.HomeworkText : null,
                HomeworkUrl = canAccessTasks ? video.HomeworkUrl : null,
                MentorUrl = isUnlocked ? video.MentorUrl : null,
                TeacherName = teacherName,
                CommentsCount = commentsCounts != null && commentsCounts.TryGetValue(video.Id, out int cc) ? cc : 0,
                QuizCount = quizCounts != null && quizCounts.TryGetValue(video.Id, out int qc) ? qc : 0
            });

            previousCompleted = isCompleted;
        }

        return result;
    }

    private static List<CourseVideo> DiscoverLevelVideosFromKeys(string level, List<string> allKeys)
    {
        var rawItems = new List<(string FileName, string VideoUrl, string Format, int ParsedOrder, string ParsedTitle)>();
        string levelPrefix = $"videos/{level}/";

        foreach (string key in allKeys)
        {
            if (!key.StartsWith(levelPrefix, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            string relative = key[levelPrefix.Length..];
            if (string.IsNullOrWhiteSpace(relative))
            {
                continue;
            }

            int slashIdx = relative.IndexOf('/');
            if (slashIdx > 0)
            {
                string subName = relative[(slashIdx + 1)..];
                if (!subName.Equals("index.m3u8", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                string dirName = relative[..slashIdx];
                var (order, title) = ParseOrderAndTitle(dirName);
                rawItems.Add((dirName, key, "hls", order, title));
                continue;
            }

            string ext = Path.GetExtension(relative).ToLowerInvariant();
            if (!SupportedVideoExtensions.Contains(ext))
            {
                continue;
            }

            string baseName = Path.GetFileNameWithoutExtension(relative);
            var (mp4Order, mp4Title) = ParseOrderAndTitle(baseName);
            rawItems.Add((relative, key, "mp4", mp4Order, mp4Title));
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
        string trimmed = (level ?? string.Empty).Trim().ToUpperInvariant();
        return string.IsNullOrWhiteSpace(trimmed) ? "A1" : trimmed;
    }

    [GeneratedRegex(@"^(\d+)[\s._-]+(.+)$")]
    private static partial Regex OrderPrefixRegex();
}
