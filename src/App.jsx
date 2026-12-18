
import React, { useState, useEffect } from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { authAPI } from "./Services/api";

import Login from "./Components/Login";
import DashboardLayout from "./Components/DashboardLayout";

import Landing from "./Pages/Landing";
import Home from "./Pages/Home";
import Chatbot from "./Pages/Chatbot";
import MockTest from "./Pages/Mocktest";
import MockInterview from "./Pages/Mockinterview";
import StudyPlanner from "./Pages/Studyplanner";
import TrackAnalyser from "./Pages/Trackanalyser";
import Profile from "./Pages/Profile";

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // RESTORE EXISTING LOGIN SESSION

  useEffect(() => {
    let isMounted = true;

    const checkSession = async () => {
      try {
        const response = await authAPI.getCurrentUser();

        if (isMounted) {
          setUser(response.user || null);
        }
      } catch (error) {
        console.log("No active login session:", error.message);

        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    checkSession();

    return () => {
      isMounted = false;
    };
  }, []);

  // LOGIN / REGISTER SUCCESS

  const handleLogin = (userData) => {
    setUser(userData);
  };

  // LOGOUT

  const handleLogout = async () => {
    try {
      await authAPI.logout();
      setUser(null);
    } catch (error) {
      console.error("Logout failed:", error.message);
      alert("Could not log out. Please try again.");
    }
  };

  // SESSION LOADING

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#111",
          color: "#ff681c",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontSize: "18px",
          fontWeight: "600",
        }}
      >
        Loading Achievo...
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>

        {/* LOGIN PAGE */}

        <Route
          path="/login"
          element={
            user ? (
              <Navigate to="/" replace />
            ) : (
              <Login onLogin={handleLogin} />
            )
          }
        />

        {/* LANDING PAGE / DASHBOARD */}

        <Route
          path="/"
          element={
            user ? (
              <DashboardLayout
                user={user}
                onLogout={handleLogout}
              />
            ) : (
              <Landing />
            )
          }
        >
          <Route index element={<Home user={user} />} />

              <Route
      path="chatbot"
      element={<Chatbot user={user} />}
    />

          <Route path="mock-test" element={<MockTest />} />

          <Route path="mock-interview" element={<MockInterview />} />

          <Route path="study-planner" element={<StudyPlanner />} />

          <Route path="track-analyser" element={<TrackAnalyser />} />

          <Route
            path="my-things"
            element={<Profile user={user} />}
          />
        </Route>

        {/* UNKNOWN PAGE */}

        <Route
          path="*"
          element={
            <Navigate
              to={user ? "/" : "/"}
              replace
            />
          }
        />

      </Routes>
    </BrowserRouter>
  );
}

export default App;
