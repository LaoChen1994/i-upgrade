// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Narrative Transmissions (A.R.I.A. Radio) & 8 Discoverable Wasteland Field Logs
// Coordinate Convention: Three.js Y-Up (+X = East, -X = West, -Z = North, +Z = South)
// ============================================================================

import type { FieldLogEntry, NarrativeTransmission } from './types';

export const INTRO_BRIEFING = {
  year: '公元 2147 年 · 陨落纪元第 9 年',
  location: '曙光前哨（OUTPOST DAWN）· 北纬 34° 焦土高地',
  protagonist: '回声七号（ECHO-7）',
  aiCompanion: 'A.R.I.A. 战术中枢',
  headline: '最后一座方舟信标，正在等待黎明。',
  paragraphs: [
    '九年前，「虚空蜂巢」撕裂了近地轨道防线。九成人类文明在七十二小时内沉入灰烬，幸存的深空方舟舰队被迫撤离太阳系外缘。',
    '你是曙光前哨最后一名苏醒的轨道特种工程师——代号「回声七号」。在你身后，是地球表面仅存的一座「方舟信标」。只要守住它完成十轮充能循环，穿透星际尘埃的求救脉冲便会召回轨道净空舰队。',
    '白昼短暂，黑夜致命。趁天穹尚未暗下，踏入四大废土扇区搜寻废金属、以太晶核与失落遗物，在前哨筑起钢铁火力网——活到天亮。',
  ],
} as const;

