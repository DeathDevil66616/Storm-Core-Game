
export const gameAssetManager = {
  ensureInitialized: () => {
    console.log('GameAssetManager initialized');
  }
};

export const useHudAsset = (key: string): {
  theme: {
    opacity: number;
    scale: number;
    backgroundColor: string;
    borderColor: string;
    borderRadius: number;
    customTextureUrl?: string;
  }
} => {
  return {
    theme: {
      opacity: 1,
      scale: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.8)',
      borderColor: 'rgba(255, 255, 255, 0.1)',
      borderRadius: 8,
      customTextureUrl: undefined,
    }
  };
};
