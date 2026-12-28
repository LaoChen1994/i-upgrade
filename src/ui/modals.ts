// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Modal Content Builders (Hangar, Codex, Settings, Draft, Pause, Summary)
// ============================================================================

import {
  ACHIEVEMENT_LIST,
  BIOMES,
  EQUIPMENT,
  EQUIPMENT_LIST,
  FIELD_LOGS,
  GEAR_SETS,
  GEAR_SET_LIST,
  INTRO_BRIEFING,
  MAX_GEAR_RANK,
  MECHS,
  MECH_LIST,
  META_UPGRADE_LIST,
  MUTATOR_LIST,
  RARITY_LABELS,
  SYNERGY_BONUSES,
  SYNERGY_LIST,
  TACTICAL_MUTATORS,
  TOWERS,
  UPGRADES,
  clampGearRank,
  computeMutatorChronoMult,
  getDailyTrialConfig,
  getGearRankMultiplier,
  getNextGearForgeCost,
  type AchievementConfig,
  type GearConfig,
  type GearSetId,
  type GearSlot,
  type MetaUpgradeConfig,
  type UpgradeId,
  type UpgradeRarity,
} from '../data';
import type {
  ActiveGearSetStatus,
  ActiveSynergyStatus,
  DamageSourceKey,
  DraftState,
  GameStateSnapshot,
  GraphicsQuality,
  SaveProfile,
} from '../game/types';
import {
  ARMORY_SLOT_ORDER,
  DIFFICULTY_BADGES,
  DRAFT_TAG_ART,
  EVOLUTION_STAGE_LABELS,
  GEAR_SET_SHORT_NAMES,
  GEAR_SLOT_ICONS,
  MECH_ICONS,
  MECH_ROLE_LABELS,
  MECH_SHORT_NAMES,
  META_CATEGORY_LABELS,
  TAG_LABELS,
  UI_ICONS,
  escapeHtml,
  formatNum,
  formatTime,
} from './icons';

export type CodexTab = 'logs' | 'records' | 'controls' | 'medals';
export type ArmoryFilter = 'all' | GearSlot;

export const PLAIN_SLOT_LABELS: Record<GearSlot, string> = {
  weapon_core: '主武器',
  chassis_armor: '装甲',
  back_unit: '背部挂件',
  tactical_chip: '芯片',
};

const PLAIN_FILTER_LABELS: Record<ArmoryFilter, string> = {
  all: '全部',
  ...PLAIN_SLOT_LABELS,
};

const COPY_NUMBER_RE =
  /[+-]?\d+(?:\.\d+)?%|×\d+(?:\.\d+)?|[+-]\d+(?:\.\d+)?\s*(?:MW|秒|发|个|米|m(?![a-zA-Z])|血|点|碎片|电力)?/g;

/**
 * Safely escape HTML first, then highlight key numeric buffs/stats so players
 * can scan cards in under a second.
 */
export function highlightCopyNumbers(text: string): string {
  return escapeHtml(text).replace(COPY_NUMBER_RE, '<strong class="copy-num">$&</strong>');
}

export interface ArmoryRenderOptions {
  mode: 'title' | 'inrun';
  activeFilter: ArmoryFilter;
  currentEvolutionTier?: 0 | 1 | 2 | 3;
  previewEvolutionTier?: 0 | 1 | 2 | 3;
  currentLevel?: number;
  activeGearSets?: ActiveGearSetStatus[];
}

const RARITY_RANK: Record<UpgradeRarity, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
};

const ACHIEVEMENT_CATEGORY_LABELS: Record<AchievementConfig['category'], string> = {
  combat: '歼敌作战',
  engineering: '工程筑防',
  exploration: '废土勘探',
  mastery: '终极精通',
};

// ----------------------------------------------------------------------------
// 1. Meta-Progression Hangar
// ----------------------------------------------------------------------------

export function renderHangarModalContent(profile: SaveProfile): string {
  let totalSpent = 0;
  let totalRanks = 0;
  let maxPossibleRanks = 0;

  for (const cfg of META_UPGRADE_LIST) {
    maxPossibleRanks += cfg.maxLevel;
    const lv = profile.metaLevels[cfg.id] ?? 0;
    totalRanks += lv;
    for (let i = 0; i < lv; i++) {
      totalSpent += cfg.costs[i] ?? 0;
    }
  }

  const cardsHtml = META_UPGRADE_LIST.map((cfg) => {
    const lv = profile.metaLevels[cfg.id] ?? 0;
    const isMax = lv >= cfg.maxLevel;
    const nextCost = isMax ? 0 : cfg.costs[lv];
    const canAfford = !isMax && profile.chronoShards >= nextCost;

    let pipsHtml = '';
    for (let i = 0; i < cfg.maxLevel; i++) {
      pipsHtml += `<span class="rank-pip ${i < lv ? 'filled' : ''}"></span>`;
    }

    const catLabel = META_CATEGORY_LABELS[cfg.category];
    const btnLabel = isMax
      ? '已满级 MAX'
      : `升级 · ${nextCost} 碎片`;

    return `
      <div class="meta-card ${isMax ? 'is-max' : ''} ${canAfford ? 'can-afford' : ''}">
        <div class="meta-card-top">
          <span class="meta-cat cat-${cfg.category}">${catLabel}</span>
          <span class="meta-rank mono">LV.${lv}/${cfg.maxLevel}</span>
        </div>
        <div class="meta-card-title">${escapeHtml(cfg.name)}</div>
        <div class="meta-card-callsign mono">${escapeHtml(cfg.callsign)}</div>
        <div class="meta-pips">${pipsHtml}</div>
        <p class="meta-card-desc">${highlightCopyNumbers(cfg.description)}</p>
        <div class="meta-card-effect">${highlightCopyNumbers(cfg.perLevelLabel)}</div>
        <button
          type="button"
          class="btn ${isMax ? 'btn-ghost' : canAfford ? 'btn-amber' : 'btn-muted'} meta-buy-btn"
          data-action="buy-meta"
          data-meta-id="${cfg.id}"
          data-testid="meta-upgrade-${cfg.id}"
          ${isMax || !canAfford ? 'disabled' : ''}
        >
          ${isMax ? '' : `<span class="inline-icon">${UI_ICONS.chrono}</span>`}
          <span>${btnLabel}</span>
        </button>
      </div>
    `;
  }).join('');

  return `
    <div class="modal-header">
      <div>
        <div class="modal-kicker mono">局外永久成长</div>
        <h2 class="modal-title">时空机库 · 永久升级</h2>
      </div>
      <div class="modal-header-right">
        <div class="chrono-pill" title="当前可用时空碎片">
          <span class="inline-icon chrono-icon">${UI_ICONS.chrono}</span>
          <span class="chrono-val mono" data-testid="hangar-chrono-count">${formatNum(profile.chronoShards)}</span>
          <span class="chrono-label">时空碎片</span>
        </div>
        <button type="button" class="icon-close-btn" data-action="close-title-modal" data-testid="btn-close-modal" aria-label="关闭">✕</button>
      </div>
    </div>
    <div class="modal-body">
      <div class="hangar-subbar">
        <div class="hangar-progress mono">已升 <strong>${totalRanks}</strong> / ${maxPossibleRanks} 级 · 已花 ${formatNum(totalSpent)} 碎片</div>
        <button
          type="button"
          class="btn btn-danger-outline btn-sm"
          data-action="refund-meta"
          data-testid="btn-refund-meta"
          ${totalSpent <= 0 ? 'disabled' : ''}
        >
          免费重置 100% 返还${totalSpent > 0 ? ` (+${formatNum(totalSpent)})` : ''}
        </button>
      </div>
      <div class="meta-grid">${cardsHtml}</div>
    </div>
  `;
}

// ----------------------------------------------------------------------------
// 2. Wasteland Codex & High Scores
// ----------------------------------------------------------------------------

