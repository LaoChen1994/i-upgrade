// PIDANZZ ARCADE // game.pidanzz.com
// Interactive Dual-Realm Canvas, Roster Switcher, Bilingual i18n, Web Audio Micro-SFX & Cinema Dialog

const i18n = {
  zh: {
    brandSub: '皮蛋工坊 · 独立游戏宇宙',
    navFlagships: '旗舰大作',
    navShowcase: '角色与实机',
    navCraft: '引擎工艺',
    navLive: '2 款大作在线 · 免下载即玩',
    heroKicker: 'GAME.PIDANZZ.COM // CLOUDFLARE EDGE INSTANT PLAY',
    heroTitle1: '点开即战场',
    heroTitle2: '双宇宙 Steam 级网页肉鸽',
    heroLead: '一面是墨竹清风、拳杖生花的国风武侠试炼；一面是戴森星环、铁甲轰鸣的 3D 废土守卫。零安装、零广告，打开浏览器即刻开战。',
    pandaBadge: '国风武侠 · 2D 动作肉鸽',
    pandaName: '竹林无双',
    pandaDesc: '执青竹杖、飞叶镖或铁竹盾迎战十波妖潮。自由构筑 24 件国风宝物与 5 门通用兵器，觉醒神兵决战腐竹巨灵。',
    pandaM1: '熊猫侠客',
    pandaM2: '宝物构筑',
    pandaM3: '波次 Boss 战',
    pandaM4: '回放基线全绿',
    pandaPlay: '立即出战',
    pandaPlayShort: '立即出战 · 竹林无双',
    beaconBadge: '3D 硬表面机甲 · 戴森塔防肉鸽',
    beaconName: '最后信标：地球余烬',
    beaconDesc: '白日探索废土星核密室、构筑戴森工业电网与八大炮塔；黑夜驾驶四大 PBR 机甲召唤天基恒星裂解炮，死守人类最后信标。',
    beaconM1: '硬表面机甲',
    beaconM2: '实体 3D 挂件',
    beaconM3: '工业炮塔',
    beaconM4: '无头 QA 全绿',
    beaconPlay: '部署至前哨',
    beaconPlayShort: '部署前哨 · 最后信标',
    btnGallery: '实机画廊',
    scrollCue: '向下探索角色图鉴与真机实拍',
    showcaseKicker: 'INTERACTIVE DOSSIER // 沉浸式战前档案',
    showcaseTitle: '切换两大宇宙 · 检视侠客、机甲与真机实拍',
    tabPanda: '竹林无双 · 灵竹谷',
    tabBeacon: '最后信标 · 曙光前哨',
    shanlanShort: '青竹杖',
    qingtuanShort: '飞叶镖',
    shimoShort: '铁竹盾',
    statSurvive: '生存',
    statDamage: '输出',
    statMobility: '机动',
    statArmor: '装甲',
    statFirepower: '火力',
    statGrid: '电网',
    evolveLabel: '觉醒神兵',
    kitLabel: '核心技能与超武',
    enterPanda: '进入竹林开战 →',
    enterBeacon: '部署曙光前哨 →',
    pShot0T: '灵竹谷出战名册',
    pShot0D: '三位熊猫侠客专属流派与立绘舞台',
    pShot1T: '境界突破 · 国风纹章',
    pShot1D: '升级三选一与动态属性预览',
    pShot2T: '竹林补给 · 自由构筑',
    pShot2D: '24 件宝物、5 门通用兵器、锁定与出售',
    pShot3T: '最终波 · 腐竹巨灵',
    pShot3D: '水墨卷轴登场、阶段变身与预警弹幕',
    bShot0T: '曙光前哨 · 实时 3D 穹顶',
    bShot0D: '方舟信标、戴森星环与风蚀层岩台地',
    bShot1T: '360° 全息机甲装备库',
    bShot1D: '20 件 +3 精炼实体挂件与 4 大套装共鸣',
    bShot2T: '天基恒星裂解炮',
    bShot2D: '44m 贯天光柱轰杀裂隙巨兽泰坦领主',
    bShot3T: '虚空君主 · 星蚀降临',
    bShot3D: '八大 Lv.3 精通炮塔与星穹试炼契约',
    craftKicker: 'ENGINE & POLISH // 硬核自研规格',
    craftTitle: '为浏览器打造的精品动作肉鸽基准',
    c1Title: '双引擎极限视听 · 零客户端下载',
    c1Desc: '依托 Cloudflare 全球边缘静态网络（HTTP/3），《竹林无双》搭载 Phaser 4.2 水墨竹林粒子与五声调 Web Audio，《最后信标》驱动 Three.js 512px 硬表面 PBR 与 ACES Filmic Bloom，打开网址数秒直达战场。',
    c2Title: '186 项全自动 QA 门禁',
    c2Desc: '78 项确定性数值回放指纹单测 + 108 项无头 Playwright 实机试玩回归，每次发版必过构建与逐帧视觉核验。',
    c3Title: 'PC 键鼠 × 手机横屏全适配',
    c3Desc: '桌面端支持 WASD/快捷键与高对比 HUD；移动端自动启用虚拟摇杆、闪避大键与横屏分栏商店，躺着也能刷爽。',
    cAudioTitle: '零依赖实时音效合成 & 本地战绩持久保存',
    cAudioDesc: '全部打击反馈、五声调国风旋律与重炮轰鸣均由 Web Audio API 代码实时合成，零额外音轨体积；每局最高波次、战地勋章与配装预设均安全保存在本地浏览器，无需登录即可随时开刷。',
    c4Title: '现在就选一个世界，开启你的第一局',
    c4Desc: '本地浏览器自动记录最高波次、击破数与战地勋章，无需注册账号，随时开一局 5–10 分钟的高燃肉鸽。',
    footerCopy: '皮蛋工坊 · game.pidanzz.com · 纯静态部署于 Cloudflare 边缘网络',
    prevShot: '上一张',
    nextShot: '下一张',
    playThis: '立即试玩这款 →',
  },
  en: {
    brandSub: 'PIDANZZ STUDIO · INDIE ARCADE',
    navFlagships: 'Flagships',
    navShowcase: 'Heroes & Media',
    navCraft: 'Engineering',
    navLive: '2 Live Games · Instant Browser Play',
    heroKicker: 'GAME.PIDANZZ.COM // CLOUDFLARE EDGE INSTANT PLAY',
    heroTitle1: 'CLICK. DEPLOY. DOMINATE.',
    heroTitle2: 'Two Steam-Grade Browser Roguelites',
    heroLead: 'From ink-washed bamboo martial arts to 3D hard-surface mecha tower defense under a Dyson Ark Ring. Zero downloads, zero ads — instant play in any modern browser.',
    pandaBadge: 'Wuxia Ink · 2D Action Roguelite',
    pandaName: 'Bamboo Guardians',
    pandaDesc: 'Master the Bamboo Staff, Leaf Darts, or Iron Bamboo Shield against 10 corrupted waves. Draft 24 relics, 5 weapons, and awaken legendary evolutions.',
    pandaM1: 'Panda Heroes',
    pandaM2: 'Relic Builds',
    pandaM3: 'Wave Boss Run',
    pandaM4: 'Replay Tests',
    pandaPlay: 'Play Now',
    pandaPlayShort: 'Play · Bamboo Guardians',
    beaconBadge: '3D Mecha · Dyson Tower Defense',
    beaconName: 'Last Beacon: Ashes of Terra',
    beaconDesc: 'Raid ancient vaults and wire Dyson power grids by day; pilot 4 PBR mechs and fire orbital star-lances by night to defend humanity’s final beacon.',
    beaconM1: 'PBR Mechs',
    beaconM2: '3D Gear Pieces',
    beaconM3: 'Defense Turrets',
    beaconM4: 'Headless QA',
    beaconPlay: 'Deploy Now',
    beaconPlayShort: 'Deploy · Last Beacon',
    btnGallery: 'Screenshots',
    scrollCue: 'Scroll to inspect rosters & live gameplay',
    showcaseKicker: 'INTERACTIVE DOSSIER // PRE-BATTLE BRIEFING',
    showcaseTitle: 'Switch Realms · Inspect Heroes, Mechs & Real Captures',
    tabPanda: 'Bamboo Guardians · Spirit Grove',
    tabBeacon: 'Last Beacon · Outpost Dawn',
    shanlanShort: 'Bamboo Staff',
    qingtuanShort: 'Leaf Darts',
    shimoShort: 'Iron Shield',
    statSurvive: 'HP',
    statDamage: 'ATK',
    statMobility: 'SPD',
    statArmor: 'ARM',
    statFirepower: 'DPS',
    statGrid: 'GRID',
    evolveLabel: 'Awakened Weapon',
    kitLabel: 'Tactical Kit & Superweapon',
    enterPanda: 'Enter Spirit Grove →',
    enterBeacon: 'Deploy Outpost Dawn →',
    pShot0T: 'Hero Roster Stage',
    pShot0D: 'Three distinct panda fighters with live stat previews',
    pShot1T: 'Level-Up Crest Tarot',
    pShot1D: 'Tactile 3-card drafts with live before/after stat diffs',
    pShot2T: 'Supply Shop & Build Craft',
    pShot2D: '24 relics, 5 weapons, slot locking & 60% resale',
    pShot3T: 'Wave 10 · Blighted Guardian',
    pShot3D: 'Ink-scroll boss arrival, phase shifts & hazard telegraphs',
    bShot0T: 'Outpost Dawn · Live 3D Diorama',
    bShot0D: 'Ark Beacon, orbital Dyson ring & stratified mesas',
    bShot1T: '360° Holographic Mech Armory',
    bShot1D: '20 +3 forged 3D attachments & 4 set synergies',
    bShot2T: 'Orbital Star-Lance Strike',
    bShot2D: '44m orbital beam obliterating the Rift Behemoth',
    bShot3T: 'Void Sovereign Boss Arrival',
    bShot3D: '8 Lv.3 turrets, Dyson grid & Stellar Trial mutators',
    craftKicker: 'ENGINE & POLISH // BUILT FOR BROWSERS',
    craftTitle: 'Crafted to Steam-Release Indie Standards',
    c1Title: 'Dual Custom Engines · Zero Installs',
    c1Desc: 'Served globally on Cloudflare HTTP/3 edge. Bamboo Guardians pairs Phaser 4.2 ink particles with pentatonic Web Audio; Last Beacon drives Three.js 512px PBR mechs with ACES Filmic Bloom.',
    c2Title: '186 Automated QA Gates',
    c2Desc: '78 deterministic simulation replay fingerprints + 108 headless Playwright 3D gameplay checks, verified before every ship.',
    c3Title: 'Desktop Keyboard & Mobile Touch',
    c3Desc: 'Full desktop shortcuts and crisp HUDs, plus automatic touch joysticks, dash pads, and tabbed landscape UI on mobile.',
    cAudioTitle: 'Zero-Asset Web Audio & Local Persistence',
    cAudioDesc: 'Every pentatonic chime, melee impact, and orbital blast is synthesized live via Web Audio API with zero audio bloat; high waves, medals, and loadout presets stay saved locally in your browser.',
    c4Title: 'Pick a Universe and Drop In Right Now',
    c4Desc: 'Local browser persistence tracks your best waves, clears, and medals — no account needed, pure 5–10 minute roguelite adrenaline.',
    footerCopy: 'PIDANZZ STUDIO · game.pidanzz.com · Deployed on Cloudflare Edge',
    prevShot: 'Prev',
    nextShot: 'Next',
    playThis: 'Launch This Game →',
  },
};

