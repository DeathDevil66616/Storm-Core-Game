import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_MATERIAL_ARCHETYPES,
  AcousticsPreset,
  MaterialSoundArchetype,
  SoundEngine,
  SoundSettings,
  classifyBlockArchetype,
  getArchetypeLabelPt,
  getBlockAcousticProfile,
} from '../audio/SoundEngine';
import {
  BlockSoundAction,
  CustomAudioEntry,
  GAME_SOUND_EVENTS,
  GameSoundEventCategory,
  GameSoundEventDef,
  GameSoundEventId,
  customSoundManager,
} from '../audio/CustomSoundManager';
import {
  BLOCK_DEFS,
  getBlockPrimaryColor,
  isBloodBlock,
  isCorpsePartBlock,
  isFloraBlock,
  isLavaBlock,
  isPebbleBlock,
  isWaterBlock,
} from '../world/BlockRegistry';

function getBlockDisplayName(blockId: number): string {
  const def = BLOCK_DEFS[blockId];
  if (!def) return `Bloco #${blockId}`;
  return def.name || def.identifier || `Bloco #${blockId}`;
}

const BLOCK_ACTIONS: Array<{ id: BlockSoundAction; label: string; desc: string; icon: string }> = [
  {
    id: 'break',
    label: 'Quebrar Bloco',
    desc: 'Som de fratura, colapso e estilhaços ao destruir o bloco',
    icon: '⛏️',
  },
  {
    id: 'step',
    label: 'Andar em Cima (Passo)',
    desc: 'Som de contato do calcanhar/sola e atrito ao caminhar ou correr',
    icon: '👣',
  },
  {
    id: 'place',
    label: 'Colocar Bloco',
    desc: 'Som de impacto de massa firme e encaixe físico no mundo',
    icon: '🧱',
  },
  {
    id: 'hit',
    label: 'Bater / Minerar',
    desc: 'Som progressivo de golpe enquanto o bloco está sendo quebrado',
    icon: '🔨',
  },
];

type BlockFilterCat =
  | 'all'
  | 'custom'
  | 'terrain'
  | 'stone'
  | 'wood'
  | 'flora'
  | 'liquids'
  | 'inferno'
  | 'corpse'
  | 'pebbles';

const EVENT_CATEGORIES: Array<{ id: 'all' | GameSoundEventCategory; label: string }> = [
  { id: 'all', label: 'Todos os Eventos' },
  { id: 'ambience', label: 'Ambiente & Vento' },
  { id: 'liquids', label: 'Lava, Água & Sangue' },
  { id: 'player', label: 'Jogador & Sobrevivência' },
  { id: 'items', label: 'Itens 3D & Física' },
  { id: 'portals_explosions', label: 'Portais, Trovão & Explosão' },
  { id: 'ui', label: 'Interface' },
];

