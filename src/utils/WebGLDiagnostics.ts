/**
 * REAL HARDWARE & WEBGL2 PERFORMANCE DIAGNOSTICS
 *
 * Implements:
 * 1. Non-blocking EXT_disjoint_timer_query_webgl2 multi-pass GPU timing
 *    with strict GPU_DISJOINT_EXT checking and explicit GPU_TIMING_UNAVAILABLE fallback.
 * 2. Non-invasive ShadowPassObserver hooking renderer.shadowMap.render to measure
 *    actual shadow pass CPU duration, GPU duration, draw calls, triangles,
 *    update frequency, map resolution, and terrain vs entity shadow casters.
 * 3. MemoryAccountant distinguishing MEASURED, ESTIMATED, and UNAVAILABLE
 *    memory sources (performance.memory, engine typed-array buffers, Three.js
 *    geometry/texture/render-target registries).
 *
 * Strictly measurement-only: never alters rendering quality, culling, or gameplay.
 */

export const GPU_TIMING_UNAVAILABLE = 'GPU_TIMING_UNAVAILABLE' as const;

export type ReliabilityTag = 'MEASURED' | 'ESTIMATED' | 'UNAVAILABLE';

export type GpuPassId = 'main' | 'shadow' | 'portal' | 'volumetric' | 'otherRT';

export interface PercentileStats {
  p50: number;
  p95: number;
  p99: number;
  max: number;
  avg: number;
  min: number;
  samples: number;
  last: number;
}

export interface GpuPassReport {
  passId: GpuPassId;
  status: 'MEASURED' | typeof GPU_TIMING_UNAVAILABLE;
  reliability: ReliabilityTag;
  stats: PercentileStats;
  sampleCount: number;
  disjointDrops: number;
}

export interface GpuTimingSnapshot {
  available: boolean;
  status: 'MEASURED' | typeof GPU_TIMING_UNAVAILABLE;
  extensionName: 'EXT_disjoint_timer_query_webgl2' | null;
  pendingQueries: number;
  completedQueries: number;
  cancelledOrDisjointQueries: number;
  frameGpuStats: PercentileStats;
  passes: Record<GpuPassId, GpuPassReport>;
}

export interface WebGLTimerExtLike {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export interface WebGL2QueryContextLike {
  QUERY_RESULT_AVAILABLE: number;
  QUERY_RESULT: number;
  getExtension(name: string): WebGLTimerExtLike | null;
  getParameter(pname: number): any;
  createQuery(): any;
  deleteQuery(query: any): void;
  beginQuery(target: number, query: any): void;
  endQuery(target: number): void;
  getQueryParameter(query: any, pname: number): any;
}

export function roundMetric(value: number, decimals: number = 3): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export class NumericRingBuffer {
  private data: Float64Array;
  private startIdx = 0;
  private writeIdx = 0;
  private count = 0;
  public readonly capacity: number;

  constructor(capacity: number) {
    this.capacity = Math.max(1, capacity | 0);
    this.data = new Float64Array(this.capacity);
  }

  public get length(): number {
    return this.count;
  }

  public push(value: number): void {
    this.data[this.writeIdx] = value;
    this.writeIdx = (this.writeIdx + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    } else {
      this.startIdx = this.writeIdx;
    }
  }

  public first(): number {
    return this.count > 0 ? this.data[this.startIdx] : 0;
  }

  public last(): number {
    if (this.count === 0) return 0;
    const lastIdx = (this.startIdx + this.count - 1) % this.capacity;
    return this.data[lastIdx];
  }

  public shift(): number | undefined {
    if (this.count === 0) return undefined;
    const val = this.data[this.startIdx];
    this.startIdx = (this.startIdx + 1) % this.capacity;
    this.count--;
    return val;
  }

  public trimWhileFirstLessThan(threshold: number, keepAtLeast: number = 0): void {
    while (this.count > keepAtLeast && this.data[this.startIdx] < threshold) {
      this.startIdx = (this.startIdx + 1) % this.capacity;
      this.count--;
    }
  }

  public copyInto(dest: Float64Array): number {
    const n = this.count;
    if (n === 0) return 0;
    const firstChunk = Math.min(n, this.capacity - this.startIdx);
    dest.set(this.data.subarray(this.startIdx, this.startIdx + firstChunk), 0);
    if (firstChunk < n) {
      dest.set(this.data.subarray(0, n - firstChunk), firstChunk);
    }
    return n;
  }

  public clear(): void {
    this.startIdx = 0;
    this.writeIdx = 0;
    this.count = 0;
  }
}

let _percentileSortScratch = new Float64Array(256);

export function computePercentilesFromRing(ring: NumericRingBuffer): PercentileStats {
  const n = ring.length;
  if (n === 0) {
    return { p50: 0, p95: 0, p99: 0, max: 0, avg: 0, min: 0, samples: 0, last: 0 };
  }
  if (_percentileSortScratch.length < n) {
    _percentileSortScratch = new Float64Array(n);
  }
  const lastVal = ring.last();
  ring.copyInto(_percentileSortScratch);
  const view = _percentileSortScratch.subarray(0, n);
  view.sort();
  const idx = (q: number) => Math.min(n - 1, Math.max(0, Math.ceil(q * n) - 1));
  let sum = 0;
  for (let i = 0; i < n; i++) sum += view[i];
  return {
    p50: roundMetric(view[idx(0.5)]),
    p95: roundMetric(view[idx(0.95)]),
    p99: roundMetric(view[idx(0.99)]),
    max: roundMetric(view[n - 1]),
    min: roundMetric(view[0]),
    avg: roundMetric(sum / n),
    samples: n,
    last: roundMetric(lastVal),
  };
}

export function computePercentiles(values: readonly number[]): PercentileStats {
  const n = values.length;
  if (n === 0) {
    return { p50: 0, p95: 0, p99: 0, max: 0, avg: 0, min: 0, samples: 0, last: 0 };
  }
  if (_percentileSortScratch.length < n) {
    _percentileSortScratch = new Float64Array(n);
  }
  for (let i = 0; i < n; i++) _percentileSortScratch[i] = values[i];
  const view = _percentileSortScratch.subarray(0, n);
  view.sort();
  const idx = (q: number) => Math.min(n - 1, Math.max(0, Math.ceil(q * n) - 1));
  let sum = 0;
  for (let i = 0; i < n; i++) sum += view[i];
  return {
    p50: roundMetric(view[idx(0.5)]),
    p95: roundMetric(view[idx(0.95)]),
    p99: roundMetric(view[idx(0.99)]),
    max: roundMetric(view[n - 1]),
    min: roundMetric(view[0]),
    avg: roundMetric(sum / n),
    samples: n,
    last: roundMetric(values[n - 1]),
  };
}

interface PendingGpuQuery {
  query: any;
  passId: GpuPassId;
  frameSeq: number;
  closed: boolean;
}

export class WebGLGpuTimerManager {
  private gl: WebGL2QueryContextLike | null = null;
  private ext: WebGLTimerExtLike | null = null;
  private available: boolean = false;
  private pending: PendingGpuQuery[] = [];
  private activeSegment: PendingGpuQuery | null = null;
  private suspendedPassStack: GpuPassId[] = [];
  private currentFrameSeq: number = 0;
  private readonly maxSamples = 120;
  private readonly maxPendingQueries = 64;
  private passSamples: Record<GpuPassId, NumericRingBuffer> = {
    main: new NumericRingBuffer(120),
    shadow: new NumericRingBuffer(120),
    portal: new NumericRingBuffer(120),
    volumetric: new NumericRingBuffer(120),
    otherRT: new NumericRingBuffer(120),
  };
  private passDisjointDrops: Record<GpuPassId, number> = {
    main: 0,
    shadow: 0,
    portal: 0,
    volumetric: 0,
    otherRT: 0,
  };
  private frameTotals = new NumericRingBuffer(120);
  private frameAccum: Map<number, { totalNs: number; seenAtFrame: number }> = new Map();
  private completedQueries = 0;
  private cancelledOrDisjointQueries = 0;

