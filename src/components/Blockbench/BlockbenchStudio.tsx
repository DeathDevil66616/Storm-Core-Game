import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigationStore } from '../../store/navigationStore';
import { useWorldStore } from '../../store/worldStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { 
  CustomBlockRecord, 
  loadAllCustomBlocks, 
  importBlockbenchFiles,
  updateCustomBlockMeta,
  exportBlockbenchFile,
  exportGameBlockToBlockbench
} from '../../world/StormCoreCreatorManager';
import { BLOCK_LIST, BLOCK_DEFS, BlockDef } from '../../world/BlockRegistry';
import { getBlockIconUrl, setBlockCustomIcon } from '../../world/TextureAtlas';
import { 
  ArrowLeft, 
  Upload, 
  Download, 
  Play, 
  RefreshCw, 
  Wifi, 
  WifiOff, 
  CheckCircle2, 
  Layers, 
  ExternalLink,
  Sparkles,
  HelpCircle,
  FileArchive,
  X,
  Package,
  Layers3,
  Check,
  Edit3,
  Image as ImageIcon,
  FileCode,
  DownloadCloud,
  FolderOutput,
  Search,
  Box,
  Sliders,
  ChevronRight
} from 'lucide-react';

export function BlockbenchStudio() {
  const setGameState = useNavigationStore(s => s.setGameState);
  const currentWorld = useWorldStore(s => s.currentWorld);
  const worlds = useWorldStore(s => s.worlds);
  const loadWorld = useWorldStore(s => s.loadWorld);

  // Network & Iframe status
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [iframeLoaded, setIframeLoaded] = useState<boolean>(false);
  const [iframeError, setIframeError] = useState<boolean>(false);

  // Target block selector (0 = New Custom Block, >0 = Replace Game Block)
  const [targetBlockId, setTargetBlockId] = useState<number>(0);
  const [showBlockSelectDropdown, setShowBlockSelectDropdown] = useState<boolean>(false);
  const [blockFilterQuery, setBlockFilterQuery] = useState<string>('');

  // Guide modal state
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);

  // Export game block to Blockbench catalog modal
  const [showGameCatalogModal, setShowGameCatalogModal] = useState<boolean>(false);
  const [catalogCategory, setCatalogCategory] = useState<string>('all');
  const [catalogQuery, setCatalogQuery] = useState<string>('');
  const [selectedCatalogBlockId, setSelectedCatalogBlockId] = useState<number>(1);
  const [isExportingCatalog, setIsExportingCatalog] = useState<boolean>(false);

  // Edit Block Modal (Name, Icon & Extension)
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [editName, setEditName] = useState<string>('');
  const [editExtension, setEditExtension] = useState<string>('.bbmodel');
  const [editIconUrl, setEditIconUrl] = useState<string>('');

  // Export Modal for current custom block
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [exportFormat, setExportFormat] = useState<'.bbmodel' | '.zip' | '.json'>('.bbmodel');

  // Drag and drop overlay state
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);

  // Success toast & last imported block
  const [lastImportedBlock, setLastImportedBlock] = useState<CustomBlockRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const iconFileInputRef = useRef<HTMLInputElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const showNotification = (msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 5000);
  };

  // Load latest custom block if available
  useEffect(() => {
    const all = loadAllCustomBlocks();
    if (all.length > 0 && !lastImportedBlock) {
      setLastImportedBlock(all[all.length - 1]);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setIframeError(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Process incoming files (.zip, .bbmodel, .json, .png or multiple files)
  const processIncomingFiles = async (files: FileList | File[]) => {
    setIsImporting(true);
    try {
      const result = await importBlockbenchFiles(
        files, 
        targetBlockId > 0 ? targetBlockId : undefined
      );

      if (result.success && result.importedBlocks.length > 0) {
        const last = result.importedBlocks[result.importedBlocks.length - 1];
        setLastImportedBlock(last);
        showNotification(result.message);
      } else {
        showNotification(result.message || 'Nenhum modelo válido encontrado no arquivo.');
      }
    } catch (err: any) {
      console.error('[Blockbench Studio] Import error:', err);
      showNotification(`Erro ao importar: ${err?.message || 'Verifique o formato do arquivo'}`);
    } finally {
      setIsImporting(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processIncomingFiles(e.target.files);
    }
    e.target.value = '';
  };

  // Custom Icon File Upload Handler
  const handleCustomIconUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target?.result as string;
        if (dataUrl) {
          setEditIconUrl(dataUrl);
          showNotification('✓ Novo ícone carregado! Clique em Salvar para aplicar.');
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  // Open edit modal for the current block
  const handleOpenEditModal = (block: CustomBlockRecord) => {
    setEditName(block.name || '');
    setEditExtension(block.fileExtension || '.bbmodel');
    setEditIconUrl(block.customIconUrl || block.customTextureUrl || getBlockIconUrl(block.id));
    setShowEditModal(true);
  };

  // Save changes to block name, icon & extension
  const handleSaveBlockMeta = () => {
    if (!lastImportedBlock) return;
    const updated = updateCustomBlockMeta(lastImportedBlock.id, {
      name: editName.trim(),
      fileExtension: editExtension,
      customIconUrl: editIconUrl || undefined,
    });

    if (updated) {
      setLastImportedBlock(updated);
      showNotification(`✓ Bloco "${updated.name}" atualizado com sucesso! (Extensão: ${updated.fileExtension || '.bbmodel'})`);
      setShowEditModal(false);
    }
  };

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processIncomingFiles(e.dataTransfer.files);
    }
  };

  // Export current imported/custom block
  const handleExecuteExport = async () => {
    const blockToExport = lastImportedBlock || loadAllCustomBlocks()[0];
    if (!blockToExport) {
      showNotification('Nenhum bloco disponível para exportar.');
      return;
    }

    try {
      const { blob, filename } = await exportBlockbenchFile(blockToExport, exportFormat);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      showNotification(`✓ Arquivo "${filename}" baixado com sucesso!`);
      setShowExportModal(false);
    } catch (err: any) {
      console.error('Export error:', err);
      showNotification(`Erro ao exportar: ${err?.message || 'Falha ao gerar arquivo'}`);
    }
  };

  // Export any game block or item to Blockbench (.bbmodel / .zip / .json)
  const handleExportGameBlock = async (blockId: number, format: '.bbmodel' | '.zip' | '.json' = '.bbmodel') => {
    setIsExportingCatalog(true);
    try {
      const { blob, filename, blockName } = await exportGameBlockToBlockbench(blockId, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      showNotification(`✓ Projeto "${blockName}" (${filename}) baixado! Arraste-o para o Blockbench para editar.`);
    } catch (err: any) {
      console.error('Failed to export game block to Blockbench:', err);
      showNotification(`Erro ao exportar bloco: ${err?.message || 'Falha ao extrair modelo'}`);
    } finally {
      setIsExportingCatalog(false);
    }
  };

  // Launch test in game
  const handlePlayInGame = () => {
    if (lastImportedBlock) {
      const inv = useInventoryStore.getState();
      inv.setHotbarSlot(0, lastImportedBlock.id);
      inv.setSelectedSlotIndex(0);
      inv.setSelectedBlock(lastImportedBlock.id);
    }
    if (currentWorld) {
      setGameState('playing');
    } else if (worlds.length > 0) {
      loadWorld(worlds[0]);
    } else {
      useWorldStore.getState().createWorld('Mundo de Testes 3D', 1337);
      const newWorlds = useWorldStore.getState().worlds;
      if (newWorlds.length > 0) {
        loadWorld(newWorlds[0]);
      }
    }
  };

  const filteredCatalog = BLOCK_LIST.filter(b => {
    if (b.id === 0) return false;
    if (!blockFilterQuery) return true;
    const q = blockFilterQuery.toLowerCase();
    return b.name.toLowerCase().includes(q) || b.identifier.toLowerCase().includes(q) || String(b.id) === q;
  }).slice(0, 25);

  // Full Game Catalog Filter for Exporting to Blockbench
  const fullFilteredGameBlocks = useMemo(() => {
    const q = catalogQuery.toLowerCase().trim();
    return BLOCK_LIST.filter(b => {
      if (b.id === 0) return false;
      // Category filtering
      if (catalogCategory !== 'all') {
        if (catalogCategory === 'Custom') {
          if (b.id < 3000) return false;
        } else if (catalogCategory === 'Furniture') {
          if (!b.identifier.includes('chair') && !b.identifier.includes('table') && !b.identifier.includes('bench') && !b.identifier.includes('shelf') && !b.identifier.includes('furniture')) {
            return false;
          }
        } else if (catalogCategory === 'Utility') {
          if (b.category !== 'Utility' && b.id !== 5 && b.id !== 105 && b.id !== 106) {
            return false;
          }
        } else if ((b.category as string) !== catalogCategory) {
          return false;
        }
      }

      if (q) {
        return b.name.toLowerCase().includes(q) || b.identifier.toLowerCase().includes(q) || String(b.id) === q;
      }
      return true;
    });
  }, [catalogCategory, catalogQuery]);

  const selectedDef = BLOCK_DEFS[selectedCatalogBlockId] || BLOCK_DEFS[1];

  return (
    <div 
      className="absolute inset-0 bg-[#121418] flex flex-col z-30 select-none overflow-hidden text-stone-100 font-sans"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden File Input for Blockbench Models & ZIP Archives */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileInputChange} 
        accept=".zip,.mcpack,.bbmodel,.json,.geo.json,.png" 
        multiple
        className="hidden" 
      />

      {/* Hidden File Input for Custom Icon */}
      <input 
        type="file" 
        ref={iconFileInputRef} 
        onChange={handleCustomIconUpload} 
        accept="image/png,image/jpeg,image/webp,image/svg+xml" 
        className="hidden" 
      />

      {/* Top Integration Header */}
      <header className="h-13 bg-[#1e2229] border-b border-[#2d333f] px-3.5 flex items-center justify-between gap-2.5 shrink-0 shadow-lg z-20">
        {/* Left: Brand & Return */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setGameState('menu')}
            title="Voltar ao Menu Principal"
            className="p-1.5 rounded-lg bg-[#2b313d] hover:bg-[#384050] text-stone-300 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-blue-600 flex items-center justify-center font-black text-white text-xs shadow-md">
              B
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-xs text-white tracking-tight flex items-center gap-2">
                Blockbench Oficial
                <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-mono ${
                  isOnline 
                    ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/80' 
                    : 'bg-amber-950/80 text-amber-400 border border-amber-800/80'
                }`}>
                  {isOnline ? <Wifi size={10} /> : <WifiOff size={10} />}
                  {isOnline ? 'Online PWA' : 'Offline'}
                </span>
              </span>
              <span className="text-[10px] text-stone-400 -mt-0.5">
                Modelador 3D Integrado ao Voxel Engine
              </span>
            </div>
          </div>
        </div>

        {/* Center: Actions Bar */}
        <div className="flex items-center gap-2">
          {/* Target Block Selector */}
          <div className="relative">
            <button
              onClick={() => setShowBlockSelectDropdown(!showBlockSelectDropdown)}
              className="flex items-center gap-1.5 bg-[#2b313d] hover:bg-[#384050] px-2.5 py-1.5 rounded-lg border border-[#3e4758] text-xs font-semibold transition-all max-w-[190px] cursor-pointer"
              title="Escolha se o modelo importado criará um novo bloco ou substituirá um existente"
            >
              <Layers size={13} className="text-cyan-400 shrink-0" />
              <span className="truncate">
                {targetBlockId === 0 ? 'Criar Novo Bloco' : `Substituir: #${targetBlockId}`}
              </span>
            </button>

            {showBlockSelectDropdown && (
              <div className="absolute top-full left-0 mt-1.5 w-64 bg-[#1e2229] border border-[#3e4758] rounded-xl shadow-2xl z-50 p-2 flex flex-col gap-1.5 max-h-80 overflow-hidden">
                <input
                  type="text"
                  placeholder="Buscar bloco..."
                  value={blockFilterQuery}
                  onChange={(e) => setBlockFilterQuery(e.target.value)}
                  className="w-full bg-[#121418] border border-[#2d333f] rounded-lg px-2.5 py-1 text-xs text-white placeholder-stone-500 outline-none"
                  autoFocus
                />
                <button
                  onClick={() => {
                    setTargetBlockId(0);
                    setShowBlockSelectDropdown(false);
                  }}
                  className={`flex items-center justify-between p-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                    targetBlockId === 0 ? 'bg-cyan-900/60 text-cyan-200 border border-cyan-600/50' : 'hover:bg-[#2b313d] text-stone-200'
                  }`}
                >
                  <span className="font-bold">+ Criar Novo Bloco Personalizado</span>
                </button>
                <div className="overflow-y-auto flex flex-col gap-0.5 max-h-56">
                  {filteredCatalog.map(b => (
                    <div 
                      key={b.id}
                      className={`flex items-center justify-between p-1.5 rounded-lg text-left text-xs transition-colors ${
                        targetBlockId === b.id ? 'bg-cyan-900/60 text-cyan-200 border border-cyan-600/50' : 'hover:bg-[#2b313d] text-stone-200'
                      }`}
                    >
                      <button
                        onClick={() => {
                          setTargetBlockId(b.id);
                          setShowBlockSelectDropdown(false);
                        }}
                        className="flex items-center gap-1.5 truncate flex-1 cursor-pointer text-left"
                      >
                        <img src={getBlockIconUrl(b.id)} alt="" className="w-4 h-4 rounded shrink-0 [image-rendering:pixelated]" />
                        <span className="truncate">{b.name}</span>
                        <span className="text-stone-500 font-mono text-[10px]">#{b.id}</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleExportGameBlock(b.id, '.bbmodel');
                        }}
                        title={`Exportar .bbmodel do bloco ${b.name}`}
                        className="p-1 hover:bg-[#3e4758] rounded text-cyan-300 hover:text-white cursor-pointer ml-1"
                      >
                        <Download size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Export Game Block to Blockbench (USER REQUEST) */}
          <button
            onClick={() => setShowGameCatalogModal(true)}
            className="flex items-center gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md shadow-blue-950/40 cursor-pointer"
            title="Importar/abrir qualquer bloco ou item do jogo no Blockbench para edição 3D"
          >
            <FolderOutput size={13} className="text-blue-100" />
            <span>Editar Bloco do Jogo no Blockbench</span>
          </button>

          {/* Import Button (.ZIP / .BBMODEL / .JSON) */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            className="flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md shadow-emerald-950/40 cursor-pointer disabled:opacity-50"
            title="Importar arquivo ZIP (com modelos e texturas), .bbmodel ou .json para o jogo"
          >
            {isImporting ? (
              <RefreshCw size={13} className="animate-spin text-emerald-100" />
            ) : (
              <Upload size={13} className="text-emerald-100" />
            )}
            <span>{isImporting ? 'Extraindo ZIP...' : 'Importar (.ZIP / .BBMODEL)'}</span>
          </button>

          {/* Export Custom Block File */}
          <button
            onClick={() => setShowExportModal(true)}
            className="hidden md:flex items-center gap-1.5 bg-[#2b313d] hover:bg-[#384050] text-amber-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-[#3e4758] text-xs font-semibold transition-all cursor-pointer"
            title="Exportar o bloco com extensão personalizada (.bbmodel, .zip ou .json)"
          >
            <DownloadCloud size={13} className="text-amber-400" />
            <span>Exportar Arquivo</span>
          </button>

          {/* Guide Button */}
          <button
            onClick={() => setShowGuideModal(true)}
            className="hidden sm:flex items-center gap-1.5 bg-[#2b313d] hover:bg-[#384050] text-cyan-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-[#3e4758] text-xs font-semibold transition-all cursor-pointer"
            title="Ver instruções de como exportar do Blockbench como ZIP ou .bbmodel"
          >
            <HelpCircle size={13} className="text-cyan-400" />
            <span>Como Funciona</span>
          </button>

          {/* External Window Link */}
          <a
            href="https://web.blockbench.net/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden lg:flex items-center gap-1 p-1.5 rounded-lg bg-[#2b313d] hover:bg-[#384050] text-stone-400 hover:text-white transition-colors text-xs"
            title="Abrir Blockbench em nova guia do navegador"
          >
            <ExternalLink size={14} />
          </a>
        </div>

        {/* Right: Test in Game Action */}
        <div className="flex items-center gap-2">
          <button
            onClick={handlePlayInGame}
            className="bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md shadow-blue-950/40 transition-all cursor-pointer"
            title="Abrir o jogo com o modelo Blockbench importado na mão do jogador"
          >
            <Play size={13} fill="currentColor" />
            <span>Testar no Jogo</span>
          </button>
        </div>
      </header>

      {/* Main Blockbench Iframe Viewport */}
      <div className="relative flex-1 w-full h-full bg-[#121418] overflow-hidden">
        {/* Loading Spinner */}
        {!iframeLoaded && !iframeError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#121418] text-stone-400 z-10 pointer-events-none">
            <div className="w-10 h-10 border-3 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
            <p className="text-xs font-medium">Carregando Blockbench Web (PWA Oficial)...</p>
          </div>
        )}

        {/* Offline / Connection Error Fallback Station */}
        {iframeError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#121418] z-10">
            <div className="w-16 h-16 rounded-2xl bg-amber-950/60 border border-amber-800/80 flex items-center justify-center text-amber-400 mb-4 shadow-xl">
              <WifiOff size={32} />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">
              Modo Offline / Sem Conexão Direta
            </h3>
            <p className="text-xs text-stone-400 max-w-md mb-5 leading-relaxed">
              O Blockbench web funciona online ou através do aplicativo desktop. Você pode compactar seu modelo e texturas em um arquivo <strong>.ZIP</strong> ou salvar como <strong>.BBMODEL</strong> e soltar diretamente nesta janela!
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setIframeError(false);
                  setIframeLoaded(false);
                  if (iframeRef.current) iframeRef.current.src = 'https://web.blockbench.net/';
                }}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                <RefreshCw size={14} />
                <span>Tentar Reconectar</span>
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 bg-[#2b313d] hover:bg-[#384050] text-stone-200 px-4 py-2 rounded-xl text-xs font-bold border border-[#3e4758] transition-all cursor-pointer"
              >
                <Upload size={14} />
                <span>Importar Arquivo (.ZIP / .BBMODEL)</span>
              </button>
            </div>
          </div>
        )}

        {/* Real Blockbench Web App Embed */}
        <iframe
          ref={iframeRef}
          src="https://web.blockbench.net/"
          title="Blockbench 3D Model Editor"
          className="w-full h-full border-0"
          onLoad={() => {
            setIframeLoaded(true);
            setIframeError(false);
          }}
          onError={() => {
            setIframeError(true);
          }}
          allow="clipboard-read; clipboard-write; fullscreen"
          sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads"
        />

        {/* Drag and drop overlay indicator */}
        {isDraggingFile && (
          <div className="absolute inset-0 bg-blue-950/85 backdrop-blur-md border-4 border-dashed border-cyan-400 flex flex-col items-center justify-center gap-3 z-50 pointer-events-none">
            <div className="w-20 h-20 rounded-3xl bg-cyan-600/30 border border-cyan-400 flex items-center justify-center text-cyan-300 shadow-2xl animate-bounce">
              <FileArchive size={40} />
            </div>
            <h2 className="text-xl font-black text-white uppercase tracking-wider">
              Solte seu arquivo ZIP ou modelo Blockbench aqui
            </h2>
            <p className="text-xs text-cyan-200 max-w-md text-center">
              O motor descompacta arquivos <strong>.ZIP</strong> automaticamente, extrai os modelos 3D (.bbmodel/.json) e vincula todas as texturas PNG ao bloco!
            </p>
          </div>
        )}

        {/* Floating Quick Drop / Notification Bar at Bottom */}
        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between pointer-events-none z-20">
          {/* Last Imported Block Quick Card with Edit Action */}
          {lastImportedBlock && (
            <div className="pointer-events-auto bg-[#1e2229]/95 backdrop-blur-md border border-[#3e4758] rounded-xl p-3 flex items-center gap-3 shadow-2xl max-w-xl">
              <div className="relative group">
                <div className="w-11 h-11 rounded-lg bg-black/70 border border-stone-700 flex items-center justify-center shrink-0 p-1 overflow-hidden">
                  <img 
                    src={lastImportedBlock.customIconUrl || lastImportedBlock.customTextureUrl || getBlockIconUrl(lastImportedBlock.id)} 
                    alt={lastImportedBlock.name} 
                    className="w-full h-full object-contain [image-rendering:pixelated]" 
                  />
                </div>
                <button
                  onClick={() => handleOpenEditModal(lastImportedBlock)}
                  title="Alterar Nome / Ícone / Extensão"
                  className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity rounded-lg cursor-pointer"
                >
                  <Edit3 size={14} />
                </button>
              </div>

              <div className="flex flex-col min-w-0 pr-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs text-white truncate flex items-center gap-1.5">
                    <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                    {lastImportedBlock.name}
                  </span>
                  <span className="text-[10px] bg-blue-900/60 border border-blue-500/50 text-blue-300 font-mono px-1.5 py-0.2 rounded font-bold">
                    {lastImportedBlock.fileExtension || '.bbmodel'}
                  </span>
                </div>
                <span className="text-[10px] text-stone-400 font-mono">
                  ID #{lastImportedBlock.id} • {lastImportedBlock.boxes.length} caixas 3D compiladas
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => handleOpenEditModal(lastImportedBlock)}
                  className="p-1.5 bg-[#2b313d] hover:bg-[#384050] text-stone-300 hover:text-white rounded-lg transition-colors cursor-pointer"
                  title="Editar Nome, Ícone e Extensão do Bloco"
                >
                  <Edit3 size={14} />
                </button>
                <button
                  onClick={() => handleExportGameBlock(lastImportedBlock.id, '.bbmodel')}
                  className="p-1.5 bg-[#2b313d] hover:bg-[#384050] text-amber-300 hover:text-white rounded-lg transition-colors cursor-pointer"
                  title="Exportar .bbmodel para editar no Blockbench"
                >
                  <Download size={14} />
                </button>
                <button
                  onClick={handlePlayInGame}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-950/40 transition-all cursor-pointer"
                >
                  <Play size={12} fill="currentColor" />
                  <span>Equipar & Jogar</span>
                </button>
              </div>
            </div>
          )}

          {/* Toast Notification */}
          {toastMessage && (
            <div className="pointer-events-auto ml-auto bg-emerald-950/95 border border-emerald-500/80 text-emerald-200 px-4 py-2.5 rounded-xl text-xs font-medium shadow-2xl flex items-center gap-2">
              <Sparkles size={15} className="text-emerald-400 shrink-0" />
              <span>{toastMessage}</span>
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: Export Game Block or Item to Blockbench Catalog (USER REQUEST) */}
      {showGameCatalogModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 select-none">
          <div className="bg-[#1c2027] border-2 border-[#3e4758] rounded-2xl w-full max-w-4xl h-[min(90vh,680px)] shadow-2xl flex flex-col overflow-hidden text-stone-200">
            {/* Header */}
            <div className="bg-[#14171d] border-b border-[#2d333f] px-5 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600/30 border border-blue-500 flex items-center justify-center text-blue-400">
                  <FolderOutput size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    Exportar Blocos e Itens do Jogo para o Blockbench
                    <span className="text-[10px] bg-blue-900/60 text-blue-300 border border-blue-600/50 px-1.5 py-0.2 rounded font-mono">
                      {fullFilteredGameBlocks.length} itens disponíveis
                    </span>
                  </h3>
                  <p className="text-[11px] text-stone-400">
                    Selecione qualquer elemento do jogo para exportar o projeto 3D completo com geometrias e texturas reais.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowGameCatalogModal(false)}
                className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Filter Bar */}
            <div className="bg-[#181b22] border-b border-[#2d333f] px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
                {[
                  { id: 'all', label: 'Todos' },
                  { id: 'Terrain', label: 'Terreno & Solos' },
                  { id: 'Stone', label: 'Pedra & Minérios' },
                  { id: 'Wood', label: 'Madeira & Troncos' },
                  { id: 'Furniture', label: 'Móveis Medievais' },
                  { id: 'Utility', label: 'Iluminação & Utilidades' },
                  { id: 'Custom', label: 'Customizados' },
                ].map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setCatalogCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      catalogCategory === cat.id
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-[#222731] hover:bg-[#2b313d] text-stone-300'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Search input */}
              <div className="relative w-56">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar bloco ou item..."
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  className="w-full bg-[#121418] border border-[#2d333f] focus:border-blue-500 rounded-lg pl-8 pr-3 py-1 text-xs text-white placeholder-stone-500 outline-none"
                />
              </div>
            </div>

            {/* Body: Grid on Left, Preview & Export on Right */}
            <div className="flex-1 flex overflow-hidden">
              {/* Left Grid */}
              <div className="flex-1 overflow-y-auto p-4 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 content-start">
                {fullFilteredGameBlocks.map(block => {
                  const isSelected = block.id === selectedCatalogBlockId;
                  return (
                    <button
                      key={block.id}
                      onClick={() => setSelectedCatalogBlockId(block.id)}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all text-center group cursor-pointer ${
                        isSelected 
                          ? 'border-blue-500 bg-blue-950/50 ring-2 ring-blue-500/80 shadow-lg' 
                          : 'border-[#2d333f] bg-[#14171d] hover:border-stone-500 hover:bg-[#1a1e26]'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-lg bg-black/60 border border-stone-800 flex items-center justify-center p-1.5">
                        <img 
                          src={getBlockIconUrl(block.id)} 
                          alt={block.name} 
                          className="w-full h-full object-contain [image-rendering:pixelated] group-hover:scale-110 transition-transform" 
                        />
                      </div>
                      <span className="text-[11px] font-bold text-stone-200 line-clamp-1 w-full">
                        {block.name}
                      </span>
                      <span className="text-[9px] font-mono text-stone-500">
                        #{block.id}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right Details & Export Action Panel */}
              <div className="w-72 sm:w-80 bg-[#14171d] border-l border-[#2d333f] p-4 flex flex-col justify-between shrink-0 overflow-y-auto">
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-center gap-3 bg-[#1c2027] p-3 rounded-xl border border-[#2d333f]">
                    <div className="w-14 h-14 rounded-xl bg-black/70 border border-stone-700 flex items-center justify-center p-2 shrink-0">
                      <img 
                        src={getBlockIconUrl(selectedDef.id)} 
                        alt={selectedDef.name} 
                        className="w-full h-full object-contain [image-rendering:pixelated]" 
                      />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-bold text-sm text-white truncate">
                        {selectedDef.name}
                      </span>
                      <span className="text-[10px] text-stone-400 font-mono truncate">
                        {selectedDef.identifier}
                      </span>
                      <span className="text-[10px] text-blue-400 font-mono mt-0.5">
                        ID #{selectedDef.id} • Categoria: {selectedDef.category || 'Voxel'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-bold text-stone-200 flex items-center gap-1.5">
                      <Box size={14} className="text-cyan-400" />
                      <span>Opções de Exportação para o Blockbench:</span>
                    </span>

                    {/* Option 1: .BBMODEL */}
                    <button
                      onClick={() => handleExportGameBlock(selectedCatalogBlockId, '.bbmodel')}
                      disabled={isExportingCatalog}
                      className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white p-2.5 rounded-xl text-left border border-blue-400/30 flex items-center justify-between shadow-md transition-all cursor-pointer group disabled:opacity-50"
                    >
                      <div className="flex flex-col">
                        <span className="font-bold text-xs flex items-center gap-1">
                          <Download size={13} />
                          <span>Projeto .BBMODEL</span>
                          <span className="text-[9px] bg-blue-400/20 text-blue-200 px-1 rounded">Recomendado</span>
                        </span>
                        <span className="text-[10px] text-blue-200 mt-0.5">
                          Geometria 3D + Texturas reais embutidas
                        </span>
                      </div>
                      <ChevronRight size={16} className="text-blue-300 group-hover:translate-x-1 transition-transform" />
                    </button>

                    {/* Option 2: .ZIP */}
                    <button
                      onClick={() => handleExportGameBlock(selectedCatalogBlockId, '.zip')}
                      disabled={isExportingCatalog}
                      className="w-full bg-[#1e2229] hover:bg-[#282e38] text-stone-200 p-2.5 rounded-xl text-left border border-[#3e4758] flex items-center justify-between transition-all cursor-pointer group disabled:opacity-50"
                    >
                      <div className="flex flex-col">
                        <span className="font-bold text-xs flex items-center gap-1 text-amber-300">
                          <FileArchive size={13} />
                          <span>Pacote ZIP (.zip)</span>
                        </span>
                        <span className="text-[10px] text-stone-400 mt-0.5">
                          Modelo .JSON + Texturas .PNG separadas
                        </span>
                      </div>
                      <ChevronRight size={16} className="text-stone-400 group-hover:translate-x-1 transition-transform" />
                    </button>

                    {/* Option 3: .JSON */}
                    <button
                      onClick={() => handleExportGameBlock(selectedCatalogBlockId, '.json')}
                      disabled={isExportingCatalog}
                      className="w-full bg-[#1e2229] hover:bg-[#282e38] text-stone-200 p-2.5 rounded-xl text-left border border-[#3e4758] flex items-center justify-between transition-all cursor-pointer group disabled:opacity-50"
                    >
                      <div className="flex flex-col">
                        <span className="font-bold text-xs flex items-center gap-1 text-cyan-300">
                          <FileCode size={13} />
                          <span>Modelo Minecraft (.json)</span>
                        </span>
                        <span className="text-[10px] text-stone-400 mt-0.5">
                          Elements cúbicos e faces UV padrão
                        </span>
                      </div>
                      <ChevronRight size={16} className="text-stone-400 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>

                  {/* Instructions Callout */}
                  <div className="p-3 bg-[#181b22] rounded-xl border border-blue-900/40 text-[11px] text-stone-300 leading-relaxed">
                    💡 <strong>Como abrir no Blockbench:</strong>
                    <ol className="list-decimal list-inside mt-1 space-y-1 text-stone-400">
                      <li>Clique em <strong>Projeto .BBMODEL</strong> acima;</li>
                      <li>Arraste o arquivo baixado diretamente para a tela do Blockbench;</li>
                      <li>O modelo 3D carregará com as texturas oficiais do jogo para você editar livremente!</li>
                    </ol>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#2d333f] flex justify-end">
                  <button
                    onClick={() => setShowGameCatalogModal(false)}
                    className="px-4 py-1.5 bg-[#2b313d] hover:bg-[#384050] text-stone-300 hover:text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Fechar Catálogo
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Edit Block Meta Modal (Name, Icon & Extension) */}
      {showEditModal && lastImportedBlock && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1c2027] border border-[#3e4758] rounded-2xl max-w-md w-full p-5 shadow-2xl flex flex-col gap-4 text-stone-200">
            <div className="flex items-center justify-between border-b border-[#2d333f] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-cyan-600/30 border border-cyan-500 flex items-center justify-center text-cyan-400">
                  <Edit3 size={18} />
                </div>
                <h3 className="text-sm font-bold text-white">
                  Personalizar Bloco Blockbench
                </h3>
              </div>
              <button
                onClick={() => setShowEditModal(false)}
                className="p-1 rounded-lg hover:bg-stone-800 text-stone-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-col gap-3.5 text-xs">
              {/* 1. Nome do Bloco */}
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-white flex items-center gap-1.5">
                  <FileCode size={14} className="text-cyan-400" />
                  <span>Nome do Bloco:</span>
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Ex: Cadeira Medieval de Ouro, Cristal da Tempestade..."
                  className="bg-[#121418] border border-[#2d333f] focus:border-cyan-500 rounded-lg px-3 py-2 text-white outline-none font-medium"
                />
                <span className="text-[10px] text-stone-400">
                  Este é o nome que aparecerá no inventário e na barra rápida ao passar o mouse.
                </span>
              </div>

              {/* 2. Extensão do Arquivo */}
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-white flex items-center gap-1.5">
                  <FileArchive size={14} className="text-amber-400" />
                  <span>Extensão do Arquivo:</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { ext: '.bbmodel', label: '.BBMODEL', desc: 'Projeto Blockbench' },
                    { ext: '.zip', label: '.ZIP', desc: 'Pacote Modelo + Texturas' },
                    { ext: '.json', label: '.JSON', desc: 'Modelo Java Voxel' },
                  ].map(item => (
                    <button
                      key={item.ext}
                      type="button"
                      onClick={() => setEditExtension(item.ext)}
                      className={`p-2 rounded-lg border text-left flex flex-col gap-0.5 cursor-pointer transition-all ${
                        editExtension === item.ext
                          ? 'border-cyan-500 bg-cyan-950/60 text-white ring-1 ring-cyan-500'
                          : 'border-[#2d333f] bg-[#14171d] text-stone-300 hover:border-stone-600'
                      }`}
                    >
                      <span className="font-mono font-bold text-xs">{item.label}</span>
                      <span className="text-[9px] text-stone-400">{item.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Ícone do Bloco */}
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-white flex items-center gap-1.5">
                  <ImageIcon size={14} className="text-emerald-400" />
                  <span>Ícone do Bloco:</span>
                </label>
                <div className="flex items-center gap-3 bg-[#14171d] p-2.5 rounded-xl border border-[#2d333f]">
                  <div className="w-14 h-14 rounded-lg bg-black/80 border border-stone-700 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                    <img 
                      src={editIconUrl || getBlockIconUrl(lastImportedBlock.id)} 
                      alt="Ícone do Bloco" 
                      className="w-full h-full object-contain [image-rendering:pixelated]" 
                    />
                  </div>
                  <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => iconFileInputRef.current?.click()}
                      className="flex items-center justify-center gap-1.5 bg-[#2b313d] hover:bg-[#384050] text-stone-200 px-3 py-1.5 rounded-lg border border-[#3e4758] text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Upload size={13} className="text-cyan-400" />
                      <span>Carregar Imagem de Ícone</span>
                    </button>
                    {lastImportedBlock.customTextureUrl && (
                      <button
                        type="button"
                        onClick={() => setEditIconUrl(lastImportedBlock.customTextureUrl!)}
                        className="text-[10px] text-cyan-400 hover:underline text-left cursor-pointer"
                      >
                        Usar Textura 3D como Ícone
                      </button>
                    )}
                  </div>
                </div>
                <span className="text-[10px] text-stone-400">
                  Você pode subir qualquer imagem PNG (ex: 64x64) ou usar a renderização da textura 3D.
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#2d333f]">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-stone-400 hover:text-white transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveBlockMeta}
                className="flex items-center gap-1.5 bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md shadow-cyan-950/40 cursor-pointer"
              >
                <Check size={14} />
                <span>Salvar Alterações</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Export Custom Block Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1c2027] border border-[#3e4758] rounded-2xl max-w-md w-full p-5 shadow-2xl flex flex-col gap-4 text-stone-200">
            <div className="flex items-center justify-between border-b border-[#2d333f] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-600/30 border border-amber-500 flex items-center justify-center text-amber-400">
                  <DownloadCloud size={18} />
                </div>
                <h3 className="text-sm font-bold text-white">
                  Exportar Bloco com Extensão
                </h3>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="p-1 rounded-lg hover:bg-stone-800 text-stone-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <p className="text-stone-300">
                Selecione o formato e extensão de arquivo com os quais deseja exportar o modelo e suas texturas:
              </p>

              <div className="flex flex-col gap-2">
                {[
                  {
                    id: '.bbmodel',
                    name: 'Projeto Blockbench (.bbmodel)',
                    desc: 'Arquivo nativo com cubos 3D e texturas embutidas em alta definição. Abre diretamente no Blockbench sem precisar de outros arquivos.',
                    tag: 'Recomendado'
                  },
                  {
                    id: '.zip',
                    name: 'Pacote Completo (.zip)',
                    desc: 'Compactado contendo o modelo 3D (.json), todas as texturas pintadas (.png) e o manifesto de metadados do bloco.',
                    tag: 'ZIP Inteligente'
                  },
                  {
                    id: '.json',
                    name: 'Modelo Minecraft Voxel (.json)',
                    desc: 'Arquivo JSON padrão do Minecraft com elements (cubos) e mapeamento UV de faces.',
                    tag: 'Java Model'
                  }
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setExportFormat(opt.id as any)}
                    className={`p-3 rounded-xl border text-left flex flex-col gap-1 cursor-pointer transition-all ${
                      exportFormat === opt.id
                        ? 'border-amber-500 bg-amber-950/40 text-white ring-1 ring-amber-500'
                        : 'border-[#2d333f] bg-[#14171d] text-stone-300 hover:border-stone-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{opt.name}</span>
                      <span className="text-[10px] bg-amber-500/20 text-amber-300 font-mono px-1.5 py-0.2 rounded font-bold">
                        {opt.tag}
                      </span>
                    </div>
                    <span className="text-[11px] text-stone-400 leading-relaxed">
                      {opt.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#2d333f]">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-stone-400 hover:text-white transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleExecuteExport}
                className="flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-white px-4 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md shadow-amber-950/40 cursor-pointer"
              >
                <Download size={14} />
                <span>Baixar com Extensão {exportFormat}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Export Instructions Modal */}
      {showGuideModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1c2027] border border-[#3e4758] rounded-2xl max-w-lg w-full p-5 shadow-2xl flex flex-col gap-4 text-stone-200">
            <div className="flex items-center justify-between border-b border-[#2d333f] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-600/30 border border-blue-500 flex items-center justify-center text-blue-400">
                  <Package size={18} />
                </div>
                <h3 className="text-sm font-bold text-white">
                  Integração Bidirecional com o Blockbench
                </h3>
              </div>
              <button
                onClick={() => setShowGuideModal(false)}
                className="p-1 rounded-lg hover:bg-stone-800 text-stone-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs leading-relaxed">
              {/* Feature 1: Export Game Block to Blockbench */}
              <div className="p-3 bg-[#14171d] rounded-xl border border-blue-800/40 flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-blue-300 font-bold">
                  <FolderOutput size={15} />
                  <span>1. Enviar qualquer Bloco do Jogo para o Blockbench</span>
                </div>
                <p className="text-stone-300">
                  Clique no botão <strong>"Editar Bloco do Jogo no Blockbench"</strong> no topo para escolher qualquer bloco (pedra, madeira, tocha, móveis medievais, cristais). O jogo extrai o modelo 3D com as texturas reais do mundo em um arquivo <strong>.bbmodel</strong> pronto para abrir e editar!
                </p>
              </div>

              {/* Feature 2: Import ZIP Archive */}
              <div className="p-3 bg-[#14171d] rounded-xl border border-cyan-800/40 flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-cyan-300 font-bold">
                  <FileArchive size={15} />
                  <span>2. Importar do Blockbench em arquivo ZIP (.zip)</span>
                </div>
                <p className="text-stone-300">
                  No Blockbench, salve o modelo (<strong>.json</strong>) e a textura (<strong>.png</strong>). Compacte ambos em um arquivo <strong>.zip</strong> e arraste para esta janela.
                </p>
              </div>

              {/* Feature 3: BBMODEL */}
              <div className="p-3 bg-[#14171d] rounded-xl border border-emerald-800/40 flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-emerald-300 font-bold">
                  <Check size={15} />
                  <span>3. Salvar como .BBMODEL</span>
                </div>
                <p className="text-stone-300">
                  No Blockbench, clique em <strong>File &gt; Save Project (.bbmodel)</strong>. O arquivo .bbmodel embute geometria e texturas em alta resolução. Solte direto nesta janela para jogar com ele!
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#2d333f]">
              <button
                onClick={() => setShowGuideModal(false)}
                className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
