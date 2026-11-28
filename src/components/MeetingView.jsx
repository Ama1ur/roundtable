import { useEffect, useState } from 'react';
import Icon, { Ring } from './Icon.jsx';
import { PersonAvatar } from './Avatar.jsx';
import { MessageList, Composer } from './ChatView.jsx';
import AssistantPanel from './AssistantPanel.jsx';
import { useStore, useConversation, convTitle, people, ME } from '../store.jsx';

function Ctl({ icon, ring, label, on, off, ...rest }) {
  return (
    <button className={`ctl ${on ? 'is-on' : ''} ${off ? 'is-off' : ''}`} {...rest}>
      <span className="ctl-circle">{ring ? <Ring size={20} dot /> : <Icon name={icon} />}</span>
      <span>{label}</span>
    </button>
  );
}

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// 会议界面示例：没有真实音视频，不申请麦克风 / 摄像头权限。
// 参与者状态、「正在发言」都是本地模拟，仅用于展示布局。
export default function MeetingView() {
  const { state, dispatch } = useStore();
  const { convId, kind } = state.meeting;
  const conv = useConversation(convId);
  const [mic, setMic] = useState(false);
  const [cam, setCam] = useState(false);
  // 窄屏下侧栏会盖住整张圆桌，所以默认收起。
  const [side, setSide] = useState(() => (window.innerWidth < 720 ? null : 'chat')); // chat | ai | null
  const [elapsed, setElapsed] = useState(0);
  const [speaker, setSpeaker] = useState(0);

  const others = conv.members.filter((id) => id !== ME);
  const muted = (id) => others.indexOf(id) % 3 === 2;
  const talkers = others.filter((id) => !muted(id));

  useEffect(() => {
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const t = setInterval(() => setSpeaker((s) => s + 1), 3600);
    return () => clearInterval(t);
  }, []);

  // 在会议聊天里把某条消息「带去问 AI」时，自动切到我的 AI。
  useEffect(() => {
    if (state.aiQuote) setSide('ai');
  }, [state.aiQuote]);

  const seats = [ME, ...others];
  const speaking = talkers.length ? talkers[speaker % talkers.length] : null;
  const demo = (text) => dispatch({ type: 'TOAST', text });
  const tab = (key) => setSide((s) => (s === key ? null : key));

  return (
    <div className="meeting" role="dialog" aria-label="会议（演示）">
      <div className="meeting-stage">
        <header className="meeting-head">
          <div>
            <h2>{convTitle(conv)}</h2>
            <p>{conv.members.length} 人在会</p>
          </div>
          <span className="meeting-demo">演示会议 · 未接入真实音视频，不会使用你的麦克风和摄像头</span>
        </header>

        {/* 所有人围着一张圆桌：座位均匀分布在圆环上，「我」固定在正下方 */}
        <div className="table-wrap">
          <div className="table">
            <div className="table-ring" />
            <div className="table-center">
              <span className="table-timer">{fmt(elapsed)}</span>
              <span className="table-kind">{kind === 'video' ? '视频会议' : '语音会议'}</span>
              {speaking && <span className="table-speaker">{people[speaking].name} 发言中（模拟）</span>}
            </div>
            {seats.map((id, i) => {
              const isMe = id === ME;
              const off = isMe ? !mic : muted(id);
              const angle = Math.PI / 2 + (i * 2 * Math.PI) / seats.length;
              const style = { left: `${50 + 41 * Math.cos(angle)}%`, top: `${50 + 41 * Math.sin(angle)}%` };
              return (
                <div key={id} className={`seat ${speaking === id ? 'is-speaking' : ''}`} style={style}>
                  <div className="seat-inner">
                    <span className="seat-avatar">
                      <PersonAvatar id={id} size={68} />
                    </span>
                    <span className="seat-name">
                      <Icon name={off ? 'micOff' : 'mic'} size={13} />
                      {isMe ? '你' : people[id].name}
                    </span>
                    {isMe && kind === 'video' && <span className="seat-cam">{cam ? '摄像头已开（模拟，无画面）' : '摄像头未开启'}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <footer className="meeting-bar">
          <Ctl icon={mic ? 'mic' : 'micOff'} label={mic ? '静音' : '取消静音'} off={!mic} onClick={() => setMic((v) => !v)} title="仅切换界面状态，不会使用麦克风" />
          <Ctl icon={cam ? 'video' : 'videoOff'} label={cam ? '关闭视频' : '开启视频'} off={!cam} onClick={() => setCam((v) => !v)} title="仅切换界面状态，不会使用摄像头" />
          <Ctl icon="screen" label="共享屏幕" onClick={() => demo('屏幕共享尚未接入，这里只是入口示意')} />
          <span className="ctl-sep" />
          <Ctl icon="chat" label="聊天" on={side === 'chat'} onClick={() => tab('chat')} />
          <Ctl ring label="我的 AI" on={side === 'ai'} onClick={() => tab('ai')} title="私下问我的 AI，仅你可见" />
          <span className="ctl-sep" />
          <Ctl icon="hangup" label="离开" onClick={() => dispatch({ type: 'MEETING_END', duration: fmt(elapsed) })} />
        </footer>
      </div>

      {side && (
        <aside className="meeting-side">
          <div className="side-tabs">
            <button className={side === 'chat' ? 'is-active' : ''} onClick={() => setSide('chat')}>
              会议聊天
            </button>
            <button className={`is-private ${side === 'ai' ? 'is-active' : ''}`} onClick={() => setSide('ai')}>
              <Ring size={14} dot /> 我的 AI
              <Icon name="lock" size={12} />
            </button>
            <button className="icon-btn" onClick={() => setSide(null)} aria-label="收起侧栏">
              <Icon name="x" size={18} />
            </button>
          </div>
          {side === 'chat' ? (
            <>
              <p className="side-note">会议聊天就是「{convTitle(conv)}」的会话，会后仍然保留。</p>
              <MessageList convId={convId} compact />
              <Composer convId={convId} compact />
            </>
          ) : (
            <AssistantPanel convId={convId} embedded />
          )}
        </aside>
      )}
    </div>
  );
}
