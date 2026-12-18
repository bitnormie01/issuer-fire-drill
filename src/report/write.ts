import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { DrillResult } from '../core/result.js';
import { renderMarkdown } from './markdown.js';

export function resultToJson(result: DrillResult): string {
  return JSON.stringify(result, (_key: string, value: unknown) => (typeof value === 'bigint' ? value.toString() : value), 2);
}

function utcStamp(now: Date): string {
  const two = (value: number): string => String(value).padStart(2, '0');
  return (
    `${now.getUTCFullYear()}${two(now.getUTCMonth() + 1)}${two(now.getUTCDate())}` +
    `-${two(now.getUTCHours())}${two(now.getUTCMinutes())}${two(now.getUTCSeconds())}`
  );
}

// stableNames: <dir>/<id>.md|.json; otherwise <dir>/<YYYYMMDD-HHmmss>-<id>.md|.json (UTC of `now`).
export function writeReport(
  result: DrillResult,
  options: { dir: string; stableNames: boolean; now: Date },
): { readonly markdownPath: string; readonly jsonPath: string } {
  mkdirSync(options.dir, { recursive: true });
  const base = options.stableNames ? result.playbookId : `${utcStamp(options.now)}-${result.playbookId}`;
  const markdownPath = path.join(options.dir, `${base}.md`);
  const jsonPath = path.join(options.dir, `${base}.json`);
  writeFileSync(markdownPath, renderMarkdown(result), 'utf8');
  writeFileSync(jsonPath, `${resultToJson(result)}\n`, 'utf8');
  return { markdownPath, jsonPath };
}
