import { spawn } from 'node:child_process';
import { createServer, request as httpRequest } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

/** Start Vite's production preview and mount CI project builds at their Pages subpath. */
export async function startPagesPreview({ port = 4176, timeoutMs = 30000 } = {}) {
  const projectPrefix = process.env.GITHUB_ACTIONS === 'true' ? '/Naija-City--10' : '';
  const upstreamPort = projectPrefix ? port + 1 : port;
  const upstreamOrigin = 'http://127.0.0.1:' + upstreamPort;
  const processHandle = spawn(process.execPath, [
    'node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(upstreamPort), '--strictPort'
  ], { stdio: 'ignore' });
  let ready = false;
  const tries = Math.ceil(timeoutMs / 300);
  for (let i = 0; i < tries; i++) {
    try {
      const response = await fetch(upstreamOrigin);
      if (response.ok) { ready = true; break; }
    } catch {}
    if (processHandle.exitCode !== null) throw new Error('Vite production preview exited with ' + processHandle.exitCode);
    await delay(300);
  }
  if (!ready) { processHandle.kill('SIGTERM'); throw new Error('Vite production preview did not start'); }

  let proxy = null;
  const baseUrl = 'http://127.0.0.1:' + port + (projectPrefix ? projectPrefix + '/' : '/');
  if (projectPrefix) {
    proxy = createServer((request, response) => {
      const parsed = new URL(request.url || '/', 'http://local-preview');
      let pathname = parsed.pathname;
      if (pathname === projectPrefix) pathname = '/';
      else if (pathname.startsWith(projectPrefix + '/')) pathname = pathname.slice(projectPrefix.length);
      const forwardedPath = pathname + parsed.search;
      const upstream = httpRequest({
        hostname: '127.0.0.1', port: upstreamPort, method: request.method, path: forwardedPath,
        headers: { ...request.headers, host: '127.0.0.1:' + upstreamPort }
      }, upstreamResponse => {
        response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
      });
      upstream.on('error', error => { if (!response.headersSent) response.writeHead(502); response.end(error.message); });
      request.pipe(upstream);
    });
    await new Promise((resolve, reject) => {
      proxy.once('error', reject);
      proxy.listen(port, '127.0.0.1', resolve);
    });
  }
  try {
    const response = await fetch(baseUrl, { cache: 'no-store' });
    if (!response.ok) throw new Error('Preview base path returned HTTP ' + response.status + ': ' + baseUrl);
  } catch (error) {
    if (proxy) await new Promise(resolve => proxy.close(resolve));
    processHandle.kill('SIGTERM');
    throw error;
  }
  return {
    baseUrl,
    async close() {
      if (proxy) await new Promise(resolve => proxy.close(resolve));
      processHandle.kill('SIGTERM');
    }
  };
}
