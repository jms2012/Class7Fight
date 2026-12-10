// 肉鸽生存：WASD 操控 + 无限刷怪 + 升级三选一 + 商店
// 只接管玩家移动、刷怪、成长与商店；角色技能 / 弹幕 / 碰撞仍复用原引擎。

const ROGUE_FIRST_BOSS_AT = 75;      // 第一只 Boss 的存活秒数
const ROGUE_BOSS_INTERVAL = 90;      // 之后每 90 秒刷一只 Boss
const ROGUE_THREAT_STEP = 75;        // 每 75 秒提升一档威胁
const ROGUE_SPAWN_INTERVAL_MIN = 1.1;
const ROGUE_BOSS_POOL = ['SHIWANG', 'BAIDANGOD', 'NIGE_HERO', 'PO9', 'ZHUIPEI', 'MOFANGZHE', 'CHENZHICHONG'];
// 按存活时间逐层解锁敌人：开局只出基础怪，之后逐步出现高威胁角色
const ROGUE_ENEMY_TIERS = [
    ['SHIBING', 'BAIDAN', 'HEIDAN', 'TANGSHUI', 'MABA', 'SHINIAN', 'ERSHI', 'LIUCHUANCHUAN', 'WENSHI', 'DENGJIE'],
    ['GUITOU', 'MAONAI', 'MAONAI_FIST', 'MOFANGZHE', 'PO9', 'CHENZHICHONG', 'WAHAHA', 'DENGJIEA', 'SHINIAN_CONTINUE'],
    ['ZIYOU_MABA', 'SHIWANG', 'BAIDANGOD', 'NIGE_HERO', 'ZHUIPEI', 'LIUWANG_BAOZIHAN', 'LIBERTY', 'DIKE']
];

let rogueState = null;
const rogueInput = { up: false, down: false, left: false, right: false };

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

// 切换模式 / 重开时清空本轮肉鸽状态
function rogueReset() {
    rogueState = null;
    rogueInput.up = false;
    rogueInput.down = false;
    rogueInput.left = false;
    rogueInput.right = false;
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
    rogueUpdateHud();
}

// ===== 难度曲线（按存活秒数计算） =====
function rogueEnemyPool(elapsed, heroKey) {
    const maxTier = elapsed < 45 ? 0 : (elapsed < 130 ? 1 : 2);
    const pool = [];
    for (let tier = 0; tier <= maxTier; tier++) {
        ROGUE_ENEMY_TIERS[tier].forEach(function (key) {
            if (ROGUE_BANNED_ROLE_KEYS.has(key)) return;
            if (key === heroKey) return;
            if (typeof CHAR_CLASSES === 'undefined' || !CHAR_CLASSES[key]) return;
            pool.push(key);
        });
    }
    return pool;
}

// 出兵间隔：前期就收紧到 2 秒，之后缓慢下降，后期不再暴涨
function rogueSpawnInterval(elapsed) {
    return Math.max(ROGUE_SPAWN_INTERVAL_MIN, 2.0 - elapsed * 0.0015);
}

function rogueEnemyHpValue(elapsed, boss) {
    const base = Math.round(70 + elapsed * 0.5);
    return Math.round(boss ? base * 4 : base);
}

// 玩家受到的敌方伤害倍率：30% 起步，随时间缓慢上升，封顶 80%
function rogueEnemyDamageMul(elapsed) {
    return Math.min(0.8, 0.3 + (elapsed / 1500) * 0.5);
}

// 敌方位移倍率：70% 起步，随时间极缓慢回升，封顶 78%（拉平前后期差距）
function rogueEnemySpeedMul(elapsed) {
    return Math.min(0.78, 0.7 + elapsed * 0.00008);
}

// 敌方普攻 / 技能冷却延长倍率：前期更长，后期回到原值
function rogueEnemyCooldownMul(elapsed) {
    return Math.max(1, 1.7 - elapsed / 300);
}

