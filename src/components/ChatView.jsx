import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon, { Ring } from './Icon.jsx';
import { ConvAvatar, PersonAvatar } from './Avatar.jsx';
import { useStore, useConversation, convTitle, people, ME } from '../store.jsx';

function snippet(msg) {
  if (!msg) return '原消息不可见';
  return msg.file ? `[文件] ${msg.file.name}` : msg.text;
}

function FileCard({ file }) {
  const { dispatch } = useStore();
  return (
    <button className="file" onClick={() => dispatch({ type: 'TOAST', text: '示例文件，样稿中无法打开' })} title="示例文件">
      <span className="file-ext">{file.ext}</span>
      <span className="file-meta">
        <span className="file-name">{file.name}</span>
        <span className="file-size">{file.size} · 示例文件</span>
      </span>
    </button>
  );
}

function Message({ conv, msg, prev, compact }) {
  const { dispatch } = useStore();
  const [open, setOpen] = useState(false); // 触屏没有悬停：点一下消息展开操作
  const actions = useRef(null);
  useEffect(() => {
    // 展开的操作如果被输入框挡住，滚进可见范围
    if (open) actions.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open]);
  const mine = msg.from === ME;
  const grouped = prev && !prev.system && prev.from === msg.from && prev.day === msg.day;
  const showName = conv.type === 'group' && !mine && !grouped;
  const quoted = msg.replyTo ? conv.messages.find((x) => x.id === msg.replyTo) : null;
  const cls = ['msg', mine && 'is-mine', grouped && 'is-grouped', msg.local && 'is-local', msg.local && msg.viaAI && 'is-landed', open && 'is-open'].filter(Boolean).join(' ');

  return (
    <div className={cls}>
      {!mine && conv.type === 'group' && <span className="msg-avatar">{!grouped && <PersonAvatar id={msg.from} size={compact ? 28 : 36} />}</span>}
      <div className="msg-body">
        {showName && <span className="msg-name">{people[msg.from].name}</span>}
        <div className="msg-row">
          <div className={`bubble ${msg.file ? 'has-file' : ''}`} onClick={() => setOpen((v) => !v)}>
            {msg.replyTo && (
              <span className="quote">
                <span className="quote-name">{quoted ? (quoted.from === ME ? '你' : people[quoted.from].name) : ''}</span>
                <span className="quote-text">{snippet(quoted)}</span>
              </span>
            )}
            {msg.file ? <FileCard file={msg.file} /> : <span className="bubble-text">{msg.text}</span>}
            <span className="bubble-time">{msg.time}</span>
          </div>
          <div className="msg-actions" ref={actions}>
            <button onClick={() => { setOpen(false); dispatch({ type: 'SET_REPLY', msgId: msg.id }); }} title="回复这条消息" aria-label="回复">
              <Icon name="reply" size={15} />
            </button>
            <button onClick={() => { setOpen(false); dispatch({ type: 'SET_AI_QUOTE', quote: { convId: conv.id, msgId: msg.id } }); }} title="带去私下问我的 AI（仅你可见）" aria-label="问我的 AI">
              <Ring size={15} dot />
            </button>
          </div>
        </div>
        {msg.viaAI && (
          <span className="via-ai" title="这条消息由发送者的个人 AI 协助起草，并由本人确认后发出">
            <Ring size={12} dot /> AI 协助起草 · {mine ? '你' : people[msg.from].name}确认发送
          </span>
        )}
      </div>
    </div>
  );
}

// 圆桌弧：群成员沿一道圆弧落座，「我」在正中。
// 头像旁的小卫星表示这个人带着自己的 AI；只有自己的那颗可以点开，AI 思考时它会绕着我转。
const ARC = { width: 600, radius: 520, bottom: 78, spread: 27 };

