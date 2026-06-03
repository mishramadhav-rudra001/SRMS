# Student Record Management System

A full stack SRMS built with HTML, CSS, JavaScript, Bootstrap, Chart.js, Node.js, Express, JWT authentication, bcrypt password hashing, role-based access control, and MySQL.

## Features

- Student registration, login, forgot password, change password, remember-me sessions, logout, and profile image upload
- Admin login with role-based protected routes
- Student dashboard, profile, QR student ID, academic records, attendance, notices, results, CGPA, and PDF report card download
- Admin dashboard, student CRUD, attendance management, marks management, notices, reports, analytics, CSV export, and activity logs
- MySQL schema with relational tables, foreign keys, seed users, sample attendance, marks, subjects, notices, and logs
- Secure backend patterns: prepared SQL queries, validation middleware, JWT middleware, bcrypt, Helmet, CORS, rate limiting, and centralized error handling

## Project Structure

```text
frontend/
  html/
  css/
  js/
  assets/
backend/
  controllers/
  routes/
  middleware/
  models/
  config/
  utils/
database/
  schema.sql
uploads/
package.json
README.md
```

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create the environment file:

```bash
copy .env.example .env
```

3. Update `.env` with your MySQL username, password, and a long `JWT_SECRET`.

4. Create and seed the database:

```bash
mysql -u root -p < database/schema.sql
```

5. Start the app:

```bash
npm run dev
```

Open `http://localhost:5000`.

## Demo Accounts

- Admin: `admin@srms.test` / `password`
- Student: `priya@student.test` / `password`

## API Overview

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/change-password`
- `POST /api/auth/profile-image`
- `GET /api/student/profile`
- `GET /api/student/academic-records`
- `GET /api/student/attendance`
- `GET /api/student/results`
- `GET /api/student/report-card`
- `GET /api/admin/dashboard`
- `GET /api/admin/students`
- `POST /api/admin/students`
- `PUT /api/admin/students/:id`
- `DELETE /api/admin/students/:id`
- `POST /api/admin/attendance`
- `POST /api/admin/marks`
- `GET /api/admin/export/students`
- `GET /api/analytics/overview`

## Notes

The forgot-password endpoint is implemented as a local demo reset. In production, replace it with a signed reset-token flow delivered through SMTP. The frontend uses CDN-hosted Bootstrap, Chart.js, fonts, and a campus image, so internet access is helpful for the full visual experience.