const pandaUnits = {
  shanlan: {
    img: '/portal/img/panda-shanlan.webp',
    zh: {
      name: '山岚 · 灵竹游侠',
      role: '近战 · 爆发',
      motto: '“一杖清风起，四扫破千军。”',
      desc: '手持青竹杖中距 90° 横扫，每第 4 次近战化作 180° 旋风并恢复生命。配合武道腰带满级可觉醒神兵「盘龙青竹」。',
      evolve: '盘龙青竹（Lv.5 + 武道腰带）',
    },
    en: {
      name: 'Shanlan · Grove Wanderer',
      role: 'Melee · Burst',
      motto: '"One staff sweep calms the grove; the fourth shatters hordes."',
      desc: 'Mid-range 90° Bamboo Staff sweeps; every 4th melee strike erupts into a 180° healing whirlwind. Evolves into Coiling Dragon Bamboo.',
      evolve: 'Coiling Dragon Bamboo (Lv.5 + Martial Belt)',
    },
    stats: [66, 84, 65],
  },
  qingtuan: {
    img: '/portal/img/panda-qingtuan.webp',
    zh: {
      name: '青团 · 疾风叶影',
      role: '远程 · 机动',
      motto: '“叶落无声，三镖定魂。”',
      desc: '高机动远程射手，高速飞叶镖连发走位风筝，每第 6 次射击分裂为 3 枚扇形飞叶。配合风羽满级觉醒「万叶归宗」。',
      evolve: '万叶归宗（Lv.5 + 风羽）',
    },
    en: {
      name: 'Qingtuan · Leaf Strider',
      role: 'Ranged · Agile',
      motto: '"Silent as drifting leaves, lethal in threes."',
      desc: 'High-speed kiting specialist firing rapid Leaf Darts; every 6th volley splits into 3 blades. Evolves into Myriad Leaf Return.',
      evolve: 'Myriad Leaf Return (Lv.5 + Wind Feather)',
    },
    stats: [38, 82, 94],
  },
  shimo: {
    img: '/portal/img/panda-shimo.webp',
    zh: {
      name: '石墨 · 铁壁守卫',
      role: '肉盾 · 反击',
      motto: '“山岳不动，破盾反震八方。”',
      desc: '重甲铁竹盾近战反击，每 8 秒自动生成护盾，破盾瞬间震退并重创周围妖群。配合镇岳石满级觉醒「不动如山」。',
      evolve: '不动如山（Lv.5 + 镇岳石）',
    },
    en: {
      name: 'Shimo · Iron Bastion',
      role: 'Tank · Retaliation',
      motto: '"Unmoved as stone; every shield break blasts enemies away."',
      desc: 'Heavy-armor Iron Bamboo Shield fighter regenerating shields every 8s with explosive knockback on break. Evolves into Immovable Bear Mountain.',
      evolve: 'Immovable Bear Mountain (Lv.5 + Mountain Stone)',
    },
    stats: [96, 58, 42],
  },
};

