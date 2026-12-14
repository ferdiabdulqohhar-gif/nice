import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, X } from 'lucide-react';
import {
  blockUser,
  deleteAccount,
  fetchAppState,
  getMemorySessionToken,
  loginUser,
  logoutUser,
  markMatchRead,
  registerUser,
  reportUser,
  resetPassedSwipes,
  rewindLastSwipe,
  sendChatMessage,
  sendSwipe,
  unblockUser,
  unmatchUser,
  updateProfileOrPrefs,
} from './api/client';
import {
  ActiveCallSession,
  CallModal,
  CallSignalEvent,
} from './components/CallModal';
import { ChatView, OutgoingChatPayload } from './components/ChatView';
import { LikesInbox } from './components/LikesInbox';
import { MatchModal } from './components/MatchModal';
import { OnboardingView } from './components/OnboardingView';
import { PreferencesModal } from './components/PreferencesModal';
import { ProfileView } from './components/ProfileView';
import { ReportBlockModal } from './components/ReportBlockModal';
import { SwipeDeck } from './components/SwipeDeck';
import { TopBar } from './components/TopBar';
import {
  AppTab,
  BlockedUser,
  CallType,
  ChatMessage,
  Gender,
  GeoPoint,
  MatchDirection,
  MatchRecord,
  MessageRequest,
  Preferences,
  Profile,
  ReportReason,
  ServerStateResponse,
  SwipeAction,
  UserStats,
} from './types';

