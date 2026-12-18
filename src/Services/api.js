
const API_BASE = "http://localhost:5000";

// ==========================================
// COMMON API REQUEST
// ==========================================

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Something went wrong.");
  }

  return data;
}

const post = (body) => ({
  method: "POST",
  body: JSON.stringify(body),
});

const put = (body) => ({
  method: "PUT",
  body: JSON.stringify(body),
});

// ==========================================
// AUTHENTICATION API
// ==========================================

export const authAPI = {
  register: (name, email, password) =>
    apiRequest("/api/auth/register", post({ name, email, password })),

  login: (email, password) =>
    apiRequest("/api/auth/login", post({ email, password })),

  getCurrentUser: () =>
    apiRequest("/api/auth/me"),

  logout: () =>
    apiRequest("/api/auth/logout", post({})),
};

// ==========================================
// COMMUNITY API
// ==========================================

export const communityAPI = {
  getPosts: () =>
    apiRequest("/api/community/posts"),

  createPost: (content) =>
    apiRequest("/api/community/posts", post({ content })),

  toggleLike: (postId) =>
    apiRequest(
      `/api/community/posts/${postId}/like`,
      post({})
    ),
};

// ==========================================
// ACCOUNT / PROFILE API
// ==========================================

export const profileAPI = {
  getProfile: () =>
    apiRequest("/api/profile"),

  updateProfile: (payload) =>
    apiRequest("/api/profile", put(payload)),

  addAchievement: (payload) =>
    apiRequest("/api/profile/achievements", post(payload)),

  deleteAchievement: (achievementId) =>
    apiRequest(
      `/api/profile/achievements/${achievementId}`,
      { method: "DELETE" }
    ),
};

// ==========================================
// CHATBOT API - DATABASE PERSISTENCE
// ==========================================

export const chatbotAPI = {
  // Legacy endpoint retained for compatibility
  sendMessage: (messages) =>
    apiRequest("/chat", post({ messages })),

  // Create a new conversation
  createChat: () =>
    apiRequest("/api/chats", post({})),

  // Get all conversations of logged-in account
  getChats: () =>
    apiRequest("/api/chats"),

  // Restore one conversation and its messages
  getChat: (conversationId) =>
    apiRequest(
      `/api/chats/${encodeURIComponent(conversationId)}`
    ),

  // Send a message and save it in SQLite
  sendChatMessage: (conversationId, content) =>
    apiRequest(
      `/api/chats/${encodeURIComponent(conversationId)}/messages`,
      post({ content })
    ),

  // Delete a particular conversation
  deleteChat: (conversationId) =>
    apiRequest(
      `/api/chats/${encodeURIComponent(conversationId)}`,
      { method: "DELETE" }
    ),

  // Save AI-generated tasks to the logged-in user's planner
  saveSchedule: (task) =>
    apiRequest("/api/planner/tasks", post(task)),
};

// ==========================================
// HOME API
// ==========================================

export const homeAPI = {
  getDashboard: () =>
    apiRequest("/api/dashboard"),
};

// ==========================================
// MOCK TEST API
// ==========================================

export const mockTestAPI = {
  getTopics: () =>
    apiRequest("/api/mock/topics"),

  getProgress: () =>
    apiRequest("/api/mock/progress"),

  startTest: (data) =>
    apiRequest("/api/mock/start", post(data)),

  submitTest: (data) =>
    apiRequest("/api/mock/submit", post(data)),

  getHistory: () =>
    apiRequest("/api/mock/history"),
};

// ==========================================
// INTERVIEW API
// ==========================================

export const interviewAPI = {
  start: (data) =>
    apiRequest("/api/interview/start", post(data)),

  submit: (data) =>
    apiRequest("/api/interview/submit", post(data)),

  getHistory: () =>
    apiRequest("/api/interview/history"),
};

// ==========================================
// STUDY PLANNER API
// ==========================================

export const plannerAPI = {
  getTasks: () =>
    apiRequest("/api/planner/tasks"),

  addTask: (data) =>
    apiRequest("/api/planner/tasks", post(data)),

  updateTask: (taskId, data) =>
    apiRequest(`/api/planner/tasks/${taskId}`, put(data)),

  deleteTask: (taskId) =>
    apiRequest(`/api/planner/tasks/${taskId}`, {
      method: "DELETE",
    }),
};

// ==========================================
// TRACK ANALYSER API
// ==========================================

export const analyticsAPI = {
  getAnalytics: () =>
    apiRequest("/api/analytics"),
};
