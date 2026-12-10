// 联机对战（实时房间）
// 服务端只同步 ban / 选人 / 种子；战斗由双方本地确定性模拟。
const ROOM_PICKS = 3;
const ROOM_DEV_KEYS = ['TEST'];
const ROOM_SERVER_STORAGE = 'c7fRoomServer';
const ROOM_CODE_LENGTH = 5;
const ROOM_RECONNECT_LIMIT = 6;
const ROOM_SEAT_LABELS = { red: '红方', blue: '蓝方', green: '绿方', yellow: '黄方' };
const ROOM_SEAT_AVATARS = { red: '红', blue: '蓝', green: '绿', yellow: '黄' };
const ROOM_MODE_INFO = {
    relay3: { label: '3v3 对抗', picks: 3, maxPlayers: 2, bans: true },
    ffa: { label: '多人大乱斗', picks: 1, maxPlayers: 4, bans: false },
    coop: { label: '合作生存', picks: 2, maxPlayers: 2, bans: false }
};
const ROOM_FORMATION_INFO = { relay: '车轮战', simul: '同时上场' };
const ROOM_QUICK_CHAT = [
    { key: 'ready', text: '准备好了' },
    { key: 'wait', text: '等我一下' },
    { key: 'start', text: '快点开始吧' },
    { key: 'luck', text: '手下留情' },
    { key: 'gg', text: '打得好' },
    { key: 'again', text: '再来一局！' }
];

let roomSocket = null;
let roomServerUrlUsed = '';
let roomServerQueryWarning = '';
// 由邀请链接（?room=CODE&ws=...）带进来的临时服务器地址：仅本次会话生效，不持久化
let roomServerInviteUrl = '';
let roomClosing = false;
let room = null;              // 服务端最新房间快照
let roomSelf = { ban: null, picks: null };
let roomLineups = null;       // { red: [...], blue: [...] }
let roomLastResult = null;    // 'red' | 'blue' | 'draw'
let roomSavedSpeed = null;
let roomPendingJoinCode = null;
let roomStartTimer = null;
// 断线重连
let roomToken = '';
let roomCodeActive = '';
let roomReconnecting = false;
let roomReconnectAttempts = 0;
let roomReconnectTimer = null;
// 未提交的禁用/选人草稿，避免对手操作导致重渲染时被清空
let roomDrafts = { ban: '', picks: ['', '', ''] };
// 创建房间时的公开选择：公开（大厅可见）/ 私密（仅房间码）
let roomCreateOpen = true;
let roomCreateMode = 'relay3';
let roomCreateFormation = 'relay';
let roomCreateName = '';
let roomCreateFfaPlayers = 4;
// 房间内快捷交流记录与房主设置面板
let roomChatLog = [];
let roomSettingsOpen = false;
// 结算后「回到房间并准备下一局」：等服务端回到 lobby 后自动准备
let roomAutoReadyPending = false;
// 大厅列表与提示
let roomLobbyList = [];
let roomLobbyPoll = null;
let roomLobbyConnecting = false;
let roomToastTimer = null;
let roomAudioCtx = null;

// ===== 基础工具 =====
function roomRolePool() {
    const source = devModeEnabled ? ROLE_LIST : NORMAL_ROLE_LIST;
    return source.filter(function (role) {
        return ROOM_DEV_KEYS.indexOf(role.key) === -1;
    });
}

function roomRoleName(key) {
    return ROLE_NAME_MAP[key] || key;
}

function normalizeRoomServerUrl(raw) {
    const text = String(raw || '').trim();
    if (!text) return '';
    try {
        const u = new URL(text);
        if (u.protocol !== 'ws:' && u.protocol !== 'wss:') return '';
        if (u.username || u.password) return '';
        return u.href;
    } catch (e) {
        return '';
    }
}

function isTrustedRoomServerUrl(urlText) {
    // 只有同源地址，或用户此前已手动保存过的地址，才允许由链接参数自动启用
    try {
        if (new URL(urlText).host.toLowerCase() === location.host.toLowerCase()) return true;
    } catch (e) {}
    return localStorage.getItem(ROOM_SERVER_STORAGE) === urlText;
}

function roomServerInputValue() {
    const input = document.getElementById('roomServerInput');
    return normalizeRoomServerUrl(input && input.value.trim() ? input.value.trim() : defaultRoomServer());
}

function defaultRoomServer() {
    roomServerQueryWarning = '';
    roomServerInviteUrl = '';
    const params = new URLSearchParams(location.search);
    const fromQuery = normalizeRoomServerUrl(params.get('ws'));
    const inviteCode = (params.get('room') || '').trim();
    if (fromQuery) {
        if (isTrustedRoomServerUrl(fromQuery)) return fromQuery;
        // 邀请链接（同时带房间码）：本次会话允许使用链接指定的服务器，但不写入 localStorage。
        // 裸 ?ws= 仍必须同源或已信任，防止纯链接劫持下次启动。
        if (inviteCode) {
            roomServerInviteUrl = fromQuery;
            roomServerQueryWarning = '已按邀请链接连接房间服务器：' + fromQuery + '（仅本次有效，不会记住）';
            return fromQuery;
        }
        roomServerQueryWarning = '链接中的房间服务器地址未经信任，已忽略；如需使用请手动填写。';
    }
    const saved = normalizeRoomServerUrl(localStorage.getItem(ROOM_SERVER_STORAGE));
    if (saved) return saved;
    const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    if (isHttp && !/\.github\.io$/i.test(location.hostname)) {
        return scheme + '://' + location.host + '/ws';
    }
    return 'ws://' + (location.hostname || 'localhost') + ':8787/ws';
}

function roomSetHint(text) {
    const el = document.getElementById('onlineHint');
    if (el) el.textContent = text;
}

function updateOnlineStatus() {
    const el = document.getElementById('onlineStatus');
    const mini = document.getElementById('roomMini');
    if (!el) return;
    let statusText;
    let miniHtml = '';
    if (roomReconnecting) {
        statusText = '重连中（' + roomReconnectAttempts + '/' + ROOM_RECONNECT_LIMIT + '）';
    } else if (!room) {
        statusText = roomSocket ? '已连接 · 未加入房间' : '未连接';
    } else {
        const labels = {
            lobby: '等待玩家',
            ban: '禁用阶段',
            pick: '选人阶段',
            battle: '对局进行中',
            result: '对局结束'
        };
        statusText = '房间 ' + room.code + ' · ' + (labels[room.phase] || room.phase);
        miniHtml = roomMiniHtml();
    }
    el.textContent = statusText;
    if (mini) {
        mini.innerHTML = miniHtml;
        mini.style.display = miniHtml ? '' : 'none';
    }
    const lobbyBtn = document.getElementById('roomLobbyBtn');
    if (lobbyBtn) lobbyBtn.style.display = room ? 'none' : '';
    const leaveBtn = document.getElementById('roomLeaveBtn');
    if (leaveBtn) leaveBtn.style.display = room ? '' : 'none';
}

function roomSeats() {
    return room && Array.isArray(room.seats) && room.seats.length ? room.seats : ['red', 'blue'];
}

function roomMode() {
    return (room && room.mode) || 'relay3';
}

function roomModeInfo() {
    return ROOM_MODE_INFO[roomMode()] || ROOM_MODE_INFO.relay3;
}

function roomPickCount() {
    return roomModeInfo().picks;
}

function roomMaxPlayers() {
    return (room && room.maxPlayers) || roomModeInfo().maxPlayers;
}

function roomFormation() {
    return (room && room.formation) || 'relay';
}

function roomFormationLabel() {
    return ROOM_FORMATION_INFO[roomFormation()] || ROOM_FORMATION_INFO.relay;
}

function roomSeatLabel(side) {
    return ROOM_SEAT_LABELS[side] || String(side || '');
}

function roomPlayerCount() {
    if (!room || !room.players) return 0;
    return roomSeats().filter(function (side) { return !!room.players[side]; }).length;
}

function roomSeatFlag(map, side) {
    return !!(map && map[side]);
}