const beaconUnits = {
  solaris: {
    img: '/portal/img/beacon-shot-armory.webp',
    zh: {
      name: '曜阳零号 · 星穹指挥官',
      role: '星穹指挥 · 戴森电网',
      motto: '“戴森矩阵已联机，准许天基恒星裂解。”',
      desc: '驾驭戴森星穹光环与棱镜交叉光矛，强化全图炮塔电网超载与 Q/E 冷却，搭配四件套共鸣可自动呼唤天基光柱清场。',
      kit: 'Q 穿透大激光 · E 金色增幅塔 · R 天基恒星裁决',
    },
    en: {
      name: 'SOLARIS-0 · Dyson Commander',
      role: 'Orbital Grid · Commander',
      motto: '"Dyson array online. Orbital star-lance cleared to fire."',
      desc: 'Commands Dyson halos and prism lances, supercharging turret fire rates and cooldowns while calling down orbital beams.',
      kit: 'Q Piercing Laser · E Solar Amplifier · R Orbital Star-Lance',
    },
    stats: [76, 94, 98],
  },
  echo: {
    img: '/portal/img/beacon-hero.webp',
    zh: {
      name: '回声七号 · 工程先锋',
      role: '工兵建造 · 全能支援',
      motto: '“三秒铺防线，一炮平虫潮。”',
      desc: '拥有工兵省钱建造天赋与全塔超频维修能力，白天极速铺开戴森围防蓝图，夜晚配合天降轰炸精准收割精英怪。',
      kit: 'Q 天降轰炸 · E 全塔超频维修 · 建造能耗减免',
    },
    en: {
      name: 'ECHO-7 · Combat Engineer',
      role: 'Builder · Tactical Support',
      motto: '"Fortify in seconds. Repair under fire."',
      desc: 'Reduced turret construction costs paired with global turret overclock repair and orbital artillery strikes.',
      kit: 'Q Orbital Barrage · E Overclock Repair · Blueprint Discount',
    },
    stats: [72, 78, 92],
  },
  titan: {
    img: '/portal/img/beacon-shot-superlaser.webp',
    zh: {
      name: '泰坦十号 · 重装堡垒',
      role: '重甲护盾 · 阵地碾压',
      motto: '“穹顶开启，虫群止步于此。”',
      desc: '超高护甲与能量护盾配比，可在前线展开重装堡垒力场穹顶硬抗领主冲锋，搭配重甲守城四件套成为不可撼动的钢铁防线。',
      kit: 'Q 重锤震荡 · E 堡垒穹顶护盾 · 重甲守城共鸣',
    },
    en: {
      name: 'TITAN-X · Heavy Bastion',
      role: 'Heavy Armor · Fortress',
      motto: '"Dome online. Nothing crosses this line."',
      desc: 'Massive armor and shield reserves with a deployable Fortress Dome to absorb Boss slams while turrets shred the horde.',
      kit: 'Q Seismic Slam · E Fortress Dome · Siege Armor Set',
    },
    stats: [98, 76, 68],
  },
  valkyrie: {
    img: '/portal/img/beacon-shot-boss.webp',
    zh: {
      name: '女武神九号 · 幽灵猎手',
      role: '高爆机动 · 猎杀领主',
      motto: '“锁定虚空核，一击贯穿。”',
      desc: '极致机动与暴击倍率，擅长高速游走废土占领星核密室与能量中继塔，APEX 形态火力瞬间融化虚空君主护甲。',
      kit: 'Q 幻影齐射 · E 过载推进 · 虚空爆炸高爆套装',
    },
    en: {
      name: 'VALKYRIE-9 · Phantom Striker',
      role: 'High Mobility · Boss Hunter',
      motto: '"Void core locked. Engaging at maximum velocity."',
      desc: 'Blistering dash speed and critical burst built to raid ancient Star Vaults and melt Void Sovereign armor.',
      kit: 'Q Phantom Volley · E Overdrive Thrusters · Void Blast Set',
    },
    stats: [58, 96, 74],
  },
};

