// 演示数据：人物、会话与消息全部虚构，仅用于第一版样稿。
// 以后接真实服务时，这个文件由接口返回的数据替换，结构尽量保持不变。

export const ME = 'me';

export const people = {
  me: { id: 'me', name: '汪涛', role: '', assistant: 'Codex（演示占位）' },
  zhixia: { id: 'zhixia', name: '许知夏', role: '大学同学', color: '#f6a68e', assistant: '自带助手' },
  zhouheng: { id: 'zhouheng', name: '周衡', role: '大学同学', color: '#93d6ba', assistant: '自带助手' },
  linxi: { id: 'linxi', name: '林溪', role: '室友', color: '#f3b6d0', assistant: '自带助手' },
  chenmo: { id: 'chenmo', name: '陈默', role: '发小', color: '#c9de8f', assistant: null },
  sutang: { id: 'sutang', name: '苏棠', role: '读书会', color: '#f2cd8c', assistant: '自带助手' },
  hechuan: { id: 'hechuan', name: '贺川', role: '读书会', color: '#e3cba8', assistant: null },
};

// 「今天」的示例消息按当前时间往前推，避免新发的消息比示例消息还早。
const ago = (min) => {
  const now = new Date();
  const t = Math.max(0, now.getHours() * 60 + now.getMinutes() - min);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

let n = 0;
const m = (from, day, time, text, extra = {}) => ({
  id: `m${++n}`,
  from,
  day,
  time,
  text,
  ...extra,
});

const trip = [
  m('zhixia', '昨天', '20:12', '这周末天气不错，要不要出去走走？我看了两个地方。'),
  m('zhixia', '昨天', '20:12', '', { file: { name: '周末路线对比.pdf', size: '1.2 MB', ext: 'PDF' } }),
  m('chenmo', '昨天', '20:30', '我都行，只要不用早起。'),
  m('zhouheng', '今天', ago(78), '我投莫干山露营。那个营地我去年去过，晚上能看星星，帐篷我有两顶。', { id: 'trip-camp' }),
  m('linxi', '今天', ago(75), '露营好是好，但周六夜里预报有雨吧？淋一晚上我可不干。', { replyTo: 'trip-camp' }),
  m('zhouheng', '今天', ago(72), '你看的是哪家预报？我这边显示只是多云。'),
  m('zhixia', '今天', ago(69), '那就安吉的民宿？有院子能烧烤，下雨也不怕。就是六个人要订两间，人均贵一百多。', { id: 'trip-stay' }),
  m('chenmo', '今天', ago(66), '贵一点没事，有床就行。', { replyTo: 'trip-stay' }),
  m('sutang', '今天', ago(64), '我查了下：周六夜间的降雨概率，两家预报分别是 30% 和 60%，差得挺多。营地周五中午前可以免费退订；民宿只剩两间，今晚不订可能就没了。', { viaAI: true }),
  m('zhixia', '今天', ago(60), '@汪涛 就差你没表态了，露营还是民宿？今晚得定。'),
];

const book = [
  m('hechuan', '昨天', '16:05', '这个月共读《山月记》，明晚八点线上聊。想聊的问题可以先丢在这儿，也可以让自己的助手先帮忙准备：\n1. 李徵为什么会变成虎\n2. 「怯懦的自尊心」怎么理解\n3. 你身边有没有这样的人'),
  m('sutang', '昨天', '16:20', '', { file: { name: '山月记_划线摘录.pdf', size: '320 KB', ext: 'PDF' } }),
  m('sutang', '昨天', '16:21', '我把划线的句子整理了一份，最戳我的是讲自尊心的那一段。', { id: 'book-quote' }),
  m('linxi', '昨天', '16:40', '那段我读了三遍……想听听大家觉得他是可怜还是活该。', { replyTo: 'book-quote' }),
  m('hechuan', '今天', ago(28), '提醒：今晚八点，迟到的自罚朗读一段。'),
  m('sutang', '今天', ago(25), '那我先练练嗓子。'),
];

const dmLinxi = [
  m('linxi', '昨天', '18:10', '', { file: { name: '烧烤清单.xlsx', size: '18 KB', ext: 'XLS' } }),
  m('linxi', '昨天', '18:11', '如果去民宿，烧烤的东西我列了个单子，你看看还缺什么。', { id: 'linxi-list' }),
  m('me', '昨天', '18:30', '缺孜然和炭。炭我来买。', { replyTo: 'linxi-list' }),
  m('linxi', '昨天', '18:34', '好，那肉归我。'),
  m('linxi', '今天', ago(50), '群里你快表个态，知夏等着订房呢。'),
];

const dmZhouheng = [
  m('zhouheng', '昨天', '21:05', '跟你说个事，营地我其实已经付了 200 块定金……'),
  m('me', '昨天', '21:12', '啊？那你怎么不在群里说。'),
  m('zhouheng', '昨天', '21:13', '怕大家觉得我先斩后奏。不过周五中午前能全退，问题不大。', { id: 'zh-deposit' }),
  m('me', '昨天', '21:15', '行，我先不说，看看大家怎么选。', { replyTo: 'zh-deposit' }),
];

const dmSutang = [
  m('sutang', '周二', '14:08', '上次借你的那本书我看完了，周末带给你。'),
  m('me', '周二', '14:15', '不急，你慢慢看。'),
  m('sutang', '周二', '14:16', '真看完了，结尾绝了。'),
];

export const conversations = [
  {
    id: 'g-trip',
    type: 'group',
    name: '周末去哪儿',
    glyph: '周',
    members: ['me', 'zhixia', 'zhouheng', 'linxi', 'chenmo', 'sutang'],
    messages: trip,
    unread: 0,
    pinned: true,
  },
  {
    id: 'g-book',
    type: 'group',
    name: '慢读会',
    glyph: '读',
    members: ['me', 'sutang', 'linxi', 'hechuan'],
    messages: book,
    unread: 2,
  },
  { id: 'dm-linxi', type: 'dm', peer: 'linxi', members: ['me', 'linxi'], messages: dmLinxi, unread: 1 },
  { id: 'dm-zhouheng', type: 'dm', peer: 'zhouheng', members: ['me', 'zhouheng'], messages: dmZhouheng, unread: 0 },
  { id: 'dm-sutang', type: 'dm', peer: 'sutang', members: ['me', 'sutang'], messages: dmSutang, unread: 0 },
];

// 个人 AI 的私下对话（仅本人可见），按会话分开存放。
export const aiThreads = {
  'g-trip': [
    { id: 'a1', role: 'me', text: '帮我理一下大家现在的分歧' },
    {
      id: 'a2',
      role: 'ai',
      text: '现在是两个方案：\n· 周衡：莫干山露营，有帐篷，能看星星。\n· 许知夏：安吉民宿，能烧烤、不怕雨，人均贵一百多。\n\n卡住的点其实只有一个：周六夜里到底下不下雨。',
    },
    { id: 'a3', role: 'me', text: '我两边都不想扫兴，帮我起草一条回复' },
    {
      id: 'a4',
      role: 'ai',
      text: '写了一版折中的。你可以改完再发，发不发由你决定。',
      draft: {
        status: 'draft',
        text: '我投一个折中方案：民宿今晚先订上保底，营地也先留着，反正周五中午前能免费退。周五早上再看一眼预报，不下雨就去看星星，下雨就在院子里烧烤。\n@周衡 帐篷先别收；@许知夏 订房定金我来付。',
      },
    },
  ],
};
