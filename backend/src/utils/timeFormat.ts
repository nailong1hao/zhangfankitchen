const CHINA_TIMEZONE = 'Asia/Shanghai';

export function formatChinaTimeHHMM(date = new Date()): string {
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: CHINA_TIMEZONE,
  });
}

export function formatChinaTimeHHMMSS(date = new Date()): string {
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: CHINA_TIMEZONE,
  });
}

export function formatChinaDate(date = new Date()): string {
  return date.toLocaleDateString('zh-CN', {
    timeZone: CHINA_TIMEZONE,
  });
}

export function formatChinaDateTime(date = new Date()): string {
  return date
    .toLocaleString('zh-CN', {
      hour12: false,
      timeZone: CHINA_TIMEZONE,
    })
    .slice(0, 16);
}
