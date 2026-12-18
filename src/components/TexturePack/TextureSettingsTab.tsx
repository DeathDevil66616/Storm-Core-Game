import React, { useState, useEffect, useMemo } from 'react';
import { 
  Package, Upload, RefreshCw, RotateCcw, ChevronUp, 
  ChevronDown, Trash2, CheckCircle, Sliders, History,
  Sparkles, Layers, ShieldCheck, Eye, EyeOff, AlertTriangle, X,
  Boxes, Plus, Search, Image as ImageIcon, FileCode
} from 'lucide-react';
import { 
  TexturePackManager, 
  InstalledTexturePack, 
  TextureGraphicSettings,
  TextureImportHistory,
  TexturePackCustomModelRegistry,
  PACK_3D_MODEL_PRESETS,
  FaceRole
} from '../../world/texturePacks';
import { BLOCK_LIST, BLOCK_DEFS } from '../../world/BlockRegistry';
import { getBlockIconUrl, getTilePreviewForResolution, TILE, TextureResolutionOption } from '../../world/TextureAtlas';
import { TexturePackImportModal } from './TexturePackImportModal';
import { DeleteTexturePackModal } from './DeleteTexturePackModal';

const PREVIEW_SAMPLE_TILES = [
  { tile: TILE.GRASS_SIDE, label: 'Grama' },
  { tile: TILE.BRICKS, label: 'Tijolos' },
  { tile: TILE.DIAMOND_ORE, label: 'Diamante' },
  { tile: TILE.OAK_PLANKS, label: 'Tábuas' },
];

