const DAY_MS = 86_400_000;
const MONTH_DAYS = 30;

const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function formatAge(createdAt: string, now: Date): string {
  const days = Math.max(0, Math.floor((now.getTime() - Date.parse(createdAt)) / DAY_MS));

  return days < MONTH_DAYS
    ? format.format(-days, 'day')
    : format.format(-Math.floor(days / MONTH_DAYS), 'month');
}