interface ToastNotification {
  id: string;
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

const DEFAULT_PREFS: Preferences = {
  showGender: 'semua',
  minAge: 18,
  maxAge: 45,
  maxDistanceKm: null,
};

const EMPTY_STATS: UserStats = {
  likedCount: 0,
  matchesCount: 0,
  messagesSent: 0,
};

export default function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<Profile | null>(null);
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFS);
  const [discover, setDiscover] = useState<Profile[]>([]);
  const [incomingLikes, setIncomingLikes] = useState<Profile[]>([]);
  const [messageRequests, setMessageRequests] = useState<MessageRequest[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [canRewind, setCanRewind] = useState(false);
  const [canResetPasses, setCanResetPasses] = useState(false);
  const [stats, setStats] = useState<UserStats>(EMPTY_STATS);

  const [activeTab, setActiveTab] = useState<AppTab>('discover');
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [typingByMatchId, setTypingByMatchId] = useState<Record<string, boolean>>({});
  const [celebratingMatch, setCelebratingMatch] = useState<{
    profile: Profile;
    matchId: string;
    matchDirection: MatchDirection | null;
  } | null>(null);
  const [isPrefsOpen, setIsPrefsOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<Profile | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [toast, setToast] = useState<ToastNotification | null>(null);

  const knownLikeIdsRef = useRef<Set<string>>(new Set());
  const knownRequestIdsRef = useRef<Set<string>>(new Set());
  const knownMatchIdsRef = useRef<Set<string>>(new Set());
  const wsRef = useRef<WebSocket | null>(null);
  const typingClearTimersRef = useRef<Record<string, number>>({});
  const callSignalListenersRef = useRef<Set<(signal: CallSignalEvent) => void>>(
    new Set()
  );
  const matchesRef = useRef<MatchRecord[]>(matches);
  const activeCallRef = useRef<ActiveCallSession | null>(activeCall);
  const activeTabRef = useRef<AppTab>(activeTab);
  const activeMatchIdRef = useRef<string | null>(activeMatchId);

  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    activeMatchIdRef.current = activeMatchId;
  }, [activeMatchId]);

  const showToast = useCallback((next: Omit<ToastNotification, 'id'>) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ ...next, id });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4200);
  }, []);

  const clearLocalSessionState = useCallback(() => {
    setCelebratingMatch(null);
    setReportTarget(null);
    setActiveCall(null);
    setToast(null);
    setActiveMatchId(null);
    setTypingByMatchId({});
    setUser(null);
    setDiscover([]);
    setIncomingLikes([]);
    setMessageRequests([]);
    setMatches([]);
    setBlockedUsers([]);
    setStats(EMPTY_STATS);
    knownLikeIdsRef.current = new Set();
    knownRequestIdsRef.current = new Set();
    knownMatchIdsRef.current = new Set();
  }, []);

  const applyServerState = useCallback(
    (data: ServerStateResponse, notifyNewEvents = false) => {
      if (!data.authenticated || !data.user) {
        clearLocalSessionState();
        return;
      }

      const nextLikes = data.incomingLikes ?? [];
      const nextRequests = data.messageRequests ?? [];
      const nextMatches = data.matches ?? [];
      const nextBlocked = data.blockedUsers ?? [];

      if (notifyNewEvents) {
        for (const req of nextRequests) {
          if (!knownRequestIdsRef.current.has(req.profile.id)) {
            showToast({
              title: `${req.profile.name} mengirim permintaan pesan`,
              actionLabel: 'Buka',
              onAction: () => setActiveTab('chats'),
            });
            break;
          }
        }
        for (const liker of nextLikes) {
          if (!knownLikeIdsRef.current.has(liker.id)) {
            showToast({
              title: `${liker.name} menyukai profilmu`,
              actionLabel: 'Lihat',
              onAction: () => setActiveTab('likes'),
            });
            break;
          }
        }
        for (const match of nextMatches) {
          if (!knownMatchIdsRef.current.has(match.matchId)) {
            setCelebratingMatch({
              profile: match.profile,
              matchId: match.matchId,
              matchDirection: match.matchDirection,
            });
            break;
          }
        }
      }

      knownLikeIdsRef.current = new Set(nextLikes.map((p) => p.id));
      knownRequestIdsRef.current = new Set(nextRequests.map((r) => r.profile.id));
      knownMatchIdsRef.current = new Set(nextMatches.map((m) => m.matchId));

      setUser(data.user);
      setPreferences(data.preferences ?? DEFAULT_PREFS);
      setDiscover(data.discover ?? []);
      setIncomingLikes(nextLikes);
      setMessageRequests(nextRequests);
      setMatches(nextMatches);
      setBlockedUsers(nextBlocked);
      setCanRewind(Boolean(data.canRewind));
      setCanResetPasses(Boolean(data.canResetPasses));
      setStats(data.stats ?? EMPTY_STATS);
      setActiveMatchId((curr) => {
        if (curr && nextMatches.some((m) => m.matchId === curr)) return curr;
        return null;
      });
    },
    [clearLocalSessionState, showToast]
  );

  const refreshState = useCallback(
    async (notifyNewEvents = true) => {
      try {
        const data = await fetchAppState();
        applyServerState(data, notifyNewEvents);
      } catch {
        // Keep current UI if transient network error occurs
      }
    },
    [applyServerState]
  );

  useEffect(() => {
    let mounted = true;
    fetchAppState()
      .then((data) => {
        if (mounted) applyServerState(data, false);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [applyServerState]);

  // Mark active match as read when opening or receiving in active chat
  useEffect(() => {
    if (!user || activeTab !== 'chats' || !activeMatchId) return;
    const target = matches.find((m) => m.matchId === activeMatchId);
    if (!target || target.unreadCount === 0) return;

    setMatches((prev) =>
      prev.map((m) =>
        m.matchId === activeMatchId ? { ...m, unreadCount: 0 } : m
      )
    );
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'chat:read', matchId: activeMatchId })
      );
    } else {
      void markMatchRead(activeMatchId).catch(() => {});
    }
  }, [user, activeTab, activeMatchId, matches]);

  // Real-time WebSocket connection for instant messages, typing, presence & sync
  useEffect(() => {
    if (!user?.id) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        const token = getMemorySessionToken();
        if (token) {
          ws.send(JSON.stringify({ type: 'auth', token }));
        }
      });

      ws.addEventListener('message', (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as {
            type?: string;
            matchId?: string;
            userId?: string;
            isTyping?: boolean;
            isOnline?: boolean;
            lastActiveLabel?: string;
            message?: ChatMessage;
          };

          if (
            payload.type === 'chat:message' &&
            payload.matchId &&
            payload.message
          ) {
            const incomingMsg = payload.message;
            const matchId = payload.matchId;
            const isCurrentlyViewing =
              activeTabRef.current === 'chats' &&
              activeMatchIdRef.current === matchId;

            setMatches((prev) =>
              prev.map((m) => {
                if (m.matchId !== matchId) return m;
                if (m.messages.some((x) => x.id === incomingMsg.id)) return m;
                return {
                  ...m,
                  unreadCount: isCurrentlyViewing ? 0 : m.unreadCount + 1,
                  messages: [...m.messages, incomingMsg],
                };
              })
            );

            if (isCurrentlyViewing && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'chat:read', matchId }));
            }
          } else if (payload.type === 'chat:typing' && payload.matchId) {
            const matchId = payload.matchId;
            const typing = Boolean(payload.isTyping);
            setTypingByMatchId((prev) => ({ ...prev, [matchId]: typing }));

            if (typingClearTimersRef.current[matchId]) {
              window.clearTimeout(typingClearTimersRef.current[matchId]);
            }
            if (typing) {
              typingClearTimersRef.current[matchId] = window.setTimeout(() => {
                setTypingByMatchId((prev) => ({ ...prev, [matchId]: false }));
              }, 4000);
            }
          } else if (payload.type === 'presence:update' && payload.userId) {
            setMatches((prev) =>
              prev.map((m) =>
                m.profile.id === payload.userId
                  ? {
                      ...m,
                      profile: {
                        ...m.profile,
                        isOnline: Boolean(payload.isOnline),
                        lastActiveLabel:
                          payload.lastActiveLabel ?? m.profile.lastActiveLabel,
                      },
                    }
                  : m
              )
            );
          } else if (payload.type === 'state:sync') {
            void refreshState(true);
          } else if (
            payload.type === 'call:offer' ||
            payload.type === 'call:answer' ||
            payload.type === 'call:ice' ||
            payload.type === 'call:reject' ||
            payload.type === 'call:end' ||
            payload.type === 'call:unavailable'
          ) {
            const sig = payload as unknown as CallSignalEvent;
            if (sig.type === 'call:offer' && sig.matchId && sig.sdp) {
              if (activeCallRef.current) {
                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(
                    JSON.stringify({
                      type: 'call:reject',
                      matchId: sig.matchId,
                      reason: 'busy',
                    })
                  );
                }
                return;
              }
              const match = matchesRef.current.find(
                (m) => m.matchId === sig.matchId
              );
              if (match) {
                setActiveCall({
                  matchId: match.matchId,
                  partner: match.profile,
                  callType: sig.callType === 'video' ? 'video' : 'audio',
                  direction: 'incoming',
                  incomingOffer: sig.sdp,
                });
              }
              return;
            }
            callSignalListenersRef.current.forEach((cb) => cb(sig));
          }
        } catch {
          // Ignore malformed WS events
        }
      });

      ws.addEventListener('close', () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      });
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      Object.values(typingClearTimersRef.current).forEach((id) =>
        window.clearTimeout(id)
      );
      typingClearTimersRef.current = {};
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [user?.id, refreshState]);

  // Light fallback sync when tab is visible
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshState(true);
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [user, refreshState]);

  const likedBackMatches = useMemo(
    () => matches.filter((m) => m.matchDirection === 'they_liked_back'),
    [matches]
  );

  const handleRegister = async (payload: {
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
  }) => {
    const data = await registerUser(payload);
    applyServerState(data, false);
    setActiveTab('discover');
  };

  const handleLogin = async (payload: { username: string; pin: string }) => {
    const data = await loginUser(payload);
    applyServerState(data, false);
    setActiveTab('discover');
  };

  const handleSwipe = async (
    profile: Profile,
    action: SwipeAction,
    openingMessage?: string,
    openChatOnMatch = false
  ) => {
    setDiscover((prev) => prev.filter((p) => p.id !== profile.id));
    setIncomingLikes((prev) => prev.filter((p) => p.id !== profile.id));
    setMessageRequests((prev) => prev.filter((r) => r.profile.id !== profile.id));

    try {
      const res = await sendSwipe(profile.id, action, openingMessage);
      applyServerState(res, false);
      if (res.isMatch && res.matchedProfile && res.matchId) {
        knownMatchIdsRef.current.add(res.matchId);
        if (openChatOnMatch) {
          setActiveMatchId(res.matchId);
          setActiveTab('chats');
        } else {
          setCelebratingMatch({
            profile: res.matchedProfile,
            matchId: res.matchId,
            matchDirection: res.matchDirection ?? 'you_liked_back',
          });
          setActiveMatchId(res.matchId);
        }
      }
    } catch {
      await refreshState(false);
    }
  };

  const handleRewind = async () => {
    try {
      const res = await rewindLastSwipe();
      applyServerState(res, false);
    } catch {
      await refreshState(false);
    }
  };

  const handleResetDeck = async () => {
    try {
      const res = await resetPassedSwipes();
      applyServerState(res, false);
    } catch {
      await refreshState(false);
    }
  };

  const handleSendMessage = async (
    matchId: string,
    payload: string | OutgoingChatPayload
  ) => {
    try {
      const res = await sendChatMessage(matchId, payload);
      applyServerState(res, false);
    } catch {
      await refreshState(false);
    }
  };

  const sendWsSignal = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const subscribeCallSignals = useCallback(
    (cb: (signal: CallSignalEvent) => void) => {
      callSignalListenersRef.current.add(cb);
      return () => {
        callSignalListenersRef.current.delete(cb);
      };
    },
    []
  );

  const handleStartCall = useCallback((match: MatchRecord, callType: CallType) => {
    setActiveCall({
      matchId: match.matchId,
      partner: match.profile,
      callType,
      direction: 'outgoing',
    });
  }, []);

  const handleTyping = useCallback((matchId: string, isTyping: boolean) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'chat:typing', matchId, isTyping })
      );
    }
  }, []);

  const handleUnmatch = async (matchId: string) => {
    try {
      const res = await unmatchUser(matchId);
      applyServerState(res, false);
    } catch {
      await refreshState(false);
    }
  };

  const handleBlockOnly = async (targetId: string) => {
    const res = await blockUser(targetId);
    applyServerState(res, false);
    showToast({ title: 'Pengguna berhasil diblokir.' });
  };

  const handleReportUser = async (
    targetId: string,
    reason: ReportReason,
    details?: string,
    alsoBlock = true
  ) => {
    const res = await reportUser(targetId, reason, details, alsoBlock);
    applyServerState(res, false);
    showToast({
      title: alsoBlock
        ? 'Laporan dikirim & pengguna diblokir.'
        : 'Laporan berhasil dikirim.',
    });
  };

  const handleUnblockUser = async (targetId: string) => {
    try {
      const res = await unblockUser(targetId);
      applyServerState(res, false);
      showToast({ title: 'Blokir pengguna dibuka.' });
    } catch {
      await refreshState(false);
    }
  };

  const handleSaveProfile = async (payload: {
    name?: string;
    age?: number;
    gender?: Gender;
    city?: string;
    bio?: string;
    photos?: string[];
    location?: GeoPoint | null;
  }) => {
    const res = await updateProfileOrPrefs(payload);
    applyServerState(res, false);
  };

  const handleApplyPreferences = async (nextPrefs: Preferences) => {
    try {
      const res = await updateProfileOrPrefs({ preferences: nextPrefs });
      applyServerState(res, false);
    } catch {
      await refreshState(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
    } finally {
      clearLocalSessionState();
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await deleteAccount();
    } finally {
      clearLocalSessionState();
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0e0f12] flex items-center justify-center">
        <p className="font-display text-lg font-semibold text-[#8e939c]">
          LeoMatch
        </p>
      </div>
    );
  }

  if (!user) {
    return <OnboardingView onRegister={handleRegister} onLogin={handleLogin} />;
  }

  const isActiveChatOpen = activeTab === 'chats' && Boolean(activeMatchId);
  const unreadTotal = matches.reduce((sum, m) => sum + (m.unreadCount || 0), 0);

  return (
    <div
      className={`min-h-dvh bg-[#0e0f12] text-zinc-100 ${
        isActiveChatOpen ? 'pb-0 lg:pb-8' : 'pb-20 lg:pb-8'
      }`}
    >
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        likesCount={incomingLikes.length}
        matchesCount={
          unreadTotal + messageRequests.length > 0
            ? unreadTotal + messageRequests.length
            : matches.length
        }
        hideBottomNav={isActiveChatOpen}
      />

      {toast && (
        <div className="fixed top-14 lg:top-20 right-4 left-4 sm:left-auto sm:w-80 z-40">
          <div className="bg-[#18191d] border border-[#282a30] rounded-2xl shadow-lg p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#3390ec]/15 text-[#3390ec] flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
              </div>
              <p className="text-xs font-medium text-zinc-100 truncate">
                {toast.title}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    setToast(null);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#3390ec] text-white text-xs font-medium hover:bg-[#2a7fd4] cursor-pointer"
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Tutup notifikasi"
                className="p-1 text-[#8e939c] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main>
        {activeTab === 'discover' && (
          <SwipeDeck
            profiles={discover}
            canRewind={canRewind}
            canResetPasses={canResetPasses}
            onSwipe={(profile, action, openingMessage) =>
              void handleSwipe(
                profile,
                action,
                openingMessage,
                Boolean(openingMessage)
              )
            }
            onRewind={handleRewind}
            onResetDeck={handleResetDeck}
            onRefresh={() => void refreshState(true)}
            onOpenPreferences={() => setIsPrefsOpen(true)}
            onReportBlock={(profile) => setReportTarget(profile)}
            likedCount={stats.likedCount}
            matchesCount={stats.matchesCount}
          />
        )}

        {activeTab === 'likes' && (
          <LikesInbox
            incomingLikes={incomingLikes}
            likedBackMatches={likedBackMatches}
            onAcceptLike={(profile) => void handleSwipe(profile, 'like')}
            onPassLike={(profile) => void handleSwipe(profile, 'pass')}
            onOpenChat={(matchId) => {
              setActiveMatchId(matchId);
              setActiveTab('chats');
            }}
            onGoDiscover={() => setActiveTab('discover')}
          />
        )}

        {activeTab === 'chats' && (
          <ChatView
            matches={matches}
            messageRequests={messageRequests}
            activeMatchId={activeMatchId}
            typingByMatchId={typingByMatchId}
            onSelectMatch={setActiveMatchId}
            onSendMessage={(matchId, payload) =>
              void handleSendMessage(matchId, payload)
            }
            onTyping={handleTyping}
            onStartCall={handleStartCall}
            onAcceptRequest={(profile) =>
              void handleSwipe(profile, 'like', undefined, true)
            }
            onDeclineRequest={(profile) => void handleSwipe(profile, 'pass')}
            onUnmatch={(matchId) => void handleUnmatch(matchId)}
            onReportBlock={(profile) => setReportTarget(profile)}
            onGoDiscover={() => setActiveTab('discover')}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            userProfile={user}
            blockedUsers={blockedUsers}
            onSaveProfile={handleSaveProfile}
            onOpenPreferences={() => setIsPrefsOpen(true)}
            onUnblockUser={handleUnblockUser}
            canResetPasses={canResetPasses}
            onResetSwipes={() => void handleResetDeck()}
            onLogout={handleLogout}
            onDeleteAccount={handleDeleteAccount}
          />
        )}
      </main>

      <MatchModal
        profile={celebratingMatch?.profile ?? null}
        matchId={celebratingMatch?.matchId ?? null}
        matchDirection={celebratingMatch?.matchDirection ?? null}
        userName={user.name}
        userPhotoUrl={user.photoUrl}
        onClose={() => setCelebratingMatch(null)}
        onSendOpener={(matchId, text) => {
          void handleSendMessage(matchId, text);
          setCelebratingMatch(null);
          setActiveMatchId(matchId);
          setActiveTab('chats');
        }}
      />

      <PreferencesModal
        key={isPrefsOpen ? 'open' : 'closed'}
        isOpen={isPrefsOpen}
        preferences={preferences}
        onClose={() => setIsPrefsOpen(false)}
        onApply={(next) => void handleApplyPreferences(next)}
      />

      <ReportBlockModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onReport={handleReportUser}
        onBlockOnly={handleBlockOnly}
      />

      <CallModal
        session={activeCall}
        sendWsSignal={sendWsSignal}
        subscribeSignals={subscribeCallSignals}
        onClose={() => setActiveCall(null)}
      />
    </div>
  );
}
