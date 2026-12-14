import { useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  PanInfo,
  useMotionValue,
  useTransform,
} from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Send,
  Star,
  Users,
  UserRound,
  X,
} from 'lucide-react';
import { Profile, SwipeAction } from '../types';

interface SwipeDeckProps {
  profiles: Profile[];
  canRewind: boolean;
  canResetPasses: boolean;
  onSwipe: (profile: Profile, action: SwipeAction, openingMessage?: string) => void;
  onRewind: () => void;
  onResetDeck: () => void;
  onRefresh: () => void;
  onOpenPreferences: () => void;
  onReportBlock: (profile: Profile) => void;
  likedCount: number;
  matchesCount: number;
}

interface CardItemProps {
  profile: Profile;
  isTop: boolean;
  stackIndex: number;
  onSwipe: (action: SwipeAction) => void;
  slideIndex: number;
  onChangeSlide: (next: number) => void;
  showDetailsMobile: boolean;
  onToggleDetailsMobile: () => void;
  onReportBlock: () => void;
}

function ProfileImageOrFallback({
  profile,
  photoSrc,
}: {
  profile: Profile;
  photoSrc: string | undefined;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [photoSrc]);

  if (!photoSrc || imgError) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#2b5278] via-[#18191d] to-[#0e0f12] flex flex-col items-center justify-center p-8 text-center text-white select-none">
        <div className="w-20 h-20 rounded-full border border-white/25 bg-white/10 flex items-center justify-center mb-4">
          <UserRound className="w-9 h-9 text-white/90" aria-hidden="true" />
        </div>
        <h3 className="font-display text-2xl font-bold">
          {profile.name}, <span className="tabular-nums">{profile.age}</span>
        </h3>
      </div>
    );
  }

  return (
    <img
      src={photoSrc}
      alt={`Foto profil ${profile.name}`}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      draggable={false}
      className="w-full h-full object-cover select-none"
    />
  );
}