const galleryItems = [
  { id: 'panda-0', game: 'panda', href: '/panda/', img: '/portal/img/panda-shot-select.webp', tagZh: '竹林无双', tagEn: 'Bamboo Guardians', titleKey: 'pShot0T', descKey: 'pShot0D' },
  { id: 'panda-1', game: 'panda', href: '/panda/', img: '/portal/img/panda-shot-upgrade.webp', tagZh: '竹林无双', tagEn: 'Bamboo Guardians', titleKey: 'pShot1T', descKey: 'pShot1D' },
  { id: 'panda-2', game: 'panda', href: '/panda/', img: '/portal/img/panda-shot-shop.webp', tagZh: '竹林无双', tagEn: 'Bamboo Guardians', titleKey: 'pShot2T', descKey: 'pShot2D' },
  { id: 'panda-3', game: 'panda', href: '/panda/', img: '/portal/img/panda-shot-boss.webp', tagZh: '竹林无双', tagEn: 'Bamboo Guardians', titleKey: 'pShot3T', descKey: 'pShot3D' },
  { id: 'beacon-0', game: 'beacon', href: '/wasteland-survival/', img: '/portal/img/beacon-hero.webp', tagZh: '最后信标：地球余烬', tagEn: 'Last Beacon', titleKey: 'bShot0T', descKey: 'bShot0D' },
  { id: 'beacon-1', game: 'beacon', href: '/wasteland-survival/', img: '/portal/img/beacon-shot-armory.webp', tagZh: '最后信标：地球余烬', tagEn: 'Last Beacon', titleKey: 'bShot1T', descKey: 'bShot1D' },
  { id: 'beacon-2', game: 'beacon', href: '/wasteland-survival/', img: '/portal/img/beacon-shot-superlaser.webp', tagZh: '最后信标：地球余烬', tagEn: 'Last Beacon', titleKey: 'bShot2T', descKey: 'bShot2D' },
  { id: 'beacon-3', game: 'beacon', href: '/wasteland-survival/', img: '/portal/img/beacon-shot-boss.webp', tagZh: '最后信标：地球余烬', tagEn: 'Last Beacon', titleKey: 'bShot3T', descKey: 'bShot3D' },
];

