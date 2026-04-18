const fs = require("fs/promises");
const path = require("path");

const dataDir = path.join(__dirname, "data");
const usersFile = path.join(dataDir, "users.json");
const tasksFile = path.join(dataDir, "tasks.json");

async function ensureDataFiles() {
  await fs.mkdir(dataDir, { recursive: true });

  for (const file of [usersFile, tasksFile]) {
    try {
      await fs.access(file);
    } catch {
      await fs.writeFile(file, "[]\n", "utf-8");
    }
  }
}

async function readJson(filePath) {
  const raw = await fs.readFile(filePath, "utf-8");
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function writeJson(filePath, data) {
  await fs.writeFile(filePath, JSON.stringify(data, null, 2) + "\n", "utf-8");
}

async function getUsers() {
  return readJson(usersFile);
}

async function saveUsers(users) {
  return writeJson(usersFile, users);
}

async function getTasks() {
  return readJson(tasksFile);
}

async function saveTasks(tasks) {
  return writeJson(tasksFile, tasks);
}

module.exports = {
  ensureDataFiles,
  getUsers,
  saveUsers,
  getTasks,
  saveTasks,
};
