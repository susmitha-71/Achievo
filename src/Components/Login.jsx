
import React, { useState } from "react";
import { authAPI } from "../Services/api";
import "../Styles/Login.css";

// Technology logos
const technologies = [
  {
    name: "Java",
    logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/java/java-original.svg",
    className: "java",
  },
  {
    name: "Python",
    logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/python/python-original.svg",
    className: "python",
  },
  {
    name: "DBMS",
    className: "dbms",
    database: true,
  },
  {
    name: "HTML",
    logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/html5/html5-original.svg",
    className: "html",
  },
  {
    name: "CSS",
    logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/css3/css3-original.svg",
    className: "css",
  },
  {
    name: "C++",
    logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/cplusplus/cplusplus-original.svg",
    className: "cpp",
  },
  {
    name: "React",
    logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/react/react-original.svg",
    className: "react",
  },
  {
    name: "VS Code",
    logo: "https://cdn.jsdelivr.net/gh/devicons/devicon/icons/vscode/vscode-original.svg",
    className: "vscode",
  },
];

// ACHIEVO brand logo
function BrandLogo() {
  return (
    <div className="brand-logo">
      <svg viewBox="0 0 100 70" className="brand-symbol">
        <path
          d="M8 57 L44 5 L63 36 L53 36 L44 21 L29 46 Z"
          fill="#ff681c"
        />
        <path
          d="M8 58 L89 15 L82 30 L96 11 L69 16 L76 21 Z"
          fill="#ff681c"
        />
      </svg>

      <span>
        ACHIEV<span className="orange">O</span>
      </span>
    </div>
  );
}

// Database icon
function DatabaseIcon() {
  return (
    <svg viewBox="0 0 100 100" className="database-icon">
      <ellipse cx="50" cy="22" rx="32" ry="12" />
      <path d="M18 22 V69 C18 85 82 85 82 69 V22" />
      <path d="M18 38 C18 54 82 54 82 38" />
      <path d="M18 54 C18 70 82 70 82 54" />
    </svg>
  );
}

// User icon
function UserIcon() {
  return (
    <svg viewBox="0 0 24 24">
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21c0-5 3-7 8-7s8 2 8 7" />
    </svg>
  );
}

// Lock icon
function LockIcon() {
  return (
    <svg viewBox="0 0 24 24">
      <rect x="4" y="10" width="16" height="12" rx="2" />
      <path d="M8 10V6a4 4 0 0 1 8 0v4" />
      <path d="M12 14v4" />
    </svg>
  );
}

// Password visibility icon
function EyeIcon({ visible }) {
  return (
    <svg viewBox="0 0 24 24">
      {visible ? (
        <>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      ) : (
        <>
          <path d="M3 3l18 18M10.6 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7a15 15 0 0 1-3.2 3.8M6.2 6.3C3.4 8.2 2 12 2 12s3.5 7 10 7c1.3 0 2.5-.3 3.6-.8" />
        </>
      )}
    </svg>
  );
}

// Technology background
function TechnologyBackground() {
  return (
    <div className="tech-background">
      {technologies.map((tech) => (
        <div
          className={`tech-card ${tech.className}`}
          key={tech.name}
        >
          {tech.database ? (
            <DatabaseIcon />
          ) : (
            <img
              src={tech.logo}
              alt={tech.name}
              className="tech-logo"
            />
          )}

          <span className="tech-name">{tech.name}</span>
        </div>
      ))}
    </div>
  );
}

