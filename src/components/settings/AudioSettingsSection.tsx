import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { SoundEngine, getBlockAcousticProfile } from '../../audio/SoundEngine';
import { BLOCK_DEFS } from '../../world/BlockRegistry';

export function AudioSettingsSection({
  onOpenSoundStudio,
}: {
  onOpenSoundStudio: () => void;
}) {
  const [soundCfg, setSoundCfg] = useState(() => SoundEngine.getSettings());
  const [testBlockId, setTestBlockId] = useState<number>(1);

  return (
    <div className="p-4 bg-amber-950/20 rounded-xl border border-amber-500/30 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Volume2 size={17} className="text-amber-400" />
            Sistema de Som Completo (Acústica Única por Bloco & Ambiente)
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Sons únicos de quebrar e colocar para cada bloco + lava, água, poça de sangue e vento com pressão do Inferno.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={soundCfg.soundEnabled}
          onClick={() => {
            const next = !soundCfg.soundEnabled;
            SoundEngine.updateSettings({ soundEnabled: next });
            setSoundCfg(SoundEngine.getSettings());
          }}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            soundCfg.soundEnabled ? 'bg-amber-500' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              soundCfg.soundEnabled ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {soundCfg.soundEnabled && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-amber-500/20">
          <div>
            <div className="flex justify-between text-xs text-zinc-300 mb-1">
              <span>Volume Geral</span>
              <span className="font-mono text-amber-300">{Math.round(soundCfg.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={soundCfg.masterVolume}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                SoundEngine.updateSettings({ masterVolume: val });
                setSoundCfg(SoundEngine.getSettings());
              }}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs text-zinc-300 mb-1">
              <span>Blocos</span>
              <span className="font-mono text-amber-300">{Math.round(soundCfg.blockSoundsVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={soundCfg.blockSoundsVolume}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                SoundEngine.updateSettings({ blockSoundsVolume: val, footstepsVolume: val });
                setSoundCfg(SoundEngine.getSettings());
              }}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs text-zinc-300 mb-1">
              <span>Ambiente & Inferno</span>
              <span className="font-mono text-amber-300">{Math.round(soundCfg.ambientVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={soundCfg.ambientVolume}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                SoundEngine.updateSettings({ ambientVolume: val });
                setSoundCfg(SoundEngine.getSettings());
              }}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          <div className="sm:col-span-3 pt-2.5 border-t border-amber-500/20 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-300">
                Testar Som Físico Realista por Bloco (1.732+ perfis acústicos únicos):
              </span>
              <span className="text-[11px] font-mono text-zinc-400">
                {getBlockAcousticProfile(testBlockId).labelPt} •{' '}
                {Math.round(getBlockAcousticProfile(testBlockId).baseFreqHz)}Hz /{' '}
                {Math.round(getBlockAcousticProfile(testBlockId).formant1Hz)}Hz
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={testBlockId}
                onChange={(e) => setTestBlockId(Number(e.target.value))}
                className="flex-1 min-w-[180px] bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                {[
                  1, 2, 3, 10, 11, 14, 15, 17, 22, 23, 25, 26, 27, 42, 45, 87, 94, 101, 374, 387,
                  1570, 1577, 1600, 1601, 1717, 1725,
                ].map((id) => {
                  const def = BLOCK_DEFS[id];
                  const prof = getBlockAcousticProfile(id);
                  return (
                    <option key={id} value={id}>
                      #{id} {def?.name || `bloco_${id}`} — ({prof.labelPt})
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={() => SoundEngine.playBlockMineHitSound(testBlockId, 0.5)}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-xs font-semibold text-zinc-100 cursor-pointer transition-colors"
              >
                Bater
              </button>
              <button
                type="button"
                onClick={() => SoundEngine.playBlockBreakSound(testBlockId)}
                className="px-2.5 py-1.5 rounded-lg bg-amber-600/80 hover:bg-amber-500 border border-amber-400/50 text-xs font-bold text-white cursor-pointer transition-colors"
              >
                Quebrar
              </button>
              <button
                type="button"
                onClick={() => SoundEngine.playBlockPlaceSound(testBlockId)}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 border border-emerald-400/50 text-xs font-bold text-white cursor-pointer transition-colors"
              >
                Colocar
              </button>
              <button
                type="button"
                onClick={onOpenSoundStudio}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-black cursor-pointer transition-colors shadow"
              >
                🎛️ Personalizar Sons por Bloco & Evento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