let lang = localStorage.getItem('pidanzz-portal-lang') === 'en' ? 'en' : 'zh';
let activePanda = 'shanlan';
let activeBeacon = 'solaris';
let currentGalleryIdx = 0;

/* ==========================================================================
   WEB AUDIO MICRO-SFX (Zero external assets, user-toggleable)
   ========================================================================== */
let audioEnabled = false;
let audioCtx = null;

function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}

function playTone(freq, dur = 0.09, type = 'triangle', gainVal = 0.05) {
  if (!audioEnabled) return;
  ensureAudio();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + dur);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

const audioBtn = document.getElementById('audio-toggle');
audioBtn?.addEventListener('click', () => {
  audioEnabled = !audioEnabled;
  audioBtn.setAttribute('aria-pressed', String(audioEnabled));
  if (audioEnabled) {
    playTone(523.25, 0.12, 'sine', 0.06);
    setTimeout(() => playTone(659.25, 0.14, 'sine', 0.05), 80);
  }
});

/* ==========================================================================
   BILINGUAL i18n RENDERING
   ========================================================================== */
function renderRosterPanda() {
  const u = pandaUnits[activePanda];
  const copy = u[lang];
  document.getElementById('panda-roster-img').src = u.img;
  document.getElementById('panda-roster-name').textContent = copy.name;
  document.getElementById('panda-roster-role').textContent = copy.role;
  document.getElementById('panda-roster-motto').textContent = copy.motto;
  document.getElementById('panda-roster-desc').textContent = copy.desc;
  document.getElementById('panda-roster-evolve').textContent = copy.evolve;
  const rows = document.querySelectorAll('#panda-roster-stats .meter-row');
  u.stats.forEach((v, i) => {
    const b = rows[i]?.querySelector('b');
    const em = rows[i]?.querySelector('em');
    if (b) b.style.setProperty('--val', `${v}%`);
    if (em) em.textContent = String(v);
  });
}