  public attachContext(glOrRenderer: any): boolean {
    const rawGl: WebGL2QueryContextLike | null =
      glOrRenderer && typeof glOrRenderer.getContext === 'function'
        ? glOrRenderer.getContext()
        : glOrRenderer;

    if (rawGl === this.gl && this.gl !== null) {
      return this.available;
    }

    if (this.gl && this.gl !== rawGl) {
      this.dispose();
    }

    if (
      !rawGl ||
      typeof rawGl.getExtension !== 'function' ||
      typeof rawGl.createQuery !== 'function' ||
      typeof rawGl.beginQuery !== 'function' ||
      typeof rawGl.endQuery !== 'function' ||
      typeof rawGl.getQueryParameter !== 'function' ||
      typeof rawGl.deleteQuery !== 'function' ||
      typeof rawGl.QUERY_RESULT_AVAILABLE !== 'number' ||
      typeof rawGl.QUERY_RESULT !== 'number'
    ) {
      this.gl = rawGl ?? null;
      this.ext = null;
      this.available = false;
      return false;
    }

    const ext = rawGl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.gl = rawGl;
    if (
      !ext ||
      typeof ext.TIME_ELAPSED_EXT !== 'number' ||
      typeof ext.GPU_DISJOINT_EXT !== 'number'
    ) {
      this.ext = null;
      this.available = false;
      return false;
    }

    this.ext = ext;
    this.available = true;
    // Clear any initial disjoint flag left over from context startup
    try {
      rawGl.getParameter(ext.GPU_DISJOINT_EXT);
    } catch {
      this.available = false;
    }
    return this.available;
  }

  public isAvailable(): boolean {
    return this.available;
  }

  public setFrameSeq(frameSeq: number): void {
    this.currentFrameSeq = frameSeq;
  }

