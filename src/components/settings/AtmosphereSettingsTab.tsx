import React, { useState } from 'react';
import { Cloud, CloudFog } from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import { WeatherSystem } from '../../world/WeatherSystem';

export function AtmosphereSettingsTab({ isOpen }: { isOpen: boolean }) {
  const [, setWeatherTick] = useState(0);

  React.useEffect(() => {
    if (!isOpen) return;
    return WeatherSystem.getInstance().subscribe(() => setWeatherTick((t) => t + 1));
  }, [isOpen]);

  const volumetricCloudsEnabled = useSettingsStore((s) => s.volumetricCloudsEnabled);
  const setVolumetricCloudsEnabled = useSettingsStore((s) => s.setVolumetricCloudsEnabled);
  const volumetricCloudsQuality = useSettingsStore((s) => s.volumetricCloudsQuality);
  const setVolumetricCloudsQuality = useSettingsStore((s) => s.setVolumetricCloudsQuality);
  const volumetricCloudsDensity = useSettingsStore((s) => s.volumetricCloudsDensity);
  const setVolumetricCloudsDensity = useSettingsStore((s) => s.setVolumetricCloudsDensity);
  const volumetricCloudsAltitude = useSettingsStore((s) => s.volumetricCloudsAltitude);
  const setVolumetricCloudsAltitude = useSettingsStore((s) => s.setVolumetricCloudsAltitude);
  const volumetricCloudsSpeed = useSettingsStore((s) => s.volumetricCloudsSpeed);
  const setVolumetricCloudsSpeed = useSettingsStore((s) => s.setVolumetricCloudsSpeed);
  const volumetricCloudsThickness = useSettingsStore((s) => s.volumetricCloudsThickness ?? 120);
  const setVolumetricCloudsThickness = useSettingsStore((s) => s.setVolumetricCloudsThickness);
  const volumetricCloudsCoverage = useSettingsStore((s) => s.volumetricCloudsCoverage ?? 0.52);
  const setVolumetricCloudsCoverage = useSettingsStore((s) => s.setVolumetricCloudsCoverage);
  const volumetricCloudsPreset = useSettingsStore((s) => s.volumetricCloudsPreset ?? 'few_clouds');
  const setVolumetricCloudsPreset = useSettingsStore((s) => s.setVolumetricCloudsPreset);
  const volumetricCloudsAutoTransition = useSettingsStore((s) => s.volumetricCloudsAutoTransition ?? true);
  const setVolumetricCloudsAutoTransition = useSettingsStore((s) => s.setVolumetricCloudsAutoTransition);

  const realisticFog3DEnabled = useSettingsStore((s) => s.realisticFog3DEnabled);
  const setRealisticFog3DEnabled = useSettingsStore((s) => s.setRealisticFog3DEnabled);
  const realisticFog3DDensity = useSettingsStore((s) => s.realisticFog3DDensity);
  const setRealisticFog3DDensity = useSettingsStore((s) => s.setRealisticFog3DDensity);
  const realisticFog3DHeightBase = useSettingsStore((s) => s.realisticFog3DHeightBase);
  const setRealisticFog3DHeightBase = useSettingsStore((s) => s.setRealisticFog3DHeightBase);
  const realisticFog3DFalloff = useSettingsStore((s) => s.realisticFog3DFalloff);
  const setRealisticFog3DFalloff = useSettingsStore((s) => s.setRealisticFog3DFalloff);
  const realisticFog3DSunScattering = useSettingsStore((s) => s.realisticFog3DSunScattering);
  const setRealisticFog3DSunScattering = useSettingsStore((s) => s.setRealisticFog3DSunScattering);
  const realisticFog3DGroundMist = useSettingsStore((s) => s.realisticFog3DGroundMist);
  const setRealisticFog3DGroundMist = useSettingsStore((s) => s.setRealisticFog3DGroundMist);

  const weather = WeatherSystem.getInstance();
  const dom = weather.getDominantSkySnapshot();

  const presetsList: Array<{
    id: 'few_clouds' | 'many_clouds' | 'overcast_dry' | 'overcast_rainy';
    label: string;
    desc: string;
  }> = [
    { id: 'few_clouds', label: 'Poucas Nuvens', desc: 'Nuvens esparsas e bem espaçadas' },
    { id: 'many_clouds', label: 'Muitas Nuvens', desc: 'Nuvens abundantes espalhadas' },
    { id: 'overcast_dry', label: 'Céu Nublado (Seco)', desc: 'Céu encoberto por nuvens cinza' },
    { id: 'overcast_rainy', label: 'Céu Nublado (Chuva)', desc: 'Tempestade com chuva 3D real' },
  ];

  return (
    <div className="space-y-6">
      {/* Nuvens Volumétricas 3D */}
      <div className="bg-zinc-950/60 p-4 rounded-xl border border-zinc-800">
        <div className="flex items-center justify-between mb-3">
          <div>
            <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <Cloud size={18} className="text-blue-400" />
              Nuvens Volumétricas 3D
            </label>
            <p className="text-xs text-zinc-400 mt-1 max-w-[280px]">
              Raymarching contínuo com dispersão solar e auto-sombreamento realista.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={volumetricCloudsEnabled}
            onClick={() => setVolumetricCloudsEnabled(!volumetricCloudsEnabled)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              volumetricCloudsEnabled ? 'bg-blue-600' : 'bg-zinc-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                volumetricCloudsEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {volumetricCloudsEnabled && (
          <div className="space-y-4 pt-3 border-t border-zinc-800/80">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-xs text-zinc-300 font-medium">Qualidade dos Passos</span>
                <span className="text-[11px] font-mono text-blue-400">
                  {volumetricCloudsQuality === 'fast'
                    ? '28 Passos'
                    : volumetricCloudsQuality === 'ultra'
                    ? '64 Passos'
                    : '48 Passos'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-900 rounded-lg border border-zinc-800">
                {(['fast', 'realistic', 'ultra'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setVolumetricCloudsQuality(q)}
                    className={`py-1.5 text-xs font-semibold rounded transition-colors capitalize ${
                      volumetricCloudsQuality === q
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {q === 'fast' ? 'Rápido' : q === 'realistic' ? 'Realista' : 'Ultra'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-zinc-300 font-medium">Altitude das Nuvens</span>
                <span className="text-xs font-mono text-zinc-200">
                  Y = {volumetricCloudsAltitude}m
                </span>
              </div>
              <input
                type="range"
                min="130"
                max="240"
                step="5"
                value={volumetricCloudsAltitude}
                onChange={(e) => setVolumetricCloudsAltitude(Number(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-zinc-300 font-medium">Densidade das Nuvens</span>
                <span className="text-xs font-mono text-zinc-200">
                  {Math.round(volumetricCloudsDensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.3"
                max="1.4"
                step="0.05"
                value={volumetricCloudsDensity}
                onChange={(e) => setVolumetricCloudsDensity(Number(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-zinc-300 font-medium">Espessura Vertical (Profundidade)</span>
                <span className="text-xs font-mono text-zinc-200">
                  {volumetricCloudsThickness}m
                </span>
              </div>
              <input
                type="range"
                min="40"
                max="240"
                step="10"
                value={volumetricCloudsThickness}
                onChange={(e) => setVolumetricCloudsThickness(Number(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-zinc-300 font-medium">Cobertura do Céu</span>
                <span className="text-xs font-mono text-zinc-200">
                  {Math.round(volumetricCloudsCoverage * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.1"
                max="0.9"
                step="0.05"
                value={volumetricCloudsCoverage}
                onChange={(e) => setVolumetricCloudsCoverage(Number(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-zinc-300 font-medium">Velocidade do Vento</span>
                <span className="text-xs font-mono text-zinc-200">
                  {volumetricCloudsSpeed.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min="0.1"
                max="3.0"
                step="0.1"
                value={volumetricCloudsSpeed}
                onChange={(e) => setVolumetricCloudsSpeed(Number(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>

            <div className="pt-3 border-t border-zinc-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs text-zinc-200 font-bold block">
                    Configurações Fixas de Nuvens
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    Escolha a quantidade de nuvens ou tipo de céu
                  </span>
                </div>
                <span className="text-[11px] font-mono font-bold text-sky-400 bg-sky-950/60 px-2 py-0.5 rounded border border-sky-500/30">
                  {dom.label}
                  {weather.isRaining
                    ? weather.isThundering
                      ? ' • ⛈️ Tempestade'
                      : ' • 🌧️ Chuva 3D'
                    : ''}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {presetsList.map((preset) => {
                  const isSelected =
                    volumetricCloudsPreset === preset.id || dom.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setVolumetricCloudsPreset(preset.id)}
                      className={`p-2 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-sky-600/30 border-sky-400 text-white shadow-md ring-1 ring-sky-400/40'
                          : 'bg-zinc-900/80 text-zinc-300 border-zinc-800 hover:border-zinc-600 hover:text-white'
                      }`}
                    >
                      <span className="font-bold text-xs block leading-tight">{preset.label}</span>
                      <span className="text-[9px] text-zinc-400 mt-1 block leading-tight">
                        {preset.desc}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between p-2.5 bg-zinc-900/90 rounded-xl border border-zinc-800/90 pt-2">
                <div>
                  <span className="text-xs font-semibold text-zinc-200 block">
                    Transição Natural Automática
                  </span>
                  <span className="text-[10px] text-zinc-400 block">
                    {volumetricCloudsAutoTransition
                      ? weather.isTransitioning
                        ? `Transição no horizonte em andamento: ${Math.round(
                            weather.transitionProgress * 100
                          )}%`
                        : 'Ativada — As nuvens alternam suavemente entre os climas ao longo do tempo'
                      : 'Desativada — Clima fixado na configuração selecionada acima'}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={volumetricCloudsAutoTransition}
                  onClick={() => setVolumetricCloudsAutoTransition(!volumetricCloudsAutoTransition)}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    volumetricCloudsAutoTransition ? 'bg-emerald-500' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      volumetricCloudsAutoTransition ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Neblina Volumétrica 3D */}
      <div className="bg-zinc-950/60 p-4 rounded-xl border border-zinc-800">
        <div className="flex items-center justify-between mb-3">
          <div>
            <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <CloudFog size={18} className="text-cyan-400" />
              Neblina Volumétrica 3D
            </label>
            <p className="text-xs text-zinc-400 mt-1 max-w-[300px]">
              Camadas 3D tangíveis que envolvem o jogador e se adensam perto da borda circular dos chunks, sem escurecer o céu.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={realisticFog3DEnabled}
            onClick={() => setRealisticFog3DEnabled(!realisticFog3DEnabled)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              realisticFog3DEnabled ? 'bg-cyan-600' : 'bg-zinc-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                realisticFog3DEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {realisticFog3DEnabled && (
          <div className="space-y-4 pt-3 border-t border-zinc-800/80">
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-zinc-300 font-medium">Densidade da Neblina</span>
                <span className="text-xs font-mono text-zinc-200">
                  {Math.round(realisticFog3DDensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.2"
                max="2.2"
                step="0.05"
                value={realisticFog3DDensity}
                onChange={(e) => setRealisticFog3DDensity(Number(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-zinc-300 font-medium">Altura da Camada de Névoa</span>
                <span className="text-xs font-mono text-zinc-200">
                  {Math.round((realisticFog3DHeightBase - 64) * 0.55) >= 0 ? '+' : ''}
                  {Math.round((realisticFog3DHeightBase - 64) * 0.55)}m
                </span>
              </div>
              <input
                type="range"
                min="30"
                max="120"
                step="2"
                value={realisticFog3DHeightBase}
                onChange={(e) => setRealisticFog3DHeightBase(Number(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-zinc-300 font-medium">Dissipação Vertical</span>
                <span className="text-xs font-mono text-zinc-200">
                  {realisticFog3DFalloff.toFixed(3)}
                </span>
              </div>
              <input
                type="range"
                min="0.012"
                max="0.065"
                step="0.002"
                value={realisticFog3DFalloff}
                onChange={(e) => setRealisticFog3DFalloff(Number(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="flex items-center justify-between p-2.5 bg-zinc-900/90 rounded-xl border border-zinc-800/90">
                <div>
                  <span className="text-xs font-semibold text-zinc-200 block">
                    Bruma nos Vales
                  </span>
                  <span className="text-[10px] text-zinc-400 block">
                    Névoa rasteira perto do solo
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={realisticFog3DGroundMist}
                  onClick={() => setRealisticFog3DGroundMist(!realisticFog3DGroundMist)}
                  className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    realisticFog3DGroundMist ? 'bg-cyan-600' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      realisticFog3DGroundMist ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-zinc-900/90 rounded-xl border border-zinc-800/90">
                <div>
                  <span className="text-xs font-semibold text-zinc-200 block">
                    Dispersão Solar
                  </span>
                  <span className="text-[10px] text-zinc-400 block">
                    Brilho suave ao olhar para o sol
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={realisticFog3DSunScattering}
                  onClick={() => setRealisticFog3DSunScattering(!realisticFog3DSunScattering)}
                  className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    realisticFog3DSunScattering ? 'bg-cyan-600' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      realisticFog3DSunScattering ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
