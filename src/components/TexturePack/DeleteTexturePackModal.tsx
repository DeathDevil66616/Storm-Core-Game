import React, { useState, useEffect } from 'react';
import { Trash2, AlertTriangle, X, Package, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { InstalledTexturePack } from '../../world/texturePacks';

interface DeleteTexturePackModalProps {
  isOpen: boolean;
  pack: InstalledTexturePack | null;
  onClose: () => void;
  onConfirm: (packId: string) => Promise<void> | void;
}

export function DeleteTexturePackModal({
  isOpen,
  pack,
  onClose,
  onConfirm,
}: DeleteTexturePackModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  // Fechar com a tecla Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen || !pack) return null;

  const handleConfirm = async () => {
    try {
      setIsDeleting(true);
      await onConfirm(pack.id);
      setIsDeleting(false);
      onClose();
    } catch (err) {
      console.error('Erro ao excluir pacote:', err);
      setIsDeleting(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/85 animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <div 
        className="w-full max-w-md bg-zinc-900 border border-red-500/40 rounded-2xl shadow-2xl shadow-red-950/60 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-pack-title"
      >
        {/* Header */}
        <div className="p-5 border-b border-zinc-800 flex items-start justify-between bg-gradient-to-r from-red-950/40 via-zinc-900 to-zinc-900">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-red-500/15 text-red-400 border border-red-500/30 shrink-0">
              <Trash2 size={24} />
            </div>
            <div>
              <h3 id="delete-pack-title" className="text-base font-bold text-white flex items-center gap-2">
                Excluir Pacote de Texturas
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Confirmação de remoção permanente
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors disabled:opacity-40"
            title="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 flex flex-col gap-4 text-xs">
          {/* Card com Detalhes do Pacote */}
          <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 flex items-center gap-3">
            {pack.iconUrl ? (
              <img 
                src={pack.iconUrl} 
                alt="" 
                className="w-12 h-12 rounded-xl object-cover border border-zinc-700 shrink-0 shadow-md" 
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 text-zinc-400 shadow-md">
                <Package size={24} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-sm text-white truncate">{pack.name}</h4>
                <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] text-zinc-400 font-mono">
                  v{pack.version}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                Autor: <strong className="text-zinc-300">{pack.author}</strong>
              </p>
              <p className="text-[10px] text-zinc-500 mt-0.5">
                {pack.totalTextures} texturas importadas • {pack.appliedTextures} aplicadas
              </p>
            </div>
          </div>

          {/* Aviso contextual */}
          {pack.active ? (
            <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 flex items-start gap-3 text-amber-200">
              <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <strong className="block text-amber-300 font-semibold text-xs">
                  Atenção: Este pacote está atualmente ATIVO!
                </strong>
                <p className="text-[11px] text-amber-200/80 leading-relaxed">
                  Ao excluí-lo, suas texturas serão descarregadas imediatamente e o renderer voltará a exibir as texturas originais do Storm Core (ou o próximo pacote da fila de prioridade).
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-red-950/30 border border-red-500/30 flex items-start gap-3 text-red-200">
              <ShieldAlert size={18} className="text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <strong className="block text-red-300 font-semibold text-xs">
                  Remoção de Arquivos e Assets
                </strong>
                <p className="text-[11px] text-red-200/80 leading-relaxed">
                  Todos os arquivos, PNGs associadas, configurações de mapeamento e registros deste pacote serão excluídos permanentemente da memória e do navegador.
                </p>
              </div>
            </div>
          )}

          <p className="text-[11px] text-zinc-400">
            Tem certeza absoluta de que deseja excluir <span className="text-white font-bold">{pack.name}</span>?
          </p>
        </div>

        {/* Footer */}
        <div className="p-4 bg-zinc-950/70 border-t border-zinc-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40"
          >
            Cancelar
          </button>

          <button
            type="button"
            disabled={isDeleting}
            onClick={handleConfirm}
            className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-red-950/80 transition-all hover:scale-[1.02] cursor-pointer disabled:opacity-50"
          >
            {isDeleting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Excluindo...</span>
              </>
            ) : (
              <>
                <Trash2 size={15} />
                <span>Excluir Pacote</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
