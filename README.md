# Production-Ready Email OTP Authentication System (cPanel Shared Hosting)

A secure, minimal monorepo implementing Email OTP verification, login, logout, session management, and password reset designed specifically for **cPanel shared hosting**.

- **Frontend**: Next.js 14 (App Router) + Tailwind CSS (defaults to static export for `public_html`)
- **Backend**: Node.js + Express.js (Passenger-compatible for **Setup Node.js App**)
- **Database**: MySQL using `mysql2/promise` with plain parameterized SQL (**no ORM**)
- **Email**: cPanel SMTP via Nodemailer (SSL/TLS)
- **No external infrastructure**: No Docker, Redis, Kubernetes, PM2, AWS, or paid email APIs.

---

## Architecture

| Component | URL | Hosting |
| --- | --- | --- |
| Frontend | `https://example.com` | Next.js static export in `public_html/` |
| Backend API | `https://api.example.com` | Express.js via cPanel Setup Node.js App (Passenger) |
| Database | `localhost:3306` | cPanel MySQL (`users`, `email_otps`, `sessions`) |
| Email | `mail.example.com:465` | cPanel SMTP over SSL/TLS |

Because `example.com` and `api.example.com` share the same root domain, cookies issued with `Domain=.example.com`, `HttpOnly`, `Secure`, and `SameSite=Lax` act as first-party cookies.

---

## Project Structure

```text
project/
├── frontend/
│   ├── app/
│   │   ├── globals.css
│   │   ├── layout.jsx
│   │   ├── page.jsx
│   │   ├── register/page.jsx
│   │   ├── verify-otp/page.jsx
│   │   ├── login/page.jsx
│   │   ├── forgot-password/page.jsx
│   │   ├── reset-password/page.jsx
│   │   └── dashboard/page.jsx
│   ├── components/
│   │   ├── AlertBanner.jsx
│   │   ├── AuthShell.jsx
│   │   ├── CountdownTimer.jsx
│   │   ├── OtpInput.jsx
│   │   └── SubmitButton.jsx
│   ├── lib/
│   │   ├── api.js
│   │   └── validation.js
│   ├── public/.htaccess
│   ├── .env.example
│   ├── next.config.js
│   └── package.json
├── backend/
│   ├── database/schema.sql
│   ├── scripts/cleanup.js
│   ├── src/
│   │   ├── config/ (env.js, database.js, mailer.js)
│   │   ├── controllers/ (auth.controller.js)
│   │   ├── middleware/ (auth, csrf, error, rateLimit, validate)
│   │   ├── routes/ (auth.routes.js, health.routes.js)
│   │   ├── services/ (auth, cleanup, email, otp, session)
│   │   ├── templates/ (otpEmail.template.js)
│   │   ├── utils/ (apiError, crypto, logger, response)
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/auth.security.test.js
│   ├── .env.example
│   └── package.json
├── deployment/
│   ├── cpanel-backend-guide.md
│   ├── cpanel-frontend-guide.md
│   └── environment-example.txt
└── README.md
```

---

## API Reference

All responses use a consistent JSON envelope:

```json
{ "success": true, "message": "...", "data": { ... } }
```
or on error:
```json
{ "success": false, "message": "...", "error": { "code": "...", "details": ... } }
```

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Validates email & password, stores user (`email_verified=0`), sends 6-digit OTP |
| `POST` | `/api/auth/send-otp` | Public | Sends/resends OTP (`email_verification` or `password_reset`) with 60s cooldown |
| `POST` | `/api/auth/verify-otp` | Public | Verifies OTP (max 5 attempts, single-use); returns `resetToken` for password reset |
| `POST` | `/api/auth/login` | Public | Authenticates verified user and sets `HttpOnly` session + CSRF cookies |
| `POST` | `/api/auth/logout` | Cookie | Revokes session in MySQL and clears cookies |
| `POST` | `/api/auth/forgot-password` | Public | Requests a `password_reset` OTP (anti-enumeration response) |
| `POST` | `/api/auth/reset-password` | Public | Resets password using verified `resetToken` (or `otp`) and revokes all sessions |
| `GET` | `/api/auth/me` | Required | Returns authenticated user profile and session expiration |
| `GET` | `/api/health` | Public | Checks MySQL connectivity (`?smtp=true` also verifies SMTP login) |

---

## Security Controls Checklist

- [x] **Cryptographically secure OTP generation** via `crypto.randomInt(0, 1_000_000)`.
- [x] **OTP hashing** with HMAC-SHA256 bound to `${purpose}:${email}:${otp}` and server-side `OTP_SECRET`.
- [x] **Constant-time comparison** via `crypto.timingSafeEqual`.
- [x] **Brute-force protection across resends**: rolling attempt budget (`OTP_MAX_ATTEMPTS` within `OTP_ATTEMPT_WINDOW_MINUTES`) prevents resetting attempts by requesting new OTPs.
- [x] **Single-use OTPs** invalidated immediately inside a MySQL `FOR UPDATE` transaction.
- [x] **Anti-enumeration** on `/register`, `/send-otp`, `/forgot-password`, and dummy bcrypt timing parity on `/login`.
- [x] **Password hashing** using `bcryptjs` (cost 12, pure JS for cPanel compatibility).
- [x] **Session security**: opaque 32-byte random token, stored as SHA-256 hash in `sessions`, sent in `HttpOnly`, `Secure`, `SameSite=Lax` cookie.
- [x] **CSRF protection**: strict Origin/Referer allowlist + double-submit `X-CSRF-Token` validation on mutating authenticated requests.
- [x] **Rate limiting**: in-memory IP + email burst limiters (`express-rate-limit`) plus DB-backed email cooldown (60s) and hourly send cap.
- [x] **SQL injection protection**: 100% parameterized `mysql2` queries.
- [x] **Headers & payloads**: Helmet security headers, strict CORS allowlist, `16kb` JSON body limit, `Cache-Control: no-store` on `/api`.
- [x] **Safe logging**: structured logger automatically redacts OTPs, passwords, tokens, and SMTP/DB credentials.
- [x] **No MySQL Event Scheduler required**: throttled opportunistic cleanup + optional `scripts/cleanup.js` Cron script.

---

## Local Development & Testing

### 1. Backend
```bash
cd backend
cp .env.example .env   # Fill in local MySQL, secrets, and SMTP values
mysql -u root -p your_db < database/schema.sql
npm install
npm test               # Runs security/crypto/validation unit tests
npm run dev            # Starts Express API on http://localhost:3001
```

### 2. Frontend
```bash
cd frontend
cp .env.example .env.local   # Set NEXT_PUBLIC_API_URL=http://localhost:3001
npm install
npm run dev                  # Starts Next.js on http://localhost:3000
```

### 3. Production Build
```bash
cd frontend
npm run build                # Outputs static bundle to frontend/out/
```

---

## cPanel Deployment Guides

- Backend (Express.js + MySQL + SMTP + DNS): [`deployment/cpanel-backend-guide.md`](./deployment/cpanel-backend-guide.md)
- Frontend (Next.js static export + `.htaccess`): [`deployment/cpanel-frontend-guide.md`](./deployment/cpanel-frontend-guide.md)
- Environment variables reference: [`deployment/environment-example.txt`](./deployment/environment-example.txt)