export const NARRATIVE_TRANSMISSIONS: readonly NarrativeTransmission[] = [
  // Intro
  {
    id: 'aria_intro_01',
    speaker: 'A.R.I.A.',
    speakerTitle: '曙光前哨战术人工智能',
    trigger: 'intro',
    text: '休眠舱解除锁定。欢迎回到焦土，回声七号。方舟信标核心已点火，充能进度 0%——请立即在平台周边布置首道防线，并探索废土搜集补给。',
    durationSec: 8,
    priority: 'normal',
  },

  // Waves 1–10 Start Transmissions
  {
    id: 'aria_wave_1',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 1,
    text: '信标能量波动已暴露前哨坐标！北侧灰烬平原涌出第一批虚空爬虫。脉冲哨戒炮与你的 MK-IV 卡宾枪足以击溃它们。',
    durationSec: 6.5,
    priority: 'normal',
  },
  {
    id: 'aria_wave_2',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 2,
    text: '光谱分析发现高腐蚀性酸液信号！蚀酸喷射虫会停留在中距离狙击你的炮塔，请主动前压点杀或以壁垒遮挡。',
    durationSec: 6.5,
    priority: 'normal',
  },
  {
    id: 'aria_wave_3',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 3,
    text: '地面震动读数飙升——重甲掘进兽从东西两翼同时压上！它们厚重的黑曜甲壳能抵消常规弹药，建议搭配等离子迫击炮或极寒滞缓塔。',
    durationSec: 7,
    priority: 'normal',
  },
  {
    id: 'aria_wave_4',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 4,
    text: '小心背后，回声七号！空间褶皱显示相位猎杀者已直接锁定你的外骨骼热源——随时准备按 Space 冲刺规避致命突袭！',
    durationSec: 7,
    priority: 'urgent',
  },
  {
    id: 'aria_wave_5',
    speaker: 'A.R.I.A.',
    speakerTitle: '最高级威胁警报',
    trigger: 'wave_start',
    waveNumber: 5,
    text: '警报！东南黑曜裂隙出现泰坦级生物反应——「裂隙巨兽」正朝信标狂奔！留好你的轨道打击(Q)，注意躲避它的震地冲击波！',
    durationSec: 8,
    priority: 'urgent',
  },
  {
    id: 'aria_wave_6',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 6,
    text: '裂隙巨兽已倒下，但蜂巢正在改变战术。低空雷达捕捉到多架虚空母巢体——电弧特斯拉塔的连锁雷击对付蜂群幼体有奇效。',
    durationSec: 7,
    priority: 'normal',
  },
  {
    id: 'aria_wave_7',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 7,
    text: '四象限同时失守预警！蜂巢正在从东南西北全向合围前哨。检查你的元素羁绊进度，用聚能阵列与超频脉冲(E)稳住整条防线。',
    durationSec: 7,
    priority: 'urgent',
  },
  {
    id: 'aria_wave_8',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 8,
    text: '方舟信标充能已突破 70%，深空轨道隐约传来回应杂音！蜂巢感到了恐惧，正发动赤潮总攻——顶住这波！',
    durationSec: 7,
    priority: 'urgent',
  },
  {
    id: 'aria_wave_9',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 9,
    text: '充能 80%……云层上方正在汇聚毁灭级的虚空重力场。另一头强化裂隙巨兽作为先驱袭来，这之后就是真正的终局！',
    durationSec: 7.5,
    priority: 'urgent',
  },
  {
    id: 'aria_wave_10',
    speaker: 'A.R.I.A.',
    speakerTitle: '终局协议激活',
    trigger: 'wave_start',
    waveNumber: 10,
    text: '方舟充能 90%！「虚空主宰·利维坦」降临战场！九年前正是它击沉了人类的最后希望——今晚，由我们在余烬中改写结局！',
    durationSec: 8.5,
    priority: 'urgent',
  },

  // Wave Clear Milestones
  {
    id: 'aria_clear_5',
    speaker: 'ECHO-7',
    speakerTitle: '回声七号 · 外骨骼频道',
    trigger: 'wave_clear',
    waveNumber: 5,
    text: '泰坦级目标确认歼灭。信标充能过半……A.R.I.A.，记录战损，趁日出前我再去晶簇陨坑摸一趟补给。',
    durationSec: 6,
    priority: 'normal',
  },
  {
    id: 'aria_clear_9',
    speaker: 'ORBITAL-CMD',
    speakerTitle: '深空方舟舰队 · 微弱频段',
    trigger: 'wave_clear',
    waveNumber: 9,
    text: '……滋滋……这里是方舟旗舰「晨星号」……地球地表竟然还有回应信号？！坚持最后一轮充能，轨道净空火力正在折跃！',
    durationSec: 8,
    priority: 'urgent',
  },

  // Endless Mode
  {
    id: 'aria_endless_start',
    speaker: 'A.R.I.A.',
    speakerTitle: '超载协议 · 无尽模式',
    trigger: 'endless_milestone',
    waveNumber: 11,
    text: '轨道撤离通道已稳固，但你选择了留守清理残余蜂巢。警告：裂隙能量正在呈指数级攀升——看看人类钢铁能抵挡到第几夜吧！',
    durationSec: 7.5,
    priority: 'normal',
  },

  // Dynamic Combat Alerts
  {
    id: 'aria_low_beacon_50',
    speaker: 'A.R.I.A.',
    speakerTitle: '核心损伤警报',
    trigger: 'low_beacon_hp',
    text: '警告！方舟信标外壳耐久低于 50%！立即回防清剿近点敌人，或靠近信标使用超频脉冲(E)紧急抢修！',
    durationSec: 6,
    priority: 'urgent',
  },
  {
    id: 'aria_low_beacon_25',
    speaker: 'A.R.I.A.',
    speakerTitle: '致命熔毁警报',
    trigger: 'low_beacon_hp',
    text: '紧急警报！信标核心出现裂纹，耐久低于 25%！一旦熄灭，地球将彻底坠入永夜！',
    durationSec: 6.5,
    priority: 'urgent',
  },

  // Relic Discovery
  {
    id: 'aria_relic_found',
    speaker: 'A.R.I.A.',
    speakerTitle: '废土勘探数据链',
    trigger: 'relic_discovered',
    text: '已截获旧时代遗物加密芯片！物资与时空碎片已同步转入前哨库存，外勤日志已归档。',
    durationSec: 5.5,
    priority: 'normal',
  },

  // Endings
  {
    id: 'aria_victory',
    speaker: 'ORBITAL-CMD',
    speakerTitle: '深空方舟舰队 · 全频段广播',
    trigger: 'victory',
    text: '虚空主宰生命信号归零！方舟信标充能 100%！轨道净空光束已锁定黑曜裂隙——回声七号，你为全人类守住了黎明。',
    durationSec: 9,
    priority: 'urgent',
  },
  {
    id: 'aria_defeat',
    speaker: 'A.R.I.A.',
    speakerTitle: '黑匣子应急协议',
    trigger: 'defeat',
    text: '方舟信标离线……正在封存本次作战的时空碎片与战术数据回传机库。不要放弃，回声七号——下一个时间循环里，我们会更强。',
    durationSec: 8,
    priority: 'urgent',
  },
];

// ============================================================================
// 8 Discoverable Wasteland Field Logs (2 per Biome)
// ============================================================================

