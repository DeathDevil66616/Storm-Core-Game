import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import {
  WeatherSystem,
  CLOUD_STATE_PRESETS,
  WEATHER_HORIZON_SPAN,
} from '../src/world/WeatherSystem';

test('WeatherSystem rain starts strictly when storm clouds arrive overhead above player', () => {
  const weather = WeatherSystem.getInstance();
  const camPos = new THREE.Vector3(0, 80, 0);
  const sunPos = new THREE.Vector3(300, 900, 100);

  // Start in clear/many_clouds instantly
  weather.transitionToPreset('many_clouds', false);
  weather.update(0.016, 0, camPos, sunPos, 175, 120, 1.0, 1.0, true);
  assert.equal(weather.isRaining, false);
  assert.equal(weather.rainIntensity, 0);

  // Begin natural transition to overcast_rainy: storm clouds spawn below upwind horizon
  weather.transitionToPreset('overcast_rainy', true);
  assert.equal(weather.isTransitioning, true);
  assert.ok(weather.frontOffset <= -WEATHER_HORIZON_SPAN + 1);

  // Advance partway (progress ~ 0.35): storm is visible at horizon, NOT yet overhead
  for (let i = 0; i < 133; i++) {
    weather.update(0.1, i * 0.1, camPos, sunPos, 175, 120, 1.0, 1.0, true);
  }
  assert.ok(weather.transitionProgress < 0.45, `expected progress < 0.45, got ${weather.transitionProgress}`);
  assert.equal(weather.isRaining, false, 'Rain must NOT start before storm clouds are overhead');
  assert.equal(weather.rainIntensity, 0);

  // Advance until storm clouds cross overhead (progress >= 0.65)
  for (let i = 0; i < 120; i++) {
    weather.update(0.1, 20 + i * 0.1, camPos, sunPos, 175, 120, 1.0, 1.0, true);
  }
  assert.ok(weather.transitionProgress >= 0.55);
  assert.equal(weather.isRaining, true, 'Rain must activate once storm clouds are overhead');
  assert.ok(weather.rainIntensity > 0.25);

  // Transition back to many_clouds: rain keeps falling while storm is still overhead, stops after passing
  weather.transitionToPreset('many_clouds', true);
  for (let i = 0; i < 100; i++) {
    weather.update(0.1, 40 + i * 0.1, camPos, sunPos, 175, 120, 1.0, 1.0, true);
  }
  assert.ok(weather.transitionProgress < 0.45);
  assert.equal(weather.isRaining, true, 'Rain stays active while storm remains overhead');

  for (let i = 0; i < 150; i++) {
    weather.update(0.1, 55 + i * 0.1, camPos, sunPos, 175, 120, 1.0, 1.0, true);
  }
  assert.equal(weather.isRaining, false, 'Rain stops once storm clouds pass beyond player');

  // Restore clean state
  weather.transitionToPreset('many_clouds', false);
});

test('CLOUD_STATE_PRESETS preserve 4 weather modes with enhanced cloud density', () => {
  assert.ok(CLOUD_STATE_PRESETS.few_clouds.coverage >= 0.22);
  assert.ok(CLOUD_STATE_PRESETS.many_clouds.coverage >= 0.42);
  assert.equal(CLOUD_STATE_PRESETS.overcast_dry.willRain, false);
  assert.equal(CLOUD_STATE_PRESETS.overcast_rainy.willRain, true);
});