  public poll(): void {
    if (!this.available || !this.gl || !this.ext) return;

    const gl = this.gl;
    const ext = this.ext;

    let disjoint = false;
    try {
      disjoint = Boolean(gl.getParameter(ext.GPU_DISJOINT_EXT));
    } catch {
      disjoint = true;
    }

    if (disjoint) {
      for (let i = 0; i < this.pending.length; i++) {
        const item = this.pending[i];
        try {
          gl.deleteQuery(item.query);
        } catch {
          // ignore
        }
        this.passDisjointDrops[item.passId]++;
        this.cancelledOrDisjointQueries++;
      }
      this.pending.length = 0;
      this.frameAccum.clear();
      return;
    }

    // Read closed queries non-blockingly in FIFO order
    const stillPending: PendingGpuQuery[] = [];
    const finishedThisPoll = new Map<number, Map<GpuPassId, number>>();

    for (let i = 0; i < this.pending.length; i++) {
      const item = this.pending[i];
      if (!item.closed) {
        stillPending.push(item);
        continue;
      }

      let ready = false;
      try {
        ready = Boolean(gl.getQueryParameter(item.query, gl.QUERY_RESULT_AVAILABLE));
      } catch {
        ready = false;
      }

      if (!ready) {
        stillPending.push(item);
        continue;
      }

      let ns = 0;
      try {
        ns = Number(gl.getQueryParameter(item.query, gl.QUERY_RESULT)) || 0;
        gl.deleteQuery(item.query);
      } catch {
        try {
          gl.deleteQuery(item.query);
        } catch {
          // ignore
        }
        this.cancelledOrDisjointQueries++;
        continue;
      }

      this.completedQueries++;
      let byPass = finishedThisPoll.get(item.frameSeq);
      if (!byPass) {
        byPass = new Map();
        finishedThisPoll.set(item.frameSeq, byPass);
      }
      byPass.set(item.passId, (byPass.get(item.passId) ?? 0) + ns);
    }

    this.pending = stillPending;

    // Commit completed pass & frame totals
    for (const [frameSeq, byPass] of finishedThisPoll.entries()) {
      let frameNs = 0;
      for (const [passId, ns] of byPass.entries()) {
        const ms = ns / 1_000_000;
        this.passSamples[passId].push(ms);
        frameNs += ns;
      }
      if (frameNs > 0) {
        const existing = this.frameAccum.get(frameSeq);
        const totalNs = (existing?.totalNs ?? 0) + frameNs;
        this.frameAccum.set(frameSeq, { totalNs, seenAtFrame: this.currentFrameSeq });
      }
    }

    // Finalize frame entries once no pending query belongs to that frameSeq
    for (const [frameSeq, entry] of this.frameAccum) {
      let hasMoreForFrame = false;
      for (let i = 0; i < this.pending.length; i++) {
        if (this.pending[i].frameSeq === frameSeq) {
          hasMoreForFrame = true;
          break;
        }
      }
      if (!hasMoreForFrame) {
        this.frameAccum.delete(frameSeq);
        this.frameTotals.push(entry.totalNs / 1_000_000);
      }
    }
  }

  public beginPass(passId: GpuPassId): boolean {
    if (!this.available || !this.gl || !this.ext) return false;

    // WebGL2 TIME_ELAPSED_EXT cannot nest queries simultaneously:
    // if an outer pass (e.g. 'main') is active when 'shadow' begins, close the
    // outer segment cleanly and resume it when 'shadow' finishes.
    if (this.activeSegment) {
      this.endCurrentSegmentInternal();
      this.suspendedPassStack.push(this.activeSegment.passId);
      this.activeSegment = null;
    }

    return this.startSegmentInternal(passId);
  }

  public endPass(passId: GpuPassId): void {
    if (!this.available || !this.gl || !this.ext) return;

    if (this.activeSegment && this.activeSegment.passId === passId) {
      this.endCurrentSegmentInternal();
      this.activeSegment = null;
    }

    if (this.suspendedPassStack.length > 0) {
      const resumePass = this.suspendedPassStack.pop()!;
      this.startSegmentInternal(resumePass);
    }
  }

  private startSegmentInternal(passId: GpuPassId): boolean {
    if (!this.gl || !this.ext) return false;

    // Bound pending queries to prevent unbounded growth if GPU stalls
    while (this.pending.length >= this.maxPendingQueries) {
      const dropped = this.pending.shift();
      if (dropped) {
        try {
          this.gl.deleteQuery(dropped.query);
        } catch {
          // ignore
        }
        this.cancelledOrDisjointQueries++;
      }
    }

    try {
      const query = this.gl.createQuery();
      if (!query) return false;
      this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, query);
      const entry: PendingGpuQuery = {
        query,
        passId,
        frameSeq: this.currentFrameSeq,
        closed: false,
      };
      this.pending.push(entry);
      this.activeSegment = entry;
      return true;
    } catch {
      return false;
    }
  }

  private endCurrentSegmentInternal(): void {
    if (!this.gl || !this.ext || !this.activeSegment) return;
    try {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.activeSegment.closed = true;
    } catch {
      this.activeSegment.closed = true;
    }
  }

  public cancelAllPending(): number {
    let count = 0;
    if (this.activeSegment && this.gl && this.ext) {
      this.endCurrentSegmentInternal();
      this.activeSegment = null;
    }
    this.suspendedPassStack.length = 0;
    if (this.gl) {
      for (let i = 0; i < this.pending.length; i++) {
        try {
          this.gl.deleteQuery(this.pending[i].query);
        } catch {
          // ignore
        }
        count++;
      }
    } else {
      count = this.pending.length;
    }
    this.pending.length = 0;
    this.frameAccum.clear();
    this.cancelledOrDisjointQueries += count;
    return count;
  }

