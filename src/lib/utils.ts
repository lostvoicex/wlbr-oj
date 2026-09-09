import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * 将后端时间（TIMESTAMPTZ / "YYYY-MM-DD HH:mm:ss"（UTC）/ ISO）统一转换为
 * 北京时间（Asia/Shanghai，UTC+8）显示，避免按本地/UTC 直接切串导致日期差一天。
 */
const BJ_TZ = 'Asia/Shanghai';
const pad2 = (n: number) => String(n).padStart(2, '0');

function toDate(input: unknown): Date | null {
  if (input == null || input === '') return null;
  let d: Date;
  if (input instanceof Date) {
    d = input;
  } else {
    const s = String(input).trim();
    if (!s) return null;
    // 后端 fmtDate 返回 "YYYY-MM-DD HH:mm:ss"（无时区）= UTC；纯日期 "YYYY-MM-DD" 视为北京时间 00:00
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
      d = new Date(s.replace(' ', 'T') + 'Z');
    } else {
      d = new Date(s);
    }
  }
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 北京时间 "YYYY-MM-DD HH:mm" */
export function fmtBJ(input: unknown): string {
  const d = toDate(input);
  if (!d) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BJ_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} ${pad2(Number(get('hour')))}:${get('minute')}`;
}

/** 北京时间 "YYYY-MM-DD"（仅日期，截止日期展示用，避免差一天） */
export function fmtBJDate(input: unknown): string {
  const full = fmtBJ(input);
  return full ? full.slice(0, 10) : '';
}

/** 北京时间 "M月D日 HH:mm"（口语化，截止提示用） */
export function fmtBJShort(input: unknown): string {
  const full = fmtBJ(input);
  if (!full) return '';
  const [, m, d, hh, mm] = full.match(/^\d{4}-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/) || [];
  if (!m) return full;
  return `${Number(m)}月${Number(d)}日 ${hh}:${mm}`;
}
