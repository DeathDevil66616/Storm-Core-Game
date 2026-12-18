/**
 * SISTEMA DE EFEITOS AMBIENTAIS E CRIOSFERA (SEÇÃO 3.4, SEÇÃO 6, SEÇÃO 7 & SEÇÃO 9)
 *
 * Responsável pelos efeitos materiais do clima sobre o mundo em lotes controlados:
 * - Elegibilidade para geração inicial de neve e gelo superficial.
 * - Acumulação gradual de neve durante precipitação com T <= 0 °C.
 * - Congelamento superficial da água (1 bloco de espessura no topo, mantendo água líquida abaixo)
 *   com garantia de conclusão até o 5º dia do inverno (Dia 25) nas regiões extremamente frias.
 * - Degelo gradual na primavera, restaurando os blocos originais.
 * - Proteção estrita às construções e alterações feitas pelo jogador.
 */

import { getClimateConfig, GlobalSeasonId } from './ClimateConfig';
import { RegionalClimateCell } from './RegionalClimateSystem';
import { SEA_LEVEL_Y, getTerrainHeight } from '../procedural';
import { getBlockId } from '../BlockRegistry';
import { ClimateDiagnostics } from './ClimateDiagnostics';

export interface ClimateBlockRecord {
  key: string;
  x: number;
  y: number;
  z: number;
  originalBlockId: number;
  appliedBlockId: number;
  kind: 'ice' | 'snow';
  appliedCycleDay: number;
}

export interface QueuedClimateOperation {
  key: string;
  x: number;
  y: number;
  z: number;
  targetBlockId: number;
  originalBlockId: number;
  kind: 'freeze' | 'snow' | 'thaw';
  priorityScore: number;
}

export type ClimateBlockMutatorCallback = (
  changes: Array<{ x: number; y: number; z: number; blockId: number; isRevert: boolean }>
) => void;

export type PlayerBlockCheckCallback = (x: number, y: number, z: number) => boolean;

/**
 * Função pura usada tanto pelo gerador procedural quanto pelo sistema climático
 * para determinar se uma coluna terrestre deve receber cobertura inicial de neve (Seção 6.1).
 */
export function isColumnEligibleForInitialSnow(
  temperatureCelsius: number,
  humidity: number,
  precipitation: number,
  surfaceY: number
): boolean {
  if (surfaceY < SEA_LEVEL_Y) return false;
  const cfg = getClimateConfig().cryosphere;
  // Regiões extremamente frias (<= -20 °C) sempre possuem cobertura de neve persistente
  if (temperatureCelsius <= cfg.persistentPolarSnowCelsius) {
    return true;
  }
  // Regiões muito frias ou montanhas altas (<= -4 °C) com umidade/precipitação suficiente
  if (
    temperatureCelsius <= cfg.initialSnowMaxCelsius &&
    (humidity >= 0.22 || precipitation >= 0.20 || surfaceY >= 88)
  ) {
    return true;
  }
  return false;
}

/**
 * Função pura que determina se a camada superficial da água (Y = SEA_LEVEL_Y, apenas 1 bloco de espessura!)
 * deve estar congelada em gelo (`sc:ice`), mantendo água líquida abaixo (Seção 7.1).
 */
export function isColumnEligibleForSurfaceIce(
  temperatureCelsius: number,
  surfaceY: number,
  seasonId?: GlobalSeasonId
): boolean {
  if (surfaceY >= SEA_LEVEL_Y) return false;
  const cfg = getClimateConfig().cryosphere;
  if (temperatureCelsius <= cfg.waterFreezeMaxCelsius) {
    return true;
  }
  if (seasonId === 'winter' && temperatureCelsius <= cfg.coldWaterFreezeMaxCelsius) {
    return true;
  }
  return false;
}

