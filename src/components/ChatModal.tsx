import React, { useState, useRef, useEffect } from 'react';
import { useNavigationStore } from '../store/navigationStore';
import { useChatStore } from '../store/chatStore';
import { usePlayerStore } from '../store/playerStore';
import { useSettingsStore } from '../store/settingsStore';
import { useInventoryStore } from '../store/inventoryStore';
import { Send, X, Terminal, HelpCircle, Sparkles, MapPin, Compass } from 'lucide-react';
import {
  getTerrainHeight,
  MIN_WORLD_Y,
  MAX_WORLD_Y,
  clearProceduralColumnCache,
  getBedrockZeroInternalY,
  toDisplayY,
  fromDisplayY,
} from '../world/procedural';
import { findSafeInfernoCentralIslandDestination, INFERNO_CONFIG, runInfernoValidationSuite } from '../world/inferno';
import { locateBiomeInWorld, SEARCHABLE_BIOMES } from '../world/BiomeLocator';
import { resolveBiomeFogProfile } from '../world/BiomeFogSystem';
import { GlobalClimateManager } from '../world/climate/GlobalClimateManager';
import { GlobalSeasonId } from '../world/climate/ClimateConfig';
import { setActiveGlobalClimateCalendar } from '../world/climate';
import { OVERWORLD_KINGDOMS, KingdomGeographicSpec } from '../world/OverworldKingdoms';

const findKingdom = (query: string): KingdomGeographicSpec | undefined => {
  const q = query.toLowerCase().trim();
  return OVERWORLD_KINGDOMS.find(
    k => k.id.toLowerCase() === q || k.name.toLowerCase().includes(q) || k.macroRegionLabel.toLowerCase().includes(q)
  );
};

export function ChatModal() {
  const isChatOpen = useNavigationStore(s => s.isChatOpen);
  if (!isChatOpen) return null;
  return <ChatModalInner />;
}

