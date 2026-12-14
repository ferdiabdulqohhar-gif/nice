import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  LocateFixed,
  LogIn,
  Plus,
  UserRound,
  X,
} from 'lucide-react';
import { Gender, GeoPoint } from '../types';
import { compressImageFile } from '../utils/imageUpload';

interface OnboardingViewProps {
  onRegister: (payload: {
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
  }) => Promise<void>;
  onLogin: (payload: { username: string; pin: string }) => Promise<void>;
}

type AuthMode = 'register' | 'login';

export function OnboardingView({ onRegister, onLogin }: OnboardingViewProps) {
  const [mode, setMode] = useState<AuthMode>('register');

  // Login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);

  // Register state
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [showRegPin, setShowRegPin] = useState(false);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [showGender, setShowGender] = useState<'semua' | Gender | ''>('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [location, setLocation] = useState<GeoPoint | undefined>(undefined);
  const [locLoading, setLocLoading] = useState(false);
  const [locNotice, setLocNotice] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = 3 - photos.length;
    if (remaining <= 0) {
      setError('Maksimal 3 foto profil.');
      return;
    }

    setError(null);
    setIsUploading(true);
    try {
      const toProcess = files.slice(0, remaining);
      const compressedList: string[] = [];
      for (const file of toProcess) {
        const compressed = await compressImageFile(file);
        compressedList.push(compressed);
      }
      setPhotos((prev) => [...prev, ...compressedList].slice(0, 3));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memproses foto profil.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setError('Browser ini tidak mendukung akses lokasi GPS.');
      return;
    }
    setError(null);
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setLocNotice('Lokasi GPS aktif');
        setLocLoading(false);
      },
      () => {
        setError('Izin lokasi ditolak atau gagal membaca GPS.');
        setLocLoading(false);
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUser = loginUsername.trim().replace(/^@+/, '').toLowerCase();
    const cleanPin = loginPin.trim();
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
      setError('Username harus 3–24 karakter (huruf kecil, angka, atau _).');
      return;
    }
    if (cleanPin.length < 4) {
      setError('Masukkan PIN keamanan minimal 4 karakter.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onLogin({ username: cleanUser, pin: cleanPin });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke akun.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUser = username.trim().replace(/^@+/, '').toLowerCase();
    const cleanPin = pin.trim();
    const trimmedName = name.trim();
    const numericAge = Number(age);
    const trimmedCity = city.trim();
    const trimmedBio = bio.trim();

    if (photos.length < 1 || photos.length > 3) {
      setError('Unggah minimal 1 foto dan maksimal 3 foto profil.');
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
      setError(
        'Username harus 3–24 karakter (huruf kecil, angka, atau garis bawah _).'
      );
      return;
    }
    if (cleanPin.length < 4 || cleanPin.length > 20) {
      setError('PIN keamanan harus 4–20 karakter.');
      return;
    }
    if (trimmedName.length < 2) {
      setError('Masukkan nama panggilan minimal 2 huruf.');
      return;
    }
    if (!Number.isFinite(numericAge) || numericAge < 18 || numericAge > 70) {
      setError('Usia harus berada di antara 18 sampai 70 tahun.');
      return;
    }
    if (!gender) {
      setError('Pilih gender kamu.');
      return;
    }
    if (!showGender) {
      setError('Pilih preferensi gender yang ingin kamu lihat.');
      return;
    }
    if (trimmedCity.length < 2) {
      setError('Masukkan nama kota tempat tinggalmu.');
      return;
    }
    if (trimmedBio.length < 4) {
      setError('Tuliskan penjelasan singkat tentang dirimu.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onRegister({
        username: cleanUser,
        pin: cleanPin,
        name: trimmedName,
        age: Math.round(numericAge),
        gender,
        showGender,
        city: trimmedCity,
        bio: trimmedBio,
        photos,
        location,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mendaftar. Coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#0e0f12] flex flex-col">
      <header className="border-b border-[#282a30] bg-[#18191d]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <span className="font-display text-xl font-bold tracking-tight text-white">
            LeoMatch
          </span>
          <span className="text-xs text-[#8e939c]">
            {mode === 'register' ? 'Buat Profil Baru' : 'Masuk Akun'}
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-10">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-[1fr_460px] gap-8 lg:gap-12 items-center">
          <div className="space-y-4 text-center lg:text-left">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white text-balance">
              Kenalan baru dimulai dari profil yang jujur.
            </h1>
            <p className="text-sm sm:text-base text-[#8e939c] max-w-md mx-auto lg:mx-0 leading-relaxed">
              Isi data singkat dirimu, unggah 1–3 foto terbaikmu, dan simpan username serta PIN agar kamu bisa masuk kembali kapan saja.
            </p>
            <div className="hidden lg:block pt-2 text-xs text-[#8e939c]">
              1–3 Foto · Lokasi Terdekat · Tanpa Profil Palsu
            </div>
          </div>

          <div className="bg-[#18191d] rounded-3xl border border-[#282a30] p-5 sm:p-7 shadow-sm space-y-5">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#101114] border border-[#282a30]">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`min-h-[42px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#3390ec] text-white'
                    : 'text-[#8e939c] hover:text-white'
                }`}
              >
                Daftar Baru
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`min-h-[42px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#3390ec] text-white'
                    : 'text-[#8e939c] hover:text-white'
                }`}
              >
                Masuk Akun
              </button>
            </div>

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-medium text-[#8e939c] mb-1.5"
                  >
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoCapitalize="none"
                    autoComplete="username"
                    placeholder="Contoh: melvyn_18"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-pin"
                    className="block text-xs font-medium text-[#8e939c] mb-1.5"
                  >
                    PIN Keamanan
                  </label>
                  <div className="relative">
                    <input
                      id="login-pin"
                      type={showLoginPin ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Masukkan PIN kamu"
                      value={loginPin}
                      onChange={(e) => setLoginPin(e.target.value)}
                      className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPin((v) => !v)}
                      aria-label={showLoginPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#8e939c] hover:text-white cursor-pointer"
                    >
                      {showLoginPin ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-rose-400">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-[#3390ec] text-white text-sm font-semibold hover:bg-[#2a7fd4] disabled:opacity-50 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{isSubmitting ? 'Memeriksa...' : 'Masuk'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileChange}
                    className="sr-only"
                    id="onboarding-photos"
                  />
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-[#8e939c]">
                      Foto Profil (Min 1, Maks 3 foto)
                    </span>
                    <span className="text-xs text-[#3390ec] tabular-nums font-medium">
                      {photos.length}/3 foto
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {[0, 1, 2].map((slotIdx) => {
                      const src = photos[slotIdx];
                      if (src) {
                        return (
                          <div
                            key={slotIdx}
                            className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#343741] bg-[#101114]"
                          >
                            <img
                              src={src}
                              alt={`Foto profil ${slotIdx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            {slotIdx === 0 && (
                              <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/70 text-[10px] font-medium text-white">
                                Utama
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(slotIdx)}
                              aria-label={`Hapus foto ${slotIdx + 1}`}
                              className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 text-white hover:bg-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={slotIdx}
                          type="button"
                          disabled={isUploading}
                          onClick={() => fileInputRef.current?.click()}
                          className="aspect-[3/4] rounded-2xl border-2 border-dashed border-[#343741] hover:border-[#3390ec] bg-[#22242a] flex flex-col items-center justify-center gap-1 text-[#8e939c] hover:text-white transition-colors cursor-pointer"
                        >
                          <Plus className="w-5 h-5 text-[#3390ec]" />
                          <span className="text-[11px] font-medium">
                            {isUploading && slotIdx === photos.length
                              ? 'Memuat...'
                              : slotIdx === 0
                              ? 'Foto Utama'
                              : `Foto ${slotIdx + 1}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-username"
                      className="block text-xs font-medium text-[#8e939c] mb-1.5"
                    >
                      Username (untuk login)
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      autoCapitalize="none"
                      maxLength={24}
                      placeholder="Contoh: leo_24"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-pin"
                      className="block text-xs font-medium text-[#8e939c] mb-1.5"
                    >
                      PIN Keamanan (4–20)
                    </label>
                    <div className="relative">
                      <input
                        id="reg-pin"
                        type={showRegPin ? 'text' : 'password'}
                        maxLength={20}
                        placeholder="Buat PIN"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPin((v) => !v)}
                        aria-label={showRegPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[36px] flex items-center justify-center text-[#8e939c] hover:text-white cursor-pointer"
                      >
                        {showRegPin ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_105px] gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-xs font-medium text-[#8e939c] mb-1.5"
                    >
                      Nama
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      maxLength={40}
                      placeholder="Nama panggilanmu"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-age"
                      className="block text-xs font-medium text-[#8e939c] mb-1.5"
                    >
                      Usia
                    </label>
                    <input
                      id="reg-age"
                      type="number"
                      min={18}
                      max={70}
                      placeholder="24"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white tabular-nums placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                      htmlFor="reg-city"
                      className="block text-xs font-medium text-[#8e939c] mb-1.5"
                    >
                      Kota
                    </label>
                    <input
                      id="reg-city"
                      type="text"
                      maxLength={50}
                      placeholder="Contoh: Jakarta"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#282a30] bg-[#101114] px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-200">
                      Lokasi GPS (Opsional)
                    </p>
                    <p className="text-[11px] text-[#8e939c] truncate">
                      {locNotice || 'Untuk menampilkan jarak km & profil terdekat'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={locLoading}
                    onClick={handleCaptureGps}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-medium transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                      location
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-[#22242a] text-zinc-200 hover:bg-[#2a2d35]'
                    }`}
                  >
                    {location ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {locLoading
                        ? 'Mencari...'
                        : location
                        ? 'Aktif'
                        : 'Ambil Lokasi'}
                    </span>
                  </button>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#8e939c] mb-1.5">
                    Preferensi Gender (Ingin Melihat)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'wanita', label: 'Wanita' },
                        { id: 'pria', label: 'Pria' },
                        { id: 'semua', label: 'Semua' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setShowGender(opt.id)}
                        className={`min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                          showGender === opt.id
                            ? 'bg-[#3390ec] text-white'
                            : 'bg-[#22242a] text-zinc-300 hover:bg-[#2a2d35]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-bio"
                    className="block text-xs font-medium text-[#8e939c] mb-1.5"
                  >
                    Jelaskan dirimu
                  </label>
                  <textarea
                    id="reg-bio"
                    rows={2}
                    maxLength={300}
                    placeholder="Ceritakan sedikit tentang keseharian atau hal yang kamu suka..."
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full p-3 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-rose-400">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || isUploading}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-[#3390ec] text-white text-sm font-semibold hover:bg-[#2a7fd4] disabled:opacity-50 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserRound className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isSubmitting ? 'Mendaftarkan...' : 'Daftar & Masuk'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
