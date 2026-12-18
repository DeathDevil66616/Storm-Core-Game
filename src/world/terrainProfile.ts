export interface TerrainProfile {
  terrainAmplitude: number;
  terrainRoughness: number;
  terrainFrequency: number;
  macroNoiseInfluence: number;
  mediumNoiseInfluence: number;
  detailNoiseInfluence: number;
  mountainAffinity: number;
  hillAffinity: number;
  plateauAffinity: number;
  valleyAffinity: number;
  flatnessPreference: number;
}

export const DEFAULT_TERRAIN_PROFILE: TerrainProfile = {
  terrainAmplitude: 0.35,
  terrainRoughness: 0.45,
  terrainFrequency: 1.0,
  macroNoiseInfluence: 0.4,
  mediumNoiseInfluence: 0.4,
  detailNoiseInfluence: 0.3,
  mountainAffinity: 0.25,
  hillAffinity: 0.3,
  plateauAffinity: 0.2,
  valleyAffinity: 0.4,
  flatnessPreference: 0.8,
};
