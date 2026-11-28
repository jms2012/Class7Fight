// 对局结算：队伍统计、结算板、暂停
        function getTeamQueue(team) {
            return nigeSpawnQueue.find(q => q.team === team);
        }
        
        function isTeamActive(team) {
            // 续时形态本体淡出离场后，仍在场的「未来的自己」就是队伍成员、继续参战；
            // 只有它和其它成员全部阵亡（队伍真正没人了）才判负。配平人数里才把分身当编外排除。
            if (characters.some(c => c.team === team && c.hp > 0)) return true;
            
            const queue = getTeamQueue(team);
            if (!queue) return false;
            if (queue.endless) return true;
            return queue.totalSent < 10;
        }
        
        function getTeamHp(team) {
            if (currentMode === 'nigeTeam' && team === 'blue') return '∞';
            
            let hp = characters.filter(c => c.team === team && c.hp > 0).reduce((sum, c) => sum + c.hp, 0);
            
            const queue = getTeamQueue(team);
            if (queue && !queue.endless) {
                hp += Math.max(0, (10 - queue.totalSent) * 100 * (queue.hpMultiplier || 1));
            }
            
            return Math.max(0, Math.round(hp));
        }
        
        function updateTeamStats() {
            if (silentSimulation) return;
            if (characters.length === 0) return;
            
            document.getElementById('redHpDisplay').textContent = getTeamHp('red');
            document.getElementById('blueHpDisplay').textContent = getTeamHp('blue');
            
            if (currentMode === 'ffa') {
                document.getElementById('greenHpDisplay').textContent = getTeamHp('green');
                document.getElementById('yellowHpDisplay').textContent = getTeamHp('yellow');
            }
            
            if (currentMode === 'brawl') {
                const container = document.getElementById('brawlStats');
                container.innerHTML = Object.keys(matchTeams).map(team => {
                    const config = TEAM_CONFIG[team];
                    const alive = characters.some(c => c.team === team && c.hp > 0);
                    const hp = alive ? getTeamHp(team) : 0;
                    return `<span style="color:${config.color};font-weight:bold;">${config.name}: ${alive ? hp : '阵亡'}</span>`;
                }).join('');
            }
            
            if (currentMode === 'nigeTeam') {
                document.getElementById('endlessSpawned').textContent = endlessStats.spawned;
                document.getElementById('endlessKilled').textContent = endlessStats.killed;
                const elapsed = endlessStats.elapsedMs / 1000;
                document.getElementById('endlessTime').textContent = elapsed.toFixed(1) + 's';
                document.getElementById('endlessInterval').textContent = (endlessSpawnInterval() / 1000).toFixed(2) + 's';
                document.getElementById('endlessHpMul').textContent = '×' + endlessHpMultiplier().toFixed(1);
                document.getElementById('endlessAtkMul').textContent = '×' + endlessAttackMultiplier().toFixed(1);
            }
        }
        
        // 结算榜单：顶端按钮切换 5 种类型，一次只显示一个榜，且显示全部角色（不再只取前 3 名）
        const MATCH_BOARD_DEFS = {
            damage:  { title: '伤害榜',     fmt: v => Math.round(v).toLocaleString() },
            taken:   { title: '承伤榜',     fmt: v => Math.round(v).toLocaleString() },
            control: { title: '控制时长榜', fmt: v => v.toFixed(1) + 's' },
            heal:    { title: '治疗榜',     fmt: v => Math.round(v).toLocaleString() },
            kills:   { title: '击杀榜',     fmt: v => String(v) }
        };

        function setMatchBoard(type) {
            if (!MATCH_BOARD_DEFS[type]) return;
            currentMatchBoard = type;
            document.querySelectorAll('.board-tab').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.board === type);
            });
            renderMatchBoard();
        }

        function renderMatchBoard() {
            const container = document.getElementById('gameOverDamage');
            if (!container) return;
            const def = MATCH_BOARD_DEFS[currentMatchBoard] || MATCH_BOARD_DEFS.damage;
            let rows;
            if (currentMatchBoard === 'damage') {
                rows = [...matchDamage.values()].sort((a, b) => b.damage - a.damage)
                    .map(r => ({ name: decorateBoardName(r), team: r.team, value: r.damage }));
            } else {
                const key = currentMatchBoard;
                rows = [...matchStats.values()]
                    .filter(r => r[key] > 0)
                    .sort((a, b) => b[key] - a[key])
                    .map(r => ({ name: decorateBoardName(r), team: r.team, value: r[key] }));
            }
            if (rows.length === 0) {
                container.style.display = 'none';
                container.innerHTML = '';
                return;
            }
            const list = rows.map((row, index) => {
                const color = (TEAM_CONFIG[row.team] && TEAM_CONFIG[row.team].color) || '#4b5563';
                const rank = index === 0 ? '<b>1</b>' : `${index + 1}`;
                return `<div class="gd-row"><span class="gd-rank">${rank}</span><span class="gd-name" style="color:${color}">${row.name}</span><span class="gd-value">${def.fmt(row.value)}</span></div>`;
            }).join('');
            container.innerHTML = '<div class="gd-title">本局' + def.title + '</div>' + list;
            container.style.display = 'block';
        }

        // 兼容旧调用点：两个旧函数统一转接到新榜单渲染
        function renderMatchDamage() { renderMatchBoard(); }
        function renderMatchStats() { renderMatchBoard(); }
        
        function endMatch(winnerTeam) {
            gameOver = true;
            lastSimWinner = winnerTeam;
            if (silentSimulation) return;
            setImmersiveMode(false);
            
            const config = TEAM_CONFIG[winnerTeam];
            const aliveNames = characters.filter(c => c.team === winnerTeam && c.hp > 0).map(c => getUnitRecordName(c));
            
            if (currentMode === 'straight') {
                document.getElementById('gameOverTitle').textContent =
                    winnerTeam === 'red' ? '挑战成功！' : '顺子守擂成功！';
            } else {
                document.getElementById('gameOverTitle').textContent = `${config.name}胜利！`;
            }
            let info;
            if (currentMode === 'straight') {
                info = winnerTeam === 'red' ? '击败了顺子五人组！' : '顺子五人组守擂成功！';
            } else {
                info = aliveNames.length > 0 ? `${aliveNames.join('、')} 赢得了胜利！` : `${config.name} 赢得了胜利！`;
            }
            
            document.getElementById('gameOverInfo').textContent = info;
            renderMatchDamage();
            renderMatchStats();
            document.getElementById('gameOverOverlay').style.display = 'flex';
                    }
        
        function endDraw() {
            gameOver = true;
            lastSimWinner = null;
            if (silentSimulation) return;
            setImmersiveMode(false);
            
            document.getElementById('gameOverTitle').textContent = '平局';
            document.getElementById('gameOverInfo').textContent = '所有队伍同时全灭。';
            renderMatchDamage();
            renderMatchStats();
            document.getElementById('gameOverOverlay').style.display = 'flex';
                    }
        
        function endEndless() {
            gameOver = true;
            lastSimWinner = null;
            if (silentSimulation) return;
            setImmersiveMode(false);
            
            const seconds = (endlessStats.elapsedMs / 1000).toFixed(1);
            const interval = (endlessSpawnInterval() / 1000).toFixed(2);
            const hpMul = endlessHpMultiplier().toFixed(1);
            const atkMul = endlessAttackMultiplier().toFixed(1);
            document.getElementById('gameOverTitle').textContent = '无限尼格结束';
            document.getElementById('gameOverInfo').textContent =
                `存活 ${seconds} 秒 · 累计出兵 ${endlessStats.spawned} · 累计击杀 ${endlessStats.killed} · 最终节奏 ${interval}s · 军团血量 ×${hpMul} · 军团攻击 ×${atkMul}`;
            renderMatchDamage();
            renderMatchStats();
            document.getElementById('gameOverOverlay').style.display = 'flex';
        }
        
        function togglePause() {
            isPaused = !isPaused;
            document.querySelector('button[onclick="togglePause()"]').textContent = isPaused ? '继续' : '暂停';
        }
        
        // ===== 测试模式：侧边调试面板 =====
