/**
 * Enma in an ordinary browser, for people without the Claude app: node serve.mjs, then open the address it prints.
 * It stands in for the few desktop features the window uses. No Gmail, dictation, tray or notifications here.
 * Only this computer can reach it, and it refuses requests that other web pages try to send.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.ENMA_DATA || path.join(HERE, 'data');
const PORT = +process.env.PORT || 4178;
const HOSTS = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];

const SHIM = `<style>#mic,#check,.rail .orb{cursor:default}#mic,#check{display:none}</style>
<script>
(() => {
  const no = async () => {};
  const desktop = {
    fs: { readFile: async (p) => { const r = await fetch('/thumb?id=' + encodeURIComponent(p.split('\\\\').pop())); if (!r.ok) throw new Error('none'); return r.text(); } },
    childProcess: {
      exec: async (line, { input }) => ({ stdout: await (await fetch('/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ command: line.split(' ').pop(), input }) })).text() }),
    },
    os: { homedir: async () => '' }, permissions: { state: async () => 'granted' },
    app: { dock: { setIcon: no } }, window: { setOptions: no, show: no }, tray: { set: no }, globalShortcut: { register: no }, notification: { show: no },
  };
  window.claude = { use: async (name) => (name === 'desktop' ? desktop : null) };
})();
</script>`;

const send = (res, code, type, body) => { res.writeHead(code, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store' }); res.end(body); };

http.createServer((req, res) => {
  if (!HOSTS.includes(req.headers.host)) return send(res, 403, 'text/plain', 'Refused');
  const url = new URL(req.url, 'http://' + req.headers.host);
  if (req.method === 'GET' && url.pathname === '/') {
    const page = fs.readFileSync(path.join(HERE, 'app', 'index.html'), 'utf8');
    return send(res, 200, 'text/html', page.replace('<script type="module">', () => SHIM + '\n<script type="module">'));
  }
  if (req.method === 'GET' && url.pathname === '/thumb') {
    const file = url.searchParams.get('id') || '';
    if (!/^[\w-]{11}\.jpg$/.test(file)) return send(res, 404, 'text/plain', '');
    try { return send(res, 200, 'text/plain', fs.readFileSync(path.join(DATA, 'thumbs', file)).toString('base64')); } catch { return send(res, 404, 'text/plain', ''); }
  }
  if (req.method === 'POST' && url.pathname === '/run') {
    if (req.headers.origin !== 'http://' + req.headers.host || req.headers['content-type'] !== 'application/json') return send(res, 403, 'text/plain', 'Refused');
    let body = '';
    req.setEncoding('utf8').on('data', (d) => { body += d; if (body.length > 1e6) req.destroy(); }).on('end', () => {
      let command, input;
      try { ({ command, input = '' } = JSON.parse(body)); } catch { return send(res, 400, 'text/plain', 'Bad request'); }
      if (!/^[a-z-]{2,20}$/.test(command)) return send(res, 400, 'text/plain', 'Bad request');
      const child = execFile(process.execPath, [path.join(HERE, 'enma.mjs'), command], { cwd: HERE, maxBuffer: 2e7, timeout: 540000 }, (e, out, err) => send(res, 200, 'application/json', out || JSON.stringify({ ok: false, error: String(err || e?.message).slice(0, 200) })));
      child.stdin.end(input);
    });
    return;
  }
  send(res, 404, 'text/plain', 'Not found');
}).listen(PORT, '127.0.0.1', () => console.log(`Enma is at http://127.0.0.1:${PORT}`));
