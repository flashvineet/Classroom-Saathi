# Classroom Saathi — Voice-first Teaching Assistant

A GitHub- and Docker-ready MVP for Indian K–12 teachers.

## What works
- Browser voice input where supported, plus manual text input.
- English (India) and Hindi speech-recognition selection. Hinglish code-switching is not guaranteed by the browser and must be tested.
- Local educational templates for refraction, photosynthesis, the water cycle and fractions.
- Structured notes, examples, illustrative SVG diagrams and practice questions.
- Browser text-to-speech, copy and download.
- No API key, account, database or paid service is required.

## Important limitations
This is a functional prototype, not a fully generative AI system. Content is produced from local templates, not a live language model. It does not search the internet, read uploaded textbooks, generate arbitrary images or independently verify answers. Unsupported topics return a clearly marked generic draft. Teachers must verify all content against approved materials.

Browser speech support varies. Chrome/Edge are recommended. Microphone access generally requires HTTPS or localhost. Browser speech services may process audio externally; review browser privacy terms and do not submit sensitive student information.

## Run locally
Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local Vite URL, usually http://localhost:5173.

## Run with Docker
Requirements: Docker Engine and Docker Compose.

```bash
docker compose up --build
```

Open http://localhost:8080.

## Production build

```bash
npm install
npm run build
```

Output is in `dist/`.

## Publish to GitHub
1. Create a new public GitHub repository.
2. Upload the contents of this folder (not the ZIP file itself).
3. Commit and push.

## Deploy to Vercel
Import the repository, select Vite, set build command to `npm run build`, and output directory to `dist`. Voice input depends on browser support and microphone permission.

## Suggested demo requests
- Explain refraction to Class 9 students with a simple diagram and prepare five questions.
- Teach photosynthesis to Class 7 and prepare short notes.
- Explain the water cycle to Class 6 with a visual and quiz.
- Teach fractions to Class 5 with an everyday example and practice questions.

## Next development steps
1. Integrate a language model through a secure backend proxy; never put API keys in frontend code.
2. Add teacher-approved document upload and retrieval.
3. Improve multilingual recognition and code-switching.
4. Add vetted visual-resource search or generation.
5. Add accounts and saved lesson history only after validating the MVP.
