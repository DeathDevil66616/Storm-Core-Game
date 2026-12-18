import React, { useState } from 'react';
import {
  X,
  Settings,
  CloudFog,
  Sun,
  Layout,
  Activity,
  Package,
  Puzzle,
  Maximize2,
  Minimize2,
  Volume2,
} from 'lucide-react';
import { useNavigationStore } from '../store/navigationStore';
import { TextureSettingsTab } from './TexturePack/TextureSettingsTab';
import { ModSettingsTab } from './Mods/ModSettingsTab';
import { ShaderSettingsTab } from './Shaders/ShaderSettingsTab';
import { AnimationSettingsTab } from './Animations/AnimationSettingsTab';
import { SoundStudioPanel } from './SoundStudioPanel';
import { GraphicsSettingsTab } from './settings/GraphicsSettingsTab';
import { AtmosphereSettingsTab } from './settings/AtmosphereSettingsTab';
import { HudGameplaySettingsTab } from './settings/HudGameplaySettingsTab';
import {
  ActiveWorldBanner,
  SettingsWorldActionsBar,
} from './settings/SettingsWorldActionsBar';

type SettingsTabId =
  | 'graphics'
  | 'sounds'
  | 'textures'
  | 'mods'
  | 'shaders'
  | 'animations'
  | 'hud';

export function SettingsMenu() {
  const isSettingsOpen = useNavigationStore((s) => s.isSettingsOpen);
  if (!isSettingsOpen) return null;
  return <SettingsMenuContent />;
}

function SettingsMenuContent() {
  const isSettingsOpen = useNavigationStore((s) => s.isSettingsOpen);
  const setSettingsOpen = useNavigationStore((s) => s.setSettingsOpen);
  const isFullscreen = useNavigationStore((s) => s.isFullscreen);
  const toggleFullscreen = useNavigationStore((s) => s.toggleFullscreen);

  const [activeTab, setActiveTab] = useState<SettingsTabId>('graphics');

  if (!isSettingsOpen) return null;

  return (
    <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/85 pointer-events-auto p-3 sm:p-4">
      <div
        className={`bg-zinc-900/95 border border-zinc-700/80 rounded-2xl p-5 sm:p-7 ${
          activeTab === 'sounds' ? 'w-[940px]' : 'w-[680px]'
        } max-w-[96vw] max-h-[88vh] overflow-y-auto shadow-2xl text-white relative flex flex-col transition-all`}
      >
        <button
          onClick={() => setSettingsOpen(false)}
          className="absolute top-4 right-4 p-1.5 hover:bg-white/10 text-zinc-400 hover:text-white rounded-full transition-colors"
          title="Fechar"
        >
          <X size={22} />
        </button>

        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 border-b border-zinc-800 pb-4 pr-8">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/10 text-blue-400 rounded-xl border border-blue-500/20">
              <Settings size={26} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold">Configurações do Jogo</h2>
              <p className="text-xs text-zinc-400">
                Atmosfera 3D, Pacotes de Textura, Névoa e Interface
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleFullscreen()}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all cursor-pointer shadow-md ${
              isFullscreen
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400/60'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-zinc-600/80'
            }`}
            title="Ativar ou desativar a Tela Cheia esticando toda a área disponível da tela [F11]"
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            <span>{isFullscreen ? 'Sair da Tela Cheia' : 'Ativar Tela Cheia'}</span>
          </button>
        </div>

        <ActiveWorldBanner />

        {/* Tab Switcher */}
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 p-1 bg-zinc-950/80 rounded-xl border border-zinc-800 mb-5">
          <button
            type="button"
            onClick={() => setActiveTab('graphics')}
            className={`py-2 px-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all ${
              activeTab === 'graphics'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <CloudFog size={14} />
            <span>Gráficos</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sounds')}
            className={`py-2 px-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all ${
              activeTab === 'sounds'
                ? 'bg-amber-500 text-black font-bold shadow-md'
                : 'text-amber-300/90 hover:text-amber-200 bg-amber-500/10'
            }`}
          >
            <Volume2 size={14} />
            <span>Sons</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('textures')}
            className={`py-2 px-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all ${
              activeTab === 'textures'
                ? 'bg-cyan-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Package size={14} />
            <span>Texturas</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mods')}
            className={`py-2 px-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all ${
              activeTab === 'mods'
                ? 'bg-purple-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Puzzle size={14} />
            <span>Mods</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('shaders')}
            className={`py-2 px-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all ${
              activeTab === 'shaders'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sun size={14} />
            <span>Shaders</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('animations')}
            className={`py-2 px-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all ${
              activeTab === 'animations'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Activity size={14} />
            <span>Animações</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('hud')}
            className={`py-2 px-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all ${
              activeTab === 'hud'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layout size={14} />
            <span>Interface</span>
          </button>
        </div>

        {activeTab === 'sounds' && <SoundStudioPanel />}

        {activeTab === 'graphics' && (
          <div className="space-y-6">
            <GraphicsSettingsTab isOpen={isSettingsOpen} />
            <AtmosphereSettingsTab isOpen={isSettingsOpen} />
          </div>
        )}

        {activeTab === 'textures' && <TextureSettingsTab />}

        {activeTab === 'mods' && <ModSettingsTab />}

        {activeTab === 'shaders' && <ShaderSettingsTab />}

        {activeTab === 'animations' && <AnimationSettingsTab />}

        {activeTab === 'hud' && (
          <HudGameplaySettingsTab onOpenSoundStudio={() => setActiveTab('sounds')} />
        )}

        <SettingsWorldActionsBar />
      </div>
    </div>
  );
}
