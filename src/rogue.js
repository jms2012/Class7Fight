// 肉鸽生存：WASD 操控 + 无限刷怪 + 升级三选一 + 商店
// 只接管玩家移动、刷怪、成长与商店；角色技能 / 弹幕 / 碰撞仍复用原引擎。

const ROGUE_MAP_SIZE = 800;
const ROGUE_PLAYER_SPEED_MUL = 1.5;   // 玩家移速倍率
const ROGUE_FIRST_BOSS_AT = 105;     // 第一只首领的存活秒数
const ROGUE_BOSS_INTERVAL = 150;     // 之后每 150 秒刷一只首领
const ROGUE_FIRST_ELITE_AT = 50;     // 第一只精英怪
const ROGUE_ELITE_INTERVAL = 70;     // 之后每 70 秒刷一只精英
const ROGUE_THREAT_STEP = 60;        // 每 60 秒提升一档威胁（仅提示）
const ROGUE_MAX_ENEMIES = 110;       // 同屏敌军上限（大地图放宽）
const ROGUE_ORB_MAGNET = 78;         // 经验球吸附半径
const ROGUE_ORB_CAP = 160;
const ROGUE_SKILL_UNLOCK_LEVEL = 10;  // 白蛋「粉笔风暴」的解锁等级

// 尼格军团专用怪物：兵种决定体型 / 速度 / 攻击方式，词缀在生成时叠加
const ROGUE_NIGE_VARIANTS = {
    grunt: {
        name: '尼格兵', hp: 1, speed: 0.5, radius: 18, damage: 24,
        attack: 'melee', attackInterval: 900, attackRange: 46, color: '#4b8ef7'
    },
    runner: {
        name: '尼格疾行兵', hp: 0.62, speed: 0.8, radius: 14, damage: 18,
        attack: 'melee', attackInterval: 700, attackRange: 38, color: '#3fd0c9'
    },
    thrower: {
        name: '尼格投手', hp: 0.78, speed: 0.45, radius: 17, damage: 22,
        attack: 'ranged', attackInterval: 1500, attackRange: 280, keepDist: 210, color: '#c8a4ff'
    },
    bomber: {
        name: '尼格自爆兵', hp: 0.5, speed: 0.85, radius: 16, damage: 50,
        attack: 'suicide', attackInterval: 900, attackRange: 36, color: '#ff9a3c'
    },
    shield: {
        name: '尼格盾卫', hp: 2.6, speed: 0.4, radius: 24, damage: 26,
        attack: 'melee', attackInterval: 1100, attackRange: 54, color: '#8296bb'
    },
    caller: {
        name: '尼格号召者', hp: 1.8, speed: 0.34, radius: 21, damage: 16,
        attack: 'summon', attackInterval: 6500, attackRange: 110, color: '#f7d560'
    }
};

// 程序化词缀：同兵种不同词缀就是新变种
const ROGUE_NIGE_AFFIXES = {
    none: { name: '', hp: 1, speed: 1, damage: 1 },
    rage: { name: '狂暴', hp: 1.05, speed: 1.22, damage: 1.25 },
    tough: { name: '坚韧', hp: 1.9, speed: 0.92, damage: 1 },
    swift: { name: '迅捷', hp: 0.9, speed: 1.42, damage: 0.95 },
    split: { name: '分裂', hp: 1.15, speed: 0.95, damage: 1 }
};

// 后期主刷兵种：越靠后越容易出现高威胁兵种
const ROGUE_NIGE_WAVE_TABLE = [
    { at: 0, weights: { grunt: 68, runner: 32 } },                                        // 前期：纯近战小怪
    { at: 55, weights: { grunt: 52, runner: 30, thrower: 10, bomber: 8 } },               // 平滑引入远程/自爆，权重低
    { at: 120, weights: { grunt: 36, runner: 24, thrower: 16, bomber: 14, shield: 8, caller: 2 } },
    { at: 200, weights: { grunt: 26, runner: 20, thrower: 16, bomber: 16, shield: 14, caller: 8 } }
];

let rogueUnitSerial = 0;
let rogueEffectSerial = 0;

let rogueState = null;
const rogueInput = { up: false, down: false, left: false, right: false, joyActive: false, joyX: 0, joyY: 0 };

// ===== 局外成长：学分与角色解锁（仅肉鸽页面生效，不影响其它模式与联机）=====
const ROGUE_META_KEY = 'c7fRogueMeta';
const ROGUE_UNLOCK_COST = 100;
const ROGUE_STARTER_ROLE_KEYS = ['BAIDAN', 'MAONAI'];

let rogueMeta = null;   // { credits: number, unlocked: string[] }

function rogueLoadMeta() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(ROGUE_META_KEY) || 'null');
    } catch (e) {
        saved = null;
    }
    const raw = saved && typeof saved === 'object' ? saved : {};
    rogueMeta = {
        credits: Math.max(0, Math.floor(Number(raw.credits) || 0)),
        unlocked: Array.isArray(raw.unlocked) ? raw.unlocked.slice() : []
    };
    ROGUE_STARTER_ROLE_KEYS.forEach(function (key) {
        if (rogueMeta.unlocked.indexOf(key) < 0) rogueMeta.unlocked.push(key);
    });
    return rogueMeta;
}

function rogueSaveMeta() {
    if (!rogueMeta) return;
    try {
        localStorage.setItem(ROGUE_META_KEY, JSON.stringify(rogueMeta));
    } catch (e) {
        // 隐私模式下写入失败不影响本局
    }
}

function rogueIsRoleUnlocked(roleKey) {
    if (!rogueMeta) rogueLoadMeta();
    return rogueMeta.unlocked.indexOf(roleKey) >= 0;
}

// 结算学分：存活时间 + 击杀 + 精英 / 首领，再乘难度档位倍率
function rogueCreditReward(s) {
    if (!s) return 0;
    const base = Math.floor(s.elapsed / 10) + Math.floor(s.kills / 5)
        + (s.eliteKills || 0) * 5 + (s.bossKills || 0) * 20;
    const mul = (rogueDiff() && rogueDiff().credit) || 1;
    return Math.max(0, Math.floor(base * mul));
}

function rogueDiffLabel() {
    return { easy: '简单', normal: '普通', hard: '困难', nightmare: '噩梦' }[rogueDifficulty] || '普通';
}

function rogueRenderMeta() {
    if (!rogueMeta) rogueLoadMeta();
    const creditsEl = document.getElementById('rogueCredits');
    if (creditsEl) creditsEl.textContent = rogueMeta.credits;
    const countEl = document.getElementById('rogueUnlockedCount');
    if (countEl) countEl.textContent = rogueMeta.unlocked.length;
}

function rogueUnlockRole(roleKey) {
    if (!roleKey) return;
    if (!rogueMeta) rogueLoadMeta();
    if (rogueIsRoleUnlocked(roleKey)) return;
    const name = (typeof ROLE_NAME_MAP === 'object' && ROLE_NAME_MAP[roleKey]) || roleKey;
    if (rogueMeta.credits < ROGUE_UNLOCK_COST) {
        alert('当前学分为 ' + rogueMeta.credits + '，解锁「' + name + '」需要 ' + ROGUE_UNLOCK_COST + ' 学分。\n完成肉鸽对局即可获得学分。');
        return;
    }
    if (!confirm('花费 ' + ROGUE_UNLOCK_COST + ' 学分解锁「' + name + '」？')) return;
    rogueMeta.credits -= ROGUE_UNLOCK_COST;
    rogueMeta.unlocked.push(roleKey);
    rogueSaveMeta();
    rogueRenderMeta();
    if (typeof renderRoster === 'function') renderRoster();
}

function rogueFormatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return m + ':' + s;
}

function rogueSetPhaseText(text) {
    const el = document.getElementById('roguePhase');
    if (el) el.textContent = text;
}

function rogueUpdateHud() {
    const s = rogueState;
    const timeEl = document.getElementById('rogueTime');
    const enemyEl = document.getElementById('rogueEnemy');
    const killsEl = document.getElementById('rogueKills');
    const levelEl = document.getElementById('rogueLevel');
    const expEl = document.getElementById('rogueExp');
    const goldEl = document.getElementById('rogueGold');
    const upgradeEl = document.getElementById('rogueUpgrades');
    const alive = characters.filter(function (c) { return c.team === 'blue' && c.hp > 0; }).length;
    if (timeEl) timeEl.textContent = rogueFormatTime(s ? s.elapsed : 0);
    if (enemyEl) enemyEl.textContent = alive + ' 名';
    if (killsEl) killsEl.textContent = s ? s.kills : 0;
    if (levelEl) levelEl.textContent = 'Lv.' + (s ? s.level : 1);
    if (expEl) expEl.textContent = s ? (s.exp + ' / ' + s.expNext) : '0 / 20';
    if (goldEl) goldEl.textContent = s ? s.gold : 0;
    if (upgradeEl) upgradeEl.textContent = s ? s.upgradeCount : 0;
    rogueUpdateSkillBar();
}

function rogueRenderUpgradeList() {
    const list = document.getElementById('rogueUpgradeList');
    if (!list) return;
    const s = rogueState;
    if (!s || !s.upgradeLog.length) {
        list.innerHTML = '<div class="rogue-empty">本轮尚未获得强化</div>';
        return;
    }
    const counts = {};
    s.upgradeLog.forEach(function (name) { counts[name] = (counts[name] || 0) + 1; });
    list.innerHTML = Object.keys(counts).map(function (name) {
        return '<div class="rogue-upgrade-item"><span>' + name + '</span><b>×' + counts[name] + '</b></div>';
    }).join('');
}

// 右侧成长面板：当前角色的专属强化次数与专属进化状态
function rogueRenderLoadout() {
    const el = document.getElementById('rogueLoadout');
    if (!el) return;
    const s = rogueState;
    if (!s) {
        el.innerHTML = '<div class="rogue-empty">开局后显示专属成长</div>';
        return;
    }
    const heroName = (typeof ROLE_NAME_MAP === 'object' && ROLE_NAME_MAP[s.heroKey]) || s.heroKey;
    const cards = ROGUE_HERO_CARDS[s.heroKey];
    const row = '<div class="rogue-loadout-row">'
        + '<span class="rogue-loadout-dot" style="background:#7fb0ff"></span>'
        + '<span class="rogue-loadout-name">' + heroName + ' · 专属强化</span>'
        + '<b>普攻 ' + s.heroAttackPicks + ' · 技能 ' + s.heroSkillPicks + '</b></div>';

    if (cards) {
        // 白蛋 / 猫奶：展示已获得的机制 / 形态 / 连击方向，以及主动技能状态
        const chips = cards.filter(function (card) {
            if (card.tag === '基础') return false;
            return (s.upgradeTally[card.id] || 0) > 0;
        }).map(function (card) {
            const n = s.upgradeTally[card.id] || 0;
            return '<span class="rogue-school-chip active">' + card.name + (n > 1 ? ' ×' + n : '') + '</span>';
        }).join('');
        const evoChips = rogueHeroEvolutions(s.heroKey).map(function (evo) {
            const need = evo.need || 3;
            const taken = s.heroEvolutions.indexOf(evo.id) >= 0;
            if (taken) return '<span class="rogue-school-chip active">' + evo.name + '</span>';
            if (s.heroPicks >= need) return '<span class="rogue-school-chip active">' + evo.name + ' · 可选</span>';
            return '<span class="rogue-school-chip">' + evo.name + '（还需 ' + (need - s.heroPicks) + ' 次）</span>';
        }).join('');
        el.innerHTML = '<div class="rogue-loadout-list">' + row
            + '<div class="rogue-loadout-sub">' + rogueSkillStateText(s) + '</div></div>'
            + '<div class="rogue-school-row">' + (chips || '<span class="rogue-school-chip">尚未获得机制 / 形态强化</span>') + '</div>'
            + (evoChips ? '<div class="rogue-school-row">' + evoChips + '</div>' : '');
        return;
    }

    const evolutions = rogueHeroEvolutions(s.heroKey);
    const chips = evolutions.map(function (evo) {
        const need = evo.need || 3;
        const taken = s.heroEvolutions.indexOf(evo.id) >= 0;
        if (taken) return '<span class="rogue-school-chip active">' + evo.name + '</span>';
        if (s.heroPicks >= need) return '<span class="rogue-school-chip active">' + evo.name + ' · 可选</span>';
        return '<span class="rogue-school-chip">' + evo.name + '（还需 ' + (need - s.heroPicks) + ' 次）</span>';
    }).join('');
    el.innerHTML = '<div class="rogue-loadout-list">' + row + '</div>'
        + '<div class="rogue-school-row">' + (chips || '<span class="rogue-school-chip">该角色暂无专属进化</span>') + '</div>';
}

// 技能冷却单独刷新，避免每次 HUD 刷新都重建面板
function rogueUpdateSkillBar() {
    const topEl = document.getElementById('rogueSkillTop');
    const el = document.getElementById('rogueSkillBar');
    const s = rogueState;
    const mods = s ? (s.baidan || s.maonai || s.maba) : null;
    if (!mods || !mods.skill) {
        if (topEl) topEl.textContent = '—';
        const hud0 = document.getElementById('hudSkill');
        if (hud0) { hud0.textContent = '—'; hud0.classList.add('locked'); }
        if (el) { el.textContent = ''; el.style.display = 'none'; }
        return;
    }
    const locked = !rogueSkillUnlocked(s);
    const ready = !locked && mods.skill.cdLeft <= 0;
    const text = locked ? ('Lv.' + mods.skill.unlockLevel + ' 解锁')
        : (ready ? '就绪' : mods.skill.cdLeft.toFixed(1) + 's');
    if (topEl) topEl.textContent = text;
    if (!el) return;
    el.style.display = '';
    el.textContent = mods.skill.name + '　' + text;
    el.classList.toggle('ready', ready);
    const hudSkill = document.getElementById('hudSkill');
    if (hudSkill) {
        hudSkill.textContent = mods.skill.name + ' · ' + text;
        hudSkill.classList.toggle('locked', locked);
    }
}

// 切换模式 / 重开时清空本轮肉鸽状态
function rogueReset() {
    rogueState = null;
    rogueInput.up = false;
    rogueInput.down = false;
    rogueInput.left = false;
    rogueInput.right = false;
    rogueInput.joyActive = false;
    rogueInput.joyX = 0;
    rogueInput.joyY = 0;
    const joyKnob = document.getElementById('rogueJoystickKnob');
    if (joyKnob) joyKnob.style.transform = 'translate(0, 0)';
    const overlay = document.getElementById('rogueRewardOverlay');
    if (overlay) overlay.style.display = 'none';
    const shop = document.getElementById('rogueShopOverlay');
    if (shop) shop.style.display = 'none';
    const banner = document.getElementById('rogueWaveBanner');
    if (banner) {
        banner.classList.remove('show');
        banner.textContent = '';
    }
    rogueRenderUpgradeList();
    rogueRenderLoadout();
    rogueUpdateHud();
    const statsEl = document.getElementById('rogueHeroStats');
    if (statsEl) statsEl.style.display = 'none';
}

// ===== 难度选择 =====
// hp/dmg/spawn/growth 为四档倍率；growth 同时放大「随时间的成长速度」，越高后期越陡
const ROGUE_DIFFICULTY = {
    easy:      { hp: 0.80, dmg: 0.80, spawn: 1.15, growth: 0.80, credit: 0.75 },
    normal:    { hp: 1.00, dmg: 1.00, spawn: 1.00, growth: 1.00, credit: 1.00 },
    hard:      { hp: 1.25, dmg: 1.20, spawn: 0.86, growth: 1.35, credit: 1.35 },
    nightmare: { hp: 1.60, dmg: 1.45, spawn: 0.72, growth: 1.75, credit: 1.80 }
};
let rogueDifficulty = (function () {
    try { return localStorage.getItem('rogueDifficulty') || 'normal'; }
    catch (err) { return 'normal'; }
})();
if (!ROGUE_DIFFICULTY[rogueDifficulty]) rogueDifficulty = 'normal';

function rogueDiff() {
    return ROGUE_DIFFICULTY[rogueDifficulty] || ROGUE_DIFFICULTY.normal;
}

function rlSetDifficulty(id) {
    if (!ROGUE_DIFFICULTY[id]) return;
    rogueDifficulty = id;
    try { localStorage.setItem('rogueDifficulty', id); } catch (err) { /* 忽略 */ }
    rlRenderDifficulty();
}

function rlRenderDifficulty() {
    const btns = document.querySelectorAll('.rl-diff-btn');
    for (let i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-diff') === rogueDifficulty);
    }
}

// ===== 难度曲线（按存活秒数计算） =====
// 玩家受到的敌方伤害倍率：30% 起步，随时间缓慢上升，封顶 80%
// 敌方伤害倍率：前期不再过软，中后期平滑上升，封顶 0.85
function rogueEnemyDamageMul(elapsed) {
    // 基础曲线 ×1.15；再乘难度档位伤害倍率
    const d = rogueDiff();
    return Math.min(0.98, (0.34 + (elapsed / 1200) * 0.5) * 1.15) * d.dmg;
}

// 出兵间隔：开局 1.0 秒，约 3.5 分钟后压到 0.5 秒（平滑收紧，无断层）
function rogueSpawnInterval(elapsed) {
    // 出兵节奏略收紧（间隔 ×0.9），再乘难度档位的出兵倍率
    const d = rogueDiff();
    return Math.max(0.35, (1.0 - elapsed * 0.0025) * 0.9 * d.spawn);
}

// 每批出兵数量：随时间从 1 只增长到 4 只
function rogueSpawnBatch(elapsed) {
    // 每批数量成长加快：每 60 秒 +1，上限 5 只
    return 1 + Math.min(4, Math.floor(elapsed / 60));
}

function rogueWaveWeights(elapsed) {
    let picked = ROGUE_NIGE_WAVE_TABLE[0];
    for (let i = 0; i < ROGUE_NIGE_WAVE_TABLE.length; i++) {
        if (elapsed >= ROGUE_NIGE_WAVE_TABLE[i].at) picked = ROGUE_NIGE_WAVE_TABLE[i];
    }
    return picked.weights;
}

function roguePickVariant(elapsed) {
    const weights = rogueWaveWeights(elapsed);
    let total = 0;
    Object.keys(weights).forEach(function (key) { total += weights[key]; });
    let roll = rng() * total;
    const keys = Object.keys(weights);
    for (let i = 0; i < keys.length; i++) {
        roll -= weights[keys[i]];
        if (roll <= 0) return keys[i];
    }
    return keys[0];
}

// 词缀随时间逐步出现，后期几乎都是变种
function roguePickAffix(elapsed, force) {
    if (force) return force;
    const chance = Math.min(0.6, Math.max(0, (elapsed - 30) / 400));
    if (rng() >= chance) return 'none';
    const pool = ['rage', 'tough', 'swift', 'split'];
    return pool[Math.floor(rng() * pool.length)];
}

// 刷怪点：以玩家为中心的环形带，避免大地图边缘磨蹭
function rogueRandomSpawnPoint() {
    const hero = rogueState ? rogueState.hero : null;
    const minX = PADDING + 26;
    const maxX = WIDTH - PADDING - 26;
    const minY = PADDING + 26;
    const maxY = HEIGHT - PADDING - 26;
    const centerX = hero ? hero.x : WIDTH / 2;
    const centerY = hero ? hero.y : HEIGHT / 2;
    // 大地图：在玩家视野外的环形带生成，避免“屏幕内凭空冒出”
    for (let i = 0; i < 40; i++) {
        const angle = rng() * Math.PI * 2;
        const dist = 560 + rng() * 160;
        const x = Math.max(minX, Math.min(maxX, centerX + Math.cos(angle) * dist));
        const y = Math.max(minY, Math.min(maxY, centerY + Math.sin(angle) * dist));
        if (Math.hypot(x - centerX, y - centerY) < 420) continue;
        return { x: x, y: y };
    }
    return { x: minX, y: minY };
}

