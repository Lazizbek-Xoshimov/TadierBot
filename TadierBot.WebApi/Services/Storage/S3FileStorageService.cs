using System.Net;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Options;
using TadierBot.WebApi.Configurations;

namespace TadierBot.WebApi.Services.Storage;

/// <summary>
/// Backblaze B2, MinIO va boshqa S3-kompatibel fayl serverlari bilan ishlovchi servis
/// </summary>
public sealed class S3FileStorageService : IFileStorageService, IDisposable
{
    private readonly IAmazonS3 _s3Client;
    private readonly StorageSettings _settings;
    private readonly ILogger<S3FileStorageService> _logger;

    public S3FileStorageService(
        IOptions<StorageSettings> storageOptions,
        ILogger<S3FileStorageService> logger)
    {
        _settings = storageOptions.Value;
        _logger = logger;
        _s3Client = CreateS3Client(_settings);
    }

    public bool IsConfigured =>
        _settings.Enabled &&
        !string.IsNullOrWhiteSpace(_settings.ServiceUrl) &&
        !string.IsNullOrWhiteSpace(_settings.BucketName) &&
        !string.IsNullOrWhiteSpace(_settings.AccessKey) &&
        !string.IsNullOrWhiteSpace(_settings.SecretKey) &&
        !IsPlaceholderValue(_settings.BucketName) &&
        !IsPlaceholderValue(_settings.AccessKey) &&
        !IsPlaceholderValue(_settings.SecretKey);

    public void EnsureConfigured()
    {
        if (!IsConfigured)
        {
            throw new InvalidOperationException(
                "Fayl serveri (StorageSettings) yoqilmagan yoki BucketName/AccessKey/SecretKey to'ldirilmagan.");
        }
    }

    public bool IsStorageKey(string? pathOrUrl)
    {
        if (string.IsNullOrWhiteSpace(pathOrUrl))
        {
            return false;
        }

        string trimmed = pathOrUrl.Trim();
        return !trimmed.StartsWith("/", StringComparison.Ordinal) &&
               !trimmed.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
               !trimmed.StartsWith("https://", StringComparison.OrdinalIgnoreCase);
    }

    public async Task<string> UploadAsync(
        Stream stream,
        string objectKey,
        string contentType,
        CancellationToken cancellationToken = default)
    {
        EnsureConfigured();
        string normalizedKey = NormalizeKey(objectKey);

        var request = new PutObjectRequest
        {
            BucketName = _settings.BucketName.Trim(),
            Key = normalizedKey,
            InputStream = stream,
            AutoCloseStream = false,
            ContentType = string.IsNullOrWhiteSpace(contentType) ? "application/octet-stream" : contentType,
            DisablePayloadSigning = true
        };

        await _s3Client.PutObjectAsync(request, cancellationToken);
        return normalizedKey;
    }

    public async Task<List<string>> ListKeysAsync(string prefix, CancellationToken cancellationToken = default)
    {
        EnsureConfigured();
        string normalizedPrefix = NormalizeKey(prefix);
        var keys = new List<string>();
        string? continuationToken = null;

        do
        {
            var request = new ListObjectsV2Request
            {
                BucketName = _settings.BucketName.Trim(),
                Prefix = normalizedPrefix,
                ContinuationToken = continuationToken
            };

            var response = await _s3Client.ListObjectsV2Async(request, cancellationToken);
            if (response.S3Objects != null)
            {
                foreach (var obj in response.S3Objects)
                {
                    if (!string.IsNullOrWhiteSpace(obj.Key) && !obj.Key.EndsWith("/", StringComparison.Ordinal))
                    {
                        keys.Add(obj.Key);
                    }
                }
            }

            continuationToken = response.IsTruncated == true ? response.NextContinuationToken : null;
        }
        while (!string.IsNullOrEmpty(continuationToken));

        return keys;
    }

