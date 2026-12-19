import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zhangfan.kitchen',
  appName: '掌饭小厨',
  webDir: 'frontend/dist',
  server: {
    url: 'https://202.112.195.68:18080',
    androidScheme: 'https',
    cleartext: false,
    errorPath: 'offline.html',
    allowNavigation: ['202.112.195.68'],
  },
  android: {
    backgroundColor: '#FAFAF6',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
