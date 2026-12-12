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

const CHINA_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('zh-CN', {
  timeZone: CHINA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatChinaDateTime(date = new Date()): string {
  const parts = CHINA_DATE_TIME_FORMATTER.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? '00';
  const year = get('year');
  const month = get('month').padStart(2, '0');
  const day = get('day').padStart(2, '0');
  const hour = get('hour').padStart(2, '0');
  const minute = get('minute').padStart(2, '0');
  return `${year}/${month}/${day} ${hour}:${minute}`;
}
