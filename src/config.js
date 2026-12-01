// ============================================================
// 奶蛙神社配置：稀有度、签↔图映射、图↔音映射、无厘头文案池
// ============================================================

import laughBelly from './media/img/laugh-belly.webp';
import laughHead from './media/img/laugh-head.webp';
import laughPoint from './media/img/laugh-point.webp';
import shock from './media/img/shock.webp';
import think from './media/img/think.webp';
import boba from './media/img/boba.webp';
import school from './media/img/school.webp';
import nap from './media/img/nap.webp';
import rain from './media/img/rain.gif';

import sfxGaga from './media/sfx/gaga.mp3';
import sfxLaugh from './media/sfx/laugh.wav';
import sfxAndy from './media/sfx/andy.mp3';

export const SFX = {
  gaga: sfxGaga, // 嘎嘎滴啦虾：只给抱头震惊
  laugh: sfxLaugh, // 笑声：所有笑着的奶蛙
  andy: sfxAndy, // 安迪：其他
};

// 音效跟着图片走，不要在签上单独配音效：
//   'laugh' = 笑着的奶蛙固定配笑声
//   'gaga'  = 抱头震惊固定配嘎嘎滴啦虾
//   'mix'   = 其他图每次出签在安迪 / 嘎嘎滴啦虾里随机选一个（安迪别太多）
export const IMAGES = {
  laughBelly: { src: laughBelly, sfx: 'laugh', alt: '奶蛙捂肚子狂笑' },
  laughHead: { src: laughHead, sfx: 'laugh', alt: '奶蛙抱头仰天大笑' },
  laughPoint: { src: laughPoint, sfx: 'laugh', alt: '奶蛙叉腰指着你笑' },
  shock: { src: shock, sfx: 'gaga', alt: '奶蛙抱头震惊' },
  think: { src: think, sfx: 'mix', alt: '奶蛙托腮思索' },
  boba: { src: boba, sfx: 'mix', alt: '奶蛙喝奶茶' },
  school: { src: school, sfx: 'mix', alt: '奶蛙背书包上学' },
  nap: { src: nap, sfx: 'mix', alt: '奶蛙打盹' },
  rain: { src: rain, sfx: 'mix', alt: '奶蛙雨夜忧郁' },
};
export const MIX_SFX = ['andy', 'gaga'];

// 每个等级的「总概率」（%），等级内平均分给每支签。数字故意凑 67 / 69 / 91 梗。
// 这几个加起来正好 100：0.91 + 6.7 + 9.1 + 6.9 + 6.7 + 69.69
// 新增等级没写在这里的话，每支签按 DEFAULT_SIGN_ODDS 算，最后统一归一化。
export const TIER_ODDS = {
  SSR: 0.91,
  上上签: 6.7,
  大吉: 9.1,
  中吉: 6.9,
  小吉: 6.7,
  大凶: 69.69,
};
export const DEFAULT_SIGN_ODDS = 3;

// 抽象指数：一半概率出梗数字
export const MEME_ABSURDITY = [67, 69, 91, 6.7, 6.9, 9.1, 67.67, 69.69, 91.91, 0.67, 676, 691];
export const SSR_ABSURDITY = [999, 676, 6767, 9191];

// 功德里程碑（每满 100 循环一次）。at = 当前这一轮的功德数，100 那一档会给「下一发必中 SSR」
export const MERIT_MILESTONES = [
  { at: 10, msg: '功德 +10。然而并没有什么用' },
  { at: 50, msg: 'Huss Huss Huss' },
  { at: 67, msg: '6767676767' },
  { at: 91, msg: '还有暗广' },
  { at: 100, msg: '功德圆满！！！下一发必中 SSR', guarantee: true },
];

// 按签名（【等级 · 名字】里的名字）指定图片
export const SIGN_MEDIA = {
  换师显灵: 'laughHead',
  延期神迹: 'laughBelly',
  候补天选: 'laughPoint',
  组队躺赢: 'nap',
  硅基代打: 'think',
  免费奶茶: 'boba',
  社交隐身: 'think',
  远征早八: 'school',
  阴间晚课: 'rain',
  梦游讲堂: 'nap',
  孤胆大腿: 'shock',
  爬坡绝望: 'shock',
  水漫金山: 'rain',
  晚间铁馆: 'think',
  图书馆刺客: 'shock',
  迷失博尔特: 'shock',
  宿管警告: 'rain',
  避雷战神: 'laughPoint',
  奶蛙转世: 'laughBelly',
};

// CSV 里新加的签如果上面没配，按等级兜底（思索 / 大笑 是最出名的两张）
export const TIER_DEFAULT_MEDIA = {
  SSR: 'laughBelly',
  上上签: 'laughHead',
  大吉: 'laughPoint',
  中吉: 'laughBelly',
  小吉: 'think',
  大凶: 'shock',
};
export const FALLBACK_MEDIA = 'think';

