using TadierBot.WebApi.DTOs.Quiz;
using TadierBot.WebApi.Models;
using TadierBot.WebApi.Repositories;
using TadierBot.WebApi.Services.Concrete;
using TadierBot.WebApi.Services.Storage;
using Telegram.Bot;
using Telegram.Bot.Types;
using Telegram.Bot.Types.Enums;

namespace TadierBot.WebApi.Services;

public class QuizService : IQuizService
{
    private readonly IQuizRepository _quizRepository;
    private readonly IUserService _userService;
    private readonly ITelegramBotClient _botClient;
    private readonly IFileStorageService _fileStorageService;
    private readonly ILogger<QuizService> _logger;

    public QuizService(
        IQuizRepository quizRepository,
        IUserService userService,
        ITelegramBotClient botClient,
        IFileStorageService fileStorageService,
        ILogger<QuizService> logger)
    {
        _quizRepository = quizRepository;
        _userService = userService;
        _botClient = botClient;
        _fileStorageService = fileStorageService;
        _logger = logger;
    }

    // ==========================================
    // 1. Foydalanuvchi: 20 talik Daraja testi
    // ==========================================

    public async Task<QuizTestResponse> GetPlacementTestAsync()
    {
        var response = new QuizTestResponse();

        // A. 10 ta Reading savollarini yig'ish
        var readingPassages = await AssemblePassagesForTestAsync("Reading", targetCount: 10);
        response.ReadingPassages = readingPassages;
        response.TotalReadingQuestions = readingPassages.Sum(p => p.Questions.Count);

        // B. 10 ta Listening savollarini yig'ish
        var listeningPassages = await AssemblePassagesForTestAsync("Listening", targetCount: 10);
        response.ListeningPassages = listeningPassages;
        response.TotalListeningQuestions = listeningPassages.Sum(p => p.Questions.Count);

        response.TotalQuestions = response.TotalReadingQuestions + response.TotalListeningQuestions;
        return response;
    }

    private async Task<List<QuizPassageDto>> AssemblePassagesForTestAsync(string type, int targetCount)
    {
        var passages = (await _quizRepository.GetAllPassagesAsync(type)).ToList();
        if (passages.Count == 0) return new List<QuizPassageDto>();

        var passageIds = passages.Select(p => p.Id);
        var allQuestions = (await _quizRepository.GetQuestionsByPassageIdsAsync(passageIds)).ToList();
        if (allQuestions.Count == 0) return new List<QuizPassageDto>();

        // Savollarni tegishli passage'lar bo'yicha guruhlash va har safar tasodifiy (random) aralashtirish
        var questionsByPassage = allQuestions
            .GroupBy(q => q.PassageId)
            .ToDictionary(g => g.Key, g => g.OrderBy(_ => Guid.NewGuid()).ToList());

        // Faqat ichida savoli bor passage'larni olish va randomlashtirish
        var validPassages = passages
            .Where(p => questionsByPassage.ContainsKey(p.Id) && questionsByPassage[p.Id].Count > 0)
            .OrderBy(_ => Guid.NewGuid())
            .ToList();

        if (validPassages.Count == 0) return new List<QuizPassageDto>();

        // Har bir passage uchun tanlangan savollar ro'yxati
        var selectedQuestionsByPassage = validPassages.ToDictionary(p => p.Id, _ => new List<QuizQuestion>());
        int collectedQuestions = 0;

        // Barcha matnlardan navbatma-navbat (aylanma / random tartibda) savollarni yig'amiz
        while (collectedQuestions < targetCount)
        {
            bool anyAddedInThisRound = false;

            foreach (var passage in validPassages.OrderBy(_ => Guid.NewGuid()))
            {
                if (collectedQuestions >= targetCount) break;

                var availQuestions = questionsByPassage[passage.Id];
                if (availQuestions.Count > 0)
                {
                    var q = availQuestions[0];
                    availQuestions.RemoveAt(0);

                    selectedQuestionsByPassage[passage.Id].Add(q);
                    collectedQuestions++;
                    anyAddedInThisRound = true;
                }
            }

            if (!anyAddedInThisRound) break;
        }

        var selectedDtos = new List<QuizPassageDto>();

        foreach (var passage in validPassages)
        {
            var pQuestions = selectedQuestionsByPassage[passage.Id];
            if (pQuestions.Count > 0)
            {
                bool isReading = string.Equals(passage.Type, "Reading", StringComparison.OrdinalIgnoreCase);
                string? rawFileUrl = passage.FileUrl ?? passage.Url ?? passage.AudioUrl;

                selectedDtos.Add(new QuizPassageDto
                {
                    Id = passage.Id,
                    Type = passage.Type,
                    Title = passage.Title,
                    Content = passage.Content,
                    FileUrl = _fileStorageService.ResolveReadUrl(rawFileUrl, inlineDocument: isReading),
                    Level = passage.Level,
                    Questions = pQuestions.Select(q => new QuizQuestionDto
                    {
                        Id = q.Id,
                        PassageId = q.PassageId,
                        QuestionText = q.QuestionText,
                        OptionA = q.OptionA,
                        OptionB = q.OptionB,
                        OptionC = q.OptionC,
                        OptionD = q.OptionD,
                        OrderIndex = q.OrderIndex
                    }).ToList()
                });
            }
        }

        return selectedDtos;
    }

