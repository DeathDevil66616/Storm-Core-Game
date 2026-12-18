import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.voxelsandbox.game',
  appName: 'Voxel Sandbox',
  webDir: 'dist',
  backgroundColor: '#090705',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
