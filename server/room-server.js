// Class7Fight 实时房间服务器
// - 静态托管上级目录（游戏页面）
// - /ws 提供两人房间：各 ban 1 → 盲选 3 → 车轮战
// - 只同步选人与种子，战斗由双方本地确定性模拟
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { EventEmitter } = require('events');

const PORT = parseInt(process.env.PORT, 10) || 8787;
const ROOT = path.resolve(__dirname, '..');
const ROOM_TTL_MS = 30 * 60 * 1000;
const MAX_MESSAGE_BYTES = 4096;
const RATE_LIMIT_PER_SEC = 20;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;
const ROLE_KEY_RE = /^[A-Z0-9_]{2,32}$/;
// WebSocket 来源校验：默认只允许同源；跨站部署用 ALLOWED_ORIGINS 显式放行
function normalizeOrigin(value) {
    if (!value) return '';
    try {
        const u = new URL(String(value));
        return u.protocol + '//' + u.host;
    } catch (e) {
        return '';
    }
}
function isSameOriginAsRequest(origin, req) {
    try {
        return new URL(origin).host.toLowerCase() === String(req.headers.host || '').toLowerCase();
    } catch (e) {
        return false;
    }
}
function isAllowedWebSocketOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return true;                       // 非浏览器客户端没有 Origin
    if (origin === 'null') return ALLOW_NULL_ORIGIN; // file:// / 沙箱 iframe
    const normalized = normalizeOrigin(origin);
    if (!normalized) return false;
    return ALLOWED_ORIGINS.has(normalized) || isSameOriginAsRequest(origin, req);
}
const ALLOWED_ORIGINS = new Set(
    String(process.env.ALLOWED_ORIGINS || '')
        .split(',')
        .map(function (s) { return normalizeOrigin(s.trim()); })
        .filter(Boolean)
);
const ALLOW_NULL_ORIGIN = process.env.ALLOW_NULL_ORIGIN === '1';
// 断线重连宽限期与资源上限
const RECONNECT_GRACE_MS = 30 * 1000;
const GRACE_SWEEP_MS = 5 * 1000;
const MAX_ROOMS = 200;
const MAX_CONNECTIONS = 500;
const MAX_CONNECTIONS_PER_IP = 8;
const MAX_ROOMS_PER_IP = 5;
const MAX_LOBBY_LIST = 50;
// 联机禁用的开发/测试单位；班草 / 坠培已转正，允许在联机选用
const DEV_ROLE_KEYS = new Set(['TEST']);

// 联机房间：席位、模式与快捷交流
const SEAT_IDS = ['red', 'blue', 'green', 'yellow'];
const SEAT_LABELS = { red: '红方', blue: '蓝方', green: '绿方', yellow: '黄方' };
const MODE_INFO = {
    relay3: { label: '3v3 对抗', maxPlayers: 2, picks: 3, bans: true },
    ffa: { label: '多人大乱斗', maxPlayers: 4, picks: 1, bans: false },
    coop: { label: '合作生存', maxPlayers: 2, picks: 2, bans: false }
};
const FORMATION_LABELS = { relay: '车轮战', simul: '同时上场' };
const QUICK_CHAT = {
    ready: '准备好了',
    wait: '等我一下',
    start: '快点开始吧',
    luck: '手下留情',
    gg: '打得好',
    again: '再来一局！'
};

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.mp4': 'video/mp4',
    '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8'
};

// 角色白名单：从页面角色表读取，避免维护第二份名单；读取失败时退化为黑名单校验
function loadRoleKeySet() {
    try {
        const file = path.join(ROOT, 'src', 'data', 'codex.js');
        const text = fs.readFileSync(file, 'utf8');
        const start = text.indexOf('const ROLE_LIST');
        if (start === -1) return null;
        const end = text.indexOf('];', start);
        if (end === -1) return null;
        const block = text.slice(start, end);
        const keys = new Set();
        const re = /key:\s*'([A-Z0-9_]+)'/g;
        let match;
        while ((match = re.exec(block))) keys.add(match[1]);
        return keys.size ? keys : null;
    } catch (e) {
        return null;
    }
}
const ROLE_KEYS = loadRoleKeySet();

