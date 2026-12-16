// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Permanent Tactical Achievement Medals & Chrono Shard Rewards (V3)
// ============================================================================

export type AchievementId =
  | 'ach_first_wave'
  | 'ach_iron_perimeter'
  | 'ach_master_engineer'
  | 'ach_synergy_awakened'
  | 'ach_legendary_evolution'
  | 'ach_titan_slayer'
  | 'ach_dawn_of_terra'
  | 'ach_wasteland_archivist'
  | 'ach_relic_hunter'
  | 'ach_vanguard_rush'
  | 'ach_orbital_wipe'
  | 'ach_endless_sentinel'
  | 'ach_solaris_ascendant'
  | 'ach_apex_forger'
  | 'ach_sovereign_bane'
  | 'ach_ark_superlaser'
  | 'ach_bastion_commander'
  | 'ach_elite_hunter'
  | 'ach_vault_breaker'
  | 'ach_contract_master'
  | 'ach_daily_champion';

export interface AchievementConfig {
  id: AchievementId;
  name: string;
  callsign: string;
  category: 'combat' | 'engineering' | 'exploration' | 'mastery';
  description: string;
  rewardChronoShards: number;
  iconGlyph: string;
  accentColor: string;
}

export const ACHIEVEMENTS: Record<AchievementId, AchievementConfig> = {
  ach_first_wave: {
    id: 'ach_first_wave',
    name: '初火守望',
    callsign: 'FIRST DAWN',
    category: 'combat',
    description: '成功抵御第 1 波异星夜袭，点燃曙光前哨首道防线。',
    rewardChronoShards: 25,
    iconGlyph: '★',
    accentColor: '#38bdf8',
  },
  ach_iron_perimeter: {
    id: 'ach_iron_perimeter',
    name: '钢铁堡垒',
    callsign: 'IRON PERIMETER',
    category: 'engineering',
    description: '单局同时部署至少 8 座防御设施构筑环状火力网。',
    rewardChronoShards: 35,
    iconGlyph: '⛨',
    accentColor: '#f59e0b',
  },
  ach_master_engineer: {
    id: 'ach_master_engineer',
    name: '军工宗师',
    callsign: 'APEX ENGINEER',
    category: 'engineering',
    description: '将任意一座防御塔战地强化至满级 Lv.3。',
    rewardChronoShards: 40,
    iconGlyph: '⚙',
    accentColor: '#fbbf24',
  },
  ach_synergy_awakened: {
    id: 'ach_synergy_awakened',
    name: '协议共振',
    callsign: 'SYNERGY ONLINE',
    category: 'mastery',
    description: '单局凑齐 2 件同系强化模块，激活任意战术羁绊。',
    rewardChronoShards: 30,
    iconGlyph: '⚡',
    accentColor: '#22d3ee',
  },
  ach_legendary_evolution: {
    id: 'ach_legendary_evolution',
    name: '终极质变',
    callsign: 'APEX EVOLUTION',
    category: 'mastery',
    description: '单局凑齐 4 件同系强化模块，觉醒满阶传说羁绊。',
    rewardChronoShards: 65,
    iconGlyph: '✦',
    accentColor: '#c084fc',
  },
  ach_titan_slayer: {
    id: 'ach_titan_slayer',
    name: '泰坦屠戮者',
    callsign: 'TITAN SLAYER',
    category: 'combat',
    description: '击杀第 5 波领主 Boss「裂隙巨兽·泰坦级」。',
    rewardChronoShards: 60,
    iconGlyph: '☠',
    accentColor: '#ef4444',
  },
  ach_dawn_of_terra: {
    id: 'ach_dawn_of_terra',
    name: '地球黎明',
    callsign: 'TERRA REBORN',
    category: 'mastery',
    description: '击溃第 10 波终极 Boss「虚空主宰·利维坦」，向轨道发回最后信标。',
    rewardChronoShards: 120,
    iconGlyph: '☀',
    accentColor: '#fde047',
  },
  ach_wasteland_archivist: {
    id: 'ach_wasteland_archivist',
    name: '废土考古家',
    callsign: 'ARCHIVIST',
    category: 'exploration',
    description: '累计在四大废土扇区解码至少 4 份旧时代外勤日志。',
    rewardChronoShards: 45,
    iconGlyph: '◈',
    accentColor: '#2dd4bf',
  },
  ach_relic_hunter: {
    id: 'ach_relic_hunter',
    name: '遗迹猎手',
    callsign: 'RELIC HUNTER',
    category: 'exploration',
    description: '单局在废土成功开启 3 个轨道遗迹空投舱。',
    rewardChronoShards: 40,
    iconGlyph: '❖',
    accentColor: '#fbbf24',
  },
  ach_vanguard_rush: {
    id: 'ach_vanguard_rush',
    name: '锋芒抢攻',
    callsign: 'VANGUARD RUSH',
    category: 'combat',
    description: '单局通过提前迎战（G）累计赢取至少 120 点额外废料奖励。',
    rewardChronoShards: 35,
    iconGlyph: '»',
    accentColor: '#fb923c',
  },
  ach_orbital_wipe: {
    id: 'ach_orbital_wipe',
    name: '天基清场',
    callsign: 'ORBITAL PURGE',
    category: 'combat',
    description: '单次释放轨道打击（Q）瞬间歼灭至少 5 名外星敌军。',
    rewardChronoShards: 50,
    iconGlyph: '◎',
    accentColor: '#38bdf8',
  },
  ach_endless_sentinel: {
    id: 'ach_endless_sentinel',
    name: '无尽守望者',
    callsign: 'ENDLESS GUARD',
    category: 'mastery',
    description: '通关战役后继续坚守，抵达无尽模式第 12 波以上。',
    rewardChronoShards: 100,
    iconGlyph: '∞',
    accentColor: '#a855f7',
  },
  ach_solaris_ascendant: {
    id: 'ach_solaris_ascendant',
    name: '曜阳降临',
    callsign: 'SOLARIS ASCEND',
    category: 'mastery',
    description: '驾驶星穹指挥机甲「曜阳零号」释放戴森聚变矩阵并完成一次波次守卫。',
    rewardChronoShards: 65,
    iconGlyph: '☼',
    accentColor: '#facc15',
  },
  ach_apex_forger: {
    id: 'ach_apex_forger',
    name: '星穹铸匠',
    callsign: 'APEX FORGER',
    category: 'engineering',
    description: '在机甲装备库中将任意一件实体装备精炼升星至满阶 +3。',
    rewardChronoShards: 85,
    iconGlyph: '✧',
    accentColor: '#fbbf24',
  },
  ach_sovereign_bane: {
    id: 'ach_sovereign_bane',
    name: '星蚀弑君者',
    callsign: 'SOVEREIGN BANE',
    category: 'combat',
    description: '击溃无尽终极领主「虚空君主·星蚀级」，夺回深空轨道主权。',
    rewardChronoShards: 180,
    iconGlyph: '♛',
    accentColor: '#f59e0b',
  },
  ach_ark_superlaser: {
    id: 'ach_ark_superlaser',
    name: '天基裁决',
    callsign: 'ARK SUPERLASER',
    category: 'combat',
    description: '充满轨道方舟超级电容并首次释放终极超武「天基恒星裂解炮 (R)」。',
    rewardChronoShards: 75,
    iconGlyph: '✵',
    accentColor: '#fde047',
  },
  ach_bastion_commander: {
    id: 'ach_bastion_commander',
    name: '前哨统帅',
    callsign: 'BASTION LORD',
    category: 'exploration',
    description: '深入荒废外围扇区并成功重启任意一座战前防卫炮堡并网作战。',
    rewardChronoShards: 60,
    iconGlyph: '♜',
    accentColor: '#fb923c',
  },
  ach_elite_hunter: {
    id: 'ach_elite_hunter',
    name: '精英猎手',
    callsign: 'ELITE HUNTER',
    category: 'combat',
    description: '单局累计猎杀 5 名带有变异词缀的精英异星单位。',
    rewardChronoShards: 55,
    iconGlyph: '❖',
    accentColor: '#e879f9',
  },
  ach_vault_breaker: {
    id: 'ach_vault_breaker',
    name: '秘境破壁者',
    callsign: 'VAULT BREAKER',
    category: 'exploration',
    description: '唤醒废土古遗迹星核密室并击溃全部精英守卫夺取秘宝。',
    rewardChronoShards: 80,
    iconGlyph: '❖',
    accentColor: '#c084fc',
  },
  ach_contract_master: {
    id: 'ach_contract_master',
    name: '契约征服者',
    callsign: 'CONTRACT LORD',
    category: 'mastery',
    description: '同时激活至少 2 条星穹试炼契约并成功守过任意入侵波次。',
    rewardChronoShards: 75,
    iconGlyph: '⚔',
    accentColor: '#f97316',
  },
  ach_daily_champion: {
    id: 'ach_daily_champion',
    name: '星穹试炼官',
    callsign: 'DAILY CHAMPION',
    category: 'mastery',
    description: '出征「今日星穹试炼」种子协议并在实战中取得波次胜利。',
    rewardChronoShards: 90,
    iconGlyph: '★',
    accentColor: '#fde047',
  },
};

export const ACHIEVEMENT_LIST: readonly AchievementConfig[] = Object.values(ACHIEVEMENTS);
