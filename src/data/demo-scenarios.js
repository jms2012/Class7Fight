// 图鉴技能演示场景：game.html?demo=1 与图鉴页共用
// quiet：把对应冷却时间戳设为 Infinity（等价于「其他技能冷却调到最大」）
// ready：把对应冷却时间戳提前（演示技能一开局即可释放）
// startGap：开局与木桩的间距。语义只有「初始站位」一件事，之后双方各自游走
// keepGap：演示主体离木桩超过这个距离就自动走近 —— 近战 / 短射程技能必须配，
//          否则双方随机游走会走散，演示往往只命中第一下
// selfHp / selfStartHp：预设血量（自损类给高血量、低血档位角色给低血量）
// dummyAttack：'melee' / 'ranged'，木桩还手（减伤 / 格挡 / 护盾 / 受击叠层类被动必须有伤害才看得见）
// unit：多单位角色（双生 / 军团）的演示主体索引
// setup(unit, dummy, created)：预置状态（资源 / 层数 / 时间戳）
const DEMO_SCENARIOS = {
    GUITOU: {
        skills: [
            {
                id: 'laser', label: '激光开火', startGap: 190,
                quiet: ['lastCollisionTime'],
                ready: ['lastChargeTime'],
                setup: function (unit) { unit.chargeLevel = 10; }
            },
            {
                id: 'charge', label: '蓄力判定', startGap: 190,
                quiet: ['lastCollisionTime'],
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
                id: 'attack', label: '散射弹', startGap: 180,
                quiet: ['lastCollisionTime'],
                ready: ['lastAttackTime']
            }
        ]
    },
    BAIDANGOD: {
        skills: [
            {
                id: 'scatter', label: '扇形散射', startGap: 180,
                quiet: ['lastBurgerTime', 'lastCollisionTime'],
                ready: ['lastAttackTime'],
                setup: function (unit) {
                    unit.attackInterval = 2600;
                    unit.pickAttackAction = function () { return 'scatter'; };
                }
            },
            {
                id: 'charged', label: '蓄力重击', startGap: 180,
                quiet: ['lastBurgerTime', 'lastCollisionTime'],
                ready: ['lastAttackTime'],
                setup: function (unit) {
                    unit.attackInterval = 2800;
                    unit.pickAttackAction = function () { return 'charged'; };
                }
            },
            {
                id: 'dust', label: '彩色粉笔灰', startGap: 180,
                quiet: ['lastBurgerTime', 'lastCollisionTime'],
                ready: ['lastAttackTime'],
                setup: function (unit) {
                    unit.attackInterval = 3200;
                    unit.pickAttackAction = function () { return 'dust'; };
                }
            },
            {
                // 全鸡汉堡：9 秒一次自动吃下，演示增益光环与增伤效果
                id: 'burger', label: '全鸡汉堡', startGap: 180,
                quiet: ['lastCollisionTime'],
                ready: ['lastBurgerTime']
            }
        ]
    },
    MAONAI: {
        skills: [
            {
                // 爪击射程 90、扇形展开；不设 keepGap 的话双方走散后只剩第一下
                id: 'claw', label: '爪击', startGap: 80, keepGap: 110,
                quiet: ['lastCollisionTime'],
                ready: ['lastAttackTime']
            }
        ]
    },
    MAONAI_FIST: {
        // 「猫爪格挡」在猫拳·猫奶身上（deflectChance 20% / 冷却 1.5 秒），必须有来袭弹幕才演得出来
        dummyAttack: 'ranged',
        skills: [
            {
                id: 'fist', label: '猫猫拳', startGap: 80, keepGap: 110,
                quiet: ['lastDeflectTime', 'lastCollisionTime'],
                ready: ['lastFistTime']
            },
            {
                // 格挡是被动：压掉猫猫拳，只留木桩的远程弹幕，才能稳定看到弹反
                id: 'deflect', label: '猫爪格挡', startGap: 180,
                quiet: ['lastFistTime', 'lastCollisionTime']
            }
        ]
    },
    WAHAHA: {
        skills: [
            {
                id: 'attack', label: '单词卡', startGap: 180,
                quiet: ['lastPaperTime', 'lastDictationTime', 'lastWorkTime', 'lastAccuseTime'],
                ready: ['lastAttackTime']
            },
            {
                id: 'paper', label: '以旧换新', startGap: 180,
                selfStartHp: 450, dummyAttack: 'melee',
                quiet: ['lastAttackTime', 'lastDictationTime', 'lastWorkTime', 'lastAccuseTime'],
                ready: ['lastPaperTime'],
                setup: function (unit) { unit.paperInterval = 2800; }
            },
            {
                id: 'dictation', label: '听写必须订正', startGap: 180,
                dummyAttack: 'melee',
                quiet: ['lastAttackTime', 'lastPaperTime', 'lastWorkTime', 'lastAccuseTime'],
                ready: ['lastDictationTime'],
                setup: function (unit) { unit.dictationCooldown = 7000; }
            },
            {
                id: 'work', label: '抓人去干活', startGap: 180,
                quiet: ['lastAttackTime', 'lastPaperTime', 'lastDictationTime', 'lastAccuseTime'],
                ready: ['lastWorkTime'],
                setup: function (unit) { unit.workCooldown = 7000; }
            },
            {
                id: 'accuse', label: '污蔑人讲话', startGap: 180,
                quiet: ['lastAttackTime', 'lastPaperTime', 'lastDictationTime', 'lastWorkTime'],
                ready: ['lastAccuseTime'],
                setup: function (unit) { unit.accuseCooldown = 9000; }
            },
            {
                // 被动「以旧换新 / 批改中」搭配主动「单词卡」
                id: 'papercard', label: '以旧换新 + 单词卡', startGap: 180, selfStartHp: 450,
                dummyAttack: 'melee',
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
                // 撕咬射程 70：双方都随机游走，不引导就会走散
                id: 'claw', label: '爪击流血', startGap: 55, keepGap: 90,
                quiet: ['lastBallTime', 'lastRoarTime', 'lastDashTime'],
                ready: ['lastMeleeTime']
            },
            {
                id: 'ball', label: '实心球', startGap: 190,
                quiet: ['lastMeleeTime', 'lastRoarTime', 'lastDashTime'],
                ready: ['lastBallTime']
            },
            {
                id: 'dash', label: '冲锋突进', startGap: 110,
                quiet: ['lastMeleeTime', 'lastBallTime', 'lastRoarTime'],
                ready: ['lastDashTime'],
                setup: function (unit) { unit.dashCooldown = 3500; }
            },
            {
                id: 'roar', label: '咆哮', startGap: 180,
                quiet: ['lastMeleeTime', 'lastBallTime', 'lastDashTime'],
                ready: ['lastRoarTime'],
                setup: function (unit) { unit.roarInterval = 3500; }
            },
            {
                // 被动「血性」搭配主动「咆哮 + 爪击」，直观看到自损后的增伤；
                // 木桩贴身近战，让「挨打 + 自损」两条掉血路径一起把血性叠起来
                id: 'bloodclaw', label: '血性 + 爪击', startGap: 55, keepGap: 90,
                dummyAttack: 'melee',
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
                id: 'bondclaw', label: '羁绊回血 + 爪击', startGap: 80, keepGap: 110,
                // 刘川川的周期红温走 lastSoloRedHotTime；旧值 lastSmallDashTime 属于 core 的小突进
                // （该函数目前没有调用方，字段等于空转），压不住任何东西。
                // quiet 现在会应用到同队全部单位，因此改成真实计时器后能真正压住伙伴的插播
                quiet: ['lastSoloRedHotTime', 'lastCollisionTime'],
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
            },
            {
                // 主体切到刘川川，压掉猫奶爪击，只看文字弹幕
                id: 'liuattack', label: '刘川川 · 文字弹幕', startGap: 170, unit: 1,
                quiet: ['lastAttackTime', 'lastCollisionTime'],
                ready: ['lastAttackTime']
            }
        ]
    },
    ROACHKING: {
        // 撒卵：攻击全部压掉，让观众看清卵 → 踩中 / 孵化小蟑螂
        skills: [
            {
                id: 'egg', label: '撒卵 + 孵化', startGap: 220,
                quiet: ['lastMeleeTime', 'lastSpitTime', 'lastCollisionTime'],
                ready: ['lastEggTime'],
                setup: function (unit) {
                    unit.eggDropInterval = 1200;
                    unit.eggLife = 4;
                    unit.maxEggs = 3;
                }
            },
            {
                id: 'melee', label: '近战撕咬', startGap: 80, keepGap: 110,
                quiet: ['lastSpitTime', 'lastEggTime', 'lastCollisionTime'],
                ready: ['lastMeleeTime']
            },
            {
                id: 'spit', label: '远程喷吐', startGap: 190,
                quiet: ['lastMeleeTime', 'lastEggTime', 'lastCollisionTime'],
                ready: ['lastSpitTime']
            }
        ]
    },
    // ===== 以下为补齐图鉴演示：每名角色至少有一个可点的技能演示 =====
    HEIDAN: {
        // 「肥肉护体」是受击触发，木桩近战才能看到减伤
        dummyAttack: 'melee',
        skills: [
            { id: 'charge', label: '冲锋', startGap: 120, quiet: ['lastCollisionTime'], ready: ['lastAttackTime'] }
        ]
    },
    SHINIAN: {
        skills: [
            { id: 'attack', label: '时间脉冲', startGap: 170, quiet: ['lastFragmentTime', 'lastCollisionTime'], ready: ['lastAttackTime'] },
            { id: 'fragment', label: '记忆碎片', startGap: 190, quiet: ['lastAttackTime', 'lastCollisionTime'], ready: ['lastFragmentTime'] }
        ]
    },
    ERSHI: {
        skills: [
            { id: 'slam', label: '飞越砸击', startGap: 90, dummyAttack: 'ranged', quiet: ['lastCollisionTime'], ready: ['lastSlamTime'] }
        ]
    },
    LIUCHUANCHUAN: {
        skills: [
            {
                id: 'attack', label: '文字弹幕', startGap: 170,
                quiet: ['lastSoloRedHotTime'],
                ready: ['lastAttackTime']
            },
            {
                // 红温是周期状态：进入后 2 秒内弹速与伤害提升，不压普通攻击才能看到红字弹幕
                id: 'redhot', label: '周期红温', startGap: 170,
                ready: ['lastSoloRedHotTime']
            }
        ]
    },
    LIUWANG_BAOZIHAN: {
        skills: [
            { id: 'spore', label: '孢子云', startGap: 160, quiet: ['lastAttackTime'], ready: ['lastSporeTime'] }
        ]
    },
    MABA: {
        skills: [
            { id: 'split', label: '分裂', startGap: 180, quiet: ['lastAttackTime'], ready: ['lastSplitTime'] },
            { id: 'charge', label: '投掷', startGap: 150, quiet: ['lastSplitTime'], ready: ['lastAttackTime'] }
        ]
    },
    HEZIHAN: {
        skills: [
            { id: 'attack', label: '成长', startGap: 170, ready: ['lastAttackTime'] }
        ]
    },
    DIKE: {
        skills: [
            {
                // 长代码概率 = 1 − 血量比例：满血永远只敲短代码，「漏洞 / 崩溃重击」根本不会出现。
                // 预设 15% 血量让长代码接近必出（敲得久，所以演示要跑一会儿才看得到首发）
                id: 'type', label: '敲代码', startGap: 180, selfStartHp: 150,
                quiet: ['lastCrashTime', 'lastCollisionTime'],
                ready: ['lastTypeTime']
            }
        ]
    },
    WENSHI: {
        skills: [
            {
                id: 'whistle', label: '吹哨', startGap: 170,
                quiet: ['lastAttackTime', 'lastCollisionTime'],
                ready: ['lastWhistleTime']
            },
            {
                // 哨弹：压掉吹哨的眩晕波与自动罚跑，只看普通弹幕
                id: 'bullet', label: '哨弹', startGap: 170,
                quiet: ['lastWhistleTime', 'lastCollisionTime'],
                ready: ['lastAttackTime'],
                setup: function (unit) { unit.triggerAutoPunish = function () {}; }
            },
            {
                // 罚跑没有冷却（lastPunishTime 只赋值从不读取），真实触发是「弹幕累计命中 4 次」，
                // 所以把计数预置到 3，演示中第一发命中就会触发罚跑
                id: 'punish', label: '罚跑', startGap: 170,
                quiet: ['lastCollisionTime'],
                ready: ['lastWhistleTime'],
                setup: function (unit) { unit.bulletHitCount = 3; }
            }
        ]
    },
    SHIBING: {
        // 「发情」是血量 <30% 自动进入的状态，lastAssaultTime 只是状态时间戳、不是冷却。
        // 旧配置 ready lastAssaultTime 无效，只能靠压低初始血量来触发。
        selfStartHp: 150,
        skills: [
            { id: 'assault', label: '发情 · 三种子弹', startGap: 120, ready: ['lastAttackTime'] }
        ]
    },
    NIGE: {
        skills: [
            { id: 'attack', label: '近战围攻', startGap: 120, ready: ['lastAttackTime'] }
        ]
    },
    MOFANGZHE: {
        skills: [
            {
                id: 'transform', label: '变身', startGap: 160,
                quiet: ['lastAttackTime'],
                ready: ['lastTransformTime']
            },
            {
                // 压掉变身计时器，只演示原形状态下的普通攻击
                id: 'attack', label: '原形攻击', startGap: 170,
                quiet: ['lastTransformTime'],
                ready: ['lastAttackTime']
            }
        ]
    },
    PO9: {
        skills: [
            {
                // 九氧化一磷没有 lastAttackTime，三技能各用独立冷却（延迟圆环 / 大圆环 / 蓄力冲锋）。
                // 旧配置 ready lastAttackTime 是个不存在的字段，等于按钮点了没反应，还会三技能齐放。
                id: 'ring', label: '延迟圆环', startGap: 150,
                quiet: ['lastBigRingTime', 'lastChargeTime'],
                ready: ['lastRingTime']
            },
            {
                id: 'bigring', label: '大圆环', startGap: 170,
                quiet: ['lastRingTime', 'lastChargeTime'],
                ready: ['lastBigRingTime']
            },
            {
                id: 'charge', label: '蓄力冲锋', startGap: 190,
                quiet: ['lastRingTime', 'lastBigRingTime'],
                ready: ['lastChargeTime']
            }
        ]
    },
    LIBERTY: {
        skills: [
            { id: 'borrow', label: '借用攻击', startGap: 170, quiet: ['lastSkillCastTime', 'lastCloakTime'], ready: ['lastAttackCastTime'] },
            { id: 'skill', label: '借用技能', startGap: 170, quiet: ['lastAttackCastTime', 'lastCloakTime'], ready: ['lastSkillCastTime'] },
            {
                // 隐身：压掉两种借用，单独观察隐身周期与现身
                id: 'cloak', label: '隐身', startGap: 170,
                dummyAttack: 'ranged',
                quiet: ['lastAttackCastTime', 'lastSkillCastTime'],
                ready: ['lastCloakTime']
            }
        ]
    },
    LIBERTY_LEGACY: {
        skills: [
            {
                // attack() 是空函数，召唤由 lastSummonTime 驱动（旧值 lastAttackTime 不影响任何东西）
                id: 'summon', label: '召唤', startGap: 170, ready: ['lastSummonTime']
            }
        ]
    },
    TANGSHUI: {
        skills: [
            {
                // 挥砍射程 = 45 + 0.3 × 糖度（45–75），必须贴上去才看得到；糖度越高射程越远
                id: 'attack', label: '挥砍', startGap: 100, keepGap: 95,
                quiet: ['lastDashTime', 'lastArmorTime'],
                ready: ['lastAttackTime']
            },
            {
                // 冲刺劈砍只在 60–300 距离发动，引导在 150 附近避免过近失效
                id: 'dash', label: '冲刺劈砍', startGap: 150, keepGap: 150,
                quiet: ['lastAttackTime', 'lastArmorTime'],
                ready: ['lastDashTime']
            },
            {
                // 铠甲合体：预设半血，便于看到 4 秒内每秒 20 的固定回复
                id: 'armor', label: '铠甲合体', startGap: 150, selfStartHp: 600,
                dummyAttack: 'melee',
                quiet: ['lastAttackTime', 'lastDashTime'],
                ready: ['lastArmorTime']
            }
        ]
    },
    SHUANGSHINIAN: {
        // 演示主体是十年之后（created[0]）；20 的砸击 / 碰撞要压掉，否则会混进演示
        skills: [
            {
                id: 'fragment', label: '记忆碎片', startGap: 170,
                quiet: ['lastAttackTime', 'lastSlamTime', 'lastCollisionTime'],
                ready: ['lastFragmentTime']
            },
            {
                // 主体切到 20（created[1]），压掉十年的脉冲与碎片
                id: 'slam', label: '20 · 飞越砸击', startGap: 150, unit: 1,
                dummyAttack: 'ranged',
                quiet: ['lastAttackTime', 'lastFragmentTime', 'lastCollisionTime'],
                ready: ['lastSlamTime']
            }
        ]
    },
    SHUANGSHIZIHAN: {
        // 双生·子涵的 created[0] 是盒子含（没有 lastSporeTime），
        // 演示主体必须指向第二个单位（孢子涵），否则按钮点了没有任何反应
        unit: 1,
        skills: [
            {
                id: 'spore', label: '孢子云', startGap: 160,
                quiet: ['lastAttackTime'],
                ready: ['lastSporeTime']
            }
        ]
    },
    DENGJIE: {
        skills: [
            {
                // 满血档：常规数字与四则运算
                id: 'normal', label: '常规算式', startGap: 170,
                quiet: ['lastCollisionTime'],
                ready: ['lastAttackTime']
            },
            {
                // 数字范围按血量分档 5–15 / 8–24 / 12–36，满血只剩最低档，「逆境大数」看不出来。
                // 预设 25% 血量直接落在 <30% 档（12–36、乘号权重 60%）
                id: 'attack', label: '算式攻击', startGap: 170, selfStartHp: 250,
                quiet: ['lastCollisionTime'],
                ready: ['lastAttackTime']
            }
        ]
    },
    DENGJIEA: {
        skills: [
            {
                // 满血档：常规四则运算
                id: 'normal', label: '常规运算', startGap: 170,
                quiet: ['lastCollisionTime'],
                ready: ['lastAttackTime']
            },
            {
                // 同上：<30% 档才会解锁乘方与阶乘（数字 10–20），这是图鉴主打的卖点
                id: 'attack', label: '乘方与阶乘', startGap: 170, selfStartHp: 250,
                quiet: ['lastCollisionTime'],
                ready: ['lastAttackTime']
            }
        ]
    },
    CHENZHICHONG: {
        skills: [
            {
                id: 'learn', label: '学习', startGap: 90,
                quiet: ['lastAttackTime', 'lastCollisionTime'],
                ready: ['lastLearnTime']
            },
            {
                id: 'slash', label: '劈砍', startGap: 80, keepGap: 110,
                quiet: ['lastLearnTime', 'lastCollisionTime'],
                ready: ['lastAttackTime']
            }
        ]
    },
    ZIYOU_MABA: {
        skills: [
            { id: 'charge', label: '冲撞', startGap: 150, quiet: ['lastSkillTime'], ready: ['lastAttackTime'] },
            { id: 'path', label: '路径引爆', startGap: 150, dummyAttack: 'ranged', quiet: ['lastAttackTime'], ready: ['lastSkillTime'] }
        ]
    },
    NIGE_HERO: {
        // 潜行阶段需要敌方弹幕来体现无法被锁定
        dummyAttack: 'ranged',
        skills: [
            { id: 'cycle', label: '挥砍 → 隐身 → 粉笔', startGap: 120, ready: ['lastAttackTime'] }
        ]
    },
    SHINIAN_CONTINUE: {
        // 归元护盾要求 lifespan ≥ 50，开局寿元为 0，不预置就演不出来；
        // 木桩贴身近战，让护盾"吃伤害"这件事看得见
        dummyAttack: 'melee',
        skills: [
            {
                id: 'guard', label: '归元护盾', startGap: 120,
                quiet: ['lastAttackTime', 'lastAgeTime', 'lastCollisionTime'],
                ready: ['lastGuardTime'],
                setup: function (unit) {
                    unit.lifespan = 120;
                    // 同步里程碑，避免开局先触发一次「续命输注」治疗
                    unit.lastLifespanMilestone = Math.floor(unit.lifespan / 100);
                }
            },
            {
                id: 'pulse', label: '掠时脉冲', startGap: 170,
                quiet: ['lastGuardTime', 'lastAgeTime', 'lastCollisionTime'],
                ready: ['lastAttackTime']
            },
            {
                id: 'age', label: '时缚衰老', startGap: 170,
                quiet: ['lastAttackTime', 'lastGuardTime', 'lastCollisionTime'],
                ready: ['lastAgeTime']
            }
        ]
    },
    // ===== 班草 / 坠培：补齐演示（原先只有「综合演示」）=====
    BANCAO: {
        // 瓢虫的 30% 减伤与掏取期间的护体都需要挨打才看得见
        dummyAttack: 'melee',
        skills: [
            {
                // 掏取索敌 90 距离，木桩会贴身追，再给主体一个引导，免得走散后一直掏空
                id: 'steal', label: '掏取', startGap: 70, keepGap: 100,
                quiet: ['lastAttackTime', 'lastHatchTime', 'lastUltTime', 'lastStealBuffTime'],
                ready: ['lastStealTime'],
                setup: function (unit) { unit.eggs = 0; }
            },
            {
                id: 'attack', label: '点名粉笔', startGap: 170,
                quiet: ['lastStealTime', 'lastHatchTime', 'lastUltTime', 'lastStealBuffTime'],
                ready: ['lastAttackTime']
            },
            {
                id: 'hatch', label: '虫卵孵化', startGap: 150,
                quiet: ['lastAttackTime', 'lastStealTime', 'lastUltTime', 'lastStealBuffTime'],
                ready: ['lastHatchTime'],
                setup: function (unit) { unit.eggs = unit.eggCapacity; }
            },
            {
                id: 'ult', label: '一兜端', startGap: 150,
                quiet: ['lastAttackTime', 'lastStealTime', 'lastHatchTime', 'lastStealBuffTime'],
                ready: ['lastUltTime'],
                setup: function (unit) { unit.eggs = unit.eggCapacity; }
            }
        ]
    },
    ZHUIPEI: {
        skills: [
            {
                // 坠刺同时是坠培唯一的接近手段（320 内发动、蓄力后冲刺约 200px），
                // 引导半径放到 200 才看得到「远端突刺贴脸 → 近身命中」的完整过程
                id: 'dash', label: '坠刺', startGap: 140, keepGap: 200,
                quiet: ['lastDecoyTime', 'lastSwapTime', 'lastUltTime'],
                ready: ['lastAttackTime']
            },
            {
                id: 'decoy', label: '三人替身', startGap: 160,
                quiet: ['lastAttackTime', 'lastSwapTime', 'lastUltTime'],
                ready: ['lastDecoyTime']
            },
            {
                id: 'swap', label: '移形换影', startGap: 160,
                quiet: ['lastAttackTime', 'lastDecoyTime', 'lastUltTime'],
                ready: ['lastSwapTime']
            },
            {
                id: 'pierce', label: '坠界贯刺', startGap: 190,
                quiet: ['lastAttackTime', 'lastDecoyTime', 'lastSwapTime'],
                ready: ['lastUltTime'],
                // 贯穿伤害 = 180 + 12 × 层数；层数由 speedStackTimes 驱动，必须走 addSpeedStack
                // （直接写 speedStacks 会在下一帧被 updateStacks 覆盖回 0）
                setup: function (unit) {
                    if (typeof unit.addSpeedStack === 'function') unit.addSpeedStack(8);
                }
            }
        ]
    }
};
