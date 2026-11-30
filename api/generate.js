
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'Method not allowed.'
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: 'Gemini API key is not configured in Vercel.'
      });
    }

    const { text } = req.body || {};

    if (
      typeof text !== 'string' ||
      !text.trim()
    ) {
      return res.status(400).json({
        error: 'Please provide a teaching instruction.'
      });
    }

    if (text.length > 4000) {
      return res.status(400).json({
        error: 'Maximum instruction length is 4000 characters.'
      });
    }

    const prompt = `
You are Classroom Saathi, an expert Indian school teaching assistant.

Create accurate, structured, age-appropriate classroom resources.

TEACHER INSTRUCTION:
${text.trim()}

Return ONLY valid JSON in this structure:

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

RULES:

1. Identify the topic, grade and subject from the instruction.
2. Use simple, student-friendly language.
3. Provide one clear definition followed by structured learning points.
4. Include at least four useful learning points.
5. Include a relatable real-life example.
6. Generate the number of questions requested by the teacher.
7. If no number is specified, generate five questions.
8. Every question must have a correct answer.
9. Use visual values:
   refraction, photosynthesis, water, fractions.
10. For other topics, use generic.
11. Never invent textbook references or claim textbook verification.
12. If the grade is not specified, use "Your class".
13. Return all fields in the requested JSON structure.
14. Do not include Markdown or explanations outside JSON.
`;

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt }
              ]
            }
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.4,
            maxOutputTokens: 4000
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('Gemini API error:', data);

      return res.status(502).json({
        error: data.error?.message ||
          'Gemini could not generate the resources.'
      });
    }

    const generatedText =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || '')
        .join('')
        .trim();

    if (!generatedText) {
      return res.status(502).json({
        error: 'Gemini returned an empty response. Please try again.'
      });
    }

    const cleanedText = generatedText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const resources = JSON.parse(cleanedText);

    if (
      typeof resources.title !== 'string' ||
      !Array.isArray(resources.notes) ||
      !resources.notes.every(note => typeof note === 'string') ||
      !Array.isArray(resources.questions) ||
      !resources.questions.every(
        q =>
          q &&
          typeof q.q === 'string' &&
          typeof q.a === 'string'
      ) ||
      typeof resources.example !== 'string'
    ) {
      throw new Error('Invalid classroom resource structure.');
    }

    const allowedVisuals = [
      'refraction',
      'photosynthesis',
      'water',
      'fractions',
      'generic'
    ];

    if (!allowedVisuals.includes(resources.visual)) {
      resources.visual = 'generic';
    }

    return res.status(200).json({
      title: resources.title,
      grade: resources.grade || 'Your class',
      subject: resources.subject || 'General',
      confidence:
        'AI-generated draft — teacher review required',
      notes: resources.notes,
      example: resources.example,
      questions: resources.questions,
      visual: resources.visual
    });

  } catch (error) {
    console.error('Classroom Saathi generation error:', error);

    return res.status(500).json({
      error: 'Unable to generate classroom resources. Please try again.'
    });
  }
}
