-- ========================================================
-- Script: 015_drop_unused_quiz_and_favorites_tables.sql
-- Database: Microsoft SQL Server (T-SQL)
-- Description: Ishlatilmaydigan QuizQuestions, UserQuizAttempts va UserFavorites
--              jadvallarini tegishli Foreign Key cheklovlari bilan xavfsiz o'chirish.
--              ESLATMA: QuizPassages (Lesen va Hören) jadvaliga tegilmaydi!
-- ========================================================

DECLARE @TargetTables TABLE (Id INT IDENTITY(1,1), TableName SYSNAME);
INSERT INTO @TargetTables (TableName)
VALUES (N'QuizQuestions'), (N'UserQuizAttempts'), (N'UserFavorites');

DECLARE @i INT = 1;
DECLARE @max INT = (SELECT COUNT(*) FROM @TargetTables);
DECLARE @tableName SYSNAME;
DECLARE @objId INT;
DECLARE @sql NVARCHAR(MAX);

WHILE @i <= @max
BEGIN
    SELECT @tableName = TableName FROM @TargetTables WHERE Id = @i;
    SET @objId = OBJECT_ID(@tableName, N'U');

    IF @objId IS NOT NULL
    BEGIN
        SELECT @sql = ISNULL((
            SELECT
                N'ALTER TABLE '
                + QUOTENAME(OBJECT_SCHEMA_NAME(fk.parent_object_id)) + N'.'
                + QUOTENAME(OBJECT_NAME(fk.parent_object_id))
                + N' DROP CONSTRAINT ' + QUOTENAME(fk.name) + N'; '
            FROM sys.foreign_keys AS fk
            WHERE fk.referenced_object_id = @objId
               OR fk.parent_object_id = @objId
            FOR XML PATH(N''), TYPE
        ).value(N'.', N'NVARCHAR(MAX)'), N'');

        SET @sql = @sql + N'DROP TABLE '
            + QUOTENAME(OBJECT_SCHEMA_NAME(@objId)) + N'.'
            + QUOTENAME(OBJECT_NAME(@objId)) + N';';

        EXEC sp_executesql @sql;
    END

    SET @i += 1;
END
