// 双人同屏（local2p）：手动移动 / 普攻 / 技能 / 大招
// 首批 5 名角色使用显式适配表（方法名、传参、冷却字段）；其余角色走自动识别回退。
(function () {
    if (typeof window === 'undefined') return;

    // ===== 显式适配：前 5 名角色 =====
    // attack: n=方法名 a=参数形态 cd=冷却字段(或数值ms) last=内部冷却字段
    var ADAPTERS = {
        GuiTou: {
            attack: { n: 'chargeAction', a: 'floats', cd: 'chargeInterval', last: 'lastChargeTime' },
            // 不拦截：chargeAction 内部会调用 fireLaser 发射蓄力激光
            skill: { n: 'fireLaser', a: 'floats', cd: 900, noBlock: true }
        },
        BaiDan: {
            attack: { n: 'attack', a: 'proj', cd: 'attackInterval', last: 'lastAttackTime' }
        },
        BaiDanGod: {
            // attack() 内含蓄力推进逻辑，必须由主循环补 tick，否则蓄力永远走不完
            attack: { n: 'attack', a: 'proj', cd: 'attackInterval', last: 'lastAttackTime' },
            // K = 吃汉堡（沿用原 9 秒间隔；自动吃汉堡被拦截，改为手动）
            skill: { n: 'updateBurgerBuff', a: 'floats', cd: 'burgerInterval' },
            tickCharge: true
        },
        MaoNai: {
            attack: { n: 'attack', a: 'charsProjFloats', cd: 'attackInterval', last: 'lastAttackTime' }
        },
        MaoNaiFist: {
            attack: { n: 'attack', a: 'charsProj', cd: 'fistInterval', last: 'lastFistTime' }
        },
        HeiDan: {
            attack: { n: 'attack', a: 'projFloats', cd: 'attackInterval', last: 'lastAttackTime' }
        },
        ShiNianZhiHou: {
            attack: { n: 'attack', a: 'projFloats', cd: 'attackInterval', last: 'lastAttackTime' }
        },
        ErShi: {
            // 无 attack 方法：手动起手砸击，并把自动间隔停掉
            attack: { n: 'beginSlam', a: 'now', cd: 'slamInterval', last: 'lastSlamTime' },
            blockAutoSlam: true
        },
        LiuChuanChuan: {
            attack: { n: 'attack', a: 'proj', cd: 'attackInterval', last: 'lastAttackTime' }
        },
        LiuwangBaoZihan: {
            attack: { n: 'attack', a: 'proj', cd: 'attackInterval', last: 'lastAttackTime' }
        }
    };

    var ATTACK_NAMES = ['attack', 'shoot', 'fire', 'chargeAction', 'cast', 'throw'];
    var NOOP = function () { };
    var EXCLUDE_RE = /^(update|get|set|on|is|has|check|draw|clamp|normalize|find|apply|record|show|spawn|add|remove|clear|sync|compute|render|take|die|reset|handle|create|init)/i;

    var keys = Object.create(null);
    var joy = { p1: { x: 0, y: 0, on: false }, p2: { x: 0, y: 0, on: false } };
    var installedMatch = false;
    var suppressFull = false;

    function isActive() {
        if (typeof currentMode === 'undefined' || currentMode !== 'local2p' || gameOver) return false;
        if (typeof characters === 'undefined' || !characters.length) return false;
        for (var i = 0; i < characters.length; i++) {
            var c = characters[i];
            if (c && (c.team === 'red' || c.team === 'blue') && c.hp > 0) return true;
        }
        return false;
    }

    function unitOf(team) {
        if (typeof characters === 'undefined') return null;
        for (var i = 0; i < characters.length; i++) {
            var c = characters[i];
            if (c && c.team === team && c.hp > 0) return c;
        }
        return null;
    }

    function callPat(u, fn, pat) {
        if (pat === 'floats') return fn.call(u, floatingTexts);
        if (pat === 'proj') return fn.call(u, projectiles);
        if (pat === 'chars') return fn.call(u, characters);
        if (pat === 'charsProj') return fn.call(u, characters, projectiles);
        if (pat === 'charsProjFloats') return fn.call(u, characters, projectiles, floatingTexts);
        if (pat === 'projFloats') return fn.call(u, projectiles, floatingTexts);
        if (pat === 'now') return fn.call(u, battleNow());
        if (fn.length >= 3) return fn.call(u, characters, projectiles, floatingTexts);
        if (fn.length === 2) return fn.call(u, characters, projectiles);
        if (fn.length === 1) return fn.call(u, projectiles);
        return fn.call(u);
    }

    function collectMethods(u) {
        var coreSkills = [];
        var aux = [];
        var ults = [];
        var seen = Object.create(null);
        var proto = Object.getPrototypeOf(u);
        while (proto && proto !== Object.prototype) {
            Object.getOwnPropertyNames(proto).forEach(function (n) {
                if (seen[n]) return;
                seen[n] = true;
                if (EXCLUDE_RE.test(n)) return;
                var isSkill = /^(try|use|cast|release|fire|summon)/i.test(n)
                    || /(skill|ult|decoy|swap|summon|charge|dash|whistle|punish|special)/i.test(n);
                if (!isSkill) return;
                var fn;
                try { fn = u[n]; } catch (err) { return; }
                if (typeof fn !== 'function') return;
                if (/ult/i.test(n)) ults.push([n, fn]);
                else if (/(skill|special)/i.test(n)) coreSkills.push([n, fn]);
                else aux.push([n, fn]);
            });
            proto = Object.getPrototypeOf(proto);
        }
        return { skills: coreSkills.concat(aux), ults: ults };
    }

    function patchUnit(u) {
        if (!u || u._l2pPatched) return;
        u._l2pPatched = true;
        var ad = (u.constructor && ADAPTERS[u.constructor.name]) || null;
        u._l2pAdapter = ad;

        // 有显式适配表时，不再自动扫描 helper 方法（如 fireChalkVolley），避免技能栏误触
        var found = ad ? { skills: [], ults: [] } : collectMethods(u);
        u._l2pOrigAttack = null;
        u._l2pAtkPat = null;
        u._l2pAtkCd = 0;
        u._l2pAtkLastField = null;
        var attackName = null;

        if (ad && ad.attack && typeof u[ad.attack.n] === 'function') {
            attackName = ad.attack.n;
            u._l2pOrigAttack = u[ad.attack.n];
            u._l2pAtkPat = ad.attack.a;
            u._l2pAtkCd = ad.attack.cd;
            u._l2pAtkCdVal = (typeof ad.attack.cd === 'string') ? u[ad.attack.cd] : ad.attack.cd;
            u._l2pAtkLastField = ad.attack.last;
            u[attackName] = NOOP;
        } else {
            for (var ai = 0; ai < ATTACK_NAMES.length; ai++) {
                var an = ATTACK_NAMES[ai];
                if (typeof u[an] === 'function') {
                    u._l2pOrigAttack = u[an];
                    attackName = an;
                    u[an] = NOOP;
                    break;
                }
            }
        }

        var keep = function (p) { return p[0] !== attackName; };
        u._l2pSkills = found.skills.filter(keep);
        u._l2pUlts = found.ults.filter(keep);

        if (ad && ad.skill && typeof u[ad.skill.n] === 'function') {
            u._l2pSkills.unshift([ad.skill.n, u[ad.skill.n], ad.skill.a, ad.skill.cd, ad.skill.noBlock]);
            u[ad.skill.n] = NOOP;
        }
        if (ad && ad.ult && typeof u[ad.ult.n] === 'function') {
            u._l2pUlts.unshift([ad.ult.n, u[ad.ult.n], ad.ult.a, ad.ult.cd]);
            u[ad.ult.n] = NOOP;
        }

        // 只拦截真正的技能/大招；aux（位移/换位）保留自动，避免普攻路径被拦死
        u._l2pSkills.forEach(function (p) {
            if ((p[2] && !p[4]) || (!p[2] && /(skill|special)/i.test(p[0]))) u[p[0]] = NOOP;
        });
        u._l2pUlts.forEach(function (p) { u[p[0]] = NOOP; });

        u._l2pExec = (typeof u.executePendingAttack === 'function') ? u.executePendingAttack : null;
        if (ad && ad.blockAutoSlam && u.slamInterval) u.slamInterval = 1e9;
        u._l2pCd = Object.create(null);
        u._l2pLastAtk = -1e9;
        u._l2pReady = {};
        u.move = function () { moveUnit(u); };
    }

    function moveUnit(u) {
        var j = u.team === 'red' ? joy.p1 : joy.p2;
        var dx = j.mx || 0;
        var dy = j.my || 0;
        if (Math.abs(dx) + Math.abs(dy) < 0.06) {
            u.vx = 0;
            u.vy = 0;
            return;
        }
        var mag = Math.hypot(dx, dy) || 1;
        var speed = (u.currentSpeed || u.speed || BASE_SPEED) * 1.15;
        u.vx = dx / mag * speed;
        u.vy = dy / mag * speed;
        u.x += u.vx * gameSpeed * deltaTime * 60;
        u.y += u.vy * gameSpeed * deltaTime * 60;
        if (typeof clampToBounds === 'function') clampToBounds(u);
    }

    function syncKeys() {
        var p1 = { x: 0, y: 0 };
        var p2 = { x: 0, y: 0 };
        if (joy.p1.on) { p1 = { x: joy.p1.x, y: joy.p1.y }; }
        else {
            if (keys.KeyA) p1.x -= 1;
            if (keys.KeyD) p1.x += 1;
            if (keys.KeyW) p1.y -= 1;
            if (keys.KeyS) p1.y += 1;
        }
        if (joy.p2.on) { p2 = { x: joy.p2.x, y: joy.p2.y }; }
        else {
            if (keys.ArrowLeft) p2.x -= 1;
            if (keys.ArrowRight) p2.x += 1;
            if (keys.ArrowUp) p2.y -= 1;
            if (keys.ArrowDown) p2.y += 1;
        }
        joy.p1.mx = p1.x; joy.p1.my = p1.y;
        joy.p2.mx = p2.x; joy.p2.my = p2.y;
    }

    function ensureTarget(u) {
        if (typeof findNearestEnemy !== 'function' || typeof characters === 'undefined') return;
        var t = null;
        try { t = findNearestEnemy(u, characters); } catch (err) { t = null; }
        if (t) {
            u.target = t;
            if (u.enemy === undefined || u.enemy === null) u.enemy = t;
        }
    }

    function attackCd(u) {
        var raw = u._l2pAtkCdVal || u._l2pAtkCd;
        if (typeof raw === 'string') raw = u[raw];
        if (!raw) raw = u.attackInterval || 800;
        return Math.max(60, raw / gameSpeed);
    }

    function doAttack(u) {
        if (!u || !u._l2pOrigAttack) return;
        // 蓄力中不重复起手（推进交给 updateLocal2P 的 tick）
        if (u._l2pAdapter && u._l2pAdapter.tickCharge && u.isCharging) return;
        var now = battleNow();
        var cd = attackCd(u);
        if (now - (u._l2pLastAtk || -1e9) < cd) return;
        u._l2pLastAtk = now;
        if (u._l2pAtkLastField && u[u._l2pAtkLastField] !== undefined) {
            u[u._l2pAtkLastField] = now - cd - 1;
        } else if (u.lastAttackTime !== undefined) {
            u.lastAttackTime = now - cd - 1;
        }
        ensureTarget(u);
        u._l2pReady.atk = now + cd;
        u._l2pReady.atkDur = cd;
        try { callPat(u, u._l2pOrigAttack, u._l2pAtkPat); } catch (err) { /* 忽略 */ }
    }

    function doSkill(u, isUlt) {
        if (!u || !u._l2pCd) return;
        var list = isUlt ? u._l2pUlts : u._l2pSkills;
        var pair = null;
        if (isUlt) {
            pair = list && list.length ? list[0]
                : (u._l2pSkills.length > 1 ? u._l2pSkills[1] : null);
        } else {
            pair = list && list.length ? list[0] : null;
        }
        if (!pair) return;
        var now = battleNow();
        var rawCd = pair[3] || (isUlt ? 2000 : 1500);
        if (typeof rawCd === 'string') rawCd = u[rawCd] || 1500;
        var cd = Math.max(200, rawCd / gameSpeed);
        var lastCd = u._l2pCd[pair[0]];
        if (lastCd !== undefined && now - lastCd < cd) return;
        u._l2pCd[pair[0]] = now;
        var slot = isUlt ? 'ult' : 'skill';
        u._l2pReady[slot] = now + cd;
        u._l2pReady[slot + 'Dur'] = cd;
        ensureTarget(u);
        Object.keys(u).forEach(function (k) {
            if (/^last/i.test(k) && !/attack/i.test(k)) u[k] = -1e9;
        });
        try { callPat(u, pair[1], pair[2]); } catch (err) { /* 忽略 */ }
    }

    // ===== HUD =====
    var hud = null;
    function hudSideHtml(n) {
        return '<div class="l2p-hud-side" data-side="' + n + '">'
            + '<div class="l2p-hud-top"><span class="l2p-hud-name"></span><span class="l2p-hud-hp"></span></div>'
            + '<div class="l2p-hud-bar"><i></i></div>'
            + '<div class="l2p-hud-skills">'
            + '<div class="l2p-hud-skill" data-a="atk"><span>攻</span><b></b></div>'
            + '<div class="l2p-hud-skill" data-a="skill"><span>技</span><b></b></div>'
            + '<div class="l2p-hud-skill" data-a="ult"><span>大</span><b></b></div>'
            + '</div></div>';
    }
    function buildHud() {
        if (hud) return;
        hud = document.createElement('div');
        hud.id = 'l2pHud';
        hud.innerHTML = hudSideHtml(1) + hudSideHtml(2);
        document.body.appendChild(hud);
    }

    function updateHud() {
        buildHud();
        if (!hud) return;
        var now = battleNow();
        [['red', 1, '玩家1'], ['blue', 2, '玩家2']].forEach(function (cfg) {
            var el = hud.querySelector('.l2p-hud-side[data-side="' + cfg[1] + '"]');
            var u = unitOf(cfg[0]);
            if (!el || !u) return;
            var pct = Math.max(0, Math.min(1, u.hp / (u.maxHp || 1)));
            var nameEl = el.querySelector('.l2p-hud-name');
            var hpEl = el.querySelector('.l2p-hud-hp');
            var barEl = el.querySelector('.l2p-hud-bar i');
            if (nameEl) nameEl.textContent = cfg[2] + ' · ' + (u.name || '');
            if (hpEl) hpEl.textContent = Math.round(u.hp) + '/' + Math.round(u.maxHp || 0);
            if (barEl) barEl.style.width = (pct * 100).toFixed(1) + '%';

            var has = {
                atk: !!u._l2pOrigAttack,
                skill: u._l2pSkills.length > 0,
                ult: u._l2pUlts.length > 0 || u._l2pSkills.length > 1
            };
            el.querySelectorAll('.l2p-hud-skill').forEach(function (node) {
                var a = node.getAttribute('data-a');
                var b = node.querySelector('b');
                node.classList.toggle('off', !has[a]);
                var until = (u._l2pReady && u._l2pReady[a]) || 0;
                var dur = (u._l2pReady && u._l2pReady[a + 'Dur']) || 1;
                var left = until - now;
                var p = left > 0 ? left / dur : 0;
                if (b) {
                    b.style.setProperty('--p', (p * 100).toFixed(1));
                    b.textContent = left > 0 ? (Math.ceil(left / 100) / 10).toFixed(1) : '';
                }
            });
        });
        hud.style.display = 'flex';
    }

    // 蓄力型角色：攻击方法被拦截后，由这里推进蓄力并在结束时结算
    function tickCharges() {
        [unitOf('red'), unitOf('blue')].forEach(function (u) {
            if (!u || !u._l2pAdapter || !u._l2pAdapter.tickCharge || !u.isCharging) return;
            u.chargeRemain -= gameSpeed * deltaTime;
            if (u.chargeRemain <= 0) {
                u.isCharging = false;
                try { if (u._l2pExec) u._l2pExec.call(u, projectiles); } catch (err) { /* 忽略 */ }
            }
        });
    }

    function updateLocal2P() {
        if (!isActive()) {
            suppressFull = false;
            if (document.body && document.body.classList.contains('l2p-play')) {
                document.body.classList.remove('l2p-play');
            }
            installedMatch = false;
            setUI(false);
            return;
        }
        installedMatch = true;
        if (document.body && !suppressFull && !document.body.classList.contains('l2p-play')) {
            document.body.classList.add('l2p-play');
        }
        syncKeys();
        if (joy.p1.on) { joy.p1.mx = joy.p1.x; joy.p1.my = joy.p1.y; }
        if (joy.p2.on) { joy.p2.mx = joy.p2.x; joy.p2.my = joy.p2.y; }
        patchUnit(unitOf('red'));
        patchUnit(unitOf('blue'));
        tickCharges();
        setUI(true);
        updateHud();
    }
    window.updateLocal2P = updateLocal2P;

    // 结算时主动收尾：主循环在 gameOver 后停止调用 update，不能再依赖每帧清理
    function exitLocal2P() {
        suppressFull = false;
        installedMatch = false;
        if (document.body) document.body.classList.remove('l2p-play');
        setUI(false);
    }
    window.exitLocal2P = exitLocal2P;

    // ===== 键盘 =====
    window.addEventListener('keydown', function (e) {
        if (!isActive()) return;
        var tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        keys[e.code] = true;
        if (e.code === 'KeyJ') { doAttack(unitOf('red')); e.preventDefault(); }
        else if (e.code === 'KeyK') { doSkill(unitOf('red'), false); e.preventDefault(); }
        else if (e.code === 'KeyL') { doSkill(unitOf('red'), true); e.preventDefault(); }
        else if (e.code === 'Digit1' || e.code === 'Numpad1') { doAttack(unitOf('blue')); e.preventDefault(); }
        else if (e.code === 'Digit2' || e.code === 'Numpad2') { doSkill(unitOf('blue'), false); e.preventDefault(); }
        else if (e.code === 'Digit3' || e.code === 'Numpad3') { doSkill(unitOf('blue'), true); e.preventDefault(); }
    });
    window.addEventListener('keyup', function (e) { keys[e.code] = false; });
    window.addEventListener('blur', function () { keys = Object.create(null); });

    // ===== 触屏 =====
    var ui = null;
    function buildUI() {
        if (ui) return;
        ui = document.createElement('div');
        ui.id = 'l2pUI';
        ui.innerHTML =
            '<div class="l2p-side l2p-left">'
            + '<div class="l2p-btns"><button type="button" data-p="1" data-a="atk">攻</button>'
            + '<button type="button" data-p="1" data-a="skill">技</button>'
            + '<button type="button" data-p="1" data-a="ult">大</button></div>'
            + '<div class="l2p-joy" data-p="1"><i></i></div>'
            + '</div>'
            + '<div class="l2p-side l2p-right">'
            + '<div class="l2p-btns"><button type="button" data-p="2" data-a="atk">攻</button>'
            + '<button type="button" data-p="2" data-a="skill">技</button>'
            + '<button type="button" data-p="2" data-a="ult">大</button></div>'
            + '<div class="l2p-joy" data-p="2"><i></i></div>'
            + '</div>';
        document.body.appendChild(ui);

        var hint = document.createElement('div');
        hint.id = 'l2pHint';
        hint.innerHTML = '<b>P1</b> WASD 移动 · J 普攻 / K 技能 / L 大招'
            + '<span class="l2p-sep">|</span>'
            + '<b>P2</b> 方向键移动 · 1 普攻 / 2 技能 / 3 大招';
        document.body.appendChild(hint);

        var exitBtn = document.createElement('button');
        exitBtn.id = 'l2pExit';
        exitBtn.type = 'button';
        exitBtn.textContent = '退出全屏';
        exitBtn.addEventListener('click', function () {
            suppressFull = true;
            document.body.classList.remove('l2p-play');
        });
        document.body.appendChild(exitBtn);

        function onPadAction(e) {
            var b = e.target.closest('button');
            if (!b) return;
            e.preventDefault();
            var team = b.getAttribute('data-p') === '1' ? 'red' : 'blue';
            var u = unitOf(team);
            var act = b.getAttribute('data-a');
            if (act === 'atk') doAttack(u);
            else doSkill(u, act === 'ult');
        }
        ui.addEventListener('pointerdown', onPadAction);
        ui.addEventListener('click', function (e) { e.preventDefault(); });

        Array.prototype.forEach.call(ui.querySelectorAll('.l2p-joy'), function (pad) {
            var knob = pad.querySelector('i');
            var team = pad.getAttribute('data-p') === '1' ? 'p1' : 'p2';
            var pid = null;
            function apply(cx, cy) {
                var r = pad.getBoundingClientRect();
                var maxR = r.width * 0.32;
                var dx = cx - (r.left + r.width / 2);
                var dy = cy - (r.top + r.height / 2);
                var len = Math.hypot(dx, dy);
                if (len > maxR) { dx = dx / len * maxR; dy = dy / len * maxR; }
                knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
                joy[team].x = dx / maxR;
                joy[team].y = dy / maxR;
                joy[team].on = true;
            }
            function clear() {
                pid = null;
                knob.style.transform = 'translate(0,0)';
                joy[team].x = 0; joy[team].y = 0; joy[team].on = false;
            }
            pad.addEventListener('pointerdown', function (e) {
                pid = e.pointerId;
                try { pad.setPointerCapture(pid); } catch (err) { }
                apply(e.clientX, e.clientY);
                e.preventDefault();
            });
            pad.addEventListener('pointermove', function (e) {
                if (pid === null || e.pointerId !== pid) return;
                apply(e.clientX, e.clientY);
                e.preventDefault();
            });
            pad.addEventListener('pointerup', function (e) {
                if (pid !== null && e.pointerId !== pid) return;
                clear(); e.preventDefault();
            });
            pad.addEventListener('pointercancel', clear);
        });
    }

    function setUI(show) {
        if (show) buildUI();
        if (document.body) document.body.classList.toggle('l2p-on', !!show);
        var hint = document.getElementById('l2pHint');
        if (hint) hint.style.display = show ? 'block' : 'none';
        if (hud) hud.style.display = show ? 'flex' : 'none';
        if (!ui) return;
        ui.style.display = show ? 'flex' : 'none';
    }
})();