function renderRosterBeacon() {
  const u = beaconUnits[activeBeacon];
  const copy = u[lang];
  document.getElementById('beacon-roster-img').src = u.img;
  document.getElementById('beacon-roster-name').textContent = copy.name;
  document.getElementById('beacon-roster-role').textContent = copy.role;
  document.getElementById('beacon-roster-motto').textContent = copy.motto;
  document.getElementById('beacon-roster-desc').textContent = copy.desc;
  document.getElementById('beacon-roster-kit').textContent = copy.kit;
  const rows = document.querySelectorAll('#beacon-roster-stats .meter-row');
  u.stats.forEach((v, i) => {
    const b = rows[i]?.querySelector('b');
    const em = rows[i]?.querySelector('em');
    if (b) b.style.setProperty('--val', `${v}%`);
    if (em) em.textContent = String(v);
  });
}

function applyLang(next) {
  lang = next;
  localStorage.setItem('pidanzz-portal-lang', lang);
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  const dict = i18n[lang];
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key && dict[key]) el.textContent = dict[key];
  });
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.getAttribute('data-lang') === lang));
  });
  renderRosterPanda();
  renderRosterBeacon();
  if (dialog?.open) renderLightbox();
}

document.querySelectorAll('[data-lang]').forEach((btn) => {
  btn.addEventListener('click', () => {
    playTone(587.33, 0.08, 'triangle', 0.045);
    applyLang(btn.getAttribute('data-lang'));
  });
});

