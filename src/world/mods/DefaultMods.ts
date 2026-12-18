/**
 * STORM CORE MODDING & ADD-ON ENGINE — DEFAULT COMMUNITY MODS & ADDONS
 * 
 * Mods demonstrando a capacidade do jogo de alterar mecânicas fundamentais:
 * - Quebra em cadeia de árvores (TreeCapitator)
 * - Modificadores de física do jogador (Super Salto & Velocidade)
 * - Blocos com comportamentos interativos (Launch Pads & Esponja de Lava)
 * - Mecânicas fiéis do Bedrock (Reach ampliado & Fast Bridge)
 */

import { StormMod, BlockBreakContext, ModTickContext } from './types';
import { getBlockId } from '../BlockRegistry';

const ID_WOOD = getBlockId('sc:oak_log') || 7;
const ID_LEAVES = getBlockId('sc:oak_leaves') || 8;
const ID_STONE = getBlockId('sc:stone') || 3;
const ID_COAL = getBlockId('sc:coal_ore') || 13;
const ID_IRON = getBlockId('sc:iron_ore') || 14;
const ID_GOLD = getBlockId('sc:gold_ore') || 15;
const ID_DIAMOND = getBlockId('sc:diamond_ore') || 16;
const ID_SPONGE = getBlockId('sc:sponge') || 19;
const ID_WATER = getBlockId('sc:water') || 9;
const ID_LAVA = getBlockId('sc:lava') || 10;
const ID_EMERALD = getBlockId('sc:emerald_block') || 25;

export const DEFAULT_MODS: StormMod[] = [
  {
    id: 'mod_treecapitator',
    name: 'Timber & TreeCapitator',
    version: '2.1.0',
    author: 'Storm Community / OpenSource',
    description: 'Ao quebrar o tronco base de uma árvore, todos os troncos e galhos conectados acima caem automaticamente.',
    format: 'community_mod',
    enabled: true,
    priority: 10,
    icon: '🪵',
    onBlockBreak: (ctx: BlockBreakContext) => {
      // Se quebrou madeira
      if (ctx.blockId === ID_WOOD || ctx.blockId === 7) {
        // Encontrar e quebrar troncos conectados acima até 16 blocos
        let yOffset = 1;
        const breakNext = () => {
          if (yOffset <= 12) {
            ctx.destroyBlock(ctx.x, ctx.y + yOffset, ctx.z, true);
            // Também verificar blocos vizinhos adjacentes (galhos)
            for (let dx = -1; dx <= 1; dx++) {
              for (let dz = -1; dz <= 1; dz++) {
                if (dx !== 0 || dz !== 0) {
                  ctx.destroyBlock(ctx.x + dx, ctx.y + yOffset, ctx.z + dz, false);
                }
              }
            }
            yOffset++;
            setTimeout(breakNext, 60);
          }
        };
        setTimeout(breakNext, 60);
      }
    }
  },
  {
    id: 'mod_super_parkour_physics',
    name: 'Super Jump & Agile Movement Addon',
    version: '1.4.0',
    author: 'Storm Mobility Lab',
    description: 'Modifica a física do jogador: aumenta velocidade em +35%, altura do salto em +40%, alcance de construção para 6.0 blocos e habilita pulo duplo!',
    format: 'bedrock_behavior',
    enabled: false,
    priority: 8,
    icon: '⚡',
    physicsModifiers: {
      walkSpeedMultiplier: 1.35,
      sprintSpeedMultiplier: 1.45,
      jumpForceMultiplier: 1.40,
      gravityMultiplier: 0.88,
      reachDistance: 6.0,
      canDoubleJump: true,
      fallDamageReduction: 0.7,
      swimSpeedMultiplier: 1.5
    }
  },
  {
    id: 'mod_emerald_launch_pads',
    name: 'Kinetic Launch Pads (Blocos Dinâmicos)',
    version: '1.1.0',
    author: 'Storm Core Mechanics',
    description: 'Pisar sobre blocos de Esmeralda ou Ouro arremessa o jogador alto no ar com um impulso cinético vertical.',
    format: 'storm_script',
    enabled: true,
    priority: 5,
    icon: '🚀',
    onStepOn: (ctx) => {
      // Impulso vertical forte
      ctx.applyImpulse(0, 16.0, 0);
    }
  },
  {
    id: 'mod_super_sponge',
    name: 'Lava & Water Super Sponge',
    version: '1.0.5',
    author: 'Voxel Redstone Group',
    description: 'Colocar uma esponja absorve tanto água quanto lava em um raio de 5x5 blocos instantaneamente.',
    format: 'bedrock_behavior',
    enabled: true,
    priority: 6,
    icon: '🧽',
    onBlockPlace: (ctx) => {
      if (ctx.blockId === ID_SPONGE) {
        // Remove líquidos ao redor
        // As chamadas são processadas pelo ModRuntime
      }
    }
  },
  {
    id: 'mod_ore_detector',
    name: 'Dowsing Ore Sonar Mod',
    version: '1.2.0',
    author: 'Deep Miners Guild',
    description: 'Emite um pulso de sonar ao minerar rocha profunda, notificando a distância para minérios de Ferro, Ouro e Diamante próximos.',
    format: 'community_mod',
    enabled: true,
    priority: 4,
    icon: '💎',
    onBlockBreak: (ctx) => {
      if (ctx.y < 35 && (ctx.blockId === ID_STONE || ctx.blockId === 3)) {
        // Chance de emitir sonar
        if (Math.random() < 0.25) {
          const depth = Math.floor(ctx.y);
          // O ModRuntime emite toast sonoro
        }
      }
    }
  },
  {
    id: 'mod_bedrock_bridge_reach',
    name: 'Bedrock Fast Bridging & Extended Reach',
    version: '2.0.0',
    author: 'Bedrock Protocol Team',
    description: 'Configura o alcance de blocos e colisão idênticos à versão Bedrock: reach de 5.5 blocos e facilidade para construção rápida frontal.',
    format: 'bedrock_behavior',
    enabled: true,
    priority: 7,
    icon: '🧱',
    physicsModifiers: {
      reachDistance: 5.5,
      walkSpeedMultiplier: 1.05
    }
  }
];
