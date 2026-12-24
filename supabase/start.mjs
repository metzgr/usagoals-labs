// Local development only. Run from the workspace root with pnpm auth:start.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { parseEnv, promisify } from 'node:util';

const run = promisify(execFile);
const project = 'usagoals-labs';
const localUrl = 'http://127.0.0.1:54321';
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

async function start() {
  const current = await readFile(envFile, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const values = parseEnv(current);
  if ((values.SUPABASE_URL || values.SUPABASE_PUBLISHABLE_KEY) && values.SUPABASE_URL !== localUrl)
    throw new Error('Existing Auth settings are not local. Preserving ' + envFile);
  const docker =
    process.env.DOCKER_HOST ||
    (
      await run('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'])
    ).stdout.trim();
  if (!docker.startsWith('unix:///')) throw new Error('Start Docker locally using a Unix socket.');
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
  const status = await run('pnpm', ['exec', 'supabase', 'status', '-o', 'json']);
  const { API_URL, PUBLISHABLE_KEY } = JSON.parse(status.stdout);
  if (API_URL !== localUrl || !PUBLISHABLE_KEY)
    throw new Error('Unexpected local Supabase settings.');
  for (const name of ['db', 'kong', 'inbucket']) {
    const { stdout } = await run('docker', ['port', 'supabase_' + name + '_' + project]);
    if (
      !stdout.trim() ||
      !stdout
        .trim()
        .split('\n')
        .every((row) => row.includes(' -> 127.0.0.1:'))
    )
      throw new Error(
        'Supabase ports are not loopback-only. Stop this project and restart with pnpm auth:start.',
      );
  }
  await mkdir('apps/gateway', { recursive: true });
  const keep = current.replace(/^(?:SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY)=.*\n?/gm, '').trimEnd();
  const next =
    (keep ? keep + '\n' : '') +
    'SUPABASE_URL=' +
    API_URL +
    '\nSUPABASE_PUBLISHABLE_KEY=' +
    PUBLISHABLE_KEY +
    '\n';
  if (current !== next) await writeFile(envFile, next, { mode: 0o600 });
  console.log('Auth is ready. Local test inbox: http://127.0.0.1:54324');
}

start().catch((error) => {
  // CLI output can contain local database credentials and service-role keys.
  console.error(error.cmd ? 'Local service command failed: ' + error.cmd : error.message);
  process.exitCode = 1;
});
