import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  HelpCircle,
  LocateFixed,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  Send,
  SquareUser,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { submitSupportTicket } from '../api/client';
import { BlockedUser, Gender, GeoPoint, Profile } from '../types';
import { compressImageFile } from '../utils/imageUpload';

type ProfileSection = 'edit' | 'blocked' | 'support' | 'faq' | 'privacy';

interface ProfileViewProps {
  userProfile: Profile;
  blockedUsers: BlockedUser[];
  onSaveProfile: (payload: {
    name?: string;
    age?: number;
    gender?: Gender;
    city?: string;
    bio?: string;
    photos?: string[];
    location?: GeoPoint | null;
  }) => Promise<void>;
  onOpenPreferences: () => void;
  onUnblockUser: (targetId: string) => Promise<void>;
  canResetPasses: boolean;
  onResetSwipes: () => void;
  onLogout: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

const FAQ_ITEMS = [
  {
    id: 'real-users',
    question: 'Apakah semua profil di LeoMatch adalah pengguna sungguhan?',
    answer:
      'Ya. LeoMatch tidak memakai bot atau profil palsu. Jika belum ada pengguna lain yang mendaftar atau cocok dengan filter pencarianmu, daftar Temukan, Suka, dan Obrolan akan tetap kosong.',
  },
  {
    id: 'photos-gps',
    question: 'Berapa foto yang bisa dipasang dan bagaimana cara kerja jarak km?',
    answer:
      'Kamu bisa mengunggah minimal 1 dan maksimal 3 foto profil. Jika kamu mengaktifkan Lokasi GPS saat daftar atau di Edit profile, aplikasi menghitung perkiraan jarak kilometer secara aman tanpa membagikan titik koordinat aslimu ke pengguna lain.',
  },
  {
    id: 'likes-vs-likeback',
    question: 'Apa beda "Menyukai Kamu" dan "Menyukai Balik" di menu Suka?',
    answer:
      'Tab Menyukai Kamu menampilkan orang yang mengirim suka satu arah kepadamu dan menunggu keputusanmu. Tab Menyukai Balik menampilkan orang yang lebih dulu kamu sukai lalu membalas suka hingga menjadi match.',
  },
  {
    id: 'chat-privacy',
    question: 'Kenapa di menu Obrolan hanya muncul nama lebih dulu?',
    answer:
      'Tampilan Obrolan sengaja dibuat ringkas hanya dengan nama. Kamu bisa menekan foto, nama pasangan di header obrolan, atau tombol Lihat Profil kapan saja untuk melihat foto penuh, usia, gender, kota, dan bio lengkapnya.',
  },
  {
    id: 'account-recovery',
    question: 'Apakah akun hilang jika saya keluar?',
    answer:
      'Tidak jika kamu menekan Keluar Akun—profil, match, dan obrolan tetap tersimpan dan bisa dibuka kembali lewat tab Masuk Akun menggunakan username dan PIN milikmu. Data hanya hilang permanen jika kamu memilih Hapus Profil Permanen.',
  },
];

const PRIVACY_SECTIONS = [
  {
    title: '1. Data yang Kamu Berikan',
    body: 'LeoMatch menyimpan data profil yang kamu isi (1–3 foto, nama, username, usia, gender, kota, bio, preferensi Looking for, serta koordinat GPS opsional jika kamu mengizinkannya) dan pesan ke Contact support.',
  },
  {
    title: '2. Privasi Lokasi & Visibilitas Profil',
    body: 'Koordinat GPS hanya dipakai di server untuk menghitung jarak perkiraan dalam kilometer dan mengurutkan profil terdekat. Koordinat mentahmu tidak pernah dikirim ke pengguna lain.',
  },
  {
    title: '3. Keamanan Akun, Blokir & Laporan',
    body: 'PIN keamanan di-hash di server menggunakan salt acak. Jika kamu memblokir atau melaporkan pengguna, hubungan interaksi kedua pihak diputus dan profil tersebut disembunyikan.',
  },
  {
    title: '4. Kendali Penuh & Penghapusan Data',
    body: 'Kamu bebas memperbarui foto, menghapus lokasi GPS, membuka blokir, keluar sementara (Keluar Akun), atau menghapus akun beserta seluruh datamu secara permanen lewat Hapus Profil Permanen.',
  },
];

export function ProfileView({
  userProfile,
  blockedUsers,
  onSaveProfile,
  onOpenPreferences,
  onUnblockUser,
  canResetPasses,
  onResetSwipes,
  onLogout,
  onDeleteAccount,
}: ProfileViewProps) {
  const [desktopSection, setDesktopSection] = useState<ProfileSection>('edit');
  const [mobileModalSection, setMobileModalSection] =
    useState<ProfileSection | null>(null);

  const [name, setName] = useState(userProfile.name);
  const [age, setAge] = useState(userProfile.age);
  const [gender, setGender] = useState<Gender>(userProfile.gender);
  const [city, setCity] = useState(userProfile.city);
  const [bio, setBio] = useState(userProfile.bio);
  const [photos, setPhotos] = useState<string[]>(
    userProfile.photos?.length ? userProfile.photos : [userProfile.photoUrl]
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [gpsUpdating, setGpsUpdating] = useState(false);

  const [supportTopic, setSupportTopic] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [supportError, setSupportError] = useState<string | null>(null);
  const [supportTicketId, setSupportTicketId] = useState<string | null>(null);

  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPhotos(
      userProfile.photos?.length ? userProfile.photos : [userProfile.photoUrl]
    );
  }, [userProfile.photos, userProfile.photoUrl]);

