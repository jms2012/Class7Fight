// 测试面板：单位生成与调试操作
        let testPanelOpen = false;
        let testSelectedUid = null;
        let testShowInfo = false;
        let testUidCounter = 0;
        const testInvincibleUids = new Set();
        const TEST_COOLDOWN_FIELDS = [
            'lastAttackTime', 'lastSkillTime', 'nextAttackTime', 'lastChargeTime', 'lastSplitTime',
            'lastTransformTime', 'lastBorrowTime', 'lastSummonTime', 'lastPulseTime', 'lastCastTime',
            'lastThrowTime', 'lastFireTime', 'lastTeleportTime'
        ];
        
        function testUnitUid(unit) {
            if (!unit) return null;
            if (!unit._testUid) unit._testUid = ++testUidCounter;
            return unit._testUid;
        }
        
        function testTeamLabel(team) {
            return { red: '红方', blue: '蓝方', green: '绿方', yellow: '黄方' }[team] || team;
        }
        
        function testFindUnit() {
            if (testSelectedUid == null) return null;
            return characters.find(c => testUnitUid(c) === testSelectedUid) || null;
        }
        
        function testLog(message) {
            const log = document.getElementById('testLog');
            if (!log) return;
            log.textContent = message + (log.textContent ? '\n' + log.textContent : '');
        }
        
        function setTestPanelOpen(open) {
            const panel = document.getElementById('testPanel');
            testPanelOpen = !!open;
            if (panel) panel.classList.toggle('show', testPanelOpen);
            if (!testPanelOpen) return;
            testFillRoleSelect();
            testSyncGlobals();
            testRefreshUnits();
        }
        
        function toggleTestPanel() {
            setTestPanelOpen(!testPanelOpen);
        }

        // 调试面板支持拖动：按住标题栏移动，自动限制在可视区域内
        (function initTestPanelDrag() {
            const panel = document.getElementById('testPanel');
            if (!panel) return;
            const head = panel.querySelector('.test-panel-head');
            if (!head) return;
            head.style.cursor = 'move';
            head.style.userSelect = 'none';

            let dragging = false;
            let startX = 0, startY = 0, startLeft = 0, startTop = 0;

            head.addEventListener('pointerdown', function (e) {
                if (e.target.closest('button')) return;   // 关闭按钮保持可点
                const rect = panel.getBoundingClientRect();
                panel.style.left = rect.left + 'px';
                panel.style.top = rect.top + 'px';
                panel.style.right = 'auto';
                dragging = true;
                startX = e.clientX;
                startY = e.clientY;
                startLeft = rect.left;
                startTop = rect.top;
                head.setPointerCapture(e.pointerId);
                e.preventDefault();
            });

            head.addEventListener('pointermove', function (e) {
                if (!dragging) return;
                const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
                const maxTop = Math.max(0, window.innerHeight - 44);
                const left = Math.max(0, Math.min(maxLeft, startLeft + (e.clientX - startX)));
                const top = Math.max(0, Math.min(maxTop, startTop + (e.clientY - startY)));
                panel.style.left = left + 'px';
                panel.style.top = top + 'px';
            });

            function endDrag() { dragging = false; }
            head.addEventListener('pointerup', endDrag);
            head.addEventListener('pointercancel', endDrag);
        })();
        
        function testSyncGlobals() {
            const pauseBtn = document.getElementById('testPauseBtn');
            if (pauseBtn) pauseBtn.textContent = isPaused ? '继续' : '暂停';
            const range = document.getElementById('testSpeedRange');
            if (range) range.value = playbackSpeed;
            const label = document.getElementById('testSpeedLabel');
            if (label) label.textContent = playbackSpeed.toFixed(1) + 'x';
        }
        
        function testFillRoleSelect() {
            const sel = document.getElementById('testRoleSelect');
            if (!sel || sel.options.length > 0) return;
            const roles = ROLE_LIST.slice();
            if (!roles.some(r => r.key === 'BANCAO')) roles.push({ key: 'BANCAO', name: '班草' });
            if (!roles.some(r => r.key === 'TEST')) roles.push({ key: 'TEST', name: '测试单位（1000血）' });
            for (const role of roles) {
                const opt = document.createElement('option');
                opt.value = role.key;
                opt.textContent = role.name;
                sel.appendChild(opt);
            }
        }
        
        function testFillStatInputs(unit) {
            if (!unit) return;
            const set = (id, value) => {
                const el = document.getElementById(id);
                if (el) el.value = value;
            };
            set('testHpValue', Math.round(unit.hp));
            set('testMaxHpValue', Math.round(unit.maxHp));
            set('testAtkValue', unit.attackMultiplier || 1);
            set('testSpeedMul', unit._baseSpeed ? (unit.speed / unit._baseSpeed).toFixed(1) : 1);
        }
        
        function testRefreshUnits() {
            const sel = document.getElementById('testUnitSelect');
            const keep = testSelectedUid;
            if (sel) {
                sel.innerHTML = '';
                for (const unit of characters) {
                    const opt = document.createElement('option');
                    opt.value = String(testUnitUid(unit));
                    opt.textContent = `${testTeamLabel(unit.team)}·${getUnitRecordName(unit)} ${Math.round(unit.hp)}/${Math.round(unit.maxHp)}`;
                    sel.appendChild(opt);
                }
                const exists = keep != null && characters.some(c => testUnitUid(c) === keep);
                if (exists) sel.value = String(keep);
                else if (characters.length) {
                    testSelectedUid = testUnitUid(characters[0]);
                    sel.value = String(testSelectedUid);
                } else {
                    testSelectedUid = null;
                }
            }
            const unit = testFindUnit();
            const inv = document.getElementById('testInvincible');
            if (inv) inv.checked = !!(unit && testInvincibleUids.has(testUnitUid(unit)));
            testFillStatInputs(unit);
        }
        
        function testSelectUnit() {
            const sel = document.getElementById('testUnitSelect');
            testSelectedUid = sel && sel.value ? Number(sel.value) : null;
            const unit = testFindUnit();
            const inv = document.getElementById('testInvincible');
            if (inv) inv.checked = !!(unit && testInvincibleUids.has(testUnitUid(unit)));
            testFillStatInputs(unit);
        }
        
        function testWithUnit(action, fn) {
            const unit = testFindUnit();
            if (!unit) {
                testLog('请先在单位列表中选择一个单位');
                return;
            }
            fn(unit);
            testRefreshUnits();
        }
        
        function testSpawnUnit() {
            const team = document.getElementById('testTeamSelect').value;
            const type = document.getElementById('testRoleSelect').value;
            if (!type) return testLog('请选择要生成的角色');
            const x = PADDING + 60 + Math.random() * (WIDTH - PADDING * 2 - 120);
            const y = PADDING + 60 + Math.random() * (HEIGHT - PADDING * 2 - 120);
            const created = createFighter(type, team, x, y, matchHandicap[team] || 1, matchAttackHandicap[team] || 1);
            if (!created || !created.length) return testLog('生成失败：' + type);
            testSelectedUid = testUnitUid(created[0]);
            const role = ROLE_LIST.find(r => r.key === type);
            const fallbackNames = { BANCAO: '班草', TEST: '测试单位' };
            testLog(`已生成 ${role ? role.name : (fallbackNames[type] || type)}（${testTeamLabel(team)}）`);
            testRefreshUnits();
        }
        
        function testReviveSelected() {
            testWithUnit('复活', unit => {
                unit.hp = unit.maxHp;
                testLog(`已复活 ${getUnitRecordName(unit)}`);
            });
        }
        
        function testFullHealSelected() {
            testWithUnit('回满', unit => {
                unit.hp = unit.maxHp;
                testLog(`${getUnitRecordName(unit)} 已回满血量`);
            });
        }
        
        function testKillSelected() {
            testWithUnit('秒杀', unit => {
                unit.hp = 0;
                testLog(`已秒杀 ${getUnitRecordName(unit)}`);
            });
        }
        
        function testDeleteSelected() {
            const unit = testFindUnit();
            if (!unit) return testLog('请先在单位列表中选择一个单位');
            testInvincibleUids.delete(testUnitUid(unit));
            projectiles = projectiles.filter(p => p.owner !== unit);
            characters = characters.filter(c => c !== unit);
            testSelectedUid = null;
            testLog(`已删除 ${getUnitRecordName(unit)}`);
            testRefreshUnits();
        }
        
        function testClearAll() {
            characters = [];
            projectiles = [];
            floatingTexts = [];
            nigeSpawnQueue = [];
            testInvincibleUids.clear();
            testSelectedUid = null;
            testLog('已清空全场，可重新生成单位');
            testRefreshUnits();
        }
        
        function testSetHp() {
            testWithUnit('血量', unit => {
                const value = Number(document.getElementById('testHpValue').value);
                if (!Number.isFinite(value)) return testLog('血量输入无效');
                unit.hp = Math.max(0, Math.min(unit.maxHp, value));
                testLog(`${getUnitRecordName(unit)} 血量设为 ${Math.round(unit.hp)}`);
            });
        }
        
        function testSetMaxHp() {
            testWithUnit('上限', unit => {
                const value = Number(document.getElementById('testMaxHpValue').value);
                if (!Number.isFinite(value) || value <= 0) return testLog('生命上限输入无效');
                unit._testNoHandicap = true;
                unit.maxHp = Math.round(value);
                unit._baseMaxHp = unit.maxHp;
                unit.hp = Math.min(unit.hp, unit.maxHp);
                testLog(`${getUnitRecordName(unit)} 生命上限设为 ${unit.maxHp}`);
            });
        }
        
        function testSetAtk() {
            testWithUnit('攻击', unit => {
                const value = Number(document.getElementById('testAtkValue').value);
                if (!Number.isFinite(value) || value < 0) return testLog('攻击倍率输入无效');
                unit._testNoHandicap = true;
                unit.attackMultiplier = value;
                testLog(`${getUnitRecordName(unit)} 攻击倍率设为 ${value}`);
            });
        }
        
        function testSetSpeedMul() {
            testWithUnit('移速', unit => {
                const value = Number(document.getElementById('testSpeedMul').value);
                if (!Number.isFinite(value) || value <= 0) return testLog('移速倍率输入无效');
                if (!unit._baseSpeed) unit._baseSpeed = unit.speed || 1;
                unit.speed = unit._baseSpeed * value;
                testLog(`${getUnitRecordName(unit)} 移速倍率设为 ${value}`);
            });
        }
        
        function testToggleInvincible() {
            const unit = testFindUnit();
            if (!unit) {
                testLog('请先在单位列表中选择一个单位');
                testRefreshUnits();
                return;
            }
            const uid = testUnitUid(unit);
            if (testInvincibleUids.has(uid)) {
                testInvincibleUids.delete(uid);
                testLog(`${getUnitRecordName(unit)} 已取消无敌`);
            } else {
                testInvincibleUids.add(uid);
                unit.hp = unit.maxHp;
                testLog(`${getUnitRecordName(unit)} 已开启无敌`);
            }
            testRefreshUnits();
        }
        
        function testClearCooldowns() {
            testWithUnit('冷却', unit => {
                TEST_COOLDOWN_FIELDS.forEach(field => {
                    if (field in unit) unit[field] = 0;
                });
                if ('chargeState' in unit) unit.chargeState = null;
                testLog(`${getUnitRecordName(unit)} 冷却已清空`);
            });
        }
        
        function testFullHealAll() {
            characters.forEach(unit => { if (unit.hp > 0) unit.hp = unit.maxHp; });
            testLog('全场存活单位已回满');
            testRefreshUnits();
        }
        
        function testTogglePause() {
            togglePause();
            testSyncGlobals();
        }
        
        function testStep() {
            if (silentSimulation) return testLog('自动测试进行中，无法单步');
            // 与主循环一致先推进战斗时间：battleNow() 由 battleStep 派生，
            // 不推进会导致所有按游戏时间计时的攻击/技能/召唤永远停在起点。
            battleStep++;
            update();
            draw();
            testLog('已推进一帧');
            testRefreshUnits();
        }
        
        function testSetSpeed(value) {
            const speed = Math.min(10, Math.max(0.2, Number(value) || 1));
            playbackSpeed = speed;
            const slider = document.getElementById('speedSlider');
            if (slider) slider.value = speed;
            const label = document.getElementById('speedValue');
            if (label) label.textContent = speed.toFixed(1) + 'x';
            testSyncGlobals();
        }
        
        function testToggleShowInfo(checked) {
            testShowInfo = !!checked;
            testLog(testShowInfo ? '已显示血量数值' : '已隐藏血量数值');
        }
        
        function testRunScript() {
            const input = document.getElementById('testScript');
            if (!input) return;
            const code = input.value.trim();
            if (!code) return;
            try {
                const result = eval(code);
                testLog('执行成功' + (result !== undefined ? ' → ' + result : ''));
                testRefreshUnits();
            } catch (err) {
                testLog('执行错误：' + err.message);
            }
        }
        
        // ===== 自动测试：后台静默模拟 30 人全循环 ×3 局，只产出一份模拟排名 =====