// ===== 尼格怪物：专用轻量单位 =====
class RogueNigeUnit {
    constructor(x, y, variantId, opts) {
        opts = opts || {};
        const variant = ROGUE_NIGE_VARIANTS[variantId] || ROGUE_NIGE_VARIANTS.grunt;
        const affix = ROGUE_NIGE_AFFIXES[opts.affixId] || ROGUE_NIGE_AFFIXES.none;
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.team = 'blue';
        // 通用绘制分支按 color 画方块，这里置空由自身 draw() 统一绘制圆形本体
        this.color = 'rgba(0,0,0,0)';
        this.tint = opts.color || variant.color;
        this.id = 900000 + (rogueUnitSerial++);
        this.variantId = variantId;
        this.affixId = opts.affixId || 'none';
        this.affixName = affix.name || '';
        this.isElite = !!opts.elite;
        this.isRogueBoss = !!opts.boss;
        this.noReward = false;
        this.radius = variant.radius * (opts.radiusScale || 1);
        this.speed = BASE_SPEED * variant.speed * affix.speed;
        this.currentSpeed = this.speed;
        this.attackKind = variant.attack;
        this.attackInterval = variant.attackInterval;
        this.attackRange = variant.attackRange;
        this.keepDist = variant.keepDist || 0;
        this.damage = opts.damage || variant.damage;
        this.maxHp = opts.hp || 100;
        this.hp = this.maxHp;
        this.hitFlash = 0;
        // 近战挥砍特效：与尼格军团同款（橙色扇形弧 + 扫动射线）
        this.slashFx = 0;
        this.slashAngle = 0;
        this.slashRange = 0;
        this.lastAttackTime = battleNow() - rng() * 500;
        this.slowUntil = 0;
        this.slowMul = 1;
        this.burnDps = 0;
        this.burnUntil = 0;
        this._burnTick = 0;
        this._sepSeed = Math.floor(rng() * 997);
        this.name = (this.affixName ? this.affixName + '·' : '') + variant.name;
        if (this.isElite) this.name = '精英·' + this.name;
        if (this.isRogueBoss) this.name = '首领·尼格军团';
    }

    isSlowed() {
        return this.slowUntil > battleNow();
    }

    findTarget(allChars) {
        let best = null;
        let bestDist = Infinity;
        for (let i = 0; i < allChars.length; i++) {
            const c = allChars[i];
            if (!c || c === this || c.team === this.team || c.hp <= 0) continue;
            if (typeof isHiddenTarget === 'function' && isHiddenTarget(c)) continue;
            const dist = Math.hypot(c.x - this.x, c.y - this.y);
            if (dist < bestDist) {
                bestDist = dist;
                best = c;
            }
        }
        return best ? { unit: best, dist: bestDist } : null;
    }

    update(allChars, projList, floatTexts) {
        if (this.hp <= 0) return;
        if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - gameSpeed * deltaTime);
        if (this.slashFx > 0) this.slashFx = Math.max(0, this.slashFx - gameSpeed * deltaTime);
        this.tickBurn(floatTexts);
        if (this.hp <= 0) return;
        const found = this.findTarget(allChars);
        if (!found) return;
        this.attack(found.unit, found.dist, projList, floatTexts);
        this.moveToward(found.unit, found.dist);
    }

    tickBurn(floatTexts) {
        if (!this.burnDps || this.burnUntil <= battleNow()) return;
        this._burnTick -= gameSpeed * deltaTime;
        if (this._burnTick > 0) return;
        this._burnTick = 0.5;
        const dmg = this.burnDps * 0.5;
        const result = this.takeDamage(dmg, null, floatTexts);
        if (typeof showDamageText === 'function') showDamageText(this, result.damage, null);
    }

    moveToward(target, dist) {
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const len = dist || 1;
        let dirX = dx / len;
        let dirY = dy / len;
        // 远程兵种保持距离：太近就后退
        if (this.keepDist && dist < this.keepDist * 0.8) {
            dirX = -dirX;
            dirY = -dirY;
        }
        const base = this.speed * (this.isSlowed() ? this.slowMul : 1);
        const step = base * gameSpeed * deltaTime * 60;
        this.x += dirX * step;
        this.y += dirY * step;
        this.vx = dirX * base;
        this.vy = dirY * base;
        // 轻量分离：随机采样附近单位，避免整屏叠成一个点
        for (let i = 0; i < 4; i++) {
            const other = characters[(this._sepSeed + i * 137) % Math.max(1, characters.length)];
            if (!other || other === this || other.team !== this.team || other.hp <= 0) continue;
            const ox = this.x - other.x;
            const oy = this.y - other.y;
            const od = Math.hypot(ox, oy);
            const minDist = this.radius + other.radius;
            if (od > 0.001 && od < minDist) {
                const push = (minDist - od) * 0.35;
                this.x += (ox / od) * push;
                this.y += (oy / od) * push;
            }
        }
        clampToBounds(this);
    }

    attack(target, dist, projList, floatTexts) {
        const now = battleNow();
        if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
        if (this.attackKind === 'suicide') {
            if (dist > this.attackRange + target.radius) return;
            this.lastAttackTime = now;
            this.explode(floatTexts);
            return;
        }
        if (this.attackKind === 'summon') {
            if (dist > this.attackRange) return;
            this.lastAttackTime = now;
            rogueSummonAdds(this, 2);
            return;
        }
        if (this.attackKind === 'ranged') {
            if (dist > this.attackRange) return;
            this.lastAttackTime = now;
            this.fireBullet(target, projList);
            return;
        }
        // 近战
        if (dist > this.attackRange + target.radius) return;
        this.lastAttackTime = now;
        this.meleeHit(target, floatTexts);
    }

    meleeHit(target, floatTexts) {
        if (!target || target.hp <= 0) return;
        const result = target.takeDamage(this.damage, this, floatTexts);
        const dealt = result && typeof result.damage === 'number' ? result.damage : this.damage;
        if (typeof showDamageText === 'function') showDamageText(target, dealt, this);
        // 尼格军团同款挥砍特效：朝目标方向的橙色扇形弧 + 扫动射线
        this.slashAngle = Math.atan2(target.y - this.y, target.x - this.x);
        this.slashRange = this.attackRange;
        this.slashFx = 0.25;
    }

    fireBullet(target, projList) {
        const angle = Math.atan2(target.y - this.y, target.x - this.x);
        const speed = 5.2;
        projList.push({
            type: 'bullet',
            x: this.x,
            y: this.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            radius: 6,
            damage: this.damage,
            owner: this,
            color: this.tint,
            life: 4,
            active: true,
            canBounce: false,
            bounces: 0,
            maxTrail: 6,
            trail: [],
            maxPenetrate: 1
        });
    }

    explode(floatTexts) {
        const radius = 72;
        rogueDamageArea(this.x, this.y, radius, this.damage, { color: '#ff9a3c', source: this });
        rogueAddEffect({
            kind: 'blast',
            x: this.x,
            y: this.y,
            radius: radius,
            color: '#ff9a3c',
            life: 0.35,
            maxLife: 0.35
        });
        this.hp = 0;
        this.noReward = true;
    }

    takeDamage(damage, attacker, floatTexts) {
        if (this.hp <= 0) return { killed: false, damage: 0 };
        const dealt = Math.max(0, damage);
        this.hp -= dealt;
        this.hitFlash = 0.1;
        if (this.hp <= 0) {
            this.hp = 0;
            return { killed: true, damage: dealt };
        }
        return { killed: false, damage: dealt };
    }

    draw(ctx) {
        if (this.hp <= 0) return;
        const r = this.radius;
        ctx.save();
        ctx.translate(this.x, this.y);
        // 沿用普通角色的画法：方块本体 + 队伍色，受击闪白
        ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : this.tint;
        ctx.fillRect(-r, -r, r * 2, r * 2);
        // 兵种特征：盾卫外框 / 投手与号召者内框 / 自爆兵核心
        if (this.variantId === 'shield') {
            ctx.strokeStyle = 'rgba(220, 232, 255, 0.85)';
            ctx.lineWidth = 3;
            ctx.strokeRect(-r + 3, -r + 3, (r - 3) * 2, (r - 3) * 2);
        } else if (this.variantId === 'thrower' || this.variantId === 'caller') {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
            ctx.lineWidth = 2;
            ctx.strokeRect(-r * 0.5, -r * 0.5, r, r);
        } else if (this.variantId === 'bomber') {
            ctx.fillStyle = 'rgba(255, 240, 200, 0.85)';
            ctx.fillRect(-r * 0.35, -r * 0.35, r * 0.7, r * 0.7);
        }
        // 减速 / 燃烧状态环
        if (this.isSlowed()) {
            ctx.strokeStyle = 'rgba(120, 220, 255, 0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
            ctx.stroke();
        }
        if (this.burnUntil > battleNow()) {
            ctx.strokeStyle = 'rgba(255, 140, 70, 0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
            ctx.stroke();
        }
        if (this.isElite || this.isRogueBoss) {
            ctx.strokeStyle = this.isRogueBoss ? 'rgba(255, 96, 96, 0.95)' : 'rgba(255, 214, 92, 0.95)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
            ctx.stroke();
        }
        // 近战挥砍：橙色扇形弧 + 从中心扫向当前角度的射线（尼格军团同款）
        if (this.slashFx > 0) {
            const progress = 1 - this.slashFx / 0.25;
            const current = this.slashAngle - 0.6 + progress * 1.2;
            const fxRange = this.slashRange || this.attackRange || 45;
            ctx.strokeStyle = 'rgba(230,126,34,' + (1 - progress).toFixed(3) + ')';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(0, 0, fxRange * 0.9, this.slashAngle - 0.6, this.slashAngle + 0.6);
            ctx.stroke();
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(current) * fxRange, Math.sin(current) * fxRange);
            ctx.stroke();
        }
        // 血量数字：与普通角色一致，只显示数值、不画名字
        ctx.fillStyle = ARENA_TEXT;
        ctx.font = 'bold 10px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(Math.round(this.hp) + '/' + this.maxHp, 0,
            -r - (this.isElite || this.isRogueBoss ? 14 : 6));
        ctx.restore();
    }
}

function rogueCreateNigeUnit(s, variantId, opts) {
    opts = opts || {};
    const variant = ROGUE_NIGE_VARIANTS[variantId] || ROGUE_NIGE_VARIANTS.grunt;
    const affix = ROGUE_NIGE_AFFIXES[opts.affixId] || ROGUE_NIGE_AFFIXES.none;
    const elite = !!opts.elite;
    const boss = !!opts.boss;
    const g = rogueDiff();
    // 后期成长加快：基础项线性 + 分钟数的高次项，growth 越大越陡
    const stepMul = (1 + Math.floor(s.elapsed / 60) * 0.10) * g.growth;
    const hpBase = 36 + s.elapsed * 0.55 + Math.pow(Math.max(0, s.elapsed) / 60, 1.6) * 6 * g.growth;
    const hpMul = boss ? 6.0 : (elite ? 2.4 : 1);
    const hp = Math.round(hpBase * variant.hp * affix.hp * hpMul * 1.15 * g.hp);
    const damage = Math.round(variant.damage * affix.damage * stepMul *
        (boss ? 1.5 : (elite ? 1.3 : 1)));
    const pos = opts.pos || rogueRandomSpawnPoint();
    const unit = new RogueNigeUnit(pos.x, pos.y, variantId, {
        hp: hp,
        damage: damage,
        affixId: opts.affixId || 'none',
        elite: !!opts.elite,
        boss: !!opts.boss,
        radiusScale: opts.boss ? 1.7 : (opts.elite ? 1.35 : 1)
    });
    if (opts.boss) unit.name = '首领·尼格军团';
    characters.push(unit);
    return unit;
}

function rogueSpawnEnemy(s, kind) {
    if (!s) return null;
    let alive = 0;
    for (let i = 0; i < characters.length; i++) {
        const c = characters[i];
        if (c && c.team === 'blue' && c.hp > 0) alive++;
    }
    if (alive >= ROGUE_MAX_ENEMIES) return null;
    if (kind === 'boss') {
        // 首领：高血量重装，不叠加坚韧词缀，避免血量暴涨导致几乎打不动
        return rogueCreateNigeUnit(s, 'shield', { boss: true, affixId: 'none', color: '#ff5a5a' });
    }
    if (kind === 'elite') {
        // 精英：避开坚韧词缀，防止血量断层；走随机增伤/迅捷/分裂
        return rogueCreateNigeUnit(s, rng() < 0.5 ? 'grunt' : 'shield', {
            elite: true,
            affixId: rng() < 0.5 ? 'rage' : (rng() < 0.6 ? 'swift' : 'split')
        });
    }
    return rogueCreateNigeUnit(s, roguePickVariant(s.elapsed), {
        affixId: roguePickAffix(s.elapsed)
    });
}

// 号召者召唤：围绕自身生成小兵，受同屏上限约束
function rogueSummonAdds(source, count) {
    const s = rogueState;
    if (!s || !source) return;
    for (let i = 0; i < count; i++) {
        const angle = rng() * Math.PI * 2;
        const x = Math.max(PADDING + 30, Math.min(WIDTH - PADDING - 30, source.x + Math.cos(angle) * 46));
        const y = Math.max(PADDING + 30, Math.min(HEIGHT - PADDING - 30, source.y + Math.sin(angle) * 46));
        rogueCreateNigeUnit(s, 'runner', { pos: { x: x, y: y }, affixId: 'none', color: '#3fd0c9' });
        rogueAddEffect({ kind: 'summon', x: x, y: y, radius: 22, color: '#f7d560', life: 0.45, maxLife: 0.45 });
    }
}

// ===== 战斗特效与范围伤害 =====
function rogueAddEffect(effect) {
    const s = rogueState;
    if (!s || !effect) return;
    effect.id = ++rogueEffectSerial;
    s.effects.push(effect);
    if (s.effects.length > 160) s.effects.splice(0, s.effects.length - 160);
}

// 对敌军造成范围伤害，返回击杀数
function rogueDamageArea(x, y, radius, damage, opts) {
    opts = opts || {};
    let kills = 0;
    for (let i = 0; i < characters.length; i++) {
        const c = characters[i];
        if (!c || c.team !== 'blue' || c.hp <= 0) continue;
        const dist = Math.hypot(c.x - x, c.y - y);
        if (dist > radius + c.radius) continue;
        const result = c.takeDamage(damage, opts.source || null, floatingTexts);
        const dealt = result && typeof result.damage === 'number' ? result.damage : damage;
        if (typeof showDamageText === 'function') showDamageText(c, dealt, opts.source || null);
        if (result && result.killed) kills++;
        if (opts.slowPct) {
            c.slowMul = Math.min(c.slowMul || 1, 1 - opts.slowPct);
            c.slowUntil = battleNow() + (opts.slowDuration || 1800);
        }
        if (opts.burnDps) {
            c.burnDps = Math.max(c.burnDps || 0, opts.burnDps);
            c.burnUntil = battleNow() + (opts.burnDuration || 2500);
        }
    }
    return kills;
}

// ===== 经验球：击杀掉落，靠近吸附 =====
function rogueSpawnOrb(x, y, value) {
    const s = rogueState;
    if (!s || !(value > 0)) return;
    if (s.orbs.length >= ROGUE_ORB_CAP) s.orbs.shift();
    const angle = rng() * Math.PI * 2;
    const spread = 12 + rng() * 18;
    s.orbs.push({
        x: Math.max(PADDING + 12, Math.min(WIDTH - PADDING - 12, x + Math.cos(angle) * spread)),
        y: Math.max(PADDING + 12, Math.min(HEIGHT - PADDING - 12, y + Math.sin(angle) * spread)),
        vx: Math.cos(angle) * 0.6,
        vy: Math.sin(angle) * 0.6,
        value: value,
        radius: value >= 40 ? 9 : (value >= 18 ? 7 : 5),
        phase: rng() * Math.PI * 2
    });
}

function rogueUpdateOrbs(s, hero) {
    if (!hero || hero.hp <= 0) return;
    const magnet = ROGUE_ORB_MAGNET + (s.magnetBonus || 0);
    for (let i = s.orbs.length - 1; i >= 0; i--) {
        const orb = s.orbs[i];
        orb.phase += deltaTime * 4;
        const dx = hero.x - orb.x;
        const dy = hero.y - orb.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < hero.radius + orb.radius + 4) {
            s.orbs.splice(i, 1);
            rogueGainExp(Math.round(orb.value * (1 + s.expBonus)));
            continue;
        }
        if (dist < magnet) {
            // 吸附：越近越快
            const pull = 260 + (magnet - dist) * 7;
            orb.x += (dx / dist) * pull * deltaTime * gameSpeed * 1.6;
            orb.y += (dy / dist) * pull * deltaTime * gameSpeed * 1.6;
        } else {
            orb.x += orb.vx * gameSpeed * deltaTime * 60;
            orb.y += orb.vy * gameSpeed * deltaTime * 60;
            orb.vx *= 0.94;
            orb.vy *= 0.94;
            orb.x = Math.max(PADDING + 10, Math.min(WIDTH - PADDING - 10, orb.x));
            orb.y = Math.max(PADDING + 10, Math.min(HEIGHT - PADDING - 10, orb.y));
        }
    }
}

function rogueUpdateEffects(s) {
    for (let i = s.effects.length - 1; i >= 0; i--) {
        const effect = s.effects[i];
        effect.life -= gameSpeed * deltaTime;
        if (effect.life <= 0) s.effects.splice(i, 1);
    }
}

// ===== 玩家操控与成长 =====
function rogueMovePlayer(hero) {
    let dx = (rogueInput.right ? 1 : 0) - (rogueInput.left ? 1 : 0);
    let dy = (rogueInput.down ? 1 : 0) - (rogueInput.up ? 1 : 0);
    // 摇杆优先：带模拟量，支持斜向与推杆幅度
    if (rogueInput.joyActive) {
        dx = rogueInput.joyX;
        dy = rogueInput.joyY;
    }
    if (dx === 0 && dy === 0) {
        hero.vx = 0;
        hero.vy = 0;
        return;
    }
    const mag = Math.hypot(dx, dy);
    const speed = (hero.currentSpeed || hero.speed || BASE_SPEED) * ROGUE_PLAYER_SPEED_MUL;
    hero.vx = (dx / mag) * speed;
    hero.vy = (dy / mag) * speed;
    hero.x += hero.vx * gameSpeed * deltaTime * 60;
    hero.y += hero.vy * gameSpeed * deltaTime * 60;
    clampToBounds(hero);
}

