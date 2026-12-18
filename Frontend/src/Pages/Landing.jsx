
import React from "react";
import "../Styles/Landing.css";

function AchievoLogo() {
  return (
    <div className="achievo-brand">
      <svg viewBox="0 0 150 75" className="achievo-mark">
        <path
          d="M8 65 L53 7 L79 49 L61 48 L52 29 L30 58 Z"
          fill="#ff641b"
        />
        <path
          d="M68 34 L110 17 L91 42 L96 27 Z"
          fill="#ff641b"
        />
      </svg>

      <div className="achievo-brand-name">
        ACHIEV<span>O</span>
      </div>
    </div>
  );
}

function DashboardPreview() {
  return (
    <div className="dashboard-scene">
      <div className="orbit orbit-one" />
      <div className="orbit orbit-two" />
      <div className="orbit orbit-three" />

      <div className="floating-tech python-float">🐍</div>
      <div className="floating-tech java-float">☕</div>
      <div className="floating-tech code-float">&lt;/&gt;</div>
      <div className="floating-tech react-float">⚛</div>

      <div className="dashboard-panel">
        <aside className="dashboard-sidebar">
          <div className="dashboard-mini-logo">
            <span>◢</span> ACHIEV<span>O</span>
          </div>

          <div className="dashboard-menu active">
            <span>⌂</span> Dashboard
          </div>
          <div className="dashboard-menu">
            <span>✧</span> AI Chat
          </div>
          <div className="dashboard-menu">
            <span>▣</span> Mock Test
          </div>
          <div className="dashboard-menu">
            <span>♙</span> Mock Interview
          </div>
          <div className="dashboard-menu">
            <span>▥</span> Track Analyser
          </div>
          <div className="dashboard-menu">
            <span>▤</span> Study Planner
          </div>
          <div className="dashboard-menu">
            <span>♧</span> Community
          </div>
          <div className="dashboard-menu">
            <span>♙</span> Profile
          </div>

          <div className="dashboard-logout">
            ↪ Logout
          </div>
        </aside>

        <div className="dashboard-main">
          <div className="dashboard-top">
            <div>
              <h3>Welcome Back, Usha! 👋</h3>
              <p>Keep learning, keep growing...</p>
            </div>
            <div className="dashboard-avatar">👩🏻</div>
          </div>

          <div className="dashboard-stat-grid">
            <div className="dashboard-stat purple">
              <span>▣</span>
              <small>Total Tests</small>
              <strong>12</strong>
            </div>

            <div className="dashboard-stat green">
              <span>▥</span>
              <small>Average Score</small>
              <strong>78%</strong>
            </div>

            <div className="dashboard-stat blue">
              <span>♩</span>
              <small>Interviews</small>
              <strong>5</strong>
            </div>

            <div className="dashboard-stat orange">
              <span>♨</span>
              <small>Study Streak</small>
              <strong>7 Days</strong>
            </div>
          </div>

          <div className="dashboard-progress">
            <div className="progress-heading">
              <strong>Your Progress</strong>
              <span>Last 7 Days⌄</span>
            </div>

            <div className="progress-content">
              <div className="progress-circle">
                <div className="progress-circle-inner">
                  78%
                </div>
              </div>

              <div className="progress-description">
                <small>Overall Progress</small>
                <strong>Great Progress!</strong>
              </div>

              <div className="chart">
                <svg viewBox="0 0 260 100">
                  <polyline
                    points="5,75 40,60 75,72 110,45 145,56 180,30 220,42 255,12"
                    fill="none"
                    stroke="#ff741e"
                    strokeWidth="2.5"
                  />
                  {[5, 40, 75, 110, 145, 180, 220, 255].map(
                    (x, i) => (
                      <circle
                        key={i}
                        cx={x}
                        cy={[75, 60, 72, 45, 56, 30, 42, 12][i]}
                        r="3.5"
                        fill="#ff741e"
                      />
                    )
                  )}
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <main className="achievo-landing">

      {/* NAVBAR */}
      <header className="achievo-navbar">
        <AchievoLogo />
      </header>

      {/* HERO */}
      <section className="achievo-hero">

        <div className="hero-background-glow" />
        <div className="hero-grid" />

        <div className="hero-left">

          <div className="hero-label">
            <span className="hero-label-dot" />
            Your Personal AI Learning Companion
          </div>

          <h1 className="hero-title">
            Every Attempt
            <br />
            Takes You <span>Forward.</span>
          </h1>

          <div className="hero-underline" />

          <p className="hero-description">
            Learn smarter, practice better, and achieve more with
            Achievo — your all-in-one platform for coding, mock tests,
            AI interviews and personalized study tools.
          </p>

          <a href="/login" className="hero-start-button">
            Get Started <span>→</span>
          </a>

        </div>

        <div className="hero-right">
          <DashboardPreview />
        </div>

      </section>
    </main>
  );
}