  public getSnapshot(): GpuTimingSnapshot {
    const passIds: GpuPassId[] = ['main', 'shadow', 'portal', 'volumetric', 'otherRT'];
    const passes = {} as Record<GpuPassId, GpuPassReport>;
    for (const id of passIds) {
      const ring = this.passSamples[id];
      const hasMeasuredSamples = this.available && ring.length > 0;
      passes[id] = {
        passId: id,
        status: hasMeasuredSamples ? 'MEASURED' : GPU_TIMING_UNAVAILABLE,
        reliability: hasMeasuredSamples ? 'MEASURED' : 'UNAVAILABLE',
        stats: computePercentilesFromRing(ring),
        sampleCount: ring.length,
        disjointDrops: this.passDisjointDrops[id],
      };
    }

    const overallAvailable = this.available && this.frameTotals.length > 0;
    return {
      available: this.available,
      status: overallAvailable ? 'MEASURED' : GPU_TIMING_UNAVAILABLE,
      extensionName: this.available ? 'EXT_disjoint_timer_query_webgl2' : null,
      pendingQueries: this.pending.length,
      completedQueries: this.completedQueries,
      cancelledOrDisjointQueries: this.cancelledOrDisjointQueries,
      frameGpuStats: computePercentilesFromRing(this.frameTotals),
      passes,
    };
  }

  public reset(): void {
    this.cancelAllPending();
    this.passSamples.main.clear();
    this.passSamples.shadow.clear();
    this.passSamples.portal.clear();
    this.passSamples.volumetric.clear();
    this.passSamples.otherRT.clear();
    this.passDisjointDrops = {
      main: 0,
      shadow: 0,
      portal: 0,
      volumetric: 0,
      otherRT: 0,
    };
    this.frameTotals.clear();
    this.completedQueries = 0;
    this.cancelledOrDisjointQueries = 0;
  }

  public dispose(): void {
    this.cancelAllPending();
    this.gl = null;
    this.ext = null;
    this.available = false;
  }
}

// ============================================================================
// SHADOW PASS OBSERVER (MEASUREMENT-ONLY HOOK ON THREE.WebGLShadowMap)
// ============================================================================

export interface ShadowProfileSnapshot {
  enabled: boolean;
  resolutionWidth: number;
  resolutionHeight: number;
  resolutionLabel: string;
  shadowCastersTotal: number;
  terrainCasters: number;
  entityCasters: number;
  environmentCasters: number;
  shadowDrawCalls: number;
  shadowTriangles: number;
  updateMs: PercentileStats;
  gpuUpdateMs: PercentileStats;
  gpuStatus: 'MEASURED' | typeof GPU_TIMING_UNAVAILABLE;
  updateFrequencyHz: number;
  updatesCount: number;
  configuredIntervalFrames: number;
  framesSinceLastUpdate: number;
  terrainVsEntityBreakdownReliability: ReliabilityTag;
  estimatedTerrainCasterSharePct: number;
  estimatedEntityCasterSharePct: number;
}

export class ShadowPassObserver {
  private hookedRenderers = new WeakSet<object>();
  private enabled = false;
  private resolutionWidth = 0;
  private resolutionHeight = 0;
  private terrainCasters = 0;
  private entityCasters = 0;
  private environmentCasters = 0;
  private shadowDrawCalls = 0;
  private shadowTriangles = 0;
  private updateSamples = new NumericRingBuffer(120);
  private updateTimestamps = new NumericRingBuffer(60);
  private updatesCount = 0;
  private configuredIntervalFrames = 1;
  private lastUpdateFrameSeq = -1;
  private currentFrameSeq = 0;
  private gpuTimer: WebGLGpuTimerManager | null = null;
  private lastShadowRenderFrameSeq = -1;
  private lastShadowCallsInFrame = 0;
  private lastShadowTrianglesInFrame = 0;

  public bindGpuTimer(gpuTimer: WebGLGpuTimerManager): void {
    this.gpuTimer = gpuTimer;
  }

  public setFrameSeq(frameSeq: number): void {
    this.currentFrameSeq = frameSeq;
  }

  public setConfiguredState(
    enabled: boolean,
    mapWidth: number,
    mapHeight: number,
    intervalFrames: number
  ): void {
    this.enabled = enabled;
    this.resolutionWidth = enabled ? mapWidth : 0;
    this.resolutionHeight = enabled ? mapHeight : 0;
    this.configuredIntervalFrames = Math.max(1, intervalFrames);
  }

  public updateCasterBreakdown(
    terrainCasters: number,
    environmentCasters: number,
    entityCasters: number
  ): void {
    this.terrainCasters = terrainCasters;
    this.environmentCasters = environmentCasters;
    this.entityCasters = entityCasters;
  }