function roomMiniHtml() {
    if (!room) return '';
    const count = roomPlayerCount();
    const max = roomMaxPlayers();
    const vis = room.quick ? '快速匹配' : (room.open ? '公开' : '私密');
    const readyCount = roomSeats().filter(function (s) { return roomSeatFlag(room.ready, s); }).length;
    const banCount = roomSeats().filter(function (s) { return roomSeatFlag(room.submittedBans, s); }).length;
    const pickCount = roomSeats().filter(function (s) { return roomSeatFlag(room.submittedPicks, s); }).length;
    let sub = roomMode() === 'relay3' ? '双 ban · 盲选' : '各选 1 人 · 无 ban';
    if (roomMode() === 'coop') sub = '各选 1-2 人 · 10 波生存';
    if (room.phase === 'lobby') sub = readyCount + '/' + max + ' 已准备';
    else if (room.phase === 'ban') sub = banCount + '/' + max + ' 已禁用';
    else if (room.phase === 'pick') sub = pickCount + '/' + max + ' 已选人';
    else if (room.phase === 'battle') sub = '对局进行中';
    else if (room.phase === 'result') sub = '对局结束';
    const oppCount = count - (room.players && room.players[room.you] ? 1 : 0);
    const modeLine = roomMode() === 'relay3'
        ? (room.modeLabel || roomModeInfo().label) + ' · ' + roomFormationLabel()
        : (room.modeLabel || roomModeInfo().label);    return `<div class="room-mini-row">
            <span class="room-mini-code">${room.code}</span>
            <span>${count}/${max} 人 · ${vis}</span>
        </div>
        <div class="room-mini-row room-mini-sub">${modeLine}</div>
        <div class="room-mini-row room-mini-sub"><span class="room-mini-dot${oppCount > 0 ? ' on' : ''}"></span>${oppCount > 0 ? '其他玩家在线 ' + oppCount : '等待玩家加入'} · ${sub}</div>`;
}

function renderOnlineModePanel() {
    updateOnlineStatus();
}

// ===== 内联面板 / 旧浮层兜底 =====
function showRoomOverlay() {
    const inline = document.getElementById('roomInline');
    if (inline) {
        inline.style.display = '';
        return;
    }
    const el = document.getElementById('onlineOverlay');
    if (el) el.style.display = 'flex';
}

function closeRoomOverlay() {
    // 内联面板常驻显示，不随“返回对局”关闭；仅隐藏旧浮层
    const el = document.getElementById('onlineOverlay');
    if (el) el.style.display = 'none';
}

function openRoomLobby() {
    showRoomOverlay();
    renderRoomPanel();
    updateOnlineStatus();
    connectLobbyAndRefresh();
}

async function connectLobbyAndRefresh() {
    if (roomSocket && roomSocket.readyState === 1) {
        refreshRoomList();
        startRoomLobbyPoll();
        return;
    }
    if (roomLobbyConnecting) return;
    roomLobbyConnecting = true;
    try {
        await ensureRoomConnection();
        refreshRoomList();
        startRoomLobbyPoll();
    } catch (e) {
        roomSetHint('无法连接房间服务器：' + (e.message || '请检查网络'));
    } finally {
        roomLobbyConnecting = false;
        updateOnlineStatus();
    }
}

function leaveRoom() {
    if (room && room.phase === 'battle' && typeof window !== 'undefined' && window.confirm &&
        !window.confirm('对局进行中，离开会解散房间，确定离开？')) return;
    if (roomSocket && roomSocket.readyState === 1) {
        try { roomSocket.send(JSON.stringify({ t: 'leave' })); } catch (e) {}
    }
    disconnectRoom();
    openRoomLobby();
}

function disconnectRoom() {
    roomClosing = true;
    if (roomStartTimer) {
        clearTimeout(roomStartTimer);
        roomStartTimer = null;
    }
    if (roomReconnectTimer) {
        clearTimeout(roomReconnectTimer);
        roomReconnectTimer = null;
    }
    roomReconnecting = false;
    roomReconnectAttempts = 0;
    stopRoomLobbyPoll();
    if (roomSocket) {
        try { roomSocket.close(); } catch (e) {}
    }
    roomSocket = null;
    roomServerUrlUsed = '';
    resetRoomClientState();
    if (roomSavedSpeed !== null) {
        roomSetPlaybackSpeed(roomSavedSpeed);
        roomSavedSpeed = null;
    }
    closeRoomOverlay();
    updateOnlineStatus();
    roomClosing = false;
}

function resetRoomClientState() {
    room = null;
    roomSelf = { ban: null, picks: null };
    roomLineups = null;
    roomLastResult = null;
    roomToken = '';
    roomCodeActive = '';
    roomDrafts = { ban: '', picks: ['', '', ''] };
    roomLobbyList = [];
    roomChatLog = [];
    roomSettingsOpen = false;
    roomAutoReadyPending = false;
}

// ===== WebSocket =====
// WebSocket 被网关拦截时的 HTTP 轮询传输，接口与 WebSocket 保持一致
function PollingRoomSocket(url) {
    const parsed = new URL(url);
    this.__url = url;
    this.readyState = 0;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
    this._origin = (parsed.protocol === 'wss:' ? 'https:' : 'http:') + '//' + parsed.host;
    this._id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    this._cursor = 0;
    this._closed = false;
    this._timer = null;
    this._open();
}

PollingRoomSocket.prototype._post = function (action, payload) {
    const body = Object.assign({ id: this._id }, payload || {});
    return fetch(this._origin + '/api/poll/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(body),
        cache: 'no-store',
        credentials: 'omit'
    }).then(function (res) {
        if (!res.ok) throw new Error('poll http ' + res.status);
        return res.json();
    });
};

PollingRoomSocket.prototype._open = function () {
    const self = this;
    this._post('open').then(function () {
        if (self._closed) return;
        self.readyState = 1;
        if (self.onopen) self.onopen({});
        self._schedule(0);
    }).catch(function () {
        self._fail();
    });
};

PollingRoomSocket.prototype._schedule = function (delay) {
    const self = this;
    if (this._timer) clearTimeout(this._timer);
    this._timer = setTimeout(function () { self._recv(); }, delay);
};

PollingRoomSocket.prototype._recv = function () {
    if (this._closed || this.readyState !== 1) return;
    const self = this;
    this._post('recv', { cursor: this._cursor }).then(function (data) {
        if (self._closed || self.readyState !== 1) return;
        if (data && Array.isArray(data.messages)) {
            if (typeof data.cursor === 'number') self._cursor = data.cursor;
            data.messages.forEach(function (text) {
                if (self.onmessage) self.onmessage({ data: text });
            });
        }
        self._schedule(500);
    }).catch(function () {
        self._fail();
    });
};

PollingRoomSocket.prototype.send = function (data) {
    if (this.readyState !== 1) return;
    const self = this;
    this._post('send', { data: String(data) }).catch(function () {
        self._fail();
    });
};

PollingRoomSocket.prototype.close = function () {
    if (this._closed) return;
    this._closed = true;
    this.readyState = 3;
    if (this._timer) clearTimeout(this._timer);
    this._post('close').catch(function () {});
    if (this.onclose) this.onclose({ code: 1000, wasClean: true });
};

PollingRoomSocket.prototype._fail = function () {
    if (this._closed) return;
    this._closed = true;
    this.readyState = 3;
    if (this._timer) clearTimeout(this._timer);
    if (this.onerror) this.onerror({});
    if (this.onclose) this.onclose({ code: 1006, wasClean: false });
};

// 网关会拦截带 Origin 的 WebSocket 升级，同源 traesite.cn 站点直接走轮询
function shouldUsePolling(url) {
    try {
        const target = new URL(url);
        if (target.host.toLowerCase() !== location.host.toLowerCase()) return false;
        return /\.traesite\.cn$/i.test(location.hostname);
    } catch (e) {
        return false;
    }
}

