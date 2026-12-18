import React, { useState } from "react";
import { Download, Share, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
          compact ? "min-h-[38px] px-3 text-xs" : "min-h-[44px] px-4 text-xs"
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>دامەزراندنی ئەپ</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            compact ? "min-h-[38px] px-3 text-xs" : "min-h-[44px] px-4 text-xs"
          }`}
        >
          <Download className="w-3.5 h-3.5 shrink-0 text-blue-700" />
          <span>دامەزراندن لە iPhone</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 p-6 shadow-xl space-y-4 text-right">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  دامەزراندن لەسەر iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
                  aria-label="داخستن"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-slate-700 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-blue-700">١.</span>
                  <span>
                    دوگمەی{" "}
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                      هاوبەشکردن <Share className="w-3.5 h-3.5 inline" />
                    </span>{" "}
                    لە شریتی Safari داگرە.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-blue-700">٢.</span>
                  <span>
                    بڕۆ خوارەوە و{" "}
                    <span className="font-semibold text-slate-900">
                      Add to Home Screen
                    </span>{" "}
                    هەڵبژێرە.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
              >
                باشە
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
