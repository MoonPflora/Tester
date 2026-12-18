import React from "react";
import { BookOpenCheck, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { PWAInstallButton } from "./PWAInstallButton";

interface GoogleSignInScreenProps {
  pendingRoomCode: string | null;
  loading: boolean;
  error: string;
  onGoogleSignIn: () => void;
}

export const GoogleSignInScreen: React.FC<GoogleSignInScreenProps> = ({
  pendingRoomCode,
  loading,
  error,
  onGoogleSignIn,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-md mx-auto">
        <div className="mb-8 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-700 text-white mb-4 shadow-sm">
            <BookOpenCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            ClassPulse
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            بە هەژماری ڕاستەقینەی گووگڵەکەت بچۆ ژوورەوە بۆ دروستکردنی پۆل یان بەشداریکردن بە کۆد و بەستەر.
          </p>
          <div className="mt-4 flex justify-center">
            <PWAInstallButton />
          </div>
        </div>

        {pendingRoomCode && (
          <div className="mb-5 rounded-2xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-900 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-blue-700 shrink-0" />
            <div>
              <span className="font-semibold">بانگهێشتی پۆل دۆزرایەوە: </span>
              <span dir="ltr" className="font-mono font-semibold inline-block">
                {pendingRoomCode}
              </span>
              <p className="text-xs text-blue-800 mt-0.5">
                بە گووگڵ بچۆ ژوورەوە بۆ چوونە ناو پۆلەکە وەک قوتابی.
              </p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">
              چوونەژوورەوە بە هەژماری گووگڵ
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              پشتڕاستکردنەوەی فەرمیی Google OAuth بەکاردەهێنێت. ئەگەر یەکەم جارت بێت، دوای چوونەژوورەوە ناوی تەواوت دەنووسیت.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={onGoogleSignIn}
            className="w-full min-h-[52px] px-5 rounded-2xl bg-white hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60 border border-slate-300 shadow-xs text-slate-900 text-sm font-semibold flex items-center justify-center gap-3 transition-all cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
                <span>چاوەڕێی پەیوەندی گووگڵ بە...</span>
              </>
            ) : (
              <>
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>چوونەژوورەوە بە گووگڵ</span>
              </>
            )}
          </button>

          <div className="pt-3 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              ناسنامەی تایبەتی قوتابیت بە شێوەی خۆکار بە ئیمەیڵی گووگڵەکەت دەبەسترێتەوە و لە هەموو پۆلەکاندا دەپارێزرێت.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
