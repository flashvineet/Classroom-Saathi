
const GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.8-flash";

const GROQ_MODEL = "openai/gpt-oss-20b";

const ENABLE_GROQ_BACKUP =
  process.env.ENABLE_GROQ_BACKUP === "true";

const MAX_INSTRUCTION_LENGTH = 4000;
const MAX_QUESTIONS = 20;
const PROVIDER_TIMEOUT_MS = 30000;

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
13. Do not add extra fields.
14. Do not generate fewer or more questions than requested.
15. Make questions appropriate for the specified grade.
16. Prefer conceptual understanding and practical application.
17. Keep explanations educationally accurate.
`;

function buildPrompt(text, questionCount) {
  return `${SYSTEM_PROMPT}

TEACHER INSTRUCTION:

${text}

QUESTION REQUIREMENT:

Generate exactly ${questionCount} questions.

The questions array must contain exactly ${questionCount} objects.

Return only valid JSON.`;
}

// ========================================
// QUESTION COUNT
// ========================================

const NUMBER_WORDS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20
};

function getQuestionCount(text) {
  const match = text.match(
    /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:application[- ]based\s+|practice\s+)?questions?\b/i
  );

  if (!match) return 5;

  const value = match[1].toLowerCase();

  const count = /^\d+$/.test(value)
    ? Number(value)
    : NUMBER_WORDS[value];

  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > MAX_QUESTIONS
  ) {
    throw new Error(
      `Please request between 1 and ${MAX_QUESTIONS} questions.`
    );
  }

  return count;
}

// ========================================
// RESPONSE VALIDATION
// ========================================

function parseResources(raw, expectedCount) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("Empty AI response.");
  }

  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start === -1 || end === -1) {
    throw new Error("AI response does not contain JSON.");
  }

  let data;

  try {
    data = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error("AI returned invalid JSON.");
  }

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error("Invalid classroom resource structure.");
  }

  if (
    typeof data.title !== "string" ||
    !data.title.trim()
  ) {
    throw new Error("Lesson title is missing.");
  }

  if (
    !Array.isArray(data.notes) ||
    data.notes.length === 0 ||
    data.notes.some(
      note => typeof note !== "string" || !note.trim()
    )
  ) {
    throw new Error("Classroom notes are incomplete.");
  }

  if (!Array.isArray(data.questions)) {
    throw new Error("Assessment questions are missing.");
  }

  if (data.questions.length !== expectedCount) {
    throw new Error(
      `Expected ${expectedCount} questions, received ${data.questions.length}.`
    );
  }

  const questions = data.questions.map(item => {
    const q = Array.isArray(item) ? item[0] : item?.q;
    const a = Array.isArray(item) ? item[1] : item?.a;

    if (
      typeof q !== "string" ||
      typeof a !== "string" ||
      !q.trim() ||
      !a.trim()
    ) {
      throw new Error("A question or answer is incomplete.");
    }

    return {
      q: q.trim(),
      a: a.trim()
    };
  });

  let example = data.example;

  if (Array.isArray(example)) {
    example = example.join("\n");
  }

  const allowedVisuals = [
    "refraction",
    "photosynthesis",
    "water",
    "fractions",
    "generic"
  ];

  return {
    title: data.title.trim(),

    grade:
      typeof data.grade === "string" && data.grade.trim()
        ? data.grade.trim()
        : "Your class",

    subject:
      typeof data.subject === "string" && data.subject.trim()
        ? data.subject.trim()
        : "To be confirmed",

    confidence:
      "AI-generated draft — teacher review required",

    notes: data.notes.map(note => note.trim()),

    example:
      typeof example === "string" && example.trim()
        ? example.trim()
        : "No example provided.",

    questions,

    visual: allowedVisuals.includes(data.visual)
      ? data.visual
      : "generic"
  };
}

// ========================================
// COMMON PROVIDER REQUEST
// ========================================

async function providerRequest(url, options, providerName) {
  let response;

  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
    });
  } catch (error) {
    if (error.name === "TimeoutError" ||
        error.name === "AbortError") {
      throw new Error(
        `${providerName} request timed out after ${PROVIDER_TIMEOUT_MS / 1000} seconds.`
      );
    }

    throw new Error(
      `${providerName} network error: ${error.message}`
    );
  }

  const raw = await response.text();

  let data;

  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(
      `${providerName} returned an invalid response. HTTP ${response.status}.`
    );
  }

  if (!response.ok) {
    const message =
      data.error?.message ||
      data.message ||
      `HTTP ${response.status}`;

    throw new Error(
      `${providerName} API error (${response.status}): ${message}`
    );
  }

  return data;
}

// ========================================
// PRIMARY PROVIDER: GEMINI
// ========================================

async function callGemini(text, questionCount) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("Gemini API key is not configured.");
  }

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/` +
    `${GEMINI_MODEL}:generateContent`;

  const data = await providerRequest(
    url,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },

      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: buildPrompt(text, questionCount)
              }
            ]
          }
        ],

        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.4,
          maxOutputTokens: 5000
        }
      })
    },
    "Gemini"
  );

  const candidate = data.candidates?.[0];

  if (!candidate) {
    throw new Error(
      data.promptFeedback?.blockReason ||
      "Gemini did not return a response."
    );
  }

  if (candidate.finishReason === "MAX_TOKENS") {
    throw new Error("Gemini response was truncated.");
  }

  const raw = candidate.content?.parts
    ?.map(part => part.text || "")
    .join("")
    .trim();

  return parseResources(raw, questionCount);
}

