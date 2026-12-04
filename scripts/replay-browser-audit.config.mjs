import local from '../tests/e2e/playwright.ci.config.js';
import { fileURLToPath } from 'node:url';

export default {
  ...local,
  testDir: fileURLToPath(new URL('.', import.meta.url)),
  testMatch: ['replay-browser-audit.spec.mjs'],
  outputDir: fileURLToPath(new URL('../tmp/replay-browser-audit', import.meta.url)),
  workers: 1,
};
