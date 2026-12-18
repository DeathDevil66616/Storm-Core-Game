import React, { useMemo } from 'react';
import { useSettingsStore } from '../store/settingsStore';
import { usePlayerStore } from '../store/playerStore';
import { useWorldStore } from '../store/worldStore';
import { useNavigationStore } from '../store/navigationStore';
import {
  BLOCK_DEFS,
  isFloraBlock,
  isSolidCollidableBlock,
  getBlockId,
  isSittableFurnitureBlock,
  isWardrobeFurnitureBlock,
  isLightEmittingFurnitureBlock,
  isLightEmittingBlock,
} from '../world/BlockRegistry';
import { getBlockIconUrl } from '../world/TextureAtlas';
import { toDisplayY } from '../world/procedural';
import { useHudAsset } from '../assets/GameAssetManager';

const ID_BEDROCK = getBlockId('sc:bedrock');
const ID_TORCH = getBlockId('sc:torch');

const CATEGORY_LABELS: Record<string, string> = {
  Terrain: 'Terreno',
  Stone: 'Rocha & Mineral',
  Wood: 'Madeira',
  Foliage: 'Folhagem & Flora',
  Nature: 'Natureza',
  Building: 'Construção',
  Utility: 'Utilidade',
};

function formatBlockTitle(rawName: string): string {
  return rawName
    .split('_')
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export interface WailaHUDProps {
  embedded?: boolean;
}

export const WailaHUD = React.memo(function WailaHUD({ embedded = false }: WailaHUDProps) {
  const showWailaHud = useSettingsStore(s => s.showWailaHud);
  const lookedAtBlock = usePlayerStore(s => s.lookedAtBlock);
  const lookedAtAnimal = usePlayerStore(s => s.lookedAtAnimal);
  const worldLoaded = useWorldStore(s => s.worldLoaded);
  const isInventoryOpen = useNavigationStore(s => s.isInventoryOpen);
  const isCharacterStatusOpen = useNavigationStore(s => s.isCharacterStatusOpen);
  const showTopControls = useSettingsStore(s => s.showTopControls);
  const wailaAsset = useHudAsset('waila_hud');

  const blockMeta = useMemo(() => {
    if (!lookedAtBlock || lookedAtBlock.blockId <= 0) return null;
    const def = BLOCK_DEFS[lookedAtBlock.blockId];
    if (!def) return null;

    const title = formatBlockTitle(def.name);
    const categoryLabel = CATEGORY_LABELS[def.category] || def.category;
    const iconUrl = getBlockIconUrl(def.id);

    let trait = 'Sólido';
    let interactionHint: string | null = null;
    if (def.id === ID_BEDROCK) {
      trait = 'Indestrutível';
    } else if (isSittableFurnitureBlock(def.id)) {
      trait = 'Assento Medieval';
      interactionHint = '🪑 [Botão Direito / G] Sentar';
    } else if (isWardrobeFurnitureBlock(def.id)) {
      trait = 'Armário & Vestiário';
      interactionHint = '🚪 [Botão Direito / G] Abrir Portas & Vestiário';
    } else if (def.id === ID_TORCH || isLightEmittingBlock(def.id) || isLightEmittingFurnitureBlock(def.id)) {
      trait = 'Emissor de Luz';
    } else if (isFloraBlock(def.id) || !isSolidCollidableBlock(def.id)) {
      trait = 'Passável';
    }

    return {
      id: def.id,
      identifier: def.identifier,
      title,
      categoryLabel,
      iconUrl,
      trait,
      interactionHint,
    };
  }, [lookedAtBlock?.blockId]);

  if (!worldLoaded || isInventoryOpen || isCharacterStatusOpen || !showWailaHud || (!lookedAtAnimal && (!lookedAtBlock || !blockMeta))) {
    return null;
  }

  return (
    <div
      className={
        embedded
          ? 'pointer-events-none select-none transition-all duration-75 origin-top max-w-full flex justify-center'
          : `fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none select-none transition-all duration-75 origin-top max-w-[calc(100vw-16px)] ${
              showTopControls ? 'top-14 sm:top-16' : 'top-3'
            }`
      }
      style={{
        opacity: wailaAsset.theme.opacity,
        transform: embedded
          ? `scale(${wailaAsset.theme.scale})`
          : `translateX(-50%) scale(${wailaAsset.theme.scale})`,
      }}
    >
      {lookedAtAnimal ? (
        <div
          className="bg-neutral-950/92 border border-rose-500/40 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2 shadow-xl flex items-center gap-2.5 sm:gap-3 min-w-[200px] sm:min-w-[245px] max-w-[calc(100vw-16px)] sm:max-w-[360px]"
          style={{
            backgroundColor: wailaAsset.theme.backgroundColor,
            borderRadius: `${wailaAsset.theme.borderRadius}px`,
          }}
        >
          <div className="w-9 h-9 rounded-lg bg-rose-950/70 border border-rose-400/35 flex items-center justify-center flex-shrink-0 text-lg">
            {lookedAtAnimal.kind === 'npc'
              ? '🧑'
              : lookedAtAnimal.kind === 'horse'
              ? lookedAtAnimal.role === 'stallion'
                ? '🐎'
                : '🐴'
              : lookedAtAnimal.kind === 'bird'
              ? lookedAtAnimal.role === 'raptor'
                ? '🦅'
                : '🦜'
              : lookedAtAnimal.kind === 'cattle'
              ? lookedAtAnimal.role === 'bull'
                ? '🐂'
                : '🐄'
              : lookedAtAnimal.role === 'rooster'
              ? '🐓'
              : '🐔'}
          </div>
          <div className="flex flex-col min-w-0 leading-tight flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-white font-bold text-sm tracking-tight truncate">
                {lookedAtAnimal.label || lookedAtAnimal.name}
              </span>
              <span className="text-[11px] font-mono text-rose-300 flex-shrink-0">
                {lookedAtAnimal.distance.toFixed(1)}m
              </span>
            </div>
            {lookedAtAnimal.kind === 'npc' && lookedAtAnimal.personalityName && (
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: lookedAtAnimal.personalityBadgeColor || '#f59e0b',
                  }}
                />
                <span className="text-[11px] font-semibold text-amber-300 truncate">
                  {lookedAtAnimal.personalityName}
                </span>
                {lookedAtAnimal.scientificName && (
                  <span className="text-[10px] text-zinc-400 truncate">
                    • {lookedAtAnimal.scientificName}
                  </span>
                )}
              </div>
            )}
            {lookedAtAnimal.kind !== 'npc' && lookedAtAnimal.scientificName && (
              <div className="text-[10px] italic text-sky-300/90 truncate">
                {lookedAtAnimal.scientificName}
              </div>
            )}
            <div className="w-full h-2 bg-neutral-900 rounded-full overflow-hidden border border-white/15 mt-1">
              <div
                className="h-full bg-gradient-to-r from-rose-500 to-emerald-400 transition-all duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (lookedAtAnimal.health / Math.max(1, lookedAtAnimal.maxHealth)) * 100))}%`,
                }}
              />
            </div>
            {lookedAtAnimal.kind === 'npc' && (
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono mt-1">
                <span className="text-pink-300 font-bold">
                  ♥ Afinidade: {lookedAtAnimal.affinity ?? 20}%
                </span>
                <span className="text-amber-300 font-bold">
                  [G] Conversar / Personalidades
                </span>
              </div>
            )}
            {lookedAtAnimal.kind === 'horse' && (
              <div className="mt-1">
                <div className="w-full h-1.5 bg-neutral-900 rounded-full overflow-hidden border border-amber-400/25">
                  <div
                    className="h-full bg-gradient-to-r from-pink-500 via-amber-400 to-emerald-400 transition-all duration-150"
                    style={{
                      width: `${
                        lookedAtAnimal.isTamed
                          ? 100
                          : Math.max(
                              0,
                              Math.min(
                                100,
                                ((lookedAtAnimal.trust ?? 0) / Math.max(1, lookedAtAnimal.maxTrust ?? 100)) * 100
                              )
                            )
                      }%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono mt-0.5">
                  {lookedAtAnimal.isTamed ? (
                    <span className="text-amber-300 font-bold">
                      ★ Cavalo Domado (100% Confiança)
                    </span>
                  ) : (
                    <span className="text-pink-300 font-bold">
                      ♥ Confiança: {Math.round(((lookedAtAnimal.trust ?? 0) / Math.max(1, lookedAtAnimal.maxTrust ?? 100)) * 100)}%
                    </span>
                  )}
                  <span className="text-sky-300">
                    {lookedAtAnimal.isTamed ? '[Botão / G] Montar' : '[Botão / G] Domar'}
                  </span>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-300 mt-1">
              <span className="text-emerald-300 font-bold">
                Vida: {Math.ceil(lookedAtAnimal.health)}/{lookedAtAnimal.maxHealth} HP
              </span>
              <span className="text-amber-300">Clique ou [F] para Bater</span>
            </div>
          </div>
        </div>
      ) : lookedAtBlock && blockMeta ? (
        <div
          className="bg-neutral-950/92 border border-white/15 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2 shadow-xl flex items-center gap-2.5 sm:gap-3 min-w-[200px] sm:min-w-[230px] max-w-[calc(100vw-16px)] sm:max-w-[360px]"
          style={{
            backgroundColor: wailaAsset.theme.backgroundColor,
            borderColor: wailaAsset.theme.borderColor,
            borderRadius: `${wailaAsset.theme.borderRadius}px`,
            backgroundImage: wailaAsset.theme.customTextureUrl ? `url(${wailaAsset.theme.customTextureUrl})` : undefined,
            backgroundSize: 'cover',
          }}
        >
          {/* Block Pixel Icon */}
          <div className="w-9 h-9 rounded-lg bg-black/60 border border-white/10 flex items-center justify-center flex-shrink-0 p-1">
            <img
              src={blockMeta.iconUrl}
              alt={blockMeta.title}
              decoding="async"
              className="w-7 h-7 [image-rendering:pixelated] object-contain"
            />
          </div>

          {/* Block Identification Details */}
          <div className="flex flex-col min-w-0 leading-tight">
            <div className="flex items-baseline gap-2">
              <span className="text-white font-bold text-sm tracking-tight truncate">
                {blockMeta.title}
              </span>
              <span className="text-[11px] font-mono text-amber-400/90 flex-shrink-0">
                #{blockMeta.id}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-mono text-neutral-300 mt-0.5 truncate">
              <span className="text-sky-300/90">{blockMeta.identifier}</span>
              <span aria-hidden="true" className="text-neutral-600">·</span>
              <span className="text-neutral-300">{blockMeta.categoryLabel}</span>
              <span aria-hidden="true" className="text-neutral-600">·</span>
              <span className="text-emerald-400/90">{blockMeta.trait}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[10px] font-mono text-neutral-400 mt-0.5">
              <span>
                XYZ: {lookedAtBlock.x}, {Math.max(0, toDisplayY(lookedAtBlock.y))}, {lookedAtBlock.z}
              </span>
              <span aria-hidden="true" className="text-neutral-600">·</span>
              <span>Face: {lookedAtBlock.face}</span>
              <span aria-hidden="true" className="text-neutral-600">·</span>
              <span>{lookedAtBlock.distance.toFixed(1)}m</span>
            </div>

            {blockMeta.interactionHint && (
              <div className="mt-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-extrabold text-amber-300 tracking-tight">
                {blockMeta.interactionHint}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
});
