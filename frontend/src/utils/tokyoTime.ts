/**
 * FujiNova Destination Timezone & Timestamp Timer Engine (Asia/Tokyo, UTC+09:00).
 * Never uses the user's or developer's device timezone blindly for Mount Fuji trips.
 */

export const FUJI_TIMEZONE = 'Asia/Tokyo';

/**
 * Format any epoch timestamp (ms) into HH:MM in Asia/Tokyo.
 */
export function formatTokyoHHMM(epochMs: number = Date.now(), serverOffsetMs: number = 0): string {
  const adjusted = new Date(epochMs + serverOffsetMs);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: FUJI_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(adjusted);
    const h = parts.find((p) => p.type === 'hour')?.value ?? '09';
    const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${h === '24' ? '00' : h}:${m}`;
  } catch {
    // Fallback UTC+9 math
    const jstMs = adjusted.getTime() + 9 * 3600 * 1000;
    const d = new Date(jstMs);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  }
}

/**
 * Format any epoch timestamp (ms) into HH:MM:SS in Asia/Tokyo.
 */
export function formatTokyoHHMMSS(epochMs: number = Date.now(), serverOffsetMs: number = 0): string {
  const adjusted = new Date(epochMs + serverOffsetMs);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: FUJI_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(adjusted);
    const h = parts.find((p) => p.type === 'hour')?.value ?? '09';
    const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
    const s = parts.find((p) => p.type === 'second')?.value ?? '00';
    return `${h === '24' ? '00' : h}:${m}:${s}`;
  } catch {
    const jstMs = adjusted.getTime() + 9 * 3600 * 1000;
    const d = new Date(jstMs);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`;
  }
}

/**
 * Format any epoch timestamp (ms) into YYYY-MM-DD in Asia/Tokyo.
 */
export function formatTokyoDateISO(epochMs: number = Date.now(), serverOffsetMs: number = 0): string {
  const adjusted = new Date(epochMs + serverOffsetMs);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: FUJI_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(adjusted);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    const jstMs = adjusted.getTime() + 9 * 3600 * 1000;
    const d = new Date(jstMs);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }
}

export function hhmmToMinutes(hhmm: string): number {
  const clean = (hhmm || '09:00').trim().split(' ')[0];
  const [hStr, mStr] = clean.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 540;
  return h * 60 + m;
}

export function minutesToHHMM(totalMinutes: number): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  const dayOver = Math.floor(rounded / 1440);
  const mod = rounded % 1440;
  const hh = String(Math.floor(mod / 60)).padStart(2, '0');
  const mm = String(mod % 60).padStart(2, '0');
  return dayOver > 0 ? `${hh}:${mm} (+${dayOver}d)` : `${hh}:${mm}`;
}

export function formatDurationCountdown(seconds: number): string {
  const abs = Math.max(0, Math.floor(Math.abs(seconds)));
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  const base = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return seconds < 0 ? `+${base}` : base;
}

export interface PersistedStepTimer {
  stepId: string;
  status: 'upcoming' | 'in_progress' | 'paused' | 'completed' | 'skipped';
  plannedDurationSec: number;
  startedAtMs: number | null;
  accumulatedElapsedSec: number;
  completedAtMs: number | null;
  completedTokyoHHMM: string | null;
}

/**
 * Timestamp-based elapsed calculation (survives rerenders, tab switches, and page refreshes).
 */
export function computeStepElapsedSec(timer: PersistedStepTimer, nowMs: number = Date.now()): number {
  let elapsed = timer.accumulatedElapsedSec || 0;
  if (timer.status === 'in_progress' && timer.startedAtMs !== null) {
    elapsed += Math.max(0, Math.floor((nowMs - timer.startedAtMs) / 1000));
  }
  return elapsed;
}

export function computeStepRemainingSec(timer: PersistedStepTimer, nowMs: number = Date.now()): number {
  return timer.plannedDurationSec - computeStepElapsedSec(timer, nowMs);
}