function rogueInstallHero(hero) {
    hero.isPlayerControlled = true;
    hero.move = function () { rogueMovePlayer(hero); };

    const baseTakeDamage = hero.takeDamage;
    if (typeof baseTakeDamage === 'function') {
        hero.takeDamage = function (damage, attacker, floatTexts) {
            if (rogueState && typeof damage === 'number' && damage > 0) {
                const mul = rogueState.incomingMul * (rogueState.enemyDamageMul || 1);
                if (mul !== 1) damage = damage * mul;
            }
            const result = baseTakeDamage.call(this, damage, attacker, floatTexts);
            // 荆棘反伤
            if (rogueState && rogueState.thornsLevel > 0 && attacker && attacker.hp > 0
                && attacker.team === 'blue' && typeof damage === 'number' && damage > 0) {
                const back = 18 * rogueState.thornsLevel;
                const res = attacker.takeDamage(back, null, floatTexts);
                showDamageText(attacker, res && typeof res.damage === 'number' ? res.damage : back, null);
            }
            return result;
        };
    }

    // 白蛋专属：丢弃引擎原弹，按专属参数重建粉笔，并挂上肉鸽命中钩子
    if (rogueState.heroKey === 'BAIDAN' && typeof hero.attack === 'function') {
        const baseAttack = hero.attack;
        hero.attack = function (projList) {
            const before = projList.length;
            baseAttack.call(this, projList);
            if (projList.length <= before) return;
            const mods = rogueBaidanMods();
            if (!mods) return;
            const src = projList[before];
            const angle = Math.atan2(src.vy, src.vx);
            projList.length = before;
            rogueFireBaidanVolley(this, angle, projList, mods);
        };
        hero.rogueComboHit = function () { rogueBaidanComboHit(this); };
        hero.rogueComboBreak = function () { rogueBaidanComboBreak(this); };
    }

    // 猫奶专属：爪痕按专属参数改写（连爪加成 / 暴击 / 额外爪痕 / 扇形）
    if (rogueState.heroKey === 'MAONAI' && typeof hero.attack === 'function') {
        const baseAttack = hero.attack;
        hero.clawCombo = 0;
        hero.attack = function (chars, projList, floatTexts) {
            const mods = rogueMaonaiMods();
            // 狂猎：按当前连爪层数临时缩短攻击间隔（不永久改数值）
            let origInterval = null;
            if (mods && mods.huntBonus > 0 && Number.isFinite(this.attackInterval)) {
                origInterval = this.attackInterval;
                const stacks = Math.min(this.clawCombo || 0, mods.comboMax || 3);
                const mul = 1 - Math.min(0.5, stacks * mods.huntBonus);
                this.attackInterval = Math.max(150, Math.round(origInterval * mul));
            }
            const before = projList.length;
            baseAttack.call(this, chars, projList, floatTexts);
            if (origInterval !== null) this.attackInterval = origInterval;
            if (projList.length <= before) return;
            // 上一轮爪击全部落空 → 连爪中断
            if ((this.clawCombo || 0) > 0 && this._clawVolleySpawned && !this._clawVolleyHit) {
                rogueMaonaiComboBreak(this);
            }
            this._clawVolleySpawned = true;
            this._clawVolleyHit = false;
            if (!mods) return;
            const comboMul = 1 + (this.clawCombo || 0) * mods.comboBonus;
            const burst = !!mods.burstReady;
            const killBonus = !!mods.killBonusReady && mods.killBonus > 0;
            const claws = projList.slice(before);
            const thick = 3 * (mods.widthMul || 1);
            // 延长爪痕
            if (mods.lenMul && mods.lenMul !== 1) {
                claws.forEach(function (claw) {
                    const dx = claw.endX - claw.x;
                    const dy = claw.endY - claw.y;
                    const a = Math.atan2(dy, dx);
                    claw.length = Math.hypot(dx, dy) * mods.lenMul;
                    claw.endX = claw.x + Math.cos(a) * claw.length;
                    claw.endY = claw.y + Math.sin(a) * claw.length;
                });
            }
            // 扇形 / 密集
            const mid = claws[Math.floor(claws.length / 2)];
            if (mid && typeof mid.endX === 'number' && claws.length >= 3) {
                const centerAngle = Math.atan2(mid.endY - mid.y, mid.endX - mid.x);
                const len = Math.hypot(mid.endX - mid.x, mid.endY - mid.y);
                const spread = (0.15 + mods.fan * 0.14) * (mods.spreadMul || 1);
                claws.forEach(function (claw, index) {
                    const offset = (index - (claws.length - 1) / 2) * spread;
                    claw.endX = claw.x + Math.cos(centerAngle + offset) * len;
                    claw.endY = claw.y + Math.sin(centerAngle + offset) * len;
                });
            }
            // 基础爪：结算伤害 / 暴击 / 宽度 / 击退
            for (let i = 0; i < claws.length; i++) {
                const claw = claws[i];
                let dmg = claw.damage * comboMul * mods.dmgMul;
                if (burst) dmg *= 1 + mods.comboBurst;
                if (killBonus) dmg *= 1 + mods.killBonus;
                const crit = rng() < mods.critChance;
                if (crit) dmg = Math.round(dmg * mods.critMul);
                claw.damage = Math.max(1, Math.round(dmg));
                claw.crit = crit;
                claw.isRogueClaw = true;
                claw.originX = claw.x;
                claw.originY = claw.y;
                claw.thickness = thick;
                claw.extraKnockback = mods.knockback || 0;
            }
            if (burst) mods.burstReady = false;
            if (killBonus) mods.killBonusReady = false;
            // 以中间爪痕为轴派生：额外 / 交错 / 残影 / 双重
            if (mid && typeof mid.endX === 'number') {
                const sx = mid.x;
                const sy = mid.y;
                const centerAngle = Math.atan2(mid.endY - sy, mid.endX - sx);
                const len = Math.hypot(mid.endX - sx, mid.endY - sy);
                const clawOpt = { crit: false, thickness: thick, extraKnockback: mods.knockback || 0 };
                // 额外爪痕
                for (let i = 0; i < (mods.extraClaws || 0); i++) {
                    const step = Math.floor(i / 2) + 1;
                    const sign = i % 2 === 0 ? 1 : -1;
                    roguePushClaw(this, sx, sy, centerAngle + sign * 0.42 * step, len, mid.damage, clawOpt);
                }
                // 交错爪痕：以中轴镜像交叉
                if (mods.cross > 0) {
                    claws.forEach(function (claw) {
                        const a = Math.atan2(claw.endY - claw.y, claw.endX - claw.x);
                        const mirror = 2 * centerAngle - a;
                        roguePushClaw(this, claw.x, claw.y, mirror, Math.hypot(claw.endX - claw.x, claw.endY - claw.y), claw.damage, clawOpt);
                    }, this);
                }
                // 残影利爪：追加一轮淡化爪（55% 伤害）
                if (mods.afterimage > 0) {
                    claws.forEach(function (claw) {
                        const a = Math.atan2(claw.endY - claw.y, claw.endX - claw.x);
                        roguePushClaw(this, claw.x, claw.y, a, Math.hypot(claw.endX - claw.x, claw.endY - claw.y), Math.max(1, Math.round(claw.damage * 0.55)), clawOpt);
                    }, this);
                }
                // 双重挥击：概率整轮追加
                if (mods.doubleChance > 0 && rng() < mods.doubleChance) {
                    claws.forEach(function (claw) {
                        const a = Math.atan2(claw.endY - claw.y, claw.endX - claw.x);
                        roguePushClaw(this, claw.x, claw.y, a, Math.hypot(claw.endX - claw.x, claw.endY - claw.y), claw.damage, clawOpt);
                    }, this);
                }
            }
            // 护体残影：释放后获得短暂减伤
            if (mods.guardDur > 0) {
                this.damageReduction = Math.max(this.damageReduction || 0, mods.guardDur);
            }
        };
        hero.rogueClawComboBreak = function () { rogueMaonaiComboBreak(this); };
    }
}

// ===== 角色专属强化：基于各自技能字段做安全的数值调优 =====
function rogueScaleHeroFields(hero, regex, mul, exclude) {
    if (!hero) return;
    Object.keys(hero).forEach(function (key) {
        if (exclude && exclude.indexOf(key) >= 0) return;
        if (!regex.test(key)) return;
        const value = hero[key];
        if (Number.isFinite(value) && value > 0) hero[key] = value * mul;
    });
}

function rogueHeroDamageUp(hero, state, mul) {
    rogueScaleHeroFields(hero, /Damage$/, mul, ['attackMultiplier']);
    rogueScaleHeroFields(hero, /Dps$/, mul);
    if (state) state.powerMultiplier *= 1.1;
}

function rogueHeroCooldownUp(hero, mul) {
    rogueScaleHeroFields(hero, /Cooldown$/, mul);
    if (Number.isFinite(hero.attackInterval)) {
        hero.attackInterval = Math.max(120, Math.round(hero.attackInterval * 0.93));
    }
}

function rogueHeroDurationUp(hero, mul) {
    rogueScaleHeroFields(hero, /Duration$/, mul, ['attackInterval']);
}

function rogueHeroRadiusUp(hero, mul) {
    rogueScaleHeroFields(hero, /Radius$/, mul);
}

function rogueHeroMaxHpUp(hero, mul, healFrac) {
    if (!hero || !Number.isFinite(hero.maxHp) || hero.maxHp <= 0) return;
    hero.maxHp = Math.round(hero.maxHp * mul);
    const heal = Math.round(hero.maxHp * (healFrac || 0));
    hero.hp = Math.min(hero.maxHp, hero.hp + heal);
}

function rogueHeroSpeedUp(hero, mul) {
    if (Number.isFinite(hero.speed)) hero.speed *= mul;
    if (Number.isFinite(hero.currentSpeed) && hero.currentSpeed > 0) hero.currentSpeed *= mul;
    normalizeVelocity(hero);
}