function connectRoomSocket(url) {
    if (roomSocket && roomSocket.readyState === 1 && roomSocket.__url === url) {
        return Promise.resolve(roomSocket);
    }
    if (roomSocket) {
        roomClosing = true;
        try { roomSocket.close(); } catch (e) {}
        roomSocket = null;
        roomClosing = false;
    }
    return new Promise(function (resolve, reject) {
        let settled = false;
        let ws;
        try {
            ws = shouldUsePolling(url) ? new PollingRoomSocket(url) : new WebSocket(url);
        } catch (e) {
            reject(new Error('服务器地址无效'));
            return;
        }
        roomSocket = ws;
        ws.__url = url;
        const timer = setTimeout(function () {
            if (settled) return;
            settled = true;
            try { ws.close(); } catch (e) {}
            if (roomSocket === ws) roomSocket = null;
            reject(new Error('连接超时，请检查服务器地址'));
        }, 6000);

        ws.onopen = function () {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            updateOnlineStatus();
            resolve(ws);
        };
        ws.onerror = function () {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (roomSocket === ws) roomSocket = null;
            reject(new Error('无法连接房间服务器'));
        };
        ws.onclose = function () {
            clearTimeout(timer);
            if (roomSocket !== ws) return;
            roomSocket = null;
            if (!settled) {
                settled = true;
                reject(new Error('连接已关闭'));
                return;
            }
            if (roomClosing) return;
            if (roomToken && roomCodeActive) {
                beginRoomReconnect();
                return;
            }
            resetRoomClientState();
            updateOnlineStatus();
            if (roomPanelVisible()) {
                renderRoomPanel();
                roomSetHint('与房间服务器的连接已断开');
            }
        };
        ws.onmessage = function (event) {
            let msg;
            try { msg = JSON.parse(event.data); } catch (e) { return; }
            handleRoomMessage(msg);
        };
    });
}

function sendRoomMessage(msg) {
    if (!roomSocket || roomSocket.readyState !== 1) return false;
    try { roomSocket.send(JSON.stringify(msg)); } catch (e) { return false; }
    return true;
}

// ===== 断线重连 =====
function beginRoomReconnect() {
    if (roomReconnecting) return;
    roomReconnecting = true;
    roomReconnectAttempts = 0;
    roomNotify('连接断开，正在重连…');
    roomSetHint('连接断开，正在重连…');
    updateOnlineStatus();
    if (!room) renderRoomPanel();
    scheduleRoomReconnect(600);
}

function scheduleRoomReconnect(delay) {
    if (!roomReconnecting) return;
    if (roomReconnectAttempts >= ROOM_RECONNECT_LIMIT) {
        finishRoomReconnectFailure('重连失败，房间已结束');
        return;
    }
    roomReconnectAttempts++;
    updateOnlineStatus();
    roomReconnectTimer = setTimeout(function () {
        roomReconnectTimer = null;
        if (!roomReconnecting) return;
        connectRoomSocket(roomServerUrlUsed || defaultRoomServer()).then(function () {
            if (!roomReconnecting) return;
            sendRoomMessage({ t: 'rejoin', code: roomCodeActive, token: roomToken });
        }, function () {
            if (roomReconnecting) scheduleRoomReconnect(1600);
        });
    }, delay);
}

function finishRoomReconnectFailure(message) {
    roomReconnecting = false;
    roomReconnectAttempts = 0;
    if (roomReconnectTimer) {
        clearTimeout(roomReconnectTimer);
        roomReconnectTimer = null;
    }
    if (roomSocket) {
        roomClosing = true;
        try { roomSocket.close(); } catch (e) {}
        roomSocket = null;
        roomClosing = false;
    }
    resetRoomClientState();
    updateOnlineStatus();
    if (roomPanelVisible()) renderRoomPanel();
    roomSetHint(message || '重连失败');
    roomNotify(message || '重连失败');
}

// ===== 提示与音效 =====
function roomNotify(text) {
    if (!text) return;
    const el = document.getElementById('roomToast');
    if (!el) {
        roomSetHint(text);
        return;
    }
    el.textContent = text;
    el.classList.add('show');
    if (roomToastTimer) clearTimeout(roomToastTimer);
    roomToastTimer = setTimeout(function () {
        el.classList.remove('show');
        roomToastTimer = null;
    }, 2600);
}

function roomEnsureAudio() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        if (!roomAudioCtx) roomAudioCtx = new Ctx();
        if (roomAudioCtx.state === 'suspended' && roomAudioCtx.resume) roomAudioCtx.resume();
        return roomAudioCtx;
    } catch (e) {
        return null;
    }
}

function roomBeep(freq, duration, delay) {
    const ctx = roomEnsureAudio();
    if (!ctx) return;
    try {
        const start = ctx.currentTime + (delay || 0);
        const length = duration || 0.12;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq || 880, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.07, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + length + 0.02);
    } catch (e) {}
}

function roomCopyText(text, okMessage) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(
            function () { roomNotify(okMessage || '已复制'); },
            function () { prompt(okMessage || '复制内容：', text); }
        );
    } else {
        prompt(okMessage || '复制内容：', text);
    }
}

// ===== 输入草稿与房间码 =====
function roomSetDraftBan(value) {
    roomDrafts.ban = value || '';
}

function roomSetDraftPick(index, value) {
    if (index >= 0 && index < ROOM_PICKS) roomDrafts.picks[index] = value || '';
}

function roomNormalizeCodeInput(el) {
    if (!el) return;
    const next = String(el.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
    if (next !== el.value) el.value = next;
}

// ===== 大厅列表 =====
function roomFormatAge(sec) {
    const value = Math.max(0, Number(sec) || 0);
    if (value < 60) return value + ' 秒';
    return Math.floor(value / 60) + ' 分钟';
}

function refreshRoomList() {
    if (!roomSocket || roomSocket.readyState !== 1) {
        roomLobbyList = [];
        updateRoomListDom();
        return;
    }
    sendRoomMessage({ t: 'rooms' });
}

function updateRoomListDom() {
    const el = document.getElementById('roomList');
    if (el) el.innerHTML = roomListHtml();
}

function startRoomLobbyPoll() {
    stopRoomLobbyPoll();
    refreshRoomList();
    roomLobbyPoll = setInterval(function () {
        if (currentMode !== 'online' || room) return;
        if (!roomPanelVisible()) return;
        refreshRoomList();
    }, 5000);
}

function stopRoomLobbyPoll() {
    if (roomLobbyPoll) clearInterval(roomLobbyPoll);
    roomLobbyPoll = null;
}

function handleRoomMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'room') {
        const prevPhase = room ? room.phase : null;
        const prevPlayers = room ? room.players : null;
        const wasReconnecting = roomReconnecting;
        roomReconnecting = false;
        roomReconnectAttempts = 0;
        if (roomReconnectTimer) {
            clearTimeout(roomReconnectTimer);
            roomReconnectTimer = null;
        }
        room = msg;
        if (msg.token) roomToken = msg.token;
        if (msg.code) roomCodeActive = msg.code;
        if (msg.phase === 'ban' && prevPhase !== 'ban') {
            roomSelf = { ban: null, picks: null };
            roomLineups = null;
            roomLastResult = null;
            roomDrafts = { ban: '', picks: ['', '', ''] };
            roomBeep(660, 0.1);
            roomNotify('全员准备完成，进入禁用阶段');
        } else if (msg.phase === 'pick' && prevPhase !== 'pick') {
            if (prevPhase === 'lobby') {
                roomSelf = { ban: null, picks: null };
                roomDrafts = { ban: '', picks: ['', '', ''] };
            }
            roomBeep(740, 0.1);
            roomNotify(prevPhase === 'lobby' ? '全员准备完成，进入选人阶段' : '禁用完成，进入盲选阶段');
        } else if (msg.phase === 'lobby' && prevPhase === 'result') {
            roomSelf = { ban: null, picks: null };
            roomLineups = null;
            roomLastResult = null;
            roomDrafts = { ban: '', picks: ['', '', ''] };
            if (typeof renderRightPanel === 'function') renderRightPanel();
            roomNotify('已回到房间，等待所有人准备');
            if (roomAutoReadyPending) {
                roomAutoReadyPending = false;
                setTimeout(function () {
                    if (room && room.phase === 'lobby' && !roomSeatFlag(room.ready, room.you)) toggleRoomReady();
                }, 200);
            }
        }
        if (prevPlayers && msg.you) {
            const before = Object.keys(prevPlayers).filter(function (s) { return !!prevPlayers[s]; }).length;
            const after = roomPlayerCount();
            if (after > before && !wasReconnecting) {
                roomNotify('有玩家加入房间');
                roomBeep(880, 0.1);
                roomBeep(1180, 0.1, 0.12);
            } else if (after < before) {
                roomNotify('有玩家掉线，等待重连…');
                roomSetHint('有玩家掉线，等待重连…');
            }
        }
        if (wasReconnecting) roomNotify('已重新连接');
        updateOnlineStatus();
        renderRoomPanel();
        return;
    }
    if (msg.t === 'rooms') {
        roomLobbyList = Array.isArray(msg.items) ? msg.items : [];
        updateRoomListDom();
        return;
    }
    if (msg.t === 'chat') {
        roomPushChat(msg);
        roomNotify((msg.label || '玩家') + '：' + (msg.text || ''));
        roomBeep(880, 0.05);
        return;
    }
    if (msg.t === 'start') {
        if (room) room.phase = 'battle';
        updateOnlineStatus();
        startRoomRelay(msg);
        return;
    }
    if (msg.t === 'skip') {
        if (room) room.phase = 'battle';
        roomSkipApply(msg.side);
        return;
    }
    if (msg.t === 'opponentLeft') {
        roomReconnecting = false;
        roomReconnectAttempts = 0;
        if (roomReconnectTimer) {
            clearTimeout(roomReconnectTimer);
            roomReconnectTimer = null;
        }
        resetRoomClientState();
        renderRoomPanel();
        updateOnlineStatus();
        roomSetHint('房间已关闭');
        roomNotify('房间已关闭');
        startRoomLobbyPoll();
        return;
    }
    if (msg.t === 'left') {
        disconnectRoom();
        openRoomLobby();
        return;
    }
    if (msg.t === 'error') {
        if (roomReconnecting) {
            finishRoomReconnectFailure(msg.message || '重连失败');
            return;
        }
        if (document.getElementById('onlineHint') || roomPanelVisible()) {
            roomSetHint(msg.message || '操作失败');
        }
    }
}