function SwipeCard({
  profile,
  isTop,
  stackIndex,
  onSwipe,
  slideIndex,
  onChangeSlide,
  showDetailsMobile,
  onToggleDetailsMobile,
  onReportBlock,
}: CardItemProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-14, 14]);
  const likeOpacity = useTransform(x, [35, 130], [0, 1]);
  const passOpacity = useTransform(x, [-130, -35], [1, 0]);
  const superOpacity = useTransform(y, [-120, -40], [1, 0]);

  const photoList =
    profile.photos && profile.photos.length > 0
      ? profile.photos
      : profile.photoUrl
      ? [profile.photoUrl]
      : [];
  const totalSlides = Math.max(1, photoList.length) + 1;
  const isBioSlide = slideIndex >= photoList.length;

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x > 110 || info.velocity.x > 550) {
      onSwipe('like');
    } else if (info.offset.x < -110 || info.velocity.x < -550) {
      onSwipe('pass');
    } else if (info.offset.y < -110 || info.velocity.y < -550) {
      onSwipe('super');
    }
  };

  const handleTapZone = (direction: 'prev' | 'next') => {
    if (!isTop) return;
    if (direction === 'next') {
      onChangeSlide((slideIndex + 1) % totalSlides);
    } else {
      onChangeSlide((slideIndex - 1 + totalSlides) % totalSlides);
    }
  };

  const scale = 1 - stackIndex * 0.04;
  const translateY = stackIndex * 10;

  return (
    <motion.div
      style={{
        x: isTop ? x : 0,
        y: isTop ? y : translateY,
        rotate: isTop ? rotate : 0,
        scale,
        zIndex: 20 - stackIndex,
      }}
      drag={isTop}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.85}
      onDragEnd={isTop ? handleDragEnd : undefined}
      initial={{ scale: 0.94, opacity: 0 }}
      animate={{ scale, opacity: 1, y: translateY }}
      exit={{
        x: x.get() > 30 ? 420 : x.get() < -30 ? -420 : 0,
        y: y.get() < -30 ? -360 : 40,
        opacity: 0,
        transition: { duration: 0.22 },
      }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`absolute inset-0 rounded-3xl overflow-hidden bg-[#18191d] shadow-xl shadow-black/50 border border-[#282a30] ${
        isTop ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
      }`}
    >
      <div className="absolute top-3 left-3 right-3 z-30 flex gap-1.5">
        {Array.from({ length: totalSlides }).map((_, idx) => (
          <button
            key={idx}
            type="button"
            aria-label={`Slide ${idx + 1}`}
            onClick={(e) => {
              e.stopPropagation();
              onChangeSlide(idx);
            }}
            className="flex-1 h-1 rounded-full overflow-hidden bg-white/30 cursor-pointer"
          >
            <div
              className={`h-full transition-all duration-200 ${
                idx === slideIndex ? 'bg-white w-full' : 'bg-transparent w-0'
              }`}
            />
          </button>
        ))}
      </div>

      {isTop && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onReportBlock();
          }}
          aria-label={`Laporkan atau blokir ${profile.name}`}
          title="Laporkan / Blokir"
          className="absolute top-7 right-3 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 text-white/90 flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
        >
          <Flag className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      {isTop && (
        <div className="absolute inset-x-0 top-14 bottom-36 z-20 grid grid-cols-2">
          <button
            type="button"
            aria-label="Foto sebelumnya"
            onClick={() => handleTapZone('prev')}
            className="w-full h-full focus:outline-none cursor-pointer"
          />
          <button
            type="button"
            aria-label="Foto berikutnya"
            onClick={() => handleTapZone('next')}
            className="w-full h-full focus:outline-none cursor-pointer"
          />
        </div>
      )}

      {isTop && (
        <>
          <motion.div
            style={{ opacity: likeOpacity }}
            className="pointer-events-none absolute top-14 left-5 z-30 border-2 border-emerald-400 text-emerald-300 bg-black/35 backdrop-blur-xs px-3.5 py-1 rounded-xl font-display font-bold text-xl tracking-wider -rotate-12"
          >
            SUKA
          </motion.div>
          <motion.div
            style={{ opacity: passOpacity }}
            className="pointer-events-none absolute top-14 right-5 z-30 border-2 border-rose-400 text-rose-300 bg-black/35 backdrop-blur-xs px-3.5 py-1 rounded-xl font-display font-bold text-xl tracking-wider rotate-12"
          >
            LEWATI
          </motion.div>
          <motion.div
            style={{ opacity: superOpacity }}
            className="pointer-events-none absolute bottom-32 left-1/2 -translate-x-1/2 z-30 border-2 border-amber-300 text-amber-200 bg-black/45 backdrop-blur-xs px-4 py-1 rounded-xl font-display font-bold text-lg tracking-wider"
          >
            SUPER SUKA
          </motion.div>
        </>
      )}

      {!isBioSlide ? (
        <ProfileImageOrFallback
          profile={profile}
          photoSrc={photoList[slideIndex] ?? photoList[0]}
        />
      ) : (
        <div className="w-full h-full bg-[#18191d] text-white p-7 pt-16 flex flex-col justify-between">
          <div className="space-y-4">
            <p className="text-xs font-medium text-[#3390ec]">
              Tentang {profile.name}
            </p>
            <p className="text-lg leading-relaxed text-zinc-100">
              “{profile.bio}”
            </p>
            <div className="pt-4 border-t border-[#282a30] text-sm text-[#8e939c] space-y-2">
              <div className="flex items-center justify-between">
                <span>Gender</span>
                <span className="font-medium text-white">
                  {profile.gender === 'pria' ? 'Pria' : 'Wanita'}
                </span>
              </div>
              {typeof profile.distanceKm === 'number' && (
                <div className="flex items-center justify-between">
                  <span>Perkiraan Jarak</span>
                  <span className="font-medium text-white tabular-nums">
                    {profile.distanceKm} km
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className="h-24" />
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/60 to-transparent pt-16 pb-5 px-5 text-white">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight truncate">
              {profile.name},{' '}
              <span className="tabular-nums font-semibold">{profile.age}</span>
            </h2>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-zinc-200">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-zinc-300" aria-hidden="true" />
                {profile.city}
              </span>
              {typeof profile.distanceKm === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{profile.distanceKm} km</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{profile.gender === 'pria' ? 'Pria' : 'Wanita'}</span>
            </div>

            <p className="mt-1.5 text-xs text-zinc-300 line-clamp-1">
              {profile.bio}
            </p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleDetailsMobile();
            }}
            aria-label={showDetailsMobile ? 'Tutup detail profil' : 'Buka detail profil'}
            className="lg:hidden min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-sm flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            {showDetailsMobile ? (
              <ChevronDown className="w-5 h-5" />
            ) : (
              <ChevronUp className="w-5 h-5" />
            )}
          </button>
        </div>

        {showDetailsMobile && isTop && (
          <div className="lg:hidden mt-3 pt-3 border-t border-white/15 text-xs text-zinc-200">
            <p className="leading-relaxed">{profile.bio}</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function SwipeDeck({
  profiles,
  canRewind,
  canResetPasses,
  onSwipe,
  onRewind,
  onResetDeck,
  onRefresh,
  onOpenPreferences,
  onReportBlock,
  likedCount,
  matchesCount,
}: SwipeDeckProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [showDetailsMobile, setShowDetailsMobile] = useState(false);
  const [isMessageOpen, setIsMessageOpen] = useState(false);
  const [messageDraft, setMessageDraft] = useState('');

  const currentProfile = profiles[0] ?? null;

  useEffect(() => {
    setSlideIndex(0);
    setShowDetailsMobile(false);
    setIsMessageOpen(false);
    setMessageDraft('');
  }, [currentProfile?.id]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        isMessageOpen ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (!currentProfile) return;
      if (e.key === 'ArrowLeft') {
        onSwipe(currentProfile, 'pass');
      } else if (e.key === 'ArrowRight') {
        onSwipe(currentProfile, 'like');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        onSwipe(currentProfile, 'super');
      } else if ((e.key === 'z' || e.key === 'Z') && canRewind) {
        onRewind();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentProfile, canRewind, isMessageOpen, onSwipe, onRewind]);

  if (!currentProfile) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#18191d] text-[#8e939c] flex items-center justify-center mx-auto mb-5 border border-[#282a30]">
          <Users className="w-8 h-8" aria-hidden="true" />
        </div>
        <h2 className="font-display text-2xl font-bold text-white text-balance">
          Belum ada pengguna lain yang tersedia
        </h2>
        <p className="mt-2.5 text-sm text-[#8e939c] max-w-md mx-auto leading-relaxed">
          Tidak ada profil pengguna sungguhan yang cocok dengan filtermu saat ini. Coba ubah preferensi di Looking for, atau tunggu pengguna lain mendaftar.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium bg-[#3390ec] text-white hover:bg-[#2a7fd4] transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            onClick={onOpenPreferences}
            className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium border border-[#282a30] bg-[#18191d] text-zinc-200 hover:bg-[#22242a] transition-colors cursor-pointer"
          >
            Looking for
          </button>
          {canResetPasses && (
            <button
              type="button"
              onClick={onResetDeck}
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium border border-[#282a30] bg-[#18191d] text-zinc-200 hover:bg-[#22242a] transition-colors cursor-pointer"
            >
              Lihat Ulang yang Dilewati
            </button>
          )}
        </div>
      </div>
    );
  }

  const visibleStack = profiles.slice(0, 3);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-8 lg:gap-12 items-start">
        <div className="w-full max-w-[410px] mx-auto lg:mx-0">
          <div className="relative w-full aspect-[3/4] max-h-[560px]">
            <AnimatePresence initial={false}>
              {visibleStack
                .slice()
                .reverse()
                .map((profile, idx) => {
                  const stackIndex = visibleStack.length - 1 - idx;
                  const isTop = stackIndex === 0;
                  return (
                    <SwipeCard
                      key={profile.id}
                      profile={profile}
                      isTop={isTop}
                      stackIndex={stackIndex}
                      onSwipe={(action) => onSwipe(profile, action)}
                      slideIndex={isTop ? slideIndex : 0}
                      onChangeSlide={setSlideIndex}
                      showDetailsMobile={isTop && showDetailsMobile}
                      onToggleDetailsMobile={() =>
                        setShowDetailsMobile((prev) => !prev)
                      }
                      onReportBlock={() => onReportBlock(profile)}
                    />
                  );
                })}
            </AnimatePresence>
          </div>

          <div className="mt-5 flex items-center justify-center gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={onRewind}
              disabled={!canRewind}
              aria-label="Ulangi pilihan terakhir"
              title="Ulangi (Z)"
              className="w-11 h-11 rounded-full border border-[#282a30] bg-[#18191d] text-zinc-300 flex items-center justify-center shadow-sm hover:bg-[#22242a] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3390ec]"
            >
              <RotateCcw className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onSwipe(currentProfile, 'pass')}
              aria-label="Lewati profil"
              title="Lewati (Panah Kiri)"
              className="w-13 h-13 rounded-full border border-[#282a30] bg-[#18191d] text-rose-400 flex items-center justify-center shadow-sm hover:bg-rose-950/40 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <X className="w-6 h-6" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setIsMessageOpen(true)}
              aria-label="Kirim permintaan pesan"
              title="Kirim Pesan"
              className="w-12 h-12 rounded-full border border-[#3390ec]/35 bg-[#3390ec]/15 text-[#3390ec] flex items-center justify-center shadow-sm hover:bg-[#3390ec]/25 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3390ec]"
            >
              <MessageCircle className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onSwipe(currentProfile, 'super')}
              aria-label="Super suka"
              title="Super Suka (Panah Atas)"
              className="w-11 h-11 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400 flex items-center justify-center shadow-sm hover:bg-amber-500/20 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Star className="w-5 h-5 fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onSwipe(currentProfile, 'like')}
              aria-label="Suka profil"
              title="Suka (Panah Kanan)"
              className="w-13 h-13 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-900/30 hover:bg-rose-500 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <Heart className="w-6 h-6 fill-current" aria-hidden="true" />
            </button>
          </div>
        </div>

        <aside className="hidden lg:block bg-[#18191d] rounded-3xl border border-[#282a30] p-8 space-y-7">
          <div className="flex items-start justify-between gap-4 pb-6 border-b border-[#282a30]">
            <div>
              <p className="text-xs font-medium text-[#3390ec] mb-1">
                Profil Pengguna
              </p>
              <h1 className="font-display text-3xl font-bold text-white tracking-tight">
                {currentProfile.name},{' '}
                <span className="tabular-nums">{currentProfile.age}</span>
              </h1>
              <p className="mt-1.5 text-sm text-[#8e939c]">
                {currentProfile.gender === 'pria' ? 'Pria' : 'Wanita'}
                <span aria-hidden="true"> · </span>
                {currentProfile.city}
                {typeof currentProfile.distanceKm === 'number' && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      {currentProfile.distanceKm} km
                    </span>
                  </>
                )}
              </p>
            </div>
            <div className="text-right text-xs text-[#8e939c] space-y-1 shrink-0">
              <div>
                Kamu Sukai:{' '}
                <span className="font-semibold text-white tabular-nums">
                  {likedCount}
                </span>
              </div>
              <div>
                Total Match:{' '}
                <span className="font-semibold text-white tabular-nums">
                  {matchesCount}
                </span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-medium text-[#8e939c] mb-2">
              Tentang Dirinya
            </h3>
            <p className="text-base text-zinc-200 leading-relaxed max-w-[65ch]">
              {currentProfile.bio}
            </p>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsMessageOpen(true)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#3390ec] text-white text-sm font-medium hover:bg-[#2a7fd4] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Kirim Pesan ke {currentProfile.name}</span>
              </button>
              <button
                type="button"
                onClick={() => onReportBlock(currentProfile)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#2c2e35] bg-[#22242a] text-xs font-medium text-zinc-300 hover:text-rose-300 hover:bg-[#2a2d35] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Laporkan / Blokir</span>
              </button>
            </div>
            <span className="text-xs text-[#8e939c] whitespace-nowrap shrink-0">
              ← Lewati · ↑ Super · → Suka
            </span>
          </div>
        </aside>
      </div>

      {isMessageOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-msg-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setIsMessageOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const clean = messageDraft.trim();
              if (!clean) return;
              onSwipe(currentProfile, 'like', clean);
              setIsMessageOpen(false);
              setMessageDraft('');
            }}
            className="w-full sm:max-w-md bg-[#18191d] rounded-t-3xl sm:rounded-3xl border-t sm:border border-[#282a30] p-6 space-y-4"
          >
            <div className="w-10 h-1.5 bg-[#343741] rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  id="quick-msg-title"
                  className="font-display text-lg font-bold text-white"
                >
                  Kirim Pesan ke {currentProfile.name}
                </h2>
                <p className="text-xs text-[#8e939c] mt-0.5">
                  Terkirim sebagai permintaan pesan—jika sama-sama suka, pesan langsung muncul di obrolan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMessageOpen(false)}
                aria-label="Tutup"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-[#8e939c] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <textarea
              rows={3}
              maxLength={300}
              autoFocus
              value={messageDraft}
              onChange={(e) => setMessageDraft(e.target.value)}
              placeholder={`Tulis pesan pembuka untuk ${currentProfile.name}...`}
              className="w-full p-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
            />

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#8e939c] tabular-nums">
                {messageDraft.trim().length}/300
              </span>
              <button
                type="submit"
                disabled={!messageDraft.trim()}
                className="min-h-[44px] px-5 rounded-xl bg-[#3390ec] text-white text-sm font-medium hover:bg-[#2a7fd4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Kirim Suka & Pesan</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