function rogueTuneEnemy(unit, s, boss) {
    if (!unit || !s) return;
    const hp = rogueEnemyHpValue(s.elapsed, boss);
    unit._baseMaxHp = hp;
    unit.maxHp = hp;
    unit.hp = hp;
    unit.isRogueBoss = !!boss;

    const spdMul = rogueEnemySpeedMul(s.elapsed);
    if (Number.isFinite(unit.speed)) unit.speed *= spdMul;
    if (Number.isFinite(unit.currentSpeed) && unit.currentSpeed > 0) unit.currentSpeed *= spdMul;
    normalizeVelocity(unit);

    const cdMul = rogueEnemyCooldownMul(s.elapsed);
    if (Number.isFinite(unit.attackInterval)) {
        unit.attackInterval = Math.round(unit.attackInterval * cdMul);
    }
    Object.keys(unit).forEach(function (key) {
        if (key === 'attackInterval' || key === 'collisionCooldown' || key === 'deflectCooldown') return;
        if (!/Cooldown$/.test(key)) return;
        const value = unit[key];
        if (Number.isFinite(value) && value > 0) unit[key] = Math.round(value * cdMul);
    });
}

function rogueRandomSpawnPoint() {
    const hero = rogueState ? rogueState.hero : null;
    const minX = PADDING + 24;
    const maxX = WIDTH - PADDING - 24;
    const minY = PADDING + 24;
    const maxY = HEIGHT - PADDING - 24;
    for (let i = 0; i < 50; i++) {
        const side = Math.floor(rng() * 4);
        let x, y;
        if (side === 0) {
            x = minX;
            y = minY + rng() * (maxY - minY);
        } else if (side === 1) {
            x = maxX;
            y = minY + rng() * (maxY - minY);
        } else if (side === 2) {
            x = minX + rng() * (maxX - minX);
            y = minY;
        } else {
            x = minX + rng() * (maxX - minX);
            y = maxY;
        }
        if (!hero || Math.hypot(x - hero.x, y - hero.y) >= 180) return { x: x, y: y };
    }
    return { x: minX, y: minY };
}

function rogueSpawnEnemy(s, boss) {
    if (!s) return;
    const pool = rogueEnemyPool(s.elapsed, s.heroKey);
    let key = null;
    if (boss) {
        const bossPool = ROGUE_BOSS_POOL.filter(function (k) {
            return !ROGUE_BANNED_ROLE_KEYS.has(k) && k !== s.heroKey;
        });
        const source = bossPool.length ? bossPool : pool;
        if (source.length) key = source[Math.floor(rng() * source.length)];
    } else if (pool.length) {
        key = pool[Math.floor(rng() * pool.length)];
    }
    if (!key) return;
    const pos = rogueRandomSpawnPoint();
    const atkMul = 1 + Math.floor(s.elapsed / 60) * 0.08;
    const created = createFighter(key, 'blue', pos.x, pos.y, 1, atkMul);
    created.forEach(function (unit) { rogueTuneEnemy(unit, s, boss); });
}