// ===== 大厅渲染 =====
// 房间菜单直接内联在左栏 #roomInline；旧浮层仅作兜底
function roomPanelVisible() {
    const inline = document.getElementById('roomInline');
    if (inline) return inline.style.display !== 'none';
    const overlay = document.getElementById('onlineOverlay');
    return !!overlay && overlay.style.display === 'flex';
}

function renderRoomPanel() {
    const inline = document.getElementById('roomInline');
    const body = inline ? null : document.getElementById('onlineBody');
    const title = inline ? null : document.getElementById('onlineTitle');
    if (!inline && !body) return;
    const write = function (html, titleText) {
        if (title && titleText) title.textContent = titleText;
        if (body) body.innerHTML = html;
        if (inline) inline.innerHTML = html;
    };
    if (!room) {
        write(roomHomeHtml(), '联机对战 · 大厅');
        return;
    }
    const shell = roomStatusCardHtml() + roomSeatsHtml();
    if (room.phase === 'lobby') {
        write(shell + roomWaitingHtml(), '联机对战 · 房间');
        return;
    }
    if (room.phase === 'ban') {
        write(shell + roomBanHtml(), '联机对战 · 禁用');
        return;
    }
    if (room.phase === 'pick') {
        write(shell + roomPickHtml(), '联机对战 · 选人');
        roomUpdatePickOptions();
        return;
    }
    if (room.phase === 'battle') {
        // 对局中阵容已移到右侧实时战况，这里只保留状态与跳过
        write(roomStatusCardHtml() + roomBattleHtml(), '联机对战 · 对局中');
        return;
    }
    write(shell + roomResultHtml(), '联机对战 · 战报');
}

// 顶部状态卡：人数 / 公开状态 / 模式 / 当前准备进度
function roomStatusCardHtml() {
    if (!room) return '';
    const seats = roomSeats();
    const count = roomPlayerCount();
    const max = roomMaxPlayers();
    const self = room.you || 'red';
    const selfReady = roomSeatFlag(room.ready, self);
    const selfBanned = roomSeatFlag(room.submittedBans, self);
    const selfPicked = roomSeatFlag(room.submittedPicks, self);
    const readyCount = seats.filter(function (s) { return roomSeatFlag(room.ready, s); }).length;
    const banCount = seats.filter(function (s) { return roomSeatFlag(room.submittedBans, s); }).length;
    const pickCount = seats.filter(function (s) { return roomSeatFlag(room.submittedPicks, s); }).length;
    let readyText = '等待玩家加入';
    let readyState = '';
    if (room.phase === 'lobby') {
        readyText = selfReady ? '已准备 · 等待其他人' : (count < max ? count + '/' + max + ' 人 · 等待加入' : '等待所有人准备');
        if (selfReady) readyState = ' ready';
    } else if (room.phase === 'ban') {
        if (selfBanned) {
            readyText = banCount + '/' + max + ' 已禁用 · 等待其他人';
            readyState = ' ready';
        } else {
            readyText = '选择要禁用的角色';
        }
    } else if (room.phase === 'pick') {
        if (selfPicked) {
            readyText = pickCount + '/' + max + ' 已选人 · 等待其他人';
            readyState = ' ready';
        } else {
            readyText = roomMode() === 'coop' ? '盲选 1-2 名角色' : '盲选 ' + roomPickCount() + ' 名角色';
        }
    } else if (room.phase === 'battle') {
        readyText = roomMode() === 'coop'
            ? '合作生存进行中'
            : (roomMode() === 'relay3' && roomFormation() === 'relay' ? '车轮战进行中' : '对局进行中');
        readyState = ' live';
    } else if (room.phase === 'result') {
        readyText = '对局结束 · 可返回大厅';
    }
    const mode = roomMode();
    let modeSub;
    if (mode === 'relay3') {
        modeSub = roomFormation() === 'relay' ? '车轮战 · 双 ban 盲选' : '同时上场 · 双 ban 盲选';
    } else if (mode === 'coop') {
        modeSub = '协作防守 · 各选 1-2 人 · 10 波';
    } else {
        modeSub = '各选 1 人 · 无 ban';
    }
    const visText = room.quick ? '快速匹配' : (room.open ? '大厅可见' : '仅房间码');
    return `<div class="room-status-card">
        <div class="room-status-chip"><span class="room-status-label">人数</span><b>${count}/${max}</b></div>
        <div class="room-status-chip"><span class="room-status-label">公开</span><b>${visText}</b></div>
        <div class="room-status-chip"><span class="room-status-label">模式</span><b>${room.modeLabel || roomModeInfo().label}</b><i>${modeSub}</i></div>
        <div class="room-status-chip${readyState}"><span class="room-status-label">准备</span><b>${readyText}</b></div>
    </div>`;
}

// 席位卡：头像占位 + 在线/掉线徽章 + 各阶段已提交状态
function roomSeatBadge(side) {
    if (!roomSeatFlag(room.players, side)) return '';
    if (room.phase === 'lobby' && roomSeatFlag(room.ready, side)) return '已准备';
    if (room.phase === 'ban' && roomSeatFlag(room.submittedBans, side)) return '已禁用';
    if (room.phase === 'pick' && roomSeatFlag(room.submittedPicks, side)) return '已选人';
    return '';
}

function roomSeatsHtml() {
    if (!room) return '';
    const seats = roomSeats();
    return `<div class="room-seats seats-${seats.length}">${seats.map(function (side) {
        const present = roomSeatFlag(room.players, side);
        const isSelf = room.you === side;
        const isHost = room.host === side;
        const offline = roomSeatFlag(room.offline, side);
        const tag = isSelf ? '你' : (present ? (isHost ? '房主' : '玩家') : '空位');
        const badge = roomSeatBadge(side);
        let meta;
        if (present) {
            meta = `<span class="room-seat-online${offline ? ' off' : ''}">${offline ? '掉线重连中' : '在线'}</span>`;
            if (badge) meta += `<span class="room-seat-badge">${badge}</span>`;
        } else {
            meta = '<span class="room-seat-waiting">等待加入</span>';
        }
        return `<div class="room-seat ${side}${present ? ' joined' : ' empty'}${isSelf ? ' self' : ''}">
            <div class="room-seat-avatar">${ROOM_SEAT_AVATARS[side] || '?'}</div>
            <div class="room-seat-info">
                <div class="room-seat-name">${roomSeatLabel(side)}<span class="room-seat-tag">${tag}</span></div>
                <div class="room-seat-meta">${meta}</div>
            </div>
        </div>`;
    }).join('')}</div>`;
}

