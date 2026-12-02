import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.itkamianets.diet',
  appName: 'Diet',
  webDir: 'dist/diet-app/browser',
  server: {
    androidScheme: 'https',
  },
};

export default config;
