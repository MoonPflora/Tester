import React, { useEffect, useState } from "react";
import { Check, Loader2, X } from "lucide-react";

interface EditNameModalProps {
  isOpen: boolean;
  currentName: string;
  onClose: () => void;
  onSaveName: (fullName: string) => Promise<void>;
}

export const EditNameModal: React.FC<EditNameModalProps> = ({
  isOpen,
  currentName,
  onClose,
  onSaveName,
}) => {
  const [nameInput, setNameInput] = useState(currentName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setNameInput(currentName);
      setError("");
    }
  }, [isOpen, currentName]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.replace(/\s+/g, " ").trim();
    if (cleaned.length < 2) {
      setError("تکایە ناوی تەواوت بنووسە (لانیکەم ٢ پیت).");
      return;
    }
    if (cleaned.length > 80) {
      setError("ناوی تەواو نابێت لە ٨٠ پیت زیاتر بێت.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await onSaveName(cleaned);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "نەتوانرا ناوەکە نوێ بکرێتەوە. تکایە دووبارە هەوڵ بدە."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-name-modal-title"
    >
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="edit-name-modal-title"
            className="text-base font-bold text-slate-900"
          >
            گۆڕینی ناوی تەواو
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="داخستن"
            className="w-9 h-9 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          ناوە نوێیەکەت دەستبەجێ لە هەموو پۆلەکان، وانەکان و ئەرکی ماڵەوەدا نوێ دەبێتەوە.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="edit-full-name-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              ناوی تەواوی نوێ
            </label>
            <input
              id="edit-full-name-input"
              type="text"
              autoFocus
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="بۆ نموونە: سۆران ئەحمەد"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              پاشگەزبوونەوە
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>پاشەکەوت دەکرێت...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>پاشەکەوتکردن</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
