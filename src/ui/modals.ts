// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Modal Content Builders (Hangar, Codex, Settings, Draft, Pause, Summary)
// ============================================================================

import {
  ACHIEVEMENT_LIST,
  BIOMES,
  FIELD_LOGS,
  INTRO_BRIEFING,
  META_UPGRADE_LIST,
  RARITY_LABELS,
  SYNERGY_BONUSES,
  SYNERGY_LIST,
  UPGRADES,
  type AchievementConfig,
  type UpgradeId,
} from '../data';
import type {
  ActiveSynergyStatus,
  DraftState,
  GameStateSnapshot,
  GraphicsQuality,
  SaveProfile,
} from '../game/types';
import {
  DIFFICULTY_BADGES,
  META_CATEGORY_LABELS,
  TAG_LABELS,
  UI_ICONS,
  escapeHtml,
  formatNum,
  formatTime,
} from './icons';

export type CodexTab = 'logs' | 'records' | 'controls' | 'medals';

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
      ? '已达上限 MAX'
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
        <p class="meta-card-desc">${escapeHtml(cfg.description)}</p>
        <div class="meta-card-effect">${escapeHtml(cfg.perLevelLabel)}</div>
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
        <div class="modal-kicker mono">CHRONO HANGAR // META-PROGRESSION</div>
        <h2 class="modal-title">时空机库 · 永久科技树</h2>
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
        <div class="hangar-progress mono">已解锁模块进度：<strong>${totalRanks}</strong> / ${maxPossibleRanks} 级 · 累计投入 ${formatNum(totalSpent)} 碎片</div>
        <button
          type="button"
          class="btn btn-danger-outline btn-sm"
          data-action="refund-meta"
          data-testid="btn-refund-meta"
          ${totalSpent <= 0 ? 'disabled' : ''}
        >
          重置返还 100%${totalSpent > 0 ? ` (+${formatNum(totalSpent)})` : ''}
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
        <div class="ctrl-item"><kbd>1 - 8</kbd><span>快速选择 8 种战术防御塔蓝图（含轨道炮与无人机枢纽）</span></div>
        <div class="ctrl-item"><kbd>U / R / X</kbd><span>选中炮塔后快速升级 / 维修 / 拆除</span></div>
        <div class="ctrl-item"><kbd>F</kbd><span>一键全体维修全部受损防御设施</span></div>
        <div class="ctrl-item"><kbd>G</kbd><span>白昼阶段提前迎战（获得额外废料奖励）</span></div>
        <div class="ctrl-item"><kbd>Tab</kbd><span>切换自动索敌射击辅助</span></div>
        <div class="ctrl-item"><kbd>滚轮 / ±</kbd><span>缩放俯视角战术视野距离</span></div>
      </div>
    `;
  }

  return `
    <div class="modal-header">
      <div>
        <div class="modal-kicker mono">OUTPOST DAWN ARCHIVES // CODEX</div>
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
    { id: 'high', label: '高画质 HIGH', note: '完整阴影、辉光与最大粒子特效' },
    { id: 'medium', label: '平衡 MEDIUM', note: '均衡画质与帧率（推荐轻薄本）' },
    { id: 'low', label: '性能 LOW', note: '精简阴影与粒子，确保极限流畅' },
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

