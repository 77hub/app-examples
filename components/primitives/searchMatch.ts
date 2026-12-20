import { createElement, Fragment, type ReactElement } from 'react';
import PinyinMatch from 'pinyin-match';

/** 命中字符下标闭区间 [start, end]（包含 start 与 end） */
export type TextMatchRange = readonly [start: number, end: number];

export interface TextMatchResult {
  /** 是否命中 */
  matched: boolean;
  /** 按原文下标升序排列的非重叠闭区间 [start, end] */
  ranges: TextMatchRange[];
}

export interface TextMatchSegment {
  text: string;
  highlighted: boolean;
}

export interface HighlightTextProps {
  /** 待展示的原始文本 */
  text: string;
  /** 搜索关键词（支持中文、英文、数字子串以及全拼/首字母） */
  query?: string | null;
  /** 命中高亮 `<mark>` 样式类名 */
  highlightClassName?: string;
  /** 外层 `<span>` 样式类名 */
  className?: string;
}

type PinyinMatchFn = (input: string, keys: string) => [number, number] | false;

function resolvePinyinMatch(): PinyinMatchFn | null {
  const mod = PinyinMatch as unknown as
    | { match?: PinyinMatchFn; default?: { match?: PinyinMatchFn } }
    | null
    | undefined;
  if (typeof mod?.match === 'function') {
    return mod.match;
  }
  if (typeof mod?.default?.match === 'function') {
    return mod.default.match;
  }
  return null;
}

const pinyinMatchFn = resolvePinyinMatch();

function matchPlainSubstring(text: string, trimmedQuery: string): TextMatchRange[] {
  const lowerText = text.toLowerCase();
  const lowerQuery = trimmedQuery.toLowerCase();
  const ranges: TextMatchRange[] = [];
  let cursor = 0;

  while (cursor < lowerText.length) {
    const idx = lowerText.indexOf(lowerQuery, cursor);
    if (idx === -1) break;
    ranges.push([idx, idx + trimmedQuery.length - 1]);
    cursor = idx + trimmedQuery.length;
  }

  return ranges;
}

function normalizeRanges(
  ranges: ReadonlyArray<TextMatchRange>,
  textLength: number,
): TextMatchRange[] {
  if (ranges.length === 0 || textLength <= 0) return [];
  const valid: Array<[number, number]> = [];

  for (const [rawStart, rawEnd] of ranges) {
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) continue;
    const start = Math.max(0, Math.min(textLength - 1, Math.trunc(rawStart)));
    const end = Math.max(start, Math.min(textLength - 1, Math.trunc(rawEnd)));
    valid.push([start, end]);
  }

  if (valid.length <= 1) return valid;

  valid.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [valid[0]];
  for (let i = 1; i < valid.length; i += 1) {
    const [start, end] = valid[i];
    const last = merged[merged.length - 1];
    if (start <= last[1] + 1) {
      if (end > last[1]) last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

/**
 * 文本搜索匹配原语：优先大小写不敏感普通子串匹配，未命中时自动启用 `pinyin-match`
 * 支持中文全拼与拼音首字母匹配（例如 `yfb` 匹配「研发部」、`yanfa` 匹配「产品研发部」）。
 * 若运行环境未加载或降级，则平滑回退至普通子串匹配。
 */
export function matchText(text: string, query?: string | null): TextMatchResult {
  const safeText = typeof text === 'string' ? text : '';
  const trimmed = typeof query === 'string' ? query.trim() : '';

  if (trimmed === '') {
    return { matched: true, ranges: [] };
  }
  if (safeText === '') {
    return { matched: false, ranges: [] };
  }

  const plainRanges = matchPlainSubstring(safeText, trimmed);
  if (plainRanges.length > 0) {
    return { matched: true, ranges: plainRanges };
  }

  if (pinyinMatchFn !== null) {
    try {
      const hit = pinyinMatchFn(safeText, trimmed);
      if (Array.isArray(hit) && hit.length >= 2) {
        const ranges = normalizeRanges([[hit[0], hit[1]]], safeText.length);
        if (ranges.length > 0) {
          return { matched: true, ranges };
        }
      }
    } catch {
      // 平滑回退：pinyin-match 异常时返回未命中（普通子串已检查过）
    }
  }

  return { matched: false, ranges: [] };
}

/**
 * 将文本按 `matchText` 命中的闭区间拆分为高亮片段数组，避免 `dangerouslySetInnerHTML` 风险。
 */
export function splitMatchSegments(text: string, query?: string | null): TextMatchSegment[] {
  const safeText = typeof text === 'string' ? text : '';
  if (safeText === '') {
    return [{ text: '', highlighted: false }];
  }

  const { matched, ranges } = matchText(safeText, query);
  if (!matched || ranges.length === 0) {
    return [{ text: safeText, highlighted: false }];
  }

  const segments: TextMatchSegment[] = [];
  let cursor = 0;

  for (const [start, end] of ranges) {
    if (start > cursor) {
      segments.push({ text: safeText.slice(cursor, start), highlighted: false });
    }
    segments.push({ text: safeText.slice(start, end + 1), highlighted: true });
    cursor = end + 1;
  }

  if (cursor < safeText.length) {
    segments.push({ text: safeText.slice(cursor), highlighted: false });
  }

  return segments.length > 0 ? segments : [{ text: safeText, highlighted: false }];
}

const DEFAULT_HIGHLIGHT_CLASS = 'rounded-sm bg-amber-200/80 px-0.5 text-slate-900';

/**
 * 搜索命中高亮文本组件（支持普通子串、中文全拼与拼音首字母高亮）。
 */
export function HighlightText({
  text,
  query,
  highlightClassName = DEFAULT_HIGHLIGHT_CLASS,
  className,
}: HighlightTextProps): ReactElement {
  const segments = splitMatchSegments(text, query);
  const children = segments.map((seg, idx) =>
    seg.highlighted
      ? createElement('mark', { key: idx, className: highlightClassName }, seg.text)
      : createElement(Fragment, { key: idx }, seg.text),
  );
  return createElement('span', className ? { className } : null, ...children);
}
