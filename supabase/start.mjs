// Local development only. Run pnpm auth:start or, for an already running stack,
// node supabase/start.mjs --demo-only from the workspace root.
import { execFile } from 'node:child_process';
import { constants, mkdir, mkdtemp, open, readFile, rm } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { parseEnv, promisify } from 'node:util';
import { configureDemo, localUrl, SetupError } from './local-demo.mjs';

const run = promisify(execFile);
const project = 'usagoals-labs';
const envFile = 'apps/gateway/.env.local';
const skip =
  'realtime,storage-api,imgproxy,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor';

// Docker Desktop can ignore the bridge network's default bind address. Use
// an explicit loopback address for each published port. This private Unix
// socket exists only while the local CLI runs, without changing Docker settings.
function localDocker(socketPath) {
  const server = createServer(async (req, res) => {
    try {
      const { method, url, headers } = req;
      let body;
      if (method === 'POST' && url.includes('/containers/create')) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const config = JSON.parse(Buffer.concat(chunks));
        for (const ports of Object.values(config.HostConfig?.PortBindings ?? {})) {
          for (const port of ports) port.HostIp = '127.0.0.1';
        }
        body = JSON.stringify(config);
        delete headers['transfer-encoding'];
        headers['content-length'] = String(Buffer.byteLength(body));
      }
      const upstream = request(
        { socketPath, method, path: url, headers, agent: false },
        (response) => {
          res.writeHead(response.statusCode, response.headers);
          // Docker waits for the /wait headers before starting the container.
          // The response body only arrives after the container exits.
          res.flushHeaders();
          response.pipe(res);
        },
      );
      upstream.on('error', () => res.destroy());
      if (body) upstream.end(body);
      else req.pipe(upstream);
    } catch {
      res.destroy();
    }
  });
  // Docker exec switches protocols to stream command output.
  server.on('upgrade', (req, socket, head) => {
    const upstream = connect(socketPath, () => {
      upstream.write(req.method + ' ' + req.url + ' HTTP/1.1\r\n');
      for (let i = 0; i < req.rawHeaders.length; i += 2)
        upstream.write(req.rawHeaders[i] + ': ' + req.rawHeaders[i + 1] + '\r\n');
      upstream.write('\r\n');
      upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });
  return server;
}

async function startDocker(docker) {
  const dir = await mkdtemp('/tmp/usagoals-auth-');
  const socket = dir + '/docker.sock';
  const server = localDocker(docker.slice('unix://'.length));
  await new Promise((resolve, reject) => server.once('error', reject).listen(socket, resolve));
  console.log('Starting local Supabase Auth and the development inbox…');
  try {
    const args = ['exec', 'supabase', 'start', '--exclude', skip, '-o', 'json'];
    await run('pnpm', args, {
      env: { ...process.env, DOCKER_HOST: 'unix://' + socket },
      maxBuffer: 16777216,
    });
  } finally {
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
}

async function start() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--demo-only'))
    throw new SetupError('Usage: node supabase/start.mjs [--demo-only]');
  const current = await readFile(envFile, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const values = parseEnv(current);
  if ((values.SUPABASE_URL || values.SUPABASE_PUBLISHABLE_KEY) && values.SUPABASE_URL !== localUrl)
    throw new SetupError('Existing Auth settings are not local. Preserving ' + envFile);
  const docker =
    process.env.DOCKER_HOST ||
    (
      await run('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'])
    ).stdout.trim();
  if (!docker.startsWith('unix:///'))
    throw new SetupError('Start Docker locally using a Unix socket.');
  if (!args.length) await startDocker(docker);
  const status = await run('pnpm', ['exec', 'supabase', 'status', '-o', 'json']);
  for (const name of ['db', 'kong', 'inbucket']) {
    const { stdout } = await run('docker', ['port', 'supabase_' + name + '_' + project]);
    if (
      !stdout.trim() ||
      !stdout
        .trim()
        .split('\n')
        .every((row) => row.includes(' -> 127.0.0.1:'))
    )
      throw new SetupError(
        'Supabase ports are not loopback-only. Stop this project and restart with pnpm auth:start.',
      );
  }
  await configureDemo(JSON.parse(status.stdout), current, async (next) => {
    await mkdir('apps/gateway', { recursive: true });
    const file = await open(
      envFile,
      constants.O_RDWR | constants.O_CREAT | constants.O_NOFOLLOW,
      0o600,
    );
    try {
      if ((await file.stat()).nlink !== 1 || (await file.readFile('utf8')) !== current)
        throw new SetupError('The gateway environment changed. Check its contents and retry.');
      await file.chmod(0o600);
      if (current !== next) {
        const bytes = Buffer.from(next);
        await file.write(bytes, 0, bytes.length, 0);
        await file.truncate(bytes.length);
      }
    } finally {
      await file.close();
    }
  });
  console.log('Auth is ready. Local test inbox: http://127.0.0.1:54324');
}

start().catch((error) => {
  // CLI output can contain local database credentials and service-role keys.
  console.error(
    error instanceof SetupError
      ? error.message
      : 'Local Auth setup failed. Check Docker and the local Supabase stack.',
  );
  process.exitCode = 1;
});