  public attachRenderer(renderer: any): void {
    if (!renderer || !renderer.shadowMap || typeof renderer.shadowMap.render !== 'function') {
      return;
    }
    if (this.hookedRenderers.has(renderer.shadowMap)) return;
    this.hookedRenderers.add(renderer.shadowMap);

    const shadowMap = renderer.shadowMap;
    const origRender = shadowMap.render.bind(shadowMap);
    const observer = this;

    shadowMap.render = function observedShadowRender(lights: any[], scene: any, camera: any) {
      // Check whether any active shadow-casting light actually requires an update
      const willRender = Boolean(shadowMap.enabled) && Boolean(lights && lights.length > 0);
      if (!willRender) {
        return origRender(lights, scene, camera);
      }

      let activeMapW = observer.resolutionWidth;
      let activeMapH = observer.resolutionHeight;
      let anyNeedsUpdate = Boolean(shadowMap.autoUpdate || shadowMap.needsUpdate);
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (l && l.castShadow && l.shadow) {
          if (l.shadow.autoUpdate || l.shadow.needsUpdate) {
            anyNeedsUpdate = true;
          }
          if (l.shadow.mapSize) {
            activeMapW = l.shadow.mapSize.width || activeMapW;
            activeMapH = l.shadow.mapSize.height || activeMapH;
          }
        }
      }

      if (!anyNeedsUpdate) {
        return origRender(lights, scene, camera);
      }

      const callsBefore = renderer.info?.render?.calls ?? 0;
      const trisBefore = renderer.info?.render?.triangles ?? 0;
      const t0 = performance.now();
      observer.gpuTimer?.beginPass('shadow');

      const result = origRender(lights, scene, camera);

      observer.gpuTimer?.endPass('shadow');
      const elapsed = performance.now() - t0;
      const callsAfter = renderer.info?.render?.calls ?? callsBefore;
      const trisAfter = renderer.info?.render?.triangles ?? trisBefore;

      observer.enabled = true;
      observer.resolutionWidth = activeMapW;
      observer.resolutionHeight = activeMapH;
      observer.shadowDrawCalls = Math.max(0, callsAfter - callsBefore);
      observer.shadowTriangles = Math.max(0, trisAfter - trisBefore);
      observer.lastShadowRenderFrameSeq = observer.currentFrameSeq;
      observer.lastShadowCallsInFrame = observer.shadowDrawCalls;
      observer.lastShadowTrianglesInFrame = observer.shadowTriangles;
      observer.lastUpdateFrameSeq = observer.currentFrameSeq;
      observer.updatesCount++;

      observer.updateSamples.push(elapsed);

      const now = performance.now();
      observer.updateTimestamps.push(now);
      observer.updateTimestamps.trimWhileFirstLessThan(now - 3000, 1);

      return result;
    };
  }

  public getShadowCallsInCurrentFrame(): { calls: number; triangles: number } {
    if (this.lastShadowRenderFrameSeq === this.currentFrameSeq) {
      return { calls: this.lastShadowCallsInFrame, triangles: this.lastShadowTrianglesInFrame };
    }
    return { calls: 0, triangles: 0 };
  }

  public getSnapshot(gpuSnapshot: GpuTimingSnapshot): ShadowProfileSnapshot {
    let freqHz = 0;
    const ts = this.updateTimestamps;
    if (ts.length >= 2) {
      const spanSec = (ts.last() - ts.first()) / 1000;
      if (spanSec > 0.05) {
        freqHz = roundMetric((ts.length - 1) / spanSec, 2);
      }
    }

    const totalCasters = this.terrainCasters + this.environmentCasters + this.entityCasters;
    const terrainShare = totalCasters > 0 ? roundMetric((this.terrainCasters / totalCasters) * 100, 1) : 0;
    const entityShare = totalCasters > 0 ? roundMetric((this.entityCasters / totalCasters) * 100, 1) : 0;

    const framesSinceLast =
      this.lastUpdateFrameSeq >= 0 ? Math.max(0, this.currentFrameSeq - this.lastUpdateFrameSeq) : 0;

    return {
      enabled: this.enabled,
      resolutionWidth: this.resolutionWidth,
      resolutionHeight: this.resolutionHeight,
      resolutionLabel:
        this.enabled && this.resolutionWidth > 0
          ? `${this.resolutionWidth}x${this.resolutionHeight}`
          : 'OFF',
      shadowCastersTotal: totalCasters,
      terrainCasters: this.terrainCasters,
      entityCasters: this.entityCasters,
      environmentCasters: this.environmentCasters,
      shadowDrawCalls: this.shadowDrawCalls,
      shadowTriangles: this.shadowTriangles,
      updateMs: computePercentilesFromRing(this.updateSamples),
      gpuUpdateMs: gpuSnapshot.passes.shadow.stats,
      gpuStatus: gpuSnapshot.passes.shadow.status,
      updateFrequencyHz: freqHz,
      updatesCount: this.updatesCount,
      configuredIntervalFrames: this.configuredIntervalFrames,
      framesSinceLastUpdate: framesSinceLast,
      terrainVsEntityBreakdownReliability: totalCasters > 0 ? 'ESTIMATED' : 'UNAVAILABLE',
      estimatedTerrainCasterSharePct: terrainShare,
      estimatedEntityCasterSharePct: entityShare,
    };
  }

  public reset(): void {
    this.terrainCasters = 0;
    this.entityCasters = 0;
    this.environmentCasters = 0;
    this.shadowDrawCalls = 0;
    this.shadowTriangles = 0;
    this.updateSamples.clear();
    this.updateTimestamps.clear();
    this.updatesCount = 0;
    this.lastUpdateFrameSeq = -1;
    this.lastShadowRenderFrameSeq = -1;
    this.lastShadowCallsInFrame = 0;
    this.lastShadowTrianglesInFrame = 0;
  }
}