export const FIELD_LOGS: readonly FieldLogEntry[] = [
  // Ashen Flats (Northwest: -X, -Z)
  {
    id: 'log_ashen_01',
    code: 'LOG-AF-01',
    title: '最后一班撤离车队',
    author: '中尉 陈默 · 第14工兵连',
    timestamp: '2138.11.04 04:17',
    biomeId: 'ashen_flats',
    worldPos: [-38, -34],
    rewardScrap: 45,
    rewardCrystal: 6,
    rewardChronoShards: 12,
    content:
      '高架桥在三分钟前塌了。运输车里满载着给曙光前哨的脉冲炮核心，我们没法把车开上去，只能把弹药箱埋进灰烬。如果将来还有活着的人路过这里——拆走所有能用的金属，别回头。',
  },
  {
    id: 'log_ashen_02',
    code: 'LOG-AF-02',
    title: '焦土上的向日葵',
    author: '生态学家 林蔚',
    timestamp: '2139.03.19 16:42',
    biomeId: 'ashen_flats',
    worldPos: [-62, -52],
    rewardScrap: 55,
    rewardCrystal: 10,
    rewardChronoShards: 15,
    content:
      '火山灰遮蔽阳光整整一百二十天，我原以为地表再也不会长出绿色。可今天在生锈的聚能板阴影下，我看见一株变异向日葵正朝着方舟信标的蓝光转向。连植物都知道，希望就在那座高台上。',
  },

  // Crystal Crater (Northeast: +X, -Z)
  {
    id: 'log_crystal_01',
    code: 'LOG-CC-01',
    title: '会歌唱的陨石',
    author: '首席地质官 K. 瓦伦丁',
    timestamp: '2138.10.29 22:05',
    biomeId: 'crystal_crater',
    worldPos: [42, -36],
    rewardScrap: 35,
    rewardCrystal: 16,
    rewardChronoShards: 15,
    content:
      '这些坠落的蓝紫色晶体不是矿石，而是虚空蜂巢用于曲率跃迁的生物电容。我们将其命名为「以太晶核」。讽刺的是，它们既毁灭了我们的城市，也能为我们的等离子炮与特斯拉线圈提供近乎无限的能量。',
  },
  {
    id: 'log_crystal_02',
    code: 'LOG-CC-02',
    title: '冰封采样队遗言',
    author: '探险员 734-B',
    timestamp: '2140.01.12 01:50',
    biomeId: 'crystal_crater',
    worldPos: [64, -58],
    rewardScrap: 45,
    rewardCrystal: 22,
    rewardChronoShards: 18,
    content:
      '液氮制冷罐在陨坑深处发生共鸣，整片虫群被瞬间冻成晶莹的雕像。记住这个发现：低温会让虚空甲壳变得像玻璃一样脆弱。把极寒塔和穿甲火控配在一起，那是我们找到的唯一弱点。',
  },

  // Sunken Relay (Southwest: -X, +Z)
  {
    id: 'log_relay_01',
    code: 'LOG-SR-01',
    title: '回声计划启动令',
    author: '轨道总司令部 · 绝密档案',
    timestamp: '2138.11.09 19:00',
    biomeId: 'sunken_relay',
    worldPos: [-40, 42],
    rewardScrap: 50,
    rewardCrystal: 12,
    rewardChronoShards: 18,
    content:
      '方舟舰队必须在三小时内撤出柯伊伯带。我们将七名最顶尖的战地工程师封入深层休眠舱，编号「回声一至七号」。每隔一年唤醒一人，直至有人成功点亮曙光信标……愿最后醒来的人，能替我们看完日出。',
  },
  {
    id: 'log_relay_02',
    code: 'LOG-SR-02',
    title: '回声六号的最后校准',
    author: '回声六号（ECHO-6）',
    timestamp: '2146.08.14 03:33',
    biomeId: 'sunken_relay',
    worldPos: [-66, 56],
    rewardScrap: 65,
    rewardCrystal: 16,
    rewardChronoShards: 22,
    content:
      '我撑到了第九夜，最后倒在黑曜裂隙的冲锋下。别难过，七号——我已经修好了近地卫星的轨道打击链路，把全部战术蓝图上传给了 A.R.I.A.。剩下的路，交给你走完。',
  },

  // Obsidian Rift (Southeast: +X, +Z)
  {
    id: 'log_rift_01',
    code: 'LOG-OR-01',
    title: '裂缝之下的心跳',
    author: '无人侦察机 黑匣子 #09',
    timestamp: '2145.05.01 11:20',
    biomeId: 'obsidian_rift',
    worldPos: [46, 44],
    rewardScrap: 60,
    rewardCrystal: 20,
    rewardChronoShards: 24,
    content:
      '[音频转译] 地下三百米存在规律性低频脉动，频率与信标充能同步。警告：虚空蜂巢并非盲目掠食，它们正在孵化一头名为「利维坦」的轨道级母体，意图在信标满载前将其连根抹除。',
  },
  {
    id: 'log_rift_02',
    code: 'LOG-OR-02',
    title: '时空碎片的真相',
    author: 'A.R.I.A. · 隐藏自检日志',
    timestamp: '2147.00.00 00:00',
    biomeId: 'obsidian_rift',
    worldPos: [68, 62],
    rewardScrap: 75,
    rewardCrystal: 28,
    rewardChronoShards: 30,
    content:
      '裂隙边缘析出的金色晶体能短暂逆转局部熵增。每当你倒下，我便燃烧这些「时空碎片」将你的神经记忆与机库蓝图写入更优的因果分支。这不是轮回，回声七号——这是人类向宇宙讨回明天的方式。',
  },
];