/* ==========================================================================
   3D TILT + CURSOR SPOTLIGHT + REALM ATMOSPHERE SHIFT
   ========================================================================== */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const htmlEl = document.documentElement;

document.querySelectorAll('[data-realm-card]').forEach((card) => {
  const realm = card.getAttribute('data-realm-card');
  card.addEventListener('mouseenter', () => {
    htmlEl.dataset.realm = realm;
    playTone(realm === 'panda' ? 440 : 392, 0.07, 'sine', 0.03);
  });
  card.addEventListener('mouseleave', () => {
    htmlEl.dataset.realm = 'dual';
    card.style.transform = '';
  });
  if (!reducedMotion) {
    card.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      const rx = (0.5 - y) * 5.5;
      const ry = (x - 0.5) * 6.5;
      card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
    });
  }
});

/* ==========================================================================
   SHOWCASE REALM TABS & UNIT SELECTORS
   ========================================================================== */
document.querySelectorAll('[data-showcase-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.getAttribute('data-showcase-tab');
    playTone(target === 'panda' ? 523.25 : 466.16, 0.09, 'triangle', 0.045);
    htmlEl.dataset.realm = target;
    document.querySelectorAll('[data-showcase-tab]').forEach((t) => {
      t.setAttribute('aria-selected', String(t === tab));
    });
    document.getElementById('panel-panda').hidden = target !== 'panda';
    document.getElementById('panel-beacon').hidden = target !== 'beacon';
  });
});

document.querySelectorAll('[data-panda-unit]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activePanda = btn.getAttribute('data-panda-unit');
    document.querySelectorAll('[data-panda-unit]').forEach((b) => b.classList.toggle('active', b === btn));
    playTone(659.25, 0.08, 'sine', 0.04);
    renderRosterPanda();
  });
});

document.querySelectorAll('[data-beacon-unit]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeBeacon = btn.getAttribute('data-beacon-unit');
    document.querySelectorAll('[data-beacon-unit]').forEach((b) => b.classList.toggle('active', b === btn));
    playTone(349.23, 0.08, 'sawtooth', 0.028);
    renderRosterBeacon();
  });
});

/* ==========================================================================
   NATIVE TOP-LAYER CINEMA LIGHTBOX (Modern Web Guidance compliant + fallbacks)
   ========================================================================== */
const dialog = document.getElementById('gallery-dialog');
const lbImg = document.getElementById('lightbox-img');
const lbTag = document.getElementById('lightbox-tag');
const lbTitle = document.getElementById('lightbox-title');
const lbDesc = document.getElementById('lightbox-desc');
const lbCounter = document.getElementById('lightbox-counter');
const lbPlay = document.getElementById('lightbox-play');

let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) return false;
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

async function closeDialogSmoothly() {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const anims = dialog.getAnimations({ subtree: true });
    if (anims.length > 0) {
      await Promise.race([
        Promise.allSettled(anims.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 350)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

function renderLightbox() {
  const item = galleryItems[currentGalleryIdx];
  const dict = i18n[lang];
  lbImg.src = item.img;
  lbImg.alt = dict[item.titleKey];
  lbTag.textContent = lang === 'en' ? item.tagEn : item.tagZh;
  lbTitle.textContent = dict[item.titleKey];
  lbDesc.textContent = dict[item.descKey];
  lbCounter.textContent = `${currentGalleryIdx + 1} / ${galleryItems.length}`;
  lbPlay.href = item.href;
  lbPlay.className = item.game === 'panda' ? 'btn-inline btn-jade-outline' : 'btn-inline btn-solar-outline';
}

document.querySelectorAll('[data-open-gallery]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-open-gallery');
    const idx = galleryItems.findIndex((g) => g.id === id);
    currentGalleryIdx = idx >= 0 ? idx : 0;
    renderLightbox();
    playTone(783.99, 0.09, 'sine', 0.04);
    dialog.showModal();
  });
});

