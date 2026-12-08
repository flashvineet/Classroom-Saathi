// Vercel: allow up to 60s (Hobby plan max). Without this, the default is much shorter.
export const config = { maxDuration: 60 };

const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

// Keep fallback lean so a single user request doesn't multiply free-tier quota usage.
const MODEL_CHAIN = [
  ...new Set([PRIMARY_MODEL, "gemini-3.5-flash-lite"])
];

const MAX_INSTRUCTION_LENGTH = 4000;
const MAX_QUESTIONS = 20;
const PER_CALL_TIMEOUT_MS = 20000;
const TOTAL_BUDGET_MS = 55000; // stay under maxDuration
const RETRY_DELAY_MS = 2000;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CACHE_ENTRIES = 200;

const responseCache = new Map();

const SYSTEM_INSTRUCTION = `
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
4. When real-life examples are requested, put all of them in the example field as ONE single string (not an array).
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

function buildUserPrompt(text, questionCount) {
  return `TEACHER INSTRUCTION:

${text}

QUESTION REQUIREMENT:

Generate exactly ${questionCount} questions.

The questions array must contain exactly ${questionCount} objects.

Return only valid JSON.`;
}

function getCacheKey(text, questionCount) {
  return `${questionCount}::${text.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

function readCache(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;

  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }

  return entry.value;
}

function writeCache(key, value) {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }

  responseCache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

// ========================================
// ERROR TYPE
// ========================================

class GeminiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "GeminiError";
    this.status = status; // HTTP status when available
  }
}

function isQuotaOrRateLimitError(error) {
  if (!error) return false;
  if (error.status === 429) return true;
  return /429|quota|rate limit|resource_exhausted|too many requests/i.test(
    error.message || ""
  );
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

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid classroom resource structure.");
  }

  if (typeof data.title !== "string" || !data.title.trim()) {
    throw new Error("Lesson title is missing.");
  }

  if (
    !Array.isArray(data.notes) ||
    data.notes.length === 0 ||
    data.notes.some(note => typeof note !== "string" || !note.trim())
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

    return { q: q.trim(), a: a.trim() };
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

    confidence: "AI-generated draft — teacher review required",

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
// GEMINI API REQUEST (single attempt, one model)
// ========================================

function getMaxOutputTokens(questionCount) {
  return Math.min(8000, Math.max(4000, 2000 + questionCount * 250));
}

function buildGenerationConfig(model, questionCount) {
  const config = {
    responseMimeType: "application/json",
    temperature: 0.4,
    maxOutputTokens: getMaxOutputTokens(questionCount)
  };

  if (model.startsWith("gemini-3")) {
    config.thinkingConfig = { thinkingLevel: "low" };
  } else if (model.startsWith("gemini-2.5-flash")) {
    config.thinkingConfig = { thinkingBudget: 0 };
  }

  return config;
}

async function callGemini(text, questionCount, model, timeoutMs) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new GeminiError("Gemini API key is not configured.", 401);
  }

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/` +
    `${model}:generateContent`;

  let response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }]
        },
        contents: [
          {
            role: "user",
            parts: [{ text: buildUserPrompt(text, questionCount) }]
          }
        ],
        generationConfig: buildGenerationConfig(model, questionCount)
      }),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new GeminiError(
        `${model} timed out after ${Math.round(timeoutMs / 1000)} seconds.`,
        408
      );
    }

    throw new GeminiError(`Gemini network error: ${error.message}`, 0);
  }

  const rawResponse = await response.text();

  let data;

  try {
    data = JSON.parse(rawResponse);
  } catch {
    throw new GeminiError(
      `${model} returned an invalid response. HTTP ${response.status}.`,
      response.status
    );
  }

  if (!response.ok) {
    throw new GeminiError(
      `${model} API error (${response.status}): ${
        data.error?.message || "Unknown Gemini error."
      }`,
      response.status
    );
  }

  const candidate = data.candidates?.[0];

  if (!candidate) {
    throw new GeminiError(
      data.promptFeedback?.blockReason ||
        `${model} did not return a response.`,
      502
    );
  }

  if (candidate.finishReason === "MAX_TOKENS") {
    throw new GeminiError(`${model} response was truncated.`, 502);
  }

  const generatedText = candidate.content?.parts
    ?.filter(part => !part.thought)
    .map(part => part.text || "")
    .join("")
    .trim();

  return parseResources(generatedText, questionCount);
}

// ========================================
// RETRY + MODEL FALLBACK
// ========================================

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function generateWithFallback(text, questionCount) {
  const startedAt = Date.now();
  let lastError = new Error("No Gemini model was attempted.");

  for (const model of MODEL_CHAIN) {
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);

      if (remaining < 5000) {
        throw lastError;
      }

      try {
        const result = await callGemini(
          text,
          questionCount,
          model,
          Math.min(PER_CALL_TIMEOUT_MS, remaining)
        );

        console.log(
          `Classroom Saathi: success with ${model} (attempt ${attempt}).`
        );

        return result;
      } catch (error) {
        lastError = error;

        console.warn(
          `Classroom Saathi: ${model} attempt ${attempt} failed: ${error.message}`
        );

        const status = error.status;

        // Auth/key errors won't succeed on another model
        if (status === 401 || status === 403) throw error;

        // Invalid model or bad request: skip to next model
        if (status === 400 || status === 404) break;

        // Quota/rate limit: don't spam retries on the same model; try next model once
        if (isQuotaOrRateLimitError(error)) break;

        // Transient timeout / truncation / malformed output: retry once
        if (attempt < maxAttempts) {
          await sleep(RETRY_DELAY_MS * attempt);
        }
      }
    }
  }

  throw lastError;
}

// ========================================
// MAIN VERCEL API HANDLER
// ========================================

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const body = req.body || {};
  const text = body.text;

  if (typeof text !== "string" || !text.trim()) {
    return res
      .status(400)
      .json({ error: "Please provide a teaching instruction." });
  }

  const instruction = text.trim();

  if (instruction.length > MAX_INSTRUCTION_LENGTH) {
    return res.status(400).json({
      error: `Maximum instruction length is ${MAX_INSTRUCTION_LENGTH} characters.`
    });
  }

  let questionCount;

  try {
    questionCount = getQuestionCount(instruction);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  const cacheKey = getCacheKey(instruction, questionCount);
  const cached = readCache(cacheKey);
  if (cached) {
    return res.status(200).json(cached);
  }

  try {
    const resources = await generateWithFallback(
      instruction,
      questionCount
    );

    writeCache(cacheKey, resources);
    return res.status(200).json(resources);
  } catch (error) {
    console.error("Classroom Saathi Gemini error:", error.message);

    if (isQuotaOrRateLimitError(error)) {
      return res.status(429).json({
        error:
          "Gemini free-tier usage limit reached. Please wait a minute and try again."
      });
    }

    const status = error.status;

    if (status === 401 || status === 403) {
      return res.status(503).json({
        error:
          "The AI service is not configured correctly. Please contact the site owner."
      });
    }

    return res.status(503).json({
      error:
        "The AI service is busy right now. Please try again in a minute."
    });
  }
}