// ===== HTTP 轮询传输 =====
// 部分网关会拦截带 Origin 头的 WebSocket 升级请求，这里提供等价的 HTTP 轮询通道，
// 把 open / send / recv / close 直接喂给同一套房间逻辑。
const POLL_IDLE_MS = 45 * 1000;
const POLL_MAX_QUEUE = 500;
const POLL_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const pollSessions = new Map();

function pollJson(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS'
    });
    res.end(body);
}

// 用 EventEmitter 模拟 WebSocket 接口，复用 wss 的连接处理逻辑
function createPollSession(id) {
    const session = { base: 0, queue: [], lastSeen: Date.now(), ws: null };
    const fakeWs = new EventEmitter();
    fakeWs.readyState = 1;
    fakeWs.isAlive = true;
    fakeWs.clientIp = 'poll:' + id;
    fakeWs.rateStart = 0;
    fakeWs.rateCount = 0;
    fakeWs.roomCode = null;
    fakeWs.side = null;
    fakeWs.ping = function () {};
    fakeWs.terminate = function () { fakeWs.close(1001); };
    fakeWs.send = function (data) {
        if (fakeWs.readyState !== 1) return;
        session.queue.push(String(data));
        if (session.queue.length > POLL_MAX_QUEUE) {
            const drop = session.queue.length - POLL_MAX_QUEUE;
            session.queue.splice(0, drop);
            session.base += drop;
        }
    };
    fakeWs.close = function (code) {
        if (fakeWs.readyState === 3) return;
        fakeWs.readyState = 3;
        fakeWs.emit('close', code || 1000, '');
    };
    session.ws = fakeWs;
    return session;
}

function handlePollRequest(req, res, pathname) {
    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Allow-Methods': 'POST, OPTIONS'
        });
        res.end();
        return;
    }
    if (req.method !== 'POST') {
        pollJson(res, 405, { error: 'method' });
        return;
    }
    const action = pathname.slice('/api/poll/'.length);
    const chunks = [];
    let received = 0;
    let aborted = false;
    req.on('data', function (chunk) {
        received += chunk.length;
        if (received > MAX_MESSAGE_BYTES + 1024) {
            aborted = true;
            pollJson(res, 413, { error: 'too large' });
            req.destroy();
            return;
        }
        chunks.push(chunk);
    });
    req.on('error', function () { /* 客户端中断，忽略 */ });
    req.on('end', function () {
        if (aborted) return;
        let body;
        try {
            body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        } catch (e) {
            pollJson(res, 400, { error: 'bad json' });
            return;
        }
        const id = body && typeof body.id === 'string' ? body.id : '';
        if (!POLL_ID_RE.test(id)) {
            pollJson(res, 400, { error: 'bad id' });
            return;
        }
        if (action === 'open') {
            if (pollSessions.size >= MAX_CONNECTIONS * 2) {
                pollJson(res, 503, { error: 'busy' });
                return;
            }
            const old = pollSessions.get(id);
            if (old) {
                old.ws.close(1000);
                pollSessions.delete(id);
            }
            const session = createPollSession(id);
            pollSessions.set(id, session);
            wss.emit('connection', session.ws, {
                headers: {},
                socket: { remoteAddress: session.ws.clientIp }
            });
            pollJson(res, 200, { ok: true });
            return;
        }
        const session = pollSessions.get(id);
        if (!session) {
            pollJson(res, 410, { error: 'expired' });
            return;
        }
        session.lastSeen = Date.now();
        if (action === 'send') {
            const data = typeof body.data === 'string' ? body.data : '';
            if (data.length > MAX_MESSAGE_BYTES) {
                pollJson(res, 413, { error: 'too large' });
                return;
            }
            session.ws.emit('message', Buffer.from(data));
            pollJson(res, 200, { ok: true });
            return;
        }
        if (action === 'recv') {
            const cursor = Number.isFinite(body.cursor) ? Math.max(0, Math.floor(body.cursor)) : 0;
            const from = Math.max(session.base, cursor);
            const skip = from - session.base;
            const messages = session.queue.slice(skip);
            session.queue = session.queue.slice(skip);
            session.base = from;
            pollJson(res, 200, {
                cursor: session.base + session.queue.length,
                messages: messages
            });
            return;
        }
        if (action === 'close') {
            session.ws.close(1000);
            pollSessions.delete(id);
            pollJson(res, 200, { ok: true });
            return;
        }
        pollJson(res, 404, { error: 'not found' });
    });
}

