import { useEffect } from 'react';
import ConversationList from './components/ConversationList.jsx';
import ChatView from './components/ChatView.jsx';
import AssistantPanel from './components/AssistantPanel.jsx';
import MeetingView from './components/MeetingView.jsx';
import { StoreProvider, useStore } from './store.jsx';

function Toast() {
  const { state, dispatch } = useStore();
  useEffect(() => {
    if (!state.toast) return;
    const t = setTimeout(() => dispatch({ type: 'TOAST', text: null }), 2600);
    return () => clearTimeout(t);
  }, [state.toast, dispatch]);
  if (!state.toast) return null;
  return (
    <div className="toast" role="status">
      {state.toast.text}
    </div>
  );
}

function Shell() {
  const { state } = useStore();
  return (
    <div className={`app ${state.aiOpen ? 'has-ai' : ''}`} data-pane={state.pane}>
      <ConversationList />
      <ChatView />
      {state.aiOpen && !state.meeting && <AssistantPanel convId={state.activeId} />}
      {state.meeting && <MeetingView />}
      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