function ChatModalInner() {
  const isChatOpen = true;
  const setChatOpen = useNavigationStore(s => s.setChatOpen);
  const chatMessages = useChatStore(s => s.chatMessages);
  const addChatMessage = useChatStore(s => s.addChatMessage);
  const clearChat = useChatStore(s => s.clearChat);
  const teleportTo = usePlayerStore(s => s.teleportTo);
  const playerPos = usePlayerStore(s => s.playerPosition);
  const toggleCoordinatesHud = useSettingsStore(s => s.toggleCoordinatesHud);

  const [inputVal, setInputVal] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-focus input when opened
  useEffect(() => {
    document.exitPointerLock();
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  // Scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleClose = () => {
    setChatOpen(false);
  };

  /**
   * Parses the coordinate string which can contain numbers or relative '~'
   */
  const parseCoord = (token: string, currentVal: number): number | null => {
    const clean = token.trim();
    if (clean === '~') {
      return Math.round(currentVal * 10) / 10;
    }
    if (clean.startsWith('~')) {
      const offset = parseFloat(clean.slice(1));
      if (isNaN(offset)) return null;
      return Math.round((currentVal + offset) * 10) / 10;
    }
    const num = parseFloat(clean);
    return isNaN(num) ? null : num;
  };

  /**
   * Executes user input as a command or sends as a chat message
   */
  const handleSend = () => {
    const trimmed = inputVal.trim();
    if (!trimmed) return;

    // Check if it's a command
    if (trimmed.startsWith('/')) {
      // Echo command to chat log
      addChatMessage({
        text: trimmed,
        sender: 'Você',
        type: 'player',
      });

      const cmdBody = trimmed.slice(1).trim();
      const lower = cmdBody.toLowerCase();

      // Help command
      if (lower === 'help' || lower === '?') {
        const biomeIds = SEARCHABLE_BIOMES.map(b => `${b.id} (${b.displayName})`).join(', ');
        const kingdomNames = OVERWORLD_KINGDOMS.map(k => `${k.name} (${k.macroRegionLabel})`).join(', ');
        addChatMessage({
          sender: 'Ajuda',
          text: `Comandos disponíveis:\n• /locate territory <reino> [tp] - Localiza um dos 14 reinos (Reinos: ${kingdomNames})\n• /locate biome <bioma> [tp] - Localiza o bioma mais próximo (Biomas: ${biomeIds})\n• /tp <reino> - Teleporta para o centro de qualquer um dos 14 reinos (ex: /tp fjellheim)\n• /climate - Inspeciona temperatura em °C, estação global, umidade, nuvens e criosfera\n• /climate season <verao|outono|inverno|primavera> - Muda a estação global do ciclo\n• /climate day <1..40> - Salta para um dia específico do ciclo\n• /climate metrics - Exibe métricas de desempenho\n• /give @s <block_identifier> [quantidade] - Concede bloco\n• /tp @s [x y z] - Teleporta para coordenadas\n• /coords - Alterna painel de coordenadas\n• /spawn - Teleporta para o spawn\n• /clear - Limpa o chat`,
          type: 'info',
        });
        setInputVal('');
        return;
      }

      // Clear chat
      if (lower === 'clear') {
        clearChat();
        setInputVal('');
        return;
      }

      // Toggle coordinates HUD
      if (lower === 'coords' || lower === 'coordenadas') {
        toggleCoordinatesHud();
        addChatMessage({
          sender: 'Sistema',
          text: 'Painel de coordenadas alternado.',
          type: 'info',
        });
        setInputVal('');
        return;
      }

      // Quick spawn
      if (lower === 'spawn') {
        const surface = getTerrainHeight(0, 0).height;
        const targetY = Math.max(2, surface + 3);
        teleportTo(0, targetY, 0);
        addChatMessage({
          sender: 'Teleporte',
          text: `Teleportado para o spawn em X: 0, Y: ${Math.max(0, toDisplayY(targetY))}, Z: 0`,
          type: 'success',
        });
        setInputVal('');
        return;
      }

      // Quick Inferno Central Island teleport
      if (lower === 'inferno' || lower.startsWith('inferno ')) {
        const sub = lower.slice(7).trim();
        if (sub === 'test' || sub === 'validate' || sub === 'validacao') {
          const suite = runInfernoValidationSuite();
          const lines = suite.tests.map(
            t => `${t.passed ? '✅' : '❌'} ${t.name}\n   ${t.details}`
          );
          addChatMessage({
            sender: 'Auditoria do Inferno (Seções 13 & 14)',
            text: `Resultado da Bateria de Testes (${suite.allPassed ? '100% APROVADO' : 'ATENÇÃO'}):\n${lines.join('\n')}`,
            type: suite.allPassed ? 'success' : 'error',
          });
          setInputVal('');
          return;
        }
        const safeDest = findSafeInfernoCentralIslandDestination();
        const cm = (window as any).chunkManager;
        if (cm && cm.preloadInfernoAround) {
          cm.preloadInfernoAround(safeDest.x, safeDest.z);
        }
        teleportTo(safeDest.x, safeDest.y, safeDest.z);
        addChatMessage({
          sender: 'Teleporte',
          text: `Teleportado para a Ilha Central do Inferno (Fortaleza do Crânio) em X: ${safeDest.x}, Y: ${safeDest.displayY}, Z: ${safeDest.z}`,
          type: 'success',
        });
        setInputVal('');
        return;
      }

      // Global Climate System commands (/climate, /clima)
      const climateMatch = cmdBody.match(/^(?:climate|clima)(?:\s+(.*))?$/i);
      if (climateMatch) {
        const subRaw = (climateMatch[1] || 'info').trim();
        const parts = subRaw.split(/\s+/);
        const subCmd = (parts[0] || 'info').toLowerCase();
        const climateMgr = GlobalClimateManager.getInstance();

        if (subCmd === 'test' || subCmd === 'validate' || subCmd === 'validacao') {
          const suite = climateMgr.runValidationSuite();
          const lines = suite.tests.map(
            t => `${t.passed ? '✅' : '❌'} ${t.name}\n   ${t.details}`
          );
          addChatMessage({
            sender: 'Validação Climática (Seção 12)',
            text: `Resultado da Bateria de Testes (${suite.allPassed ? '100% APROVADO' : 'ATENÇÃO'}):\n${lines.join('\n')}`,
            type: suite.allPassed ? 'success' : 'error',
          });
          setInputVal('');
          return;
        }

        if (subCmd === 'metrics' || subCmd === 'metricas' || subCmd === 'perf') {
          const m = climateMgr.getPerformanceMetrics();
          const cal = climateMgr.getCalendarState();
          addChatMessage({
            sender: 'Métricas Climáticas',
            text: `Desempenho GlobalClimateManager (${cal.seasonNamePt} • Dia ${cal.cycleDay}/40):\n• Ciclo Total: ${m.totalUpdateMs} ms (Regional: ${m.regionalUpdateMs} ms | Atmosfera: ${m.atmosphericUpdateMs} ms | Efeitos: ${m.effectsUpdateMs} ms)\n• Células atualizadas: ${m.cellsUpdatedLastCycle}/ciclo (Total: ${m.cellsUpdatedTotal})\n• Blocos modificados: ${m.blocksModifiedLastCycle}/ciclo (Total: ${m.blocksModifiedTotal})\n• Filas ativas: Gelo=${m.freezeQueueSize} | Degelo=${m.thawQueueSize} | Neve=${m.snowQueueSize}\n• Prazo Congelamento Inverno (<= 5 dias): ${m.winterFreezeCompletionDays !== null ? `${m.winterFreezeCompletionDays} dias` : 'Aguardando/Em curso'}\n• Recuperação Persistência: ${m.persistenceRecoveryMs} ms`,
            type: 'info',
          });
          setInputVal('');
          return;
        }

        if (subCmd === 'day' || subCmd === 'dia') {
          const dayNum = parseInt(parts[1] || '', 10);
          if (isNaN(dayNum) || dayNum < 1 || dayNum > 40) {
            addChatMessage({
              sender: 'Clima Global',
              text: 'Uso: /climate day <1..40> (1–10: Verão | 11–20: Outono | 21–30: Inverno | 31–40: Primavera)',
              type: 'error',
            });
            setInputVal('');
            return;
          }
          climateMgr.setCycleDay(dayNum, 0.35);
          const cal = climateMgr.getCalendarState();
          setActiveGlobalClimateCalendar(cal.seasonId, cal.continuousCycleDay);
          clearProceduralColumnCache();
          const diag = climateMgr.inspectCoordinate(playerPos.x, playerPos.z);
          addChatMessage({
            sender: 'Calendário Sazonal Global',
            text: `Ciclo avançado para Dia ${cal.cycleDay}/40 (${cal.seasonNamePt} — ${cal.dayInSeason}º dia da estação).\nTemperatura local atual: ${diag.currentTemperatureCelsius} °C (${diag.thermalBandLabelPt}, ΔSazonal: ${diag.seasonalDeltaCelsius >= 0 ? `+${diag.seasonalDeltaCelsius}` : diag.seasonalDeltaCelsius} °C).`,
            type: 'success',
          });
          setInputVal('');
          return;
        }

        if (subCmd === 'season' || subCmd === 'estacao') {
          const sArg = (parts[1] || '').toLowerCase();
          const seasonMap: Record<string, GlobalSeasonId> = {
            summer: 'summer',
            verao: 'summer',
            verão: 'summer',
            autumn: 'autumn',
            fall: 'autumn',
            outono: 'autumn',
            winter: 'winter',
            inverno: 'winter',
            spring: 'spring',
            primavera: 'spring',
          };
          const targetSeason = seasonMap[sArg];
          if (!targetSeason) {
            addChatMessage({
              sender: 'Clima Global',
              text: 'Uso: /climate season <verao|outono|inverno|primavera>',
              type: 'error',
            });
            setInputVal('');
            return;
          }
          climateMgr.setSeason(targetSeason);
          const cal = climateMgr.getCalendarState();
          setActiveGlobalClimateCalendar(cal.seasonId, cal.continuousCycleDay);
          clearProceduralColumnCache();
          const diag = climateMgr.inspectCoordinate(playerPos.x, playerPos.z);
          addChatMessage({
            sender: 'Calendário Sazonal Global',
            text: `Estação global definida para ${cal.seasonNamePt} (Dia ${cal.cycleDay}/40).\nTemperatura local atual: ${diag.currentTemperatureCelsius} °C (${diag.thermalBandLabelPt}).`,
            type: 'success',
          });
          setInputVal('');
          return;
        }

        // Default: /climate or /climate info [x z]
        let inspX = playerPos.x;
        let inspZ = playerPos.z;
        if (parts.length >= 3 && subCmd === 'info') {
          const px = parseFloat(parts[1]);
          const pz = parseFloat(parts[2]);
          if (!isNaN(px) && !isNaN(pz)) {
            inspX = px;
            inspZ = pz;
          }
        }
        const d = climateMgr.inspectCoordinate(inspX, inspZ);
        addChatMessage({
          sender: 'Diagnóstico Climático Global',
          text: `Coordenada [X: ${d.x}, Z: ${d.z}, Sup Y: ${Math.max(0, toDisplayY(d.surfaceY))}] (Latitude norm: ${d.latitudeNormalized}):\n• Calendário: ${d.seasonNamePt} (Dia ${d.cycleDay}/40)\n• Temperatura Atual: ${d.currentTemperatureCelsius} °C — ${d.thermalBandLabelPt} (${d.thermalBand})\n• Decomposição: Base=${d.baseTemperatureCelsius} °C | Sazonal=${d.seasonalDeltaCelsius >= 0 ? `+${d.seasonalDeltaCelsius}` : d.seasonalDeltaCelsius} °C | Altitude=${d.altitudeDeltaCelsius} °C | Relevo/Oceano=${d.reliefAndOceanDeltaCelsius >= 0 ? `+${d.reliefAndOceanDeltaCelsius}` : d.reliefAndOceanDeltaCelsius} °C\n• Atmosfera: Umidade=${Math.round(d.humidity * 100)}% | Nuvens=${Math.round(d.cloudVolume * 100)}% | Precipitação=${d.precipitationType === 'snow' ? '❄️ Neve' : d.precipitationType === 'rain' ? '🌧️ Chuva' : 'Nenhuma'} (${Math.round(d.precipitation * 100)}%)\n• Criosfera: Elegível Neve=${d.eligibleForSnow ? 'Sim' : 'Não'} | Elegível Gelo Superficial=${d.eligibleForWaterFreeze ? 'Sim' : 'Não'} (Congelado=${Math.round(d.winterFreezeProgress * 100)}%)`,
          type: 'info',
        });
        setInputVal('');
        return;
      }

      // Locate Territory or Biome command:
      const locateMatch = cmdBody.match(/^(?:locate\s+biome|locate\s+territory|locate|bioma|territorio|reino)(?:\s+(.*))?$/i);
      if (locateMatch) {
        const rawArg = (locateMatch[1] || '').trim();

        // Check if argument matches one of the 14 kingdoms
        const autoTpMatch = rawArg.match(/^(.*?)\s+(?:tp|--tp|-tp|teleport)$/i);
        const queryClean = autoTpMatch ? autoTpMatch[1].trim() : rawArg;
        const shouldAutoTp = Boolean(autoTpMatch);

        const kingdomMatch = findKingdom(queryClean);
        if (kingdomMatch && queryClean.length > 0 && !SEARCHABLE_BIOMES.some(b => b.id.toLowerCase() === queryClean.toLowerCase())) {
          const surface = getTerrainHeight(kingdomMatch.anchorX, kingdomMatch.anchorZ).height;
          const targetY = Math.max(2, surface + 2);
          const dispY = Math.max(0, toDisplayY(targetY));

          addChatMessage({
            sender: 'Localizador de Territórios',
            text: `Reino localizado: ${kingdomMatch.name} (${kingdomMatch.macroRegionLabel})\n• Centro: X: ${kingdomMatch.anchorX}, Y: ${dispY}, Z: ${kingdomMatch.anchorZ}\n• Clima: ${kingdomMatch.macroRegionLabel}\n• Árvores: ${kingdomMatch.preferredTreeSpecies.slice(0, 4).join(', ')}`,
            type: 'success',
            teleportAction: {
              x: kingdomMatch.anchorX,
              y: targetY,
              z: kingdomMatch.anchorZ,
              biomeName: kingdomMatch.name,
              fogHex: '#3b82f6',
            },
          });

          if (shouldAutoTp) {
            teleportTo(kingdomMatch.anchorX, targetY, kingdomMatch.anchorZ);
            addChatMessage({
              sender: 'Teleporte',
              text: `Teleportado para ${kingdomMatch.name} em X: ${kingdomMatch.anchorX}, Y: ${dispY}, Z: ${kingdomMatch.anchorZ}!`,
              type: 'info',
            });
          }
          setInputVal('');
          return;
        }

        if (!rawArg || rawArg.toLowerCase() === 'biome' || rawArg.toLowerCase() === 'list' || rawArg.toLowerCase() === 'territory') {
          const listStr = SEARCHABLE_BIOMES.map(b => `• ${b.id} — ${b.displayName}`).join('\n');
          const kingdomListStr = OVERWORLD_KINGDOMS.map(k => `• ${k.id} (${k.name}) — ${k.macroRegionLabel}`).join('\n');
          addChatMessage({
            sender: 'Localizador',
            text: `Uso:\n• /locate territory <reino> [tp]\n• /locate biome <bioma> [tp]\n\nOs 14 Reinos:\n${kingdomListStr}\n\nBiomas:\n${listStr}`,
            type: 'info',
          });
          setInputVal('');
          return;
        }

        // Check if user appended "tp" or "--tp" at the end to auto-teleport for biome search
        const biomeAutoTpMatch = rawArg.match(/^(.*?)\s+(?:tp|--tp|-tp|teleport)$/i);
        const biomeQuery = biomeAutoTpMatch ? biomeAutoTpMatch[1].trim() : rawArg;
        const biomeShouldAutoTp = Boolean(biomeAutoTpMatch);

        const result = locateBiomeInWorld(biomeQuery, playerPos.x, playerPos.z, playerPos.y);

        if (!result.found) {
          addChatMessage({
            sender: 'Localizador',
            text: result.message,
            type: 'error',
          });
          setInputVal('');
          return;
        }

        addChatMessage({
          sender: 'Localizador de Bioma',
          text: result.message,
          type: 'success',
          teleportAction: {
            x: result.x,
            y: result.y,
            z: result.z,
            biomeName: result.biomeName,
            fogHex: result.fogHex,
          },
        });

        if (biomeShouldAutoTp) {
          const dispY = Math.max(INFERNO_CONFIG.MIN_Y, toDisplayY(result.y));
          if (dispY < 0) {
            const cm = (window as any).chunkManager;
            if (cm && cm.preloadInfernoAround) {
              cm.preloadInfernoAround(result.x, result.z);
            }
          }
          teleportTo(result.x, result.y, result.z);
          addChatMessage({
            sender: 'Teleporte',
            text: `Teleportado automaticamente para o bioma ${result.biomeName} em X: ${result.x}, Y: ${dispY}, Z: ${result.z}!`,
            type: 'info',
          });
        }

        setInputVal('');
        return;
      }

      // Give command: /give [@s] <block_identifier> [count]
      const giveMatch = cmdBody.match(/^(?:give)(?:\s+@s)?(?:\s+(\S+))?(?:\s+(\d+))?$/i);
      if (giveMatch) {
        const rawIdentifier = giveMatch[1];
        const count = giveMatch[2] ? parseInt(giveMatch[2], 10) : 1;

        if (!rawIdentifier) {
          addChatMessage({
            sender: 'Ajuda',
            text: 'Uso do comando /give:\n• /give @s <block_identifier> [quantidade]\nExemplos:\n• /give @s sc:grass\n• /give @s sc:stone 64\n• /give @s sc:dirt\n• /give @s sc:moss_block\n• /give @s sc:ice\n• /give @s sc:basalt',
            type: 'info',
          });
          setInputVal('');
          return;
        }

        const res = useInventoryStore.getState().giveBlock(rawIdentifier, count);
        addChatMessage({
          sender: res.success ? 'Inventário' : 'Erro',
          text: res.message,
          type: res.success ? 'success' : 'error',
        });
        setInputVal('');
        return;
      }

      // Teleport command: /tp @s [coordinates] or /tp <kingdom_name>
      const tpMatch = cmdBody.match(/^(?:tp|teleport)(?:\s+@s)?\s+(.+)$/i);
      if (tpMatch) {
        let coordsStr = tpMatch[1].trim();

        const kingdomMatch = findKingdom(coordsStr);
        if (kingdomMatch) {
          const surface = getTerrainHeight(kingdomMatch.anchorX, kingdomMatch.anchorZ).height;
          const targetY = Math.max(2, surface + 2);
          const dispY = Math.max(0, toDisplayY(targetY));
          teleportTo(kingdomMatch.anchorX, targetY, kingdomMatch.anchorZ);
          addChatMessage({
            sender: 'Teleporte',
            text: `Teleportado com sucesso para o centro de ${kingdomMatch.name} (${kingdomMatch.macroRegionLabel}) em X: ${kingdomMatch.anchorX}, Y: ${dispY}, Z: ${kingdomMatch.anchorZ}`,
            type: 'success',
          });
          setInputVal('');
          return;
        }

        // Strip surrounding brackets if user used [x y z] or [x, y, z]
        if (coordsStr.startsWith('[') && coordsStr.endsWith(']')) {
          coordsStr = coordsStr.slice(1, -1).trim();
        }

        // Replace commas with spaces, then split by whitespace
        const tokens = coordsStr.replace(/,/g, ' ').trim().split(/\s+/);

        if (tokens.length >= 3) {
          const parsedX = parseCoord(tokens[0], playerPos.x);
          const parsedDisplayY = parseCoord(tokens[1], toDisplayY(playerPos.y));
          const parsedZ = parseCoord(tokens[2], playerPos.z);

          if (parsedX !== null && parsedDisplayY !== null && parsedZ !== null) {
            const internalTargetY = fromDisplayY(parsedDisplayY);
            // Validate world bounds (including Inferno down to Y = -520)
            const finalX = Math.max(-5000, Math.min(5000, parsedX));
            const finalY = Math.max(MIN_WORLD_Y + 1, Math.min(MAX_WORLD_Y, internalTargetY));
            const finalZ = Math.max(-5000, Math.min(5000, parsedZ));

            if (toDisplayY(finalY) < 0) {
              const cm = (window as any).chunkManager;
              if (cm && cm.preloadInfernoAround) {
                cm.preloadInfernoAround(finalX, finalZ);
              }
            }
            teleportTo(finalX, finalY, finalZ);

            addChatMessage({
              sender: 'Teleporte',
              text: `Teleportado com sucesso para X: ${finalX}, Y: ${Math.max(INFERNO_CONFIG.MIN_Y, toDisplayY(finalY))}, Z: ${finalZ}`,
              type: 'success',
            });
            setInputVal('');
            return;
          }
        } else if (tokens.length === 2) {
          // If only X and Z are provided, auto-calculate ground surface height
          const parsedX = parseCoord(tokens[0], playerPos.x);
          const parsedZ = parseCoord(tokens[1], playerPos.z);

          if (parsedX !== null && parsedZ !== null) {
            const finalX = Math.max(-5000, Math.min(5000, parsedX));
            const finalZ = Math.max(-5000, Math.min(5000, parsedZ));
            const surface = getTerrainHeight(finalX, finalZ).height;
            const finalY = Math.max(2, surface + 2);

            teleportTo(finalX, finalY, finalZ);

            addChatMessage({
              sender: 'Teleporte',
              text: `Teleportado para a superfície em X: ${finalX}, Y: ${Math.max(0, toDisplayY(finalY))}, Z: ${finalZ}`,
              type: 'success',
            });
            setInputVal('');
            return;
          }
        }

        // Invalid syntax feedback
        addChatMessage({
          sender: 'Erro',
          text: 'Sintaxe de teleporte inválida!\nUso: /tp @s [x y z] ou /tp @s x y z\nExemplos:\n• /tp @s 100 380 -200\n• /tp @s [100, 380, -200]\n• /tp @s ~ ~20 ~ (subir 20 blocos)',
          type: 'error',
        });
        setInputVal('');
        return;
      }

      // Unknown command feedback
      addChatMessage({
        sender: 'Erro',
        text: `Comando desconhecido: "${trimmed}". Digite /help para ver os comandos disponíveis.`,
        type: 'error',
      });
      setInputVal('');
      return;
    }

    // Regular chat message
    addChatMessage({
      text: trimmed,
      sender: 'Você',
      type: 'player',
    });
    setInputVal('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleClose();
    }
  };

  const quickTeleport = (cmd: string) => {
    setInputVal(cmd);
    inputRef.current?.focus();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 pointer-events-auto"
      onClick={handleClose}
    >
      <div 
        className="w-full max-w-xl bg-slate-900/95 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] text-white"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-400 font-bold">
            <Terminal size={18} />
            <span className="text-sm tracking-wide">CHAT & COMANDOS</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400 font-mono hidden sm:inline">
              Posição: {Math.floor(playerPos.x)}, {Math.max(INFERNO_CONFIG.MIN_Y, toDisplayY(Math.floor(playerPos.y)))}, {Math.floor(playerPos.z)}
            </span>
            <button
              onClick={handleClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Quick Suggestion Chips */}
        <div className="px-4 py-2 bg-slate-950/40 border-b border-slate-800/60 flex items-center gap-1.5 overflow-x-auto text-[11px] font-mono no-scrollbar">
          <span className="text-neutral-400 flex items-center gap-1 whitespace-nowrap text-[10px]">
            <Sparkles size={11} className="text-amber-400" /> Comandos:
          </span>
          <button
            onClick={() => quickTeleport('/locate territory fjellheim')}
            className="px-2 py-0.5 rounded bg-cyan-950/70 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-700/60 whitespace-nowrap active:scale-95 transition-all"
          >
            /locate territory fjellheim
          </button>
          <button
            onClick={() => quickTeleport('/locate territory auriverde')}
            className="px-2 py-0.5 rounded bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-700/60 whitespace-nowrap active:scale-95 transition-all"
          >
            /locate territory auriverde
          </button>
          <button
            onClick={() => quickTeleport('/locate territory dar_al_nur')}
            className="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-900/80 text-amber-300 border border-amber-700/60 whitespace-nowrap active:scale-95 transition-all"
          >
            /locate territory dar_al_nur
          </button>
          <button
            onClick={() => quickTeleport('/locate biome desert')}
            className="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-900/80 text-amber-300 border border-amber-700/60 whitespace-nowrap active:scale-95 transition-all"
          >
            /locate biome desert
          </button>
          <button
            onClick={() => quickTeleport('/locate biome swamp')}
            className="px-2 py-0.5 rounded bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-800/60 whitespace-nowrap active:scale-95 transition-all"
          >
            /locate biome swamp
          </button>
          <button
            onClick={() => quickTeleport('/tp @s 0 428 0')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 whitespace-nowrap active:scale-95 transition-all"
          >
            /tp @s 0 428 0
          </button>
        </div>

        {/* 14 Kingdoms Quick Selector Bar */}
        <div className="px-4 py-1.5 bg-slate-950/80 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto text-[11px] font-mono no-scrollbar">
          <span className="text-amber-400 font-bold flex items-center gap-1 text-[10px] whitespace-nowrap mr-1">
            <MapPin size={11} /> 14 Reinos:
          </span>
          {OVERWORLD_KINGDOMS.map(k => (
            <button
              key={k.id}
              onClick={() => quickTeleport(`/tp ${k.id}`)}
              className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700/80 whitespace-nowrap active:scale-95 transition-all cursor-pointer"
              title={`Teleportar para ${k.name} (/tp ${k.id})`}
            >
              {k.name}
            </button>
          ))}
        </div>

        {/* Interactive Biome Selector when typing /locate */}
        {inputVal.trim().toLowerCase().startsWith('/locate') && (
          <div className="px-4 py-2 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px] font-mono max-h-36 overflow-y-auto">
            <span className="text-amber-400 font-bold flex items-center gap-1 text-[10px] mr-1">
              <Compass size={12} /> Biomas:
            </span>
            {SEARCHABLE_BIOMES.map(b => {
              const dotHex =
                b.fogColorHex ||
                resolveBiomeFogProfile(
                  b.id,
                  undefined,
                  b.id === 'ocean' ? -10 : b.id === 'alpine_snow' ? 60 : 12,
                  b.id === 'alpine_snow' ? 0.8 : 0
                ).dayColorHex;
              return (
                <button
                  key={b.id}
                  onClick={() => quickTeleport(`/locate biome ${b.id}`)}
                  className="px-2 py-0.5 rounded-md bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-700/80 flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                  title={`Localizar ${b.displayName} (/locate biome ${b.id})`}
                >
                  <span
                    className="w-2 h-2 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: dotHex }}
                  />
                  <span>{b.displayName}</span>
                  <span className="text-slate-500 text-[9px]">({b.id})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Message Log */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 font-mono text-xs select-text min-h-[200px]">
          {chatMessages.map(msg => {
            let badgeBg = 'bg-slate-800 text-slate-300';
            let textColor = 'text-slate-200';

            if (msg.type === 'success') {
              badgeBg = 'bg-emerald-950 text-emerald-300 border border-emerald-800';
              textColor = 'text-emerald-200';
            } else if (msg.type === 'error') {
              badgeBg = 'bg-rose-950 text-rose-300 border border-rose-800';
              textColor = 'text-rose-200';
            } else if (msg.type === 'player') {
              badgeBg = 'bg-sky-950 text-sky-300 border border-sky-800';
              textColor = 'text-sky-100';
            } else if (msg.type === 'info') {
              badgeBg = 'bg-amber-950 text-amber-300 border border-amber-800';
              textColor = 'text-amber-100';
            }

            return (
              <div key={msg.id} className="flex flex-col gap-0.5 leading-relaxed">
                <div className="flex items-center gap-1.5 text-[10px]">
                  <span className={`px-1.5 py-0.2 rounded font-semibold text-[10px] ${badgeBg}`}>
                    {msg.sender}
                  </span>
                  <span className="text-neutral-500">{msg.time}</span>
                </div>
                <div className={`whitespace-pre-wrap pl-1 ${textColor}`}>
                  {msg.text}
                </div>
                {msg.teleportAction && (
                  <div className="pl-1 pt-1 flex items-center gap-2">
                    <button
                      onClick={() => {
                        const t = msg.teleportAction!;
                        const dispY = Math.max(INFERNO_CONFIG.MIN_Y, toDisplayY(t.y));
                        if (dispY < 0) {
                          const cm = (window as any).chunkManager;
                          if (cm && cm.preloadInfernoAround) {
                            cm.preloadInfernoAround(t.x, t.z);
                          }
                        }
                        teleportTo(t.x, t.y, t.z);
                        addChatMessage({
                          sender: 'Teleporte',
                          text: `Teleportado para ${t.biomeName || 'o destino'} em X: ${t.x}, Y: ${dispY}, Z: ${t.z}`,
                          type: 'success',
                        });
                        handleClose();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer"
                    >
                      <MapPin size={12} />
                      {msg.teleportAction.fogHex && (
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: msg.teleportAction.fogHex }}
                        />
                      )}
                      <span>
                        Teleportar para {msg.teleportAction.biomeName || 'Coordenadas'} [{msg.teleportAction.x}, {Math.max(INFERNO_CONFIG.MIN_Y, toDisplayY(msg.teleportAction.y))}, {msg.teleportAction.z}]
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={inputVal}
            onChange={e => setInputVal(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Digite /locate biome <bioma>, /tp @s [x y z] ou mensagem..."
            className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 font-mono"
          />
          <button
            onClick={handleSend}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl flex items-center justify-center gap-1.5 text-xs transition-colors shadow-lg active:scale-95"
            title="Enviar"
          >
            <Send size={15} />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