setInterval(function () {
    const now = Date.now();
    pollSessions.forEach(function (session, id) {
        if (now - session.lastSeen <= POLL_IDLE_MS) return;
        session.ws.close(1001);
        pollSessions.delete(id);
    });
}, 10 * 1000).unref();

// ===== 静态文件 =====
const server = http.createServer(function (req, res) {
    let pathname;
    try {
        pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch (e) {
        res.writeHead(400);
        res.end('Bad Request');
        return;
    }
    if (pathname.indexOf('/api/poll/') === 0) {
        handlePollRequest(req, res, pathname);
        return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
    }
    if (pathname === '/healthz') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('ok');
        return;
    }
    if (pathname === '/') pathname = '/index.html';
    const filePath = path.normalize(path.join(ROOT, pathname));
    if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }
    fs.stat(filePath, function (err, stat) {
        if (err || !stat.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not Found');
            return;
        }
        const ext = path.extname(filePath).toLowerCase();
        const etag = 'W/"' + stat.size.toString(16) + '-' + Math.floor(stat.mtimeMs).toString(16) + '"';
        const headers = {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Content-Length': stat.size,
            'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
            'ETag': etag,
            'Last-Modified': stat.mtime.toUTCString()
        };
        if (req.headers['if-none-match'] === etag) {
            delete headers['Content-Length'];
            res.writeHead(304, headers);
            res.end();
            return;
        }
        res.writeHead(200, headers);
        if (req.method === 'HEAD') {
            res.end();
            return;
        }
        fs.createReadStream(filePath).pipe(res);
    });
});

// ===== 房间状态 =====
const rooms = new Map();
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', function (req, socket, head) {
    if (!isAllowedWebSocketOrigin(req)) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
        socket.destroy();
        return;
    }
    let pathname;
    try {
        pathname = new URL(req.url, 'http://localhost').pathname;
    } catch (e) {
        socket.destroy();
        return;
    }
    if (pathname !== '/ws') {
        socket.destroy();
        return;
    }
    wss.handleUpgrade(req, socket, head, function (ws) {
        wss.emit('connection', ws, req);
    });
});

function makeRoomCode() {
    for (let attempt = 0; attempt < 50; attempt++) {
        let code = '';
        for (let i = 0; i < CODE_LENGTH; i++) {
            code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
        }
        if (!rooms.has(code)) return code;
    }
    return 'R' + Date.now().toString(36).toUpperCase().slice(-4);
}

function makeToken() {
    return crypto.randomBytes(16).toString('hex');
}

function freshSeatMap(value) {
    const out = {};
    SEAT_IDS.forEach(function (side) { out[side] = value; });
    return out;
}

function createRoom(ip) {
    return {
        code: makeRoomCode(),
        ip: ip || '',
        open: false,
        quick: false,
        mode: 'relay3',
        maxPlayers: 2,
        formation: 'relay',
        name: '',
        note: '',
        sockets: freshSeatMap(null),
        tokens: freshSeatMap(null),
        offlineSince: freshSeatMap(0),
        ready: freshSeatMap(false),
        bans: freshSeatMap(null),
        picks: freshSeatMap(null),
        reports: freshSeatMap(null),
        phase: 'lobby',
        seed: null,
        winner: null,
        createdAt: Date.now(),
        lastActivity: Date.now()
    };
}

function send(ws, message) {
    if (!ws || ws.readyState !== 1) return;
    try {
        ws.send(JSON.stringify(message));
    } catch (e) { /* ignore */ }
}

function sendError(ws, message) {
    send(ws, { t: 'error', message: message });
}

function bansRevealed(room) {
    return room.phase === 'pick' || room.phase === 'battle' || room.phase === 'result';
}

function seatsOf(room) {
    return SEAT_IDS.slice(0, room.maxPlayers);
}

