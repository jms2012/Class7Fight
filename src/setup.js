// 开局设置、配方、淘汰赛与页面初始化
        function computeMatchHandicaps(teams) {
            const hp = { red: 1, blue: 1, green: 1, yellow: 1 };
            const atk = { red: 1, blue: 1, green: 1, yellow: 1 };
            // 仅对双方人数固定的对抗模式生效；无限尼格、混战、各自为战不属于此类配平
            if (!asymBalanceEnabled || currentMode === 'tournament' || currentMode === 'nigeTeam'
                || currentMode === 'ffa' || currentMode === 'brawl' || currentMode === 'online'
                || currentMode === 'rogue') return { hp, atk };

            // 自定义车轮战：开局每队只上场 1 人，若用「已上场」统计会变成 1v1 而失效，
            // 因此按整队名单（含替补）人数判定强弱，仅配平血量（少人方总血量线性放大到与多人方相同），攻击不放大。
            if (currentMode === 'asym' && asymRelayEnabled && teams) {
                const lens = {};
                Object.keys(teams).forEach(function (t) {
                    if (teams[t] && teams[t].length > 0) lens[t] = teams[t].length;
                });
                const ents = Object.keys(lens);
                if (ents.length >= 2) {
                    let weak = ents[0];
                    let strong = ents[0];
                    for (const t of ents) {
                        if (lens[t] < lens[weak]) weak = t;
                        if (lens[t] > lens[strong]) strong = t;
                    }
                    if (weak !== strong) {
                        hp[weak] = Math.max(1, lens[strong] / lens[weak]);
                        atk[weak] = 1;
                        return { hp, atk };
                    }
                }
            }

            // 必须在全部单位生成后调用：从实际阵容读取基准血量 / 攻击倍率，
            // 因此 1v2、1v3 以及任意人数差、任意角色组合都按同一比例公式配平。
            const stats = collectTeamPowerStats();
            const bonus = computeAsymBonus(stats);
            if (!bonus.side) return { hp, atk };
            hp[bonus.side] = bonus.hp;
            atk[bonus.side] = bonus.atk;
            return { hp, atk };
        }
        
        function setupMatch(teams) {
            if (currentMode === 'tournament') return;   // 赛事模式不进入战斗组装
            // ===== 开局统一入口：重置确定性状态并捕获本局配方 =====
            // 必须早于角色构造、开局方向随机等任何 rng() 调用；配平在阵容生成后单独结算
            seedRng(matchSeed);
            battleStep = 0;
            accumulator = 0;
            visualClock = 0;
            nigeLegionCounter = 0;
            damageTracker.clear();     // 原代码只在 resetMatchState 清，跨局残留会污染飘字合并
            isPaused = false;
            currentRecipe = captureMatchRecipe();
            renderRecipePanel(currentRecipe);

            matchTeams = teams;
            characters = [];
            projectiles = [];
            floatingTexts = [];
            nigeSpawnQueue = [];
            matchDamage = new Map();
            matchStats = new Map();
            relayState = null;
            coopState = null;
            gameOver = false;
            endlessStats = { spawned: 0, killed: 0, elapsedMs: 0 };
            // 开局收起角色速查，右侧回到实时战况，方便观战
            roleCardPinned = false;
            rolePreviewKey = null;
            if (typeof renderRightPanel === 'function') renderRightPanel();
            document.getElementById('endlessInterval').textContent = '1.00s';
            document.getElementById('endlessHpMul').textContent = '×1.0';
            document.getElementById('endlessAtkMul').textContent = '×1.0';
            // 先以 1 倍生成全部单位，阵容齐全后再统一按总血量 / 攻击倍率配平
            matchHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
            matchAttackHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
            
            // 联机车轮战同时只上场 1 人，地图按 1v1 尺寸；同时上场/大乱斗按实际人数
            let totalSlots = Object.keys(teams)
                .reduce((sum, team) => sum + (teams[team] ? teams[team].length : 0), 0);
            if (currentMode === 'rogue') {
                // 肉鸽：无限刷怪，使用专用地图（700×700）
                totalSlots = 16;
            } else if (currentMode === 'online' && onlineRoomMode === 'relay3') {
                totalSlots = onlineFormation === 'simul' ? 6 : 2;
            } else if (currentMode === 'online' && onlineRoomMode === 'coop') {
                // 合作生存：玩家 2-4 人 + 同屏敌军，给足活动空间
                totalSlots = Math.max(4, teams.red ? teams.red.length + 2 : 4);
            } else if (multiRelayEnabled && (currentMode === '2v2' || currentMode === 'ffa')) {
                // 非自定义多人车轮战同时只上场 1 人，地图按队伍数量计算
                totalSlots = currentMode === '2v2' ? 2 : getVisibleTeams().length;
            } else if (currentMode === 'asym' && asymRelayEnabled) {
                // 自定义车轮战：同时只上场 1 人，按 1v1 尺寸
                totalSlots = 2;
            }
            if (currentMode === 'rogue') applyRogueMap();
            else if (currentMode === 'local2p') applyMapSize(640);   // 双人同屏：固定大场
            else applyMapSize(computeMapSize(totalSlots));
            
            const mapWidth = WIDTH - PADDING * 2;
            const mapHeight = HEIGHT - PADDING * 2;
            const leftX = PADDING + mapWidth * 0.25;
            const rightX = PADDING + mapWidth * 0.75;
            const midY = PADDING + mapHeight / 2;
            const topY = PADDING + mapHeight * 0.25;
            const bottomY = PADDING + mapHeight * 0.75;

            // 按当前地图生成区域机制（默认地图为空）
            if (typeof initMapZones === 'function') initMapZones();

            // 多人车轮战：每队先只生成第 1 人，其余按顺序放入替补队列
            const startRelayTeams = (positions) => {
                relayState = { reserve: {}, spawn: {} };
                Object.keys(positions).forEach((team) => {
                    const list = teams[team];
                    if (!list || !list.length) return;
                    const pos = positions[team];
                    relayState.reserve[team] = list.slice(1);
                    relayState.spawn[team] = { x: pos.x, y: pos.y };
                    spawnTeam([list[0]], team, pos.x, pos.y, 0, matchHandicap[team] || 1);
                });
            };
            
            if (currentMode === 'classic') {
                spawnTeam(teams.red, 'red', leftX, midY, 0, matchHandicap.red);
                spawnTeam(teams.blue, 'blue', rightX, midY, 0, matchHandicap.blue);
            } else if (currentMode === 'rogue') {
                // 肉鸽生存：玩家单人生成在场地中央，敌军由 rogue.js 按波次从场边刷新
                const centerX = PADDING + mapWidth / 2;
                const centerY = PADDING + mapHeight / 2;
                spawnTeam(teams.red, 'red', centerX, centerY, 0, 1);
            } else if (currentMode === 'online') {
                if (onlineRoomMode === 'coop') {
                    // 合作生存：两名玩家同属红方，各自阵容按席位分开生成，便于统计与救援
                    const seatRed = (selectionState.red || []).filter(Boolean);
                    const seatBlue = (selectionState.blue || []).filter(Boolean);
                    startCoopSurvival(seatRed, seatBlue);
                } else if (onlineRoomMode === 'relay3') {
                    if (onlineFormation === 'simul') {
                        // 同时上场：每方 3 名角色一起入场
                        spawnTeam(teams.red, 'red', leftX, midY, 70, matchHandicap.red);
                        spawnTeam(teams.blue, 'blue', rightX, midY, 70, matchHandicap.blue);
                    } else {
                        // 车轮战：先只生成第 1 人，其余按顺序存放在替补队列
                        relayState = {
                            reserve: { red: teams.red.slice(1), blue: teams.blue.slice(1) },
                            spawn: { red: { x: leftX, y: midY }, blue: { x: rightX, y: midY } }
                        };
                        spawnTeam([teams.red[0]], 'red', leftX, midY, 0, matchHandicap.red);
                        spawnTeam([teams.blue[0]], 'blue', rightX, midY, 0, matchHandicap.blue);
                    }
                } else {
                    // 多人大乱斗：每个席位一名角色，四角出生
                    const seatPos = {
                        red: { x: leftX, y: topY },
                        blue: { x: rightX, y: topY },
                        green: { x: leftX, y: bottomY },
                        yellow: { x: rightX, y: bottomY }
                    };
                    Object.keys(teams).forEach(function (team) {
                        if (!teams[team] || !teams[team].length) return;
                        const pos = seatPos[team] || { x: leftX, y: midY };
                        spawnTeam(teams[team], team, pos.x, pos.y, 0, matchHandicap[team] || 1);
                    });
                }
            } else if (currentMode === '2v2') {
                if (multiRelayEnabled) {
                    startRelayTeams({
                        red: { x: leftX, y: midY },
                        blue: { x: rightX, y: midY }
                    });
                } else {
                    spawnTeam(teams.red, 'red', leftX, midY, 70, matchHandicap.red);
                    spawnTeam(teams.blue, 'blue', rightX, midY, 70, matchHandicap.blue);
                }
            } else if (currentMode === 'ffa') {
                if (multiRelayEnabled) {
                    startRelayTeams({
                        red: { x: leftX, y: topY },
                        blue: { x: rightX, y: topY },
                        green: { x: leftX, y: bottomY },
                        yellow: { x: rightX, y: bottomY }
                    });
                } else {
                    spawnTeamRing(teams.red, 'red', leftX, topY, ffaTeamSize > 1 ? 40 : 0, matchHandicap.red);
                    spawnTeamRing(teams.blue, 'blue', rightX, topY, ffaTeamSize > 1 ? 40 : 0, matchHandicap.blue);
                    spawnTeamRing(teams.green, 'green', leftX, bottomY, ffaTeamSize > 1 ? 40 : 0, matchHandicap.green);
                    spawnTeamRing(teams.yellow, 'yellow', rightX, bottomY, ffaTeamSize > 1 ? 40 : 0, matchHandicap.yellow);
                }
            } else if (currentMode === 'brawl') {
                // 每人独立一队，围绕地图中心均匀分布
                const keys = Object.keys(teams);
                const centerX = PADDING + mapWidth / 2;
                const centerY = PADDING + mapHeight / 2;
                const radius = Math.min(mapWidth, mapHeight) * (keys.length <= 2 ? 0.28 : 0.34);
                keys.forEach((team, index) => {
                    const angle = (Math.PI * 2 / keys.length) * index - Math.PI / 2;
                    spawnTeam(teams[team], team, centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius, 0);
                });
            } else if (currentMode === 'straight') {
                spawnTeam(teams.red, 'red', leftX, midY, gapForTeamCount(teams.red.length), matchHandicap.red);
                spawnTeam(STRAIGHT_TEAM_TYPES, 'blue', rightX, midY, gapForTeamCount(STRAIGHT_TEAM_TYPES.length));
                // 顺子成员独立出场，跳过双生羁绊判定
                for (const char of characters) {
                    if (char.team === 'blue') char.isStraightUnit = true;
                }
            } else if (currentMode === 'asym') {
                // 自定义：任意人数 + 开局后可用调试面板增删单位、改数值、暂停单步
                if (asymRelayEnabled) {
                    // 车轮战：每队先只上场第 1 人，其余按顺序替补
                    startRelayTeams({
                        red: { x: leftX, y: midY },
                        blue: { x: rightX, y: midY }
                    });
                } else {
                    spawnTeam(teams.red, 'red', leftX, midY, gapForTeamCount(teams.red.length), matchHandicap.red, matchAttackHandicap.red);
                    spawnTeam(teams.blue, 'blue', rightX, midY, gapForTeamCount(teams.blue.length), matchHandicap.blue, matchAttackHandicap.blue);
                }
            } else if (currentMode === 'local2p') {
                // 双人同屏：双方各 1 人，手动操控（移动 / 普攻 / 技能 / 大招）
                spawnTeam(teams.red.slice(0, 1), 'red', leftX, midY, 0, matchHandicap.red, matchAttackHandicap.red);
                spawnTeam(teams.blue.slice(0, 1), 'blue', rightX, midY, 0, matchHandicap.blue, matchAttackHandicap.blue);
            } else if (currentMode === 'nigeTeam') {
                spawnTeam(teams.red, 'red', leftX, midY, gapForTeamCount(teams.red.length), matchHandicap.red);
                const initialCount = 2 + teams.red.length;
                const legionId = spawnNigeLegion('blue', rightX, midY, initialCount);
                nigeSpawnQueue.push({
                    legionId: legionId,
                    team: 'blue',
                    totalSent: initialCount,
                    lastSpawnTime: battleNow() - 1000,
                    endless: true
                });
                endlessStats.spawned = initialCount;
            }

            // 非对称配平统一结算：弱势方按总血量 / 总攻击倍率比例放大到与对方相同
            const handicaps = computeMatchHandicaps(teams);
            matchHandicap = handicaps.hp;
            matchAttackHandicap = handicaps.atk;
            for (const unit of characters) applyMatchHandicap(unit);
            
            const now = battleNow();
            for (const char of characters) {
                if (char.lastCrashTime !== undefined) {
                    char.lastCrashTime = now;
                }
            }
            
            for (const char of characters) {
                const speed = char.currentSpeed || char.speed || BASE_SPEED;
                
                do {
                    const currentSpeed = Math.sqrt(char.vx * char.vx + char.vy * char.vy);
                    
                    if (currentSpeed < speed * 0.1 || currentSpeed > speed * 1.1 || 
                        Math.abs(char.vx) < speed * 0.3 || Math.abs(char.vy) < speed * 0.3) {
                        let angle;
                        do {
                            angle = rng() * Math.PI * 2;
                        } while (Math.abs(Math.cos(angle)) < 0.3 || Math.abs(Math.sin(angle)) < 0.3);
                        
                        char.vx = Math.cos(angle) * speed;
                        char.vy = Math.sin(angle) * speed;
                    } else {
                        break;
                    }
                } while (true);
            }
            
            updateTeamStats();
        }
        
        function readTeamSelection(team) {
            const count = getTeamSlotCount(team);
            const roles = [];
            for (let i = 0; i < count; i++) {
                const roleKey = selectionState[team][i];
                if (!roleKey) return null;
                roles.push(roleKey);
            }
            return roles;
        }
        
        function startGame(fixedSeed) {
            // 固定种子（重看 / URL / 淘汰赛）优先，其次读输入框，都没有才随机
            const requestedSeed = (typeof fixedSeed === 'number') ? (fixedSeed >>> 0) : readSeedInput();
            matchSeed = (requestedSeed === null) ? newRandomSeed() : requestedSeed;
            setSeedDisplay(matchSeed);                 // 随机种子也回填显示
            document.getElementById('gameOverOverlay').style.display = 'none';
            const roomBtn = document.getElementById('backToRoomBtn');
            if (roomBtn) roomBtn.style.display = 'none';
            if (typeof closeRoomOverlay === 'function') closeRoomOverlay();
            
            let teams = { red: [], blue: [], green: [], yellow: [] };
            
            if (currentMode === 'brawl') {
                // 每人独立成队：玩家1 → p1、玩家2 → p2 …
                const roles = readTeamSelection('brawl');
                if (!roles) {
                    alert('请为所有玩家选择角色');
                    return;
                }
                ensureBrawlTeamConfigs(roles.length);
                teams = {};
                roles.forEach((roleKey, index) => {
                    teams[brawlTeamKey(index)] = [roleKey];
                });
            } else if (currentMode === 'straight') {
                // 玩家自选阵容挑战固定顺子五人组
                const roles = readTeamSelection('red');
                if (!roles) {
                    alert('请为所有槽位选择角色');
                    return;
                }
                if (roles.some((key, index) => roles.indexOf(key) !== index)) {
                    alert('同一方不能选择相同角色');
                    return;
                }
                teams = { red: roles, blue: STRAIGHT_TEAM_TYPES.slice() };
            } else if (currentMode === 'rogue') {
                // 肉鸽生存：只读取红方 1 名出战角色，敌军按波次动态生成
                const roles = readTeamSelection('red');
                if (!roles) {
                    alert('请先选择出战角色');
                    return;
                }
                if (ROGUE_BANNED_ROLE_KEYS.has(roles[0])) {
                    alert('该角色不参与肉鸽模式，请重新选择');
                    return;
                }
                teams = { red: [roles[0]], blue: [] };
            } else if (currentMode === 'online' && onlineRoomMode === 'coop') {
                // 合作生存：两名玩家的选角合并为同一支红方队伍，AI 波次由引擎生成
                const redLine = [];
                (selectionState.red || []).forEach(function (key) { if (key) redLine.push(key); });
                (selectionState.blue || []).forEach(function (key) { if (key) redLine.push(key); });
                if (!redLine.length) {
                    alert('双方至少各选 1 名角色');
                    return;
                }
                teams = { red: redLine, blue: [] };
            } else if (currentMode === 'local2p') {
                // 双人同屏：容错选人——槽位为空时回退到可用角色池首位，避免无法开始
                const pickRole = function (team) {
                    const list = (selectionState[team] || []).filter(Boolean);
                    if (list.length) return list[0];
                    return (typeof AVAILABLE_POOL !== 'undefined' && AVAILABLE_POOL.length)
                        ? AVAILABLE_POOL[0] : 'HRT';
                };
                teams = { red: [pickRole('red')], blue: [pickRole('blue')] };
            } else {
                for (const team of getVisibleTeams()) {
                    const count = getTeamSlotCount(team);
                    if (count === 0) continue;
                    
                    const roles = readTeamSelection(team);
                    if (!roles) {
                        alert('请为所有槽位选择角色');
                        return;
                    }
                    if ((currentMode !== 'asym' || !asymAllowDup) && roles.some((key, index) => roles.indexOf(key) !== index)) {
                        alert('同一方不能选择相同角色');
                        return;
                    }
                    teams[team] = roles;
                }
            }
            
            currentRedChar = teams.red ? teams.red[0] : '';
            currentBlueChar = teams.blue ? teams.blue[0] : '';
            
            setupMatch(teams);
            // 肉鸽：角色生成后再启动波次与 WASD 操控
            if (currentMode === 'rogue' && typeof rogueStartRun === 'function') rogueStartRun();
        }
        
        // ===== 本局配方：种子 + 模式 + 阵容，支持重看与 URL 分享 =====
        const VALID_MODES = Object.keys(MODE_LABELS);
        const BATTLE_MODES = VALID_MODES.filter(function (m) { return m !== 'tournament'; });
        const RECIPE_TEAM_LENGTHS = { red: 3, blue: 3, green: 3, yellow: 3, brawl: 8 };

        function captureMatchRecipe() {
            return {
                v: 1,
                seed: matchSeed >>> 0,
                mode: (currentMode === 'tournament' ? 'classic' : currentMode),
                selection: JSON.parse(JSON.stringify(selectionState)),
                asymTeamSize: { red: asymTeamSize.red, blue: asymTeamSize.blue },
                ffaTeamSize: ffaTeamSize,
                nigeTeamSize: nigeTeamSize,
                brawlPlayerCount: brawlPlayerCount,
                straightPlayerCount: straightPlayerCount,
                asymBalanceEnabled: !!asymBalanceEnabled,
                asymAllowDup: !!asymAllowDup,
                asymAutoEnd: !!asymAutoEnd,
                devMode: !!devModeEnabled,
                playbackSpeed: playbackSpeed,
                onlineMode: currentMode === 'online' ? onlineRoomMode : null,
                onlineFormation: currentMode === 'online' ? onlineFormation : null,
                onlineSeats: currentMode === 'online' ? onlineSeatTeams.slice() : null
            };
        }

        function clampInt(value, min, max, fallback) {
            const n = Number(value);
            return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
        }
        function clampFloat(value, min, max, fallback) {
            const n = Number(value);
            return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
        }
        function setControlValue(id, value) {
            const el = document.getElementById(id);
            if (el) el.value = value;
        }
        function isValidSelection(sel) {
            if (!sel || typeof sel !== 'object') return false;
            for (const team of Object.keys(RECIPE_TEAM_LENGTHS)) {
                const arr = sel[team];
                if (!Array.isArray(arr)) return false;
                for (const key of arr) {
                    if (key !== null && !Object.prototype.hasOwnProperty.call(CHAR_CLASSES, key)) return false;
                }
            }
            return true;
        }

        function applyMatchRecipe(r) {
            // 先恢复输入，再 setMode（内部 resetMatchState + renderRoster 会读取它们）
            selectionState = JSON.parse(JSON.stringify(r.selection));
            for (const team of Object.keys(RECIPE_TEAM_LENGTHS)) {
                const arr = Array.isArray(selectionState[team]) ? selectionState[team] : [];
                const fixed = [];
                for (let i = 0; i < RECIPE_TEAM_LENGTHS[team]; i++) fixed.push(arr[i] || null);
                selectionState[team] = fixed;
            }
            asymTeamSize = {
                red: clampInt(r.asymTeamSize && r.asymTeamSize.red, 1, 8, 1),
                blue: clampInt(r.asymTeamSize && r.asymTeamSize.blue, 1, 8, 2)
            };
            ffaTeamSize = clampInt(r.ffaTeamSize, 1, 3, 1);
            nigeTeamSize = clampInt(r.nigeTeamSize, 1, 3, 1);
            brawlPlayerCount = clampInt(r.brawlPlayerCount, 2, 8, 4);
            straightPlayerCount = clampInt(r.straightPlayerCount, 1, 3, 2);
            asymBalanceEnabled = r.asymBalanceEnabled !== false;
            asymAllowDup = r.asymAllowDup !== false;
            asymAutoEnd = r.asymAutoEnd === true;
            devModeEnabled = r.devMode === true;
            playbackSpeed = clampFloat(r.playbackSpeed, 0.2, 10, 1.5);
            onlineRoomMode = r.onlineMode === 'coop' ? 'coop' : (r.onlineMode === 'ffa' ? 'ffa' : 'relay3');
            onlineFormation = r.onlineFormation === 'simul' ? 'simul' : 'relay';
            onlineSeatTeams = Array.isArray(r.onlineSeats) && r.onlineSeats.length
                ? r.onlineSeats.slice(0, 4)
                : ['red', 'blue'];
            matchSeed = r.seed >>> 0;

            isPaused = false;
            activeSlot = { team: 'red', index: 0 };
            activeRoleCategory = '全部';
            rolePreviewKey = null;

            // 同步回控件，避免界面显示与配方不一致
            setControlValue('asymRedCount', asymTeamSize.red);
            setControlValue('asymBlueCount', asymTeamSize.blue);
            const autoEndEl = document.getElementById('asymAutoEnd');
            if (autoEndEl) autoEndEl.checked = asymAutoEnd;
            const allowDupEl = document.getElementById('asymAllowDup');
            if (allowDupEl) allowDupEl.checked = asymAllowDup;
            if (typeof syncDevModeButton === 'function') syncDevModeButton();
            setControlValue('ffaCount', ffaTeamSize);
            setControlValue('nigePlayerCount', nigeTeamSize);
            setControlValue('brawlPlayerCount', brawlPlayerCount);
            setControlValue('straightPlayerCount', straightPlayerCount);
            const balanceEl = document.getElementById('asymBalance');
            if (balanceEl) balanceEl.checked = asymBalanceEnabled;
            setControlValue('speedSlider', playbackSpeed);
            const speedValueEl = document.getElementById('speedValue');
            if (speedValueEl) speedValueEl.textContent = playbackSpeed.toFixed(1) + 'x';

            // 联机配方回放时不要自动打开大厅/断开房间
            onlineReplayActive = (r.mode === 'online');
            try {
                setMode(r.mode);
            } finally {
                onlineReplayActive = false;
            }
        }

        function replayMatch() {
            if (!currentRecipe) return;
            suppressRecentRecord = true;              // 回放不计入最近对局
            document.getElementById('gameOverOverlay').style.display = 'none';
            applyMatchRecipe(currentRecipe);
            startGame(currentRecipe.seed);
        }
        function startFreshGame() {
            seedInputManual = false;                  // 解除手动锁定
            suppressRecentRecord = false;
            if (currentMode === 'tournament') setMode('classic');
            document.getElementById('gameOverOverlay').style.display = 'none';
            startGame(newRandomSeed());               // 显式新随机种子
        }

        function encodeRecipe(r) {
            const bytes = new TextEncoder().encode(JSON.stringify(r));
            let bin = '';
            for (const b of bytes) bin += String.fromCharCode(b);
            return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        }
        function decodeRecipe(s) {
            try {
                const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
                const bin = atob(b64);
                const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
                return JSON.parse(new TextDecoder().decode(bytes));
            } catch (e) {
                return null;
            }
        }
        function encodeRecipeToUrl(r) {
            return location.href.split('#')[0] + '#m=' + encodeRecipe(r);
        }
        function decodeRecipeFromUrl() {
            const m = /^#m=([A-Za-z0-9\-_]+)$/.exec(location.hash || '');
            if (!m) return null;
            const r = decodeRecipe(m[1]);
            if (!r || r.v !== 1 || !Number.isFinite(r.seed) || !BATTLE_MODES.includes(r.mode)) return null;
            if (!isValidSelection(r.selection)) return null;
            // 数值字段的类型/范围兜底在 applyMatchRecipe 中完成
            return r;
        }
        function copyMatchUrl() {
            if (!currentRecipe) return;
            const url = encodeRecipeToUrl(currentRecipe);
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(url).then(
                    function() { alert('本局链接已复制'); },
                    function() { prompt('复制下方链接：', url); }
                );
            } else {
                prompt('复制下方链接：', url);   // file:// 下剪贴板常不可用
            }
        }

        function renderRecipePanel(r) {
            if (silentSimulation) return;
            const el = document.getElementById('gameOverRecipe');
            if (!el || !r) return;
            const teams = ['red', 'blue', 'green', 'yellow', 'brawl'].map(function(team) {
                const count = getTeamSlotCount(team);
                if (!count) return '';
                const names = (r.selection[team] || []).slice(0, count)
                    .map(function(key) { return ROLE_NAME_MAP[key] || key || '未选择'; })
                    .join('、');
                const label = (TEAM_CONFIG[team] && TEAM_CONFIG[team].name) || team;
                return label + '：' + names;
            }).filter(Boolean).join(' / ');
            el.innerHTML =
                '<div>本局种子：<b>' + r.seed + '</b></div>' +
                '<div>模式：' + (MODE_LABELS[r.mode] || r.mode) + '</div>' +
                '<div>阵容：' + (teams || '—') + '</div>' +
                '<div>播放速度：' + Number(r.playbackSpeed).toFixed(1) + 'x（不影响结果）</div>';
        }

        // ===== 淘汰赛：独立赛事随机源 + 自定义人数固定对阵树 + 后台快速模拟 =====
        function parseSeedText(raw) {
            const s = String(raw == null ? '' : raw).trim();
            if (!s) return null;                          // 留空 = 随机
            if (/^\d+$/.test(s)) {
                const n = Number(s);
                return Number.isFinite(n) ? (n >>> 0) : null;
            }
            let h = 2166136261;                           // 非数字文本 → 确定性哈希
            for (let i = 0; i < s.length; i++) {
                h ^= s.charCodeAt(i);
                h = Math.imul(h, 16777619);
            }
            return (h >>> 0) || 1;
        }
        function readSeedInput() {
            // 手动输入会锁定（可连打同一局），直到清空输入框才恢复自动随机；
            // 程序回填不触发 input 事件，因此永远不会被误判为手动输入
            if (!seedInputManual) return null;
            const el = document.getElementById('seedInput');
            return el ? parseSeedText(el.value) : null;
        }
        function setSeedDisplay(seed) {
            const el = document.getElementById('seedInput');
            if (el) el.value = String(seed >>> 0);   // 程序回填不触发 input，不锁定
        }

        // 独立于 rngState：抽签与子种子不消耗战斗随机序列
        function makeTournamentRng(seed) {
            let s = seed >>> 0;
            return function () {
                s = (s + 0x6D2B79F5) >>> 0;
                let t = s;
                t = Math.imul(t ^ (t >>> 15), t | 1);
                t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            };
        }
        function buildTournament(seed, players) {
            const N = players.length;                            // 2..20
            const bracketSize = Math.pow(2, Math.ceil(Math.log2(N)));
            const R = Math.round(Math.log2(bracketSize));        // 1..5 轮
            const pairCount = bracketSize / 2;
            const byes = bracketSize - N;                        // 轮空的签位对数
            const r = makeTournamentRng(seed);                   // 独立闭包，不碰 rngState
            const nextSeed = function () { return (Math.floor(r() * 4294967296) >>> 0); };
            const shuffled = players.slice();                    // 唯一的随机：对手配对抽签
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = Math.floor(r() * (i + 1));
                const tmp = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = tmp;
            }
            let n = 0, p = 0;
            const mk = function (roundIndex, a, b, isBye) {
                n++;
                const m = { id: 'm' + n, roundIndex: roundIndex, a: a, b: b, seed: nextSeed(),
                            winner: null, winnerKey: null, recipe: null, detail: null,
                            bye: false, highlights: [] };
                if (isBye) {
                    m.bye = true; m.winnerKey = a || b;
                    m.winner = a ? 'red' : 'blue';
                }
                return m;
            };
            const rounds = [], r0 = [];
            for (let j = 0; j < pairCount; j++) {
                const isByePair = j < byes;                      // 前 byes 对只放 1 人（byes < pairCount）
                const a = shuffled[p++];
                const b = isByePair ? null : shuffled[p++];
                r0.push(mk(0, a, b, isByePair));
            }
            rounds.push(r0);
            for (let round = 1; round < R; round++) {
                const arr = [], size = pairCount / Math.pow(2, round);
                for (let i = 0; i < size; i++) arr.push(mk(round, null, null, false));
                rounds.push(arr);
            }
            return { seed: seed >>> 0, bracketSize: bracketSize, byes: byes, rounds: rounds,
                     champion: null, championName: null, expandedId: null, players: players.slice() };
        }
        function fillNextRound(roundIndex) {
            if (roundIndex === 0) return;
            const prev = tournamentState.rounds[roundIndex - 1];
            const cur = tournamentState.rounds[roundIndex];
            for (let i = 0; i < cur.length; i++) {
                cur[i].a = prev[i * 2].winnerKey;
                cur[i].b = prev[i * 2 + 1].winnerKey;
            }
        }
        function findTournamentMatch(id) {
            if (!tournamentState) return null;
            for (const arr of tournamentState.rounds) {
                for (const m of arr) if (m.id === id) return m;
            }
            return null;
        }
        function makeTournamentRecipe(a, b, seed) {
            const base = captureMatchRecipe();
            base.seed = seed >>> 0;
            base.mode = 'classic';
            base.selection = JSON.parse(JSON.stringify(selectionState));
            base.selection.red = [a, null, null];
            base.selection.blue = [b, null, null];
            // 观看对阵图比赛时用当前播放倍速，不再硬编码 0.8（播放层不影响模拟结果）
            base.playbackSpeed = playbackSpeed;
            return base;
        }
        function simulateTournamentMatch(m) {
            const recipe = makeTournamentRecipe(m.a, m.b, m.seed);
            applyMatchRecipe(recipe);                  // 与 replayMatch 同源
            startGame(recipe.seed);                    // setupMatch 重置 rng / 时钟 / 实体
            m.recipe = JSON.parse(JSON.stringify(currentRecipe));
            highlightSampler = makeHighlightSampler();
            highlightSampler.baseHp.red = teamHpNow('red');
            highlightSampler.baseHp.blue = teamHpNow('blue');

            // 取消超时判定：胜负只能来自真实击杀。双方同帧全灭（平局）或安全上限内没人死，
            // 就换种子重赛——不再用「超时比血量 / 抽签」给这场对局下结论。
            // MAX_SIM_STEPS 只作为单次模拟的防死循环上限（10 分钟），不是胜负依据。
            const SEED_STEP = 0x9e3779b1;
            const MAX_REMATCH = 12;                    // 兜底：极端情况下也不让浏览器卡死
            const STALL_WINDOW = 600;                  // 每 600 步（10 秒）采样一次总伤害
            const STALL_LIMIT = 3;                     // 连续 3 次零新增伤害 = 僵局，直接换种子
            let winner = null;
            let steps = 0;
            let rematches = 0;
            let jittered = false;                      // 是否用过随机种子（打破确定性循环）
            while (rematches <= MAX_REMATCH) {
                lastSimWinner = null;
                steps = 0;
                let lastTotal = -1;
                let stallCount = 0;
                while (!gameOver && steps < MAX_SIM_STEPS) {
                    battleStep++;                      // 必须手动推进（battleNow 由它派生）
                    update();                          // 不调用 draw()
                    if (highlightSampler) highlightSampler.onStep(battleStep);
                    steps++;
                    // 僵局检测：长时间没有任何有效伤害，说明这一局结构上打不完，换种子比干等到 10 分钟更划算
                    if (steps % STALL_WINDOW === 0) {
                        let total = 0;
                        for (const rec of matchDamage.values()) total += rec.damage;
                        if (total === lastTotal) {
                            stallCount++;
                            if (stallCount >= STALL_LIMIT) break;
                        } else {
                            stallCount = 0;
                            lastTotal = total;
                        }
                    }
                }
                winner = lastSimWinner;
                if (winner) break;
                rematches++;
                if (rematches > MAX_REMATCH) break;
                // 每 10 次重赛掺一次随机种子：纯确定性递增可能在镜像对局里反复打平
                const nextSeed = (rematches % 10 === 0)
                    ? newRandomSeed()
                    : ((m.seed + rematches * SEED_STEP) >>> 0);
                if (rematches % 10 === 0) jittered = true;
                const retry = makeTournamentRecipe(m.a, m.b, nextSeed);
                applyMatchRecipe(retry);
                startGame(nextSeed);
                m.recipe = JSON.parse(JSON.stringify(currentRecipe));
                m.seed = nextSeed;
                highlightSampler = makeHighlightSampler();
                highlightSampler.baseHp.red = teamHpNow('red');
                highlightSampler.baseHp.blue = teamHpNow('blue');
            }
            let decidedBy = '击杀';
            if (!winner) {
                // MAX_REMATCH 次重赛仍未分胜负：按本局有效伤害高者晋级。
                // 这是最后的兜底（实战里几乎不会走到），依据仍是战斗数据——不看剩余血量、不抽签。
                const byDmg = { red: 0, blue: 0 };
                for (const rec of matchDamage.values()) {
                    if (rec.team === 'red' || rec.team === 'blue') byDmg[rec.team] += rec.damage;
                }
                winner = byDmg.blue > byDmg.red ? 'blue' : 'red';
                decidedBy = '重赛 ' + rematches + ' 次仍无击杀 · 伤害优先';
            } else if (rematches > 0) {
                decidedBy = '击杀 · 重赛 ' + rematches + ' 次' + (jittered ? '（含随机种子）' : '');
            }
            const damage = [...matchDamage.values()].sort(function (x, y) { return y.damage - x.damage; })
                .map(function (d) { return { name: d.name, team: d.team, damage: Math.round(d.damage) }; });
            m.winner = winner;
            m.winnerKey = winner === 'red' ? m.a : m.b;
            m.detail = { steps: steps, seconds: +(steps / 60).toFixed(2), decidedBy: decidedBy,
                         damage: damage, highlights: highlightSampler.finalize(m, winner, steps) };
            m.highlights = m.detail.highlights;
            highlightSampler = null;
        }
        function startTournament() {
            const input = readSeedInput();
            const seed = (input === null) ? newRandomSeed() : input;
            setSeedDisplay(seed);                      // 随机生成的赛事种子也显示在输入框
            const players = resolveTournamentPlayers();
            const savedSelection = JSON.parse(JSON.stringify(selectionState));
            const savedMode = currentMode;
            tournamentState = buildTournament(seed, players);
            showTournamentPanel('正在快速模拟 ' + (players.length - 1) + ' 场对局…');
            setTimeout(function () {
                silentSimulation = true;
                isPaused = false;
                try {
                    for (let round = 0; round < tournamentState.rounds.length; round++) {
                        fillNextRound(round);
                        for (const m of tournamentState.rounds[round]) {
                            if (m.bye) continue;       // 轮空晋级不模拟
                            simulateTournamentMatch(m);
                        }
                    }
                    const last = tournamentState.rounds[tournamentState.rounds.length - 1];
                    tournamentState.champion = last[0].winner;
                    tournamentState.championName = last[0].winnerKey;
                } finally {
                    // 无论是否异常，都必须恢复现场，否则 rAF 会被永久抑制
                    silentSimulation = false;
                    highlightSampler = null;
                    lastTime = 0;
                    accumulator = 0;
                    gameOver = false;
                    characters = [];
                    projectiles = [];
                    floatingTexts = [];
                    nigeSpawnQueue = [];
                    document.getElementById('gameOverOverlay').style.display = 'none';
                    selectionState = savedSelection;
                    if (savedMode !== currentMode) setMode(savedMode); else renderRoster();
                    setSeedDisplay(tournamentState.seed);   // 每场模拟会覆盖，最后复位成赛事种子
                    const btn = document.getElementById('showBracketBtn');
                    if (btn) btn.style.display = 'inline-block';
                    renderTournamentPanel();
                }
            }, 30);
        }
        function showTournamentPanel(statusText) {
            if (!tournamentState && !statusText) return;
            document.getElementById('gameOverOverlay').style.display = 'none';
            document.getElementById('tournamentOverlay').style.display = 'flex';
            const back = document.getElementById('backToBracketBtn');
            if (back) back.style.display = 'none';
            isPaused = true;
            if (statusText) {
                const sub = document.getElementById('tournamentSub');
                if (sub) sub.textContent = statusText;
                const bracket = document.getElementById('bracket');
                if (bracket) bracket.innerHTML = '<div class="bracket-round"><div class="bracket-match">正在模拟，请稍候…</div></div>';
                return;
            }
            renderTournamentPanel();
        }
        function closeTournamentPanel() {
            document.getElementById('tournamentOverlay').style.display = 'none';
            isPaused = false;
            lastTime = 0;
        }
        function toggleMatchDetail(id) {
            if (!tournamentState) return;
            tournamentState.expandedId = tournamentState.expandedId === id ? null : id;
            renderTournamentPanel();
        }
        function roundTitle(R, ri) {
            const left = R - ri;
            if (left === 1) return '决赛';
            if (left === 2) return '半决赛';
            const size = Math.pow(2, left);
            return size === 8 ? '八强' : (size + ' 强');
        }
        function renderTournamentPanel() {
            const st = tournamentState;
            if (!st) return;
            const title = document.getElementById('tournamentTitle');
            if (title) title.textContent = '淘汰赛 · ' + st.players.length + ' 人 / ' + st.bracketSize + ' 签位';
            const sub = document.getElementById('tournamentSub');
            if (sub) sub.innerHTML = '赛事种子：<b>' + st.seed + '</b> · ' + st.players.length + ' 人 / ' +
                st.bracketSize + ' 签位 · ' + st.byes + ' 个轮空 · 经典 1v1 · 种子框留空则随机';
            const bracket = document.getElementById('bracket');
            if (!bracket) return;
            const R = st.rounds.length;
            const html = st.rounds.map(function (round, ri) {
                const cards = round.map(function (m) {
                    const nameA = ROLE_NAME_MAP[m.a] || m.a || '待定';
                    const nameB = ROLE_NAME_MAP[m.b] || m.b || '待定';
                    if (m.bye) {
                        const bn = ROLE_NAME_MAP[m.winnerKey] || m.winnerKey || '—';
                        return '<div class="bracket-match bm-bye">' +
                            '<div class="bm-side win"><span>轮空晋级 · ' + bn + '</span><span>晋级</span></div>' +
                            '<div class="bm-side"><span>—</span><span></span></div>' +
                            '<div class="bm-meta">轮空晋级 · 无需对战</div></div>';
                    }
                    const winA = m.winner === 'red' ? ' win' : '';
                    const winB = m.winner === 'blue' ? ' win' : '';
                    const d = m.detail;
                    // 不再显示内部步数：观众关心的是"打了多久、怎么决出的"
                    const meta = d ? ('用时 ' + d.seconds + ' 秒 · ' + d.decidedBy) : '模拟中…';
                    const badges = (d && d.highlights) ? d.highlights.map(function (h) {
                        return '<span class="bm-badge">' + h.label + '</span>';
                    }).join('') : '';
                    let detail = '';
                    if (st.expandedId === m.id && d) {
                        const rows = d.damage.slice(0, 5).map(function (row, i) {
                            return '<div class="gd-row"><span class="gd-rank">' + (i + 1) + '</span><span class="gd-name">' + row.name +
                                '</span><span class="gd-value">' + row.damage.toLocaleString() + '</span></div>';
                        }).join('');
                        const hl = (d.highlights || []).map(function (h) {
                            return '<div class="gd-row"><span class="gd-name">' + h.second + 's · ' + h.label +
                                '</span><span class="gd-value">' + h.who + ' ' + h.value + '</span></div>';
                        }).join('');
                        detail = '<div class="bm-detail"><div class="gd-title">精彩时刻</div>' +
                            (hl || '<div class="gd-row">本局无精彩点</div>') +
                            '<div class="gd-title">本局伤害排行</div>' + (rows || '<div class="gd-row">无伤害记录</div>') +
                            '<div class="bm-btns"><button class="ghost" onclick="copyTournamentMatchUrl(\'' + m.id +
                            '\')">复制该局链接</button></div></div>';
                    }
                    return '<div class="bracket-match">' +
                        '<div class="bm-side' + winA + '"><span>红 · ' + nameA + '</span><span>' + (winA ? '胜' : '') + '</span></div>' +
                        '<div class="bm-side' + winB + '"><span>蓝 · ' + nameB + '</span><span>' + (winB ? '胜' : '') + '</span></div>' +
                        '<div class="bm-meta">' + meta + '</div>' +
                        (badges ? '<div class="bm-badges">' + badges + '</div>' : '') +
                        '<div class="bm-btns">' +
                            '<button onclick="watchTournamentMatch(\'' + m.id + '\')">观看该局</button>' +
                            '<button class="ghost" onclick="toggleMatchDetail(\'' + m.id + '\')">' +
                            (st.expandedId === m.id ? '收起数据' : '查看数据') + '</button>' +
                        '</div>' + detail + '</div>';
                }).join('');
                return '<div class="bracket-round"><div class="bracket-round-title">' + roundTitle(R, ri) + '</div>' + cards + '</div>';
            }).join('');
            const champ = st.championName ? (ROLE_NAME_MAP[st.championName] || st.championName) : '—';
            bracket.innerHTML = html + '<div class="bracket-round"><div class="bracket-round-title">冠军</div>' +
                '<div class="bracket-champion">' + champ + '</div></div>';
        }
        function watchTournamentMatch(id) {
            const m = findTournamentMatch(id);
            if (!m || !m.recipe) return;
            silentSimulation = false;
            document.getElementById('tournamentOverlay').style.display = 'none';
            const back = document.getElementById('backToBracketBtn');
            if (back) back.style.display = 'inline-block';
            applyMatchRecipe(m.recipe);
            lastTime = 0;
            accumulator = 0;
            startGame(m.recipe.seed);
        }
        function copyTournamentMatchUrl(id) {
            const m = findTournamentMatch(id);
            if (!m || !m.recipe) return;
            const url = encodeRecipeToUrl(m.recipe);
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(url).then(
                    function () { alert('该局链接已复制'); },
                    function () { prompt('复制下方链接：', url); }
                );
            } else {
                prompt('复制下方链接：', url);
            }
        }
        (function () {
            const el = document.getElementById('seedInput');
            if (el) el.addEventListener('input', function () {
                seedInputManual = String(el.value).trim() !== '';   // 清空即解除锁定
            });
        })();
        const sharedRecipe = decodeRecipeFromUrl();
        if (sharedRecipe) {
            setControlValue('seedInput', sharedRecipe.seed);
            suppressRecentRecord = true;        // 分享链接属于回放，不计入最近对局
            applyMatchRecipe(sharedRecipe);     // 内含 setMode + renderRoster
            startGame(sharedRecipe.seed);       // 打开链接即自动开局，别人打开即复现
        } else {
            renderRoster();
            // 独立肉鸽页面强制进入肉鸽模式，普通对战页保持经典模式
            setMode(window.ROGUE_PAGE ? 'rogue' : 'classic');
        }
        
        requestAnimationFrame(gameLoop);
    
