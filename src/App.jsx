import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines, BookOpen, Check, ChevronDown, ClipboardList,
  Copy, Download, Image as ImageIcon, Languages, Mic, MicOff,
  Share2, Sparkles, Volume2, WandSparkles, X, CircleHelp
} from 'lucide-react';
import { suggestions } from './engine.js';

function Diagram({ type }) {
  if (type === 'refraction') {
    return (
      <svg viewBox="0 0 520 290" role="img" aria-label="Refraction of light">
        <rect x="10" y="10" width="500" height="125" rx="12" fill="#eaf5ff" />
        <rect x="10" y="135" width="500" height="145" rx="12" fill="#d9edff" />
        <line x1="10" y1="135" x2="510" y2="135" stroke="#567c9c" strokeWidth="2" />
        <line x1="260" y1="25" x2="260" y2="270" stroke="#789" strokeDasharray="7 6" />
        <path d="M115 35 L260 135 L325 255" fill="none" stroke="#e28b28" strokeWidth="5" strokeLinecap="round" />
        <text x="30" y="45" fill="#345">Air</text>
        <text x="30" y="170" fill="#345">Water / glass</text>
        <text x="275" y="105" fill="#456">Normal</text>
        <text x="330" y="250" fill="#8a5718">Refracted ray</text>
      </svg>
    );
  }

  if (type === 'water') {
    return (
      <svg viewBox="0 0 520 290" role="img" aria-label="Water cycle">
        <rect x="10" y="10" width="500" height="270" rx="14" fill="#eef8ff" />
        <circle cx="85" cy="72" r="28" fill="#ffcf62" />
        <path d="M280 70c10-32 55-28 66-4 30-12 59 14 46 35H286c-26-3-28-23-6-31" fill="#fff" stroke="#a9c8df" strokeWidth="3" />
        <path d="M385 112v66m-11-14 11 16 11-16" stroke="#438ac2" strokeWidth="4" fill="none" />
        <path d="M112 180v-60m-11 13 11-16 11 16" stroke="#df9b32" strokeWidth="4" fill="none" />
        <path d="M90 205q75-25 145 0t145 0v42H90z" fill="#8bc9ed" />
        <text x="40" y="42" fill="#87651e">Sun</text>
        <text x="292" y="125" fill="#385a75">Clouds</text>
        <text x="395" y="158" fill="#385a75">Rain</text>
        <text x="120" y="168" fill="#87651e">Evaporation</text>
        <text x="130" y="235" fill="#174e75">Collection</text>
      </svg>
    );
  }

  if (type === 'photosynthesis') {
    return (
      <svg viewBox="0 0 520 290" role="img" aria-label="Photosynthesis">
        <rect x="10" y="10" width="500" height="270" rx="14" fill="#f1faef" />
        <circle cx="88" cy="72" r="28" fill="#ffd15c" />
        <path d="M88 108v40" stroke="#d59a2b" strokeWidth="3" strokeDasharray="5 5" />
        <path d="M250 238V112m0 58c-70-10-90-50-60-70 35-2 60 33 60 70m0-20c60-20 98-58 116-40 4 35-51 58-116 40" fill="#68b86d" stroke="#31834a" strokeWidth="3" />
        <path d="M130 190l65-30m-40-6 42 2-7 12M320 190l-35-32" stroke="#5795cf" strokeWidth="3" fill="none" />
        <text x="36" y="42" fill="#8a641e">Sunlight</text>
        <text x="45" y="207" fill="#3c719e">CO₂</text>
        <text x="337" y="205" fill="#3c719e">O₂ released</text>
        <text x="270" y="265" fill="#4d6b4b">Plant</text>
      </svg>
    );
  }

  if (type === 'fractions') {
    return (
      <svg viewBox="0 0 520 290" role="img" aria-label="Fractions">
        <rect x="10" y="10" width="500" height="270" rx="14" fill="#f7f3ff" />
        <circle cx="260" cy="145" r="94" fill="#fff" stroke="#7c68b5" strokeWidth="3" />
        <path d="M260 145V51a94 94 0 0 1 94 94z" fill="#8c78d0" />
        <path d="M260 145h94a94 94 0 0 1-94 94z" fill="#b5a7e8" />
        <path d="M260 145v94a94 94 0 0 1-94-94z" fill="#8c78d0" />
        <path d="M260 51v188m-94-94h188" stroke="#fff" strokeWidth="3" />
        <text x="235" y="24" fill="#5c4b91">3/4 shaded</text>
      </svg>
    );
  }

  return (
    <div className="diagram-placeholder">
      <ImageIcon size={34} />
      <span>No sample diagram for this topic yet.</span>
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState('en-IN');
  const [request, setRequest] = useState('');
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState('Ready when you are');
  const [tab, setTab] = useState('notes');
  const [isGenerating, setIsGenerating] = useState(false);

  const recognition = useRef(null);

  const supported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window ||
      'webkitSpeechRecognition' in window);

  useEffect(() => {
    return () => {
      recognition.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  function listen() {
    const SR =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SR) {
      setStatus('Voice input is not supported. Please type your request.');
      return;
    }

    if (listening) {
      recognition.current?.stop();
      setListening(false);
      return;
    }

    const r = new SR();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;

    recognition.current = r;
    let finalText = '';

    r.onstart = () => {
      setListening(true);
      setStatus('Listening... speak naturally.');
    };

    r.onresult = (event) => {
      let interim = '';

      for (
        let i = event.resultIndex;
        i < event.results.length;
        i++
      ) {
        const transcript = event.results[i][0].transcript;

        if (event.results[i].isFinal) {
          finalText += transcript + ' ';
        } else {
          interim += transcript;
        }
      }

      setRequest((finalText + interim).trim());
    };

    r.onerror = (event) => {
      setListening(false);

      const messages = {
        'not-allowed': 'Microphone permission denied. Allow microphone access.',
        'no-speech': 'No speech detected. Please try again.',
        'network': 'Browser speech service unavailable. Type your request.',
        'audio-capture': 'No microphone detected.'
      };

      setStatus(
        messages[event.error] ||
        `Voice error: ${event.error}. Please type instead.`
      );
    };

    r.onend = () => {
      setListening(false);
      setStatus(
        finalText.trim()
          ? 'Speech captured. Review your instruction.'
          : 'Listening ended. Review or type your request.'
      );
    };

    try {
      r.start();
    } catch {
      setListening(false);
      setStatus('Could not start microphone. Please try again.');
    }
  }

  async function generate() {
    if (!request.trim()) {
      setStatus('Please speak or type what you want to teach.');
      return;
    }

    if (isGenerating) return;

    window.speechSynthesis?.cancel();
    setErrorMsg('');
    setIsGenerating(true);
    setStatus('Gemini AI is preparing your classroom resources...');

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: request.trim()
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'AI generation failed.');
      }

      if (
        !data.title ||
        !Array.isArray(data.notes) ||
        !Array.isArray(data.questions) ||
        !data.example
      ) {
        throw new Error('The AI returned an incomplete resource format.');
      }

      setResult({
        ...data,
        questions: data.questions.map((q) => ({
          q: typeof q === 'string' ? q : q.q || '',
          a: typeof q === 'string' ? '' : q.a || ''
        }))
      });

      setTab('notes');
      setStatus(
        'AI draft generated successfully. Please review before teaching.'
      );
    } catch (error) {
      console.error('Classroom Saathi:', error);
      const message = error.message || 'Unable to generate resources.';
      setErrorMsg(message);
      setStatus(message);
    } finally {
      setIsGenerating(false);
    }
  }

  function speak(text) {
    if (!window.speechSynthesis) {
      setStatus('Text-to-speech is unavailable.');
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.95;

    window.speechSynthesis.speak(utterance);
  }

  function content() {
    if (!result) return '';

    return `${result.title}
${result.grade} · ${result.subject}

${result.notes.join('\n\n')}

Example: ${result.example}

Assessment:
${result.questions.map((q, i) =>
  `${i + 1}. ${q.q}\nAnswer: ${q.a}`
).join('\n\n')}

${result.confidence || 'Teacher review required.'}`;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(content());
      setStatus('Resource copied successfully.');
    } catch {
      setStatus('Clipboard blocked. Please copy manually.');
    }
  }

  function download() {
    const blob = new Blob([content()], {
      type: 'text/plain;charset=utf-8'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = 'classroom-saathi-resource.txt';
    link.click();

    URL.revokeObjectURL(url);
    setStatus('Resource downloaded.');
  }

  return (
    <div className="app">
      <header>
        <div className="brand">
          <div className="logo"><AudioLines /></div>
          <div>
            <b>Classroom Saathi</b>
            <small>Voice-first teaching assistant</small>
          </div>
        </div>

        <div className="headright">
          <span className="mode">● AI-powered mode</span>

          <label>
            <Languages size={16} />
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
            >
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">Hindi</option>
            </select>
            <ChevronDown size={13} />
          </label>
        </div>
      </header>

      <main>
        <section className="hero">
          <div>
            <div className="eyebrow">
              <Sparkles size={14} /> YOUR CLASSROOM, SIMPLIFIED
            </div>

            <h1>
              Good teaching starts<br />
              <em>with a conversation.</em>
            </h1>

            <p>
              Speak what you want to teach. Turn your instructions
              into classroom-ready notes, visuals and assessments.
            </p>
          </div>

          <aside>
            <BookOpen />
            <div>
              <b>Designed for Indian teachers</b>
              <small>English · Hindi</small>
              <small className="tiny">
                Voice recognition depends on browser support.
              </small>
            </div>
          </aside>
        </section>

        <section className="columns">
          <div className="panel">
            <div className="panelhead">
              <h2><i>01</i> Tell me what you're teaching</h2>
              <small>VOICE INPUT</small>
            </div>

            <label className="field" htmlFor="request">
              Your instruction
            </label>

            <textarea
              id="request"
              value={request}
              onChange={(e) => setRequest(e.target.value)}
              placeholder="For example: Explain refraction to Class 9 students with a simple diagram and prepare five questions..."
              rows="5"
              maxLength={4000}
            />

            <div className="microw">
              <button
                type="button"
                className={`mic ${listening ? 'on' : ''}`}
                onClick={listen}
              >
                {listening ? <MicOff /> : <Mic />}
                {listening ? 'Stop listening' : 'Speak your request'}
              </button>

              <small>
                {supported
                  ? 'Microphone permission may be required'
                  : 'Voice unavailable in this browser'}
              </small>
            </div>

            <div className="status">{status}</div>

            {errorMsg && (
              <div className="error-banner" role="alert">
                {errorMsg}
              </div>
            )}

            <hr />

            <div className="suggesthead">
              <b>Try a sample request</b>
              <small>QUICK START</small>
            </div>

            <div className="samples">
              {suggestions.map((sample) => (
                <button
                  type="button"
                  key={sample}
                  onClick={() => {
                    setRequest(sample);
                    setErrorMsg('');
                    setStatus('Sample loaded. Generate when ready.');
                  }}
                >
                  {sample}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="generate"
              onClick={generate}
              disabled={isGenerating}
            >
              <WandSparkles size={17} />
              {isGenerating
                ? 'Generating with Gemini AI...'
                : 'Generate classroom resources'}
            </button>

            <p className="privacy">
              <CircleHelp size={13} />
              Powered by Gemini AI. Review all generated resources before teaching.
            </p>
          </div>

          <div className="panel output">
            <div className="panelhead">
              <h2><i>02</i> Your classroom resources</h2>
              <small>TEACHER REVIEW</small>
            </div>

            {!result ? (
              <div className="empty">
                <div className="emptyicon"><Mic size={30} /></div>
                <h3>Your resources will appear here</h3>
                <p>
                  Speak or type a request, or choose one of the examples.
                  Review every draft before using it in class.
                </p>
              </div>
            ) : (
              <>
                <div className="resulttitle">
                  <div>
                    <small>{result.grade} · {result.subject}</small>
                    <h3>{result.title}</h3>
                    <span>
                      <Check size={13} />
                      {result.confidence}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="clear"
                    onClick={() => {
                      window.speechSynthesis?.cancel();
                      setResult(null);
                    }}
                    aria-label="Clear result"
                  >
                    <X />
                  </button>
                </div>

                <nav>
                  <button
                    type="button"
                    className={tab === 'notes' ? 'active' : ''}
                    onClick={() => setTab('notes')}
                  >
                    <BookOpen /> Notes
                  </button>

                  <button
                    type="button"
                    className={tab === 'visual' ? 'active' : ''}
                    onClick={() => setTab('visual')}
                  >
                    <ImageIcon /> Visual
                  </button>

                  <button
                    type="button"
                    className={tab === 'quiz' ? 'active' : ''}
                    onClick={() => setTab('quiz')}
                  >
                    <ClipboardList /> Assessment
                  </button>
                </nav>

                <div className="resultbody">
                  {tab === 'notes' && (
                    <>
                      <div className="subhead">
                        <b>Key learning points</b>
                        <button
                          type="button"
                          onClick={() => speak(result.notes.join('. '))}
                        >
                          <Volume2 /> Listen
                        </button>
                      </div>

                      <p className="definition">{result.notes[0]}</p>

                      <ul>
                        {result.notes.slice(1).map((note, i) => (
                          <li key={i}>{note}</li>
                        ))}
                      </ul>

                      <div className="example">
                        <b>Classroom example</b>
                        <p>{result.example}</p>
                      </div>
                    </>
                  )}

                  {tab === 'visual' && (
                    <>
                      <div className="subhead">
                        <b>Visual explanation</b>
                        <small>ILLUSTRATIVE DIAGRAM</small>
                      </div>

                      <Diagram type={result.visual} />

                      <p className="caption">
                        Illustrative teaching aid. Verify against your
                        prescribed textbook before presenting.
                      </p>
                    </>
                  )}

                  {tab === 'quiz' && (
                    <>
                      <div className="subhead">
                        <b>Knowledge check</b>
                        <small>{result.questions.length} QUESTIONS</small>
                      </div>

                      {result.questions.map((question, i) => (
                        <details className="question" key={i}>
                          <summary>
                            <b>{String(i + 1).padStart(2, '0')}</b>
                            {question.q}
                          </summary>
                          <p>{question.a}</p>
                        </details>
                      ))}
                    </>
                  )}
                </div>

                <div className="actions">
                  <button type="button" onClick={copy}>
                    <Copy /> Copy
                  </button>

                  <button type="button" onClick={download}>
                    <Download /> Download
                  </button>

                  <button
                    type="button"
                    className="read"
                    onClick={() => speak(content())}
                  >
                    <Volume2 /> Read aloud
                  </button>
                </div>

                <p className="warning">
                  <CircleHelp />
                  Draft content only. Teacher verification is required.
                </p>
              </>
            )}
          </div>
        </section>

        <section className="footcards">
          <article>
            <Mic />
            <div>
              <b>Speak naturally</b>
              <p>Give instructions as you would to a colleague. Type if voice is unavailable.</p>
            </div>
          </article>

          <article>
            <WandSparkles />
            <div>
              <b>Review before sharing</b>
              <p>Generated drafts should be checked against trusted learning material.</p>
            </div>
          </article>

          <article>
            <Share2 />
            <div>
              <b>Keep control</b>
              <p>Copy or download resources and decide what is appropriate for students.</p>
            </div>
          </article>
        </section>

        <footer>
          <span>Classroom Saathi · MVP prototype</span>
          <span>Built to support teachers, not replace them.</span>
        </footer>
      </main>
    </div>
  );
}
