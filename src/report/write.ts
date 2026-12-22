import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { DrillResult } from '../core/result.js';
import { renderHtml } from './html.js';
import { renderMarkdown } from './markdown.js';

export function resultToJson(result: DrillResult): string {
  return JSON.stringify(result, (_key: string, value: unknown) => (typeof value === 'bigint' ? value.toString() : value), 2);
}

export function utcStamp(now: Date): string {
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

export function writeHtml(results: readonly DrillResult[], htmlPath: string): void {
  mkdirSync(path.dirname(htmlPath), { recursive: true });
  writeFileSync(htmlPath, renderHtml(results), 'utf8');
}

// Reads the drill results (the JSON files a run writes) of a folder, in the order the drills ran.
export function readResults(dir: string): DrillResult[] {
  const results: DrillResult[] = [];
  for (const name of readdirSync(dir).filter((file) => file.endsWith('.json')).sort()) {
    const parsed = JSON.parse(readFileSync(path.join(dir, name), 'utf8')) as Partial<DrillResult>;
    if (typeof parsed.playbookId === 'string' && Array.isArray(parsed.steps) && Array.isArray(parsed.checks)) {
      results.push(parsed as DrillResult);
    }
  }
  if (results.length === 0) {
    throw new Error(`no drill results (*.json) in ${dir}`);
  }
  return results.sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
}
