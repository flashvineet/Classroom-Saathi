
const GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.8-flash";

const GROQ_MODEL = "openai/gpt-oss-20b";

const PROVIDER_TIMEOUT_MS = 18000;
const MAX_INSTRUCTION_LENGTH = 4000;
const MAX_QUESTIONS = 30;

const SYSTEM_PROMPT = `
You are Classroom Saathi, an expert Indian school teaching assistant.

Your purpose is to help Indian school teachers prepare accurate,
age-appropriate classroom learning resources.

Follow the teacher's instructions carefully.

IMPORTANT OUTPUT REQUIREMENT:

Return ONLY one valid JSON object.
Do not return markdown, code fences, introductions or explanations
outside the JSON object.

Use exactly this structure:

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
  "example": "Real-life example 1.\\nReal-life example 2.\\nReal-life example 3.",
  "questions": [
    {
      "q": "Question",
      "a": "Correct answer"
    }
  ],
  "visual": "refraction"
}

CONTENT RULES:

1. Identify the topic, grade and subject from the teacher's instruction.

2. Use simple, student-friendly language suitable for the
   specified Indian school grade.

3. Follow the teacher's requested teaching approach.

4. Prepare structured notes with clear definitions,
   explanations and important learning points.

5. When examples are requested, include the exact number
   requested in the example field.

6. Keep examples relevant to students' everyday experiences.

7. Generate the exact number of questions specified
   in the teacher's instruction.

8. If no question count is specified, generate five questions.

9. Every question must have a clear and correct answer.

10. Include application-based questions when requested.

11. Avoid repetitive questions.

12. Use correct scientific, mathematical and educational concepts.

13. Never invent textbook references, page numbers,
    examination results or official curriculum claims.

14. Do not claim that AI-generated content has been independently
    verified or approved.

15. The confidence field must always contain:
    "AI-generated draft — teacher review required".

16. The visual field must contain exactly one of these values:

    "refraction"
    "photosynthesis"
    "water"
    "fractions"
    "generic"

17. Use "generic" for topics that do not match the other four visuals.

18. Ensure that all JSON strings are properly escaped.

19. Do not omit any required field.

20. Do not add additional JSON fields.

EDUCATIONAL QUALITY:

- Explain concepts rather than encouraging rote memorisation.
- Use familiar Indian classroom and everyday-life examples.
- Make questions appropriate to the specified grade.
- Avoid unnecessarily complicated vocabulary.
- Ensure answers actually address their corresponding questions.
- Prefer conceptual clarity and practical application.

The teacher's instruction is the primary requirement.
`;
 
function buildPrompt(instruction, questionCount) {
  return `${SYSTEM_PROMPT}

TEACHER INSTRUCTION:

${instruction}

QUESTION COUNT REQUIREMENT:

Generate exactly ${questionCount} questions.

Return exactly ${questionCount} question objects in the questions array.
Do not generate fewer or more questions.

Return only the required JSON object.`;
}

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

function getRequestedQuestionCount(instruction) {
  const match = instruction.match(
    /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:application[- ]based\s+|comprehension\s+|practice\s+)?questions?\b/i
  );

  if (!match) {
    return 5;
  }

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

function extractJson(raw) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("The AI provider returned an empty response.");
  }

  let cleaned = raw.trim();

  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("The AI response does not contain valid JSON.");
  }

  cleaned = cleaned.slice(firstBrace, lastBrace + 1);

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error("The AI returned malformed JSON.");
  }
}

function parseResources(raw, expectedQuestionCount) {
  const data = extractJson(raw);

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error("Invalid classroom resource format.");
  }

  if (
    typeof data.title !== "string" ||
    !data.title.trim()
  ) {
    throw new Error("The lesson title is missing.");
  }

  if (
    !Array.isArray(data.notes) ||
    data.notes.length === 0
  ) {
    throw new Error("Classroom notes are missing.");
  }

  const notes = data.notes.map((note) => {
    if (
      typeof note !== "string" ||
      !note.trim()
    ) {
      throw new Error("An invalid note was generated.");
    }

    return note.trim();
  });

  if (!Array.isArray(data.questions)) {
    throw new Error("The questions section is missing.");
  }

  if (data.questions.length !== expectedQuestionCount) {
    throw new Error(
      `Expected ${expectedQuestionCount} questions but received ${data.questions.length}.`
    );
  }

  const questions = data.questions.map((item) => {
    let question;
    let answer;

    if (Array.isArray(item)) {
      question = item[0];
      answer = item[1];
    } else {
      question = item?.q;
      answer = item?.a;
    }

    if (
      typeof question !== "string" ||
      typeof answer !== "string" ||
      !question.trim() ||
      !answer.trim()
    ) {
      throw new Error(
        "One or more questions have missing answers."
      );
    }

    return {
      q: question.trim(),
      a: answer.trim()
    };
  });

  let example = data.example;

  if (Array.isArray(example)) {
    example = example.join("\n");
  }

  if (typeof example !== "string") {
    example = "No example provided.";
  }

  const allowedVisuals = [
    "refraction",
    "photosynthesis",
    "water",
    "fractions",
    "generic"
  ];

  const visual = allowedVisuals.includes(data.visual)
    ? data.visual
    : "generic";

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
    notes,
    example: example.trim(),
    questions,
    visual
  };
}

