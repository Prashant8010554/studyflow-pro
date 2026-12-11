import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import {
  ROOT_DIR,
  loadEnvFile,
  readDb,
  writeDb,
  todayKey,
  hasActivePro,
  sanitizeUser
} from './lib/store.js';

loadEnvFile();

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const FREE_DAILY_LIMIT = 3;
const TRIAL_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const MONTH_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function getSessionUser(req, db) {
  const cookies = parseCookies(req);
  const sid = cookies.studyflow_sid;
  if (!sid || !db.sessions[sid]) return { sid: null, user: null };
  const session = db.sessions[sid];
  if (session.expiresAt < Date.now()) {
    delete db.sessions[sid];
    writeDb(db);
    return { sid: null, user: null };
  }
  const user = db.users[session.email] || null;
  return { sid, user };
}

function createSessionCookie(req, db, email) {
  const sid = crypto.randomBytes(24).toString('hex');
  db.sessions[sid] = {
    email,
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
  };
  const isHttps = String(req.headers['x-forwarded-proto'] || '').includes('https');
  return `studyflow_sid=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Lax;${isHttps ? ' Secure;' : ''} Max-Age=${30 * 24 * 60 * 60}`;
}

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function isRazorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

async function sendOtpEmail(toEmail, otp) {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: toEmail,
    subject: `${otp} is your StudyFlow AI login code`,
    text: `Your StudyFlow AI verification code is ${otp}. It expires in 5 minutes.`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:460px;margin:20px auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;background:#ffffff;color:#1e293b;">
        <h2 style="margin:0 0 8px;font-size:20px;">StudyFlow AI Login Code</h2>
        <p style="margin:0 0 16px;color:#475569;font-size:14px;">Enter this 6-digit verification code to sign in to your study account:</p>
        <div style="font-family:monospace;font-size:32px;font-weight:700;letter-spacing:6px;padding:14px 18px;background:#f8fafc;border-radius:10px;text-align:center;color:#2b6cb0;border:1px solid #cbd5e1;">${otp}</div>
        <p style="margin:16px 0 0;color:#64748b;font-size:12px;">This code expires in 5 minutes. If you didn&apos;t request this, you can safely ignore this email.</p>
      </div>
    `
  });
}

async function callGeminiWithFallback({ apiKey, prompt, systemInstruction, imageAttachment, model }) {
  const defaultFilePrompt = imageAttachment && imageAttachment.isPdf
    ? 'Explain, summarize, or solve the questions in the attached PDF clearly.'
    : 'Solve the problem shown in the attached image clearly.';

  const userText = prompt || defaultFilePrompt;
  const hasAttachment = Boolean(imageAttachment && imageAttachment.base64Data && imageAttachment.mimeType);
  const parts = [{ text: userText }];
  if (hasAttachment) {
    parts.push({
      inline_data: {
        mime_type: imageAttachment.mimeType,
        data: imageAttachment.base64Data
      }
    });
  }

  // Use ultra-fast lite model first for short/casual text prompts; keep 3.8-flash (low thinking) for deep/PDF tasks
  const isShortText = !hasAttachment && userText.length < 140;
  const candidates = isShortText
    ? ['gemini-3.5-flash-lite', model || 'gemini-3.8-flash', 'gemini-2.5-flash']
    : [model || 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
  const uniqueCandidates = candidates.filter((v, i, a) => v && a.indexOf(v) === i);

  let lastErr = 'Unable to reach Gemini right now.';
  let lastStatus = 503;

  for (const m of uniqueCandidates) {
    const isGemini3 = m.startsWith('gemini-3.');
    const generationConfig = isGemini3
      ? {
          maxOutputTokens: hasAttachment ? 4096 : 2048,
          ...(m.includes('flash-lite') ? {} : { thinkingConfig: { thinkingLevel: 'low' } })
        }
      : { temperature: 0.35, maxOutputTokens: hasAttachment ? 4096 : 2048 };

    const payload = {
      system_instruction: {
        parts: [{
          text: (systemInstruction || 'You are a helpful student tutor.') +
            ' If the user just says hi/hello or asks something casual, reply briefly and warmly in 1-2 sentences.'
        }]
      },
      contents: [{ role: 'user', parts }],
      generationConfig
    };

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(hasAttachment ? 25000 : 10000)
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok) {
        const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('\n').trim();
        if (text) return { text, source: `StudyFlow AI (${m})` };
      }
      lastStatus = resp.status;
      lastErr = data?.error?.message || `Status ${resp.status}`;
      const transient = resp.status === 503 || resp.status === 429 || resp.status === 404 || /high demand|overloaded|not found/i.test(lastErr);
      if (!transient) break;
    } catch (fetchErr) {
      lastErr = fetchErr.name === 'TimeoutError' ? `${m} timed out` : fetchErr.message;
      lastStatus = 504;
    }
  }

  const err = new Error(lastErr);
  err.status = lastStatus;
  throw err;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  // ---------- API Routes ----------
  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'studyflow-pro' });
  }

  if (pathname === '/api/config' && req.method === 'GET') {
    return sendJson(res, 200, {
      googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
      smtpConfigured: isSmtpConfigured(),
      razorpayConfigured: isRazorpayConfigured(),
      razorpayKeyId: isRazorpayConfigured() ? process.env.RAZORPAY_KEY_ID : '',
      serverAiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
    });
  }

  if (pathname === '/api/me' && req.method === 'GET') {
    const db = readDb();
    const { user } = getSessionUser(req, db);
    return sendJson(res, 200, { user: sanitizeUser(user) });
  }

  if (pathname === '/api/auth/request-otp' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req, 16 * 1024);
      const email = (body.email || '').trim().toLowerCase();
      const name = (body.name || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, { error: 'Please enter a valid Gmail or email address.' });
      }

      const db = readDb();
      const existingOtp = db.otps[email];
      if (existingOtp && Date.now() - existingOtp.createdAt < 15 * 1000) {
        return sendJson(res, 429, { error: 'Please wait 15 seconds before requesting another OTP.' });
      }

      const otp = String(crypto.randomInt(100000, 999999));
      db.otps[email] = {
        otpHash: crypto.createHash('sha256').update(otp).digest('hex'),
        name: name || (db.users[email]?.name) || email.split('@')[0],
        createdAt: Date.now(),
        expiresAt: Date.now() + 5 * 60 * 1000
      };
      writeDb(db);

      if (isSmtpConfigured()) {
        try {
          await sendOtpEmail(email, otp);
        } catch (mailErr) {
          delete db.otps[email];
          writeDb(db);
          return sendJson(res, 502, { error: 'Email send failed: ' + mailErr.message });
        }
        return sendJson(res, 200, {
          ok: true,
          devMode: false,
          message: `6-digit OTP sent to ${email}. Check your Gmail inbox (and Spam folder).`
        });
      }

      return sendJson(res, 200, {
        ok: true,
        devMode: true,
        devOtp: otp,
        message: 'OTP generated in Local Test Mode (add Gmail SMTP in .env to email real users).'
      });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  if (pathname === '/api/auth/verify-otp' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req, 16 * 1024);
      const email = (body.email || '').trim().toLowerCase();
      const otp = (body.otp || '').trim();
      const customName = (body.name || '').trim();

      const db = readDb();
      const record = db.otps[email];
      if (!record || record.expiresAt < Date.now()) {
        return sendJson(res, 400, { error: 'OTP expired or not found. Please request a new code.' });
      }

      const incomingHash = crypto.createHash('sha256').update(otp).digest('hex');
      if (incomingHash !== record.otpHash) {
        return sendJson(res, 400, { error: 'Incorrect OTP code. Please try again.' });
      }

      delete db.otps[email];
      const existing = db.users[email] || {
        email,
        name: customName || record.name || email.split('@')[0],
        authProvider: 'otp',
        theme: 'calm-light',
        accent: 'blue',
        savedPlaylists: [],
        hasUsedOneRupeeTrial: false,
        plan: 'free',
        proExpiresAt: null,
        dailyUsage: { date: todayKey(), count: 0 },
        createdAt: Date.now()
      };
      if (customName) existing.name = customName;
      db.users[email] = existing;

      const cookie = createSessionCookie(req, db, email);
      writeDb(db);
      return sendJson(res, 200, { user: sanitizeUser(existing) }, { 'Set-Cookie': cookie });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (pathname === '/api/auth/google' && req.method === 'POST') {
    try {
      const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
      if (!googleClientId) {
        return sendJson(res, 501, { error: 'GOOGLE_CLIENT_ID is not configured in .env yet.' });
      }
      const body = await readJsonBody(req, 32 * 1024);
      const credential = (body.credential || '').trim();
      if (!credential) {
        return sendJson(res, 400, { error: 'Missing Google credential token.' });
      }

      const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      const info = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok || info.aud !== googleClientId || info.email_verified !== 'true') {
        return sendJson(res, 401, { error: 'Google token verification failed.' });
      }

      const email = info.email.toLowerCase();
      const db = readDb();
      const existing = db.users[email] || {
        email,
        name: info.name || email.split('@')[0],
        authProvider: 'google',
        theme: 'calm-light',
        accent: 'blue',
        savedPlaylists: [],
        hasUsedOneRupeeTrial: false,
        plan: 'free',
        proExpiresAt: null,
        dailyUsage: { date: todayKey(), count: 0 },
        createdAt: Date.now()
      };
      existing.authProvider = 'google';
      if (info.name) existing.name = info.name;
      db.users[email] = existing;

      const cookie = createSessionCookie(req, db, email);
      writeDb(db);
      return sendJson(res, 200, { user: sanitizeUser(existing) }, { 'Set-Cookie': cookie });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const db = readDb();
    const { sid } = getSessionUser(req, db);
    if (sid) {
      delete db.sessions[sid];
      writeDb(db);
    }
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': 'studyflow_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
    });
  }

  if (pathname === '/api/profile' && req.method === 'POST') {
    try {
      const db = readDb();
      const { user } = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });

      const body = await readJsonBody(req, 64 * 1024);
      if (typeof body.name === 'string' && body.name.trim()) {
        user.name = body.name.trim().slice(0, 60);
      }
      if (typeof body.theme === 'string') {
        if (body.theme !== 'calm-light' && !hasActivePro(user)) {
          return sendJson(res, 402, { error: 'Pro subscription required for custom themes. Try the ₹1 7-day offer!' });
        }
        user.theme = body.theme;
      }
      if (typeof body.accent === 'string') {
        if (body.accent !== 'blue' && !hasActivePro(user)) {
          return sendJson(res, 402, { error: 'Pro subscription required for custom accents.' });
        }
        user.accent = body.accent;
      }
      if (Array.isArray(body.savedPlaylists)) {
        user.savedPlaylists = body.savedPlaylists.slice(0, 12);
      }
      db.users[user.email] = user;
      writeDb(db);
      return sendJson(res, 200, { user: sanitizeUser(user) });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (pathname === '/api/plans/create-order' && req.method === 'POST') {
    try {
      const db = readDb();
      const { user } = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'Please sign in with OTP or Gmail first.' });

      const body = await readJsonBody(req, 16 * 1024);
      const planType = body.planType;
      if (planType !== 'trial_1rs' && planType !== 'pro_50rs') {
        return sendJson(res, 400, { error: 'Invalid subscription plan.' });
      }

      if (planType === 'trial_1rs' && user.hasUsedOneRupeeTrial) {
        return sendJson(res, 409, {
          error: 'The ₹1 7-day offer is strictly one-time per account and was already claimed. Please choose the ₹50/month Pro plan.'
        });
      }

      const amountPaise = planType === 'trial_1rs' ? 100 : 5000;

      if (isRazorpayConfigured()) {
        const authHeader = 'Basic ' + Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: 'INR',
            receipt: `sf_${Date.now()}`,
            notes: { email: user.email, planType }
          })
        });
        const order = await rzpRes.json().catch(() => ({}));
        if (!rzpRes.ok || !order.id) {
          return sendJson(res, 502, { error: order?.error?.description || 'Failed to create Razorpay order.' });
        }
        db.orders[order.id] = { email: user.email, planType, amountPaise, mode: 'razorpay', createdAt: Date.now() };
        writeDb(db);
        return sendJson(res, 200, {
          mode: 'razorpay',
          keyId: process.env.RAZORPAY_KEY_ID,
          orderId: order.id,
          amount: amountPaise,
          currency: 'INR',
          planType
        });
      }

      const testOrderId = 'test_ord_' + crypto.randomBytes(8).toString('hex');
      db.orders[testOrderId] = { email: user.email, planType, amountPaise, mode: 'test', createdAt: Date.now() };
      writeDb(db);
      return sendJson(res, 200, {
        mode: 'test',
        orderId: testOrderId,
        amount: amountPaise,
        currency: 'INR',
        planType
      });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  if (pathname === '/api/plans/verify-payment' && req.method === 'POST') {
    try {
      const db = readDb();
      const { user } = getSessionUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });

      const body = await readJsonBody(req, 16 * 1024);
      const orderId = body.orderId || body.razorpay_order_id;
      const pending = orderId ? db.orders[orderId] : null;
      if (!pending || pending.email !== user.email) {
        return sendJson(res, 400, { error: 'Order not found for your account.' });
      }

      if (pending.mode === 'razorpay') {
        const paymentId = body.razorpay_payment_id || '';
        const signature = body.razorpay_signature || '';
        const expected = crypto
          .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
          .update(`${orderId}|${paymentId}`)
          .digest('hex');

        const sigBuf = Buffer.from(signature);
        const expBuf = Buffer.from(expected);
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
          return sendJson(res, 400, { error: 'Payment signature verification failed.' });
        }
      } else if (isRazorpayConfigured()) {
        return sendJson(res, 403, { error: 'Test orders are disabled when live Razorpay keys are active.' });
      }

      if (pending.planType === 'trial_1rs' && user.hasUsedOneRupeeTrial) {
        return sendJson(res, 409, { error: '₹1 7-day offer was already claimed for this account.' });
      }

      const now = Date.now();
      const baseTime = hasActivePro(user) ? user.proExpiresAt : now;
      if (pending.planType === 'trial_1rs') {
        user.hasUsedOneRupeeTrial = true;
        user.plan = 'trial_1rs';
        user.proExpiresAt = baseTime + TRIAL_DURATION_MS;
      } else {
        user.plan = 'pro_50rs';
        user.proExpiresAt = baseTime + MONTH_DURATION_MS;
      }

      delete db.orders[orderId];
      db.users[user.email] = user;
      writeDb(db);
      return sendJson(res, 200, { user: sanitizeUser(user) });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  if (pathname === '/api/solve' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const userSuppliedKey = (req.headers['x-user-gemini-key'] || '').toString().trim();
      const serverKey = (process.env.GEMINI_API_KEY || '').trim();
      const activeKey = userSuppliedKey || serverKey;

      const db = readDb();
      const { user } = getSessionUser(req, db);
      const isPro = hasActivePro(user);
      const hasAttachment = Boolean(body.imageAttachment && body.imageAttachment.base64Data);

      if (!userSuppliedKey) {
        if (!activeKey) {
          return sendJson(res, 501, { error: 'Server GEMINI_API_KEY is not configured in .env.' });
        }
        if (hasAttachment && !isPro) {
          return sendJson(res, 402, {
            error: 'PDF & Photo solving is a Pro feature. Claim your ₹1 one-time 7-day offer or ₹50/month plan to unlock it!'
          });
        }

        const today = todayKey();
        if (user) {
          if (!isPro) {
            const used = user.dailyUsage && user.dailyUsage.date === today ? user.dailyUsage.count : 0;
            if (used >= FREE_DAILY_LIMIT) {
              return sendJson(res, 402, {
                error: `Free daily limit (${FREE_DAILY_LIMIT} AI questions/day) reached. Upgrade for ₹1 (7-day one-time offer) or ₹50/month for unlimited doubts!`
              });
            }
            user.dailyUsage = { date: today, count: used + 1 };
            db.users[user.email] = user;
            writeDb(db);
          }
        } else {
          const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon').toString().split(',')[0].trim();
          const anon = db.anonDaily[ip] && db.anonDaily[ip].date === today ? db.anonDaily[ip].count : 0;
          if (anon >= FREE_DAILY_LIMIT) {
            return sendJson(res, 402, {
              error: `Free limit (${FREE_DAILY_LIMIT} AI questions/day) reached. Sign in with OTP/Gmail and claim the ₹1 7-day offer for unlimited doubts!`
            });
          }
          db.anonDaily[ip] = { date: today, count: anon + 1 };
          writeDb(db);
        }
      }

      const result = await callGeminiWithFallback({
        apiKey: activeKey,
        prompt: (body.prompt || '').trim(),
        systemInstruction: (body.systemInstruction || '').trim(),
        imageAttachment: body.imageAttachment,
        model: body.model
      });
      return sendJson(res, 200, { ...result, user: sanitizeUser(user) });
    } catch (err) {
      return sendJson(res, err.status || 502, { error: err.message });
    }
  }

  // ---------- Static Frontend Serving ----------
  let relPath = pathname === '/' ? '/index.html' : pathname;
  const fullPath = path.resolve(PUBLIC_DIR, '.' + relPath);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not Found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`StudyFlow Pro running at http://0.0.0.0:${PORT}/`);
});
