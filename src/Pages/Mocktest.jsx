
import React, { useEffect, useState } from "react";
import { mockTestAPI } from "../Services/api";
import "../Styles/Mocktest.css";

const TOTAL_LEVELS = 10;
const PASS_MARK = 80;

export default function MockTest() {
  const [topics, setTopics] = useState([]);
  const [progress, setProgress] = useState({});
  const [history, setHistory] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState("Python");

  const [activeTest, setActiveTest] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadDashboard();
  }, []);

  // ==========================================
  // LOAD TOPICS, PROGRESS AND HISTORY
  // ==========================================

  async function loadDashboard() {
    setError("");

    try {
      const [topicData, progressData, historyData] =
        await Promise.all([
          mockTestAPI.getTopics(),
          mockTestAPI.getProgress(),
          mockTestAPI.getHistory(),
        ]);

      const availableTopics = topicData.topics || [];

      setTopics(availableTopics);
      setProgress(progressData.progress || {});
      setHistory(historyData.history || []);

      if (availableTopics.length > 0) {
        setSelectedTopic((current) =>
          availableTopics.some((topic) => topic.name === current)
            ? current
            : availableTopics[0].name
        );
      }
    } catch (err) {
      setError(
        err.message || "Could not load mock test information."
      );
    }
  }

  // ==========================================
  // CURRENT TOPIC PROGRESS
  // ==========================================

  const selectedProgress = progress[selectedTopic] || {
    unlocked_level: 1,
    scores: {},
  };

  const completedLevels = Object.values(
    selectedProgress.scores || {}
  ).filter(
    (score) => Number(score?.best_score) >= PASS_MARK
  ).length;

  const unlockedLevel = Number(
    selectedProgress.unlocked_level || 1
  );

  function getDifficulty(level) {
    if (level <= 3) return "Easy";
    if (level <= 7) return "Medium";
    return "Hard";
  }

  function getLevelDescription(level) {
    if (level <= 3) return "Fundamental concepts";
    if (level <= 7) return "Intermediate concepts";
    return "Advanced challenges";
  }

  // ==========================================
  // START / RETRY TEST
  // ==========================================

  async function startTest(level) {
    if (level > unlockedLevel) return;

    setLoading(true);
    setError("");
    setResult(null);
    setActiveTest(null);
    setAnswers({});
    setCurrentIndex(0);

    try {
      const data = await mockTestAPI.startTest({
        topic: selectedTopic,
        level,
      });

      if (!data.questions || data.questions.length === 0) {
        throw new Error(
          "No questions were returned. Please try again."
        );
      }

      setActiveTest(data);
    } catch (err) {
      setError(err.message || "Could not start this test.");
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // QUESTION NAVIGATION
  // ==========================================

  const currentQuestion = activeTest?.questions?.[currentIndex];

  const selectedAnswer = currentQuestion
    ? answers[currentQuestion.id] || ""
    : "";

  function chooseAnswer(option) {
    if (!currentQuestion) return;

    setAnswers((previous) => ({
      ...previous,
      [currentQuestion.id]: option,
    }));

    setError("");
  }

  function nextQuestion() {
    if (!selectedAnswer || !activeTest) return;

    if (currentIndex < activeTest.questions.length - 1) {
      setCurrentIndex((previous) => previous + 1);
    }
  }

  function previousQuestion() {
    if (currentIndex > 0) {
      setCurrentIndex((previous) => previous - 1);
    }
  }

  function goToQuestion(index) {
    if (
      index >= 0 &&
      index < (activeTest?.questions?.length || 0)
    ) {
      setCurrentIndex(index);
    }
  }

  // ==========================================
  // SUBMIT TEST
  // ==========================================

  async function submitTest() {
    if (!activeTest || loading) return;

    const answerList = activeTest.questions.map((question) => ({
      question_id: question.id,
      selected: answers[question.id] || "",
    }));

    if (answerList.some((answer) => !answer.selected)) {
      setError("Please answer all questions before submitting.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const data = await mockTestAPI.submitTest({
        test_id: activeTest.test_id,
        answers: answerList,
      });

      // Keep the topic and level for retry/result display.
      setResult({
        ...data,
        topic: activeTest.topic,
        level: activeTest.level,
      });

      setActiveTest(null);

      await loadDashboard();
    } catch (err) {
      setError(err.message || "Could not submit your test.");
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // EXIT / RESET TEST
  // ==========================================

  function backToLevels() {
    setActiveTest(null);
    setResult(null);
    setAnswers({});
    setCurrentIndex(0);
    setError("");
  }

  function retryTest() {
    if (!result || !result.attempt_again || result.passed) return;

    const failedLevel = Number(result.level);

    setResult(null);
    startTest(failedLevel);
  }

  const questionCount = activeTest?.questions?.length || 0;
  const answeredCount = Object.keys(answers).length;
  const isLastQuestion = currentIndex === questionCount - 1;

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main className="mock-page">

      {/* PAGE HEADER */}
      <header className="mock-header">
        <div>
          <span className="mock-eyebrow">
            ACHIEVO / PRACTICE ARENA
          </span>

          <h1>
            Mock <span>Tests</span>
          </h1>

          <p>Practice every day. Improve every level.</p>
        </div>

        <div className="mock-trophy">🏆</div>
      </header>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="mock-error" role="alert">
          <span>⚠ {error}</span>

          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {/* LOADING */}
      {loading && (
        <div className="mock-loading">
          <div className="mock-spinner" />

          <strong>
            {activeTest
              ? "Submitting your test..."
              : "Preparing your test..."}
          </strong>

          <p>
            Achievo AI may need some time to generate questions
            for a level for the first time.
          </p>
        </div>
      )}

      {/* DASHBOARD */}
      {!activeTest && !result && !loading && (
        <>
          {/* STATISTICS */}
          <section className="mock-stats">

            <div className="mock-stat">
              <span>📚</span>

              <div>
                <strong>{topics.length * TOTAL_LEVELS * 10}</strong>
                <small>Question capacity</small>
              </div>
            </div>

            <div className="mock-stat">
              <span>🎯</span>

              <div>
                <strong>
                  {completedLevels}/{TOTAL_LEVELS}
                </strong>
                <small>Levels completed in this topic</small>
              </div>
            </div>

            <div className="mock-stat">
              <span>🔓</span>

              <div>
                <strong>
                  {Math.min(unlockedLevel, TOTAL_LEVELS)}/{TOTAL_LEVELS}
                </strong>
                <small>Highest unlocked level</small>
              </div>
            </div>

          </section>

          {/* TOPICS */}
          <section className="mock-section">

            <div className="mock-section-title">
              <div>
                <h2>Choose Your Topic</h2>
                <p>Select a subject to explore its levels.</p>
              </div>
            </div>

            {topics.length === 0 ? (
              <div className="mock-empty">
                <span>📚</span>
                <p>No topics available yet.</p>
              </div>
            ) : (
              <div className="mock-topics">
                {topics.map((topic) => {
                  const topicProgress = progress[topic.name] || {};
                  const scores = topicProgress.scores || {};

                  const done = Object.values(scores).filter(
                    (score) =>
                      Number(score?.best_score) >= PASS_MARK
                  ).length;

                  return (
                    <button
                      type="button"
                      key={topic.name}
                      className={`mock-topic ${
                        selectedTopic === topic.name ? "active" : ""
                      }`}
                      onClick={() => {
                        setSelectedTopic(topic.name);
                        setError("");
                      }}
                    >
                      <span className="mock-topic-icon">
                        {topic.icon || "📘"}
                      </span>

                      <strong>{topic.name}</strong>

                      <small>{topic.category || "Practice"}</small>

                      <span className="mock-topic-done">
                        {done}/10 levels completed
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* LEVELS */}
          <section className="mock-section">

            <div className="mock-section-title">
              <div>
                <h2>{selectedTopic} Levels</h2>
                <p>
                  Complete 10 questions and score at least 80% to
                  unlock the next level.
                </p>
              </div>

              <span className="mock-pass-label">
                PASS MARK: 80%
              </span>
            </div>

            <div className="mock-levels">
              {Array.from({ length: TOTAL_LEVELS }, (_, index) => {
                const level = index + 1;
                const unlocked = level <= unlockedLevel;

                const score =
                  selectedProgress.scores?.[String(level)];

                const bestScore =
                  score?.best_score !== undefined
                    ? Number(score.best_score)
                    : null;

                const passed =
                  bestScore !== null && bestScore >= PASS_MARK;

                return (
                  <article
                    key={level}
                    className={`mock-level ${
                      unlocked ? "" : "locked"
                    } ${passed ? "passed" : ""}`}
                  >
                    <div className="mock-level-top">
                      <span className="mock-level-icon">
                        {passed
                          ? "✓"
                          : unlocked
                            ? `0${level}`
                            : "🔒"}
                      </span>

                      <span
                        className={`mock-difficulty ${getDifficulty(level).toLowerCase()}`}
                      >
                        {getDifficulty(level)}
                      </span>
                    </div>

                    <h3>Level {level}</h3>

                    <p>{getLevelDescription(level)}</p>

                    <div className="mock-level-footer">
                      <small>
                        {bestScore !== null
                          ? `Best: ${bestScore}%`
                          : "Not attempted"}
                      </small>

                      <button
                        type="button"
                        disabled={!unlocked || loading || passed}
                        onClick={() => startTest(level)}
                      >
                        {!unlocked
                          ? "Locked"
                          : passed
                            ? "Completed ✓"
                            : bestScore !== null
                              ? "Attempt Again →"
                              : "Start →"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* HISTORY */}
          <section className="mock-section">

            <div className="mock-section-title">
              <div>
                <h2>Recent Attempts</h2>
                <p>Your latest mock test results.</p>
              </div>
            </div>

            {history.length === 0 ? (
              <div className="mock-empty">
                <span>📝</span>
                <p>No attempts yet. Start your first test!</p>
              </div>
            ) : (
              <div className="mock-history">
                {history.slice(0, 8).map((item, index) => (
                  <div
                    className="mock-history-row"
                    key={item.id || index}
                  >
                    <div>
                      <strong>{item.topic}</strong>

                      <small>
                        Level {item.level}
                        {item.created_at ? ` • ${item.created_at}` : ""}
                      </small>
                    </div>

                    <strong
                      className={
                        Number(item.score) >= PASS_MARK
                          ? "score-pass"
                          : "score-fail"
                      }
                    >
                      {item.score}%
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* ACTIVE TEST */}
      {activeTest && !result && !loading && currentQuestion && (
        <section className="mock-quiz">

          <div className="mock-quiz-top">
            <button
              type="button"
              className="mock-back"
              onClick={backToLevels}
            >
              ← Exit test
            </button>

            <span>
              {activeTest.topic} / Level {activeTest.level}
            </span>

            <span>{activeTest.difficulty}</span>
          </div>

          <div className="mock-quiz-heading">
            <span>
              QUESTION {currentIndex + 1} OF {questionCount}
            </span>

            <h2>Test Your Knowledge</h2>

            <p>Choose the correct answer.</p>
          </div>

          <div className="mock-question-progress">
            <div
              style={{
                width: `${((currentIndex + 1) / questionCount) * 100}%`,
              }}
            />
          </div>

          <div className="mock-question-card">

            <h3>{currentQuestion.question}</h3>

            <div className="mock-options">
              {currentQuestion.options?.map((option, index) => (
                <button
                  type="button"
                  key={index}
                  className={`mock-option ${
                    selectedAnswer === option ? "chosen" : ""
                  }`}
                  onClick={() => chooseAnswer(option)}
                >
                  <span>{String.fromCharCode(65 + index)}</span>
                  {option}
                </button>
              ))}
            </div>

            <div className="mock-question-footer">

              <button
                type="button"
                className="mock-secondary-button"
                disabled={currentIndex === 0}
                onClick={previousQuestion}
              >
                ← Previous
              </button>

              {isLastQuestion ? (
                <button
                  type="button"
                  className="mock-primary-button"
                  disabled={answeredCount !== questionCount}
                  onClick={submitTest}
                >
                  Submit Test ✓
                </button>
              ) : (
                <button
                  type="button"
                  className="mock-primary-button"
                  disabled={!selectedAnswer}
                  onClick={nextQuestion}
                >
                  Next Question →
                </button>
              )}

            </div>

            <div className="mock-question-dots">
              {activeTest.questions.map((question, index) => (
                <button
                  type="button"
                  key={question.id}
                  className={`
                    ${index === currentIndex ? "current" : ""}
                    ${answers[question.id] ? "answered" : ""}
                  `}
                  onClick={() => goToQuestion(index)}
                  aria-label={`Go to question ${index + 1}`}
                >
                  {index + 1}
                </button>
              ))}
            </div>

            <p className="mock-answered-count">
              {answeredCount} of {questionCount} questions answered
            </p>

          </div>
        </section>
      )}

      {/* RESULT */}
      {result && (
        <section className="mock-result">

          <div className="mock-result-icon">
            {result.passed ? "🏆" : "💪"}
          </div>

          <span className="mock-eyebrow">
            TEST COMPLETED
          </span>

          <h2>
            {result.passed ? "Congratulations!" : "Keep Practicing!"}
          </h2>

          <div className="mock-result-score">
            {result.score}%
          </div>

          <p>
            You answered {result.correct_answers} out of{" "}
            {result.total_questions} correctly.
          </p>

          <div
            className={`mock-result-message ${
              result.passed ? "pass" : "fail"
            }`}
          >
            {result.passed
              ? result.completed_all_levels
                ? "You completed all 10 levels!"
                : `Level ${result.level} cleared! ${
                    result.unlocked_level > result.level
                      ? `Level ${result.unlocked_level} is unlocked.`
                      : "Well done!"
                  }`
              : `You need at least ${PASS_MARK}% to pass. You can attempt this level again.`}
          </div>

          {/* ANSWER REVIEW */}
          <div className="mock-review">
            <h3>Answer Review</h3>

            {(result.review || []).map((item, index) => (
              <div
                className="mock-review-item"
                key={item.question_id || index}
              >
                <div className="mock-review-title">
                  <strong>
                    {index + 1}. {item.question}
                  </strong>

                  <span
                    className={
                      item.correct ? "review-tick" : "review-cross"
                    }
                  >
                    {item.correct ? "✓ Correct" : "✕ Incorrect"}
                  </span>
                </div>

                <p>
                  Your answer: {item.selected || "Not answered"}
                </p>

                {!item.correct && (
                  <p className="review-answer">
                    Correct answer: {item.correct_answer}
                  </p>
                )}

                {item.explanation && (
                  <small>{item.explanation}</small>
                )}
              </div>
            ))}
          </div>

          {/* RETRY ONLY WHEN FAILED */}
          <div className="mock-result-actions">

            {result.attempt_again && !result.passed && (
              <button
                type="button"
                className="mock-primary-button"
                onClick={retryTest}
                disabled={loading}
              >
                Attempt Again ↻
              </button>
            )}

            <button
              type="button"
              className="mock-secondary-button mock-result-back"
              onClick={backToLevels}
            >
              Back to Mock Tests
            </button>

          </div>

        </section>
      )}

    </main>
  );
}
