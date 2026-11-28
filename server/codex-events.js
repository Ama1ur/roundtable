import path from 'node:path';

export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function localRequest(req, port) {
  const { host, origin, 'x-roundtable-client': client } = req.headers;
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    && [`127.0.0.1:${port}`, `localhost:${port}`].includes(host)
    && (!origin || origin === `http://${host}`)
    && typeof client === 'string' && uuid.test(client);
}

export function progressEvent(item, cwd, completed = false) {
  if (item.type === 'webSearch') {
    return { type: 'progress', id: item.id, label: '搜索网页', status: completed ? 'completed' : 'inProgress', paths: [] };
  }
  if (item.type === 'agentMessage' && item.phase !== 'commentary') {
    return { type: 'progress', id: item.id, label: '生成回复', status: completed ? 'completed' : 'inProgress', paths: [] };
  }
  if (item.type !== 'commandExecution') return;
  const actions = item.commandActions ?? [];
  const label = actions.some(({ type }) => type === 'read') ? '读取资料'
    : actions.some(({ type }) => type === 'search' || type === 'listFiles') ? '查找资料'
      : '执行命令';
  const paths = actions.flatMap(({ path: source }) => {
    if (typeof source !== 'string') return [];
    const relative = path.relative(cwd, path.resolve(item.cwd ?? cwd, source));
    return relative && relative !== '..' && !relative.startsWith(`..${path.sep}`) ? [relative] : [];
  });
  const event = { type: 'progress', id: item.id, label, status: item.status, paths: [...new Set(paths)].slice(0, 8) };
  if (Number.isFinite(item.durationMs) && item.durationMs >= 0) event.durationMs = item.durationMs;
  return event;
}
