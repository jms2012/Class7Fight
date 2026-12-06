// 合作生存：2 人同队（red）对抗 10 波 AI 敌军（blue）
// 双方使用同一房间种子在本地确定性模拟，服务端只同步选人与种子。
const COOP_TOTAL_WAVES = 10;
const COOP_BOSS_WAVES = { 5: true, 10: true };
// 只选单兵、行为稳定的角色作为波次敌人，避免军团/召唤队列影响可复现性
const COOP_ENEMY_POOL = [
    'GUITOU', 'BAIDAN', 'HEIDAN', 'SHIBING', 'DIKE', 'HEZIHAN', 'DENGJIE', 'PO9',
    'TANGSHUI', 'MABA', 'WENSHI', 'SHINIAN', 'ERSHI', 'LIUCHUANCHUAN', 'MOFANGZHE'
];
const COOP_BOSS_POOL = ['SHIWANG', 'ROACHKING', 'BAIDANGOD', 'NIGE_HERO', 'PO9'];
const COOP_BUFFS = [
    { id: 'atk', name: '攻击强化', desc: '全队攻击 +15%' },
    { id: 'hp', name: '强健身躯', desc: '全队生命上限 +15% 并回满' },
    { id: 'heal', name: '战地治疗', desc: '全队回复 35% 生命' },
    { id: 'speed', name: '疾风步', desc: '全队移速 +12%' }
];

let coopState = null;

