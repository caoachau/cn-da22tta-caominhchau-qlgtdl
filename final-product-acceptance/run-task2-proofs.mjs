import { spawnSync } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const folder = new URL('./', import.meta.url);
const location = new URL('../.cache/f123-task2-proofs/', folder);
await mkdir(location, { recursive: true });
const task2 = new URL('../task2-data-implementation/', folder);
const tasks = [
  ['proof-branch.mjs', 'validation-proof-branch.json'],
  ['final-proof.mjs', 'validation-final-proof.json'],
];
let failures = 0;
for (const [filename, report] of tasks) {
  const input = await readFile(new URL(filename, task2), 'utf8');
  const prepared = input
    .replaceAll("'./runtime.mjs'", JSON.stringify(new URL('runtime.mjs', task2).href))
    .replace("'./final-api.mjs'", JSON.stringify(new URL('final-api.mjs', task2).href))
    .replace("new URL('data-prepared.json', import.meta.url)", `new URL(${JSON.stringify(new URL('data-prepared.json', task2).href)})`)
    .replace("new URL('../task2-data-design/data/review-scenarios.json', import.meta.url)",
      `new URL(${JSON.stringify(new URL('../task2-data-design/data/review-scenarios.json', folder).href)})`)
    .replaceAll(`new URL('${report}', import.meta.url)`, `new URL(${JSON.stringify(new URL('evidence/' + report, folder).href)})`)
    .replaceAll(`output('${report}')`, `new URL(${JSON.stringify(new URL('evidence/' + report, folder).href)})`);
  const script = new URL(filename, location);
  await writeFile(script, prepared, 'utf8');
  const child = spawnSync(process.execPath, [fileURLToPath(script)], { stdio: 'inherit', env: process.env });
  if (child.status !== 0) failures++;
}
process.exitCode = Number(failures > 0);
