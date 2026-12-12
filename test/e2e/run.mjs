import { AssertionError } from 'node:assert';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { browser } from './browser.mjs';
import { isolatedRun, services } from './environment.mjs';
import { journey } from './journey.mjs';

const stop = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => stop.abort(new Error(signal)));
}

for (const viewport of [
  { width: 1440, height: 900, mobile: false },
  { width: 390, height: 844, mobile: true },
]) {
  const size = viewport.width + 'x' + viewport.height;
  console.log('Starting ' + size);
  try {
    await access('.output/server/index.mjs');
    await access('test/e2e/statement.csv');
    await isolatedRun(async (directory, defer) => {
      const { origin, get } = await services(directory, defer, stop.signal);
      stop.signal.throwIfAborted();
      const profile = join(directory, 'chrome');
      const page = await browser(profile, defer, origin, viewport, stop.signal);
      try {
        await journey(page, get);
      } catch (error) {
        // Check transport again before reporting a missing UI as a regression.
        stop.signal.throwIfAborted();
        await get('/households');
        throw error;
      }
    });
    stop.signal.throwIfAborted();
    console.log('PASS ' + size);
  } catch (error) {
    const functional = error instanceof AssertionError;
    process.exitCode = functional ? 1 : 2;
    console.error(functional ? 'FUNCTIONAL' : 'ENVIRONMENT', size, error);
    break;
  }
}
