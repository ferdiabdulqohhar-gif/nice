import { FormEvent, useState } from 'react';
import { Ban, Flag, ShieldAlert, X } from 'lucide-react';
import { Profile, ReportReason } from '../types';

interface ReportBlockModalProps {
  target: Profile | null;
  onClose: () => void;
  onReport: (
    targetId: string,
    reason: ReportReason,
    details?: string,
    alsoBlock?: boolean
  ) => Promise<void>;
  onBlockOnly: (targetId: string) => Promise<void>;
}

const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'foto_palsu', label: 'Foto palsu / identitas tidak asli' },
  { id: 'spam', label: 'Spam, promosi, atau tautan mencurigakan' },
  { id: 'pelecehan', label: 'Pelecehan atau perilaku tidak pantas' },
  { id: 'di_bawah_umur', label: 'Diduga di bawah umur (di bawah 18 tahun)' },
  { id: 'lainnya', label: 'Alasan lainnya' },
];

export function ReportBlockModal({
  target,
  onClose,
  onReport,
  onBlockOnly,
}: ReportBlockModalProps) {
  const [reason, setReason] = useState<ReportReason>('foto_palsu');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!target) return null;

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onReport(target.id, reason, details.trim() || undefined, true);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBlockOnly = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onBlockOnly(target.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memblokir pengguna.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-block-title"
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmitReport}
        className="w-full sm:max-w-md bg-[#18191d] rounded-t-3xl sm:rounded-3xl border-t sm:border border-[#282a30] p-6 space-y-4"
      >
        <div className="w-10 h-1.5 bg-[#343741] rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="report-block-title"
                className="font-display text-lg font-bold text-white"
              >
                Laporkan atau Blokir {target.name}
              </h2>
              <p className="text-xs text-[#8e939c]">
                Pengguna yang diblokir tidak akan muncul lagi untukmu.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#8e939c] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-[#8e939c] mb-1.5">
            Pilih alasan laporan
          </legend>
          {REPORT_REASONS.map((opt) => {
            const active = reason === opt.id;
            return (
              <label
                key={opt.id}
                className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm transition-colors cursor-pointer ${
                  active
                    ? 'border-[#3390ec] bg-[#3390ec]/10 text-white'
                    : 'border-[#282a30] bg-[#101114] text-zinc-300 hover:bg-[#22242a]'
                }`}
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={opt.id}
                  checked={active}
                  onChange={() => setReason(opt.id)}
                  className="accent-[#3390ec]"
                />
                <span>{opt.label}</span>
              </label>
            );
          })}
        </fieldset>

        <div>
          <label
            htmlFor="report-details"
            className="block text-xs font-medium text-[#8e939c] mb-1.5"
          >
            Detail tambahan (opsional)
          </label>
          <textarea
            id="report-details"
            rows={2}
            maxLength={300}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Tambahkan keterangan singkat bila perlu..."
            className="w-full p-3 rounded-xl border border-[#2c2e35] bg-[#101114] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#3390ec]"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-400">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleBlockOnly()}
            className="min-h-[44px] px-4 rounded-xl border border-[#2c2e35] bg-[#22242a] text-sm font-medium text-zinc-200 hover:bg-[#2a2d35] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Ban className="w-4 h-4" aria-hidden="true" />
            <span>Blokir Saja</span>
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-sm font-medium hover:bg-rose-500 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Flag className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Memproses...' : 'Laporkan & Blokir'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
