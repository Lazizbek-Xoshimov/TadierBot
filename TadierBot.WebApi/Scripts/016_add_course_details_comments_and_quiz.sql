-- ========================================================
-- Script: 016_add_course_details_comments_and_quiz.sql
-- Database: Microsoft SQL Server (T-SQL)
-- Description: Kurs darajalari metadata, video dars konspekti/uy vazifasi ustunlari,
--              dars izohlari va har bir dars testlari uchun jadvallar.
-- ========================================================

-- 1. CourseLevels jadvali (A1-B2 kurslarining umumiy ma'lumotlari)
IF OBJECT_ID(N'CourseLevels', N'U') IS NULL
BEGIN
    CREATE TABLE CourseLevels (
        [Level] NVARCHAR(10) NOT NULL PRIMARY KEY,
        Title NVARCHAR(150) NOT NULL,
        [Description] NVARCHAR(MAX) NULL,
        TeacherName NVARCHAR(150) NULL,
        OrderIndex INT NOT NULL DEFAULT 1,
        IsActive BIT NOT NULL DEFAULT 1,
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END
GO

-- Standart CEFR daraja qatorlarini boshlang'ich to'ldirish (o'qituvchi ismi bo'sh qoldiriladi)
IF NOT EXISTS (SELECT 1 FROM CourseLevels WHERE [Level] = N'A1')
    INSERT INTO CourseLevels ([Level], Title, [Description], TeacherName, OrderIndex, IsActive)
    VALUES (N'A1', N'A1 — Boshlang''ich bosqich', N'Nemis tili asoslari, talaffuz va kundalik muloqot', NULL, 1, 1);

IF NOT EXISTS (SELECT 1 FROM CourseLevels WHERE [Level] = N'A2')
    INSERT INTO CourseLevels ([Level], Title, [Description], TeacherName, OrderIndex, IsActive)
    VALUES (N'A2', N'A2 — Tayanch bosqich', N'Kengaytirilgan lug''at va asosiy grammatik konstruksiyalar', NULL, 2, 1);

IF NOT EXISTS (SELECT 1 FROM CourseLevels WHERE [Level] = N'B1')
    INSERT INTO CourseLevels ([Level], Title, [Description], TeacherName, OrderIndex, IsActive)
    VALUES (N'B1', N'B1 — Mustaqil bosqich', N'Erkin muloqot, matn tahlili va murakkab gaplar', NULL, 3, 1);

IF NOT EXISTS (SELECT 1 FROM CourseLevels WHERE [Level] = N'B2')
    INSERT INTO CourseLevels ([Level], Title, [Description], TeacherName, OrderIndex, IsActive)
    VALUES (N'B2', N'B2 — Yuqori bosqich', N'Akademik va professional nemis tili ko''nikmalari', NULL, 4, 1);
GO

-- 2. CourseVideos jadvaliga yangi ustunlarni xavfsiz qo'shish
IF COL_LENGTH(N'CourseVideos', N'DurationText') IS NULL
    ALTER TABLE CourseVideos ADD DurationText NVARCHAR(50) NULL;

IF COL_LENGTH(N'CourseVideos', N'ThumbnailUrl') IS NULL
    ALTER TABLE CourseVideos ADD ThumbnailUrl NVARCHAR(500) NULL;

IF COL_LENGTH(N'CourseVideos', N'Notes') IS NULL
    ALTER TABLE CourseVideos ADD Notes NVARCHAR(MAX) NULL;

IF COL_LENGTH(N'CourseVideos', N'RememberRules') IS NULL
    ALTER TABLE CourseVideos ADD RememberRules NVARCHAR(MAX) NULL;

IF COL_LENGTH(N'CourseVideos', N'HomeworkText') IS NULL
    ALTER TABLE CourseVideos ADD HomeworkText NVARCHAR(MAX) NULL;

IF COL_LENGTH(N'CourseVideos', N'HomeworkUrl') IS NULL
    ALTER TABLE CourseVideos ADD HomeworkUrl NVARCHAR(500) NULL;

IF COL_LENGTH(N'CourseVideos', N'MentorUrl') IS NULL
    ALTER TABLE CourseVideos ADD MentorUrl NVARCHAR(500) NULL;
GO

-- 3. CourseComments jadvali (Video dars izohlari)
IF OBJECT_ID(N'CourseComments', N'U') IS NULL
BEGIN
    CREATE TABLE CourseComments (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        VideoId INT NOT NULL,
        TelegramId BIGINT NOT NULL,
        AuthorName NVARCHAR(150) NOT NULL,
        CommentText NVARCHAR(1000) NOT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_CourseComments_CourseVideos FOREIGN KEY (VideoId)
            REFERENCES CourseVideos(Id) ON DELETE CASCADE
    );

    CREATE NONCLUSTERED INDEX IX_CourseComments_VideoId_CreatedAt
        ON CourseComments(VideoId, CreatedAt DESC, Id DESC);
END
GO

-- 4. CourseQuizQuestions jadvali (Har bir video dars uchun qisqa test savollari)
IF OBJECT_ID(N'CourseQuizQuestions', N'U') IS NULL
BEGIN
    CREATE TABLE CourseQuizQuestions (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        VideoId INT NOT NULL,
        Question NVARCHAR(1000) NOT NULL,
        OptionA NVARCHAR(300) NOT NULL,
        OptionB NVARCHAR(300) NOT NULL,
        OptionC NVARCHAR(300) NULL,
        OptionD NVARCHAR(300) NULL,
        CorrectOption INT NOT NULL, -- 0=A, 1=B, 2=C, 3=D
        OrderIndex INT NOT NULL DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_CourseQuizQuestions_CourseVideos FOREIGN KEY (VideoId)
            REFERENCES CourseVideos(Id) ON DELETE CASCADE
    );

    CREATE NONCLUSTERED INDEX IX_CourseQuizQuestions_VideoId_Order
        ON CourseQuizQuestions(VideoId, OrderIndex, Id);
END
GO

-- 5. UserCourseQuizAttempts jadvali (Foydalanuvchining dars testi urinishlari)
IF OBJECT_ID(N'UserCourseQuizAttempts', N'U') IS NULL
BEGIN
    CREATE TABLE UserCourseQuizAttempts (
        Id BIGINT IDENTITY(1,1) PRIMARY KEY,
        TelegramId BIGINT NOT NULL,
        VideoId INT NOT NULL,
        CorrectCount INT NOT NULL,
        TotalQuestions INT NOT NULL,
        IsPassed BIT NOT NULL DEFAULT 0,
        ScoreEarned INT NOT NULL DEFAULT 0,
        AttemptedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_UserCourseQuizAttempts_CourseVideos FOREIGN KEY (VideoId)
            REFERENCES CourseVideos(Id) ON DELETE CASCADE
    );

    CREATE NONCLUSTERED INDEX IX_UserCourseQuizAttempts_User_Video
        ON UserCourseQuizAttempts(TelegramId, VideoId, IsPassed);
END
GO