test('VolumetricClouds and ProceduralSkyDome implement spherical skybox clouds, no voxel clouds, and preserved star positions', () => {
  const cloudsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/VolumetricClouds.tsx'),
    'utf8'
  );
  const skySrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProceduralSkyDome.tsx'),
    'utf8'
  );

  // Blocky voxel clouds & temporal reprojection ghosting completely removed
  assert.equal(cloudsSrc.includes('isVoxelCloudSolid'), false);
  assert.equal(cloudsSrc.includes('uPrevViewProjMatrix'), false);
  assert.equal(cloudsSrc.includes('blueNoiseDither'), false);

  // Spherical skybox shell, pre-defined symmetric tiling, and below-terrain storm emergence present
  assert.ok(cloudsSrc.includes('intersectSphere'));
  assert.ok(cloudsSrc.includes('R_EARTH'));
  assert.ok(cloudsSrc.includes('stormHorizonDip'));
  assert.ok(cloudsSrc.includes('uNoiseTexture3D'));

  // SkyDome precision, dithering, increased stars, night motion, and original star coordinates preserved
  assert.ok(skySrc.includes('precision highp float;'));
  assert.ok(skySrc.includes('rotCoord * 290.0'));
  assert.ok(skySrc.includes('(rotCoord + vec2(17.3, 43.7)) * 105.0'));
  assert.ok(skySrc.includes('(rotCoord + vec2(61.8, 29.4)) * 34.0'));
  assert.ok(skySrc.includes('cosmicWisp'));
  assert.ok(skySrc.includes('airglowTint'));
  assert.ok(skySrc.includes('uStarRotation'));
  assert.ok(skySrc.includes('rotateAroundAxis'));
  assert.ok(cloudsSrc.includes('pow(effCoverage, 1.75)'));

  const dayNightSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/DayNightCycle.tsx'),
    'utf8'
  );
  assert.ok(dayNightSrc.includes('starRotationRef.current'));
  assert.ok(dayNightSrc.includes('* 0.30'));
  assert.ok(dayNightSrc.includes('const SIZE = 256;'));
  assert.ok(dayNightSrc.includes('microRegolithHeight'));
  assert.ok(dayNightSrc.includes('moonMeshRef.current.lookAt(camera.position)'));
});