function roomHomeHtml() {
    const modes = [
        { key: 'relay3', label: '3v3 对抗', sub: '2 人 · 各选 3 人' },
        { key: 'coop', label: '合作生存', sub: '2 人 · 协作 10 波' },
        { key: 'ffa', label: '多人大乱斗', sub: '3-4 人 · 各自为战' }
    ];
    return `
        <div class="online-step">房间服务器</div>
        <input class="online-input" id="roomServerInput" value="${escapeRoomAttr(defaultRoomServer())}" spellcheck="false">
        <div class="online-hint" id="onlineHint">${roomServerQueryWarning || '同源部署可保持默认；GitHub Pages 需填写你的服务器地址（如 wss://你的域名/ws）。'}</div>
        <div class="online-actions">
            <button class="btn btn-primary" type="button" onclick="quickMatch()">快速匹配</button>
        </div>
        <div class="online-step">创建房间</div>
        <div class="room-mode-picker" id="roomCreateModes">
            ${modes.map(function (m) {
                return `<button class="room-mode-btn${roomCreateMode === m.key ? ' active' : ''}" type="button" data-mode="${m.key}" onclick="setCreateMode('${m.key}')">
                    <b>${m.label}</b><span>${m.sub}</span>
                </button>`;
            }).join('')}
        </div>
        <div class="room-create-ffa" id="roomCreateFormation" style="${roomCreateMode === 'relay3' ? '' : 'display:none;'}">
            <span>上场方式</span>
            <button class="room-chip${roomCreateFormation === 'relay' ? ' active' : ''}" type="button" data-formation="relay" onclick="setCreateFormation('relay')">车轮战</button>
            <button class="room-chip${roomCreateFormation === 'simul' ? ' active' : ''}" type="button" data-formation="simul" onclick="setCreateFormation('simul')">同时上场</button>
        </div>
        <div class="room-create-ffa" id="roomCreateFfa" style="${roomCreateMode === 'ffa' ? '' : 'display:none;'}">
            <span>大乱斗人数</span>
            <button class="room-chip${roomCreateFfaPlayers === 3 ? ' active' : ''}" type="button" data-ffa="3" onclick="setCreateFfaPlayers(3)">3 人</button>
            <button class="room-chip${roomCreateFfaPlayers === 4 ? ' active' : ''}" type="button" data-ffa="4" onclick="setCreateFfaPlayers(4)">4 人</button>
        </div>
        <div class="room-visibility-toggle" id="roomCreateVisibility">
            <button class="room-visibility-btn${roomCreateOpen ? ' active' : ''}" type="button" data-open="1" onclick="setCreateVisibility(true)">
                <b>公开</b><span>出现在大厅，任何人可加入</span>
            </button>
            <button class="room-visibility-btn${roomCreateOpen ? '' : ' active'}" type="button" data-open="0" onclick="setCreateVisibility(false)">
                <b>私密</b><span>仅通过房间码 / 邀请链接加入</span>
            </button>
        </div>
        <input class="online-input" id="roomCreateNameInput" maxlength="20" placeholder="房间名（可选）" value="${escapeRoomAttr(roomCreateName)}" oninput="roomCreateName = this.value">
        <button class="btn btn-ghost room-create-btn" type="button" onclick="createRoom()">创建房间</button>
        <div class="online-step">房间大厅</div>
        <div class="room-list-head">
            <span>等待中的公开房间</span>
            <button class="room-list-refresh" type="button" onclick="refreshRoomList()">刷新</button>
        </div>
        <div class="room-list" id="roomList">${roomListHtml()}</div>
        <div class="online-step">房间码加入</div>
        <div class="room-join-row">
            <input class="online-input" id="roomCodeInput" maxlength="5" placeholder="5 位房间码" spellcheck="false" oninput="roomNormalizeCodeInput(this)">
            <button class="btn btn-ghost" type="button" onclick="joinRoom()">加入</button>
        </div>
    `;
}

function roomListHtml() {
    if (!roomLobbyList.length) return '<div class="room-list-empty">暂无等待中的房间</div>';
    return roomLobbyList.map(function (item) {
        const code = String(item.code || '').replace(/[^A-Z0-9]/g, '');
        const name = item.name ? escapeRoomAttr(item.name) : '房间 ' + code;
        const modeLabel = item.modeLabel || (ROOM_MODE_INFO[item.mode] ? ROOM_MODE_INFO[item.mode].label : '联机对战');
        const players = item.players || 1;
        const max = item.maxPlayers || 2;
        return `<div class="room-list-item">
            <div class="room-list-main">
                <span class="room-list-code">${code}</span>
                <span class="room-list-name">${name}</span>
            </div>
            <div class="room-list-meta">
                <span>${modeLabel}${item.formationLabel && item.mode === 'relay3' ? ' · ' + item.formationLabel : ''}</span>
                <span>${players}/${max} 人</span>
                <span>等待 ${roomFormatAge(item.ageSec)}</span>
            </div>
            <button class="btn btn-ghost" type="button" onclick="joinRoomWithCode('${code}')">加入</button>
        </div>`;
    }).join('');
}

function roomWaitingHtml() {
    if (!room) return roomHomeHtml();
    const max = roomMaxPlayers();
    const count = roomPlayerCount();
    // 快速匹配等待中（尚未凑齐）：不暴露房间码，只显示匹配状态
    if (room.quick && room.you === 'red' && count < max) return roomMatchingHtml();
    const isHost = room.host === room.you;
    const selfReady = roomSeatFlag(room.ready, room.you);
    const readyCount = roomSeats().filter(function (s) { return roomSeatFlag(room.ready, s); }).length;
    const allFull = count >= max;
    return `
        <div class="room-code-box">
            <div class="room-code-label">房间码</div>
            <div class="room-code" id="roomCodeText">${room.code}</div>
            <div class="online-actions">
                <button class="btn btn-ghost" type="button" onclick="copyRoomCode()">复制房间码</button>
                <button class="btn btn-ghost" type="button" onclick="copyRoomInvite()">复制邀请链接</button>
            </div>
        </div>
        <div class="room-visibility-row">
            <div>
                <div class="room-visibility-text">公开到大厅</div>
                <div class="room-visibility-sub">${room.open ? '其他人可在房间列表中发现该房间' : '仅通过房间码或邀请链接加入'}</div>
            </div>
            <button class="room-switch${room.open ? ' on' : ''}" type="button" onclick="toggleRoomVisibility()"${isHost && !room.quick ? '' : ' disabled'} aria-label="切换公开状态" aria-pressed="${room.open ? 'true' : 'false'}"></button>
        </div>
        <div class="online-actions">
            <button class="btn ${selfReady ? 'btn-ghost' : 'btn-primary'}" type="button" onclick="toggleRoomReady()">${selfReady ? '取消准备' : '准备'}</button>
            ${isHost ? `<button class="btn btn-ghost" type="button" onclick="toggleRoomSettings()">${roomSettingsOpen ? '收起设置' : '房间设置'}</button>` : ''}
        </div>
        ${isHost && roomSettingsOpen ? roomSettingsHtml() : ''}
        <div class="online-hint" id="onlineHint">${allFull ? (readyCount + '/' + max + ' 已准备，全部准备后自动开局。') : ('等待其他玩家加入（' + count + '/' + max + '）。')}</div>
        ${roomChatHtml()}
    `;
}

function roomMatchingHtml() {
    return `
        <div class="room-match-box">
            <div class="room-match-spinner" aria-hidden="true"></div>
            <div class="room-match-title">正在匹配对手…</div>
            <div class="room-match-sub">找到对手后进入房间，双方准备后开始</div>
        </div>
        <div class="online-actions">
            <button class="btn btn-ghost" type="button" onclick="leaveRoom()">取消匹配</button>
        </div>
    `;
}