// ===== 玩家操控与成长 =====
function rogueMovePlayer(hero) {
    const dx = (rogueInput.right ? 1 : 0) - (rogueInput.left ? 1 : 0);
    const dy = (rogueInput.down ? 1 : 0) - (rogueInput.up ? 1 : 0);
    if (dx === 0 && dy === 0) {
        hero.vx = 0;
        hero.vy = 0;
        return;
    }
    const mag = Math.hypot(dx, dy);
    const speed = hero.currentSpeed || hero.speed || BASE_SPEED;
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

    // 白蛋专属：粉笔双发（在原有普攻成功发射后追加散射粉笔）
    if (rogueState.heroKey === 'BAIDAN' && typeof hero.attack === 'function') {
        const baseAttack = hero.attack;
        hero.attack = function (projList) {
            const before = projList.length;
            baseAttack.call(this, projList);
            const extra = rogueState ? rogueState.baidanExtraShots : 0;
            if (!extra || projList.length <= before) return;
            const src = projList[projList.length - 1];
            const baseAngle = Math.atan2(src.vy, src.vx);
            for (let i = 0; i < extra; i++) {
                const angle = baseAngle;
                projList.push({
                    type: src.type,
                    x: src.x,
                    y: src.y,
                    vx: Math.cos(angle) * 5,
                    vy: Math.sin(angle) * 5,
                    damage: src.damage,
                    owner: src.owner,
                    radius: src.radius,
                    color: src.color,
                    active: true,
                    comboCount: src.comboCount
                });
            }
        };
    }

    // 猫奶专属：五线爪（在原有三道爪击后追加爪痕）
    if (rogueState.heroKey === 'MAONAI' && typeof hero.attack === 'function') {
        const baseAttack = hero.attack;
        hero.attack = function (chars, projList, floatTexts) {
            const before = projList.length;
            baseAttack.call(this, chars, projList, floatTexts);
            const extra = rogueState ? rogueState.maonaiExtraClaws : 0;
            if (!extra || projList.length <= before) return;
            const claws = projList.slice(before);
            const mid = claws[Math.floor(claws.length / 2)];
            if (!mid || typeof mid.endX !== 'number') return;
            const sx = mid.x;
            const sy = mid.y;
            const baseAngle = Math.atan2(mid.endY - sy, mid.endX - sx);
            const len = Math.hypot(mid.endX - sx, mid.endY - sy);
            for (let i = 0; i < extra; i++) {
                const step = Math.floor(i / 2) + 1;
                const sign = i % 2 === 0 ? 1 : -1;
                const angle = baseAngle + sign * 0.42 * step;
                projList.push({
                    type: mid.type,
                    x: sx,
                    y: sy,
                    endX: sx + Math.cos(angle) * len,
                    endY: sy + Math.sin(angle) * len,
                    damage: mid.damage,
                    owner: mid.owner,
                    color: mid.color,
                    life: mid.life || 0.25,
                    length: mid.length
                });
            }
        };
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
        { id: 'maba_supply', name: '养兵蓄锐', desc: '最大生命 +15%，并回复 15%',
            apply: function (hero) { rogueHeroMaxHpUp(hero, 1.15, 0.15); } },
        { id: 'maba_gallop', name: '快马加鞭', desc: '移动速度 +12%',
            apply: function (hero) { rogueHeroSpeedUp(hero, 1.12); } }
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

// ===== 强化池 =====
function rogueUpgradePool(heroKey) {
    const pool = [
        {
            id: 'vitality', name: '强健体魄', desc: '最大生命 +25%，并回复 25% 最大生命',
            apply: function (hero) {
                hero.maxHp = Math.round(hero.maxHp * 1.25);
                hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.25));
            }
        },
        {
            id: 'swift', name: '疾行', desc: '移动速度 +15%',
            apply: function (hero) {
                if (Number.isFinite(hero.speed)) hero.speed *= 1.15;
                if (Number.isFinite(hero.currentSpeed) && hero.currentSpeed > 0) hero.currentSpeed *= 1.15;
                normalizeVelocity(hero);
            }
        },
        {
            id: 'quickhand', name: '快手', desc: '普攻间隔 -15%（下限 120ms）',
            apply: function (hero) {
                if (Number.isFinite(hero.attackInterval)) {
                    hero.attackInterval = Math.max(120, Math.round(hero.attackInterval * 0.85));
                }
            }
        },
        {
            id: 'edge', name: '锋锐', desc: '造成伤害 +20%',
            apply: function (hero, state) { state.powerMultiplier *= 1.2; }
        },
        {
            id: 'armor', name: '护甲', desc: '受到伤害 -10%',
            apply: function (hero, state) { state.incomingMul *= 0.9; }
        },
        {
            id: 'regen', name: '再生', desc: '每秒回复 1.2% 最大生命',
            apply: function (hero, state) { state.regenPct += 0.012; }
        },
        {
            id: 'leech', name: '吸血', desc: '每次击杀回复 5% 最大生命',
            apply: function (hero, state) { state.killHealPct += 0.05; }
        },
        {
            id: 'boom', name: '击杀爆炸', desc: '击杀敌人时对周围 60 范围造成伤害',
            apply: function (hero, state) { state.explodeLevel++; }
        },
        {
            id: 'rage', name: '低血狂暴', desc: '生命低于 40% 时伤害额外 +30%（可重复叠加）',
            apply: function (hero, state) { state.rageStacks++; }
        },
        {
            id: 'thorns', name: '荆棘反伤', desc: '受击时反弹 18 点伤害',
            apply: function (hero, state) { state.thornsLevel++; }
        },
        {
            id: 'scholar', name: '学得快', desc: '获得经验 +20%',
            apply: function (hero, state) { state.expBonus += 0.2; }
        },
        {
            id: 'greed', name: '理财', desc: '获得金币 +25%',
            apply: function (hero, state) { state.goldBonus += 0.25; }
        },
        {
            id: 'balanced', name: '万金油', desc: '伤害 +10%、最大生命 +10%、移速 +6%',
            apply: function (hero, state) {
                state.powerMultiplier *= 1.1;
                hero.maxHp = Math.round(hero.maxHp * 1.1);
                hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.1));
                if (Number.isFinite(hero.speed)) hero.speed *= 1.06;
                if (Number.isFinite(hero.currentSpeed) && hero.currentSpeed > 0) hero.currentSpeed *= 1.06;
                normalizeVelocity(hero);
            }
        },
        {
            id: 'bulwark', name: '铁壁', desc: '最大生命 +12%，受到伤害 -6%',
            apply: function (hero, state) {
                hero.maxHp = Math.round(hero.maxHp * 1.12);
                hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.12));
                state.incomingMul *= 0.94;
            }
        },
        {
            id: 'hunter', name: '猎手', desc: '击杀回复 3% 生命，获得经验 +12%',
            apply: function (hero, state) {
                state.killHealPct += 0.03;
                state.expBonus += 0.12;
            }
        }
    ];

    // 专属强化：只对指定英雄出现
    if (heroKey === 'BAIDAN') {
        pool.push({
            id: 'baidan_volley', name: '粉笔双发', desc: '普攻额外发射 1 枚粉笔',
            apply: function (hero, state) { state.baidanExtraShots++; }
        });
        pool.push({
            id: 'baidan_combo', name: '连击特训', desc: '连击上限 +1，连击加成 +5%',
            apply: function (hero) {
                hero.maxCombo = (hero.maxCombo || 2) + 1;
                hero.comboBonus = (hero.comboBonus || 0.1) + 0.05;
            }
        });
    } else if (heroKey === 'MAONAI') {
        pool.push({
            id: 'maonai_fiveclaw', name: '五线爪', desc: '爪击额外挥出 2 道爪痕',
            apply: function (hero, state) { state.maonaiExtraClaws += 2; }
        });
        pool.push({
            id: 'maonai_sharp', name: '利爪', desc: '爪击伤害 +12',
            apply: function (hero) { hero.baseClawDamage = (hero.baseClawDamage || 40) + 12; }
        });
    }

    const heroExtras = ROGUE_HERO_UPGRADES[heroKey];
    if (heroExtras) {
        heroExtras.forEach(function (up) { pool.push(up); });
    }

    return pool;
}

