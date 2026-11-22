import { localDateKey } from '@/src/utils/reading-days';

export function formatActivityDate(day: string, timestamp?: string, now = new Date()) {
  const daysAgo = Math.round((Date.parse(localDateKey(now)) - Date.parse(day)) / 86_400_000);
  if (timestamp) {
    const time = new Date(timestamp);
    const minutes = Math.floor((now.getTime() - time.getTime()) / 60_000);
    if (localDateKey(time) === day && minutes >= 0 && minutes < 1440) {
      if (minutes === 0) return 'agora';
      return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h`;
    }
  }
  if (daysAgo === 0) return 'hoje';
  if (daysAgo > 0 && daysAgo < 7) return `${daysAgo}d`;
  const date = new Date(`${day}T12:00:00`);
  return `${date.getDate()} de ${date.toLocaleDateString('pt-BR', { month: 'short' })} ${date.getFullYear()}`;
}
