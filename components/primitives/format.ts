export interface FormatMoneyOptions {
  /** 货币前缀符号，如 '¥'、'$'，默认为空 */
  currency?: string;
  /** 小数位数，默认 2 */
  decimals?: number;
  /** 空值或非法数值时的占位文案，默认 '-' */
  emptyText?: string;
  /** 是否显示正号 '+'，默认 false */
  showPlus?: boolean;
}

export interface FormatDateTimeOptions {
  /** 是否包含秒（YYYY-MM-DD HH:mm:ss），默认 false */
  withSeconds?: boolean;
  /** 空值或非法时间时的占位文案，默认 '-' */
  emptyText?: string;
}

function countDecimalPlaces(num: number): number {
  const s = String(num);
  if (s.includes('e') || s.includes('E')) {
    const [base, expPart] = s.toLowerCase().split('e');
    const exp = Number(expPart);
    const frac = base.includes('.') ? base.split('.')[1].length : 0;
    return Math.max(0, frac - exp);
  }
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : s.length - dot - 1;
}

/**
 * 防浮点误差的四舍五入（规避 1.005 * 100 === 100.49999999999999 等 IEEE-754 精度问题）。
 */
export function roundDecimal(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const dp = Math.max(0, Math.min(10, Math.trunc(decimals)));
  if (value === 0) return 0;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const shifted = Number(`${abs}e${dp}`);
  if (Number.isFinite(shifted)) {
    const rounded = Number(`${Math.round(shifted)}e-${dp}`);
    if (Number.isFinite(rounded)) {
      return rounded === 0 ? 0 : sign * rounded;
    }
  }
  const fallback = Number(abs.toFixed(dp));
  return fallback === 0 ? 0 : sign * fallback;
}

/** 防浮点误差加法 */
export function safeAdd(a: number, b: number, decimals?: number): number {
  const na = Number.isFinite(a) ? a : 0;
  const nb = Number.isFinite(b) ? b : 0;
  const dp = Math.min(8, Math.max(countDecimalPlaces(na), countDecimalPlaces(nb)));
  const factor = 10 ** dp;
  const res = (Math.round(na * factor) + Math.round(nb * factor)) / factor;
  return decimals !== undefined ? roundDecimal(res, decimals) : roundDecimal(res, dp);
}

/** 防浮点误差减法 */
export function safeSub(a: number, b: number, decimals?: number): number {
  return safeAdd(a, -b, decimals);
}

/** 防浮点误差乘法 */
export function safeMul(a: number, b: number, decimals = 2): number {
  const na = Number.isFinite(a) ? a : 0;
  const nb = Number.isFinite(b) ? b : 0;
  const dpA = Math.min(6, countDecimalPlaces(na));
  const dpB = Math.min(6, countDecimalPlaces(nb));
  const intA = Math.round(na * 10 ** dpA);
  const intB = Math.round(nb * 10 ** dpB);
  const raw = (intA * intB) / 10 ** (dpA + dpB);
  return roundDecimal(raw, decimals);
}

/**
 * 格式化金额：千分位 + 固定小数位，防浮点误差。
 */
export function formatMoney(value: unknown, options: FormatMoneyOptions = {}): string {
  const { currency = '', decimals = 2, emptyText = '-', showPlus = false } = options;
  if (value === null || value === undefined || value === '') return emptyText;

  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(num)) return emptyText;

  const dp = Math.max(0, Math.min(8, Math.trunc(decimals)));
  const rounded = roundDecimal(num, dp);
  const isNeg = rounded < 0;
  const absFixed = Math.abs(rounded).toFixed(dp);
  const [intPart, fracPart] = absFixed.split('.');
  const withThousands = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = isNeg ? '-' : showPlus && rounded > 0 ? '+' : '';
  const body = fracPart !== undefined ? `${withThousands}.${fracPart}` : withThousands;
  return `${sign}${currency}${body}`;
}

/**
 * 将毫秒时间戳、数字字符串、日期字符串或 Date 统一解析为毫秒时间戳（无法解析返回 0）。
 */
export function parseTimestampMs(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return value < 1e11 ? Math.trunc(value * 1000) : Math.trunc(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    if (/^\d{10,15}$/.test(trimmed)) {
      const n = Number(trimmed);
      if (!Number.isFinite(n) || n <= 0) return 0;
      return trimmed.length === 10 ? n * 1000 : n;
    }
    const dateOnly = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
    if (dateOnly) {
      const d = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
      return Number.isFinite(d.getTime()) ? d.getTime() : 0;
    }
    const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
    const ms = Date.parse(normalized);
    if (Number.isFinite(ms)) return ms;
    const fallback = Date.parse(trimmed);
    return Number.isFinite(fallback) ? fallback : 0;
  }
  return 0;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** 格式化日期为 YYYY-MM-DD */
export function formatDate(value: unknown, emptyText = '-'): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
    if (match) {
      return `${match[1]}-${pad2(Number(match[2]))}-${pad2(Number(match[3]))}`;
    }
  }
  const ms = parseTimestampMs(value);
  if (!ms) return emptyText;
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 格式化日期时间为 YYYY-MM-DD HH:mm 或 YYYY-MM-DD HH:mm:ss */
export function formatDateTime(value: unknown, options: FormatDateTimeOptions = {}): string {
  const { withSeconds = false, emptyText = '-' } = options;
  const ms = parseTimestampMs(value);
  if (!ms) return emptyText;
  const d = new Date(ms);
  const datePart = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const timePart = withSeconds
    ? `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
    : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return `${datePart} ${timePart}`;
}

/** 格式化文件大小（B / KB / MB / GB） */
export function formatFileSize(bytes: unknown, emptyText = '-'): string {
  if (bytes === null || bytes === undefined || bytes === '') return emptyText;
  const num = typeof bytes === 'number' ? bytes : Number(bytes);
  if (!Number.isFinite(num) || num < 0) return emptyText;
  if (num < 1024) return `${Math.trunc(num)} B`;
  const kb = num / 1024;
  if (kb < 1024) return `${roundDecimal(kb, 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${roundDecimal(mb, 2)} MB`;
  return `${roundDecimal(mb / 1024, 2)} GB`;
}
