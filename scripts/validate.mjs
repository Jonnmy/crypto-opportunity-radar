// Uso: node scripts/validate.mjs  — revisa data/projects.json y sale con código 1 si hay errores.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson } from './lib/util.mjs';
import { validateCurated } from './lib/validate.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = readJson(path.join(ROOT, 'data', 'projects.json'), null);
const errors = validateCurated(data);
if (errors.length) {
  console.error(`✗ ${errors.length} error(es) en data/projects.json:`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log(`✓ data/projects.json válido (${data.projects.length} proyectos, ${data.excluded.length} descartados).`);
