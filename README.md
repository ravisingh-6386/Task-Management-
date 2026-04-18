# Task Management Application

A full-stack task management web app with:

- User authentication and authorization (JWT)
- Task CRUD operations
- Optional real-time updates via Socket.IO
- Responsive UI for desktop and mobile

## Tech Stack

- Backend: Node.js, Express
- Auth: JSON Web Token (JWT), bcryptjs
- Realtime: Socket.IO
- Storage: JSON file persistence (for learning/demo)
- Frontend: HTML, CSS, Vanilla JavaScript

## Project Structure

```
.
|-- data/
|   |-- users.json
|   `-- tasks.json
|-- public/
|   |-- app.js
|   |-- index.html
|   `-- styles.css
|-- db.js
|-- server.js
|-- .env.example
`-- package.json
```

## Run Locally

1. Install dependencies:

```bash
npm install
```

2. Create env file:

```bash
copy .env.example .env
```

3. Start server:

```bash
npm run dev
```

4. Open browser:

```text
http://localhost:4000
```

## API Endpoints

### Auth

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me` (protected)

### Tasks (protected)

- `GET /api/tasks`
- `POST /api/tasks`
- `PUT /api/tasks/:id`
- `DELETE /api/tasks/:id`

## Notes

- This app is intentionally built with a straightforward architecture to help you learn full-stack fundamentals.
- For production, replace JSON file storage with a real database such as PostgreSQL or MongoDB.
- Always set a strong `JWT_SECRET` in production.
