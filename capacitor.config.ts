import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.voxelsandbox.game',
  appName: 'Voxel Sandbox',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