    public async Task<QuizResultResponse> SubmitPlacementTestAsync(long telegramId, QuizSubmitRequest request)
    {
        var questionIds = request.Answers.Select(a => a.QuestionId).Distinct().ToList();
        var correctAnswersMap = await _quizRepository.GetCorrectAnswersByIdsAsync(questionIds);

        int correctCount = 0;
        foreach (var answer in request.Answers)
        {
            if (correctAnswersMap.TryGetValue(answer.QuestionId, out int correctOpt) &&
                answer.SelectedOption == correctOpt)
            {
                correctCount++;
            }
        }

        int totalQuestions = request.Answers.Count > 0 ? request.Answers.Count : 20;
        double percentage = Math.Round((double)correctCount / totalQuestions * 100, 1);

        // Darajani va beriladigan ballni hisoblash (Goethe/CEFR mezonlari)
        string assignedLevel;
        int earnedScore;

        if (correctCount >= 17)
        {
            assignedLevel = "B2";
            earnedScore = (correctCount * 5) + 20; // Bonus bilan
        }
        else if (correctCount >= 12)
        {
            assignedLevel = "B1";
            earnedScore = (correctCount * 5) + 10; // Bonus bilan
        }
        else if (correctCount >= 7)
        {
            assignedLevel = "A2";
            earnedScore = correctCount * 5;
        }
        else
        {
            assignedLevel = "A1";
            earnedScore = correctCount * 5;
        }

        // Foydalanuvchi profiliga yangi daraja va ballni saqlash
        var userStats = await _userService.SetPlacementTestResultAsync(telegramId, assignedLevel, earnedScore);

        // Natijani tarix jadvaliga yozish
        var attempt = new UserQuizAttempt
        {
            TelegramId = telegramId,
            CorrectAnswersCount = correctCount,
            TotalQuestionsCount = totalQuestions,
            ScoreEarned = earnedScore,
            AssignedLevel = assignedLevel,
            CompletedAt = DateTime.UtcNow
        };
        await _quizRepository.AddAttemptAsync(attempt);

        return new QuizResultResponse
        {
            TotalQuestions = totalQuestions,
            CorrectAnswersCount = correctCount,
            Percentage = percentage,
            AssignedLevel = assignedLevel,
            ScoreEarned = earnedScore,
            UserStats = userStats
        };
    }

    // ==========================================
    // 2. Admin: Matn va Audio materiallar
    // ==========================================

    public async Task<QuizPassage> CreatePassageAsync(QuizPassageCreateRequest request)
    {
        var passage = new QuizPassage
        {
            Type = request.Type,
            Title = request.Title.Trim(),
            Content = request.Content?.Trim(),
            Url = (request.Url ?? request.FileUrl ?? request.AudioUrl)?.Trim(),
            Level = request.Level.Trim().ToUpper(),
            CreatedAt = DateTime.UtcNow
        };

        passage.Id = await _quizRepository.AddPassageAsync(passage);
        return passage;
    }

    public async Task<IEnumerable<QuizPassage>> GetAllPassagesAsync(string? type = null)
    {
        var passages = (await _quizRepository.GetAllPassagesAsync(type)).ToList();
        foreach (var passage in passages)
        {
            if (!string.IsNullOrWhiteSpace(passage.FileUrl))
            {
                bool isReading = string.Equals(passage.Type, "Reading", StringComparison.OrdinalIgnoreCase);
                passage.FileUrl = _fileStorageService.ResolveReadUrl(passage.FileUrl, inlineDocument: isReading);
            }
        }

        return passages;
    }

