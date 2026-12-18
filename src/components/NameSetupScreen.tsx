import React, { useState } from "react";
import { ArrowRight, LogOut, UserCheck } from "lucide-react";
import type { UserProfile } from "../types";

interface NameSetupScreenProps {
  user: UserProfile;
  saving: boolean;
  error: string;
  onCompleteName: (fullName: string) => Promise<void>;
  onSignOut: () => void;
}

export const NameSetupScreen: React.FC<NameSetupScreenProps> = ({
  user,
  saving,
  error,
  onCompleteName,
  onSignOut,
}) => {
  const [fullName, setFullName] = useState(user.name || "");
  const [localError, setLocalError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = fullName.replace(/\s+/g, " ").trim();
    if (cleaned.length < 2) {
      setLocalError("تکایە ناوی تەواوی خۆت بنووسە (لانیکەم ٢ پیت).");
      return;
    }
    if (cleaned.length > 80) {
      setLocalError("ناوی تەواو نابێت لە ٨٠ پیت زیاتر بێت.");
      return;
    }
    setLocalError("");
    await onCompleteName(cleaned);
  };

  const displayError = localError || error;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-md mx-auto">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              {user.photoUrl ? (
                <img
                  src={user.photoUrl}
                  alt={user.email}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-blue-700 text-white text-sm font-bold flex items-center justify-center shrink-0">
                  {user.avatarInitials}
                </div>
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <UserCheck className="w-3.5 h-3.5" />
                  هەژماری گووگڵ پشتڕاست کراوە
                </span>
                <div dir="ltr" className="text-xs font-medium text-slate-700 truncate text-right">
                  {user.email}
                </div>
                <div dir="ltr" className="text-[11px] font-mono text-slate-500 text-right">
                  {user.studentId}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              disabled={saving}
              className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>چوونەدەرەوە</span>
            </button>
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">
              بەخێربێیت! ناوی تەواوت بنووسە
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              ئەم ناوە لە پۆلەکان، ئەنجامی وانەکان و ئەرکی ماڵەوەدا بۆ مامۆستا و هاوپۆلەکانت دەردەکەوێت. دواتر دەتوانیت لە ناو ئەپەکەدا بیگۆڕیت.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="onboarding-full-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                ناوی تەواو
              </label>
              <input
                id="onboarding-full-name"
                type="text"
                autoFocus
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="بۆ نموونە: سۆران ئەحمەد"
                className="w-full h-12 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            {displayError && (
              <p className="text-xs font-medium text-red-600" role="alert">
                {displayError}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>{saving ? "پاشەکەوت دەکرێت..." : "تەواوکردن و چوونەژوورەوە"}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
