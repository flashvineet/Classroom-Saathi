
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Gemini API key is not configured."
      });
    }

    const { text } = req.body || {};

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({
        error: "Please provide a teaching instruction."
      });
    }

    if (text.length > 4000) {
      return res.status(400).json({
        error: "Instruction is too long. Maximum 4000 characters."
      });
    }

    const prompt = `
You are Classroom Saathi, an expert Indian school teaching assistant.

Create useful, accurate, age-appropriate classroom resources
based on the teacher's instruction.

TEACHER INSTRUCTION:
${text}

Return ONLY valid JSON with this exact structure:

{
  "title": "Lesson title",
  "grade": "Class 9",
  "subject": "Science / Physics",
  "confidence": "AI-generated draft — teacher review required",
  "notes": [
    "Clear definition of the topic",
    "Key learning point 1",
    "Key learning point 2",
    "Key learning point 3"
  ],
  "example": "A relatable real-life classroom example.",
  "questions": [
    {
      "q": "Question for students",
      "a": "Correct answer"
    }
  ],
  "visual": "refraction"
}

INSTRUCTIONS:
1. Identify the grade, subject and topic.
2. Explain concepts in simple student-friendly language.
3. Provide structured notes with important learning points.
4. Include a relatable real-life example.
5. Generate the number of questions requested by the teacher.
   If no number is specified, generate five questions.
6. Include correct answers for every question.
7. Use these visual values when appropriate:
   refraction, photosynthesis, water, fractions.
   Otherwise use generic.
8. Never invent textbook references or claim verification.
9. Ensure the output follows the JSON structure exactly.
10. Do not include Markdown or commentary outside the JSON.
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }]
            }
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.4,
            maxOutputTokens: 4000
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data);
      return res.status(response.status).json({
        error: data.error?.message || "Gemini generation failed."
      });
    }

    const generatedText =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

    if (!generatedText) {
      return res.status(502).json({
        error: "Gemini returned an empty response."
      });
    }

    const cleanedText = generatedText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const resources = JSON.parse(cleanedText);

    if (
      !resources.title ||
      !Array.isArray(resources.notes) ||
      !Array.isArray(resources.questions)
    ) {
      throw new Error("Invalid classroom resource structure.");
    }

    return res.status(200).json(resources);

  } catch (error) {
    console.error("Generation error:", error);

    return res.status(500).json({
      error: "Unable to generate classroom resources. Please try again."
    });
  }
}
