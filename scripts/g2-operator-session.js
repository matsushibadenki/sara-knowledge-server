import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { stdin, stdout } from 'node:process';
import { bulkArms, operatorPlan, orderCount } from '../apps/api/tests/support/g2-operator-plan.js';
import { readOperatorLogs, report } from './g2-operator-report.js';

const root = resolve(import.meta.dir, '..');
const suite = join(root, 'apps/api/tests/g2-operator-comparison.integration.test.js');
const usage = `Usage:
  bun scripts/g2-operator-session.js start <pseudonym> <order 0-5> <log.jsonl>
  bun scripts/g2-operator-session.js resume <log.jsonl>
  bun scripts/g2-operator-session.js status <log.jsonl>
  bun scripts/g2-operator-session.js rehearse <order 0-5> <log.jsonl>`;

export function inspectOperatorLog(path) {
  const { logs, timingExclusions } = readOperatorLogs([path], { requireCompleteLines: true });
  const [header, ...rows] = logs[0];
  assert.deepEqual(header.arms, bulkArms, 'This launcher uses the bulk-ledger study');
  const result = report(logs, { currency: 'JPY', labor_per_hour: 0, stack_per_hour: 0 }, { timingExclusions });
  const plan = operatorPlan(header.tasks, header.arms, header.order);
  return {
    operator: header.operator, mode: header.mode, order: header.order,
    submitted: rows.length, total_tasks: plan.length, next: plan[rows.length] ?? null,
    correct: Object.values(result.totals).reduce((total, arm) => total + arm.correct, 0),
    timing_exclusions: result.timing_exclusions.length,
    comparable_human_pairs: result.timed_correct_pairs,
    in_progress: existsSync(path + '.in-progress'), locked: existsSync(path + '.lock'),
  };
}

function parseArgs(args) {
  const [command, ...rest] = args;
  if ((command === 'status' || command === 'resume') && rest.length === 1) {
    const path = resolve(rest[0]);
    const progress = inspectOperatorLog(path);
    if (command === 'status') return { command, progress };
    assert(progress.mode === 'human', 'Resume requires a human log');
    return { command, path, progress, id: progress.operator, order: progress.order };
  }
  const human = command === 'start' && rest.length === 3;
  assert(human || (command === 'rehearse' && rest.length === 2), usage);
  const [id, order, path] = human ? rest : ['rehearsal', ...rest];
  assert(/^[a-zA-Z0-9_-]{1,64}$/.test(id), 'Use a pseudonym containing only ASCII letters, numbers, _ or -');
  assert(/^\d$/.test(order) && Number(order) < orderCount(bulkArms), 'Order must be from 0 to 5');
  return { command, id, path: resolve(path), order: Number(order) };
}

function pathForTest(command) {
  return command === 'rehearse' ? 'compares the bulk ledger' : 'records a timed paired session';
}