    public async Task<bool> DeletePassageAsync(int id)
    {
        return await _quizRepository.DeletePassageAsync(id);
    }

    // ==========================================
    // 3. Admin: Savollar (QuizQuestions)
    // ==========================================

    public async Task<QuizQuestion> CreateQuestionAsync(QuizQuestionCreateRequest request)
    {
        var question = new QuizQuestion
        {
            PassageId = request.PassageId,
            QuestionText = request.QuestionText.Trim(),
            OptionA = request.OptionA.Trim(),
            OptionB = request.OptionB.Trim(),
            OptionC = string.IsNullOrWhiteSpace(request.OptionC) ? null : request.OptionC.Trim(),
            OptionD = string.IsNullOrWhiteSpace(request.OptionD) ? null : request.OptionD.Trim(),
            CorrectOption = request.CorrectOption,
            OrderIndex = request.OrderIndex,
            CreatedAt = DateTime.UtcNow
        };

        question.Id = await _quizRepository.AddQuestionAsync(question);
        return question;
    }

    public async Task<IEnumerable<QuizAdminQuestionDto>> GetAllAdminQuestionsAsync(string? search = null, string? level = null, string? type = null)
    {
        return await _quizRepository.GetAllAdminQuestionsAsync(search?.Trim(), level, type);
    }

    public async Task<bool> UpdateQuestionAsync(int id, QuizQuestionCreateRequest request)
    {
        var existing = await _quizRepository.GetQuestionByIdAsync(id);
        if (existing == null)
            return false;

        existing.PassageId = request.PassageId;
        existing.QuestionText = request.QuestionText.Trim();
        existing.OptionA = request.OptionA.Trim();
        existing.OptionB = request.OptionB.Trim();
        existing.OptionC = string.IsNullOrWhiteSpace(request.OptionC) ? null : request.OptionC.Trim();
        existing.OptionD = string.IsNullOrWhiteSpace(request.OptionD) ? null : request.OptionD.Trim();
        existing.CorrectOption = request.CorrectOption;
        existing.OrderIndex = request.OrderIndex;

        return await _quizRepository.UpdateQuestionAsync(existing);
    }

    public async Task<bool> DeleteQuestionAsync(int id)
    {
        return await _quizRepository.DeleteQuestionAsync(id);
    }

    // ==========================================
    // 4. Audio va matn fayllarni S3 fayl serveriga saqlash
    // ==========================================

    public async Task<string> SaveAudioFileAsync(IFormFile file)
    {
        if (file == null || file.Length == 0)
            throw new ArgumentException("Audio fayl tanlanmagan.");

        var allowedExtensions = new[] { ".mp3", ".wav", ".ogg", ".m4a", ".aac" };
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!allowedExtensions.Contains(extension))
            throw new ArgumentException("Faqat audio fayllar (.mp3, .wav, .ogg, .m4a, .aac) ruxsat etiladi.");

        _fileStorageService.EnsureConfigured();

