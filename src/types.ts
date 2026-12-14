export type Gender = 'wanita' | 'pria';

export type SwipeAction = 'like' | 'pass' | 'super';

export type AppTab = 'discover' | 'likes' | 'chats' | 'profile';

export type MatchDirection = 'they_liked_back' | 'you_liked_back';

export type ReportReason =
  | 'foto_palsu'
  | 'spam'
  | 'di_bawah_umur'
  | 'pelecehan'
  | 'lainnya';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface Profile {
  id: string;
  username?: string;
  name: string;
  age: number;
  gender: Gender;
  city: string;
  bio: string;
  photoUrl: string;
  photos: string[];
  distanceKm?: number;
  hasLocation?: boolean;
  isOnline?: boolean;
  lastActiveLabel?: string;
}

export type ChatMessageType = 'text' | 'image' | 'audio';

export type CallType = 'audio' | 'video';

export interface ChatMessage {
  id: string;
  sender: 'me' | 'them';
  type?: ChatMessageType;
  text: string;
  mediaUrl?: string;
  durationSec?: number;
  timestamp: string;
}

export interface MatchRecord {
  matchId: string;
  profile: Profile;
  matchedAt: string;
  superLiked: boolean;
  matchDirection: MatchDirection;
  unreadCount: number;
  messages: ChatMessage[];
}

export interface Preferences {
  showGender: 'semua' | Gender;
  minAge: number;
  maxAge: number;
  maxDistanceKm: number | null;
}

export interface UserStats {
  likedCount: number;
  matchesCount: number;
  messagesSent: number;
}

export interface MessageRequest {
  profile: Profile;
  message: string;
  createdAt: string;
}

export interface BlockedUser {
  id: string;
  name: string;
  photoUrl: string;
  blockedAt: string;
}

export interface ServerStateResponse {
  authenticated: boolean;
  sessionToken?: string;
  user: Profile | null;
  preferences?: Preferences;
  discover?: Profile[];
  incomingLikes?: Profile[];
  messageRequests?: MessageRequest[];
  outgoingLikes?: Profile[];
  matches?: MatchRecord[];
  blockedUsers?: BlockedUser[];
  canRewind?: boolean;
  canResetPasses?: boolean;
  stats?: UserStats;
}
