import React, { useEffect, useState } from 'react';
import {
  Dices,
  Footprints,
  Heart,
  MessageCircle,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  BOTTOM_CATALOG,
  COAT_CATALOG,
  DRESS_CATALOG,
  getAgeGroupProfile,
  getBodyBuildProfile,
  getBodyHeightProfile,
  SHIRT_CATALOG,
  SHOE_CATALOG,
} from '../character/CharacterCustomizationTypes';
import { useNavigationStore } from '../store/navigationStore';
import {
  getSwordSkillProfile,
  getSwordXpForNextLevel,
  NPCEntity,
  NPCManager,
} from '../world/NPCManager';
import { getNPCPersonalityMeta } from '../world/NPCPersonalitySystem';
import { isShieldItem } from '../world/ArmorRegistry';
import { getToolDef, TOOLS_LIST, type ToolType } from '../world/ToolRegistry';

const TOOL_SLOT_LABELS: Record<ToolType, string> = {
  sword: 'Espada',
  axe: 'Machado',
  pickaxe: 'Picareta',
  shovel: 'Pá',
};

function resolveOutfitSummary(npc: NPCEntity): string {
  const app = npc.appearance;
  if (app.gender === 'female' && app.dressStyle && app.dressStyle !== 'none') {
    const dress = DRESS_CATALOG.find((d) => d.id === app.dressStyle);
    return dress?.name || 'Vestido Medieval';
  }
  const shirt = SHIRT_CATALOG.find((s) => s.id === app.shirtStyle)?.name;
  const coat =
    app.coatStyle && app.coatStyle !== 'none'
      ? COAT_CATALOG.find((c) => c.id === app.coatStyle)?.name
      : null;
  const bottom = BOTTOM_CATALOG.find((b) => b.id === app.bottomStyle)?.name;
  const shoe = SHOE_CATALOG.find((s) => s.id === app.shoeStyle)?.name;
  return [shirt, coat, bottom, shoe].filter(Boolean).join(' • ');
}

