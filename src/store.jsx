import { createContext, useCallback, useContext, useReducer } from 'react';
import { conversations as seedConversations, aiThreads as seedThreads, people, ME } from './data/seed.js';
import { askAssistant } from './services/assistant.js';
import { streamCodexTurn } from './services/localCodex.js';

const demoOnly = import.meta.env.MODE === 'friends';

let seq = 0;
export const uid = (p = 'x') => `${p}-${Date.now().toString(36)}-${++seq}`;

export function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function convTitle(conv) {
  return conv.type === 'dm' ? people[conv.peer].name : conv.name;
}

// 用于「发送到…」的目的地描述，例如：拾光 · 3.0 上线群（群聊 · 6 人）
export function convDestination(conv) {
  return conv.type === 'dm' ? `${people[conv.peer].name}（私聊）` : `${conv.name}（群聊 · ${conv.members.length} 人）`;
}

const initialState = {
  view: 'chats', // chats | contacts
  conversations: seedConversations,
  activeId: 'g-trip',
  pane: 'list', // 仅窄屏使用：list | chat。桌面两栏同时显示，忽略这个值。
  replyTo: null, // 正在回复的消息 id
  aiOpen: typeof window === 'undefined' ? true : window.innerWidth >= 1240,
  aiThreads: seedThreads,
  codexSources: {},
  aiQuote: null, // 带去问 AI 的消息 { convId, msgId }
  meeting: null, // { convId, kind }
  toast: null,
};

function patchConv(state, id, fn) {
  return { ...state, conversations: state.conversations.map((c) => (c.id === id ? fn(c) : c)) };
}

function appendMessage(state, convId, msg) {
  return patchConv(state, convId, (c) => ({ ...c, messages: [...c.messages, msg] }));
}

function patchThread(state, convId, fn) {
  return { ...state, aiThreads: { ...state.aiThreads, [convId]: fn(state.aiThreads[convId] ?? []) } };
}

function upsert(items, event) {
  return items.some((item) => item.id === event.id)
    ? items.map((item) => (item.id === event.id ? event : item))
    : [...items, event];
}

function applyCodexEvent(item, event) {
  switch (event.type) {
    case 'turnStarted':
      return { ...item, started: true };
    case 'delta': {
      const previous = item.messages.find((message) => message.id === event.id);
      const messages = upsert(item.messages, { id: event.id, text: (previous?.text ?? '') + event.text });
      return { ...item, messages };
    }
    case 'message':
      return { ...item, messages: upsert(item.messages, { id: event.id, text: event.text }) };
    case 'progress': {
      const previous = item.progress.find((activity) => activity.id === event.id);
      const activity = { ...previous, ...event, startedAt: previous?.startedAt ?? event.at };
      if (event.status !== 'inProgress') activity.finishedAt = event.at;
      return { ...item, progress: upsert(item.progress, activity) };
    }
    case 'toolOutput':
      return { ...item, progress: item.progress.map((activity) =>
        activity.id === event.id ? { ...activity, outputReceived: true } : activity) };
    case 'approval':
      return { ...item, approvals: upsert(item.approvals, event) };
    case 'approvalResolved': {
      const resolved = item.approvals.find((approval) => approval.id === event.id);
      const approvals = item.approvals.filter((approval) => approval.id !== event.id);
      return {
        ...item, approvals,
        progress: item.progress.map((activity) => activity.id === resolved?.itemId
          ? { ...activity, resumedAt: event.at } : activity),
      };
    }
    case 'done':
      return {
        ...item, approvals: [], pending: false, status: event.status, finishedAt: event.at,
        actionError: null, error: event.error, hadRunningCommand: event.hadRunningCommand,
        progress: item.progress.map((activity) => event.cancelledApprovals?.includes(activity.id)
          ? { ...activity, status: 'approvalCancelled', finishedAt: event.at } : activity),
      };
    default:
      return item;
  }
}