function roomSnapshot(room, side) {
    const seats = seatsOf(room);
    const players = {};
    const ready = {};
    const offline = {};
    const submittedBans = {};
    const submittedPicks = {};
    const reported = {};
    seats.forEach(function (seat) {
        players[seat] = !!room.sockets[seat];
        ready[seat] = !!room.ready[seat];
        offline[seat] = !!room.offlineSince[seat];
        submittedBans[seat] = !!room.bans[seat];
        submittedPicks[seat] = !!room.picks[seat];
        reported[seat] = !!room.reports[seat];
    });
    return {
        t: 'room',
        code: room.code,
        you: side,
        host: 'red',
        phase: room.phase,
        mode: room.mode,
        modeLabel: (MODE_INFO[room.mode] || MODE_INFO.relay3).label,
        formation: room.formation,
        formationLabel: FORMATION_LABELS[room.formation] || FORMATION_LABELS.relay,
        maxPlayers: room.maxPlayers,
        seats: seats,
        players: players,
        ready: ready,
        offline: offline,
        token: room.tokens[side] || null,
        open: !!room.open,
        quick: !!room.quick,
        name: room.name || '',
        note: room.note || '',
        submittedBans: submittedBans,
        submittedPicks: submittedPicks,
        bans: bansRevealed(room) ? seats.map(function (s) { return room.bans[s]; }).filter(Boolean) : [],
        reported: reported,
        winner: room.winner || null
    };
}

function broadcastRoom(room) {
    SEAT_IDS.forEach(function (side) {
        send(room.sockets[side], roomSnapshot(room, side));
    });
}

function broadcastStart(room) {
    const startInMs = 1200;
    const seats = seatsOf(room);
    const lineups = {};
    seats.forEach(function (side) {
        lineups[side] = (room.picks[side] || []).slice();
    });
    const message = {
        t: 'start',
        seed: room.seed,
        startInMs: startInMs,
        startAt: Date.now() + startInMs,
        mode: room.mode,
        formation: room.formation,
        seats: seats,
        lineups: lineups,
        bans: seats.map(function (s) { return room.bans[s]; }).filter(Boolean)
    };
    seats.forEach(function (side) {
        send(room.sockets[side], message);
    });
}

function roomOf(ws) {
    if (!ws.roomCode) return null;
    return rooms.get(ws.roomCode) || null;
}

function destroyRoom(room, notifyOther) {
    rooms.delete(room.code);
    const remaining = SEAT_IDS.map(function (side) { return room.sockets[side]; }).filter(Boolean);
    SEAT_IDS.forEach(function (side) {
        const socket = room.sockets[side];
        if (socket) {
            socket.roomCode = null;
            socket.side = null;
        }
        room.sockets[side] = null;
    });
    if (notifyOther) {
        remaining.forEach(function (socket) {
            send(socket, { t: 'opponentLeft' });
        });
    }
}

// immediate=true 表示主动离开房间；否则只标记掉线，保留宽限期供重连
function detachRoom(ws, immediate) {
    const room = roomOf(ws);
    if (!room) {
        ws.roomCode = null;
        ws.side = null;
        return;
    }
    const side = ws.side;
    room.sockets[side] = null;
    ws.roomCode = null;
    ws.side = null;
    if (immediate) {
        destroyRoom(room, true);
        return;
    }
    room.offlineSince[side] = Date.now();
    room.lastActivity = Date.now();
    broadcastRoom(room);
}

function roomExpired(room, now) {
    return SEAT_IDS.some(function (side) {
        return room.offlineSince[side] && now - room.offlineSince[side] >= RECONNECT_GRACE_MS;
    });
}

function countRoomsByIp(ip) {
    let count = 0;
    rooms.forEach(function (room) {
        if (room.ip === ip) count++;
    });
    return count;
}

function occupiedSeats(room) {
    return seatsOf(room).filter(function (side) { return !!room.sockets[side]; });
}

function freeSeat(room) {
    // 已有令牌的席位属于掉线玩家，保留给重连，不再分给新玩家
    return seatsOf(room).filter(function (side) {
        return !room.sockets[side] && !room.tokens[side];
    })[0] || null;
}

function allSeated(room) {
    return seatsOf(room).every(function (side) { return !!room.sockets[side]; });
}

function allReady(room) {
    return seatsOf(room).every(function (side) {
        return !!room.sockets[side] && room.ready[side];
    });
}

