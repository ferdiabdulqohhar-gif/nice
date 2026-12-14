import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  UserRound,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { CallType, Profile } from '../types';

export interface ActiveCallSession {
  matchId: string;
  partner: Profile;
  callType: CallType;
  direction: 'outgoing' | 'incoming';
  incomingOffer?: RTCSessionDescriptionInit;
}

export interface CallSignalEvent {
  type:
    | 'call:offer'
    | 'call:answer'
    | 'call:ice'
    | 'call:reject'
    | 'call:end'
    | 'call:unavailable';
  matchId: string;
  fromUserId?: string;
  callType?: CallType;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  reason?: string;
}

interface CallModalProps {
  session: ActiveCallSession | null;
  sendWsSignal: (payload: Record<string, unknown>) => void;
  subscribeSignals: (cb: (signal: CallSignalEvent) => void) => () => void;
  onClose: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function formatCallDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CallModal({
  session,
  sendWsSignal,
  subscribeSignals,
  onClose,
}: CallModalProps) {
  const [phase, setPhase] = useState<
    'ringing' | 'connecting' | 'connected' | 'ended'
  >('ringing');
  const [statusText, setStatusText] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const queuedIceRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const closedRef = useRef(false);

  const cleanupMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    remoteStreamRef.current = null;
  }, []);

  const endWithMessage = useCallback(
    (msg: string, delayMs = 1300) => {
      if (closedRef.current) return;
      closedRef.current = true;
      setPhase('ended');
      setStatusText(msg);
      cleanupMedia();
      window.setTimeout(() => {
        onClose();
      }, delayMs);
    },
    [cleanupMedia, onClose]
  );

  const createPeerConnection = useCallback(
    (matchId: string) => {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWsSignal({
            type: 'call:ice',
            matchId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams[0];
        const tracks = stream ? stream.getTracks() : [event.track];
        tracks.forEach((track) => {
          if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
            remoteStream.addTrack(track);
          }
          if (track.kind === 'video') {
            setHasRemoteVideo(true);
          }
        });
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
        }
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setPhase('connected');
          setStatusText('');
        } else if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'disconnected'
        ) {
          endWithMessage('Koneksi panggilan terputus.');
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [endWithMessage, sendWsSignal]
  );

  const flushQueuedIce = useCallback(async (pc: RTCPeerConnection) => {
    const queue = queuedIceRef.current.splice(0);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidate
      }
    }
  }, []);

  // Initialize outgoing call or await incoming answer
  useEffect(() => {
    if (!session) return;
    closedRef.current = false;
    setPhase('ringing');
    setElapsedSec(0);
    setIsMuted(false);
    setIsCamOff(false);
    setHasRemoteVideo(false);
    queuedIceRef.current = [];

    if (session.direction === 'incoming') {
      setStatusText(
        session.callType === 'video'
          ? 'Panggilan video masuk...'
          : 'Panggilan suara masuk...'
      );
      return () => {
        cleanupMedia();
      };
    }

    setStatusText('Memanggil...');
    let cancelled = false;

    const startOutgoing = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Perangkat tidak mendukung panggilan media.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: session.callType === 'video',
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current && session.callType === 'video') {
          localVideoRef.current.srcObject = stream;
        }

        const pc = createPeerConnection(session.matchId);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendWsSignal({
          type: 'call:offer',
          matchId: session.matchId,
          callType: session.callType,
          sdp: offer,
        });
      } catch {
        endWithMessage(
          'Izin mikrofon/kamera ditolak atau perangkat tidak tersedia.',
          1800
        );
      }
    };

    void startOutgoing();

    return () => {
      cancelled = true;
      cleanupMedia();
    };
  }, [
    session,
    cleanupMedia,
    createPeerConnection,
    endWithMessage,
    sendWsSignal,
  ]);

  // Subscribe to signaling messages for this call session
  useEffect(() => {
    if (!session) return;
    return subscribeSignals((signal) => {
      if (signal.matchId !== session.matchId) return;

      if (signal.type === 'call:unavailable') {
        endWithMessage(`${session.partner.name} sedang offline.`);
      } else if (signal.type === 'call:reject') {
        endWithMessage(
          signal.reason === 'busy'
            ? `${session.partner.name} sedang dalam panggilan lain.`
            : `${session.partner.name} menolak panggilan.`
        );
      } else if (signal.type === 'call:end') {
        endWithMessage('Panggilan berakhir.');
      } else if (signal.type === 'call:answer' && signal.sdp) {
        const pc = pcRef.current;
        if (!pc) return;
        setPhase('connecting');
        setStatusText('Menghubungkan...');
        void pc
          .setRemoteDescription(new RTCSessionDescription(signal.sdp))
          .then(() => flushQueuedIce(pc))
          .catch(() => {
            endWithMessage('Gagal menyambungkan panggilan.');
          });
      } else if (signal.type === 'call:ice' && signal.candidate) {
        const pc = pcRef.current;
        if (pc && pc.remoteDescription) {
          void pc
            .addIceCandidate(new RTCIceCandidate(signal.candidate))
            .catch(() => {});
        } else {
          queuedIceRef.current.push(signal.candidate);
        }
      }
    });
  }, [session, subscribeSignals, endWithMessage, flushQueuedIce]);

  // Call duration timer
  useEffect(() => {
    if (phase !== 'connected') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  if (!session) return null;

  const handleAcceptIncoming = async () => {
    if (!session.incomingOffer) return;
    setPhase('connecting');
    setStatusText('Menghubungkan...');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Perangkat tidak mendukung panggilan media.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: session.callType === 'video',
      });
      localStreamRef.current = stream;
      if (localVideoRef.current && session.callType === 'video') {
        localVideoRef.current.srcObject = stream;
      }

      const pc = createPeerConnection(session.matchId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(
        new RTCSessionDescription(session.incomingOffer)
      );
      await flushQueuedIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendWsSignal({
        type: 'call:answer',
        matchId: session.matchId,
        callType: session.callType,
        sdp: answer,
      });
    } catch {
      sendWsSignal({
        type: 'call:reject',
        matchId: session.matchId,
        reason: 'media_error',
      });
      endWithMessage(
        'Izin mikrofon/kamera ditolak atau perangkat tidak tersedia.',
        1800
      );
    }
  };

  const handleRejectIncoming = () => {
    sendWsSignal({
      type: 'call:reject',
      matchId: session.matchId,
      reason: 'declined',
    });
    cleanupMedia();
    onClose();
  };

  const handleHangup = () => {
    sendWsSignal({
      type: 'call:end',
      matchId: session.matchId,
    });
    cleanupMedia();
    onClose();
  };

  const toggleMute = () => {
    const next = !isMuted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setIsMuted(next);
  };

  const toggleCamera = () => {
    const next = !isCamOff;
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    setIsCamOff(next);
  };

  const isVideo = session.callType === 'video';
  const showIncomingControls =
    session.direction === 'incoming' && phase === 'ringing';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Panggilan dengan ${session.partner.name}`}
      className="fixed inset-0 z-[80] bg-[#0e0f12] text-white flex flex-col justify-between overflow-hidden"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {isVideo && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
            hasRemoteVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />
      )}

      {isVideo && (
        <div className="absolute top-4 right-4 z-30 w-28 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden bg-[#18191d] border border-[#282a30] shadow-xl">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover -scale-x-100 ${
              isCamOff ? 'opacity-0' : 'opacity-100'
            }`}
          />
          {isCamOff && (
            <div className="absolute inset-0 flex items-center justify-center text-[#8e939c]">
              <VideoOff className="w-6 h-6" aria-hidden="true" />
            </div>
          )}
        </div>
      )}

      <div className="relative z-20 flex items-center justify-between px-4 pt-4">
        <span className="text-xs font-medium text-[#8e939c] flex items-center gap-1.5">
          {isVideo ? (
            <Video className="w-3.5 h-3.5 text-[#3390ec]" aria-hidden="true" />
          ) : (
            <Phone className="w-3.5 h-3.5 text-[#3390ec]" aria-hidden="true" />
          )}
          <span>{isVideo ? 'Panggilan Video' : 'Panggilan Suara'}</span>
        </span>
        <button
          type="button"
          onClick={handleHangup}
          aria-label="Tutup layar panggilan"
          className="min-h-[44px] min-w-[44px] rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div
        className={`relative z-20 flex-1 flex flex-col items-center justify-center px-6 text-center transition-opacity ${
          isVideo && hasRemoteVideo && phase === 'connected'
            ? 'opacity-0 pointer-events-none'
            : 'opacity-100'
        }`}
      >
        <div className="relative mb-6">
          {phase === 'ringing' && (
            <span className="absolute -inset-3 rounded-full bg-[#3390ec]/20 animate-ping" />
          )}
          {session.partner.photoUrl ? (
            <img
              src={session.partner.photoUrl}
              alt={session.partner.name}
              className="relative w-28 h-28 rounded-full object-cover ring-4 ring-[#18191d] shadow-2xl"
            />
          ) : (
            <div className="relative w-28 h-28 rounded-full bg-gradient-to-br from-[#3390ec] to-[#1e354d] flex items-center justify-center ring-4 ring-[#18191d] shadow-2xl">
              <UserRound className="w-12 h-12 text-white" aria-hidden="true" />
            </div>
          )}
        </div>

        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
          {session.partner.name}
        </h2>
        <p className="mt-2 text-sm text-[#8e939c] tabular-nums">
          {phase === 'connected'
            ? formatCallDuration(elapsedSec)
            : statusText || 'Terhubung'}
        </p>
      </div>

      {isVideo && hasRemoteVideo && phase === 'connected' && (
        <div className="relative z-20 text-center pb-2">
          <span className="inline-block px-3 py-1 rounded-full bg-black/50 backdrop-blur-xs text-xs font-medium tabular-nums">
            {session.partner.name} · {formatCallDuration(elapsedSec)}
          </span>
        </div>
      )}

      <div className="relative z-20 pb-10 pt-4 px-6 flex items-center justify-center gap-5">
        {showIncomingControls ? (
          <>
            <button
              type="button"
              onClick={handleRejectIncoming}
              aria-label="Tolak panggilan"
              className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
            >
              <PhoneOff className="w-6 h-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void handleAcceptIncoming()}
              aria-label="Terima panggilan"
              className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
            >
              {isVideo ? (
                <Video className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Phone className="w-6 h-6" aria-hidden="true" />
              )}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Nyalakan mikrofon' : 'Matikan mikrofon'}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isMuted
                  ? 'bg-white text-[#0e0f12]'
                  : 'bg-[#18191d] border border-[#282a30] text-white hover:bg-[#22242a]'
              }`}
            >
              {isMuted ? (
                <MicOff className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Mic className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            {isVideo && (
              <button
                type="button"
                onClick={toggleCamera}
                aria-label={isCamOff ? 'Nyalakan kamera' : 'Matikan kamera'}
                className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isCamOff
                    ? 'bg-white text-[#0e0f12]'
                    : 'bg-[#18191d] border border-[#282a30] text-white hover:bg-[#22242a]'
                }`}
              >
                {isCamOff ? (
                  <VideoOff className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Video className="w-5 h-5" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleHangup}
              aria-label="Akhiri panggilan"
              className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
            >
              <PhoneOff className="w-6 h-6" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
