import { REBOOT_TESTS } from './xiangqinReboot.test';
import { TESTS } from './xiangqinRedesign.test';

async function main() {
  const onlyReboot = process.argv.includes('--reboot-only');
  const suite = onlyReboot ? REBOOT_TESTS : [...TESTS, ...REBOOT_TESTS];
  let passed = 0;
  let failed = 0;
  for (const t of suite) {
    try {
      await t.run();
      console.log(`PASS [${t.id}]: ${t.name}`);
      passed++;
    } catch (err) {
      console.log(`FAIL [${t.id}]: ${t.name}`);
      console.log(`  -> ${(err as Error)?.message ?? String(err)}`);
      failed++;
    }
  }
  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

void main();