// 每个角色的 2 条专属强化（数量上限防止无限叠加同一条）
const ROGUE_HERO_UPGRADES = {
    GUITOU: [
        { id: 'guitou_laser', name: '激光过载', desc: '蓄力激光伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'guitou_charge', name: '快速充能', desc: '激光与技能冷却 -12%，普攻更快',
            apply: function (hero) { rogueHeroCooldownUp(hero, 0.88); } }
    ],
    BAIDANGOD: [
        { id: 'baidangod_combo', name: '神之连击', desc: '连击上限 +1，连击加成 +5%',
            apply: function (hero) {
                if (Number.isFinite(hero.maxCombo)) hero.maxCombo += 1;
                if (Number.isFinite(hero.comboBonus)) hero.comboBonus += 0.05;
            } },
        { id: 'baidangod_storm', name: '粉笔风暴', desc: '粉笔伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } }
    ],
    MAONAI_FIST: [
        { id: 'maonaifist_blow', name: '拳拳到肉', desc: '猫拳伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'maonaifist_step', name: '猫步轻盈', desc: '移动速度 +12%',
            apply: function (hero) { rogueHeroSpeedUp(hero, 1.12); } }
    ],
    HEIDAN: [
        { id: 'heidan_hard', name: '黑蛋硬化', desc: '最大生命 +15%，受到伤害 -4%',
            apply: function (hero, state) {
                rogueHeroMaxHpUp(hero, 1.15, 0.15);
                state.incomingMul *= 0.96;
            } },
        { id: 'heidan_burst', name: '暗能爆发', desc: '爆发伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } }
    ],
    SHINIAN: [
        { id: 'shinian_sink', name: '十年沉淀', desc: '最大生命 +15%，并回复 15%',
            apply: function (hero) { rogueHeroMaxHpUp(hero, 1.15, 0.15); } },
        { id: 'shinian_hourglass', name: '时之沙漏', desc: '控制与增益持续 +15%，并回复 10% 生命',
            apply: function (hero) {
                rogueHeroDurationUp(hero, 1.15);
                rogueHeroMaxHpUp(hero, 1.05, 0.1);
            } }
    ],
    ERSHI: [
        { id: 'ershi_combo', name: '双生连斩', desc: '攻击与技能冷却 -10%',
            apply: function (hero) { rogueHeroCooldownUp(hero, 0.9); } },
        { id: 'ershi_burst', name: '爆发二十', desc: '爆发伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } }
    ],
    LIUCHUANCHUAN: [
        { id: 'liuchuan_damage', name: '川流弹幕', desc: '弹幕伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'liuchuan_flow', name: '顺水行舟', desc: '移动速度 +10%',
            apply: function (hero) { rogueHeroSpeedUp(hero, 1.1); } }
    ],
    LIUWANG_BAOZIHAN: [
        { id: 'baozihan_spore', name: '孢子增殖', desc: '孢子持续伤害 +18%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.18); } },
        { id: 'baozihan_cloud', name: '毒雾扩散', desc: '孢子与毒雾范围 +12%，并回复 10% 生命',
            apply: function (hero) {
                rogueHeroRadiusUp(hero, 1.12);
                rogueHeroMaxHpUp(hero, 1.05, 0.1);
            } }
    ],
    MABA: [
        // ===== 分身炮台 / 弹幕 =====
        { id: 'maba_split_cd', name: '快速分裂', desc: '分身生成间隔 -15%',
            apply: function (hero) { hero.splitInterval *= 0.85; } },
        { id: 'maba_split_max', name: '过量复制', desc: '分身最大数量 +2',
            apply: function (hero) { hero.maxSplits += 2; } },
        { id: 'maba_split_hp', name: '稳定分身', desc: '分身最大生命 +20%',
            apply: function (hero) {
                hero.splitHp = Math.round(hero.splitHp * 1.2);
                (hero.splits || []).forEach(function (sp) {
                    sp.maxHp = Math.round(sp.maxHp * 1.2);
                    sp.hp = Math.min(sp.maxHp, Math.round(sp.hp * 1.2));
                });
            } },
        { id: 'maba_split_rate', name: '分身速射', desc: '分身攻击间隔 -20%',
            apply: function (hero) { hero.splitAttackInterval = Math.max(260, (hero.splitAttackInterval || 1500) * 0.8); } },
        { id: 'maba_split_multi', name: '多重弹幕', desc: '分身每次多发射 1 枚粉笔',
            apply: function (hero) { hero.splitBullets = (hero.splitBullets || 1) + 1; } },
        { id: 'maba_split_pierce', name: '贯穿粉笔', desc: '分身粉笔 +1 穿透',
            apply: function (hero) { hero.splitPierce = (hero.splitPierce || 0) + 1; } },
        { id: 'maba_split_dmg', name: '粉笔强化', desc: '本体与分身投射物伤害 +10%',
            apply: function (hero, state) {
                rogueHeroDamageUp(hero, state, 1.1);
                hero.splitDamage = Math.round((hero.splitDamage || 34) * 1.1);
            } },
        { id: 'maba_attack_rate', name: '快速投掷', desc: '本体攻击间隔 -10%',
            apply: function (hero) { hero.attackInterval = Math.max(240, (hero.attackInterval || 1000) * 0.9); } },
        // ===== 死亡爆炸 / 自毁 =====
        { id: 'maba_blast_dmg', name: '烈性爆炸', desc: '分身死亡爆炸伤害 +40%',
            apply: function (hero) { hero.splitExplosion.damage = Math.round(hero.splitExplosion.damage * 1.4); } },
        { id: 'maba_blast_rng', name: '扩大爆炸', desc: '分身死亡爆炸范围 +30%',
            apply: function (hero) { hero.splitExplosion.radius = Math.round(hero.splitExplosion.radius * 1.3); } },
        { id: 'maba_unstable', name: '不稳定分身', desc: '分身生命 -30%，死亡爆炸伤害 +100%',
            apply: function (hero) {
                hero.splitHp = Math.max(10, Math.round(hero.splitHp * 0.7));
                (hero.splits || []).forEach(function (sp) {
                    sp.maxHp = Math.max(10, Math.round(sp.maxHp * 0.7));
                    sp.hp = Math.min(sp.hp, sp.maxHp);
                });
                hero.splitExplosion.damage = Math.round(hero.splitExplosion.damage * 2);
            } },
        { id: 'maba_resonance', name: '分身共鸣', desc: '场上每个分身使本体与分身伤害 +3%（最多 +24%）',
            apply: function (hero) { hero.splitResonance = (hero.splitResonance || 0) + 0.03; } },
        { id: 'maba_last_hit', name: '最后一击', desc: '分身爆炸对精英/首领伤害 +50%',
            apply: function (hero) { hero.splitEliteBonus = (hero.splitEliteBonus || 1) + 0.5; } },
        // ===== 基础 / 范围 =====
        { id: 'maba_chalk_spread', name: '粉笔扩散', desc: '投射物半径 +20%',
            apply: function (hero) {
                hero.chalkRadiusMul = (hero.chalkRadiusMul || 1) * 1.2;
                hero.splitRadius = (hero.splitRadius || 5) * 1.2;
            } },
        { id: 'maba_chalk_speed', name: '高速弹体', desc: '投射物弹速 +20%',
            apply: function (hero) { hero.chalkSpeedMul = (hero.chalkSpeedMul || 1) * 1.2; } },
        { id: 'maba_chalk_radius2', name: '扩大弹幕', desc: '本体与分身投射物半径再 +15%',
            apply: function (hero) {
                hero.chalkRadiusMul = (hero.chalkRadiusMul || 1) * 1.15;
                hero.splitRadius = (hero.splitRadius || 5) * 1.15;
            } },
        // ===== 分身数量 / 同步 =====
        { id: 'maba_max_rate', name: '复制增幅', desc: '达到最大分身数时，本体攻速 +20%',
            apply: function (hero) { hero.splitMaxRate = 1.2; } },
        { id: 'maba_sync', name: '分身同步', desc: '多分身同时攻击时，25% 概率额外发射 1 枚粉笔',
            apply: function (hero) { hero.splitSyncChance = Math.min(0.6, (hero.splitSyncChance || 0) + 0.25); } },
        // ===== 爆炸 =====
        { id: 'maba_low_boom', name: '濒死反扑', desc: '分身生命越低，死亡爆炸伤害越高（最多 +100%）',
            apply: function (hero) { hero.splitLowHpBoom = 1; } },
        { id: 'maba_chain_sacrifice', name: '连锁献祭', desc: '分身死亡时 30% 概率引爆附近分身',
            apply: function (hero) { hero.splitSacrificeChain = Math.min(0.6, (hero.splitSacrificeChain || 0) + 0.3); } },
        { id: 'maba_chain_boom', name: '连环爆破', desc: '死亡爆炸命中后 30% 概率在附近再爆一次',
            apply: function (hero) { hero.splitChain = Math.min(0.75, (hero.splitChain || 0) + 0.3); } },
        { id: 'maba_blood_fuel', name: '血肉燃料', desc: '每牺牲 1 个分身，本体 4 秒内伤害 +10%（最多 +60%）',
            apply: function (hero) { hero.splitDeathBuff = (hero.splitDeathBuff || 0) + 0.1; } },
        // ===== 自毁 =====
        { id: 'maba_short_life', name: '短命复制体', desc: '分身 6 秒后自爆，但攻击间隔 -20%',
            apply: function (hero) {
                hero.splitAutoDetonate = 6;
                hero.splitAttackInterval = Math.max(240, (hero.splitAttackInterval || 1500) * 0.8);
            } },
        { id: 'maba_death_barrage', name: '献祭弹幕', desc: '分身死亡时向四周发射 6 枚粉笔',
            apply: function (hero) { hero.splitDeathBarrage = 6; } },
        { id: 'maba_auto8', name: '自毁协议', desc: '分身存在超过 8 秒后自动爆炸',
            apply: function (hero) { hero.splitAutoDetonate = 8; } },
        { id: 'maba_focus', name: '集中火力', desc: '2 个以上分身攻击同一目标时，分身伤害 +15%',
            apply: function (hero) { hero.splitFocus = 0.15; } },
        // ===== 投射物层 =====
        { id: 'maba_split_shot', name: '粉笔分裂', desc: '命中后分裂出 2 枚小型粉笔',
            apply: function (hero) { hero.chalkSplitOnHit = 2; } },
        { id: 'maba_bounce', name: '弹射粉笔', desc: '命中后 30% 概率弹射至附近敌人',
            apply: function (hero) { hero.chalkBounce = Math.min(0.75, (hero.chalkBounce || 0) + 0.3); } },
        { id: 'maba_boom_hit', name: '粉尘爆裂', desc: '命中时产生小范围爆炸',
            apply: function (hero) { hero.chalkBoom = 45; } },
        { id: 'maba_slow_dust', name: '减速粉尘', desc: '命中后减速 1.5 秒',
            apply: function (hero) { hero.chalkSlow = 1.5; } },
        { id: 'maba_knock', name: '震荡投掷', desc: '命中时击退敌人',
            apply: function (hero) { hero.chalkKnockback = 2.5; } },
        { id: 'maba_linger', name: '爆炸余波', desc: '分身死亡后留下持续伤害区域',
            apply: function (hero) { hero.splitLinger = Math.max(hero.splitLinger || 0, 4); } },
        { id: 'maba_death_field', name: '死亡领域', desc: '分身爆炸区域持续减速并造成伤害',
            apply: function (hero) { hero.splitLinger = Math.max(hero.splitLinger || 0, 4); hero.deathField = 1; } },
        { id: 'maba_resonance_share', name: '粉尘共鸣', desc: '本体与分身共享投射物强化，分身伤害 +10%',
            apply: function (hero) { hero.splitDamage = Math.round((hero.splitDamage || 34) * 1.1); } },
        { id: 'maba_ash_split', name: '余烬分裂', desc: '归一后本体粉笔命中额外分裂 1 枚',
            apply: function (hero) { hero.chalkSplitOnHit = Math.max(hero.chalkSplitOnHit || 0, 1); } },
        // ===== 归一（Lv10 技能强化） =====
        { id: 'maba_unity_blast', name: '归一爆发', desc: '归一时对周围敌人造成大型爆炸',
            apply: function (hero, state) { if (state && state.maba) state.maba.skill.blast = 1; } },
        { id: 'maba_unity_shield', name: '生命转化', desc: '归一吸收的分身生命转化为本体护盾（上限+80%）',
            apply: function (hero, state) { if (state && state.maba) state.maba.skill.shieldPerSplit = 1; } },
        { id: 'maba_unity_dmg', name: '终极强化', desc: '归一触发后本体伤害额外 +80%',
            apply: function (hero, state) { if (state && state.maba) state.maba.skill.dmgBonus = 0.8; } },
        { id: 'maba_unity_bullets', name: '最后形态', desc: '分身每轮额外发射 1 枚粉笔',
            apply: function (hero) { hero.splitBullets = (hero.splitBullets || 1) + 1; } },
        { id: 'maba_unity_speed', name: '归一加速', desc: '归一后攻击间隔再 -30%',
            apply: function (hero, state) { if (state && state.maba) state.maba.skill.rateBonus = 0.7; } },
        { id: 'maba_unity_invuln', name: '不灭意志', desc: '归一后 2.5 秒无敌',
            apply: function (hero, state) { if (state && state.maba) state.maba.skill.invuln = 1; } }
    ],
    DIKE: [
        { id: 'dike_resonance', name: '低频共振', desc: '音波伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'dike_tuning', name: '精准调音', desc: '技能冷却 -12%，普攻更快',
            apply: function (hero) { rogueHeroCooldownUp(hero, 0.88); } }
    ],
    WENSHI: [
        { id: 'wenshi_soil', name: '沃土', desc: '最大生命 +15%，并回复 15%',
            apply: function (hero) { rogueHeroMaxHpUp(hero, 1.15, 0.15); } },
        { id: 'wenshi_growth', name: '催熟', desc: '技能冷却 -10%',
            apply: function (hero) { rogueHeroCooldownUp(hero, 0.9); } }
    ],
    SHIBING: [
        { id: 'shibing_aim', name: '精准射击', desc: '射击伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'shibing_reload', name: '战术装填', desc: '攻击间隔 -10%',
            apply: function (hero) {
                if (Number.isFinite(hero.attackInterval)) {
                    hero.attackInterval = Math.max(120, Math.round(hero.attackInterval * 0.9));
                }
            } }
    ],
    MOFANGZHE: [
        { id: 'mofang_deep', name: '深度模仿', desc: '模仿形态伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'mofang_extend', name: '形态延长', desc: '变身与形态持续时间 +15%',
            apply: function (hero) { rogueHeroDurationUp(hero, 1.15); } }
    ],
    PO9: [
        { id: 'po9_ring', name: '磷火环爆', desc: '环爆伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'po9_chain', name: '连环引爆', desc: '环爆与冲锋冷却 -12%',
            apply: function (hero) { rogueHeroCooldownUp(hero, 0.88); } }
    ],
    LIBERTY: [
        { id: 'liberty_will', name: '自由意志', desc: '借用技能伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'liberty_borrow', name: '借力打力', desc: '技能冷却 -10%',
            apply: function (hero) { rogueHeroCooldownUp(hero, 0.9); } }
    ],
    TANGSHUI: [
        { id: 'tangshui_thick', name: '浓稠糖浆', desc: '糖浆与控制范围 +12%，并回复 10% 生命',
            apply: function (hero) {
                rogueHeroRadiusUp(hero, 1.12);
                rogueHeroMaxHpUp(hero, 1.05, 0.1);
            } },
        { id: 'tangshui_sugar', name: '糖分储备', desc: '最大生命 +12%，并回复 12%',
            apply: function (hero) { rogueHeroMaxHpUp(hero, 1.12, 0.12); } }
    ],
    DENGJIE: [
        { id: 'dengjie_questions', name: '题海战术', desc: '算式伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'dengjie_mental', name: '口算加速', desc: '攻击间隔 -10%',
            apply: function (hero) {
                if (Number.isFinite(hero.attackInterval)) {
                    hero.attackInterval = Math.max(120, Math.round(hero.attackInterval * 0.9));
                }
            } }
    ],
    DENGJIEA: [
        { id: 'dengjiea_full', name: '满分答卷', desc: '算式伤害 +16%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.16); } },
        { id: 'dengjiea_calm', name: '考场静心', desc: '受到伤害 -6%',
            apply: function (hero, state) { state.incomingMul *= 0.94; } }
    ],
    CHENZHICHONG: [
        { id: 'chenzhicong_punch', name: '认真一击', desc: '近战伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'chenzhicong_body', name: '治宏之躯', desc: '最大生命 +12%，并回复 12%',
            apply: function (hero) { rogueHeroMaxHpUp(hero, 1.12, 0.12); } }
    ],
    ZIYOU_MABA: [
        { id: 'ziyou_charge', name: '自由冲锋', desc: '冲锋与爆裂伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'ziyou_wind', name: '风之疾走', desc: '移动速度 +12%',
            apply: function (hero) { rogueHeroSpeedUp(hero, 1.12); } }
    ],
    NIGE_HERO: [
        { id: 'nige_call', name: '尼格号召', desc: '最大生命 +12%，并回复 12%',
            apply: function (hero) { rogueHeroMaxHpUp(hero, 1.12, 0.12); } },
        { id: 'nige_will', name: '军团意志', desc: '召唤与自身伤害 +12%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.12); } }
    ],
    SHINIAN_CONTINUE: [
        { id: 'shinianc_continue', name: '续时', desc: '时间与控制效果持续 +18%，并回复 10% 生命',
            apply: function (hero) {
                rogueHeroDurationUp(hero, 1.18);
                rogueHeroMaxHpUp(hero, 1.05, 0.1);
            } },
        { id: 'shinianc_rewind', name: '时光倒流', desc: '技能冷却 -10%',
            apply: function (hero) { rogueHeroCooldownUp(hero, 0.9); } }
    ],
    WAHAHA: [
        { id: 'wahaha_supply', name: '娃哈哈补给', desc: '击杀回复 +3% 生命，最大生命 +8%',
            apply: function (hero, state) {
                state.killHealPct += 0.03;
                rogueHeroMaxHpUp(hero, 1.08, 0.08);
            } },
        { id: 'wahaha_happy', name: '快乐水', desc: '移动速度 +10%',
            apply: function (hero) { rogueHeroSpeedUp(hero, 1.1); } }
    ],
    SHIWANG: [
        { id: 'shiwang_rage', name: '狮王之怒', desc: '近战爆发伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'shiwang_king', name: '百兽之王', desc: '最大生命 +15%，并回复 15%',
            apply: function (hero) { rogueHeroMaxHpUp(hero, 1.15, 0.15); } }
    ],
    ZHUIPEI: [
        { id: 'zhupei_drop', name: '坠击', desc: '坠落与爆发伤害 +15%，整体伤害 +10%',
            apply: function (hero, state) { rogueHeroDamageUp(hero, state, 1.15); } },
        { id: 'zhupei_root', name: '培元固本', desc: '最大生命 +12%，受到伤害 -4%',
            apply: function (hero, state) {
                rogueHeroMaxHpUp(hero, 1.12, 0.12);
                state.incomingMul *= 0.96;
            } }
    ]
};

// ===== 专属强化 / 专属进化 =====
// 效果用 [类型, 数值] 描述，避免每个角色手写一份 apply，描述文案也由类型自动生成
const ROGUE_FX_DESC = {
    dmg: function (v) { return '技能伤害 +' + Math.round((v - 1) * 100) + '%'; },
    power: function (v) { return '整体伤害 +' + Math.round((v - 1) * 100) + '%'; },
    cd: function (v) { return '技能冷却 -' + Math.round((1 - v) * 100) + '%'; },
    atk: function (v) { return '普攻间隔 -' + Math.round((1 - v) * 100) + '%'; },
    hp: function (v) { return '最大生命 +' + Math.round((v - 1) * 100) + '% 并回复同比例'; },
    spd: function (v) { return '移动速度 +' + Math.round((v - 1) * 100) + '%'; },
    rng: function (v) { return '技能范围 +' + Math.round((v - 1) * 100) + '%'; },
    dur: function (v) { return '效果持续 +' + Math.round((v - 1) * 100) + '%'; },
    dr: function (v) { return '受到伤害 -' + Math.round((1 - v) * 100) + '%'; },
    leech: function (v) { return '击杀回复 ' + Math.round(v * 100) + '% 最大生命'; },
    regen: function (v) { return '每秒回复 ' + (v * 100).toFixed(1) + '% 最大生命'; },
    thorns: function (v) { return '受击反伤 +' + 18 * v + ' 点'; },
    boom: function (v) { return '击杀爆炸 +' + v + ' 层'; },
    exp: function (v) { return '获得经验 +' + Math.round(v * 100) + '%'; },
    gold: function (v) { return '获得金币 +' + Math.round(v * 100) + '%'; },
    magnet: function (v) { return '经验球吸附半径 +' + v; },
    rage: function (v) { return '低血狂暴 +' + v + ' 层'; },
    chalk: function (v) { return '普攻额外发射 ' + v + ' 枚粉笔'; },
    claw: function (v) { return '爪击额外 ' + v + ' 道爪痕'; },
    clawdmg: function (v) { return '爪击基础伤害 +' + v; },
    combo: function (v) { return '连击上限 +' + v + '，连击加成 +5%'; }
};

function rogueFxDesc(fx) {
    return (fx || []).map(function (item) {
        const fn = ROGUE_FX_DESC[item[0]];
        return fn ? fn(item[1]) : '';
    }).filter(Boolean).join('，');
}

function rogueApplyFx(hero, state, fx) {
    (fx || []).forEach(function (item) {
        const kind = item[0];
        const value = item[1];
        switch (kind) {
            case 'dmg':
                rogueScaleHeroFields(hero, /Damage$/, value, ['attackMultiplier']);
                rogueScaleHeroFields(hero, /Dps$/, value);
                break;
            case 'power': if (state) state.powerMultiplier *= value; break;
            case 'cd': rogueHeroCooldownUp(hero, value); break;
            case 'atk':
                if (Number.isFinite(hero.attackInterval)) {
                    hero.attackInterval = Math.max(120, Math.round(hero.attackInterval * value));
                }
                break;
            case 'hp': rogueHeroMaxHpUp(hero, value, value - 1); break;
            case 'spd': rogueHeroSpeedUp(hero, value); break;
            case 'rng': rogueHeroRadiusUp(hero, value); break;
            case 'dur': rogueHeroDurationUp(hero, value); break;
            case 'dr': if (state) state.incomingMul *= value; break;
            case 'leech': if (state) state.killHealPct += value; break;
            case 'regen': if (state) state.regenPct += value; break;
            case 'thorns': if (state) state.thornsLevel += value; break;
            case 'boom': if (state) state.explodeLevel += value; break;
            case 'exp': if (state) state.expBonus += value; break;
            case 'gold': if (state) state.goldBonus += value; break;
            case 'magnet': if (state) state.magnetBonus += value; break;
            case 'rage': if (state) state.rageStacks += value; break;
            case 'chalk': if (state) state.baidanExtraShots += value; break;
            case 'claw': if (state) state.maonaiExtraClaws += value; break;
            case 'clawdmg': hero.baseClawDamage = (hero.baseClawDamage || 40) + value; break;
            case 'combo':
                hero.maxCombo = (hero.maxCombo || 2) + value;
                hero.comboBonus = (hero.comboBonus || 0.1) + 0.05 * value;
                break;
        }
    });
}

// 除白蛋 / 猫奶外的角色仍走旧表：2 条专属强化 + 1 条进化占位
// 白蛋 / 猫奶改为 ROGUE_HERO_CARDS 的专属卡池（普攻五类 + 主动技能）
const ROGUE_HERO_EXTRAS = {
    GUITOU: {
        picks: [
            { id: 'guitou_focus', name: '聚焦棱镜', fx: [['rng', 1.12], ['power', 1.08]] },
            { id: 'guitou_circuit', name: '冷却回路', fx: [['cd', 0.9], ['dr', 0.95]] }
        ],
        evo: { name: '进化 · 天罚激光', fx: [['dmg', 1.3], ['rng', 1.2], ['cd', 0.85]] }
    },
    BAIDANGOD: {
        picks: [
            { id: 'baidangod_spread', name: '风暴扩散', fx: [['rng', 1.12], ['power', 1.08]] },
            { id: 'baidangod_shell', name: '粉笔护盾', fx: [['hp', 1.12], ['dr', 0.95]] }
        ],
        evo: { name: '进化 · 粉笔风暴', fx: [['power', 1.35], ['atk', 0.85]] }
    },
    MAONAI_FIST: {
        picks: [
            { id: 'maonaifist_claw', name: '猫爪强化', fx: [['dmg', 1.18], ['power', 1.06]] },
            { id: 'maonaifist_agile', name: '灵巧身法', fx: [['spd', 1.1], ['dr', 0.95]] }
        ],
        evo: { name: '进化 · 猫拳奥义', fx: [['dmg', 1.35], ['cd', 0.85]] }
    },
    HEIDAN: {
        picks: [
            { id: 'heidan_infuse', name: '暗能灌输', fx: [['dmg', 1.18], ['power', 1.06]] },
            { id: 'heidan_shell', name: '黑蛋护壳', fx: [['hp', 1.15], ['dr', 0.95]] }
        ],
        evo: { name: '进化 · 暗能奇点', fx: [['dmg', 1.35], ['rng', 1.2], ['hp', 1.1]] }
    },
    SHINIAN: {
        picks: [
            { id: 'shinian_flow', name: '沙漏加速', fx: [['cd', 0.88], ['dur', 1.1]] },
            { id: 'shinian_body', name: '沉淀之躯', fx: [['hp', 1.15]] }
        ],
        evo: { name: '进化 · 时之领域', fx: [['dur', 1.3], ['cd', 0.85], ['rng', 1.15]] }
    },
    ERSHI: {
        picks: [
            { id: 'ershi_fast', name: '连斩提速', fx: [['atk', 0.88], ['cd', 0.92]] },
            { id: 'ershi_bond', name: '双生默契', fx: [['dmg', 1.15], ['power', 1.05]] }
        ],
        evo: { name: '进化 · 二十连斩', fx: [['atk', 0.82], ['dmg', 1.3]] }
    },
    LIUCHUANCHUAN: {
        picks: [
            { id: 'liuchuan_range', name: '弹幕增程', fx: [['rng', 1.12], ['dmg', 1.1]] },
            { id: 'liuchuan_foot', name: '灵活走位', fx: [['spd', 1.1], ['dr', 0.95]] }
        ],
        evo: { name: '进化 · 川流不息', fx: [['dmg', 1.3], ['rng', 1.2], ['power', 1.1]] }
    },
    LIUWANG_BAOZIHAN: {
        picks: [
            { id: 'baozihan_ripe', name: '孢子催熟', fx: [['dmg', 1.18], ['power', 1.06]] },
            { id: 'baozihan_guard', name: '毒雾护体', fx: [['dr', 0.94], ['hp', 1.1]] }
        ],
        evo: { name: '进化 · 孢子瘟疫', fx: [['dmg', 1.3], ['rng', 1.25]] }
    },
    MABA: {
        picks: [
            { id: 'maba_drill', name: '兵马精练', fx: [['dmg', 1.15], ['power', 1.08]] },
            { id: 'maba_ride', name: '骑术精进', fx: [['spd', 1.12]] }
        ],
        evo: { name: '进化 · 万马奔腾', fx: [['dmg', 1.3], ['spd', 1.15], ['cd', 0.88]] }
    },
    DIKE: {
        picks: [
            { id: 'dike_high', name: '高频共振', fx: [['dmg', 1.18], ['rng', 1.1]] },
            { id: 'dike_mute', name: '隔音护罩', fx: [['hp', 1.12], ['dr', 0.95]] }
        ],
        evo: { name: '进化 · 音爆领域', fx: [['dmg', 1.3], ['rng', 1.25], ['cd', 0.88]] }
    },
    WENSHI: {
        picks: [
            { id: 'wenshi_sprout', name: '快速生长', fx: [['cd', 0.88], ['dmg', 1.12]] },
            { id: 'wenshi_root', name: '根系深扎', fx: [['hp', 1.15], ['regen', 0.006]] }
        ],
        evo: { name: '进化 · 万物生长', fx: [['cd', 0.82], ['dmg', 1.25], ['rng', 1.15]] }
    },
    SHIBING: {
        picks: [
            { id: 'shibing_scope', name: '战术精瞄', fx: [['dmg', 1.18], ['rng', 1.1]] },
            { id: 'shibing_shift', name: '战术换位', fx: [['spd', 1.1], ['dr', 0.95]] }
        ],
        evo: { name: '进化 · 弹雨覆盖', fx: [['atk', 0.8], ['dmg', 1.25]] }
    },
    MOFANGZHE: {
        picks: [
            { id: 'mofang_deep', name: '深层模仿', fx: [['dmg', 1.18], ['power', 1.06]] },
            { id: 'mofang_stable', name: '形态稳固', fx: [['dur', 1.18], ['hp', 1.1]] }
        ],
        evo: { name: '进化 · 完美拟态', fx: [['dmg', 1.3], ['dur', 1.25], ['cd', 0.88]] }
    },
    PO9: {
        picks: [
            { id: 'po9_spread', name: '磷火蔓延', fx: [['rng', 1.12], ['dmg', 1.1]] },
            { id: 'po9_inertia', name: '冲锋惯性', fx: [['spd', 1.1], ['dr', 0.95]] }
        ],
        evo: { name: '进化 · 连环磷爆', fx: [['dmg', 1.3], ['cd', 0.84], ['rng', 1.15]] }
    },
    LIBERTY: {
        picks: [
            { id: 'liberty_boost', name: '借力增伤', fx: [['dmg', 1.18], ['power', 1.06]] },
            { id: 'liberty_mobile', name: '自由机动', fx: [['cd', 0.9], ['spd', 1.08]] }
        ],
        evo: { name: '进化 · 自由之光', fx: [['dmg', 1.32], ['cd', 0.84], ['hp', 1.1]] }
    },
    TANGSHUI: {
        picks: [
            { id: 'tangshui_brew', name: '糖浆熬制', fx: [['rng', 1.12], ['power', 1.08]] },
            { id: 'tangshui_film', name: '糖分护膜', fx: [['hp', 1.15], ['dr', 0.94]] }
        ],
        evo: { name: '进化 · 糖浆陷阱', fx: [['rng', 1.25], ['dmg', 1.2], ['cd', 0.86]] }
    },
    DENGJIE: {
        picks: [
            { id: 'dengjie_bank', name: '题库扩充', fx: [['dmg', 1.18], ['power', 1.06]] },
            { id: 'dengjie_mental2', name: '心算提速', fx: [['atk', 0.88], ['cd', 0.92]] }
        ],
        evo: { name: '进化 · 满分算式', fx: [['dmg', 1.3], ['atk', 0.82]] }
    },
    DENGJIEA: {
        picks: [
            { id: 'dengjiea_stroke', name: '满分笔锋', fx: [['dmg', 1.2], ['power', 1.06]] },
            { id: 'dengjiea_focus', name: '考场专注', fx: [['dr', 0.94], ['hp', 1.1]] }
        ],
        evo: { name: '进化 · A+ 领域', fx: [['dmg', 1.32], ['rng', 1.15], ['dr', 0.95]] }
    },
    CHENZHICHONG: {
        picks: [
            { id: 'chenzhicong_jab', name: '认真连打', fx: [['atk', 0.88], ['power', 1.08]] },
            { id: 'chenzhicong_stamina', name: '治宏体魄', fx: [['hp', 1.18]] }
        ],
        evo: { name: '进化 · 全力一击', fx: [['dmg', 1.35], ['atk', 0.84]] }
    },
    ZIYOU_MABA: {
        picks: [
            { id: 'ziyou_aftershock', name: '冲锋余波', fx: [['rng', 1.12], ['dmg', 1.12]] },
            { id: 'ziyou_gale', name: '自由疾风', fx: [['spd', 1.12]] }
        ],
        evo: { name: '进化 · 自由风暴', fx: [['dmg', 1.3], ['spd', 1.15], ['cd', 0.86]] }
    },
    NIGE_HERO: {
        picks: [
            { id: 'nige_expand', name: '军团扩编', fx: [['dmg', 1.15], ['hp', 1.12]] },
            { id: 'nige_order', name: '号令加速', fx: [['cd', 0.88]] }
        ],
        evo: { name: '进化 · 无尽军团', fx: [['dmg', 1.3], ['cd', 0.84], ['hp', 1.15]] }
    },
    SHINIAN_CONTINUE: {
        picks: [
            { id: 'shinianc_stretch', name: '时间拉长', fx: [['dur', 1.2], ['rng', 1.1]] },
            { id: 'shinianc_guard', name: '回溯护体', fx: [['hp', 1.15], ['dr', 0.94]] }
        ],
        evo: { name: '进化 · 时空停滞', fx: [['dur', 1.35], ['cd', 0.82], ['rng', 1.2]] }
    },
    WAHAHA: {
        picks: [
            { id: 'wahaha_more', name: '补给加量', fx: [['leech', 0.03], ['hp', 1.12]] },
            { id: 'wahaha_happy2', name: '快乐加速', fx: [['spd', 1.12]] }
        ],
        evo: { name: '进化 · 快乐源泉', fx: [['leech', 0.05], ['hp', 1.2], ['spd', 1.1]] }
    },
    SHIWANG: {
        picks: [
            { id: 'shiwang_tear', name: '狮爪撕裂', fx: [['dmg', 1.2], ['power', 1.06]] },
            { id: 'shiwang_might', name: '王者威压', fx: [['dr', 0.93], ['hp', 1.12]] }
        ],
        evo: { name: '进化 · 狮王咆哮', fx: [['dmg', 1.32], ['rng', 1.15], ['dr', 0.93]] }
    },
    ZHUIPEI: {
        picks: [
            { id: 'zhupei_speed', name: '高速坠落', fx: [['dmg', 1.18], ['cd', 0.9]] },
            { id: 'zhupei_vital', name: '培元养气', fx: [['hp', 1.15], ['regen', 0.006]] }
        ],
        evo: { name: '进化 · 天崩坠击', fx: [['dmg', 1.35], ['rng', 1.2]] }
    }
};

// ===== 白蛋 / 猫奶：专属战斗参数 =====
// 全部挂在 state 上；由 rogueInstallHero 包装的普攻与 render.js 的命中钩子读取
function rogueDefaultBaidanMods() {
    return {
        dmgMul: 1,
        dmgMin: 50,
        dmgMax: 80,
        radiusMul: 1,
        critChance: 0,
        critMul: 1.8,
        comboBurst: 0,       // 满连击下一发增伤倍率
        comboSave: false,    // 中断保留 1 层
        lastWord: 0,         // 中断时范围伤害倍率
        pierce: 0,
        split: 0,
        splitDmg: 0.55,
        boomerang: 0,
        scatter: 0,
        markMax: 0,
        markDmg: 0,
        burnDps: 0,
        freeze: 0,
        critBoom: 0,
        recycle: 0,
        burstReady: false,
        skill: {
            name: '粉笔风暴',
            unlockLevel: ROGUE_SKILL_UNLOCK_LEVEL,
            unlockAnnounced: false,
            cd: 9,
            cdLeft: 0,
            count: 8,
            dmgMul: 1.1,
            radius: 7,
            pierce: 0,
            mark: 0,
            burst: 0
        }
    };
}

function rogueDefaultMabaMods() {
    return {
        skill: {
            name: '万马归一',
            unlockLevel: 10,
            unlockAnnounced: false,
            cd: 18,
            cdLeft: 0,
            shieldPerSplit: 0,   // 归一护盾卡
            invuln: 0,           // 不灭意志
            extraBullets: 0,     // 最后形态
            blast: 0,            // 归一爆发
            ashSplit: 0          // 余烬分裂
        }
    };
}

function rogueDefaultMaonaiMods() {
    return {
        // 基础
        dmgMul: 1,
        widthMul: 1,        // 爪痕宽度倍率
        lenMul: 1,          // 爪痕长度倍率
        // 连爪
        comboMax: 3,
        comboBonus: 0.06,
        comboBurst: 0,
        comboSave: false,
        lastWord: 0,
        burstReady: false,
        // 多重爪痕流
        extraClaws: 0,      // 额外爪痕
        fan: 0,             // 扇形扩散档位
        spreadMul: 1,       // 爪痕间距倍率(<1 更密集)
        cross: 0,           // 交错爪痕(镜像交叉)
        afterimage: 0,      // 残影利爪(追加淡化爪)
        doubleChance: 0,    // 双重挥击概率
        // 出血流
        tear: 0,            // 基础流血 dps
        bleedMul: 1,        // 流血倍率
        bleedMax: 0,        // 流血叠层上限(0=不叠层)
        bleedSpread: 0,     // 死亡时传染半径
        bleedDetonate: 0,   // 满层引爆伤害
        // 暴击连斩流
        critChance: 0,
        critMul: 1.8,
        critBoom: 0,        // 暴击范围爆破半径
        critCdReduce: 0,    // 暴击减少技能冷却(秒)
        huntBonus: 0,       // 狂猎:每层连爪攻速提升
        killBonus: 0,       // 杀意:击杀后下一轮增伤
        killBonusReady: false,
        // 控制近战流
        freeze: 0,          // 寒霜减速概率
        knockback: 0,       // 额外击退强度
        rootChance: 0,      // 定身概率
        rootDur: 0.8,       // 定身时长(秒)
        guardDur: 0,        // 护体残影:释放后减伤持续(游戏秒)
        // 其他机制
        backhand: 0,
        markMax: 0,
        markDmg: 0,
        recycle: 0,
        skill: {
            name: '九命突袭',
            unlockLevel: ROGUE_SKILL_UNLOCK_LEVEL,
            unlockAnnounced: false,
            cd: 10,
            cdLeft: 5,
            count: 8,
            dmgMul: 1.2,
            length: 110,
            radius: 90,
            slow: 0,
            burst: 0
        }
    };
}

function rogueBaidanMods() {
    return rogueState && rogueState.baidan ? rogueState.baidan : null;
}

function rogueMaonaiMods() {
    return rogueState && rogueState.maonai ? rogueState.maonai : null;
}

// ===== 白蛋普攻：改用专属参数重建粉笔（丢弃引擎原始弹） =====
function rogueFireBaidanVolley(hero, angle, projList, mods) {
    const comboMul = hero.comboCount > 0 ? 1 + hero.comboCount * (hero.comboBonus || 0.1) : 1;
    const shots = 1 + (mods.scatter || 0);
    const perShot = shots > 1 ? 0.6 : 1;
    const burst = !!mods.burstReady;
    for (let i = 0; i < shots; i++) {
        const spread = shots > 1 ? (i - (shots - 1) / 2) * 0.17 : 0;
        const a = angle + spread;
        let dmg = Math.floor(rng() * (mods.dmgMax - mods.dmgMin + 1)) + mods.dmgMin;
        dmg = dmg * comboMul * mods.dmgMul * perShot;
        if (burst) dmg *= 1 + mods.comboBurst;
        dmg = Math.max(1, Math.round(dmg));
        const crit = rng() < mods.critChance;
        if (crit) dmg = Math.round(dmg * mods.critMul);
        projList.push({
            type: 'chalk',
            x: hero.x,
            y: hero.y,
            vx: Math.cos(a) * 5,
            vy: Math.sin(a) * 5,
            damage: dmg,
            owner: hero,
            radius: 6 * mods.radiusMul,
            color: '#fff',
            active: true,
            comboCount: hero.comboCount,
            isRogueChalk: true,
            crit: crit,
            pierceLeft: mods.pierce || 0,
            splitCount: mods.split || 0,
            splitDmg: mods.splitDmg || 0.55,
            boomLeft: mods.boomerang || 0,
            markMax: mods.markMax || 0,
            markDmg: mods.markDmg || 0,
            markAdd: 1,
            burnDps: mods.burnDps || 0,
            freezeChance: mods.freeze || 0,
            critBoom: mods.critBoom || 0,
            recycle: mods.recycle || 0
        });
    }
    if (burst) mods.burstReady = false;
}

function rogueBaidanComboHit(hero) {
    const s = rogueState;
    if (!s) return;
    const mods = s.baidan;
    hero.comboCount = Math.min(hero.maxCombo || 2, (hero.comboCount || 0) + 1);
    if (!mods) return;
    if (mods.comboBurst > 0 && hero.comboCount >= (hero.maxCombo || 2)) mods.burstReady = true;
}

function rogueBaidanComboBreak(hero) {
    const s = rogueState;
    if (!s) return;
    const mods = s.baidan;
    if ((hero.comboCount || 0) <= 0) return;
    if (mods && mods.lastWord > 0) {
        const base = Math.round(((mods.dmgMin + mods.dmgMax) / 2) * 2 * mods.lastWord);
        rogueDamageArea(hero.x, hero.y, 130, base, { source: hero });
        rogueAddEffect({ kind: 'nova', x: hero.x, y: hero.y, radius: 130, color: '#ffd166', life: 0.4, maxLife: 0.4 });
    }
    hero.comboCount = mods && mods.comboSave ? 1 : 0;
    if (mods) mods.burstReady = false;
}

// ===== 燃烧笔迹：地面持续伤害区域 =====
function rogueAddZone(x, y, radius, dps, duration) {
    const s = rogueState;
    if (!s || !s.zones) return;
    s.zones.push({
        x: x, y: y, radius: radius, dps: dps,
        left: duration, tick: 0.4,
        phase: rng() * Math.PI * 2
    });
    if (s.zones.length > 40) s.zones.splice(0, s.zones.length - 40);
}

function rogueUpdateZones(s) {
    if (!s || !s.zones || !s.zones.length) return;
    const hero = s.hero;
    for (let i = s.zones.length - 1; i >= 0; i--) {
        const zone = s.zones[i];
        zone.left -= gameSpeed * deltaTime;
        zone.phase += gameSpeed * deltaTime * 3;
        zone.tick -= gameSpeed * deltaTime;
        if (zone.tick <= 0) {
            zone.tick = 0.5;
            rogueDamageArea(zone.x, zone.y, zone.radius, Math.round(zone.dps * 0.5), { source: hero });
        }
        if (zone.left <= 0) s.zones.splice(i, 1);
    }
}

// ===== 粉笔命中钩子（render.js 调用）：返回 true 表示弹体继续飞行 =====
function rogueOnChalkHit(proj, target, result) {
    const s = rogueState;
    if (!s || !proj || !target) return false;
    if (!proj.hitSet) proj.hitSet = [];
    if (proj.hitSet.indexOf(target) >= 0) return false;
    proj.hitSet.push(target);

    // 粉笔印记
    if (proj.markMax > 0) {
        target._rogueMark = (target._rogueMark || 0) + (proj.markAdd || 1);
        // 爆炸固定在被打满印记的敌人所在位置，波及周围敌人
        if (target._rogueMark >= proj.markMax) {
            target._rogueMark = 0;
            rogueDamageArea(target.x, target.y, 92, proj.markDmg, { source: proj.owner });
            rogueAddEffect({ kind: 'blast', x: target.x, y: target.y, radius: 92, color: '#ffffff', life: 0.3, maxLife: 0.3 });
            floatingTexts.push({
                x: target.x, y: target.y - target.radius - 8, text: '印记爆炸', color: '#ffffff',
                alpha: 1, vy: -0.6, life: 0.6, initialLife: 0.6,
                currentDamage: 0, targetDamage: 0, isComplete: true
            });
        }
    }
    // 燃烧笔迹
    if (proj.burnDps > 0) rogueAddZone(target.x, target.y, 48, proj.burnDps, 3);
    // 冻结线条
    if (proj.freezeChance > 0 && rng() < proj.freezeChance) {
        target.slowMul = Math.min(target.slowMul || 1, 0.25);
        target.slowUntil = Math.max(target.slowUntil || 0, battleNow() + 1200);
    }
    // 暴击爆破
    if (proj.crit && proj.critBoom > 0) {
        rogueDamageArea(target.x, target.y, proj.critBoom, Math.round(proj.damage * 0.6), { source: proj.owner });
    }
    // 回收粉末：击杀缩减技能冷却
    if (proj.recycle > 0 && result && result.killed && rng() < proj.recycle) {
        const mods = s.baidan;
        if (mods && mods.skill) mods.skill.cdLeft = Math.max(0, mods.skill.cdLeft - 1);
    }
    // 分裂粉笔
    if (proj.splitCount > 0) {
        const ang = Math.atan2(proj.vy, proj.vx);
        for (let i = 0; i < 2; i++) {
            const a = ang + (i === 0 ? 0.6 : -0.6);
            projectiles.push({
                type: 'chalk',
                x: target.x,
                y: target.y,
                vx: Math.cos(a) * 5,
                vy: Math.sin(a) * 5,
                damage: Math.max(1, Math.round(proj.damage * proj.splitDmg)),
                owner: proj.owner,
                radius: Math.max(4, proj.radius * 0.7),
                color: '#fff',
                active: true,
                comboCount: proj.comboCount,
                isRogueChalk: true,
                crit: false,
                pierceLeft: 0,
                splitCount: 0,
                boomLeft: 0,
                markMax: 0,
                markDmg: 0,
                burnDps: proj.burnDps,
                freezeChance: proj.freezeChance,
                critBoom: 0,
                recycle: 0,
                hitSet: [target]
            });
        }
    }
    // 回旋粉笔：反弹回主人
    if (proj.boomLeft > 0) {
        proj.boomLeft--;
        proj.vx = -proj.vx;
        proj.vy = -proj.vy;
        proj.damage = Math.max(1, Math.round(proj.damage * 0.7));
        proj.returning = true;
        proj.keepComboOnMiss = true;
        return true;
    }
    // 穿透粉笔
    if (proj.pierceLeft > 0) {
        proj.pierceLeft--;
        return true;
    }
    return false;
}

// ===== 猫奶：爪痕命中钩子与连爪 =====
function roguePushClaw(hero, sx, sy, angle, length, damage, extra) {
    const proj = {
        type: 'claw',
        x: sx,
        y: sy,
        endX: sx + Math.cos(angle) * length,
        endY: sy + Math.sin(angle) * length,
        damage: damage,
        owner: hero,
        color: hero.color,
        life: 0.25,
        length: length,
        isRogueClaw: true,
        originX: sx,
        originY: sy,
        originAngle: angle
    };
    if (extra) {
        Object.keys(extra).forEach(function (key) {
            if (extra[key] !== undefined) proj[key] = extra[key];
        });
    }
    projectiles.push(proj);
    return proj;
}

function rogueOnClawHit(proj, target, result) {
    const s = rogueState;
    if (!s || !s.maonai || !proj || !target) return;
    const mods = s.maonai;
    if (!proj.hitSet) proj.hitSet = [];
    if (proj.hitSet.indexOf(target) >= 0) return;
    proj.hitSet.push(target);

    const hero = s.hero;
    // 连爪叠加（同一轮爪击只叠 1 层）
    if (hero && proj.owner === hero && hero.hp > 0) {
        hero._clawVolleyHit = true;
        const now = battleNow();
        if (!hero._clawComboTick || now - hero._clawComboTick > 80) {
            hero._clawComboTick = now;
            hero.clawCombo = Math.min(mods.comboMax, (hero.clawCombo || 0) + 1);
        }
        if (mods.comboBurst > 0 && hero.clawCombo >= mods.comboMax) mods.burstReady = true;
    }
    // 猎物印记：爆炸固定在被打满印记的敌人位置
    if (mods.markMax > 0) {
        target._rogueMark = (target._rogueMark || 0) + 1;
        if (target._rogueMark >= mods.markMax) {
            target._rogueMark = 0;
            rogueDamageArea(target.x, target.y, 88, mods.markDmg, { source: proj.owner });
            rogueAddEffect({ kind: 'blast', x: target.x, y: target.y, radius: 88, color: '#ffd6e7', life: 0.3, maxLife: 0.3 });
            floatingTexts.push({
                x: target.x, y: target.y - target.radius - 8, text: '印记爆炸', color: '#ffd6e7',
                alpha: 1, vy: -0.6, life: 0.6, initialLife: 0.6,
                currentDamage: 0, targetDamage: 0, isComplete: true
            });
        }
    }
    // 出血：可叠层；满层引爆
    if (mods.tear > 0) {
        const cap = mods.bleedMax > 0 ? mods.bleedMax : 1;
        target._rogueBleed = Math.min(cap, (target._rogueBleed || 0) + 1);
        const dps = mods.tear * (mods.bleedMul || 1) * target._rogueBleed;
        target.burnDps = Math.max(target.burnDps || 0, dps);
        target.burnUntil = Math.max(target.burnUntil || 0, battleNow() + 2200);
        target._rogueBleedSrc = proj.owner;
        if (mods.bleedDetonate > 0 && cap > 0 && target._rogueBleed >= cap) {
            target._rogueBleed = 0;
            target.burnDps = 0;
            rogueDamageArea(target.x, target.y, 92, Math.round(mods.bleedDetonate), { source: proj.owner });
            rogueAddEffect({ kind: 'blast', x: target.x, y: target.y, radius: 92, color: '#c0392b', life: 0.3, maxLife: 0.3 });
        }
    }
    // 寒霜利爪：减速
    if (mods.freeze > 0 && rng() < mods.freeze) {
        target.slowMul = Math.min(target.slowMul || 1, 0.55);
        target.slowUntil = Math.max(target.slowUntil || 0, battleNow() + 1200);
        target._ctrlSource = proj.owner;
    }
    // 定身撕裂：概率短暂定身
    if (mods.rootChance > 0 && rng() < mods.rootChance) {
        target.slowMul = Math.min(target.slowMul || 1, 0.02);
        target.slowUntil = Math.max(target.slowUntil || 0, battleNow() + (mods.rootDur || 0.8) * 1000);
        target._ctrlSource = proj.owner;
    }
    // 暴击爆破
    if (proj.crit && mods.critBoom > 0) {
        rogueDamageArea(target.x, target.y, mods.critBoom, Math.round(proj.damage * 0.6), { source: proj.owner });
    }
    // 连续追击：暴击减少技能冷却
    if (proj.crit && mods.critCdReduce > 0) {
        mods.skill.cdLeft = Math.max(0, mods.skill.cdLeft - mods.critCdReduce);
    }
    // 回爪：首次命中后反向再划一道
    if (mods.backhand > 0 && !proj.backhandDone) {
        proj.backhandDone = true;
        const backAngle = Math.atan2(proj.originY - proj.endY, proj.originX - proj.endX);
        roguePushClaw(proj.owner, proj.endX, proj.endY, backAngle, proj.length,
            Math.max(1, Math.round(proj.damage * 0.6)), { backhandDone: true, slowOnHit: proj.slowOnHit });
    }
    // 击杀：杀意 / 伤口扩散 / 回收
    if (result && result.killed) {
        if (mods.killBonus > 0) mods.killBonusReady = true;
        // 九命突袭：技能爪痕每击杀一个敌人回复 20 生命
        if (proj.fromSkill && hero && hero.hp > 0 && hero.hp < hero.maxHp) {
            const heal = Math.min(20, hero.maxHp - hero.hp);
            hero.hp += heal;
            if (typeof showDamageText === 'function') showDamageText(hero, -heal, hero);
        }
        if (mods.recycle > 0 && rng() < mods.recycle) {
            mods.skill.cdLeft = Math.max(0, mods.skill.cdLeft - 1);
        }
        if (mods.bleedSpread > 0 && (target._rogueBleed || 0) > 0) {
            const stacks = target._rogueBleed;
            const dps = mods.tear * (mods.bleedMul || 1) * stacks;
            for (let i = 0; i < characters.length; i++) {
                const c = characters[i];
                if (!c || c === target || c.hp <= 0) continue;
                if (proj.owner && c.team === proj.owner.team) continue;
                if (Math.hypot(c.x - target.x, c.y - target.y) <= mods.bleedSpread) {
                    c._rogueBleed = Math.max(c._rogueBleed || 0, stacks);
                    c.burnDps = Math.max(c.burnDps || 0, dps);
                    c.burnUntil = Math.max(c.burnUntil || 0, battleNow() + 2200);
                }
            }
        }
    }
}

function rogueMaonaiComboBreak(hero) {
    const s = rogueState;
    if (!s) return;
    const mods = s.maonai;
    if ((hero.clawCombo || 0) <= 0) return;
    if (mods && mods.lastWord > 0) {
        const base = Math.round((hero.baseClawDamage || 40) * 3 * mods.lastWord);
        rogueDamageArea(hero.x, hero.y, 120, base, { source: hero });
        rogueAddEffect({ kind: 'nova', x: hero.x, y: hero.y, radius: 120, color: '#ffb3d1', life: 0.4, maxLife: 0.4 });
    }
    hero.clawCombo = mods && mods.comboSave ? 1 : 0;
    if (mods) mods.burstReady = false;
}

// ===== 主动技能：粉笔风暴 / 九命突袭 =====
function rogueCastBaidanSkill(s, hero) {
    const mods = s.baidan;
    if (!mods) return false;
    const sk = mods.skill;
    const count = Math.max(4, Math.round(sk.count));
    const base = ((mods.dmgMin + mods.dmgMax) / 2) * sk.dmgMul * mods.dmgMul;
    for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + rng() * 0.08;
        let dmg = Math.round(base * (0.9 + rng() * 0.2));
        const crit = rng() < mods.critChance;
        if (crit) dmg = Math.round(dmg * mods.critMul);
        projectiles.push({
            type: 'chalk',
            x: hero.x,
            y: hero.y,
            vx: Math.cos(a) * 5.4,
            vy: Math.sin(a) * 5.4,
            damage: Math.max(1, dmg),
            owner: hero,
            radius: sk.radius,
            color: '#f4f8ff',
            active: true,
            comboCount: hero.comboCount,
            isRogueChalk: true,
            crit: crit,
            pierceLeft: sk.pierce,
            splitCount: 0,
            boomLeft: 0,
            markMax: sk.mark > 0 ? 4 : 0,
            markDmg: sk.mark,
            markAdd: 2,
            burnDps: 0,
            freezeChance: mods.freeze,
            critBoom: mods.critBoom,
            recycle: mods.recycle
        });
    }
    if (sk.burst > 0) rogueDamageArea(hero.x, hero.y, 130, sk.burst, { source: hero });
    rogueAddEffect({ kind: 'nova', x: hero.x, y: hero.y, radius: 120, color: '#cfe4ff', life: 0.45, maxLife: 0.45 });
    floatingTexts.push({
        x: hero.x, y: hero.y - hero.radius - 16, text: '粉笔风暴！', color: '#ffffff',
        alpha: 1, vy: -0.6, life: 1.0, initialLife: 1.0, currentDamage: 0, targetDamage: 0, isComplete: true
    });
    return true;
}

function rogueCastMaonaiSkill(s, hero) {
    const mods = s.maonai;
    if (!mods) return false;
    let target = null;
    let best = Infinity;
    for (let i = 0; i < characters.length; i++) {
        const c = characters[i];
        if (!c || c.team !== 'blue' || c.hp <= 0) continue;
        const d = Math.hypot(c.x - hero.x, c.y - hero.y);
        if (d < best) { best = d; target = c; }
    }
    if (!target) return false;
    const sk = mods.skill;
    const ang = Math.atan2(target.y - hero.y, target.x - hero.x);
    const dash = Math.max(0, Math.min(240, best - 50));
    hero.x += Math.cos(ang) * dash;
    hero.y += Math.sin(ang) * dash;
    clampToBounds(hero);
    const comboMul = 1 + (hero.clawCombo || 0) * mods.comboBonus;
    const base = Math.round((hero.baseClawDamage || 40) * comboMul * mods.dmgMul * sk.dmgMul);
    const count = Math.max(4, Math.round(sk.count));
    for (let i = 0; i < count; i++) {
        const a = ang + (Math.PI * 2 * i) / count;
        roguePushClaw(hero, hero.x, hero.y, a, sk.length, base, {
            slowOnHit: sk.slow > 0 ? 1200 : 0,
            fromSkill: true
        });
    }
    if (sk.burst > 0) rogueDamageArea(hero.x, hero.y, sk.radius, sk.burst, { source: hero });
    rogueAddEffect({ kind: 'nova', x: hero.x, y: hero.y, radius: sk.radius, color: '#ffd6e7', life: 0.4, maxLife: 0.4 });
    floatingTexts.push({
        x: hero.x, y: hero.y - hero.radius - 16, text: '九命突袭！', color: '#ffd6e7',
        alpha: 1, vy: -0.6, life: 1.0, initialLife: 1.0, currentDamage: 0, targetDamage: 0, isComplete: true
    });
    return true;
}

// 主动技能是否已解锁（unlockLevel <= 0 表示开局即拥有）
function rogueSkillUnlocked(s) {
    const mods = s ? (s.baidan || s.maonai || s.maba) : null;
    if (!mods || !mods.skill) return false;
    const need = mods.skill.unlockLevel || 0;
    return need <= 0 || s.level >= need;
}

function rogueUpdateHeroSkill(s, hero) {
    const mods = s.baidan || s.maonai || s.maba;
    if (!mods || !mods.skill) return;
    const sk = mods.skill;
    if (!rogueSkillUnlocked(s)) {
        sk.cdLeft = 0;
        return;
    }
    // 达成等级后播一次解锁提示
    if (!sk.unlockAnnounced) {
        sk.unlockAnnounced = true;
        sk.cdLeft = 0.8;
        rogueShowBanner('技能解锁 · ' + sk.name, '主动技能已可自动释放', true);
        rogueRenderLoadout();
        rogueUpdateSkillBar();
        return;
    }
    if (sk.cdLeft > 0) {
        sk.cdLeft = Math.max(0, sk.cdLeft - gameSpeed * deltaTime);
        return;
    }
    let casted = false;
    if (s.baidan) casted = rogueCastBaidanSkill(s, hero);
    else if (s.maonai) casted = rogueCastMaonaiSkill(s, hero);
    else if (s.maba) casted = rogueCastMabaSkill(s, hero);
    sk.cdLeft = casted ? sk.cd : 0.6;
}

function rogueSkillStateText(s) {
    const mods = s.baidan || s.maonai || s.maba;
    if (!mods || !mods.skill) return '—';
    const sk = mods.skill;
    if (!rogueSkillUnlocked(s)) return sk.name + ' · Lv.' + sk.unlockLevel + ' 解锁';
    if (sk.cdLeft <= 0) return sk.name + ' · 就绪';
    return sk.name + ' · ' + sk.cdLeft.toFixed(1) + 's';
}

// ===== 升级池兜底卡：只留 2 张通用生存，避免脸黑时毫无防御手段 =====
const ROGUE_GENERIC_CARDS = [
    {
        id: 'gen_shell', name: '加固外壳', tag: '兜底', desc: '最大生命 +12%，受到伤害 -3%（最多 5 层）', max: 5,
        apply: function (hero, state) {
            rogueHeroMaxHpUp(hero, 1.12, 0.12);
            if (state) state.incomingMul *= 0.97;
        }
    },
    {
        id: 'gen_heal', name: '紧急补给', tag: '兜底', desc: '立即回复 30% 最大生命（最多 5 层）', max: 5,
        apply: function (hero) {
            if (!hero || !(hero.maxHp > 0)) return;
            hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.3));
        }
    }
];

// ===== 白蛋 / 猫奶专属卡池：只强化本角色的普攻与主动技能 =====
const ROGUE_HERO_CARDS = {
    BAIDAN: [
        { id: 'bd_dmg', name: '粉笔强化', tag: '基础', line: 'attack', desc: '粉笔伤害 +10%',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.dmgMul *= 1.10; } },
        { id: 'bd_quick', name: '快速书写', tag: '基础', line: 'attack', desc: '攻击间隔 -9%',
            apply: function (hero) { if (hero) hero.attackInterval = Math.max(200, Math.round(hero.attackInterval * 0.91)); } },
        { id: 'bd_thick', name: '加粗笔迹', tag: '基础', line: 'attack', desc: '粉笔体积 +20%，伤害 +4%',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) { m.radiusMul *= 1.2; m.dmgMul *= 1.04; } } },
        { id: 'bd_aim', name: '精准投掷', tag: '基础', line: 'attack', desc: '暴击率 +8%（暴击造成 180% 伤害）',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.critChance = Math.min(0.65, m.critChance + 0.08); } },
        { id: 'bd_range', name: '强化粉笔', tag: '基础', line: 'attack', desc: '粉笔伤害区间下限 +10、上限 +15',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) { m.dmgMin += 10; m.dmgMax += 15; } } },

        { id: 'bd_combo_max', name: '连续书写', tag: '连击', line: 'attack', max: 6, desc: '连击上限 +1',
            apply: function (hero) { if (hero) hero.maxCombo = Math.min(9, (hero.maxCombo || 2) + 1); } },
        { id: 'bd_combo_bonus', name: '热手状态', tag: '连击', line: 'attack', max: 6, desc: '每层连击加成 +5%',
            apply: function (hero) { if (hero) hero.comboBonus = (hero.comboBonus || 0.1) + 0.05; } },
        { id: 'bd_combo_burst', name: '连击爆发', tag: '连击', line: 'attack', max: 4, desc: '满连击时下一发 +50%（再叠 +25%）',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.comboBurst += (m.comboBurst ? 0.25 : 0.5); } },
        { id: 'bd_combo_save', name: '失误补救', tag: '连击', line: 'attack', max: 1, desc: '连击中断时保留 1 层',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.comboSave = true; } },

        { id: 'bd_split', name: '分裂粉笔', tag: '形态', line: 'attack', max: 3, desc: '命中时分裂出 2 枚小粉笔（55% 伤害）',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) { m.split += (m.split ? 1 : 2); m.splitDmg = Math.min(0.85, m.splitDmg + 0.05); } } },
        { id: 'bd_pierce', name: '穿透粉笔', tag: '形态', line: 'attack', max: 3, desc: '粉笔额外穿透 1 名敌人',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.pierce += 1; } },
        { id: 'bd_boomerang', name: '回旋粉笔', tag: '形态', line: 'attack', max: 2, desc: '命中后折返回主人，返程造成 70% 伤害',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.boomerang += 1; } },
        { id: 'bd_scatter', name: '散射书写', tag: '形态', line: 'attack', max: 4, desc: '每轮多 1 枚粉笔，单发伤害降至 60%',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.scatter += 1; } },
        { id: 'bd_heavy', name: '重型粉笔', tag: '形态', line: 'attack', max: 3, desc: '攻击间隔 +18%，伤害 +45%，体积 +25%',
            apply: function (hero, state) {
                const m = rogueBaidanMods();
                if (!m || !hero) return;
                hero.attackInterval = Math.round(hero.attackInterval * 1.18);
                m.dmgMul *= 1.45;
                m.radiusMul *= 1.25;
            } },

        { id: 'bd_mark', name: '粉笔印记', tag: '机制', line: 'attack', max: 5, desc: '命中叠印记，满 4 层爆炸',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) { if (!m.markMax) { m.markMax = 4; m.markDmg = 80; } else m.markDmg = Math.round(m.markDmg * 1.5); } } },
        { id: 'bd_burn', name: '燃烧笔迹', tag: '机制', line: 'attack', max: 4, desc: '命中留下燃烧区域，3 秒持续掉血',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.burnDps = m.burnDps ? Math.round(m.burnDps * 1.6) : 14; } },
        { id: 'bd_freeze', name: '冻结线条', tag: '机制', line: 'attack', max: 3, desc: '命中时 22% 概率冻结目标（减速 75%）',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.freeze = Math.min(0.6, m.freeze + 0.22); } },
        { id: 'bd_critboom', name: '暴击爆破', tag: '机制', line: 'attack', max: 3, desc: '暴击时对周围造成 60% 范围伤害',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.critBoom = Math.min(200, (m.critBoom || 50) + 30); } },
        { id: 'bd_recycle', name: '回收粉末', tag: '机制', line: 'attack', max: 2, desc: '击杀时 25% 概率让技能冷却 -1 秒',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.recycle = Math.min(0.6, m.recycle + 0.25); } },
        { id: 'bd_lastword', name: '最后一笔', tag: '机制', line: 'attack', max: 3, desc: '连击中断时对身周造成范围伤害',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.lastWord = m.lastWord ? m.lastWord * 1.6 : 1; } },

        { id: 'bd_sk_cd', name: '风暴蓄能', tag: '技能', line: 'skill', max: 5, desc: '粉笔风暴冷却 -12%',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.skill.cd = Math.max(3, m.skill.cd * 0.88); } },
        { id: 'bd_sk_count', name: '风暴增量', tag: '技能', line: 'skill', max: 5, desc: '粉笔风暴每轮多 2 枚粉笔',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.skill.count += 2; } },
        { id: 'bd_sk_dmg', name: '风暴强化', tag: '技能', line: 'skill', desc: '粉笔风暴伤害 +18%',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.skill.dmgMul *= 1.18; } },
        { id: 'bd_sk_size', name: '风暴扩散', tag: '技能', line: 'skill', max: 4, desc: '粉笔风暴弹体 +25%',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.skill.radius *= 1.25; } },
        { id: 'bd_sk_pierce', name: '风暴穿透', tag: '技能', line: 'skill', max: 3, desc: '粉笔风暴穿透 +1 名敌人',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.skill.pierce += 1; } },
        { id: 'bd_sk_mark', name: '风暴印记', tag: '技能', line: 'skill', max: 3, desc: '粉笔风暴每发叠 2 层印记并引爆',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.skill.mark = m.skill.mark ? Math.round(m.skill.mark * 1.6) : 70; } },
        { id: 'bd_sk_burst', name: '风暴余波', tag: '技能', line: 'skill', max: 3, desc: '释放时对身周造成额外范围伤害',
            apply: function (hero, state) { const m = rogueBaidanMods(); if (m) m.skill.burst = m.skill.burst ? Math.round(m.skill.burst * 1.6) : 60; } }
    ],
    MAONAI: [
        // ===== 基础强化 =====
        { id: 'mn_dmg', name: '锋利爪刃', tag: '基础', line: 'attack', max: 6, desc: '爪击伤害 +10%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.dmgMul *= 1.10; } },
        { id: 'mn_sharp', name: '强化利爪', tag: '基础', line: 'attack', max: 5, desc: '爪击基础伤害 +8',
            apply: function (hero) { if (hero) hero.baseClawDamage = (hero.baseClawDamage || 40) + 8; } },
        { id: 'mn_quick', name: '迅捷挥击', tag: '基础', line: 'attack', max: 5, desc: '攻击间隔 -8%',
            apply: function (hero) { if (hero && Number.isFinite(hero.attackInterval)) hero.attackInterval = Math.max(150, Math.round(hero.attackInterval * 0.92)); } },
        { id: 'mn_wide', name: '扩大爪痕', tag: '基础', line: 'attack', max: 4, desc: '爪痕宽度 +25%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.widthMul *= 1.25; } },
        { id: 'mn_long', name: '延长爪痕', tag: '基础', line: 'attack', max: 4, desc: '爪痕长度 +15%，射程 +8%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.lenMul *= 1.15; if (hero && Number.isFinite(hero.attackRange)) hero.attackRange *= 1.08; } },
        { id: 'mn_rage', name: '狂暴撕裂', tag: '基础', line: 'attack', max: 3, desc: '攻击间隔 -15%，但爪击伤害 -8%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (!m || !hero) return; hero.attackInterval = Math.max(150, Math.round(hero.attackInterval * 0.85)); m.dmgMul *= 0.92; } },

        // ===== 多重爪痕流 =====
        { id: 'mn_extra', name: '四道爪痕', tag: '多重', line: 'attack', max: 4, desc: '每轮多 1 道爪痕',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.extraClaws += 1; } },
        { id: 'mn_dense', name: '密集挥击', tag: '多重', line: 'attack', max: 3, desc: '爪痕之间间距缩小 20%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.spreadMul *= 0.8; } },
        { id: 'mn_fan', name: '扇形扩散', tag: '多重', line: 'attack', max: 3, desc: '扇形张角 +8°',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.fan += 1; } },
        { id: 'mn_cross', name: '交错爪痕', tag: '多重', line: 'attack', max: 1, desc: '每轮额外生成一组镜像交叉爪痕',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.cross = 1; } },
        { id: 'mn_ghost', name: '残影利爪', tag: '多重', line: 'attack', max: 1, desc: '攻击结束后追加一轮 55% 伤害的残影爪',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.afterimage = 1; } },
        { id: 'mn_double', name: '双重挥击', tag: '多重', line: 'attack', max: 3, desc: '有 25% 概率连续释放两轮爪痕',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.doubleChance = Math.min(0.75, m.doubleChance + 0.25); } },

        // ===== 出血流 =====
        { id: 'mn_bleed', name: '流血爪痕', tag: '出血', line: 'attack', max: 4, mechanicUnlock: true, desc: '命中附加流血（2 秒内持续掉血）',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.tear = m.tear ? Math.round(m.tear * 1.4) : 8; } },
        { id: 'mn_wound', name: '伤口加深', tag: '出血', line: 'attack', max: 4, requires: 'mn_bleed', desc: '流血可多叠 1 层',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (!m) return; if (!m.tear) m.tear = 6; m.bleedMax += 1; } },
        { id: 'mn_bleedmul', name: '撕裂伤口', tag: '出血', line: 'attack', max: 4, requires: 'mn_bleed', desc: '流血伤害 +25%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.bleedMul *= 1.25; } },
        { id: 'mn_spread', name: '伤口扩散', tag: '出血', line: 'attack', max: 1, requires: 'mn_bleed', desc: '流血敌人死亡时，把流血传给周围敌人',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.bleedSpread = 110; } },
        { id: 'mn_detonate', name: '致命撕裂', tag: '出血', line: 'attack', max: 3, requires: 'mn_bleed', desc: '流血满层时引爆造成范围伤害',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (!m) return; if (!m.tear) m.tear = 6; if (!m.bleedMax) m.bleedMax = 2; m.bleedDetonate = m.bleedDetonate ? Math.round(m.bleedDetonate * 1.5) : 60; } },

        // ===== 暴击连斩流 =====
        { id: 'mn_crit', name: '锋利直觉', tag: '暴击', line: 'attack', max: 6, desc: '暴击率 +8%（暴击造成 180% 伤害）',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.critChance = Math.min(0.85, m.critChance + 0.08); } },
        { id: 'mn_critdmg', name: '致命爪痕', tag: '暴击', line: 'attack', max: 4, desc: '暴击伤害 +30%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.critMul += 0.3; } },
        { id: 'mn_critcd', name: '连续追击', tag: '暴击', line: 'attack', max: 4, desc: '暴击后技能冷却 -0.5 秒',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.critCdReduce += 0.5; } },
        { id: 'mn_hunt', name: '狂猎', tag: '暴击', line: 'attack', max: 4, desc: '每层连爪额外提升攻速 3%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.huntBonus += 0.03; } },
        { id: 'mn_critboom', name: '暴击扩散', tag: '暴击', line: 'attack', max: 3, desc: '暴击时对周围造成范围伤害',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.critBoom = m.critBoom ? m.critBoom + 40 : 80; } },
        { id: 'mn_kill', name: '杀意爆发', tag: '暴击', line: 'attack', max: 3, desc: '击杀后下一轮爪痕伤害 +15%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.killBonus += 0.15; } },

        // ===== 控制近战流 =====
        { id: 'mn_knock', name: '震荡爪痕', tag: '控制', line: 'attack', max: 3, desc: '命中击退强度 +1.5',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.knockback += 1.5; } },
        { id: 'mn_frost', name: '寒霜利爪', tag: '控制', line: 'attack', max: 3, desc: '命中 25% 概率减速目标',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.freeze = Math.min(0.75, m.freeze + 0.25); } },
        { id: 'mn_root', name: '定身撕裂', tag: '控制', line: 'attack', max: 3, desc: '命中 20% 概率短暂定身',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (!m) return; m.rootChance = Math.min(0.6, m.rootChance + 0.2); m.rootDur = Math.max(m.rootDur || 0.8, 0.8); } },
        { id: 'mn_guard', name: '护体残影', tag: '控制', line: 'attack', max: 3, desc: '每次释放爪痕后获得约 2 秒减伤',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.guardDur = (m.guardDur || 0) + 2; } },

        // ===== 主动技能：九命突袭（Lv.10 解锁） =====
        { id: 'mn_sk_cd', name: '突袭本能', tag: '技能', line: 'skill', max: 5, desc: '九命突袭冷却 -12%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.skill.cd = Math.max(3.5, m.skill.cd * 0.88); } },
        { id: 'mn_sk_count', name: '九命爪', tag: '技能', line: 'skill', max: 5, desc: '突袭爪痕 +2 道',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.skill.count += 2; } },
        { id: 'mn_sk_dmg', name: '突袭强化', tag: '技能', line: 'skill', desc: '突袭伤害 +18%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.skill.dmgMul *= 1.18; } },
        { id: 'mn_sk_range', name: '突袭延伸', tag: '技能', line: 'skill', max: 4, desc: '突袭爪痕长度 +12%',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.skill.length *= 1.12; } },
        { id: 'mn_sk_slow', name: '突袭减速', tag: '技能', line: 'skill', max: 3, desc: '突袭爪痕命中减速',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.skill.slow = m.skill.slow ? Math.min(0.7, m.skill.slow + 0.15) : 0.4; } },
        { id: 'mn_sk_burst', name: '突袭冲击', tag: '技能', line: 'skill', max: 3, desc: '突袭落点造成范围伤害',
            apply: function (hero, state) { const m = rogueMaonaiMods(); if (m) m.skill.burst = m.skill.burst ? Math.round(m.skill.burst * 1.6) : 50; } }
    ]
};