function roomSettingsHtml() {
    const mode = roomMode();
    const ffaPlayers = room.maxPlayers === 3 ? 3 : 4;
    const modes = [
        { key: 'relay3', label: '3v3 对抗', sub: '2 人 · 各选 3 人' },
        { key: 'coop', label: '合作生存', sub: '2 人 · 协作 10 波' },
        { key: 'ffa', label: '多人大乱斗', sub: '3-4 人 · 各自为战' }
    ];
    return `<div class="room-settings">
        <div class="online-step">房间设置（所有玩家准备开局后锁定）</div>
        <div class="room-mode-picker">
            ${modes.map(function (m) {
                return `<button class="room-mode-btn${mode === m.key ? ' active' : ''}" type="button" onclick="saveRoomSettings({mode:'${m.key}'})">
                    <b>${m.label}</b><span>${m.sub}</span>
                </button>`;
            }).join('')}
        </div>
        ${mode === 'relay3' ? `<div class="room-setting-row">
            <span>上场方式</span>
            <button class="room-chip${roomFormation() === 'relay' ? ' active' : ''}" type="button" onclick="saveRoomSettings({formation:'relay'})">车轮战</button>
            <button class="room-chip${roomFormation() === 'simul' ? ' active' : ''}" type="button" onclick="saveRoomSettings({formation:'simul'})">同时上场</button>
        </div>` : ''}
        ${mode === 'ffa' ? `<div class="room-setting-row">
            <span>大乱斗人数</span>
            <button class="room-chip${ffaPlayers === 3 ? ' active' : ''}" type="button" onclick="saveRoomSettings({maxPlayers:3})">3 人</button>
            <button class="room-chip${ffaPlayers === 4 ? ' active' : ''}" type="button" onclick="saveRoomSettings({maxPlayers:4})">4 人</button>
        </div>` : ''}
        <div class="room-setting-row">
            <span>房间名</span>
            <input class="online-input" id="roomNameInput" maxlength="20" placeholder="最多 20 字" value="${escapeRoomAttr(room.name)}">
        </div>
        <div class="room-setting-row">
            <span>备注</span>
            <input class="online-input" id="roomNoteInput" maxlength="80" placeholder="最多 80 字" value="${escapeRoomAttr(room.note)}">
        </div>
        <button class="btn btn-ghost" type="button" onclick="saveRoomNameNote()">保存名称与备注</button>
    </div>`;
}

function roomChatHtml() {
    return `<div class="room-chat">
        <div class="room-chat-head">快捷交流</div>
        <div class="room-chat-list" id="roomChatList">${roomChatLogHtml()}</div>
        <div class="room-chat-actions">
            ${ROOM_QUICK_CHAT.map(function (item) {
                return `<button class="room-chat-btn" type="button" onclick="sendQuickChat('${item.key}')">${item.text}</button>`;
            }).join('')}
        </div>
    </div>`;
}

function roomChatLogHtml() {
    if (!roomChatLog.length) return '<div class="room-chat-empty">还没有消息</div>';
    return roomChatLog.slice(-6).map(function (msg) {
        return `<div class="room-chat-item ${msg.side}"><b>${msg.label}</b>${msg.text}</div>`;
    }).join('');
}

function roomEmptyHint(message) {
    return `<div class="online-hint" id="onlineHint">${message}</div>`;
}

function roomBanHtml() {
    const submitted = roomSelf.ban;
    const chosen = submitted || roomDrafts.ban;
    const seats = roomSeats();
    const banCount = seats.filter(function (s) { return roomSeatFlag(room.submittedBans, s); }).length;
    const options = roomRolePool().map(function (role) {
        return `<option value="${role.key}"${chosen === role.key ? ' selected' : ''}>${role.name}</option>`;
    }).join('');
    return `
        <div class="online-step">各禁用 1 名角色（所有禁用合并生效）</div>
        <select class="online-select" id="roomBanSelect" ${submitted ? 'disabled' : ''} onchange="roomSetDraftBan(this.value)">
            <option value="">选择要禁用的角色</option>${options}
        </select>
        <div class="room-ready-row">
            <span class="${submitted ? 'ready' : ''}">你：${submitted ? '已禁用 ' + roomRoleName(submitted) : '未提交'}</span>
            <span>已禁用 ${banCount}/${seats.length}</span>
        </div>
        <div class="online-hint" id="onlineHint">${submitted ? '等待其他玩家提交禁用…' : '所有玩家提交后进入盲选阶段。'}</div>
        <button class="btn btn-primary" type="button" onclick="submitRoomBan()" ${submitted ? 'disabled' : ''}>提交禁用</button>
    `;
}

function roomPickHtml() {
    const banned = room.bans || [];
    const submitted = roomSelf.picks;
    const total = roomPickCount();
    const seats = roomSeats();
    const isCoop = roomMode() === 'coop';
    const isSimul = roomMode() === 'relay3' && roomFormation() === 'simul';
    const pickCount = seats.filter(function (s) { return roomSeatFlag(room.submittedPicks, s); }).length;
    const chosenValues = [];
    for (let i = 0; i < total; i++) chosenValues.push(submitted ? submitted[i] : roomDrafts.picks[i]);
    let selects = '';
    for (let i = 0; i < total; i++) {
        const value = chosenValues[i];
        const optionHtml = roomRolePool().filter(function (role) {
            return banned.indexOf(role.key) === -1;
        }).map(function (role) {
            return `<option value="${role.key}"${value === role.key ? ' selected' : ''}>${role.name}</option>`;
        }).join('');
        selects += `<div class="online-pick-row"><span>${isCoop ? '角色 ' + (i + 1) : '第 ' + (i + 1) + ' 位'}</span>
            <select class="online-select" id="roomPick${i}" ${submitted ? 'disabled' : ''} onchange="roomSetDraftPick(${i}, this.value); roomUpdatePickOptions()">
                <option value="">${isCoop && i > 0 ? '留空（只上一人）' : '选择角色'}</option>${optionHtml}
            </select>
        </div>`;
    }
    const banNames = banned.length ? banned.map(roomRoleName).join('、') : '无';
    let stepText;
    let orderHint;
    if (isCoop) {
        stepText = '盲选 1-2 名角色，与队友共同上阵';
        orderHint = '，至少选 1 人';
    } else {
        stepText = '盲选 ' + total + ' 名角色';
        orderHint = total <= 1 ? '' : (isSimul ? '，同时上场，角色顺序不影响' : '，顺序即出场顺序');
    }
    return `
        ${banned.length ? `<div class="online-ban">本局禁用：<b>${banNames}</b></div>` : ''}
        <div class="online-step">${stepText}${orderHint}（其他人看不到你的选择）</div>
        <div class="online-picks">${selects}</div>
        <div class="room-ready-row">
            <span class="${submitted ? 'ready' : ''}">你：${submitted ? '已提交' : '未提交'}</span>
            <span>已选人 ${pickCount}/${seats.length}</span>
        </div>
        <div class="online-hint" id="onlineHint">${submitted ? '等待其他玩家提交阵容…' : '所有玩家提交后立即开始对局。'}</div>
        <button class="btn btn-primary" type="button" onclick="submitRoomPicks()" ${submitted ? 'disabled' : ''}>提交阵容</button>
    `;
}

function roomBattleHtml() {
    const mode = roomMode();
    let hint;
    if (mode === 'relay3') {
        hint = roomFormation() === 'relay'
            ? '先上第 1 位，阵亡后立即换下一位，直到一方无人。'
            : '双方 3 名角色同时上场，一方全灭判负。';
    } else if (mode === 'coop') {
        hint = '两名玩家同队防守 10 波敌军，第 5 / 10 波有 Boss；队友倒下后会自动救援。';
    } else {
        hint = '所有玩家各自为战，活到最后获胜。';
    }
    let coopInfo = '';
    if (mode === 'coop' && typeof coopState !== 'undefined' && coopState) {
        const alive = (typeof characters !== 'undefined' ? characters : []).filter(function (c) {
            return c.team === 'blue' && c.hp > 0;
        }).length;
        coopInfo = `<div class="room-coop-info">
            <span>波次 <b>${coopState.wave}/${COOP_TOTAL_WAVES}</b></span>
            <span>状态 <b>${coopState.phase === 'intermission' ? '休整' : '进攻中'}</b></span>
            <span>剩余敌军 <b>${alive}</b></span>
            <span>增益 <b>${coopState.buffName || '—'}</b></span>
        </div>`;
    }
    let lineup = '';
    if (roomLineups) {
        lineup = Object.keys(roomLineups).filter(function (side) {
            return (roomLineups[side] || []).length;
        }).map(function (side) {
            const names = roomLineups[side].map(roomRoleName).join('、');
            const label = mode === 'coop'
                ? (side === 'red' ? '玩家 1' : '玩家 2')
                : roomSeatLabel(side);
            return `<div class="live-lineup-row ${side}"><b>${label}</b><span>${names}</span></div>`;
        }).join('');
        if (lineup) lineup = `<div class="live-lineup"><div class="live-section-title">本局阵容</div>${lineup}</div>`;
    }
    return `
        ${lineup}
        <div class="online-step">${room.modeLabel || roomModeInfo().label}进行中</div>
        ${coopInfo}
        <div class="online-hint" id="onlineHint">${hint}</div>
        <div class="online-actions">
            <button class="btn btn-primary" type="button" onclick="skipRoomBattle()">跳过演算</button>
        </div>
    `;
}

