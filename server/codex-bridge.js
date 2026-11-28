import { openCodex } from './codex-rpc.js';
import { localRequest, progressEvent, uuid } from './codex-events.js';

const api = '/api/local-codex';
const model = process.env.ROUNDTABLE_CODEX_MODEL || 'gpt-6.1-sol';
const draftScope = /^[a-z0-9-]{1,80}$/i;
const MAX_BODY = 32_768;

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function readBody(req) {
  if (req.headers['content-type'] !== 'application/json') throw new Error('请求格式错误。');
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length <= MAX_BODY) chunks.push(chunk);
  }
  if (length > MAX_BODY) throw new Error('请求内容过长。');
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function safeError(error) {
  const message = error?.message ?? '';
  if (/^无法连接本机 Codex|^本机 Codex|^所选会话|^这个会话暂无/.test(message)) return message;
  if (/model.*(?:unsupported|not supported|does not support)|not supported.*model/i.test(message)) {
    return '当前 Codex 账号不支持所用模型。可在启动圆桌时设置 ROUNDTABLE_CODEX_MODEL。';
  }
  if (/unauthenticated|unauthorized|not logged in|authentication required/i.test(message)) {
    return '请先使用 codex login 登录本机 Codex。';
  }
  return '本机 Codex 请求失败，请稍后重试。';
}

function defaultDecision(rpc, { id, method }) {
  if (method === 'item/permissions/requestApproval') {
    rpc.send({ id, result: { permissions: {}, scope: 'turn' } });
  } else if (method === 'mcpServer/elicitation/request') {
    rpc.send({ id, result: { action: 'decline', content: null } });
  } else if (method === 'item/fileChange/requestApproval' || method === 'item/commandExecution/requestApproval') {
    rpc.send({ id, result: { decision: 'decline' } });
  } else {
    rpc.send({ id, error: { code: -32601, message: 'Request unavailable in Roundtable' } });
  }
}

