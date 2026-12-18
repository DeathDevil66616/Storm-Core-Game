import React, { useEffect, useState } from 'react';
import { TextureImportNotificationService, TextureToastNotification } from '../../world/texturePacks';
import { Package, RefreshCw, CheckCircle2, Info } from 'lucide-react';

export function TextureNotificationToast() {
  const [toast, setToast] = useState<TextureToastNotification | null>(null);

  useEffect(() => {
    return TextureImportNotificationService.subscribe(setToast);
  }, []);

  if (!toast) return null;

  const getIcon = () => {
    switch (toast.type) {
      case 'start':
        return <Package size={20} className="text-amber-400 animate-pulse" />;
      case 'translation':
        return <RefreshCw size={20} className="text-cyan-400 animate-spin" />;
      case 'complete':
        return <CheckCircle2 size={20} className="text-emerald-400" />;
      default:
        return <Info size={20} className="text-blue-400" />;
    }
  };

  const getBorderColor = () => {
    switch (toast.type) {
      case 'start':
        return 'border-amber-500/40 bg-zinc-900/95';
      case 'translation':
        return 'border-cyan-500/40 bg-zinc-900/95';
      case 'complete':
        return 'border-emerald-500/50 bg-zinc-900/95';
      default:
        return 'border-zinc-700 bg-zinc-900/95';
    }
  };

  return (
    <aside
      aria-label="Notificações do sistema de texturas"
      className="fixed bottom-6 right-6 z-[9999] pointer-events-none flex flex-col gap-2 max-w-sm select-none"
    >
      <div 
        className={`pointer-events-auto border ${getBorderColor()} rounded-xl px-4 py-3 shadow-2xl shadow-black/80 flex items-center gap-3 transition-all duration-300 transform translate-y-0 opacity-100 animate-in fade-in slide-in-from-bottom-3`}
      >
        <div className="p-2 rounded-lg bg-white/5 border border-white/10 shrink-0">
          {getIcon()}
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-xs uppercase tracking-wider font-bold text-zinc-400">
            {toast.title}
          </span>
          <span className="text-sm font-semibold text-white truncate">
            {toast.subtitle}
          </span>
        </div>
      </div>
    </aside>
  );
}
