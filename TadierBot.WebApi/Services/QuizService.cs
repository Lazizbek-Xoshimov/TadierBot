using TadierBot.WebApi.DTOs.Quiz;
using TadierBot.WebApi.Models;
using TadierBot.WebApi.Repositories;
using TadierBot.WebApi.Services.Storage;
using Telegram.Bot;
using Telegram.Bot.Types;
using Telegram.Bot.Types.Enums;

namespace TadierBot.WebApi.Services;

public class QuizService : IQuizService
{
    private readonly IQuizRepository _quizRepository;
    private readonly ITelegramBotClient _botClient;
    private readonly IFileStorageService _fileStorageService;
    private readonly ILogger<QuizService> _logger;

    public QuizService(
        IQuizRepository quizRepository,
        ITelegramBotClient botClient,
        IFileStorageService fileStorageService,
        ILogger<QuizService> logger)
    {
        _quizRepository = quizRepository;
        _botClient = botClient;
        _fileStorageService = fileStorageService;
        _logger = logger;
    }

    // ==========================================
    // 1. Admin va Foydalanuvchi: Matn va Audio materiallar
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
    // 2. Audio va matn fayllarni S3 fayl serveriga saqlash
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

