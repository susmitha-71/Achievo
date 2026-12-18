
import { useCallback, useEffect, useMemo, useState } from "react";
import { plannerAPI } from "../Services/api";
import "../Styles/Studyplanner.css";

const today = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const createEmptyForm = (date = today()) => ({
  title: "",
  subject: "Python",
  date,
  time: "09:00",
  duration: 60,
  priority: "Medium",
  notes: "",
});

const subjects = [
  "Python",
  "Java",
  "C",
  "JavaScript",
  "HTML & CSS",
  "SQL",
  "DSA",
  "Aptitude",
  "Other",
];

// Convert HH:MM into minutes
function timeToMinutes(time) {
  const [hours, minutes] = (time || "09:00").split(":").map(Number);
  return hours * 60 + minutes;
}

// Convert minutes into HH:MM
function minutesToTime(minutes) {
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;

  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

// Convert database task into frontend task
function normalizeTask(task) {
  const startTime = task.start_time || task.time || "09:00";
  const endTime = task.end_time;

  let duration = Number(task.duration || 0);

  if (!duration && endTime) {
    duration =
      timeToMinutes(endTime) - timeToMinutes(startTime);

    if (duration <= 0) duration += 1440;
  }

  const status = String(task.status || "").toLowerCase();

  return {
    ...task,
    id: task.id,
    title: task.title || "",
    subject: task.subject || "Other",
    date: task.task_date || task.date || today(),
    time: startTime,
    duration: duration || 60,
    priority: task.priority || "Medium",
    notes: task.description || task.notes || "",
    completed:
      task.completed === true ||
      task.completed === 1 ||
      status === "completed",
  };
}

// Convert frontend task into database format
function prepareTask(form, completed = false) {
  const startMinutes = timeToMinutes(form.time);
  const duration = Number(form.duration);

  return {
    title: form.title.trim(),
    subject: form.subject,
    task_date: form.date,
    start_time: form.time,
    end_time: minutesToTime(startMinutes + duration),
    priority: form.priority,
    description: form.notes,
    status: completed ? "Completed" : "Pending",
  };
}

function formatDate(date) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function StudyPlanner() {
  const [tasks, setTasks] = useState([]);
  const [form, setForm] = useState(() => createEmptyForm());
  const [editingId, setEditingId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(today());

  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadTasks = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const data = await plannerAPI.getTasks();
      const taskList = Array.isArray(data) ? data : data?.tasks || [];

      setTasks(taskList.map(normalizeTask));
    } catch (err) {
      setError(err.message || "Unable to load your study plan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const todaysTasks = useMemo(
    () => tasks.filter((task) => task.date === selectedDate),
    [tasks, selectedDate]
  );

  const completedTasks = todaysTasks.filter(
    (task) => task.completed
  ).length;

  const remainingTasks = todaysTasks.length - completedTasks;

  const progress = todaysTasks.length
    ? Math.round((completedTasks / todaysTasks.length) * 100)
    : 0;

  const totalMinutes = todaysTasks.reduce(
    (total, task) => total + Number(task.duration || 0),
    0
  );

  const openAddForm = () => {
    setEditingId(null);
    setForm(createEmptyForm(selectedDate));
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const openEditForm = (task) => {
    setEditingId(task.id);

    setForm({
      title: task.title || "",
      subject: task.subject || "Python",
      date: task.date || today(),
      time: task.time || "09:00",
      duration: task.duration || 60,
      priority: task.priority || "Medium",
      notes: task.notes || "",
    });

    setError("");
    setNotice("");
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;

    setShowForm(false);
    setEditingId(null);
    setForm(createEmptyForm(selectedDate));
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSave = async (event) => {
    event.preventDefault();

    const title = form.title.trim();
    const duration = Number(form.duration);

    if (!title) {
      setError("Please enter a task title.");
      return;
    }

    if (!Number.isFinite(duration) || duration < 5 || duration > 1440) {
      setError("Duration must be between 5 and 1440 minutes.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setNotice("");

      const payload = prepareTask({
        ...form,
        title,
        duration,
      });

      if (editingId !== null) {
        await plannerAPI.updateTask(editingId, payload);
        setNotice("Your task has been updated!");
      } else {
        await plannerAPI.addTask(payload);
        setNotice("New study task added!");
      }

      setShowForm(false);
      setEditingId(null);
      setForm(createEmptyForm(selectedDate));

      await loadTasks();
    } catch (err) {
      setError(err.message || "Could not save the task.");
    } finally {
      setSaving(false);
    }
  };

  const toggleTask = async (task) => {
    const newStatus = !task.completed;

    try {
      setError("");
      setNotice("");

      await plannerAPI.updateTask(
        task.id,
        prepareTask(
          {
            title: task.title,
            subject: task.subject,
            date: task.date,
            time: task.time,
            duration: task.duration,
            priority: task.priority,
            notes: task.notes,
          },
          newStatus
        )
      );

      setTasks((previous) =>
        previous.map((item) =>
          item.id === task.id
            ? { ...item, completed: newStatus }
            : item
        )
      );

      setNotice(
        newStatus
          ? "Task marked as completed!"
          : "Task marked as pending."
      );
    } catch (err) {
      setError(err.message || "Could not update task status.");
    }
  };

  const deleteTask = async (taskId) => {
    if (!window.confirm("Are you sure you want to delete this task?")) return;

    try {
      setError("");
      setNotice("");

      await plannerAPI.deleteTask(taskId);

      setTasks((previous) =>
        previous.filter((task) => task.id !== taskId)
      );

      setNotice("Task deleted successfully.");
    } catch (err) {
      setError(err.message || "Could not delete this task.");
    }
  };

  const changeDay = (amount) => {
    const date = new Date(`${selectedDate}T00:00:00`);
    date.setDate(date.getDate() + amount);

    const newDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");

    setSelectedDate(newDate);
    setError("");
    setNotice("");
  };

  const isToday = selectedDate === today();

  return (
    <main className="planner-page">
      <section className="planner-heading">
        <div>
          <p className="planner-eyebrow">YOUR LEARNING JOURNEY</p>
          <h1>
            Study Planner <span>✦</span>
          </h1>
          <p className="planner-subtitle">
            Plan your day, stay consistent and achieve your goals.
          </p>
        </div>

        <button className="planner-add-btn" onClick={openAddForm}>
          + Add Study Task
        </button>
      </section>

      {error && (
        <div className="planner-alert error" role="alert">
          <span>⚠</span> {error}
          <button onClick={() => setError("")} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}

      {notice && (
        <div className="planner-alert success" role="status">
          <span>✓</span> {notice}
          <button onClick={() => setNotice("")} aria-label="Dismiss message">
            ×
          </button>
        </div>
      )}

      <section className="planner-stats">
        <div className="planner-stat-card">
          <span className="stat-icon">📚</span>
          <div>
            <p>Total tasks today</p>
            <h2>{todaysTasks.length}</h2>
          </div>
        </div>

        <div className="planner-stat-card">
          <span className="stat-icon">✅</span>
          <div>
            <p>Completed</p>
            <h2>{completedTasks}</h2>
          </div>
        </div>

        <div className="planner-stat-card">
          <span className="stat-icon">⏱️</span>
          <div>
            <p>Planned study time</p>
            <h2>
              {Math.floor(totalMinutes / 60)}h {totalMinutes % 60}m
            </h2>
          </div>
        </div>

        <div className="planner-stat-card">
          <span className="stat-icon">🎯</span>
          <div>
            <p>Daily progress</p>
            <h2>{progress}%</h2>
          </div>
        </div>
      </section>

      <section className="planner-progress-card">
        <div className="progress-heading">
          <div>
            <h3>Daily Progress</h3>
            <p>Small steps every day lead to big achievements.</p>
          </div>
          <strong>{progress}%</strong>
        </div>

        <div
          className="progress-track"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <div
            className="progress-fill"
            style={{ width: `${progress}%` }}
          />
        </div>
      </section>

      <section className="planner-content">
        <div className="planner-task-section">
          <div className="planner-section-heading">
            <div>
              <h2>Your Timetable</h2>
              <p>Manage your daily learning activities.</p>
            </div>

            <button className="small-add-btn" onClick={openAddForm}>
              + Add task
            </button>
          </div>

          <div className="planner-date-bar">
            <button
              onClick={() => changeDay(-1)}
              aria-label="Previous day"
            >
              ‹
            </button>

            <div className="planner-date-info">
              <strong>{formatDate(selectedDate)}</strong>
              <span>{isToday ? "Today" : "Selected day"}</span>
            </div>

            <button
              onClick={() => changeDay(1)}
              aria-label="Next day"
            >
              ›
            </button>

            <input
              type="date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              aria-label="Choose a date"
            />

            {!isToday && (
              <button
                className="today-btn"
                onClick={() => setSelectedDate(today())}
              >
                Today
              </button>
            )}
          </div>

          {loading ? (
            <div className="planner-empty">
              <div className="planner-spinner" />
              <p>Loading your study plan...</p>
            </div>
          ) : todaysTasks.length === 0 ? (
            <div className="planner-empty">
              <div className="empty-icon">🗓️</div>
              <h3>No study tasks planned</h3>
              <p>
                Nothing is scheduled for this day. Add a task and start
                building your daily routine.
              </p>
              <button className="planner-add-btn" onClick={openAddForm}>
                + Create your first task
              </button>
            </div>
          ) : (
            <div className="planner-task-list">
              {[...todaysTasks]
                .sort((a, b) =>
                  (a.time || "").localeCompare(b.time || "")
                )
                .map((task) => {
                  const isCompleted = task.completed;

                  return (
                    <article
                      className={`planner-task ${
                        isCompleted ? "task-completed" : ""
                      }`}
                      key={task.id}
                    >
                      <div className="task-time">
                        {task.time || "--:--"}
                      </div>

                      <button
                        className={`task-check ${
                          isCompleted ? "checked" : ""
                        }`}
                        onClick={() => toggleTask(task)}
                        aria-label={
                          isCompleted
                            ? "Mark task as incomplete"
                            : "Mark task as completed"
                        }
                      >
                        {isCompleted ? "✓" : ""}
                      </button>

                      <div className="task-main">
                        <h3>{task.title}</h3>

                        <div className="task-meta">
                          <span>{task.subject || "Other"}</span>
                          <span>{task.duration || 0} min</span>
                          <span
                            className={`priority ${String(
                              task.priority || "Medium"
                            ).toLowerCase()}`}
                          >
                            {task.priority || "Medium"} priority
                          </span>
                        </div>

                        {task.notes && (
                          <p className="task-notes">{task.notes}</p>
                        )}
                      </div>

                      <div className="task-actions">
                        <button
                          onClick={() => openEditForm(task)}
                          title="Edit task"
                          aria-label="Edit task"
                        >
                          ✎
                        </button>
                        <button
                          onClick={() => deleteTask(task.id)}
                          title="Delete task"
                          aria-label="Delete task"
                        >
                          🗑
                        </button>
                      </div>
                    </article>
                  );
                })}
            </div>
          )}
        </div>

        <aside className="planner-side-card">
          <div className="side-card-icon">🌱</div>
          <h2>Stay Consistent</h2>
          <p>
            You don't need to study everything in one day. Focus on completing
            the tasks you planned.
          </p>

          <div className="side-tip">
            <span>💡</span>
            <div>
              <strong>Achievo tip</strong>
              <p>
                Try studying in focused sessions with short breaks.
              </p>
            </div>
          </div>

          <div className="side-summary">
            <div>
              <span>Finished</span>
              <strong>
                {completedTasks} / {todaysTasks.length}
              </strong>
            </div>
            <div>
              <span>Remaining</span>
              <strong>{remainingTasks}</strong>
            </div>
          </div>
        </aside>
      </section>

      {showForm && (
        <div
          className="planner-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <form className="planner-modal" onSubmit={handleSave}>
            <div className="modal-heading">
              <div>
                <p className="planner-eyebrow">PLAN YOUR LEARNING</p>
                <h2>
                  {editingId !== null ? "Edit Task" : "Add Study Task"}
                </h2>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
              >
                ×
              </button>
            </div>

            <label>
              Task title
              <input
                name="title"
                value={form.title}
                onChange={handleFormChange}
                placeholder="Example: Complete Python loops"
                maxLength="120"
                required
              />
            </label>

            <div className="planner-form-grid">
              <label>
                Subject
                <select
                  name="subject"
                  value={form.subject}
                  onChange={handleFormChange}
                >
                  {subjects.map((subject) => (
                    <option key={subject} value={subject}>
                      {subject}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Priority
                <select
                  name="priority"
                  value={form.priority}
                  onChange={handleFormChange}
                >
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </select>
              </label>

              <label>
                Date
                <input
                  type="date"
                  name="date"
                  value={form.date}
                  onChange={handleFormChange}
                  required
                />
              </label>

              <label>
                Start time
                <input
                  type="time"
                  name="time"
                  value={form.time}
                  onChange={handleFormChange}
                  required
                />
              </label>

              <label>
                Duration (minutes)
                <input
                  type="number"
                  name="duration"
                  min="5"
                  max="1440"
                  value={form.duration}
                  onChange={handleFormChange}
                  required
                />
              </label>
            </div>

            <label>
              Notes (optional)
              <textarea
                name="notes"
                value={form.notes}
                onChange={handleFormChange}
                placeholder="What do you want to complete?"
                rows="3"
                maxLength="1000"
              />
            </label>

            <div className="modal-actions">
              <button
                type="button"
                className="cancel-btn"
                onClick={closeForm}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="planner-add-btn"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingId !== null
                    ? "Save Changes"
                    : "Add Task"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
