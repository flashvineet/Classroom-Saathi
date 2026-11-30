
const MODEL = "gemini-3.8-flash";
const MAX_ATTEMPTS = 3;

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

function buildPrompt(text) {
  return `
You are Classroom Saathi, an expert Indian school teaching assistant.

Create accurate, age-appropriate classroom resources.

TEACHER INSTRUCTION:
${text}

Return ONLY valid JSON using this structure:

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
  "example": "A relatable real-life example.",
  "questions": [
    {
      "q": "Question for students",
      "a": "Correct answer"
    }
  ],
  "visual": "refraction"
}

RULES:
1. Identify grade, subject and topic.
2. Use simple, student-friendly language.
3. Provide structured and accurate notes.
4. Include relevant real-life examples.
5. Generate the number of questions requested.
6. If no number is specified, generate five questions.
7. Include correct answers for every question.
8. Use visual values: refraction, photosynthesis, water, fractions.
9. Use generic for other topics.
10. Never invent textbook references.
11. Return valid JSON only.
`;
}

function parseResources(text) {
  let cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  // Recover JSON if the model adds surrounding text.
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start === -1 || end === -1 || end < start) {
    throw new Error("Gemini returned an invalid JSON response.");
  }

  cleaned = cleaned.slice(start, end + 1);

  const result = JSON.parse(cleaned);

  if (
    !result.title ||
    !Array.isArray(result.notes) ||
    !Array.isArray(result.questions) ||
    !result.questions.every(
      (q) =>
        q &&
        typeof q.q === "string" &&
        typeof q.a === "string"
    )
  ) {
    throw new Error("Generated classroom resources have an invalid structure.");
  }

  const validVisuals = [
    "refraction",
    "photosynthesis",
    "water",
    "fractions",
    "generic"
  ];

  if (!validVisuals.includes(result.visual)) {
    result.visual = "generic";
  }

  return result;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed."
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Gemini API key is not configured in Vercel."
    });
  }

  const { text } = req.body || {};

  if (
    typeof text !== "string" ||
    !text.trim()
  ) {
    return res.status(400).json({
      error: "Please provide a teaching instruction."
    });
  }

  if (text.length > 4000) {
    return res.status(400).json({
      error: "Instruction is too long. Maximum 4000 characters."
    });
  }

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

  const prompt = buildPrompt(text.trim());

  let lastError = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(endpoint, {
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
      });

      const data = await response.json();

      if (!response.ok) {
        const status = response.status;

        const message =
          data.error?.message ||
          "Gemini API request failed.";

        const retryable = [
          408, 429, 500, 502, 503, 504
        ].includes(status);

        if (retryable && attempt < MAX_ATTEMPTS) {
          const retryAfter = Number(
            response.headers.get("Retry-After")
          );

          const delay =
            Number.isFinite(retryAfter) && retryAfter > 0
              ? Math.min(retryAfter * 1000, 3000)
              : 800 * Math.pow(2, attempt - 1) +
                Math.floor(Math.random() * 300);

          console.warn(
            `Gemini returned ${status}. Retry ${attempt + 1}/${MAX_ATTEMPTS} after ${delay}ms.`
          );

          await sleep(delay);
          continue;
        }

        if (status === 503 || status === 429) {
          return res.status(status).json({
            error:
              "Gemini is temporarily busy. Please wait a little and try again."
          });
        }

        console.error("Gemini API error:", {
          status,
          message
        });

        return res.status(status).json({
          error: message
        });
      }

      const generatedText =
        data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || "")
          .join("")
          .trim();

      if (!generatedText) {
        throw new Error(
          "Gemini returned an empty response."
        );
      }

      const resources = parseResources(generatedText);

      return res.status(200).json(resources);

    } catch (error) {
      lastError = error;

      console.error(
        `Generation attempt ${attempt} failed:`,
        error.message
      );

      if (attempt < MAX_ATTEMPTS) {
        await sleep(800 * Math.pow(2, attempt - 1));
        continue;
      }
    }
  }

  console.error("All Gemini attempts failed:", lastError);

  return res.status(502).json({
    error:
      "Unable to generate classroom resources after multiple attempts. Please try again shortly."
  });
}
