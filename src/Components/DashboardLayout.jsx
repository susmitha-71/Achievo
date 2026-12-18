
import React from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import "../Styles/Home.css";

function DashboardLayout({ user, onLogout }) {
  const username = user?.name || "Student";

  return (
    <div className="dashboard">

      {/* COMMON SIDEBAR */}
      <Sidebar
        user={user}
        onLogout={onLogout}
      />

      <main className="home-content">

        {/* COMMON HEADER */}
        <header className="dashboard-header">

          <div className="header-right">

            <button className="notification-button">
              ♧
            </button>

            <div className="profile-mini">

              <div className="profile-avatar">
                {username.charAt(0).toUpperCase()}
              </div>

              <span>{username}</span>

            </div>

          </div>

        </header>

        {/* PAGE CONTENT */}
        <Outlet />

      </main>

    </div>
  );
}

export default DashboardLayout;
