// 自动测试与排名提示
        const AUTO_TEST_ROSTER = [
            { key: 'GUITOU', name: '鸡头发言' },
            { key: 'BAIDAN', name: '白蛋' },
            { key: 'BAIDANGOD', name: '粉笔之神·白蛋' },
            { key: 'MAONAI', name: '猫奶' },
            { key: 'HEIDAN', name: '黑蛋' },
            { key: 'SHINIAN', name: '十年之后' },
            { key: 'ERSHI', name: '20' },
            { key: 'LIUCHUANCHUAN', name: '刘川川' },
            { key: 'LIUWANG_BAOZIHAN', name: '流亡·孢子涵' },
            { key: 'MABA', name: '马八' },
            { key: 'HEZIHAN', name: '盒子含' },
            { key: 'DIKE', name: '低客的黑调' },
            { key: 'WENSHI', name: '温室大棚' },
            { key: 'SHIBING', name: '陈治宏' },
            { key: 'NIGE', name: '尼格军团' },
            { key: 'PO9', name: '九氧化一磷' },
            { key: 'LIBERTY', name: 'Liberty' },
            { key: 'LIBERTY_LEGACY', name: '传承·Liberty' },
            { key: 'TANGSHUI', name: '糖水' },
            { key: 'MOFANGZHE', name: '魔怔鸡' },
            { key: 'SHUANGSHENG', name: '双生·猫日' },
            { key: 'SHUANGSHINIAN', name: '双生·十年' },
            { key: 'SHUANGSHIZIHAN', name: '双生·子涵' },
            { key: 'DENGJIE', name: '邓杰' },
            { key: 'DENGJIEA', name: '全A+·邓杰' },
            { key: 'CHENZHICHONG', name: '认真·陈治宏' },
            { key: 'ZIYOU_MABA', name: '自由·马八' },
            { key: 'NIGE_HERO', name: '尼格' },
            { key: 'SHINIAN_CONTINUE', name: '续时·十年之后' },
            { key: 'WAHAHA', name: '娃哈哈' },
            { key: 'SHIWANG', name: '狮王' },
            { key: 'ROACHKING', name: '蟑螂王' },
            { key: 'MAONAI_FIST', name: '猫拳·猫奶' }
        ];

        // 自动测试按钮两段式：有结果时第一次点开最近记录，再点一次才开始新测试
        let autoTestAwaitingStart = false;

        function handleAutoTestClick() {
            if (autoTestState && !autoTestState.done) return;   // 正在模拟，忽略点击
            if (autoTestState && autoTestState.done && !autoTestAwaitingStart) {
                autoTestAwaitingStart = true;
                showRankingOverlay();
                return;
            }
            autoTestAwaitingStart = false;
            startAutoTest();
        }

        function setRankingHint(text) {
            const el = document.getElementById('rankingHint');
            if (el) el.textContent = text;
        }

        // 模拟排名改为独立结算弹层：自动测试完成后才显示
        function showRankingOverlay() {
            const overlay = document.getElementById('rankingOverlay');
            if (overlay) overlay.style.display = 'flex';
        }

        function closeRankingOverlay() {
            const overlay = document.getElementById('rankingOverlay');
            if (overlay) overlay.style.display = 'none';
        }

        function renderRanking(st) {
            const body = document.getElementById('rankingBody');
            if (!body) return;
            if (!st || !st.done) {
                body.innerHTML = '<div class="leaderboard-row"><span class="lb-col-name">尚无模拟结果</span><span class="lb-col">-</span><span class="lb-col">-</span><span class="lb-col">-</span></div>';
                return;
            }
            const rows = AUTO_TEST_ROSTER.map(function (item) {
                const wins = st.stats[item.key].wins;
                const losses = st.stats[item.key].losses;
                const total = wins + losses;
                return {
                    name: item.name, wins: wins, losses: losses,
                    winRate: total > 0 ? wins / total : 0
                };
            }).sort(function (a, b) {
                return b.wins - a.wins || b.winRate - a.winRate || a.losses - b.losses || a.name.localeCompare(b.name, 'zh');
            });
            body.innerHTML = rows.map(function (r, index) {
                const rateText = (r.winRate * 100).toFixed(1) + '%';
                return `<div class="leaderboard-row">
                        <span class="lb-col-name">${index + 1}. ${r.name}</span>
                        <span class="lb-col">${r.wins}</span>
                        <span class="lb-col">${r.losses}</span>
                        <span class="lb-col">${rateText}</span>
                    </div>`;
            }).join('');
            setRankingHint(`模拟完成 · 种子 ${st.seed} · ${st.queue.length} 局`);
        }

        function startAutoTest() {
            if (autoTestState && !autoTestState.done) return;   // 防止重复点击造成并发模拟
            const input = readSeedInput();
            const seed = (input === null) ? newRandomSeed() : input;
            setSeedDisplay(seed);
            const rngPick = makeTournamentRng(seed);
            const queue = [];
            for (let i = 0; i < AUTO_TEST_ROSTER.length; i++) {
                for (let j = i + 1; j < AUTO_TEST_ROSTER.length; j++) {
                    for (let g = 0; g < AUTO_TEST_GAMES_PER_MATCH; g++) {
                        queue.push({ red: AUTO_TEST_ROSTER[i].key, blue: AUTO_TEST_ROSTER[j].key,
                                     seed: (rngPick() * 0x100000000) >>> 0 });
                    }
                }
            }
            const stats = {};
            for (const item of AUTO_TEST_ROSTER) stats[item.key] = { wins: 0, losses: 0 };
            autoTestState = {
                seed: seed >>> 0, queue: queue, stats: stats, index: 0, done: false,
                savedSelection: JSON.parse(JSON.stringify(selectionState)),
                savedMode: currentMode, savedSpeed: playbackSpeed
            };
            setMode('classic');
            closeRankingOverlay();
            setRankingHint(`正在后台模拟 0 / ${queue.length} 局…`);
            renderRanking(null);
            document.getElementById('gameOverOverlay').style.display = 'none';
            setTimeout(runAutoTestChunk, 30);
        }

        // 与淘汰赛同源：配方 + startGame 重置 rng / 时钟 / 实体，逐帧推进但不绘制
        // 同样取消超时判定：打平就换种子重赛，直到真的打死一方（MAX_SIM_STEPS 只是防死循环）
        function simulateAutoTestGame(game) {
            const SEED_STEP = 0x9e3779b1;
            const MAX_REMATCH = 12;
            const STALL_WINDOW = 600;
            const STALL_LIMIT = 3;
            let winner = null;
            let rematches = 0;
            while (rematches <= MAX_REMATCH) {
                const seed = rematches === 0 ? game.seed : ((game.seed + rematches * SEED_STEP) >>> 0);
                const recipe = makeTournamentRecipe(game.red, game.blue, seed);
                applyMatchRecipe(recipe);
                startGame(seed);
                lastSimWinner = null;
                let steps = 0;
                let lastTotal = -1;
                let stallCount = 0;
                while (!gameOver && steps < MAX_SIM_STEPS) {
                    battleStep++;                          // battleNow 由它派生
                    update();                              // 后台模拟不调用 draw()
                    steps++;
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
            }
            if (!winner) {
                // 极端兜底（40 次重赛仍未分胜负）：按本局有效伤害高者记胜
                const byDmg = { red: 0, blue: 0 };
                for (const rec of matchDamage.values()) {
                    if (rec.team === 'red' || rec.team === 'blue') byDmg[rec.team] += rec.damage;
                }
                winner = byDmg.blue > byDmg.red ? 'blue' : 'red';
            }
            return winner;
        }

        function runAutoTestChunk() {
            const st = autoTestState;
            if (!st || st.done) return;
            let failed = null;
            silentSimulation = true;                  // 抑制 rAF 推进 / 结算 DOM / 战绩累计
            isPaused = false;
            try {
                const end = Math.min(st.index + AUTO_TEST_BATCH, st.queue.length);
                while (st.index < end) {
                    const game = st.queue[st.index++];
                    const winner = simulateAutoTestGame(game);
                    const winKey = winner === 'red' ? game.red : game.blue;
                    const loseKey = winner === 'red' ? game.blue : game.red;
                    st.stats[winKey].wins++;
                    st.stats[loseKey].losses++;
                }
            } catch (e) {
                failed = e;
            }
            if (failed) { finishAutoTest(failed); return; }
            if (st.index < st.queue.length) {
                // 保持 silentSimulation=true，避免分片间隙 rAF 与模拟双跑
                characters = []; projectiles = []; floatingTexts = [];
                setRankingHint(`正在后台模拟 ${st.index} / ${st.queue.length} 局…`);
                scheduleAutoTestChunk();
                return;
            }
            finishAutoTest(null);
        }

        // 分片调度：前台用 setTimeout；后台交给 Worker ticker，避免被节流到约 1 秒一次
        function scheduleAutoTestChunk() {
            const st = autoTestState;
            if (!st || st.done) return;
            if (document.hidden && hasBackgroundTicker()) return;
            setTimeout(runAutoTestChunk, 0);
        }

        function finishAutoTest(failed) {
            const st = autoTestState;
            if (!st) return;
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
            selectionState = st.savedSelection;
            if (st.savedMode !== currentMode) setMode(st.savedMode); else renderRoster();
            setSeedDisplay(st.seed);
            playbackSpeed = st.savedSpeed;
            document.getElementById('speedSlider').value = st.savedSpeed;
            document.getElementById('speedValue').textContent = st.savedSpeed + 'x';
            st.done = true;
            if (failed) {
                setRankingHint('模拟中断：' + (failed && failed.message ? failed.message : '未知错误'));
            } else {
                renderRanking(st);
            }
            autoTestAwaitingStart = false;   // 本次结果已展示，下次点击重新走「先查看」流程
            showRankingOverlay();
        }

        // 固定步长主循环：模拟状态只由「已执行的固定步序列」决定，
        // 帧率、墙钟时间、播放倍速都只影响观看进度，不影响战斗结果。
