import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');

function getDataDir() {
  return process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT_DIR, 'data');
}

function getDbPath() {
  return path.join(getDataDir(), 'db.json');
}

export function loadEnvFile() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function emptyDb() {
  return { users: {}, sessions: {}, otps: {}, orders: {}, anonDaily: {} };
}

export function readDb() {
  try {
    const dataDir = getDataDir();
    const dbPath = getDbPath();
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(dbPath)) return emptyDb();
    const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    return { ...emptyDb(), ...parsed };
  } catch {
    return emptyDb();
  }
}

export function writeDb(db) {
  const dataDir = getDataDir();
  const dbPath = getDbPath();
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const tmpPath = dbPath + '.tmp.' + crypto.randomBytes(4).toString('hex');
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, dbPath);
}

export function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function hasActivePro(user) {
  return Boolean(user && typeof user.proExpiresAt === 'number' && user.proExpiresAt > Date.now());
}

export function sanitizeUser(user) {
  if (!user) return null;
  const isPro = hasActivePro(user);
  const today = todayKey();
  const dailyCount = user.dailyUsage && user.dailyUsage.date === today ? user.dailyUsage.count : 0;
  return {
    email: user.email,
    name: user.name,
    authProvider: user.authProvider || 'otp',
    theme: user.theme || 'calm-light',
    accent: user.accent || 'blue',
    savedPlaylists: Array.isArray(user.savedPlaylists) ? user.savedPlaylists : [],
    hasUsedOneRupeeTrial: Boolean(user.hasUsedOneRupeeTrial),
    isPro,
    plan: isPro ? (user.plan || 'pro_50rs') : 'free',
    proExpiresAt: isPro ? user.proExpiresAt : null,
    dailyFreeUsed: dailyCount,
    dailyFreeLimit: 3
  };
}
