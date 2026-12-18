import React, { useState, useMemo, useEffect } from 'react';
import { useSettingsStore } from '../store/settingsStore';
import { usePlayerStore } from '../store/playerStore';
import { useWorldStore } from '../store/worldStore';
import { Compass as CompassIcon, ChevronDown, ChevronUp, Eye, EyeOff, MapPin } from 'lucide-react';
import {
  getTerrainHeight,
  CHUNK_SIZE,
  SEA_LEVEL_Y,
  MAX_WORLD_Y,
  getBedrockZeroInternalY,
  toDisplayY,
} from '../world/procedural';
import { sampleInfernoColumn, sampleInfernoIslandFogAt, INFERNO_CONFIG, INFERNO_BIOMES } from '../world/inferno';
import { resolveBiomeFogProfile, BIOME_FOG_PROFILES } from '../world/BiomeFogSystem';
import { WeatherSystem } from '../world/WeatherSystem';
import { GlobalClimateManager } from '../world/climate/GlobalClimateManager';
import { classifyTemperatureCelsius, celsiusToNormalizedTemp } from '../world/climate/ClimateConfig';
import { WORLD_GENERATION_PRESETS } from '../world/WorldSettings';
import { getDominantKingdomAt } from '../world/OverworldKingdoms';
import { Compass } from './Compass';
import { Thermometer } from './Thermometer';
import { useViewportHudMode } from './game/useViewportHudMode';

export interface CoordinatesHUDProps {
  embedded?: boolean;
}

export const CoordinatesHUD = React.memo(function CoordinatesHUD({ embedded = false }: CoordinatesHUDProps) {
  const showCoordinatesHud = useSettingsStore(s => s.showCoordinatesHud);
  if (!showCoordinatesHud) return null;
  return <CoordinatesHUDInner embedded={embedded} />;
});

