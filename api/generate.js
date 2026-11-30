
const GROQ_MODEL = "openai/gpt-oss-20b";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

const SYSTEM_PROMPT = `
You are Classroom Saathi, an expert Indian school teaching assistant.

Create accurate, age-appropriate educational resources for Indian school students.

Follow the teacher's instructions carefully.

Return ONLY valid JSON in this exact structure:

{
  "title": "Lesson title",
  "grade": "Class 9",
  "subject": "Science / Physics",
  "confidence": "AI-generated draft — teacher review required",
  "notes": [
    "Definition of the topic",
    "Key learning point 1",
    "Key learning point 2",
    "Key learning point 3"
  ],
  "example": "A relatable real-life example.",
  "questions": [
    {
      "q": "Question",
      "a": "Correct answer"
    }
  ],
  "visual": "refraction"
}

RULES:

1. Identify topic, grade and subject.
2. Use simple, student-friendly language.
3. Generate structured and useful notes.
4. Include three real-life examples in the example field when requested.
5. Generate the exact number of questions requested.
6. If no number is specified, generate five questions.
7. Every question must have a correct answer.
8. Use visual values: refraction, photosynthesis, water, fractions.
9. Use generic for other topics.
10. Never invent textbook references.
11. Do not claim that generated content is verified.
12. Ensure valid JSON with all required fields.
`;

function buildPrompt(text) {
  return `${SYSTEM_PROMPT}

TEACHER INSTRUCTION:
${text}`;
}

function parseResources(raw) {
  if (!raw || typeof raw !== "string") {
    throw new Error("Empty AI response.");
  }

  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  const data = JSON.parse(cleaned);

  if (
    !data.title ||
    !Array.isArray(data.notes) ||
    !Array.isArray(data.questions)
  ) {
    throw new Error("Invalid classroom resource structure.");
  }

  const questions = data.questions.map((q) => {
    if (Array.isArray(q)) {
      return { q: String(q[0]), a: String(q[1]) };
    }

    return {
      q: String(q.q || ""),
      a: String(q.a || "")
    };
  });

  if (
    data.notes.length === 0 ||
    data.notes.some(n => typeof n !== "string") ||
    questions.some(q => !q.q || !q.a)
  ) {
    throw new Error("Incomplete classroom resources.");
  }

  const allowedVisuals = [
    "refraction",
    "photosynthesis",
    "water",
    "fractions",
    "generic"
  ];

  return {
    title: String(data.title),
    grade: String(data.grade || "Your class"),
    subject: String(data.subject || "To be confirmed"),
    confidence: "AI-generated draft — teacher review required",
    notes: data.notes,
    example: String(data.example || "No example provided."),
    questions,
    visual: allowedVisuals.includes(data.visual)
      ? data.visual
      : "generic"
  };
}

async function callGroq(text) {
  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          {
            role: "user",
            content: buildPrompt(text)
          }
        ],
        response_format: {
          type: "json_object"
        },
        max_completion_tokens: 3000
      }),
      signal: AbortSignal.timeout(40000)
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `Groq HTTP ${response.status}: ${
        data.error?.message || "Provider unavailable"
      }`
    );
  }

  const content = data.choices?.[0]?.message?.content;

  return parseResources(content);
}

async function callGemini(text) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: buildPrompt(text)
              }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.4,
          maxOutputTokens: 3000
        }
      }),
      signal: AbortSignal.timeout(40000)
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `Gemini HTTP ${response.status}: ${
        data.error?.message || "Provider unavailable"
      }`
    );
  }

  const content = data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || "")
    .join("")
    .trim();

  return parseResources(content);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed."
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

  const hasGroq = Boolean(process.env.GROQ_API_KEY);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);

  if (!hasGroq && !hasGemini) {
    return res.status(500).json({
      error: "No AI provider is configured."
    });
  }

  const errors = [];

  // PRIMARY PROVIDER: GROQ
  if (hasGroq) {
    try {
      const resources = await callGroq(text.trim());

      console.log("Classroom Saathi: Groq generation successful.");

      return res.status(200).json(resources);

    } catch (error) {
      console.error("Groq provider failed:", error.message);
      errors.push("Groq: " + error.message);
    }
  }

  // BACKUP PROVIDER: GEMINI
  if (hasGemini) {
    try {
      const resources = await callGemini(text.trim());

      console.log("Classroom Saathi: Gemini fallback successful.");

      return res.status(200).json(resources);

    } catch (error) {
      console.error("Gemini fallback failed:", error.message);
      errors.push("Gemini: " + error.message);
    }
  }

  console.error("All AI providers failed:", errors);

  return res.status(503).json({
    error:
      "Both AI providers are temporarily unavailable. Please try again shortly.",
    providers: errors
  });
}
