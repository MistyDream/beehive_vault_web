import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inspectCsv } from '../../src/utils/csv-structure';
import {
  checkAmount,
  checkMonthlyReport,
  checkPersisted,
  checkSources,
  failureDiagnostic,
} from '../e2e/checks.mjs';
import {
  isolatedRun,
  launch,
  postgresConfig,
  readApiResponse,
  webEnvironment,
} from '../e2e/environment.mjs';

describe('MVP browser scenario', () => {
  it('uses the statement headers exposed by the CSV configuration form', () => {
    const csv = readFileSync('test/e2e/statement.csv', 'utf8');
    expect(inspectCsv(csv, 'semicolon')).toEqual({
      headers: ['Date', 'Description', 'Amount'],
    });
    expect(csv.trim().split('\n').slice(1)).toEqual([
      '05/08/2025;Market;-12,50',
    ]);
  });

  it('accepts different decimal scales but rejects rounding and numbers', () => {
    checkAmount('225', '225.00');
    checkAmount('622.2500', '622.25');
    expect(() => checkAmount('622.2501', '622.25')).toThrow();
    expect(() => checkAmount(225, '225.00')).toThrow();
  });

  it('accepts a valid report with exact decimal strings', async () => {
    const response = Response.json({
      income: { total: '300' },
      expenses: { total: '52.75' },
      netFlow: '247.2500',
    });
    const report = await readApiResponse(response, '/monthly-flows/2025-08');
    checkMonthlyReport(report);
  });

  it.each([
    ['null report', Response.json(null)],
    ['malformed JSON', new Response('{')],
    ['missing report', new Response(null, { status: 404 })],
    ['missing section', Response.json({ income: { total: '300' } })],
    [
      'wrong net flow',
      Response.json({
        income: { total: '300' },
        expenses: { total: '52.75' },
        netFlow: '247.24',
      }),
    ],
  ])('reports %s as a functional failure', async (_, response) => {
    const check = async () => {
      const report = await readApiResponse(response, '/monthly-flows/2025-08');
      checkMonthlyReport(report);
    };
    await expect(check().catch(failureDiagnostic)).resolves.toEqual({
      label: 'FUNCTIONAL',
      exitCode: 1,
    });
  });

  it.each([
    ['null collection', null],
    ['null household', [null]],
    ['non-array collection', { length: 1 }],
  ])('rejects a %s before reading household fields', async (_, value) => {
    await expect(checkPersisted(async () => value, 'food')).rejects.toThrow(
      'households',
    );
  });

  it('reports an unavailable service as an environment failure', async () => {
    const response = new Response(null, { status: 503 });
    await expect(
      readApiResponse(response, '/households').catch(failureDiagnostic),
    ).resolves.toEqual({ label: 'ENVIRONMENT', exitCode: 2 });
  });

  it('keeps an interrupted response distinct from malformed JSON', async () => {
    const response = new Response(
      new ReadableStream({
        start(controller) {
          controller.error(new TypeError('Connection closed'));
        },
      }),
    );
    await expect(
      readApiResponse(response, '/households').catch(failureDiagnostic),
    ).resolves.toEqual({ label: 'ENVIRONMENT', exitCode: 2 });
  });

  it('checks both the destination filters and the exact source rows', () => {
    const url = new URL(
      'http://localhost/en/transactions?dateFrom=2025-08-01&dateTo=2025-08-31&nature=expense&categoryId=food',
    );
    const filters = { nature: 'expense', categoryId: 'food' };
    checkSources(url, ['Market'], filters, ['Market']);
    expect(() =>
      checkSources(url, ['Market', 'Rent'], filters, ['Market']),
    ).toThrow();
    url.searchParams.delete('categoryId');
    expect(() => checkSources(url, ['Market'], filters, ['Market'])).toThrow();
  });

  it('overrides both inherited proxy targets with the isolated API', () => {
    const apiBase = 'http://127.0.0.1:51890';
    const env = webEnvironment('http://127.0.0.1:51891', apiBase, {
      NITRO_API_BASE: 'https://other.example',
      NUXT_API_BASE: 'https://another.example',
    });
    expect(env.NITRO_API_BASE).toBe(apiBase);
    expect(env.NUXT_API_BASE).toBe(apiBase);
  });

  it('uses a private Unix socket and removes each successful run', async () => {
    const directories = new Set<string>();
    for (let run = 0; run < 2; run++) {
      await isolatedRun(async (directory: string) => {
        directories.add(directory);
        expect(statSync(directory).mode & 0o077).toBe(0);
        const { data, settings, url } = postgresConfig(directory);
        const connection = new URL(url);
        expect(connection.hostname).toBe('');
        expect(connection.searchParams.get('host')).toBe(data);
        expect(dirname(data)).toBe(directory);
        expect(settings).toContain("listen_addresses = ''");
        expect(settings).toContain(`unix_socket_directories = '${data}'`);
        expect(settings).toContain(
          'port = ' + connection.searchParams.get('port'),
        );
        mkdirSync(data);
        mkdirSync(join(directory, 'chrome'));
      });
    }
    expect(directories.size).toBe(2);
    for (const path of directories) expect(existsSync(path)).toBe(false);
  });

  it('removes the browser profile and unwinds resources on failure', async () => {
    let directory = '';
    const closed: string[] = [];
    await expect(
      isolatedRun(async (root: string, defer: (fn: () => void) => void) => {
        directory = root;
        mkdirSync(join(root, 'chrome'));
        mkdirSync(postgresConfig(root).data);
        expect(existsSync(directory)).toBe(true);
        defer(() => closed.push('database'));
        defer(() => closed.push('server'));
        throw new Error('Failed assertion');
      }),
    ).rejects.toThrow('Failed assertion');
    expect(closed).toEqual(['server', 'database']);
    expect(existsSync(directory)).toBe(false);
  });

  it('continues cleanup and reports both failures if a resource cannot close', async () => {
    let directory = '';
    const failure = new Error('Failed assertion');
    const cleanup = new Error('Failed cleanup');
    await expect(
      isolatedRun(async (root: string, defer: (fn: () => void) => void) => {
        directory = root;
        defer(() => {
          throw cleanup;
        });
        throw failure;
      }),
    ).rejects.toMatchObject({ errors: [failure, cleanup] });
    expect(existsSync(directory)).toBe(false);
  });

  it('waits for a running child to exit before deleting its files', async () => {
    let stopped = false;
    await expect(
      isolatedRun(async (root: string, defer: (fn: () => void) => void) => {
        const child = await launch(defer, process.execPath, [
          '-e',
          'setTimeout(() => {}, 30000)',
        ]);
        child.once('exit', () => {
          stopped = existsSync(root);
        });
        throw new Error('Interrupted journey');
      }),
    ).rejects.toThrow('Interrupted journey');
    expect(stopped).toBe(true);
  });
});
