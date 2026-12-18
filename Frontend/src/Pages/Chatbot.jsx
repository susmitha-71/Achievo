
import { useEffect, useRef, useState } from "react";

import { chatbotAPI } from "../Services/api";

import "../Styles/Chatbot.css";

// ==========================================
// QUICK PROMPTS
// ==========================================

const quickPrompts = [
  {
    icon: "💻",
    title: "Learn programming",
    prompt: "Teach me Python programming from the basics with examples.",
  },
  {
    icon: "📝",
    title: "Prepare for exams",
    prompt: "Help me create a study strategy for my upcoming exams.",
  },
  {
    icon: "🎯",
    title: "Create a study plan",
    prompt: "Create a realistic 7-day study timetable for learning Python.",
  },
  {
    icon: "🧠",
    title: "Explain a concept",
    prompt: "Explain object-oriented programming in simple words.",
  },
];

// ==========================================
// MESSAGE HELPER
// ==========================================

function createMessage(role, content) {
  return {
    id: `${Date.now()}-${Math.random()}`,
    role,
    content,
  };
}

export default function Chatbot({ user }) {
  // ==========================================
  // STATES
  // ==========================================

  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);

  const [error, setError] = useState("");
  const [pendingSchedule, setPendingSchedule] = useState(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleMessage, setScheduleMessage] = useState("");

  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  const accountId =
    user?.user_id ||
    user?.id ||
    user?.email ||
    user?.username ||
    null;

  // Prevent stale account requests from updating the current UI.
  const accountRef = useRef(accountId);

  // ==========================================
  // LOAD LATEST CHAT FROM DATABASE
  // ==========================================

  useEffect(() => {
    let cancelled = false;

    accountRef.current = accountId;

    const loadChatHistory = async () => {
      setInitializing(true);
      setMessages([]);
      setConversationId(null);
      setError("");
      setInput("");
      setPendingSchedule(null);
      setScheduleMessage("");

      if (!accountId) {
        setInitializing(false);
        return;
      }

      try {
        // Backend identifies the account using its session.
        const result = await chatbotAPI.getChats();

        if (cancelled || accountRef.current !== accountId) return;

        const chats = Array.isArray(result.chats)
          ? result.chats
          : [];

        // The backend orders conversations by updated_at DESC.
        if (chats.length === 0) {
          setConversationId(null);
          setMessages([]);
          return;
        }

        const latestChat = chats[0];

        const chatResult = await chatbotAPI.getChat(
          latestChat.conversation_id
        );

        if (cancelled || accountRef.current !== accountId) return;

        const savedMessages = Array.isArray(chatResult.messages)
          ? chatResult.messages.map((message) => ({
              id: message.message_id,
              role: message.role,
              content: message.content,
            }))
          : [];

        setConversationId(
          chatResult.conversation?.conversation_id ||
          latestChat.conversation_id
        );

        setMessages(savedMessages);
      } catch (err) {
        if (!cancelled && accountRef.current === accountId) {
          setError(
            err.message || "Unable to load your chat history."
          );
        }
      } finally {
        if (!cancelled && accountRef.current === accountId) {
          setInitializing(false);
        }
      }
    };

    loadChatHistory();

    return () => {
      cancelled = true;
    };
  }, [accountId]);

  // ==========================================
  // SCROLL TO LATEST MESSAGE
  // ==========================================

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, loading]);

  // ==========================================
  // SEND MESSAGE TO ACHIEVO AI
  // ==========================================

  const sendMessage = async (text = input) => {
    const userText = text.trim();

    if (!userText || loading || initializing) return;

    if (!accountId) {
      setError("Please log in again to use Achievo AI.");
      return;
    }

    const activeAccount = accountId;

    setInput("");
    setError("");
    setScheduleMessage("");
    setPendingSchedule(null);
    setLoading(true);

    const userMessage = createMessage("user", userText);

    setMessages((previous) => [
      ...previous,
      userMessage,
    ]);

    try {
      let activeConversationId = conversationId;

      // Create a database conversation only when needed.
      if (!activeConversationId) {
        const created = await chatbotAPI.createChat();

        if (accountRef.current !== activeAccount) return;

        activeConversationId =
          created.conversation?.conversation_id;

        if (!activeConversationId) {
          throw new Error("Could not create a new conversation.");
        }

        setConversationId(activeConversationId);
      }

      // Backend saves both user message and AI response.
      const result = await chatbotAPI.sendChatMessage(
        activeConversationId,
        userText
      );

      if (accountRef.current !== activeAccount) return;

      if (!result.answer) {
        throw new Error("The AI did not return a response.");
      }

      const assistantMessage = createMessage(
        "assistant",
        result.answer
      );

      setMessages((previous) => [
        ...previous,
        assistantMessage,
      ]);

      // Handle generated study schedules.
      if (
        result.schedule?.tasks &&
        Array.isArray(result.schedule.tasks)
      ) {
        setPendingSchedule(result.schedule);
      } else if (Array.isArray(result.schedule)) {
        setPendingSchedule({
          tasks: result.schedule,
        });
      }
    } catch (err) {
      if (accountRef.current === activeAccount) {
        setError(
          err.message ||
          "Unable to connect to Achievo AI. Please try again."
        );
      }
    } finally {
      if (accountRef.current === activeAccount) {
        setLoading(false);
        inputRef.current?.focus();
      }
    }
  };

  // ==========================================
  // SAVE AI-GENERATED SCHEDULE
  // ==========================================

  const saveScheduleToPlanner = async () => {
    if (!pendingSchedule?.tasks?.length || savingSchedule) return;

    if (!accountId) {
      setError("Please log in again.");
      return;
    }

    setSavingSchedule(true);
    setError("");
    setScheduleMessage("");

    try {
      for (const task of pendingSchedule.tasks) {
        await chatbotAPI.saveSchedule(task);
      }

      setScheduleMessage(
        "Your study schedule has been saved to Study Planner!"
      );

      setPendingSchedule(null);
    } catch (err) {
      setError(
        err.message || "Unable to save the study schedule."
      );
    } finally {
      setSavingSchedule(false);
    }
  };

  // ==========================================
  // FORM SUBMISSION
  // ==========================================

  const handleSubmit = (event) => {
    event.preventDefault();
    sendMessage();
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  // ==========================================
  // START NEW CHAT
  // ==========================================

  const startNewChat = () => {
    if (loading || savingSchedule || initializing) return;

    // Previous conversations remain saved in SQLite.
    // A new conversation is created on the next message.

    setMessages([]);
    setConversationId(null);
    setError("");
    setInput("");
    setPendingSchedule(null);
    setScheduleMessage("");

    inputRef.current?.focus();
  };

  const formatMessage = (content) => content;

  // ==========================================
  // CHATBOT UI
  // ==========================================

  return (
    <main className="achievo-chat-page">
      <section className="chat-shell">

        {/* Chat header */}

        <header className="chat-header">

          <div className="chat-brand">

            <div className="chat-logo">
              A<span>✦</span>
            </div>

            <div>
              <h1>Achievo AI</h1>

              <p>
                <span className="online-dot" />
                Your personal learning companion
              </p>
            </div>

          </div>

          <button
            className="new-chat-btn"
            onClick={startNewChat}
            disabled={loading || savingSchedule || initializing}
          >
            <span>＋</span> New Chat
          </button>

        </header>

        {/* Conversation area */}

        <div className="chat-conversation">

          {initializing ? (

            <div className="chat-welcome">
              <div className="welcome-symbol">✦</div>
              <h2>Loading your conversations...</h2>
            </div>

          ) : messages.length === 0 ? (

            <div className="chat-welcome">

              <div className="welcome-symbol">✦</div>

              <p className="chat-eyebrow">
                YOUR AI LEARNING PARTNER
              </p>

              <h2>
                Hello! What are we
                <span> learning today?</span>
              </h2>

              <p className="welcome-description">
                Ask questions, understand difficult concepts,
                practice coding or create your study schedule.
                I'm here to help you move forward.
              </p>

              <div className="quick-prompts">

                {quickPrompts.map((item) => (

                  <button
                    className="quick-prompt"
                    key={item.title}
                    onClick={() => sendMessage(item.prompt)}
                    disabled={loading || initializing}
                  >
                    <span className="quick-icon">
                      {item.icon}
                    </span>

                    <span>{item.title}</span>

                    <span className="quick-arrow">↗</span>
                  </button>

                ))}

              </div>

            </div>

          ) : (

            <div className="chat-message-list">

              {messages.map((message) => (

                <div
                  key={message.id}
                  className={`chat-message-row ${message.role}`}
                >

                  {message.role === "assistant" && (

                    <div className="message-avatar ai-avatar">
                      A
                    </div>

                  )}

                  <div className="message-content">

                    <span className="message-sender">
                      {message.role === "user"
                        ? "You"
                        : "Achievo AI"}
                    </span>

                    <div className="message-bubble">
                      {formatMessage(message.content)}
                    </div>

                  </div>

                  {message.role === "user" && (

                    <div className="message-avatar user-avatar">
                      U
                    </div>

                  )}

                </div>

              ))}

              {loading && (

                <div className="chat-message-row assistant">

                  <div className="message-avatar ai-avatar">
                    A
                  </div>

                  <div className="message-content">

                    <span className="message-sender">
                      Achievo AI
                    </span>

                    <div className="message-bubble typing-bubble">
                      <span />
                      <span />
                      <span />
                      <small>Thinking...</small>
                    </div>

                  </div>

                </div>

              )}

              <div ref={bottomRef} />

            </div>

          )}

        </div>

        {/* Save generated schedule */}

        {pendingSchedule && (

          <div className="chat-schedule-action">

            <p>
              <strong>📅 Study schedule generated!</strong>
            </p>

            <p>
              {pendingSchedule.tasks.length} tasks are ready
              to be added to your Study Planner.
            </p>

            <button
              onClick={saveScheduleToPlanner}
              disabled={savingSchedule}
            >
              {savingSchedule
                ? "Saving schedule..."
                : "Save to Study Planner"}
            </button>

          </div>

        )}

        {/* Schedule success message */}

        {scheduleMessage && (

          <div className="chat-error">

            <span>✓ {scheduleMessage}</span>

            <button onClick={() => setScheduleMessage("")}>
              ×
            </button>

          </div>

        )}

        {/* Error message */}

        {error && (

          <div className="chat-error">

            <span>⚠ {error}</span>

            <button onClick={() => setError("")}>
              ×
            </button>

          </div>

        )}

        {/* Input area */}

        <footer className="chat-input-area">

          <form
            onSubmit={handleSubmit}
            className="chat-input-form"
          >

            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Achievo AI..."
              rows={1}
              disabled={loading || initializing}
            />

            <button
              type="submit"
              className="chat-send-btn"
              disabled={!input.trim() || loading || initializing}
              aria-label="Send message"
            >
              {loading ? "..." : "➤"}
            </button>

          </form>

          <p className="chat-disclaimer">
            Achievo AI can make mistakes. Verify important information.
            <span> Powered by local Ollama AI.</span>
          </p>

        </footer>

      </section>
    </main>
  );
}