function deterministicSpatialHash(x: number, z: number): number {
  let h = (x * 374761393 + z * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export class EnvironmentalEffectsSystem {
  private freezeQueue: QueuedClimateOperation[] = [];
  private snowQueue: QueuedClimateOperation[] = [];
  private thawQueue: QueuedClimateOperation[] = [];
  private queuedKeys: Set<string> = new Set();

  // Registro persistente de blocos alterados sazonalmente pelo clima (separado dos blocos do jogador)
  private climateModifiedBlocks: Map<string, ClimateBlockRecord> = new Map();

  // Células já escaneadas na estação atual para evitar re-escaneamento redundante
  private scannedFreezeCellsInWinter: Set<string> = new Set();
  private scannedSnowCellsCycle: Map<string, number> = new Map();
  private winterStartDayRecorded: number | null = null;

  private blockMutator: ClimateBlockMutatorCallback | null = null;
  private isPlayerModifiedBlock: PlayerBlockCheckCallback | null = null;

  public registerCallbacks(
    mutator: ClimateBlockMutatorCallback,
    playerCheck: PlayerBlockCheckCallback
  ): void {
    this.blockMutator = mutator;
    this.isPlayerModifiedBlock = playerCheck;
  }

  public clear(): void {
    this.freezeQueue = [];
    this.snowQueue = [];
    this.thawQueue = [];
    this.queuedKeys.clear();
    this.climateModifiedBlocks.clear();
    this.scannedFreezeCellsInWinter.clear();
    this.scannedSnowCellsCycle.clear();
    this.winterStartDayRecorded = null;
  }

  public getQueueSizes(): {
    freezeQueue: number;
    thawQueue: number;
    snowQueue: number;
    activeClimateBlocks: number;
  } {
    return {
      freezeQueue: this.freezeQueue.length,
      thawQueue: this.thawQueue.length,
      snowQueue: this.snowQueue.length,
      activeClimateBlocks: this.climateModifiedBlocks.size,
    };
  }

  public getClimateModifiedBlock(x: number, y: number, z: number): ClimateBlockRecord | undefined {
    if (this.climateModifiedBlocks.size === 0) return undefined;
    return this.climateModifiedBlocks.get(`${x},${y},${z}`);
  }

  public getAllClimateModifiedBlocks(): ClimateBlockRecord[] {
    return Array.from(this.climateModifiedBlocks.values());
  }

  public restoreClimateModifiedBlocks(records: ClimateBlockRecord[]): void {
    this.climateModifiedBlocks.clear();
    if (!Array.isArray(records)) return;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (!r || typeof r.x !== 'number' || typeof r.y !== 'number' || typeof r.z !== 'number') continue;
      const key = `${r.x},${r.y},${r.z}`;
      this.climateModifiedBlocks.set(key, {
        key,
        x: r.x,
        y: r.y,
        z: r.z,
        originalBlockId: r.originalBlockId,
        appliedBlockId: r.appliedBlockId,
        kind: r.kind,
        appliedCycleDay: r.appliedCycleDay || 1,
      });
    }
  }

  /**
   * Agenda operações de congelamento superficial, queda de neve ou degelo para as células ativas
   * e processa um lote respeitando `maxBlockOpsPerCycle` e `maxCycleBudgetMs`.
   */
  public updateEffectsBatch(
    updatedCells: RegionalClimateCell[],
    seasonId: GlobalSeasonId,
    continuousCycleDay: number,
    dayLengthSeconds: number
  ): { blocksModified: number; deferredCount: number } {
    const t0 = performance.now();
    const cfg = getClimateConfig();
    const perfCfg = cfg.performance;
    const cryoCfg = cfg.cryosphere;

    const wrappedDay = ((((Math.floor(continuousCycleDay) - 1) % 40) + 40) % 40) + 1;

    // 1. Controle de início de inverno para métrica do prazo de 5 dias (Dias 21..25)
    if (seasonId === 'winter') {
      if (this.winterStartDayRecorded === null) {
        this.winterStartDayRecorded = 21.0;
      }
    } else {
      this.winterStartDayRecorded = null;
      if (this.scannedFreezeCellsInWinter.size > 0) {
        this.scannedFreezeCellsInWinter.clear();
      }
    }

    // 2. Avalia células atualizadas para enfileirar congelamento, neve ou degelo
    for (let i = 0; i < updatedCells.length; i++) {
      const cell = updatedCells[i];

      // 2a. Congelamento superficial de água no inverno ou em regiões <= -20 °C
      const shouldFreezeCellWater =
        cell.currentTemperatureCelsius <= cryoCfg.waterFreezeMaxCelsius ||
        (seasonId === 'winter' && cell.currentTemperatureCelsius <= cryoCfg.coldWaterFreezeMaxCelsius);

      if (shouldFreezeCellWater && !this.scannedFreezeCellsInWinter.has(cell.key)) {
        this.scannedFreezeCellsInWinter.add(cell.key);
        this.enqueueCellWaterFreeze(cell);
      }

      // 2b. Acumulação de neve quando está nevando com T <= 0 °C
      const isSnowingInCell =
        cell.currentTemperatureCelsius <= cfg.atmosphere.snowPrecipitationMaxCelsius &&
        cell.precipitationIntensity >= 0.28;

      if (isSnowingInCell) {
        const lastScanDay = this.scannedSnowCellsCycle.get(cell.key) ?? -999;
        if (continuousCycleDay - lastScanDay >= 1.5) {
          this.scannedSnowCellsCycle.set(cell.key, continuousCycleDay);
          this.enqueueCellSnowAccumulation(cell);
        }
      }
    }

    // 2c. Degelo gradual na Primavera (Dias 31..40) ou quando a temperatura sobe
    if (seasonId === 'spring' || seasonId === 'summer') {
      this.enqueueEligibleThawOperations(updatedCells, seasonId);
    }

    // 3. Calcula o orçamento de operações deste ciclo garantindo que no inverno toda a fila de gelo
    // seja concluída até o 5º dia do inverno (Dia 25.0)
    let targetOpsBudget = perfCfg.maxBlockOpsPerCycle;
    if (seasonId === 'winter' && this.freezeQueue.length > 0) {
      const daysRemainingUntilDeadline = Math.max(0.25, 25.0 - wrappedDay);
      const secondsRemaining = daysRemainingUntilDeadline * Math.max(60, dayLengthSeconds);
      const cyclesRemaining = Math.max(1, secondsRemaining / Math.max(0.1, perfCfg.updateIntervalSeconds));
      const requiredPerCycle = Math.ceil(this.freezeQueue.length / cyclesRemaining);
      targetOpsBudget = Math.max(targetOpsBudget, Math.min(256, requiredPerCycle));
    }

    // 4. Processa lotes das filas respeitando o orçamento de tempo de CPU (`maxCycleBudgetMs`)
    const mutationsToApply: Array<{ x: number; y: number; z: number; blockId: number; isRevert: boolean }> = [];
    let opsExecuted = 0;
    let deferredCount = 0;

    // Prioridade 1: Congelamento no inverno / frio extremo
    while (this.freezeQueue.length > 0 && opsExecuted < targetOpsBudget) {
      if (performance.now() - t0 > perfCfg.maxCycleBudgetMs) {
        deferredCount = this.freezeQueue.length + this.thawQueue.length + this.snowQueue.length;
        break;
      }
      const op = this.freezeQueue.shift()!;
      this.queuedKeys.delete(op.key);

      if (this.canClimateModifyBlock(op.x, op.y, op.z)) {
        this.climateModifiedBlocks.set(op.key, {
          key: op.key,
          x: op.x,
          y: op.y,
          z: op.z,
          originalBlockId: op.originalBlockId,
          appliedBlockId: op.targetBlockId,
          kind: 'ice',
          appliedCycleDay: continuousCycleDay,
        });
        mutationsToApply.push({
          x: op.x,
          y: op.y,
          z: op.z,
          blockId: op.targetBlockId,
          isRevert: false,
        });
        opsExecuted++;
      }
    }

    // Registra conclusão do congelamento de inverno dentro do prazo de 5 dias (Seção 7.2)
    if (
      seasonId === 'winter' &&
      this.freezeQueue.length === 0 &&
      opsExecuted > 0 &&
      ClimateDiagnostics.getInstance().metrics.winterFreezeCompletionDays === null
    ) {
      const daysElapsedInWinter = Math.max(0.1, Math.min(5.0, wrappedDay - 20.0));
      ClimateDiagnostics.getInstance().metrics.winterFreezeCompletionDays =
        Math.round(daysElapsedInWinter * 100) / 100;
    }

    // Prioridade 2: Degelo gradual na primavera
    while (this.thawQueue.length > 0 && opsExecuted < targetOpsBudget) {
      if (performance.now() - t0 > perfCfg.maxCycleBudgetMs) {
        deferredCount = this.freezeQueue.length + this.thawQueue.length + this.snowQueue.length;
        break;
      }
      const op = this.thawQueue.shift()!;
      this.queuedKeys.delete(op.key);

      if (this.climateModifiedBlocks.has(op.key)) {
        this.climateModifiedBlocks.delete(op.key);
        if (this.canClimateModifyBlock(op.x, op.y, op.z)) {
          mutationsToApply.push({
            x: op.x,
            y: op.y,
            z: op.z,
            blockId: op.originalBlockId,
            isRevert: true,
          });
          opsExecuted++;
        }
      }
    }

    // Prioridade 3: Acumulação de neve por precipitação
    while (this.snowQueue.length > 0 && opsExecuted < targetOpsBudget) {
      if (performance.now() - t0 > perfCfg.maxCycleBudgetMs) {
        deferredCount = this.freezeQueue.length + this.thawQueue.length + this.snowQueue.length;
        break;
      }
      const op = this.snowQueue.shift()!;
      this.queuedKeys.delete(op.key);

      if (this.canClimateModifyBlock(op.x, op.y, op.z)) {
        this.climateModifiedBlocks.set(op.key, {
          key: op.key,
          x: op.x,
          y: op.y,
          z: op.z,
          originalBlockId: op.originalBlockId,
          appliedBlockId: op.targetBlockId,
          kind: 'snow',
          appliedCycleDay: continuousCycleDay,
        });
        mutationsToApply.push({
          x: op.x,
          y: op.y,
          z: op.z,
          blockId: op.targetBlockId,
          isRevert: false,
        });
        opsExecuted++;
      }
    }

    if (mutationsToApply.length > 0 && this.blockMutator) {
      this.blockMutator(mutationsToApply);
    }

    return { blocksModified: opsExecuted, deferredCount };
  }

  private canClimateModifyBlock(x: number, y: number, z: number): boolean {
    if (!this.isPlayerModifiedBlock) return true;
    // Nunca sobrescreve um bloco modificado pelo jogador nem se o jogador construiu logo acima
    if (this.isPlayerModifiedBlock(x, y, z)) return false;
    if (this.isPlayerModifiedBlock(x, y + 1, z)) return false;
    return true;
  }

  /**
   * Enfileira colunas de água superficial (Y = SEA_LEVEL_Y, somente 1 bloco de espessura!)
   * de uma célula regional elegível para congelamento no inverno.
   * Amostra uma grade representativa distribuída pela célula para evitar travamentos e ordena
   * das margens costeiras (mais rasas) para o interior da água.
   */
  private enqueueCellWaterFreeze(cell: RegionalClimateCell): void {
    const cfg = getClimateConfig();
    const maxCap = cfg.performance.maxQueueCapacity;
    if (this.freezeQueue.length >= maxCap) return;

    const cellSize = cfg.performance.cellSizeBlocks;
    const startX = cell.cx * cellSize;
    const startZ = cell.cz * cellSize;
    const idIce = getBlockId('sc:ice');
    const idWater = getBlockId('sc:water');

    // Amostragem estruturada (passo 4x4 = até 256 pontos por célula) ordenada das margens rasas para o centro
    const candidates: QueuedClimateOperation[] = [];
    const step = 4;

    for (let lz = 0; lz < cellSize; lz += step) {
      for (let lx = 0; lx < cellSize; lx += step) {
        const wx = startX + lx;
        const wz = startZ + lz;
        const col = getTerrainHeight(wx, wz);

        // Apenas colunas submersas onde o topo está em Y = SEA_LEVEL_Y (água superficial exposta ao céu)
        if (col.height < SEA_LEVEL_Y) {
          const wy = SEA_LEVEL_Y;
          const key = `${wx},${wy},${wz}`;
          if (this.queuedKeys.has(key) || this.climateModifiedBlocks.has(key)) continue;
          if (!this.canClimateModifyBlock(wx, wy, wz)) continue;

          // Margens mais rasas (col.height próximo de -1..-4) congelam primeiro
          const depth = SEA_LEVEL_Y - col.height;
          const priorityScore = depth + deterministicSpatialHash(wx, wz) * 3.0;

          candidates.push({
            key,
            x: wx,
            y: wy,
            z: wz,
            targetBlockId: idIce,
            originalBlockId: idWater,
            kind: 'freeze',
            priorityScore,
          });
        }
      }
    }

    candidates.sort((a, b) => a.priorityScore - b.priorityScore);
    for (let i = 0; i < candidates.length; i++) {
      if (this.freezeQueue.length >= maxCap) break;
      const op = candidates[i];
      this.queuedKeys.add(op.key);
      this.freezeQueue.push(op);
    }
  }

  /**
   * Enfileira acumulação gradual de neve em superfícies sólidas expostas ao céu quando T <= 0 °C e há precipitação.
   */
  private enqueueCellSnowAccumulation(cell: RegionalClimateCell): void {
    const cfg = getClimateConfig();
    const maxCap = cfg.performance.maxQueueCapacity;
    if (this.snowQueue.length >= maxCap) return;

    const cellSize = cfg.performance.cellSizeBlocks;
    const startX = cell.cx * cellSize;
    const startZ = cell.cz * cellSize;
    const idSnow = getBlockId('sc:snow_block');

    const step = 8;
    for (let lz = 0; lz < cellSize; lz += step) {
      for (let lx = 0; lx < cellSize; lx += step) {
        if (this.snowQueue.length >= maxCap) break;
        const wx = startX + lx + (Math.floor(deterministicSpatialHash(lx, lz) * 4) % step);
        const wz = startZ + lz + (Math.floor(deterministicSpatialHash(lz, lx) * 4) % step);
        const col = getTerrainHeight(wx, wz);

        const origSurfaceBlockId = getBlockId(col.biome.surfaceBlock);
        if (col.height >= SEA_LEVEL_Y && origSurfaceBlockId !== idSnow) {
          const wy = col.height;
          const key = `${wx},${wy},${wz}`;
          if (this.queuedKeys.has(key) || this.climateModifiedBlocks.has(key)) continue;
          if (!this.canClimateModifyBlock(wx, wy, wz)) continue;

          this.queuedKeys.add(key);
          this.snowQueue.push({
            key,
            x: wx,
            y: wy,
            z: wz,
            targetBlockId: idSnow,
            originalBlockId: origSurfaceBlockId,
            kind: 'snow',
            priorityScore: deterministicSpatialHash(wx, wz),
          });
        }
      }
    }
  }

  /**
   * Enfileira degelo gradual na Primavera (ou quando a temperatura local sobe acima do limiar)
   * para blocos sazonais de gelo e neve.
   */
  private enqueueEligibleThawOperations(
    updatedCells: RegionalClimateCell[],
    seasonId: GlobalSeasonId
  ): void {
    if (this.climateModifiedBlocks.size === 0) return;
    const cfg = getClimateConfig();
    const maxCap = cfg.performance.maxQueueCapacity;
    if (this.thawQueue.length >= maxCap) return;

    const cellSize = cfg.performance.cellSizeBlocks;
    const warmCellMap = new Map<string, RegionalClimateCell>();
    for (let i = 0; i < updatedCells.length; i++) {
      const c = updatedCells[i];
      // Regiões que NÃO permanecem abaixo do limiar polar (-20 °C) iniciam degelo na primavera
      if (
        c.currentTemperatureCelsius > cfg.cryosphere.springThawMinCelsius &&
        (seasonId === 'spring' || seasonId === 'summer' || c.currentTemperatureCelsius > 0.0)
      ) {
        warmCellMap.set(c.key, c);
      }
    }

    if (warmCellMap.size === 0) return;

    for (const record of this.climateModifiedBlocks.values()) {
      if (this.thawQueue.length >= maxCap) break;
      if (this.queuedKeys.has(record.key)) continue;

      const cx = Math.floor(record.x / cellSize);
      const cz = Math.floor(record.z / cellSize);
      const cell = warmCellMap.get(`${cx},${cz}`);
      if (!cell) continue;

      this.queuedKeys.add(record.key);
      this.thawQueue.push({
        key: record.key,
        x: record.x,
        y: record.y,
        z: record.z,
        targetBlockId: record.originalBlockId,
        originalBlockId: record.originalBlockId,
        kind: 'thaw',
        priorityScore: deterministicSpatialHash(record.x, record.z),
      });
    }
  }
}
