namespace TadierBot.WebApi.DTOs.Course;

/// <summary>
/// O'quvchiga ko'rsatiladigan dars testi savoli (to'g'ri javob yashirilgan holda)
/// </summary>
public class CourseLessonQuizQuestionDto
{
    public int Id { get; set; }
    public string Question { get; set; } = string.Empty;
    public List<string> Options { get; set; } = new();
    public int OrderIndex { get; set; }
}

/// <summary>
/// O'quvchining dars testi javoblarini yuborish so'rovi
/// </summary>
public class CourseLessonQuizSubmitRequest
{
    public string? InitData { get; set; }
    public Dictionary<int, int> Answers { get; set; } = new(); // QuestionId -> tanlangan indeks (0..3)
}

/// <summary>
/// Dars testi natijasi javobi
/// </summary>
public class CourseLessonQuizSubmitResponse
{
    public int VideoId { get; set; }
    public int CorrectCount { get; set; }
    public int TotalQuestions { get; set; }
    public int Percent { get; set; }
    public bool IsPassed { get; set; }
    public int ScoreEarned { get; set; }
}

/// <summary>
/// Admin tomonidan dars testi savolini qo'shish so'rovi
/// </summary>
public class AdminCreateCourseQuizQuestionRequest
{
    public string? InitData { get; set; }
    public string Question { get; set; } = string.Empty;
    public string OptionA { get; set; } = string.Empty;
    public string OptionB { get; set; } = string.Empty;
    public string? OptionC { get; set; }
    public string? OptionD { get; set; }
    public int CorrectOption { get; set; }
    public int OrderIndex { get; set; } = 1;
}

/// <summary>
/// Admin panel uchun dars testi savoli (variantlari va to'g'ri javobi bilan)
/// </summary>
public class AdminCourseLessonQuizQuestionDto
{
    public int Id { get; set; }
    public int VideoId { get; set; }
    public string Question { get; set; } = string.Empty;
    public string OptionA { get; set; } = string.Empty;
    public string OptionB { get; set; } = string.Empty;
    public string? OptionC { get; set; }
    public string? OptionD { get; set; }
    public int CorrectOption { get; set; }
    public int OrderIndex { get; set; }
}
