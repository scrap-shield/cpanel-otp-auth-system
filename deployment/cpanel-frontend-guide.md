# cPanel Frontend Deployment Guide (Next.js)

Most cPanel shared hosting plans have strict memory and process limits that make running a live Next.js Node.js server unreliable. For maximum stability, this project defaults to **Next.js Static Export** (`output: 'export'`), producing pure HTML/CSS/JS files that Apache serves directly from `public_html` with zero Node.js RAM overhead.

---

## Option 1 (Recommended): Static Export to `public_html`

### 1. Configure Production Environment
Create `frontend/.env.production` locally (or in your CI build environment):

```env
NEXT_PUBLIC_API_URL=https://api.example.com
NEXT_PUBLIC_APP_NAME=Example
NEXT_PUBLIC_CSRF_COOKIE_NAME=csrf_token
```

### 2. Build Locally
Run the production build on your local machine (Node.js 18+):

```bash
cd frontend
npm install
npm run build
```

This generates the static site in `frontend/out/`, including the Apache routing & security headers file `frontend/out/.htaccess` (copied from `frontend/public/.htaccess`).

### 3. Deploy to cPanel `public_html`
1. Zip the **contents** of `frontend/out/` (make sure `.htaccess` is included — hidden files may need to be toggled visible in your file manager).
2. In **cPanel -> File Manager**, navigate to `public_html/`.
3. Back up any existing files, upload the zip, and extract it directly into `public_html/`.
4. Verify that `public_html/index.html`, `public_html/login/index.html`, `public_html/register/index.html`, and `public_html/.htaccess` exist.

### 4. Configure DNS & SSL
1. Ensure DNS `A` records for `example.com` and `www.example.com` point to your cPanel server IP.
2. In **cPanel -> SSL/TLS Status**, run **AutoSSL** so `https://example.com` is secured with HTTPS (required for `Secure` HttpOnly session cookies).

### 5. Verify Cross-Subdomain Cookies
Open `https://example.com/login` in a browser and confirm:
- Requests go to `https://api.example.com/api/...` with zero CORS errors.
- After signing in, DevTools -> Application -> Cookies shows `auth_session` with `HttpOnly`, `Secure`, `SameSite=Lax`, and `Domain=.example.com`.

### 6. Updating the Frontend
After code changes, re-run `npm run build`, replace the contents of `public_html/`, and clear any CDN/browser cache if applicable. No restart is required for static files.

---

## Option 2 (Only if Your Host Supports Persistent Node.js for Next.js)

If your cPanel plan explicitly provides enough RAM (typically >= 1 GB available to your LVE account) and supports Next.js under **Setup Node.js App**:

1. Set `NEXT_OUTPUT=server` when running `npm run build`.
2. Add a small Passenger entrypoint (`server.js`) that starts Next.js via `next({ dev: false }).getRequestHandler()` wrapped in `http.createServer`.
3. Upload the project (`package.json`, `.next/`, `public/`, `next.config.js`, `server.js`) to a folder outside `public_html`.
4. Configure **Setup Node.js App** with `server.js` as the startup file, install dependencies, and restart.

For standard shared hosting, **Option 1 (Static Export)** is strongly recommended.
