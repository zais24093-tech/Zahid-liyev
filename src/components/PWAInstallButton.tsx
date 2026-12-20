import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) void install();
          else setShowGuide(true);
        }}
        className="flex items-center gap-2 rounded-lg border border-white/25 bg-[#0f2238]/85 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#16314f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
        <span>Telefona Quraşdır (APK/PWA)</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div className="w-full max-w-md rounded-xl border border-white/20 bg-[#102033] p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-amber-400" aria-hidden="true" />
                <h2 id="install-guide-title" className="font-display text-lg font-bold">
                  Telefona Tətbiq Kimi Quraşdır
                </h2>
              </div>
              <button
                type="button"
                aria-label="Bağla"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-200">
              {isIOS ? (
                <p>
                  Safari brauzerində aşağıdakı <strong>Paylaş</strong> düyməsinə toxunun və{' '}
                  <strong>Ana ekrana əlavə et</strong> seçin. Oyun tam ekran rejimində açılacaq.
                </p>
              ) : (
                <>
                  <p>
                    <strong>Android (Chrome):</strong> Brauzerin sağ yuxarı menyusuna (⋮) toxunun və{' '}
                    <strong>&quot;Tətbiqi quraşdır&quot;</strong> və ya{' '}
                    <strong>&quot;Ana ekrana əlavə et&quot;</strong> seçin.
                  </p>
                  <p className="text-xs text-slate-300">
                    Qeyd: Layihədə hazır <code>capacitor.config.json</code> faylı da mövcuddur —
                    istəsəniz kodu yükləyib Android Studio ilə birbaşa <code>.apk</code> faylı da
                    yığa bilərsiniz.
                  </p>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-[#0e1b2c] transition hover:bg-amber-400"
            >
              Başa düşdüm
            </button>
          </div>
        </div>
      )}
    </>
  );
};