function resetRoundState(room) {
    SEAT_IDS.forEach(function (side) {
        room.bans[side] = null;
        room.picks[side] = null;
        room.reports[side] = null;
    });
    room.seed = null;
    room.winner = null;
    room.skipCooldownUntil = 0;
}

function seatPlayer(ws, room, side) {
    if (!room.tokens[side]) room.tokens[side] = makeToken();
    room.sockets[side] = ws;
    ws.roomCode = room.code;
    ws.side = side;
    room.offlineSince[side] = 0;
    room.ready[side] = false;
    // 满员后自动从大厅下架；大乱斗未满时仍可被发现
    if (seatsOf(room).every(function (seat) { return !!room.sockets[seat]; })) room.open = false;
    room.lastActivity = Date.now();
    broadcastRoom(room);
}

function beginRound(room) {
    resetRoundState(room);
    room.phase = MODE_INFO[room.mode].bans ? 'ban' : 'pick';
    room.lastActivity = Date.now();
    broadcastRoom(room);
}

function findOpenRoom() {
    const candidates = [];
    rooms.forEach(function (room) {
        if (room.mode !== 'relay3') return;
        // 快速匹配只进标准车轮战，避免默认预期之外的同时上场
        if (room.formation !== 'relay') return;
        if (!room.open || room.phase !== 'lobby') return;
        if (!room.sockets.red || !freeSeat(room)) return;
        candidates.push(room);
    });
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
}

function isRoleKey(value) {
    if (typeof value !== 'string' || !ROLE_KEY_RE.test(value)) return false;
    if (DEV_ROLE_KEYS.has(value)) return false;
    return !ROLE_KEYS || ROLE_KEYS.has(value);
}

function cleanText(value, max) {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
}

function allowMessage(ws) {
    const now = Date.now();
    if (!ws.rateStart || now - ws.rateStart > 1000) {
        ws.rateStart = now;
        ws.rateCount = 0;
    }
    ws.rateCount++;
    return ws.rateCount <= RATE_LIMIT_PER_SEC;
}

