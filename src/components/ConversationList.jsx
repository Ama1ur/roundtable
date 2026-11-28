import { useEffect, useMemo, useState } from 'react';
import Icon, { Ring } from './Icon.jsx';
import { ConvAvatar, PersonAvatar } from './Avatar.jsx';
import { useStore, convTitle, people, ME } from '../store.jsx';

// 主题：彩色（默认）/ 黑白 / 黑夜。记在本机浏览器里。
const THEMES = [
  ['color', '彩色'],
  ['light', '黑白'],
  ['dark', '黑夜'],
];

function useTheme() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('roundtable-theme');
      return THEMES.some(([k]) => k === saved) ? saved : 'color';
    } catch {
      return 'color';
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('roundtable-theme', theme);
    } catch {
      /* 存不了也不影响使用 */
    }
  }, [theme]);
  return [theme, setTheme];
}

function previewOf(conv, msg) {
  if (!msg) return '还没有消息';
  if (msg.system) return msg.text;
  const body = msg.file ? `[文件] ${msg.file.name}` : msg.text;
  if (msg.from === ME) return `你：${body}`;
  return conv.type === 'group' ? `${people[msg.from].name}：${body}` : body;
}

export default function ConversationList() {
  const { state, dispatch } = useStore();
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useTheme();

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.conversations
      .map((c) => {
        const last = c.messages[c.messages.length - 1];
        if (!q) return { conv: c, msg: last };
        if (convTitle(c).toLowerCase().includes(q)) return { conv: c, msg: last };
        const hit = [...c.messages].reverse().find((x) => (x.text || x.file?.name || '').toLowerCase().includes(q));
        return hit ? { conv: c, msg: hit, matched: true } : null;
      })
      .filter(Boolean);
  }, [state.conversations, query]);

  return (
    <aside className="list">
      <header className="list-head">
        <div className="brand">
          <Ring size={30} />
          <h1>圆桌</h1>
        </div>
        <label className="search">
          <Icon name="search" size={17} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索" aria-label="搜索会话或消息" />
          {query && (
            <button className="search-clear" onClick={() => setQuery('')} aria-label="清除搜索">
              <Icon name="x" size={15} />
            </button>
          )}
        </label>
      </header>
      <div className="list-scroll">
        {rows.length === 0 && <p className="list-empty">没有找到「{query}」</p>}
        {rows.map(({ conv, msg, matched }, i) => (
          <button
            key={conv.id}
            className={`conv ${conv.id === state.activeId ? 'is-active' : ''}`}
            style={{ '--i': i }}
            onClick={() => dispatch({ type: 'SELECT', id: conv.id })}
          >
            <ConvAvatar conv={conv} size={46} />
            <span className="conv-main">
              <span className="conv-top">
                <span className="conv-name">{convTitle(conv)}</span>
                <span className="conv-time">{msg ? (msg.day === '今天' ? msg.time : msg.day) : ''}</span>
              </span>
              <span className="conv-bottom">
                <span className="conv-preview">
                  {matched && <span className="live-tag">匹配</span>}
                  {previewOf(conv, msg)}
                </span>
                {conv.unread > 0 && <span className="badge">{conv.unread}</span>}
              </span>
            </span>
          </button>
        ))}
      </div>
      <footer className="list-foot">
        <PersonAvatar id={ME} size={34} />
        <span className="list-me">汪涛</span>
        <span className="theme-dots" role="radiogroup" aria-label="主题">
          {THEMES.map(([k, label]) => (
            <button
              key={k}
              role="radio"
              aria-checked={theme === k}
              className={`theme-dot is-${k} ${theme === k ? 'is-on' : ''}`}
              onClick={() => setTheme(k)}
              title={`${label}主题`}
              aria-label={`${label}主题`}
            />
          ))}
        </span>
        <span className="demo-tag" title="前端样稿：数据为虚构示例，仅保存在本页，刷新后重置">演示</span>
      </footer>
    </aside>
  );
}
