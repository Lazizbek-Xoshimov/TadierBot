namespace TadierBot.WebApi.Services.Storage;

/// <summary>
/// S3-kompatibel fayl serveri (Backblaze B2 / MinIO) bilan ishlash interfeysi
/// </summary>
public interface IFileStorageService
{
    bool IsConfigured { get; }

    void EnsureConfigured();

    Task<string> UploadAsync(
        Stream stream,
        string objectKey,
        string contentType,
        CancellationToken cancellationToken = default);

    Task<List<string>> ListKeysAsync(string prefix, CancellationToken cancellationToken = default);

    string? ResolveReadUrl(string? pathOrKey, bool inlineDocument = false);

    bool IsStorageKey(string? pathOrUrl);

    Task<Stream?> OpenReadAsync(string objectKey, CancellationToken cancellationToken = default);
}