function roomResultText() {
    const winner = (room && room.winner) || roomLastResult;
    if (winner === 'conflict') return '结果不一致';
    if (room && room.mode === 'coop') {
        if (winner === 'red') return '全队通关！';
        if (winner === 'blue') return '挑战失败';
        return '对局结束';
    }
    if (winner === 'draw') return '平局';
    if (!winner) return '对局结束';
    if (room && winner === room.you) return '你赢了！';
    return roomSeatLabel(winner) + '获胜';
}

function roomResultHtml() {
    const seats = roomSeats();
    const allReported = seats.every(function (s) { return roomSeatFlag(room && room.reported, s); });
    const isCoop = roomMode() === 'coop';
    return `
        <div class="online-score">${roomResultText()}</div>
        <div class="online-hint" id="onlineHint">${allReported
            ? (isCoop ? '本局结束，回到房间准备下一轮挑战。' : '本局结束，回到房间后双方准备即可开下一局。')
            : '等待其他玩家确认结果…'}</div>
        <div class="online-actions">
            <button class="btn btn-primary" type="button" onclick="backToRoomLobbyAndReady()" ${allReported ? '' : 'disabled'}>回到房间并准备</button>
            <button class="btn btn-ghost" type="button" onclick="backToRoomLobby()" ${allReported ? '' : 'disabled'}>只回房间</button>
            <button class="btn btn-ghost" type="button" onclick="copyRoomReport()">复制战报</button>
        </div>
        ${roomChatHtml()}
    `;
}

