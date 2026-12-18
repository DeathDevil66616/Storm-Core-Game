import React, { useState, useRef } from 'react';
import { 
  X, Upload, FolderUp, FileArchive, CheckCircle2, 
  AlertTriangle, AlertCircle, ArrowRight, Layers, 
  ShieldAlert, RefreshCw, Eye
} from 'lucide-react';
import { 
  MinecraftPackImporter, 
  PreparedImportSession, 
  ConflictDetection, 
  TextureConflictResolver 
} from '../../world/texturePacks';

interface TexturePackImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function TexturePackImportModal({ isOpen, onClose, onSuccess }: TexturePackImportModalProps) {
  const [step, setStep] = useState<'select' | 'analyzing' | 'conflicts' | 'summary' | 'importing'>('select');
  const [session, setSession] = useState<PreparedImportSession | null>(null);
  const [conflicts, setConflicts] = useState<ConflictDetection[]>([]);
  const [showUnresolvedDetails, setShowUnresolvedDetails] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setAnalysisError(null);
    setStep('analyzing');

    try {
      const isMulti = files.length > 1;
      const input = isMulti ? files : files[0];
      const prepared = await MinecraftPackImporter.prepareImport(input);
      setSession(prepared);
      setConflicts(prepared.conflicts);

      // Se houver conflitos, abrir tela de resolução de conflitos
      if (prepared.conflicts.length > 0) {
        setStep('conflicts');
      } else {
        setStep('summary');
      }
    } catch (err: any) {
      console.error('[TexturePackImport] Erro:', err);
      setAnalysisError(err?.message || 'Falha ao analisar o pacote.');
      setStep('select');
    }
  };

  const handleConflictChoiceChange = (index: number, choice: 'use_new' | 'keep_current') => {
    setConflicts(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], resolutionChoice: choice };
      return updated;
    });
  };

  const handleApplyChoiceToAll = (choice: 'use_new' | 'keep_current') => {
    setConflicts(prev => TextureConflictResolver.applyChoiceToAll(prev, choice));
  };

  const handleConfirmImport = async () => {
    if (!session) return;
    setStep('importing');

    try {
      await MinecraftPackImporter.confirmImport(session, conflicts);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      console.error('[TexturePackImport] Erro na importação:', err);
      setAnalysisError(err?.message || 'Erro durante a aplicação.');
      setStep('summary');
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 p-4 pointer-events-auto">
      <div className="bg-zinc-900 border border-zinc-700/80 rounded-2xl w-[640px] max-w-[96vw] max-h-[90vh] overflow-hidden shadow-2xl flex flex-col text-white relative">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950/50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <FileArchive size={22} />
            </div>
            <div>
              <h3 className="font-bold text-lg">Importar Pacote de Texturas</h3>
              <p className="text-xs text-zinc-400">Compatível com pacotes Minecraft Bedrock (.mcpack) e Java (.zip)</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 text-zinc-400 hover:text-white rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto flex-1">
          {analysisError && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0 text-red-400" />
              <span>{analysisError}</span>
            </div>
          )}

          {/* STEP 1: SELECT FILE */}
          {step === 'select' && (
            <div className="flex flex-col items-center gap-5 py-4">
              <input 
                type="file" 
                ref={fileInputRef} 
                accept=".mcpack,.zip,.png,.json,.geo.json" 
                className="hidden" 
                onChange={e => handleFileChange(e.target.files)} 
              />
              <input 
                type="file" 
                ref={folderInputRef} 
                {...({ webkitdirectory: '', directory: '' } as any)} 
                className="hidden" 
                onChange={e => handleFileChange(e.target.files)} 
              />

              <div 
                onClick={() => fileInputRef.current?.click()}
                className="w-full border-2 border-dashed border-zinc-700 hover:border-cyan-500/60 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-zinc-950/40 hover:bg-cyan-500/5 transition-all group"
              >
                <div className="p-4 rounded-full bg-zinc-800 group-hover:bg-cyan-500/20 text-zinc-400 group-hover:text-cyan-400 transition-colors">
                  <Upload size={32} />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-zinc-200">Clique para selecionar arquivo de textura</p>
                  <p className="text-xs text-zinc-400 mt-1">Formatos aceitos: <span className="text-cyan-400 font-mono">.mcpack</span>, <span className="text-cyan-400 font-mono">.zip</span></p>
                </div>
              </div>

              <div className="flex items-center gap-3 w-full">
                <div className="h-px bg-zinc-800 flex-1" />
                <span className="text-xs text-zinc-500 font-medium">OU PASTA DESCOMPACTADA</span>
                <div className="h-px bg-zinc-800 flex-1" />
              </div>

              <button
                onClick={() => folderInputRef.current?.click()}
                className="w-full py-3 px-4 rounded-xl border border-zinc-700 hover:border-zinc-500 bg-zinc-800/80 hover:bg-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center gap-2 font-medium text-sm transition-colors"
              >
                <FolderUp size={18} />
                Selecionar Diretório do Resource Pack
              </button>
            </div>
          )}

          {/* STEP 2: ANALYZING */}
          {step === 'analyzing' && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <RefreshCw size={36} className="text-cyan-400 animate-spin" />
              <div className="text-center">
                <p className="font-semibold text-lg text-white">Analisando pacote de texturas...</p>
                <p className="text-xs text-zinc-400 mt-1">Identificando arquivos PNG, definições JSON e mapeamentos de blocos</p>
              </div>
            </div>
          )}

          {/* STEP 3: CONFLICTS RESOLUTION */}
          {step === 'conflicts' && session && (
            <div className="flex flex-col gap-4">
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-start gap-3 text-amber-200 text-xs">
                <ShieldAlert size={18} className="shrink-0 text-amber-400 mt-0.5" />
                <div>
                  <p className="font-bold">Conflitos de Textura Detectados ({conflicts.length})</p>
                  <p className="text-zinc-300 mt-0.5">
                    O pacote contém texturas para blocos que já possuem texturas ativas. Escolha se deseja usar a nova textura ou manter a atual.
                  </p>
                </div>
              </div>

              {/* Bulk action buttons */}
              <div className="flex items-center justify-between bg-zinc-950/60 p-2.5 rounded-xl border border-zinc-800 text-xs">
                <span className="text-zinc-400">Ações em lote:</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleApplyChoiceToAll('use_new')}
                    className="px-3 py-1.5 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 text-cyan-200 border border-cyan-500/30 font-semibold"
                  >
                    Usar Todas as Novas
                  </button>
                  <button
                    onClick={() => handleApplyChoiceToAll('keep_current')}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 font-semibold"
                  >
                    Manter Todas Atuais
                  </button>
                </div>
              </div>

              {/* Conflict list */}
              <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
                {conflicts.map((conflict, idx) => (
                  <div key={conflict.blockIdentifier} className="p-3 rounded-xl bg-zinc-950/40 border border-zinc-800 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      {conflict.newPreviewUrl ? (
                        <img src={conflict.newPreviewUrl} alt="" className="w-9 h-9 rounded bg-black/40 border border-zinc-700 object-contain image-pixelated shrink-0" />
                      ) : (
                        <div className="w-9 h-9 rounded bg-zinc-800 flex items-center justify-center shrink-0">
                          <Layers size={16} className="text-zinc-500" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{conflict.blockName}</p>
                        <p className="text-[11px] text-zinc-500 font-mono truncate">{conflict.blockIdentifier}</p>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Atual: <span className="text-zinc-300">{conflict.currentSource}</span> → Nova: <span className="text-cyan-400">{conflict.newSource}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleConflictChoiceChange(idx, 'use_new')}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          conflict.resolutionChoice === 'use_new'
                            ? 'bg-cyan-600 text-white border-cyan-400'
                            : 'bg-zinc-800/80 text-zinc-400 border-zinc-700 hover:text-white'
                        }`}
                      >
                        Usar Nova
                      </button>
                      <button
                        onClick={() => handleConflictChoiceChange(idx, 'keep_current')}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          conflict.resolutionChoice === 'keep_current'
                            ? 'bg-amber-600 text-white border-amber-400'
                            : 'bg-zinc-800/80 text-zinc-400 border-zinc-700 hover:text-white'
                        }`}
                      >
                        Manter Atual
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  onClick={() => setStep('select')}
                  className="px-4 py-2 rounded-xl text-zinc-400 hover:text-white text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => setStep('summary')}
                  className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs flex items-center gap-1.5"
                >
                  Avançar para Resumo
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: SUMMARY REPORT */}
          {step === 'summary' && session && (
            <div className="flex flex-col gap-4">
              {/* Manifest Overview */}
              <div className="flex items-center gap-4 p-4 rounded-xl bg-zinc-950/60 border border-zinc-800">
                {session.analysis.manifest.iconDataUrl ? (
                  <img src={session.analysis.manifest.iconDataUrl} alt="" className="w-14 h-14 rounded-xl border border-zinc-700 object-cover shadow-md shrink-0" />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 text-cyan-400">
                    <FileArchive size={26} />
                  </div>
                )}
                <div className="min-w-0">
                  <h4 className="font-bold text-base text-white truncate">{session.analysis.manifest.name}</h4>
                  <p className="text-xs text-zinc-400 mt-0.5 line-clamp-1">{session.analysis.manifest.description || 'Sem descrição'}</p>
                  <div className="flex items-center gap-3 mt-1.5 text-[11px] text-zinc-500">
                    <span>Versão: <strong className="text-zinc-300">{session.analysis.manifest.version}</strong></span>
                    <span>Autor: <strong className="text-zinc-300">{session.analysis.manifest.author || 'N/A'}</strong></span>
                    <span>Formato: <strong className="text-cyan-400 uppercase font-mono">{session.analysis.format.replace('_', ' ')}</strong></span>
                  </div>
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                <div className="p-3 bg-zinc-950/40 rounded-xl border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold block">Importadas</span>
                  <span className="text-base font-black text-white">{session.summary.importedCount}</span>
                </div>
                <div className="p-3 bg-zinc-950/40 rounded-xl border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold block">Traduzidas</span>
                  <span className="text-base font-black text-cyan-400">{session.summary.translatedCount}</span>
                </div>
                <div className="p-3 bg-zinc-950/40 rounded-xl border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold block">Aplicadas</span>
                  <span className="text-base font-black text-emerald-400">{session.summary.appliedCount}</span>
                </div>
                <div className="p-3 bg-zinc-950/40 rounded-xl border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold block">Não Resolv.</span>
                  <span className="text-base font-black text-zinc-400">{session.summary.unresolvedCount}</span>
                </div>
                <div className="p-3 bg-zinc-950/40 rounded-xl border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold block">Conflitos</span>
                  <span className="text-base font-black text-amber-400">{conflicts.length}</span>
                </div>
                <div className="p-3 bg-zinc-950/40 rounded-xl border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold block">Erros</span>
                  <span className="text-base font-black text-red-400">{session.summary.errorCount}</span>
                </div>
              </div>

              {/* Unresolved List Toggle */}
              {session.summary.unresolvedList.length > 0 && (
                <div className="border border-zinc-800 rounded-xl overflow-hidden bg-zinc-950/30">
                  <button
                    onClick={() => setShowUnresolvedDetails(prev => !prev)}
                    className="w-full px-4 py-2.5 flex items-center justify-between text-xs text-zinc-400 hover:text-white bg-zinc-900/60 transition-colors"
                  >
                    <span>Ver texturas não mapeadas ({session.summary.unresolvedList.length})</span>
                    <Eye size={14} />
                  </button>
                  {showUnresolvedDetails && (
                    <div className="p-3 max-h-40 overflow-y-auto text-[11px] text-zinc-400 space-y-1.5 border-t border-zinc-800 font-mono">
                      {session.summary.unresolvedList.map((u, i) => (
                        <div key={i} className="flex flex-col border-b border-zinc-800/50 pb-1">
                          <span className="text-zinc-300 truncate">{u.path}</span>
                          <span className="text-zinc-500 text-[10px]">{u.reason}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Confirm / Action Buttons */}
              <div className="flex justify-between items-center pt-3 border-t border-zinc-800">
                <button
                  onClick={() => setStep('conflicts')}
                  className="px-4 py-2 rounded-xl text-zinc-400 hover:text-white text-xs font-semibold"
                >
                  Voltar para Conflitos
                </button>
                <div className="flex gap-2">
                  <button
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl border border-zinc-700 text-zinc-300 hover:text-white text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleConfirmImport}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-lg shadow-emerald-950/50 flex items-center gap-2"
                  >
                    <CheckCircle2 size={16} />
                    Confirmar e Aplicar Texturas
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: IMPORTING IN PROGRESS */}
          {step === 'importing' && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <RefreshCw size={36} className="text-emerald-400 animate-spin" />
              <div className="text-center">
                <p className="font-semibold text-lg text-white">Aplicando texturas ao jogo...</p>
                <p className="text-xs text-zinc-400 mt-1">Registrando Assets oficiais e atualizando o Atlas de Renderização</p>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