// ===== 机制强化：解锁某个机制后，从不同方向强化它（替代原来的“同效果重复叠加”）=====
const ROGUE_MECH_ENHANCE = {
    bd_mark: [
        { id: 'bd_mark_dmg', name: '印记·强爆', tag: '机制强化', max: 4, desc: '印记爆炸伤害 +60%',
            apply: function () { const m = rogueBaidanMods(); if (m && m.markDmg) m.markDmg = Math.round(m.markDmg * 1.6); } },
        { id: 'bd_mark_fast', name: '印记·速叠', tag: '机制强化', max: 1, desc: '印记满层需求 -1（最低 2 层）',
            apply: function () { const m = rogueBaidanMods(); if (m && m.markMax) m.markMax = Math.max(2, m.markMax - 1); } }
    ],
    bd_burn: [
        { id: 'bd_burn_dmg', name: '燃烧·增伤', tag: '机制强化', max: 4, desc: '燃烧每秒伤害 +60%',
            apply: function () { const m = rogueBaidanMods(); if (m && m.burnDps) m.burnDps = Math.round(m.burnDps * 1.6); } }
    ],
    bd_freeze: [
        { id: 'bd_freeze_rate', name: '冻结·高频', tag: '机制强化', max: 3, desc: '冻结概率 +20%',
            apply: function () { const m = rogueBaidanMods(); if (m) m.freeze = Math.min(0.85, m.freeze + 0.2); } }
    ],
    bd_critboom: [
        { id: 'bd_critboom_range', name: '爆破·扩散', tag: '机制强化', max: 3, desc: '暴击爆破半径 +40',
            apply: function () { const m = rogueBaidanMods(); if (m) m.critBoom = Math.min(240, (m.critBoom || 50) + 40); } }
    ],
    bd_recycle: [
        { id: 'bd_recycle_rate', name: '回收·高频', tag: '机制强化', max: 2, desc: '击杀减 CD 概率 +25%',
            apply: function () { const m = rogueBaidanMods(); if (m) m.recycle = Math.min(0.8, m.recycle + 0.25); } }
    ],
    bd_lastword: [
        { id: 'bd_lastword_dmg', name: '最后一笔·威能', tag: '机制强化', max: 3, desc: '连击中断范围伤害 +60%',
            apply: function () { const m = rogueBaidanMods(); if (m) m.lastWord = m.lastWord ? m.lastWord * 1.6 : 1; } }
    ]
};