// 按可用宽度算出弧的几何：宽屏用固定尺寸；窄屏收紧半径和张角，让所有座位都落在屏幕内。
function arcGeometry(available) {
  const width = Math.min(ARC.width, Math.max(280, available));
  if (width >= ARC.width) return { ...ARC, avatar: 46 };
  const radius = Math.min(ARC.radius, width * 0.85);
  const reach = width / 2 - 34; // 最外侧座位中心到中线的距离，留出头像和小卫星的位置
  const spread = Math.min(ARC.spread, (Math.asin(Math.min(1, reach / radius)) * 180) / Math.PI);
  return { width, radius, spread, bottom: 64, avatar: 40 };
}

function TableArc({ conv }) {
  const { state, dispatch } = useStore();
  const others = conv.members.filter((id) => id !== ME);
  const half = Math.ceil(others.length / 2);
  const seats = [...others.slice(0, half), ME, ...others.slice(half)];
  const last = [...conv.messages].reverse().find((x) => !x.system);
  const busy = (state.aiThreads[conv.id] ?? []).some((it) => it.pending || it.fresh);
  const box = useRef(null);
  const [available, setAvailable] = useState(ARC.width);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setAvailable(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const G = arcGeometry(available);
  const cy = G.bottom - G.radius;
  const edge = G.radius * Math.SQRT1_2;
  const d = `M ${G.width / 2 - edge} ${cy + edge} A ${G.radius} ${G.radius} 0 0 0 ${G.width / 2 + edge} ${cy + edge}`;

  return (
    <div className={`arc ${G.width < ARC.width ? 'is-tight' : ''}`} aria-label="圆桌成员" key={conv.id} ref={box} style={{ height: G.bottom + 70 }}>
      <div className="arc-inner" style={{ width: G.width, marginLeft: -G.width / 2 }}>
        <svg className="arc-svg" width={G.width} height="140" aria-hidden="true">
          <path d={d} pathLength="1" />
        </svg>
        {seats.map((id, i) => {
          const t = seats.length === 1 ? 0 : (i / (seats.length - 1)) * 2 - 1;
          const a = (t * G.spread * Math.PI) / 180;
          const style = { left: G.width / 2 + G.radius * Math.sin(a), top: cy + G.radius * Math.cos(a), '--i': i };
          const p = people[id];
          const isMe = id === ME;
          return (
            <div key={id} className={`arc-seat ${last?.from === id ? 'is-last' : ''}`} style={style}>
              <span className="arc-avatar">
                <PersonAvatar id={id} size={G.avatar} />
                {p.assistant &&
                  (isMe ? (
                    <span className={`orbit ${busy ? 'is-busy' : ''}`}>
                      <button
                        className={`sat is-mine ${state.aiOpen ? 'is-open' : ''}`}
                        onClick={() => dispatch({ type: 'SET_AI', open: !state.aiOpen })}
                        title="我的 AI：只听我召唤，点击展开或收起"
                        aria-label="展开或收起我的 AI"
                      />
                    </span>
                  ) : (
                    <span className="sat" title={`${p.name}带着自己的 AI，只听${p.name}召唤`} />
                  ))}
              </span>
              <span className="arc-name">{isMe ? '我' : p.name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MessageList({ convId, compact = false }) {
  const conv = useConversation(convId);
  const { state } = useStore();
  const ref = useRef(null);
  // 窄屏下聊天栏从隐藏变为显示时（state.pane 变化），需要重新滚到底部。
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [convId, conv.messages.length, state.pane]);

  return (
    <div className={`messages ${compact ? 'is-compact' : ''}`} ref={ref}>
      <div className="messages-inner" key={convId}>
        {conv.messages.length === 0 && <p className="messages-empty">还没有消息，打个招呼吧。</p>}
        {conv.messages.map((msg, i) => {
          const prev = conv.messages[i - 1];
          const newDay = !prev || prev.day !== msg.day;
          return (
            <div key={msg.id}>
              {newDay && <div className="day"><span>{msg.day}</span></div>}
              {msg.system ? <div className="sys"><span>{msg.text}</span></div> : <Message conv={conv} msg={msg} prev={newDay ? null : prev} compact={compact} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Composer({ convId, compact = false }) {
  const { state, dispatch } = useStore();
  const conv = useConversation(convId);
  const [text, setText] = useState('');
  const [sent, setSent] = useState(0);
  const ta = useRef(null);
  const replyMsg = state.replyTo ? conv.messages.find((x) => x.id === state.replyTo) : null;
  const title = convTitle(conv);

  useEffect(() => {
    setText('');
  }, [convId]);

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    // 栏目隐藏时量不到高度，留给浏览器按一行处理，等显示后再量。
    if (el.scrollHeight) el.style.height = Math.min(el.scrollHeight, 140) + 'px';
  }, [text, state.pane]);

  useEffect(() => {
    if (replyMsg) ta.current?.focus();
  }, [replyMsg]);

  const send = () => {
    const t = text.trim();
    if (!t) return;
    dispatch({ type: 'SEND', convId, text: t, replyTo: replyMsg?.id });
    setText('');
    setSent((n) => n + 1);
  };

  return (
    <div className={`composer ${compact ? 'is-compact' : ''}`}>
      {replyMsg && (
        <div className="reply-bar">
          <Icon name="reply" size={16} />
          <span className="reply-bar-text">
            <b>回复 {replyMsg.from === ME ? '自己' : people[replyMsg.from].name}</b>
            {snippet(replyMsg)}
          </span>
          <button onClick={() => dispatch({ type: 'SET_REPLY', msgId: null })} aria-label="取消回复">
            <Icon name="x" size={16} />
          </button>
        </div>
      )}
      <div className="composer-row">
        <button className="clip-btn" onClick={() => dispatch({ type: 'TOAST', text: '附件上传尚未接入，这里只是入口示意' })} title="添加附件（演示）" aria-label="添加附件（演示）">
          <Icon name="clip" />
        </button>
        <textarea
          ref={ta}
          rows={1}
          value={text}
          placeholder={`发消息到 ${title}`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button className="send-btn" onClick={send} disabled={!text.trim()} title={`发送到 ${title}`} aria-label="发送">
          <span key={sent} className={sent ? 'fly' : ''}>
            <Icon name="send" size={18} />
          </span>
        </button>
      </div>
      {!compact && (
        <p className="composer-hint">
          直接发送到 <b>{title}</b> · Enter 发送，Shift + Enter 换行
        </p>
      )}
    </div>
  );
}

export default function ChatView() {
  const { state, dispatch } = useStore();
  const conv = useConversation(state.activeId);
  const title = convTitle(conv);
  const withAI = conv.members.filter((id) => people[id].assistant).length;
  const sub =
    conv.type === 'group'
      ? `${conv.members.length} 人围坐 · ${withAI} 人带着自己的 AI`
      : `${people[conv.peer].role} · ${people[conv.peer].assistant ? '带着自己的 AI' : '没有带 AI'}`;

  return (
    <section className="chat">
      <header className="chat-head">
        <button className="icon-btn back-btn" onClick={() => dispatch({ type: 'SET_PANE', pane: 'list' })} title="返回会话列表" aria-label="返回会话列表">
          <Icon name="back" size={20} />
        </button>
        <span className="chat-avatar">
          <ConvAvatar conv={conv} size={44} />
        </span>
        <div className="chat-title">
          <h2>{title}</h2>
          <p>{sub}</p>
        </div>
        <div className="chat-tools">
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'MEETING_START', convId: conv.id, kind: 'video' })}
            title="圆桌会议（演示，不会使用麦克风和摄像头）"
            aria-label="圆桌会议（演示）"
          >
            <Icon name="video" />
          </button>
          <button
            className={`ai-toggle ${state.aiOpen ? 'is-active' : ''}`}
            onClick={() => dispatch({ type: 'SET_AI', open: !state.aiOpen })}
            title="私下和我的 AI 推敲，仅你可见"
            aria-pressed={state.aiOpen}
          >
            <Ring size={18} dot />
            我的 AI
          </button>
        </div>
      </header>
      {conv.type === 'group' && <TableArc conv={conv} />}
      <MessageList convId={conv.id} />
      <Composer convId={conv.id} />
    </section>
  );
}
