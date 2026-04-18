const API_BASE = "/api";

const state = {
  token: localStorage.getItem("task_app_token") || "",
  user: JSON.parse(localStorage.getItem("task_app_user") || "null"),
  tasks: [],
  filter: "all",
  socket: null,
};

const authSection = document.getElementById("auth-section");
const appSection = document.getElementById("app-section");
const welcomeLabel = document.getElementById("welcome-label");
const socketStatus = document.getElementById("socket-status");

const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const taskForm = document.getElementById("task-form");

const taskFormTitle = document.getElementById("task-form-title");
const submitBtn = document.getElementById("submit-btn");
const cancelEditBtn = document.getElementById("cancel-edit");
const logoutBtn = document.getElementById("logout-btn");

const statusFilter = document.getElementById("status-filter");
const tasksList = document.getElementById("tasks-list");
const toast = document.getElementById("toast");

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2000);
}

function setSession(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem("task_app_token", token);
  localStorage.setItem("task_app_user", JSON.stringify(user));
}

function clearSession() {
  state.token = "";
  state.user = null;
  state.tasks = [];
  localStorage.removeItem("task_app_token");
  localStorage.removeItem("task_app_user");

  if (state.socket) {
    state.socket.disconnect();
    state.socket = null;
  }
}

async function apiFetch(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = "Something went wrong";
    try {
      const err = await response.json();
      message = err.message || message;
    } catch {
      // Ignore malformed error payloads.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

function getVisibleTasks() {
  if (state.filter === "all") return state.tasks;
  return state.tasks.filter((task) => task.status === state.filter);
}

function taskCard(task) {
  const dueDate = task.dueDate
    ? new Date(task.dueDate).toLocaleDateString()
    : "No due date";

  return `
    <li class="task-item">
      <div>
        <strong>${escapeHtml(task.title)}</strong>
        <p>${escapeHtml(task.description || "No description")}</p>
      </div>
      <div class="task-meta">
        <span class="tag ${task.priority}">${task.priority}</span>
        <span class="tag">${task.status}</span>
        <span>${dueDate}</span>
      </div>
      <div class="task-actions">
        <button class="outline-btn" data-action="edit" data-id="${task.id}">Edit</button>
        <button class="outline-btn" data-action="delete" data-id="${task.id}">Delete</button>
      </div>
    </li>
  `;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderTasks() {
  const tasks = getVisibleTasks();

  if (tasks.length === 0) {
    tasksList.innerHTML = '<p class="empty-state">No tasks yet. Create one.</p>';
    return;
  }

  tasksList.innerHTML = tasks.map(taskCard).join("");
}

function resetTaskForm() {
  taskForm.reset();
  taskForm.taskId.value = "";
  taskForm.status.value = "todo";
  taskForm.priority.value = "medium";
  taskFormTitle.textContent = "Create Task";
  submitBtn.textContent = "Save Task";
  cancelEditBtn.classList.add("hidden");
}

function setEditingTask(task) {
  taskForm.taskId.value = task.id;
  taskForm.title.value = task.title;
  taskForm.description.value = task.description || "";
  taskForm.status.value = task.status;
  taskForm.priority.value = task.priority;
  taskForm.dueDate.value = task.dueDate ? task.dueDate.slice(0, 10) : "";
  taskFormTitle.textContent = "Edit Task";
  submitBtn.textContent = "Update Task";
  cancelEditBtn.classList.remove("hidden");
}

function setSocketStatus(online) {
  socketStatus.textContent = online ? "Live" : "Offline";
  socketStatus.classList.toggle("online", online);
  socketStatus.classList.toggle("offline", !online);
}

function connectSocket() {
  if (!state.token) return;

  if (state.socket) {
    state.socket.disconnect();
  }

  state.socket = io({ auth: { token: state.token } });

  state.socket.on("connect", () => setSocketStatus(true));
  state.socket.on("disconnect", () => setSocketStatus(false));
  state.socket.on("connect_error", () => setSocketStatus(false));

  state.socket.on("tasks:changed", async () => {
    await fetchTasks();
  });
}

async function fetchTasks() {
  const data = await apiFetch("/tasks");
  state.tasks = data.tasks || [];
  renderTasks();
}

async function bootstrapUser() {
  if (!state.token || !state.user) {
    authSection.classList.remove("hidden");
    appSection.classList.add("hidden");
    return;
  }

  try {
    await apiFetch("/auth/me");
    authSection.classList.add("hidden");
    appSection.classList.remove("hidden");
    welcomeLabel.textContent = `Welcome, ${state.user.name}`;
    await fetchTasks();
    connectSocket();
  } catch {
    clearSession();
    authSection.classList.remove("hidden");
    appSection.classList.add("hidden");
  }
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((item) => item.classList.remove("active"));
    document.querySelectorAll("#auth-section .form").forEach((form) => form.classList.remove("active"));

    tab.classList.add("active");
    const formId = `${tab.dataset.tab}-form`;
    document.getElementById(formId).classList.add("active");
  });
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const payload = {
    email: loginForm.email.value,
    password: loginForm.password.value,
  };

  try {
    const data = await apiFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    setSession(data.token, data.user);
    loginForm.reset();
    showToast("Login successful");
    await bootstrapUser();
  } catch (error) {
    showToast(error.message);
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const payload = {
    name: registerForm.name.value,
    email: registerForm.email.value,
    password: registerForm.password.value,
  };

  try {
    const data = await apiFetch("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    setSession(data.token, data.user);
    registerForm.reset();
    showToast("Account created");
    await bootstrapUser();
  } catch (error) {
    showToast(error.message);
  }
});

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const payload = {
    title: taskForm.title.value,
    description: taskForm.description.value,
    status: taskForm.status.value,
    priority: taskForm.priority.value,
    dueDate: taskForm.dueDate.value || null,
  };

  const taskId = taskForm.taskId.value;
  const isEdit = Boolean(taskId);

  try {
    if (isEdit) {
      await apiFetch(`/tasks/${taskId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      showToast("Task updated");
    } else {
      await apiFetch("/tasks", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      showToast("Task created");
    }

    resetTaskForm();
    await fetchTasks();
  } catch (error) {
    showToast(error.message);
  }
});

cancelEditBtn.addEventListener("click", () => resetTaskForm());

statusFilter.addEventListener("change", () => {
  state.filter = statusFilter.value;
  renderTasks();
});

logoutBtn.addEventListener("click", () => {
  clearSession();
  authSection.classList.remove("hidden");
  appSection.classList.add("hidden");
  setSocketStatus(false);
  showToast("Logged out");
});

tasksList.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  const { action, id } = target.dataset;
  if (!action || !id) return;

  const task = state.tasks.find((item) => item.id === id);
  if (!task) return;

  if (action === "edit") {
    setEditingTask(task);
    return;
  }

  if (action === "delete") {
    const ok = window.confirm("Delete this task?");
    if (!ok) return;

    try {
      await apiFetch(`/tasks/${id}`, { method: "DELETE" });
      showToast("Task deleted");
      if (taskForm.taskId.value === id) {
        resetTaskForm();
      }
      await fetchTasks();
    } catch (error) {
      showToast(error.message);
    }
  }
});

setSocketStatus(false);
bootstrapUser();
