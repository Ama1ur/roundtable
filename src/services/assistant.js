// 个人 AI 适配层（演示实现）。
//
// 界面只依赖 askAssistant() 这一个入口：传入当前会话与本人的提问，
// 返回 { text, draft? }。现在返回的是写死的示例内容；以后接入
// 用户自己的助手（Codex 等）时，只需替换这里的实现，界面不用动。
//
// 约定：
// - 只有本人能调用；助手不会主动发言，也不会直接往会话里发消息。
// - draft 只是草稿，必须由本人在界面上确认后才会进入会话。

import { people, ME } from '../data/seed.js';

const canned = {
  'g-trip': {
    summary: {
      text: '现在是两个方案：\n· 周衡：莫干山露营，有帐篷，能看星星。\n· 许知夏：安吉民宿，能烧烤、不怕雨，人均贵一百多。\n\n陈默两边都行。卡住的点只有一个：周六夜里到底下不下雨。\n\n苏棠提到两个时间点：营地周五中午前可免费退订；民宿只剩两间，今晚不订可能就没了。',
    },
    draft: {
      text: '写了一版折中的。你可以改完再发，发不发由你决定。',
      draft: '我投一个折中方案：民宿今晚先订上保底，营地也先留着，反正周五中午前能免费退。周五早上再看一眼预报，不下雨就去看星星，下雨就在院子里烧烤。\n@周衡 帐篷先别收；@许知夏 订房定金我来付。',
    },
    evidence: {
      text: '和这次选择有关、目前能找到的信息：\n1. 林溪（本群）：周六夜里预报有雨；周衡那边显示多云。\n2. 苏棠（本群）：两家预报的降雨概率是 30% 和 60%；营地周五中午前可免费退订。\n3. 周衡（你们的私聊，仅你可见）：他已经付了营地 200 元定金。\n\n第 3 条来自私聊，要不要在群里提由你决定。下面这条草稿只用了群里公开的信息。',
      draft: '补充一个时间点：营地周五中午前可以免费退订，所以不用现在二选一，周五早上看了预报再定也来得及。',
    },
    prep: {
      text: '出发前可以先确认三件事：\n1. 谁开车、几辆车 —— 六个人加装备，一辆车坐不下。\n2. 民宿今晚谁去订、定金谁先垫。\n3. 周五早上由谁看预报、几点前拍板。',
      draft: '提前对一下分工：周六谁开车？我可以出一辆。另外周五早上九点我看预报，十点前在群里拍板去哪边。',
    },
  },
  'g-book': {
    summary: {
      text: '慢读会这个月共读《山月记》，今晚八点线上聊。贺川列了三个问题：李徵为什么变成虎、「怯懦的自尊心」怎么理解、身边有没有这样的人。\n\n苏棠发了划线摘录，林溪想听大家觉得主角是可怜还是活该。',
    },
    prep: {
      text: '按贺川列的三个问题，可以带着这几个角度去聊：\n1. 变成虎是惩罚，还是他自己的选择？\n2. 「自尊」和「怯懦」为什么会长在一起？\n3. 不用点名，说一个你见过的类似时刻。\n\n如果想先抛个问题热场，可以发下面这条。',
      draft: '我先丢一个问题：李徵如果当初肯把诗拿给别人看，结局会不一样吗？今晚想听听大家怎么想。',
    },
    draft: {
      text: '起草了一条可以先发在群里的问题，你可以改完再发。',
      draft: '我先丢一个问题：李徵如果当初肯把诗拿给别人看，结局会不一样吗？今晚想听听大家怎么想。',
    },
  },
  'dm-linxi': {
    draft: {
      text: '林溪在催你去群里表态。按你在群里那条草稿的方向，写了一条给她的回复。',
      draft: '马上去群里说。我想的是民宿先订、营地也先留着，周五看了预报再定。炭我明天下班去买。',
    },
  },
};

function detectIntent(prompt) {
  if (/总结|梳理|分歧|理一下|概括/.test(prompt)) return 'summary';
  if (/依据|证据|数据|资料|出处/.test(prompt)) return 'evidence';
  if (/准备|会前|出发前/.test(prompt)) return 'prep';
  if (/起草|草稿|回复|怎么说|怎么回|写一/.test(prompt)) return 'draft';
  return null;
}

function nameOf(id) {
  return id === ME ? '你' : people[id]?.name ?? '成员';
}

function generic(intent, conversation, prompt) {
  const recent = conversation.messages.filter((x) => x.text && !x.system).slice(-3);
  const lines = recent.map((x) => `· ${nameOf(x.from)}：${x.text.length > 44 ? x.text.slice(0, 44) + '…' : x.text}`);
  switch (intent) {
    case 'summary':
      return { text: lines.length ? `这个会话最近的几条消息：\n${lines.join('\n')}` : '这个会话还没有可以梳理的消息。' };
    case 'evidence':
      return { text: '演示版只能引用本页的示例会话，这个会话里暂时没有可引用的依据。接入你自己的助手后，这里会给出它从你的资料中找到的内容和出处。' };
    case 'prep':
      return { text: '这个会话里暂时没有需要提前准备的事。' };
    case 'draft':
      return { text: '写了一条简短的回复，你可以改完再发。', draft: '收到，我看一下，今天下班前回复你。' };
    default:
      return {
        text: '演示助手还没有接入真实模型，没法真正理解这句话。接入你自己的助手后，它会带着你的上下文来回答。\n\n我先把你的原话放进草稿，你可以直接改写后发送，或者试试下面的快捷指令。',
        draft: prompt,
      };
  }
}

export function askAssistant({ conversation, prompt, quote }) {
  const intent = detectIntent(prompt);
  const hit = intent && canned[conversation.id]?.[intent];
  let result = hit ? { text: hit.text, draft: hit.draft } : generic(intent, conversation, prompt);
  if (quote && !hit && !intent) {
    result = {
      text: `你带来了${nameOf(quote.from)}的这条消息。演示助手还不能真正分析它；接入你自己的助手后，它会结合你的背景给出看法。\n\n先放一条可以改写的回复草稿。`,
      draft: `关于「${quote.text.slice(0, 24)}${quote.text.length > 24 ? '…' : ''}」，我的看法是：`,
    };
  }
  return new Promise((resolve) => setTimeout(() => resolve(result), 700));
}

export const quickPrompts = [
  { label: '梳理分歧', prompt: '帮我梳理一下这个会话里的分歧' },
  { label: '起草回复', prompt: '帮我起草一条回复' },
  { label: '找依据', prompt: '帮我找一下相关的依据' },
  { label: '提前准备', prompt: '帮我提前准备一下' },
];