// 独立于战斗 rng 的确定性哈希 / 随机源：不影响主随机序列，双方结果一致
function coopHash(seed, salt) {
    let h = (seed >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ ((salt + 0x85ebca6b) >>> 0), 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
}

function coopRng(seed) {
    let s = seed >>> 0;
    return function () {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function coopEnemyHpMul(wave) {
    return 1 + (wave - 1) * 0.15;
}

function coopEnemyAtkMul(wave) {
    return 1 + (wave - 1) * 0.08;
}

function coopWavePlan(wave) {
    const r = coopRng(coopHash(matchSeed >>> 0, wave));
    const boss = !!COOP_BOSS_WAVES[wave];
    const roles = [];
    if (boss) roles.push(COOP_BOSS_POOL[Math.floor(r() * COOP_BOSS_POOL.length)]);
    const count = boss ? 3 : Math.min(5, 1 + Math.floor(wave / 2));
    for (let i = 0; i < count; i++) {
        roles.push(COOP_ENEMY_POOL[Math.floor(r() * COOP_ENEMY_POOL.length)]);
    }
    return { wave: wave, boss: boss, roles: roles };
}

function coopSeatAlive(seat) {
    return characters.some(function (c) {
        return c.team === 'red' && c.coopSeat === seat && c.hp > 0;
    });
}

function coopAnnounce(text) {
    if (typeof roomNotify === 'function') roomNotify(text);
}

// 新生成的玩家单位补上已累积的波间增益（复活 / 补员时使用）
function coopApplyCumulative(unit) {
    if (!coopState || !unit) return;
    if (coopState.atkBuff !== 1) {
        unit.attackMultiplier = (unit.attackMultiplier || 1) * coopState.atkBuff;
    }
    if (coopState.hpBuff !== 1 && Number.isFinite(unit.maxHp) && unit.maxHp > 0) {
        if (!unit._baseMaxHp || unit._baseMaxHp <= 0) unit._baseMaxHp = unit.maxHp;
        const ratio = unit.hp > 0 ? Math.max(0, Math.min(1, unit.hp / unit.maxHp)) : 1;
        unit.maxHp = Math.round(unit._baseMaxHp * coopState.hpBuff);
        unit.hp = Math.max(1, Math.round(unit.maxHp * ratio));
    }
    if (coopState.spdBuff !== 1) {
        unit.speed = (unit.speed || BASE_SPEED) * coopState.spdBuff;
        if (unit.currentSpeed) unit.currentSpeed = unit.currentSpeed * coopState.spdBuff;
        normalizeVelocity(unit);
    }
}

function spawnCoopSeat(seat, roles, x, y) {
    const total = roles.length;
    roles.forEach(function (key, index) {
        const offset = total <= 1 ? 0 : (index - (total - 1) / 2) * 52;
        const created = createFighter(key, 'red', x, y + offset, 1, 1);
        created.forEach(function (unit) {
            unit.coopSeat = seat;
            unit.coopHome = { x: unit.x, y: unit.y };
            coopApplyCumulative(unit);
        });
    });
}

function coopReviveSeat(seat) {
    const roles = (coopState.seatRoles && coopState.seatRoles[seat]) || [];
    const home = (coopState.seatHome && coopState.seatHome[seat]) || { x: PADDING, y: HEIGHT / 2 };
    roles.forEach(function (key, index) {
        const offset = roles.length <= 1 ? 0 : (index - (roles.length - 1) / 2) * 52;
        const created = createFighter(key, 'red', home.x, home.y + offset, 1, 1);
        created.forEach(function (unit) {
            unit.coopSeat = seat;
            unit.coopHome = { x: unit.x, y: unit.y };
            coopApplyCumulative(unit);
            if (unit.maxHp > 0) unit.hp = Math.max(1, Math.round(unit.maxHp * 0.5));
            // 与车轮战补人一致：用主随机序列给出确定性初始方向
            const speed = unit.currentSpeed || unit.speed || BASE_SPEED;
            let angle;
            do {
                angle = rng() * Math.PI * 2;
            } while (Math.abs(Math.cos(angle)) < 0.3 || Math.abs(Math.sin(angle)) < 0.3);
            unit.vx = Math.cos(angle) * speed;
            unit.vy = Math.sin(angle) * speed;
        });
    });
}

function coopStartWave(wave) {
    if (!coopState) return;
    const plan = coopWavePlan(wave);
    coopState.wave = wave;
    coopState.phase = 'fight';
    coopState.waveTime = 0;
    coopState.reviveUsed = { red: false, blue: false };
    coopState.reviveTimer = { red: 0, blue: 0 };
    const mapW = WIDTH - PADDING * 2;
    const mapH = HEIGHT - PADDING * 2;
    const rightX = PADDING + mapW * 0.8;
    const total = plan.roles.length;
    plan.roles.forEach(function (key, index) {
        const t = total <= 1 ? 0.5 : index / (total - 1);
        const y = PADDING + mapH * (0.14 + 0.72 * t);
        const x = rightX + (index % 2 === 0 ? 0 : -24);
        const hpMul = coopEnemyHpMul(wave) * (plan.boss && index === 0 ? 2.2 : 1);
        const atkMul = coopEnemyAtkMul(wave) * (plan.boss && index === 0 ? 1.15 : 1);
        const created = createFighter(key, 'blue', x, y, hpMul, atkMul);
        created.forEach(function (unit) {
            unit.coopWave = wave;
            if (plan.boss && index === 0) unit.coopBoss = true;
        });
    });
    if (plan.boss) {
        coopAnnounce('第 ' + wave + ' 波 · Boss 来袭！');
    } else {
        coopAnnounce('第 ' + wave + ' 波来袭');
    }
    if (battleStep % 6 === 0) coopUpdateHud();
}

function coopPickBuff(wave) {
    const r = coopRng(coopHash(matchSeed >>> 0, 9000 + wave));
    return COOP_BUFFS[Math.floor(r() * COOP_BUFFS.length)];
}

function coopApplyBuff(id) {
    if (!coopState) return;
    characters.forEach(function (unit) {
        if (!unit || unit.team !== 'red' || unit.hp <= 0) return;
        if (id === 'atk') {
            unit.attackMultiplier = (unit.attackMultiplier || 1) * 1.15;
        } else if (id === 'hp') {
            if (!unit._baseMaxHp || unit._baseMaxHp <= 0) unit._baseMaxHp = unit.maxHp;
            unit.maxHp = Math.round(unit.maxHp * 1.15);
            unit.hp = unit.maxHp;
        } else if (id === 'heal') {
            unit.hp = Math.min(unit.maxHp, unit.hp + unit.maxHp * 0.35);
        } else if (id === 'speed') {
            unit.speed = (unit.speed || BASE_SPEED) * 1.12;
            if (unit.currentSpeed) unit.currentSpeed = unit.currentSpeed * 1.12;
            normalizeVelocity(unit);
        }
    });
    if (id === 'atk') coopState.atkBuff *= 1.15;
    else if (id === 'hp') coopState.hpBuff *= 1.15;
    else if (id === 'speed') coopState.spdBuff *= 1.12;
}

function coopClearWave() {
    if (!coopState) return;
    coopState.cleared = coopState.wave;
    if (coopState.wave >= COOP_TOTAL_WAVES) {
        endCoop(true);
        return;
    }
    // 波次间基础恢复：全队存活单位回复 20% 生命，再叠加随机增益
    characters.forEach(function (unit) {
        if (!unit || unit.team !== 'red' || unit.hp <= 0) return;
        unit.hp = Math.min(unit.maxHp, unit.hp + unit.maxHp * 0.2);
    });
    const buff = coopPickBuff(coopState.wave + 1);
    coopState.buffName = buff.name;
    coopApplyBuff(buff.id);
    coopState.phase = 'intermission';
    coopState.timer = 2.8;
    coopAnnounce('第 ' + coopState.wave + ' 波清除 · 全队恢复 20% · 增益：' + buff.desc);
}

function coopUpdateHud() {
    const box = document.getElementById('coopStats');
    if (!box) return;
    const active = currentMode === 'online' && onlineRoomMode === 'coop' && !!coopState;
    box.style.display = active ? 'flex' : 'none';
    if (!active) return;
    const waveEl = document.getElementById('coopWave');
    const phaseEl = document.getElementById('coopPhase');
    const buffEl = document.getElementById('coopBuff');
    const enemyEl = document.getElementById('coopEnemy');
    if (waveEl) waveEl.textContent = '第 ' + coopState.wave + ' / ' + COOP_TOTAL_WAVES + ' 波';
    if (phaseEl) {
        phaseEl.textContent = coopState.phase === 'intermission'
            ? '休整 ' + Math.max(0, coopState.timer).toFixed(1) + 's'
            : '进攻中';
    }
    if (buffEl) buffEl.textContent = coopState.buffName || '—';
    if (enemyEl) {
        const alive = characters.filter(function (c) { return c.team === 'blue' && c.hp > 0; }).length;
        enemyEl.textContent = alive + ' 名';
    }
}

function coopUpdate() {
    if (!coopState || gameOver) return;
    const dt = gameSpeed * deltaTime;

    if (coopState.phase === 'intermission') {
        coopState.timer -= dt;
        if (coopState.timer <= 0) coopStartWave(coopState.wave + 1);
    } else if (coopState.phase === 'fight') {
        coopState.waveTime += dt;
    }

    if (gameOver) return;

    // 队友救援：一方全灭、另一方仍有存活单位时，3 秒后以半血复活（每波每人一次）
    ['red', 'blue'].forEach(function (seat) {
        const other = seat === 'red' ? 'blue' : 'red';
        if (coopSeatAlive(seat)) return;
        if (!coopSeatAlive(other)) return;
        if (coopState.reviveUsed[seat]) return;
        if (!coopState.reviveTimer[seat]) {
            coopState.reviveTimer[seat] = 3;
            coopAnnounce((seat === 'red' ? '玩家 1' : '玩家 2') + ' 倒下，队友正在救援…');
            return;
        }
        coopState.reviveTimer[seat] -= dt;
        if (coopState.reviveTimer[seat] <= 0) {
            coopState.reviveTimer[seat] = 0;
            coopState.reviveUsed[seat] = true;
            if (!coopSeatAlive(seat)) {
                coopReviveSeat(seat);
                coopAnnounce((seat === 'red' ? '玩家 1' : '玩家 2') + ' 被队友救起！');
            }
        }
    });

    // 防卡死：单波超过 120 游戏秒仍未结束，直接清场推进，避免双方互相僵持
    if (coopState.phase === 'fight' && coopState.waveTime > 120) {
        characters.forEach(function (unit) {
            if (unit && unit.team === 'blue' && unit.hp > 0) unit.hp = 0;
        });
    }

    const blueAlive = characters.some(function (c) { return c.team === 'blue' && c.hp > 0; });
    if (coopState.phase === 'fight' && !blueAlive) {
        coopClearWave();
        if (gameOver) return;
    }

    if (!characters.some(function (c) { return c.team === 'red' && c.hp > 0; })) {
        endCoop(false);
        return;
    }

    if (battleStep % 6 === 0) coopUpdateHud();
}

function startCoopSurvival(seatRed, seatBlue) {
    const mapW = WIDTH - PADDING * 2;
    const mapH = HEIGHT - PADDING * 2;
    const leftX = PADDING + mapW * 0.28;
    const midY = PADDING + mapH / 2;
    const redHome = { x: leftX, y: midY - mapH * 0.16 };
    const blueHome = { x: leftX, y: midY + mapH * 0.16 };
    coopState = {
        wave: 0,
        cleared: 0,
        phase: 'prep',
        timer: 0,
        waveTime: 0,
        atkBuff: 1,
        hpBuff: 1,
        spdBuff: 1,
        buffName: '—',
        reviveUsed: { red: false, blue: false },
        reviveTimer: { red: 0, blue: 0 },
        seatRoles: {
            red: (seatRed || []).slice(),
            blue: (seatBlue || []).slice()
        },
        seatHome: { red: redHome, blue: blueHome }
    };
    spawnCoopSeat('red', coopState.seatRoles.red, redHome.x, redHome.y);
    spawnCoopSeat('blue', coopState.seatRoles.blue, blueHome.x, blueHome.y);
    const label = document.getElementById('blueTeamLabel');
    if (label) label.textContent = '敌军:';
    coopStartWave(1);
    coopUpdateHud();
}

function endCoop(victory) {
    if (gameOver) return;
    gameOver = true;
    lastSimWinner = victory ? 'red' : 'blue';
    if (silentSimulation) return;
    setImmersiveMode(false);

    const cleared = coopState ? coopState.cleared : 0;
    const seconds = (battleNow() / 1000).toFixed(1);
    const kills = characters.filter(function (c) { return c.team === 'blue' && c.hp <= 0; }).length;
    document.getElementById('gameOverTitle').textContent = victory ? '合作通关！' : '合作失败';
    document.getElementById('gameOverInfo').textContent = victory
        ? '全队清空 ' + COOP_TOTAL_WAVES + ' 波敌军 · 用时 ' + seconds + 's · 击杀 ' + kills
            + ' · 总伤害 ' + Math.round(matchTotalDamage())
        : '坚持到第 ' + Math.max(1, cleared + 1) + ' 波（已清除 ' + cleared + ' 波）· 用时 '
            + seconds + 's · 击杀 ' + kills + ' · 总伤害 ' + Math.round(matchTotalDamage());
    renderMatchDamage();
    renderMatchStats();
    document.getElementById('gameOverOverlay').style.display = 'flex';
    if (!suppressRecentRecord) {
        recordRecentMatch({
            title: victory ? '合作通关' : '合作失败',
            sub: currentModeLabel() + ' · ' + seconds + 's · 清除 ' + cleared + ' 波 · 总伤害 '
                + Math.round(matchTotalDamage()),
            lineup: describeMatchTeams(),
            recipe: currentRecipe ? JSON.parse(JSON.stringify(currentRecipe)) : null
        });
    }
    const coopBox = document.getElementById('coopStats');
    if (coopBox) coopBox.style.display = 'none';
    if (currentMode === 'online') {
        const roomBtn = document.getElementById('backToRoomBtn');
        if (roomBtn) roomBtn.style.display = '';
        if (typeof notifyRoomMatchEnd === 'function') notifyRoomMatchEnd(victory ? 'red' : 'blue');
    }
}
