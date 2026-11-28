import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon, { Ring } from './Icon.jsx';
import { ConvAvatar } from './Avatar.jsx';
import { useStore, useConversation, useAskAssistant, convTitle, convDestination, people, ME } from '../store.jsx';
import { quickPrompts } from '../services/assistant.js';
import { listCodexThreads } from '../services/localCodex.js';
import CodexReply from './CodexReply.jsx';

const demoOnly = import.meta.env.MODE === 'friends';

const codexPrompts = [
  { label: '读设计说明', prompt: '请用工具读取圆桌项目的 docs/DESIGN.md，告诉我当前默认主题和线条宽度，用纯文本标出项目相对路径和行号。只读取这个文件。' },
  { label: '试一次授权', prompt: '请用终端原样运行 /bin/echo ROUNDTABLE_APPROVAL_TEST 一次，演示命令授权。如果我拒绝，请停止。不要调用其他工具。' },
];

function AutoTextarea({ value, onChange, className }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }, [value]);
  return <textarea ref={ref} className={className} value={value} onChange={(e) => onChange(e.target.value)} rows={1} aria-label="编辑草稿" />;
}

// 逐字输出（演示效果：内容是写死的示例，并非模型流式返回）。
function Typed({ text, onTick, onDone }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    onTick?.();
    if (n >= text.length) {
      onDone?.();
      return;
    }
    const t = setTimeout(() => setN((c) => Math.min(text.length, c + 2)), 16);
    return () => clearTimeout(t);
  }, [n, text]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <p className="ai-reply-text">
      {text.slice(0, n)}
      <span className="caret" />
    </p>
  );
}

// 草稿卡片：虚线 = 尚未发送、仅自己可见；实线 = 已由本人确认发出。
function DraftCard({ conv, item }) {
  const { dispatch } = useStore();
  const { draft } = item;
  const base = { convId: conv.id, itemId: item.id };

  if (draft.status === 'discarded') {
    return (
      <div className="draft-gone">
        草稿已丢弃
        <button onClick={() => dispatch({ type: 'DRAFT_STATUS', ...base, status: 'draft' })}>
          <Icon name="undo" size={13} /> 恢复
        </button>
      </div>
    );
  }

  if (draft.status === 'sent') {
    return (
      <div className="draft is-sent">
        <div className="draft-head">
          <span className="draft-state">
            <Icon name="check" size={14} /> 已发送
          </span>
          <span className="draft-note">{draft.sentTime}</span>
        </div>
        <p className="draft-text">{draft.text}</p>
        <div className="draft-dest">
          <span>已由你发到</span>
          <ConvAvatar conv={conv} size={18} />
          <b>{convTitle(conv)}</b>
        </div>
      </div>
    );
  }

  return (
    <div className="draft">
      <div className="draft-head">
        <span className="draft-state">草稿 · 未发送</span>
        <span className="draft-note">仅你可见，可直接修改</span>
      </div>
      <AutoTextarea className="draft-input" value={draft.text} onChange={(text) => dispatch({ type: 'DRAFT_EDIT', ...base, text })} />
      <div className="draft-dest">
        <span>发送到</span>
        <ConvAvatar conv={conv} size={18} />
        <b>{convDestination(conv)}</b>
      </div>
      <div className="draft-actions">
        <button className="btn-ghost" onClick={() => dispatch({ type: 'DRAFT_STATUS', ...base, status: 'discarded' })}>
          丢弃
        </button>
        <button className="btn-solid" disabled={!draft.text.trim()} onClick={() => dispatch({ type: 'DRAFT_SEND', ...base })}>
          以我的名义发送 <Icon name="arrow" size={15} />
        </button>
      </div>
    </div>
  );
}

