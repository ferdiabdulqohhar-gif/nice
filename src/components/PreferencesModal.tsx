import { useState } from 'react';
import { X } from 'lucide-react';
import { Gender, Preferences } from '../types';

interface PreferencesModalProps {
  isOpen: boolean;
  preferences: Preferences;
  onClose: () => void;
  onApply: (next: Preferences) => void;
}

export function PreferencesModal({
  isOpen,
  preferences,
  onClose,
  onApply,
}: PreferencesModalProps) {
  const [draft, setDraft] = useState<Preferences>(preferences);

  if (!isOpen) return null;

  const genderOptions: { id: 'semua' | Gender; label: string }[] = [
    { id: 'semua', label: 'Semua' },
    { id: 'wanita', label: 'Wanita' },
    { id: 'pria', label: 'Pria' },
  ];

  const hasDistanceLimit = draft.maxDistanceKm !== null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pref-title"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-[#18191d] rounded-t-3xl sm:rounded-3xl border-t sm:border border-[#282a30] p-6 space-y-6">
        <div className="w-10 h-1.5 bg-[#343741] rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <h2
            id="pref-title"
            className="font-display text-xl font-bold text-white"
          >
            Looking for
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup preferensi"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-[#8e939c] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <span className="block text-xs font-medium text-[#8e939c] mb-2">
            Tampilkan Profil
          </span>
          <div className="grid grid-cols-3 gap-2">
            {genderOptions.map((opt) => {
              const active = draft.showGender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft({ ...draft, showGender: opt.id })}
                  className={`min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#3390ec] text-white'
                      : 'bg-[#22242a] text-zinc-300 hover:bg-[#2a2d35]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-[#8e939c]">Rentang Usia</span>
            <span className="text-white tabular-nums">
              {draft.minAge} – {draft.maxAge} tahun
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <label
                htmlFor="min-age"
                className="block text-[11px] text-[#8e939c] mb-1"
              >
                Minimal
              </label>
              <input
                id="min-age"
                type="range"
                min={18}
                max={45}
                value={draft.minAge}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDraft({
                    ...draft,
                    minAge: val,
                    maxAge: Math.max(val, draft.maxAge),
                  });
                }}
                className="w-full accent-[#3390ec] cursor-pointer"
              />
            </div>
            <div>
              <label
                htmlFor="max-age"
                className="block text-[11px] text-[#8e939c] mb-1"
              >
                Maksimal
              </label>
              <input
                id="max-age"
                type="range"
                min={18}
                max={70}
                value={draft.maxAge}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDraft({
                    ...draft,
                    maxAge: val,
                    minAge: Math.min(val, draft.minAge),
                  });
                }}
                className="w-full accent-[#3390ec] cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-[#8e939c]">Jarak Maksimal</span>
            <span className="text-white tabular-nums">
              {hasDistanceLimit ? `Maks ${draft.maxDistanceKm} km` : 'Semua Jarak'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDraft({ ...draft, maxDistanceKm: null })}
              className={`min-h-[40px] rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                !hasDistanceLimit
                  ? 'bg-[#3390ec] text-white'
                  : 'bg-[#22242a] text-zinc-300 hover:bg-[#2a2d35]'
              }`}
            >
              Semua Jarak
            </button>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  maxDistanceKm: draft.maxDistanceKm ?? 50,
                })
              }
              className={`min-h-[40px] rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                hasDistanceLimit
                  ? 'bg-[#3390ec] text-white'
                  : 'bg-[#22242a] text-zinc-300 hover:bg-[#2a2d35]'
              }`}
            >
              Batasi Radius
            </button>
          </div>

          {hasDistanceLimit && (
            <div className="pt-1">
              <input
                id="max-distance"
                type="range"
                min={5}
                max={200}
                step={5}
                aria-label="Jarak maksimal dalam kilometer"
                value={draft.maxDistanceKm ?? 50}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    maxDistanceKm: Number(e.target.value),
                  })
                }
                className="w-full accent-[#3390ec] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-[#8e939c] tabular-nums mt-1">
                <span>5 km</span>
                <span>200 km</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() =>
              setDraft({
                showGender: 'semua',
                minAge: 18,
                maxAge: 45,
                maxDistanceKm: null,
              })
            }
            className="min-h-[44px] px-4 rounded-xl border border-[#2c2e35] bg-[#22242a] text-sm font-medium text-zinc-200 hover:bg-[#2a2d35] transition-colors cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="flex-1 min-h-[44px] px-5 rounded-xl bg-[#3390ec] text-white text-sm font-medium hover:bg-[#2a7fd4] transition-colors cursor-pointer"
          >
            Terapkan Filter
          </button>
        </div>
      </div>
    </div>
  );
}