// ============================================================================
// MEMORY & RESOURCE ACCOUNTING (MEASURED vs ESTIMATED vs UNAVAILABLE)
// ============================================================================

export type BufferCategory =
  | 'chunkGeometry'
  | 'fluidPools'
  | 'portalRenderTarget'
  | 'volumetricRenderTarget'
  | 'environmentBuffers'
  | 'particleBuffers'
  | 'shadowRenderTarget'
  | 'textures'
  | 'other';

export interface BufferAllocationEntry {
  key: string;
  category: BufferCategory;
  bytes: number;
  reliability: ReliabilityTag;
}

export interface ResourceLifecycleCounters {
  created: number;
  disposed: number;
  active: number;
}

export interface MemorySnapshot {
  jsHeapReliability: ReliabilityTag;
  jsHeapAvailable: boolean;
  jsHeapUsedMb: number | null;
  jsHeapTotalMb: number | null;
  jsHeapLimitMb: number | null;

  measuredEngineBuffersMb: number;
  measuredEngineBuffersBytes: number;
  measuredCategoryBytes: Record<BufferCategory, number>;

  estimatedGpuMemoryMb: number;
  estimatedGpuMemoryBytes: number;
  estimatedGpuReliability: ReliabilityTag;

  rendererGeometries: number;
  rendererTextures: number;
  rendererPrograms: number;

  // Backwards-compatible summary fields (all strictly truthful)
  estimatedChunkBuffersMb: number;
  estimatedTexturesMb: number;
  estimatedKbPerChunk: number;
  estimatedKbPerEntity: number;
  activeGraphicsResources: number;
  disposedGraphicsResources: number;
  resourcesByType: {
    geometries: ResourceLifecycleCounters;
    textures: ResourceLifecycleCounters;
    renderTargets: ResourceLifecycleCounters;
    bufferPools: ResourceLifecycleCounters;
    materials: ResourceLifecycleCounters;
    workers: ResourceLifecycleCounters;
  };
  sessionDurationMin: number;
  memoryGrowthMbPerMin: number;
}

export type TrackedResourceType =
  | 'geometries'
  | 'textures'
  | 'renderTargets'
  | 'bufferPools'
  | 'materials'
  | 'workers';

export interface MemoryLeakDiagnostics {
  status: 'CLEAN' | 'WARNING' | 'LEAK_SUSPECTED';
  undisposedByType: Record<TrackedResourceType, ResourceLifecycleCounters>;
  rendererMismatch: {
    rendererGeometries: number;
    trackedActiveGeometries: number;
    rendererTextures: number;
    trackedActiveTextures: number;
    geometryDelta: number;
    textureDelta: number;
    reliability: ReliabilityTag;
  };
  workerConsistency: {
    workerCount: number;
    busyWorkers: number;
    queuedTasks: number;
    resolvingTasks: number;
    orphanedPendingTasks: boolean;
    trackedActiveWorkers: number;
  };
  growthTrend: {
    sampleCount: number;
    netDeltaBytes: number;
    monotonicGrowthSteps: number;
    mbPerMin: number;
    reliability: ReliabilityTag;
  };
  warnings: string[];
}

export class MemoryAccountant {
  private entries: Map<string, BufferAllocationEntry> = new Map();
  private sessionStartMs = performance.now();
  private baselineMeasuredBytes: number | null = null;
  private lastTrendSampleMs = 0;
  private trendSamples = new NumericRingBuffer(24);
  private resourcesByType: Record<TrackedResourceType, ResourceLifecycleCounters> = {
    geometries: { created: 0, disposed: 0, active: 0 },
    textures: { created: 0, disposed: 0, active: 0 },
    renderTargets: { created: 0, disposed: 0, active: 0 },
    bufferPools: { created: 0, disposed: 0, active: 0 },
    materials: { created: 0, disposed: 0, active: 0 },
    workers: { created: 0, disposed: 0, active: 0 },
  };
  private rendererGeometries = 0;
  private rendererTextures = 0;
  private rendererPrograms = 0;

  public setBufferEntry(
    key: string,
    category: BufferCategory,
    bytes: number,
    reliability: ReliabilityTag = 'MEASURED'
  ): void {
    const safeBytes = Number.isFinite(bytes) && bytes >= 0 ? Math.floor(bytes) : 0;
    if (safeBytes === 0) {
      this.entries.delete(key);
      return;
    }
    this.entries.set(key, { key, category, bytes: safeBytes, reliability });
  }

  public removeBufferEntry(key: string): boolean {
    return this.entries.delete(key);
  }

  public recordResourceCreated(type: TrackedResourceType, count: number = 1): void {
    const bucket = this.resourcesByType[type];
    bucket.created += count;
    bucket.active += count;
  }

  public recordResourceDisposed(type: TrackedResourceType, count: number = 1): void {
    const bucket = this.resourcesByType[type];
    bucket.disposed += count;
    bucket.active = Math.max(0, bucket.active - count);
  }

  public updateRendererMemoryInfo(geometries: number, textures: number, programs: number): void {
    this.rendererGeometries = geometries;
    this.rendererTextures = textures;
    this.rendererPrograms = programs;
  }

  public getMeasuredBytes(): number {
    let total = 0;
    for (const e of this.entries.values()) {
      if (e.reliability === 'MEASURED') {
        total += e.bytes;
      }
    }
    return total;
  }