function handleMessage(ws, msg) {
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;

    if (msg.t === 'create') {
        if (ws.roomCode) return sendError(ws, '你已经在一个房间里');
        if (rooms.size >= MAX_ROOMS) return sendError(ws, '房间数量已达上限，请稍后再试');
        if (countRoomsByIp(ws.clientIp) >= MAX_ROOMS_PER_IP) return sendError(ws, '创建房间过于频繁，请稍后再试');
        const mode = (typeof msg.mode === 'string' && MODE_INFO[msg.mode]) ? msg.mode : 'relay3';
        const room = createRoom(ws.clientIp);
        room.mode = mode;
        room.maxPlayers = mode === 'ffa' ? (msg.maxPlayers === 3 ? 3 : 4) : MODE_INFO[mode].maxPlayers;
        room.formation = (mode === 'relay3' && msg.formation === 'simul') ? 'simul' : 'relay';
        room.open = msg.open !== false;
        room.name = cleanText(msg.name, 20);
        room.tokens.red = makeToken();
        room.sockets.red = ws;
        ws.roomCode = room.code;
        ws.side = 'red';
        rooms.set(room.code, room);
        broadcastRoom(room);
        return;
    }

    // 快速匹配：优先加入等待中的公开 3v3 车轮战房间，没有则创建公开房间等待
    if (msg.t === 'quick') {
        if (ws.roomCode) return sendError(ws, '你已经在一个房间里');
        const target = findOpenRoom();
        if (target) {
            seatPlayer(ws, target, freeSeat(target));
            return;
        }
        if (rooms.size >= MAX_ROOMS) return sendError(ws, '房间数量已达上限，请稍后再试');
        if (countRoomsByIp(ws.clientIp) >= MAX_ROOMS_PER_IP) return sendError(ws, '匹配过于频繁，请稍后再试');
        const room = createRoom(ws.clientIp);
        room.open = true;
        room.quick = true;
        room.tokens.red = makeToken();
        room.sockets.red = ws;
        ws.roomCode = room.code;
        ws.side = 'red';
        rooms.set(room.code, room);
        broadcastRoom(room);
        return;
    }

    // 大厅列表：返回公开、等待中且仍有空位的房间
    if (msg.t === 'rooms') {
        const items = [];
        rooms.forEach(function (room) {
            if (items.length >= MAX_LOBBY_LIST) return;
            if (!room.open || room.phase !== 'lobby') return;
            if (!room.sockets.red || !freeSeat(room)) return;
            items.push({
                code: room.code,
                ageSec: Math.max(0, Math.floor((Date.now() - room.createdAt) / 1000)),
                name: room.name || '',
                mode: room.mode,
                modeLabel: (MODE_INFO[room.mode] || MODE_INFO.relay3).label,
                formationLabel: FORMATION_LABELS[room.formation] || FORMATION_LABELS.relay,
                players: occupiedSeats(room).length,
                maxPlayers: room.maxPlayers
            });
        });
        items.sort(function (a, b) { return b.ageSec - a.ageSec; });
        send(ws, { t: 'rooms', items: items });
        return;
    }

    // 断线重连：用创建/加入时下发的席位令牌恢复原座位
    if (msg.t === 'rejoin') {
        if (ws.roomCode) return sendError(ws, '你已经在一个房间里');
        const code = String(msg.code || '').trim().toUpperCase();
        const token = typeof msg.token === 'string' ? msg.token : '';
        if (code.length !== CODE_LENGTH || !token) return sendError(ws, '重连信息无效');
        const room = rooms.get(code);
        if (!room) return sendError(ws, '房间已结束');
        const side = SEAT_IDS.filter(function (seat) { return room.tokens[seat] === token; })[0];
        if (!side) return sendError(ws, '重连信息无效');
        if (room.sockets[side]) return sendError(ws, '该席位已在线');
        room.sockets[side] = ws;
        ws.roomCode = room.code;
        ws.side = side;
        room.offlineSince[side] = 0;
        room.lastActivity = Date.now();
        broadcastRoom(room);
        return;
    }

    if (msg.t === 'join') {
        if (ws.roomCode) return sendError(ws, '你已经在一个房间里');
        const code = String(msg.code || '').trim().toUpperCase();
        if (code.length !== CODE_LENGTH) return sendError(ws, '房间码应为 5 位');
        const room = rooms.get(code);
        if (!room) return sendError(ws, '房间不存在或已结束');
        if (room.phase !== 'lobby') return sendError(ws, '该房间已经开始，无法加入');
        const seat = freeSeat(room);
        if (!seat) return sendError(ws, '房间已满');
        seatPlayer(ws, room, seat);
        return;
    }

    const room = roomOf(ws);
    if (!room) return sendError(ws, '你还没有加入房间');
    const side = ws.side;

    // 等待房间内修改设置（模式 / 人数 / 公开 / 房间名与备注），仅房主且开局前有效
    // visibility 为旧客户端的公开开关消息，等价于只修改 open
    if (msg.t === 'settings' || msg.t === 'visibility') {
        if (side !== 'red') return sendError(ws, '只有房主可以修改房间设置');
        if (room.phase !== 'lobby') return sendError(ws, '开局后无法修改房间设置');
        let mode = room.mode;
        if (msg.t === 'settings' && typeof msg.mode === 'string') {
            if (!MODE_INFO[msg.mode]) return sendError(ws, '未知房间模式');
            mode = msg.mode;
        }
        let maxPlayers = room.maxPlayers;
        if (mode === 'ffa') {
            if (msg.t === 'settings' && msg.maxPlayers !== undefined) {
                if (msg.maxPlayers !== 3 && msg.maxPlayers !== 4) return sendError(ws, '大乱斗人数只能为 3 或 4');
                maxPlayers = msg.maxPlayers;
            } else if (room.mode !== 'ffa') {
                maxPlayers = MODE_INFO.ffa.maxPlayers;
            }
        } else {
            maxPlayers = MODE_INFO[mode].maxPlayers;
        }
        if (occupiedSeats(room).some(function (seat) { return SEAT_IDS.indexOf(seat) >= maxPlayers; })) {
            return sendError(ws, '当前人数超过新模式上限，无法切换');
        }
        if (mode !== room.mode) {
            room.mode = mode;
            SEAT_IDS.forEach(function (seat) { room.ready[seat] = false; });
        }
        room.maxPlayers = maxPlayers;
        if (mode === 'relay3' && msg.t === 'settings' && msg.formation !== undefined) {
            const formation = msg.formation === 'simul' ? 'simul' : 'relay';
            if (formation !== room.formation) {
                room.formation = formation;
                SEAT_IDS.forEach(function (seat) { room.ready[seat] = false; });
            }
        }
        if (mode === 'ffa') room.formation = 'relay';
        if (msg.open !== undefined) room.open = !!msg.open;
        if (msg.name !== undefined) room.name = cleanText(msg.name, 20);
        if (msg.note !== undefined) room.note = cleanText(msg.note, 80);
        room.lastActivity = Date.now();
        broadcastRoom(room);
        return;
    }

    // 准备 / 取消准备：全部席位到齐且全部准备后自动开局
    if (msg.t === 'ready') {
        if (room.phase !== 'lobby') return sendError(ws, '当前不能修改准备状态');
        room.ready[side] = !!msg.ready;
        room.lastActivity = Date.now();
        if (allSeated(room) && allReady(room)) {
            beginRound(room);
            return;
        }
        broadcastRoom(room);
        return;
    }

    // 房间内快捷交流：只允许预设短语，避免自由文本与刷屏
    if (msg.t === 'chat') {
        const text = QUICK_CHAT[String(msg.key || '')];
        if (!text) return sendError(ws, '无效的快捷消息');
        const now = Date.now();
        if (ws.lastChatAt && now - ws.lastChatAt < 900) return;
        ws.lastChatAt = now;
        room.lastActivity = now;
        const payload = { t: 'chat', side: side, label: SEAT_LABELS[side], text: text, at: now };
        SEAT_IDS.forEach(function (seat) { send(room.sockets[seat], payload); });
        return;
    }

    if (msg.t === 'ban') {
        if (!MODE_INFO[room.mode].bans) return sendError(ws, '当前模式没有禁用阶段');
        if (room.phase !== 'ban') return sendError(ws, '当前不是禁用阶段');
        if (room.bans[side]) return sendError(ws, '你已经提交过禁用了');
        if (!isRoleKey(msg.role)) return sendError(ws, '无效角色');
        room.bans[side] = msg.role;
        room.lastActivity = Date.now();
        if (seatsOf(room).every(function (seat) { return !!room.bans[seat]; })) room.phase = 'pick';
        broadcastRoom(room);
        return;
    }

    if (msg.t === 'picks') {
        if (room.phase !== 'pick') return sendError(ws, '当前不是选人阶段');
        if (room.picks[side]) return sendError(ws, '你已经提交过阵容了');
        const count = MODE_INFO[room.mode].picks;
        const picks = Array.isArray(msg.picks) ? msg.picks.map(String) : [];
        // 合作生存允许每人只带 1 人上阵
        const minCount = room.mode === 'coop' ? 1 : count;
        if (picks.length < minCount || picks.length > count) {
            return sendError(ws, room.mode === 'coop' ? '需要选择 1-2 名角色' : '需要选择 ' + count + ' 名角色');
        }
        if (new Set(picks).size !== picks.length) return sendError(ws, '同一方不能选择重复角色');
        const bans = seatsOf(room).map(function (seat) { return room.bans[seat]; }).filter(Boolean);
        for (const key of picks) {
            if (!isRoleKey(key)) return sendError(ws, '无效角色');
            if (bans.indexOf(key) !== -1) return sendError(ws, '不能选择被禁用的角色');
        }
        room.picks[side] = picks;
        room.lastActivity = Date.now();
        if (seatsOf(room).every(function (seat) { return !!room.picks[seat]; })) {
            room.seed = crypto.randomBytes(4).readUInt32BE(0) || 1;
            room.phase = 'battle';
            broadcastStart(room);
        }
        broadcastRoom(room);
        return;
    }

    if (msg.t === 'matchEnd') {
        if (room.phase !== 'battle' && room.phase !== 'result') return;
        const seats = seatsOf(room);
        if (msg.winner !== 'draw' && seats.indexOf(msg.winner) === -1) return sendError(ws, '无效的结算结果');
        // 每个席位只接受一次上报，防止结算后重复提交篡改房间结果
        if (room.reports[side]) return sendError(ws, '你已经提交过本局结果');
        room.reports[side] = msg.winner;
        room.phase = 'result';
        room.lastActivity = Date.now();
        // 只有全员上报后才裁定胜负：一致则采用，分歧标记冲突。
        // 未齐时 room.winner 保持 null —— 不把先到者的单方结果当成房间结果广播给对手
        // （否则先上报的客户端可以单方面决定显示结果）；客户端此时显示自己本地模拟的结果。
        const values = seats.map(function (seat) { return room.reports[seat]; });
        if (values.every(Boolean)) {
            room.winner = values.every(function (v) { return v === values[0]; }) ? values[0] : 'conflict';
        }
        broadcastRoom(room);
        return;
    }

    // 结算后回到同一房间，保留席位与房间码，双方重新准备即可开下一局
    if (msg.t === 'toLobby') {
        if (room.phase !== 'result') return;
        if (!seatsOf(room).every(function (seat) { return !!room.reports[seat]; })) {
            return sendError(ws, '等待其他玩家确认结果');
        }
        room.phase = 'lobby';
        resetRoundState(room);
        SEAT_IDS.forEach(function (seat) { room.ready[seat] = false; });
        room.lastActivity = Date.now();
        broadcastRoom(room);
        return;
    }

    // 任意玩家发起跳过演算，通知房间内所有玩家一起快进
    if (msg.t === 'skip') {
        if (room.phase !== 'battle') return;
        const now = Date.now();
        if (room.skipCooldownUntil && now < room.skipCooldownUntil) return;
        room.skipCooldownUntil = now + 1500;
        SEAT_IDS.forEach(function (seat) {
            send(room.sockets[seat], { t: 'skip', side: side });
        });
        return;
    }

    if (msg.t === 'leave') {
        detachRoom(ws, true);
        send(ws, { t: 'left' });
        return;
    }
}

