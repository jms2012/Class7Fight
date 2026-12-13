// 对局结算：队伍统计、结算板、暂停
        function getTeamQueue(team) {
            return nigeSpawnQueue.find(q => q.team === team);
        }
        
        function isTeamActive(team) {
            // 车轮战还有替补时队伍不算全灭，避免提前结算
            if (relayState && relayState.reserve && relayState.reserve[team] && relayState.reserve[team].length > 0) {
                return true;
            }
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
            
            let hp = characters.filter(c => c.team === team && c.hp > 0 && !c.isZhuipeiDecoy).reduce((sum, c) => sum + c.hp, 0);
            
            const queue = getTeamQueue(team);
            if (queue && !queue.endless) {
                hp += Math.max(0, (10 - queue.totalSent) * 100 * (queue.hpMultiplier || 1));
            }
            
            return Math.max(0, Math.round(hp));
        }
        
        // 车轮战：场上无人且仍有替补时当帧立即换上下一名，不设等待
        function updateRelayReserves() {
            if (!relayState || !relayState.reserve) return;
            Object.keys(relayState.reserve).forEach(function (team) {
                const reserve = relayState.reserve[team];
                if (!reserve || reserve.length === 0) return;
                if (characters.some(function (c) { return c.team === team && c.hp > 0; })) return;
                const spawn = relayState.spawn[team];
                if (!spawn) return;
                const nextKey = reserve.shift();
                const created = createFighter(
                    nextKey, team, spawn.x, spawn.y,
                    matchHandicap[team] || 1, matchAttackHandicap[team] || 1
                );
                const now = battleNow();
                created.forEach(function (unit) {
                    if (unit.lastCrashTime !== undefined) unit.lastCrashTime = now;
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

            // 实时战况按 6 步节流刷新，避免每帧重建 DOM
            if (battleStep % 6 === 0 && typeof renderLivePanel === 'function') renderLivePanel();
        }

        // ===== 右侧栏：实时战况 / 角色速查 / 最近对局 =====
        const RECENT_MATCH_LIMIT = 5;
        let recentMatchRecords = [];

        function activeRoleKey() {
            if (rolePreviewKey) return rolePreviewKey;
            const slots = selectionState[activeSlot.team];
            if (!slots) return null;
            return slots[activeSlot.index] || null;
        }

        // 用户点选角色 / 悬停角色卡时显示速查卡，否则显示实时战况 + 最近对局
        function renderRightPanel() {
            const roleKey = (roleCardPinned || rolePreviewKey) ? activeRoleKey() : null;
            const rolePanel = document.getElementById('sideRolePanel');
            const livePanel = document.getElementById('sideLivePanel');
            const recentPanel = document.getElementById('sideRecentPanel');
            if (rolePanel) rolePanel.style.display = roleKey ? '' : 'none';
            if (livePanel) livePanel.style.display = roleKey ? 'none' : '';
            if (recentPanel) recentPanel.style.display = roleKey ? 'none' : '';
            if (roleKey) {
                renderRoleCard(roleKey);
                return;
            }
            renderLivePanel();
            renderRecentPanel();
        }

        // 同队同名单位合并成一行（召唤物 / 军团不会把侧栏撑爆）
        // 召唤物与普通单位分开成组，避免同名召唤物和本体混在一行
        function collectLiveRows() {
            const map = new Map();
            const roleRows = {};
            const coopMode = currentMode === 'online' && onlineRoomMode === 'coop';
            // 联机：先按阵容顺序放入全部角色，未上场的替补也会显示（pending）
            if (currentMode === 'online' && typeof roomLineups !== 'undefined' && roomLineups) {
                Object.keys(roomLineups).forEach(function (side) {
                    roleRows[side] = {};
                    (roomLineups[side] || []).forEach(function (roleKey) {
                        const name = typeof roomRoleName === 'function' ? roomRoleName(roleKey) : roleKey;
                        const key = side + '||role:' + roleKey;
                        if (map.has(key)) return;
                        const row = {
                            key: key,
                            roleKey: roleKey,
                            // 合作生存两队同属红方，伤害统计按实际队伍取数
                            statKey: coopMode ? 'red|' + name : side + '|' + name,
                            name: name,
                            team: side,
                            identity: '',
                            hp: 0,
                            maxHp: 0,
                            alive: false,
                            damage: 0,
                            kills: 0,
                            pending: true
                        };
                        map.set(key, row);
                        roleRows[side][roleKey] = row;
                    });
                });
            }
            characters.forEach(function (unit) {
                if (!unit || unit.hp === undefined) return;
                const name = getUnitRecordName(unit);
                const team = unit.team || 'red';
                const identity = getUnitIdentity(unit);
                // 合作生存：带 coopSeat 的玩家单位按席位归组，AI 敌军单独成组，避免同名角色互相合并
                let groupSide = team;
                if (coopMode) {
                    if (unit.coopSeat) groupSide = unit.coopSeat;
                    else if (team !== 'red') groupSide = 'enemy';
                    else groupSide = 'red';
                }
                const isSeatUnit = !coopMode || !!unit.coopSeat;
                let target = null;
                // 先按组合标记匹配（双生等一个选角会生成多个单位），再按显示名匹配
                if (identity !== 'summon' && isSeatUnit && roleRows[groupSide]) {
                    if (unit.damageGroup && roleRows[groupSide][unit.damageGroup]) {
                        target = roleRows[groupSide][unit.damageGroup];
                    }
                    if (!target && typeof roomLineups !== 'undefined' && roomLineups) {
                        const roles = roomLineups[groupSide] || [];
                        for (let i = 0; i < roles.length; i++) {
                            const candidate = roleRows[groupSide][roles[i]];
                            if (candidate && candidate.name === name) { target = candidate; break; }
                        }
                    }
                }
                let key;
                if (target) key = target.key;
                else if (coopMode && groupSide === 'enemy') key = 'enemy|' + (identity === 'summon' ? 'summon|' : '') + name;
                else if (identity === 'summon') key = groupSide + '|summon|' + name;
                else key = groupSide + '||' + name;
                let row = map.get(key);
                if (!row) {
                    row = {
                        key: key,
                        statKey: team + '|' + name,
                        name: name,
                        team: groupSide === 'enemy' ? 'blue' : groupSide,
                        identity: identity,
                        hp: 0,
                        maxHp: 0,
                        alive: false,
                        damage: 0,
                        kills: 0,
                        pending: false
                    };
                    map.set(key, row);
                }
                row.pending = false;
                row.hp += Math.max(0, unit.hp || 0);
                row.maxHp += Math.max(0, unit.maxHp || unit.hp || 0);
                if (unit.hp > 0) row.alive = true;
            });
            map.forEach(function (row) {
                let dmgKey = row.statKey;
                // 组合角色用「XX（总）」伤害行，避免双生等拆分后各自为战
                if (row.roleKey && typeof DAMAGE_GROUP_NAMES !== 'undefined' && DAMAGE_GROUP_NAMES[row.roleKey]) {
                    const statTeam = coopMode ? 'red' : row.team;
                    dmgKey = statTeam + '|@group|' + row.roleKey;
                }
                const dmg = matchDamage.get(dmgKey);
                if (dmg) row.damage = dmg.damage || 0;
                const st = matchStats.get(row.statKey);
                if (st) row.kills = st.kills || 0;
            });
            // 保持上场顺序，不按血量/伤害重排，避免战斗中行位置不停跳动
            return [...map.values()];
        }

        // 联机阵容放进实时战况：车轮战用箭头表示出场顺序，同时上场用顿号平铺
        function liveLineupHtml() {
            if (currentMode !== 'online') return '';
            if (typeof roomLineups === 'undefined' || !roomLineups) return '';
            const seats = Object.keys(roomLineups).filter(function (side) {
                return Array.isArray(roomLineups[side]) && roomLineups[side].length;
            });
            if (!seats.length) return '';
            const simul = typeof onlineRoomMode !== 'undefined' && onlineRoomMode === 'relay3'
                && typeof onlineFormation !== 'undefined' && onlineFormation === 'simul';
            const coop = typeof onlineRoomMode !== 'undefined' && onlineRoomMode === 'coop';
            const rows = seats.map(function (side) {
                const names = roomLineups[side].map(function (key) {
                    return typeof roomRoleName === 'function' ? roomRoleName(key) : key;
                });
                const label = coop
                    ? (side === 'red' ? '玩家 1' : '玩家 2')
                    : (typeof roomSeatLabel === 'function' ? roomSeatLabel(side) : side);
                return `<div class="live-lineup-row ${side}"><b>${label}</b><span>${names.join(simul || coop ? '、' : ' → ')}</span></div>`;
            }).join('');
            return `<div class="live-lineup"><div class="live-section-title">${coop ? '合作阵容' : '本局阵容'}</div>${rows}</div>`;
        }

        function liveRowHtml(row) {
            const config = TEAM_CONFIG[row.team];
            const color = (config && config.color) || '#4b5563';
            if (row.pending) {
                return `<div class="live-row pending">
                    <span class="live-dot" style="background:${color}"></span>
                    <div class="live-main">
                        <div class="live-line">
                            <span class="live-name" style="color:${color}">${row.name}</span>
                            <span class="live-hp">未上场</span>
                        </div>
                        <div class="live-meta"><span>替补待命</span></div>
                    </div>
                </div>`;
            }
            const ratio = row.maxHp > 0 ? Math.max(0, Math.min(1, row.hp / row.maxHp)) : 0;
            const hpText = Math.round(row.hp) + (row.maxHp > 0 ? ' / ' + Math.round(row.maxHp) : '');
            return `<div class="live-row${row.alive ? '' : ' dead'}">
                <span class="live-dot" style="background:${color}"></span>
                <div class="live-main">
                    <div class="live-line">
                        <span class="live-name" style="color:${color}">${row.name}</span>
                        <span class="live-hp">${hpText}</span>
                    </div>
                    <div class="live-bar"><i style="width:${(ratio * 100).toFixed(1)}%;background:${color}"></i></div>
                    <div class="live-meta"><span>伤害 ${Math.round(row.damage)}</span><span>击杀 ${row.kills}</span></div>
                </div>
            </div>`;
        }

        function renderLivePanel() {
            const body = document.getElementById('liveBody');
            if (!body) return;
            const lineupHtml = liveLineupHtml();
            if (!characters || characters.length === 0) {
                body.innerHTML = lineupHtml + '<div class="side-empty">尚未开始对局<br>开局后在这里查看逐角色血量</div>';
                return;
            }
            const allRows = collectLiveRows();
            const mainRows = allRows.filter(function (row) { return row.identity !== 'summon'; }).slice(0, 12);
            const summonRows = allRows.filter(function (row) { return row.identity === 'summon'; });
            if (allRows.length === 0) {
                body.innerHTML = lineupHtml + '<div class="side-empty">本局已结束</div>';
                return;
            }
            let html = lineupHtml + mainRows.map(liveRowHtml).join('');
            if (summonRows.length) {
                html += '<div class="live-section-title">召唤物</div>' + summonRows.map(liveRowHtml).join('');
            }
            body.innerHTML = html;
        }

        function renderRoleCard(roleKey) {
            const body = document.getElementById('roleCardBody');
            if (!body) return;
            const name = ROLE_NAME_MAP[roleKey] || roleKey;
            const entry = CODEX_BY_NAME[name];
            const teamColor = (TEAM_CONFIG[activeSlot.team] && TEAM_CONFIG[activeSlot.team].color) || '#4169E1';
            if (!entry) {
                body.innerHTML = `<div class="role-card-head" style="color:${teamColor}">${name}</div>
                    <div class="side-empty">隐藏单位 / 暂无图鉴资料</div>`;
                return;
            }
            const stats = (entry.stats || []).map(function (s) {
                return `<span class="side-chip">${s.label}<b>${s.value}</b></span>`;
            }).join('');
            const keys = (entry.keyNums || []).map(function (k) {
                return `<span class="side-chip key">${k}</span>`;
            }).join('');
            const canDemo = typeof DEMO_SCENARIOS !== 'undefined' && !!DEMO_SCENARIOS[roleKey];
            body.innerHTML = `<div class="role-card-head" style="color:${teamColor}">${entry.name}</div>
                ${entry.role ? `<div class="role-card-role">${entry.role}</div>` : ''}
                <div class="role-card-summary">${entry.summary || ''}</div>
                ${stats ? `<div class="side-chips">${stats}</div>` : ''}
                ${keys ? `<div class="side-chips">${keys}</div>` : ''}
                ${canDemo ? `<button class="btn btn-ghost role-demo-btn" type="button" onclick="openRoleDemo('${roleKey}')">技能演示</button>` : ''}`;
        }

        // 角色速查里的技能演示：复用图鉴的 demo 模式，在本页弹层内嵌 iframe
        function openRoleDemo(roleKey) {
            if (typeof DEMO_SCENARIOS === 'undefined' || !DEMO_SCENARIOS[roleKey]) return;
            const overlay = document.getElementById('roleDemoOverlay');
            const stage = document.getElementById('roleDemoStage');
            const title = document.getElementById('roleDemoTitle');
            if (!overlay || !stage) return;
            const name = ROLE_NAME_MAP[roleKey] || roleKey;
            if (title) title.textContent = name + ' · 技能演示';
            stage.innerHTML = '';
            const iframe = document.createElement('iframe');
            iframe.className = 'role-demo-frame';
            iframe.title = name + ' 技能演示';
            iframe.src = 'game.html?demo=1&char=' + encodeURIComponent(roleKey)
                + '&skill=all&title=' + encodeURIComponent(name + ' · 技能演示')
                + '&t=' + Date.now();
            stage.appendChild(iframe);
            overlay.style.display = 'flex';
        }

        function closeRoleDemo() {
            const overlay = document.getElementById('roleDemoOverlay');
            const stage = document.getElementById('roleDemoStage');
            if (overlay) overlay.style.display = 'none';
            if (stage) stage.innerHTML = '';     // 清空 iframe，停止演示
        }

        function recordRecentMatch(record) {
            recentMatchRecords.unshift(record);
            if (recentMatchRecords.length > RECENT_MATCH_LIMIT) recentMatchRecords.length = RECENT_MATCH_LIMIT;
            renderRecentPanel();
        }

        function renderRecentPanel() {
            const body = document.getElementById('recentBody');
            if (!body) return;
            if (!recentMatchRecords.length) {
                body.innerHTML = '<div class="side-empty">暂无对局记录<br>打完一局后会保留最近结果</div>';
                return;
            }
            body.innerHTML = recentMatchRecords.map(function (r, index) {
                const clickable = r.recipe ? ` onclick="replayRecentMatch(${index})" title="点击自动回放本局"` : '';
                return `<div class="recent-row${r.recipe ? ' replayable' : ''}"${clickable}>
                    <div class="recent-title">${r.title}</div>
                    <div class="recent-sub">${r.sub}</div>
                    ${r.lineup ? `<div class="recent-lineup">${r.lineup}</div>` : ''}
                </div>`;
            }).join('');
        }

        // 用实际上场阵容生成「红方：… / 蓝方：…」摘要
        function describeMatchTeams() {
            const parts = [];
            Object.keys(matchTeams || {}).forEach(function (team) {
                const keys = matchTeams[team];
                if (!keys || !keys.length) return;
                const config = TEAM_CONFIG[team] || { name: team };
                const names = keys.map(function (key) { return ROLE_NAME_MAP[key] || key; }).join('、');
                parts.push(config.name + '：' + names);
            });
            if (currentMode === 'nigeTeam' && parts.length) parts.push('蓝方：尼格军团');
            return parts.join(' / ');
        }

        // 点击最近对局卡片：恢复当时的配方与种子，自动重放（不计入最近对局）
        function replayRecentMatch(index) {
            const record = recentMatchRecords[index];
            if (!record || !record.recipe) return;
            const recipe = JSON.parse(JSON.stringify(record.recipe));
            suppressRecentRecord = true;
            document.getElementById('gameOverOverlay').style.display = 'none';
            applyMatchRecipe(recipe);
            startGame(recipe.seed);
        }

        function matchTotalDamage() {
            return [...matchDamage.values()]
                .filter(function (r) { return !r.isGroupTotal; })
                .reduce(function (sum, r) { return sum + (r.damage || 0); }, 0);
        }

        function currentModeLabel() {
            return (typeof MODE_LABELS !== 'undefined' && MODE_LABELS[currentMode]) || '对局';
        }
        
        // 结算总榜：伤害 / 承伤 / 控制 / 治疗 / 击杀合并为一张表。
        // 默认按伤害排序，点击任意列头改为按该列排序，再点同一列切换升/降序。
        const MATCH_BOARD_DEFS = {
            damage:  { title: '伤害', fmt: v => Math.round(v).toLocaleString() },
            hp:      { title: '剩余血量', fmt: v => Math.round(v).toLocaleString() },
            control: { title: '控制', fmt: v => v.toFixed(1) + 's' },
            heal:    { title: '治疗', fmt: v => Math.round(v).toLocaleString() },
            kills:   { title: '击杀', fmt: v => String(v) }
        };
        const MATCH_BOARD_ORDER = ['damage', 'hp', 'control', 'heal', 'kills'];
        let matchBoardSortAsc = false;

        // 结算时各角色（同队同名合并）的剩余血量；阵亡单位不进入此表
        function collectRemainingHp() {
            const map = new Map();
            characters.forEach(function (unit) {
                if (!unit || unit.hp === undefined || unit.hp <= 0) return;
                const key = (unit.team || 'red') + '|' + getUnitRecordName(unit);
                const current = map.get(key);
                if (current) {
                    current.hp += Math.max(0, unit.hp);
                } else {
                    map.set(key, { hp: Math.max(0, unit.hp), identity: getUnitIdentity(unit) });
                }
            });
            return map;
        }

        function setMatchBoard(type) {
            if (!MATCH_BOARD_DEFS[type]) return;
            if (currentMatchBoard === type) {
                matchBoardSortAsc = !matchBoardSortAsc;
            } else {
                currentMatchBoard = type;
                matchBoardSortAsc = false;
            }
            renderMatchBoard();
        }

        // 合并伤害表与其他统计表：同一「队伍|名字」只保留一行
        function collectMatchBoardRows() {
            const map = new Map();
            const ensure = function (key, source) {
                let row = map.get(key);
                if (!row) {
                    row = {
                        name: source.name,
                        team: source.team,
                        identity: source.identity || '',
                        isGroupTotal: !!source.isGroupTotal,
                        damage: 0, hp: 0, control: 0, heal: 0, kills: 0
                    };
                    map.set(key, row);
                }
                return row;
            };
            matchDamage.forEach(function (record, key) {
                const row = ensure(key, record);
                row.damage += record.damage || 0;
                if (!row.identity && record.identity) row.identity = record.identity;
            });
            matchStats.forEach(function (record, key) {
                const row = ensure(key, record);
                row.control += record.control || 0;
                row.heal += record.heal || 0;
                row.kills += record.kills || 0;
                if (!row.identity && record.identity) row.identity = record.identity;
            });
            // 剩余血量排行：存活的角色也单独建行（同队同名已合并）
            const remainingHp = collectRemainingHp();
            remainingHp.forEach(function (info, key) {
                let row = map.get(key);
                if (!row) {
                    const parts = key.split('|');
                    row = {
                        name: parts.slice(1).join('|'),
                        team: parts[0],
                        identity: info.identity || '',
                        isGroupTotal: false,
                        damage: 0, hp: 0, control: 0, heal: 0, kills: 0
                    };
                    map.set(key, row);
                }
                row.hp = info.hp;
                if (!row.identity && info.identity) row.identity = info.identity;
            });
            return [...map.values()].filter(function (row) {
                return row.damage > 0 || row.hp > 0 || row.control > 0 || row.heal > 0 || row.kills > 0;
            });
        }

        function renderMatchBoard() {
            const container = document.getElementById('gameOverDamage');
            if (!container) return;
            const sortKey = MATCH_BOARD_DEFS[currentMatchBoard] ? currentMatchBoard : 'damage';
            const rows = collectMatchBoardRows().sort(function (a, b) {
                const diff = (b[sortKey] || 0) - (a[sortKey] || 0);
                return matchBoardSortAsc ? -diff : diff;
            });
            if (rows.length === 0) {
                container.style.display = 'none';
                container.innerHTML = '';
                return;
            }
            const head = '<div class="gd-head">'
                + '<span class="gd-rank">#</span><span class="gd-name">角色</span>'
                + MATCH_BOARD_ORDER.map(function (key) {
                    const def = MATCH_BOARD_DEFS[key];
                    const active = key === sortKey;
                    const arrow = active ? (matchBoardSortAsc ? ' ▲' : ' ▼') : '';
                    return `<button type="button" class="gd-th${active ? ' active' : ''}" onclick="setMatchBoard('${key}')">${def.title}${arrow}</button>`;
                }).join('')
                + '</div>';
            const body = rows.map(function (row, index) {
                const color = (TEAM_CONFIG[row.team] && TEAM_CONFIG[row.team].color) || '#4b5563';
                const cells = MATCH_BOARD_ORDER.map(function (key) {
                    const value = row[key] || 0;
                    const text = value > 0 ? MATCH_BOARD_DEFS[key].fmt(value) : '–';
                    return `<span class="gd-cell${key === sortKey ? ' active' : ''}">${text}</span>`;
                }).join('');
                return `<div class="gd-row${index === 0 ? ' top' : ''}"><span class="gd-rank">${index + 1}</span><span class="gd-name" style="color:${color}">${decorateBoardName(row)}</span>${cells}</div>`;
            }).join('');
            const sortDef = MATCH_BOARD_DEFS[sortKey];
            container.innerHTML = '<div class="gd-title">本局战绩 · 按' + sortDef.title
                + (matchBoardSortAsc ? '升序' : '降序') + '排序，点列头切换</div>'
                + '<div class="gd-table">' + head + body + '</div>';
            container.style.display = 'block';
        }

        // 兼容旧调用点：两个旧函数统一转接到新榜单渲染
        function renderMatchDamage() { renderMatchBoard(); }
        function renderMatchStats() { renderMatchBoard(); }
        
        function endMatch(winnerTeam) {
            gameOver = true;
            lastSimWinner = winnerTeam;
            // 双人同屏：结算后主循环停更，必须在这里退出全屏并恢复操作条
            if (currentMode === 'local2p' && typeof exitLocal2P === 'function') exitLocal2P();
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
            if (!suppressRecentRecord) {
                recordRecentMatch({
                    title: `${config.name}胜利`,
                    sub: `${currentModeLabel()} · ${(battleNow() / 1000).toFixed(1)}s · 总伤害 ${Math.round(matchTotalDamage())}`,
                    lineup: describeMatchTeams(),
                    recipe: currentRecipe ? JSON.parse(JSON.stringify(currentRecipe)) : null
                });
            }
            if (currentMode === 'online') {
                const roomBtn = document.getElementById('backToRoomBtn');
                if (roomBtn) roomBtn.style.display = '';
                if (typeof notifyRoomMatchEnd === 'function') notifyRoomMatchEnd(winnerTeam);
            }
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
            if (!suppressRecentRecord) {
                recordRecentMatch({
                    title: '平局',
                    sub: `${currentModeLabel()} · ${(battleNow() / 1000).toFixed(1)}s · 总伤害 ${Math.round(matchTotalDamage())}`,
                    lineup: describeMatchTeams(),
                    recipe: currentRecipe ? JSON.parse(JSON.stringify(currentRecipe)) : null
                });
            }
            if (currentMode === 'online') {
                const roomBtn = document.getElementById('backToRoomBtn');
                if (roomBtn) roomBtn.style.display = '';
                if (typeof notifyRoomMatchEnd === 'function') notifyRoomMatchEnd('draw');
            }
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
            if (!suppressRecentRecord) {
                recordRecentMatch({
                    title: '无限尼格结束',
                    sub: `存活 ${seconds}s · 出兵 ${endlessStats.spawned} · 击杀 ${endlessStats.killed}`,
                    lineup: describeMatchTeams(),
                    recipe: currentRecipe ? JSON.parse(JSON.stringify(currentRecipe)) : null
                });
            }
        }
        
        function togglePause() {
            isPaused = !isPaused;
            const btn = document.querySelector('button[onclick="togglePause()"]');
            if (btn) btn.textContent = isPaused ? '继续' : '暂停';
            // 暂停菜单（含退出结算）仅肉鸽模式弹出；其它模式只暂停不弹层
            const ov = document.getElementById('pauseOverlay');
            if (ov) ov.style.display = (isPaused && currentMode === 'rogue') ? 'flex' : 'none';
        }

        // 暂停面板「退出」：立即结算，留在本页（不返回菜单）
        function exitToSettle() {
            isPaused = false;
            const btn = document.querySelector('button[onclick="togglePause()"]');
            if (btn) btn.textContent = '暂停';
            const ov = document.getElementById('pauseOverlay');
            if (ov) ov.style.display = 'none';
            if (currentMode === 'rogue' && typeof rogueEnd === 'function') {
                rogueEnd();
                return;
            }
            let best = null;
            let bestHp = -1;
            const seen = [];
            characters.forEach(function (c) {
                if (c && c.team && c.hp > 0 && !c.isZhuipeiDecoy && seen.indexOf(c.team) < 0) seen.push(c.team);
            });
            seen.forEach(function (t) {
                let hp = 0;
                characters.forEach(function (c) {
                    if (c && c.team === t && c.hp > 0 && !c.isZhuipeiDecoy) hp += c.hp;
                });
                if (hp > bestHp) { bestHp = hp; best = t; }
            });
            if (typeof endMatch === 'function') endMatch(best || 'red');
        }
        
        // ===== 测试模式：侧边调试面板 =====
