import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// These public Treasury budget justifications are available in the sibling
// Apex checkout. Never open paths supplied by catalog responses.
const directory = resolve('../../../apex/documents/congressional_budget_justifications');
let budgets: Promise<Map<string, Buffer>> | undefined;

async function indexBudgets(folder: string, files = new Map<string, Buffer>()) {
  const entries = await readdir(folder, { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const entry of entries) {
    const path = resolve(folder, entry.name);
    if (entry.isDirectory()) await indexBudgets(path, files);
    else if (entry.isFile() && /\.pdf$/i.test(entry.name)) {
      const bytes = await readFile(path);
      if (bytes.subarray(0, 5).toString() === '%PDF-') {
        files.set(createHash('sha256').update(bytes).digest('hex'), bytes);
      }
    }
  }
  return files;
}

export async function fallback(hash: string): Promise<Buffer | undefined> {
  if (!/^[a-f0-9]{64}$/.test(hash)) return;
  budgets ??= indexBudgets(directory);
  return (await budgets).get(hash);
}
