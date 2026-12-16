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
    name: '首战告捷',
    callsign: 'FIRST DAWN',
    category: 'combat',
    description: '守住第 1 波怪潮。',
    rewardChronoShards: 25,
    iconGlyph: '★',
    accentColor: '#38bdf8',
  },
  ach_iron_perimeter: {
    id: 'ach_iron_perimeter',
    name: '炮塔大军',
    callsign: 'IRON PERIMETER',
    category: 'engineering',
    description: '单局同时在场上造满至少 8 座建筑。',
    rewardChronoShards: 35,
    iconGlyph: '⛨',
    accentColor: '#f59e0b',
  },
  ach_master_engineer: {
    id: 'ach_master_engineer',
    name: '满级炮塔',
    callsign: 'APEX ENGINEER',
    category: 'engineering',
    description: '把任意 1 座炮塔升到满级 Lv.3。',
    rewardChronoShards: 40,
    iconGlyph: '⚙',
    accentColor: '#fbbf24',
  },
  ach_synergy_awakened: {
    id: 'ach_synergy_awakened',
    name: '激活套装',
    callsign: 'SYNERGY ONLINE',
    category: 'mastery',
    description: '单局凑齐 2 张同系强化卡，激活任意套装效果。',
    rewardChronoShards: 30,
    iconGlyph: '⚡',
    accentColor: '#22d3ee',
  },
  ach_legendary_evolution: {
    id: 'ach_legendary_evolution',
    name: '套装觉醒',
    callsign: 'APEX EVOLUTION',
    category: 'mastery',
    description: '单局凑齐 4 张同系强化卡，解锁满级觉醒特效。',
    rewardChronoShards: 65,
    iconGlyph: '✦',
    accentColor: '#c084fc',
  },
  ach_titan_slayer: {
    id: 'ach_titan_slayer',
    name: '斩杀泰坦',
    callsign: 'TITAN SLAYER',
    category: 'combat',
    description: '击杀第 5 波 Boss「裂隙巨兽·泰坦级」。',
    rewardChronoShards: 60,
    iconGlyph: '☠',
    accentColor: '#ef4444',
  },
  ach_dawn_of_terra: {
    id: 'ach_dawn_of_terra',
    name: '守卫地球',
    callsign: 'TERRA REBORN',
    category: 'mastery',
    description: '击杀第 10 波最终 Boss「虚空主宰·利维坦」通关战役。',
    rewardChronoShards: 120,
    iconGlyph: '☀',
    accentColor: '#fde047',
  },
  ach_wasteland_archivist: {
    id: 'ach_wasteland_archivist',
    name: '地图探索者',
    callsign: 'ARCHIVIST',
    category: 'exploration',
    description: '累计在野外收集至少 4 份线索日志。',
    rewardChronoShards: 45,
    iconGlyph: '◈',
    accentColor: '#2dd4bf',
  },
  ach_relic_hunter: {
    id: 'ach_relic_hunter',
    name: '开箱达人',
    callsign: 'RELIC HUNTER',
    category: 'exploration',
    description: '单局在野外开启 3 个空投补给舱。',
    rewardChronoShards: 40,
    iconGlyph: '❖',
    accentColor: '#fbbf24',
  },
  ach_vanguard_rush: {
    id: 'ach_vanguard_rush',
    name: '抢波狂人',
    callsign: 'VANGUARD RUSH',
    category: 'combat',
    description: '单局按 G 提前开波，累计赚到 120 额外废料。',
    rewardChronoShards: 35,
    iconGlyph: '»',
    accentColor: '#fb923c',
  },
  ach_orbital_wipe: {
    id: 'ach_orbital_wipe',
    name: '一炮清屏',
    callsign: 'ORBITAL PURGE',
    category: 'combat',
    description: '单次释放轨道打击(Q)炸死至少 5 只怪。',
    rewardChronoShards: 50,
    iconGlyph: '◎',
    accentColor: '#38bdf8',
  },
  ach_endless_sentinel: {
    id: 'ach_endless_sentinel',
    name: '无尽老兵',
    callsign: 'ENDLESS GUARD',
    category: 'mastery',
    description: '通关后继续玩无尽模式，打到第 12 波以上。',
    rewardChronoShards: 100,
    iconGlyph: '∞',
    accentColor: '#a855f7',
  },
  ach_solaris_ascendant: {
    id: 'ach_solaris_ascendant',
    name: '曜阳出击',
    callsign: 'SOLARIS ASCEND',
    category: 'mastery',
    description: '用机甲「曜阳零号」放过大招并守赢任意 1 波。',
    rewardChronoShards: 65,
    iconGlyph: '☼',
    accentColor: '#facc15',
  },
  ach_apex_forger: {
    id: 'ach_apex_forger',
    name: '满星神装',
    callsign: 'APEX FORGER',
    category: 'engineering',
    description: '在装备库把任意 1 件装备强化到满级 +3。',
    rewardChronoShards: 85,
    iconGlyph: '✧',
    accentColor: '#fbbf24',
  },
  ach_sovereign_bane: {
    id: 'ach_sovereign_bane',
    name: '屠杀君主',
    callsign: 'SOVEREIGN BANE',
    category: 'combat',
    description: '击杀无尽终极 Boss「虚空君主·星蚀级」。',
    rewardChronoShards: 180,
    iconGlyph: '♛',
    accentColor: '#f59e0b',
  },
  ach_ark_superlaser: {
    id: 'ach_ark_superlaser',
    name: '终极激光',
    callsign: 'ARK SUPERLASER',
    category: 'combat',
    description: '攒满能量首次发射超级大招(R)。',
    rewardChronoShards: 75,
    iconGlyph: '✵',
    accentColor: '#fde047',
  },
  ach_bastion_commander: {
    id: 'ach_bastion_commander',
    name: '重启炮堡',
    callsign: 'BASTION LORD',
    category: 'exploration',
    description: '去野外重启任意 1 座荒废防卫炮堡帮你打怪。',
    rewardChronoShards: 60,
    iconGlyph: '♜',
    accentColor: '#fb923c',
  },
  ach_elite_hunter: {
    id: 'ach_elite_hunter',
    name: '精英克星',
    callsign: 'ELITE HUNTER',
    category: 'combat',
    description: '单局击杀 5 只带词缀的精英怪。',
    rewardChronoShards: 55,
    iconGlyph: '❖',
    accentColor: '#e879f9',
  },
  ach_vault_breaker: {
    id: 'ach_vault_breaker',
    name: '秘境夺宝',
    callsign: 'VAULT BREAKER',
    category: 'exploration',
    description: '开启野外秘境宝箱并打完所有精英守卫。',
    rewardChronoShards: 80,
    iconGlyph: '❖',
    accentColor: '#c084fc',
  },
  ach_contract_master: {
    id: 'ach_contract_master',
    name: '高难挑战者',
    callsign: 'CONTRACT LORD',
    category: 'mastery',
    description: '同时开 2 条以上难度词条并守赢任意 1 波。',
    rewardChronoShards: 75,
    iconGlyph: '⚔',
    accentColor: '#f97316',
  },
  ach_daily_champion: {
    id: 'ach_daily_champion',
    name: '每日赢家',
    callsign: 'DAILY CHAMPION',
    category: 'mastery',
    description: '进入「每日挑战」并守赢任意 1 波。',
    rewardChronoShards: 90,
    iconGlyph: '★',
    accentColor: '#fde047',
  },
};

export const ACHIEVEMENT_LIST: readonly AchievementConfig[] = Object.values(ACHIEVEMENTS);
