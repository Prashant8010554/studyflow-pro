# Deploying StudyFlow Pro Online (No Netlify, No Localhost)

Your standalone Node.js app is ready for **Railway** or **Render**.

## Before You Push to GitHub
- `.gitignore` already excludes `.env`, `node_modules/`, and `data/db.json` so your private keys and local test accounts stay safe.
- Generate a fresh **Gemini API Key** at https://aistudio.google.com/api-keys and a fresh **Gmail App Password** at https://myaccount.google.com/apppasswords before pasting them into your cloud host's Environment Variables.

---

## Option 1: Deploy on Railway (Recommended — Supports Persistent Volume for Accounts)
1. Push `studyflow-pro` to a private or public GitHub repository.
2. Open https://railway.app/ → **New Project → Deploy from GitHub repo** → select your repo.
3. Add a **Volume** mounted at `/data` and set `DATA_DIR=/data` in **Variables** so student accounts, OTP trials, and Pro plans persist across redeploys.
4. Add your **Variables** in Railway:
   - `GEMINI_API_KEY`
   - `SMTP_HOST=smtp.gmail.com`
   - `SMTP_PORT=465`
   - `SMTP_USER`
   - `SMTP_PASS`
   - `SMTP_FROM`
   - *(Optional)* `GOOGLE_CLIENT_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`
5. Generate a public domain in Railway (**Settings → Networking → Generate Domain**) to get your live `https://...up.railway.app` website!

---

## Option 2: Deploy on Render (Free Tier)
1. Push `studyflow-pro` to GitHub (`render.yaml` is already included).
2. Open https://dashboard.render.com/ → **New + → Blueprint** (or **Web Service**) → connect your repo.
3. Enter your environment variables (`GEMINI_API_KEY`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, etc.) when prompted.
4. Click **Deploy Web Service** to get your live `https://studyflow-pro.onrender.com` URL!
   *(Note: Render's free tier sleeps after 15 minutes of inactivity and resets local JSON storage on redeploy unless you attach a paid disk or external database.)*
