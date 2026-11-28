import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

export function openCodex(cwd, onEvent) {
  const process = spawn('codex', ['app-server', '--listen', 'stdio://', '--disable', 'apps'], {
    cwd, stdio: ['pipe', 'pipe', 'ignore'],
  });
  const requests = new Map();
  let sequence = 0;
  let closed = false;

  function disconnected() {
    if (closed) return;
    closed = true;
    for (const { fail } of requests.values()) fail(new Error('无法连接本机 Codex，请确认 CLI 已安装并登录。'));
    onEvent({ method: 'bridge/disconnected' });
  }

  process.on('error', disconnected);
  process.stdin.on('error', disconnected);
  process.on('exit', disconnected);
  const lines = createInterface({ input: process.stdout });
  lines.on('line', (line) => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    if (message.method) {
      onEvent(message);
      return;
    }
    const request = requests.get(message.id);
    if (!request) return;
    if (message.error) request.fail(new Error(message.error.message));
    else request.resolve(message.result);
  });

  function send(message) {
    if (!closed) process.stdin.write(JSON.stringify(message) + '\n');
  }

  function call(method, params) {
    if (closed) return Promise.reject(new Error('本机 Codex 已断开。'));
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const settle = (callback) => (value) => {
        clearTimeout(timer);
        requests.delete(id);
        callback(value);
      };
      const fail = settle(reject);
      const timer = setTimeout(() => fail(new Error('本机 Codex 响应超时。')), 20000);
      requests.set(id, { resolve: settle(resolve), fail });
      send({ id, method, params });
    });
  }

  const ready = call('initialize', { clientInfo: { name: 'roundtable_local', version: '0.1.0' } })
    .then(() => send({ method: 'initialized' }));
  return { ready, call, send, close: () => process.kill() };
}