// ===== 强化池 =====
// 升级池：只出当前角色的专属强化（普攻线 / 技能线），不放泛用强化卡
function roguePassivePool(heroKey) {
    const pool = [];

    // 白蛋 / 猫奶：完整专属卡池（普攻五类 + 主动技能线）+ 2 张兜底生存卡
    const heroCards = ROGUE_HERO_CARDS[heroKey];
    if (heroCards) {
        const skillLocked = !rogueSkillUnlocked(rogueState);
        const tally = (rogueState && rogueState.upgradeTally) ? rogueState.upgradeTally : {};
        heroCards.forEach(function (card) {
            // 技能未解锁前，技能强化卡不进池
            if (skillLocked && card.tag === '技能') return;
            // 机制词条：选一次即从候选池移除，改为出现对应的「机制强化」卡
            if (card.tag === '机制' || card.mechanicUnlock) {
                const taken = (tally[card.id] || 0) > 0;
                if (!taken) {
                    pool.push({
                        id: card.id,
                        name: card.name,
                        desc: card.desc,
                        tag: '机制',
                        heroPick: true,
                        heroLine: card.line === 'skill' ? 'skill' : 'attack',
                        max: 1,
                        apply: card.apply
                    });
                    return;
                }
                // 已解锁：改为从不同方向强化同一机制的多个强化卡
                const enh = ROGUE_MECH_ENHANCE[card.id] || [];
                enh.forEach(function (e) {
                    pool.push({
                        id: e.id,
                        name: e.name,
                        desc: e.desc,
                        tag: e.tag || '机制强化',
                        heroPick: true,
                        heroLine: card.line === 'skill' ? 'skill' : 'attack',
                        max: e.max,
                        apply: e.apply
                    });
                });
                return;
            }
            // 机制强化/派生卡需先解锁对应机制才进池
            if (card.requires && !((tally[card.requires] || 0) > 0)) return;
            pool.push({
                id: card.id,
                name: card.name,
                desc: card.desc,
                tag: card.tag,
                heroPick: true,
                heroLine: card.line === 'skill' ? 'skill' : 'attack',
                max: card.max,
                apply: card.apply
            });
        });
        ROGUE_GENERIC_CARDS.forEach(function (card) {
            pool.push({
                id: card.id,
                name: card.name,
                desc: card.desc,
                tag: card.tag,
                heroPick: true,
                max: card.max,
                apply: card.apply
            });
        });
        return pool;
    }

    // 旧版两职业各 2 条专属强化：保留给尚未补齐 6 条的角色占位
    const heroExtras = ROGUE_HERO_UPGRADES[heroKey];
    if (heroExtras) {
        heroExtras.forEach(function (up) {
            pool.push({
                id: up.id,
                name: up.name,
                desc: up.desc,
                tag: '专属',
                heroPick: true,
                apply: up.apply
            });
        });
    }
    const heroPack = ROGUE_HERO_EXTRAS[heroKey];
    if (heroPack) {
        heroPack.picks.forEach(function (pick) {
            pool.push({
                id: pick.id,
                name: pick.name,
                desc: rogueFxDesc(pick.fx),
                tag: pick.line === 'skill' ? '技能' : '普攻',
                heroPick: true,
                heroLine: pick.line,
                apply: function (hero, state) { rogueApplyFx(hero, state, pick.fx); }
            });
        });
    }

    return pool;
}