  public getSnapshot(loadedChunksCount: number, activeEntityCount: number): MemorySnapshot {
    const categoryBytes: Record<BufferCategory, number> = {
      chunkGeometry: 0,
      fluidPools: 0,
      portalRenderTarget: 0,
      volumetricRenderTarget: 0,
      environmentBuffers: 0,
      particleBuffers: 0,
      shadowRenderTarget: 0,
      textures: 0,
      other: 0,
    };

    let measuredBytes = 0;
    let estimatedGpuBytes = 0;

    for (const e of this.entries.values()) {
      categoryBytes[e.category] += e.bytes;
      if (e.reliability === 'MEASURED') {
        measuredBytes += e.bytes;
        // Typed-array vertex/index/instance buffers uploaded to WebGL VBOs are mirrored in VRAM
        if (
          e.category === 'chunkGeometry' ||
          e.category === 'environmentBuffers' ||
          e.category === 'particleBuffers'
        ) {
          estimatedGpuBytes += e.bytes;
        }
      } else if (e.reliability === 'ESTIMATED') {
        estimatedGpuBytes += e.bytes;
      }
    }

    // Browser performance.memory (Chrome/Chromium only)
    const perfMem = typeof performance !== 'undefined' ? (performance as any).memory : undefined;
    const jsHeapAvailable = Boolean(
      perfMem &&
        typeof perfMem.usedJSHeapSize === 'number' &&
        typeof perfMem.jsHeapSizeLimit === 'number' &&
        perfMem.jsHeapSizeLimit > 0
    );
    const jsHeapUsedMb = jsHeapAvailable
      ? roundMetric(perfMem.usedJSHeapSize / (1024 * 1024), 2)
      : null;
    const jsHeapTotalMb = jsHeapAvailable && typeof perfMem.totalJSHeapSize === 'number'
      ? roundMetric(perfMem.totalJSHeapSize / (1024 * 1024), 2)
      : null;
    const jsHeapLimitMb = jsHeapAvailable
      ? roundMetric(perfMem.jsHeapSizeLimit / (1024 * 1024), 2)
      : null;

    const nowMs = performance.now();
    if (this.baselineMeasuredBytes === null) {
      this.baselineMeasuredBytes = measuredBytes;
    }
    if (this.trendSamples.length === 0 || nowMs - this.lastTrendSampleMs >= 5000) {
      this.trendSamples.push(measuredBytes);
      this.lastTrendSampleMs = nowMs;
    }
    const elapsedMin = Math.max(0.01, (nowMs - this.sessionStartMs) / 60000);
    const deltaMb = (measuredBytes - this.baselineMeasuredBytes) / (1024 * 1024);

    const measuredMb = roundMetric(measuredBytes / (1024 * 1024), 2);
    const estimatedGpuMb = roundMetric(estimatedGpuBytes / (1024 * 1024), 2);
    const chunkBytes = categoryBytes.chunkGeometry + categoryBytes.fluidPools;
    const kbPerChunk =
      loadedChunksCount > 0 ? roundMetric(chunkBytes / 1024 / loadedChunksCount, 1) : 0;

    const trackedActive =
      this.resourcesByType.geometries.active +
      this.resourcesByType.textures.active +
      this.resourcesByType.renderTargets.active +
      this.resourcesByType.bufferPools.active;
    const trackedDisposed =
      this.resourcesByType.geometries.disposed +
      this.resourcesByType.textures.disposed +
      this.resourcesByType.renderTargets.disposed +
      this.resourcesByType.bufferPools.disposed;

    return {
      jsHeapReliability: jsHeapAvailable ? 'MEASURED' : 'UNAVAILABLE',
      jsHeapAvailable,
      jsHeapUsedMb,
      jsHeapTotalMb,
      jsHeapLimitMb,
      measuredEngineBuffersMb: measuredMb,
      measuredEngineBuffersBytes: measuredBytes,
      measuredCategoryBytes: categoryBytes,
      estimatedGpuMemoryMb: estimatedGpuMb,
      estimatedGpuMemoryBytes: estimatedGpuBytes,
      estimatedGpuReliability: estimatedGpuBytes > 0 ? 'ESTIMATED' : 'UNAVAILABLE',
      rendererGeometries: this.rendererGeometries,
      rendererTextures: this.rendererTextures,
      rendererPrograms: this.rendererPrograms,
      estimatedChunkBuffersMb: roundMetric(chunkBytes / (1024 * 1024), 2),
      estimatedTexturesMb: roundMetric(categoryBytes.textures / (1024 * 1024), 2),
      estimatedKbPerChunk: kbPerChunk,
      estimatedKbPerEntity: activeEntityCount > 0 ? 0 : 0, // Entity geometry memory tracked only via explicit registry (never guessed)
      activeGraphicsResources: Math.max(
        trackedActive,
        this.rendererGeometries + this.rendererTextures
      ),
      disposedGraphicsResources: trackedDisposed,
      resourcesByType: {
        geometries: { ...this.resourcesByType.geometries },
        textures: { ...this.resourcesByType.textures },
        renderTargets: { ...this.resourcesByType.renderTargets },
        bufferPools: { ...this.resourcesByType.bufferPools },
        materials: { ...this.resourcesByType.materials },
        workers: { ...this.resourcesByType.workers },
      },
      sessionDurationMin: roundMetric(elapsedMin, 2),
      memoryGrowthMbPerMin: roundMetric(deltaMb / elapsedMin, 2),
    };
  }

