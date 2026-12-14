import {
  ChatMessageType,
  Gender,
  GeoPoint,
  Preferences,
  Profile,
  ReportReason,
  ServerStateResponse,
  SwipeAction,
} from '../types';

let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null) {
  memorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'LeoMatch',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (memorySessionToken) {
    headers['Authorization'] = `Bearer ${memorySessionToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Terjadi kesalahan pada server.');
  }
  return data;
}

export function fetchAppState(): Promise<ServerStateResponse> {
  return apiFetch<ServerStateResponse>('/api/state');
}

export async function registerUser(payload: {
  username: string;
  pin: string;
  name: string;
  age: number;
  gender: Gender;
  showGender: 'semua' | Gender;
  city: string;
  bio: string;
  photos: string[];
  location?: GeoPoint;
}): Promise<ServerStateResponse> {
  const res = await apiFetch<ServerStateResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.sessionToken) {
    memorySessionToken = res.sessionToken;
  }
  return res;
}

export async function loginUser(payload: {
  username: string;
  pin: string;
}): Promise<ServerStateResponse> {
  const res = await apiFetch<ServerStateResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.sessionToken) {
    memorySessionToken = res.sessionToken;
  }
  return res;
}

export async function logoutUser(): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST' });
  memorySessionToken = null;
}

export function updateProfileOrPrefs(payload: {
  name?: string;
  age?: number;
  gender?: Gender;
  city?: string;
  bio?: string;
  photos?: string[];
  location?: GeoPoint | null;
  preferences?: Preferences;
}): Promise<ServerStateResponse> {
  return apiFetch<ServerStateResponse>('/api/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteAccount(): Promise<void> {
  await apiFetch('/api/me', { method: 'DELETE' });
  memorySessionToken = null;
}

export function sendSwipe(
  targetId: string,
  action: SwipeAction,
  openingMessage?: string
): Promise<
  ServerStateResponse & {
    isMatch: boolean;
    matchedProfile: Profile | null;
    matchId: string | null;
    matchDirection: 'they_liked_back' | 'you_liked_back' | null;
  }
> {
  return apiFetch('/api/swipe', {
    method: 'POST',
    body: JSON.stringify({ targetId, action, openingMessage }),
  });
}

export function cancelOutgoingLike(
  targetId: string
): Promise<ServerStateResponse> {
  return apiFetch(`/api/swipes/${encodeURIComponent(targetId)}`, {
    method: 'DELETE',
  });
}

export function rewindLastSwipe(): Promise<ServerStateResponse> {
  return apiFetch('/api/swipe/rewind', { method: 'POST' });
}

export function resetPassedSwipes(): Promise<ServerStateResponse> {
  return apiFetch('/api/swipes/reset', { method: 'POST' });
}

export function sendChatMessage(
  matchId: string,
  payload:
    | string
    | {
        type: ChatMessageType;
        text?: string;
        mediaUrl?: string;
        durationSec?: number;
      }
): Promise<ServerStateResponse> {
  const body =
    typeof payload === 'string'
      ? { type: 'text', text: payload }
      : payload;
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}/messages`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function markMatchRead(matchId: string): Promise<ServerStateResponse> {
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}/read`, {
    method: 'POST',
  });
}

export function unmatchUser(matchId: string): Promise<ServerStateResponse> {
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}`, {
    method: 'DELETE',
  });
}

export function blockUser(targetId: string): Promise<ServerStateResponse> {
  return apiFetch(`/api/users/${encodeURIComponent(targetId)}/block`, {
    method: 'POST',
  });
}

export function unblockUser(targetId: string): Promise<ServerStateResponse> {
  return apiFetch(`/api/users/${encodeURIComponent(targetId)}/block`, {
    method: 'DELETE',
  });
}

export function reportUser(
  targetId: string,
  reason: ReportReason,
  details?: string,
  alsoBlock = true
): Promise<ServerStateResponse & { reportId: string }> {
  return apiFetch(`/api/users/${encodeURIComponent(targetId)}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason, details, alsoBlock }),
  });
}

export function submitSupportTicket(
  topic: string,
  message: string
): Promise<{ ok: boolean; ticketId: string }> {
  return apiFetch('/api/support', {
    method: 'POST',
    body: JSON.stringify({ topic, message }),
  });
}