    public string? ResolveReadUrl(string? pathOrKey, bool inlineDocument = false)
    {
        if (string.IsNullOrWhiteSpace(pathOrKey))
        {
            return pathOrKey;
        }

        string trimmed = pathOrKey.Trim();
        if (!IsStorageKey(trimmed))
        {
            return trimmed;
        }

        if (!IsConfigured)
        {
            _logger.LogWarning("StorageSettings sozlanmagani sababli Presigned URL yaratilmadi: {Key}", trimmed);
            return trimmed;
        }

        string normalizedKey = NormalizeKey(trimmed);
        int expiryMinutes = _settings.PresignedUrlExpiryMinutes > 0 ? _settings.PresignedUrlExpiryMinutes : 120;

        var request = new GetPreSignedUrlRequest
        {
            BucketName = _settings.BucketName.Trim(),
            Key = normalizedKey,
            Verb = HttpVerb.GET,
            Protocol = _settings.ServiceUrl.Trim().StartsWith("http://", StringComparison.OrdinalIgnoreCase)
                ? Protocol.HTTP
                : Protocol.HTTPS,
            Expires = DateTime.UtcNow.AddMinutes(expiryMinutes)
        };

        if (inlineDocument)
        {
            request.ResponseHeaderOverrides.ContentDisposition = "inline";
            if (normalizedKey.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase))
            {
                request.ResponseHeaderOverrides.ContentType = "application/pdf";
            }
            else if (normalizedKey.EndsWith(".txt", StringComparison.OrdinalIgnoreCase))
            {
                request.ResponseHeaderOverrides.ContentType = "text/plain; charset=utf-8";
            }
        }

        return _s3Client.GetPreSignedURL(request);
    }

    public async Task<Stream?> OpenReadAsync(string objectKey, CancellationToken cancellationToken = default)
    {
        EnsureConfigured();
        string normalizedKey = NormalizeKey(objectKey);

        try
        {
            var response = await _s3Client.GetObjectAsync(
                _settings.BucketName.Trim(),
                normalizedKey,
                cancellationToken);
            return new S3ObjectStream(response);
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            _logger.LogWarning("Fayl serveridan obyekt topilmadi: {ObjectKey}", normalizedKey);
            return null;
        }
    }

    public void Dispose() => _s3Client.Dispose();

    private static AmazonS3Client CreateS3Client(StorageSettings settings)
    {
        var s3Config = new AmazonS3Config
        {
            ServiceURL = string.IsNullOrWhiteSpace(settings.ServiceUrl)
                ? "https://s3.eu-central-003.backblazeb2.com"
                : settings.ServiceUrl.Trim(),
            ForcePathStyle = settings.ForcePathStyle,
            AuthenticationRegion = string.IsNullOrWhiteSpace(settings.Region) ? null : settings.Region.Trim(),
            RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
            ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED
        };

        string accessKey = string.IsNullOrWhiteSpace(settings.AccessKey) ? "unconfigured" : settings.AccessKey.Trim();
        string secretKey = string.IsNullOrWhiteSpace(settings.SecretKey) ? "unconfigured" : settings.SecretKey.Trim();
        return new AmazonS3Client(accessKey, secretKey, s3Config);
    }

    private static string NormalizeKey(string key) =>
        key.Trim().Replace('\\', '/').TrimStart('/');

    private static bool IsPlaceholderValue(string value) =>
        value.Trim().StartsWith("SIZNING_", StringComparison.OrdinalIgnoreCase) ||
        value.Trim().StartsWith("YOUR_", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// S3 javob oqimini egasi bilan birga xavfsiz yopuvchi Stream o'rami
    /// </summary>
    private sealed class S3ObjectStream : Stream
    {
        private readonly GetObjectResponse _response;
        private readonly Stream _inner;

        public S3ObjectStream(GetObjectResponse response)
        {
            _response = response;
            _inner = response.ResponseStream;
        }

        public override bool CanRead => _inner.CanRead;
        public override bool CanSeek => _inner.CanSeek;
        public override bool CanWrite => false;
        public override long Length => _inner.Length;
        public override long Position
        {
            get => _inner.Position;
            set => _inner.Position = value;
        }

        public override void Flush() => _inner.Flush();
        public override int Read(byte[] buffer, int offset, int count) => _inner.Read(buffer, offset, count);
        public override Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken) =>
            _inner.ReadAsync(buffer, offset, count, cancellationToken);
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default) =>
            _inner.ReadAsync(buffer, cancellationToken);
        public override long Seek(long offset, SeekOrigin origin) => _inner.Seek(offset, origin);
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                _inner.Dispose();
                _response.Dispose();
            }
            base.Dispose(disposing);
        }

        public override async ValueTask DisposeAsync()
        {
            await _inner.DisposeAsync();
            _response.Dispose();
            await base.DisposeAsync();
        }
    }
}