export function codexBridge() {
  return {
    name: 'roundtable-local-codex',
    configureServer(vite) {
      const cwd = vite.config.root;
      const port = vite.config.server.port;
      const runs = new Map();
      const branches = new Map();
      let connection;

      function sendEvent(run, event) {
        if (!run.res.destroyed && !run.res.writableEnded) run.res.write(JSON.stringify(event) + '\n');
      }

      function finish(run, status, error) {
        if (runs.get(run.id) !== run) return;
        runs.delete(run.id);
        clearTimeout(run.timer);
        const hadRunningCommand = [...run.runningCommands].some((id) => !run.blockedCommands.has(id));
        sendEvent(run, {
          type: 'done', status, error, hadRunningCommand,
          cancelledApprovals: status === 'interrupted' ? [...run.blockedCommands] : [],
        });
        run.res.end();
      }

      function stop(run) {
        run.stopping = true;
        if (!run.turnId) return Promise.resolve();
        if (!run.interrupt) {
          run.interrupt = run.rpc.call('turn/interrupt', { threadId: run.threadId, turnId: run.turnId })
            .catch((error) => {
              run.interrupt = null;
              run.stopping = false;
              throw error;
            });
        }
        return run.interrupt;
      }

      function onEvent(rpc, message) {
        if (message.method === 'bridge/disconnected') {
          if (connection === rpc) connection = undefined;
          branches.clear();
          for (const run of runs.values()) {
            if (run.rpc === rpc) finish(run, 'failed', '本机 Codex 已断开。');
          }
          return;
        }
        const { method, params: p = {} } = message;
        const run = [...runs.values()].find((candidate) => candidate.rpc === rpc && candidate.threadId === p.threadId);
        const isRequest = Object.hasOwn(message, 'id');
        if (!run || (p.turnId && run.turnId && p.turnId !== run.turnId)) {
          if (isRequest) defaultDecision(rpc, message);
          return;
        }

        if (method === 'turn/started' && (!run.turnId || run.turnId === p.turn.id)) {
          run.turnId = p.turn.id;
          sendEvent(run, { type: 'turnStarted' });
        }
        if (isRequest) {
          if (method === 'item/commandExecution/requestApproval') run.blockedCommands.add(p.itemId);
          if (method !== 'item/commandExecution/requestApproval' || !p.command || p.networkApprovalContext || run.stopping || run.res.destroyed) {
            defaultDecision(rpc, message);
            return;
          }
          const key = String(message.id);
          run.approvals.set(key, { id: message.id, itemId: p.itemId });
          sendEvent(run, {
            type: 'approval', id: key, itemId: p.itemId, command: p.command, cwd: p.cwd, reason: p.reason,
          });
          return;
        }

        if (method === 'serverRequest/resolved') {
          const id = String(p.requestId);
          run.approvals.delete(id);
          sendEvent(run, { type: 'approvalResolved', id });
        }

        if (method === 'item/commandExecution/outputDelta' && p.delta && !run.reportedOutput.has(p.itemId)) {
          run.reportedOutput.add(p.itemId);
          sendEvent(run, { type: 'toolOutput', id: p.itemId });
        }

        if (method === 'item/started' || method === 'item/completed') {
          const item = p.item;
          if (item.type === 'agentMessage' && item.phase === 'commentary') run.commentary.add(item.id);
          if (item.type === 'agentMessage' && method === 'item/completed' && !run.commentary.has(item.id)) {
            sendEvent(run, { type: 'message', id: item.id, text: item.text });
          }
          if (item.type === 'commandExecution') {
            if (method === 'item/started') run.runningCommands.add(item.id);
            else {
              run.runningCommands.delete(item.id);
              run.blockedCommands.delete(item.id);
            }
          }
          const event = run.commentary.has(item.id) ? undefined : progressEvent(item, cwd, method === 'item/completed');
          if (event) sendEvent(run, event);
        }

        if (method === 'item/agentMessage/delta' && !run.commentary.has(p.itemId)) {
          sendEvent(run, { type: 'delta', id: p.itemId, text: p.delta });
        }

        if (method === 'turn/completed' && p.turn.id === run.turnId) {
          finish(run, p.turn.status, p.turn.status === 'failed' ? safeError(p.turn.error) : undefined);
        }
      }

      async function getConnection() {
        if (!connection) {
          const rpc = openCodex(cwd, (event) => onEvent(rpc, event));
          connection = rpc;
        }
        const rpc = connection;
        await rpc.ready;
        return rpc;
      }

      async function list(rpc) {
        const filters = { cwd, limit: 100, sortKey: 'updated_at' };
        const indexed = await rpc.call('thread/list', { ...filters, useStateDbOnly: true });
        const result = indexed.data.length ? indexed : await rpc.call('thread/list', filters);
        return result.data.filter((thread) => !thread.ephemeral && thread.cwd === cwd).map((thread) => ({
          id: thread.id,
          title: thread.name?.trim() || '未命名会话',
          updatedAt: thread.updatedAt,
        }));
      }

      async function openBranch(run, body) {
        const existing = branches.get(run.branchKey);
        if (existing) return existing;
        const { thread } = await run.rpc.call('thread/read', { threadId: body.source });
        if (thread.cwd !== cwd || thread.ephemeral) throw new Error('所选会话不在圆桌项目中。');
        let cursor;
        let lastCompleted;
        do {
          const history = await run.rpc.call('thread/turns/list', { threadId: thread.id, limit: 20, cursor, itemsView: 'notLoaded' });
          lastCompleted = history.data.find((turn) => turn.status === 'completed');
          cursor = history.nextCursor;
        } while (!lastCompleted && cursor && !run.stopping);
        if (run.stopping) return;
        if (!lastCompleted) throw new Error('这个会话暂无已完成的回合，请选择另一条会话。');
        const result = await run.rpc.call('thread/fork', {
          threadId: thread.id, lastTurnId: lastCompleted.id, ephemeral: true, excludeTurns: true,
          cwd, model, sandbox: 'read-only', approvalPolicy: 'untrusted', approvalsReviewer: 'user',
        });
        if (!run.stopping) branches.set(run.branchKey, result.thread.id);
        return result.thread.id;
      }

      async function start(res, client, body) {
        if (typeof body.id !== 'string' || !uuid.test(body.id) || typeof body.source !== 'string' || !uuid.test(body.source)
          || typeof body.room !== 'string'
          || !draftScope.test(body.room) || typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 8000) {
          return json(res, 400, { error: '请选择会话并输入不超过 8000 字的提问。' });
        }
        if (runs.has(body.id) || [...runs.values()].some((run) => run.client === client)) {
          return json(res, 409, { error: '这页已有正在运行的 Codex，请先完成或停止该回复。' });
        }

        const run = {
          id: body.id, client, res, rpc: null, approvals: new Map(), commentary: new Set(),
          branchKey: `${client}:${body.room}:${body.source}`,
          runningCommands: new Set(), blockedCommands: new Set(), reportedOutput: new Set(), stopping: false,
        };
        runs.set(run.id, run);
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        res.flushHeaders();
        res.on('close', () => {
          if (!res.writableEnded) stop(run).catch(() => {});
        });
        run.timer = setTimeout(() => {
          branches.delete(run.branchKey);
          stop(run).catch(() => {});
          finish(run, 'failed', '本机 Codex 等待超时，已请求停止本次回复。');
        }, 5 * 60_000);

        try {
          run.rpc = await getConnection();
          if (run.stopping) return finish(run, 'interrupted');
          run.threadId = await openBranch(run, body);
          if (run.stopping) return finish(run, 'interrupted');
          const { turn } = await run.rpc.call('turn/start', {
            threadId: run.threadId,
            input: [{ type: 'text', text: body.prompt.trim(), text_elements: [] }],
            model,
          });
          run.turnId = turn.id;
          if (run.stopping && runs.has(run.id)) await stop(run);
        } catch (error) {
          finish(run, run.stopping ? 'interrupted' : 'failed', run.stopping ? undefined : safeError(error));
        }
      }

      vite.httpServer?.once('close', () => connection?.close());
      vite.middlewares.use(async (req, res, next) => {
        const pathname = req.url?.split('?')[0];
        if (!pathname?.startsWith(`${api}/`)) return next();
        if (!localRequest(req, port)) return json(res, 403, { error: '仅圆桌的本机页面可以连接 Codex。' });
        const client = req.headers['x-roundtable-client'];
        try {
          if (req.method === 'GET' && pathname === `${api}/threads`) {
            return json(res, 200, { threads: await list(await getConnection()), model });
          }
          if (req.method !== 'POST') return json(res, 404, { error: '本机 Codex 接口不存在。' });
          let body;
          try { body = await readBody(req); } catch { return json(res, 400, { error: '请求内容无效。' }); }
          if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, { error: '请求内容无效。' });
          if (pathname === `${api}/turns`) return await start(res, client, body);
          const run = runs.get(body.id);
          if (!run || run.client !== client) return json(res, 404, { error: '该回复已经结束或不存在。' });
          if (pathname === `${api}/stop`) {
            await stop(run);
          } else if (pathname === `${api}/approval`) {
            const approval = run.approvals.get(body.requestId);
            if (run.stopping || !approval || !['accept', 'decline'].includes(body.decision)) {
              return json(res, 409, { error: '这条授权请求已结束或无效。' });
            }
            run.approvals.delete(body.requestId);
            if (body.decision === 'accept') run.blockedCommands.delete(approval.itemId);
            run.rpc.send({ id: approval.id, result: { decision: body.decision } });
          } else {
            return json(res, 404, { error: '本机 Codex 接口不存在。' });
          }
          return json(res, 200, { ok: true });
        } catch (error) {
          return json(res, 502, { error: safeError(error) });
        }
      });
    },
  };
}
