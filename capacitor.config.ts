import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mychat.gaming',
  appName: 'MyChat',
  webDir: 'dist',
  backgroundColor: '#121218',
  plugins: {
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'native',
    },
    Keyboard: {
      resize: 'native',
      resizeOnFullScreen: true,
    },
  },
};

export default config;
