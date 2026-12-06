// 图鉴技能演示场景：game.html?demo=1 与图鉴页共用
// quiet：把对应冷却时间戳设为 Infinity（等价于「其他技能冷却调到最大」）
// ready：把对应冷却时间戳提前（演示技能一开局即可释放）
const DEMO_SCENARIOS = {
    GUITOU: {
        skills: [
            {
                id: 'laser', label: '激光开火', holdDistance: 190,
                ready: ['lastChargeTime'],
                setup: function (unit) { unit.chargeLevel = 10; }
            },
            {
                id: 'charge', label: '蓄力挂挡', holdDistance: 190,
                ready: ['lastChargeTime'],
                setup: function (unit) {
                    unit.chargeLevel = 1;
                    unit.chargeInterval = 800;
                }
            }
        ]
    },
    BAIDAN: {
        skills: [
            {
                id: 'attack', label: '散射弹幕', holdDistance: 180,
                quiet: ['lastCollisionTime'],
                ready: ['lastAttackTime']
            }
        ]
    },
    BAIDANGOD: {
        skills: [
            {
                id: 'scatter', label: '扇形散射', holdDistance: 180,
                quiet: ['lastBurgerTime'],
                ready: ['lastAttackTime'],
                setup: function (unit) {
                    unit.attackInterval = 2600;
                    unit.pickAttackAction = function () { return 'scatter'; };
                }
            },
            {
                id: 'charged', label: '蓄力重击', holdDistance: 180,
                quiet: ['lastBurgerTime'],
                ready: ['lastAttackTime'],
                setup: function (unit) {
                    unit.attackInterval = 2800;
                    unit.pickAttackAction = function () { return 'charged'; };
                }
            },
            {
                id: 'dust', label: '彩色粉笔灰', holdDistance: 180,
                quiet: ['lastBurgerTime'],
                ready: ['lastAttackTime'],
                setup: function (unit) {
                    unit.attackInterval = 3200;
                    unit.pickAttackAction = function () { return 'dust'; };
                }
            }
        ]
    },
    MAONAI: {
        skills: [
            {
                id: 'claw', label: '扇形爪击', holdDistance: 80,
                ready: ['lastAttackTime']
            }
        ]
    },
    MAONAI_FIST: {
        skills: [
            {
                id: 'fist', label: '猫猫拳', holdDistance: 80,
                ready: ['lastFistTime']
            }
        ]
    },
    WAHAHA: {
        skills: [
            {
                id: 'attack', label: '单词卡', holdDistance: 180,
                quiet: ['lastPaperTime', 'lastDictationTime', 'lastWorkTime', 'lastAccuseTime'],
                ready: ['lastAttackTime']
            },
            {
                id: 'paper', label: '以旧换新', holdDistance: 180,
                selfStartHp: 450,
                quiet: ['lastAttackTime', 'lastDictationTime', 'lastWorkTime', 'lastAccuseTime'],
                ready: ['lastPaperTime'],
                setup: function (unit) { unit.paperInterval = 2800; }
            },
            {
                id: 'dictation', label: '听写订正', holdDistance: 180,
                quiet: ['lastAttackTime', 'lastPaperTime', 'lastWorkTime', 'lastAccuseTime'],
                ready: ['lastDictationTime'],
                setup: function (unit) { unit.dictationCooldown = 7000; }
            },
            {
                id: 'work', label: '抓人干活', holdDistance: 180,
                quiet: ['lastAttackTime', 'lastPaperTime', 'lastDictationTime', 'lastAccuseTime'],
                ready: ['lastWorkTime'],
                setup: function (unit) { unit.workCooldown = 7000; }
            },
            {
                id: 'accuse', label: '污蔑讲话', holdDistance: 180,
                quiet: ['lastAttackTime', 'lastPaperTime', 'lastDictationTime', 'lastWorkTime'],
                ready: ['lastAccuseTime'],
                setup: function (unit) { unit.accuseCooldown = 9000; }
            },
            {
                // 被动「以旧换新 / 批改中」搭配主动「单词卡」
                id: 'papercard', label: '换单 + 单词卡', holdDistance: 180, selfStartHp: 450,
                quiet: ['lastDictationTime', 'lastWorkTime', 'lastAccuseTime'],
                ready: ['lastPaperTime', 'lastAttackTime'],
                setup: function (unit) { unit.paperInterval = 3500; }
            }
        ]
    },
    SHIWANG: {
        // 卖血角色：演示期间多次自损，给足血量避免中途阵亡
        selfHp: 3000,
        skills: [
            {
                id: 'claw', label: '爪击流血', holdDistance: 55,
                quiet: ['lastBallTime', 'lastRoarTime', 'lastDashTime'],
                ready: ['lastMeleeTime']
            },
            {
                id: 'ball', label: '实心球', holdDistance: 190,
                quiet: ['lastMeleeTime', 'lastRoarTime', 'lastDashTime'],
                ready: ['lastBallTime']
            },
            {
                id: 'dash', label: '冲锋突进', holdDistance: 200, startDistance: 110,
                quiet: ['lastMeleeTime', 'lastBallTime', 'lastRoarTime'],
                ready: ['lastDashTime'],
                setup: function (unit) { unit.dashCooldown = 3500; }
            },
            {
                id: 'roar', label: '咆哮卖血', holdDistance: 180,
                quiet: ['lastMeleeTime', 'lastBallTime', 'lastDashTime'],
                ready: ['lastRoarTime'],
                setup: function (unit) { unit.roarInterval = 3500; }
            },
            {
                // 被动「血性」搭配主动「咆哮 + 爪击」，直观看到自损后的增伤
                id: 'bloodclaw', label: '血性 + 爪击', holdDistance: 55, startDistance: 55,
                quiet: ['lastBallTime', 'lastDashTime'],
                ready: ['lastRoarTime', 'lastMeleeTime'],
                setup: function (unit) { unit.roarInterval = 3500; }
            }
        ]
    },
    SHUANGSHENG: {
        // 双生·猫日：同时生成猫奶 + 刘川川
        selfHp: 500,
        selfStartHp: 300,
        skills: [
            {
                // 被动「双生羁绊」搭配主动「爪击」
                id: 'bondclaw', label: '羁绊回血 + 爪击', holdDistance: 80, startDistance: 80,
                quiet: ['lastSmallDashTime'],
                ready: ['lastAttackTime'],
                setup: function (unit) {
                    const partner = characters.find(function (c) {
                        return c !== unit && c.team === unit.team && c.hp > 0;
                    });
                    if (partner) {
                        partner.maxHp = 500;
                        partner.hp = 300;
                        partner.lastAttackTime = Infinity;   // 只演示猫奶爪击，刘川川只负责羁绊回血
                    }
                }
            }
        ]
    },
    ROACHKING: {
        // 只演示撒卵：攻击全部压掉，让观众看清卵 → 踩中 / 孵化小蟑螂
        skills: [
            {
                id: 'egg', label: '撒卵 + 孵化', holdDistance: 220,
                quiet: ['lastMeleeTime', 'lastSpitTime'],
                ready: ['lastEggTime'],
                setup: function (unit) {
                    unit.eggDropInterval = 1200;
                    unit.eggLife = 4;
                    unit.maxEggs = 3;
                }
            }
        ]
    },
    // ===== 以下为补齐图鉴演示：每名角色至少有一个可点的技能演示 =====
    HEIDAN: {
        skills: [
            { id: 'charge', label: '冲撞', holdDistance: 120, ready: ['lastAttackTime'] }
        ]
    },
    SHINIAN: {
        skills: [
            { id: 'attack', label: '记忆攻击', holdDistance: 170, ready: ['lastAttackTime'] },
            { id: 'fragment', label: '记忆碎片', holdDistance: 190, ready: ['lastFragmentTime'] }
        ]
    },
    ERSHI: {
        skills: [
            { id: 'slam', label: '独立20', holdDistance: 90, ready: ['lastSlamTime'] }
        ]
    },
    LIUCHUANCHUAN: {
        skills: [
            { id: 'attack', label: '脏话弹幕', holdDistance: 170, ready: ['lastAttackTime'] }
        ]
    },
    LIUWANG_BAOZIHAN: {
        skills: [
            { id: 'spore', label: '孢子领域', holdDistance: 160, ready: ['lastSporeTime'] }
        ]
    },
    MABA: {
        skills: [
            { id: 'split', label: '产子', holdDistance: 180, ready: ['lastSplitTime'] },
            { id: 'charge', label: '冲撞', holdDistance: 150, ready: ['lastAttackTime'] }
        ]
    },
    HEZIHAN: {
        skills: [
            { id: 'attack', label: '连击盒子', holdDistance: 170, ready: ['lastAttackTime'] }
        ]
    },
    DIKE: {
        skills: [
            { id: 'type', label: '敲代码', holdDistance: 180, ready: ['lastTypeTime'] }
        ]
    },
    WENSHI: {
        skills: [
            { id: 'whistle', label: '吹哨', holdDistance: 170, ready: ['lastWhistleTime'] },
            { id: 'punish', label: '罚跑', holdDistance: 170, ready: ['lastPunishTime'] }
        ]
    },
    SHIBING: {
        skills: [
            { id: 'assault', label: '突击', holdDistance: 120, ready: ['lastAssaultTime'] }
        ]
    },
    NIGE: {
        skills: [
            { id: 'attack', label: '军团攻击', holdDistance: 120, ready: ['lastAttackTime'] }
        ]
    },
    MOFANGZHE: {
        skills: [
            { id: 'transform', label: '变身', holdDistance: 160, ready: ['lastTransformTime'] }
        ]
    },
    PO9: {
        skills: [
            { id: 'attack', label: '磷火攻击', holdDistance: 120, ready: ['lastAttackTime'] }
        ]
    },
    LIBERTY: {
        skills: [
            { id: 'borrow', label: '借用攻击', holdDistance: 170, ready: ['lastAttackCastTime'] },
            { id: 'skill', label: '借用技能', holdDistance: 170, ready: ['lastSkillCastTime'] }
        ]
    },
    LIBERTY_LEGACY: {
        skills: [
            { id: 'summon', label: '召唤', holdDistance: 170, ready: ['lastAttackTime'] }
        ]
    },
    TANGSHUI: {
        skills: [
            { id: 'attack', label: '糖度挥砍', holdDistance: 100, ready: ['lastAttackTime'] }
        ]
    },
    SHUANGSHINIAN: {
        skills: [
            { id: 'fragment', label: '双生十年', holdDistance: 170, ready: ['lastFragmentTime'] }
        ]
    },
    SHUANGSHIZIHAN: {
        skills: [
            { id: 'spore', label: '孢子领域', holdDistance: 160, ready: ['lastSporeTime'] }
        ]
    },
    DENGJIE: {
        skills: [
            { id: 'attack', label: '阶乘射击', holdDistance: 170, ready: ['lastAttackTime'] }
        ]
    },
    DENGJIEA: {
        skills: [
            { id: 'attack', label: '全A+阶乘', holdDistance: 170, ready: ['lastAttackTime'] }
        ]
    },
    CHENZHICHONG: {
        skills: [
            { id: 'learn', label: '学习连击', holdDistance: 90, ready: ['lastLearnTime'] }
        ]
    },
    ZIYOU_MABA: {
        skills: [
            { id: 'charge', label: '冲撞', holdDistance: 150, ready: ['lastAttackTime'] },
            { id: 'path', label: '路径引爆', holdDistance: 150, ready: ['lastSkillTime'] }
        ]
    },
    NIGE_HERO: {
        skills: [
            { id: 'cycle', label: '军团循环', holdDistance: 120, ready: ['lastAttackTime'] }
        ]
    },
    SHINIAN_CONTINUE: {
        skills: [
            { id: 'guard', label: '时光护盾', holdDistance: 170, ready: ['lastGuardTime'] }
        ]
    }
};
