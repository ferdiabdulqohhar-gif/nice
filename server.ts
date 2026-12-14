import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

type Gender = 'pria' | 'wanita';
type SwipeAction = 'like' | 'super' | 'pass';
type ReportReason =
  | 'foto_palsu'
  | 'spam'
  | 'di_bawah_umur'
  | 'pelecehan'
  | 'lainnya';

interface GeoPoint {
  lat: number;
  lng: number;
}

interface StoredUser {
  id: string;
  username?: string;
  pinHash?: string;
  name: string;
  age: number;
  gender: Gender;
  city: string;
  bio: string;
  photoUrl: string;
  photos?: string[];
  location?: GeoPoint;
  preferences: {
    showGender: 'semua' | Gender;
    minAge: number;
    maxAge: number;
    maxDistanceKm?: number | null;
  };
  lastActiveAt?: string;
  createdAt: string;
}

interface StoredSession {
  userId: string;
  createdAt: number;
}

interface StoredSwipe {
  fromId: string;
  toId: string;
  action: SwipeAction;
  openingMessage?: string;
  createdAt: string;
}

interface StoredMatch {
  id: string;
  userIds: [string, string];
  initiatorId?: string;
  superLiked: boolean;
  matchedAt: string;
}

interface StoredMessage {
  id: string;
  matchId: string;
  senderId: string;
  type?: 'text' | 'image' | 'audio';
  text: string;
  mediaUrl?: string;
  durationSec?: number;
  timestamp: string;
  createdAtMs?: number;
}

interface StoredBlock {
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

interface StoredReport {
  id: string;
  reporterId: string;
  targetId: string;
  reason: ReportReason;
  details?: string;
  createdAt: string;
}

interface StoredSupportTicket {
  id: string;
  userId: string;
  topic: string;
  message: string;
  createdAt: string;
}

interface DatabaseSchema {
  users: Record<string, StoredUser>;
  sessions: Record<string, StoredSession>;
  swipes: StoredSwipe[];
  matches: StoredMatch[];
  messages: StoredMessage[];
  matchReadAt: Record<string, number>;
  blocks: StoredBlock[];
  reports: StoredReport[];
  supportTickets: StoredSupportTicket[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.resolve(DATA_DIR, 'leomatch-db.json');

if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid database file path.');
}

const PHOTO_DATA_URL_REGEX =
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const AUDIO_DATA_URL_REGEX =
  /^data:audio\/(webm|ogg|mp4|mpeg|aac|wav)(?:;codecs=[^;]+)?;base64,[A-Za-z0-9+/=]+$/i;
const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
const VALID_REPORT_REASONS = new Set<ReportReason>([
  'foto_palsu',
  'spam',
  'di_bawah_umur',
  'pelecehan',
  'lainnya',
]);

function createEmptyDb(): DatabaseSchema {
  return {
    users: {},
    sessions: {},
    swipes: [],
    matches: [],
    messages: [],
    matchReadAt: {},
    blocks: [],
    reports: [],
    supportTickets: [],
  };
}

function loadDb(): DatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const initial = createEmptyDb();
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
      sessions:
        parsed.sessions && typeof parsed.sessions === 'object'
          ? parsed.sessions
          : {},
      swipes: Array.isArray(parsed.swipes) ? parsed.swipes : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      matchReadAt:
        parsed.matchReadAt && typeof parsed.matchReadAt === 'object'
          ? parsed.matchReadAt
          : {},
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      supportTickets: Array.isArray(parsed.supportTickets)
        ? parsed.supportTickets
        : [],
    };
  } catch {
    return createEmptyDb();
  }
}

let db: DatabaseSchema = loadDb();
let writeQueue: Promise<void> = Promise.resolve();

function persistDb(): Promise<void> {
  const snapshot = JSON.stringify(db, null, 2);
  writeQueue = writeQueue.then(async () => {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = path.resolve(DATA_DIR, `leomatch-db.${Date.now()}.tmp`);
    if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid temp path.');
    }
    await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
    await fs.promises.rename(tmpPath, DB_FILE);
  });
  return writeQueue;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(pin, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!USERNAME_REGEX.test(cleaned)) return null;
  return cleaned;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

function getRequestToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length >= 16) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.lm_session && cookies.lm_session.length >= 16) {
    return cookies.lm_session;
  }
  return null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  const parts = [
    `lm_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 30}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';
  const parts = ['lm_session=', 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function validatePhotoUrl(photoUrl: unknown): string | null {
  if (typeof photoUrl !== 'string') return null;
  const trimmed = photoUrl.trim();
  if (trimmed.length > 950_000) return null;
  if (!PHOTO_DATA_URL_REGEX.test(trimmed)) return null;
  return trimmed;
}

function validateAudioUrl(audioUrl: unknown): string | null {
  if (typeof audioUrl !== 'string') return null;
  const trimmed = audioUrl.trim();
  if (trimmed.length > 1_800_000) return null;
  if (!AUDIO_DATA_URL_REGEX.test(trimmed)) return null;
  return trimmed;
}

function validatePhotos(photos: unknown): string[] | null {
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > 3) {
    return null;
  }
  const valid: string[] = [];
  for (const item of photos) {
    const ok = validatePhotoUrl(item);
    if (!ok) return null;
    valid.push(ok);
  }
  return valid;
}

function validateLocation(raw: unknown): GeoPoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { lat?: unknown; lng?: unknown };
  const lat = Number(obj.lat);
  const lng = Number(obj.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function calcDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  const km = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.max(1, Math.round(km));
}

function getUserPhotos(user: StoredUser): string[] {
  if (Array.isArray(user.photos) && user.photos.length > 0) {
    return user.photos.slice(0, 3);
  }
  return user.photoUrl ? [user.photoUrl] : [];
}

const onlineSockets = new Map<string, Set<WebSocket>>();

function sendWsToUser(userId: string, payload: unknown): void {
  const sockets = onlineSockets.get(userId);
  if (!sockets || sockets.size === 0) return;
  const text = JSON.stringify(payload);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(text);
    }
  }
}

function getPresenceInfo(target: StoredUser): {
  isOnline: boolean;
  lastActiveLabel: string;
} {
  const sockets = onlineSockets.get(target.id);
  if (sockets && sockets.size > 0) {
    return { isOnline: true, lastActiveLabel: 'Online' };
  }
  const iso = target.lastActiveAt || target.createdAt;
  const diffMs = Math.max(0, Date.now() - Date.parse(iso));
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 2) {
    return { isOnline: false, lastActiveLabel: 'Aktif baru saja' };
  }
  if (mins < 60) {
    return { isOnline: false, lastActiveLabel: `Aktif ${mins} mnt lalu` };
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return { isOnline: false, lastActiveLabel: `Aktif ${hours} jam lalu` };
  }
  const days = Math.floor(hours / 24);
  return { isOnline: false, lastActiveLabel: `Aktif ${days} hr lalu` };
}

function notifyMatchPartnersPresence(userId: string): void {
  const target = db.users[userId];
  if (!target) return;
  const presence = getPresenceInfo(target);
  for (const m of db.matches) {
    if (m.userIds[0] === userId || m.userIds[1] === userId) {
      const partnerId = m.userIds[0] === userId ? m.userIds[1] : m.userIds[0];
      sendWsToUser(partnerId, {
        type: 'presence:update',
        userId,
        ...presence,
      });
    }
  }
}

function isBlockedBetween(a: string, b: string): boolean {
  return db.blocks.some(
    (blk) =>
      (blk.blockerId === a && blk.blockedId === b) ||
      (blk.blockerId === b && blk.blockedId === a)
  );
}

function toPublicProfile(user: StoredUser, viewer?: StoredUser) {
  const photos = getUserPhotos(user);
  const presence = getPresenceInfo(user);
  const distanceKm =
    viewer && viewer.id !== user.id && viewer.location && user.location
      ? calcDistanceKm(viewer.location, user.location)
      : undefined;

  return {
    id: user.id,
    username: viewer && viewer.id === user.id ? user.username : undefined,
    name: user.name,
    age: user.age,
    gender: user.gender,
    city: user.city,
    bio: user.bio,
    photoUrl: photos[0] ?? user.photoUrl,
    photos,
    distanceKm,
    hasLocation:
      viewer && viewer.id === user.id ? Boolean(user.location) : undefined,
    isOnline: presence.isOnline,
    lastActiveLabel: presence.lastActiveLabel,
  };
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildUserState(user: StoredUser) {
  const mySwipesMap = new Map<string, SwipeAction>();
  for (const swipe of db.swipes) {
    if (swipe.fromId === user.id) {
      mySwipesMap.set(swipe.toId, swipe.action);
    }
  }

  const myMatches = db.matches
    .filter((m) => {
      if (m.userIds[0] !== user.id && m.userIds[1] !== user.id) return false;
      const partnerId = m.userIds[0] === user.id ? m.userIds[1] : m.userIds[0];
      return !isBlockedBetween(user.id, partnerId);
    })
    .sort((a, b) => (a.matchedAt < b.matchedAt ? 1 : -1));

  const matchedPartnerIds = new Set<string>();
  const matchesPayload = myMatches
    .map((m) => {
      const partnerId = m.userIds[0] === user.id ? m.userIds[1] : m.userIds[0];
      const partner = db.users[partnerId];
      if (!partner) return null;
      matchedPartnerIds.add(partnerId);
      const readAt = db.matchReadAt[`${m.id}:${user.id}`] ?? 0;
      const matchMsgs = db.messages.filter((msg) => msg.matchId === m.id);
      const unreadCount = matchMsgs.filter(
        (msg) =>
          msg.senderId !== user.id && (msg.createdAtMs ?? 0) > readAt
      ).length;

      const msgs = matchMsgs.map((msg) => ({
        id: msg.id,
        sender: msg.senderId === user.id ? ('me' as const) : ('them' as const),
        type: msg.type ?? ('text' as const),
        text: msg.text,
        mediaUrl: msg.mediaUrl,
        durationSec: msg.durationSec,
        timestamp: msg.timestamp,
      }));
      const matchDirection =
        m.initiatorId === user.id
          ? ('they_liked_back' as const)
          : ('you_liked_back' as const);
      return {
        matchId: m.id,
        profile: toPublicProfile(partner, user),
        matchedAt: new Date(m.matchedAt).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
        }),
        superLiked: m.superLiked,
        matchDirection,
        unreadCount,
        messages: msgs,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const maxDist = user.preferences.maxDistanceKm ?? null;
  const discover = Object.values(db.users)
    .filter((other) => {
      if (other.id === user.id) return false;
      if (isBlockedBetween(user.id, other.id)) return false;
      if (mySwipesMap.has(other.id)) return false;
      if (matchedPartnerIds.has(other.id)) return false;
      if (
        user.preferences.showGender !== 'semua' &&
        other.gender !== user.preferences.showGender
      ) {
        return false;
      }
      if (
        other.preferences.showGender !== 'semua' &&
        user.gender !== other.preferences.showGender
      ) {
        return false;
      }
      if (
        other.age < user.preferences.minAge ||
        other.age > user.preferences.maxAge
      ) {
        return false;
      }
      if (maxDist !== null && user.location && other.location) {
        if (calcDistanceKm(user.location, other.location) > maxDist) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      if (user.location) {
        const distA = a.location
          ? calcDistanceKm(user.location, a.location)
          : Number.POSITIVE_INFINITY;
        const distB = b.location
          ? calcDistanceKm(user.location, b.location)
          : Number.POSITIVE_INFINITY;
        if (distA !== distB) return distA - distB;
      }
      const activeA = a.lastActiveAt || a.createdAt;
      const activeB = b.lastActiveAt || b.createdAt;
      return activeA < activeB ? 1 : -1;
    })
    .map((other) => toPublicProfile(other, user));

  const incomingLikes = db.swipes
    .filter(
      (s) =>
        s.toId === user.id &&
        (s.action === 'like' || s.action === 'super') &&
        !s.openingMessage &&
        !mySwipesMap.has(s.fromId) &&
        !matchedPartnerIds.has(s.fromId) &&
        !isBlockedBetween(user.id, s.fromId)
    )
    .map((s) => db.users[s.fromId])
    .filter((u): u is StoredUser => Boolean(u))
    .map((u) => toPublicProfile(u, user));

  const messageRequests = db.swipes
    .filter(
      (s) =>
        s.toId === user.id &&
        (s.action === 'like' || s.action === 'super') &&
        Boolean(s.openingMessage) &&
        !mySwipesMap.has(s.fromId) &&
        !matchedPartnerIds.has(s.fromId) &&
        !isBlockedBetween(user.id, s.fromId)
    )
    .map((s) => {
      const sender = db.users[s.fromId];
      if (!sender || !s.openingMessage) return null;
      return {
        profile: toPublicProfile(sender, user),
        message: s.openingMessage,
        createdAt: new Date(s.createdAt).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .reverse();

  const outgoingLikes = db.swipes
    .filter(
      (s) =>
        s.fromId === user.id &&
        (s.action === 'like' || s.action === 'super') &&
        !matchedPartnerIds.has(s.toId) &&
        !isBlockedBetween(user.id, s.toId)
    )
    .map((s) => db.users[s.toId])
    .filter((u): u is StoredUser => Boolean(u))
    .map((u) => toPublicProfile(u, user));

  const blockedUsers = db.blocks
    .filter((b) => b.blockerId === user.id)
    .map((b) => {
      const target = db.users[b.blockedId];
      if (!target) return null;
      const photos = getUserPhotos(target);
      return {
        id: target.id,
        name: target.name,
        photoUrl: photos[0] ?? target.photoUrl,
        blockedAt: new Date(b.createdAt).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
        }),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const myPassCount = Array.from(mySwipesMap.values()).filter(
    (a) => a === 'pass'
  ).length;
  const likedCount = Array.from(mySwipesMap.values()).filter(
    (a) => a === 'like' || a === 'super'
  ).length;
  const messagesSent = db.messages.filter((m) => m.senderId === user.id).length;

  const lastSwipe = [...db.swipes]
    .reverse()
    .find(
      (s) =>
        s.fromId === user.id &&
        !matchedPartnerIds.has(s.toId) &&
        !isBlockedBetween(user.id, s.toId)
    );

  return {
    user: toPublicProfile(user, user),
    preferences: {
      showGender: user.preferences.showGender,
      minAge: user.preferences.minAge,
      maxAge: user.preferences.maxAge,
      maxDistanceKm: user.preferences.maxDistanceKm ?? null,
    },
    discover,
    incomingLikes,
    messageRequests,
    outgoingLikes,
    matches: matchesPayload,
    blockedUsers,
    canRewind: Boolean(lastSwipe),
    canResetPasses: myPassCount > 0,
    stats: {
      likedCount,
      matchesCount: matchesPayload.length,
      messagesSent,
    },
  };
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
  currentTokenHash?: string;
}

function requireCsrfGuard(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const hasCustomHeader = req.headers['x-requested-with'] === 'LeoMatch';
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;

  let sameOrigin = false;
  if (typeof origin === 'string' && typeof host === 'string') {
    try {
      const originHost = new URL(origin).host;
      sameOrigin = originHost === host;
    } catch {
      sameOrigin = false;
    }
  }

  if (!hasCustomHeader && !sameOrigin) {
    res.status(403).json({ error: 'Permintaan tidak diizinkan.' });
    return;
  }
  next();
}

function attachUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  const token = getRequestToken(req);
  if (token) {
    const tokenHash = hashToken(token);
    const session = db.sessions[tokenHash];
    if (session && db.users[session.userId]) {
      req.currentUser = db.users[session.userId];
      req.currentTokenHash = tokenHash;
      req.currentUser.lastActiveAt = new Date().toISOString();
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    res.status(401).json({ error: 'Silakan daftar atau masuk terlebih dahulu.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));
  app.use('/api', requireCsrfGuard, attachUser);

  app.get('/api/state', (req: AuthedRequest, res: Response) => {
    if (!req.currentUser) {
      res.json({ authenticated: false, user: null });
      return;
    }
    res.json({
      authenticated: true,
      ...buildUserState(req.currentUser),
    });
  });

  app.post('/api/auth/register', async (req: AuthedRequest, res: Response) => {
    const {
      username,
      pin,
      name,
      age,
      gender,
      showGender,
      city,
      bio,
      photos,
      photoUrl,
      location,
    } = req.body ?? {};

    const cleanUsername = normalizeUsername(username);
    if (!cleanUsername) {
      res.status(400).json({
        error:
          'Username harus 3–24 karakter (huruf kecil, angka, atau garis bawah _).',
      });
      return;
    }
    const usernameExists = Object.values(db.users).some(
      (u) => u.username && u.username.toLowerCase() === cleanUsername
    );
    if (usernameExists) {
      res.status(409).json({
        error: 'Username sudah dipakai. Gunakan username lain atau Masuk Akun.',
      });
      return;
    }

    const cleanPin = typeof pin === 'string' ? pin.trim() : '';
    if (cleanPin.length < 4 || cleanPin.length > 20) {
      res.status(400).json({ error: 'PIN keamanan harus 4–20 karakter.' });
      return;
    }

    const validPhotos =
      validatePhotos(photos) ??
      (validatePhotoUrl(photoUrl) ? [validatePhotoUrl(photoUrl)!] : null);
    if (!validPhotos) {
      res
        .status(400)
        .json({ error: 'Unggah minimal 1 foto dan maksimal 3 foto yang valid.' });
      return;
    }

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const numAge = typeof age === 'number' ? Math.round(age) : Number(age);
    const cleanCity = typeof city === 'string' ? city.trim() : '';
    const cleanBio = typeof bio === 'string' ? bio.trim() : '';

    if (cleanName.length < 2 || cleanName.length > 40) {
      res.status(400).json({ error: 'Nama harus antara 2 sampai 40 karakter.' });
      return;
    }
    if (!Number.isFinite(numAge) || numAge < 18 || numAge > 70) {
      res.status(400).json({ error: 'Usia harus antara 18 sampai 70 tahun.' });
      return;
    }
    if (gender !== 'pria' && gender !== 'wanita') {
      res.status(400).json({ error: 'Gender harus Pria atau Wanita.' });
      return;
    }
    if (
      showGender !== 'pria' &&
      showGender !== 'wanita' &&
      showGender !== 'semua'
    ) {
      res
        .status(400)
        .json({ error: 'Preferensi gender harus Pria, Wanita, atau Semua.' });
      return;
    }
    if (cleanCity.length < 2 || cleanCity.length > 50) {
      res.status(400).json({ error: 'Kota harus antara 2 sampai 50 karakter.' });
      return;
    }
    if (cleanBio.length < 4 || cleanBio.length > 300) {
      res.status(400).json({
        error: 'Penjelasan dirimu harus antara 4 sampai 300 karakter.',
      });
      return;
    }

    const validLocation =
      location !== undefined ? validateLocation(location) : null;

    const nowIso = new Date().toISOString();
    const userId = `u_${crypto.randomUUID()}`;
    const newUser: StoredUser = {
      id: userId,
      username: cleanUsername,
      pinHash: hashPin(cleanPin),
      name: cleanName,
      age: numAge,
      gender,
      city: cleanCity,
      bio: cleanBio,
      photoUrl: validPhotos[0],
      photos: validPhotos,
      location: validLocation ?? undefined,
      preferences: {
        showGender,
        minAge: 18,
        maxAge: 45,
        maxDistanceKm: null,
      },
      lastActiveAt: nowIso,
      createdAt: nowIso,
    };

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);

    db.users[userId] = newUser;
    db.sessions[tokenHash] = { userId, createdAt: Date.now() };
    await persistDb();

    setSessionCookie(req, res, rawToken);
    res.status(201).json({
      authenticated: true,
      sessionToken: rawToken,
      ...buildUserState(newUser),
    });
  });

  app.post('/api/auth/login', async (req: AuthedRequest, res: Response) => {
    const { username, pin } = req.body ?? {};
    const cleanUsername = normalizeUsername(username);
    const cleanPin = typeof pin === 'string' ? pin.trim() : '';

    if (!cleanUsername || !cleanPin) {
      res.status(400).json({ error: 'Masukkan username dan PIN kamu.' });
      return;
    }

    const foundUser = Object.values(db.users).find(
      (u) => u.username && u.username.toLowerCase() === cleanUsername
    );
    if (!foundUser || !foundUser.pinHash || !verifyPin(cleanPin, foundUser.pinHash)) {
      res.status(401).json({ error: 'Username atau PIN salah.' });
      return;
    }

    foundUser.lastActiveAt = new Date().toISOString();
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    db.sessions[tokenHash] = { userId: foundUser.id, createdAt: Date.now() };
    await persistDb();

    setSessionCookie(req, res, rawToken);
    res.json({
      authenticated: true,
      sessionToken: rawToken,
      ...buildUserState(foundUser),
    });
  });

  app.post('/api/auth/logout', async (req: AuthedRequest, res: Response) => {
    if (req.currentTokenHash && db.sessions[req.currentTokenHash]) {
      delete db.sessions[req.currentTokenHash];
      await persistDb();
    }
    clearSessionCookie(req, res);
    res.json({ authenticated: false, user: null });
  });

  app.patch(
    '/api/me',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const {
        name,
        age,
        gender,
        city,
        bio,
        photos,
        photoUrl,
        location,
        preferences,
      } = req.body ?? {};

      if (typeof name === 'string') {
        const clean = name.trim();
        if (clean.length < 2 || clean.length > 40) {
          res.status(400).json({ error: 'Nama harus 2–40 karakter.' });
          return;
        }
        me.name = clean;
      }
      if (age !== undefined) {
        const numAge = Math.round(Number(age));
        if (!Number.isFinite(numAge) || numAge < 18 || numAge > 70) {
          res.status(400).json({ error: 'Usia harus 18–70 tahun.' });
          return;
        }
        me.age = numAge;
      }
      if (gender === 'pria' || gender === 'wanita') {
        me.gender = gender;
      }
      if (typeof city === 'string') {
        const clean = city.trim();
        if (clean.length < 2 || clean.length > 50) {
          res.status(400).json({ error: 'Kota harus 2–50 karakter.' });
          return;
        }
        me.city = clean;
      }
      if (typeof bio === 'string') {
        const clean = bio.trim();
        if (clean.length < 4 || clean.length > 300) {
          res.status(400).json({ error: 'Bio harus 4–300 karakter.' });
          return;
        }
        me.bio = clean;
      }
      if (photos !== undefined) {
        const validPhotos = validatePhotos(photos);
        if (!validPhotos) {
          res.status(400).json({ error: 'Foto harus berjumlah 1–3 gambar valid.' });
          return;
        }
        me.photos = validPhotos;
        me.photoUrl = validPhotos[0];
      } else if (photoUrl !== undefined) {
        const validPhoto = validatePhotoUrl(photoUrl);
        if (!validPhoto) {
          res.status(400).json({ error: 'Format foto tidak valid.' });
          return;
        }
        const curr = getUserPhotos(me);
        me.photos = [validPhoto, ...curr.slice(1)].slice(0, 3);
        me.photoUrl = validPhoto;
      }

      if (location === null) {
        delete me.location;
      } else if (location !== undefined) {
        const validLoc = validateLocation(location);
        if (!validLoc) {
          res.status(400).json({ error: 'Koordinat lokasi GPS tidak valid.' });
          return;
        }
        me.location = validLoc;
      }

      if (preferences && typeof preferences === 'object') {
        const p = preferences as {
          showGender?: unknown;
          minAge?: unknown;
          maxAge?: unknown;
          maxDistanceKm?: unknown;
        };
        if (
          p.showGender === 'semua' ||
          p.showGender === 'pria' ||
          p.showGender === 'wanita'
        ) {
          me.preferences.showGender = p.showGender;
        }
        if (p.minAge !== undefined && p.maxAge !== undefined) {
          const minA = Math.max(18, Math.min(70, Math.round(Number(p.minAge))));
          const maxA = Math.max(minA, Math.min(70, Math.round(Number(p.maxAge))));
          if (Number.isFinite(minA) && Number.isFinite(maxA)) {
            me.preferences.minAge = minA;
            me.preferences.maxAge = maxA;
          }
        }
        if (p.maxDistanceKm === null) {
          me.preferences.maxDistanceKm = null;
        } else if (p.maxDistanceKm !== undefined) {
          const dist = Math.max(5, Math.min(200, Math.round(Number(p.maxDistanceKm))));
          if (Number.isFinite(dist)) {
            me.preferences.maxDistanceKm = dist;
          }
        }
      }

      me.lastActiveAt = new Date().toISOString();
      await persistDb();
      res.json({ authenticated: true, ...buildUserState(me) });
    }
  );

  app.delete(
    '/api/me',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const removedMatchIds = new Set(
        db.matches
          .filter((m) => m.userIds[0] === me.id || m.userIds[1] === me.id)
          .map((m) => m.id)
      );

      delete db.users[me.id];
      for (const [hash, sess] of Object.entries(db.sessions)) {
        if (sess.userId === me.id) {
          delete db.sessions[hash];
        }
      }
      db.swipes = db.swipes.filter(
        (s) => s.fromId !== me.id && s.toId !== me.id
      );
      db.matches = db.matches.filter((m) => !removedMatchIds.has(m.id));
      db.messages = db.messages.filter(
        (msg) => !removedMatchIds.has(msg.matchId) && msg.senderId !== me.id
      );
      db.blocks = db.blocks.filter(
        (b) => b.blockerId !== me.id && b.blockedId !== me.id
      );
      db.supportTickets = db.supportTickets.filter((t) => t.userId !== me.id);

      await persistDb();
      clearSessionCookie(req, res);
      res.json({ authenticated: false, user: null });
    }
  );

  app.post(
    '/api/swipe',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const { targetId, action, openingMessage } = req.body ?? {};

      if (typeof targetId !== 'string' || !db.users[targetId]) {
        res.status(404).json({ error: 'Profil tidak ditemukan.' });
        return;
      }
      if (targetId === me.id) {
        res.status(400).json({ error: 'Tidak bisa menyukai profil sendiri.' });
        return;
      }
      if (isBlockedBetween(me.id, targetId)) {
        res.status(403).json({ error: 'Pengguna tidak tersedia.' });
        return;
      }
      if (action !== 'like' && action !== 'super' && action !== 'pass') {
        res.status(400).json({ error: 'Aksi tidak valid.' });
        return;
      }

      let cleanOpeningMessage: string | undefined;
      if (typeof openingMessage === 'string') {
        const trimmed = openingMessage.trim();
        if (trimmed.length > 300) {
          res
            .status(400)
            .json({ error: 'Pesan pembuka maksimal 300 karakter.' });
          return;
        }
        if (trimmed.length > 0 && (action === 'like' || action === 'super')) {
          cleanOpeningMessage = trimmed;
        }
      }

      db.swipes = db.swipes.filter(
        (s) => !(s.fromId === me.id && s.toId === targetId)
      );
      db.swipes.push({
        fromId: me.id,
        toId: targetId,
        action,
        openingMessage: cleanOpeningMessage,
        createdAt: new Date().toISOString(),
      });

      let matchedProfile = null;
      let createdMatchId: string | null = null;
      let matchDirection: 'they_liked_back' | 'you_liked_back' | null = null;

      if (action === 'like' || action === 'super') {
        const reciprocal = db.swipes.find(
          (s) =>
            s.fromId === targetId &&
            s.toId === me.id &&
            (s.action === 'like' || s.action === 'super')
        );

        if (reciprocal) {
          const existingMatch = db.matches.find(
            (m) =>
              (m.userIds[0] === me.id && m.userIds[1] === targetId) ||
              (m.userIds[0] === targetId && m.userIds[1] === me.id)
          );

          if (!existingMatch) {
            const matchId = `m_${crypto.randomUUID()}`;
            db.matches.push({
              id: matchId,
              userIds: [me.id, targetId],
              initiatorId: reciprocal.fromId,
              superLiked: action === 'super' || reciprocal.action === 'super',
              matchedAt: new Date().toISOString(),
            });

            if (reciprocal.openingMessage) {
              db.messages.push({
                id: `msg_${crypto.randomUUID()}`,
                matchId,
                senderId: reciprocal.fromId,
                text: reciprocal.openingMessage,
                timestamp: new Date(reciprocal.createdAt).toLocaleTimeString(
                  'id-ID',
                  {
                    hour: '2-digit',
                    minute: '2-digit',
                  }
                ),
                createdAtMs: Date.parse(reciprocal.createdAt) || Date.now(),
              });
            }

            if (cleanOpeningMessage) {
              db.messages.push({
                id: `msg_${crypto.randomUUID()}`,
                matchId,
                senderId: me.id,
                text: cleanOpeningMessage,
                timestamp: formatNowTime(),
                createdAtMs: Date.now(),
              });
            }

            db.matchReadAt[`${matchId}:${me.id}`] = Date.now();
            createdMatchId = matchId;
            matchedProfile = toPublicProfile(db.users[targetId], me);
            matchDirection = 'you_liked_back';
          } else {
            createdMatchId = existingMatch.id;
          }
        }
      }

      await persistDb();
      sendWsToUser(targetId, { type: 'state:sync' });

      res.json({
        isMatch: Boolean(matchedProfile),
        matchedProfile,
        matchId: createdMatchId,
        matchDirection,
        ...buildUserState(me),
      });
    }
  );

  app.delete(
    '/api/swipes/:targetId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const { targetId } = req.params;
      db.swipes = db.swipes.filter(
        (s) => !(s.fromId === me.id && s.toId === targetId)
      );
      await persistDb();
      sendWsToUser(targetId, { type: 'state:sync' });
      res.json({ authenticated: true, ...buildUserState(me) });
    }
  );

  app.post(
    '/api/swipe/rewind',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const myMatchedPartners = new Set(
        db.matches
          .filter((m) => m.userIds[0] === me.id || m.userIds[1] === me.id)
          .map((m) => (m.userIds[0] === me.id ? m.userIds[1] : m.userIds[0]))
      );

      for (let i = db.swipes.length - 1; i >= 0; i--) {
        const swipe = db.swipes[i];
        if (swipe.fromId === me.id && !myMatchedPartners.has(swipe.toId)) {
          db.swipes.splice(i, 1);
          await persistDb();
          break;
        }
      }

      res.json({ authenticated: true, ...buildUserState(me) });
    }
  );

  app.post(
    '/api/swipes/reset',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      db.swipes = db.swipes.filter(
        (s) => !(s.fromId === me.id && s.action === 'pass')
      );
      await persistDb();
      res.json({ authenticated: true, ...buildUserState(me) });
    }
  );

  app.post(
    '/api/matches/:matchId/messages',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const { matchId } = req.params;
      const { type, text, mediaUrl, durationSec } = req.body ?? {};

      const match = db.matches.find((m) => m.id === matchId);
      if (!match) {
        res.status(404).json({ error: 'Match tidak ditemukan.' });
        return;
      }
      if (match.userIds[0] !== me.id && match.userIds[1] !== me.id) {
        res.status(403).json({ error: 'Akses obrolan ditolak.' });
        return;
      }
      const partnerId =
        match.userIds[0] === me.id ? match.userIds[1] : match.userIds[0];
      if (isBlockedBetween(me.id, partnerId)) {
        res.status(403).json({ error: 'Obrolan tidak tersedia.' });
        return;
      }

      const msgType =
        type === 'image' || type === 'audio' || type === 'text' || type === undefined
          ? type ?? 'text'
          : null;
      if (!msgType) {
        res.status(400).json({ error: 'Tipe pesan tidak valid.' });
        return;
      }

      const cleanText = typeof text === 'string' ? text.trim() : '';
      let validMediaUrl: string | undefined;
      let validDurationSec: number | undefined;

      if (msgType === 'text') {
        if (cleanText.length === 0 || cleanText.length > 1000) {
          res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
          return;
        }
      } else if (msgType === 'image') {
        const validImg = validatePhotoUrl(mediaUrl);
        if (!validImg) {
          res.status(400).json({ error: 'Format file foto tidak valid atau terlalu besar.' });
          return;
        }
        if (cleanText.length > 500) {
          res.status(400).json({ error: 'Keterangan foto maksimal 500 karakter.' });
          return;
        }
        validMediaUrl = validImg;
      } else if (msgType === 'audio') {
        const validAudio = validateAudioUrl(mediaUrl);
        if (!validAudio) {
          res.status(400).json({ error: 'Format pesan suara tidak valid atau terlalu panjang.' });
          return;
        }
        validMediaUrl = validAudio;
        validDurationSec = Math.max(
          1,
          Math.min(180, Math.round(Number(durationSec) || 1))
        );
      }

      const nowMs = Date.now();
      const createdMsg: StoredMessage = {
        id: `msg_${crypto.randomUUID()}`,
        matchId: match.id,
        senderId: me.id,
        type: msgType,
        text: cleanText,
        mediaUrl: validMediaUrl,
        durationSec: validDurationSec,
        timestamp: formatNowTime(),
        createdAtMs: nowMs,
      };
      db.messages.push(createdMsg);
      db.matchReadAt[`${match.id}:${me.id}`] = nowMs;

      await persistDb();
      sendWsToUser(partnerId, {
        type: 'chat:message',
        matchId: match.id,
        message: {
          id: createdMsg.id,
          sender: 'them',
          type: createdMsg.type,
          text: createdMsg.text,
          mediaUrl: createdMsg.mediaUrl,
          durationSec: createdMsg.durationSec,
          timestamp: createdMsg.timestamp,
        },
      });
      sendWsToUser(partnerId, { type: 'state:sync' });

      res.status(201).json({ authenticated: true, ...buildUserState(me) });
    }
  );

  app.post(
    '/api/matches/:matchId/read',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const { matchId } = req.params;
      const match = db.matches.find((m) => m.id === matchId);
      if (!match || (match.userIds[0] !== me.id && match.userIds[1] !== me.id)) {
        res.status(404).json({ error: 'Match tidak ditemukan.' });
        return;
      }
      db.matchReadAt[`${match.id}:${me.id}`] = Date.now();
      await persistDb();
      res.json({ authenticated: true, ...buildUserState(me) });
    }
  );

  app.delete(
    '/api/matches/:matchId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const { matchId } = req.params;

      const match = db.matches.find((m) => m.id === matchId);
      if (!match) {
        res.status(404).json({ error: 'Match tidak ditemukan.' });
        return;
      }
      if (match.userIds[0] !== me.id && match.userIds[1] !== me.id) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }
      const partnerId =
        match.userIds[0] === me.id ? match.userIds[1] : match.userIds[0];

      db.matches = db.matches.filter((m) => m.id !== matchId);
      db.messages = db.messages.filter((msg) => msg.matchId !== matchId);
      await persistDb();
      sendWsToUser(partnerId, { type: 'state:sync' });

      res.json({ authenticated: true, ...buildUserState(me) });
    }
  );

  app.post(
    '/api/users/:targetId/block',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const { targetId } = req.params;
      if (targetId === me.id || !db.users[targetId]) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }

      const alreadyBlocked = db.blocks.some(
        (b) => b.blockerId === me.id && b.blockedId === targetId
      );
      if (!alreadyBlocked) {
        db.blocks.push({
          blockerId: me.id,
          blockedId: targetId,
          createdAt: new Date().toISOString(),
        });
      }

      const removedMatchIds = new Set(
        db.matches
          .filter(
            (m) =>
              (m.userIds[0] === me.id && m.userIds[1] === targetId) ||
              (m.userIds[0] === targetId && m.userIds[1] === me.id)
          )
          .map((m) => m.id)
      );
      db.matches = db.matches.filter((m) => !removedMatchIds.has(m.id));
      db.messages = db.messages.filter((msg) => !removedMatchIds.has(msg.matchId));
      db.swipes = db.swipes.filter(
        (s) =>
          !(s.fromId === me.id && s.toId === targetId) &&
          !(s.fromId === targetId && s.toId === me.id)
      );

      await persistDb();
      sendWsToUser(targetId, { type: 'state:sync' });
      res.json({ authenticated: true, ...buildUserState(me) });
    }
  );

  app.delete(
    '/api/users/:targetId/block',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const { targetId } = req.params;
      db.blocks = db.blocks.filter(
        (b) => !(b.blockerId === me.id && b.blockedId === targetId)
      );
      await persistDb();
      res.json({ authenticated: true, ...buildUserState(me) });
    }
  );

  app.post(
    '/api/users/:targetId/report',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const { targetId } = req.params;
      const { reason, details, alsoBlock } = req.body ?? {};

      if (targetId === me.id || !db.users[targetId]) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      if (
        typeof reason !== 'string' ||
        !VALID_REPORT_REASONS.has(reason as ReportReason)
      ) {
        res.status(400).json({ error: 'Alasan laporan tidak valid.' });
        return;
      }
      const cleanDetails =
        typeof details === 'string' ? details.trim().slice(0, 300) : undefined;

      const reportId = `rep_${crypto.randomUUID().slice(0, 8)}`;
      db.reports.push({
        id: reportId,
        reporterId: me.id,
        targetId,
        reason: reason as ReportReason,
        details: cleanDetails || undefined,
        createdAt: new Date().toISOString(),
      });

      if (alsoBlock !== false) {
        const alreadyBlocked = db.blocks.some(
          (b) => b.blockerId === me.id && b.blockedId === targetId
        );
        if (!alreadyBlocked) {
          db.blocks.push({
            blockerId: me.id,
            blockedId: targetId,
            createdAt: new Date().toISOString(),
          });
        }
        const removedMatchIds = new Set(
          db.matches
            .filter(
              (m) =>
                (m.userIds[0] === me.id && m.userIds[1] === targetId) ||
                (m.userIds[0] === targetId && m.userIds[1] === me.id)
            )
            .map((m) => m.id)
        );
        db.matches = db.matches.filter((m) => !removedMatchIds.has(m.id));
        db.messages = db.messages.filter(
          (msg) => !removedMatchIds.has(msg.matchId)
        );
        db.swipes = db.swipes.filter(
          (s) =>
            !(s.fromId === me.id && s.toId === targetId) &&
            !(s.fromId === targetId && s.toId === me.id)
        );
      }

      await persistDb();
      sendWsToUser(targetId, { type: 'state:sync' });
      res.status(201).json({
        ok: true,
        reportId,
        authenticated: true,
        ...buildUserState(me),
      });
    }
  );

  app.post(
    '/api/support',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const me = req.currentUser!;
      const { topic, message } = req.body ?? {};
      const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
      const cleanMessage = typeof message === 'string' ? message.trim() : '';

      if (cleanTopic.length < 3 || cleanTopic.length > 80) {
        res.status(400).json({ error: 'Topik bantuan harus 3–80 karakter.' });
        return;
      }
      if (cleanMessage.length < 8 || cleanMessage.length > 1000) {
        res.status(400).json({ error: 'Pesan bantuan harus 8–1000 karakter.' });
        return;
      }

      const ticketId = `sup_${crypto.randomUUID().slice(0, 8)}`;
      db.supportTickets.push({
        id: ticketId,
        userId: me.id,
        topic: cleanTopic,
        message: cleanMessage,
        createdAt: new Date().toISOString(),
      });

      await persistDb();
      res.status(201).json({ ok: true, ticketId });
    }
  );

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  const registerWsUser = (ws: WebSocket, userId: string) => {
    let set = onlineSockets.get(userId);
    if (!set) {
      set = new Set();
      onlineSockets.set(userId, set);
    }
    set.add(ws);
    const u = db.users[userId];
    if (u) {
      u.lastActiveAt = new Date().toISOString();
    }
    notifyMatchPartnersPresence(userId);
  };

  wss.on('connection', (ws, initialUserId: string | null) => {
    let userId: string | null = initialUserId;
    if (userId) {
      registerWsUser(ws, userId);
    }

    ws.on('message', (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type?: string;
          token?: string;
          matchId?: string;
          isTyping?: boolean;
          callType?: string;
          sdp?: unknown;
          candidate?: unknown;
          reason?: string;
        };

        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const sess = db.sessions[hashToken(msg.token)];
          if (sess && db.users[sess.userId]) {
            userId = sess.userId;
            registerWsUser(ws, userId);
            ws.send(JSON.stringify({ type: 'auth:ok', userId }));
          }
          return;
        }

        if (!userId) return;

        if (msg.type === 'chat:typing' && typeof msg.matchId === 'string') {
          const match = db.matches.find((m) => m.id === msg.matchId);
          if (!match) return;
          if (match.userIds[0] !== userId && match.userIds[1] !== userId) return;
          const partnerId =
            match.userIds[0] === userId ? match.userIds[1] : match.userIds[0];
          sendWsToUser(partnerId, {
            type: 'chat:typing',
            matchId: match.id,
            userId,
            isTyping: Boolean(msg.isTyping),
          });
        } else if (msg.type === 'chat:read' && typeof msg.matchId === 'string') {
          const match = db.matches.find((m) => m.id === msg.matchId);
          if (!match) return;
          if (match.userIds[0] !== userId && match.userIds[1] !== userId) return;
          db.matchReadAt[`${match.id}:${userId}`] = Date.now();
          void persistDb();
        } else if (
          (msg.type === 'call:offer' ||
            msg.type === 'call:answer' ||
            msg.type === 'call:ice' ||
            msg.type === 'call:reject' ||
            msg.type === 'call:end') &&
          typeof msg.matchId === 'string'
        ) {
          const match = db.matches.find((m) => m.id === msg.matchId);
          if (!match) return;
          if (match.userIds[0] !== userId && match.userIds[1] !== userId) return;
          const partnerId =
            match.userIds[0] === userId ? match.userIds[1] : match.userIds[0];
          if (isBlockedBetween(userId, partnerId)) return;

          if (msg.type === 'call:offer') {
            const partnerSockets = onlineSockets.get(partnerId);
            if (!partnerSockets || partnerSockets.size === 0) {
              ws.send(
                JSON.stringify({
                  type: 'call:unavailable',
                  matchId: match.id,
                  reason: 'offline',
                })
              );
              return;
            }
          }

          sendWsToUser(partnerId, {
            type: msg.type,
            matchId: match.id,
            fromUserId: userId,
            callType: msg.callType === 'video' ? 'video' : 'audio',
            sdp: msg.sdp,
            candidate: msg.candidate,
            reason: msg.reason,
          });
        }
      } catch {
        // Ignore malformed WS payloads
      }
    });

    ws.on('close', () => {
      if (!userId) return;
      const set = onlineSockets.get(userId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          onlineSockets.delete(userId);
        }
      }
      const u = db.users[userId];
      if (u) {
        u.lastActiveAt = new Date().toISOString();
      }
      notifyMatchPartnersPresence(userId);
    });
  });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname !== '/ws') return;

      const cookies = parseCookies(req.headers.cookie);
      let initialUserId: string | null = null;
      if (cookies.lm_session && cookies.lm_session.length >= 16) {
        const sess = db.sessions[hashToken(cookies.lm_session)];
        if (sess && db.users[sess.userId]) {
          initialUserId = sess.userId;
        }
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, initialUserId);
      });
    } catch {
      socket.destroy();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`LeoMatch server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LeoMatch server:', err);
  process.exit(1);
});