test('Calibrated volumetric cloud coverage leaves wide open blue sky in fair weather and full deck in overcast', async () => {
  const { getOrCreateCloudNoise3D } = await import('../src/utils/cloudNoise');
  const tex = getOrCreateCloudNoise3D(48);
  const data = tex.image.data as Uint8Array;
  const size = 48;
  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const fract = (x: number) => x - Math.floor(x);
  const sample3D = (u: number, v: number, w: number) => {
    const fu = (((u % 1) + 1) % 1) * size;
    const fv = (((v % 1) + 1) % 1) * size;
    const fw = (((w % 1) + 1) % 1) * size;
    const x0 = Math.floor(fu) % size;
    const y0 = Math.floor(fv) % size;
    const z0 = Math.floor(fw) % size;
    const x1 = (x0 + 1) % size;
    const y1 = (y0 + 1) % size;
    const z1 = (z0 + 1) % size;
    const fx = fu - Math.floor(fu);
    const fy = fv - Math.floor(fv);
    const fz = fw - Math.floor(fw);
    const out = [0, 0, 0, 0];
    for (let c = 0; c < 4; c++) {
      const g = (x: number, y: number, z: number) =>
        data[(z * size * size + y * size + x) * 4 + c] / 255;
      const c00 = g(x0, y0, z0) * (1 - fx) + g(x1, y0, z0) * fx;
      const c10 = g(x0, y1, z0) * (1 - fx) + g(x1, y1, z0) * fx;
      const c01 = g(x0, y0, z1) * (1 - fx) + g(x1, y0, z1) * fx;
      const c11 = g(x0, y1, z1) * (1 - fx) + g(x1, y1, z1) * fx;
      const c0 = c00 * (1 - fy) + c10 * fy;
      const c1 = c01 * (1 - fy) + c11 * fy;
      out[c] = c0 * (1 - fz) + c1 * fz;
    }
    return out;
  };

  const evalCoverageFraction = (cov: number, dens: number) => {
    const R_EARTH = 14000;
    const SEA = 64;
    const rInner = R_EARTH + 175 - SEA;
    const rOuter = rInner + 120;
    const roRelY = 80 - (SEA - R_EARTH);
    const thrVal = Math.max(0.04, Math.min(0.94, 0.90 - Math.pow(cov, 1.75) * 0.85));
    let covered = 0;
    let total = 0;

    for (let cx = 0; cx < 3; cx++) {
      for (let cz = 0; cz < 3; cz++) {
        const camX = cx * 700 + 130;
        const camZ = cz * 700 + 210;
        for (const elevDeg of [8, 20, 45, 75]) {
          const el = (elevDeg * Math.PI) / 180;
          for (let az = 0; az < 8; az++) {
            const a = (az * Math.PI * 2) / 8;
            const rdx = Math.cos(el) * Math.cos(a);
            const rdy = Math.sin(el);
            const rdz = Math.cos(el) * Math.sin(a);
            const b = roRelY * rdy;
            const h2 = roRelY * roRelY * (1 - rdy * rdy);
            const tEnter = Math.max(0, -b + Math.sqrt(Math.max(0, rInner * rInner - h2)));
            const tExit = Math.min(4600, -b + Math.sqrt(Math.max(0, rOuter * rOuter - h2)));
            const step = Math.max(14, Math.min(1350, tExit - tEnter) / 20);
            let trans = 1;
            for (let i = 0, t = tEnter + step * 0.5; i < 20 && t < tExit; i++, t += step) {
              const px = camX + rdx * t;
              const py = 80 + rdy * t;
              const pz = camZ + rdz * t;
              const rSample = Math.hypot(px - camX, py - (SEA - R_EARTH), pz - camZ);
              const h = (rSample - rInner) / 120;
              if (h <= 0 || h >= 1) continue;
              const hg = smoothstep(0, 0.11, h) * (1 - smoothstep(0.6, 1.0, h));
              const mx = Math.abs(fract(px * 0.00018) - 0.5) * 2;
              const mz = Math.abs(fract(pz * 0.00018) - 0.5) * 2;
              const sx = mx * mx * (3 - 2 * mx);
              const sz = mz * mz * (3 - 2 * mz);
              const n1 = sample3D(px * 0.00028 + sx * 0.14, h * 0.35 + 0.15, pz * 0.00028 + sz * 0.14);
              const rx = px * 0.8 - pz * 0.6;
              const rz = px * 0.6 + pz * 0.8;
              const n2 = sample3D(rx * 0.00062, h * 0.52, rz * 0.00062);
              const normMacro = smoothstep(0.32, 0.72, n1[0] * 0.72 + n1[1] * 0.28);
              const normBillow = smoothstep(0.28, 0.72, n2[0] * 0.55 + n2[1] * 0.45);
              const field = normMacro * 0.78 + normBillow * 0.22;
              const d = smoothstep(thrVal, thrVal + 0.18, field) * hg * dens * 0.85;
              trans *= Math.exp(-d * step * 0.072);
            }
            if (1 - trans > 0.15) covered++;
            total++;
          }
        }
      }
    }
    return covered / total;
  };

  const fewFrac = evalCoverageFraction(
    CLOUD_STATE_PRESETS.few_clouds.coverage,
    CLOUD_STATE_PRESETS.few_clouds.densityFactor
  );
  const manyFrac = evalCoverageFraction(
    CLOUD_STATE_PRESETS.many_clouds.coverage,
    CLOUD_STATE_PRESETS.many_clouds.densityFactor
  );
  const dryFrac = evalCoverageFraction(
    CLOUD_STATE_PRESETS.overcast_dry.coverage,
    CLOUD_STATE_PRESETS.overcast_dry.densityFactor
  );
  const rainyFrac = evalCoverageFraction(
    CLOUD_STATE_PRESETS.overcast_rainy.coverage,
    CLOUD_STATE_PRESETS.overcast_rainy.densityFactor
  );

  assert.ok(fewFrac > 0.08 && fewFrac < 0.32, `few_clouds coverage expected in (0.08, 0.32), got ${fewFrac}`);
  assert.ok(manyFrac > 0.34 && manyFrac < 0.62, `many_clouds coverage expected in (0.34, 0.62), got ${manyFrac}`);
  assert.ok(dryFrac > 0.80, `overcast_dry expected > 0.80, got ${dryFrac}`);
  assert.ok(rainyFrac > 0.90, `overcast_rainy expected > 0.90, got ${rainyFrac}`);
});
