const endpoint = '/api/local-codex';
let clientId;

async function request(path, body, signal) {
  clientId ??= crypto.randomUUID();
  const headers = { 'X-Roundtable-Client': clientId };
  const options = { headers, signal };
  if (body) {
    headers['Content-Type'] = 'application/json';
    options.method = 'POST';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(endpoint + path, options);
  if (!response.ok || !response.headers.get('content-type')?.includes(path === '/turns' ? 'application/x-ndjson' : 'application/json')) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || '本机 Codex 服务不可用，请用 npm run dev 启动圆桌。');
  }
  return response;
}

export async function listCodexThreads() {
  try {
    return await (await request('/threads', undefined, AbortSignal.timeout(15000))).json();
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('读取本机 Codex 会话超时，请重试。');
    throw error;
  }
}

export async function streamCodexTurn(body, onEvent) {
  const response = await request('/turns', body);
  const stream = response.body.pipeThrough(new TextDecoderStream());
  let remaining = '';
  let finished = false;
  for await (const chunk of stream) {
    const lines = (remaining + chunk).split('\n');
    remaining = lines.pop();
    for (const line of lines) {
      if (!line) continue;
      const event = JSON.parse(line);
      if (event.type === 'done') finished = true;
      onEvent(event);
    }
  }
  if (!finished) throw new Error('本机 Codex 连接中断，请重试。');
}

export const stopCodexTurn = (id) => request('/stop', { id });
export const answerCodexApproval = (id, requestId, decision) => request('/approval', { id, requestId, decision });
