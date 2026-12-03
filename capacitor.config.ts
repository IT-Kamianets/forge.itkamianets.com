import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.itkamianets.diet',
  appName: 'FORGE',
  webDir: 'dist/diet-app/browser',
  server: {
    androidScheme: 'https',
  },
};

export default config;
