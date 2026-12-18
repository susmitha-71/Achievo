
import React from "react";
import { NavLink } from "react-router-dom";

const navigation = [
  { name: "Home", path: "/", icon: "⌂" },
  { name: "Chatbot", path: "/chatbot", icon: "☏" },
  { name: "Mock Test", path: "/mock-test", icon: "▣" },
  { name: "Mock Interview", path: "/mock-interview", icon: "♙" },
  { name: "Study Planner", path: "/study-planner", icon: "▦" },
  { name: "Track Analyser", path: "/track-analyser", icon: "▥" },
  { name: "Profile", path: "/my-things", icon: "♟" }
];

function BrandLogo() {
  return (
    <div className="home-brand">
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
      <span>ACHIEV<span>O</span></span>
    </div>
  );
}

function Sidebar({ user, onLogout }) {
  return (
    <aside className="sidebar">

      <div className="sidebar-logo">
        <BrandLogo />
      </div>

      <nav className="sidebar-navigation">

        {navigation.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/"}
            className={({ isActive }) =>
              `nav-item ${isActive ? "active" : ""}`
            }
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.name}</span>
          </NavLink>
        ))}

      </nav>

      <div className="sidebar-quote">
        <div className="quote-line"></div>
        <span className="quote-mark">“</span>

        <p>
          Dream Big.
          <br />
          Prepare Well.
          <br />
          Achieve More.
        </p>

        <span className="quote-star">✦</span>
      </div>

      <button className="logout-button" onClick={onLogout}>
        ↪ Logout
      </button>

    </aside>
  );
}

export default Sidebar;
