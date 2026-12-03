-- ========================================================
-- Script: 014_create_courses_tables.sql
-- Database: Microsoft SQL Server (T-SQL)
-- Description: Kurslar bo'limi (video darslar va foydalanuvchi
--              noyob ko'rish progressi) uchun jadvallar
-- ========================================================

-- 1. CourseVideos jadvali (Darajalar bo'yicha video darslar)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'CourseVideos')
BEGIN
    CREATE TABLE CourseVideos (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        [Level] NVARCHAR(10) NOT NULL DEFAULT 'A1',       -- 'A1', 'A2', 'B1', 'B2'
        Title NVARCHAR(255) NOT NULL,                     -- Dars nomi (masalan: 'Alifbo va talaffuz')
        [FileName] NVARCHAR(255) NOT NULL,                -- Papkadagi fayl yoki papka nomi
        VideoUrl NVARCHAR(450) NOT NULL,                  -- '/videos/A1/01_Alifbo.mp4' yoki '/videos/A1/01_Alifbo/index.m3u8'
        VideoFormat NVARCHAR(20) NOT NULL DEFAULT 'mp4',  -- 'mp4' yoki 'hls'
        OrderIndex INT NOT NULL DEFAULT 1,                -- Daraja ichidagi tartib raqami (1, 2, 3...)
        IsActive BIT NOT NULL DEFAULT 1,                  -- Faol yoki nofaol
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,

        CONSTRAINT UQ_CourseVideos_VideoUrl UNIQUE (VideoUrl)
    );

    CREATE NONCLUSTERED INDEX IX_CourseVideos_Level_Order
        ON CourseVideos([Level], IsActive, OrderIndex);
END
GO

-- 2. UserCourseProgress jadvali (Foydalanuvchining dars bo'yicha noyob progressi)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'UserCourseProgress')
BEGIN
    CREATE TABLE UserCourseProgress (
        Id BIGINT IDENTITY(1,1) PRIMARY KEY,
        TelegramId BIGINT NOT NULL,
        VideoId INT NOT NULL,
        WatchedBitmap CHAR(100) NOT NULL DEFAULT REPLICATE('0', 100), -- 100 ta 1% noyob segment xaritasi
        WatchedPercent INT NOT NULL DEFAULT 0,                        -- Noyob ko'rilgan foiz (0..100)
        IsCompleted BIT NOT NULL DEFAULT 0,                           -- Kamida 80% noyob qismi ko'rilganda 1 bo'ladi
        RewardGiven BIT NOT NULL DEFAULT 0,                           -- Ball faqat 1 marta berilishini ta'minlash
        CompletedAt DATETIME2 NULL,
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_UserCourseProgress_CourseVideos FOREIGN KEY (VideoId)
            REFERENCES CourseVideos(Id) ON DELETE CASCADE,
        CONSTRAINT UQ_UserCourseProgress_User_Video UNIQUE (TelegramId, VideoId)
    );

    CREATE NONCLUSTERED INDEX IX_UserCourseProgress_TelegramId
        ON UserCourseProgress(TelegramId);
END
GO