export function NPCInteractionModal() {
  const activeNpcModalId = useNavigationStore((s) => s.activeNpcModalId);
  const setActiveNpcModalId = useNavigationStore((s) => s.setActiveNpcModalId);
  const [npcs, setNpcs] = useState<NPCEntity[]>(() =>
    NPCManager.getInstance().getAllNPCs()
  );
  const [duelOpponentId, setDuelOpponentId] = useState<string>('');

  useEffect(() => {
    const sync = () => {
      setNpcs(NPCManager.getInstance().getAllNPCs().map((n) => ({ ...n })));
    };
    sync();
    return NPCManager.getInstance().subscribe(sync);
  }, []);

  useEffect(() => {
    if (!activeNpcModalId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (activeNpcModalId !== '__roster__') {
          NPCManager.getInstance().finishTalking(activeNpcModalId);
        }
        setActiveNpcModalId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeNpcModalId, setActiveNpcModalId]);

  if (!activeNpcModalId) return null;

  const selectedNpc =
    activeNpcModalId === '__roster__'
      ? npcs[0] || null
      : npcs.find((n) => n.id === activeNpcModalId) || npcs[0] || null;

  const close = () => {
    if (selectedNpc) {
      NPCManager.getInstance().finishTalking(selectedNpc.id);
    }
    setActiveNpcModalId(null);
  };

  const personalityMeta = selectedNpc
    ? getNPCPersonalityMeta(selectedNpc.personalityId)
    : null;
  const ageProf = selectedNpc ? getAgeGroupProfile(selectedNpc.appearance.ageGroup) : null;
  const heightProf = selectedNpc ? getBodyHeightProfile(selectedNpc.appearance.bodyHeight) : null;
  const buildProf = selectedNpc ? getBodyBuildProfile(selectedNpc.appearance.bodyBuild) : null;
  const skillProfile = selectedNpc ? getSwordSkillProfile(selectedNpc.swordLevel || 1) : null;
  const nextLevelXp = selectedNpc ? getSwordXpForNextLevel(selectedNpc.swordLevel || 1) : 100;
  const hasShield = selectedNpc ? isShieldItem(selectedNpc.equippedArmor?.shield) : false;
  const otherNpcs = selectedNpc ? npcs.filter((n) => n.id !== selectedNpc.id) : [];
  const effectiveOpponentId =
    otherNpcs.some((n) => n.id === duelOpponentId)
      ? duelOpponentId
      : otherNpcs[0]?.id || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-amber-500/35 bg-[#151210] text-stone-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-800 bg-[#1d1814] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-900/45 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Users size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-amber-100 truncate">
                {selectedNpc ? selectedNpc.name : 'NPCs no Mundo'}
              </h2>
              <p className="text-[11px] text-stone-400 truncate">
                {selectedNpc
                  ? `${selectedNpc.label || 'Habitante'} • ${selectedNpc.gender === 'female' ? 'Feminino' : 'Masculino'}`
                  : 'Nenhum NPC invocado neste mundo'}
              </p>
            </div>
          </div>

          <button
            onClick={close}
            className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer"
            title="Fechar (ESC)"
          >
            <X size={18} />
          </button>
        </div>

        {/* NPC Selector Strip when multiple NPCs exist */}
        {npcs.length > 1 && (
          <div className="px-5 py-2 border-b border-stone-800/80 bg-[#181411] flex items-center gap-2 overflow-x-auto">
            {npcs.map((n) => (
              <button
                key={n.id}
                onClick={() => setActiveNpcModalId(n.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border shrink-0 transition-colors cursor-pointer ${
                  selectedNpc?.id === n.id
                    ? 'bg-amber-600/30 border-amber-400 text-amber-100'
                    : 'bg-stone-900/80 border-stone-700 text-stone-300 hover:border-stone-500'
                }`}
              >
                {n.name}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        {!selectedNpc ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-950/60 border border-amber-500/30 mx-auto flex items-center justify-center text-amber-400">
              <Sparkles size={22} />
            </div>
            <h3 className="text-base font-bold text-stone-100">
              Nenhum NPC invocado por enquanto
            </h3>
            <p className="text-xs sm:text-sm text-stone-400 max-w-md mx-auto leading-relaxed">
              Os NPCs não nascem automaticamente. Abra o inventário (<span className="text-amber-300 font-semibold">Tecla E</span>), pegue o item <span className="text-amber-300 font-semibold">Invocar NPC</span> e clique com o botão direito no terreno para invocar um NPC aleatório com vestimentas e traços físicos completos.
            </p>
            <button
              onClick={close}
              className="mt-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
            >
              Entendi
            </button>
          </div>
        ) : (
          <div className="p-5 space-y-4 overflow-y-auto">
            {/* Personality + Physical Profile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-stone-800 bg-[#1b1714] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-stone-400 font-bold">
                    Personalidade & Afinidade
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-md text-[10px] font-bold text-stone-950"
                    style={{
                      backgroundColor:
                        selectedNpc.personalityBadgeColor || personalityMeta?.badgeColor || '#10b981',
                    }}
                  >
                    {selectedNpc.personalityName || personalityMeta?.name}
                  </span>
                </div>
                <div className="text-xs text-stone-300">
                  Papel: <span className="font-semibold text-amber-200">{selectedNpc.label || personalityMeta?.roleTitle}</span>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-stone-400">
                    <span>Afinidade</span>
                    <span className="font-mono text-amber-300">{selectedNpc.affinity ?? 50}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-stone-900 border border-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-600 to-emerald-500"
                      style={{ width: `${Math.max(5, Math.min(100, selectedNpc.affinity ?? 50))}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-stone-800 bg-[#1b1714] p-3.5 space-y-1.5">
                <span className="text-[11px] uppercase tracking-wider text-stone-400 font-bold block">
                  Traços Físicos
                </span>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
                  <div className="text-stone-400">
                    Idade: <span className="text-stone-200 font-medium">{ageProf?.subtitle || selectedNpc.appearance.ageGroup}</span>
                  </div>
                  <div className="text-stone-400">
                    Altura: <span className="text-stone-200 font-medium">{heightProf?.label || 'Médio'}</span>
                  </div>
                  <div className="text-stone-400">
                    Porte: <span className="text-stone-200 font-medium">{buildProf?.label || 'Padrão'}</span>
                  </div>
                  <div className="text-stone-400">
                    Estado:{' '}
                    {selectedNpc.isDead ? (
                      <span className="text-rose-400 font-bold">Finalizado</span>
                    ) : (
                      <span className="text-emerald-300 font-medium">
                        {selectedNpc.isFollowingPlayer ? 'Seguindo' : 'Livre'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Medieval Outfit Summary */}
            <div className="rounded-xl border border-stone-800 bg-[#1b1714] px-3.5 py-2.5">
              <span className="text-[11px] uppercase tracking-wider text-stone-400 font-bold block mb-1">
                Vestimentas Atuais
              </span>
              <p className="text-xs text-stone-200 leading-relaxed">
                {resolveOutfitSummary(selectedNpc)}
              </p>
            </div>

            {/* Combat Skill (Lv 1-50), Tools & Round Shield */}
            <div className="rounded-xl border border-stone-800 bg-[#181411] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Swords size={15} className="text-amber-400" />
                  <span className="text-[11px] uppercase tracking-wider text-stone-300 font-bold">
                    Combate & Equipamentos
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  {selectedNpc.isDead && (
                    <span className="px-2 py-0.5 rounded bg-rose-950/90 border border-rose-500/60 text-rose-300 font-bold">
                      Finalizado
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-rose-300 font-semibold">
                    <Heart size={12} />
                    {Math.round(selectedNpc.health)}/{selectedNpc.maxHealth} PV
                  </span>
                  <span className="text-stone-400 font-mono">
                    {selectedNpc.duelWins || 0}V / {selectedNpc.duelLosses || 0}D
                  </span>
                </div>
              </div>

              {/* Health & Sword XP Lv 1-50 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5 rounded-lg bg-stone-950/60 border border-stone-800/80 p-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-amber-200">
                      Espada Nível {selectedNpc.swordLevel || 1}/50
                    </span>
                    <span className="text-[10px] text-amber-400 font-semibold">
                      {skillProfile?.rankLabelPt}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        NPCManager.getInstance().setNPCSwordLevel(
                          selectedNpc.id,
                          (selectedNpc.swordLevel || 1) - 1
                        )
                      }
                      className="w-6 h-6 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="range"
                      min={1}
                      max={50}
                      value={selectedNpc.swordLevel || 1}
                      onChange={(e) =>
                        NPCManager.getInstance().setNPCSwordLevel(
                          selectedNpc.id,
                          Number(e.target.value)
                        )
                      }
                      className="flex-1 accent-amber-500 cursor-pointer"
                    />
                    <button
                      onClick={() =>
                        NPCManager.getInstance().setNPCSwordLevel(
                          selectedNpc.id,
                          (selectedNpc.swordLevel || 1) + 1
                        )
                      }
                      className="w-6 h-6 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[10px] text-stone-400">
                      <span>Experiência</span>
                      <span>
                        {selectedNpc.swordXp || 0}/{nextLevelXp} XP
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-stone-900 overflow-hidden">
                      <div
                        className="h-full bg-amber-500"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              4,
                              ((selectedNpc.swordXp || 0) / Math.max(1, nextLevelXp)) * 100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Shield Toggle + Duel Actions */}
                <div className="space-y-2 rounded-lg bg-stone-950/60 border border-stone-800/80 p-2.5">
                  <button
                    onClick={() => NPCManager.getInstance().toggleNPCShield(selectedNpc.id)}
                    className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                      hasShield
                        ? 'bg-sky-900/50 border-sky-400/70 text-sky-100'
                        : 'bg-stone-900 hover:bg-stone-800 border-stone-700 text-stone-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Shield size={14} />
                      <span>Escudo Redondo</span>
                    </span>
                    <span className="text-[10px] uppercase tracking-wide">
                      {hasShield ? 'Equipado' : 'Sem Escudo'}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        NPCManager.getInstance().startDuelWithPlayer(selectedNpc.id);
                        setActiveNpcModalId(null);
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Swords size={13} />
                      <span>Duelar Comigo</span>
                    </button>

                    {(selectedNpc.isDead ||
                      selectedNpc.state === 'fighting' ||
                      selectedNpc.combatHostile ||
                      selectedNpc.health < selectedNpc.maxHealth) && (
                      <button
                        onClick={() =>
                          NPCManager.getInstance().stopNPCCombat(selectedNpc.id, true)
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-800/80 hover:bg-emerald-700 border border-emerald-500/50 text-emerald-100 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title={
                          selectedNpc.isDead
                            ? 'Reviver NPC e limpar sangue'
                            : 'Encerrar combate e restaurar vida'
                        }
                      >
                        <RotateCcw size={12} />
                        <span>{selectedNpc.isDead ? 'Reviver' : 'Curar'}</span>
                      </button>
                    )}
                  </div>

                  {otherNpcs.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={effectiveOpponentId}
                        onChange={(e) => setDuelOpponentId(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-stone-900 border border-stone-700 text-[11px] text-stone-200"
                      >
                        {otherNpcs.map((other) => (
                          <option key={other.id} value={other.id}>
                            vs {other.name} (Nv.{other.swordLevel || 1})
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => {
                          if (effectiveOpponentId) {
                            NPCManager.getInstance().startDuelBetweenNPCs(
                              selectedNpc.id,
                              effectiveOpponentId
                            );
                            setActiveNpcModalId(null);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-600 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        Duelo NPC
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Equipped Tools & Wielding */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-stone-400">
                  <span className="font-semibold uppercase tracking-wider">
                    Ferramentas do NPC
                  </span>
                  <button
                    onClick={() => NPCManager.getInstance().wieldNPCSlot(selectedNpc.id, 'unarmed')}
                    className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                      selectedNpc.selectedBlock <= 0
                        ? 'bg-amber-600/30 border-amber-400 text-amber-100'
                        : 'bg-stone-900 border-stone-700 text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    Mãos Livres
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {(['sword', 'axe', 'pickaxe', 'shovel'] as ToolType[]).map((slot) => {
                    const equippedId = selectedNpc.equippedTools?.[slot] || 0;
                    const equippedDef = equippedId > 0 ? getToolDef(equippedId) : null;
                    const isWielded = equippedId > 0 && selectedNpc.selectedBlock === equippedId;
                    const slotTools = TOOLS_LIST.filter((t) => t.type === slot);

                    return (
                      <div
                        key={slot}
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs ${
                          isWielded
                            ? 'bg-amber-950/45 border-amber-500/70'
                            : 'bg-stone-950/60 border-stone-800'
                        }`}
                      >
                        <button
                          onClick={() => {
                            if (equippedId > 0) {
                              NPCManager.getInstance().wieldNPCSlot(
                                selectedNpc.id,
                                isWielded ? 'unarmed' : slot
                              );
                            } else if (slotTools[2]) {
                              NPCManager.getInstance().equipNPCTool(
                                selectedNpc.id,
                                slot,
                                slotTools[2].id,
                                true
                              );
                            }
                          }}
                          className="text-left min-w-[68px] font-bold text-stone-200 hover:text-amber-300 cursor-pointer"
                          title={
                            equippedId > 0
                              ? isWielded
                                ? 'Guardar ferramenta'
                                : 'Empunhar ferramenta'
                              : 'Equipar ferramenta'
                          }
                        >
                          {TOOL_SLOT_LABELS[slot]}
                          {isWielded && (
                            <span className="ml-1 text-[9px] text-amber-400">●</span>
                          )}
                        </button>

                        <select
                          value={equippedId}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (val <= 0) {
                              NPCManager.getInstance().unequipNPCTool(selectedNpc.id, slot);
                            } else {
                              NPCManager.getInstance().equipNPCTool(selectedNpc.id, slot, val, true);
                            }
                          }}
                          className="flex-1 min-w-0 px-1.5 py-1 rounded bg-stone-900 border border-stone-700 text-[11px] text-stone-200"
                        >
                          <option value={0}>Nenhuma</option>
                          {slotTools.map((tool) => (
                            <option key={tool.id} value={tool.id}>
                              {equippedDef?.id === tool.id ? `✓ ${tool.tierLabel}` : tool.tierLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Dialogue History */}
            <div className="rounded-xl border border-stone-800 bg-[#100e0c] p-3.5 space-y-2 max-h-32 overflow-y-auto">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                <MessageCircle size={13} />
                <span>Diálogo</span>
              </div>
              {(selectedNpc.dialogueHistory || []).map((line, i) => (
                <p
                  key={i}
                  className={`text-xs leading-relaxed ${
                    i === (selectedNpc.dialogueHistory?.length || 1) - 1
                      ? 'text-stone-100 font-medium'
                      : 'text-stone-500'
                  }`}
                >
                  "{line}"
                </p>
              ))}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                onClick={() => NPCManager.getInstance().interactWithNPC(selectedNpc.id, 'chat')}
                className="flex-1 min-w-[125px] px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageCircle size={14} />
                <span>Conversar</span>
              </button>

              <button
                onClick={() => NPCManager.getInstance().toggleFollowPlayer(selectedNpc.id)}
                className={`flex-1 min-w-[125px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  selectedNpc.isFollowingPlayer
                    ? 'bg-emerald-700/80 border-emerald-400 text-white'
                    : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-200'
                }`}
              >
                {selectedNpc.isFollowingPlayer ? <UserCheck size={14} /> : <Footprints size={14} />}
                <span>{selectedNpc.isFollowingPlayer ? 'Seguindo Você' : 'Seguir Jogador'}</span>
              </button>

              <button
                onClick={() => NPCManager.getInstance().rerollNPCAppearance(selectedNpc.id)}
                className="px-3 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-600 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title="Sortear novas roupas e traços físicos para este NPC"
              >
                <Dices size={14} />
                <span>Sortear Aparência</span>
              </button>

              <button
                onClick={() => {
                  const idToRemove = selectedNpc.id;
                  NPCManager.getInstance().despawnNPC(idToRemove);
                  const remaining = NPCManager.getInstance().getAllNPCs();
                  setActiveNpcModalId(remaining.length > 0 ? remaining[0].id : null);
                }}
                className="px-3 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title="Remover este NPC do mundo"
              >
                <Trash2 size={14} />
                <span>Dispensar</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
