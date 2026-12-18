
import { useCallback, useEffect, useMemo, useState } from "react";
import { analyticsAPI } from "../Services/api";
import "../Styles/Trackanalyser.css";

function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getScore(item) {
  const score = Number(
    item.score ?? item.percentage ?? item.marks ?? 0
  );

  return Number.isFinite(score)
    ? Math.max(0, Math.min(100, score))
    : 0;
}

function getAttemptType(item) {
  const value = String(
    item.type || item.test_type || item.category_type || ""
  ).toLowerCase();

  return value.includes("interview") ? "Interview" : "Mock Test";
}

function getAttemptDate(item) {
  return new Date(item.created_at || item.date || 0).getTime() || 0;
}

export default function Trackanalyser() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");

  const loadAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      // Backend identifies the student through the session cookie.
      const data = await analyticsAPI.getAnalytics();

      setAnalytics(data?.analytics || data || {});
    } catch (err) {
      setError(err.message || "Unable to load your performance.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const mockAttempts = analytics?.mock_tests || [];
  const interviewAttempts = analytics?.interviews || [];

  // Combine all attempts and sort chronologically.
  const attempts = useMemo(() => {
    const mock = mockAttempts.map((item) => ({
      ...item,
      type: "Mock Test",
    }));

    const interviews = interviewAttempts.map((item) => ({
      ...item,
      type: "Interview",
    }));

    return [...mock, ...interviews].sort(
      (a, b) => getAttemptDate(a) - getAttemptDate(b)
    );
  }, [mockAttempts, interviewAttempts]);

  const totalTests = mockAttempts.length;
  const totalInterviews = interviewAttempts.length;
  const totalAttempts = attempts.length;

  // Average score from actual attempts.
  const averageScore = useMemo(() => {
    if (!attempts.length) return 0;

    return Math.round(
      attempts.reduce((sum, item) => sum + getScore(item), 0) /
      attempts.length
    );
  }, [attempts]);

  const bestScore = useMemo(() => {
    if (!attempts.length) return 0;

    return Math.round(Math.max(...attempts.map(getScore)));
  }, [attempts]);

  // Compare the first attempt with the latest attempt.
  const improvement = useMemo(() => {
    if (attempts.length < 2) return null;

    return Math.round(
      getScore(attempts[attempts.length - 1]) -
      getScore(attempts[0])
    );
  }, [attempts]);

  // Compare the latest half of attempts with the previous half.
  const recentProgress = useMemo(() => {
    if (attempts.length < 2) return null;

    const middle = Math.floor(attempts.length / 2);
    const previous = attempts.slice(0, middle);
    const recent = attempts.slice(middle);

    const previousAverage =
      previous.reduce((sum, item) => sum + getScore(item), 0) /
      previous.length;

    const recentAverage =
      recent.reduce((sum, item) => sum + getScore(item), 0) /
      recent.length;

    return Math.round(recentAverage - previousAverage);
  }, [attempts]);

  const passedAttempts = useMemo(
    () =>
      attempts.filter((item) => {
        if (item.passed !== undefined) {
          return item.passed === true || item.passed === 1;
        }

        return getScore(item) >= 80;
      }).length,
    [attempts]
  );

  const passRate = attempts.length
    ? Math.round((passedAttempts / attempts.length) * 100)
    : 0;

  // Calculate topic performance if the backend doesn't provide it.
  const topicPerformance = useMemo(() => {
    if (analytics?.topic_performance?.length) {
      return analytics.topic_performance;
    }

    const topics = {};

    mockAttempts.forEach((item) => {
      const name = item.topic || item.category || item.subject || "General";

      if (!topics[name]) {
        topics[name] = { topic: name, total: 0, attempts: 0 };
      }

      topics[name].total += getScore(item);
      topics[name].attempts += 1;
    });

    return Object.values(topics).map((topic) => ({
      topic: topic.topic,
      average_score: Math.round(topic.total / topic.attempts),
      attempts: topic.attempts,
    }));
  }, [analytics, mockAttempts]);

  const strongestTopic = useMemo(() => {
    if (!topicPerformance.length) return null;

    return [...topicPerformance].sort(
      (a, b) =>
        Number(b.average_score ?? b.score ?? 0) -
        Number(a.average_score ?? a.score ?? 0)
    )[0];
  }, [topicPerformance]);

  const weakestTopic = useMemo(() => {
    if (!topicPerformance.length) return null;

    return [...topicPerformance].sort(
      (a, b) =>
        Number(a.average_score ?? a.score ?? 0) -
        Number(b.average_score ?? b.score ?? 0)
    )[0];
  }, [topicPerformance]);

  // Dynamic learning recommendation.
  const learningAdvice = useMemo(() => {
    if (!attempts.length) {
      return {
        title: "Start your learning journey",
        message: "Complete your first mock test or interview. Your learning analysis will appear here.",
      };
    }

    if (averageScore >= 90) {
      return {
        title: "Excellent performance!",
        message: "You're performing at a high level. Challenge yourself with advanced topics and harder mock tests.",
      };
    }

    if (weakestTopic && Number(weakestTopic.average_score ?? weakestTopic.score ?? 0) < 60) {
      return {
        title: `Focus on ${weakestTopic.topic || weakestTopic.name}`,
        message: "This is currently your weakest topic. Spend more practice time here before your next assessment.",
      };
    }

    if (improvement !== null && improvement < 0) {
      return {
        title: "Let's rebuild your momentum",
        message: "Your latest score is below your first attempt. Review previous mistakes and practice consistently.",
      };
    }

    if (averageScore >= 80) {
      return {
        title: "You're doing great!",
        message: "Your performance is strong. Keep practicing to maintain your consistency and reach 90%.",
      };
    }

    return {
      title: "Keep building your foundation",
      message: "Practice regularly, review incorrect answers and attempt another test to improve your score.",
    };
  }, [attempts, averageScore, weakestTopic, improvement]);

  const filteredAttempts = useMemo(() => {
    const sorted = [...attempts].reverse();

    if (filter === "All") return sorted;

    return sorted.filter((item) => item.type === filter);
  }, [attempts, filter]);

  const recentAttempts = filteredAttempts.slice(0, 10);

  const scoreColor = (score) => {
    if (score >= 80) return "excellent";
    if (score >= 60) return "good";
    return "needs-work";
  };

  if (loading) {
    return (
      <main className="track-page">
        <div className="track-loading">
          <div className="track-spinner" />
          <p>Analyzing your learning performance...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="track-page">
      <section className="track-heading">
        <div>
          <p className="track-eyebrow">YOUR GROWTH DASHBOARD</p>
          <h1>
            Track Analyser <span>✦</span>
          </h1>
          <p className="track-subtitle">
            Understand your progress, discover your strengths and improve
            every day.
          </p>
        </div>

        <button
          className="track-refresh-btn"
          onClick={loadAnalytics}
          disabled={loading}
        >
          ↻ Refresh Data
        </button>
      </section>

      {error && (
        <div className="track-alert">
          <span>⚠ {error}</span>
          <button onClick={loadAnalytics}>Try again</button>
        </div>
      )}

      {/* OVERVIEW */}

      <section className="track-overview">
        <div className="track-overview-card">
          <div className="track-card-icon orange">📊</div>
          <div>
            <p>Total Attempts</p>
            <h2>{totalAttempts}</h2>
            <span>All learning activities</span>
          </div>
        </div>

        <div className="track-overview-card">
          <div className="track-card-icon red">📝</div>
          <div>
            <p>Mock Tests</p>
            <h2>{totalTests}</h2>
            <span>Completed tests</span>
          </div>
        </div>

        <div className="track-overview-card">
          <div className="track-card-icon purple">🎤</div>
          <div>
            <p>Mock Interviews</p>
            <h2>{totalInterviews}</h2>
            <span>Interview attempts</span>
          </div>
        </div>

        <div className="track-overview-card">
          <div className="track-card-icon green">🏆</div>
          <div>
            <p>Average Score</p>
            <h2>{averageScore}%</h2>
            <span>Across all attempts</span>
          </div>
        </div>
      </section>

      {/* OVERALL PERFORMANCE */}

      <section className="track-main-grid">
        <div className="track-performance-card">
          <div className="track-section-heading">
            <div>
              <h2>Overall Performance</h2>
              <p>Your learning performance summary.</p>
            </div>
            <span className="track-heading-icon">🎯</span>
          </div>

          <div className="track-score-display">
            <div
              className="track-score-ring"
              style={{ "--score": `${averageScore * 3.6}deg` }}
            >
              <div className="track-score-inner">
                <strong>{averageScore}%</strong>
                <span>Average</span>
              </div>
            </div>

            <div className="track-score-details">
              <div>
                <span className="score-dot orange-dot" />
                <p>Best score</p>
                <strong>{bestScore}%</strong>
              </div>

              <div>
                <span className="score-dot green-dot" />
                <p>Pass rate</p>
                <strong>{passRate}%</strong>
              </div>

              <div>
                <span className="score-dot red-dot" />
                <p>Needs improvement</p>
                <strong>{totalAttempts - passedAttempts}</strong>
              </div>

              <div>
                <span className="score-dot orange-dot" />
                <p>Improvement</p>
                <strong>
                  {improvement === null
                    ? "—"
                    : `${improvement > 0 ? "+" : ""}${improvement}%`}
                </strong>
              </div>
            </div>
          </div>
        </div>

        <div className="track-goal-card">
          <div className="track-section-heading">
            <div>
              <h2>Learning Goal</h2>
              <p>Keep improving your average score.</p>
            </div>
            <span className="track-heading-icon">🚀</span>
          </div>

          <div className="goal-score">
            <strong>{averageScore}%</strong>
            <span>/ 90% target</span>
          </div>

          <div className="goal-progress-track">
            <div
              className="goal-progress-fill"
              style={{
                width: `${Math.min(100, (averageScore / 90) * 100)}%`,
              }}
            />
          </div>

          <p className="goal-message">
            {!attempts.length
              ? "Complete your first assessment to begin tracking progress."
              : averageScore >= 90
                ? "Excellent! You've reached your learning goal."
                : `You need ${90 - averageScore}% more to reach your target.`}
          </p>

          <div className="goal-target">
            <span>Recent progress</span>
            <strong>
              {recentProgress === null
                ? "Not enough data"
                : `${recentProgress > 0 ? "+" : ""}${recentProgress}%`}
            </strong>
          </div>
        </div>
      </section>

      {/* TOPIC PERFORMANCE */}

      <section className="track-topic-section">
        <div className="track-section-heading">
          <div>
            <h2>Topic-wise Performance</h2>
            <p>See how you're performing in different subjects.</p>
          </div>
        </div>

        {topicPerformance.length === 0 ? (
          <div className="track-empty-small">
            <span>📚</span>
            <p>
              Your topic-wise performance will appear after completing mock
              tests.
            </p>
          </div>
        ) : (
          <div className="topic-performance-list">
            {topicPerformance.map((topic, index) => {
              const score = Math.max(
                0,
                Math.min(
                  100,
                  Number(topic.average_score ?? topic.score ?? 0)
                )
              );

              return (
                <div
                  className="topic-performance-item"
                  key={topic.topic || topic.name || index}
                >
                  <div className="topic-performance-info">
                    <strong>{topic.topic || topic.name || "Other"}</strong>
                    <span>{Math.round(score)}%</span>
                  </div>

                  <div className="topic-progress-track">
                    <div
                      className="topic-progress-fill"
                      style={{ width: `${score}%` }}
                    />
                  </div>

                  <span className="topic-attempt-count">
                    {topic.attempts ?? topic.total_attempts ?? 0} attempts
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* LEARNING ANALYSIS */}

      <section className="track-learning-analysis">
        <div className="track-section-heading">
          <div>
            <h2>Student Learning Analysis</h2>
            <p>Insights calculated from your actual learning history.</p>
          </div>
          <span className="track-heading-icon">🧠</span>
        </div>

        <div className="learning-analysis-grid">
          <div className="learning-insight-card">
            <span>📈</span>
            <p>Overall Improvement</p>
            <h3>
              {improvement === null
                ? "Not enough data"
                : `${improvement > 0 ? "+" : ""}${improvement}%`}
            </h3>
            <small>
              {improvement === null
                ? "Complete at least two assessments."
                : improvement > 0
                  ? "Your latest score is higher than your first score."
                  : improvement < 0
                    ? "Your latest score is lower than your first score."
                    : "Your score is unchanged from your first attempt."}
            </small>
          </div>

          <div className="learning-insight-card">
            <span>💪</span>
            <p>Strongest Topic</p>
            <h3>
              {strongestTopic
                ? strongestTopic.topic || strongestTopic.name
                : "Not available"}
            </h3>
            <small>
              {strongestTopic
                ? `${Math.round(Number(strongestTopic.average_score ?? strongestTopic.score ?? 0))}% average score`
                : "Complete topic-based mock tests."}
            </small>
          </div>

          <div className="learning-insight-card">
            <span>🎯</span>
            <p>Needs More Practice</p>
            <h3>
              {weakestTopic
                ? weakestTopic.topic || weakestTopic.name
                : "Not available"}
            </h3>
            <small>
              {weakestTopic
                ? `${Math.round(Number(weakestTopic.average_score ?? weakestTopic.score ?? 0))}% average score`
                : "Your weak topics will appear here."}
            </small>
          </div>
        </div>

        <div className="learning-recommendation">
          <span>💡</span>
          <div>
            <strong>{learningAdvice.title}</strong>
            <p>{learningAdvice.message}</p>
          </div>
        </div>
      </section>

      {/* RECENT ACTIVITY */}

      <section className="track-history-section">
        <div className="track-history-heading">
          <div>
            <h2>Recent Activity</h2>
            <p>Your latest mock tests and interviews.</p>
          </div>

          <div className="track-filters">
            {["All", "Mock Test", "Interview"].map((item) => (
              <button
                key={item}
                className={filter === item ? "active" : ""}
                onClick={() => setFilter(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {recentAttempts.length === 0 ? (
          <div className="track-empty">
            <div>📈</div>
            <h3>No activity yet</h3>
            <p>
              Complete a mock test or mock interview to see your performance
              history here.
            </p>
          </div>
        ) : (
          <div className="track-table-wrapper">
            <table className="track-table">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Topic / Category</th>
                  <th>Date</th>
                  <th>Score</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {recentAttempts.map((item, index) => {
                  const score = getScore(item);
                  const type = getAttemptType(item);

                  const passed =
                    item.passed !== undefined
                      ? item.passed === true || item.passed === 1
                      : score >= 80;

                  return (
                    <tr key={item.id || `${type}-${index}`}>
                      <td>
                        <span
                          className={`activity-type ${
                            type === "Interview" ? "interview-type" : ""
                          }`}
                        >
                          {type === "Interview" ? "🎤" : "📝"} {type}
                        </span>
                      </td>

                      <td>
                        {item.topic ||
                          item.category ||
                          item.subject ||
                          "General"}
                      </td>

                      <td>
                        {formatDate(item.created_at || item.date)}
                      </td>

                      <td>
                        <strong className={`table-score ${scoreColor(score)}`}>
                          {score}%
                        </strong>
                      </td>

                      <td>
                        <span
                          className={`attempt-status ${
                            passed ? "passed" : "failed"
                          }`}
                        >
                          {passed ? "Passed" : "Needs practice"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="track-footer-tip">
        <span>💡</span>
        <div>
          <strong>Achievo reminder</strong>
          <p>
            Your scores don't define your ability. Use every result to identify
            what to practice next.
          </p>
        </div>
      </section>
    </main>
  );
}