// ========================================
// BACKUP PROVIDER: GROQ
// ========================================

async function callGroq(text, questionCount) {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error("Groq API key is not configured.");
  }

  const data = await providerRequest(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },

      body: JSON.stringify({
        model: GROQ_MODEL,

        messages: [
          {
            role: "user",
            content: buildPrompt(text, questionCount)
          }
        ],

        response_format: {
          type: "json_object"
        },

        max_completion_tokens: 5000,
        temperature: 0.2
      })
    },
    "Groq"
  );

  const raw = data.choices?.[0]?.message?.content;

  if (!raw) {
    throw new Error("Groq returned an empty response.");
  }

  return parseResources(raw, questionCount);
}

// ========================================
// MAIN VERCEL API HANDLER
// ========================================

export default async function handler(req, res) {

  // Only POST requests are accepted.

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return res.status(405).json({
      error: "Method not allowed."
    });
  }

  // Validate teacher instruction.

  const body = req.body || {};
  const text = body.text;

  if (
    typeof text !== "string" ||
    !text.trim()
  ) {
    return res.status(400).json({
      error: "Please provide a teaching instruction."
    });
  }

  const instruction = text.trim();

  if (instruction.length > MAX_INSTRUCTION_LENGTH) {
    return res.status(400).json({
      error:
        `Maximum instruction length is ${MAX_INSTRUCTION_LENGTH} characters.`
    });
  }

  // Determine requested question count.

  let questionCount;

  try {
    questionCount = getQuestionCount(instruction);
  } catch (error) {
    return res.status(400).json({
      error: error.message
    });
  }

  // ======================================
  // FIRST: TRY GEMINI
  // ======================================

  try {
    const resources = await callGemini(
      instruction,
      questionCount
    );

    console.log(
      "Classroom Saathi: Gemini generation successful."
    );

    return res.status(200).json(resources);

  } catch (geminiError) {

    console.error(
      "Classroom Saathi Gemini error:",
      geminiError.message
    );
  }

  // ======================================
  // SECOND: TRY GROQ IF ENABLED
  // ======================================

  if (ENABLE_GROQ_BACKUP && process.env.GROQ_API_KEY) {

    try {
      console.log(
        "Classroom Saathi: Trying Groq backup."
      );

      const resources = await callGroq(
        instruction,
        questionCount
      );

      console.log(
        "Classroom Saathi: Groq fallback successful."
      );

      return res.status(200).json(resources);

    } catch (groqError) {

      console.error(
        "Classroom Saathi Groq error:",
        groqError.message
      );
    }
  }

  // ======================================
  // NO PROVIDER AVAILABLE
  // ======================================

  return res.status(503).json({
    error:
      "AI generation is temporarily unavailable. Please try again later."
  });
}