// 每个等级的视觉主题
export const TIER_THEME = {
  SSR: { color: '#ff2bd6', ink: '#fff', label: 'SSR', vibe: 'ssr', mood: '出货了！！！' },
  上上签: { color: '#ffb000', ink: '#1a1a1a', label: '上上签', vibe: 'lucky', mood: '奶蛙显灵' },
  大吉: { color: '#ff4d6d', ink: '#fff', label: '大吉', vibe: 'lucky', mood: '赢麻了' },
  中吉: { color: '#3d9bff', ink: '#fff', label: '中吉', vibe: 'meh', mood: '还行吧' },
  小吉: { color: '#20c46b', ink: '#fff', label: '小吉', vibe: 'meh', mood: '苟住了' },
  大凶: { color: '#2b0a3d', ink: '#b6ff3b', label: '大凶', vibe: 'doom', mood: '寄' },
};
export const DEFAULT_THEME = { color: '#555', ink: '#fff', label: '？？签', vibe: 'meh', mood: '玄学' };

// ---------------- 无厘头文案池 ----------------

export const MARQUEE = [
  'UCLA 奶蛙神社 · 心诚则灵 · 心不诚也灵',
  '本神社不接受 Bruin Bucks',
  '奶蛙享年四日 · 永远活在我们的 Group Chat 里',
  '抽到大凶请默念三遍：GPA 是身外之物',
  '本签文不构成任何选课建议',
  'Boelter Hall 内抽签无效（因为没信号）',
  '已开光 · 已过 RA 检查 · 已交 Late Fee',
  '奶蛙讣告已发小红书，欢迎前往上香 🕯️',
];

export const LOADING_LINES = [
  '正在连线奶蛙在天之灵…',
  '正在贿赂 Registrar…',
  '正在 Boelter Hall 寻找信号…失败',
  '正在计算你的 GPA 方差…',
  '正在请教授改梦…',
  '正在排 BFit 的队…',
  '正在把 Waitlist 往前挪一位…',
  '正在给 De Neve River 放水…',
  '正在用 ChatGPT 写签文…（不是）',
  '奶蛙正在托腮思索…',
  '正在爬 Bruin Walk 的坡…',
  '正在偷喝你的奶茶…',
];

export const YI = [
  '逃早八', '喝全糖奶茶', '去 In-N-Out 点 Animal Style', '在 Powell 门口发呆', '提前三周写 Paper（做梦）',
  '对着 Royce Hall 许愿', '去 Diddy Riese 买饼干', '给教授发一封措辞得体的邮件', '在 Janss Steps 晒太阳',
  '和奶家人一起抽象', '睡到自然醒', '吃 Bruin Plate 假装健康',
];

export const JI = [
  '打开 MyUCLA 成绩页', '在 Boelter 找信号', '和 RA 对视', '徒步爬坡回宿舍', '选 1.5 分教授',
  '组队找大腿', '晚上去 BFit', '相信 Office Hour 人不多', '在图书馆坐印度老哥旁边', '下雨天走 De Neve Drive',
  '查 Bruinwalk 评分（会哭）', '假装看懂 Syllabus',
];

export const LUCKY_PLACES = [
  'Powell Library 二楼', 'Bruin Bear 屁股后面', 'Ackerman 地下', 'Sculpture Garden', 'Kerckhoff Coffee',
  'Hill 上随便一个 Dining Hall', 'Royce Hall 台阶', 'Inverted Fountain', 'Pauley Pavilion 门口', 'Westwood 的 Target',
];

export const DROP_LINES = [
  '签掉地上了，奶蛙帮你捡起来了。',
  '签筒里飞出两支签，奶蛙吃掉了一支。',
  '这支签被奶蛙舔过，更灵了。',
  '奶蛙看了一眼你的签，笑出了声。',
];

// 小红书引流：奶蛙讣告帖。xsec_token 参数别删，小红书网页版没它会打不开。
export const XHS_URL =
  'https://www.xiaohongshu.com/discovery/item/6ad162e3000000000202a79a?source=webshare&xhsshare=pc_web&xsec_token=ABdolv_d2bO1nO6jMqKlX6bW0c6dFq4_peE5D4PRyCF-g=&xsec_source=pc_share';
// 微信里点不开小红书链接，改成复制这段「口令」，用户去小红书 App 里粘贴就能打开
export const XHS_SHARE_TEXT = `【讣告｜悼念 UCLA 奶蛙 - 呱呱叫大教主 | 小红书 - 你的生活兴趣社区】 😆 T3CnX9WcEUWHbEE 😆 ${XHS_URL}`;

export const FRIEND_BANNER = (title) => `你朋友抽到了${title}，点这里看看，然后轮到你了 👇`;