function roguePickChoices() {
    const s = rogueState;
    const pool = rogueUpgradePool(s.heroKey).filter(function (up) {
        if (!up.max) return true;
        return (s.upgradeTally[up.id] || 0) < up.max;
    });
    const bag = pool.slice();
    for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
    }
    return bag.slice(0, 3);
}

function rogueRenderChoices() {
    const s = rogueState;
    if (!s) return;
    const grid = document.getElementById('rogueRewardGrid');
    if (grid) {
        grid.innerHTML = s.choices.map(function (up, index) {
            return '<button class="rogue-upgrade-choice" type="button" onclick="roguePickUpgrade(' + index + ')">'
                + '<span class="rogue-upgrade-index">' + (index + 1) + '</span>'
                + '<span class="rogue-upgrade-name">' + up.name + '</span>'
                + '<span class="rogue-upgrade-desc">' + up.desc + '</span>'
                + '</button>';
        }).join('');
    }
    const sub = document.getElementById('rogueRewardSub');
    if (sub) {
        sub.textContent = s.pendingLevelUps > 1
            ? '升级奖励 · Lv.' + s.level + ' · 还有 ' + s.pendingLevelUps + ' 次选择'
            : '升级奖励 · Lv.' + s.level + ' · 按 1 / 2 / 3 快速选择';
    }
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
    s.upgradeLog.push(up.name);
    s.upgradeCount++;
    s.pendingLevelUps = Math.max(0, s.pendingLevelUps - 1);
    rogueRenderUpgradeList();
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
function rogueGainExp(amount) {
    const s = rogueState;
    if (!s || !(amount > 0)) return;
    const hero = s.hero;
    s.totalExp += amount;
    s.exp += amount;
    while (s.exp >= s.expNext) {
        s.exp -= s.expNext;
        s.level++;
        s.expNext = 20 + (s.level - 1) * 12;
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

function rogueKillReward(unit, s) {
    const step = Math.floor(s.elapsed / 30);
    if (unit && unit.isRogueBoss) {
        return { exp: 60 + step * 15, gold: 50 + step * 8 };
    }
    return { exp: 10 + step * 3, gold: 5 + step * 2 };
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
    if (!s) return;
    const hero = s.hero;
    if (s.killHealPct > 0 && hero && hero.hp > 0 && hero.hp < hero.maxHp) {
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * s.killHealPct);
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
    const infoEl = document.getElementById('gameOverInfo');
    if (infoEl) {
        infoEl.textContent = '存活 ' + rogueFormatTime(s.elapsed) + ' · 击杀 ' + s.kills
            + ' · Lv.' + s.level + ' · 经验 ' + s.totalExp + ' · 金币 ' + s.gold
            + ' · 强化 ' + s.upgradeCount + ' 次';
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
    // 随时间提升的敌方伤害倍率
    s.enemyDamageMul = rogueEnemyDamageMul(s.elapsed);

    // 无限刷怪：每批数量随时间缓慢增加，避免后期瞬间爆量
    s.spawnTimer -= gameSpeed * deltaTime;
    if (s.spawnTimer <= 0) {
        const batch = 1 + Math.min(2, Math.floor(s.elapsed / 150));
        for (let i = 0; i < batch; i++) rogueSpawnEnemy(s, false);
        s.spawnTimer = rogueSpawnInterval(s.elapsed);
    }

    // 定期 Boss
    if (s.elapsed >= s.nextBossAt) {
        rogueSpawnEnemy(s, true);
        rogueSpawnEnemy(s, false);
        rogueSpawnEnemy(s, false);
        s.nextBossAt += ROGUE_BOSS_INTERVAL;
        rogueShowBanner('BOSS 出现', '精英敌人加入战场', true);
        rogueSetPhaseText('Boss 出现');
    }

    // 威胁等级提示
    const step = Math.floor(s.elapsed / ROGUE_THREAT_STEP);
    if (step > s.threatStep) {
        s.threatStep = step;
        if (s.elapsed < s.nextBossAt - ROGUE_BOSS_INTERVAL / 2) {
            rogueShowBanner('威胁提升', '敌军数量与强度上升', false);
        }
    }

    // 击杀统计与奖励
    for (let i = 0; i < characters.length; i++) {
        const c = characters[i];
        if (!c || c.team !== 'blue' || c.hp > 0 || c._rogueCounted) continue;
        c._rogueCounted = true;
        s.kills++;
        const reward = rogueKillReward(c, s);
        rogueGainExp(Math.round(reward.exp * (1 + s.expBonus)));
        s.gold += Math.round(reward.gold * (1 + s.goldBonus));
        rogueOnKill(c);
    }
    if (gameOver) return;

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

function rogueStartRun() {
    const hero = characters.find(function (c) { return c.team === 'red' && c.hp > 0; });
    if (!hero) return;
    // 开新局前收起可能残留的弹层
    const rewardEl = document.getElementById('rogueRewardOverlay');
    if (rewardEl) rewardEl.style.display = 'none';
    const shopEl = document.getElementById('rogueShopOverlay');
    if (shopEl) shopEl.style.display = 'none';
    rogueState = {
        active: true,
        hero: hero,
        heroKey: currentRedChar,
        elapsed: 0,
        kills: 0,
        level: 1,
        exp: 0,
        expNext: 20,
        totalExp: 0,
        gold: 0,
        expBonus: 0,
        goldBonus: 0,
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
        spawnTimer: 1.2,
        nextBossAt: ROGUE_FIRST_BOSS_AT,
        threatStep: 0
    };
    // 初始移速提升，配合大幅扩大的地图
    if (Number.isFinite(hero.speed)) hero.speed *= 1.4;
    if (Number.isFinite(hero.currentSpeed) && hero.currentSpeed > 0) hero.currentSpeed *= 1.4;
    normalizeVelocity(hero);
    rogueInstallHero(hero);
    rogueRenderUpgradeList();
    rogueShowBanner('生存开始', '敌军将持续涌入，撑得越久越危险', false);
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
})();
