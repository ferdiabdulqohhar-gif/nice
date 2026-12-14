import { FormEvent, useState } from 'react';
import { motion } from 'motion/react';
import { Heart, Send, UserRound, X } from 'lucide-react';
import { MatchDirection, Profile } from '../types';

interface MatchModalProps {
  profile: Profile | null;
  matchId: string | null;
  matchDirection?: MatchDirection | null;
  userName: string;
  userPhotoUrl: string | null;
  onClose: () => void;
  onSendOpener: (matchId: string, message: string) => void;
}

export function MatchModal({
  profile,
  matchId,
  matchDirection,
  userName,
  userPhotoUrl,
  onClose,
  onSendOpener,
}: MatchModalProps) {
  const [message, setMessage] = useState('');
  const [imgError, setImgError] = useState(false);

  if (!profile || !matchId) return null;

  const isTheyLikedBack = matchDirection === 'they_liked_back';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text =
      message.trim() ||
      `Hai ${profile.name}! Senang banget bisa match sama kamu.`;
    onSendOpener(matchId, text);
    setMessage('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-3xl bg-[#18191d] border border-[#282a30] p-6 sm:p-8 text-center relative shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#8e939c] hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center justify-center -space-x-3 mb-5 pt-2">
          {userPhotoUrl ? (
            <img
              src={userPhotoUrl}
              alt={userName}
              className="w-20 h-20 rounded-full border-4 border-[#18191d] object-cover shadow-md"
            />
          ) : (
            <div className="w-20 h-20 rounded-full border-4 border-[#18191d] bg-gradient-to-br from-[#3390ec] to-[#1e354d] text-white flex items-center justify-center shadow-md">
              <UserRound className="w-8 h-8" aria-hidden="true" />
            </div>
          )}

          <div className="w-9 h-9 rounded-full bg-rose-600 text-white flex items-center justify-center z-10 border-2 border-[#18191d] shadow-sm">
            <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
          </div>

          {profile.photoUrl && !imgError ? (
            <img
              src={profile.photoUrl}
              alt={profile.name}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-20 h-20 rounded-full border-4 border-[#18191d] object-cover shadow-md"
            />
          ) : (
            <div className="w-20 h-20 rounded-full border-4 border-[#18191d] bg-gradient-to-br from-[#2b5278] to-[#0e0f12] text-white flex items-center justify-center shadow-md">
              <UserRound className="w-8 h-8" aria-hidden="true" />
            </div>
          )}
        </div>

        <h2
          id="match-title"
          className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
        >
          {isTheyLikedBack ? 'Suka Balik!' : 'Kalian Cocok!'}
        </h2>
        <p className="mt-2 text-sm text-[#8e939c]">
          {isTheyLikedBack
            ? `${profile.name} baru saja menyukai balik kamu. Mulai obrolan sekarang.`
            : `Kamu membalas suka dari ${profile.name}. Sekarang kalian bisa mengobrol.`}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex gap-2">
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={`Tulis pesan ke ${profile.name}...`}
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-[#3390ec] text-white hover:bg-[#2a7fd4] transition-colors flex items-center justify-center gap-1.5 text-sm font-medium cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>Sapa</span>
          </button>
        </form>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 min-h-[40px] px-4 text-xs font-medium text-[#8e939c] hover:text-white cursor-pointer"
        >
          Lanjut Telusuri Profil
        </button>
      </motion.div>
    </div>
  );
}