async function runSession({ path, id, order, command, progress }) {
  const human = command !== 'rehearse';
  if (human) assert(stdin.isTTY && stdout.isTTY, 'Use an interactive terminal for human timing');
  assert(!existsSync(path + '.lock'), 'Session log is locked. Check its owner before resuming.');
  if (command === 'resume' && progress.next === null) {
    console.log('Session complete / 試験は完了済み / 会话已完成');
    return;
  }
  if (command !== 'resume') {
    assert(!existsSync(path) && !existsSync(path + '.in-progress') && !existsSync(path + '.timing-exclusions.json'),
      'Use a new log path, or resume the existing human log');
  }

  const dbContainer = 'sara-g2-operator-pg-' + randomUUID();
  const redisContainer = 'sara-g2-operator-redis-' + randomUUID();
  const password = randomUUID();
  const created = [];
  let child;
  let interrupted = false;
  function interrupt(signal) {
    interrupted = true;
    child?.kill(signal);
  }
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  async function run(argv, options = {}) {
    assert(!interrupted, 'Session interrupted');
    const { capture = false, allowFailure = false, ...spawn } = options;
    child = Bun.spawn(argv, {
      stdin: 'ignore', stdout: capture ? 'pipe' : 'inherit', stderr: allowFailure ? 'ignore' : 'inherit',
      ...spawn,
    });
    try {
      const [code, output] = await Promise.all([
        child.exited, capture ? new Response(child.stdout).text() : Promise.resolve(''),
      ]);
      if (!allowFailure) assert(code === 0, `${argv[0]} ${argv[1]} failed (exit ${code})`);
      return { code, output: output.trim() };
    } finally {
      child = undefined;
    }
  }
  async function start(name, args) {
    // Register each generated name before starting so startup failures also clean up.
    created.push(name);
    await run(['docker', 'run', '--rm', '-d', '--name', name, ...args], { capture: true });
  }
  async function port(name, containerPort) {
    const { output } = await run(['docker', 'port', name, `${containerPort}/tcp`], { capture: true });
    const match = /^127\.0\.0\.1:(\d+)$/.exec(output);
    assert(match, 'Expected a loopback-only Docker port');
    return match[1];
  }
  try {
    await run(['docker', 'info', '--format', '{{.ServerVersion}}'], { capture: true });
    console.log('Preparing isolated PostgreSQL and Redis / 隔離DBとRedisを準備中 / 正在准备隔离数据库及 Redis');
    await start(dbContainer, [
      '-p', '127.0.0.1::5432', '-e', 'POSTGRES_USER=sara', '-e', 'POSTGRES_DB=sara_knowledge',
      '-e', `POSTGRES_PASSWORD=${password}`, '--mount',
      `type=bind,source=${join(root, 'docker/postgres/init')},target=/docker-entrypoint-initdb.d,readonly`,
      'pgvector/pgvector:0.8.7-pg16',
    ]);
    await start(redisContainer, ['-p', '127.0.0.1::6379', 'redis:7-alpine']);

    const deadline = performance.now() + 60_000;
    for (;;) {
      const dbReady = await run(['docker', 'exec', dbContainer, 'pg_isready', '-h', '127.0.0.1',
        '-U', 'sara', '-d', 'sara_knowledge'], { capture: true, allowFailure: true });
      const redisReady = await run(['docker', 'exec', redisContainer, 'redis-cli', 'ping'],
        { capture: true, allowFailure: true });
      if (dbReady.code === 0 && redisReady.output === 'PONG') break;
      assert(performance.now() < deadline, 'Isolated PostgreSQL or Redis did not become ready');
      await Bun.sleep(500);
    }
    const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'TERM']
      .flatMap((key) => process.env[key] === undefined ? [] : [[key, process.env[key]]]));
    Object.assign(env, {
      DATABASE_URL: `postgresql://sara:${password}@127.0.0.1:${await port(dbContainer, 5432)}/sara_knowledge`,
      REDIS_URL: `redis://127.0.0.1:${await port(redisContainer, 6379)}`,
      JWT_SECRET: randomUUID(), ADMIN_EMAIL: 'admin@example.com', ADMIN_PASSWORD: randomUUID(),
      G2_OPERATOR_SUITE: 'bulk-ledger', G2_OPERATOR_ORDER: String(order),
      ...(human
        ? { G2_OPERATOR_ID: id, G2_OPERATOR_LOG: path, G2_OPERATOR_RESUME: command === 'resume' ? '1' : '0' }
        : { RUN_INTEGRATION: '1', G2_OPERATOR_SMOKE_ID: `${id}-${order}`, G2_OPERATOR_SMOKE_LOG: path }),
    });
    const cwd = join(root, 'apps/api');
    await run([process.execPath, '--no-env-file', 'src/db/migrate.js'], { cwd, env, capture: true });
    await run([process.execPath, '--no-env-file', 'src/db/seed.js'], { cwd, env, capture: true });
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    console.log('Log / ログ / 日志:', path);
    await run([process.execPath, '--no-env-file', 'test', suite, '-t', pathForTest(command)],
      { cwd: root, env, stdin: human ? 'inherit' : 'ignore' });
  } catch (error) {
    if (!interrupted) throw error;
    console.log('Session stopped / 試験を中断しました / 会话已停止');
  } finally {
    // Docker owns only containers named for this invocation.
    const failures = await Promise.all(created.map(async (name) => {
      const proc = Bun.spawn(['docker', 'rm', '-fv', name], { stdout: 'ignore', stderr: 'ignore' });
      if (await proc.exited === 0) return null;
      const inspect = Bun.spawn(['docker', 'container', 'inspect', name], { stdout: 'ignore', stderr: 'ignore' });
      return await inspect.exited === 0 ? name : null;
    }));
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
    if (failures.some(Boolean)) throw new Error('Isolated container cleanup failed: ' + failures.filter(Boolean).join(', '));
  }
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === '--help') console.log(usage);
    else {
      const options = parseArgs(args);
      if (options.command === 'status') console.log(JSON.stringify(options.progress, null, 2));
      else await runSession(options);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