function escapeRoomAttr(text) {
    return String(text || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

// ===== 操作入口 =====
async function ensureRoomConnection() {
    const url = roomServerInputValue();
    if (roomSocket && roomSocket.readyState === 1 && roomServerUrlUsed === url) return;
    await connectRoomSocket(url);
    roomServerUrlUsed = url;
    // 连接成功后才持久化，避免被 URL 参数或手误污染下次启动。
    // 邀请链接带来的临时服务器（roomServerInviteUrl）只本次生效，不记住。
    if (url !== roomServerInviteUrl) localStorage.setItem(ROOM_SERVER_STORAGE, url);
}

async function quickMatch() {
    roomEnsureAudio();
    roomSetHint('正在连接房间服务器…');
    try {
        await ensureRoomConnection();
        resetRoomClientState();
        sendRoomMessage({ t: 'quick' });
        roomSetHint('正在匹配对手…');
    } catch (e) {
        roomSetHint(e.message || '连接失败');
        updateOnlineStatus();
    }
}

function setCreateVisibility(open) {
    roomCreateOpen = open !== false;
    const box = document.getElementById('roomCreateVisibility');
    if (!box) return;
    const buttons = box.querySelectorAll('[data-open]');
    for (let i = 0; i < buttons.length; i++) {
        const isOpen = buttons[i].getAttribute('data-open') === '1';
        buttons[i].classList.toggle('active', isOpen === roomCreateOpen);
    }
}

function setCreateMode(mode) {
    if (!ROOM_MODE_INFO[mode]) return;
    roomCreateMode = mode;
    const box = document.getElementById('roomCreateModes');
    if (box) {
        const buttons = box.querySelectorAll('[data-mode]');
        for (let i = 0; i < buttons.length; i++) {
            buttons[i].classList.toggle('active', buttons[i].getAttribute('data-mode') === mode);
        }
    }
    const ffaRow = document.getElementById('roomCreateFfa');
    if (ffaRow) ffaRow.style.display = mode === 'ffa' ? '' : 'none';
    const formationRow = document.getElementById('roomCreateFormation');
    if (formationRow) formationRow.style.display = mode === 'relay3' ? '' : 'none';
}

function setCreateFormation(formation) {
    roomCreateFormation = formation === 'simul' ? 'simul' : 'relay';
    const box = document.getElementById('roomCreateFormation');
    if (!box) return;
    const buttons = box.querySelectorAll('[data-formation]');
    for (let i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-formation') === roomCreateFormation);
    }
}

function setCreateFfaPlayers(value) {
    roomCreateFfaPlayers = value === 3 ? 3 : 4;
    const box = document.getElementById('roomCreateFfa');
    if (!box) return;
    const buttons = box.querySelectorAll('[data-ffa]');
    for (let i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', Number(buttons[i].getAttribute('data-ffa')) === roomCreateFfaPlayers);
    }
}

function toggleRoomVisibility() {
    if (!room || room.phase !== 'lobby' || room.host !== room.you) return;
    const next = !room.open;
    if (!sendRoomMessage({ t: 'settings', open: next })) return roomSetHint('连接已断开');
    roomSetHint(next ? '正在设为公开房间…' : '正在设为私密房间…');
}

function toggleRoomReady() {
    if (!room || room.phase !== 'lobby') return;
    const next = !roomSeatFlag(room.ready, room.you);
    if (!sendRoomMessage({ t: 'ready', ready: next })) return roomSetHint('连接已断开');
    roomSetHint(next ? '已准备，等待其他玩家…' : '已取消准备');
}

function toggleRoomSettings() {
    roomSettingsOpen = !roomSettingsOpen;
    renderRoomPanel();
}

function saveRoomSettings(patch) {
    if (!room || room.phase !== 'lobby' || room.host !== room.you) return;
    const msg = { t: 'settings' };
    Object.keys(patch || {}).forEach(function (key) { msg[key] = patch[key]; });
    if (!sendRoomMessage(msg)) return roomSetHint('连接已断开');
    roomSetHint('正在保存房间设置…');
}

function saveRoomNameNote() {
    const name = document.getElementById('roomNameInput');
    const note = document.getElementById('roomNoteInput');
    saveRoomSettings({ name: name ? name.value : '', note: note ? note.value : '' });
}

function roomPushChat(msg) {
    roomChatLog.push({ side: msg.side, label: msg.label || '玩家', text: msg.text || '' });
    if (roomChatLog.length > 20) roomChatLog.shift();
    const list = document.getElementById('roomChatList');
    if (list) list.innerHTML = roomChatLogHtml();
}

function sendQuickChat(key) {
    if (!room) return;
    sendRoomMessage({ t: 'chat', key: key });
}

async function createRoom() {
    roomEnsureAudio();
    roomSetHint('正在连接房间服务器…');
    try {
        await ensureRoomConnection();
        resetRoomClientState();
        sendRoomMessage({
            t: 'create',
            open: roomCreateOpen,
            mode: roomCreateMode,
            formation: roomCreateFormation,
            name: roomCreateName,
            maxPlayers: roomCreateFfaPlayers
        });
        roomSetHint('正在创建房间…');
    } catch (e) {
        roomSetHint(e.message || '连接失败');
        updateOnlineStatus();
    }
}

async function joinRoomWithCode(code) {
    roomEnsureAudio();
    roomSetHint('正在连接房间服务器…');
    try {
        await ensureRoomConnection();
        resetRoomClientState();
        sendRoomMessage({ t: 'join', code: code });
        roomSetHint('正在加入房间…');
    } catch (e) {
        roomSetHint(e.message || '连接失败');
        updateOnlineStatus();
    }
}

function joinRoom() {
    const input = document.getElementById('roomCodeInput');
    const code = (input ? input.value : '').trim().toUpperCase();
    if (code.length !== ROOM_CODE_LENGTH) {
        roomSetHint('请输入 5 位房间码');
        return;
    }
    joinRoomWithCode(code);
}

function submitRoomBan() {
    const select = document.getElementById('roomBanSelect');
    const role = select ? select.value : '';
    if (!role) return roomSetHint('请选择要禁用的角色');
    if (!sendRoomMessage({ t: 'ban', role: role })) return roomSetHint('连接已断开');
    roomSelf.ban = role;
    renderRoomPanel();
}

function roomUpdatePickOptions() {
    const total = roomPickCount();
    const selects = [];
    const chosen = [];
    for (let i = 0; i < total; i++) {
        const select = document.getElementById('roomPick' + i);
        selects.push(select);
        chosen.push(select ? select.value : '');
    }
    selects.forEach(function (select, index) {
        if (!select) return;
        for (let k = 0; k < select.options.length; k++) {
            const option = select.options[k];
            if (!option.value) continue;
            // 已被其他槽位选中的角色置灰，避免重复提交
            option.disabled = chosen.some(function (value, slot) {
                return slot !== index && value === option.value;
            });
        }
    });
}

function submitRoomPicks() {
    const picks = [];
    const total = roomPickCount();
    for (let i = 0; i < total; i++) {
        const select = document.getElementById('roomPick' + i);
        picks.push(select ? select.value : '');
    }
    let finalPicks;
    if (roomMode() === 'coop') {
        // 合作生存：至少 1 人，最多 2 人
        finalPicks = picks.filter(function (key) { return !!key; });
        if (!finalPicks.length) return roomSetHint('至少选择 1 名角色');
    } else {
        if (picks.some(function (key) { return !key; })) return roomSetHint('请选满 ' + total + ' 名角色');
        finalPicks = picks;
    }
    if (new Set(finalPicks).size !== finalPicks.length) return roomSetHint('角色不能重复');
    if (!sendRoomMessage({ t: 'picks', picks: finalPicks })) return roomSetHint('连接已断开');
    roomSelf.picks = finalPicks.slice();
    renderRoomPanel();
}

function copyRoomCode() {
    if (!room) return;
    roomCopyText(room.code, '房间码已复制');
}

function copyRoomInvite() {
    if (!room) return;
    let url = location.origin + location.pathname + '?room=' + room.code;
    if (roomServerUrlUsed) {
        try {
            if (new URL(roomServerUrlUsed).host !== location.host) {
                url += '&ws=' + encodeURIComponent(roomServerUrlUsed);
            }
        } catch (e) {}
    }
    roomCopyText(url, '邀请链接已复制');
}

function copyRoomReport() {
    if (!room) return;
    const lines = ['猎7班大乱斗 · 联机战报', '房间：' + room.code + '（' + (room.modeLabel || roomModeInfo().label) + '）'];
    if (roomLineups) {
        Object.keys(roomLineups).forEach(function (side) {
            const lineup = (roomLineups[side] || []).map(roomRoleName).join(' → ');
            if (lineup) lines.push(roomSeatLabel(side) + '：' + lineup);
        });
    }
    lines.push('结果：' + roomResultText());
    roomCopyText(lines.join('\n'), '战报已复制');
}

function skipRoomBattle() {
    if (!room || room.phase !== 'battle' || currentMode !== 'online' || gameOver) return;
    // 通知服务端广播给房间内所有玩家，大家同步快进
    if (!sendRoomMessage({ t: 'skip' })) return roomSetHint('连接已断开');
    roomSkipApply(room.you);
}

function roomSkipApply(side) {
    if (!room || currentMode !== 'online' || gameOver) return;
    if (playbackSpeed < 20) playbackSpeed = 60;
    if (side && room.you && side !== room.you) {
        roomSetHint('其他玩家跳过演算，已快进');
        roomNotify(roomSeatLabel(side) + ' 跳过了战斗演算');
    } else {
        roomSetHint('已跳过战斗演算');
        roomNotify('已跳过战斗演算');
    }
    updateOnlineStatus();
}

function backToRoomLobby() {
    if (!room) return;
    const over = document.getElementById('gameOverOverlay');
    if (over) over.style.display = 'none';
    if (!sendRoomMessage({ t: 'toLobby' })) return roomSetHint('连接已断开');
    roomSetHint('正在回到房间…');
}

// 结算后一键回房并自动准备下一局，减少重开时的手动点击
function backToRoomLobbyAndReady() {
    if (!room) return;
    roomAutoReadyPending = true;
    backToRoomLobby();
}

function returnToRoom() {
    const over = document.getElementById('gameOverOverlay');
    if (over) over.style.display = 'none';
    openRoomLobby();
}

// ===== 开局与结算 =====
function roomSetPlaybackSpeed(value) {
    playbackSpeed = value;
    const slider = document.getElementById('speedSlider');
    if (slider) slider.value = value;
    const label = document.getElementById('speedValue');
    if (label) label.textContent = value.toFixed(1) + 'x';
}

function startRoomRelay(msg) {
    if (!msg || !msg.lineups) return;
    const seats = Array.isArray(msg.seats) && msg.seats.length ? msg.seats.slice() : ['red', 'blue'];
    onlineRoomMode = msg.mode === 'coop' ? 'coop' : (msg.mode === 'ffa' ? 'ffa' : 'relay3');
    onlineFormation = msg.formation === 'simul' ? 'simul' : 'relay';
    onlineSeatTeams = seats.slice();
    roomLineups = {};
    seats.forEach(function (side) {
        roomLineups[side] = Array.isArray(msg.lineups[side]) ? msg.lineups[side].slice() : [];
    });
    roomLastResult = null;
    closeRoomOverlay();
    // 优先使用相对延时，避免两端系统时钟不一致导致开始时间错位
    const delay = typeof msg.startInMs === 'number'
        ? Math.max(0, msg.startInMs)
        : Math.max(0, (msg.startAt || Date.now()) - Date.now());
    roomNotify('对局即将开始');
    roomBeep(520, 0.1);
    roomBeep(780, 0.12, 0.14);
    if (roomStartTimer) clearTimeout(roomStartTimer);
    roomStartTimer = setTimeout(function () {
        roomStartTimer = null;
        if (currentMode !== 'online') return;
        selectionState.red = (roomLineups.red || []).slice();
        selectionState.blue = (roomLineups.blue || []).slice();
        selectionState.green = (roomLineups.green || []).slice();
        selectionState.yellow = (roomLineups.yellow || []).slice();
        roomSavedSpeed = playbackSpeed;
        roomSetPlaybackSpeed(1);
        suppressRecentRecord = false;
        const blueLabel = document.getElementById('blueTeamLabel');
        if (blueLabel) blueLabel.textContent = onlineRoomMode === 'coop' ? '敌军:' : '蓝方:';
        startGame(msg.seed);
        updateOnlineStatus();
    }, delay);
}

function notifyRoomMatchEnd(winner) {
    // 回放 / 对手已离开时没有可返回的房间
    if (!room) {
        const backBtn = document.getElementById('backToRoomBtn');
        if (backBtn) backBtn.style.display = 'none';
    }
    roomLastResult = ROOM_SEAT_LABELS[winner] ? winner : 'draw';
    if (room) room.phase = 'result';
    if (roomSavedSpeed !== null) {
        roomSetPlaybackSpeed(roomSavedSpeed);
        roomSavedSpeed = null;
    }
    sendRoomMessage({ t: 'matchEnd', winner: roomLastResult });
    updateOnlineStatus();
}

// ===== 启动参数 =====
function initRooms() {
    const params = new URLSearchParams(location.search);
    const code = (params.get('room') || '').trim().toUpperCase();
    const wantsOnline = params.get('online') === '1';
    if (!code && !wantsOnline) return;
    if (currentMode !== 'online' && typeof setMode === 'function') setMode('online');
    else openRoomLobby();
    if (roomServerQueryWarning) roomSetHint(roomServerQueryWarning);
    if (code) {
        roomPendingJoinCode = code;
        setTimeout(function () {
            if (!roomPendingJoinCode) return;
            joinRoomWithCode(roomPendingJoinCode);
            roomPendingJoinCode = null;
        }, 60);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(initRooms, 0); });
} else {
    setTimeout(initRooms, 0);
}