  public recordTrendSample(): number {
    const measured = this.getMeasuredBytes();
    this.trendSamples.push(measured);
    this.lastTrendSampleMs = performance.now();
    return measured;
  }

  public getLeakDiagnostics(workerInfo?: {
    workerCount: number;
    busyWorkers: number;
    queuedTasks: number;
    resolvingTasks: number;
  }): MemoryLeakDiagnostics {
    const snap = this.getSnapshot(0, 0);
    const warnings: string[] = [];

    const workerCount = workerInfo?.workerCount ?? 0;
    const busyWorkers = workerInfo?.busyWorkers ?? 0;
    const queuedTasks = workerInfo?.queuedTasks ?? 0;
    const resolvingTasks = workerInfo?.resolvingTasks ?? 0;
    const orphanedPendingTasks = (queuedTasks > 0 || resolvingTasks > 0) && workerCount === 0;
    if (orphanedPendingTasks) {
      warnings.push('orphaned_pending_worker_tasks');
    }

    const activeGeos = this.resourcesByType.geometries.active;
    const activeTex = this.resourcesByType.textures.active;
    const activeRts = this.resourcesByType.renderTargets.active;
    if (activeRts > 8) {
      warnings.push('excessive_active_render_targets');
    }

    const hasRendererInfo = this.rendererGeometries > 0 || this.rendererTextures > 0;
    const geomDelta = this.rendererGeometries - activeGeos;
    const texDelta = this.rendererTextures - activeTex;
    if (hasRendererInfo && geomDelta > 512) {
      warnings.push('renderer_geometry_mismatch');
    }

    const n = this.trendSamples.length;
    let netDeltaBytes = 0;
    let monotonicSteps = 0;
    if (n >= 2) {
      const scratch = new Float64Array(n);
      this.trendSamples.copyInto(scratch);
      netDeltaBytes = scratch[n - 1] - scratch[0];
      for (let i = 1; i < n; i++) {
        if (scratch[i] > scratch[i - 1]) {
          monotonicSteps++;
        }
      }
      if (n >= 6 && monotonicSteps >= n - 1 && netDeltaBytes > 8 * 1024 * 1024) {
        warnings.push('sustained_monotonic_buffer_growth');
      }
    }

    const totalUndisposedTracked =
      activeGeos +
      activeTex +
      activeRts +
      this.resourcesByType.bufferPools.active +
      this.resourcesByType.materials.active +
      this.resourcesByType.workers.active;

    if (totalUndisposedTracked > 0 && warnings.length === 0) {
      warnings.push('active_tracked_resources_present');
    }

    let status: 'CLEAN' | 'WARNING' | 'LEAK_SUSPECTED' = 'CLEAN';
    if (
      orphanedPendingTasks ||
      warnings.includes('sustained_monotonic_buffer_growth') ||
      warnings.includes('excessive_active_render_targets')
    ) {
      status = 'LEAK_SUSPECTED';
    } else if (warnings.length > 0) {
      status = 'WARNING';
    }

    return {
      status,
      undisposedByType: {
        geometries: { ...this.resourcesByType.geometries },
        textures: { ...this.resourcesByType.textures },
        renderTargets: { ...this.resourcesByType.renderTargets },
        bufferPools: { ...this.resourcesByType.bufferPools },
        materials: { ...this.resourcesByType.materials },
        workers: { ...this.resourcesByType.workers },
      },
      rendererMismatch: {
        rendererGeometries: this.rendererGeometries,
        trackedActiveGeometries: activeGeos,
        rendererTextures: this.rendererTextures,
        trackedActiveTextures: activeTex,
        geometryDelta: geomDelta,
        textureDelta: texDelta,
        reliability: hasRendererInfo ? 'MEASURED' : 'UNAVAILABLE',
      },
      workerConsistency: {
        workerCount,
        busyWorkers,
        queuedTasks,
        resolvingTasks,
        orphanedPendingTasks,
        trackedActiveWorkers: this.resourcesByType.workers.active,
      },
      growthTrend: {
        sampleCount: n,
        netDeltaBytes,
        monotonicGrowthSteps: monotonicSteps,
        mbPerMin: snap.memoryGrowthMbPerMin,
        reliability: n > 0 ? 'MEASURED' : 'UNAVAILABLE',
      },
      warnings,
    };
  }

  public reset(): void {
    this.entries.clear();
    this.sessionStartMs = performance.now();
    this.baselineMeasuredBytes = null;
    this.lastTrendSampleMs = 0;
    this.trendSamples.clear();
    this.rendererGeometries = 0;
    this.rendererTextures = 0;
    this.rendererPrograms = 0;
    this.resourcesByType = {
      geometries: { created: 0, disposed: 0, active: 0 },
      textures: { created: 0, disposed: 0, active: 0 },
      renderTargets: { created: 0, disposed: 0, active: 0 },
      bufferPools: { created: 0, disposed: 0, active: 0 },
      materials: { created: 0, disposed: 0, active: 0 },
      workers: { created: 0, disposed: 0, active: 0 },
    };
  }
}
