-- ========================================================
-- Script: 017_update_course_level_titles.sql
-- Database: Microsoft SQL Server (T-SQL)
-- Description: CourseLevels jadvalidagi A1-B2 darajalarining Title ustunini
--              o'zbekcha + nemischa (CEFR) nomlarga yangilash (mavjud tavsif saqlanadi).
-- ========================================================

IF OBJECT_ID(N'CourseLevels', N'U') IS NOT NULL
BEGIN
    MERGE INTO CourseLevels AS target
    USING (
        VALUES
            (N'A1', N'A1 – Boshlang''ich daraja (Anfänger)',             N'Nemis tili asoslari, talaffuz va kundalik muloqot',           1),
            (N'A2', N'A2 – Elementar daraja (Grundstufe)',               N'Kengaytirilgan lug''at va asosiy grammatik konstruksiyalar', 2),
            (N'B1', N'B1 – O''rta daraja (Mittelstufe)',                 N'Erkin muloqot, matn tahlili va murakkab gaplar',            3),
            (N'B2', N'B2 – O''rtadan yuqori daraja (Obere Mittelstufe)', N'Akademik va professional nemis tili ko''nikmalari',         4)
    ) AS source ([Level], Title, DefaultDescription, OrderIndex)
    ON target.[Level] = source.[Level]
    WHEN MATCHED THEN
        UPDATE SET
            Title = source.Title,
            UpdatedAt = SYSUTCDATETIME()
    WHEN NOT MATCHED THEN
        INSERT ([Level], Title, [Description], TeacherName, OrderIndex, IsActive, UpdatedAt)
        VALUES (source.[Level], source.Title, source.DefaultDescription, NULL, source.OrderIndex, 1, SYSUTCDATETIME());
END
GO
