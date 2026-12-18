// Deterministic Mulberry32 PRNG for seeded noise
export function createPRNG(seed: number) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Precomputed Simplex Noise mathematical constants to avoid millions of Math.sqrt calls
const F2 = 0.3660254037844386; // 0.5 * (Math.sqrt(3.0) - 1.0)
const G2 = 0.21132486540518713; // (3.0 - Math.sqrt(3.0)) / 6.0
const G2_2 = 0.42264973081037426; // 2.0 * G2

// Flat typed gradient coordinate tables to eliminate 2D array pointer dereferencing
const GRAD2_X = new Float32Array([1, -1, 1, -1, 1, -1, 0, 0]);
const GRAD2_Y = new Float32Array([1, 1, -1, -1, 0, 0, 1, -1]);

// 2D Simplex Noise implementation for maximum performance in workers and main thread
export class FastNoise2D {
  private perm: Uint8Array = new Uint8Array(512);

  constructor(seed: number = 1337) {
    this.reseed(seed);
  }

  public reseed(seed: number) {
    const random = createPRNG(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
    }
  }

  public noise2D(xin: number, yin: number): number {
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);

    const t = (i + j) * G2;
    const X0 = i - t;
    const Y0 = j - t;
    const x0 = xin - X0;
    const y0 = yin - Y0;

    let i1 = 0, j1 = 1;
    if (x0 > y0) {
      i1 = 1; j1 = 0;
    }

    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1.0 + G2_2;
    const y2 = y0 - 1.0 + G2_2;

    const ii = i & 255;
    const jj = j & 255;

    const gi0 = this.perm[ii + this.perm[jj]] & 7;
    const gi1 = this.perm[ii + i1 + this.perm[jj + j1]] & 7;
    const gi2 = this.perm[ii + 1 + this.perm[jj + 1]] & 7;

    let n0 = 0.0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) {
      t0 *= t0;
      n0 = t0 * t0 * (GRAD2_X[gi0] * x0 + GRAD2_Y[gi0] * y0);
    }

    let n1 = 0.0;
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) {
      t1 *= t1;
      n1 = t1 * t1 * (GRAD2_X[gi1] * x1 + GRAD2_Y[gi1] * y1);
    }

    let n2 = 0.0;
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) {
      t2 *= t2;
      n2 = t2 * t2 * (GRAD2_X[gi2] * x2 + GRAD2_Y[gi2] * y2);
    }

    // Scale to [-1, 1]
    return 70.0 * (n0 + n1 + n2);
  }

  // Fractional Brownian Motion (Multi-octave noise)
  public fbm(x: number, y: number, octaves: number = 4, lacunarity: number = 2.0, gain: number = 0.5): number {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let max = 0;

    for (let i = 0; i < octaves; i++) {
      sum += this.noise2D(x * freq, y * freq) * amp;
      max += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / max;
  }

  // Ridged noise for crisp mountain crests and river valleys
  public ridged(x: number, y: number, octaves: number = 4, lacunarity: number = 2.0, gain: number = 0.5): number {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let max = 0;

    for (let i = 0; i < octaves; i++) {
      let val = 1.0 - Math.abs(this.noise2D(x * freq, y * freq));
      val = val * val;
      sum += val * amp;
      max += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / max;
  }

  // Billow noise for smooth rounded hill crests, rolling dunes, and glacial drumlins
  public billow(x: number, y: number, octaves: number = 4, lacunarity: number = 2.0, gain: number = 0.5): number {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let max = 0;
    for (let i = 0; i < octaves; i++) {
      sum += (Math.abs(this.noise2D(x * freq, y * freq)) * 2.0 - 1.0) * amp;
      max += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / max;
  }
}
