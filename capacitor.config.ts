import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zhangfan.kitchen',
  appName: '掌饭小厨',
  webDir: 'frontend/dist',
  server: {
    url: 'https://zhangfankitchen.pages.dev',
    androidScheme: 'https',
    cleartext: true,
    errorPath: 'offline.html',
    allowNavigation: ['zhangfankitchen.pages.dev', '*.pages.dev', 'zhangfan-kitchen-api.onrender.com'],
  },
  android: {
    backgroundColor: '#F2F6FC',
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
