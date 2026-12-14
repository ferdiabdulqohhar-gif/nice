import { useState } from 'react';
import { Heart, MapPin, MessageCircle, UserRound, X } from 'lucide-react';
import { MatchRecord, Profile } from '../types';

interface LikesInboxProps {
  incomingLikes: Profile[];
  likedBackMatches: MatchRecord[];
  onAcceptLike: (profile: Profile) => void;
  onPassLike: (profile: Profile) => void;
  onOpenChat: (matchId: string) => void;
  onGoDiscover: () => void;
}

type LikesSubTab = 'incoming' | 'liked_back';

function LikeAvatarCarousel({ profile }: { profile: Profile }) {
  const [idx, setIdx] = useState(0);
  const [imgError, setImgError] = useState(false);

  const photos =
    profile.photos && profile.photos.length > 0
      ? profile.photos
      : profile.photoUrl
      ? [profile.photoUrl]
      : [];
  const activeSrc = photos[idx] ?? photos[0];

  if (!activeSrc || imgError) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#2b5278] via-[#18191d] to-[#0e0f12] flex flex-col items-center justify-center p-4 text-center text-white">
        <UserRound className="w-8 h-8 text-white/80 mb-2" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      <img
        src={activeSrc}
        alt={`Foto profil ${profile.name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover"
      />
      {photos.length > 1 && (
        <>
          <div className="absolute top-2.5 left-3 right-3 z-20 flex gap-1 pointer-events-none">
            {photos.map((_, pIdx) => (
              <div
                key={pIdx}
                className={`flex-1 h-1 rounded-full ${
                  pIdx === idx ? 'bg-white' : 'bg-white/35'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            aria-label={`Lihat foto berikutnya dari ${profile.name}`}
            onClick={() => {
              setImgError(false);
              setIdx((curr) => (curr + 1) % photos.length);
            }}
            className="absolute inset-0 z-10 cursor-pointer focus:outline-none"
          />
        </>
      )}
    </div>
  );
}

function ProfileMetaRow({ profile }: { profile: Profile }) {
  return (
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
  );
}

export function LikesInbox({
  incomingLikes,
  likedBackMatches,
  onAcceptLike,
  onPassLike,
  onOpenChat,
  onGoDiscover,
}: LikesInboxProps) {
  const [subTab, setSubTab] = useState<LikesSubTab>('incoming');

  const tabs: { id: LikesSubTab; label: string; count: number }[] = [
    { id: 'incoming', label: 'Menyukai Kamu', count: incomingLikes.length },
    { id: 'liked_back', label: 'Menyukai Balik', count: likedBackMatches.length },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 lg:py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#282a30]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Aktivitas Suka
          </h1>
          <p className="mt-1 text-sm text-[#8e939c]">
            Kelola suka masuk dan orang yang menyukai balik kamu.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoDiscover}
          className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium border border-[#282a30] bg-[#18191d] text-zinc-200 hover:bg-[#22242a] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          Kembali ke Temukan
        </button>
      </div>

      <div className="mt-5 inline-flex flex-wrap items-center gap-1 p-1 bg-[#18191d] rounded-2xl border border-[#282a30]">
        {tabs.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                active
                  ? 'bg-[#252830] text-white'
                  : 'text-[#8e939c] hover:text-zinc-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`tabular-nums text-xs ${
                  active ? 'text-[#3390ec] font-semibold' : 'text-zinc-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {subTab === 'incoming' &&
        (incomingLikes.length === 0 ? (
          <div className="py-16 text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#18191d] border border-[#282a30] text-[#3390ec] flex items-center justify-center mx-auto mb-4">
              <Heart className="w-7 h-7" aria-hidden="true" />
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              Belum ada yang menyukai profilmu
            </h2>
            <p className="mt-2 text-sm text-[#8e939c] leading-relaxed">
              Pengguna yang menekan Suka pada profilmu akan muncul di sini supaya kamu bisa membalasnya.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {incomingLikes.map((profile) => (
              <article
                key={profile.id}
                className="rounded-3xl overflow-hidden bg-[#18191d] border border-[#282a30] flex flex-col"
              >
                <div className="relative aspect-[3/4] bg-[#101114]">
                  <LikeAvatarCarousel profile={profile} />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-14 pb-4 px-4 text-white">
                    <h2 className="font-display text-xl font-bold tracking-tight">
                      {profile.name},{' '}
                      <span className="tabular-nums font-semibold">
                        {profile.age}
                      </span>
                    </h2>
                    <ProfileMetaRow profile={profile} />
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-[#3390ec] mb-1">
                      Menyukai profilmu
                    </p>
                    <p className="text-sm text-zinc-300 line-clamp-2 leading-relaxed">
                      {profile.bio}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => onPassLike(profile)}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[#282a30] bg-[#22242a] text-sm font-medium text-zinc-300 hover:bg-[#2a2d35] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                      <span>Lewati</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAcceptLike(profile)}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-rose-600 text-white text-sm font-medium hover:bg-rose-500 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
                      <span>Balas Suka</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ))}

      {subTab === 'liked_back' &&
        (likedBackMatches.length === 0 ? (
          <div className="py-16 text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#18191d] border border-[#282a30] text-[#3390ec] flex items-center justify-center mx-auto mb-4">
              <MessageCircle className="w-7 h-7" aria-hidden="true" />
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              Belum ada yang menyukai balik
            </h2>
            <p className="mt-2 text-sm text-[#8e939c] leading-relaxed">
              Saat orang yang kamu sukai duluan menekan Suka balik padamu, mereka akan muncul di sini.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {likedBackMatches.map((match) => (
              <article
                key={match.matchId}
                className="rounded-3xl overflow-hidden bg-[#18191d] border border-[#282a30] flex flex-col"
              >
                <div className="relative aspect-[3/4] bg-[#101114]">
                  <LikeAvatarCarousel profile={match.profile} />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-14 pb-4 px-4 text-white">
                    <h2 className="font-display text-xl font-bold tracking-tight">
                      {match.profile.name},{' '}
                      <span className="tabular-nums font-semibold">
                        {match.profile.age}
                      </span>
                    </h2>
                    <ProfileMetaRow profile={match.profile} />
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-emerald-400 mb-1">
                      Menyukai balik kamu · {match.matchedAt}
                    </p>
                    <p className="text-sm text-zinc-300 line-clamp-2 leading-relaxed">
                      {match.profile.bio}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenChat(match.matchId)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#3390ec] text-white text-sm font-medium hover:bg-[#2a7fd4] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Buka Obrolan</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        ))}

    </div>
  );
}
