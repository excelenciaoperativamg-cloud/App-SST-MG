import React, { useState } from 'react';
import { Download, Smartphone, Monitor, X, Share } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'login';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Instalar o descargar aplicación para uso sin internet"
        className={
          variant === 'login'
            ? 'w-full flex items-center justify-center gap-2 rounded-xl border border-[#0A2958]/20 bg-blue-50/70 hover:bg-blue-100/80 py-2.5 px-4 text-xs font-bold text-[#0A2958] transition-colors cursor-pointer'
            : 'inline-flex items-center gap-1.5 rounded-lg border border-[#0A2958]/20 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-xs font-bold text-[#0A2958] transition-colors cursor-pointer'
        }
      >
        <Download className="h-3.5 w-3.5 text-[#E60000] shrink-0" />
        <span className="hidden sm:inline">
          {isInstallable ? 'Instalar App' : 'Descargar App'}
        </span>
        {variant === 'login' && <span className="sm:hidden">Descargar / Instalar App</span>}
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between bg-[#0A2958] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Download className="h-5 w-5 text-red-400" />
                <div>
                  <h3 className="text-sm font-bold">Instalar Plataforma SST MG</h3>
                  <p className="text-[11px] text-blue-100">
                    Acceso directo descargable y funcionamiento sin internet
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              {isInIframe && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-900">
                  <p className="font-bold">Estás en vista previa embebida</p>
                  <p className="mt-1 leading-relaxed">
                    Para descargar e instalar la aplicación como programa en tu equipo o celular, abre el enlace directo de la aplicación en una pestaña nueva de Chrome, Edge o Safari.
                  </p>
                </div>
              )}

              {isIOS ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-[#0A2958]">
                    <Smartphone className="h-4 w-4 text-[#E60000]" />
                    <span>En iPhone / iPad (Safari)</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                    <li>
                      Toca el botón <strong className="inline-flex items-center gap-1"><Share className="h-3 w-3 inline" /> Compartir</strong> en la barra inferior de Safari.
                    </li>
                    <li>
                      Desliza hacia abajo y selecciona <strong>Agregar a pantalla de inicio</strong>.
                    </li>
                    <li>
                      Toca <strong>Agregar</strong> para usar la app incluso sin conexión.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 font-bold text-[#0A2958]">
                      <Monitor className="h-4 w-4 text-[#E60000]" />
                      <span>En computador (Chrome / Edge)</span>
                    </div>
                    <p className="leading-relaxed">
                      Haz clic en el ícono de <strong>Instalar</strong> en la barra de direcciones (esquina superior derecha) o abre el menú del navegador y elige <strong>Instalar Plataforma SST MG Consultores</strong>.
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 font-bold text-[#0A2958]">
                      <Smartphone className="h-4 w-4 text-[#E60000]" />
                      <span>En celular Android (Chrome)</span>
                    </div>
                    <p className="leading-relaxed">
                      Abre el menú de los tres puntos en Chrome y toca <strong>Instalar aplicación</strong> o <strong>Agregar a la pantalla principal</strong>.
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-full rounded-xl bg-[#0A2958] hover:bg-[#123e80] py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
