
import React from "react";
import { useNavigate } from "react-router-dom";
import "../Styles/Home.css";

const features = [
  {
    name: "Chatbot",
    icon: "🤖",
    description: "Your AI learning companion",
    path: "/chatbot"
  },
  {
    name: "Mock Test",
    icon: "📝",
    description: "Test your knowledge",
    path: "/mock-test"
  },
  {
    name: "Mock Interview",
    icon: "🎙️",
    description: "Practice with AI interviewer",
    path: "/mock-interview"
  },
  {
    name: "Study Planner",
    icon: "📅",
    description: "Organize your study schedule",
    path: "/study-planner"
  },
  {
    name: "Track Analyser",
    icon: "📊",
    description: "Analyze your performance",
    path: "/track-analyser"
  },
  {
    name: "My Things",
    icon: "👤",
    description: "Your profile and achievements",
    path: "/my-things"
  }
];

function AchievoLogo() {
  return (
    <div className="achievo-home-logo">
      <svg viewBox="0 0 100 70">
        <path
          d="M8 57 L44 5 L63 36 L53 36 L44 21 L29 46 Z"
          fill="#ff681c"
        />
        <path
          d="M8 58 L89 15 L82 30 L96 11 L69 16 L76 21 Z"
          fill="#ff681c"
        />
      </svg>
    </div>
  );
}

function Home({ user }) {
  const navigate = useNavigate();

  const username = user?.name || "Student";

  return (
    <div className="home-page">

      {/* WELCOME SECTION */}

      <section className="dashboard-hero">

        <div className="welcome-section">

          <p className="welcome-small">
            Welcome Back,
          </p>

          <h1>
            {username} <span>👋</span>
          </h1>

          <p className="welcome-description">
            Every day is a new opportunity to learn,
            improve and achieve your goals.
          </p>

          {/* STATISTICS */}


        </div>

        {/* CENTER ACHIEVO BRAND */}

        <div className="hero-brand-section">

          <AchievoLogo />

          <h2>
            ACHIEV<span>O</span>
          </h2>

          <div className="hero-tagline">
            <span></span>

            <p>
              Every Attempt Takes You
              <strong> Forward.</strong>
            </p>

            <span></span>
          </div>

          <p className="brand-description">
            Learn . Practice . Improve . Achieve
          </p>

        </div>

      </section>


      {/* QUICK ACCESS */}

      <section className="quick-access-section">

        <div className="section-heading">
          <h2>
            <span>✦</span> Quick Access
          </h2>

          <p>
            Choose where your journey continues.
          </p>
        </div>

        <div className="feature-grid">

          {features.map((feature) => (

            <button
              key={feature.path}
              className="feature-card"
              onClick={() => navigate(feature.path)}
            >

              <div className="feature-top">

                <span className="feature-icon">
                  {feature.icon}
                </span>

                <span className="feature-arrow">
                  ↗
                </span>

              </div>

              <h3>{feature.name}</h3>

              <p>{feature.description}</p>

            </button>

          ))}

        </div>

      </section>


      {/* FOOTER */}

      <footer className="dashboard-footer">
        Every small step takes you closer to success.
        <span> ✦ ACHIEVO</span>
      </footer>

    </div>
  );
}

export default Home;
