import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { appendFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function isolatedRun(run) {
  const directory = await mkdtemp(resolve(tmpdir(), 'vault-'));
  const cleanup = [
    () => rm(directory, { recursive: true, force: true, maxRetries: 3 }),
  ];
  const errors = [];
  try {
    await run(directory, (close) => cleanup.push(close));
  } catch (error) {
    errors.push(error);
  }
  const failures = errors.length;
  for (const close of cleanup.reverse()) {
    try {
      await close();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > failures) {
    throw new AggregateError(errors, 'Cleanup failed');
  }
  if (failures) throw errors[0];
}

const host = '127.0.0.1';

async function availableAddress() {
  const server = createServer().listen(0, host);
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return host + ':' + port;
}

export async function launch(defer, command, args, options = {}) {
  const child = spawn(command, args, { stdio: 'inherit', ...options });
  await once(child, 'spawn');
  defer(async () => {
    if (child.exitCode !== null || child.signalCode) return;
    const exited = once(child, 'exit');
    child.kill();
    const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
    try {
      await exited;
    } finally {
      clearTimeout(timer);
    }
  });
  return child;
}

async function ready(child, url, signal) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    if (child.exitCode !== null || child.signalCode) break;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(1500),
    }).catch(() => null);
    await response?.body?.cancel();
    if (response?.ok) return;
    await delay(150, undefined, { signal });
  }
  throw new Error('Service unavailable at ' + url);
}

export function postgresConfig(directory) {
  const data = join(directory, 'pg');
  // With TCP disabled the port only identifies the socket inside this cluster.
  const port = String(randomInt(49152, 65536));
  const query = new URLSearchParams({ host: data, port, user: 'vault_mvp' });
  const settings = [
    "listen_addresses = ''",
    `unix_socket_directories = '${data.replaceAll("'", "''")}'`,
    'unix_socket_permissions = 0700',
    'port = ' + port,
  ].join('\n');
  return { data, settings, url: 'postgres:///postgres?' + query };
}

async function startPostgres(directory, defer) {
  const { data, settings, url } = postgresConfig(directory);
  const log = join(directory, 'postgres.log');
  console.log('Initializing PostgreSQL in ' + data);
  execFileSync(
    'initdb',
    [
      '-D',
      data,
      '--username=vault_mvp',
      '--auth-local=trust',
      '--auth-host=reject',
      '--locale=C',
      '--encoding=UTF8',
      '--no-sync',
    ],
    { stdio: 'inherit' },
  );
  const version = await readFile(join(data, 'PG_VERSION'), 'utf8');
  if (version.trim() !== '18') throw new Error('PostgreSQL 18 required');
  await appendFile(join(data, 'postgresql.conf'), '\n' + settings + '\n');

  const control = (...args) =>
    execFileSync('pg_ctl', ['-D', data, '-w', ...args], { stdio: 'inherit' });
  // A startup timeout can leave a running server behind.
  const pidFile = join(data, 'postmaster.pid');
  defer(() => {
    if (!existsSync(pidFile)) return;
    try {
      control('stop', '-m', 'fast', '-t', '10');
    } catch (error) {
      // This disposable cluster will never be reopened after shutdown.
      if (existsSync(pidFile)) control('stop', '-m', 'immediate');
      throw error;
    }
  });
  try {
    control('start', '-l', log);
  } catch (error) {
    if (existsSync(log)) console.error(await readFile(log, 'utf8'));
    throw error;
  }
  return url;
}

export function webEnvironment(origin, apiBase, inherited = process.env) {
  return {
    ...inherited,
    NITRO_HOST: host,
    NITRO_PORT: new URL(origin).port,
    // Nitro checks its own prefix before the Nuxt fallback.
    NITRO_API_BASE: apiBase,
    NUXT_API_BASE: apiBase,
  };
}

export async function readApiResponse(response, path) {
  const status = path + ' HTTP ' + response.status;
  if (response.status >= 500 || response.status === 0) throw new Error(status);
  assert.equal(response.status, 200, status);
  const body = await response.text();
  try {
    return JSON.parse(body);
  } catch {
    assert.fail('Invalid JSON from ' + path);
  }
}

export async function services(directory, defer, signal) {
  signal.throwIfAborted();
  const databaseUrl = await startPostgres(directory, defer);
  signal.throwIfAborted();
  const address = await availableAddress();
  const api = await launch(
    defer,
    process.env.VAULT_API_BIN ??
      '../beehive_vault_api/target/debug/beehive_vault_api',
    [],
    {
      env: {
        ...process.env,
        APP_BIND_ADDRESS: address,
        DATABASE_URL: databaseUrl,
      },
    },
  );
  const apiBase = 'http://' + address;
  await ready(api, apiBase + '/readyz', signal);

  const origin = 'http://' + (await availableAddress());
  const web = await launch(
    defer,
    process.execPath,
    ['.output/server/index.mjs'],
    { env: webEnvironment(origin, apiBase) },
  );
  await ready(web, origin + '/en', signal);

  async function get(path) {
    const response = await fetch(origin + '/api' + path, {
      signal: AbortSignal.timeout(5000),
    });
    return readApiResponse(response, path);
  }

  const households = await get('/households');
  assert.ok(Array.isArray(households), 'Expected an array at /households');
  if (households.length) {
    throw new Error('Expected an empty household list before starting');
  }
  return { origin, get };
}
