import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** docs/REQUIREMENTS.md 의 표와 실제 코드·테스트가 맞는지 본다 */
const root = fileURLToPath(new URL('..', import.meta.url));
const problems: string[] = [];

const testFiles = readdirSync(join(root, 'tests'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
const testIds = new Map<string, string>();
for (const file of testFiles) {
  for (const [, id] of readFileSync(join(root, 'tests', file), 'utf8').matchAll(/\[(T-[A-Z0-9]+-\d+)\]/g)) {
    if (testIds.has(id!)) problems.push(`${id} 가 ${testIds.get(id!)} 와 ${file} 에 두 번 쓰였습니다`);
    testIds.set(id!, file);
  }
}

const rows = readFileSync(join(root, 'docs/REQUIREMENTS.md'), 'utf8')
  .split('\n')
  .filter((line) => line.startsWith('| R-'))
  .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));

const linked = new Set<string>();
const counts = new Map<string, number>();
for (const [id, , , code = '', tests = '', status = ''] of rows) {
  const state = status.split(/[ (:.]/)[0]!;
  counts.set(state, (counts.get(state) ?? 0) + 1);
  if (!['완료', '부분', '예정', '미완료'].includes(state)) problems.push(`${id}: 상태를 알 수 없습니다 (${status})`);
  for (const t of tests.match(/T-[A-Z0-9]+-\d+/g) ?? []) {
    linked.add(t);
    if (!testIds.has(t)) problems.push(`${id}: ${t} 테스트가 없습니다`);
  }
  if (state === '예정' || state === '미완료') continue;
  const paths = code.split(',').map((p) => p.trim()).filter(Boolean);
  if (!paths.length) problems.push(`${id}: 코드가 연결되지 않았습니다`);
  for (const p of paths) if (!existsSync(join(root, p))) problems.push(`${id}: ${p} 파일이 없습니다`);
  if (state === '완료' && !tests) problems.push(`${id}: 테스트가 연결되지 않았습니다`);
}
for (const [id, file] of testIds) if (!linked.has(id)) problems.push(`${id} (${file}) 가 어느 요구사항에도 연결되지 않았습니다`);

console.log(`요구사항 ${rows.length}개: ${[...counts].map(([s, n]) => `${s} ${n}`).join(', ')} / 테스트 ID ${testIds.size}개`);
for (const p of problems) console.error(`- ${p}`);
process.exitCode = problems.length ? 1 : 0;