const CoordinatesHUDInner = React.memo(function CoordinatesHUDInner({ embedded }: { embedded: boolean }) {
  const { isCompactHud } = useViewportHudMode();
  const showCoordinatesHud = true;
  const toggleCoordinatesHud = useSettingsStore(s => s.toggleCoordinatesHud);
  const showCompassHud = useSettingsStore(s => s.showCompassHud);
  const showThermometerHud = useSettingsStore(s => s.showThermometerHud);
  const [expanded, setExpanded] = useState(false);
  const blockX = usePlayerStore(s => Math.floor(s.playerPosition.x));
  const blockY = usePlayerStore(s => Math.floor(s.playerPosition.y));
  const blockZ = usePlayerStore(s => Math.floor(s.playerPosition.z));
  const needsSubBlock = !isCompactHud || expanded;
  const subX = usePlayerStore(s => (needsSubBlock ? Math.round(s.playerPosition.x * 10) / 10 : 0));
  const subY = usePlayerStore(s => (needsSubBlock ? Math.round(s.playerPosition.y * 10) / 10 : 0));
  const subZ = usePlayerStore(s => (needsSubBlock ? Math.round(s.playerPosition.z * 10) / 10 : 0));
  const currentSeed = useWorldStore(s => s.currentWorld?.seed);
  const currentPreset = useWorldStore(s => s.currentWorld?.settings?.worldPreset || 'pangea');
  const [, setWeatherTick] = useState(0);

  useEffect(() => {
    const unsubWeather = WeatherSystem.getInstance().subscribe(() => setWeatherTick(t => t + 1));
    const unsubClimate = GlobalClimateManager.getInstance().subscribe(() => setWeatherTick(t => t + 1));
    return () => {
      unsubWeather();
      unsubClimate();
    };
  }, [showCoordinatesHud]);

  const weather = WeatherSystem.getInstance();
  const dominantWeather = weather.getDominantSkySnapshot();
  const climateMgr = GlobalClimateManager.getInstance();
  const calendar = climateMgr.getCalendarState();

  const displayBlockY = Math.max(INFERNO_CONFIG.MIN_Y, toDisplayY(blockY));
  const displayPlayerY = Math.max(INFERNO_CONFIG.MIN_Y, toDisplayY(subY));
  const isInInferno = displayBlockY < 0;

  const chunkX = Math.floor(blockX / CHUNK_SIZE);
  const chunkZ = Math.floor(blockZ / CHUNK_SIZE);
  const localX = ((blockX % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  const localZ = ((blockZ % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;

  // Memoize 2D column terrain, climate & biome lookup so vertical movement (blockY) never re-runs noise
  // Also skip Overworld terrain evaluation when HUD is closed or when in the Inferno
  const colTerrain = useMemo(() => {
    if (!showCoordinatesHud || isInInferno) return null;
    try {
      return getTerrainHeight(blockX, blockZ, calendar.seasonId);
    } catch {
      return null;
    }
  }, [showCoordinatesHud, isInInferno, blockX, blockZ, currentSeed, calendar.seasonId, calendar.cycleDay]);

  const envInfo = useMemo(() => {
    if (!showCoordinatesHud) {
      return {
        surfaceHeight: 0,
        biomeName: '',
        kingdomName: '',
        family: 'Temperate',
        temperature: 0.5,
        temperatureCelsius: 18.0,
        baseTemperatureCelsius: 20.0,
        seasonalDeltaCelsius: 0.0,
        altitudeCoolingCelsius: 0.0,
        humidity: 0.5,
        precipitation: 0.5,
        eligibleForSnow: false,
        eligibleForSurfaceIce: false,
        temperatureZone: 'MILD' as const,
        thermalLabelPt: '',
        fogLabel: '',
        fogHex: '#92cbfa',
      };
    }
    if (isInInferno) {
      const islFog = sampleInfernoIslandFogAt(blockX, displayBlockY, blockZ);
      const fogProfile = islFog.onIsland ? BIOME_FOG_PROFILES[islFog.biomeId] : undefined;
      return {
        surfaceHeight: getBedrockZeroInternalY() + islFog.surfaceDisplayY,
        biomeName: islFog.biomeDisplayName,
        kingdomName: 'Inferno',
        family: 'Inferno',
        temperature: 1.0,
        temperatureCelsius: 85.0,
        baseTemperatureCelsius: 85.0,
        seasonalDeltaCelsius: 0.0,
        altitudeCoolingCelsius: 0.0,
        humidity: 0.05,
        precipitation: 0.0,
        eligibleForSnow: false,
        eligibleForSurfaceIce: false,
        temperatureZone: 'SCORCHING' as const,
        thermalLabelPt: 'Vulcânico Abissal',
        fogLabel: fogProfile ? fogProfile.label : 'Vazio Abissal (Sem Fog de Bioma)',
        fogHex: fogProfile ? fogProfile.dayColorHex : '#38170e',
      };
    }

    if (!colTerrain) {
      return {
        surfaceHeight: 0,
        biomeName: 'Planície',
        kingdomName: 'Eisenwald',
        family: 'Temperate',
        temperature: 0.5,
        temperatureCelsius: 18.0,
        baseTemperatureCelsius: 20.0,
        seasonalDeltaCelsius: 0.0,
        altitudeCoolingCelsius: 0.0,
        humidity: 0.5,
        precipitation: 0.5,
        eligibleForSnow: false,
        eligibleForSurfaceIce: false,
        temperatureZone: 'MILD' as const,
        thermalLabelPt: 'Temperado',
        fogLabel: 'Brisa Celeste dos Campos',
        fogHex: '#92cbfa',
      };
    }
    const { height, climate, biome } = colTerrain;
    const fogProfile = resolveBiomeFogProfile(biome.biome, biome.family, height, biome.snowProbability);
    const dominantKingdom = getDominantKingdomAt(blockX, blockZ);

    // Apply engine altitude lapse rate in Celsius if player climbs above terrain
    let extraFlightCoolingC = 0;
    if (blockY > height && blockY > SEA_LEVEL_Y) {
      extraFlightCoolingC = ((blockY - Math.max(0, height)) / 100.0) * 14.5;
    }
    const tempCelsius =
      Math.round(Math.max(-50, Math.min(50, climate.temperatureCelsius - extraFlightCoolingC)) * 10) / 10;
    const bandDef = classifyTemperatureCelsius(tempCelsius);
    const tempNorm = celsiusToNormalizedTemp(tempCelsius);

    return {
      surfaceHeight: height,
      biomeName: biome.displayName ?? biome.biome.replace(/_/g, ' '),
      kingdomName: dominantKingdom.name,
      family: biome.family,
      temperature: tempNorm,
      temperatureCelsius: tempCelsius,
      baseTemperatureCelsius: climate.baseTemperatureCelsius,
      seasonalDeltaCelsius: climate.seasonalDeltaCelsius,
      altitudeCoolingCelsius: Math.round((climate.altitudeCoolingCelsius - extraFlightCoolingC) * 10) / 10,
      humidity: climate.humidity,
      precipitation: climate.precipitation,
      eligibleForSnow: climate.eligibleForSnow,
      eligibleForSurfaceIce: climate.eligibleForSurfaceIce,
      temperatureZone: bandDef.legacyZoneName,
      thermalLabelPt: bandDef.labelPt,
      fogLabel: fogProfile.label,
      fogHex: fogProfile.dayColorHex,
    };
  }, [colTerrain, blockY, isInInferno, blockX, blockZ]);

  // Determine current vertical zone / layer
  const layerInfo = useMemo(() => {
    const bedrockY = getBedrockZeroInternalY();
    if (isInInferno) {
      if (displayBlockY <= INFERNO_CONFIG.MIN_Y + 2) {
        return { label: 'Fundo Indestrutível do Inferno (Y = -520)', color: 'text-red-500' };
      }
      if (displayBlockY <= INFERNO_CONFIG.LAVA_OCEAN_Y + 2) {
        return { label: 'Oceano de Lava do Inferno', color: 'text-orange-400' };
      }
      if (displayBlockY >= -16) {
        return { label: 'Teto Rochoso do Inferno', color: 'text-rose-400' };
      }
      return { label: 'Região Subterrânea: Inferno', color: 'text-red-400' };
    }
    if (blockY <= bedrockY + 2) {
      return { label: 'Rocha Matriz Divisória (Y = 0)', color: 'text-neutral-400' };
    }
    if (blockY < SEA_LEVEL_Y) {
      return { label: 'Subterrâneo Profundo (Abaixo do Mar)', color: 'text-indigo-400' };
    }
    if (blockY <= envInfo.surfaceHeight) {
      return { label: 'Subsolo / Cavernas', color: 'text-amber-400' };
    }
    if (blockY <= envInfo.surfaceHeight + 3) {
      return { label: 'Superfície do Terreno', color: 'text-emerald-400' };
    }
    return { label: 'Ar Livre / Céu', color: 'text-sky-300' };
  }, [blockY, envInfo.surfaceHeight, isInInferno, displayBlockY]);

  const displaySurfaceY = isInInferno
    ? toDisplayY(envInfo.surfaceHeight)
    : Math.max(0, toDisplayY(envInfo.surfaceHeight));
  const displaySeaLevelY = Math.max(0, toDisplayY(SEA_LEVEL_Y));
  const displayBedrockY = 0;
  const displayMaxWorldY = toDisplayY(MAX_WORLD_Y);

  // If HUD is completely closed by the player
  if (!showCoordinatesHud) {
    return null;
  }

  const wrapperClass = embedded
    ? 'pointer-events-auto select-none font-mono text-xs max-w-full'
    : 'absolute top-2 left-2 sm:top-3 sm:left-3 z-30 pointer-events-auto select-none font-mono text-xs max-w-[calc(100vw-16px)] sm:max-w-[345px]';

  if (isCompactHud && !expanded) {
    return (
      <div className={wrapperClass}>
        <div className="bg-neutral-950/92 text-neutral-100 rounded-xl border border-white/15 px-2 py-1.5 shadow-xl flex flex-col gap-1 max-w-full">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <CompassIcon size={13} className="text-amber-400 shrink-0" />
              <span className="font-extrabold text-emerald-400 text-[11px] tabular-nums whitespace-nowrap">
                {blockX} / {displayBlockY} / {blockZ}
              </span>
              <span className="text-neutral-500">·</span>
              <span className="text-purple-300 text-[10px] capitalize truncate max-w-[95px]" title={envInfo.biomeName}>
                {envInfo.biomeName}
              </span>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                onClick={() => setExpanded(true)}
                className="text-white/60 hover:text-white p-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
                title="Expandir Navegação & Ambiente"
              >
                <ChevronDown size={14} />
              </button>
              <button
                onClick={toggleCoordinatesHud}
                className="text-white/60 hover:text-white p-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
                title="Ocultar HUD de Navegação [F3]"
              >
                <EyeOff size={14} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="text-amber-300 font-semibold whitespace-nowrap tabular-nums">
              {envInfo.temperatureCelsius > 0 ? `+${envInfo.temperatureCelsius}` : envInfo.temperatureCelsius}°C
            </span>
            <span className="text-emerald-300/90 whitespace-nowrap">
              {calendar.seasonNamePt} D{calendar.cycleDay}
            </span>
            {showCompassHud && <Compass compact />}
            {showThermometerHud && <Thermometer temperature={envInfo.temperature} compact />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <div
        className={`bg-neutral-950/92 text-neutral-100 rounded-2xl border border-white/15 p-2.5 shadow-xl ${
          isCompactHud
            ? 'max-h-[42dvh] overflow-y-auto w-[min(325px,calc(100vw-16px))]'
            : 'max-h-[calc(100dvh-250px)] overflow-y-auto w-[min(335px,calc(100vw-24px))]'
        }`}
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-white/10">
          <div className="flex items-center gap-2 text-amber-400 font-bold">
            <CompassIcon size={16} />
            <span className="tracking-wider text-[11px]">NAVEGAÇÃO & AMBIENTE</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setExpanded(!expanded)}
              className="text-white/60 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              title={expanded ? 'Recolher detalhes adicionais' : 'Expandir dados de chunk e camadas'}
            >
              {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            <button
              onClick={toggleCoordinatesHud}
              className="text-white/60 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              title="Ocultar HUD de Navegação [F3]"
            >
              <EyeOff size={15} />
            </button>
          </div>
        </div>

        {/* Main Instruments Grid: Left (Coordinates & Compass) | Right (Classic Thermometer) */}
        <div className="pt-2.5 flex items-stretch gap-3.5">
          {/* Left Panel: Coordinates & Compass */}
          <div className="flex-1 flex flex-col justify-between gap-2.5 min-w-[170px]">
            {/* 1. Primary XYZ Coordinate Viewer */}
            <div className="bg-black/50 p-2 rounded-xl border border-white/10 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-neutral-400 font-medium">Coordenadas:</span>
                <span className="font-extrabold text-emerald-400 tracking-wide text-xs">
                  {blockX} / {displayBlockY} / {blockZ}
                </span>
              </div>

              <div className="flex justify-between items-center text-[10px] text-neutral-400">
                <span>Sub-bloco:</span>
                <span className="text-neutral-300">
                  {subX.toFixed(1)}, {displayPlayerY.toFixed(1)}, {subZ.toFixed(1)}
                </span>
              </div>

              <div className="flex justify-between items-center text-[10px] pt-0.5">
                <span className="text-neutral-400">Camada:</span>
                <span className={`font-semibold ${layerInfo.color}`}>{layerInfo.label}</span>
              </div>

              <div className="flex justify-between items-center text-[10px] pt-0.5 border-t border-white/5">
                <span className="text-neutral-400">Geografia:</span>
                <span className="text-emerald-300 font-semibold text-[10px]">
                  {currentPreset === 'superflat'
                    ? WORLD_GENERATION_PRESETS.superflat.name
                    : WORLD_GENERATION_PRESETS.pangea.name}
                </span>
              </div>

              {!isInInferno && envInfo.kingdomName && (
                <div className="flex justify-between items-center text-[10px] pt-0.5">
                  <span className="text-neutral-400">Região:</span>
                  <span className="text-amber-200 font-semibold text-[10px] truncate max-w-[125px]" title={envInfo.kingdomName}>
                    {envInfo.kingdomName}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center text-[10px] pt-0.5">
                <span className="text-neutral-400">Bioma:</span>
                <span className="text-purple-300 capitalize font-medium truncate max-w-[110px]" title={envInfo.biomeName}>
                  {envInfo.biomeName}
                </span>
              </div>

              <div className="flex justify-between items-center text-[10px] pt-0.5">
                <span className="text-neutral-400">Fog do Bioma:</span>
                <span
                  className="flex items-center gap-1 text-neutral-200 font-semibold text-[9px] truncate max-w-[118px]"
                  title={`${envInfo.fogLabel} (${envInfo.fogHex})`}
                >
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: envInfo.fogHex }}
                  />
                  <span className="truncate">{envInfo.fogLabel}</span>
                </span>
              </div>

              <div className="flex justify-between items-center text-[10px] pt-0.5">
                <span className="text-neutral-400">Temperatura:</span>
                <span className="text-amber-300 font-semibold text-[10px] tracking-tight">
                  {envInfo.temperatureCelsius > 0 ? `+${envInfo.temperatureCelsius}` : envInfo.temperatureCelsius} °C ({envInfo.thermalLabelPt})
                </span>
              </div>

              <div className="flex justify-between items-center text-[10px] pt-0.5">
                <span className="text-neutral-400">Estação (40d):</span>
                <span className="text-emerald-300 font-semibold text-[10px] tracking-tight">
                  {calendar.seasonNamePt} • Dia {calendar.cycleDay}/40
                </span>
              </div>

              <div className="flex justify-between items-center text-[10px] pt-0.5 border-t border-white/5">
                <span className="text-neutral-400">Céu:</span>
                <span className="text-sky-300 font-semibold text-[9px] tracking-tight truncate max-w-[115px]" title={dominantWeather.label}>
                  {dominantWeather.label}
                  {weather.isRaining || envInfo.temperatureCelsius <= -20
                    ? envInfo.temperatureCelsius <= 0
                      ? ' ❄️ Neve'
                      : weather.isThundering
                      ? ' ⛈️'
                      : ' 🌧️'
                    : ''}
                </span>
              </div>
            </div>

            {/* 2. Interactive Expedition Compass */}
            {showCompassHud && (
              <div className="bg-black/40 p-2 rounded-xl border border-white/10 flex flex-col items-center justify-center">
                <Compass />
              </div>
            )}
          </div>

          {/* Right Panel: Classic Glass Thermometer reading game engine temperature */}
          {showThermometerHud && (
            <div className="bg-black/40 px-2.5 py-1.5 rounded-xl border border-white/10 flex flex-col items-center justify-between">
              <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-0.5">
                Termômetro
              </div>
              <Thermometer temperature={envInfo.temperature} />
            </div>
          )}
        </div>

        {/* Optional Expanded Geological & Chunk Diagnostics */}
        {expanded && (
          <div className="pt-2 mt-2.5 border-t border-white/10 space-y-1 text-[10px] text-neutral-300">
            <div className="flex justify-between">
              <span className="text-neutral-400">Chunk Atual:</span>
              <span className="text-blue-300 font-semibold">
                [{chunkX}, {chunkZ}] <span className="text-neutral-500 font-normal">(bloco {localX}, {localZ})</span>
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-neutral-400">Superfície Terreno:</span>
              <span className="text-amber-300 font-semibold">
                Y = {displaySurfaceY}{' '}
                <span className="text-neutral-500 font-normal">
                  ({blockY - envInfo.surfaceHeight >= 0 ? `+${blockY - envInfo.surfaceHeight}` : blockY - envInfo.surfaceHeight}m)
                </span>
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-neutral-400">Família Ecológica:</span>
              <span className="text-teal-300">{envInfo.family}</span>
            </div>

            <div className="flex justify-between">
              <span className="text-neutral-400">Decomposição Térmica:</span>
              <span className="text-amber-200 font-mono text-[9px]">
                Base {envInfo.baseTemperatureCelsius}°C | Saz {envInfo.seasonalDeltaCelsius >= 0 ? `+${envInfo.seasonalDeltaCelsius}` : envInfo.seasonalDeltaCelsius}°C | Alt {envInfo.altitudeCoolingCelsius}°C
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-neutral-400">Umidade / Precip.:</span>
              <span className="text-sky-300 font-mono text-[9px]">
                {Math.round(envInfo.humidity * 100)}% / {Math.round(envInfo.precipitation * 100)}% ({envInfo.eligibleForSnow ? 'Neve Ativa' : envInfo.eligibleForSurfaceIce ? 'Gelo Superf.' : 'Líquido'})
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-neutral-400">Semente (Seed):</span>
              <span className="text-emerald-400 font-mono font-semibold">{currentSeed ?? 1337}</span>
            </div>

            <div className="pt-1 border-t border-white/5 text-[9px] text-neutral-400 space-y-0.5">
              <div className="flex justify-between">
                <span>Nível do Mar:</span>
                <span className="text-neutral-300">Y: {displaySeaLevelY}</span>
              </div>
              <div className="flex justify-between">
                <span>Rocha Matriz:</span>
                <span className="text-neutral-300">Y: {displayBedrockY}</span>
              </div>
              <div className="flex justify-between">
                <span>Dimensão do Mundo:</span>
                <span className="text-neutral-300">10.240 x 10.240 (Y: {displayBedrockY} a +{displayMaxWorldY})</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