// 已取消所有进化卡：保留函数签名，返回空列表（升级池不再产出任何进化）
function rogueHeroEvolutions(heroKey) {
    return [];
}

// 完整升级池：角色专属强化 + 专属进化
function rogueUpgradePool(heroKey) {
    const s = rogueState;
    const pool = roguePassivePool(heroKey);
    if (!s) return pool;

    // 专属进化：专属强化累计到门槛后出现，每条整局只能获得一次
    rogueHeroEvolutions(heroKey).forEach(function (evo) {
        if (s.heroPicks < (evo.need || 3)) return;
        if (s.heroEvolutions.indexOf(evo.id) >= 0) return;
        pool.push({
            id: evo.id,
            name: evo.name,
            desc: (evo.desc || rogueFxDesc(evo.fx)) + '（专属强化累计 ' + s.heroPicks + ' 次解锁）',
            tag: '专属进化',
            isEvo: true,
            max: 1,
            apply: function (hero, state) {
                state.heroEvolutions.push(evo.id);
                if (typeof evo.apply === 'function') evo.apply(hero, state);
                else rogueApplyFx(hero, state, evo.fx);
                rogueRenderLoadout();
            }
        });
    });

    return pool;
}

function roguePickChoices() {
    const s = rogueState;
    const pool = rogueUpgradePool(s.heroKey).filter(function (up) {
        if (!up.max) return true;
        return (s.upgradeTally[up.id] || 0) < up.max;
    });
    // 专属进化一旦解锁就固定占一个候选位，避免被随机刷掉
    let evoCard = null;
    const bag = pool.filter(function (up) {
        if (up.isEvo && !evoCard) {
            evoCard = up;
            return false;
        }
        return true;
    });
    for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
    }
    const picks = bag.slice(0, evoCard ? 2 : 3);
    if (evoCard) picks.unshift(evoCard);
    return picks;
}

function rogueRenderChoices() {
    const s = rogueState;
    if (!s) return;
    const grid = document.getElementById('rogueRewardGrid');
    if (grid) {
        grid.innerHTML = s.choices.map(function (up, index) {
            const tag = up.tag
                ? '<span class="rogue-upgrade-tag">' + up.tag + '</span>'
                : '<span class="rogue-upgrade-tag passive">被动</span>';
            return '<button class="rogue-upgrade-choice" type="button" onclick="roguePickUpgrade(' + index + ')">'
                + '<span class="rogue-upgrade-index">' + (index + 1) + '</span>'
                + tag
                + '<span class="rogue-upgrade-name">' + up.name + '</span>'
                + '<span class="rogue-upgrade-desc">' + up.desc + '</span>'
                + '</button>';
        }).join('');
    }
    const sub = document.getElementById('rogueRewardSub');
    if (sub) {
        sub.textContent = s.pendingLevelUps > 1
            ? '升级奖励 · Lv.' + s.level + ' · 还有 ' + s.pendingLevelUps + ' 次选择'
            : '升级奖励 · Lv.' + s.level + ' · 按 1 / 2 / 3 快速选择 · R 刷新';
    }
    const rb = document.getElementById('rogueRerollBtn');
    if (rb) {
        const can = (s.gold || 0) >= 20;
        rb.disabled = !can;
        rb.textContent = '刷新 (20 金币)' + (can ? '' : ' · 金币不足');
    }
}

// 刷新升级候选：每次消耗 20 金币，可连刷；金币不足不可用
function rogueRerollChoices() {
    const s = rogueState;
    if (!s || s.phase !== 'reward') return;
    if ((s.gold || 0) < 20) return;
    s.gold -= 20;
    s.choices = roguePickChoices();
    rogueRenderChoices();
    rogueUpdateHud();
}

function rogueOpenReward() {
    const s = rogueState;
    if (!s) return;
    s.phase = 'reward';
    isPaused = true;
    s.choices = roguePickChoices();
    rogueRenderChoices();
    const overlay = document.getElementById('rogueRewardOverlay');
    if (overlay) overlay.style.display = 'flex';
    rogueSetPhaseText('强化选择');
    rogueUpdateHud();
}

function roguePickUpgrade(index) {
    const s = rogueState;
    if (!s || s.phase !== 'reward') return;
    const up = s.choices[index];
    if (!up) return;
    s.upgradeTally[up.id] = (s.upgradeTally[up.id] || 0) + 1;
    if (typeof up.apply === 'function') up.apply(s.hero, s);
    if (up.heroPick) {
        s.heroPicks++;
        if (up.heroLine === 'skill') s.heroSkillPicks++;
        else if (up.heroLine === 'attack') s.heroAttackPicks++;
    }
    s.upgradeLog.push(up.name);
    s.upgradeCount++;
    s.pendingLevelUps = Math.max(0, s.pendingLevelUps - 1);
    rogueRenderUpgradeList();
    rogueRenderLoadout();
    rogueUpdateHud();

    if (s.pendingLevelUps > 0) {
        s.choices = roguePickChoices();
        rogueRenderChoices();
        return;
    }
    const overlay = document.getElementById('rogueRewardOverlay');
    if (overlay) overlay.style.display = 'none';
    s.phase = 'fight';
    isPaused = false;
    rogueSetPhaseText('战斗中');
}

// ===== 经验与等级 =====
// 马八 Lv10 主动技能：万马归一
// 不再吸收分身；立即补满分身并进入 8 秒「归一」状态（攻速/伤害/弹幕强化）
function rogueCastMabaSkill(s, hero) {
    if (!hero) return false;
    const mods = (s.maba && s.maba.skill) || {};
    const now = battleNow();

    // 补满分身
    if (hero.canSplit !== false) {
        for (let i = (hero.splits || []).length; i < (hero.maxSplits || 0); i++) {
            hero.lastSplitTime = -1e9;
            try { hero.split(floatingTexts); } catch (err) { break; }
        }
    }

    // 归一状态
    const dur = 8000 / gameSpeed;
    hero._mabaUnityUntil = now + dur;
    hero._mabaUnityAtk = 1.5 * (mods.rateBonus ? 1.2 : 1);
    hero._mabaUnityDmg = 1.4 * (1 + (mods.dmgBonus || 0));
    hero._mabaUnityBullets = 0;
    hero._mabaInvulnUntil = now + (mods.invuln ? 2500 : 600);

    // 落地爆发
    const blastDmg = Math.round(80 * (mods.blast ? 1.8 : 1));
    const blastR = 100 * (mods.blast ? 1.4 : 1);
    for (const c of characters) {
        if (!c || c === hero || c.hp <= 0 || c.team === hero.team) continue;
        if (Math.hypot(c.x - hero.x, c.y - hero.y) <= blastR + c.radius) {
            const res = c.takeDamage(blastDmg, hero, floatingTexts);
            showDamageText(c, res.damage, hero);
        }
    }
    // 生命转化：按当前分身数量回血
    const heal = Math.round(hero.maxHp * 0.04 * (hero.splits ? hero.splits.length : 0) * (mods.shieldPerSplit ? 1.6 : 1));
    if (heal > 0) {
        hero.hp = Math.min(hero.maxHp, hero.hp + heal);
        showDamageText(hero, -heal, hero);
    }

    rogueShowBanner('万马归一', '补满分身 · 8 秒归一状态', true);
    return true;
}

function rogueGainExp(amount) {
    const s = rogueState;
    if (!s || !(amount > 0)) return;
    const hero = s.hero;
    s.totalExp += amount;
    s.exp += amount;
    while (s.exp >= s.expNext) {
        s.exp -= s.expNext;
        s.level++;
        // 升级需求随等级超线性增长：前几级不慢，后期明显放缓
        s.expNext = Math.round(24 + (s.level - 1) * 18 + Math.pow(s.level, 1.4) * 4);
        s.pendingLevelUps++;
        if (hero && hero.hp > 0) {
            floatingTexts.push({
                x: hero.x,
                y: hero.y - hero.radius - 10,
                text: '升级 Lv.' + s.level,
                color: '#7fb0ff',
                alpha: 1,
                vy: -0.5,
                life: 1.3,
                initialLife: 1.3,
                currentDamage: 0,
                targetDamage: 0,
                isComplete: true
            });
        }
    }
}

// ===== 商店 =====
const ROGUE_SHOP_ITEMS = [
    {
        id: 'medkit', name: '医疗包', desc: '立即回复 35% 最大生命', price: 25,
        apply: function (hero) {
            hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.35));
        }
    },
    {
        id: 'tonic', name: '强身剂', desc: '最大生命 +8%，并回复 8%', price: 40,
        apply: function (hero) {
            hero.maxHp = Math.round(hero.maxHp * 1.08);
            hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.08));
        }
    },
    {
        id: 'whetstone', name: '磨刀石', desc: '造成伤害 +6%', price: 45,
        apply: function (hero, state) { state.powerMultiplier *= 1.06; }
    },
    {
        id: 'boots', name: '轻装靴', desc: '移动速度 +6%', price: 35,
        apply: function (hero) {
            if (Number.isFinite(hero.speed)) hero.speed *= 1.06;
            if (Number.isFinite(hero.currentSpeed) && hero.currentSpeed > 0) hero.currentSpeed *= 1.06;
            normalizeVelocity(hero);
        }
    },
    {
        id: 'plate', name: '护盾板', desc: '受到伤害 -4%', price: 60,
        apply: function (hero, state) { state.incomingMul *= 0.96; }
    },
    {
        id: 'fullheal', name: '急救包', desc: '生命立即回满', price: 80,
        apply: function (hero) { hero.hp = hero.maxHp; }
    }
];

function rogueRenderShop() {
    const s = rogueState;
    const grid = document.getElementById('rogueShopGrid');
    const goldEl = document.getElementById('rogueShopGold');
    if (goldEl) goldEl.textContent = s ? s.gold : 0;
    if (!grid || !s) return;
    grid.innerHTML = ROGUE_SHOP_ITEMS.map(function (item) {
        const affordable = s.gold >= item.price;
        return '<button class="rogue-shop-item' + (affordable ? '' : ' disabled') + '" type="button"'
            + (affordable ? ' onclick="rogueBuyShopItem(\'' + item.id + '\')"' : ' disabled')
            + '><span class="rogue-shop-name">' + item.name + '</span>'
            + '<span class="rogue-shop-desc">' + item.desc + '</span>'
            + '<span class="rogue-shop-price">' + item.price + ' 金币</span></button>';
    }).join('');
}

function rogueOpenShop() {
    const s = rogueState;
    if (!s || s.phase !== 'fight') return;
    s.phase = 'shop';
    isPaused = true;
    rogueRenderShop();
    const overlay = document.getElementById('rogueShopOverlay');
    if (overlay) overlay.style.display = 'flex';
    rogueSetPhaseText('商店');
}

function rogueCloseShop() {
    const s = rogueState;
    if (!s || s.phase !== 'shop') return;
    s.phase = 'fight';
    isPaused = false;
    const overlay = document.getElementById('rogueShopOverlay');
    if (overlay) overlay.style.display = 'none';
    rogueSetPhaseText('战斗中');
}

function toggleRogueShop() {
    if (!rogueState) return;
    if (rogueState.phase === 'shop') rogueCloseShop();
    else rogueOpenShop();
}

function rogueBuyShopItem(id) {
    const s = rogueState;
    if (!s || s.phase !== 'shop') return;
    const item = ROGUE_SHOP_ITEMS.find(function (entry) { return entry.id === id; });
    if (!item || s.gold < item.price) return;
    s.gold -= item.price;
    if (typeof item.apply === 'function') item.apply(s.hero, s);
    rogueRenderShop();
    rogueUpdateHud();
}

// ===== 主循环 =====
function rogueOnKill(dying) {
    const s = rogueState;
    if (!s || !dying) return;
    const hero = s.hero;
    if (s.killHealPct > 0 && hero && hero.hp > 0 && hero.hp < hero.maxHp) {
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * s.killHealPct);
    }

    // 经验球掉落：击杀后落地，靠近才吸收
    if (!dying.noReward) {
        const step = Math.floor(s.elapsed / 45);
        if (dying.isRogueBoss) {
            s.bossKills = (s.bossKills || 0) + 1;
            for (let i = 0; i < 6; i++) rogueSpawnOrb(dying.x, dying.y, 70 + step * 12);
            s.gold += Math.round(60 * (1 + s.goldBonus));
            rogueShowBanner('首领击杀', '大量经验与金币掉落', false);
        } else if (dying.isElite) {
            s.eliteKills = (s.eliteKills || 0) + 1;
            for (let i = 0; i < 3; i++) rogueSpawnOrb(dying.x, dying.y, 24 + step * 5);
            s.gold += Math.round(12 * (1 + s.goldBonus));
        } else {
            rogueSpawnOrb(dying.x, dying.y, 8 + step * 2);
            if (rng() < 0.3) s.gold += Math.round(2 * (1 + s.goldBonus));
        }
    }

    // 分裂词缀：死亡时裂成两只疾行兵
    if (dying.affixId === 'split' && !dying._didSplit && !dying.isElite && !dying.isRogueBoss) {
        dying._didSplit = true;
        for (let i = 0; i < 2; i++) {
            const angle = rng() * Math.PI * 2;
            rogueCreateNigeUnit(s, 'runner', {
                pos: {
                    x: Math.max(PADDING + 24, Math.min(WIDTH - PADDING - 24, dying.x + Math.cos(angle) * 30)),
                    y: Math.max(PADDING + 24, Math.min(HEIGHT - PADDING - 24, dying.y + Math.sin(angle) * 30))
                },
                affixId: 'none',
                color: dying.tint
            });
        }
    }

    // 击杀爆炸：爆炸致死的敌人不再连锁爆炸
    if (s.explodeLevel > 0 && !dying._rogueNoExplode) {
        const radius = 60;
        const damage = (35 + Math.floor(s.elapsed / 15) * 10) * s.explodeLevel;
        for (let i = 0; i < characters.length; i++) {
            const other = characters[i];
            if (!other || other === dying || other.team !== 'blue' || other.hp <= 0) continue;
            if (Math.hypot(other.x - dying.x, other.y - dying.y) > radius) continue;
            const result = other.takeDamage(damage, null, floatingTexts);
            const dealt = result && typeof result.damage === 'number' ? result.damage : damage;
            showDamageText(other, dealt, null);
            if (result && result.killed) other._rogueNoExplode = true;
        }
        rogueAddEffect({ kind: 'blast', x: dying.x, y: dying.y, radius: radius, color: '#ffd08a', life: 0.25, maxLife: 0.25 });
    }
}

function rogueEnd() {
    const s = rogueState;
    if (!s || gameOver) return;
    gameOver = true;
    s.active = false;
    s.phase = 'defeat';
    if (typeof setImmersiveMode === 'function') setImmersiveMode(false);
    const reward = document.getElementById('rogueRewardOverlay');
    if (reward) reward.style.display = 'none';
    const shop = document.getElementById('rogueShopOverlay');
    if (shop) shop.style.display = 'none';
    const titleEl = document.getElementById('gameOverTitle');
    if (titleEl) titleEl.textContent = '肉鸽结束';
    // 局外成长：结算学分并存档
    const earned = rogueCreditReward(s);
    if (!rogueMeta) rogueLoadMeta();
    rogueMeta.credits += earned;
    rogueSaveMeta();
    rogueRenderMeta();
    const infoEl = document.getElementById('gameOverInfo');
    if (infoEl) {
        infoEl.textContent = '存活 ' + rogueFormatTime(s.elapsed) + ' · 击杀 ' + s.kills
            + ' · Lv.' + s.level + ' · 经验 ' + s.totalExp + ' · 金币 ' + s.gold
            + ' · 强化 ' + s.upgradeCount + ' 次'
            + ' | ' + rogueDiffLabel() + ' 难度（学分 ×' + (rogueDiff().credit || 1).toFixed(2) + '）'
            + ' 获得学分 +' + earned + '（累计 ' + rogueMeta.credits + '）';
    }
    const damageEl = document.getElementById('gameOverDamage');
    if (damageEl) {
        damageEl.style.display = 'none';
        damageEl.innerHTML = '';
    }
    const recipeEl = document.getElementById('gameOverRecipe');
    if (recipeEl) recipeEl.innerHTML = '';
    const over = document.getElementById('gameOverOverlay');
    if (over) over.style.display = 'flex';
    rogueSetPhaseText('结束');
    rogueUpdateHud();
}

