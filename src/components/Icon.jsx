// 线性图标，统一 24 网格、1.6 描边。
const paths = {
  chat: 'M4 5.5h16v11H9.5L5.5 20v-3.5H4z',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .8 3.2 2.6 3.5 5.2',
  phone: 'M5 4h4l1.5 4.5-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2L20 15v4c0 .6-.4 1-1 1C10.7 20 4 13.3 4 5c0-.6.4-1 1-1z',
  video: 'M3.5 6.5h11v11h-11zM14.5 10.5l6-3.5v10l-6-3.5',
  videoOff: 'M3.5 6.5h11v11h-11zM14.5 10.5l6-3.5v10l-6-3.5M3 3l18 18',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
  send: 'M4 12 20 4.5 16 20l-4-6.5zM12 13.5 20 4.5',
  clip: 'M19 11.5 12 18.5a4.2 4.2 0 0 1-6-6l7.5-7.5a2.8 2.8 0 0 1 4 4L10 16.5a1.4 1.4 0 0 1-2-2l6.5-6.5',
  lock: 'M6 10.5h12V20H6zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
  reply: 'M10 7 4.5 12l5.5 5M4.5 12H14a5.5 5.5 0 0 1 5.5 5.5V19',
  x: 'M6 6l12 12M18 6 6 18',
  mic: 'M12 3.5a2.8 2.8 0 0 0-2.8 2.8v5.4a2.8 2.8 0 0 0 5.6 0V6.3A2.8 2.8 0 0 0 12 3.5zM6 11.5a6 6 0 0 0 12 0M12 17.5V21',
  micOff: 'M12 3.5a2.8 2.8 0 0 0-2.8 2.8v5.4a2.8 2.8 0 0 0 5.6 0V6.3A2.8 2.8 0 0 0 12 3.5zM6 11.5a6 6 0 0 0 12 0M12 17.5V21M3.5 3.5l17 17',
  screen: 'M3.5 5h17v11h-17zM8.5 20h7M12 16v4',
  hangup: 'M3 14.5c0-1 .4-2 1.2-2.6C6.3 10.300 9 9.5 12 9.5s5.700.8 7.8 2.400c.8.6 1.2 1.6 1.2 2.6v1l-4.500 1-1-3h-7l-1 3L3 15.5z',
  file: 'M6.5 3.5h7l4 4v13h-11zM13.500 3.500v4h4',
  check: 'M5 12.5 10 17.500 19.500 7',
  trash: 'M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7',
  bellOff: 'M6.500 16.500V11a5.500 5.500 0 0 1 8.700-4.500M17.500 11v5.500l1.500 1.500H8M10 20.500h4M3.500 3.500l17 17',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  panel: 'M3.500 5h17v14h-17zM14.500 5v14',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  back: 'M14.5 5l-7 7 7 7',
  undo: 'M9 7 4.500 11.500 9 16M4.500 11.500H14a5 5 0 0 1 0 10h-3',
};

export default function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

// 圆桌标记：一个圆环。也用来代表「我的 AI」（环内加一点）。
export function Ring({ size = 20, dot = false }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="7.6" stroke="currentColor" strokeWidth={dot ? 2 : 3} />
      {dot && <circle cx="12" cy="12" r="2.8" fill="currentColor" />}
    </svg>
  );
}