  const handleOpenSection = (section: ProfileSection) => {
    setDesktopSection(section);
    if (window.innerWidth < 1024) {
      setMobileModalSection(section);
    }
  };

  const handleAddPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = 3 - photos.length;
    if (remaining <= 0) {
      setEditError('Maksimal 3 foto profil.');
      return;
    }

    setEditError(null);
    try {
      const nextAdded: string[] = [];
      for (const file of files.slice(0, remaining)) {
        nextAdded.push(await compressImageFile(file));
      }
      const nextPhotos = [...photos, ...nextAdded].slice(0, 3);
      setPhotos(nextPhotos);
      await onSaveProfile({ photos: nextPhotos });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal menambah foto.');
    }
  };

  const handleRemovePhoto = async (index: number) => {
    if (photos.length <= 1) {
      setEditError('Minimal harus ada 1 foto profil.');
      return;
    }
    setEditError(null);
    const nextPhotos = photos.filter((_, idx) => idx !== index);
    setPhotos(nextPhotos);
    try {
      await onSaveProfile({ photos: nextPhotos });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal menghapus foto.');
    }
  };

  const handleUpdateGps = () => {
    if (!navigator.geolocation) {
      setEditError('Browser tidak mendukung akses lokasi GPS.');
      return;
    }
    setEditError(null);
    setGpsUpdating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await onSaveProfile({
            location: {
              lat: Number(pos.coords.latitude.toFixed(5)),
              lng: Number(pos.coords.longitude.toFixed(5)),
            },
          });
          setSavedNotice(true);
          setTimeout(() => setSavedNotice(false), 2000);
        } catch (err) {
          setEditError(
            err instanceof Error ? err.message : 'Gagal menyimpan lokasi.'
          );
        } finally {
          setGpsUpdating(false);
        }
      },
      () => {
        setEditError('Izin lokasi ditolak atau GPS tidak tersedia.');
        setGpsUpdating(false);
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const handleClearGps = async () => {
    setEditError(null);
    try {
      await onSaveProfile({ location: null });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal menghapus lokasi.');
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    setEditError(null);
    if (photos.length < 1 || photos.length > 3) {
      setEditError('Foto harus berjumlah 1 sampai 3.');
      return;
    }
    setIsSaving(true);
    try {
      await onSaveProfile({
        name: name.trim() || userProfile.name,
        age: Math.min(70, Math.max(18, Number(age) || userProfile.age)),
        gender,
        city: city.trim() || userProfile.city,
        bio: bio.trim() || userProfile.bio,
        photos,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitSupport = async (e: FormEvent) => {
    e.preventDefault();
    setSupportError(null);
    setSupportTicketId(null);

    const cleanTopic = supportTopic.trim();
    const cleanMsg = supportMessage.trim();
    if (cleanTopic.length < 3) {
      setSupportError('Tulis topik singkat minimal 3 karakter.');
      return;
    }
    if (cleanMsg.length < 8) {
      setSupportError('Jelaskan kendala atau pertanyaanmu minimal 8 karakter.');
      return;
    }

    setSupportSending(true);
    try {
      const res = await submitSupportTicket(cleanTopic, cleanMsg);
      setSupportTicketId(res.ticketId);
      setSupportTopic('');
      setSupportMessage('');
    } catch (err) {
      setSupportError(
        err instanceof Error ? err.message : 'Gagal mengirim pesan bantuan.'
      );
    } finally {
      setSupportSending(false);
    }
  };

  const renderSectionBody = (section: ProfileSection) => {
    if (section === 'edit') {
      return (
        <form onSubmit={handleSaveEdit} className="space-y-6">
          <div className="pb-4 border-b border-[#282a30] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Edit profile
              </h2>
              <p className="mt-1 text-sm text-[#8e939c]">
                Atur 1–3 foto profil, biodata, dan lokasi GPS kamu.
              </p>
            </div>
            {userProfile.username && (
              <span className="text-xs font-mono text-[#3390ec] shrink-0">
                @{userProfile.username}
              </span>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#8e939c]">
                Foto Profil (Min 1, Maks 3 foto)
              </span>
              <span className="text-xs font-medium text-[#3390ec] tabular-nums">
                {photos.length}/3 foto
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((slotIdx) => {
                const src = photos[slotIdx];
                if (src) {
                  return (
                    <div
                      key={slotIdx}
                      className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#2c2e35] bg-[#101114]"
                    >
                      <img
                        src={src}
                        alt={`Foto ${slotIdx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      {slotIdx === 0 && (
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/70 text-[10px] font-medium text-white">
                          Utama
                        </span>
                      )}
                      {photos.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleRemovePhoto(slotIdx)}
                          aria-label={`Hapus foto ${slotIdx + 1}`}
                          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white hover:bg-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                }

                return (
                  <button
                    key={slotIdx}
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="aspect-[3/4] rounded-2xl border-2 border-dashed border-[#343741] hover:border-[#3390ec] bg-[#22242a] flex flex-col items-center justify-center gap-1 text-[#8e939c] hover:text-white transition-colors cursor-pointer"
                  >
                    <Plus className="w-5 h-5 text-[#3390ec]" />
                    <span className="text-xs font-medium">Tambah Foto</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-medium text-[#8e939c] mb-1.5"
              >
                Nama
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
              />
            </div>

            <div>
              <label
                htmlFor="profile-age"
                className="block text-xs font-medium text-[#8e939c] mb-1.5"
              >
                Usia
              </label>
              <input
                id="profile-age"
                type="number"
                min={18}
                max={70}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#8e939c] mb-1.5">
                Gender
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGender('pria')}
                  className={`min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    gender === 'pria'
                      ? 'bg-[#3390ec] text-white'
                      : 'bg-[#22242a] text-zinc-300 hover:bg-[#2a2d35]'
                  }`}
                >
                  Pria
                </button>
                <button
                  type="button"
                  onClick={() => setGender('wanita')}
                  className={`min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    gender === 'wanita'
                      ? 'bg-[#3390ec] text-white'
                      : 'bg-[#22242a] text-zinc-300 hover:bg-[#2a2d35]'
                  }`}
                >
                  Wanita
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-city"
                className="block text-xs font-medium text-[#8e939c] mb-1.5"
              >
                Kota
              </label>
              <input
                id="profile-city"
                type="text"
                maxLength={50}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#282a30] bg-[#101114] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-white">Lokasi GPS</p>
              <p className="text-xs text-[#8e939c] mt-0.5">
                {userProfile.hasLocation
                  ? 'Aktif — jarak km & urutan terdekat aktif di Temukan'
                  : 'Belum aktif — nyalakan untuk melihat jarak km'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {userProfile.hasLocation && (
                <button
                  type="button"
                  onClick={() => void handleClearGps()}
                  className="min-h-[40px] px-3 rounded-xl border border-[#2c2e35] bg-[#22242a] text-xs font-medium text-zinc-300 hover:bg-[#2a2d35] cursor-pointer"
                >
                  Hapus
                </button>
              )}
              <button
                type="button"
                disabled={gpsUpdating}
                onClick={handleUpdateGps}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#22242a] border border-[#2c2e35] text-xs font-medium text-[#3390ec] hover:bg-[#2a2d35] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {gpsUpdating
                    ? 'Memperbarui...'
                    : userProfile.hasLocation
                    ? 'Perbarui GPS'
                    : 'Aktifkan GPS'}
                </span>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-bio"
              className="block text-xs font-medium text-[#8e939c] mb-1.5"
            >
              Jelaskan dirimu
            </label>
            <textarea
              id="profile-bio"
              rows={4}
              maxLength={300}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full p-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
            />
          </div>

          {editError && (
            <p className="text-xs font-medium text-rose-400">{editError}</p>
          )}

          <div className="pt-2 flex items-center justify-between gap-4">
            <span className="text-xs font-medium text-emerald-400 flex items-center gap-1.5">
              {savedNotice && (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Profil tersimpan</span>
                </>
              )}
            </span>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-medium bg-[#3390ec] text-white hover:bg-[#2a7fd4] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      );
    }

    if (section === 'blocked') {
      return (
        <div className="space-y-5">
          <div className="pb-4 border-b border-[#282a30]">
            <h2 className="font-display text-xl font-bold text-white">
              Pengguna Diblokir
            </h2>
            <p className="mt-1 text-sm text-[#8e939c]">
              Pengguna di daftar ini tidak dapat menemukan profilmu atau mengirim pesan.
            </p>
          </div>

          {blockedUsers.length === 0 ? (
            <div className="py-10 text-center">
              <Ban
                className="w-8 h-8 text-[#343741] mx-auto mb-3"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-zinc-200">
                Tidak ada pengguna yang diblokir
              </p>
              <p className="mt-1 text-xs text-[#8e939c]">
                Jika kamu memblokir seseorang dari Temukan atau Obrolan, daftarnya akan muncul di sini.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#25272e]">
              {blockedUsers.map((blk) => (
                <div
                  key={blk.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {blk.photoUrl ? (
                      <img
                        src={blk.photoUrl}
                        alt={blk.name}
                        className="w-11 h-11 rounded-full object-cover bg-[#22242a] shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#22242a] flex items-center justify-center text-[#8e939c] shrink-0">
                        <UserRound className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {blk.name}
                      </p>
                      <p className="text-xs text-[#8e939c]">
                        Diblokir {blk.blockedAt}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onUnblockUser(blk.id)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#22242a] text-xs font-medium text-zinc-200 hover:bg-[#2a2d35] transition-colors shrink-0 cursor-pointer"
                  >
                    Buka Blokir
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (section === 'support') {
      return (
        <form onSubmit={handleSubmitSupport} className="space-y-5">
          <div className="pb-4 border-b border-[#282a30]">
            <h2 className="font-display text-xl font-bold text-white">
              Contact support
            </h2>
            <p className="mt-1 text-sm text-[#8e939c]">
              Kirim pertanyaan, laporan bug, atau masukan langsung ke tim LeoMatch.
            </p>
          </div>

          <div>
            <label
              htmlFor="support-topic"
              className="block text-xs font-medium text-[#8e939c] mb-1.5"
            >
              Topik
            </label>
            <input
              id="support-topic"
              type="text"
              maxLength={80}
              placeholder="Contoh: Kendala obrolan atau laporkan akun"
              value={supportTopic}
              onChange={(e) => setSupportTopic(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
            />
          </div>

          <div>
            <label
              htmlFor="support-message"
              className="block text-xs font-medium text-[#8e939c] mb-1.5"
            >
              Pesan
            </label>
            <textarea
              id="support-message"
              rows={5}
              maxLength={1000}
              placeholder="Jelaskan detail kendala atau pertanyaanmu..."
              value={supportMessage}
              onChange={(e) => setSupportMessage(e.target.value)}
              className="w-full p-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
            />
          </div>

          {supportError && (
            <p className="text-xs font-medium text-rose-400">{supportError}</p>
          )}

          {supportTicketId && (
            <div className="p-3.5 rounded-xl border border-emerald-900/60 bg-emerald-950/30 text-xs text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Pesan bantuan terkirim (ID:{' '}
                <span className="font-mono font-semibold">{supportTicketId}</span>
                ).
              </span>
            </div>
          )}

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              disabled={supportSending}
              className="min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-medium bg-[#3390ec] text-white hover:bg-[#2a7fd4] disabled:opacity-50 transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{supportSending ? 'Mengirim...' : 'Kirim ke Support'}</span>
            </button>
          </div>
        </form>
      );
    }

    if (section === 'faq') {
      return (
        <div className="space-y-5">
          <div className="pb-4 border-b border-[#282a30]">
            <h2 className="font-display text-xl font-bold text-white">FAQ</h2>
            <p className="mt-1 text-sm text-[#8e939c]">
              Pertanyaan yang sering diajukan seputar cara kerja LeoMatch.
            </p>
          </div>

          <div className="divide-y divide-[#282a30]">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    aria-expanded={isOpen}
                    className="w-full min-h-[44px] flex items-center justify-between gap-4 text-left cursor-pointer group"
                  >
                    <span className="text-sm font-semibold text-white group-hover:text-[#3390ec] transition-colors">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#8e939c] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-sm text-zinc-300 leading-relaxed max-w-[65ch]">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <div className="pb-4 border-b border-[#282a30]">
          <h2 className="font-display text-xl font-bold text-white">
            Privacy policy
          </h2>
          <p className="mt-1 text-sm text-[#8e939c]">
            Ringkasan pengelolaan privasi, data profil, dan keamanan akunmu.
          </p>
        </div>

        <div className="space-y-5">
          {PRIVACY_SECTIONS.map((sec) => (
            <div key={sec.title} className="space-y-1.5">
              <h3 className="text-sm font-semibold text-white">{sec.title}</h3>
              <p className="text-sm text-zinc-300 leading-relaxed max-w-[65ch]">
                {sec.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 lg:py-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleAddPhotos}
        className="sr-only"
        id="edit-profile-photos"
      />

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-8 items-start">
        <aside className="space-y-4">
          <div className="pt-2 pb-4 flex flex-col items-center text-center">
            <button
              type="button"
              onClick={() => handleOpenSection('edit')}
              aria-label="Kelola foto profil"
              className="group relative w-24 h-24 rounded-full overflow-hidden bg-gradient-to-br from-[#3390ec] to-[#1e354d] text-white flex items-center justify-center ring-4 ring-[#18191d] shadow-md cursor-pointer"
            >
              {photos[0] ? (
                <img
                  src={photos[0]}
                  alt={name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserRound className="w-10 h-10" aria-hidden="true" />
              )}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-5 h-5 text-white" aria-hidden="true" />
              </div>
            </button>

            <h1 className="mt-4 font-display text-2xl font-bold text-white tracking-tight">
              {name}, <span className="tabular-nums font-semibold">{age}</span>
            </h1>
            <p className="mt-0.5 text-sm text-[#8e939c]">
              {city}
              {userProfile.username ? ` · @${userProfile.username}` : ''}
            </p>
          </div>

          <div className="bg-[#18191d] rounded-2xl border border-[#282a30] divide-y divide-[#25272e] overflow-hidden">
            <button
              type="button"
              onClick={() => handleOpenSection('edit')}
              className={`w-full min-h-[56px] px-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                desktopSection === 'edit'
                  ? 'lg:bg-[#22242a]'
                  : 'hover:bg-[#22242a]/70'
              }`}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <SquareUser
                  className="w-5 h-5 text-[#8e939c] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-zinc-100 truncate">
                  Edit profile
                </span>
              </span>
              <ChevronRight
                className="w-4 h-4 text-[#6d727c] shrink-0"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={onOpenPreferences}
              className="w-full min-h-[56px] px-4 flex items-center justify-between gap-3 text-left hover:bg-[#22242a]/70 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <Search
                  className="w-5 h-5 text-[#8e939c] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-zinc-100 truncate">
                  Looking for
                </span>
              </span>
              <ChevronRight
                className="w-4 h-4 text-[#6d727c] shrink-0"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => handleOpenSection('blocked')}
              className={`w-full min-h-[56px] px-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                desktopSection === 'blocked'
                  ? 'lg:bg-[#22242a]'
                  : 'hover:bg-[#22242a]/70'
              }`}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <Ban
                  className="w-5 h-5 text-[#8e939c] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-zinc-100 truncate">
                  Pengguna Diblokir
                </span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {blockedUsers.length > 0 && (
                  <span className="text-xs font-semibold tabular-nums text-[#8e939c]">
                    {blockedUsers.length}
                  </span>
                )}
                <ChevronRight
                  className="w-4 h-4 text-[#6d727c]"
                  aria-hidden="true"
                />
              </span>
            </button>
          </div>

          <div className="bg-[#18191d] rounded-2xl border border-[#282a30] divide-y divide-[#25272e] overflow-hidden">
            <button
              type="button"
              onClick={() => handleOpenSection('support')}
              className={`w-full min-h-[56px] px-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                desktopSection === 'support'
                  ? 'lg:bg-[#22242a]'
                  : 'hover:bg-[#22242a]/70'
              }`}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <Send
                  className="w-5 h-5 text-[#8e939c] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-zinc-100 truncate">
                  Contact support
                </span>
              </span>
              <ChevronRight
                className="w-4 h-4 text-[#6d727c] shrink-0"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => handleOpenSection('faq')}
              className={`w-full min-h-[56px] px-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                desktopSection === 'faq'
                  ? 'lg:bg-[#22242a]'
                  : 'hover:bg-[#22242a]/70'
              }`}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <HelpCircle
                  className="w-5 h-5 text-[#8e939c] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-zinc-100 truncate">
                  FAQ
                </span>
              </span>
              <ChevronRight
                className="w-4 h-4 text-[#6d727c] shrink-0"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => handleOpenSection('privacy')}
              className={`w-full min-h-[56px] px-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                desktopSection === 'privacy'
                  ? 'lg:bg-[#22242a]'
                  : 'hover:bg-[#22242a]/70'
              }`}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <FileText
                  className="w-5 h-5 text-[#8e939c] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-zinc-100 truncate">
                  Privacy policy
                </span>
              </span>
              <ChevronRight
                className="w-4 h-4 text-[#6d727c] shrink-0"
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="bg-[#18191d] rounded-2xl border border-[#282a30] divide-y divide-[#25272e] overflow-hidden">
            {canResetPasses && (
              <button
                type="button"
                onClick={onResetSwipes}
                className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 text-left hover:bg-[#22242a]/70 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3.5 min-w-0">
                  <RotateCcw
                    className="w-5 h-5 text-[#8e939c] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium text-zinc-100 truncate">
                    Lihat Ulang yang Dilewati
                  </span>
                </span>
                <ChevronRight
                  className="w-4 h-4 text-[#6d727c] shrink-0"
                  aria-hidden="true"
                />
              </button>
            )}

            <button
              type="button"
              onClick={() => void onLogout()}
              className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 text-left hover:bg-[#22242a]/70 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <LogOut
                  className="w-5 h-5 text-[#8e939c] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-zinc-100 truncate">
                  Keluar Akun
                </span>
              </span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 text-left hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3.5 min-w-0">
                  <Trash2
                    className="w-5 h-5 text-rose-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium text-rose-400 truncate">
                    Hapus Profil Permanen
                  </span>
                </span>
              </button>
            ) : (
              <div className="p-4 bg-rose-950/20 space-y-2.5">
                <p className="text-xs text-rose-200 leading-relaxed">
                  Semua foto, suka, match, dan obrolan akan dihapus permanen. Yakin lanjutkan?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] rounded-xl bg-[#22242a] text-xs font-medium text-zinc-200 hover:bg-[#2a2d35] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteAccount()}
                    className="min-h-[40px] rounded-xl bg-rose-600 text-xs font-medium text-white hover:bg-rose-500 cursor-pointer"
                  >
                    Ya, Hapus
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>

        <section className="hidden lg:block bg-[#18191d] rounded-3xl border border-[#282a30] p-8">
          {renderSectionBody(desktopSection)}
        </section>
      </div>

      {mobileModalSection && (
        <div
          role="dialog"
          aria-modal="true"
          className="lg:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center"
        >
          <div className="w-full max-h-[88dvh] overflow-y-auto bg-[#18191d] rounded-t-3xl border-t border-[#282a30] p-5 pb-8">
            <div className="w-10 h-1.5 bg-[#343741] rounded-full mx-auto mb-3" />
            <div className="flex justify-end -mt-2 mb-1">
              <button
                type="button"
                onClick={() => setMobileModalSection(null)}
                aria-label="Tutup panel"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-[#8e939c] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSectionBody(mobileModalSection)}
          </div>
        </div>
      )}
    </div>
  );
}