        string objectKey = $"audio/{Guid.NewGuid():N}{extension}";
        await using var uploadStream = file.OpenReadStream();
        return await _fileStorageService.UploadAsync(uploadStream, objectKey, GetContentType(extension));
    }

    public async Task<QuizFileUploadResponse> SaveTextFileAsync(IFormFile file)
    {
        if (file == null || file.Length == 0)
            throw new ArgumentException("Matn fayli tanlanmagan.");

        var allowedExtensions = new[] { ".txt", ".pdf", ".doc", ".docx", ".rtf", ".odt" };
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!allowedExtensions.Contains(extension))
            throw new ArgumentException("Faqat matn va hujjat fayllari (.txt, .pdf, .doc, .docx, .rtf, .odt) ruxsat etiladi.");

        _fileStorageService.EnsureConfigured();

        string content = string.Empty;
        if (extension == ".txt" || extension == ".rtf")
        {
            using var reader = new StreamReader(file.OpenReadStream(), System.Text.Encoding.UTF8);
            content = await reader.ReadToEndAsync();
        }

        string objectKey = $"texts/{Guid.NewGuid():N}{extension}";
        await using var uploadStream = file.OpenReadStream();
        await _fileStorageService.UploadAsync(uploadStream, objectKey, GetContentType(extension));

        return new QuizFileUploadResponse
        {
            FileUrl = objectKey,
            FileName = file.FileName,
            Content = content
        };
    }

    public async Task<bool> SendPassageFileToBotAsync(long telegramId, int passageId)
    {
        var passage = await _quizRepository.GetPassageByIdAsync(passageId);
        if (passage == null)
        {
            throw new KeyNotFoundException($"ID={passageId} bo'lgan material topilmadi.");
        }

        var fileUrl = passage.FileUrl ?? passage.Url ?? passage.AudioUrl;
        var isAudio = string.Equals(passage.Type, "Listening", StringComparison.OrdinalIgnoreCase);

        // 1. Agar fayl S3 serverida yoki tashqi URL da bo'lsa
        if (!string.IsNullOrWhiteSpace(fileUrl))
        {
            string cleanPath = fileUrl.Split('?')[0];
            string ext = Path.GetExtension(cleanPath);
            string rawTitle = !string.IsNullOrWhiteSpace(passage.Title) ? passage.Title.Trim() : "Hujjat";
            string safeFileName = string.IsNullOrEmpty(ext) ? rawTitle : $"{rawTitle}{ext}";

            if (_fileStorageService.IsStorageKey(fileUrl))
            {
                await using var stream = await _fileStorageService.OpenReadAsync(fileUrl);
                if (stream != null)
                {
                    await SendPassageMediaAsync(
                        telegramId,
                        passage,
                        InputFile.FromStream(stream, safeFileName),
                        ext,
                        isAudio);
                    return true;
                }

                _logger.LogWarning("Fayl serveridan obyekt topilmadi: {ObjectKey}", fileUrl);
            }
            else if (Uri.TryCreate(fileUrl, UriKind.Absolute, out var externalUri) &&
                     (externalUri.Scheme == Uri.UriSchemeHttp || externalUri.Scheme == Uri.UriSchemeHttps))
            {
                await SendPassageMediaAsync(
                    telegramId,
                    passage,
                    InputFile.FromUri(externalUri),
                    ext,
                    isAudio);
                return true;
            }
        }

        // 2. Agar fayl emas, to'g'ridan-to'g'ri matn (Content) bo'lsa
        if (!string.IsNullOrWhiteSpace(passage.Content))
        {
            var safeTitle = !string.IsNullOrWhiteSpace(passage.Title) ? passage.Title.Trim() : "Matn";
            var bytes = System.Text.Encoding.UTF8.GetBytes(passage.Content);
            using var memStream = new MemoryStream(bytes);
            var inputFile = InputFile.FromStream(memStream, $"{safeTitle}.txt");
            var docCaption = $"📖 <b>{passage.Title}</b> ({passage.Level} Daraja)\n\n<i>Nemis tili o'qish matni (Lesen)</i>";

            await _botClient.SendDocument(
                chatId: telegramId,
                document: inputFile,
                caption: docCaption,
                parseMode: ParseMode.Html);

            return true;
        }

        return false;
    }

    private async Task SendPassageMediaAsync(
        long telegramId,
        QuizPassage passage,
        InputFile media,
        string ext,
        bool isAudio)
    {
        bool sendAsAudio = isAudio ||
            ext.Equals(".mp3", StringComparison.OrdinalIgnoreCase) ||
            ext.Equals(".m4a", StringComparison.OrdinalIgnoreCase) ||
            ext.Equals(".wav", StringComparison.OrdinalIgnoreCase);

        if (sendAsAudio)
        {
            var audioCaption = $"🎧 <b>{passage.Title}</b> ({passage.Level} Daraja)\n\n<i>Nemis tili audio dialogi (Hören)</i>";
            await _botClient.SendAudio(
                chatId: telegramId,
                audio: media,
                caption: audioCaption,
                title: passage.Title,
                performer: "Tadier | Nemis tili",
                parseMode: ParseMode.Html);
        }
        else
        {
            var docCaption = $"📖 <b>{passage.Title}</b> ({passage.Level} Daraja)\n\n<i>Nemis tili o'qish materiali (Lesen)</i>";
            await _botClient.SendDocument(
                chatId: telegramId,
                document: media,
                caption: docCaption,
                parseMode: ParseMode.Html);
        }
    }

    private static string GetContentType(string extension) => extension switch
    {
        ".mp3" => "audio/mpeg",
        ".wav" => "audio/wav",
        ".ogg" => "audio/ogg",
        ".m4a" => "audio/mp4",
        ".aac" => "audio/aac",
        ".pdf" => "application/pdf",
        ".txt" => "text/plain; charset=utf-8",
        ".rtf" => "application/rtf",
        ".doc" => "application/msword",
        ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".odt" => "application/vnd.oasis.opendocument.text",
        _ => "application/octet-stream"
    };
}