export const SoundStudioPanel: React.FC = () => {
  const [soundSettings, setSoundSettings] = useState<SoundSettings>(() => SoundEngine.getSettings());
  const [studioTab, setStudioTab] = useState<'mixer' | 'blocks' | 'events'>('blocks');
  const [managerVersion, setManagerVersion] = useState<number>(() => customSoundManager.getVersion());

  // Block browser state
  const [blockSearch, setBlockSearch] = useState('');
  const [blockCat, setBlockCat] = useState<BlockFilterCat>('all');
  const [selectedBlockId, setSelectedBlockId] = useState<number>(1);
  const [urlInputAction, setUrlInputAction] = useState<BlockSoundAction | null>(null);
  const [urlInputValue, setUrlInputValue] = useState('');

  // Event browser state
  const [eventCat, setEventCat] = useState<'all' | GameSoundEventCategory>('all');
  const [eventSearch, setEventSearch] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<GameSoundEventId>('inferno_pressure_wind');
  const [eventUrlMode, setEventUrlMode] = useState(false);
  const [eventUrlValue, setEventUrlValue] = useState('');

  // Microphone recording state
  const [recordingTarget, setRecordingTarget] = useState<
    | { kind: 'block'; blockId: number; action: BlockSoundAction }
    | { kind: 'event'; eventId: GameSoundEventId }
    | null
  >(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Waveform visualizer state
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [lastPreviewInfo, setLastPreviewInfo] = useState<{
    title: string;
    subtitle: string;
    duration: number;
    isCustom: boolean;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsub = customSoundManager.subscribe(() => {
      setManagerVersion(customSoundManager.getVersion());
    });
    return unsub;
  }, []);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const drawWaveform = (samples: Float32Array, isCustom: boolean) => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background grid
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.moveTo(0, h * 0.25);
    ctx.lineTo(w, h * 0.25);
    ctx.moveTo(0, h * 0.75);
    ctx.lineTo(w, h * 0.75);
    ctx.stroke();

    if (!samples || samples.length === 0) return;

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    if (isCustom) {
      grad.addColorStop(0, '#34d399');
      grad.addColorStop(0.5, '#10b981');
      grad.addColorStop(1, '#059669');
    } else {
      grad.addColorStop(0, '#fbbf24');
      grad.addColorStop(0.5, '#f59e0b');
      grad.addColorStop(1, '#ef4444');
    }

    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();

    const step = Math.max(1, Math.floor(samples.length / w));
    const mid = h / 2;

    for (let x = 0; x < w; x++) {
      const start = x * step;
      let min = 0;
      let max = 0;
      for (let j = 0; j < step && start + j < samples.length; j++) {
        const v = samples[start + j];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const yMin = mid + min * (mid * 0.88);
      const yMax = mid + max * (mid * 0.88);
      ctx.moveTo(x, yMin);
      ctx.lineTo(x, yMax);
    }
    ctx.stroke();
  };

  const handleUpdateSoundSetting = <K extends keyof SoundSettings>(key: K, val: SoundSettings[K]) => {
    const next = { ...soundSettings, [key]: val };
    setSoundSettings(next);
    SoundEngine.updateSettings({ [key]: val });
  };

  // Build filtered block list
  const allValidBlocks = useMemo(() => {
    const list: Array<{
      id: number;
      name: string;
      identifier: string;
      color: string;
      archetype: MaterialSoundArchetype;
    }> = [];
    for (const idStr of Object.keys(BLOCK_DEFS)) {
      const id = parseInt(idStr, 10);
      const def = BLOCK_DEFS[id];
      if (!def) continue;
      list.push({
        id,
        name: getBlockDisplayName(id),
        identifier: def.identifier || `block_${id}`,
        color: getBlockPrimaryColor(id),
        archetype: classifyBlockArchetype(id),
      });
    }
    return list;
  }, []);

  const filteredBlocks = useMemo(() => {
    const q = blockSearch.trim().toLowerCase();
    return allValidBlocks.filter((b) => {
      if (blockCat === 'custom' && !customSoundManager.hasCustomBlockConfig(b.id)) return false;
      if (blockCat === 'liquids' && !isWaterBlock(b.id) && !isLavaBlock(b.id) && !isBloodBlock(b.id)) return false;
      if (blockCat === 'flora' && !isFloraBlock(b.id) && b.archetype !== 'foliage_leaves') return false;
      if (blockCat === 'corpse' && !isCorpsePartBlock(b.id) && b.archetype !== 'petrified_bone') return false;
      if (blockCat === 'pebbles' && !isPebbleBlock(b.id)) return false;
      if (
        blockCat === 'wood' &&
        b.archetype !== 'hardwood_log' &&
        b.archetype !== 'wooden_planks' &&
        b.archetype !== 'bamboo_cane'
      )
        return false;
      if (
        blockCat === 'stone' &&
        b.archetype !== 'igneous_stone' &&
        b.archetype !== 'deep_slate_basalt' &&
        b.archetype !== 'sandstone_terracotta' &&
        b.archetype !== 'volcanic_hellstone' &&
        b.archetype !== 'crystalline_quartz' &&
        b.archetype !== 'obsidian_glassy' &&
        b.archetype !== 'metallic_iron_copper'
      )
        return false;
      if (
        blockCat === 'terrain' &&
        b.archetype !== 'grass_turf' &&
        b.archetype !== 'soil_dirt' &&
        b.archetype !== 'coarse_gravel' &&
        b.archetype !== 'fine_sand' &&
        b.archetype !== 'wet_clay_mud' &&
        b.archetype !== 'crisp_snow' &&
        b.archetype !== 'glacial_ice'
      )
        return false;
      if (
        blockCat === 'inferno' &&
        !b.identifier.includes('hell') &&
        !b.identifier.includes('inferno') &&
        !b.identifier.includes('basalt') &&
        !b.identifier.includes('sulfur') &&
        !b.identifier.includes('magma') &&
        !b.identifier.includes('ash') &&
        !b.identifier.includes('ember') &&
        !b.identifier.includes('charred')
      )
        return false;

      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.identifier.toLowerCase().includes(q) ||
        String(b.id) === q
      );
    });
  }, [allValidBlocks, blockSearch, blockCat, managerVersion]);

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return GAME_SOUND_EVENTS.filter((ev) => {
      if (eventCat !== 'all' && ev.category !== eventCat) return false;
      if (!q) return true;
      return (
        ev.labelPt.toLowerCase().includes(q) ||
        ev.descriptionPt.toLowerCase().includes(q) ||
        ev.id.toLowerCase().includes(q)
      );
    });
  }, [eventCat, eventSearch]);

  const activeBlockProfile = useMemo(
    () => getBlockAcousticProfile(selectedBlockId),
    [selectedBlockId, managerVersion]
  );
  const activeBlockOverride = useMemo(
    () => customSoundManager.getBlockAcousticOverride(selectedBlockId),
    [selectedBlockId, managerVersion]
  );

  const selectedEventDef: GameSoundEventDef = useMemo(
    () => GAME_SOUND_EVENTS.find((e) => e.id === selectedEventId) || GAME_SOUND_EVENTS[0],
    [selectedEventId]
  );
  const selectedEventOverride = useMemo(
    () => customSoundManager.getEventOverride(selectedEventId),
    [selectedEventId, managerVersion]
  );
  const selectedEventCustomEntry = useMemo(
    () => customSoundManager.getEventCustomEntry(selectedEventId),
    [selectedEventId, managerVersion]
  );

  const triggerBlockPreview = (blockId: number, action: BlockSoundAction) => {
    const res = SoundEngine.previewBlockAction(blockId, action);
    if (res) {
      const actionObj = BLOCK_ACTIONS.find((a) => a.id === action);
      setLastPreviewInfo({
        title: `${getBlockDisplayName(blockId)} (#${blockId}) — ${actionObj?.label || action}`,
        subtitle: res.isCustom
          ? 'Áudio Personalizado Ativo'
          : `Síntese Física Foley: ${activeBlockProfile.labelPt} (${Math.round(activeBlockProfile.baseFreqHz)} Hz)`,
        duration: res.duration,
        isCustom: res.isCustom,
      });
      drawWaveform(res.samples, res.isCustom);
    }
  };

  const triggerEventPreview = (eventId: GameSoundEventId) => {
    const res = SoundEngine.previewGameEvent(eventId);
    const def = GAME_SOUND_EVENTS.find((e) => e.id === eventId);
    if (res && def) {
      setLastPreviewInfo({
        title: `${def.labelPt}`,
        subtitle: res.isCustom ? 'Áudio Personalizado do Evento' : 'Acústica Física / Ambiental Nativa',
        duration: res.duration,
        isCustom: res.isCustom,
      });
      drawWaveform(res.samples, res.isCustom);
    }
  };

  // File upload handler for a Block Action
  const handleUploadBlockAudio = async (blockId: number, action: BlockSoundAction, file: File | null) => {
    if (!file) return;
    try {
      await customSoundManager.setBlockCustomSoundFromFile(blockId, action, file);
      showToast(`Som "${file.name}" adicionado para ${getBlockDisplayName(blockId)} (${action})!`);
      triggerBlockPreview(blockId, action);
    } catch (err) {
      showToast(`Erro ao carregar áudio: ${(err as Error)?.message || 'formato inválido'}`);
    }
  };

  // File upload handler for a Game Event
  const handleUploadEventAudio = async (eventId: GameSoundEventId, file: File | null) => {
    if (!file) return;
    try {
      await customSoundManager.setEventCustomSoundFromFile(eventId, file);
      const def = GAME_SOUND_EVENTS.find((e) => e.id === eventId);
      showToast(`Som "${file.name}" adicionado ao evento ${def?.labelPt || eventId}!`);
      triggerEventPreview(eventId);
    } catch (err) {
      showToast(`Erro ao carregar áudio: ${(err as Error)?.message || 'formato inválido'}`);
    }
  };

  // Microphone recording start/stop
  const startMicRecording = async (
    target:
      | { kind: 'block'; blockId: number; action: BlockSoundAction }
      | { kind: 'event'; eventId: GameSoundEventId }
  ) => {
    if (recordingTarget) {
      stopMicRecording();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0) {
          if (target.kind === 'block') {
            await customSoundManager.setBlockCustomSoundFromBlob(
              target.blockId,
              target.action,
              blob,
              `Gravação Mic (${new Date().toLocaleTimeString()})`
            );
            showToast(`Gravação salva para ${getBlockDisplayName(target.blockId)}!`);
            triggerBlockPreview(target.blockId, target.action);
          } else {
            await customSoundManager.setEventCustomSoundFromBlob(
              target.eventId,
              blob,
              `Gravação Mic (${new Date().toLocaleTimeString()})`
            );
            showToast(`Gravação salva para o evento!`);
            triggerEventPreview(target.eventId);
          }
        }
        setRecordingTarget(null);
        setRecordingSeconds(0);
      };

      mediaRecorderRef.current = recorder;
      setRecordingTarget(target);
      setRecordingSeconds(0);
      recorder.start();

      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => {
          if (s >= 6) {
            stopMicRecording();
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      showToast('Permissão de microfone negada ou indisponível no navegador.');
    }
  };

  const stopMicRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
  };

  // Export & Import Sound Pack
  const handleExportSoundPack = () => {
    const json = customSoundManager.exportSoundPackJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `storm_core_sound_pack_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Pacote de sons exportado com sucesso!');
  };

  const handleImportSoundPack = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const res = await customSoundManager.importSoundPackJson(text);
      showToast(`Pacote importado: ${res.importedCount} sons/ajustes aplicados!`);
    } catch {
      showToast('Arquivo de pacote de sons inválido.');
    }
  };

  const customizedBlocksCount = customSoundManager.getCustomizedBlockIds().length;
  const customizedEventsCount = customSoundManager.getCustomizedEventIds().length;

  return (
    <div className="space-y-4 text-zinc-200">
      {/* Status Toast */}
      {statusMessage && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold shadow-lg">
          <span>✓ {statusMessage}</span>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-emerald-300 hover:text-white ml-4 text-xs font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Navigation Pills + Waveform Monitor Bar */}
      <div className="p-4 rounded-xl bg-zinc-900/90 border border-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setStudioTab('blocks')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                studioTab === 'blocks'
                  ? 'bg-amber-500 text-black shadow-md shadow-amber-500/20'
                  : 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              🧱 Sons por Bloco ({allValidBlocks.length})
              {customizedBlocksCount > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-black/25 text-[10px]">
                  {customizedBlocksCount} editados
                </span>
              )}
            </button>

            <button
              onClick={() => setStudioTab('events')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                studioTab === 'events'
                  ? 'bg-amber-500 text-black shadow-md shadow-amber-500/20'
                  : 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              🌋 Sons de Eventos & Ambiente ({GAME_SOUND_EVENTS.length})
              {customizedEventsCount > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-black/25 text-[10px]">
                  {customizedEventsCount} editados
                </span>
              )}
            </button>

            <button
              onClick={() => setStudioTab('mixer')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                studioTab === 'mixer'
                  ? 'bg-amber-500 text-black shadow-md shadow-amber-500/20'
                  : 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              🎚️ Mixagem, Reverb & Pacotes
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleUpdateSoundSetting('soundEnabled', !soundSettings.soundEnabled)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border transition-all ${
                soundSettings.soundEnabled
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-red-500/20 border-red-500/50 text-red-300'
              }`}
            >
              {soundSettings.soundEnabled ? '🔊 Áudio Ativo' : '🔇 Áudio Mudo'}
            </button>
          </div>
        </div>

        {/* Live Acoustic Waveform Oscilloscope */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center bg-black/50 p-3 rounded-xl border border-white/5">
          <div className="md:col-span-1 space-y-0.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
              Monitor Acústico em Tempo Real
            </div>
            <div className="text-xs font-bold text-white truncate">
              {lastPreviewInfo ? lastPreviewInfo.title : 'Selecione e teste qualquer bloco ou evento'}
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {lastPreviewInfo
                ? `${lastPreviewInfo.subtitle} • ${(lastPreviewInfo.duration * 1000).toFixed(0)} ms`
                : 'Motor Foley Multi-Camadas (4 Ressonadores Modais + Ruído Velvet + Reverberação Estéreo)'}
            </div>
          </div>
          <div className="md:col-span-2">
            <canvas
              ref={waveformCanvasRef}
              width={520}
              height={64}
              className="w-full h-16 rounded-lg border border-white/10 bg-zinc-950"
            />
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: SONS POR BLOCO (CUSTOM AUDIO + REALISTIC FOLEY TUNING)        */}
      {/* ==================================================================== */}
      {studioTab === 'blocks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Block Browser */}
          <div className="lg:col-span-5 flex flex-col bg-zinc-900/80 border border-white/10 rounded-xl p-3.5 space-y-3 max-h-[600px]">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Catálogo de Blocos ({filteredBlocks.length})
                </span>
                {customizedBlocksCount > 0 && (
                  <button
                    onClick={() => setBlockCat(blockCat === 'custom' ? 'all' : 'custom')}
                    className="text-[11px] text-emerald-400 hover:underline font-semibold"
                  >
                    {blockCat === 'custom' ? 'Mostrar Todos' : `Ver ${customizedBlocksCount} Personalizados`}
                  </button>
                )}
              </div>

              <input
                type="text"
                value={blockSearch}
                onChange={(e) => setBlockSearch(e.target.value)}
                placeholder="Buscar bloco por nome, ID ou código (ex: grama, pedra, sangue, 14)..."
                className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
              />

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', 'Todos'],
                    ['custom', '★ Editados'],
                    ['terrain', 'Terreno'],
                    ['stone', 'Pedras'],
                    ['wood', 'Madeiras'],
                    ['flora', 'Flora'],
                    ['liquids', 'Líquidos/Sangue'],
                    ['inferno', 'Inferno'],
                    ['corpse', 'Corpos/Ossos'],
                    ['pebbles', 'Pedrinhas'],
                  ] as Array<[BlockFilterCat, string]>
                ).map(([catId, label]) => (
                  <button
                    key={catId}
                    onClick={() => setBlockCat(catId)}
                    className={`px-2 py-1 rounded text-[10px] font-bold uppercase transition-colors ${
                      blockCat === catId
                        ? 'bg-amber-500 text-black'
                        : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1 pr-1 min-h-[340px]">
              {filteredBlocks.slice(0, 260).map((b) => {
                const isSelected = b.id === selectedBlockId;
                const hasCustom = customSoundManager.hasCustomBlockConfig(b.id);
                return (
                  <button
                    key={b.id}
                    onClick={() => {
                      setSelectedBlockId(b.id);
                      triggerBlockPreview(b.id, 'break');
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-all border ${
                      isSelected
                        ? 'bg-amber-500/20 border-amber-400/60 text-white'
                        : 'bg-zinc-950/50 border-white/5 text-zinc-300 hover:bg-zinc-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-5 h-5 rounded border border-white/20 shrink-0 shadow-inner"
                        style={{ backgroundColor: b.color }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate flex items-center gap-1.5">
                          <span>{b.name}</span>
                          <span className="text-[10px] text-zinc-500 font-mono">#{b.id}</span>
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {getArchetypeLabelPt(
                            customSoundManager.getBlockAcousticOverride(b.id)?.archetypeOverride || b.archetype
                          )}
                        </div>
                      </div>
                    </div>
                    {hasCustom && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-bold uppercase shrink-0">
                        Personalizado
                      </span>
                    )}
                  </button>
                );
              })}
              {filteredBlocks.length > 260 && (
                <div className="text-center py-2 text-[11px] text-zinc-500">
                  Mostrando 260 de {filteredBlocks.length} blocos. Use a barra de busca acima para filtrar mais.
                </div>
              )}
              {filteredBlocks.length === 0 && (
                <div className="text-center py-8 text-xs text-zinc-500">
                  Nenhum bloco encontrado para esse filtro.
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Selected Block Sound Editor */}
          <div className="lg:col-span-7 bg-zinc-900/80 border border-white/10 rounded-xl p-4 space-y-4">
            {/* Selected Block Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-xl border-2 border-white/20 shadow-lg shrink-0"
                  style={{ backgroundColor: getBlockPrimaryColor(selectedBlockId) }}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-white">
                      {getBlockDisplayName(selectedBlockId)}
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 text-xs font-mono">
                      ID #{selectedBlockId}
                    </span>
                  </div>
                  <p className="text-xs text-amber-300/90 font-medium">
                    Arquétipo Físico: {activeBlockProfile.labelPt} • Base {Math.round(activeBlockProfile.baseFreqHz)} Hz •
                    Formantes {Math.round(activeBlockProfile.formant1Hz)}/{Math.round(activeBlockProfile.formant2Hz)} Hz
                  </p>
                </div>
              </div>

              {customSoundManager.hasCustomBlockConfig(selectedBlockId) && (
                <button
                  onClick={async () => {
                    await customSoundManager.resetBlockAll(selectedBlockId);
                    showToast(`Sons originais restaurados para ${getBlockDisplayName(selectedBlockId)}!`);
                    triggerBlockPreview(selectedBlockId, 'break');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 text-xs font-bold transition-colors"
                >
                  ↺ Restaurar Bloco Padrão
                </button>
              )}
            </div>

            {/* 4 Action Cards: Break, Step, Place, Hit */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                1. Adicionar ou Substituir Sons para Cada Ação do Bloco
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {BLOCK_ACTIONS.map((act) => {
                  const customEntry: CustomAudioEntry | undefined = customSoundManager.getBlockCustomEntry(
                    selectedBlockId,
                    act.id
                  );
                  const isRecThis =
                    recordingTarget?.kind === 'block' &&
                    recordingTarget.blockId === selectedBlockId &&
                    recordingTarget.action === act.id;

                  return (
                    <div
                      key={act.id}
                      className={`p-3 rounded-xl border transition-all space-y-2 ${
                        customEntry
                          ? 'bg-emerald-950/25 border-emerald-500/40'
                          : 'bg-zinc-950/60 border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span>{act.icon}</span>
                            <span>{act.label}</span>
                          </div>
                          <div className="text-[10px] text-zinc-400 leading-tight mt-0.5">{act.desc}</div>
                        </div>
                        <button
                          onClick={() => triggerBlockPreview(selectedBlockId, act.id)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs shrink-0 shadow"
                        >
                          ▶ Ouvir
                        </button>
                      </div>

                      {customEntry ? (
                        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] text-emerald-200">
                          <span className="truncate font-semibold">🎵 {customEntry.fileName}</span>
                          <button
                            onClick={async () => {
                              await customSoundManager.removeBlockCustomSound(selectedBlockId, act.id);
                              showToast(`Som personalizado removido de ${act.label}.`);
                              triggerBlockPreview(selectedBlockId, act.id);
                            }}
                            className="text-red-300 hover:text-red-200 font-bold ml-2 shrink-0"
                            title="Remover som personalizado"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <div className="text-[10px] text-zinc-500 italic">
                          Usando síntese física realista exclusiva do bloco #{selectedBlockId}
                        </div>
                      )}

                      {/* Upload / Record / URL Controls */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold border border-white/10 transition-colors">
                          📁 Enviar Áudio
                          <input
                            type="file"
                            accept="audio/*,.wav,.mp3,.ogg,.webm,.flac,.m4a"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0] || null;
                              handleUploadBlockAudio(selectedBlockId, act.id, file);
                              e.target.value = '';
                            }}
                          />
                        </label>

                        <button
                          onClick={() =>
                            startMicRecording({
                              kind: 'block',
                              blockId: selectedBlockId,
                              action: act.id,
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                            isRecThis
                              ? 'bg-red-600 text-white border-red-400 animate-pulse'
                              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-white/10'
                          }`}
                        >
                          {isRecThis ? `⏹ Parar (${recordingSeconds}s)` : '🎙️ Gravar Mic'}
                        </button>

                        <button
                          onClick={() => {
                            setUrlInputAction(urlInputAction === act.id ? null : act.id);
                            setUrlInputValue('');
                          }}
                          className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] font-semibold border border-white/10"
                        >
                          🔗 URL
                        </button>
                      </div>

                      {urlInputAction === act.id && (
                        <div className="flex items-center gap-1.5 pt-1">
                          <input
                            type="url"
                            value={urlInputValue}
                            onChange={(e) => setUrlInputValue(e.target.value)}
                            placeholder="https://exemplo.com/som.wav"
                            className="flex-1 px-2 py-1 rounded bg-black/60 border border-white/15 text-[11px] text-white"
                          />
                          <button
                            onClick={async () => {
                              if (!urlInputValue.trim()) return;
                              try {
                                await customSoundManager.setBlockCustomSoundFromUrl(
                                  selectedBlockId,
                                  act.id,
                                  urlInputValue.trim()
                                );
                                setUrlInputAction(null);
                                showToast('URL de áudio vinculada com sucesso!');
                                triggerBlockPreview(selectedBlockId, act.id);
                              } catch {
                                showToast('Não foi possível carregar o áudio dessa URL.');
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-amber-500 text-black font-bold text-[11px]"
                          >
                            Salvar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Physical Acoustic Modeling Sliders for the Selected Block */}
            <div className="p-3.5 rounded-xl bg-zinc-950/70 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  2. Ajuste Físico de Material e Acústica deste Bloco
                </span>
                <span className="text-[10px] text-zinc-400">
                  Altera o timbre realista em tempo real
                </span>
              </div>

              {/* Material Archetype Override Selector */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-300">
                  Material Acústico Base (Foley Físico):
                </label>
                <select
                  value={activeBlockOverride?.archetypeOverride || classifyBlockArchetype(selectedBlockId)}
                  onChange={(e) => {
                    customSoundManager.setBlockAcousticOverride(selectedBlockId, {
                      archetypeOverride: e.target.value as MaterialSoundArchetype,
                    });
                    SoundEngine.invalidateBlockCache(selectedBlockId);
                    triggerBlockPreview(selectedBlockId, 'break');
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  {ALL_MATERIAL_ARCHETYPES.map((arch) => (
                    <option key={arch.id} value={arch.id}>
                      {arch.labelPt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* Volume Multiplier */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-300">Volume do Bloco</span>
                    <span className="text-amber-400 font-bold">
                      {Math.round((activeBlockOverride?.volumeMultiplier ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.0}
                    step={0.05}
                    value={activeBlockOverride?.volumeMultiplier ?? 1.0}
                    onChange={(e) => {
                      customSoundManager.setBlockAcousticOverride(selectedBlockId, {
                        volumeMultiplier: parseFloat(e.target.value),
                      });
                    }}
                    onMouseUp={() => triggerBlockPreview(selectedBlockId, 'step')}
                    className="w-full accent-amber-500"
                  />
                </div>

                {/* Pitch / Frequency Multiplier */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-300">Tom / Frequência (Pitch)</span>
                    <span className="text-amber-400 font-bold">
                      {(activeBlockOverride?.pitchMultiplier ?? 1.0).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.02}
                    value={activeBlockOverride?.pitchMultiplier ?? 1.0}
                    onChange={(e) => {
                      customSoundManager.setBlockAcousticOverride(selectedBlockId, {
                        pitchMultiplier: parseFloat(e.target.value),
                      });
                      SoundEngine.invalidateBlockCache(selectedBlockId);
                    }}
                    onMouseUp={() => triggerBlockPreview(selectedBlockId, 'break')}
                    className="w-full accent-amber-500"
                  />
                </div>

                {/* Sub-Bass Impact Weight */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-300">Peso Sub-Grave (Impacto Físico)</span>
                    <span className="text-amber-400 font-bold">
                      {Math.round((activeBlockOverride?.subBassMultiplier ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.8}
                    step={0.05}
                    value={activeBlockOverride?.subBassMultiplier ?? 1.0}
                    onChange={(e) => {
                      customSoundManager.setBlockAcousticOverride(selectedBlockId, {
                        subBassMultiplier: parseFloat(e.target.value),
                      });
                      SoundEngine.invalidateBlockCache(selectedBlockId);
                    }}
                    onMouseUp={() => triggerBlockPreview(selectedBlockId, 'place')}
                    className="w-full accent-amber-500"
                  />
                </div>

                {/* Grit & Surface Friction */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-300">Textura & Atrito Granular (Grit)</span>
                    <span className="text-amber-400 font-bold">
                      {Math.round((activeBlockOverride?.gritMultiplier ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.8}
                    step={0.05}
                    value={activeBlockOverride?.gritMultiplier ?? 1.0}
                    onChange={(e) => {
                      customSoundManager.setBlockAcousticOverride(selectedBlockId, {
                        gritMultiplier: parseFloat(e.target.value),
                      });
                      SoundEngine.invalidateBlockCache(selectedBlockId);
                    }}
                    onMouseUp={() => triggerBlockPreview(selectedBlockId, 'step')}
                    className="w-full accent-amber-500"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: SONS DE EVENTOS & AMBIENTE DO JOGO                             */}
      {/* ==================================================================== */}
      {studioTab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Event List */}
          <div className="lg:col-span-5 flex flex-col bg-zinc-900/80 border border-white/10 rounded-xl p-3.5 space-y-3 max-h-[600px]">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Catálogo de Eventos do Jogo ({filteredEvents.length})
              </div>

              <input
                type="text"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="Buscar evento (ex: vento, inferno, lava, sangue, trovão, pulo)..."
                className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
              />

              <div className="flex flex-wrap gap-1">
                {EVENT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setEventCat(cat.id)}
                    className={`px-2 py-1 rounded text-[10px] font-bold uppercase transition-colors ${
                      eventCat === cat.id
                        ? 'bg-amber-500 text-black'
                        : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 min-h-[340px]">
              {filteredEvents.map((ev) => {
                const isSelected = ev.id === selectedEventId;
                const hasCustom = customSoundManager.hasCustomEventConfig(ev.id);
                const ov = customSoundManager.getEventOverride(ev.id);
                const isDisabled = ov && !ov.enabled;

                return (
                  <button
                    key={ev.id}
                    onClick={() => {
                      setSelectedEventId(ev.id);
                      triggerEventPreview(ev.id);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left transition-all border ${
                      isSelected
                        ? 'bg-amber-500/20 border-amber-400/60 text-white'
                        : 'bg-zinc-950/50 border-white/5 text-zinc-300 hover:bg-zinc-800/60'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-bold truncate flex items-center gap-1.5">
                        <span>{ev.isLoop ? '🔁' : '⚡'}</span>
                        <span className={isDisabled ? 'line-through text-zinc-500' : ''}>{ev.labelPt}</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate mt-0.5">{ev.descriptionPt}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isDisabled && (
                        <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 text-[9px] font-bold uppercase">
                          Mudo
                        </span>
                      )}
                      {hasCustom && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-bold uppercase">
                          Editado
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Selected Event Editor */}
          <div className="lg:col-span-7 bg-zinc-900/80 border border-white/10 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold uppercase">
                    {selectedEventDef.isLoop ? 'Loop Ambiental Contínuo' : 'Efeito Sonoro Instantâneo'}
                  </span>
                  <span className="text-xs text-zinc-500 font-mono">{selectedEventDef.id}</span>
                </div>
                <h3 className="text-base font-black text-white mt-1">{selectedEventDef.labelPt}</h3>
                <p className="text-xs text-zinc-400 mt-0.5">{selectedEventDef.descriptionPt}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => triggerEventPreview(selectedEventDef.id)}
                  className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs shadow"
                >
                  ▶ Testar Som
                </button>
                {customSoundManager.hasCustomEventConfig(selectedEventDef.id) && (
                  <button
                    onClick={async () => {
                      await customSoundManager.resetEvent(selectedEventDef.id);
                      showToast(`Evento "${selectedEventDef.labelPt}" restaurado para o som nativo!`);
                      triggerEventPreview(selectedEventDef.id);
                    }}
                    className="px-3 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 text-xs font-bold"
                  >
                    ↺ Restaurar
                  </button>
                )}
              </div>
            </div>

            {/* Custom Audio File / Mic / URL for this Event */}
            <div className="p-4 rounded-xl bg-zinc-950/70 border border-white/10 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Áudio Personalizado para este Evento
              </div>

              {selectedEventCustomEntry ? (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200">
                  <div>
                    <div className="font-bold">🎵 Arquivo Ativo: {selectedEventCustomEntry.fileName}</div>
                    <div className="text-[10px] text-emerald-300/80">
                      Substituindo o som procedural nativo do evento em tempo real
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await customSoundManager.removeEventCustomSound(selectedEventDef.id);
                      showToast('Áudio personalizado removido do evento.');
                      triggerEventPreview(selectedEventDef.id);
                    }}
                    className="px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-red-300 font-bold text-xs"
                  >
                    Remover Arquivo
                  </button>
                </div>
              ) : (
                <div className="text-xs text-zinc-400">
                  Atualmente usando o motor acústico nativo de alta definição para{' '}
                  <strong className="text-zinc-200">{selectedEventDef.labelPt}</strong>. Você pode enviar qualquer
                  arquivo de áudio ou gravar pelo microfone abaixo:
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold border border-white/15 transition-colors">
                  📁 Enviar Arquivo (.WAV, .MP3, .OGG)
                  <input
                    type="file"
                    accept="audio/*,.wav,.mp3,.ogg,.webm,.flac,.m4a"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      handleUploadEventAudio(selectedEventDef.id, file);
                      e.target.value = '';
                    }}
                  />
                </label>

                <button
                  onClick={() =>
                    startMicRecording({
                      kind: 'event',
                      eventId: selectedEventDef.id,
                    })
                  }
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors ${
                    recordingTarget?.kind === 'event' && recordingTarget.eventId === selectedEventDef.id
                      ? 'bg-red-600 text-white border-red-400 animate-pulse'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-white border-white/15'
                  }`}
                >
                  {recordingTarget?.kind === 'event' && recordingTarget.eventId === selectedEventDef.id
                    ? `⏹ Parar Gravação (${recordingSeconds}s)`
                    : '🎙️ Gravar pelo Microfone'}
                </button>

                <button
                  onClick={() => {
                    setEventUrlMode(!eventUrlMode);
                    setEventUrlValue('');
                  }}
                  className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold border border-white/15"
                >
                  🔗 Usar URL de Áudio
                </button>
              </div>

              {eventUrlMode && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="url"
                    value={eventUrlValue}
                    onChange={(e) => setEventUrlValue(e.target.value)}
                    placeholder="https://exemplo.com/meu_som_ambiente.wav"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white"
                  />
                  <button
                    onClick={async () => {
                      if (!eventUrlValue.trim()) return;
                      try {
                        await customSoundManager.setEventCustomSoundFromUrl(
                          selectedEventDef.id,
                          eventUrlValue.trim()
                        );
                        setEventUrlMode(false);
                        showToast('URL de áudio aplicada ao evento!');
                        triggerEventPreview(selectedEventDef.id);
                      } catch {
                        showToast('Erro ao carregar áudio da URL informada.');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-bold text-xs"
                  >
                    Aplicar URL
                  </button>
                </div>
              )}
            </div>

            {/* Event Parameters: Enabled, Volume, Pitch */}
            <div className="p-4 rounded-xl bg-zinc-950/70 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Parâmetros Acústicos do Evento
                </span>
                <button
                  onClick={() => {
                    const currentEnabled = selectedEventOverride?.enabled ?? true;
                    customSoundManager.setEventOverride(selectedEventDef.id, {
                      enabled: !currentEnabled,
                    });
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                    (selectedEventOverride?.enabled ?? true)
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-red-500/20 border-red-500/40 text-red-300'
                  }`}
                >
                  {(selectedEventOverride?.enabled ?? true) ? '✓ Evento Ativado' : '✕ Evento Silenciado'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-zinc-300">Volume Específico do Evento</span>
                    <span className="text-amber-400 font-bold">
                      {Math.round((selectedEventOverride?.volumeMultiplier ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={2.0}
                    step={0.05}
                    value={selectedEventOverride?.volumeMultiplier ?? 1.0}
                    onChange={(e) => {
                      customSoundManager.setEventOverride(selectedEventDef.id, {
                        volumeMultiplier: parseFloat(e.target.value),
                      });
                    }}
                    onMouseUp={() => triggerEventPreview(selectedEventDef.id)}
                    className="w-full accent-amber-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-zinc-300">Tom / Velocidade (Pitch)</span>
                    <span className="text-amber-400 font-bold">
                      {(selectedEventOverride?.pitchMultiplier ?? 1.0).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.02}
                    value={selectedEventOverride?.pitchMultiplier ?? 1.0}
                    onChange={(e) => {
                      customSoundManager.setEventOverride(selectedEventDef.id, {
                        pitchMultiplier: parseFloat(e.target.value),
                      });
                    }}
                    onMouseUp={() => triggerEventPreview(selectedEventDef.id)}
                    className="w-full accent-amber-500"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: MIXAGEM MASTER, REVERB ESPACIAL & PACOTES DE SOM              */}
      {/* ==================================================================== */}
      {studioTab === 'mixer' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Master Volume Sliders */}
          <div className="p-4 rounded-xl bg-zinc-900/80 border border-white/10 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Mixagem de Canais de Áudio
            </h3>

            {[
              {
                key: 'masterVolume' as const,
                label: 'Volume Geral (Master Bus)',
                desc: 'Controla o ganho final do compressor de estúdio',
              },
              {
                key: 'blockSoundsVolume' as const,
                label: 'Quebrar, Colocar & Bater em Blocos',
                desc: 'Volume da síntese física Foley e impactos de blocos/itens',
              },
              {
                key: 'footstepsVolume' as const,
                label: 'Passos, Corrida & Pousos',
                desc: 'Volume do contato calcanhar-ponta em cada material do chão',
              },
              {
                key: 'ambientVolume' as const,
                label: 'Ambiente (Lava, Água, Sangue, Vento, Pressão do Inferno)',
                desc: 'Volume das camadas atmosféricas contínuas e clima',
              },
              {
                key: 'reverbAmount' as const,
                label: 'Reverberação Acústica Espacial (Convolver IR)',
                desc: 'Reflexões naturais de ar livre, cavernas profundas e abismo do Inferno',
              },
            ].map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-zinc-200">{item.label}</span>
                  <span className="font-bold text-amber-400">
                    {Math.round((soundSettings[item.key] as number) * 100)}%
                  </span>
                </div>
                <p className="text-[10px] text-zinc-400">{item.desc}</p>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={soundSettings[item.key] as number}
                  onChange={(e) => handleUpdateSoundSetting(item.key, parseFloat(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>
            ))}
          </div>

          {/* Spatial Acoustics Preset + Sound Pack Import/Export */}
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-zinc-900/80 border border-white/10 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Acústica do Ambiente & Sala de Masterização
              </h3>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    {
                      id: 'studio_natural',
                      title: 'Estúdio Natural Dinâmico (Recomendado)',
                      desc: 'Adapta automaticamente a reverberação entre Superfície, Cavernas e Pressão do Inferno.',
                    },
                    {
                      id: 'cavern_deep',
                      title: 'Ressonância Profunda de Caverna',
                      desc: 'Enfatiza reflexões acústicas de rocha e graves profundos em todos os ambientes.',
                    },
                    {
                      id: 'dry_monitor',
                      title: 'Monitor Seco (Sem Reverberação)',
                      desc: 'Desativa a convolução espacial para ouvir apenas o transiente direto de cada bloco.',
                    },
                  ] as Array<{ id: AcousticsPreset; title: string; desc: string }>
                ).map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => handleUpdateSoundSetting('acousticsPreset', preset.id)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      soundSettings.acousticsPreset === preset.id
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-zinc-950/60 border-white/10 text-zinc-300 hover:bg-zinc-800/60'
                    }`}
                  >
                    <div className="text-xs font-bold">{preset.title}</div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">{preset.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-zinc-900/80 border border-white/10 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Gerenciar Pacotes de Som (Importar / Exportar)
              </h3>
              <p className="text-xs text-zinc-400">
                Todos os sons que você envia ou grava ficam salvos automaticamente no banco de dados local do
                navegador (IndexedDB). Você também pode exportar ou importar seus pacotes de som personalizados.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={handleExportSoundPack}
                  className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs shadow"
                >
                  💾 Exportar Pacote de Sons (.JSON)
                </button>

                <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs border border-white/15">
                  📂 Importar Pacote de Sons
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      handleImportSoundPack(e.target.files?.[0] || null);
                      e.target.value = '';
                    }}
                  />
                </label>

                <button
                  onClick={async () => {
                    await customSoundManager.resetAll();
                    SoundEngine.invalidateBlockCache();
                    showToast('Todos os blocos e eventos foram restaurados para o padrão realista original!');
                  }}
                  className="px-3.5 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 font-bold text-xs"
                >
                  🗑️ Restaurar Todos os Padrões
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
