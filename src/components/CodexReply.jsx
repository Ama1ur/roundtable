import { useEffect, useState } from 'react';
import { answerCodexApproval, stopCodexTurn } from '../services/localCodex.js';
import { useStore } from '../store.jsx';

const progressStatus = {
  completed: '已完成',
  failed: '执行失败',
  declined: '已拒绝',
  approvalCancelled: '授权已取消',
};

function formatElapsed(ms) {
  if (ms < 1000) return '不到 1 秒';
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} 分 ${seconds % 60} 秒` : `${seconds} 秒`;
}

export default function CodexReply({ convId, item, renderDraft }) {
  const { dispatch } = useStore();
  const [answering, setAnswering] = useState(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!item.pending) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [item.pending]);
  const elapsed = (since, until = item.finishedAt ?? now) =>
    since == null ? undefined : formatElapsed(Math.max(0, until - since));
  const target = { convId, itemId: item.id };
  const reply = item.messages.map(({ text }) => text).join('\n\n');
  const update = (patch) => dispatch({ type: 'AI_UPDATE', ...target, patch });

  async function stop() {
    update({ stopping: true, actionError: null });
    try {
      await stopCodexTurn(item.id);
    } catch (error) {
      update({ stopping: false, actionError: error.message });
    }
  }

  async function decide(id, decision) {
    setAnswering(id);
    update({ actionError: null });
    try {
      await answerCodexApproval(item.id, id, decision);
    } catch (error) {
      setAnswering(null);
      update({ actionError: error.message });
    }
  }

  function activityStatus(activity) {
    const approval = item.approvals.find((entry) => entry.itemId === activity.id);
    if (approval) return { label: '等待授权', time: elapsed(approval.at) };
    if (activity.status === 'inProgress') {
      if (!item.pending) return { label: '结束状态未确认' };
      const label = activity.label === '生成回复' ? '正在生成'
        : activity.outputReceived ? '已收到工具输出' : '等待工具结果';
      return { label, time: elapsed(activity.resumedAt ?? activity.startedAt) };
    }
    const time = activity.status === 'declined' || activity.status === 'approvalCancelled' ? undefined
      : activity.durationMs != null ? formatElapsed(activity.durationMs)
        : elapsed(activity.resumedAt ?? activity.startedAt, activity.finishedAt);
    return { label: progressStatus[activity.status] ?? activity.status, time };
  }

  const progressLabel = item.stopping && item.pending ? '正在停止本次回复'
    : item.approvals.length ? '等待你授权'
      : item.pending ? item.started ? 'Codex 正在处理' : '正在准备 Codex 会话'
        : item.status === 'interrupted' ? '回复已停止'
          : item.status === 'completed' ? '回复已完成' : '回复失败';

  return (
    <div className="ai-reply">
      <div className="codex-reply-head">
        <span className="ai-reply-tag">Codex · 真实回复</span>
        {item.pending && (
          <button className="codex-action" disabled={item.stopping} onClick={stop}>
            {item.stopping ? '正在停止…' : '停止本次回复'}
          </button>
        )}
      </div>
      <div className="codex-progress-summary">
        <span role="status">{progressLabel}</span>
        <span>总耗时 {elapsed(item.startedAt)}</span>
      </div>
      {item.progress.length > 0 && (
        <ol className="codex-progress" aria-label="Codex 执行进度">
          {item.progress.map((activity) => {
            const { label, time } = activityStatus(activity);
            return (
              <li key={activity.id}>
                <b>{activity.label}</b>
                {activity.paths.length > 0 && <code>{activity.paths.join(' · ')}</code>}
                <span className="codex-step-status">
                  <span>{label}</span>
                  {time && <span className="codex-time">{time}</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {item.approvals.map((approval) => (
        <section key={approval.id} className="codex-approval" aria-label="Codex 请求授权">
          <b>Codex 请求授权</b>
          <code>{approval.command}</code>
          {approval.cwd && <code>目录 {approval.cwd}</code>}
          {approval.reason && <p>{approval.reason}</p>}
          <p>允许一次可能让此命令在常规沙箱限制之外运行。</p>
          <div className="codex-actions">
            <button className="codex-action" disabled={answering === approval.id || item.stopping} onClick={() => decide(approval.id, 'decline')}>拒绝</button>
            <button className="codex-action" disabled={answering === approval.id || item.stopping} onClick={() => decide(approval.id, 'accept')}>允许一次</button>
          </div>
        </section>
      ))}
      {reply && <p className="ai-reply-text">{reply}{item.pending && <span className="caret" />}</p>}
      {item.status === 'interrupted' && (
        <p className="codex-notice" role="status">本次回复已停止。{item.hadRunningCommand && ' 底层命令是否停止尚未确认。'}</p>
      )}
      {item.status === 'completed' && !reply && <p className="codex-notice">本次执行结束，Codex 没有返回文本。</p>}
      {(item.error || item.actionError) && <p className="codex-notice" role="alert">{item.error || item.actionError}</p>}
      {item.status === 'completed' && reply && !item.draft && (
        <button className="codex-action codex-draft-button" onClick={() => update({ draft: { text: reply, status: 'draft' } })}>转为草稿</button>
      )}
      {item.draft && renderDraft()}
    </div>
  );
}