document.getElementById('lightbox-close')?.addEventListener('click', closeDialogSmoothly);
document.getElementById('lightbox-prev')?.addEventListener('click', () => {
  currentGalleryIdx = (currentGalleryIdx - 1 + galleryItems.length) % galleryItems.length;
  playTone(523.25, 0.06, 'sine', 0.03);
  renderLightbox();
});
document.getElementById('lightbox-next')?.addEventListener('click', () => {
  currentGalleryIdx = (currentGalleryIdx + 1) % galleryItems.length;
  playTone(587.33, 0.06, 'sine', 0.03);
  renderLightbox();
});

dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeDialogSmoothly();
});

// Fallback for browsers without <dialog closedby="any"> support (e.g., Safari)
if (!('closedBy' in HTMLDialogElement.prototype)) {
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) closeDialogSmoothly();
  });
}

window.addEventListener('keydown', (e) => {
  if (!dialog.open) return;
  if (e.key === 'ArrowLeft') document.getElementById('lightbox-prev')?.click();
  if (e.key === 'ArrowRight') document.getElementById('lightbox-next')?.click();
});

/* ==========================================================================
   LIVE DUAL-REALM PARTICLE CANVAS (Pauses automatically via content-visibility)
   ========================================================================== */
const stage = document.getElementById('realm-stage');
const canvas = document.getElementById('realm-canvas');
const ctx = canvas?.getContext('2d');

if (canvas && ctx && !reducedMotion) {
  let w = 0;
  let h = 0;
  let rafId = 0;
  let running = true;

  const particles = Array.from({ length: 54 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.00018,
    vy: -0.00012 - Math.random() * 0.00028,
    size: 2 + Math.random() * 4.2,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.025,
    kind: i % 2 === 0 ? 'leaf' : 'ember',
    alpha: 0.25 + Math.random() * 0.55,
  }));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  function drawFrame() {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);
    const realm = htmlEl.dataset.realm || 'dual';

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.angle += p.spin;
      if (p.y < -0.04) { p.y = 1.04; p.x = Math.random(); }
      if (p.x < -0.04) p.x = 1.04;
      if (p.x > 1.04) p.x = -0.04;

      const px = p.x * w;
      const py = p.y * h;
      const isLeft = p.x < 0.5;
      const useJade = realm === 'panda' || (realm === 'dual' && isLeft);

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.angle);
      if (useJade && p.kind === 'leaf') {
        ctx.fillStyle = `rgba(134, 239, 172, ${p.alpha * 0.65})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 2.1, p.size * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (useJade) {
        ctx.fillStyle = `rgba(253, 224, 141, ${p.alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ember') {
        ctx.fillStyle = `rgba(251, 146, 60, ${p.alpha * 0.78})`;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = `rgba(125, 211, 252, ${p.alpha * 0.6})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-p.size, 0);
        ctx.lineTo(p.size, 0);
        ctx.moveTo(0, -p.size);
        ctx.lineTo(0, p.size);
        ctx.stroke();
      }
      ctx.restore();
    }
    rafId = requestAnimationFrame(drawFrame);
  }

  function startCanvas() {
    if (running) return;
    running = true;
    rafId = requestAnimationFrame(drawFrame);
  }
  function stopCanvas() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  stage?.addEventListener('contentvisibilityautostatechange', (e) => {
    if (e.skipped) stopCanvas();
    else startCanvas();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopCanvas();
    else startCanvas();
  });

  rafId = requestAnimationFrame(drawFrame);
}

applyLang(lang);