const ipConnections = new Map();

wss.on('connection', function (ws, req) {
    const ip = (req && req.socket && req.socket.remoteAddress) || 'unknown';
    ws.clientIp = ip;
    const current = ipConnections.get(ip) || 0;
    if (current >= MAX_CONNECTIONS_PER_IP || wss.clients.size > MAX_CONNECTIONS) {
        ws.close(1013, 'server busy');
        return;
    }
    ipConnections.set(ip, current + 1);
    ws.on('close', function () {
        const count = ipConnections.get(ip) || 0;
        if (count <= 1) ipConnections.delete(ip);
        else ipConnections.set(ip, count - 1);
    });
    ws.isAlive = true;
    ws.on('pong', function () { ws.isAlive = true; });
    ws.on('message', function (data) {
        if (data && data.length > MAX_MESSAGE_BYTES) {
            sendError(ws, '消息过大');
            return;
        }
        if (!allowMessage(ws)) return;
        let msg;
        try {
            msg = JSON.parse(data.toString());
        } catch (e) {
            return;
        }
        try {
            handleMessage(ws, msg);
        } catch (e) {
            sendError(ws, '服务器处理消息失败');
        }
    });
    ws.on('close', function () { detachRoom(ws, false); });
    ws.on('error', function () { detachRoom(ws, false); });
});

const heartbeat = setInterval(function () {
    wss.clients.forEach(function (ws) {
        if (ws.isAlive === false) return ws.terminate();
        ws.isAlive = false;
        ws.ping();
    });
}, 30000);
heartbeat.unref();

// 掉线宽限期到期：解散房间并通知仍在线的对手
setInterval(function () {
    const now = Date.now();
    rooms.forEach(function (room) {
        if (roomExpired(room, now)) destroyRoom(room, true);
    });
}, GRACE_SWEEP_MS).unref();

setInterval(function () {
    const now = Date.now();
    rooms.forEach(function (room) {
        if (now - room.lastActivity <= ROOM_TTL_MS) return;
        destroyRoom(room, true);
    });
}, 10 * 60 * 1000).unref();

server.listen(PORT, '0.0.0.0', function () {
    console.log('Class7Fight room server listening on http://0.0.0.0:' + PORT);
});
