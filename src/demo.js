// 图鉴技能演示（游戏侧）：game.html?demo=1&char=角色key&skill=技能id&title=标题
// 规则：
//   1. 环境一律用开局默认值（倍速 / 配平 / 地图 / 非沉浸），不继承玩家上次的设置；
//   2. 每轮用随机种子，演示内容因此不会每次完全一样；
//   3. 不再按时间自动重开：木桩无限血 + 演示角色不死，一局一直跑到玩家自己关掉；
//   4. quiet 作用于同队全部单位（避免双生 / 军团里的伙伴插播别的技能），
//      ready 与 setup 只作用于"演示主体"（默认 created[0]，可用 scenario.unit 指定）；
//   5. 木桩可按场景配置还手（减伤 / 格挡 / 反伤这类被动必须有来袭伤害才看得见）。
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

    // 演示环境默认值：与 core.js 的声明初始值保持一致
    const DEMO_PLAYBACK_SPEED = 1.5;
    const DEMO_GAME_SPEED = 0.8;

    // 木桩还手参数（只有配置了 dummyAttack 的场景才会启用）
    const DUMMY_MELEE = { damage: 18, interval: 1500, chaseSpeed: 1.6, gap: 4 };
    const DUMMY_RANGED = { damage: 14, interval: 1600, projectileSpeed: 4.2, radius: 6, life: 5 };

    document.body.classList.add('demo-mode');
    if (title) {
        const badge = document.createElement('div');
        badge.className = 'demo-badge';
        badge.textContent = title;
        document.body.appendChild(badge);
    }

    // 演示环境：全部回到默认，避免图鉴里出现玩家上次对局的倍速 / 配平 / 沉浸状态
    function applyDefaultDemoEnv() {
        currentMode = 'classic';
        playbackSpeed = DEMO_PLAYBACK_SPEED;
        gameSpeed = DEMO_GAME_SPEED;          // 部分角色技能会临时改它，每轮都要复位
        asymBalanceEnabled = true;            // 配平默认开启
        asymAllowDup = true;
        asymAutoEnd = false;                  // 演示永不弹结算
        immersiveMode = false;
        silentSimulation = false;
        onlineReplayActive = false;
        suppressRecentRecord = true;          // 演示不写"最近对局"、不污染战绩统计
        applyMapSize(MAP_BASE_SIZE);
    }

    function randomDemoSeed() {
        // 种子只决定"这一轮演示长什么样"，不参与战斗内随机序列本身，
        // 因此走 newRandomSeed（crypto）而不是 Math.random。
        if (typeof newRandomSeed === 'function') return newRandomSeed();
        return 1;
    }

    function resetDemoState() {
        seedRng(randomDemoSeed());
        battleStep = 0;
        accumulator = 0;
        visualClock = 0;
        nigeLegionCounter = 0;
        damageTracker.clear();
        isPaused = false;
        gameOver = false;
        characters = [];
        projectiles = [];
        floatingTexts = [];
        nigeSpawnQueue = [];
        matchDamage = new Map();
        matchStats = new Map();
        matchTeams = {};
        matchHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
        matchAttackHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
        currentRecipe = null;
        applyDefaultDemoEnv();
        lastTime = 0;
        const overlay = document.getElementById('gameOverOverlay');
        if (overlay) overlay.style.display = 'none';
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
            ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
            ctx.fillStyle = ARENA_TEXT;
            ctx.font = 'bold 11px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText('训练木桩', 0, -this.radius - 6);
            ctx.restore();
        };
        return dummy;
    }

    // 演示角色一律不死：伤害在入口处按"留 1 血"裁剪，任何来源（木桩 / 自损 / DOT）都打不死。
    // 演示不再定时重开，血量见底后就回到「本轮预设血量与半血中的较小值」继续演——
    // 否则角色会长期卡在 1 血（木桩再打只飘 0），而低血档位演示（邓杰 / 低客）回到 50% 血
    // 会直接跳到低档之外，那个演示就白演了。
    function protectUnit(unit, startHp) {
        if (!unit || unit.__demoProtected) return;
        const floorHp = Math.max(1, Math.min(
            Math.round(startHp || unit.maxHp * 0.5),
            Math.round(unit.maxHp * 0.5)
        ));
        const rawTakeDamage = unit.takeDamage;
        if (typeof rawTakeDamage === 'function') {
            unit.takeDamage = function (damage, attacker, texts) {
                if (typeof damage === 'number' && damage > 0) {
                    damage = Math.min(damage, Math.max(0, this.hp - 1));
                    if (damage <= 0) return { killed: false, damage: 0 };
                }
                return rawTakeDamage.call(this, damage, attacker, texts);
            };
        }
        // 直接扣血的路径（DOT / 自损）不经过 takeDamage，每帧收尾再兜一次底
        const rawUpdate = unit.update;
        if (typeof rawUpdate === 'function') {
            unit.update = function (allChars, projList, floatTexts) {
                rawUpdate.call(this, allChars, projList, floatTexts);
                if (this.hp <= 1) this.hp = floorHp;
            };
        }
        unit.__demoProtected = true;
    }

    // 演示引导：游戏里所有单位都是"随机游走 + 撞墙反弹"，没有任何追击逻辑，
    // 所以近战 / 短射程演示里双方很快就会走散，往往只命中第一下。
    // 这里只在主体离开 keepGap 时把速度指向木桩；突进 / 贯穿 / 蓄力这类由角色自己
    // 接管位移的状态不介入，免得看起来像被外力拖动。
    function attachKeepNear(unit, dummy, gap) {
        if (!unit || !dummy || unit.__demoKeepNear) return;
        const rawUpdate = unit.update;
        unit.update = function (allChars, projList, floatTexts) {
            rawUpdate.call(this, allChars, projList, floatTexts);
            if (this.hp <= 0 || dummy.hp <= 0) return;
            if (this.isDashing || this.isPiercing || this.isCharging || this.smallDashActive) return;
            const dx = dummy.x - this.x;
            const dy = dummy.y - this.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= gap || dist < 0.001) return;
            const speed = this.currentSpeed || this.speed || BASE_SPEED;
            this.vx = (dx / dist) * speed;
            this.vy = (dy / dist) * speed;
            normalizeVelocity(this);
        };
        unit.__demoKeepNear = true;
    }

    // 木桩还手：melee 会贴上来近战，ranged 会朝演示角色丢粉笔。
    // 只用于展示「减伤 / 格挡 / 护盾 / 反伤 / 受击叠层」这类必须有来袭伤害才成立的机制。
    function attachDummyAttack(dummy, target, mode) {
        const wander = dummy.update;
        const melee = mode === 'melee';
        const cfg = melee ? DUMMY_MELEE : DUMMY_RANGED;
        let nextAttack = battleNow() + cfg.interval / gameSpeed;

        dummy.isDemoAttacker = true;
        dummy.update = function (allChars, projList, floatTexts) {
            wander.call(this);
            if (!target || target.hp <= 0) return;

            const now = battleNow();
            const dist = distance(this.x, this.y, target.x, target.y);
            const reach = this.radius + target.radius + (melee ? cfg.gap : 0);

            if (melee) {
                // 近战：主动贴近，保证减伤 / 格挡演示能稳定发生
                if (dist > reach) {
                    const angle = Math.atan2(target.y - this.y, target.x - this.x);
                    this.x += Math.cos(angle) * cfg.chaseSpeed;
                    this.y += Math.sin(angle) * cfg.chaseSpeed;
                    if (typeof clampToBounds === 'function') clampToBounds(this);
                    return;
                }
                if (now < nextAttack) return;
                nextAttack = now + cfg.interval / gameSpeed;
                const res = target.takeDamage(cfg.damage, this, floatTexts);
                showDamageText(target, res && typeof res.damage === 'number' ? res.damage : cfg.damage, this);
                return;
            }

            // 远程：朝目标丢发粉笔，让「击破 / 格挡弹幕」类被动有东西可挡
            if (now < nextAttack) return;
            if (dist < 60) return;                       // 太近就不丢，免得粉笔刚出生就命中
            nextAttack = now + cfg.interval / gameSpeed;
            const angle = Math.atan2(target.y - this.y, target.x - this.x);
            projList.push({
                type: 'chalk',
                x: this.x,
                y: this.y,
                vx: Math.cos(angle) * cfg.projectileSpeed,
                vy: Math.sin(angle) * cfg.projectileSpeed,
                radius: cfg.radius,
                damage: cfg.damage,
                owner: this,
                color: '#bdc3c7',
                active: true,
                life: cfg.life,
                maxLife: cfg.life
            });
        };
    }

    function startDemo() {
        resetDemoState();

        const type = (typeof CHAR_CLASSES !== 'undefined' && CHAR_CLASSES[charKey]) ? charKey : 'BAIDAN';
        const created = createFighter(type, 'red', PADDING + 70, HEIGHT / 2);

        // 演示主体：默认第一个单位；双生 / 军团这类多单位角色可用 unit 指定
        const subjectIndex = (singleSkill && singleSkill.unit != null) ? singleSkill.unit
            : (scenario && scenario.unit != null ? scenario.unit : 0);
        const featured = created[subjectIndex] || created[0];

        // 按角色 / 技能配置血量：自损类给更高血量，治疗类可预设较低初始血量，木桩默认无限血
        const selfMax = (singleSkill && singleSkill.selfHp)
            || (scenario && scenario.selfHp) || 1000;
        const selfNow = (singleSkill && singleSkill.selfStartHp)
            || (scenario && scenario.selfStartHp) || selfMax;
        const dummyHp = (singleSkill && singleSkill.dummyHp)
            || (scenario && scenario.dummyHp) || 999999;

        const dummy = makeDummy(WIDTH - PADDING - 70, HEIGHT / 2, dummyHp);
        characters.push(dummy);
        // 木桩同样要护住：全A+·邓杰能算出 20^20（约 1e26），一发就把 999999 血的木桩打成负数，
        // 触发结算 → 演示每次都被重置，看起来像"演示老是莫名其妙重开"。
        protectUnit(dummy, dummyHp);
        matchTeams = { red: [type], blue: ['TEST'] };

        if (featured) {
            featured.maxHp = selfMax;
            featured.hp = Math.max(1, Math.min(selfNow, selfMax));

            // quiet 覆盖同队全部单位：演示里不该有"伙伴在旁边放别的技能"的噪音
            const quietFields = (singleSkill && singleSkill.quiet) || [];
            created.forEach(function (unit) {
                if (!unit) return;
                quietFields.forEach(function (field) { unit[field] = Infinity; });
            });

            if (singleSkill) {
                // 演示技能立即可用
                (singleSkill.ready || []).forEach(function (field) {
                    featured[field] = battleNow() - 1e9;
                });
                if (typeof singleSkill.setup === 'function') {
                    singleSkill.setup(featured, dummy, created);
                }
                // startGap 只决定初始站位；近战场景再用 keepGap 让主体拉开后自己走回来
                const startGap = singleSkill.startGap != null ? singleSkill.startGap : 180;
                featured.x = Math.max(
                    PADDING + featured.radius,
                    Math.min(WIDTH - PADDING - featured.radius, dummy.x - startGap)
                );
                featured.y = dummy.y;
            }

            // 确保开局有随机移动方向
            if (Math.hypot(featured.vx || 0, featured.vy || 0) < 0.001) {
                const speed = featured.currentSpeed || featured.speed || BASE_SPEED;
                const angle = rng() * Math.PI * 2;
                featured.vx = Math.cos(angle) * speed;
                featured.vy = Math.sin(angle) * speed;
            }

            protectUnit(featured, selfNow);

            const keepGap = (singleSkill && singleSkill.keepGap != null) ? singleSkill.keepGap : 0;
            if (keepGap > 0) attachKeepNear(featured, dummy, keepGap);

            const attackMode = (singleSkill && singleSkill.dummyAttack)
                || (scenario && scenario.dummyAttack) || null;
            if (attackMode) attachDummyAttack(dummy, featured, attackMode);
        }

        lastTime = 0;
        accumulator = 0;
    }

    // 对局结束（角色阵亡 / 平局）也直接重开：正常情况下不会触发（演示角色不死、木桩无限血）
    window.endMatch = function () { startDemo(); };
    window.endDraw = function () { startDemo(); };
    window.endEndless = function () { startDemo(); };

    setTimeout(startDemo, 50);
})();