export function TextureSettingsTab() {
  const [packs, setPacks] = useState<InstalledTexturePack[]>([]);
  const [settings, setSettings] = useState<TextureGraphicSettings>({
    filtering: 'nearest',
    mipmap: false,
    antiBleeding: true,
    preferredResolution: 16,
  });
  const [isImportModalOpen, setImportModalOpen] = useState(false);
  const [packToDelete, setPackToDelete] = useState<InstalledTexturePack | null>(null);
  const [isRestoreModalOpen, setRestoreModalOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [isReloading, setIsReloading] = useState(false);

  // Free Texture & 3D Model Editor state for any Texture Pack
  const [editingPackId, setEditingPackId] = useState<string | null>(null);
  const [blockSearch, setBlockSearch] = useState('');
  const [selectedBlockId, setSelectedBlockId] = useState<number>(1);
  const [selectedFaceRole, setSelectedFaceRole] = useState<FaceRole>('all');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PACK_3D_MODEL_PRESETS[0].id);
  const [editorStatusMsg, setEditorStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    return TexturePackManager.subscribe((newPacks, newSettings) => {
      setPacks(newPacks);
      setSettings(newSettings);
      if (newPacks.length > 0 && !editingPackId) {
        setEditingPackId(newPacks[0].id);
      }
    });
  }, [editingPackId]);

  const activePack = TexturePackManager.getActivePack();
  const editingPack = useMemo(
    () => packs.find(p => p.id === editingPackId) || activePack || packs[0] || null,
    [packs, editingPackId, activePack]
  );

  const filteredBlocks = useMemo(() => {
    const q = blockSearch.toLowerCase().trim();
    return BLOCK_LIST.filter(b => {
      if (b.id === 0) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.identifier.toLowerCase().includes(q) ||
        String(b.id) === q
      );
    }).slice(0, 60);
  }, [blockSearch]);

  const selectedBlockDef = BLOCK_DEFS[selectedBlockId] || BLOCK_DEFS[1];

  const showTempStatus = (msg: string) => {
    setEditorStatusMsg(msg);
    setTimeout(() => setEditorStatusMsg(null), 3500);
  };

  const handleCreateCustomPack = async () => {
    const created = await TexturePackManager.createCustomPack(
      `Pacote 3D Customizado #${packs.length + 1}`
    );
    setEditingPackId(created.id);
    showTempStatus(`Pacote "${created.name}" criado e ativado para edição livre!`);
  };

  const handleUploadBlockTexture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    let targetPack = editingPack;
    if (!targetPack) {
      targetPack = await TexturePackManager.createCustomPack('Pacote Customizado 3D');
      setEditingPackId(targetPack.id);
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl && targetPack) {
        await TexturePackManager.setPackBlockTexture(
          targetPack.id,
          selectedBlockId,
          selectedFaceRole,
          dataUrl
        );
        showTempStatus(
          `Textura (${selectedFaceRole}) aplicada ao bloco "${selectedBlockDef?.name}" no pacote "${targetPack.name}"!`
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApply3DPreset = async () => {
    const preset = PACK_3D_MODEL_PRESETS.find(p => p.id === selectedPresetId);
    if (!preset) return;

    let targetPack = editingPack;
    if (!targetPack) {
      targetPack = await TexturePackManager.createCustomPack('Pacote Customizado 3D');
      setEditingPackId(targetPack.id);
    }

    const boxes = preset.createBoxes(selectedBlockId);
    await TexturePackManager.setPackBlock3DModel(
      targetPack.id,
      selectedBlockId,
      boxes,
      preset.name
    );
    showTempStatus(
      `Modelo 3D "${preset.name}" aplicado ao bloco "${selectedBlockDef?.name}" no pacote "${targetPack.name}"!`
    );
  };

  const handleUpload3DModelJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    let targetPack = editingPack;
    if (!targetPack) {
      targetPack = await TexturePackManager.createCustomPack('Pacote Customizado 3D');
      setEditingPackId(targetPack.id);
    }

    const text = await file.text();
    const boxes = TexturePackCustomModelRegistry.parseModelJsonForBlock(text, selectedBlockId);
    if (boxes.length === 0) {
      showTempStatus('Arquivo JSON não contém elementos 3D válidos (elements, minecraft:geometry ou boxes).');
      return;
    }

    await TexturePackManager.setPackBlock3DModel(
      targetPack.id,
      selectedBlockId,
      boxes,
      file.name.replace(/\.(geo\.json|json)$/i, '')
    );
    showTempStatus(
      `Modelo 3D "${file.name}" (${boxes.length} caixas) aplicado ao bloco "${selectedBlockDef?.name}"!`
    );
  };

  const handleToggleActive = async (packId: string) => {
    await TexturePackManager.togglePackActive(packId);
  };

  const handleMovePriority = async (packId: string, dir: 'up' | 'down') => {
    await TexturePackManager.movePriority(packId, dir);
  };

  const handleConfirmDeletePack = async (packId: string) => {
    await TexturePackManager.removePack(packId);
  };

  const handleReloadTextures = async () => {
    setIsReloading(true);
    await TexturePackManager.reloadTextures();
    setTimeout(() => setIsReloading(false), 500);
  };

  const handleConfirmRestoreDefaults = async () => {
    await TexturePackManager.restoreDefaultTextures();
    setRestoreModalOpen(false);
  };

  return (
    <div className="flex flex-col gap-6 text-white text-xs">
      
      {/* Top Banner: Pacote Ativo */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-blue-900/40 via-cyan-900/30 to-zinc-900 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
            <Package size={24} />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-cyan-400 block">
              Pacote Ativo Principal
            </span>
            <p className="text-base font-black text-white">
              {activePack ? activePack.name : 'Texturas Padrão (Storm Core)'}
            </p>
            <p className="text-[11px] text-zinc-400">
              {activePack 
                ? `v${activePack.version} • Por ${activePack.author} • ${activePack.appliedTextures} texturas • ${activePack.customModels?.length || 0} modelos 3D`
                : 'Renderizando estilo canônico procedural de alta fidelidade'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCreateCustomPack}
            className="px-3.5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-cyan-500/40 font-bold text-cyan-300 flex items-center gap-1.5 transition-all"
            title="Criar novo pacote customizável de texturas e modelos 3D"
          >
            <Plus size={15} />
            <span>Novo Pacote 3D</span>
          </button>

          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 font-bold text-white flex items-center gap-2 shadow-lg shadow-cyan-950/60 transition-all hover:scale-[1.02]"
          >
            <Upload size={16} />
            <span>Importar Pacote</span>
          </button>
        </div>
      </div>

      {/* Seletor Principal de Resolução das Texturas: 16x16, 32x32, 64x64 */}
      <div className="p-4 rounded-xl bg-zinc-950/70 border border-cyan-500/30 flex flex-col gap-3.5 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 pb-2.5">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-cyan-400" />
            <div>
              <h4 className="font-bold text-sm text-white">Resolução das Texturas (16x16 Padrão • 32x32 • 64x64)</h4>
              <p className="text-[11px] text-zinc-400">
                O padrão oficial é 16x16 suave e estilizado, com adaptação automática para 32x32 e 64x64 preservando cores e formas.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 font-mono font-bold text-xs">
            Ativo: {(settings.preferredResolution === 16 || settings.preferredResolution === 32 || settings.preferredResolution === 64 ? settings.preferredResolution : 16)}x{(settings.preferredResolution === 16 || settings.preferredResolution === 32 || settings.preferredResolution === 64 ? settings.preferredResolution : 16)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {([
            {
              res: 16 as TextureResolutionOption,
              title: '16x16',
              badge: 'Padrão',
              desc: 'Visual padrão 16×16 suave e limpo em blocos nítidos, leve e fiel à estética estilizada.',
            },
            {
              res: 32 as TextureResolutionOption,
              title: '32x32',
              badge: 'Equilibrado',
              desc: 'Nitidez intermediária 32×32 adaptada com bordas mais finas e gradientes suaves.',
            },
            {
              res: 64 as TextureResolutionOption,
              title: '64x64',
              badge: 'Alta Definição',
              desc: 'Versão 64×64 detalhada mantendo a mesma paleta limpa e suavidade plastificada.',
            },
          ]).map((opt) => {
            const currentRes =
              settings.preferredResolution === 16 ||
              settings.preferredResolution === 32 ||
              settings.preferredResolution === 64
                ? settings.preferredResolution
                : 16;
            const isSelected = currentRes === opt.res;
            return (
              <button
                key={opt.res}
                type="button"
                onClick={() => TexturePackManager.updateGraphicSettings({ preferredResolution: opt.res })}
                className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'bg-cyan-950/45 border-cyan-400 shadow-lg shadow-cyan-950/50 ring-1 ring-cyan-400/40'
                    : 'bg-zinc-900/70 border-zinc-800 hover:border-zinc-600 hover:bg-zinc-900'
                }`}
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-black font-mono text-white flex items-center gap-1.5">
                      {opt.title}
                      {isSelected && <CheckCircle size={14} className="text-cyan-400" />}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        isSelected
                          ? 'bg-cyan-500 text-zinc-950'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {opt.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{opt.desc}</p>
                </div>

                {/* Amostras comparativas em tempo real */}
                <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-zinc-800/80">
                  {PREVIEW_SAMPLE_TILES.map((sample) => (
                    <div
                      key={sample.tile}
                      className="flex flex-col items-center gap-1 bg-zinc-950/70 p-1.5 rounded-lg border border-zinc-800/80"
                    >
                      <img
                        src={getTilePreviewForResolution(sample.tile, opt.res)}
                        alt={`${sample.label} ${opt.title}`}
                        className="w-10 h-10 rounded border border-zinc-700/60"
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <span className="text-[9px] text-zinc-400 font-medium truncate max-w-full">
                        {sample.label}
                      </span>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pacotes Instalados */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
          <div className="flex items-center gap-2">
            <Layers size={16} className="text-zinc-400" />
            <h4 className="font-bold text-sm text-zinc-200">Pacotes Instalados ({packs.length})</h4>
          </div>
          <span className="text-[11px] text-zinc-500">Ordem de Prioridade (de baixo para cima)</span>
        </div>

        {packs.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-zinc-800 bg-zinc-950/30 text-center flex flex-col items-center justify-center gap-2">
            <Package size={28} className="text-zinc-600" />
            <p className="text-zinc-400 font-medium">Nenhum pacote externo instalado</p>
            <p className="text-zinc-600 text-[11px]">Importe arquivos .mcpack ou .zip de Minecraft para personalizar o mundo</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {/* Exibição em ordem decrescente de prioridade */}
            {[...packs].sort((a, b) => b.priority - a.priority).map((pack, idx, arr) => (
              <div 
                key={pack.id}
                className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                  pack.active 
                    ? 'bg-zinc-950/70 border-cyan-500/40 shadow-sm' 
                    : 'bg-zinc-950/30 border-zinc-800 opacity-60'
                }`}
              >
                {/* Checkbox Ativo */}
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => handleToggleActive(pack.id)}
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
                      pack.active
                        ? 'bg-cyan-600 border-cyan-400 text-white'
                        : 'bg-zinc-800 border-zinc-700 text-transparent hover:border-zinc-500'
                    }`}
                    title={pack.active ? 'Desativar pacote' : 'Ativar pacote'}
                  >
                    <CheckCircle size={15} />
                  </button>

                  {/* Icon */}
                  {pack.iconUrl ? (
                    <img src={pack.iconUrl} alt="" className="w-10 h-10 rounded-lg object-cover border border-zinc-700 shrink-0" />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 text-zinc-400">
                      <Package size={20} />
                    </div>
                  )}

                  {/* Info */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h5 className="font-bold text-white text-xs truncate">{pack.name}</h5>
                      <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] text-zinc-400 font-mono">
                        v{pack.version}
                      </span>
                      {pack.active && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-800/80 text-[10px] text-cyan-300 font-bold">
                          ATIVO
                        </span>
                      )}
                      {(pack.customModels?.length || 0) > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-700/80 text-[10px] text-emerald-300 font-bold">
                          {pack.customModels!.length} Modelos 3D
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Autor: <strong className="text-zinc-300">{pack.author}</strong> • Texturas: <strong className="text-zinc-300">{pack.totalTextures}</strong> • Aplicadas: <strong className="text-emerald-400">{pack.appliedTextures}</strong> {pack.conflictsCount > 0 && <span className="text-amber-400">({pack.conflictsCount} resolv.)</span>}
                    </p>
                  </div>
                </div>

                {/* Priority & Actions */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingPackId(pack.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-all ${
                      editingPack?.id === pack.id
                        ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                    }`}
                    title="Editar texturas e modelos 3D deste pacote"
                  >
                    <Boxes size={13} />
                    <span>Editar 3D / Texturas</span>
                  </button>

                  <div className="flex flex-col">
                    <button
                      disabled={idx === 0}
                      onClick={() => handleMovePriority(pack.id, 'up')}
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-20 transition-colors"
                      title="Subir prioridade"
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      disabled={idx === arr.length - 1}
                      onClick={() => handleMovePriority(pack.id, 'down')}
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-20 transition-colors"
                      title="Descer prioridade"
                    >
                      <ChevronDown size={14} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPackToDelete(pack)}
                    className="p-2 text-zinc-400 hover:text-red-400 hover:bg-red-500/15 rounded-lg transition-colors ml-1 cursor-pointer border border-transparent hover:border-red-500/30"
                    title={`Excluir ${pack.name}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Editor Livre de Texturas & Modelos 3D para Qualquer Pacote */}
      <div className="p-4 rounded-xl bg-zinc-950/70 border border-cyan-500/30 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Boxes size={16} className="text-cyan-400" />
            <div>
              <h4 className="font-bold text-sm text-white">
                Alteração Livre de Texturas e Modelos 3D por Pacote
              </h4>
              <p className="text-[11px] text-zinc-400">
                Altere livremente a textura ou converta qualquer bloco para modelo 3D em qualquer pacote de textura
              </p>
            </div>
          </div>

          {packs.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-400">Pacote alvo:</span>
              <select
                value={editingPack?.id || ''}
                onChange={e => setEditingPackId(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-cyan-300 focus:outline-none focus:border-cyan-500"
              >
                {packs.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.appliedTextures} tex, {p.customModels?.length || 0} 3D)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {editorStatusMsg && (
          <div className="px-3 py-2 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2">
            <CheckCircle size={14} className="text-emerald-400 shrink-0" />
            <span>{editorStatusMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Coluna 1: Seleção de Bloco + Textura Livre */}
          <div className="p-3.5 rounded-xl bg-zinc-900/70 border border-zinc-800 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-zinc-200 flex items-center gap-1.5">
                <ImageIcon size={14} className="text-cyan-400" />
                1. Selecionar Bloco & Alterar Textura
              </span>
              <span className="text-[10px] font-mono text-zinc-400">
                ID #{selectedBlockDef?.id} • {selectedBlockDef?.identifier}
              </span>
            </div>

            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2.5 text-zinc-500" />
              <input
                type="text"
                value={blockSearch}
                onChange={e => setBlockSearch(e.target.value)}
                placeholder="Buscar qualquer bloco (ex: grass, oak_planks, poppy, diamond)..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <img
                src={getBlockIconUrl(selectedBlockId)}
                alt={selectedBlockDef?.name}
                className="w-10 h-10 rounded-lg border border-zinc-700 bg-zinc-950 shrink-0"
              />
              <select
                value={selectedBlockId}
                onChange={e => setSelectedBlockId(Number(e.target.value))}
                className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-2 text-xs font-semibold text-white focus:outline-none focus:border-cyan-500"
              >
                {filteredBlocks.map(b => (
                  <option key={b.id} value={b.id}>
                    #{b.id} — {b.name} ({b.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={selectedFaceRole}
                onChange={e => setSelectedFaceRole(e.target.value as FaceRole)}
                className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300"
              >
                <option value="all">Todas as Faces</option>
                <option value="side">Faces Laterais</option>
                <option value="top">Face Superior (+Y)</option>
                <option value="bottom">Face Inferior (-Y)</option>
              </select>

              <label className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer flex items-center gap-1.5 transition-colors">
                <Upload size={13} />
                <span>Substituir PNG</span>
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  onChange={handleUploadBlockTexture}
                  className="hidden"
                />
              </label>

              {editingPack && editingPack.translations.some(t => t.targetNumericId === selectedBlockId) && (
                <button
                  type="button"
                  onClick={() => TexturePackManager.removePackBlockTexture(editingPack.id, selectedBlockId)}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-red-950/60 text-zinc-300 hover:text-red-300 border border-zinc-700 text-[11px]"
                >
                  Restaurar Textura
                </button>
              )}
            </div>
          </div>

          {/* Coluna 2: Conversão e Importação Livre para Modelo 3D */}
          <div className="p-3.5 rounded-xl bg-zinc-900/70 border border-zinc-800 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-zinc-200 flex items-center gap-1.5">
                <Boxes size={14} className="text-emerald-400" />
                2. Modelo 3D Livre para "{selectedBlockDef?.name}"
              </span>
              {editingPack?.customModels?.some(m => m.blockId === selectedBlockId) && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-600/60 text-[10px] text-emerald-300 font-bold">
                  3D ATIVO NO PACOTE
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-zinc-400">Aplicar Geometria 3D Pronta ao Bloco:</span>
              <div className="flex items-center gap-2">
                <select
                  value={selectedPresetId}
                  onChange={e => setSelectedPresetId(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  {PACK_3D_MODEL_PRESETS.map(preset => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleApply3DPreset}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 transition-colors"
                >
                  Aplicar 3D
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
              <label className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-semibold cursor-pointer flex items-center gap-1.5 transition-colors">
                <FileCode size={13} className="text-cyan-400" />
                <span>Importar Modelo 3D (.json / .geo.json)</span>
                <input
                  type="file"
                  accept=".json,.geo.json,application/json"
                  onChange={handleUpload3DModelJson}
                  className="hidden"
                />
              </label>

              {editingPack?.customModels?.some(m => m.blockId === selectedBlockId) && (
                <button
                  type="button"
                  onClick={() => TexturePackManager.removePackBlock3DModel(editingPack.id, selectedBlockId)}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-red-950/60 text-zinc-300 hover:text-red-300 border border-zinc-700 text-[11px]"
                >
                  Remover 3D
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Lista de Modelos 3D Ativos no Pacote Selecionado */}
        {editingPack && editingPack.customModels && editingPack.customModels.length > 0 && (
          <div className="pt-2 border-t border-zinc-800/80 flex flex-col gap-2">
            <span className="text-[11px] font-bold text-zinc-300">
              Modelos 3D ativos no pacote "{editingPack.name}" ({editingPack.customModels.length}):
            </span>
            <div className="flex flex-wrap gap-2">
              {editingPack.customModels.map(cm => (
                <div
                  key={cm.blockId}
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-emerald-500/30 flex items-center gap-2 text-[11px]"
                >
                  <img
                    src={getBlockIconUrl(cm.blockId)}
                    alt=""
                    className="w-4 h-4 rounded"
                  />
                  <span className="font-bold text-white">#{cm.blockId} {BLOCK_DEFS[cm.blockId]?.name || cm.blockIdentifier}</span>
                  <span className="text-emerald-400">({cm.boxes.length} caixas 3D)</span>
                  <button
                    type="button"
                    onClick={() => TexturePackManager.removePackBlock3DModel(editingPack.id, cm.blockId)}
                    className="text-zinc-500 hover:text-red-400 ml-1"
                    title="Remover modelo 3D deste bloco"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Configurações Gráficas e de Filtragem */}
      <div className="p-4 rounded-xl bg-zinc-950/50 border border-zinc-800 flex flex-col gap-4">
        <div className="flex items-center gap-2 border-b border-zinc-800 pb-2">
          <Sliders size={16} className="text-cyan-400" />
          <h4 className="font-bold text-sm text-zinc-200">Parâmetros de Renderização e Filtragem</h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Filtragem de Textura */}
          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-zinc-300">Filtragem de Textura</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => TexturePackManager.updateGraphicSettings({ filtering: 'nearest' })}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-all ${
                  settings.filtering === 'nearest'
                    ? 'bg-cyan-600 border-cyan-400 text-white'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
                }`}
              >
                Pixel Art (Nearest)
              </button>
              <button
                onClick={() => TexturePackManager.updateGraphicSettings({ filtering: 'linear' })}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-all ${
                  settings.filtering === 'linear'
                    ? 'bg-cyan-600 border-cyan-400 text-white'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
                }`}
              >
                Suave (Linear)
              </button>
            </div>
            <p className="text-[10px] text-zinc-500 mt-0.5">Pixel Art preserva o visual clássico nítido 16x/64x sem borrões.</p>
          </div>

          {/* Mipmapping */}
          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-zinc-300">Mipmapping</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => TexturePackManager.updateGraphicSettings({ mipmap: true })}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-all ${
                  settings.mipmap
                    ? 'bg-cyan-600 border-cyan-400 text-white'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
                }`}
              >
                Ativado
              </button>
              <button
                onClick={() => TexturePackManager.updateGraphicSettings({ mipmap: false })}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-all ${
                  !settings.mipmap
                    ? 'bg-cyan-600 border-cyan-400 text-white'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
                }`}
              >
                Desativado
              </button>
            </div>
            <p className="text-[10px] text-zinc-500 mt-0.5">Reduz ruído em blocos distantes.</p>
          </div>
        </div>

        {/* Anti-bleeding UV padding */}
        <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
          <div>
            <p className="font-semibold text-zinc-300">Anti-Bleeding Padding</p>
            <p className="text-[10px] text-zinc-500">Adiciona proteção de borda para evitar vazamento entre tiles no atlas</p>
          </div>
          <button
            onClick={() => TexturePackManager.updateGraphicSettings({ antiBleeding: !settings.antiBleeding })}
            className={`w-11 h-6 rounded-full transition-colors relative ${settings.antiBleeding ? 'bg-cyan-600' : 'bg-zinc-800'}`}
          >
            <span className={`block w-4 h-4 bg-white rounded-full transition-transform transform ${settings.antiBleeding ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </div>
      </div>

      {/* Global Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
        <div className="flex gap-2">
          <button
            onClick={handleReloadTextures}
            disabled={isReloading}
            className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700 font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={isReloading ? 'animate-spin' : ''} />
            <span>Recarregar Texturas</span>
          </button>

          <button
            type="button"
            onClick={() => setRestoreModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw size={14} />
            <span>Restaurar Texturas Padrão</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowHistory(prev => !prev)}
          className="px-3 py-2 rounded-xl text-zinc-400 hover:text-zinc-200 flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <History size={14} />
          <span>{showHistory ? 'Ocultar Histórico' : 'Ver Histórico'}</span>
        </button>
      </div>

      {/* History Drawer */}
      {showHistory && (
        <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 flex flex-col gap-2 animate-in fade-in">
          <span className="font-bold text-xs text-zinc-300">Auditoria e Rastreabilidade de Importações</span>
          {TextureImportHistory.getEntries().length === 0 ? (
            <p className="text-zinc-500 text-[11px]">Nenhuma importação registrada ainda.</p>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-2 pr-1 font-mono text-[11px]">
              {TextureImportHistory.getEntries().map(h => (
                <div key={h.id} className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-white">{h.packName}</span>
                    <span className="text-zinc-500 ml-2">v{h.version}</span>
                    <span className="text-cyan-400 ml-2">[{h.origin}]</span>
                    <div className="text-[10px] text-zinc-400 mt-0.5">
                      Assets: {h.assetsCount} • Conflitos resolvidos: {h.conflictsResolved} • Status: {h.status}
                    </div>
                  </div>
                  <span className="text-zinc-500 text-[10px]">
                    {new Date(h.importedAt).toLocaleDateString()} {new Date(h.importedAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pop-up Modal de Exclusão Efetiva de Pacote */}
      <DeleteTexturePackModal
        isOpen={!!packToDelete}
        pack={packToDelete}
        onClose={() => setPackToDelete(null)}
        onConfirm={handleConfirmDeletePack}
      />

      {/* Pop-up Modal de Restauração de Texturas Originais */}
      {isRestoreModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/85 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-zinc-900 border border-cyan-500/40 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-zinc-800 flex items-center justify-between bg-gradient-to-r from-blue-950/40 to-zinc-900">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                  <RotateCcw size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Restaurar Texturas Originais</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">Estilo canônico procedural Storm Core</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRestoreModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 text-xs text-zinc-300 space-y-3">
              <p>
                Deseja restaurar as texturas nativas do jogo? Todos os pacotes ativos serão desativados temporariamente e o mundo voltará ao visual procedural de alta resolução padrão.
              </p>
              <div className="p-3 rounded-xl bg-zinc-950/60 border border-zinc-800 text-[11px] text-zinc-400">
                Seus pacotes importados continuarão salvos e poderão ser reativados a qualquer momento.
              </div>
            </div>

            <div className="p-4 bg-zinc-950/70 border-t border-zinc-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRestoreModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmRestoreDefaults}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-lg shadow-cyan-950/60"
              >
                Confirmar Restauração
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Modal */}
      <TexturePackImportModal 
        isOpen={isImportModalOpen} 
        onClose={() => setImportModalOpen(false)} 
      />
    </div>
  );
}
