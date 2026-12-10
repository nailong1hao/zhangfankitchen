import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zhangfan.kitchen',
  appName: '掌饭小厨',
  webDir: 'frontend/dist',
  server: {
    url: 'https://zhangfan-kitchen.netlify.app',
    androidScheme: 'https',
    cleartext: true,
    errorPath: 'offline.html',
    allowNavigation: ['zhangfan-kitchen.netlify.app', '*.netlify.app'],
  },
  android: {
    backgroundColor: '#F2F6FC',
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
