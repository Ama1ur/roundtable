import assert from 'node:assert/strict';
import test from 'node:test';
import { localRequest, progressEvent } from './codex-events.js';

test('accepts only a loopback roundtable page with the bridge header', () => {
  const headers = { host: '127.0.0.1:5183', 'x-roundtable-client': 'c71b21b1-cb60-448d-8ed2-ba6283c73ec1' };
  assert.ok(localRequest({ headers, socket: { remoteAddress: '127.0.0.1' } }, 5183));
  assert.equal(localRequest({ headers: { ...headers, origin: 'https://example.com' }, socket: { remoteAddress: '127.0.0.1' } }, 5183), false);
  assert.equal(localRequest({ headers: { ...headers, host: 'example.com:5183' }, socket: { remoteAddress: '127.0.0.1' } }, 5183), false);
  assert.equal(localRequest({ headers, socket: { remoteAddress: '192.168.1.4' } }, 5183), false);
});

test('only publishes project-relative paths and execution status from tools', () => {
  const item = {
    id: 'item', type: 'commandExecution', status: 'completed', aggregatedOutput: 'private file content',
    commandActions: [{ type: 'read', path: '/workspace/docs/DESIGN.md' }, { type: 'read', path: '/outside/.env' }],
  };
  assert.deepEqual(progressEvent(item, '/workspace'), {
    type: 'progress', id: 'item', label: '读取资料', status: 'completed', paths: ['docs/DESIGN.md'],
  });
  assert.equal(progressEvent({ type: 'reasoning' }, '/workspace'), undefined);
});

test('reports real tool durations and the public answer lifecycle', () => {
  const elapsed = progressEvent({ type: 'commandExecution', id: 'read', status: 'completed', durationMs: 34 }, '/workspace', true);
  assert.equal(elapsed.durationMs, 34);
  assert.equal(progressEvent({ type: 'agentMessage', phase: 'commentary' }, '/workspace'), undefined);
  assert.deepEqual(progressEvent({ type: 'agentMessage', id: 'answer', phase: 'final_answer', text: 'answer' }, '/workspace'), {
    type: 'progress', id: 'answer', label: '生成回复', status: 'inProgress', paths: [],
  });
  assert.equal(progressEvent({ type: 'agentMessage', id: 'answer' }, '/workspace', true).status, 'completed');
});