export function renderTitleSettingsModalContent(profile: SaveProfile): string {
  return `
    <div class="modal-header">
      <div>
        <div class="modal-kicker mono">SYSTEM CONFIGURATION</div>
        <h2 class="modal-title">系统设置</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close-title-modal" data-testid="btn-close-modal" aria-label="关闭">✕</button>
    </div>
    <div class="modal-body">
      ${renderSettingsControls(profile)}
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
      const ownedStacks = ownedMap.get(cfg.id) ?? 0;
      const syn = SYNERGY_BONUSES[cfg.synergySet];
      const curSyn = synCountMap.get(cfg.synergySet) ?? 0;
      // Synergy counts unique or stacked upgrades depending on engine; check if already owned
      const nextSyn = curSyn + 1;
      const activates2 = curSyn < 2 && nextSyn >= 2;
      const activates4 = curSyn < 4 && nextSyn >= 4;
      const synHighlight = activates2 || activates4;

      const synProgressText = activates4
        ? `${curSyn}/4 → 4/4 传说进化!`
        : activates2
          ? `${curSyn}/2 → 2/2 激活羁绊!`
          : curSyn >= 4
            ? `${curSyn}/4 已进化`
            : `${curSyn} → ${nextSyn}/${curSyn >= 2 ? 4 : 2}`;

      return `
        <button
          type="button"
          class="draft-card rarity-${cfg.rarity}"
          data-action="pick-draft"
          data-draft-index="${index}"
          data-testid="draft-card-${index}"
        >
          <div class="draft-card-glow"></div>
          <div class="draft-card-top">
            <span class="draft-rarity-badge rarity-${cfg.rarity}">${RARITY_LABELS[cfg.rarity]}</span>
            <span class="draft-tag-pill">${TAG_LABELS[cfg.tag]}</span>
            <span class="draft-key mono">[${index + 1}]</span>
          </div>

          <div class="draft-card-head">
            <div class="draft-card-name">${escapeHtml(cfg.name)}</div>
            <div class="draft-card-meta mono">
              <span>${escapeHtml(cfg.callsign)}</span>
              ${ownedStacks > 0 ? `<span class="stack-pill">已持有 ${ownedStacks}/${cfg.maxStacks}</span>` : `<span class="stack-pill muted">上限 ${cfg.maxStacks}</span>`}
            </div>
          </div>

          <p class="draft-card-desc">${escapeHtml(cfg.description)}</p>

          <div class="draft-synergy-box ${synHighlight ? 'activates' : ''}" style="--syn-color: ${syn.accentColor}">
            <div class="draft-syn-head">
              <span class="draft-syn-name">${syn.iconGlyph} ${escapeHtml(syn.name)}</span>
              <span class="draft-syn-prog mono">${synProgressText}</span>
            </div>
            <div class="draft-syn-hint">
              ${
                activates4
                  ? escapeHtml(syn.tiers[1].tierName)
                  : activates2
                    ? escapeHtml(syn.tiers[0].tierName)
                    : escapeHtml(syn.summary)
              }
            </div>
          </div>

          <div class="draft-card-flavor">“${escapeHtml(cfg.flavorText)}”</div>
          <div class="draft-card-cta mono">选择强化 [按 ${index + 1}]</div>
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
      <div class="build-block-label">战术羁绊 SYNERGIES</div>
      <div class="summary-syn-row">${synHtml}</div>
    </div>
    <div class="build-block">
      <div class="build-block-label">已装配强化 MODULES (${ownedUpgrades.reduce((acc, u) => acc + u.stacks, 0)})</div>
      <div class="upgrade-chip-row">${upgHtml}</div>
    </div>
  `;
}

// ----------------------------------------------------------------------------
// 6. Victory / Defeat Run Summary Modal
// ----------------------------------------------------------------------------

export function renderSummaryModalContent(snapshot: GameStateSnapshot): string {
  const isVictory = snapshot.screen === 'victory';
  const st = snapshot.stats;
  const totalDmg = Math.max(1, st.damageDealtPlayer + st.damageDealtTowers);
  const playerPct = Math.round((st.damageDealtPlayer / totalDmg) * 100);
  const towerPct = 100 - playerPct;

  return `
    <div class="summary-banner ${isVictory ? 'is-victory' : 'is-defeat'}">
      <div class="summary-kicker mono">${isVictory ? 'ORBITAL UPLINK COMPLETE // MISSION SUCCESS' : 'BEACON SIGNAL LOST // TIMELINE ARCHIVED'}</div>
      <h2 class="summary-title">${isVictory ? '方舟信号已送达轨道' : '曙光前哨失守'}</h2>
      <p class="summary-sub">
        ${
          isVictory
            ? '轨道净空舰队已收到求救脉冲，黑曜裂隙已被压制——你可以选择留守挑战无尽波次，或返回机库升级永久科技。'
            : '黑匣子已安全回收本次行动的时空碎片与废土数据。前往时空机库强化蓝图，在下一轮循环卷土重来！'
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
          <div class="stat-box-label">抵达波次</div>
          <div class="stat-box-val mono text-cyan">WAVE ${snapshot.waveNumber}</div>
          <div class="stat-box-sub">${DIFFICULTY_BADGES[snapshot.difficulty]} · 通过 ${st.wavesCleared} 波</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">作战积分</div>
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

      <div class="damage-split-card">
        <div class="damage-split-head">
          <span>输出占比分析</span>
          <span class="mono">回声七号 ${formatNum(st.damageDealtPlayer)} (${playerPct}%) · 防御塔 ${formatNum(st.damageDealtTowers)} (${towerPct}%)</span>
        </div>
        <div class="damage-split-bar">
          <div class="damage-split-player" style="width: ${playerPct}%"></div>
          <div class="damage-split-tower" style="width: ${towerPct}%"></div>
        </div>
      </div>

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
        <button type="button" class="btn btn-ghost" data-action="restart-run" data-testid="btn-restart">
          重新部署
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
          立即重新部署
        </button>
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
