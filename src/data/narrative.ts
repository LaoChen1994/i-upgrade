// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Narrative Transmissions (A.R.I.A. Radio) & 8 Discoverable Wasteland Field Logs
// Coordinate Convention: Three.js Y-Up (+X = East, -X = West, -Z = North, +Z = South)
// ============================================================================

import type { EnemyId, FieldLogEntry, NarrativeTransmission } from './types';
import type { MechId } from './mechs';

export type BossEncounterId = Extract<
  EnemyId,
  'rift_behemoth' | 'overlord_leviathan' | 'void_sovereign'
>;

export interface ScriptedRadioLine {
  id: string;
  speaker: NarrativeTransmission['speaker'];
  speakerTitle: string;
  text: string;
  durationSec: number;
  priority: 'normal' | 'urgent';
}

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
    speakerTitle: '前哨战术助手',
    trigger: 'intro',
    text: '回声七号上线！白天按 B 一键布阵或 1-8 造塔，跑去野外捡资源占电站；晚上用 Q「天降轰炸」和 E「全塔超频维修」守住基地！',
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
    text: '第 1 波怪从北边冲过来了！用脉冲机枪塔配合主武器轻松清理它们。',
    durationSec: 6.5,
    priority: 'normal',
  },
  {
    id: 'aria_wave_2',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 2,
    text: '注意远程吐酸怪！它们会停在远处打炮塔，记得冲出去点杀或放合金防爆墙挡伤害。',
    durationSec: 6.5,
    priority: 'normal',
  },
  {
    id: 'aria_wave_3',
    speaker: 'A.R.I.A.',
    speakerTitle: '战术预警频道',
    trigger: 'wave_start',
    waveNumber: 3,
    text: '重甲肉盾从东西两路压上来了！普通子弹打着偏硬，赶紧补等离子迫击炮或冰霜减速塔。',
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

// ============================================================================
// Mech-Specific Deployment Voices & Tactical Briefings
// ============================================================================

export const MECH_DEPLOYMENT_COMMS: Readonly<Record<MechId, ScriptedRadioLine>> = {
  echo7: {
    id: 'mech_deploy_echo7',
    speaker: 'ECHO-7',
    speakerTitle: '回声七号 · 战术工兵频道',
    text: '炮塔到位、电网满载——今晚让他们有来无回。',
    durationSec: 4.5,
    priority: 'normal',
  },
  titan_x: {
    id: 'mech_deploy_titan_x',
    speaker: 'ECHO-7',
    speakerTitle: '泰坦十号 · 重装先锋频道',
    text: '重甲已锁死。防线在我身后，谁也别想越过一步。',
    durationSec: 4.5,
    priority: 'normal',
  },
  valkyrie_9: {
    id: 'mech_deploy_valkyrie_9',
    speaker: 'ECHO-7',
    speakerTitle: '女武神九号 · 潜猎频道',
    text: '猎杀频道切入。看好了，我会把它们的首领切成碎片。',
    durationSec: 4.5,
    priority: 'normal',
  },
  solaris_0: {
    id: 'mech_deploy_solaris_0',
    speaker: 'ECHO-7',
    speakerTitle: '曜阳零号 · 星穹阵列频道',
    text: '星穹阵列共鸣完成。以恒星之火，焚尽永夜。',
    durationSec: 4.5,
    priority: 'normal',
  },
};

export const MECH_ARIA_BRIEFINGS: Readonly<Record<MechId, ScriptedRadioLine>> = {
  echo7: {
    id: 'aria_intro_01',
    speaker: 'A.R.I.A.',
    speakerTitle: '前哨战术助手',
    text: '回声七号上线！白天按 B 一键布阵或 1-8 造塔，跑去野外捡资源占电站；晚上用 Q「天降轰炸」和 E「全塔超频维修」守住基地！',
    durationSec: 7.5,
    priority: 'normal',
  },
  titan_x: {
    id: 'aria_intro_titan_x',
    speaker: 'A.R.I.A.',
    speakerTitle: '前哨战术助手',
    text: '泰坦十号已接入防线！按 1-8 或 B 一键造塔，开打时用 Q「震地大锤」晕怪、E「护盾大罩子」回盾修塔，按 I 可随时换装备。',
    durationSec: 7.5,
    priority: 'normal',
  },
  valkyrie_9: {
    id: 'aria_intro_valkyrie_9',
    speaker: 'A.R.I.A.',
    speakerTitle: '前哨战术助手',
    text: '女武神九号机动就绪！白天靠高移速跑图捡晶核、占电站；开打用 Q「追踪飞刀雨」和 E「极速狂飙」收割，按 I 随时换装备。',
    durationSec: 7.5,
    priority: 'normal',
  },
  solaris_0: {
    id: 'aria_intro_solaris_0',
    speaker: 'A.R.I.A.',
    speakerTitle: '前哨战术助手',
    text: '曜阳零号电网超载就绪！自带 +20 电力让炮塔更猛——用 Q「穿透大激光」扫怪、E「金色增幅塔」给炮塔狂加速，按 B 可一键布阵！',
    durationSec: 7.5,
    priority: 'normal',
  },
};

// ============================================================================
// Boss Encounter Radio Callouts & Mech-Specific Counter Responses
// ============================================================================

export const BOSS_ENCOUNTER_COMMS: Readonly<Record<BossEncounterId, ScriptedRadioLine>> = {
  rift_behemoth: {
    id: 'boss_encounter_rift_behemoth',
    speaker: 'A.R.I.A.',
    speakerTitle: '最高级威胁警报 · 裂隙巨兽',
    text: '高能震动警报！「裂隙巨兽」已冲出黑曜裂隙——注意躲开红色震地重击与冲锋，全火力轰穿它的重甲！',
    durationSec: 6.2,
    priority: 'urgent',
  },
  overlord_leviathan: {
    id: 'boss_encounter_overlord_leviathan',
    speaker: 'ORBITAL-CMD',
    speakerTitle: '晨星旗舰 · 轨道紧急直连',
    text: '全频段警报！「虚空主宰·利维坦」降临战场！九年前正是它击沉了轨道防线——躲开虚空红圈，把它彻底留在这里！',
    durationSec: 6.8,
    priority: 'urgent',
  },
  void_sovereign: {
    id: 'boss_encounter_void_sovereign',
    speaker: 'ORBITAL-CMD',
    speakerTitle: '深空监测网 · 星蚀零级警报',
    text: '空间曲率撕裂！「星蚀之影·虚空君王」切入战区！它会瞬移突袭并召下星陨风暴——盯紧红圈，用冲刺和天基大招反制！',
    durationSec: 6.8,
    priority: 'urgent',
  },
};

export const MECH_BOSS_RESPONSE_COMMS: Readonly<
  Record<MechId, Readonly<Record<BossEncounterId, ScriptedRadioLine>>>
> = {
  echo7: {
    rift_behemoth: {
      id: 'mech_boss_echo7_behemoth',
      speaker: 'ECHO-7',
      speakerTitle: '回声七号 · 战术工兵频道',
      text: '大块头来了？正合我意——全炮塔锁定弱点，把它的硬壳轰成废铁！',
      durationSec: 4.8,
      priority: 'normal',
    },
    overlord_leviathan: {
      id: 'mech_boss_echo7_leviathan',
      speaker: 'ECHO-7',
      speakerTitle: '回声七号 · 战术工兵频道',
      text: '九年前没算完的账，今晚连本带利讨回来。全防线火力全开！',
      durationSec: 5.0,
      priority: 'normal',
    },
    void_sovereign: {
      id: 'mech_boss_echo7_sovereign',
      speaker: 'ECHO-7',
      speakerTitle: '回声七号 · 战术工兵频道',
      text: '敢在信标面前玩空间瞬移？等我的天基大炮教它什么叫降维打击！',
      durationSec: 5.0,
      priority: 'normal',
    },
  },
  titan_x: {
    rift_behemoth: {
      id: 'mech_boss_titan_behemoth',
      speaker: 'ECHO-7',
      speakerTitle: '泰坦十号 · 重装先锋频道',
      text: '比吨位？正好试试我的震地大锤够不够硬！',
      durationSec: 4.6,
      priority: 'normal',
    },
    overlord_leviathan: {
      id: 'mech_boss_titan_leviathan',
      speaker: 'ECHO-7',
      speakerTitle: '泰坦十号 · 重装先锋频道',
      text: '管你什么虚空主宰——敢碰信标一步，我就把你砸进地底！',
      durationSec: 4.8,
      priority: 'normal',
    },
    void_sovereign: {
      id: 'mech_boss_titan_sovereign',
      speaker: 'ECHO-7',
      speakerTitle: '泰坦十号 · 重装先锋频道',
      text: '花招再多也没用。护盾拉满，来跟我的铁甲正面硬碰硬！',
      durationSec: 4.8,
      priority: 'normal',
    },
  },
  valkyrie_9: {
    rift_behemoth: {
      id: 'mech_boss_valkyrie_behemoth',
      speaker: 'ECHO-7',
      speakerTitle: '女武神九号 · 潜猎频道',
      text: '又大又笨重的靶子……看我绕后三秒切开它的核心。',
      durationSec: 4.6,
      priority: 'normal',
    },
    overlord_leviathan: {
      id: 'mech_boss_valkyrie_leviathan',
      speaker: 'ECHO-7',
      speakerTitle: '女武神九号 · 潜猎频道',
      text: '头号猎物终于露面了。刀锋已热，准备收割！',
      durationSec: 4.8,
      priority: 'normal',
    },
    void_sovereign: {
      id: 'mech_boss_valkyrie_sovereign',
      speaker: 'ECHO-7',
      speakerTitle: '女武神九号 · 潜猎频道',
      text: '跟我比速度和瞬移？有意思——看谁先倒下！',
      durationSec: 4.8,
      priority: 'normal',
    },
  },
  solaris_0: {
    rift_behemoth: {
      id: 'mech_boss_solaris_behemoth',
      speaker: 'ECHO-7',
      speakerTitle: '曜阳零号 · 星穹阵列频道',
      text: '区区裂隙巨兽，也配挡在恒星光束面前？彻底蒸发它。',
      durationSec: 4.6,
      priority: 'normal',
    },
    overlord_leviathan: {
      id: 'mech_boss_solaris_leviathan',
      speaker: 'ECHO-7',
      speakerTitle: '曜阳零号 · 星穹阵列频道',
      text: '戴森阵列已锁死目标。降下骄阳，终结这场永夜！',
      durationSec: 4.8,
      priority: 'normal',
    },
    void_sovereign: {
      id: 'mech_boss_solaris_sovereign',
      speaker: 'ECHO-7',
      speakerTitle: '曜阳零号 · 星穹阵列频道',
      text: '星蚀之影？在恒星烈焰面前，一切黑暗都会化作灰烬。',
      durationSec: 4.8,
      priority: 'normal',
    },
  },
};