export default function AssistantPanel({ convId, embedded = false }) {
  const { state, dispatch } = useStore();
  const conv = useConversation(convId);
  const thread = state.aiThreads[convId] ?? [];
  const { ask, quoteMsg } = useAskAssistant(convId);
  const [text, setText] = useState('');
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState('');
  const [reload, setReload] = useState(0);
  const assistant = demoOnly ? 'demo' : state.codexSources[convId] ?? '';
  const source = assistant === 'demo' ? '' : assistant;
  const activeCodex = Object.entries(state.aiThreads).find(([, items]) =>
    items.some((item) => item.provider === 'codex' && item.pending));
  const codexElsewhere = !!activeCodex && activeCodex[0] !== convId;
  const scroller = useRef(null);
  const input = useRef(null);
  const busy = thread.some((it) => it.pending || it.fresh);
  const blocked = !assistant || busy || (!!source && (!catalog?.threads.some((item) => item.id === source) || codexElsewhere));

  useEffect(() => {
    if (demoOnly) return;
    let stale = false;
    listCodexThreads().then((value) => {
      if (!stale) setCatalog(value);
    }).catch((error) => {
      if (!stale) setCatalogError(error.message);
    });
    return () => { stale = true; };
  }, [reload]);

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [convId, busy, thread]);

  useEffect(() => {
    if (quoteMsg) input.current?.focus();
  }, [quoteMsg]);

  const submit = (prompt) => {
    if (blocked || !prompt.trim()) return;
    ask(prompt);
    setText('');
  };

  return (
    <aside className={`ai ${embedded ? 'is-embedded' : ''}`} aria-label="我的 AI（仅你可见）">
      {!embedded && (
        <header className="ai-head">
          <div className="ai-title">
            <Ring size={18} dot />
            <h2>我的 AI</h2>
            <span className="private-tag">
              <Icon name="lock" size={12} /> 仅你可见
            </span>
          </div>
          <button className="icon-btn ai-close" onClick={() => dispatch({ type: 'SET_AI', open: false })} title="收起，回到聊天" aria-label="收起我的 AI，回到聊天">
            <Icon name="x" size={18} className="only-wide" />
            <Icon name="back" size={20} className="only-narrow" />
          </button>
        </header>
      )}
      <div className="ai-context">
        <p className="ai-context-line">
          <span>正在协助</span>
          <ConvAvatar conv={conv} size={18} />
          <b>{convTitle(conv)}</b>
        </p>
        {!demoOnly && <label className="codex-picker">
          <span>助手会话</span>
          <select value={assistant} disabled={busy} onChange={(e) => dispatch({ type: 'SET_CODEX_SOURCE', convId, source: e.target.value })}>
            <option value="" disabled>请选择助手会话</option>
            <option value="demo">演示助手</option>
            {source && !catalog?.threads.some((item) => item.id === source) && <option value={source}>已选 Codex 会话</option>}
            {catalog?.threads.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} · {new Date(item.updatedAt * 1000).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })}
              </option>
            ))}
          </select>
        </label>}
        <p className="ai-demo-note">
          {catalogError || (source ? '本机 Codex · 从所选会话的已完成回合继续'
            : assistant === 'demo' ? '当前使用演示助手 · 回复为示例'
              : catalog?.threads.length ? '请选择一条已有 Codex 会话，再发送提问'
                : catalog ? '圆桌项目暂无可选的 Codex 会话'
                  : '正在读取本机 Codex 会话…')}
        </p>
        {!demoOnly && catalogError && (
          <button className="codex-action" onClick={() => { setCatalogError(''); setReload((value) => value + 1); }}>
            重试连接
          </button>
        )}
        {source && codexElsewhere && (
          <button className="codex-action" onClick={() => dispatch({ type: 'SELECT', id: activeCodex[0] })}>
            返回正在运行的 Codex 会话
          </button>
        )}
      </div>

      <div className="ai-scroll" ref={scroller}>
        {thread.length === 0 && (
          <div className="ai-empty">
            <p>这里是你和自己 AI 的私下空间。</p>
            <ul>
              <li>只有你能召唤它，它不会自己在会话里发言。</li>
              <li>别人看不到这里的内容，也不能指挥你的 AI。</li>
              <li>它给的草稿，由你改好、确认后才会发出。</li>
            </ul>
          </div>
        )}
        {thread.map((it) =>
          it.role === 'me' ? (
            <div key={it.id} className="ai-me">
              {it.quote && (
                <span className="ai-quote">
                  <b>{it.quote.from === ME ? '你' : people[it.quote.from].name}</b>
                  {it.quote.text}
                </span>
              )}
              <span className="ai-me-text">{it.text}</span>
            </div>
          ) : !demoOnly && it.provider === 'codex' ? (
            <CodexReply key={it.id} convId={convId} item={it} renderDraft={() => <DraftCard conv={conv} item={it} />} />
          ) : (
            <div key={it.id} className="ai-reply">
              {it.pending ? (
                <span className="ai-pending" aria-label="正在生成示例回复">
                  <span className="spinner" />
                  正在想…
                </span>
              ) : (
                <>
                  <span className="ai-reply-tag">演示回复</span>
                  {it.fresh ? (
                    <Typed
                      text={it.text}
                      onTick={() => scroller.current && (scroller.current.scrollTop = scroller.current.scrollHeight)}
                      onDone={() => dispatch({ type: 'AI_UPDATE', convId, itemId: it.id, patch: { fresh: false } })}
                    />
                  ) : (
                    <p className="ai-reply-text">{it.text}</p>
                  )}
                  {it.draft && !it.fresh && <DraftCard conv={conv} item={it} />}
                </>
              )}
            </div>
          ),
        )}
      </div>

      <div className="ai-foot">
        <div className="chips">
          {(source ? codexPrompts : assistant === 'demo' ? quickPrompts : []).map((q) => (
            <button key={q.label} onClick={() => submit(q.prompt)} disabled={blocked}>
              {q.label}
            </button>
          ))}
        </div>
        {quoteMsg && (
          <div className="reply-bar is-ai">
            <Ring size={14} dot />
            <span className="reply-bar-text">
              <b>带来的消息 · {quoteMsg.from === ME ? '你' : people[quoteMsg.from].name}</b>
              {quoteMsg.text || `[文件] ${quoteMsg.file?.name}`}
            </span>
            <button onClick={() => dispatch({ type: 'SET_AI_QUOTE', quote: null })} aria-label="移除带来的消息">
              <Icon name="x" size={15} />
            </button>
          </div>
        )}
        <div className="ai-input">
          <textarea
            ref={input}
            rows={2}
            value={text}
            placeholder={source ? "私下问 Codex…" : "私下问我的 AI…"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit(text);
              }
            }}
          />
          <button className="send-btn is-small" onClick={() => submit(text)} disabled={blocked || !text.trim()} aria-label="问我的 AI">
            <Icon name="send" size={16} />
          </button>
        </div>
        <p className="ai-foot-note">
          <Icon name="lock" size={11} /> 这里的对话不会出现在会话中
        </p>
      </div>
    </aside>
  );
}
