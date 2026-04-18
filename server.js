const path = require("path");
const http = require("http");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
const { Server } = require("socket.io");
const dotenv = require("dotenv");
const {
  ensureDataFiles,
  getUsers,
  saveUsers,
  getTasks,
  saveTasks,
} = require("./db");

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || "dev_jwt_secret_change_me";

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function createToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
    },
    JWT_SECRET,
    { expiresIn: "1d" }
  );
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.split(" ")[1]
    : null;

  if (!token) {
    return res.status(401).json({ message: "Missing authentication token" });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

function validateTaskInput(payload) {
  const title = typeof payload.title === "string" ? payload.title.trim() : "";

  if (!title) {
    return "Task title is required";
  }

  if (title.length > 120) {
    return "Task title must be under 120 characters";
  }

  return null;
}

function emitTaskUpdate(userId, type, task) {
  io.to(userId).emit("tasks:changed", { type, task });
}

app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res
      .status(400)
      .json({ message: "Name, email and password are required" });
  }

  if (String(password).length < 6) {
    return res
      .status(400)
      .json({ message: "Password must be at least 6 characters long" });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const trimmedName = String(name).trim();

  try {
    const users = await getUsers();
    const exists = users.some((u) => u.email === normalizedEmail);

    if (exists) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const newUser = {
      id: uuidv4(),
      name: trimmedName,
      email: normalizedEmail,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    await saveUsers(users);

    const token = createToken(newUser);

    return res.status(201).json({
      token,
      user: sanitizeUser(newUser),
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to register user", error });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  try {
    const users = await getUsers();
    const user = users.find((u) => u.email === normalizedEmail);

    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isValidPassword = await bcrypt.compare(password, user.passwordHash);

    if (!isValidPassword) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = createToken(user);

    return res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to log in", error });
  }
});

app.get("/api/auth/me", authenticate, async (req, res) => {
  try {
    const users = await getUsers();
    const user = users.find((u) => u.id === req.user.id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.json({ user: sanitizeUser(user) });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load profile", error });
  }
});

app.get("/api/tasks", authenticate, async (req, res) => {
  try {
    const tasks = await getTasks();
    const userTasks = tasks
      .filter((task) => task.userId === req.user.id)
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    return res.json({ tasks: userTasks });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load tasks", error });
  }
});

app.post("/api/tasks", authenticate, async (req, res) => {
  const validationError = validateTaskInput(req.body);
  if (validationError) {
    return res.status(400).json({ message: validationError });
  }

  const now = new Date().toISOString();
  const task = {
    id: uuidv4(),
    userId: req.user.id,
    title: req.body.title.trim(),
    description: typeof req.body.description === "string" ? req.body.description : "",
    status: req.body.status || "todo",
    priority: req.body.priority || "medium",
    dueDate: req.body.dueDate || null,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const tasks = await getTasks();
    tasks.push(task);
    await saveTasks(tasks);

    emitTaskUpdate(req.user.id, "created", task);
    return res.status(201).json({ task });
  } catch (error) {
    return res.status(500).json({ message: "Failed to create task", error });
  }
});

app.put("/api/tasks/:id", authenticate, async (req, res) => {
  const validationError = validateTaskInput(req.body);
  if (validationError) {
    return res.status(400).json({ message: validationError });
  }

  try {
    const tasks = await getTasks();
    const idx = tasks.findIndex(
      (task) => task.id === req.params.id && task.userId === req.user.id
    );

    if (idx === -1) {
      return res.status(404).json({ message: "Task not found" });
    }

    const updatedTask = {
      ...tasks[idx],
      title: req.body.title.trim(),
      description: typeof req.body.description === "string" ? req.body.description : "",
      status: req.body.status || tasks[idx].status,
      priority: req.body.priority || tasks[idx].priority,
      dueDate: req.body.dueDate || null,
      updatedAt: new Date().toISOString(),
    };

    tasks[idx] = updatedTask;
    await saveTasks(tasks);

    emitTaskUpdate(req.user.id, "updated", updatedTask);
    return res.json({ task: updatedTask });
  } catch (error) {
    return res.status(500).json({ message: "Failed to update task", error });
  }
});

app.delete("/api/tasks/:id", authenticate, async (req, res) => {
  try {
    const tasks = await getTasks();
    const idx = tasks.findIndex(
      (task) => task.id === req.params.id && task.userId === req.user.id
    );

    if (idx === -1) {
      return res.status(404).json({ message: "Task not found" });
    }

    const [deletedTask] = tasks.splice(idx, 1);
    await saveTasks(tasks);

    emitTaskUpdate(req.user.id, "deleted", deletedTask);
    return res.status(204).send();
  } catch (error) {
    return res.status(500).json({ message: "Failed to delete task", error });
  }
});

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;

  if (!token) {
    return next(new Error("Unauthorized"));
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    socket.user = payload;
    return next();
  } catch {
    return next(new Error("Unauthorized"));
  }
});

io.on("connection", (socket) => {
  const roomId = socket.user.id;
  socket.join(roomId);

  socket.emit("socket:ready", {
    message: "Realtime connection established",
    userId: roomId,
  });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

ensureDataFiles()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize data files:", error);
    process.exit(1);
  });
