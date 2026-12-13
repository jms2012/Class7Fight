// 核心：画布、全局状态、常量与基础工具

        const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');

        // 高清适配：物理像素按 devicePixelRatio 放大，逻辑坐标仍用 WIDTH/HEIGHT
        let canvasDpr = 1;
        function applyCanvasBacking(w, h) {
            const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
            canvasDpr = dpr;
            canvas.width = Math.max(1, Math.round(w * dpr));
            canvas.height = Math.max(1, Math.round(h * dpr));
            // CSS 尺寸按逻辑分辨率设置，避免「位图是 2 倍、显示却按 1 倍」导致画面偏左/留白
            const fullscreenMode = (typeof currentMode !== 'undefined' && currentMode === 'rogue')
                || (document.body && document.body.classList.contains('l2p-play'));
            if (fullscreenMode) {
                canvas.style.width = '100%';
                canvas.style.height = '100%';
            } else {
                canvas.style.width = w + 'px';
                canvas.style.height = 'auto';
            }
            if (ctx && typeof ctx.setTransform === 'function') {
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
        }
        
        let WIDTH = 400;
        let HEIGHT = 400;
        let VIEW_W = 400;   // 视口世界单位；大地图时 < WIDTH
        let VIEW_H = 400;
        let CAM_SCALE = 1;  // 世界单位→画布像素的缩放（肉鸽摄像机用）
        const PADDING = 60;
        // 深色战场下角色名字/血量等画布文字的统一颜色（各角色 draw() 共用）
        const ARENA_TEXT = '#eaf1ff';
        const MAP_BASE_SIZE = 400;
        const MAP_MAX_SIZE = 640;

        // 地图随玩家槽位总数扩大：4 人及以下 400×400，之后按面积增长，20px 对齐，封顶 640
        function computeMapSize(totalSlots) {
            const size = Math.ceil(MAP_BASE_SIZE * Math.sqrt(Math.max(1, totalSlots) / 4) / 20) * 20;
            return Math.min(MAP_MAX_SIZE, Math.max(MAP_BASE_SIZE, size));
        }

        // 深海遗迹：四角热泉（持续伤害）+ 中央洋流（移速加成），左右与上下都对称
        function initMapZones() {
            mapZones = [];
            if (currentMode === 'rogue') return;   // 肉鸽使用自己的大地图，不挂区域
            if (activeMapId === 'classroom') {
                if (currentMode === 'online') return;   // 仅单机模式可用
                const cw = WIDTH - PADDING * 2;
                const ch = HEIGHT - PADDING * 2;
                const dr = Math.min(cw, ch) * 0.12;
                // 两块「点名/罚站区」关于场地中心作 180° 中心对称
                const cx = PADDING + cw / 2;
                const cy = PADDING + ch / 2;
                const dx = cw * 0.20;
                const dy = ch * 0.16;
                mapZones.push({ type: 'detention', x: cx - dx, y: cy - dy, r: dr });
                mapZones.push({ type: 'detention', x: cx + dx, y: cy + dy, r: dr });
                // 场地中央「增益刷新点」
                mapZones.push({ type: 'buffpoint', x: PADDING + cw * 0.5, y: PADDING + ch * 0.5, r: 22, timer: 8, item: null });
                return;
            }
            if (activeMapId !== 'abyss') return;
            const w = WIDTH - PADDING * 2;
            const h = HEIGHT - PADDING * 2;
            const ventR = Math.min(w, h) * 0.11;
            [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]].forEach(([px, py]) => {
                mapZones.push({
                    type: 'vent',
                    x: PADDING + w * px,
                    y: PADDING + h * py,
                    r: ventR
                });
            });
            mapZones.push({
                type: 'current',
                x: PADDING + w * 0.5,
                y: PADDING + h * 0.5,
                r: Math.min(w, h) * 0.13
            });
        }

        // 洋流区内移速 ×1.35；热泉不做速度修改
        function getMapSpeedMultiplier(char) {
            if (!mapZones.length) return 1;
            for (const z of mapZones) {
                if (z.type !== 'current') continue;
                if (Math.hypot(char.x - z.x, char.y - z.y) <= z.r) return 1.35;
            }
            return 1;
        }

        // 热泉持续伤害：每 0.5 游戏秒 14 点，独立计时；离开热泉后重置计时
        function updateMapZoneDamage() {
            if (!mapZones.length) return;
            const now = battleNow();
            if (activeMapId === 'classroom') { updateClassroomZones(now); return; }
            for (const char of characters) {
                if (!char || char.hp <= 0) continue;
                let vent = null;
                for (const z of mapZones) {
                    if (z.type === 'vent' && Math.hypot(char.x - z.x, char.y - z.y) <= z.r) {
                        vent = z;
                        break;
                    }
                }
                if (!vent) {
                    char._zoneDamageAt = 0;
                    continue;
                }
                if (!char._zoneDamageAt || now - char._zoneDamageAt >= 500 / gameSpeed) {
                    char._zoneDamageAt = now;
                    char._hpBefore = char.hp;
                    const result = char.takeDamage(14, null, floatingTexts);
                    const dealt = result && typeof result.damage === 'number' ? result.damage : 14;
                    showDamageText(char, dealt, null);
                }
            }
        }

        // 教室拾取提示：向上飘字
        function pushClassroomPickupText(char, text, color) {
            if (typeof floatingTexts === 'undefined' || !Array.isArray(floatingTexts)) return;
            floatingTexts.push({
                x: char.x,
                y: char.y - 34,
                text: text,
                color: color,
                alpha: 1,
                vy: -0.6,
                life: 1.1,
                initialLife: 1.1,
                currentDamage: 0,
                targetDamage: 0,
                isComplete: true
            });
        }

        // 教室地图：点名/罚站区（减速+短定身）、中央增益刷新点
        function updateClassroomZones(now) {
            const dt = gameSpeed * deltaTime;
            for (const z of mapZones) {
                if (z.type !== 'buffpoint') continue;
                if (z.item) {
                    z.item.age += dt;
                    if (z.item.age >= 15) { z.item = null; z.timer = 12; }
                } else {
                    z.timer = (z.timer || 0) - dt;
                    if (z.timer <= 0) z.item = { kind: rng() < 0.5 ? 'heal' : 'haste', age: 0 };
                }
            }
            for (const char of characters) {
                if (!char || char.hp <= 0) continue;
                let inDetention = false;
                for (const z of mapZones) {
                    if (z.type === 'detention' && Math.hypot(char.x - z.x, char.y - z.y) <= z.r) {
                        inDetention = true;
                        break;
                    }
                }
                if (inDetention) {
                    char._detentDwell = (char._detentDwell || 0) + dt;
                    // 竞技场角色减速走 slowTimer（移速×0.5），持续刷新
                    char.slowTimer = Math.max(char.slowTimer || 0, 0.2);
                    if (char._detentDwell >= 1.2 && (now - (char._detentRootAt || 0) >= 3000)) {
                        char._detentRootAt = now;
                        char._detentDwell = 0;
                        // 「罚站」：重度减速 0.8 游戏秒（近乎定身，但不影响攻击）
                        char.slowPctValue = Math.max(char.slowPctValue || 0, 0.9);
                        char.slowPctUntil = Math.max(char.slowPctUntil || 0, now + 800);
                    }
                } else {
                    char._detentDwell = 0;
                }
                for (const z of mapZones) {
                    if (z.type !== 'buffpoint' || !z.item) continue;
                    if (Math.hypot(char.x - z.x, char.y - z.y) > z.r + 14) continue;
                    if (z.item.kind === 'heal') {
                        const heal = Math.round(char.maxHp * 0.15);
                        char.hp = Math.min(char.maxHp, char.hp + heal);
                        if (typeof showDamageText === 'function') showDamageText(char, -heal, char);
                        pushClassroomPickupText(char, '拾取 · 回血 +' + heal, '#5ee07a');
                    } else {
                        if (typeof applyTempAttackSpeed === 'function') applyTempAttackSpeed(char, 1.4, 3000);
                        pushClassroomPickupText(char, '拾取 · 攻速 ×1.4（3s）', '#ffd23f');
                    }
                    z.item = null;
                    z.timer = 12;
                    break;
                }
            }
        }

        function applyMapSize(size) {
            WIDTH = size;
            HEIGHT = size;
            VIEW_W = size;
            VIEW_H = size;
            applyCanvasBacking(size, size);
        }

        // 可分别设置宽高（视口=世界）
        function applyMapSizeWH(w, h) {
            WIDTH = w;
            HEIGHT = h;
            VIEW_W = w;
            VIEW_H = h;
            applyCanvasBacking(w, h);
        }

        // 肉鸽大地图：世界 1600×1200，视口 960×720（摄像机跟随玩家）
        function applyRogueMap() {
            WIDTH = 1600;
            HEIGHT = 1200;
            VIEW_W = 960;
            VIEW_H = 720;
            applyCanvasBacking(VIEW_W, VIEW_H);
        }
        
        let characters = [];
        let projectiles = [];
        let floatingTexts = [];
        let nigeSpawnQueue = [];
        // 联机车轮战：当前上场之外的角色队列与出生点
        let relayState = null;
        // 联机房间玩法：relay3 = 3v3 对抗；ffa = 3-4 人大乱斗
        // formation 仅对 relay3 生效：relay = 车轮战；simul = 同时上场
        let onlineRoomMode = 'relay3';
        let onlineFormation = 'relay';
        // 非自定义多人模式（2v2 / 4 方混战）的车轮战开关：true = 每次上 1 人，阵亡补位
        let multiRelayEnabled = false;
        // 战场地图：classic = 现有深色竞技场；abyss = 深海遗迹（热泉扣血 / 洋流加速）
        let activeMapId = 'classic';
        let mapZones = [];
        let onlineSeatTeams = ['red', 'blue'];
        // 回放联机配方时抑制大厅自动打开/断线
        let onlineReplayActive = false;
        let nigeLegionCounter = 0;
        let gameOver = false;
        let isPaused = false;
        
        const TEAM_ORDER = ['red', 'blue', 'green', 'yellow'];
        const TEAM_CONFIG = {
            red:    { name: '红方', color: '#e74c3c' },
            blue:   { name: '蓝方', color: '#3498db' },
            green:  { name: '绿方', color: '#2ecc71' },
            yellow: { name: '黄方', color: '#f1c40f' },
            brawl:  { name: '玩家', color: '#8e44ad' }
        };
        // 大乱斗：每名玩家独立成队，按顺序分配队伍颜色
        const BRAWL_COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#16a085', '#e84393'];
        function brawlTeamKey(index) {
            return 'p' + (index + 1);
        }
        function ensureBrawlTeamConfigs(count) {
            for (let i = 0; i < count; i++) {
                const key = brawlTeamKey(i);
                TEAM_CONFIG[key] = { name: '玩家' + (i + 1), color: BRAWL_COLORS[i % BRAWL_COLORS.length] };
            }
        }
        function hexToRgba(hex, alpha) {
            const value = parseInt(hex.slice(1), 16);
            const r = (value >> 16) & 255;
            const g = (value >> 8) & 255;
            const b = value & 255;
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
        
        let currentMode = 'classic';
        const MODE_LABELS = {
            classic: '经典 1v1',
            '2v2': '2v2 队伍战',
            ffa: '4 方混战',
            nigeTeam: '无限尼格',
            brawl: '大乱斗',
            straight: '顺子挑战',
            asym: '自定义',
            tournament: '淘汰赛',
            online: '联机对战',
            local2p: '双人同屏',
            rogue: '肉鸽生存'
        };
        let matchTeams = {};
        let endlessStats = { spawned: 0, killed: 0, elapsedMs: 0 };

        // 无限尼格：难度随时间持续爬升，不封顶。每 180 游戏秒为一个档位步长：
        // 补兵间隔减少 750ms（降到 0 后每帧最多补 1 兵），新兵血量倍率 +3。
        // 已生成士兵的血量按生成当下倍率固定，不会随后续倍率追补；场上人数上限仍生效，防止无限堆兵卡死。
        // 面板实时显示当前节奏 / 倍率。
        const ENDLESS_RAMP_STEP_MS = 180000;
        const ENDLESS_BASE_SPAWN_INTERVAL = 1000;
        const ENDLESS_SPAWN_REDUCTION_PER_STEP = 750;
        const ENDLESS_HP_GROWTH_PER_STEP = 3;

        function endlessRampProgress() {
            return Math.max(0, endlessStats.elapsedMs / ENDLESS_RAMP_STEP_MS);
        }

        function endlessSpawnInterval() {
            return Math.max(0, Math.round(
                ENDLESS_BASE_SPAWN_INTERVAL - ENDLESS_SPAWN_REDUCTION_PER_STEP * endlessRampProgress()
            ));
        }

        function endlessHpMultiplier() {
            return 1 + ENDLESS_HP_GROWTH_PER_STEP * endlessRampProgress();
        }

        // 攻击与血量按同一档位同步增长；新兵按生成当下的倍率固定，已在场士兵不追补。
        function endlessAttackMultiplier() {
            return endlessHpMultiplier();
        }
        
        
        const ROLE_NAME_MAP = Object.fromEntries(ROLE_LIST.map(role => [role.key, role.name]));
        // 开发者模式：双生组合、班草（暂时下架）与测试单位只在解锁后可见
        const DEV_MODE_PASSWORD = '203699';
        const DEV_ONLY_ROLE_KEYS = new Set(['SHUANGSHENG', 'SHUANGSHINIAN', 'SHUANGSHIZIHAN', 'BANCAO', 'NIGE']);
        // 肉鸽生存禁用池：无限成长 / 无限召唤角色会破坏清波与难度曲线
        const ROGUE_BANNED_ROLE_KEYS = new Set(['HEZIHAN', 'ROACHKING', 'LIBERTY_LEGACY']);
        const NORMAL_ROLE_LIST = ROLE_LIST.filter(role => !DEV_ONLY_ROLE_KEYS.has(role.key));
        const DEV_ROLE_LIST = ROLE_LIST.filter(role => DEV_ONLY_ROLE_KEYS.has(role.key)).concat([
            { key: 'TEST', name: '测试单位', categories: ['特殊'] }
        ]);
        DEV_ROLE_LIST.forEach(role => { ROLE_NAME_MAP[role.key] = role.name; });
        let devModeEnabled = false;
        const CODEX_BY_NAME = Object.fromEntries(CODEX_ENTRIES.map(entry => [entry.name, entry]));
        const ROLE_CATEGORIES = ['全部', '近战', '远程', '召唤', '辅助', '控制', '生存', '爆发', '成长', '双生', '特殊'];
        let activeRoleCategory = '全部';
        let roleSearchQuery = '';
        // 悬停角色卡时在右侧「角色速查」临时预览；移开后回到当前槽位角色/实时战况
        let rolePreviewKey = null;

        let selectionState = {
            red: ['GUITOU', 'BAIDAN', 'HEIDAN'],
            blue: ['GUITOU', 'HEIDAN', 'BAIDAN'],
            green: ['PO9', null, null],
            yellow: ['LIBERTY', null, null],
            brawl: ['GUITOU', 'BAIDAN', 'HEIDAN', 'PO9', null, null, null, null]
        };
        let asymTeamSize = { red: 1, blue: 2 };
        let ffaTeamSize = 1;
        let nigeTeamSize = 1;
        let brawlPlayerCount = 4;
        let straightPlayerCount = 2;
        // 顺子挑战固定敌方阵容
        const STRAIGHT_TEAM_TYPES = ['ERSHI', 'TANGSHUI', 'HEIDAN', 'BAIDAN', 'LIUCHUANCHUAN'];
        let asymBalanceEnabled = true;
        // 自定义模式：车轮战（同时只上场 1 人），启用后非对称增益仅用于配平血量
        let asymRelayEnabled = false;
        // 自定义模式是否允许同队重复选同一角色
        let asymAllowDup = true;
        // 自定义模式默认是沙盒（不自动结算），勾选后分出胜负时正常弹出结算
        let asymAutoEnd = false;
        let activeSlot = { team: 'red', index: 0 };
        // 用户点选槽位 / 角色后，右侧栏切换为「角色速查」；换模式或未点选时显示实时战况与最近对局
        let roleCardPinned = false;
        let matchHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
        let matchAttackHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
        
        let currentRedChar = '';
        let currentBlueChar = '';

        // ===== 确定性战斗基础设施 =====
        // gameSpeed 是模拟层常量（角色类里 130+ 处公式依赖它，且有玩法内临时改值），
        // 速度条与自动测试只改 playbackSpeed，从而不改变任何一步的模拟内容。
        let gameSpeed = 0.8;
        let playbackSpeed = 1.5;
        let lastTime = 0;                       // 0 表示 rAF 首帧尚未初始化
        const deltaTime = 1 / 60;              // 固定步长，永不再被覆盖
        let visualClock = 0;

        const FIXED_STEP_MS = 1000 / 60;
        const MAX_STEPS_PER_FRAME = 30;
        let accumulator = 0;                   // 播放层真实毫秒累加器
        let battleStep = 0;                    // 整数步，避免浮点漂移
        function battleNow() { return battleStep * FIXED_STEP_MS; }

        // mulberry32：同一种子 + 同一调用顺序 -> 同一随机序列（位运算跨引擎一致）
        let rngState = 0;
        let seedFallback = 0x9e3779b9;
        let matchSeed = 0;
        let currentRecipe = null;
        function seedRng(s) { rngState = s >>> 0; }
        function rng() {
            rngState = (rngState + 0x6D2B79F5) >>> 0;
            let t = rngState;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        }
        function newRandomSeed() {
            // 不能用 Math.random / Date.now：它们已被替换为战斗内的确定性来源
            try {
                const a = new Uint32Array(1);
                if (window.crypto && window.crypto.getRandomValues) {
                    window.crypto.getRandomValues(a);
                    if (a[0]) return a[0];
                }
            } catch (e) {}
            // 仅当 crypto 不可用时走纯算术兜底，不引入任何墙钟时间
            seedFallback = (Math.imul(seedFallback, 1664525) + 1013904223) >>> 0;
            return seedFallback || 1;
        }
        
        // ===== 淘汰赛：后台快速模拟状态 =====
        let silentSimulation = false;   // 抑制结算 DOM / 战绩累计 / rAF 推进
        let lastSimWinner = null;
        let tournamentState = null;
        const MAX_SIM_STEPS = 60 * 60 * 10;   // 单局最多 36000 步（模拟 10 分钟）
        // ===== 淘汰赛：选手池 / 赛事配置 / 种子门控 / 精彩点采样 =====
        const TOURNAMENT_BLACKLIST = new Set(['TEST']); // 测试单位不进淘汰赛；双生组合与班草属于开发者模式专属
        const DEFAULT_TOURNAMENT_SIZE = 8;
        const AVAILABLE_POOL = NORMAL_ROLE_LIST.map(function (x) { return x.key; })
            .filter(function (k) { return !TOURNAMENT_BLACKLIST.has(k); });
        // 人数上限随可选角色池动态变化，新增角色后无需再手改硬编码上限
        const MAX_TOURNAMENT_SIZE = Math.max(2, AVAILABLE_POOL.length);
        const tournamentCountInput = document.getElementById('tournamentPlayerCount');
        if (tournamentCountInput) tournamentCountInput.max = String(MAX_TOURNAMENT_SIZE);
        let tournamentConfig = { count: 8, picked: [] };
        let seedInputManual = false;      // 仅用户真实键入才锁定种子
        let highlightSampler = null;     // 只在后台模拟期间非 null
        // 阈值按实测对局分布校准（约 1000–2400 步、单次伤害 30–550、总伤害 1000–3000）
        // 绝对值阈值只对「1000 + 1000 血」的标准对局成立：续时（本体 + 未来的自己）这类高血量对局
        // 会几乎场场「总伤害爆表」，而单角色低血量的军团对局又几乎永远不会。所以 bigHit / totalDamage /
        // 速胜 / 史诗鏖战 四项都按双方起始血量换算，下面写的是基准值（对应合计 2000 血）。
        const HIGHLIGHT_RULES = {
            bigHit: 400,           // 单次有效伤害（基准：单方 1000 血）
            totalDamage: 2500,     // 单场总有效伤害（基准：双方合计 2000 血）
            maxHighlights: 4,      // 一张对阵卡最多挂几条词条，多余的按精彩度截掉
            lowHpRatio: 0.06,      // 胜方曾濒死（占初始血量比例）
            crushHpRatio: 0.80,    // 胜方结束剩余血量（碾压）
            crushTakenRatio: 0.60, // 碾压还要求"对方没怎么打到人"：承受伤害 ≤ 自身起始血量的 60%。
                                   // 只判结束血量的话，尼格军团 / 车轮战这类有人补员的队伍会把血条刷回起始值，白送碾压
            sustainHits: 30,       // 单个角色累计产生伤害的步数（持续输出，按人判定）
            fastSteps: 1100,       // 速胜
            epicSteps: 2200,       // 史诗鏖战
            minCasts: 8,           // 弹道偏左：至少这么多次出手才统计命中率
            lowHitRate: 0.55,      // 弹道偏左：命中步 / 出手步 的上限（实测约 10% 对局触发）
            evenHpGap: 0.15,       // 势均力敌：双方血量比之差在此范围内算胶着
            evenStepRatio: 0.55,   // 势均力敌：胶着步占比下限
            evenDamageRatio: 0.80, // 势均力敌：双方有效伤害接近度下限（实测约 18% 对局触发）
            evenMinSteps: 600,     // 势均力敌：排除速胜
            castWindow: 45,        // 空大：出手后多少步内算这一击的命中窗口（0.75 秒）
            ultDamage: 400,        // 空大：某类出手窗口伤害峰值达到此值，视为高伤害攻击 / 技能（同超高伤害线）
            whiffCount: 2          // 空大：高伤害攻击 / 技能空放次数下限（实测约 15% 对局触发）
        };
        // 词条精彩度排序（用于截断）：一张卡只留最值得看的几条，同分时保持判定顺序
        const HIGHLIGHT_RANK = {
            clutch: 0, shutout: 1, crush: 2, epic: 3, fast: 4,
            bigHit: 5, even: 6, total: 7, sustain: 8, drift: 9, whiff: 10
        };
        // 攻击 / 技能出手探针：这些冷却计时器推进即视为一次出手（按步去重，并记录是哪几类计时器）。
        // 刻意不含治疗、变身、隐身、打字、记录等非攻击计时器，避免把命中率稀释成假空大。
        // 也刻意不含 lastChargeTime：鸡头发言用它同时驱动「挂挡充能」与「发射激光」，多数推进只是
        // +2/+3 挂挡、根本没出手；九氧化一磷则在冲锋「结束」时才重置它。两者都不是出手瞬间，
        // 计入会把挂挡全部误判成「高伤害技能空放」（鸡头发言因此曾被判 5 次空大）。
        // 同理不含 lastCollisionTime：它只是「最近一次接触结算」的戳，娃哈哈 / 黑蛋等角色每帧都在刷新它
        // （真实接触伤害另有 collisionCooldown 控制），计进出手次数会凭空造出几千次"出手"，
        // 命中率被稀释成 0% → 白送一条「弹道偏左」。
        const CAST_TIME_KEYS = [
            'lastAttackTime', 'lastAttackCastTime', 'lastSkillCastTime',
            'lastSlamTime', 'lastWhistleTime', 'lastPunishTime',
            'lastRingTime', 'lastBigRingTime', 'lastSummonTime', 'lastSporeTime',
            'lastAssaultTime', 'lastFragmentTime', 'lastCrashTime', 'lastSplitTime'
        ];
        function castSnapshot(unit) {
            const snap = [];
            for (const k of CAST_TIME_KEYS) snap.push(unit[k] == null ? null : unit[k]);
            return snap;
        }
        function changedCastKeys(prev, cur) {
            const out = [];
            if (!prev) return out;
            for (let i = 0; i < CAST_TIME_KEYS.length; i++)
                if (prev[i] !== cur[i]) out.push(CAST_TIME_KEYS[i]);
            return out;
        }
        function teamHpNow(team) {
            let sum = 0;
            for (const c of characters) if (c.hp > 0 && c.team === team) sum += c.hp;
            return sum;
        }
        function makeHighlightSampler() {
            return {
                maxHit: 0, maxHitStep: 0, maxHitWho: '', total: 0,
                hitSteps: new Set(), streak: 0, longestStreak: 0,
                baseHp: { red: 0, blue: 0 }, lastRed: 0, lastBlue: 0,
                minRedRatio: 1, minBlueRatio: 1,
                dmgByTeam: { red: 0, blue: 0 },
                byUnit: new Map(), castSig: new Map(), evenSteps: 0,
                unitOf: function (unit) {
                    const name = getUnitRecordName(unit);
                    const team = unit.team || 'red';
                    const key = team + '|' + name;
                    let rec = this.byUnit.get(key);
                    if (!rec) {
                        rec = { name: name, team: team, damage: 0, hits: 0,
                                hitSteps: new Set(), castSteps: new Set(),
                                casts: [], hitDamageByStep: new Map(),
                                keyPeak: new Map(), bigMisses: [] };
                        this.byUnit.set(key, rec);
                    }
                    return rec;
                },
                onHit: function (counted, attacker, target, step) {
                    const d = Math.max(0, Number(counted) || 0);
                    if (d <= 0) return;
                    this.total += d;
                    this.hitSteps.add(step);
                    if (d > this.maxHit) {
                        this.maxHit = d; this.maxHitStep = step;
                        this.maxHitWho = (attacker && attacker.name) || '';
                    }
                    if (attacker && (attacker.team === 'red' || attacker.team === 'blue')) {
                        this.dmgByTeam[attacker.team] += d;
                    }
                    if (attacker) {
                        const rec = this.unitOf(attacker);
                        rec.damage += d;
                        rec.hits += 1;                // 真实命中次数（一步多段命中分开算）
                        rec.hitSteps.add(step);       // 按人统计，供持续输出 / 弹道偏左使用
                        // 按步记录伤害，供事后回填「每一次出手」的命中窗口
                        rec.hitDamageByStep.set(step, (rec.hitDamageByStep.get(step) || 0) + d);
                    }
                },
                onStep: function (step) {
                    if (this.hitSteps.has(step)) {
                        this.streak++;
                        if (this.streak > this.longestStreak) this.longestStreak = this.streak;
                    } else this.streak = 0;
                    const hr = teamHpNow('red'), hb = teamHpNow('blue');
                    this.lastRed = hr; this.lastBlue = hb;
                    if (this.baseHp.red > 0) this.minRedRatio = Math.min(this.minRedRatio, hr / this.baseHp.red);
                    if (this.baseHp.blue > 0) this.minBlueRatio = Math.min(this.minBlueRatio, hb / this.baseHp.blue);
                    const rr = this.baseHp.red > 0 ? hr / this.baseHp.red : 0;
                    const bb = this.baseHp.blue > 0 ? hb / this.baseHp.blue : 0;
                    if (Math.abs(rr - bb) <= HIGHLIGHT_RULES.evenHpGap) this.evenSteps++;
                    for (const c of characters) {
                        if (c.hp <= 0) continue;
                        const cur = castSnapshot(c);
                        const prev = this.castSig.get(c);
                        const keys = changedCastKeys(prev, cur);
                        if (keys.length) {
                            const rec = this.unitOf(c);
                            rec.castSteps.add(step);
                            rec.casts.push({ step: step, keys: keys, damage: 0 });
                        }
                        this.castSig.set(c, cur);
                    }
                },
                // 事后结算每一次出手：把命中窗口内的有效伤害回填，再按「同类出手的历史峰值」
                // 标定哪些计时器属于高伤害攻击 / 技能，进而找出整段窗口零伤害的空放。
                resolveCasts: function () {
                    const R = HIGHLIGHT_RULES;
                    for (const rec of this.byUnit.values()) {
                        for (const cast of rec.casts) {
                            let sum = 0;
                            for (let s = cast.step; s <= cast.step + R.castWindow; s++)
                                sum += rec.hitDamageByStep.get(s) || 0;
                            cast.damage = sum;
                        }
                        rec.keyPeak = new Map();
                        for (const cast of rec.casts)
                            for (const k of cast.keys)
                                rec.keyPeak.set(k, Math.max(rec.keyPeak.get(k) || 0, cast.damage));
                        rec.bigMisses = [];
                        for (const cast of rec.casts) {
                            if (cast.damage > 0) continue;
                            let peak = 0;
                            for (const k of cast.keys) peak = Math.max(peak, rec.keyPeak.get(k) || 0);
                            if (peak >= R.ultDamage) rec.bigMisses.push({ step: cast.step, peak: peak });
                        }
                    }
                },
                finalize: function (m, winner, steps) {
                    this.resolveCasts();
                    const H = [], R = HIGHLIGHT_RULES, self = this;
                    const sec = function (x) { return +(x / 60).toFixed(2); };
                    const push = function (type, label, step, who, value) {
                        H.push({ type: type, label: label, step: step, second: sec(step), who: who || '', value: value == null ? '' : value });
                    };
                    const winName = winner === 'red'
                        ? (ROLE_NAME_MAP[m.a] || m.a || '红方') : (ROLE_NAME_MAP[m.b] || m.b || '蓝方');
                    // 阈值归一：把"绝对值"换算成"相对本局规模"的倍数。
                    // 合计血量 2000（1000 vs 1000）时倍率恰好为 1，等于沿用原来校准好的数；
                    // 高血量对局（续时 / 车轮战）与低血量对局（军团）都不会再出现必中或永不中。
                    const baseSum = self.baseHp.red + self.baseHp.blue;
                    const hpScale = baseSum > 0 ? Math.min(2, Math.max(0.7, baseSum / 2000)) : 1;
                    const bigHitLine = R.bigHit * hpScale;
                    const totalLine = R.totalDamage * hpScale;
                    const fastLine = R.fastSteps * hpScale;   // 规模越大，同样的"速胜"要更多步数
                    const epicLine = R.epicSteps * hpScale;
                    if (self.maxHit >= bigHitLine) push('bigHit', '超高伤害', self.maxHitStep, self.maxHitWho, Math.round(self.maxHit));
                    const wRatio = winner === 'red' ? self.minRedRatio : self.minBlueRatio;
                    if (wRatio <= R.lowHpRatio) push('clutch', '丝血反杀', steps, winName, Math.round(wRatio * 100) + '%');
                    if (steps <= fastLine) push('fast', '速胜', steps, winName, sec(steps) + ' 秒');
                    if (steps >= epicLine) push('epic', '史诗鏖战', steps, '', sec(steps) + ' 秒');
                    if (self.total >= totalLine) push('total', '总伤害爆表', steps, '', Math.round(self.total));
                    const endHp = winner === 'red' ? self.lastRed : self.lastBlue;
                    const base = winner === 'red' ? self.baseHp.red : self.baseHp.blue;
                    // 碾压 = 结束时剩 ≥80%，且对方全程只打出不到自身起始血量 60% 的有效伤害。
                    // 只看结束血量会误判"有人补员"的队伍（军团 / 车轮战血条会被补回起始值）。
                    const takenByWinner = winner === 'red' ? self.dmgByTeam.blue : self.dmgByTeam.red;
                    if (base > 0 && endHp / base >= R.crushHpRatio && takenByWinner <= base * R.crushTakenRatio)
                        push('crush', '碾压', steps, winName, Math.round(endHp / base * 100) + '%');
                    // 空大：高伤害攻击 / 技能出手后，整段命中窗口内零有效伤害。
                    // 先算空大，因为「弹道偏左」要避开同一个角色 —— 一个人不能既"精准持续输出"又"全程打空"。
                    let miss = null;
                    for (const rec of self.byUnit.values()) {
                        if (!rec.bigMisses.length) continue;
                        let peak = 0;
                        for (const bm of rec.bigMisses) if (bm.peak > peak) peak = bm.peak;
                        if (!miss || rec.bigMisses.length > miss.count)
                            miss = { name: rec.name, count: rec.bigMisses.length, peak: peak,
                                     lastStep: rec.bigMisses[rec.bigMisses.length - 1].step };
                    }
                    const whiffs = (miss && miss.count >= R.whiffCount) ? miss : null;
                    // 弹道偏左（原「空大」）：出手足够多、但真正打出有效伤害的步数占比过低
                    let drift = null;
                    for (const rec of self.byUnit.values()) {
                        if (whiffs && rec.name === whiffs.name) continue;   // 已经判空大，不再重复说"没打中"
                        const casts = rec.castSteps.size;
                        if (casts < R.minCasts) continue;
                        const rate = Math.min(1, rec.hitSteps.size / casts);
                        if (!drift || rate < drift.rate)
                            drift = { name: rec.name, rate: rate, casts: casts, hits: rec.hitSteps.size };
                    }
                    const drifts = (drift && drift.rate <= R.lowHitRate) ? drift : null;
                    // 持续输出：**只发一条**，取命中最多的那个角色；而且跳过已判"打空 / 偏左"的角色，
                    // 否则同一张卡会同时出现「持续输出」和「弹道偏左」，自相矛盾
                    let sustain = null;
                    for (const rec of self.byUnit.values()) {
                        if (rec.hitSteps.size < R.sustainHits) continue;
                        if (whiffs && rec.name === whiffs.name) continue;
                        if (drifts && rec.name === drifts.name) continue;
                        if (!sustain || rec.hitSteps.size > sustain.steps)
                            sustain = { name: rec.name, steps: rec.hitSteps.size, hits: rec.hits };
                    }
                    if (sustain)
                        push('sustain', '持续输出', steps, sustain.name, sustain.hits + ' 次命中');
                    if (whiffs)
                        push('whiff', '空大', whiffs.lastStep, whiffs.name,
                            whiffs.count + ' 次打空 · 峰值 ' + Math.round(whiffs.peak));
                    if (drifts)
                        push('drift', '弹道偏左', steps, drifts.name,
                            Math.round(drifts.rate * 100) + '% 命中率 · 出手 ' + drifts.casts + ' 次');
                    // 势均力敌：全程血量接近 + 双方输出接近 + 非速胜
                    const hi = Math.max(self.dmgByTeam.red, self.dmgByTeam.blue);
                    const lo = Math.min(self.dmgByTeam.red, self.dmgByTeam.blue);
                    const dmgRatio = hi > 0 ? lo / hi : 0;
                    const evenRatio = steps > 0 ? self.evenSteps / steps : 0;
                    if (steps >= R.evenMinSteps && dmgRatio >= R.evenDamageRatio && evenRatio >= R.evenStepRatio)
                        push('even', '势均力敌', steps, '',
                            Math.round(dmgRatio * 100) + '% 输出接近 · ' + Math.round(evenRatio * 100) + '% 胶着');
                    // 零封：胜方必须真打出过伤害、败方一点有效伤害都没有。
                    // 只判败方是不够的——极端兜底（重赛超限按伤害晋级）时会出现双方零伤害却「零封」的情况。
                    const loser = winner === 'red' ? 'blue' : 'red';
                    const winnerDmg = winner === 'red' ? self.dmgByTeam.red : self.dmgByTeam.blue;
                    if (winnerDmg > 0 && self.dmgByTeam[loser] === 0)
                        push('shutout', '零封', steps, winName, '对方 0 伤害');
                    // 按精彩度排序后截断：一张对阵卡挂满 12 条只会糊成一排徽章，看不出重点
                    H.sort(function (x, y) {
                        const rx = HIGHLIGHT_RANK[x.type] != null ? HIGHLIGHT_RANK[x.type] : 99;
                        const ry = HIGHLIGHT_RANK[y.type] != null ? HIGHLIGHT_RANK[y.type] : 99;
                        return rx - ry;
                    });
                    return H.slice(0, R.maxHighlights);
                }
            };
        }
        // 自动测试：后台静默模拟，分片执行避免阻塞界面；结果只产出一份模拟排名
        let autoTestState = null;
        const AUTO_TEST_GAMES_PER_MATCH = 3;
        const AUTO_TEST_BATCH = 12;
        
        const DAMAGE_COMBINE_THRESHOLD = 450;   // 受伤跳字合并窗口：300ms → 450ms（1.5 倍）
        const BASE_SPEED = 0.8;
        const damageTracker = new Map();
        // 本局伤害排行：key = `${team}|${name}` -> { name, team, damage }
        let matchDamage = new Map();
        // 结算面板当前选中的榜单类型：damage / hp / control / heal / kills
        let currentMatchBoard = 'damage';
        // 回放 / 分享链接开局不写入「最近对局」
        let suppressRecentRecord = false;

        // 魔怔鸡变身期间 name 会变成模仿对象，统计与文案统一回落到真实角色名
        function getUnitRecordName(unit) {
            if (!unit) return '未知';
            if (unit.originalName) return unit.originalName;
            if (unit.mofangOwner) return getUnitRecordName(unit.mofangOwner);
            return unit.name || '未知';
        }

        // 榜单身份标记：召唤物（Liberty 召唤友方 / 尼格直属军团 / 班草小动物）显示为「（召唤）名字」，
        // 双生组合成员显示为「（双生）名字」，开局选中的普通角色不加前缀。按身份而非入场时间区分。
        function getUnitIdentity(unit) {
            if (!unit) return '';
            if (unit.isLegacySummon || unit.isNigeLegion || unit.isPet || unit.isRoachMinion || unit.isZhuipeiDecoy) return 'summon';
            if (isTwinComboUnit(unit)) return 'twin';
            return '';
        }

        function decorateBoardName(record) {
            if (!record || record.isGroupTotal) return record ? record.name : '';
            if (record.identity === 'summon') return '（召唤）' + record.name;
            if (record.identity === 'twin' && !record.name.startsWith('双生')) return '（双生）' + record.name;
            return record.name;
        }

        // 组合总伤害分组名：双生按双人合计，传承 Liberty 按本体 + 召唤友方 + 继承代理合计
        const DAMAGE_GROUP_NAMES = {
            SHUANGSHENG: '双生·猫日',
            SHUANGSHINIAN: '双生·十年',
            SHUANGSHIZIHAN: '双生·子涵',
            LIBERTY_LEGACY: '传承·Liberty',
            NIGE: '尼格'
        };

        // 返回该攻击者应计入的组合分组；独立角色返回 null，不影响原有个人排行
        function getDamageGroup(attacker) {
            if (!attacker) return null;
            if (attacker.damageGroup && DAMAGE_GROUP_NAMES[attacker.damageGroup]) {
                return { key: attacker.damageGroup, name: DAMAGE_GROUP_NAMES[attacker.damageGroup] };
            }
            const recName = getUnitRecordName(attacker);
            // 召唤友方（名字各异）统一归到传承 Liberty
            if (attacker.isLegacySummon && attacker.summonedBy) {
                return { key: 'LIBERTY_LEGACY', name: DAMAGE_GROUP_NAMES.LIBERTY_LEGACY };
            }
            // 本体与继承代理的名字都会回落到「传承·Liberty」
            if (recName === '传承·Liberty' || attacker.originalName === '传承·Liberty') {
                return { key: 'LIBERTY_LEGACY', name: DAMAGE_GROUP_NAMES.LIBERTY_LEGACY };
            }
            // 尼格本体 + 它隐身召唤的直属军团合计为「尼格（总）」。
            // 直属军团带 isNigeLegion + ownerNige；独立出场的「尼格军团」没有这两个标记，不计入。
            if (attacker.isNigeLegion && attacker.ownerNige) {
                const owner = attacker.ownerNige;
                // 传承 Liberty 继承尼格后召唤的军团：宿主归 Liberty，军团也跟随宿主，避免重复计入尼格（总）
                const ownerName = getUnitRecordName(owner);
                if (ownerName === '传承·Liberty' || owner.originalName === '传承·Liberty') {
                    return { key: 'LIBERTY_LEGACY', name: DAMAGE_GROUP_NAMES.LIBERTY_LEGACY };
                }
                return { key: 'NIGE', name: DAMAGE_GROUP_NAMES.NIGE };
            }
            if (attacker instanceof NiGe) {
                return { key: 'NIGE', name: DAMAGE_GROUP_NAMES.NIGE };
            }
            return null;
        }

        function recordMatchDamage(attacker, amount) {
            if (!attacker || !(amount > 0)) return;
            const name = getUnitRecordName(attacker);
            const team = attacker.team || 'red';
            const identity = getUnitIdentity(attacker);
            const key = `${team}|${name}`;
            const record = matchDamage.get(key);
            if (record) {
                record.damage += amount;
                if (!record.identity && identity) record.identity = identity;
            } else {
                matchDamage.set(key, { name, team, damage: amount, identity });
            }
            // 组合总伤害：在个人行之外额外累加一行「XX（总）」
            const group = getDamageGroup(attacker);
            if (group) {
                const gKey = `${team}|@group|${group.key}`;
                const gRecord = matchDamage.get(gKey);
                if (gRecord) {
                    gRecord.damage += amount;
                } else {
                    matchDamage.set(gKey, { name: `${group.name}（总）`, team, damage: amount, isGroupTotal: true });
                }
            }
        }

        // 本局其他战斗统计：key = `${team}|${name}` -> { name, team, taken, control, heal, kills }
        // taken 承伤 / control 控制时长(游戏秒) / heal 治疗量 / kills 击杀数，均按真实角色名归属。
        let matchStats = new Map();
        function getMatchStat(unit) {
            if (!unit || !unit.name) return null;
            const name = getUnitRecordName(unit);
            const team = unit.team || 'red';
            const identity = getUnitIdentity(unit);
            const key = `${team}|${name}`;
            let rec = matchStats.get(key);
            if (!rec) {
                rec = { name, team, identity, taken: 0, control: 0, heal: 0, kills: 0 };
                matchStats.set(key, rec);
            } else if (!rec.identity && identity) {
                rec.identity = identity;
            }
            return rec;
        }
        // 承伤：只真实角色的正面伤害计入，自伤（attacker === target）不计
        function recordTaken(target, attacker, amount) {
            if (!(amount > 0) || target === attacker) return;
            const rec = getMatchStat(target);
            if (rec) rec.taken += amount;
        }
        // 治疗：记在被治疗者名下（含自疗），治疗量取回血正数
        function recordHeal(target, amount) {
            if (!(amount > 0)) return;
            const rec = getMatchStat(target);
            if (rec) rec.heal += amount;
        }
        // 击杀：目标死亡瞬间记给致命一击的攻击者；一次性标记避免重复计数
        function recordKill(target, attacker) {
            if (!attacker || target === attacker || target._deathCredited) return;
            target._deathCredited = true;
            const rec = getMatchStat(attacker);
            if (rec) rec.kills += 1;
        }
        // 控制时长：施控者把目标压入眩晕/减速状态时累计，seconds 为游戏秒（与 stunTimer/slowTimer 同口径）
        function recordControl(source, target, gameSeconds) {
            if (!source || source === target || !(gameSeconds > 0)) return;
            const rec = getMatchStat(source);
            if (rec) rec.control += gameSeconds;
        }
        
        let immersiveMode = false;
        let cameraX = 0;
        let cameraY = 0;
        
        const leftPanel = document.querySelector('.left-panel');
        const rightPanel = document.querySelector('.right-panel');
        const gameControls = document.querySelector('.game-controls');
        
        function setImmersiveMode(enabled) {
            immersiveMode = enabled;
            leftPanel.style.display = enabled ? 'none' : '';
            rightPanel.style.display = enabled ? 'none' : '';
            gameControls.style.display = enabled ? 'none' : '';
        }
        
        document.addEventListener('keydown', function(e) {
            if (e.code === 'Escape') {
                const overlays = ['codexOverlay', 'modeOverlay', 'settingsOverlay', 'creditsOverlay'];
                for (const id of overlays) {
                    const el = document.getElementById(id);
                    if (el && !el.hidden) {
                        if (id === 'codexOverlay') closeCodexOverlay();
                        else if (id === 'modeOverlay') closeModePanel();
                        else if (id === 'settingsOverlay') closeSettingsPanel();
                        else closeCreditsPanel();
                        return;
                    }
                }
            }
            if (e.code === 'Space' && !gameOver && characters.length > 0) {
                e.preventDefault();
                setImmersiveMode(!immersiveMode);
            }
        });
        
        document.getElementById('speedSlider').addEventListener('input', function(e) {
            playbackSpeed = parseFloat(e.target.value);
            document.getElementById('speedValue').textContent = playbackSpeed.toFixed(1) + 'x';
        });
        
        function getVisibleTeams() {
            if (currentMode === 'tournament') return [];
            if (currentMode === 'brawl') return ['brawl'];
            if (currentMode === 'straight') return ['red'];
            if (currentMode === 'rogue') return ['red'];
            if (currentMode === 'online') return onlineSeatTeams.slice();
            return currentMode === 'ffa' ? ['red', 'blue', 'green', 'yellow'] : ['red', 'blue'];
        }
        
        function getTeamSlotCount(team) {
            switch (currentMode) {
                case 'tournament':
                    return 0;
                case 'brawl':
                    return team === 'brawl' ? brawlPlayerCount : 0;
                case 'straight':
                    return team === 'red' ? straightPlayerCount : 0;
                case 'rogue':
                    return team === 'red' ? 1 : 0;
                case '2v2':
                    return team === 'red' || team === 'blue' ? 2 : 0;
                case 'ffa':
                    return getVisibleTeams().includes(team) ? ffaTeamSize : 0;
                case 'nigeTeam':
                    return team === 'red' ? nigeTeamSize : 0;
                case 'online':
                    if (!onlineSeatTeams.includes(team)) return 0;
                    if (onlineRoomMode === 'coop') return 2;
                    if (onlineRoomMode === 'relay3') return 3;
                    return 1;
                case 'asym':
                    if (team === 'red') return asymTeamSize.red;
                    if (team === 'blue') return asymTeamSize.blue;
                    return 0;
                default:
                    return team === 'red' || team === 'blue' ? 1 : 0;
            }
        }
        
        function buildRosterHint(teams) {
            for (const team of teams) {
                const count = getTeamSlotCount(team);
                for (let i = 0; i < count; i++) {
                    if (!selectionState[team][i]) return '请为所有槽位选择角色';
                }
            }
            
            if (currentMode === 'asym') {
                const redCount = asymTeamSize.red;
                const blueCount = asymTeamSize.blue;
                const summary = `红方 ${redCount} 人 vs 蓝方 ${blueCount} 人`;
                if (redCount === blueCount) return summary;
                if (!asymBalanceEnabled) return `${summary}（未开启非对称配平）`;
                return `${summary}（少人方按人数比例配平：1vN 血量^0.85 / 攻击^0.9，多人少打多 血量^0.8 / 攻击^0.85；攻击上限 ×4.0；双生组合按 1 人计）`;
            }
            
            if (currentMode === 'ffa') {
                return `每方 ${ffaTeamSize} 人 · 共 ${ffaTeamSize * 4} 人`;
            }
            
            if (currentMode === 'nigeTeam') {
                return `玩家 ${nigeTeamSize} 人 vs 无限尼格军团`;
            }
            
            if (currentMode === 'brawl') {
                return `${brawlPlayerCount} 人各自为战 · 每人独立一队`;
            }
            
            if (currentMode === 'straight') {
                return `玩家 ${straightPlayerCount} 人挑战顺子五人组`;
            }

            if (currentMode === 'rogue') {
                return '选择 1 名出战角色 · WASD / 方向键移动 · 普攻与技能自动 · 清波三选一';
            }
            
            return '';
        }
        
        // ===== 选人预览 / 顶栏弹层 =====
        function previewRole(roleKey) {
            if (!roleKey || rolePreviewKey === roleKey) return;
            rolePreviewKey = roleKey;
            if (typeof renderRightPanel === 'function') renderRightPanel();
        }

        function clearRolePreview() {
            if (!rolePreviewKey) return;
            rolePreviewKey = null;
            if (typeof renderRightPanel === 'function') renderRightPanel();
        }

        function openModePanel() {
            const overlay = document.getElementById('modeOverlay');
            if (overlay) overlay.hidden = false;
        }

        function closeModePanel() {
            const overlay = document.getElementById('modeOverlay');
            if (overlay) overlay.hidden = true;
        }

        function chooseMode(mode) {
            setMode(mode);
            closeModePanel();
        }

        function setMultiFormation(relay) {
            multiRelayEnabled = !!relay;
            const simulChip = document.getElementById('relayChipSimul');
            const relayChip = document.getElementById('relayChipRelay');
            if (simulChip) simulChip.classList.toggle('active', !multiRelayEnabled);
            if (relayChip) relayChip.classList.toggle('active', multiRelayEnabled);
        }

        function setBattleMap(mapId) {
            activeMapId = mapId === 'abyss' ? 'abyss' : (mapId === 'classroom' ? 'classroom' : 'classic');
            const chipIds = { classic: 'mapChipClassic', abyss: 'mapChipAbyss', classroom: 'mapChipClassroom' };
            Object.keys(chipIds).forEach(function (id) {
                const c = document.getElementById(chipIds[id]);
                if (c) c.classList.toggle('active', activeMapId === id);
            });
            const tip = document.getElementById('mapTip');
            if (tip) {
                tip.textContent = activeMapId === 'abyss'
                    ? '深海遗迹：四角热泉持续扣血，中央洋流加速；对局中切换将在下一局生效。'
                    : (activeMapId === 'classroom'
                        ? '教室：讲台前「点名/罚站区」会减速并短定身，中央定时刷新增益道具；仅单机模式可用。'
                        : '当前使用深渊默认地图，无区域机制。');
            }
            // 未开战时立即预览；对局进行中只记录选择，下一局重置时再生效
            if (!(characters.length > 0 && !gameOver) && typeof initMapZones === 'function') {
                initMapZones();
            }
        }

        function openSettingsPanel() {
            const speed = document.getElementById('speedSlider');
            const settingsSpeed = document.getElementById('settingsSpeed');
            if (speed && settingsSpeed) {
                settingsSpeed.value = speed.value;
                const label = document.getElementById('settingsSpeedValue');
                if (label) label.textContent = parseFloat(speed.value).toFixed(1) + 'x';
            }
            const seed = document.getElementById('seedInput');
            const settingsSeed = document.getElementById('settingsSeed');
            if (seed && settingsSeed) settingsSeed.value = seed.value;
            const overlay = document.getElementById('settingsOverlay');
            if (overlay) overlay.hidden = false;
        }

        function closeSettingsPanel() {
            const overlay = document.getElementById('settingsOverlay');
            if (overlay) overlay.hidden = true;
        }

        function syncSettingsSpeed(value) {
            const speed = document.getElementById('speedSlider');
            if (!speed) return;
            speed.value = value;
            playbackSpeed = parseFloat(value);
            const speedValue = document.getElementById('speedValue');
            if (speedValue) speedValue.textContent = playbackSpeed.toFixed(1) + 'x';
            const label = document.getElementById('settingsSpeedValue');
            if (label) label.textContent = playbackSpeed.toFixed(1) + 'x';
        }

        function syncSettingsSeed(value) {
            const seed = document.getElementById('seedInput');
            if (seed) seed.value = value;
        }

        function openCreditsPanel() {
            const overlay = document.getElementById('creditsOverlay');
            if (overlay) overlay.hidden = false;
        }

        function closeCreditsPanel() {
            const overlay = document.getElementById('creditsOverlay');
            if (overlay) overlay.hidden = true;
        }

        function openCodexOverlay() {
            const overlay = document.getElementById('codexOverlay');
            const frame = document.getElementById('codexFrame');
            if (frame && !frame.getAttribute('src')) frame.src = '图鉴.html';
            if (overlay) overlay.hidden = false;
        }

        function closeCodexOverlay() {
            const overlay = document.getElementById('codexOverlay');
            if (overlay) overlay.hidden = true;
        }
        
        function renderTournamentConfig() {
            const countEl = document.getElementById('tournamentPlayerCount');
            const raw = (countEl && String(countEl.value).trim() !== '')
                ? countEl.value : DEFAULT_TOURNAMENT_SIZE;
            const n = clampInt(raw, 2, MAX_TOURNAMENT_SIZE, DEFAULT_TOURNAMENT_SIZE);
            tournamentConfig.count = n;
            const box = document.getElementById('tournamentPlayerList');
            if (box) box.innerHTML = AVAILABLE_POOL.map(function (k) {
                return '<label class="tp-item"><input type="checkbox" ' +
                    (tournamentConfig.picked.indexOf(k) >= 0 ? 'checked' : '') +
                    ' onchange="toggleTournamentPick(\'' + k + '\')"> ' + (ROLE_NAME_MAP[k] || k) + '</label>';
            }).join('');
            const got = tournamentConfig.picked.filter(function (k) { return AVAILABLE_POOL.indexOf(k) >= 0; }).length;
            const tail = got > n ? ('已勾选超出人数，仅取前 ' + n + ' 位')
                : (got < n ? ('不足 ' + (n - got) + ' 人按角色表顺序自动补足') : '名单已齐');
            const hint = document.getElementById('tournamentPickHint');
            if (hint) hint.textContent = '已勾选 ' + got + ' / 需 ' + n + ' 人 · ' + tail + '（选手不随机，仅对手抽签随机）';
            const h3 = document.querySelector('.roster-panel h3');
            if (h3) h3.textContent = '赛事配置';
        }
        function toggleTournamentPick(k) {
            const i = tournamentConfig.picked.indexOf(k);
            if (i >= 0) tournamentConfig.picked.splice(i, 1); else tournamentConfig.picked.push(k);
            renderTournamentConfig();
        }
        function resolveTournamentPlayers() {
            const countEl = document.getElementById('tournamentPlayerCount');
            const raw = (countEl && String(countEl.value).trim() !== '')
                ? countEl.value : DEFAULT_TOURNAMENT_SIZE;
            const n = clampInt(raw, 2, MAX_TOURNAMENT_SIZE, DEFAULT_TOURNAMENT_SIZE);  // 直接读输入框，避免 change 未触发时用旧值
            tournamentConfig.count = n;
            const out = [];
            for (const k of tournamentConfig.picked) {
                if (AVAILABLE_POOL.indexOf(k) >= 0 && out.indexOf(k) < 0 && out.length < n) out.push(k);
            }
            for (const k of AVAILABLE_POOL) {
                if (out.length < n && out.indexOf(k) < 0) out.push(k);   // 不足按角色表顺序补足
            }
            return out;
        }
        function startCurrentMode() {
            if (currentMode === 'tournament') { startTournament(); return; }
            if (currentMode === 'online') {
                if (typeof openRoomLobby === 'function') openRoomLobby();
                return;
            }
            suppressRecentRecord = false;   // 主动开局计入最近对局
            startGame();
        }
        function renderRoster() {
            const isTour = currentMode === 'tournament';
            const isOnline = currentMode === 'online';
            const hideRoster = isTour || isOnline;
            const hideIds = ['slotArea', 'rosterHint', 'roleFilter', 'roleSearch', 'roleGrid'];
            hideIds.forEach(function (id) {
                const el = document.getElementById(id);
                if (el) el.style.display = hideRoster ? 'none' : '';
            });
            // 联机模式隐藏随机配队；其他模式恢复显示（含从联机切回）
            const randomRow = document.getElementById('randomTeamRow');
            if (randomRow) randomRow.style.display = (isOnline || currentMode === 'rogue') ? 'none' : '';
            const h3 = document.querySelector('.roster-panel h3');
            if (h3 && !hideRoster) h3.textContent = currentMode === 'rogue' ? '选择出战角色' : '角色选择';
            if (h3 && isOnline) h3.textContent = '联机对战';
            if (isTour) {
                renderTournamentConfig();
                if (typeof renderRightPanel === 'function') renderRightPanel();
                return;
            }
            if (isOnline) {
                if (typeof renderOnlineModePanel === 'function') renderOnlineModePanel();
                if (typeof renderRightPanel === 'function') renderRightPanel();
                return;
            }
            const usedTeams = getVisibleTeams().filter(team => getTeamSlotCount(team) > 0);
            if (!usedTeams.includes(activeSlot.team) || activeSlot.index >= getTeamSlotCount(activeSlot.team)) {
                activeSlot = { team: usedTeams[0] || 'red', index: 0 };
            }
            
            const slotArea = document.getElementById('slotArea');
            slotArea.innerHTML = usedTeams.map(team => {
                const count = getTeamSlotCount(team);
                const config = TEAM_CONFIG[team];
                let buttons = '';
                for (let i = 0; i < count; i++) {
                    const roleKey = selectionState[team][i];
                    const isActive = activeSlot.team === team && activeSlot.index === i;
                    const label = roleKey ? ROLE_NAME_MAP[roleKey] : '未选择';
                    const slotStyle = isActive
                        ? `border-color:${config.color};box-shadow:0 0 0 2px ${hexToRgba(config.color, 0.35)};background:${hexToRgba(config.color, 0.08)};font-weight:bold;`
                        : `border-color:${hexToRgba(config.color, 0.45)}`;
                    buttons += `<button class="slot-btn${isActive ? ' active' : ''}${roleKey ? '' : ' empty'}" style="${slotStyle}" onclick="selectSlot('${team}', ${i})">${i + 1}. ${label}</button>`;
                }
                return `<div class="team-slots"><span class="team-slots-label" style="color:${config.color}">${config.name}</span>${buttons}</div>`;
            }).join('');
            
            const team = activeSlot.team;
            const slotCount = getTeamSlotCount(team);
            const activeRole = selectionState[team][activeSlot.index];
            const assignedRoles = new Set();
            for (let i = 0; i < slotCount; i++) {
                if (selectionState[team][i]) assignedRoles.add(selectionState[team][i]);
            }
            
            const teamColor = TEAM_CONFIG[team].color;
            const roleFilter = document.getElementById('roleFilter');
            roleFilter.innerHTML = ROLE_CATEGORIES.map(cat => {
                const cls = `role-filter-chip${activeRoleCategory === cat ? ' active' : ''}`;
                return `<button type="button" class="${cls}" onclick="setRoleCategory('${cat}')">${cat}</button>`;
            }).join('');
            const rosterBase = devModeEnabled
                ? ROLE_LIST.concat(DEV_ROLE_LIST.filter(role => !ROLE_LIST.some(r => r.key === role.key)))
                : NORMAL_ROLE_LIST;
            // 肉鸽模式即使开启开发者模式也过滤掉禁用角色
            const rosterSource = currentMode === 'rogue'
                ? rosterBase.filter(role => !ROGUE_BANNED_ROLE_KEYS.has(role.key))
                : rosterBase;
            const searchKey = roleSearchQuery.trim().toUpperCase();
            const visibleRoles = rosterSource.filter(role => {
                if (activeRoleCategory !== '全部' && !(role.categories && role.categories.includes(activeRoleCategory))) return false;
                if (!searchKey) return true;
                return role.name.toUpperCase().includes(searchKey) || role.key.toUpperCase().includes(searchKey);
            });
            const roleGrid = document.getElementById('roleGrid');
            roleGrid.innerHTML = visibleRoles.map(role => {
                const isActiveRole = activeRole === role.key;
                const isAssigned = assignedRoles.has(role.key);
                const isLocked = currentMode === 'rogue'
                    && typeof rogueIsRoleUnlocked === 'function' && !rogueIsRoleUnlocked(role.key);
                const cls = `role-card${isActiveRole ? ' active-role' : ''}${isAssigned && !isActiveRole ? ' assigned' : ''}${isLocked ? ' locked' : ''}`;
                let cardStyle;
                if (isActiveRole) {
                    cardStyle = `background:${teamColor};border-color:${teamColor};color:#fff;`;
                } else if (isAssigned) {
                    cardStyle = `background:${hexToRgba(teamColor, 0.12)};border-color:${hexToRgba(teamColor, 0.55)};`;
                } else if (isLocked) {
                    cardStyle = 'border-color:rgba(120,150,210,0.28);';
                } else {
                    cardStyle = `border-color:${hexToRgba(teamColor, 0.3)};`;
                }
                const cardCats = (role.categories || []).slice(0, 2);
                const avatarText = role.name.replace(/[·\s]/g, '').slice(0, 1) || role.key.slice(0, 1);
                const clickHandler = isLocked ? `rogueUnlockRole('${role.key}')` : `assignRole('${role.key}')`;
                const lockTag = isLocked
                    ? '<span class="role-card-lock">未解锁 · 100 学分</span>'
                    : '';
                return `<div class="${cls}" style="${cardStyle}" title="${role.name}" onclick="${clickHandler}"
                    onmouseenter="previewRole('${role.key}')" onmouseleave="clearRolePreview()"
                    onfocus="previewRole('${role.key}')" onblur="clearRolePreview()">
                    <span class="role-card-avatar">${avatarText}</span>
                    <span class="role-card-body">
                        <span class="role-card-name">${role.name}</span>
                        <span class="role-card-tags">${cardCats.map(cat => `<i>${cat}</i>`).join('')}</span>
                        ${lockTag}
                    </span>
                </div>`;
            }).join('');
            
            document.getElementById('rosterHint').textContent = buildRosterHint(usedTeams);
            if (typeof renderRightPanel === 'function') renderRightPanel();
        }
        
        function selectSlot(team, index) {
            activeSlot = { team, index };
            roleCardPinned = true;
            renderRoster();
        }
        
        function setRoleCategory(category) {
            activeRoleCategory = category;
            renderRoster();
        }

        function setRoleSearch(value) {
            roleSearchQuery = String(value || '');
            renderRoster();
        }

        // 选中角色后自动跳到下一个空位，减少来回点槽位
        function findNextEmptySlot(team, index) {
            const teams = getVisibleTeams().filter(t => getTeamSlotCount(t) > 0);
            const startTeam = teams.indexOf(team);
            if (startTeam === -1) return null;
            const count = getTeamSlotCount(team);
            for (let i = index + 1; i < count; i++) {
                if (!selectionState[team][i]) return { team, index: i };
            }
            for (let i = 0; i < count; i++) {
                if (!selectionState[team][i]) return { team, index: i };
            }
            for (let k = 1; k < teams.length; k++) {
                const nextTeam = teams[(startTeam + k) % teams.length];
                const nextCount = getTeamSlotCount(nextTeam);
                for (let i = 0; i < nextCount; i++) {
                    if (!selectionState[nextTeam][i]) return { team: nextTeam, index: i };
                }
            }
            return null;
        }
        
        function assignRole(roleKey) {
            // 肉鸽模式：未解锁角色不能直接出战，点击转为解锁
            if (currentMode === 'rogue' && typeof rogueIsRoleUnlocked === 'function'
                && !rogueIsRoleUnlocked(roleKey)) {
                if (typeof rogueUnlockRole === 'function') rogueUnlockRole(roleKey);
                return;
            }
            const team = activeSlot.team;
            const slotCount = getTeamSlotCount(team);
            const slotIndex = activeSlot.index;
            const slots = selectionState[team];
            
            if (slots[slotIndex] === roleKey) {
                // 再次点击当前已选角色 = 取消该槽位，方便重新选
                slots[slotIndex] = null;
                roleCardPinned = true;
                renderRoster();
                return;
            }
            
            // 同队不可重复：若该角色已在同队其他槽位，则两个槽位互换
            // 大乱斗每人独立成队；自定义模式勾选「允许同队重复」时也不做互换
            const allowDup = team === 'brawl' || (currentMode === 'asym' && asymAllowDup);
            const otherIndex = allowDup
                ? -1
                : slots.findIndex((key, index) => index < slotCount && index !== slotIndex && key === roleKey);
            if (otherIndex !== -1) {
                slots[otherIndex] = slots[slotIndex] || null;
            }
            slots[slotIndex] = roleKey;
            const nextEmpty = findNextEmptySlot(team, slotIndex);
            if (nextEmpty) activeSlot = nextEmpty;
            roleCardPinned = true;
            renderRoster();
        }
        
        // 随机配队：按当前模式所有可见队伍与槽位数，为每队独立随机分配角色。
        // 同队内不重复（大乱斗 / 自定义允许重复时除外），跨队不走去重，允许同一角色分属两队。
        // 使用 Math.random 而非战斗种子 rng，纯 UI 便利操作，不影响对局可复现性。
        function randomizeTeams() {
            const teams = getVisibleTeams().filter(team => getTeamSlotCount(team) > 0);
            const pool = (devModeEnabled ? ROLE_LIST : NORMAL_ROLE_LIST).map(role => role.key);
            for (const team of teams) {
                const count = getTeamSlotCount(team);
                const allowDup = team === 'brawl' || (currentMode === 'asym' && asymAllowDup);
                const slots = selectionState[team] || (selectionState[team] = []);
                if (allowDup) {
                    for (let i = 0; i < count; i++) {
                        slots[i] = pool[Math.floor(Math.random() * pool.length)];
                    }
                } else {
                    const bag = pool.slice();
                    for (let i = bag.length - 1; i > 0; i--) {
                        const j = Math.floor(Math.random() * (i + 1));
                        const tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
                    }
                    for (let i = 0; i < count; i++) slots[i] = bag[i % bag.length];
                }
                // 清空超出当前槽位的残留选择，避免模式切换后串位
                for (let i = count; i < slots.length; i++) slots[i] = null;
            }
            renderRoster();
        }
        
        // 切换模式时清空当前对局，回到待开局状态
        function resetMatchState() {
            characters = [];
            projectiles = [];
            floatingTexts = [];
            nigeSpawnQueue = [];
            relayState = null;
            damageTracker.clear();
            matchDamage = new Map();
            matchStats = new Map();
            const matchDamageEl = document.getElementById('gameOverDamage');
            if (matchDamageEl) {
                matchDamageEl.style.display = 'none';
                matchDamageEl.innerHTML = '';
            }
            // 结算总榜回到默认「伤害 · 降序」
            currentMatchBoard = 'damage';
            matchBoardSortAsc = false;
            gameOver = false;
            isPaused = false;
            matchTeams = {};
            matchHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
            matchAttackHandicap = { red: 1, blue: 1, green: 1, yellow: 1 };
            endlessStats = { spawned: 0, killed: 0, elapsedMs: 0 };
            applyMapSize(MAP_BASE_SIZE);
            document.getElementById('gameOverOverlay').style.display = 'none';
            document.getElementById('redHpDisplay').textContent = '0';
            document.getElementById('blueHpDisplay').textContent = '0';
            document.getElementById('greenHpDisplay').textContent = '0';
            document.getElementById('yellowHpDisplay').textContent = '0';
            document.getElementById('endlessSpawned').textContent = '0';
            document.getElementById('endlessKilled').textContent = '0';
            document.getElementById('endlessTime').textContent = '0.0s';
            document.getElementById('endlessInterval').textContent = '1.00s';
            document.getElementById('endlessHpMul').textContent = '×1.0';
            document.getElementById('endlessAtkMul').textContent = '×1.0';
            document.getElementById('brawlStats').innerHTML = '';
            const coopStatsEl = document.getElementById('coopStats');
            if (coopStatsEl) coopStatsEl.style.display = 'none';
            
            const pauseBtn = document.querySelector('button[onclick="togglePause()"]');
            if (pauseBtn) pauseBtn.textContent = '暂停';
            
            setImmersiveMode(false);
            // 肉鸽状态由 rogue.js 管理，切换模式/重置对局时一并清空
            if (typeof rogueReset === 'function') rogueReset();
        }
        
        function setMode(mode) {
            currentMode = mode;
            resetMatchState();
            const isRogue = mode === 'rogue';
            // 进入肉鸽时，若槽位里是禁用或未解锁角色则换成初始角色
            if (isRogue) {
                const redKey = selectionState.red && selectionState.red[0];
                const illegal = !redKey || ROGUE_BANNED_ROLE_KEYS.has(redKey)
                    || (typeof rogueIsRoleUnlocked === 'function' && !rogueIsRoleUnlocked(redKey));
                if (illegal) {
                    selectionState.red[0] = (typeof rogueIsRoleUnlocked === 'function' && rogueIsRoleUnlocked('BAIDAN'))
                        ? 'BAIDAN' : null;
                }
            }
            
            const modeLabel = document.getElementById('modeTriggerName');
            if (modeLabel) modeLabel.textContent = MODE_LABELS[mode] || '模式';
            document.querySelectorAll('.mode-choice').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.mode === mode);
            });
            
            document.getElementById('asymControls').classList.toggle('show', mode === 'asym');
            document.getElementById('ffaControls').classList.toggle('show', mode === 'ffa');
            document.getElementById('nigeControls').classList.toggle('show', mode === 'nigeTeam');
            document.getElementById('brawlControls').classList.toggle('show', mode === 'brawl');
            document.getElementById('straightControls').classList.toggle('show', mode === 'straight');
            document.getElementById('tournamentControls').classList.toggle('show', mode === 'tournament');
            document.getElementById('onlineControls').classList.toggle('show', mode === 'online');
            const l2pControls = document.getElementById('l2pControls');
            if (l2pControls) l2pControls.classList.toggle('show', mode === 'local2p');
            const relayControls = document.getElementById('relayControls');
            if (relayControls) relayControls.classList.toggle('show', mode === '2v2' || mode === 'ffa');
            const roomInline = document.getElementById('roomInline');
            if (roomInline) roomInline.style.display = (mode === 'online' && !onlineReplayActive) ? '' : 'none';
            // 联机对局由双方各自演算，暂停/种子在联机下没有意义，直接隐藏
            const pauseBtn = document.getElementById('pauseBtn');
            if (pauseBtn) pauseBtn.style.display = mode === 'online' ? 'none' : '';
            const seedControl = document.getElementById('seedControl');
            if (seedControl) seedControl.style.display = (mode === 'online' || isRogue) ? 'none' : '';
            const copyUrlBtn = document.getElementById('copyUrlBtn');
            if (copyUrlBtn) copyUrlBtn.style.display = (mode === 'online' || isRogue) ? 'none' : '';
            
            const isFfa = mode === 'ffa';
            const isBrawl = mode === 'brawl';
            document.getElementById('redHpItem').style.display = isBrawl ? 'none' : 'flex';
            document.getElementById('blueHpItem').style.display = (isBrawl || isRogue) ? 'none' : 'flex';
            document.getElementById('greenHpItem').style.display = isFfa ? 'flex' : 'none';
            document.getElementById('yellowHpItem').style.display = isFfa ? 'flex' : 'none';
            document.getElementById('endlessStats').style.display = mode === 'nigeTeam' ? 'flex' : 'none';
            document.getElementById('brawlStats').style.display = isBrawl ? 'flex' : 'none';
            const rogueStatsEl = document.getElementById('rogueStats');
            if (rogueStatsEl) rogueStatsEl.style.display = isRogue ? 'flex' : 'none';
            // 肉鸽模式只显示玩家自身血量，标签改为「你」
            const redHpLabel = document.querySelector('#redHpItem span');
            if (redHpLabel) redHpLabel.textContent = isRogue ? '你' : (mode === 'local2p' ? '玩家1' : '红方');
            document.getElementById('blueTeamLabel').textContent =
                isRogue ? '敌人:' : (mode === 'nigeTeam' ? '军团:'
                    : (mode === 'straight' ? '顺子:' : (mode === 'local2p' ? '玩家2:' : '蓝方:')));
            
            // 调试面板不再随自定义模式自动弹出，统一由右上角按钮控制
            setTestPanelOpen(false);
            const startBtn = document.getElementById('startBattleBtn');
            if (startBtn) {
                startBtn.style.display = (mode === 'tournament' || mode === 'online') ? 'none' : '';
                startBtn.textContent = isRogue ? '开始肉鸽' : '开始对战';
            }
            // 联机 / 肉鸽隐藏自动测试入口，避免误触打断对局
            const autoTestBtn = document.getElementById('autoTestBtn');
            if (autoTestBtn) autoTestBtn.style.display = (mode === 'online' || isRogue) ? 'none' : '';
            // 联机对局没有“再来一局”，统一返回房间结算；联机配方回放仍可继续本地对局
            const freshGameBtn = document.getElementById('freshGameBtn');
            if (freshGameBtn) freshGameBtn.style.display = (mode === 'online' && !onlineReplayActive) ? 'none' : '';
            const roomBtn = document.getElementById('backToRoomBtn');
            if (roomBtn) roomBtn.style.display = 'none';
            roleCardPinned = false;
            renderRoster();

            // 双人同屏：槽位为空时给双方各填一个默认角色，避免“开始”无反应
            if (mode === 'local2p') {
                ['red', 'blue'].forEach(function (team, idx) {
                    if (!selectionState[team]) selectionState[team] = [];
                    if (!selectionState[team][0]) {
                        selectionState[team][0] = AVAILABLE_POOL[idx % AVAILABLE_POOL.length];
                    }
                });
                renderRoster();
            }

            if (mode === 'online') {
                if (!onlineReplayActive && typeof openRoomLobby === 'function') openRoomLobby();
            } else if (typeof disconnectRoom === 'function') {
                disconnectRoom();
            }
        }
        
        function setAsymTeamSize(side, raw) {
            const n = Math.min(8, Math.max(1, parseInt(raw, 10) || 1));
            asymTeamSize[side] = n;
            document.getElementById(side === 'red' ? 'asymRedCount' : 'asymBlueCount').value = n;
            renderRoster();
        }
        
        document.getElementById('asymRedCount').addEventListener('change', function(e) {
            setAsymTeamSize('red', e.target.value);
        });
        
        document.getElementById('asymBlueCount').addEventListener('change', function(e) {
            setAsymTeamSize('blue', e.target.value);
        });
        
        document.getElementById('ffaCount').addEventListener('change', function(e) {
            ffaTeamSize = parseInt(e.target.value, 10);
            renderRoster();
        });
        
        document.getElementById('nigePlayerCount').addEventListener('change', function(e) {
            nigeTeamSize = parseInt(e.target.value, 10);
            renderRoster();
        });
        
        document.getElementById('brawlPlayerCount').addEventListener('change', function(e) {
            brawlPlayerCount = parseInt(e.target.value, 10);
            renderRoster();
        });
        
        document.getElementById('straightPlayerCount').addEventListener('change', function(e) {
            straightPlayerCount = parseInt(e.target.value, 10);
            renderRoster();
        });
        
        document.getElementById('asymBalance').addEventListener('change', function(e) {
            asymBalanceEnabled = e.target.checked;
            renderRoster();
        });
        
        document.getElementById('asymAutoEnd').addEventListener('change', function(e) {
            asymAutoEnd = e.target.checked;
        });
        
        document.getElementById('asymAllowDup').addEventListener('change', function(e) {
            asymAllowDup = e.target.checked;
            renderRoster();
        });

        const asymRelayEl = document.getElementById('asymRelay');
        if (asymRelayEl) asymRelayEl.addEventListener('change', function(e) {
            asymRelayEnabled = e.target.checked;
        });
        
        const devModeBtn = document.getElementById('devModeBtn');
        function syncDevModeButton() {
            if (!devModeBtn) return;
            devModeBtn.classList.toggle('active', devModeEnabled);
            devModeBtn.setAttribute('aria-pressed', devModeEnabled ? 'true' : 'false');
            const label = devModeBtn.querySelector('.dev-fab-label');
            if (label) label.textContent = devModeEnabled ? '开发者模式 · 开' : '开发者模式';
            const testBtn = document.getElementById('testPanelBtn');
            if (testBtn) testBtn.style.display = devModeEnabled ? 'inline-flex' : 'none';
            // 关闭开发者模式时一并收起调试面板，避免面板留在界面上
            if (!devModeEnabled && typeof setTestPanelOpen === 'function') setTestPanelOpen(false);
        }
        if (devModeBtn) devModeBtn.addEventListener('click', function() {
            if (!devModeEnabled) {
                const input = window.prompt('请输入开发者模式密码');
                if (input === null) return;
                if (input.trim() !== DEV_MODE_PASSWORD) {
                    window.alert('密码错误');
                    return;
                }
            }
            devModeEnabled = !devModeEnabled;
            syncDevModeButton();
            renderRoster();
        });
        syncDevModeButton();
        
        function distance(x1, y1, x2, y2) {
            return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
        }
        
        // 粉笔弹连击归属：白蛋按名字，粉笔之神·白蛋按显式标记（变身 / 借用时名字会变）
        function isChalkComboOwner(owner) {
            return !!owner && (owner.name === '白蛋' || owner.chalkCombo === true);
        }
        
        function normalizeVelocity(char) {
            const baseSpeed = char.currentSpeed || char.speed || BASE_SPEED;
            // 统一的移速衰减因子（幂等：每次调用都按当前状态重算，不累加）。
            // 这样时缚衰老 / 常规减速 / 黏稠对所有「每帧调用 normalizeVelocity 的角色」都生效。
            let speed = baseSpeed;
            if (char.viscousStacks > 0) speed *= 0.5;
            if (char.slowTimer > 0) speed *= 0.5;
            // 百分比减速（班草·蜜蜂飞针）：按剩余时间判定，幂等不累加，与固定减速取较强者
            if (char.slowPctUntil && battleNow() < char.slowPctUntil && char.slowPctValue > 0) {
                speed *= (1 - char.slowPctValue);
            }
            if (char.ageSlowTimer > 0) speed *= 0.6;
            // 娃哈哈「抓人去干活」：移速 ×0.4，按当前战斗时间判定，幂等不累乘
            if (char.wahahaWorkUntil && battleNow() < char.wahahaWorkUntil) speed *= 0.4;
            // 深海遗迹中央洋流：区域内移速 ×1.35
            speed *= getMapSpeedMultiplier(char);
            const currentMag = Math.sqrt(char.vx * char.vx + char.vy * char.vy);
            if (currentMag > 0.001) {
                char.vx = (char.vx / currentMag) * speed;
                char.vy = (char.vy / currentMag) * speed;
            }
        }
        
        // 清除目标身上所有与移速相关的状态：加速、减速、黏稠、时间衰老、娃哈哈等，
        // 并把 currentSpeed 还原到基础移速，供自由·马八撞击后重新套用 ×10。
        function clearSpeedEffects(char) {
            if (!char) return;
            if (char.mabaRushTimer > 0 && Number.isFinite(char.mabaOrigSpeed)) {
                char.currentSpeed = char.mabaOrigSpeed;
            }
            if (char.nigeSpeedTimer > 0 && Number.isFinite(char.nigeOrigSpeed)) {
                char.currentSpeed = char.nigeOrigSpeed;
            }
            char.mabaRushTimer = 0;
            char.mabaOrigSpeed = null;
            char.mabaRushOwner = null;
            char.nigeSpeedTimer = 0;
            char.nigeOrigSpeed = null;
            char.slowTimer = 0;
            char.ageSlowTimer = 0;
            char.slowPctUntil = 0;
            char.slowPctValue = 0;
            char.wahahaWorkUntil = 0;
            char.viscousStacks = 0;
            if (typeof char.clearSpeedStacks === 'function') {
                char.clearSpeedStacks();
            } else {
                char.currentSpeed = [char.speed, char.baseSpeed, BASE_SPEED]
                    .find(v => Number.isFinite(v) && v > 0) || BASE_SPEED;
                normalizeVelocity(char);
            }
        }

        // 角色「当前自身移速倍率」：健身、糖度等自身加减益，以及黏稠 / 崩溃减速。
        // 冲锋 / 冲刺技能每帧读取它，因此减速会同步放慢冲锋，不再按固定速度无视状态。
        function getSpeedScale(char) {
            let scale = 1;
            if (char.currentSpeed && char.speed) scale *= char.currentSpeed / char.speed;
            if (typeof char.sugar === 'number') scale *= (1.1 - char.sugar * 0.0025);
            if (char.viscousStacks > 0 || char.slowTimer > 0) scale *= 0.5;
            // 百分比减速（班草·蜜蜂飞针）
            if (char.slowPctUntil && battleNow() < char.slowPctUntil && char.slowPctValue > 0) {
                scale *= (1 - char.slowPctValue);
            }
            // 续时形态「时缚衰老」：移速 ×0.6，随计时器到期自动失效
            if (char.ageSlowTimer > 0) scale *= 0.6;
            if (char.wahahaWorkUntil && battleNow() < char.wahahaWorkUntil) scale *= 0.4;
            scale *= getMapSpeedMultiplier(char);
            return scale;
        }
        // 冲锋 / 冲刺技能的基础速度 = 自身基础移速 × 技能倍率（位移时再乘实时 getSpeedScale）
        function getChargeSpeed(char, multiplier) {
            return (char.speed || BASE_SPEED) * multiplier;
        }

        // ===== 小幅突进（尼格 / 猫奶共用）=====
        // 每 8 游戏秒触发一次，朝最近敌人突进 80 距离（约 0.25 游戏秒完成），
        // 突进期间不造成伤害、只做位移；结束时把移动方向重置为朝最近敌人并归一化。
        const SMALL_DASH_COOLDOWN = 8000;
        const SMALL_DASH_DISTANCE = 80;
        const SMALL_DASH_DURATION = 0.25;
        function initSmallDash(char) {
            char.lastSmallDashTime = battleNow();
            char.smallDashActive = false;
            char.smallDashElapsed = 0;
            char.smallDashVx = 0;
            char.smallDashVy = 0;
        }
        // 每帧尝试启动突进（冷却到且有最近敌人时）
        function tryStartSmallDash(char, allChars) {
            if (char.smallDashActive) return;
            const now = battleNow();
            if (now - char.lastSmallDashTime < SMALL_DASH_COOLDOWN / gameSpeed) return;
            const enemy = findNearestEnemy(char, allChars);
            if (!enemy) return;
            const dx = enemy.x - char.x, dy = enemy.y - char.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 0.001) return;
            char.lastSmallDashTime = now;
            char.smallDashActive = true;
            char.smallDashElapsed = 0;
            // 像素/帧基准：DISTANCE / DURATION / 60，位移时统一乘 gameSpeed*deltaTime*60
            const speedPerFrame = SMALL_DASH_DISTANCE / SMALL_DASH_DURATION / 60;
            char.smallDashVx = dx / dist * speedPerFrame;
            char.smallDashVy = dy / dist * speedPerFrame;
        }
        // 推进突进位移；返回 true 表示本帧移动已被突进接管。结束时会重置朝向最近敌人。
        function advanceSmallDash(char, allChars) {
            if (!char.smallDashActive) return false;
            char.smallDashElapsed += gameSpeed * deltaTime;
            if (char.smallDashElapsed < SMALL_DASH_DURATION) {
                char.x += char.smallDashVx * gameSpeed * deltaTime * 60;
                char.y += char.smallDashVy * gameSpeed * deltaTime * 60;
                const minX = PADDING + char.radius, maxX = WIDTH - PADDING - char.radius;
                const minY = PADDING + char.radius, maxY = HEIGHT - PADDING - char.radius;
                const cx = Math.max(minX, Math.min(maxX, char.x));
                const cy = Math.max(minY, Math.min(maxY, char.y));
                if (cx !== char.x || cy !== char.y) {
                    char.x = cx; char.y = cy;
                    char.smallDashElapsed = SMALL_DASH_DURATION; // 撞墙提前结束
                }
                return true;
            }
            char.smallDashActive = false;
            const enemy = findNearestEnemy(char, allChars);
            const angle = enemy ? Math.atan2(enemy.y - char.y, enemy.x - char.x) : rng() * Math.PI * 2;
            const spd = char.currentSpeed || char.speed || BASE_SPEED;
            char.vx = Math.cos(angle) * spd;
            char.vy = Math.sin(angle) * spd;
            normalizeVelocity(char);
            return false;
        }
        
        function clampToBounds(char) {
            char.x = Math.max(PADDING + char.radius, Math.min(WIDTH - PADDING - char.radius, char.x));
            char.y = Math.max(PADDING + char.radius, Math.min(HEIGHT - PADDING - char.radius, char.y));
        }
        
        function checkSquareCollision(a, b) {
            // 上升中的 20 处于空中，不与任何角色发生碰撞
            if (a.ignoreBodyCollision || b.ignoreBodyCollision) {
                return { collision: false };
            }
            
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const absDx = Math.abs(dx);
            const absDy = Math.abs(dy);
            const combinedRadius = a.radius + b.radius;
            
            if (absDx < combinedRadius && absDy < combinedRadius) {
                // 自由·马八易伤反弹：被撞角色在速度×10 的易伤期撞到敌人时，各角色 update() 内的
                // checkCollision 会在同一帧把双方分离，主循环末尾的反弹结算再按距离检测就恒为 false。
                // 因此在碰撞发生的这一刻记录接触标记供结算读取。仅真实角色间（都有 team）记录，
                // 分裂体等伪对象（如 {x,y,radius}）会被跳过，不影响它们的命中判定。
                if (typeof a.team !== 'undefined' && typeof b.team !== 'undefined' && a.team !== b.team) {
                    if (a.mabaRushTimer > 0 && b.hp > 0) a._mabaCharContact = true;
                    if (b.mabaRushTimer > 0 && a.hp > 0) b._mabaCharContact = true;
                }
                const overlapX = combinedRadius - absDx;
                const overlapY = combinedRadius - absDy;
                
                let nx, ny;
                if (overlapX < overlapY) {
                    nx = dx > 0 ? 1 : -1;
                    ny = 0;
                } else {
                    nx = 0;
                    ny = dy > 0 ? 1 : -1;
                }
                return {
                    collision: true,
                    nx: nx,
                    ny: ny,
                    overlap: Math.min(overlapX, overlapY)
                };
            }
            return { collision: false };
        }
        
        function checkCircleSquareCollision(circleX, circleY, circleRadius, squareX, squareY, squareRadius) {
            const dx = Math.abs(circleX - squareX);
            const dy = Math.abs(circleY - squareY);
            
            if (dx > squareRadius + circleRadius || dy > squareRadius + circleRadius) {
                return false;
            }
            
            if (dx <= squareRadius || dy <= squareRadius) {
                return true;
            }
            
            const cornerDist = (dx - squareRadius) ** 2 + (dy - squareRadius) ** 2;
            return cornerDist <= circleRadius ** 2;
        }
        
        function reflectVelocity(char, nx, ny) {
            const speed = char.currentSpeed || char.speed || BASE_SPEED;
            const dot = char.vx * nx + char.vy * ny;
            
            char.vx -= 2 * dot * nx;
            char.vy -= 2 * dot * ny;
            
            const mag = Math.sqrt(char.vx * char.vx + char.vy * char.vy);
            if (mag > 0.001) {
                char.vx = (char.vx / mag) * speed;
                char.vy = (char.vy / mag) * speed;
            } else {
                char.vx = -nx * speed;
                char.vy = -ny * speed;
            }
        }
        
        // 同队角色之间也应该有物理碰撞（只分离、不造成伤害）
        // 各角色自身的 checkCollision 会跳过同队，因此这里统一结算同队重叠与反弹
        function resolveSameTeamCollisions() {
            for (let i = 0; i < characters.length; i++) {
                const a = characters[i];
                if (a.hp <= 0 || a.ignoreBodyCollision || (a.slamState && a.slamState !== 'idle')) continue;
                
                for (let j = i + 1; j < characters.length; j++) {
                    const b = characters[j];
                    if (b.hp <= 0 || a.team !== b.team) continue;
                    if (b.ignoreBodyCollision || (b.slamState && b.slamState !== 'idle')) continue;
                    // 双生双单位之间的碰撞已由各自角色的 checkCollision 处理，避免重复反弹
                    if ((a.isTwinTenUnit && b.isTwinTenUnit) || (a.isShuangshengUnit && b.isShuangshengUnit)) continue;
                    
                    // 与敌我碰撞、各角色自身碰撞统一按方形（AABB）判定，避免同队用圆形导致
                    // 「看起来还没贴上就反弹」或「斜角贴住却不反弹」的不一致表现
                    const result = checkSquareCollision(a, b);
                    if (!result.collision) continue;
                    const nx = result.nx;
                    const ny = result.ny;
                    const overlap = result.overlap + 0.5;
                    
                    a.x -= nx * overlap * 0.5;
                    a.y -= ny * overlap * 0.5;
                    b.x += nx * overlap * 0.5;
                    b.y += ny * overlap * 0.5;
                    
                    clampToBounds(a);
                    clampToBounds(b);
                    
                    const relativeNormalSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                    if (relativeNormalSpeed < 0) {
                        a.vx += relativeNormalSpeed * nx;
                        a.vy += relativeNormalSpeed * ny;
                        b.vx -= relativeNormalSpeed * nx;
                        b.vy -= relativeNormalSpeed * ny;
                        normalizeVelocity(a);
                        normalizeVelocity(b);
                    }
                }
            }
        }
        
        // 隐身单位判定：隐身＝完全消失，不被子弹 / 攻击命中（连击退、眩晕、叠层等副作用也不触发），
        // 但仍受「之前已挂上的被动状态」影响（氧化 / 黏稠 / 糖渍 DoT、马八易伤反弹、粉笔灰 / 孢子云领域等走独立结算，不受此过滤影响）
        // 续时形态本体淡出离场期间（isRetreating）同样视为完全消失，避免退场中被打中触发回溯等异常。
        function isHiddenTarget(c) {
            return !!(c && (c.isCloaked || c.isRetreating));
        }

        function findNearestEnemy(self, chars) {
            let nearest = null;
            let minDist = Infinity;
            
            for (const c of chars) {
                if (c === self || c.hp <= 0 || c.team === self.team) continue;
                if (c.untargetable) continue;
                
                const dx = c.x - self.x;
                const dy = c.y - self.y;
                const dist = dx * dx + dy * dy;
                
                if (dist < minDist) {
                    minDist = dist;
                    nearest = c;
                }
            }
            
            return nearest;
        }
        
        const TWIN_REGEN_INTERVAL = 2000;
        const TWIN_REGEN_AMOUNT = 8;
        const TWIN_ENRAGE_MULTIPLIER = 1.5;
        
        // 罚跑压制：被罚跑的角色行动速度与造成的伤害均下降
        const PUNISH_ACTION_SPEED_FACTOR = 0.7;
        const PUNISH_DAMAGE_FACTOR = 0.7;
        
        // 双生羁绊：两人存活时间隔回血，同伴阵亡后攻击提升
        function updateTwinBond(unit, twinFlag, allChars) {
            let partnerAlive = false;
            for (const c of allChars) {
                if (c === unit || c.hp <= 0 || c.team !== unit.team || !c[twinFlag]) continue;
                partnerAlive = true;
                break;
            }
            
            if (partnerAlive) {
                const now = battleNow();
                if (!unit.lastTwinRegenTime) unit.lastTwinRegenTime = now;
                if (now - unit.lastTwinRegenTime >= TWIN_REGEN_INTERVAL / gameSpeed) {
                    unit.lastTwinRegenTime = now;
                    const healed = Math.min(TWIN_REGEN_AMOUNT, unit.maxHp - unit.hp);
                    if (healed > 0) {
                        unit.hp += healed;
                        showDamageText(unit, -healed, unit);
                    }
                }
                return;
            }
            
            unit.partnerDead = true;
        }
        
        // 伤害飘字统一红色、治疗统一绿色；颜色不再由调用方传入
        function showDamageText(target, damage, attacker) {
            if (damage === 0) return;
            // 罚跑压制：被罚跑的角色造成的伤害降低（伤害已先结算，这里按比例退还）
            if (damage > 0 && attacker && attacker.punishTimer > 0 && target.hp > 0) {
                const reduced = Math.max(1, Math.round(damage * PUNISH_DAMAGE_FACTOR));
                if (reduced < damage) {
                    target.hp += damage - reduced;
                    damage = reduced;
                }
            }
            
            // 非对称攻击增益：少人方造成的伤害提升（伤害已先结算，这里补扣差额）
            if (damage > 0 && attacker && attacker !== target && attacker.attackMultiplier > 1 && target.hp > 0) {
                const boosted = Math.round(damage * attacker.attackMultiplier);
                if (boosted > damage) {
                    target.hp = Math.max(0, target.hp - (boosted - damage));
                    damage = boosted;
                }
            }
            
            // 娃哈哈「听写必须订正」：被标记的敌人造成伤害时，宿主按该次伤害 20% 回血并反伤 15。
            // 反伤走该敌人自己的 takeDamage，再由 showDamageText 记到娃哈哈名下，不递归触发订正。
            if (damage > 0 && attacker && attacker !== target &&
                attacker.wahahaCorrectUntil && battleNow() < attacker.wahahaCorrectUntil &&
                attacker.wahahaCorrectOwner && attacker.wahahaCorrectOwner.hp > 0) {
                const wahaha = attacker.wahahaCorrectOwner;
                const healed = Math.min(wahaha.maxHp - wahaha.hp, Math.round(damage * 0.2));
                if (healed > 0) {
                    wahaha.hp += healed;
                    showDamageText(wahaha, -healed, wahaha);
                }
                if (typeof attacker.takeDamage === 'function') {
                    const returned = attacker.takeDamage(15, wahaha, floatingTexts);
                    const reflected = returned && typeof returned.damage === 'number' ? returned.damage : 15;
                    showDamageText(attacker, reflected, wahaha);
                }
            }
            
            // 兜底致命回溯：DOT / 罚跑 / 冲撞反弹等路径直接扣 hp，不经过 takeDamage 包装层，
            // 在这里统一补一次判定，确保队友和续时自己的致命伤也能触发时光回溯。
            // probe 已回溯成功时 hp 会被拉回 >0，这里自动跳过；同一帧多次致命只回溯一次。
            if (damage > 0 && target && typeof target.hp === 'number' && target.hp <= 0) {
                tryTimeRewind(target, floatingTexts);
            }

            // 本局伤害排行：致命一击只计入命中前剩余生命，避免溢出伤害虚高
            if (damage > 0 && attacker && attacker !== target) {
                const hpBefore = Number.isFinite(target._hpBefore) ? target._hpBefore : null;
                const counted = hpBefore === null ? damage : Math.min(damage, Math.max(0, hpBefore));
                recordMatchDamage(attacker, counted);
                recordTaken(target, attacker, counted);
                // 击杀归属：本次伤害后目标血量已归零（showDamageText 在扣血之后调用），记给攻击者
                if (target.hp <= 0) recordKill(target, attacker);
                if (silentSimulation && highlightSampler) highlightSampler.onHit(counted, attacker, target, battleStep);
            }
            
            if (damage < 0) {
                recordHeal(target, -damage);
                const now = battleNow();
                const key = attacker ? `${attacker.name}-${target.name}-${attacker.team}-${target.team}-heal` : `${target.name}-heal`;
                
                let record = damageTracker.get(key);
                
                if (record && now - record.lastTime < DAMAGE_COMBINE_THRESHOLD / gameSpeed) {
                    record.totalDamage += -damage;
                    record.lastTime = now;
                    
                    const oldFloatText = record.floatText;
                    const oldIndex = floatingTexts.indexOf(oldFloatText);
                    if (oldIndex !== -1) {
                        floatingTexts.splice(oldIndex, 1);
                    }
                    
                    const floatText = {
                        x: target.x,
                        y: target.y - 20,
                        text: `+${Math.round(record.totalDamage)}`,
                        color: '#2ecc71',
                        alpha: 1,
                        vy: -0.5,
                        life: 2,
                        initialLife: 2,
                        currentDamage: record.totalDamage,
                        targetDamage: record.totalDamage,
                        isComplete: true
                    };
                    floatingTexts.push(floatText);
                    record.floatText = floatText;
                } else {
                    if (record && record.floatText) {
                        record.floatText.isComplete = true;
                    }
                    
                    const floatText = {
                        x: target.x,
                        y: target.y - 20,
                        text: `+${Math.round(-damage)}`,
                        color: '#2ecc71',
                        alpha: 1,
                        vy: -0.5,
                        life: 2,
                        initialLife: 2,
                        currentDamage: -damage,
                        targetDamage: -damage,
                        isComplete: true
                    };
                    floatingTexts.push(floatText);
                    
                    damageTracker.set(key, {
                        totalDamage: -damage,
                        lastTime: now,
                        floatText: floatText
                    });
                }
                return;
            }
            
            const now = battleNow();
            const key = attacker ? `${attacker.name}-${target.name}-${attacker.team}-${target.team}` : `${target.name}-damage`;
            
            let record = damageTracker.get(key);
            
            if (record && now - record.lastTime < DAMAGE_COMBINE_THRESHOLD / gameSpeed) {
                record.totalDamage += damage;
                record.lastTime = now;
                
                const oldFloatText = record.floatText;
                const oldIndex = floatingTexts.indexOf(oldFloatText);
                if (oldIndex !== -1) {
                    floatingTexts.splice(oldIndex, 1);
                }
                
                const floatText = {
                    x: target.x,
                    y: target.y - 20,
                    text: `-${Math.round(record.totalDamage)}`,
                    color: '#e74c3c',
                    alpha: 1,
                    vy: -0.5,
                    life: 2,
                    initialLife: 2,
                    currentDamage: record.totalDamage,
                    targetDamage: record.totalDamage,
                    isComplete: false
                };
                floatingTexts.push(floatText);
                record.floatText = floatText;
            } else {
                if (record && record.floatText) {
                    record.floatText.isComplete = true;
                }
                
                const floatText = {
                    x: target.x,
                    y: target.y - 20,
                    text: `-${Math.round(damage)}`,
                    color: '#e74c3c',
                    alpha: 1,
                    vy: -0.5,
                    life: 2,
                    initialLife: 2,
                    currentDamage: damage,
                    targetDamage: damage,
                    isComplete: false
                };
                floatingTexts.push(floatText);
                
                damageTracker.set(key, {
                    totalDamage: damage,
                    lastTime: now,
                    floatText: floatText
                });
            }
        }
        
        // 黏稠：激光命中按实际伤害叠层，层数提供减速与持续扣血
        function applyViscousStacks(source, target, damage, floatTexts) {
            const addStacks = 1 + Math.floor(damage / 150);
            const prevStacks = target.viscousStacks || 0;
            target.viscousStacks = Math.min(5, prevStacks + addStacks);
            if (prevStacks <= 0) {
                target.lastViscousTick = battleNow();
                target.lastViscousDecay = battleNow();
            }
            target.viscousSource = source;
            
            floatTexts.push({
                x: target.x,
                y: target.y - 46,
                text: `黏稠 ${target.viscousStacks}/5`,
                color: '#d68910',
                alpha: 1,
                vy: -0.5,
                life: 1,
                initialLife: 1
            });
        }
        