function Login({ onLogin }) {
  const [activeTab, setActiveTab] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const isLogin = activeTab === "login";

  const switchTab = (tab) => {
    if (loading) return;

    setActiveTab(tab);
    setMessage("");
    setShowPassword(false);
  };

  // ==========================================
  // LOGIN / REGISTER
  // ==========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (loading) return;

    setMessage("");

    if (!isLogin && !name.trim()) {
      setMessage("Please enter your full name.");
      return;
    }

    if (!isLogin && password.length < 8) {
      setMessage("Password must contain at least 8 characters.");
      return;
    }

    setLoading(true);

    try {
      let response;

      if (isLogin) {
      response = await authAPI.login(
        email.trim().toLowerCase(),
        password
      );
    } else {
      response = await authAPI.register(
        name.trim(),
        email.trim().toLowerCase(),
        password
      );
    }

      if (!response.user) {
        throw new Error("User information was not returned by the server.");
      }

      // Pass the authenticated database user to App.jsx.
      onLogin(response.user);

    } catch (error) {
      setMessage(
        error.message || "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="page">

      {/* Technology background */}
      <TechnologyBackground />

      {/* Orange glow effects */}
      <div className="orange-glow glow-one"></div>
      <div className="orange-glow glow-two"></div>
      <div className="bottom-light"></div>

      {/* Header */}
      <header className="top-header">
        <BrandLogo />

        <div className="header-action">
          <span>New here?</span>

          <button onClick={() => switchTab("register")}>
            Create Account
          </button>
        </div>
      </header>

      {/* Main content */}
      <section className="main-layout">

        {/* Left hero section */}
        <section className="hero-section">

          <div className="hero-content">

            <div className="hero-logo">
              <BrandLogo />
            </div>

            <h1>
              Every Attempt Takes You{" "}
              <span>Forward.</span>
            </h1>

            <p>
              Your personal AI-powered learning companion
              <br />
              for a smarter tomorrow.
            </p>

          </div>
        </section>

        {/* Right login section */}
        <section className="form-section">

          <div className="login-card">

            {/* Tabs */}
            <div className="form-tabs">

              <button
                className={isLogin ? "tab active" : "tab"}
                onClick={() => switchTab("login")}
                disabled={loading}
              >
                Login
              </button>

              <button
                className={!isLogin ? "tab active" : "tab"}
                onClick={() => switchTab("register")}
                disabled={loading}
              >
                Create Account
              </button>

            </div>

            {/* Heading */}
            <div className="form-heading">
              <h2>
                {isLogin ? "Welcome Back!" : "Create Account"}
              </h2>

              <p>
                {isLogin
                  ? "Log in to continue your journey"
                  : "Join us and start your learning journey"}
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit}>

              {/* Name field */}
              {!isLogin && (
                <div className="input-box">
                  <span className="input-icon">
                    <UserIcon />
                  </span>

                  <input
                    type="text"
                    placeholder="Full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    disabled={loading}
                  />
                </div>
              )}

              {/* Email field */}
              <div className="input-box">
                <span className="input-icon">
                  <UserIcon />
                </span>

                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              {/* Password field */}
              <div className="input-box">
                <span className="input-icon">
                  <LockIcon />
                </span>

                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                />

                <button
                  type="button"
                  className="eye-button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password visibility"
                  disabled={loading}
                >
                  <EyeIcon visible={showPassword} />
                </button>
              </div>

              {/* Password reminder */}
              {!isLogin && (
                <p className="password-notice">
                  We don't allow 'Forget Password' option.
                  So please remember your password.
                </p>
              )}

              {/* Remember me */}
              {isLogin && (
                <div className="form-options">
                  <label className="remember">

                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) =>
                        setRemember(e.target.checked)
                      }
                    />

                    <span className="custom-checkbox"></span>
                    Remember me

                  </label>
                </div>
              )}

              {/* Message */}
              {message && (
                <div className="form-message">
                  {message}
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                className="submit-button"
                disabled={loading}
              >
                {loading
                  ? "Please wait..."
                  : isLogin
                    ? "Log In"
                    : "Create Account"}

                <span>{loading ? "..." : "→"}</span>
              </button>

            </form>

            {/* Divider */}
            <div className="divider">
              <span></span>
              <p>or continue with</p>
              <span></span>
            </div>

            {/* Bottom account switch */}
            <div className="bottom-text">

              {isLogin ? (
                <>
                  Don't have an account?{" "}
                  <button
                    onClick={() => switchTab("register")}
                    disabled={loading}
                  >
                    Create Account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    onClick={() => switchTab("login")}
                    disabled={loading}
                  >
                    Login
                  </button>
                </>
              )}

            </div>

          </div>
        </section>
      </section>
    </main>
  );
}

export default Login;
