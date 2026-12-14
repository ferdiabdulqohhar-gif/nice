import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  Flag,
  ImagePlus,
  Inbox,
  MapPin,
  MessageCircle,
  Mic,
  MoreVertical,
  Pause,
  Phone,
  Play,
  Send,
  Star,
  Trash2,
  UserRound,
  UserX,
  Video,
  X,
} from 'lucide-react';
import {
  CallType,
  ChatMessageType,
  MatchRecord,
  MessageRequest,
  Profile,
} from '../types';
import { compressImageFile } from '../utils/imageUpload';

export interface OutgoingChatPayload {
  type: ChatMessageType;
  text?: string;
  mediaUrl?: string;
  durationSec?: number;
}

interface ChatViewProps {
  matches: MatchRecord[];
  messageRequests: MessageRequest[];
  activeMatchId: string | null;
  typingByMatchId: Record<string, boolean>;
  onSelectMatch: (matchId: string | null) => void;
  onSendMessage: (matchId: string, payload: OutgoingChatPayload) => void;
  onTyping: (matchId: string, isTyping: boolean) => void;
  onStartCall: (match: MatchRecord, callType: CallType) => void;
  onAcceptRequest: (profile: Profile) => void;
  onDeclineRequest: (profile: Profile) => void;
  onUnmatch: (matchId: string) => void;
  onReportBlock: (profile: Profile) => void;
  onGoDiscover: () => void;
}

function formatAudioSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function MatchAvatar({
  profile,
  size = 'md',
  showOnline = false,
}: {
  profile: Profile;
  size?: 'sm' | 'md';
  showOnline?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const sizeClass = size === 'sm' ? 'w-9 h-9' : 'w-12 h-12';

  return (
    <div className="relative shrink-0">
      {!profile.photoUrl || imgError ? (
        <div
          className={`${sizeClass} rounded-full bg-gradient-to-br from-[#3390ec] to-[#1e354d] flex items-center justify-center text-white`}
        >
          <UserRound className="w-5 h-5" aria-hidden="true" />
        </div>
      ) : (
        <img
          src={profile.photoUrl}
          alt={profile.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${sizeClass} rounded-full object-cover bg-[#22242a]`}
        />
      )}
      {showOnline && profile.isOnline && (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#18191d]"
        />
      )}
    </div>
  );
}

function VoiceMessageBubble({
  mediaUrl,
  durationSec = 1,
  isMe,
  timestamp,
}: {
  mediaUrl: string;
  durationSec?: number;
  isMe: boolean;
  timestamp: string;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [totalSec, setTotalSec] = useState(durationSec);

  useEffect(() => {
    const audio = new Audio(mediaUrl);
    audioRef.current = audio;

    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalSec(Math.round(audio.duration));
      }
    };
    const onTime = () => {
      setCurrentSec(audio.currentTime || 0);
    };
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentSec(0);
    };

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
      audioRef.current = null;
    };
  }, [mediaUrl]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      void audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const progressPct =
    totalSec > 0 ? Math.min(100, Math.round((currentSec / totalSec) * 100)) : 0;

  return (
    <div className="flex items-center gap-3 min-w-[200px] sm:min-w-[230px]">
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Jeda pesan suara' : 'Putar pesan suara'}
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
          isMe
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-[#3390ec] hover:bg-[#2a7fd4] text-white'
        }`}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div
          className={`h-1.5 rounded-full overflow-hidden ${
            isMe ? 'bg-white/25' : 'bg-[#2c2e35]'
          }`}
        >
          <div
            style={{ width: `${progressPct}%` }}
            className={`h-full rounded-full transition-all duration-150 ${
              isMe ? 'bg-white' : 'bg-[#3390ec]'
            }`}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] tabular-nums">
          <span className={isMe ? 'text-blue-100/90' : 'text-[#8e939c]'}>
            {isPlaying
              ? formatAudioSeconds(currentSec)
              : formatAudioSeconds(totalSec)}
          </span>
          <span className={isMe ? 'text-blue-200/75' : 'text-[#8e939c]'}>
            {timestamp}
          </span>
        </div>
      </div>
    </div>
  );
}

function ProfileInspectorModal({
  profile,
  subtitle,
  onClose,
  onReportBlock,
}: {
  profile: Profile;
  subtitle: string;
  onClose: () => void;
  onReportBlock: () => void;
}) {
  const photos =
    profile.photos && profile.photos.length > 0
      ? profile.photos
      : profile.photoUrl
      ? [profile.photoUrl]
      : [];
  const [photoIdx, setPhotoIdx] = useState(0);
  const [imgError, setImgError] = useState(false);

  const activePhoto = photos[photoIdx] ?? photos[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-profile-title"
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl overflow-hidden bg-[#18191d] border border-[#282a30] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative aspect-[3/4] bg-[#101114]">
          {activePhoto && !imgError ? (
            <img
              src={activePhoto}
              alt={`Foto profil ${profile.name}`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#2b5278] via-[#18191d] to-[#0e0f12] flex items-center justify-center text-white">
              <UserRound className="w-12 h-12 text-white/80" aria-hidden="true" />
            </div>
          )}

          {photos.length > 1 && (
            <>
              <div className="absolute top-3 left-3 right-3 z-20 flex gap-1.5">
                {photos.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Foto ${idx + 1}`}
                    onClick={() => {
                      setImgError(false);
                      setPhotoIdx(idx);
                    }}
                    className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden cursor-pointer"
                  >
                    <div
                      className={`h-full ${
                        idx === photoIdx ? 'bg-white w-full' : 'w-0'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="absolute inset-0 z-10 grid grid-cols-2">
                <button
                  type="button"
                  aria-label="Foto sebelumnya"
                  onClick={() => {
                    setImgError(false);
                    setPhotoIdx(
                      (curr) => (curr - 1 + photos.length) % photos.length
                    );
                  }}
                  className="w-full h-full cursor-pointer focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Foto berikutnya"
                  onClick={() => {
                    setImgError(false);
                    setPhotoIdx((curr) => (curr + 1) % photos.length);
                  }}
                  className="w-full h-full cursor-pointer focus:outline-none"
                />
              </div>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup profil"
            className="absolute top-5 left-3 z-30 min-h-[44px] min-w-[44px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent pt-16 pb-5 px-5 text-white">
            <h3
              id="chat-profile-title"
              className="font-display text-2xl font-bold tracking-tight"
            >
              {profile.name},{' '}
              <span className="tabular-nums font-semibold">{profile.age}</span>
            </h3>
            <p className="mt-1 text-xs text-zinc-200 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{profile.city}</span>
              {typeof profile.distanceKm === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{profile.distanceKm} km</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{profile.gender === 'pria' ? 'Pria' : 'Wanita'}</span>
            </p>
          </div>
        </div>

        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#3390ec]">{subtitle}</span>
            {profile.lastActiveLabel && (
              <span
                className={
                  profile.isOnline ? 'text-emerald-400 font-medium' : 'text-[#8e939c]'
                }
              >
                {profile.lastActiveLabel}
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">{profile.bio}</p>
          <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-[#3390ec] text-white text-sm font-medium hover:bg-[#2a7fd4] transition-colors cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onReportBlock();
              }}
              aria-label={`Laporkan atau blokir ${profile.name}`}
              title="Laporkan / Blokir"
              className="min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#22242a] text-rose-400 hover:bg-rose-950/40 flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
            >
              <Flag className="w-4 h-4" aria-hidden="true" />
              <span>Laporkan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ChatView({
  matches,
  messageRequests,
  activeMatchId,
  typingByMatchId,
  onSelectMatch,
  onSendMessage,
  onTyping,
  onStartCall,
  onAcceptRequest,
  onDeclineRequest,
  onUnmatch,
  onReportBlock,
  onGoDiscover,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [previewLightboxUrl, setPreviewLightboxUrl] = useState<string | null>(
    null
  );
  const [composerError, setComposerError] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);

  const [showRequestsView, setShowRequestsView] = useState(false);
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const [inspectedProfile, setInspectedProfile] = useState<{
    profile: Profile;
    subtitle: string;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef<boolean>(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const headerMenuRef = useRef<HTMLDivElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<BlobPart[]>([]);
  const recordingStartMsRef = useRef<number>(0);
  const recordingTimerRef = useRef<number | null>(null);
  const shouldSendRecordingRef = useRef<boolean>(false);

  const activeMatch =
    matches.find((m) => m.matchId === activeMatchId) ?? null;

  const stopRecorderCleanup = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (recordingStreamRef.current) {
      recordingStreamRef.current.getTracks().forEach((t) => t.stop());
      recordingStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingSec(0);
  };

  useEffect(() => {
    setInspectedProfile(null);
    setIsHeaderMenuOpen(false);
    setPendingPhoto(null);
    setComposerError(null);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      shouldSendRecordingRef.current = false;
      mediaRecorderRef.current.stop();
    } else {
      stopRecorderCleanup();
    }
    if (activeMatchId) {
      setShowRequestsView(false);
    }
    return () => {
      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      if (activeMatchId && lastTypingSentRef.current) {
        onTyping(activeMatchId, false);
        lastTypingSentRef.current = false;
      }
    };
  }, [activeMatchId, onTyping]);

  useEffect(() => {
    if (messageRequests.length === 0 && showRequestsView) {
      setShowRequestsView(false);
    }
  }, [messageRequests.length, showRequestsView]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMatch?.messages.length]);

  useEffect(() => {
    if (!isHeaderMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        headerMenuRef.current &&
        !headerMenuRef.current.contains(e.target as Node)
      ) {
        setIsHeaderMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isHeaderMenuOpen]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!activeMatch) return;

    const hasText = val.trim().length > 0;
    if (hasText && !lastTypingSentRef.current) {
      onTyping(activeMatch.matchId, true);
      lastTypingSentRef.current = true;
    }

    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }

    if (hasText) {
      typingTimerRef.current = window.setTimeout(() => {
        if (lastTypingSentRef.current) {
          onTyping(activeMatch.matchId, false);
          lastTypingSentRef.current = false;
        }
      }, 2200);
    } else if (lastTypingSentRef.current) {
      onTyping(activeMatch.matchId, false);
      lastTypingSentRef.current = false;
    }
  };

  const handleSelectPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setComposerError(null);
    try {
      const compressed = await compressImageFile(file, 960);
      setPendingPhoto(compressed);
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : 'Gagal membaca file foto.'
      );
    }
  };

  const handleStartRecording = async () => {
    if (!activeMatch || isRecording) return;
    setComposerError(null);

    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setComposerError('Perangkat ini tidak mendukung perekaman pesan suara.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const supportedType = preferredTypes.find((t) =>
        MediaRecorder.isTypeSupported(t)
      );

      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      recordingChunksRef.current = [];
      recordingStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordingStartMsRef.current = Date.now();
      shouldSendRecordingRef.current = true;

      const targetMatchId = activeMatch.matchId;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordingChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const shouldSend = shouldSendRecordingRef.current;
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartMsRef.current) / 1000)
        );
        const chunks = recordingChunksRef.current.slice();
        const mime = recorder.mimeType || supportedType || 'audio/webm';
        stopRecorderCleanup();

        if (!shouldSend || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: mime });
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          if (result.startsWith('data:audio/')) {
            onSendMessage(targetMatchId, {
              type: 'audio',
              mediaUrl: result,
              durationSec,
            });
          } else {
            setComposerError('Format rekaman suara tidak didukung.');
          }
        };
        reader.onerror = () => {
          setComposerError('Gagal memproses rekaman suara.');
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSec(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSec(
          Math.floor((Date.now() - recordingStartMsRef.current) / 1000)
        );
      }, 400);
    } catch {
      stopRecorderCleanup();
      setComposerError('Izin mikrofon ditolak atau tidak tersedia.');
    }
  };

  const handleCancelRecording = () => {
    shouldSendRecordingRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecorderCleanup();
    }
  };

  const handleSendRecording = () => {
    shouldSendRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeMatch) return;
    const cleanText = draft.trim();

    if (!pendingPhoto && !cleanText) return;

    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (lastTypingSentRef.current) {
      onTyping(activeMatch.matchId, false);
      lastTypingSentRef.current = false;
    }

    if (pendingPhoto) {
      onSendMessage(activeMatch.matchId, {
        type: 'image',
        mediaUrl: pendingPhoto,
        text: cleanText,
      });
      setPendingPhoto(null);
      setDraft('');
      return;
    }

    onSendMessage(activeMatch.matchId, { type: 'text', text: cleanText });
    setDraft('');
  };

  if (matches.length === 0 && messageRequests.length === 0) {
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#18191d] border border-[#282a30] text-[#3390ec] flex items-center justify-center mx-auto mb-4">
          <MessageCircle className="w-7 h-7" aria-hidden="true" />
        </div>
        <h2 className="font-display text-xl font-bold text-white">
          Belum ada obrolan aktif
        </h2>
        <p className="mt-2 text-sm text-[#8e939c] leading-relaxed">
          Ketika kamu dan pengguna lain saling menyukai, atau seseorang mengirim permintaan pesan dari Temukan, obrolan muncul di sini.
        </p>
        <button
          type="button"
          onClick={onGoDiscover}
          className="mt-6 min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium bg-[#3390ec] text-white hover:bg-[#2a7fd4] transition-colors cursor-pointer"
        >
          Temukan Match
        </button>
      </div>
    );
  }

  const isActiveTyping = activeMatch
    ? Boolean(typingByMatchId[activeMatch.matchId])
    : false;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 lg:py-6">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handleSelectPhoto}
        className="sr-only"
      />

      <div className="bg-[#18191d] rounded-3xl border border-[#282a30] overflow-hidden grid grid-cols-1 lg:grid-cols-[340px_1fr] min-h-[calc(100dvh-150px)] lg:h-[660px]">
        <aside
          className={`border-b lg:border-b-0 lg:border-r border-[#282a30] flex flex-col ${
            activeMatch || showRequestsView ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-5 border-b border-[#282a30]">
            <h1 className="font-display text-xl font-bold text-white">
              Obrolan
            </h1>
            <p className="text-xs text-[#8e939c] mt-0.5">
              <span className="tabular-nums">{matches.length}</span> percakapan
            </p>
          </div>

          {messageRequests.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onSelectMatch(null);
                setShowRequestsView(true);
              }}
              className={`w-full min-h-[60px] px-4 py-3 border-b border-[#282a30] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                showRequestsView ? 'bg-[#2b5278]/45' : 'hover:bg-[#22242a]'
              }`}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-full bg-[#3390ec]/15 text-[#3390ec] flex items-center justify-center shrink-0">
                  <Inbox className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block font-display font-semibold text-sm text-white truncate">
                    Permintaan Pesan
                  </span>
                  <span className="block text-xs text-[#8e939c] truncate">
                    {messageRequests.length} pesan baru dari Temukan
                  </span>
                </span>
              </span>
              <span className="min-w-[24px] h-6 px-2 rounded-full bg-[#3390ec] text-white text-xs font-semibold tabular-nums flex items-center justify-center shrink-0">
                {messageRequests.length}
              </span>
            </button>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-[#22242a]">
            {matches.map((match) => {
              const lastMsg = match.messages[match.messages.length - 1];
              const isSelected =
                !showRequestsView && match.matchId === activeMatchId;
              const isTyping = Boolean(typingByMatchId[match.matchId]);

              const prefix = lastMsg?.sender === 'me' ? 'Kamu: ' : '';
              const lastPreviewText = !lastMsg
                ? 'Ketuk untuk mulai mengobrol'
                : lastMsg.type === 'image'
                ? `${prefix}${lastMsg.text ? `📷 ${lastMsg.text}` : '📷 Foto'}`
                : lastMsg.type === 'audio'
                ? `${prefix}🎤 Pesan suara`
                : `${prefix}${lastMsg.text}`;

              return (
                <button
                  key={match.matchId}
                  type="button"
                  onClick={() => {
                    setShowRequestsView(false);
                    onSelectMatch(match.matchId);
                  }}
                  className={`w-full min-h-[72px] px-4 py-3.5 flex items-center gap-3.5 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#2b5278]/45' : 'hover:bg-[#22242a]'
                  }`}
                >
                  <MatchAvatar profile={match.profile} size="md" showOnline />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-semibold text-sm text-white truncate flex items-center gap-1.5">
                        {match.profile.name}
                        {match.superLiked && (
                          <Star
                            className="w-3.5 h-3.5 text-[#3390ec] fill-current shrink-0"
                            aria-label="Super Suka"
                          />
                        )}
                      </span>
                      <span className="text-[11px] text-[#8e939c] tabular-nums shrink-0">
                        {lastMsg ? lastMsg.timestamp : match.matchedAt}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="text-xs text-[#8e939c] truncate">
                        {isTyping ? (
                          <span className="text-[#3390ec] font-medium">
                            sedang mengetik...
                          </span>
                        ) : (
                          lastPreviewText
                        )}
                      </p>
                      {match.unreadCount > 0 && !isSelected && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#3390ec] text-white text-[11px] font-semibold tabular-nums flex items-center justify-center shrink-0">
                          {match.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {activeMatch ? (
          <section className="fixed inset-0 z-50 lg:static lg:inset-auto lg:z-auto flex flex-col h-dvh lg:h-full bg-[#0e0f12]">
            <header className="px-2 sm:px-4 py-2 border-b border-[#282a30] bg-[#18191d] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectMatch(null)}
                  aria-label="Tutup obrolan"
                  title="Tutup obrolan"
                  className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#8e939c] hover:text-white hover:bg-[#22242a] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setInspectedProfile({
                      profile: activeMatch.profile,
                      subtitle:
                        activeMatch.matchDirection === 'they_liked_back'
                          ? `${activeMatch.profile.name} menyukai balik kamu · ${activeMatch.matchedAt}`
                          : `Kamu membalas suka · ${activeMatch.matchedAt}`,
                    })
                  }
                  className="min-h-[44px] flex items-center gap-2.5 min-w-0 text-left rounded-xl px-1.5 py-0.5 hover:bg-[#22242a] transition-colors cursor-pointer"
                >
                  <MatchAvatar
                    profile={activeMatch.profile}
                    size="sm"
                    showOnline
                  />
                  <div className="min-w-0">
                    <span className="block font-display font-bold text-base text-white truncate leading-tight">
                      {activeMatch.profile.name}
                    </span>
                    <span
                      className={`block text-[11px] truncate leading-tight ${
                        isActiveTyping || activeMatch.profile.isOnline
                          ? 'text-[#3390ec]'
                          : 'text-[#8e939c]'
                      }`}
                    >
                      {isActiveTyping
                        ? 'sedang mengetik...'
                        : activeMatch.profile.isOnline
                        ? 'Online'
                        : activeMatch.profile.lastActiveLabel || ''}
                    </span>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onStartCall(activeMatch, 'audio')}
                  aria-label={`Telepon ${activeMatch.profile.name}`}
                  title="Panggilan Suara"
                  className="min-h-[44px] min-w-[44px] rounded-full text-[#8e939c] hover:text-white hover:bg-[#22242a] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Phone className="w-5 h-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall(activeMatch, 'video')}
                  aria-label={`Video call ${activeMatch.profile.name}`}
                  title="Panggilan Video"
                  className="min-h-[44px] min-w-[44px] rounded-full text-[#8e939c] hover:text-white hover:bg-[#22242a] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Video className="w-5 h-5" aria-hidden="true" />
                </button>

                <div ref={headerMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setIsHeaderMenuOpen((v) => !v)}
                    aria-label="Menu lainnya"
                    aria-expanded={isHeaderMenuOpen}
                    className="min-h-[44px] min-w-[44px] rounded-full text-[#8e939c] hover:text-white hover:bg-[#22242a] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <MoreVertical className="w-5 h-5" aria-hidden="true" />
                  </button>

                  {isHeaderMenuOpen && (
                    <div className="absolute right-0 top-12 w-48 rounded-2xl bg-[#18191d] border border-[#282a30] shadow-2xl py-1.5 z-50">
                      <button
                        type="button"
                        onClick={() => {
                          setIsHeaderMenuOpen(false);
                          setInspectedProfile({
                            profile: activeMatch.profile,
                            subtitle:
                              activeMatch.matchDirection === 'they_liked_back'
                                ? `${activeMatch.profile.name} menyukai balik kamu · ${activeMatch.matchedAt}`
                                : `Kamu membalas suka · ${activeMatch.matchedAt}`,
                          });
                        }}
                        className="w-full min-h-[44px] px-4 text-left text-sm text-zinc-100 hover:bg-[#22242a] flex items-center gap-2.5 cursor-pointer"
                      >
                        <UserRound className="w-4 h-4 text-[#8e939c]" />
                        <span>Lihat Profil</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsHeaderMenuOpen(false);
                          onReportBlock(activeMatch.profile);
                        }}
                        className="w-full min-h-[44px] px-4 text-left text-sm text-zinc-100 hover:bg-[#22242a] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Flag className="w-4 h-4 text-[#8e939c]" />
                        <span>Laporkan / Blokir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsHeaderMenuOpen(false);
                          onUnmatch(activeMatch.matchId);
                        }}
                        className="w-full min-h-[44px] px-4 text-left text-sm text-rose-400 hover:bg-rose-950/30 flex items-center gap-2.5 cursor-pointer"
                      >
                        <UserX className="w-4 h-4" />
                        <span>Batalkan Match</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5">
              <div className="text-center py-2">
                <span className="inline-block px-3 py-1 rounded-full bg-[#18191d] border border-[#282a30] text-xs text-[#8e939c]">
                  {activeMatch.matchDirection === 'they_liked_back'
                    ? `${activeMatch.profile.name} menyukai balik kamu · ${activeMatch.matchedAt}`
                    : `Kamu membalas suka ${activeMatch.profile.name} · ${activeMatch.matchedAt}`}
                </span>
              </div>

              {activeMatch.messages.length === 0 && (
                <p className="py-10 text-center text-sm text-[#8e939c]">
                  Kirim pesan, foto, atau pesan suara pertamamu untuk {activeMatch.profile.name}.
                </p>
              )}

              {activeMatch.messages.map((msg) => {
                const isMe = msg.sender === 'me';
                const msgType = msg.type ?? 'text';

                return (
                  <div
                    key={msg.id}
                    className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[70%] rounded-2xl text-sm leading-relaxed ${
                        msgType === 'image' ? 'p-1.5' : 'px-3.5 py-2'
                      } ${
                        isMe
                          ? 'bg-[#2b5278] text-white rounded-br-xs'
                          : 'bg-[#18191d] border border-[#24262d] text-zinc-100 rounded-bl-xs'
                      }`}
                    >
                      {msgType === 'image' && msg.mediaUrl ? (
                        <div>
                          <button
                            type="button"
                            onClick={() => setPreviewLightboxUrl(msg.mediaUrl!)}
                            className="block rounded-xl overflow-hidden focus:outline-none cursor-pointer"
                          >
                            <img
                              src={msg.mediaUrl}
                              alt={msg.text || 'Foto obrolan'}
                              className="max-h-72 w-auto object-cover rounded-xl"
                            />
                          </button>
                          <div className="px-2 pt-1.5 pb-0.5 flex items-end justify-between gap-3">
                            <span className="text-sm">{msg.text}</span>
                            <span
                              className={`text-[10px] tabular-nums shrink-0 ${
                                isMe ? 'text-blue-200/75' : 'text-[#8e939c]'
                              }`}
                            >
                              {msg.timestamp}
                            </span>
                          </div>
                        </div>
                      ) : msgType === 'audio' && msg.mediaUrl ? (
                        <VoiceMessageBubble
                          mediaUrl={msg.mediaUrl}
                          durationSec={msg.durationSec}
                          isMe={isMe}
                          timestamp={msg.timestamp}
                        />
                      ) : (
                        <>
                          <span>{msg.text}</span>
                          <span
                            className={`ml-2 inline-block align-bottom text-[10px] tabular-nums ${
                              isMe ? 'text-blue-200/75' : 'text-[#8e939c]'
                            }`}
                          >
                            {msg.timestamp}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>

            {composerError && (
              <div className="px-4 py-2 bg-rose-950/50 border-t border-rose-900/60 flex items-center justify-between gap-2 text-xs text-rose-300 shrink-0">
                <span>{composerError}</span>
                <button
                  type="button"
                  onClick={() => setComposerError(null)}
                  className="text-rose-200 hover:text-white cursor-pointer"
                  aria-label="Tutup pesan galat"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {pendingPhoto && (
              <div className="px-3 py-2 border-t border-[#282a30] bg-[#18191d] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={pendingPhoto}
                    alt="Pratinjau foto"
                    className="w-12 h-12 rounded-xl object-cover border border-[#2c2e35] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">
                      Foto siap dikirim
                    </p>
                    <p className="text-[11px] text-[#8e939c] truncate">
                      Tambah keterangan atau tekan kirim
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingPhoto(null)}
                  aria-label="Batalkan foto"
                  className="min-h-[40px] min-w-[40px] rounded-full text-[#8e939c] hover:text-white hover:bg-[#22242a] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {isRecording ? (
              <div className="px-3 py-2.5 pb-safe border-t border-[#282a30] bg-[#18191d] flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleCancelRecording}
                  aria-label="Hapus rekaman suara"
                  className="w-11 h-11 rounded-full bg-[#22242a] text-rose-400 hover:bg-rose-950/40 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-5 h-5" aria-hidden="true" />
                </button>

                <div className="flex-1 flex items-center justify-center gap-2.5 text-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                  <span className="text-zinc-200 font-medium">Merekam suara</span>
                  <span className="font-mono text-[#3390ec] tabular-nums font-semibold">
                    {formatAudioSeconds(recordingSec)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleSendRecording}
                  aria-label="Kirim pesan suara"
                  className="w-11 h-11 rounded-full bg-[#3390ec] text-white hover:bg-[#2a7fd4] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="px-2.5 sm:px-3 py-2.5 pb-safe border-t border-[#282a30] bg-[#18191d] flex items-center gap-1.5 sm:gap-2 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  aria-label="Kirim file foto"
                  title="Kirim Foto"
                  className="w-11 h-11 rounded-full text-[#8e939c] hover:text-white hover:bg-[#22242a] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                </button>

                <input
                  type="text"
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  placeholder={
                    pendingPhoto
                      ? 'Tambah keterangan (opsional)...'
                      : `Tulis pesan ke ${activeMatch.profile.name}...`
                  }
                  className="flex-1 min-h-[44px] px-4 rounded-full border border-[#2c2e35] bg-[#0e0f12] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
                />

                {draft.trim() || pendingPhoto ? (
                  <button
                    type="submit"
                    aria-label="Kirim pesan"
                    className="w-11 h-11 rounded-full bg-[#3390ec] text-white hover:bg-[#2a7fd4] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    aria-label="Rekam pesan suara"
                    title="Pesan Suara"
                    className="w-11 h-11 rounded-full bg-[#22242a] text-[#3390ec] hover:bg-[#2a2d35] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Mic className="w-5 h-5" aria-hidden="true" />
                  </button>
                )}
              </form>
            )}
          </section>
        ) : showRequestsView ? (
          <section className="fixed inset-0 z-50 lg:static lg:inset-auto lg:z-auto flex flex-col h-dvh lg:h-full bg-[#0e0f12]">
            <header className="px-2 sm:px-4 py-2.5 border-b border-[#282a30] bg-[#18191d] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowRequestsView(false)}
                  aria-label="Tutup permintaan pesan"
                  className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#8e939c] hover:text-white hover:bg-[#22242a] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
                <h2 className="font-display font-bold text-base text-white truncate">
                  Permintaan Pesan
                </h2>
              </div>
              <span className="text-xs text-[#8e939c] tabular-nums pr-2">
                {messageRequests.length} permintaan
              </span>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
              {messageRequests.map((req) => (
                <article
                  key={req.profile.id}
                  className="rounded-2xl bg-[#18191d] border border-[#282a30] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setInspectedProfile({
                          profile: req.profile,
                          subtitle: `Mengirim permintaan pesan · ${req.createdAt}`,
                        })
                      }
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer hover:opacity-90"
                    >
                      <MatchAvatar profile={req.profile} size="sm" />
                      <div className="min-w-0">
                        <p className="font-display font-semibold text-sm text-white truncate">
                          {req.profile.name}
                        </p>
                        <p className="text-xs text-[#8e939c]">
                          Ketuk untuk lihat profil
                        </p>
                      </div>
                    </button>
                    <span className="text-[11px] text-[#8e939c] tabular-nums shrink-0">
                      {req.createdAt}
                    </span>
                  </div>

                  <div className="px-3.5 py-2.5 rounded-2xl rounded-tl-xs bg-[#22242a] text-sm text-zinc-100 leading-relaxed">
                    {req.message}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onDeclineRequest(req.profile)}
                      className="min-h-[44px] px-3 rounded-xl border border-[#2c2e35] bg-[#22242a] text-sm font-medium text-zinc-300 hover:bg-[#2a2d35] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                      <span>Hapus</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowRequestsView(false);
                        onAcceptRequest(req.profile);
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#3390ec] text-white text-sm font-medium hover:bg-[#2a7fd4] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Balas</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : (
          <section className="hidden lg:flex flex-col h-full bg-[#0e0f12] items-center justify-center p-8 text-center">
            <MessageCircle
              className="w-10 h-10 text-[#343741] mb-3"
              aria-hidden="true"
            />
            <p className="font-display font-semibold text-white">
              Pilih obrolan di sebelah kiri
            </p>
            <p className="mt-1 text-sm text-[#8e939c] max-w-xs">
              Ketuk salah satu percakapan untuk mulai mengirim pesan.
            </p>
          </section>
        )}
      </div>

      {inspectedProfile && (
        <ProfileInspectorModal
          profile={inspectedProfile.profile}
          subtitle={inspectedProfile.subtitle}
          onClose={() => setInspectedProfile(null)}
          onReportBlock={() => onReportBlock(inspectedProfile.profile)}
        />
      )}

      {previewLightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto"
          onClick={() => setPreviewLightboxUrl(null)}
          className="fixed inset-0 z-[75] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setPreviewLightboxUrl(null)}
            aria-label="Tutup foto"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewLightboxUrl}
            alt="Foto ukuran penuh"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88dvh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