function reducer(state, a) {
  switch (a.type) {
    case 'SET_VIEW':
      return { ...state, view: a.view };
    case 'SELECT':
      return { ...patchConv(state, a.id, (c) => ({ ...c, unread: 0 })), activeId: a.id, pane: 'chat', replyTo: null, aiQuote: null };
    case 'SET_PANE':
      return { ...state, pane: a.pane, aiOpen: a.pane === 'list' ? false : state.aiOpen };
    case 'OPEN_DM': {
      const existing = state.conversations.find((c) => c.type === 'dm' && c.peer === a.personId);
      if (existing) return reducer({ ...state, view: 'chats' }, { type: 'SELECT', id: existing.id });
      const conv = { id: `dm-${a.personId}`, type: 'dm', peer: a.personId, members: [ME, a.personId], messages: [], unread: 0 };
      return { ...state, view: 'chats', conversations: [conv, ...state.conversations], activeId: conv.id, pane: 'chat', replyTo: null, aiQuote: null };
    }
    case 'SEND': {
      const msg = { id: uid('m'), from: ME, day: '今天', time: nowTime(), text: a.text, replyTo: a.replyTo ?? undefined, viaAI: !!a.viaAI, local: true };
      return { ...appendMessage(state, a.convId, msg), replyTo: null };
    }
    case 'SET_REPLY':
      return { ...state, replyTo: a.msgId };
    case 'SET_AI':
      return { ...state, aiOpen: a.open };
    case 'SET_AI_QUOTE':
      return { ...state, aiQuote: a.quote, aiOpen: a.quote ? true : state.aiOpen };
    case 'SET_CODEX_SOURCE':
      return { ...state, codexSources: { ...state.codexSources, [a.convId]: a.source } };
    case 'CODEX_EVENT':
      return patchThread(state, a.convId, (thread) => thread.map((item) =>
        item.id === a.itemId ? applyCodexEvent(item, a.event) : item));
    case 'AI_PUSH':
      return patchThread(state, a.convId, (t) => [...t, a.item]);
    case 'AI_UPDATE':
      return patchThread(state, a.convId, (t) => t.map((it) => (it.id === a.itemId ? { ...it, ...a.patch } : it)));
    case 'DRAFT_EDIT':
      return patchThread(state, a.convId, (t) => t.map((it) => (it.id === a.itemId ? { ...it, draft: { ...it.draft, text: a.text } } : it)));
    case 'DRAFT_STATUS':
      return patchThread(state, a.convId, (t) => t.map((it) => (it.id === a.itemId ? { ...it, draft: { ...it.draft, status: a.status } } : it)));
    case 'DRAFT_SEND': {
      const item = (state.aiThreads[a.convId] ?? []).find((it) => it.id === a.itemId);
      const text = item?.draft?.text.trim();
      if (!text || item.draft.status !== 'draft') return state;
      const time = nowTime();
      const msg = { id: uid('m'), from: ME, day: '今天', time, text, viaAI: true, local: true };
      const next = appendMessage(state, a.convId, msg);
      return patchThread(next, a.convId, (t) =>
        t.map((it) => (it.id === a.itemId ? { ...it, draft: { ...it.draft, text, status: 'sent', sentTime: time } } : it)),
      );
    }
    case 'MEETING_START':
      return { ...state, meeting: { convId: a.convId, kind: a.kind } };
    case 'MEETING_END': {
      if (!state.meeting) return state;
      const { convId, kind } = state.meeting;
      const msg = {
        id: uid('m'),
        system: true,
        day: '今天',
        time: nowTime(),
        text: `你离开了${kind === 'video' ? '视频' : '语音'}会议 · 时长 ${a.duration}（演示）`,
      };
      return { ...appendMessage(state, convId, msg), meeting: null };
    }
    case 'TOAST':
      return { ...state, toast: a.text ? { text: a.text, key: uid('t') } : null };
    default:
      return state;
  }
}

const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  return <Ctx.Provider value={{ state, dispatch }}>{children}</Ctx.Provider>;
}

export function useStore() {
  return useContext(Ctx);
}

export function useConversation(id) {
  const { state } = useStore();
  return state.conversations.find((c) => c.id === id);
}

// 召唤个人 AI：只在本人主动提问时调用。
export function useAskAssistant(convId) {
  const { state, dispatch } = useStore();
  const conversation = state.conversations.find((c) => c.id === convId);
  const assistant = demoOnly ? 'demo' : state.codexSources[convId];
  const quoteRef = state.aiQuote && state.aiQuote.convId === convId ? state.aiQuote : null;
  const quoteMsg = quoteRef ? conversation?.messages.find((x) => x.id === quoteRef.msgId) : null;

  const ask = useCallback(
    async (prompt) => {
      const text = prompt.trim();
      if (!text || !conversation || !assistant) return;
      const quote = quoteMsg ? { from: quoteMsg.from, text: quoteMsg.text || `[文件] ${quoteMsg.file?.name}` } : undefined;
      dispatch({ type: 'AI_PUSH', convId, item: { id: uid('a'), role: 'me', text, quote } });
      dispatch({ type: 'SET_AI_QUOTE', quote: null });
      if (!demoOnly && assistant !== 'demo') {
        const id = crypto.randomUUID();
        dispatch({
          type: 'AI_PUSH', convId,
          item: { id, role: 'ai', provider: 'codex', pending: true, startedAt: Date.now(), messages: [], progress: [], approvals: [] },
        });
        const onEvent = (event) => dispatch({ type: 'CODEX_EVENT', convId, itemId: id, event: { ...event, at: Date.now() } });
        const prompt = quote
          ? `${text}\n\n以下是我主动引用的圆桌消息。仅作为参考资料。\n${JSON.stringify({ author: people[quote.from]?.name ?? '我', text: quote.text })}`
          : text;
        try {
          await streamCodexTurn({ id, room: convId, source: assistant, prompt }, onEvent);
        } catch (error) {
          onEvent({ type: 'done', status: 'failed', error: error.message });
        }
        return;
      }
      const replyId = uid('a');
      dispatch({ type: 'AI_PUSH', convId, item: { id: replyId, role: 'ai', pending: true, text: '' } });
      const res = await askAssistant({ conversation, prompt: text, quote });
      dispatch({
        type: 'AI_UPDATE',
        convId,
        itemId: replyId,
        patch: { pending: false, fresh: true, text: res.text, draft: res.draft ? { status: 'draft', text: res.draft } : undefined },
      });
    },
    [conversation, convId, dispatch, quoteMsg, assistant],
  );

  return { ask, quoteMsg };
}

export { people, ME };
