
import React, { useEffect, useRef, useState } from "react";
import { interviewAPI } from "../Services/api";
import "../Styles/Mockinterview.css";

function getUserId() {
  try {
    const user = JSON.parse(
      localStorage.getItem("achievoSession") || "{}"
    );

    return String(user.id || user.email || user.name || "guest").trim();
  } catch {
    return "guest";
  }
}

const categories = [
  { name: "Python", icon: "🐍" },
  { name: "Java", icon: "☕" },
  { name: "Web Development", icon: "🌐" },
  { name: "DBMS", icon: "🗄️" },
  { name: "Data Structures", icon: "🧠" },
  { name: "HR Interview", icon: "💼" },
];

const difficulties = ["Easy", "Medium", "Hard"];

export default function Mockinterview() {
  const userId = getUserId();

  const [category, setCategory] = useState("Python");
  const [difficulty, setDifficulty] = useState("Easy");
  const [questionCount, setQuestionCount] = useState(5);

  const [interview, setInterview] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [answers, setAnswers] = useState([]);

  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // VOICE STATES
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceSupported, setVoiceSupported] = useState(true);

  const recognitionRef = useRef(null);

  // ==========================================
  // VOICE SUPPORT CHECK
  // ==========================================

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    setVoiceSupported(
      Boolean(SpeechRecognition && window.speechSynthesis)
    );

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }

      window.speechSynthesis?.cancel();
    };
  }, []);

  // ==========================================
  // LOAD HISTORY
  // ==========================================

  useEffect(() => {
    loadHistory();
  }, []);

  async function loadHistory() {
    try {
      const data = await interviewAPI.getHistory(userId);
      setHistory(data.history || []);
    } catch (err) {
      console.warn("Interview history unavailable:", err.message);
    }
  }

  // ==========================================
  // STOP VOICE
  // ==========================================

  function stopSpeaking() {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    setSpeaking(false);
  }

  function stopListening() {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }

    setListening(false);
    setInterimTranscript("");
  }

  // ==========================================
  // AI SPEAKS QUESTION
  // ==========================================

  function speakQuestion() {
    const question = interview?.questions?.[currentIndex]?.question;

    if (!question || !window.speechSynthesis) {
      setError("Voice output is not supported in this browser.");
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(question);

    utterance.lang = "en-IN";
    utterance.rate = 0.9;
    utterance.pitch = 1;
    utterance.volume = 1;

    utterance.onstart = () => setSpeaking(true);

    utterance.onend = () => setSpeaking(false);

    utterance.onerror = () => setSpeaking(false);

    window.speechSynthesis.speak(utterance);
  }

  // Automatically read each new question
  useEffect(() => {
    if (interview && !loading) {
      const timer = setTimeout(() => {
        speakQuestion();
      }, 400);

      return () => clearTimeout(timer);
    }

    stopSpeaking();
  }, [interview, currentIndex, loading]);

  // ==========================================
  // START MICROPHONE
  // ==========================================

  function startListening() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError(
        "Speech recognition is not supported. Please use Google Chrome."
      );
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }

    stopSpeaking();
    setError("");
    setInterimTranscript("");

    const recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event) => {
      let finalText = "";
      let temporaryText = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;

        if (event.results[i].isFinal) {
          finalText += transcript;
        } else {
          temporaryText += transcript;
        }
      }

      if (finalText.trim()) {
        setAnswer((previous) => {
          const separator = previous.trim() ? " " : "";
          return previous + separator + finalText.trim();
        });
      }

      setInterimTranscript(temporaryText);
    };

    recognition.onerror = (event) => {
      setListening(false);
      setInterimTranscript("");

      if (event.error === "not-allowed") {
        setError("Microphone permission denied. Please allow microphone access.");
      } else if (event.error === "no-speech") {
        setError("No speech detected. Please try speaking again.");
      } else if (event.error !== "aborted") {
        setError("Microphone error. Please try again.");
      }
    };

    recognition.onend = () => {
      setListening(false);
      setInterimTranscript("");
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      setListening(false);
      setError("Could not start the microphone. Please try again.");
    }
  }

  // ==========================================
  // START INTERVIEW
  // ==========================================

  async function startInterview() {
    stopSpeaking();
    stopListening();

    setLoading(true);
    setError("");
    setInterview(null);
    setResult(null);
    setAnswers([]);
    setAnswer("");
    setCurrentIndex(0);

    try {
      const data = await interviewAPI.start({
        user_id: userId,
        category,
        difficulty,
        question_count: questionCount,
      });

      if (!data.questions?.length) {
        throw new Error("No interview questions were generated.");
      }

      setInterview(data);
    } catch (err) {
      setError(err.message || "Could not start interview.");
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // CURRENT QUESTION
  // ==========================================

  const questions = interview?.questions || [];
  const currentQuestion = questions[currentIndex];
  const isLastQuestion = currentIndex === questions.length - 1;

  // ==========================================
  // SAVE ANSWER
  // ==========================================

  function saveAnswer() {
    if (!answer.trim()) {
      setError("Please speak or write your answer before continuing.");
      return;
    }

    stopListening();
    stopSpeaking();

    const updatedAnswers = [...answers];

    updatedAnswers[currentIndex] = {
      question_id: currentQuestion.id,
      question: currentQuestion.question,
      answer: answer.trim(),
    };

    setAnswers(updatedAnswers);
    setError("");

    if (!isLastQuestion) {
      setCurrentIndex((previous) => previous + 1);
      setAnswer(updatedAnswers[currentIndex + 1]?.answer || "");
    } else {
      submitInterview(updatedAnswers);
    }
  }

  // ==========================================
  // SUBMIT INTERVIEW
  // ==========================================

  async function submitInterview(finalAnswers) {
    setLoading(true);
    setError("");

    try {
      const data = await interviewAPI.submit({
        user_id: userId,
        interview_id: interview.interview_id,
        answers: finalAnswers,
      });

      setResult(data);
      setInterview(null);
      await loadHistory();
    } catch (err) {
      setError(err.message || "Could not submit interview.");
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // RESET
  // ==========================================

  function resetInterview() {
    stopListening();
    stopSpeaking();

    setInterview(null);
    setResult(null);
    setAnswers([]);
    setAnswer("");
    setCurrentIndex(0);
    setError("");
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main className="interview-page">

      {/* HEADER */}
      <header className="interview-header">
        <div>
          <span className="interview-eyebrow">
            ACHIEVO / CAREER PREPARATION
          </span>

          <h1>
            Mock <span>Interview</span>
          </h1>

          <p>
            Practice confidently. Prepare intelligently.
            Get better with every interview.
          </p>
        </div>

        <div className="interview-header-icon">🎤</div>
      </header>

      {/* ERROR */}
      {error && (
        <div className="interview-error">
          <span>⚠ {error}</span>
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {/* LOADING */}
      {loading && (
        <div className="interview-loading">
          <div className="interview-spinner" />
          <h3>Achievo AI is working...</h3>
          <p>
            Generating questions or evaluating your answers.
            This may take a little time.
          </p>
        </div>
      )}

      {/* SETUP SCREEN */}
      {!interview && !result && !loading && (
        <>
          <section className="interview-intro">
            <div className="interview-intro-icon">✨</div>

            <div>
              <h2>Your personal AI interviewer</h2>
              <p>
                Practice real interview questions and receive
                personalized feedback on your answers.
              </p>
            </div>
          </section>

          <section className="interview-setup">
            <div className="interview-section-heading">
              <h2>Configure Your Interview</h2>
              <p>Choose your preferred interview settings.</p>
            </div>

            {/* CATEGORY */}
            <div className="interview-field">
              <label>1. Select Interview Category</label>

              <div className="interview-categories">
                {categories.map((item) => (
                  <button
                    key={item.name}
                    className={`interview-category ${
                      category === item.name ? "active" : ""
                    }`}
                    onClick={() => setCategory(item.name)}
                  >
                    <span>{item.icon}</span>
                    <strong>{item.name}</strong>
                  </button>
                ))}
              </div>
            </div>

            {/* DIFFICULTY */}
            <div className="interview-field">
              <label>2. Select Difficulty</label>

              <div className="interview-difficulties">
                {difficulties.map((item) => (
                  <button
                    key={item}
                    className={`interview-difficulty ${
                      difficulty === item ? "active" : ""
                    } ${item.toLowerCase()}`}
                    onClick={() => setDifficulty(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {/* QUESTION COUNT */}
            <div className="interview-field">
              <label>3. Number of Questions</label>

              <div className="interview-count-options">
                {[5, 10, 15].map((count) => (
                  <button
                    key={count}
                    className={questionCount === count ? "active" : ""}
                    onClick={() => setQuestionCount(count)}
                  >
                    {count} Questions
                  </button>
                ))}
              </div>
            </div>

            <button
              className="interview-start-btn"
              onClick={startInterview}
            >
              Start AI Interview <span>→</span>
            </button>

            <p className="interview-note">
              Powered by your local Ollama AI model.
            </p>
          </section>

          {/* HISTORY */}
          <section className="interview-history-section">
            <div className="interview-section-heading">
              <h2>Previous Interviews</h2>
              <p>Review your previous interview attempts.</p>
            </div>

            {history.length === 0 ? (
              <div className="interview-empty">
                <span>📋</span>
                <p>No interviews completed yet.</p>
              </div>
            ) : (
              <div className="interview-history">
                {history.slice(0, 8).map((item, index) => (
                  <div
                    className="interview-history-row"
                    key={item.id || index}
                  >
                    <div>
                      <strong>{item.category}</strong>
                      <small>
                        {item.difficulty}
                        {item.created_at ? ` • ${item.created_at}` : ""}
                      </small>
                    </div>

                    <strong className="interview-history-score">
                      {item.score ?? 0}%
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* INTERVIEW SCREEN */}
      {interview && !loading && currentQuestion && (
        <section className="interview-session">

          <div className="interview-session-top">
            <button
              className="interview-exit-btn"
              onClick={resetInterview}
            >
              ← Exit
            </button>

            <span>{category}</span>
            <span>{difficulty}</span>
          </div>

          <div className="interview-progress-info">
            <div>
              <span>QUESTION</span>
              <strong>
                {currentIndex + 1} / {questions.length}
              </strong>
            </div>

            <div>
              <span>ANSWERED</span>
              <strong>{answers.filter(Boolean).length}</strong>
            </div>
          </div>

          <div className="interview-progress">
            <div
              style={{
                width: `${((currentIndex + 1) / questions.length) * 100}%`,
              }}
            />
          </div>

          <div className="interview-question-card">
            <div className="interview-ai-label">
              <span>✦</span> ACHIEVO AI INTERVIEWER
            </div>

            <h2>{currentQuestion.question}</h2>

            {currentQuestion.topic && (
              <span className="interview-question-topic">
                {currentQuestion.topic}
              </span>
            )}

            {/* AI VOICE CONTROLS */}
            <div className="interview-voice-controls">
              <button
                type="button"
                className="interview-voice-btn"
                onClick={speakQuestion}
              >
                🔊 Repeat Question
              </button>

              <button
                type="button"
                className="interview-voice-btn secondary"
                onClick={stopSpeaking}
                disabled={!speaking}
              >
                ⏹ Stop Voice
              </button>

              <span className="interview-voice-status">
                {speaking ? "AI is speaking..." : "AI voice ready"}
              </span>
            </div>

            {/* ANSWER AREA */}
            <div className="interview-answer-area">
              <label>Your Answer</label>

              <textarea
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                placeholder="Type your answer or use the microphone to speak..."
                rows={7}
              />

              {interimTranscript && (
                <div className="interview-live-transcript">
                  <span>Listening:</span> {interimTranscript}
                </div>
              )}

              <small>
                Be clear and explain your reasoning. You can speak or type.
              </small>
            </div>

            {/* MICROPHONE CONTROLS */}
            <div className="interview-mic-panel">
              <div className="interview-mic-info">
                <span className="interview-mic-icon">
                  {listening ? "🔴" : "🎙️"}
                </span>

                <div>
                  <strong>
                    {listening ? "Listening to your answer" : "Voice Answer"}
                  </strong>

                  <small>
                    {listening
                      ? "Speak clearly. Your words will appear above."
                      : "Use your microphone to answer this question."}
                  </small>
                </div>
              </div>

              {!listening ? (
                <button
                  type="button"
                  className="interview-mic-btn"
                  onClick={startListening}
                  disabled={!voiceSupported}
                >
                  🎤 Start Speaking
                </button>
              ) : (
                <button
                  type="button"
                  className="interview-mic-btn stop"
                  onClick={stopListening}
                >
                  ⏹ Stop Recording
                </button>
              )}
            </div>

            {!voiceSupported && (
              <p className="interview-browser-note">
                Voice features are not available in this browser. Try Google
                Chrome.
              </p>
            )}

            <div className="interview-session-footer">
              <span>{answer.trim().length} characters</span>

              <button
                className="interview-next-btn"
                disabled={!answer.trim() || listening}
                onClick={saveAnswer}
              >
                {isLastQuestion
                  ? "Finish Interview ✓"
                  : "Next Question →"}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* RESULT */}
      {result && (
        <section className="interview-result">

          <div className="interview-result-icon">🏆</div>

          <span className="interview-eyebrow">
            INTERVIEW COMPLETED
          </span>

          <h2>Your Performance Report</h2>

          <div className="interview-result-score">
            {result.score ?? result.percentage ?? 0}%
          </div>

          <p>
            {result.overall_feedback ||
              result.feedback ||
              "Your interview evaluation is complete."}
          </p>

          {result.strengths?.length > 0 && (
            <div className="interview-feedback-box">
              <h3>💪 Your Strengths</h3>
              <ul>
                {result.strengths.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {result.improvements?.length > 0 && (
            <div className="interview-feedback-box">
              <h3>📈 Areas to Improve</h3>
              <ul>
                {result.improvements.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {result.review?.length > 0 && (
            <div className="interview-review">
              <h3>Answer-by-Answer Feedback</h3>

              {result.review.map((item, index) => (
                <div className="interview-review-item" key={index}>
                  <strong>
                    {index + 1}. {item.question}
                  </strong>

                  <p>
                    <b>Your answer:</b> {item.answer}
                  </p>

                  {item.score !== undefined && (
                    <span className="interview-review-mark">
                      Score: {item.score}/10
                    </span>
                  )}

                  <p>{item.feedback}</p>

                  {item.suggested_answer && (
                    <div className="interview-suggestion">
                      <b>Suggested answer:</b>
                      <p>{item.suggested_answer}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <button
            className="interview-start-btn"
            onClick={resetInterview}
          >
            Start Another Interview →
          </button>
        </section>
      )}
    </main>
  );
}