// 横幅：生存开始 / Boss / 威胁提升
function rogueShowBanner(main, sub, danger) {
    const el = document.getElementById('rogueWaveBanner');
    if (!el) return;
    el.innerHTML = '<span class="rogue-banner-main">' + main + '</span>'
        + (sub ? '<span class="rogue-banner-sub">' + sub + '</span>' : '');
    el.classList.toggle('boss', !!danger);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
}

// 敌人对马八分身造成接触伤害（否则分身几乎无敌）
function rogueDamageSplits(s, hero) {
    if (!hero || !hero.splits || !hero.splits.length) return;
    const now = battleNow();
    for (const c of characters) {
        if (!c || c.hp <= 0 || c.team === hero.team) continue;
        const reach = (c.radius || 10) + 12;
        for (const sp of hero.splits) {
            if (!sp || sp.hp <= 0) continue;
            if (Math.hypot(c.x - sp.x, c.y - sp.y) > reach) continue;
            if (now - (c._splitHitAt || -1e9) < 450 / gameSpeed) continue;
            c._splitHitAt = now;
            const dmg = Math.max(8, Math.round((c.damage || 10) * (s.enemyDamageMul || 1) * 1.8));
            sp.hp -= dmg;
            showDamageText({ x: sp.x, y: sp.y }, dmg, c);
            break;
        }
    }

    // 所有敌方弹幕都能命中分身（chalk 已由命中层处理，这里覆盖其余类型）
    if (typeof projectiles === 'undefined') return;
    for (const p of projectiles) {
        if (!p || !p.active || !p.owner || p.owner.team === hero.team) continue;
        if (p.type === 'chalk') continue;
        for (const sp of hero.splits) {
            if (!sp || sp.hp <= 0) continue;
            const r = (p.radius || 6) + 12;
            if (Math.hypot(p.x - sp.x, p.y - sp.y) > r) continue;
            sp.hp -= Math.max(4, Math.round((p.damage || 8) * (s.enemyDamageMul || 1)));
            showDamageText({ x: sp.x, y: sp.y }, Math.max(4, Math.round((p.damage || 8) * (s.enemyDamageMul || 1))), p.owner);
            p.active = false;
            break;
        }
    }
}

// 左下角角色属性面板（马八 / 白蛋 / 猫奶）
function rogueUpdateHeroStats() {
    const el = document.getElementById('rogueHeroStats');
    if (!el) return;
    const s = rogueState;
    const hero = s && s.hero;
    if (!s || !hero || s.phase !== 'fight') { el.style.display = 'none'; return; }
    const key = s.heroKey;
    if (key !== 'MABA' && key !== 'BAIDAN' && key !== 'MAONAI') { el.style.display = 'none'; return; }

    const rows = [];
    const push = function (k, v) { rows.push('<div class="rhs-row"><span>' + k + '</span><b>' + v + '</b></div>'); };
    push('生命', Math.round(hero.hp) + ' / ' + Math.round(hero.maxHp));
    push('移速', Math.round(hero.currentSpeed || hero.speed || 0));

    if (key === 'MABA') {
        const splits = hero.splits ? hero.splits.length : 0;
        push('分身', splits + ' / ' + (hero.maxSplits || 0));
        push('分身生命', Math.round(hero.splitHp || 0));
        push('分身伤害', Math.round(hero.splitDamage || 0));
        push('分身射速', (1000 / (hero.splitAttackInterval || 1500)).toFixed(2) + ' /s');
        push('爆炸', Math.round(hero.splitExplosion.damage) + ' · r' + Math.round(hero.splitExplosion.radius));
        if (hero._mabaUnityUntil && battleNow() < hero._mabaUnityUntil) {
            push('归一', ((hero._mabaUnityUntil - battleNow()) / 1000).toFixed(1) + 's');
        }
    } else if (key === 'BAIDAN') {
        const m = s.baidan || {};
        push('弹伤', Math.round(m.dmgMin || 0) + ' - ' + Math.round(m.dmgMax || 0));
        push('攻速', (1000 / (hero.attackInterval || 1000)).toFixed(2) + ' /s');
        push('穿透', m.pierce || 0);
        push('分裂', m.split || 0);
        push('暴击', Math.round((m.critChance || 0) * 100) + '%');
    } else if (key === 'MAONAI') {
        push('爪伤', Math.round(hero.fistDamage || 0));
        push('爪速', (1000 / (hero.fistInterval || 125)).toFixed(1) + ' /s');
        push('印记', (hero.clawMarkStacks || 0) + ' / ' + (hero.clawMarkMax || 0));
    }

    el.innerHTML = '<div class="rhs-title">' + (ROLE_NAME_MAP[key] || key) + '</div>' + rows.join('');
    el.style.display = 'block';
}

function rogueUpdate() {
    const s = rogueState;
    if (!s || !s.active || gameOver) return;
    const hero = s.hero;
    if (!hero || hero.hp <= 0) {
        rogueEnd();
        return;
    }
    if (s.phase !== 'fight') {
        if (battleStep % 6 === 0) rogueUpdateHud();
        return;
    }

    s.elapsed += gameSpeed * deltaTime;
    if (battleStep % 12 === 0) rogueUpdateHeroStats();
    // 随时间提升的敌方伤害倍率
    s.enemyDamageMul = rogueEnemyDamageMul(s.elapsed);

    // 主动技能自动释放 + 地面区域
    rogueUpdateHeroSkill(s, hero);
    rogueUpdateZones(s);
    rogueDamageSplits(s, hero);

    // 首领是否存活（Boss 战阶段显著降低刷怪，缓解压力；经验与升级曲线不变）
    let bossAliveNow = null;
    for (let i = 0; i < characters.length; i++) {
        const c = characters[i];
        if (c && c.isRogueBoss && c.hp > 0) { bossAliveNow = c; break; }
    }

    // 无限刷怪：每批数量随时间增加；Boss 战期间大幅降速，只零星补兵
    s.spawnTimer -= gameSpeed * deltaTime;
    if (s.spawnTimer <= 0) {
        if (bossAliveNow) {
            rogueSpawnEnemy(s, 'normal');
            s.spawnTimer = rogueSpawnInterval(s.elapsed) * 3.0;
        } else {
            const batch = rogueSpawnBatch(s.elapsed);
            for (let i = 0; i < batch; i++) rogueSpawnEnemy(s, 'normal');
            s.spawnTimer = rogueSpawnInterval(s.elapsed);
        }
    }

    // 精英怪：周期刷新，带词缀与高额掉落
    if (s.elapsed >= s.nextEliteAt) {
        s.nextEliteAt += ROGUE_ELITE_INTERVAL;
        if (rogueSpawnEnemy(s, 'elite')) {
            rogueShowBanner('精英怪出现', '变种尼格携带词缀降临', true);
            rogueSetPhaseText('精英怪');
        }
    }

    // 首领战：定期刷新，持续召唤援军
    if (s.elapsed >= s.nextBossAt) {
        s.nextBossAt += ROGUE_BOSS_INTERVAL;
        if (rogueSpawnEnemy(s, 'boss')) {
            rogueShowBanner('首领战', '尼格军团首领已登场', true);
            rogueSetPhaseText('首领战');
        }
    }

    // 首领存活期间少量召唤援军（降低频率与数量，压力过大时进一步减弱）
    if (bossAliveNow) {
        s.bossAddTimer = (s.bossAddTimer || 0) - gameSpeed * deltaTime;
        if (s.bossAddTimer <= 0) {
            s.bossAddTimer = 14;
            rogueSummonAdds(bossAliveNow, 1);
        }
    }

    // 威胁等级提示
    const step = Math.floor(s.elapsed / ROGUE_THREAT_STEP);
    if (step > s.threatStep) {
        s.threatStep = step;
        rogueShowBanner('威胁提升', '更危险的变种加入战场', false);
    }

    // 击杀统计（经验由掉落的经验球结算）
    for (let i = 0; i < characters.length; i++) {
        const c = characters[i];
        if (!c || c.team !== 'blue' || c.hp > 0 || c._rogueCounted) continue;
        c._rogueCounted = true;
        if (!c.noReward) s.kills++;
        rogueOnKill(c);
    }
    if (gameOver) return;

    // 经验球吸附 / 特效推进
    rogueUpdateOrbs(s, hero);
    rogueUpdateEffects(s);

    // 清理已阵亡的杂兵，避免无限局内存膨胀
    for (let i = characters.length - 1; i >= 0; i--) {
        const c = characters[i];
        if (c && c.team === 'blue' && c.hp <= 0) characters.splice(i, 1);
    }

    // 升级三选一
    if (s.pendingLevelUps > 0) {
        rogueOpenReward();
        return;
    }

    // 再生
    if (s.regenPct > 0 && hero.hp < hero.maxHp) {
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * s.regenPct * gameSpeed * deltaTime);
    }
    // 增伤与低血狂暴
    const raging = s.rageStacks > 0 && hero.hp / hero.maxHp < 0.4;
    hero.attackMultiplier = s.powerMultiplier * (raging ? 1 + 0.3 * s.rageStacks : 1);

    if (battleStep % 6 === 0) rogueUpdateHud();
}

// 肉鸽大地图视口自适应：画布铺满容器，按缩放比设定可视世界范围（消除黑框）
function resizeRogueViewport() {
    if (typeof currentMode === 'undefined' || currentMode !== 'rogue') return;
    const box = document.querySelector('.game-container');
    let cw = (box && box.clientWidth) ? box.clientWidth : (window.innerWidth || WIDTH);
    let ch = (box && box.clientHeight) ? box.clientHeight : (window.innerHeight || HEIGHT);
    cw = Math.max(320, Math.floor(cw));
    ch = Math.max(240, Math.floor(ch));
    const worldW = WIDTH > 0 ? WIDTH : 1600;
    const worldH = HEIGHT > 0 ? HEIGHT : 1200;
    const z = Math.max(cw / worldW, ch / worldH, 0.25);
    CAM_SCALE = z;
    VIEW_W = cw / z;
    VIEW_H = ch / z;
    if (typeof applyCanvasBacking === 'function') applyCanvasBacking(cw, ch);
    else { canvas.width = cw; canvas.height = ch; }
}

function rogueStartRun() {
    const hero = characters.find(function (c) { return c.team === 'red' && c.hp > 0; });
    // 仅肉鸽：马八分身初始血量下调到 50（其他模式保持 60）
    if (hero && typeof currentRedChar !== 'undefined' && currentRedChar === 'MABA' && hero.splitHp) hero.splitHp = 50;
    if (!hero) return;
    // 开新局前收起可能残留的弹层
    const rewardEl = document.getElementById('rogueRewardOverlay');
    if (rewardEl) rewardEl.style.display = 'none';
    const shopEl = document.getElementById('rogueShopOverlay');
    if (shopEl) shopEl.style.display = 'none';
    // 开局说明
    rogueState = {
        active: true,
        hero: hero,
        heroKey: currentRedChar,
        elapsed: 0,
        kills: 0,
        level: 1,
        exp: 0,
        expNext: 24,
        totalExp: 0,
        gold: 0,
        expBonus: 0,
        goldBonus: 0,
        eliteKills: 0,
        bossKills: 0,
        enemyDamageMul: rogueEnemyDamageMul(0),
        phase: 'fight',
        choices: [],
        pendingLevelUps: 0,
        upgradeCount: 0,
        upgradeTally: {},
        upgradeLog: [],
        powerMultiplier: 1,
        incomingMul: 1,
        regenPct: 0,
        killHealPct: 0,
        explodeLevel: 0,
        rageStacks: 0,
        thornsLevel: 0,
        baidanExtraShots: 0,
        maonaiExtraClaws: 0,
        // 白蛋 / 猫奶专属战斗参数（普攻五类 + 主动技能）
        baidan: currentRedChar === 'BAIDAN' ? rogueDefaultBaidanMods() : null,
        maonai: currentRedChar === 'MAONAI' ? rogueDefaultMaonaiMods() : null,
        maba: currentRedChar === 'MABA' ? rogueDefaultMabaMods() : null,
        zones: [],
        // 肉鸽新增：经验球 / 专属成长 / 战斗特效
        orbs: [],
        effects: [],
        heroPicks: 0,
        heroAttackPicks: 0,
        heroSkillPicks: 0,
        heroEvolutions: [],
        magnetBonus: 0,
        spawnTimer: 1.0,
        nextEliteAt: ROGUE_FIRST_ELITE_AT,
        nextBossAt: ROGUE_FIRST_BOSS_AT,
        threatStep: 0
    };
    // 初始移速保持角色默认值
    // 肉鸽专属：初始生命回调为 1000
    hero.maxHp = 1000;
    hero.hp = 1000;
    rogueInstallHero(hero);
    rogueRenderUpgradeList();
    rogueRenderLoadout();
    resizeRogueViewport();
    requestAnimationFrame(resizeRogueViewport);
    rogueShowBanner('生存开始', '击杀敌人吸取经验，变强后挑战首领', false);
    rogueSetPhaseText('战斗中');
    rogueUpdateHud();
}

// 顶部「重新开始」：按当前选人直接开新一轮
function restartRogueRun() {
    const key = selectionState.red && selectionState.red[0];
    if (!key) {
        alert('请先选择出战角色');
        return;
    }
    const over = document.getElementById('gameOverOverlay');
    if (over) over.style.display = 'none';
    const reward = document.getElementById('rogueRewardOverlay');
    if (reward) reward.style.display = 'none';
    const shop = document.getElementById('rogueShopOverlay');
    if (shop) shop.style.display = 'none';
    isPaused = false;
    if (typeof startGame === 'function') startGame(newRandomSeed());
}

// 画布绘制钩子：经验球、战斗特效、首领血条
function rogueDraw(ctx) {
    const s = rogueState;
    if (!s || !ctx) return;

    // 燃烧笔迹等地面区域
    if (s.zones && s.zones.length) {
        for (let i = 0; i < s.zones.length; i++) {
            const zone = s.zones[i];
            const pulse = 0.7 + Math.sin(zone.phase) * 0.15;
            ctx.save();
            const grad = ctx.createRadialGradient(zone.x, zone.y, zone.radius * 0.15, zone.x, zone.y, zone.radius);
            grad.addColorStop(0, 'rgba(255, 150, 70, ' + (0.3 * pulse).toFixed(3) + ')');
            grad.addColorStop(0.7, 'rgba(255, 95, 45, 0.14)');
            grad.addColorStop(1, 'rgba(255, 60, 30, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 170, 90, ' + (0.4 * pulse).toFixed(3) + ')';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 6]);
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, zone.radius * 0.92, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }
    }

    // 经验球
    for (let i = 0; i < s.orbs.length; i++) {
        const orb = s.orbs[i];
        const pulse = 1 + Math.sin(orb.phase) * 0.12;
        const r = orb.radius * pulse;
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = '#6fe3a0';
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, r * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#c8ffe0';
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#33b874';
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, r * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // 战斗特效
    for (let i = 0; i < s.effects.length; i++) {
        const effect = s.effects[i];
        const maxLife = effect.maxLife || 0.3;
        const progress = Math.min(1, Math.max(0, 1 - effect.life / maxLife));
        ctx.save();
        if (effect.kind === 'blast' || effect.kind === 'nova') {
            const radius = (effect.radius || 40) * (effect.kind === 'nova' ? (0.35 + progress * 0.65) : (0.4 + progress * 0.6));
            ctx.globalAlpha = Math.max(0, 1 - progress);
            ctx.strokeStyle = effect.color || '#ff9a3c';
            ctx.lineWidth = effect.kind === 'nova' ? 4 : 3;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = Math.max(0, 0.32 * (1 - progress));
            ctx.fillStyle = effect.color || '#ff9a3c';
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, radius * 0.9, 0, Math.PI * 2);
            ctx.fill();
        } else if (effect.kind === 'summon') {
            ctx.globalAlpha = Math.max(0, 1 - progress);
            ctx.strokeStyle = effect.color || '#f7d560';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, (effect.radius || 20) * (0.4 + progress), 0, Math.PI * 2);
            ctx.stroke();
        } else if (effect.kind === 'chain') {
            const points = effect.points || [];
            ctx.globalAlpha = Math.max(0, 1 - progress);
            ctx.strokeStyle = effect.color || '#c8a4ff';
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.beginPath();
            for (let j = 0; j < points.length; j++) {
                const jitterX = j === 0 ? 0 : (rng() - 0.5) * 10;
                const jitterY = j === 0 ? 0 : (rng() - 0.5) * 10;
                if (j === 0) ctx.moveTo(points[j].x, points[j].y);
                else ctx.lineTo(points[j].x + jitterX, points[j].y + jitterY);
            }
            ctx.stroke();
        }
        ctx.restore();
    }

    // 首领血条已移至 DOM HUD（屏幕固定，不随摄像机偏移/缩放）
}

(function bindRogueInput() {
    const keyMap = {
        KeyW: 'up', ArrowUp: 'up',
        KeyS: 'down', ArrowDown: 'down',
        KeyA: 'left', ArrowLeft: 'left',
        KeyD: 'right', ArrowRight: 'right'
    };
    window.addEventListener('keydown', function (e) {
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (currentMode !== 'rogue' || !rogueState) return;
        const dir = keyMap[e.code];
        if (dir) {
            rogueInput[dir] = true;
            e.preventDefault();
            return;
        }
        // 商店快捷键：战斗中按 B 打开
        if (e.code === 'KeyB' && rogueState.phase === 'fight') {
            toggleRogueShop();
            e.preventDefault();
            return;
        }
        if (rogueState.phase === 'reward') {
            if (e.code === 'Digit1' || e.code === 'Numpad1') {
                roguePickUpgrade(0);
                e.preventDefault();
            } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
                roguePickUpgrade(1);
                e.preventDefault();
            } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
                roguePickUpgrade(2);
                e.preventDefault();
            } else if (e.code === 'KeyR') {
                rogueRerollChoices();
                e.preventDefault();
            }
        } else if (rogueState.phase === 'shop' && (e.code === 'Escape' || e.code === 'KeyB')) {
            rogueCloseShop();
            e.preventDefault();
        }
    });
    window.addEventListener('keyup', function (e) {
        const dir = keyMap[e.code];
        if (dir) rogueInput[dir] = false;
    });
    window.addEventListener('blur', function () {
        rogueInput.up = false;
        rogueInput.down = false;
        rogueInput.left = false;
        rogueInput.right = false;
    });
    window.addEventListener('resize', function () {
        if (typeof resizeRogueViewport === 'function') resizeRogueViewport();
    });
})();

// 肉鸽虚拟摇杆：仅触屏对局使用；与键盘输入共用 rogueInput
(function bindRogueJoystick() {
    if (!window.ROGUE_PAGE) return;
    const pad = document.getElementById('rogueJoystick');
    const knob = document.getElementById('rogueJoystickKnob');
    if (!pad || !knob) return;
    let pointerId = null;

    function apply(clientX, clientY) {
        const rect = pad.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = rect.width * 0.30;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const len = Math.hypot(dx, dy);
        if (len > maxR) { dx = dx / len * maxR; dy = dy / len * maxR; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        rogueInput.joyX = dx / maxR;
        rogueInput.joyY = dy / maxR;
        rogueInput.joyActive = Math.hypot(rogueInput.joyX, rogueInput.joyY) > 0.2;
    }

    function clear() {
        pointerId = null;
        knob.style.transform = 'translate(0, 0)';
        rogueInput.joyX = 0;
        rogueInput.joyY = 0;
        rogueInput.joyActive = false;
    }

    pad.addEventListener('pointerdown', function (e) {
        pointerId = e.pointerId;
        try { pad.setPointerCapture(pointerId); } catch (err) { /* 忽略 */ }
        apply(e.clientX, e.clientY);
        e.preventDefault();
    });
    pad.addEventListener('pointermove', function (e) {
        if (pointerId === null || e.pointerId !== pointerId) return;
        apply(e.clientX, e.clientY);
        e.preventDefault();
    });
    pad.addEventListener('pointerup', function (e) {
        if (pointerId !== null && e.pointerId !== pointerId) return;
        clear();
        e.preventDefault();
    });
    pad.addEventListener('pointercancel', clear);
    pad.addEventListener('lostpointercapture', clear);
})();

// 难度按钮初始化：按存档高亮当前档位
(function initRogueDifficulty() {
    if (!window.ROGUE_PAGE) return;
    if (typeof rlRenderDifficulty === 'function') rlRenderDifficulty();
})();

// 局外成长：页面加载即读取存档并刷新学分显示
(function initRogueMeta() {
    if (!window.ROGUE_PAGE) return;
    rogueLoadMeta();
    rogueRenderMeta();
})();
