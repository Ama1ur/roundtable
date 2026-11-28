import { people } from '../data/seed.js';

// 头像都是线圈：人是单环（「我」为实心黑），群是同心双环。
export function PersonAvatar({ id, size = 40 }) {
  const p = people[id];
  if (!p) return null;
  return (
    <span className={`avatar ${id === 'me' ? 'tone-0' : ''}`} style={{ width: size, height: size, fontSize: size * 0.4, '--av': p.color }} title={p.name}>
      {p.name.slice(-1)}
    </span>
  );
}

export function ConvAvatar({ conv, size = 40 }) {
  if (conv.type === 'dm') return <PersonAvatar id={conv.peer} size={size} />;
  return (
    <span className="avatar avatar-group" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {conv.glyph}
    </span>
  );
}
