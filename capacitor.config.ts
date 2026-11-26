import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bedi.focofinance',
  appName: 'FocoFinance',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