async function fetchProviderJson(url, options) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
  });

  const responseText = await response.text();

  let data;

  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(
      `Provider returned an invalid HTTP response (${response.status}).`
    );
  }

  if (!response.ok) {
    const providerMessage =
      data?.error?.message ||
      data?.message ||
      `HTTP ${response.status}`;

    throw new Error(
      `Provider request failed: ${providerMessage}`
    );
  }

  return data;
}

async function callGemini(instruction, questionCount) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("Gemini API key is not configured.");
  }

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/` +
    `${GEMINI_MODEL}:generateContent`;

  const data = await fetchProviderJson(url, {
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
              text: buildPrompt(instruction, questionCount)
            }
          ]
        }
      ],

      generationConfig: {
        responseMimeType: "application/json",
        maxOutputTokens: 5000
      }
    })
  });

  const candidate = data.candidates?.[0];

  const raw = candidate?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();

  if (!raw) {
    throw new Error(
      "Gemini did not return classroom resources."
    );
  }

  return parseResources(raw, questionCount);
}

async function callGroq(instruction, questionCount) {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error("Groq API key is not configured.");
  }

  const data = await fetchProviderJson(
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
            content: buildPrompt(instruction, questionCount)
          }
        ],

        response_format: {
          type: "json_object"
        },

        reasoning_effort: "low",
        include_reasoning: false,

        max_completion_tokens: 5000,

        temperature: 0.2
      })
    }
  );

  const raw = data.choices?.[0]?.message?.content;

  if (!raw) {
    throw new Error(
      "Groq did not return classroom resources."
    );
  }

  return parseResources(raw, questionCount);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return res.status(405).json({
      error: "Method not allowed."
    });
  }

  const body = req.body || {};

  const instruction = body.text;

  if (
    typeof instruction !== "string" ||
    !instruction.trim()
  ) {
    return res.status(400).json({
      error: "Please provide a teaching instruction."
    });
  }

  const text = instruction.trim();

  if (text.length > MAX_INSTRUCTION_LENGTH) {
    return res.status(400).json({
      error:
        `Instruction is too long. Maximum ${MAX_INSTRUCTION_LENGTH} characters.`
    });
  }

  let questionCount;

  try {
    questionCount = getRequestedQuestionCount(text);
  } catch (error) {
    return res.status(400).json({
      error: error.message
    });
  }

  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasGroq = Boolean(process.env.GROQ_API_KEY);

  if (!hasGemini && !hasGroq) {
    console.error(
      "Classroom Saathi: No AI provider API keys configured."
    );

    return res.status(503).json({
      error:
        "AI generation is not configured. Please contact the administrator."
    });
  }

  const errors = [];

  // ==========================================
  // PRIMARY PROVIDER: GOOGLE GEMINI
  // ==========================================

  if (hasGemini) {
    try {
      const resources = await callGemini(
        text,
        questionCount
      );

      console.log(
        "Classroom Saathi: Gemini generation successful."
      );

      return res.status(200).json(resources);

    } catch (error) {
      console.error(
        "Classroom Saathi: Gemini provider failed:",
        error.message
      );

      errors.push("Gemini generation failed.");
    }
  }

  // ==========================================
  // BACKUP PROVIDER: GROQ GPT-OSS 20B
  // ==========================================

  if (hasGroq) {
    try {
      const resources = await callGroq(
        text,
        questionCount
      );

      console.log(
        "Classroom Saathi: Groq fallback successful."
      );

      return res.status(200).json(resources);

    } catch (error) {
      console.error(
        "Classroom Saathi: Groq fallback failed:",
        error.message
      );

      errors.push("Groq generation failed.");
    }
  }

  // ==========================================
  // ALL PROVIDERS FAILED
  // ==========================================

  console.error(
    "Classroom Saathi: All configured providers failed."
  );

  return res.status(503).json({
    error:
      "Our AI services are temporarily unavailable. Please try again shortly.",
    providers: errors
  });
}
