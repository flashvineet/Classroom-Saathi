
const MODEL = "gemini-3.8-flash";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Gemini API key is not configured."
    });
  }

  try {
    const body =
      typeof req.body === "string"
        ? JSON.parse(req.body)
        : req.body || {};

    const request = body.request;

    if (
      typeof request !== "string" ||
      !request.trim() ||
      request.length > 3000
    ) {
      return res.status(400).json({
        error: "Please provide a valid teaching instruction (maximum 3000 characters)."
      });
    }

    const prompt = `
You are Classroom Saathi, an educational assistant
designed for Indian K-12 teachers.

Create accurate, age-appropriate classroom resources
based on this teacher instruction:

"${request.trim()}"

Return ONLY valid JSON with these fields:

{
  "title": "Lesson title",
  "grade": "Class 9",
  "subject": "Science / Physics",
  "confidence": "AI-generated draft - teacher review required",
  "notes": [
    "Clear explanation",
    "Important learning point",
    "Another learning point"
  ],
  "example": "A relevant everyday example",
  "questions": [
    {
      "q": "Question",
      "a": "Correct answer"
    }
  ],
  "visual": "generic"
}

Instructions:
- Adapt explanations to the requested class level.
- Use simple, clear language.
- Include 4 to 7 meaningful learning points.
- Generate exactly 5 questions with answers.
- Include an Indian classroom or everyday example
  where appropriate.
- Do not invent textbook references.
- Do not claim facts you cannot support.
- Set visual to one of:
  refraction, photosynthesis, water, fractions, generic.
- Use a relevant visual type only when appropriate.
- For all other topics use generic.
- Keep all fields in the JSON response.
- The teacher must verify educational accuracy.
`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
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
            temperature: 0.3,
            responseMimeType: "application/json"
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data.error?.message);

      return res.status(502).json({
        error: "Gemini could not generate resources. Please try again."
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

    const result = JSON.parse(generatedText);

    if (
      !result.title ||
      !Array.isArray(result.notes) ||
      !Array.isArray(result.questions) ||
      !result.example
    ) {
      throw new Error("Invalid resource structure");
    }

    const allowedVisuals = [
      "refraction",
      "photosynthesis",
      "water",
      "fractions",
      "generic"
    ];

    result.visual = allowedVisuals.includes(result.visual)
      ? result.visual
      : "generic";

    result.confidence =
      "AI-generated draft - teacher review required";

    return res.status(200).json(result);

  } catch (error) {
    console.error("Classroom Saathi error:", error.message);

    return res.status(500).json({
      error: "Something went wrong while generating resources."
    });
  }
}
