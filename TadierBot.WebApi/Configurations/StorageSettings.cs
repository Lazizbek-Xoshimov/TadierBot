namespace TadierBot.WebApi.Configurations;

/// <summary>
/// S3-kompatibel fayl serveri (Backblaze B2 / MinIO) sozlamalari
/// </summary>
public class StorageSettings
{
    public const string Configuration = "StorageSettings";

    public bool Enabled { get; set; }
    public string ServiceUrl { get; set; } = string.Empty;
    public string Region { get; set; } = "eu-central-003";
    public string BucketName { get; set; } = string.Empty;
    public string AccessKey { get; set; } = string.Empty;
    public string SecretKey { get; set; } = string.Empty;
    public bool ForcePathStyle { get; set; } = true;
    public int PresignedUrlExpiryMinutes { get; set; } = 120;
}
