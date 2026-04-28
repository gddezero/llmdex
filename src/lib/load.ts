import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

export function loadYaml<T = unknown>(path: string): T {
  const raw = readFileSync(path, 'utf-8');
  return parseYaml(raw) as T;
}

export interface LoadedFile<T> {
  path: string;
  data: T;
}

export function loadAllInDir<T = unknown>(dir: string): LoadedFile<T>[] {
  const entries = readdirSync(dir);
  const out: LoadedFile<T>[] = [];
  for (const entry of entries) {
    if (entry.startsWith('_')) continue; // skip _template.yaml
    if (!entry.endsWith('.yaml') && !entry.endsWith('.yml')) continue;
    const full = join(dir, entry);
    if (!statSync(full).isFile()) continue;
    out.push({ path: full, data: loadYaml<T>(full) });
  }
  return out;
}