export function renderCodexModalContent(profile: SaveProfile, activeTab: CodexTab): string {
  const unlockedSet = new Set(profile.unlockedLogIds);
  const unlockedCount = FIELD_LOGS.filter((l) => unlockedSet.has(l.id)).length;
  const unlockedAchSet = new Set(profile.unlockedAchievementIds ?? []);
  const unlockedAchCount = ACHIEVEMENT_LIST.filter((a) => unlockedAchSet.has(a.id)).length;
  const unlockedAchChrono = ACHIEVEMENT_LIST.reduce(
    (sum, a) => sum + (unlockedAchSet.has(a.id) ? a.rewardChronoShards : 0),
    0
  );

  let bodyContent = '';

  if (activeTab === 'logs') {
    const logsHtml = FIELD_LOGS.map((log) => {
      const unlocked = unlockedSet.has(log.id);
      const biome = BIOMES[log.biomeId];
      if (unlocked) {
        return `
          <article class="log-card unlocked">
            <div class="log-card-head">
              <span class="log-code mono">${escapeHtml(log.code)}</span>
              <span class="log-biome" style="--biome-accent: ${biome.accentColor}">${escapeHtml(biome.name)}</span>
              <span class="log-time mono">${escapeHtml(log.timestamp)}</span>
            </div>
            <h3 class="log-title">${escapeHtml(log.title)}</h3>
            <div class="log-author">${escapeHtml(log.author)}</div>
            <p class="log-text">${escapeHtml(log.content)}</p>
          </article>
        `;
      }
      return `
        <article class="log-card locked">
          <div class="log-card-head">
            <span class="log-code mono">${escapeHtml(log.code)}</span>
            <span class="log-biome" style="--biome-accent: ${biome.accentColor}">${escapeHtml(biome.name)}</span>
            <span class="log-status mono">ENCRYPTED</span>
          </div>
          <h3 class="log-title">未解密外勤数据信标</h3>
          <p class="log-text muted">在废土「${escapeHtml(biome.name)}」扇区探索并靠近青色脉冲信标即可自动截获解码，并获得额外资源与时空碎片。</p>
        </article>
      `;
    }).join('');

    bodyContent = `
      <div class="codex-progress mono">已解码废土外勤日志：<strong>${unlockedCount}</strong> / ${FIELD_LOGS.length}</div>
      <div class="log-grid">${logsHtml}</div>
    `;
  } else if (activeTab === 'records') {
    const rowsHtml =
      profile.highScores.length === 0
        ? `<div class="empty-state">暂无作战档案记录。部署至曙光前哨完成首场守卫战以录入战绩。</div>`
        : `
          <table class="scores-table">
            <thead>
              <tr>
                <th>#</th>
                <th>战绩积分</th>
                <th>波次</th>
                <th>难度协议</th>
                <th>歼敌数</th>
                <th>结局</th>
              </tr>
            </thead>
            <tbody>
              ${profile.highScores
                .map(
                  (entry, idx) => `
                <tr>
                  <td class="mono">${idx + 1}</td>
                  <td class="mono score-cell">${formatNum(entry.score)}</td>
                  <td class="mono">WAVE ${entry.wave}</td>
                  <td><span class="diff-pill diff-${entry.difficulty}">${DIFFICULTY_BADGES[entry.difficulty]}</span></td>
                  <td class="mono">${formatNum(entry.kills)}</td>
                  <td>${entry.victory ? '<span class="result-win">黎明胜利</span>' : '<span class="result-loss">前哨失守</span>'}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        `;

    bodyContent = `
      <div class="career-grid">
        <div class="career-stat">
          <div class="career-label">总部署次数</div>
          <div class="career-val mono">${profile.runsPlayed}</div>
        </div>
        <div class="career-stat">
          <div class="career-label">守卫胜利</div>
          <div class="career-val mono text-emerald">${profile.victories}</div>
        </div>
        <div class="career-stat">
          <div class="career-label">最高波次</div>
          <div class="career-val mono text-cyan">W${profile.bestWave}</div>
        </div>
        <div class="career-stat">
          <div class="career-label">累计时空碎片</div>
          <div class="career-val mono text-amber">${formatNum(profile.totalChronoEarned)}</div>
        </div>
      </div>
      ${rowsHtml}
    `;
  } else if (activeTab === 'medals') {
    const medalsHtml = ACHIEVEMENT_LIST.map((ach) => {
      const unlocked = unlockedAchSet.has(ach.id);
      const catLabel = ACHIEVEMENT_CATEGORY_LABELS[ach.category];
      return `
        <article
          class="medal-card ${unlocked ? 'unlocked' : 'locked'}"
          style="--medal-accent: ${ach.accentColor}"
          data-testid="medal-card-${ach.id}"
        >
          <div class="medal-emblem" aria-hidden="true">${escapeHtml(ach.iconGlyph)}</div>
          <div class="medal-info">
            <div class="medal-head">
              <span class="medal-cat">${catLabel}</span>
              <span class="medal-callsign mono">${escapeHtml(ach.callsign)}</span>
              <span class="medal-status mono ${unlocked ? 'is-unlocked' : 'is-locked'}">${unlocked ? '已解锁' : '未解锁'}</span>
            </div>
            <h3 class="medal-title">${escapeHtml(ach.name)}</h3>
            <p class="medal-desc">${escapeHtml(ach.description)}</p>
            <div class="medal-reward mono">
              <span class="inline-icon">${UI_ICONS.chrono}</span>
              <span>${unlocked ? `+${ach.rewardChronoShards} 时空碎片已入账` : `奖励 +${ach.rewardChronoShards} 时空碎片`}</span>
            </div>
          </div>
        </article>
      `;
    }).join('');

    bodyContent = `
      <div class="codex-progress mono">
        已解锁战地勋章：<strong>${unlockedAchCount}</strong> / ${ACHIEVEMENT_LIST.length}
        · 累计勋章赏金 <strong class="text-amber">+${formatNum(unlockedAchChrono)}</strong> 时空碎片
      </div>
      <div class="medal-grid">${medalsHtml}</div>
    `;
  } else {
    bodyContent = `
      <div class="briefing-box">
        <div class="briefing-meta mono">${escapeHtml(INTRO_BRIEFING.year)} · ${escapeHtml(INTRO_BRIEFING.location)}</div>
        <h3 class="briefing-headline">${escapeHtml(INTRO_BRIEFING.headline)}</h3>
        ${INTRO_BRIEFING.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
      </div>
      <div class="controls-grid">
        <div class="ctrl-item"><kbd>WASD</kbd><span>移动回声七号探索废土、占领能源中继站与走位</span></div>
        <div class="ctrl-item"><kbd>左键 / 瞄准</kbd><span>主武器射击 / 放置或选中防御塔</span></div>
        <div class="ctrl-item"><kbd>Z / C / V</kbd><span>切换武器模式（脉冲卡宾 / 散射霰弹 / 采掘激光）</span></div>
        <div class="ctrl-item"><kbd>右键 / ESC</kbd><span>取消建造 / 取消选中 / 暂停游戏</span></div>
        <div class="ctrl-item"><kbd>Space</kbd><span>相位冲刺（短暂无敌并穿越敌群）</span></div>
        <div class="ctrl-item"><kbd>Q</kbd><span>轨道打击（瞄准后左键轰炸高伤范围）</span></div>
        <div class="ctrl-item"><kbd>E</kbd><span>脉冲超频（治疗附近炮塔与信标 + 加速）</span></div>
        <div class="ctrl-item"><kbd>R</kbd><span>天基裁决超级武器（蓄能 100% 后释放）</span></div>
        <div class="ctrl-item"><kbd>1 - 8</kbd><span>快速选择 8 种战术防御塔蓝图（含轨道炮与无人机枢纽）</span></div>
        <div class="ctrl-item"><kbd>B</kbd><span>一键蓝图快建（围绕信标自动部署经典防御塔阵型）</span></div>
        <div class="ctrl-item"><kbd>U / H / X</kbd><span>选中炮塔后快速升级 / 修复该塔 / 拆除</span></div>
        <div class="ctrl-item"><kbd>F</kbd><span>一键全体维修全部受损防御设施</span></div>
        <div class="ctrl-item"><kbd>G</kbd><span>白昼阶段提前迎战（获得额外废料奖励）</span></div>
        <div class="ctrl-item"><kbd>I / T / H</kbd><span>机甲装备库 (I) · 实时战术战报 (T) · 纯净视野 (H，未选塔时)</span></div>
        <div class="ctrl-item"><kbd>Tab</kbd><span>切换自动索敌射击辅助</span></div>
        <div class="ctrl-item"><kbd>滚轮 / ±</kbd><span>缩放俯视角战术视野距离</span></div>
      </div>
    `;
  }

  return `
    <div class="modal-header">
      <div>
        <div class="modal-kicker mono">曙光前哨档案馆</div>
        <h2 class="modal-title">废土档案馆</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close-title-modal" data-testid="btn-close-modal" aria-label="关闭">✕</button>
    </div>
    <div class="codex-tabs" role="tablist">
      <button type="button" role="tab" aria-selected="${activeTab === 'logs'}" class="codex-tab ${activeTab === 'logs' ? 'active' : ''}" data-action="codex-tab" data-tab="logs" data-testid="codex-tab-logs">外勤档案 (${unlockedCount}/${FIELD_LOGS.length})</button>
      <button type="button" role="tab" aria-selected="${activeTab === 'records'}" class="codex-tab ${activeTab === 'records' ? 'active' : ''}" data-action="codex-tab" data-tab="records" data-testid="codex-tab-records">作战记录</button>
      <button type="button" role="tab" aria-selected="${activeTab === 'controls'}" class="codex-tab ${activeTab === 'controls' ? 'active' : ''}" data-action="codex-tab" data-tab="controls" data-testid="codex-tab-controls">背景与操作指南</button>
      <button type="button" role="tab" aria-selected="${activeTab === 'medals'}" class="codex-tab ${activeTab === 'medals' ? 'active' : ''}" data-action="codex-tab" data-tab="medals" data-testid="codex-tab-medals">战地勋章 (${unlockedAchCount}/${ACHIEVEMENT_LIST.length})</button>
    </div>
    <div class="modal-body">${bodyContent}</div>
  `;
}

// ----------------------------------------------------------------------------
// 3. Settings Panel Content (Shared between Title Settings & Pause Modal)
// ----------------------------------------------------------------------------

export function renderSettingsControls(profile: SaveProfile): string {
  const { audio, graphicsQuality } = profile;
  const masterPct = Math.round(audio.masterVolume * 100);
  const sfxPct = Math.round(audio.sfxVolume * 100);
  const musicPct = Math.round(audio.musicVolume * 100);

  const qualities: Array<{ id: GraphicsQuality; label: string; note: string }> = [
    { id: 'high', label: '极致画质', note: '全开实时阴影与电影级泛光，视觉最震撼' },
    { id: 'medium', label: '标准高清', note: '画面清晰 + 稳定高帧，推荐大多数电脑' },
    { id: 'low', label: '极速流畅', note: '关闭阴影与重型泛光，核显/老设备也能丝滑不卡' },
  ];

  return `
    <div class="settings-section">
      <div class="settings-section-head">
        <span class="settings-section-title">音频通道 AUDIO</span>
        <button
          type="button"
          class="btn btn-sm ${audio.muted ? 'btn-danger-outline' : 'btn-ghost'}"
          data-action="toggle-mute"
          data-testid="btn-settings-mute"
        >
          <span class="inline-icon">${audio.muted ? UI_ICONS.soundOff : UI_ICONS.soundOn}</span>
          <span>${audio.muted ? '已静音 (点击恢复)' : '静音开关'}</span>
        </button>
      </div>
      <div class="slider-row">
        <label for="slider-master">主音量 MASTER</label>
        <input id="slider-master" type="range" min="0" max="100" value="${masterPct}" data-audio-slider="masterVolume" />
        <span class="slider-val mono">${masterPct}%</span>
      </div>
      <div class="slider-row">
        <label for="slider-sfx">战斗音效 SFX</label>
        <input id="slider-sfx" type="range" min="0" max="100" value="${sfxPct}" data-audio-slider="sfxVolume" />
        <span class="slider-val mono">${sfxPct}%</span>
      </div>
      <div class="slider-row">
        <label for="slider-music">氛围配乐 BGM</label>
        <input id="slider-music" type="range" min="0" max="100" value="${musicPct}" data-audio-slider="musicVolume" />
        <span class="slider-val mono">${musicPct}%</span>
      </div>
    </div>

    <div class="settings-section">
      <div class="settings-section-head">
        <span class="settings-section-title">渲染画质 GRAPHICS</span>
      </div>
      <div class="quality-grid">
        ${qualities
          .map(
            (q) => `
          <button
            type="button"
            class="quality-btn ${graphicsQuality === q.id ? 'active' : ''}"
            data-action="set-quality"
            data-quality="${q.id}"
            data-testid="quality-${q.id}"
          >
            <div class="quality-name mono">${q.label}</div>
            <div class="quality-note">${q.note}</div>
          </button>`
          )
          .join('')}
      </div>
    </div>
  `;
}

export interface SaveCodeUiState {
  value?: string;
  feedback?: { text: string; tone: 'success' | 'error' } | null;
}

export function renderTitleSettingsModalContent(
  profile: SaveProfile,
  saveCodeState?: SaveCodeUiState
): string {
  const codeVal = saveCodeState?.value ?? '';
  const fb = saveCodeState?.feedback ?? null;
  const fbClass = fb ? (fb.tone === 'success' ? 'is-success' : 'is-error') : '';

  return `
    <div class="modal-header">
      <div>
        <div class="modal-kicker mono">偏好与存档管理</div>
        <h2 class="modal-title">系统设置</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close-title-modal" data-testid="btn-close-modal" aria-label="关闭">✕</button>
    </div>
    <div class="modal-body">
      ${renderSettingsControls(profile)}

      <div class="settings-section save-backup-card">
        <div class="settings-section-head">
          <div>
            <span class="settings-section-title">存档码备份与迁移 SAVE BACKUP</span>
            <div class="save-backup-sub">导出本地进度为紧凑加密存档码，或粘贴存档码跨设备恢复机库与装备进度</div>
          </div>
          <div class="save-backup-actions">
            <button
              type="button"
              class="btn btn-cyan btn-sm"
              data-action="export-save"
              data-testid="btn-export-save"
            >
              导出存档码
            </button>
            <button
              type="button"
              class="btn btn-amber-outline btn-sm"
              data-action="import-save"
              data-testid="btn-import-save"
            >
              导入恢复
            </button>
          </div>
        </div>
        <textarea
          id="input-save-code"
          class="save-code-input mono interactive"
          data-testid="input-save-code"
          rows="2"
          spellcheck="false"
          placeholder="点击「导出存档码」生成 LB8:... 备份码，或粘贴已有存档码导入"
        >${escapeHtml(codeVal)}</textarea>
        <div
          id="save-code-feedback"
          class="save-code-feedback mono ${fbClass}"
          data-testid="save-code-feedback"
          aria-live="polite"
        >${fb ? escapeHtml(fb.text) : ''}</div>
      </div>
    </div>
  `;
}

// ----------------------------------------------------------------------------
// 4. Roguelike 3-Card Draft Modal
// ----------------------------------------------------------------------------

export function renderDraftCardsHtml(
  draft: DraftState,
  ownedUpgrades: Array<{ id: UpgradeId; stacks: number }>,
  synergies: ActiveSynergyStatus[]
): string {
  const ownedMap = new Map<UpgradeId, number>();
  for (const item of ownedUpgrades) {
    ownedMap.set(item.id, item.stacks);
  }
  const synCountMap = new Map<string, number>();
  for (const s of synergies) {
    synCountMap.set(s.id, s.count);
  }

  return draft.choices
    .map((cfg, index) => {
      const isPicked = Boolean(draft.pickedIndices?.includes(index));
      const ownedStacks = ownedMap.get(cfg.id) ?? 0;
      const syn = SYNERGY_BONUSES[cfg.synergySet];
      const curSyn = synCountMap.get(cfg.synergySet) ?? 0;
      // Synergy counts unique or stacked upgrades depending on engine; check if already owned
      const nextSyn = curSyn + 1;
      const activates2 = curSyn < 2 && nextSyn >= 2;
      const activates4 = curSyn < 4 && nextSyn >= 4;
      const synHighlight = !isPicked && (activates2 || activates4);

      const synProgressText = activates4
        ? `${curSyn}/4 → 4/4 解锁大招!`
        : activates2
          ? `${curSyn}/2 → 2/2 触发套装!`
          : curSyn >= 4
            ? `${curSyn}/4 已满阶`
            : `${curSyn} → ${nextSyn}/${curSyn >= 2 ? 4 : 2}`;

      const shortEffectText =
        'shortEffect' in cfg && typeof (cfg as { shortEffect?: unknown }).shortEffect === 'string'
          ? ((cfg as { shortEffect?: string }).shortEffect ?? '').trim()
          : '';

      const recommendBannerHtml = isPicked
        ? ''
        : activates4
          ? `<div class="draft-recommend-ribbon is-apex" data-testid="draft-synergy-boost">★ 选它立刻满 4 件大招！</div>`
          : activates2
            ? `<div class="draft-recommend-ribbon is-synergy" data-testid="draft-synergy-boost">⚡ 选它立刻凑齐 2 件羁绊！</div>`
            : cfg.rarity === 'legendary'
              ? `<div class="draft-recommend-ribbon is-legendary">★ 稀有传说强卡</div>`
              : '';

      const pickedBadgeHtml = isPicked
        ? `<div class="draft-picked-badge">✓ 已拿下</div>`
        : '';

      const ctaText = isPicked
        ? '已拿下 · 继续选第 2 项'
        : `选择强化 · 按 ${index + 1}`;

      return `
        <button
          type="button"
          class="draft-card rarity-${cfg.rarity} ${synHighlight ? 'is-recommended' : ''} ${isPicked ? 'is-picked' : ''}"
          data-action="pick-draft"
          data-draft-index="${index}"
          data-testid="draft-card-${index}"
          ${isPicked ? 'disabled' : ''}
        >
          <div class="draft-top-beam"></div>
          <div class="draft-card-glow"></div>
          ${pickedBadgeHtml}
          ${recommendBannerHtml}
          <div class="draft-card-top">
            <span class="draft-rarity-badge rarity-${cfg.rarity}">${RARITY_LABELS[cfg.rarity]}</span>
            <span class="draft-tag-pill">${TAG_LABELS[cfg.tag]}</span>
            <span class="draft-key mono">[${index + 1}]</span>
          </div>

          <div class="draft-card-hero">
            <div class="draft-card-art" aria-hidden="true">${DRAFT_TAG_ART[cfg.tag]}</div>
            <div class="draft-card-head">
              <div class="draft-card-name">${escapeHtml(cfg.name)}</div>
              <div class="draft-card-meta mono">
                <span>${escapeHtml(cfg.callsign)}</span>
                ${ownedStacks > 0 ? `<span class="stack-pill">已有 ${ownedStacks}/${cfg.maxStacks}</span>` : `<span class="stack-pill muted">上限 ${cfg.maxStacks}</span>`}
              </div>
            </div>
          </div>

          ${shortEffectText ? `<div class="draft-card-short">${highlightCopyNumbers(shortEffectText)}</div>` : ''}
          <p class="draft-card-desc">${highlightCopyNumbers(cfg.description)}</p>

          <div class="draft-synergy-box ${synHighlight ? 'activates' : ''}" style="--syn-color: ${syn.accentColor}">
            <div class="draft-syn-head">
              <span class="draft-syn-name">${syn.iconGlyph} ${escapeHtml(syn.name)}</span>
              <span class="draft-syn-prog mono">${synProgressText}</span>
            </div>
            <div class="draft-syn-hint">
              ${
                activates4
                  ? highlightCopyNumbers(syn.tiers[1].tierName)
                  : activates2
                    ? highlightCopyNumbers(syn.tiers[0].tierName)
                    : highlightCopyNumbers(syn.summary)
              }
            </div>
          </div>

          <div class="draft-card-flavor">“${escapeHtml(cfg.flavorText)}”</div>
          <div class="draft-card-cta mono">${ctaText}</div>
        </button>
      `;
    })
    .join('');
}

// ----------------------------------------------------------------------------
// 5. Shared Build Summary (Pause & Victory/Defeat Modals)
// ----------------------------------------------------------------------------

export function renderBuildSummaryHtml(
  ownedUpgrades: Array<{ id: UpgradeId; stacks: number }>,
  synergies: ActiveSynergyStatus[]
): string {
  const activeSynergies = synergies.filter((s) => s.count > 0);
  const synHtml =
    activeSynergies.length === 0
      ? `<span class="build-empty">尚未激活元素羁绊</span>`
      : activeSynergies
          .map((s) => {
            const cfg = SYNERGY_BONUSES[s.id];
            const tierClass = s.activeTier === 4 ? 'tier-4' : s.activeTier === 2 ? 'tier-2' : 'tier-0';
            return `
              <div class="summary-syn-pill ${tierClass}" style="--syn-color: ${cfg.accentColor}" title="${escapeHtml(cfg.summary)}">
                <span>${cfg.iconGlyph} ${escapeHtml(cfg.name)}</span>
                <span class="mono">${s.count}/4${s.activeTier > 0 ? ` · ${s.activeTier}件激活` : ''}</span>
              </div>
            `;
          })
          .join('');

  const upgHtml =
    ownedUpgrades.length === 0
      ? `<span class="build-empty">本局尚未装配强化模组</span>`
      : ownedUpgrades
          .map((item) => {
            const cfg = UPGRADES[item.id];
            if (!cfg) return '';
            return `
              <div class="upgrade-chip rarity-${cfg.rarity}" title="${escapeHtml(cfg.description)}">
                <span class="upgrade-chip-name">${escapeHtml(cfg.name)}</span>
                ${item.stacks > 1 ? `<span class="upgrade-chip-stack mono">×${item.stacks}</span>` : ''}
              </div>
            `;
          })
          .join('');

  return `
    <div class="build-block">
      <div class="build-block-label">已激活羁绊</div>
      <div class="summary-syn-row">${synHtml}</div>
    </div>
    <div class="build-block">
      <div class="build-block-label">已选强化卡 (${ownedUpgrades.reduce((acc, u) => acc + u.stacks, 0)})</div>
      <div class="upgrade-chip-row">${upgHtml}</div>
    </div>
  `;
}

// ----------------------------------------------------------------------------
// 6. Victory / Defeat Run Summary Modal
// ----------------------------------------------------------------------------

function getMetaUpgradeCost(cfg: MetaUpgradeConfig, level: number): number {
  if (level >= cfg.maxLevel) return Infinity;
  return cfg.costs[level] ?? Infinity;
}

function renderSummaryInstantUpgradeHtml(profile: SaveProfile): string {
  const shards = profile.chronoShards;
  const metaLevels = profile.metaLevels ?? {};

  const candidates = META_UPGRADE_LIST.map((cfg) => {
    const level = metaLevels[cfg.id] ?? 0;
    const cost = getMetaUpgradeCost(cfg, level);
    return { cfg, level, cost };
  }).filter((item) => item.level < item.cfg.maxLevel && Number.isFinite(item.cost));

  const affordable = candidates
    .filter((item) => shards >= item.cost)
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 3);

  if (affordable.length > 0) {
    const cardsHtml = affordable
      .map(
        ({ cfg, level, cost }) => `
          <div class="summary-upgrade-card">
            <div class="summary-upgrade-top">
              <span class="summary-upgrade-name">${escapeHtml(cfg.name)}</span>
              <span class="summary-upgrade-lv mono">Lv.${level} → Lv.${level + 1}</span>
            </div>
            <div class="summary-upgrade-effect">${highlightCopyNumbers(cfg.perLevelLabel)}</div>
            <button
              type="button"
              class="btn btn-amber btn-sm summary-buy-btn"
              data-action="buy-meta"
              data-meta-id="${cfg.id}"
              data-testid="summary-buy-meta-${cfg.id}"
            >
              立刻升级 · ${cost} 碎片
            </button>
          </div>
        `
      )
      .join('');

    return `
      <section class="summary-instant-upgrade is-ready" data-testid="summary-instant-upgrade">
        <div class="summary-instant-head">
          <span class="summary-instant-title">⚡ 碎片够啦！现在就能永久变强（点了下把立刻生效）</span>
          <span class="summary-instant-shards mono">可用碎片：${formatNum(shards)}</span>
        </div>
        <div class="summary-upgrade-grid">${cardsHtml}</div>
      </section>
    `;
  }

  const cheapestNext = [...candidates].sort((a, b) => a.cost - b.cost)[0] ?? null;
  if (cheapestNext) {
    const deficit = Math.max(1, cheapestNext.cost - shards);
    const pct = Math.max(0, Math.min(100, Math.round((shards / cheapestNext.cost) * 100)));
    return `
      <section class="summary-instant-upgrade is-motivate" data-testid="summary-instant-upgrade">
        <div class="summary-motivate-top">
          <span class="summary-motivate-text">🔥 再打 1 把（只差 <strong class="mono">${deficit}</strong> 时空碎片）就能升级【${escapeHtml(cheapestNext.cfg.name)}】！</span>
          <span class="summary-motivate-pct mono">${formatNum(shards)} / ${cheapestNext.cost} (${pct}%)</span>
        </div>
        <div class="summary-motivate-track">
          <div class="summary-motivate-fill" style="width: ${pct}%"></div>
        </div>
      </section>
    `;
  }

  return `
    <section class="summary-instant-upgrade is-maxed" data-testid="summary-instant-upgrade">
      <div class="summary-motivate-top">
        <span class="summary-motivate-text">👑 时空机库全部永久强化已满级！</span>
        <span class="summary-instant-shards mono">剩余碎片：${formatNum(shards)}</span>
      </div>
    </section>
  `;
}

interface SummaryDmgRow {
  label: string;
  color: string;
  damage: number;
  kills: number;
  pct: number;
  barPct: number;
}

function buildDamageLeaderboard(snapshot: GameStateSnapshot): {
  totalDmg: number;
  rows: SummaryDmgRow[];
} {
  const st = snapshot.stats;
  const bySource = st.damageBySource;
  const raw: Array<{ label: string; color: string; damage: number; kills: number }> = [];

  if (bySource) {
    for (const [k, rec] of Object.entries(bySource) as Array<
      [DamageSourceKey, { damage: number; kills: number } | undefined]
    >) {
      if (!rec || rec.damage <= 0.5) continue;
      if (k === 'player') {
        raw.push({
          label: MECH_SHORT_NAMES[snapshot.selectedMechId] ?? '指挥官机甲',
          color: '#38bdf8',
          damage: rec.damage,
          kills: rec.kills ?? 0,
        });
      } else if (k === 'superweapon') {
        raw.push({
          label: '天基裁决',
          color: '#f59e0b',
          damage: rec.damage,
          kills: rec.kills ?? 0,
        });
      } else {
        const cfg = TOWERS[k];
        raw.push({
          label: cfg?.name ?? k,
          color: cfg?.accentColor ?? '#94a3b8',
          damage: rec.damage,
          kills: rec.kills ?? 0,
        });
      }
    }
  }

  if (raw.length === 0) {
    if (st.damageDealtPlayer > 0) {
      raw.push({
        label: MECH_SHORT_NAMES[snapshot.selectedMechId] ?? '指挥官机甲',
        color: '#38bdf8',
        damage: st.damageDealtPlayer,
        kills: 0,
      });
    }
    if (st.damageDealtTowers > 0) {
      raw.push({
        label: '防御塔阵',
        color: '#f59e0b',
        damage: st.damageDealtTowers,
        kills: 0,
      });
    }
  }

  raw.sort((a, b) => b.damage - a.damage);
  const sumDmg = raw.reduce((acc, r) => acc + r.damage, 0);
  const denom = Math.max(1, sumDmg);
  const maxDmg = Math.max(1, raw[0]?.damage ?? 1);

  return {
    totalDmg: sumDmg,
    rows: raw.slice(0, 6).map((r) => ({
      ...r,
      pct: Math.round((r.damage / denom) * 100),
      barPct: Math.max(3, Math.round((r.damage / maxDmg) * 100)),
    })),
  };
}

function computeRunHighlightBadges(
  snapshot: GameStateSnapshot,
  leaderboard: { totalDmg: number; rows: Array<{ label: string; pct: number }> }
): Array<{ label: string; accent: string }> {
  const st = snapshot.stats;
  const badges: Array<{ label: string; accent: string }> = [];
  const synergyTriggers = Math.round(st.synergyTriggers ?? 0);
  const perfectWaves = Math.round(st.perfectWaves ?? 0);
  const earlyLaunchCount = Math.round(st.earlyLaunchCount ?? 0);
  const vaultsOpened = Math.round(st.vaultsOpened ?? 0);
  const mvp = leaderboard.rows[0];
  const mechLabel = MECH_SHORT_NAMES[snapshot.selectedMechId] ?? '指挥官机甲';

  if (snapshot.screen === 'victory' && snapshot.beaconHp >= snapshot.beaconMaxHp) {
    badges.push({ label: '铁壁零伤', accent: '#4ade80' });
  }
  if (synergyTriggers >= 8) {
    badges.push({ label: '元素协同大师', accent: '#c084fc' });
  }
  if (perfectWaves >= 3) {
    badges.push({ label: `完美守波 ×${perfectWaves}`, accent: '#facc15' });
  }
  if (earlyLaunchCount >= 2) {
    badges.push({ label: '速攻先锋', accent: '#fb923c' });
  }
  if (vaultsOpened >= 1) {
    badges.push({ label: '密室掠夺者', accent: '#a855f7' });
  }
  if (mvp?.label === '天基裁决') {
    badges.push({ label: '天基裁决者', accent: '#fde047' });
  } else if (mvp?.label === mechLabel && leaderboard.totalDmg >= 500) {
    badges.push({ label: '机甲战神', accent: '#38bdf8' });
  }
  if (st.bossesKilled >= 2) {
    badges.push({ label: '泰坦猎手', accent: '#f87171' });
  }

  return badges.slice(0, 4);
}

export function formatRunShareReport(snapshot: GameStateSnapshot): string {
  const isVictory = snapshot.screen === 'victory';
  const st = snapshot.stats;
  const diffLabel = DIFFICULTY_BADGES[snapshot.difficulty] ?? snapshot.difficulty;
  const mechName =
    MECH_SHORT_NAMES[snapshot.selectedMechId] ?? MECHS[snapshot.selectedMechId]?.name ?? '指挥官机甲';
  const waveText = snapshot.isEndless
    ? `无尽 WAVE ${snapshot.waveNumber}`
    : `WAVE ${snapshot.waveNumber}/10`;
  const leaderboard = buildDamageLeaderboard(snapshot);
  const mvp = leaderboard.rows[0];
  const synergyTriggers = Math.round(st.synergyTriggers ?? 0);
  const badges = computeRunHighlightBadges(snapshot, leaderboard);

  const lines: string[] = [
    `《最后信标：地球余烬》${isVictory ? '守城胜利' : '战报复盘'}`,
    `波次：${waveText} · 难度：${diffLabel} · 机甲：${mechName}`,
    `积分：${formatNum(st.score)} · 用时：${formatTime(st.elapsedSeconds)} · 歼敌：${formatNum(st.enemiesKilled)}${st.bossesKilled > 0 ? `（领主 ${st.bossesKilled}）` : ''}`,
  ];

  const highlights: string[] = [];
  if (mvp) {
    highlights.push(`MVP 火力：${mvp.label}（${mvp.pct}%）`);
  }
  if (synergyTriggers > 0) {
    highlights.push(`联动触发：${formatNum(synergyTriggers)} 次`);
  }
  if (highlights.length > 0) {
    lines.push(highlights.join(' · '));
  }
  if (badges.length > 0) {
    lines.push(`高光称号：${badges.slice(0, 3).map((b) => b.label).join(' · ')}`);
  }

  lines.push('立即迎战：https://game.pidanzz.com/wasteland-survival/');
  return lines.join('\n');
}

export function renderSummaryModalContent(snapshot: GameStateSnapshot): string {
  const isVictory = snapshot.screen === 'victory';
  const st = snapshot.stats;
  const leaderboard = buildDamageLeaderboard(snapshot);
  const synergyTriggers = Math.round(st.synergyTriggers ?? 0);
  const highlightBadges = computeRunHighlightBadges(snapshot, leaderboard);
  const badgesHtml =
    highlightBadges.length > 0
      ? `<div class="run-highlight-badges" data-testid="run-highlight-badges">${highlightBadges
          .map(
            (b) =>
              `<span class="run-highlight-pill"><i style="background: ${b.accent}"></i><span>${escapeHtml(b.label)}</span></span>`
          )
          .join('')}</div>`
      : '';

  const overviewBarHtml = leaderboard.rows
    .map((r) => `<div style="width: ${Math.max(1, r.pct)}%; background: ${r.color}"></div>`)
    .join('');

  const rowsHtml =
    leaderboard.rows.length === 0
      ? `<div class="dmg-lb-empty">本局暂无有效伤害记录</div>`
      : leaderboard.rows
          .map(
            (r, idx) => `
          <div class="dmg-lb-row ${idx === 0 ? 'is-mvp' : ''}">
            <div class="dmg-lb-meta">
              <span class="dmg-lb-rank mono">${idx === 0 ? '<em class="dmg-lb-mvp">MVP</em>' : `#${idx + 1}`}</span>
              <span class="dmg-lb-dot" style="background: ${r.color}"></span>
              <span class="dmg-lb-name">${escapeHtml(r.label)}</span>
              ${r.kills > 0 ? `<span class="dmg-lb-kills mono">${formatNum(r.kills)}杀</span>` : ''}
              <span class="dmg-lb-val mono">${formatNum(r.damage)}</span>
              <span class="dmg-lb-pct mono">${r.pct}%</span>
            </div>
            <div class="dmg-lb-track">
              <div class="dmg-lb-fill" style="width: ${r.barPct}%; background: ${r.color}"></div>
            </div>
          </div>`
          )
          .join('');

  return `
    <div class="summary-banner ${isVictory ? 'is-victory' : 'is-defeat'}">
      <div class="summary-kicker mono">${isVictory ? '守城胜利' : '本局结算'}</div>
      <h2 class="summary-title">${isVictory ? '守城胜利！方舟信号已升空' : '基地失守 · 下把更强'}</h2>
      <p class="summary-sub">
        ${
          isVictory
            ? '已扛住全部 10 波虫潮！可以继续挑战无尽模式，或者回机库花碎片永久变强。'
            : '本局赚到的时空碎片已全部保存，去时空机库永久强化后卷土重来！'
        }
      </p>
      <div class="summary-chrono-award">
        <span class="inline-icon chrono-icon">${UI_ICONS.chrono}</span>
        <span>本局获得时空碎片</span>
        <strong class="mono">+${formatNum(st.chronoShardsEarned)}</strong>
        <span class="summary-chrono-total mono">（当前库存：${formatNum(snapshot.profile.chronoShards)}）</span>
      </div>
    </div>

    <div class="modal-body summary-body">
      <div class="summary-stats-grid">
        <div class="stat-box">
          <div class="stat-box-label">
            <span>抵达波次</span>
            ${st.isNewBestWave ? `<span class="summary-new-best mono" data-testid="summary-new-best">★ 新纪录</span>` : ''}
          </div>
          <div class="stat-box-val mono text-cyan">WAVE ${snapshot.waveNumber}</div>
          <div class="stat-box-sub">${DIFFICULTY_BADGES[snapshot.difficulty]} · 通过 ${st.wavesCleared} 波</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">
            <span>作战积分</span>
            ${st.isNewBestScore ? `<span class="summary-new-best mono" data-testid="summary-new-best">★ 新纪录</span>` : ''}
          </div>
          <div class="stat-box-val mono text-amber">${formatNum(st.score)}</div>
          <div class="stat-box-sub">用时 ${formatTime(st.elapsedSeconds)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">歼灭异星单位</div>
          <div class="stat-box-val mono">${formatNum(st.enemiesKilled)}</div>
          <div class="stat-box-sub">击杀领主 BOSS：${st.bossesKilled}</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">防线与探索</div>
          <div class="stat-box-val mono">${st.towersBuilt} <span class="stat-unit">座塔</span></div>
          <div class="stat-box-sub">遗物 ${st.relicsOpened} · 日志 ${st.logsDiscovered}</div>
        </div>
      </div>

      ${badgesHtml}
      <div class="damage-split-card damage-leaderboard-card" data-testid="damage-leaderboard-card">
        <div class="damage-split-head">
          <span class="dmg-lb-heading">火力贡献总榜</span>
          <span class="dmg-lb-summary mono">总输出 ${formatNum(leaderboard.totalDmg)}${synergyTriggers > 0 ? ` · 协同反应触发：${formatNum(synergyTriggers)} 次` : ''}</span>
        </div>
        ${leaderboard.rows.length > 0 ? `<div class="damage-split-bar">${overviewBarHtml}</div>` : ''}
        <div class="dmg-lb-list">${rowsHtml}</div>
      </div>

      ${renderSummaryInstantUpgradeHtml(snapshot.profile)}

      ${renderBuildSummaryHtml(snapshot.ownedUpgrades, snapshot.synergies)}
    </div>

    <div class="modal-footer summary-footer">
      ${
        isVictory
          ? `
        <button type="button" class="btn btn-primary btn-lg" data-action="continue-endless" data-testid="btn-continue-endless">
          继续挑战无尽模式 (WAVE 11+)
        </button>
        <button type="button" class="btn btn-amber" data-action="goto-hangar" data-testid="btn-goto-hangar">
          返回机库升级
        </button>
        <button type="button" class="btn btn-ghost btn-copy-report" data-action="copy-run-report" data-testid="btn-copy-report">复制战报</button>
        <button type="button" class="btn btn-ghost" data-action="restart-run" data-testid="btn-restart">
          <span>重新部署</span>
          <kbd class="btn-kbd-hint mono">Shift+R</kbd>
        </button>
        <button type="button" class="btn btn-ghost" data-action="return-title" data-testid="btn-return-title">
          主菜单
        </button>
      `
          : `
        <button type="button" class="btn btn-amber btn-lg" data-action="goto-hangar" data-testid="btn-goto-hangar">
          前往机库永久强化
        </button>
        <button type="button" class="btn btn-primary" data-action="restart-run" data-testid="btn-restart">
          <span>立即重新部署</span>
          <kbd class="btn-kbd-hint mono">Shift+R</kbd>
        </button>
        <button type="button" class="btn btn-ghost btn-copy-report" data-action="copy-run-report" data-testid="btn-copy-report">复制战报</button>
        <button type="button" class="btn btn-ghost" data-action="return-title" data-testid="btn-return-title">
          返回主菜单
        </button>
      `
      }
    </div>
  `;
}

// Helper for Synergy tooltip text in HUD
export function getSynergyTooltip(id: (typeof SYNERGY_LIST)[number]['id'], count: number): string {
  const cfg = SYNERGY_BONUSES[id];
  const t1 = cfg.tiers[0];
  const t2 = cfg.tiers[1];
  return `${cfg.name} (${count}/4)\n[${count >= 2 ? '已激活' : '未激活'}] ${t1.tierName}: ${t1.description}\n[${count >= 4 ? '已激活' : '未激活'}] ${t2.tierName}: ${t2.description}`;
}

// ----------------------------------------------------------------------------
// 7. Commercial-Grade Mech Armory & Equipment Loadout Modal / Side-Panel (V6)
// ----------------------------------------------------------------------------

export function countEquippedGear(profile: SaveProfile): number {
  let count = 0;
  for (const slot of ARMORY_SLOT_ORDER) {
    if (profile.equippedGear?.[slot]) count += 1;
  }
  return count;
}

export function computeEquippedGearSets(profile: SaveProfile): ActiveGearSetStatus[] {
  const counts: Record<GearSetId, number> = {
    dyson_sovereign: 0,
    void_cataclysm: 0,
    cryo_storm: 0,
    titan_bastion: 0,
  };
  for (const slot of ARMORY_SLOT_ORDER) {
    const gearId = profile.equippedGear?.[slot];
    const gear = gearId ? EQUIPMENT[gearId] : undefined;
    if (gear) {
      counts[gear.setId] += 1;
    }
  }
  return GEAR_SET_LIST.map((set) => {
    const count = counts[set.id];
    const activeTier: 0 | 2 | 4 = count >= 4 ? 4 : count >= 2 ? 2 : 0;
    return { id: set.id, count, activeTier };
  });
}

export function getGearSetTooltip(setId: GearSetId, count: number): string {
  const cfg = GEAR_SETS[setId];
  const t2 = cfg.tiers[0];
  const t4 = cfg.tiers[1];
  return `${cfg.name} (${count}/4)\n[${count >= 2 ? '已激活' : '未激活'}] 2件套：${t2.summary}\n[${count >= 4 ? '已激活' : '未激活'}] 4件套：${t4.summary}`;
}

export function renderArmoryModalContent(
  profile: SaveProfile,
  options: ArmoryRenderOptions
): string {
  const selectedMechId = profile.selectedMechId in MECHS ? profile.selectedMechId : 'echo7';
  const mech = MECHS[selectedMechId];
  const ownedSet = new Set<string>(profile.ownedEquipmentIds ?? []);
  const equippedGear = profile.equippedGear ?? {};
  const equipmentRanks = profile.equipmentRanks ?? {};
  const equippedCount = countEquippedGear(profile);
  const ownedCount = EQUIPMENT_LIST.filter((g) => ownedSet.has(g.id)).length;
  const isTitle = options.mode === 'title';
  const activeEvoTier = isTitle
    ? (options.previewEvolutionTier ?? 0)
    : (options.currentEvolutionTier ?? 0);

  const gearSets =
    options.activeGearSets && options.activeGearSets.length > 0
      ? options.activeGearSets
      : computeEquippedGearSets(profile);
  const gearSetCountMap = new Map<GearSetId, ActiveGearSetStatus>();
  for (const s of gearSets) {
    gearSetCountMap.set(s.id, s);
  }

  // 1. Mech Selector Tabs (4 Mechs)
  const mechTabsHtml = MECH_LIST.map((m) => {
    const active = m.id === selectedMechId;
    return `
      <button
        type="button"
        role="tab"
        aria-selected="${active}"
        class="armory-mech-tab ${active ? 'active' : ''}"
        style="--mech-accent: ${m.accentColor}; --mech-secondary: ${m.secondaryColor}"
        data-action="select-mech"
        data-mech-id="${m.id}"
        data-testid="armory-mech-${m.id}"
      >
        <span class="armory-mech-tab-icon">${MECH_ICONS[m.id]}</span>
        <span class="armory-mech-tab-text">
          <span class="armory-mech-tab-name">${escapeHtml(MECH_SHORT_NAMES[m.id])}</span>
          <span class="armory-mech-tab-role">${escapeHtml(MECH_ROLE_LABELS[m.id])}</span>
        </span>
      </button>
    `;
  }).join('');

  // 1a. 3-Slot Quick Loadout Presets Bar (V8)
  const presets = profile.loadoutPresets ?? [null, null, null];
  const presetsBarHtml = ([0, 1, 2] as const)
    .map((slotIdx) => {
      const preset = presets[slotIdx] ?? null;
      const presetMech = preset && preset.mechId in MECHS ? MECHS[preset.mechId] : null;
      const presetGearCount = preset
        ? Object.values(preset.equippedGear ?? {}).filter(Boolean).length
        : 0;
      const label = preset
        ? preset.name || `预设 ${slotIdx + 1} · ${presetMech?.callsign ?? preset.mechId.toUpperCase()}`
        : `空槽位 ${slotIdx + 1}`;
      const tooltip = preset
        ? `${label} (${presetMech?.name ?? preset.mechId} · 已装 ${presetGearCount}/4 件装备)`
        : `空槽位 ${slotIdx + 1} · 点击「保存」记录当前机甲与装备配置`;

      return `
        <div
          class="armory-preset-slot ${preset ? 'is-filled' : 'is-empty'}"
          ${presetMech ? `style="--preset-accent: ${presetMech.accentColor}"` : ''}
          data-testid="armory-preset-slot-${slotIdx}"
          title="${escapeHtml(tooltip)}"
        >
          <span class="armory-preset-label mono">${escapeHtml(label)}</span>
          <div class="armory-preset-actions">
            <button
              type="button"
              class="armory-preset-btn is-apply"
              data-action="apply-preset"
              data-slot="${slotIdx}"
              data-testid="apply-preset-${slotIdx}"
              ${!preset ? 'disabled' : ''}
            >载入</button>
            <button
              type="button"
              class="armory-preset-btn is-save"
              data-action="save-preset"
              data-slot="${slotIdx}"
              data-testid="save-preset-${slotIdx}"
            >保存</button>
          </div>
        </div>
      `;
    })
    .join('');

  // 1b. Active Equipment Set Resonance Strip + Chrono Shard Balance
  const sortedSets = [...GEAR_SET_LIST].sort((a, b) => {
    const ca = gearSetCountMap.get(a.id)?.count ?? 0;
    const cb = gearSetCountMap.get(b.id)?.count ?? 0;
    return cb - ca;
  });

  const setPillsHtml = sortedSets
    .map((setCfg) => {
      const status = gearSetCountMap.get(setCfg.id) ?? { id: setCfg.id, count: 0, activeTier: 0 as const };
      const tierClass =
        status.activeTier === 4
          ? 'is-tier-4'
          : status.activeTier === 2
            ? 'is-tier-2'
            : status.count > 0
              ? 'is-partial'
              : 'is-inactive';
      return `
        <span
          class="armory-set-pill ${tierClass}"
          style="--set-accent: ${setCfg.accentColor}"
          data-testid="armory-set-${setCfg.id}"
          title="${escapeHtml(getGearSetTooltip(setCfg.id, status.count))}"
        >
          <span class="armory-set-dot"></span>
          <span class="armory-set-name">${escapeHtml(setCfg.name)}</span>
          <span class="armory-set-count mono">${status.count}/4</span>
        </span>
      `;
    })
    .join('');

  const activeSetSummaries = sortedSets
    .map((setCfg) => {
      const status = gearSetCountMap.get(setCfg.id);
      if (!status || status.activeTier < 2) return '';
      const tierInfo = status.activeTier === 4 ? setCfg.tiers[1] : setCfg.tiers[0];
      return `
        <div class="armory-set-active-note" style="--set-accent: ${setCfg.accentColor}">
          <span class="armory-set-active-tag mono">✦ ${escapeHtml(setCfg.name)} ${status.activeTier}/4</span>
          <span class="armory-set-active-text">${highlightCopyNumbers(tierInfo.summary)}</span>
        </div>
      `;
    })
    .filter(Boolean)
    .join('');

  // 2. 4-Stage Evolution Strip
  const evoStripHtml = mech.evolutions
    .map((stage) => {
      const reached = stage.tier <= activeEvoTier;
      const isCurrent = stage.tier === activeEvoTier;
      const tooltip = `${stage.title} (Lv.${stage.minLevel})\n外观进化：${stage.visualNote}\n技能进化：${stage.skillEvolutionNote}`;
      return `
        <div
          class="armory-evo-step ${reached ? 'is-reached' : ''} ${isCurrent ? 'is-current' : ''} tier-${stage.tier}"
          title="${escapeHtml(tooltip)}"
        >
          <div class="armory-evo-step-head">
            <span class="armory-evo-lv mono">${EVOLUTION_STAGE_LABELS[stage.tier]}</span>
            ${isCurrent ? `<span class="armory-evo-now mono">${isTitle ? '预览' : '当前'}</span>` : ''}
          </div>
          <div class="armory-evo-title">${escapeHtml(stage.title)}</div>
          <div class="armory-evo-note">${highlightCopyNumbers(stage.skillEvolutionNote)}</div>
        </div>
      `;
    })
    .join('');

  // 3. 4 Equipment Slots Grid
  const slotsHtml = ARMORY_SLOT_ORDER.map((slot) => {
    const gearId = equippedGear[slot];
    const gear: GearConfig | undefined = gearId ? EQUIPMENT[gearId] : undefined;
    const slotLabel = PLAIN_SLOT_LABELS[slot];

    if (gear) {
      const setCfg = GEAR_SETS[gear.setId];
      const rank = clampGearRank(equipmentRanks[gear.id]);
      const mult = getGearRankMultiplier(rank);
      const stars = rank > 0 ? '★'.repeat(rank) : '';
      return `
        <div
          class="armory-slot-card is-filled rarity-${gear.rarity}"
          style="--gear-accent: ${gear.accentColor}"
          data-testid="armory-slot-${slot}"
        >
          <div class="armory-slot-head">
            <span class="armory-slot-label">
              <span class="armory-slot-icon">${GEAR_SLOT_ICONS[slot]}</span>
              <span>${slotLabel}</span>
            </span>
            <span class="gear-rarity-pill rarity-${gear.rarity}">${RARITY_LABELS[gear.rarity]}</span>
            <span class="gear-set-pill" style="--set-accent: ${setCfg.accentColor}">${escapeHtml(GEAR_SET_SHORT_NAMES[gear.setId])}</span>
            <button
              type="button"
              class="btn-slot-unequip"
              data-action="unequip-slot"
              data-slot="${slot}"
              data-testid="slot-unequip-${slot}"
              title="卸下 ${escapeHtml(gear.name)}"
            >
              卸下
            </button>
          </div>
          <div class="armory-slot-title-row">
            <span class="armory-slot-name">${escapeHtml(gear.name)}</span>
            ${
              rank > 0
                ? `<span class="gear-rank-badge rank-${rank} mono" title="升星倍率 ×${mult.toFixed(2)}">${stars} +${rank}</span>`
                : ''
            }
          </div>
          <div class="armory-slot-desc">${highlightCopyNumbers(gear.description)}</div>
        </div>
      `;
    }

    return `
      <div class="armory-slot-card is-empty" data-testid="armory-slot-${slot}">
        <div class="armory-slot-head">
          <span class="armory-slot-label">
            <span class="armory-slot-icon">${GEAR_SLOT_ICONS[slot]}</span>
            <span>${slotLabel}</span>
          </span>
          <button
            type="button"
            class="btn-slot-filter"
            data-action="armory-filter"
            data-filter="${slot}"
            title="筛选${slotLabel}"
          >
            选配 →
          </button>
        </div>
        <div class="armory-slot-empty-text">空槽位 · 点下方背包穿戴装备</div>
      </div>
    `;
  }).join('');

  // 4. Inventory Filter Tabs
  const filters: readonly ArmoryFilter[] = ['all', ...ARMORY_SLOT_ORDER];
  const filterTabsHtml = filters
    .map((f) => {
      const pool = f === 'all' ? EQUIPMENT_LIST : EQUIPMENT_LIST.filter((g) => g.slot === f);
      const poolOwned = pool.filter((g) => ownedSet.has(g.id)).length;
      const active = f === options.activeFilter;
      return `
        <button
          type="button"
          role="tab"
          aria-selected="${active}"
          class="armory-filter-btn ${active ? 'active' : ''}"
          data-action="armory-filter"
          data-filter="${f}"
          data-testid="armory-filter-${f}"
        >
          <span>${PLAIN_FILTER_LABELS[f]}</span>
          <span class="armory-filter-count mono">${poolOwned}/${pool.length}</span>
        </button>
      `;
    })
    .join('');

  // 5. Filtered Equipment Cards (Owned first by rarity desc, then Locked by rarity asc)
  const filteredGear = EQUIPMENT_LIST.filter(
    (g) => options.activeFilter === 'all' || g.slot === options.activeFilter
  );
  const sortedGear = [...filteredGear].sort((a, b) => {
    const aOwned = ownedSet.has(a.id) ? 1 : 0;
    const bOwned = ownedSet.has(b.id) ? 1 : 0;
    if (aOwned !== bOwned) return bOwned - aOwned;
    if (aOwned === 1) {
      return RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity];
    }
    return RARITY_RANK[a.rarity] - RARITY_RANK[b.rarity];
  });

  const gearCardsHtml = sortedGear
    .map((gear) => {
      const owned = ownedSet.has(gear.id);
      const isEquipped = equippedGear[gear.slot] === gear.id;
      const setCfg = GEAR_SETS[gear.setId];
      const setShortName = GEAR_SET_SHORT_NAMES[gear.setId];

      if (owned) {
        const rank = clampGearRank(equipmentRanks[gear.id]);
        const mult = getGearRankMultiplier(rank);
        const forgeCost = getNextGearForgeCost(rank);
        const isMaxRank = rank >= MAX_GEAR_RANK || forgeCost === null;
        const canAffordForge = !isMaxRank && profile.chronoShards >= forgeCost;
        const stars = rank > 0 ? '★'.repeat(rank) : '';

        return `
          <article
            class="armory-gear-card is-owned rarity-${gear.rarity} ${isEquipped ? 'is-equipped' : ''} ${rank > 0 ? `is-forged rank-${rank}` : ''}"
            style="--gear-accent: ${gear.accentColor}"
          >
            <div class="gear-card-top">
              <span class="gear-rarity-pill rarity-${gear.rarity}">${RARITY_LABELS[gear.rarity]}</span>
              <span class="gear-set-pill" style="--set-accent: ${setCfg.accentColor}" title="${escapeHtml(setCfg.name)}">${escapeHtml(setShortName)}</span>
              <span class="gear-slot-tag">
                <span class="gear-slot-mini-icon">${GEAR_SLOT_ICONS[gear.slot]}</span>
                <span>${PLAIN_SLOT_LABELS[gear.slot]}</span>
              </span>
            </div>
            <div class="gear-card-title-row">
              <div class="gear-card-name">${escapeHtml(gear.name)}</div>
              ${
                rank > 0
                  ? `<span class="gear-rank-badge rank-${rank} mono" title="升星属性倍率 ×${mult.toFixed(2)}">${stars} +${rank} <em class="gear-rank-mult">×${mult.toFixed(2)}</em></span>`
                  : `<span class="gear-callsign mono">${escapeHtml(gear.callsign)}</span>`
              }
            </div>
            <p class="gear-card-desc">${highlightCopyNumbers(gear.description)}</p>
            ${
              gear.specialAbilityNote
                ? `<div class="gear-special-note">${highlightCopyNumbers(gear.specialAbilityNote)}</div>`
                : ''
            }
            <div class="gear-card-footer">
              <button
                type="button"
                class="btn btn-sm gear-equip-btn ${isEquipped ? 'btn-emerald-outline is-equipped' : 'btn-cyan'}"
                data-action="equip-gear"
                data-gear-id="${gear.id}"
                data-testid="equip-gear-${gear.id}"
                ${isEquipped ? 'disabled' : ''}
              >
                ${isEquipped ? '✓ 已装备' : '装备'}
              </button>
              <button
                type="button"
                class="btn btn-sm gear-forge-btn mono ${isMaxRank ? 'is-maxed' : canAffordForge ? 'btn-amber-outline' : 'btn-muted'}"
                data-action="forge-gear"
                data-gear-id="${gear.id}"
                data-testid="forge-gear-${gear.id}"
                title="${isMaxRank ? '已升满 +3 星 (属性 ×1.75)' : `花 ${forgeCost} 碎片升星强化到 +${rank + 1}`}"
                ${isMaxRank || !canAffordForge ? 'disabled' : ''}
              >
                ${isMaxRank ? '★ 已满星 +3' : `升星强化 +${rank + 1} (${forgeCost}碎片)`}
              </button>
            </div>
          </article>
        `;
      }

      return `
        <article class="armory-gear-card is-locked rarity-${gear.rarity}">
          <div class="gear-card-top">
            <span class="gear-rarity-pill rarity-${gear.rarity}">${RARITY_LABELS[gear.rarity]}</span>
            <span class="gear-set-pill" style="--set-accent: ${setCfg.accentColor}" title="${escapeHtml(setCfg.name)}">${escapeHtml(setShortName)}</span>
            <span class="gear-lock-badge mono">未获得</span>
          </div>
          <div class="gear-card-name muted">${escapeHtml(gear.name)}</div>
          <div class="gear-locked-hint">${PLAIN_SLOT_LABELS[gear.slot]} · 打波次/打 BOSS 掉落</div>
        </article>
      `;
    })
    .join('');

  const closeAction = isTitle ? 'close-title-modal' : 'close-inrun-armory';
  const closeTestId = isTitle ? 'btn-close-modal' : 'btn-close-armory';

  return `
    <div class="modal-header armory-header">
      <div>
        <div class="modal-kicker mono">${isTitle ? '机甲实时配装' : '战中配装 · 按 I 开关'}</div>
        <h2 class="modal-title">机甲装备库</h2>
      </div>
      <div class="modal-header-right">
        <div class="armory-counter-pill mono" title="已穿戴槽位与装备收集数">
          <span class="text-cyan">已装 ${equippedCount}/4</span>
          <span class="armory-counter-sep">·</span>
          <span>收藏 ${ownedCount}/${EQUIPMENT_LIST.length}</span>
        </div>
        <button type="button" class="icon-close-btn" data-action="${closeAction}" data-testid="${closeTestId}" aria-label="关闭装备库">✕</button>
      </div>
    </div>

    <div class="armory-mech-tabs" role="tablist" aria-label="选择出战机甲">
      ${mechTabsHtml}
    </div>

    <div class="armory-presets-bar" data-testid="armory-presets-bar" aria-label="快捷配装预设">
      ${presetsBarHtml}
      <button
        type="button"
        class="btn btn-amber-outline btn-xs armory-auto-best-btn"
        data-action="auto-equip-best"
        data-testid="btn-auto-equip-best"
        title="自动为 4 个槽位穿上当前拥有的最高品质、最高星级装备"
      >
        ★ 一键最强配装
      </button>
    </div>

    <div class="armory-resonance-strip" data-testid="armory-set-strip">
      <div class="armory-resonance-top">
        <div class="armory-set-list">
          <span class="armory-set-strip-label">套装效果</span>
          ${setPillsHtml}
        </div>
        <div class="armory-chrono-badge mono" data-testid="armory-chrono-count" title="用于装备升星强化与机库永久升级">
          <span class="inline-icon chrono-icon">${UI_ICONS.chrono}</span>
          <span>时空碎片: ${formatNum(profile.chronoShards)}</span>
        </div>
      </div>
      ${activeSetSummaries ? `<div class="armory-set-active-list">${activeSetSummaries}</div>` : ''}
    </div>

    <div class="modal-body armory-body">
      <!-- Selected Mech Overview & Evolution Strip -->
      <section class="armory-mech-dossier" style="--mech-accent: ${mech.accentColor}; --mech-secondary: ${mech.secondaryColor}">
        <div class="armory-dossier-head">
          <div class="armory-dossier-title-group">
            <span class="armory-dossier-callsign mono">${escapeHtml(mech.callsign)}</span>
            <h3 class="armory-dossier-name">${escapeHtml(mech.name)}</h3>
          </div>
          ${
            !isTitle
              ? `<span class="armory-dossier-lv mono">当前 LV.${options.currentLevel ?? 1}</span>`
              : `<span class="armory-live-tag mono">● 3D 实时换装</span>`
          }
        </div>
        <div class="armory-skill-grid">
          <div class="armory-skill-row" title="${escapeHtml(mech.passiveDesc)}">
            <span class="armory-skill-key mono is-passive">被动</span>
            <span class="armory-skill-name">${escapeHtml(mech.passiveName)}</span>
            <span class="armory-skill-desc">${highlightCopyNumbers(mech.passiveDesc)}</span>
          </div>
          <div class="armory-skill-row" title="${escapeHtml(mech.qSkillDesc)}">
            <span class="armory-skill-key mono is-q">Q</span>
            <span class="armory-skill-name">${escapeHtml(mech.qSkillName)}</span>
            <span class="armory-skill-desc">${highlightCopyNumbers(mech.qSkillDesc)}</span>
          </div>
          <div class="armory-skill-row" title="${escapeHtml(mech.eSkillDesc)}">
            <span class="armory-skill-key mono is-e">E</span>
            <span class="armory-skill-name">${escapeHtml(mech.eSkillName)}</span>
            <span class="armory-skill-desc">${highlightCopyNumbers(mech.eSkillDesc)}</span>
          </div>
        </div>

        <div class="armory-evo-section">
          <div class="armory-evo-label mono">进化路线 · 升级解锁强力技能</div>
          <div class="armory-evo-strip">${evoStripHtml}</div>
        </div>
      </section>

      <!-- 4 Equipment Loadout Slots -->
      <section class="armory-section">
        <div class="armory-section-head">
          <span class="armory-section-title">当前穿戴装备</span>
          <span class="armory-section-sub mono">主武器 · 装甲 · 背部挂件 · 芯片</span>
        </div>
        <div class="armory-slots-grid">${slotsHtml}</div>
      </section>

      <!-- Inventory Filter Tabs + Gear Grid -->
      <section class="armory-section">
        <div class="armory-inv-head">
          <span class="armory-section-title">装备背包 · 升星强化</span>
          <div class="armory-filter-tabs" role="tablist" aria-label="按槽位筛选装备">
            ${filterTabsHtml}
          </div>
        </div>
        <div class="armory-gear-grid">${gearCardsHtml}</div>
      </section>
    </div>
  `;
}

// ----------------------------------------------------------------------------
// 8. Live Tactical Telemetry / DPS Analytics Drawer Body (V7)
// ----------------------------------------------------------------------------

export function renderTelemetryDrawerBody(snapshot: GameStateSnapshot): string {
  const tel = snapshot.telemetry ?? {
    playerDps: 0,
    towerDps: 0,
    totalDps: 0,
    topTowers: [],
    playerAttack: 0,
    playerFireRate: 0,
    playerCritChance: 0,
    playerMoveSpeed: 0,
    elitesKilled: 0,
  };

  const totalDps = Math.max(0, tel.totalDps);
  const playerDps = Math.max(0, tel.playerDps);
  const towerDps = Math.max(0, tel.towerDps);
  const sumDps = playerDps + towerDps;
  const playerPct = sumDps > 0.01 ? Math.round((playerDps / sumDps) * 100) : 50;
  const towerPct = sumDps > 0.01 ? 100 - playerPct : 50;
  const hasDps = sumDps > 0.01;

  const critPct =
    tel.playerCritChance <= 1
      ? Math.round(tel.playerCritChance * 100)
      : Math.round(tel.playerCritChance);
  const bastions = Math.max(0, Math.min(2, Math.round(snapshot.capturedBastionCount ?? 0)));

  const topTowers = (tel.topTowers ?? []).slice(0, 5);
  const maxTowerDmg = Math.max(1, ...topTowers.map((t) => t.totalDamage));

  const leaderboardHtml =
    topTowers.length === 0
      ? `<div class="telemetry-empty">还没造炮塔</div>`
      : topTowers
          .map((t, idx) => {
            const cfg = TOWERS[t.towerId];
            const name = cfg?.name ?? t.towerId;
            const accent = cfg?.accentColor ?? '#38bdf8';
            const barPct = Math.max(4, Math.min(100, Math.round((t.totalDamage / maxTowerDmg) * 100)));
            return `
              <div class="telemetry-tower-row" style="--tower-accent: ${accent}">
                <div class="telemetry-tower-top">
                  <span class="telemetry-tower-rank mono">#${idx + 1}</span>
                  <span class="telemetry-tower-name">${escapeHtml(name)}</span>
                  <span class="telemetry-tower-lv mono">Lv.${t.level}</span>
                  <span class="telemetry-tower-kills mono">${formatNum(t.kills)}杀</span>
                  <span class="telemetry-tower-dmg mono">${formatNum(t.totalDamage)}</span>
                </div>
                <div class="telemetry-tower-track">
                  <div class="telemetry-tower-fill" style="width: ${barPct}%"></div>
                </div>
              </div>
            `;
          })
          .join('');

  return `
    <!-- Real-Time DPS Section -->
    <section class="telemetry-section telemetry-dps-section">
      <div class="telemetry-dps-head">
        <span class="telemetry-label mono">实时总秒伤 (DPS)</span>
        <div class="telemetry-dps-total mono" data-testid="telemetry-total-dps">
          ${formatNum(Math.round(totalDps))}<span>DPS</span>
        </div>
      </div>

      <div class="telemetry-split-bar ${hasDps ? '' : 'is-idle'}" aria-label="机甲输出与炮塔输出占比">
        <div class="telemetry-split-player" style="width: ${hasDps ? playerPct : 50}%"></div>
        <div class="telemetry-split-tower" style="width: ${hasDps ? towerPct : 50}%"></div>
      </div>

      <div class="telemetry-split-legend">
        <span class="telemetry-legend-item is-player">
          <i class="legend-dot"></i>
          <span>机甲输出</span>
          <strong class="mono">${formatNum(Math.round(playerDps))}</strong>
          <em class="mono">(${hasDps ? playerPct : 0}%)</em>
        </span>
        <span class="telemetry-legend-item is-tower">
          <i class="legend-dot"></i>
          <span>炮塔输出</span>
          <strong class="mono">${formatNum(Math.round(towerDps))}</strong>
          <em class="mono">(${hasDps ? towerPct : 0}%)</em>
        </span>
      </div>
    </section>

    <!-- Live Mech Specs 2x3 Grid -->
    <section class="telemetry-section">
      <div class="telemetry-section-title mono">机甲实时属性</div>
      <div class="telemetry-specs-grid">
        <div class="telemetry-spec-pill">
          <span class="spec-label">攻击</span>
          <span class="spec-val mono text-amber">${formatNum(Math.round(tel.playerAttack))}</span>
        </div>
        <div class="telemetry-spec-pill">
          <span class="spec-label">射速</span>
          <span class="spec-val mono text-cyan">${tel.playerFireRate.toFixed(1)}/s</span>
        </div>
        <div class="telemetry-spec-pill">
          <span class="spec-label">暴击</span>
          <span class="spec-val mono text-violet">${critPct}%</span>
        </div>
        <div class="telemetry-spec-pill">
          <span class="spec-label">移速</span>
          <span class="spec-val mono text-emerald">${tel.playerMoveSpeed.toFixed(1)}</span>
        </div>
        <div class="telemetry-spec-pill">
          <span class="spec-label">击杀精英</span>
          <span class="spec-val mono text-crimson">${formatNum(tel.elitesKilled)}</span>
        </div>
        <div class="telemetry-spec-pill">
          <span class="spec-label">占领炮堡</span>
          <span class="spec-val mono text-amber">${bastions}/2</span>
        </div>
      </div>
    </section>

    <!-- Top Performing Towers Leaderboard -->
    <section class="telemetry-section">
      <div class="telemetry-section-title mono">伤害最高炮塔</div>
      <div class="telemetry-towers-list">
        ${leaderboardHtml}
      </div>
    </section>
  `;
}

// ----------------------------------------------------------------------------
// 9. Endgame Trials Modal: Daily Seeded Protocol & Stackable Mutators (V8)
// ----------------------------------------------------------------------------

export function renderTrialsModal(snapshot: GameStateSnapshot): string {
  const profile = snapshot.profile;
  const selectedMutators = profile.selectedMutators ?? [];
  const selectedSet = new Set(selectedMutators);
  const totalMult = computeMutatorChronoMult(selectedMutators);
  const daily = getDailyTrialConfig();
  const isDailyDone = (profile.completedDailyDates ?? []).includes(daily.dateKey);
  const dailyRecord = profile.dailyRecords?.[daily.dateKey];
  const dailyBestHtml = dailyRecord
    ? `
      <div class="daily-personal-best" data-testid="daily-personal-best">
        <span class="daily-best-label">今日最佳战绩</span>
        <span class="daily-best-stats mono">
          最高分 <strong>${formatNum(dailyRecord.score)}</strong> · 抵达 <strong>WAVE ${dailyRecord.wave}</strong> · ${escapeHtml(MECH_SHORT_NAMES[dailyRecord.mechId] ?? MECHS[dailyRecord.mechId]?.name ?? '回声七号')} · <em class="${dailyRecord.victory ? 'is-cleared' : 'is-attempt'}">${dailyRecord.victory ? '已通关' : '挑战中'}</em>
        </span>
      </div>
    `
    : '';

  const dailyTagsHtml = daily.mutators
    .map((id) => {
      const cfg = TACTICAL_MUTATORS[id];
      return `
        <span
          class="daily-mutator-tag"
          style="--mut-accent: ${cfg.accentColor}"
          title="${escapeHtml(`风险：${cfg.riskDesc} | 收益：${cfg.perkDesc}`)}"
        >
          <span class="daily-mut-dot"></span>
          <span>${escapeHtml(cfg.name)}</span>
          <span class="daily-mut-pct mono">+${cfg.chronoBonusPct}%</span>
        </span>
      `;
    })
    .join('');

  const dailyRewardPillHtml = isDailyDone
    ? `<span class="daily-reward-pill is-done mono" data-testid="daily-reward-status">✓ 今日已完成</span>`
    : `<span class="daily-reward-pill is-pending mono" data-testid="daily-reward-status"><span class="inline-icon">${UI_ICONS.chrono}</span><span>+${daily.bonusChronoShards} 时空碎片</span></span>`;

  const mutatorCardsHtml = MUTATOR_LIST.map((m) => {
    const active = selectedSet.has(m.id);
    return `
      <button
        type="button"
        class="mutator-card ${active ? 'is-active' : ''}"
        style="--mut-accent: ${m.accentColor}"
        data-action="toggle-mutator"
        data-mutator-id="${m.id}"
        data-testid="mutator-${m.id}"
        aria-pressed="${active}"
      >
        <div class="mutator-card-head">
          <div class="mutator-title-group">
            <span class="mutator-name">${escapeHtml(m.name)}</span>
            <span class="mutator-callsign mono">${escapeHtml(m.callsign)}</span>
          </div>
          <span class="mutator-bonus-pill mono">+${m.chronoBonusPct}% 碎片</span>
        </div>
        <div class="mutator-lines">
          <div class="mutator-line is-risk">
            <span class="mut-line-tag">加难</span>
            <span class="mut-line-text">${highlightCopyNumbers(m.riskDesc)}</span>
          </div>
          <div class="mutator-line is-perk">
            <span class="mut-line-tag">收益</span>
            <span class="mut-line-text">${highlightCopyNumbers(m.perkDesc)}</span>
          </div>
        </div>
        <div class="mutator-card-foot mono">
          <span class="mutator-state">${active ? '✓ 已勾选生效' : '点击勾选加难'}</span>
        </div>
      </button>
    `;
  }).join('');

  return `
    <div class="modal-header trials-header">
      <div>
        <div class="modal-kicker mono">高难词缀挑战</div>
        <h2 class="modal-title">星穹试炼 · 自由加难度多赚碎片</h2>
      </div>
      <div class="modal-header-right">
        <div class="chrono-pill" title="当前可用时空碎片">
          <span class="inline-icon chrono-icon">${UI_ICONS.chrono}</span>
          <span class="chrono-val mono">${formatNum(profile.chronoShards)}</span>
          <span class="chrono-label">时空碎片</span>
        </div>
        <button type="button" class="icon-close-btn" data-action="close-title-modal" data-testid="btn-close-modal" aria-label="关闭">✕</button>
      </div>
    </div>

    <div class="modal-body trials-body">
      <!-- Top Daily Seeded Protocol Card -->
      <section class="daily-trial-card" data-testid="daily-trial-card">
        <div class="daily-trial-info">
          <div class="daily-trial-kicker-row">
            <span class="daily-trial-kicker mono">${escapeHtml(daily.subtitle)}</span>
            ${dailyRewardPillHtml}
          </div>
          <h3 class="daily-trial-title">今日挑战 · ${escapeHtml(daily.title)}</h3>
          <div class="daily-mutator-tags">
            <span class="daily-lock-label mono">固定词条</span>
            ${dailyTagsHtml}
          </div>
          ${dailyBestHtml}
        </div>
        <div class="daily-trial-cta">
          <button
            type="button"
            class="btn btn-amber btn-daily-start"
            data-action="start-daily-trial"
            data-testid="btn-start-daily"
          >
            <span>出征今日挑战</span>
          </button>
        </div>
      </section>

      <!-- 6 Stackable Tactical Mutators Grid (2x3) -->
      <section class="mutators-section">
        <div class="mutators-section-head">
          <span class="mutators-section-title">自由难度词条 · 可多选叠加</span>
          <span class="mutators-section-sub">勾选越狠，结算给的碎片越多！</span>
        </div>
        <div class="mutators-grid" data-testid="mutators-grid">
          ${mutatorCardsHtml}
        </div>
      </section>
    </div>

    <div class="modal-footer trials-footer">
      <div class="trials-footer-summary mono" data-testid="trials-mult-summary">
        <span>碎片结算倍率</span>
        <strong class="trials-mult-val ${selectedMutators.length > 0 ? 'is-boosted' : ''}">×${totalMult.toFixed(2)}</strong>
        <span class="trials-count-note">（已选 ${selectedMutators.length}/${MUTATOR_LIST.length} 项）</span>
      </div>
      <div class="trials-footer-actions">
        <button
          type="button"
          class="btn btn-danger-outline btn-sm"
          data-action="clear-mutators"
          data-testid="btn-clear-mutators"
          ${selectedMutators.length === 0 ? 'disabled' : ''}
        >
          清空勾选
        </button>
        <button type="button" class="btn btn-primary btn-sm" data-action="close-title-modal">
          完成配置
        </button>
      </div>
    </div>
  `;
}
