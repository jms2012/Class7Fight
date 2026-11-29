// 图鉴技能演示（游戏侧）：game.html?demo=1&char=角色key&skill=技能id&title=标题
(function () {
    const params = new URLSearchParams(location.search);
    if (params.get('demo') !== '1') return;

    const charKey = params.get('char') || '';
    const skillId = params.get('skill') || 'all';
    const title = params.get('title') || '';
    const scenario = (typeof DEMO_SCENARIOS !== 'undefined' && charKey) ? DEMO_SCENARIOS[charKey] : null;
    const singleSkill = !!scenario && skillId !== 'all'
        ? (scenario.skills.find(s => s.id === skillId) || null)
        : null;

    const DEMO_DURATION_MS = 16000;
    let restartTimer = null;
    let loopCount = 0;

    document.body.classList.add('demo-mode');
    if (title) {
        const badge = document.createElement('div');
        badge.className = 'demo-badge';
        badge.textContent = title;
        document.body.appendChild(badge);
    }

    function resetDemoState() {
        if (restartTimer) {
            clearTimeout(restartTimer);
            restartTimer = null;
        }
        loopCount++;
        // 每轮换一个固定种子：同角色演示可复现，又不会每轮完全一样
        seedRng((0x51f0 + loopCount * 7919) >>> 0);
        battleStep = 0;
        accumulator = 0;
        visualClock = 0;
        nigeLegionCounter = 0;
        damageTracker.clear();
        isPaused = false;
        gameOver = false;
        silentSimulation = false;
        immersiveMode = false;
        currentMode = 'classic';
        characters = [];
        projectiles = [];
        floatingTexts = [];
        nigeSpawnQueue = [];
        matchDamage = new Map();
        matchStats = new Map();
        matchTeams = {};
        matchHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
        matchAttackHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
        applyMapSize(MAP_BASE_SIZE);
        lastTime = 0;
        document.getElementById('gameOverOverlay').style.display = 'none';
    }

    function makeDummy(x, y, hp) {
        // id 设为 -1：其他角色做碰撞判定时不会因「对方 id 更大」而跳过木桩
        const dummy = new Test(x, y, '#95a5a6', 'blue', -1);
        dummy.name = '训练木桩';
        dummy.maxHp = hp;
        dummy.hp = hp;
        // 木桩不再站桩：开局随机方向移动，碰到边界反弹
        dummy.speed = BASE_SPEED * 0.75;
        const angle = rng() * Math.PI * 2;
        dummy.vx = Math.cos(angle) * dummy.speed;
        dummy.vy = Math.sin(angle) * dummy.speed;
        dummy.update = function () {
            if (this.hp <= 0) return;
            this.x += this.vx * gameSpeed * deltaTime * 60;
            this.y += this.vy * gameSpeed * deltaTime * 60;
            const left = PADDING + this.radius;
            const right = WIDTH - PADDING - this.radius;
            const top = PADDING + this.radius;
            const bottom = HEIGHT - PADDING - this.radius;
            if (this.x < left) { this.x = left; this.vx = Math.abs(this.vx); }
            else if (this.x > right) { this.x = right; this.vx = -Math.abs(this.vx); }
            if (this.y < top) { this.y = top; this.vy = Math.abs(this.vy); }
            else if (this.y > bottom) { this.y = bottom; this.vy = -Math.abs(this.vy); }
            normalizeVelocity(this);
        };
        dummy.draw = function (ctx) {
            if (this.hp <= 0) return;
            ctx.save();
            ctx.translate(this.x, this.y);
            ctx.fillStyle = '#95a5a6';
            ctx.beginPath();
            ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#2c3e50';
            ctx.font = 'bold 11px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText('训练木桩', 0, -this.radius - 6);
            ctx.restore();
        };
        return dummy;
    }

    function startDemo() {
        resetDemoState();

        const type = (typeof CHAR_CLASSES !== 'undefined' && CHAR_CLASSES[charKey]) ? charKey : 'BAIDAN';
        const created = createFighter(type, 'red', PADDING + 70, HEIGHT / 2);
        const featured = created[0];

        // 按角色 / 技能配置血量：自损类给更高血量，治疗类可预设较低初始血量，木桩默认超高血量
        const selfMax = (singleSkill && singleSkill.selfHp)
            || (scenario && scenario.selfHp) || 1000;
        const selfNow = (singleSkill && singleSkill.selfStartHp)
            || (scenario && scenario.selfStartHp) || selfMax;
        const dummyHp = (singleSkill && singleSkill.dummyHp)
            || (scenario && scenario.dummyHp) || 999999;

        const dummy = makeDummy(WIDTH - PADDING - 70, HEIGHT / 2, dummyHp);
        characters.push(dummy);
        matchTeams = { red: [type], blue: ['TEST'] };

        if (featured) {
            featured.maxHp = selfMax;
            featured.hp = Math.max(1, Math.min(selfNow, selfMax));
        }

        if (singleSkill && featured) {
            // 其他技能冷却拉到最大：对应时间戳设为 Infinity，永远不会到期
            (singleSkill.quiet || []).forEach(function (field) {
                featured[field] = Infinity;
            });
            // 演示技能立即可用
            (singleSkill.ready || []).forEach(function (field) {
                featured[field] = battleNow() - 1e9;
            });
            if (typeof singleSkill.setup === 'function') {
                singleSkill.setup(featured, dummy);
            }
            // 只决定初始站位，之后角色按自身逻辑随机移动、撞墙反弹，不跟随木桩
            const startDist = singleSkill.startDistance != null
                ? singleSkill.startDistance
                : (singleSkill.holdDistance != null ? singleSkill.holdDistance : 180);
            featured.x = Math.max(
                PADDING + featured.radius,
                Math.min(WIDTH - PADDING - featured.radius, dummy.x - startDist)
            );
            featured.y = dummy.y;
            // 确保开局有随机移动方向
            if (Math.hypot(featured.vx || 0, featured.vy || 0) < 0.001) {
                const speed = featured.currentSpeed || featured.speed || BASE_SPEED;
                const angle = rng() * Math.PI * 2;
                featured.vx = Math.cos(angle) * speed;
                featured.vy = Math.sin(angle) * speed;
            }
        }

        lastTime = 0;
        accumulator = 0;
        restartTimer = setTimeout(startDemo, DEMO_DURATION_MS);
    }

    // 对局结束（角色阵亡 / 平局）也直接重开，演示不显示结算界面
    window.endMatch = function () { startDemo(); };
    window.endDraw = function () { startDemo(); };
    window.endEndless = function () { startDemo(); };

    setTimeout(startDemo, 50);
})();
