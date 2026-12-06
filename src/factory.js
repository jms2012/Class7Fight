// 角色注册表与工厂：CHAR_CLASSES / createFighter / 生成
        const CHAR_CLASSES = {
            GUITOU: GuiTou,
            BAIDAN: BaiDan,
            BAIDANGOD: BaiDanGod,
            MAONAI: MaoNai,
            MAONAI_FIST: MaoNaiFist,
            HEIDAN: HeiDan,
            SHINIAN: ShiNianZhiHou,
            MABA: MaBa,
            HEZIHAN: HeZiHan,
            DIKE: DiKeDeHeiDiao,
            WENSHI: WenShiDaPeng,
            SHIBING: ShiBing,
            TEST: Test,
            NIGE: NiGeJunTuan,
            CHENZHICHONG: ChenZhiChong,
            MOFANGZHE: MoFangZhe,
            PO9: PO9,
            LIBERTY: Liberty,
            LIBERTY_LEGACY: LibertyLegacy,
            TANGSHUI: TangShui,
            SHUANGSHENG: MaoNai,
            SHUANGSHINIAN: ShiNianZhiHou,
            DENGJIE: DengJie,
            DENGJIEA: DengJiePlus,
            ZIYOU_MABA: ZiyouMaba,
            NIGE_HERO: NiGe,
            SHINIAN_CONTINUE: ShiNianContinue,
            WAHAHA: WaHaHa,
            SHIWANG: ShiWang,
            ROACHKING: RoachKing,
            BANCAO: BanCao,
            ZHUIPEI: ZhuiPei,
            ERSHI: ErShi,
            LIUCHUANCHUAN: LiuChuanChuan,
            LIUWANG_BAOZIHAN: LiuwangBaoZihan,
            SHUANGSHIZIHAN: LiuwangBaoZihan
        };

        // 让所有角色都具备 draw()：主渲染循环会统一调用它来显示名字、血条与专属技能/攻击 UI。
        // 少数没有自定义 draw 的类（20 / 刘川川 / 班草）补一个通用绘制，保证"人人都有 draw 可调用"。
        function genericCharacterDraw(ctx) {
            if (this.hp <= 0) return;
            ctx.save();
            ctx.translate(this.x, this.y);
            if (this.isCloaked) ctx.globalAlpha = 0.35;
            ctx.fillStyle = this.color;
            ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
            ctx.globalAlpha = 1;
            ctx.fillStyle = ARENA_TEXT;
            ctx.font = 'bold 11px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(this.name, 0, -this.radius - 5);
            ctx.font = 'bold 10px Arial';
            ctx.fillText(`${Math.round(this.hp)}/${Math.round(this.maxHp)}`, 0, -this.radius - 15);
            if (typeof this.drawStatusOverlay === 'function') this.drawStatusOverlay(ctx);
            ctx.restore();
        }
        for (const _Ctor of [ErShi, LiuChuanChuan, BanCao]) {
            if (_Ctor && typeof _Ctor.prototype.draw !== 'function') {
                _Ctor.prototype.draw = genericCharacterDraw;
            }
        }
        
        // 临时攻速增益：续时形态的续命输注 / 时缚衰老共用，按 gameSpeed 折算到期自动还原。
        // 同时覆盖 attackInterval 与 currentAttackInterval（盒子含用后者），避免部分角色攻速效果不生效。
        function applyTempAttackSpeed(unit, factor, durationMs) {
            if (!unit || !(factor > 0)) return;
            const usesCurrent = unit.currentAttackInterval != null;
            const base = unit._tempAttackBase || (usesCurrent ? unit.currentAttackInterval : unit.attackInterval) || 2000;
            unit._tempAttackBase = base;
            unit._tempAttackUsesCurrent = usesCurrent;
            const scaled = Math.max(150, Math.round(base / factor));
            if (usesCurrent) unit.currentAttackInterval = scaled;
            else unit.attackInterval = scaled;
            unit._tempAttackUntil = battleNow() + durationMs / gameSpeed;
        }

        // 时光回溯：任意角色受到致命伤时，若同队有存活的续时形态且还有次数，
        // 把它拉回约 2 游戏秒前的血量/位置，消耗一次共享次数。
        function tryTimeRewind(target, floatTexts) {
            if (!target || target.hp === undefined || target.hp > 0) return false;
            let donor = null;
            for (const c of characters) {
                // 回溯次数是全队共享的：即便施予者本次正受到致命伤（hp 已归零），仍可消耗这一次共享次数自救；
                // 本体与未来的自己都可作为施予者救队友
                if (c && c.isContinueUnit && c.team === target.team && c.rewindCharges > 0) {
                    donor = c;
                    break;
                }
            }
            if (!donor) return false;
            const hist = target._rewindHistory;
            if (!hist || hist.length === 0) return false;
            const targetTime = battleNow() - 2000 / gameSpeed;
            let best = hist[0];
            for (const snap of hist) {
                if (Math.abs(snap.time - targetTime) < Math.abs(best.time - targetTime)) best = snap;
            }
            if (!best || best.hp <= 0) return false;
            if (target._rewindFrame === battleStep) return false;
            target.x = best.x;
            target.y = best.y;
            target.hp = Math.min(target.maxHp, best.hp);
            target.vx = 0;
            target.vy = 0;
            donor.rewindCharges -= 1;
            // 标记本帧已回溯，避免 showDamageText 兜底入口重复扣次数
            target._rewindFrame = battleStep;
            if (floatTexts) {
                floatTexts.push({
                    x: target.x, y: target.y - 32, text: '时光回溯', color: '#9b59b6',
                    alpha: 1, vy: -0.5, life: 2, initialLife: 2,
                    currentDamage: 0, targetDamage: 0, isComplete: true
                });
            }
            return true;
        }

        // 命中前血量快照：用于伤害排行的过杀裁剪；同时承载续时形态的护盾吸收与致命回溯
        function installDamageProbe(ctor) {
            const proto = ctor && ctor.prototype;
            const orig = proto && proto.takeDamage;
            if (!orig || orig.__damageProbe) return;
            const wrapped = function (damage, attacker, floatTexts) {
                this._hpBefore = this.hp;
                // 测试模式：无敌单位免疫正面伤害
                if (damage > 0 && this._testUid && testInvincibleUids.has(this._testUid)) {
                    return { damage: 0, killed: false };
                }
                // 归元护盾：先由护盾吸收伤害，剩余部分才进入原 takeDamage
                if (damage > 0 && this.continueShield > 0) {
                    const absorbed = Math.min(this.continueShield, damage);
                    this.continueShield -= absorbed;
                    damage -= absorbed;
                }
                // 续命输注的 2 秒 20% 减伤
                if (damage > 0 && this.continueGuardUntil && battleNow() < this.continueGuardUntil) {
                    damage = damage * 0.8;
                }
                const result = orig.call(this, damage, attacker, floatTexts);
                // 致命伤回溯：在扣血之后、飘字之前把角色拉回 2 秒前
                if (result && result.killed && this.hp <= 0) {
                    tryTimeRewind(this, floatTexts);
                }
                return result;
            };
            wrapped.__damageProbe = true;
            proto.takeDamage = wrapped;
        }
        [...new Set([...Object.values(CHAR_CLASSES), ErShi, LiuChuanChuan])].forEach(installDamageProbe);
        
        function createFighter(type, team, x, y, hpMultiplier = 1, atkMultiplier = 1) {
            const color = TEAM_CONFIG[team].color;
            const created = [];
            
            if (type === 'SHUANGSHENG') {
                const mao = new MaoNai(x, y - 30, color, team, characters.length);
                mao.hp = 500;
                mao.maxHp = 500;
                // 双生形态伤害为本体的 2/3：爪击 40 → 27
                mao.baseClawDamage = 27;
                mao.isShuangshengUnit = true;
                mao.damageGroup = 'SHUANGSHENG';
                characters.push(mao);
                created.push(mao);
                
                const liu = new LiuChuanChuan(x, y + 30, color, team, characters.length);
                // 双生羁绊沿用旧血量；伤害为本体的 2/3：基础 45 → 30、红温 90 → 60
                liu.hp = 500;
                liu.maxHp = 500;
                liu.baseAttack = 30;
                liu.redHotDamage = 60;
                liu.isShuangshengUnit = true;
                liu.damageGroup = 'SHUANGSHENG';
                characters.push(liu);
                created.push(liu);
            } else if (type === 'SHUANGSHINIAN') {
                const shinian = new ShiNianZhiHou(x, y - 30, color, team, characters.length);
                shinian.hp = 500;
                shinian.maxHp = 500;
                shinian.isTwinTenUnit = true;
                shinian.damageGroup = 'SHUANGSHINIAN';
                characters.push(shinian);
                created.push(shinian);
                
                const ershi = new ErShi(x, y + 30, color, team, characters.length);
                // 双生羁绊沿用旧数值，独立角色的 1000 血 / 增伤不作用于双生组合
                ershi.hp = 500;
                ershi.maxHp = 500;
                // 双生羁绊沿用旧数值：独立角色的砸击加强不作用于双生组合
                ershi.slamDamage = 62;
                ershi.slamInterval = 2200;
                ershi.slamRadius = 72;
                ershi.slamBonusRate = 0.3;
                ershi.isTwinTenUnit = true;
                ershi.damageGroup = 'SHUANGSHINIAN';
                characters.push(ershi);
                created.push(ershi);
            } else if (type === 'SHUANGSHIZIHAN') {
                const he = new HeZiHan(x, y - 30, color, team, characters.length);
                he.hp = 500;
                he.maxHp = 500;
                he.isZihanUnit = true;
                he.damageGroup = 'SHUANGSHIZIHAN';
                characters.push(he);
                created.push(he);

                const bao = new LiuwangBaoZihan(x, y + 30, color, team, characters.length);
                // 双生羁绊沿用旧数值，独立角色的 1000 血不作用于双生组合
                bao.hp = 500;
                bao.maxHp = 500;
                bao.isZihanUnit = true;
                bao.damageGroup = 'SHUANGSHIZIHAN';
                characters.push(bao);
                created.push(bao);
            } else if (type === 'NIGE') {
                const legionId = ++nigeLegionCounter;
                for (let i = 0; i < 3; i++) {
                    const angle = (Math.PI * 2 / 3) * i;
                    const soldier = new NiGeJunTuan(
                        x + Math.cos(angle) * 40,
                        y + Math.sin(angle) * 40,
                        color, team, characters.length
                    );
                    soldier.legionId = legionId;
                    soldier.soldierIndex = i;
                    characters.push(soldier);
                    created.push(soldier);
                }
                
                nigeSpawnQueue.push({
                    legionId: legionId,
                    team: team,
                    totalSent: 3,
                    lastSpawnTime: battleNow() - 1000,
                    endless: false,
                    hpMultiplier: hpMultiplier
                });
            } else if (type === 'SHINIAN_CONTINUE') {
                const unit = new ShiNianContinue(x, y, color, team, characters.length);
                characters.push(unit);
                created.push(unit);

                // 开局召唤「未来的自己」：血量上限仍为 1000，仅入场当前血量随机 300–900。
                // 它作为独立友方单位直接参战，淡入一次后立即行动，与本体互不干涉（不换人 / 不接替 / 不血量联动）。
                // 通过 isFutureSelf 标记在人数与队伍血量统计中排除，选这一个角色仍只占 1 人名额。
                const futureHp = 300 + Math.floor(rng() * 601);
                const future = new ShiNianContinue(x + 45, y, color, team, characters.length);
                future.isFutureSelf = true;
                future.hp = futureHp;
                future.maxHp = 1000;
                future.fadeAlpha = 0; // 入场淡入（仅此一次，之后不再重复）
                future.rewindCharges = 0; // 回溯次数仍由本体持有，全队共享
                // 淡入后立即行动：初始冷却已过，下一帧即可开火
                future.lastAttackTime = battleNow() - future.attackInterval / gameSpeed;
                characters.push(future);
                created.push(future);
                unit.futureSelf = future;
            } else {
                const unit = new CHAR_CLASSES[type](x, y, color, team, characters.length);
                applySoloTwinRules(unit, type);
                characters.push(unit);
                created.push(unit);
            }
            
            for (const unit of created) {
                if (hpMultiplier !== 1) {
                    const hpRatio = unit.maxHp > 0 ? unit.hp / unit.maxHp : 1;
                    unit._baseMaxHp = unit.maxHp;
                    unit.maxHp = Math.round(unit.maxHp * hpMultiplier);
                    // 未来的自己保留随机入场血量比例，其余单位按满血入场
                    unit.hp = Math.max(1, Math.round(unit.maxHp * (unit.isFutureSelf ? hpRatio : 1)));
                }
                if (atkMultiplier !== 1) {
                    unit.attackMultiplier = atkMultiplier;
                }
                normalizeVelocity(unit);
            }

            // 倍率结算后再记录触发阈值：本体血量低于「未来的自己」入场初始血量时淡出离场。
            // 分身血量已按 hpRatio 随倍率缩放，这里取其缩放后的入场血量，避免倍率下阈值失真。
            for (const unit of created) {
                if (unit.futureSelf) unit.futureInitialHp = unit.futureSelf.hp;
            }
            
            return created;
        }
        
        function spawnTeam(types, team, baseX, baseY, gap, hpMultiplier = 1, atkMultiplier = 1) {
            const total = types.length;
            types.forEach((type, index) => {
                const offset = gap * (index - (total - 1) / 2);
                createFighter(type, team, baseX, baseY + offset, hpMultiplier, atkMultiplier);
            });
        }
        
        function spawnTeamRing(types, team, baseX, baseY, radius, hpMultiplier = 1, atkMultiplier = 1) {
            const total = types.length;
            types.forEach((type, index) => {
                const angle = total === 1 ? 0 : (Math.PI * 2 / total) * index;
                const offsetX = total === 1 ? 0 : Math.cos(angle) * radius;
                const offsetY = total === 1 ? 0 : Math.sin(angle) * radius;
                createFighter(type, team, baseX + offsetX, baseY + offsetY, hpMultiplier, atkMultiplier);
            });
        }
        
        // 同一队伍多人时按地图可用高度自适应纵向间距，避免超出边界
        function gapForTeamCount(count) {
            const room = HEIGHT - PADDING * 2 - 60;
            return Math.min(70, room / Math.max(1, count - 1));
        }
        
        function spawnNigeLegion(team, baseX, baseY, count) {
            const legionId = ++nigeLegionCounter;
            for (let i = 0; i < count; i++) {
                const angle = (Math.PI * 2 / count) * i;
                const soldier = new NiGeJunTuan(
                    baseX + Math.cos(angle) * 40,
                    baseY + Math.sin(angle) * 40,
                    TEAM_CONFIG[team].color, team, characters.length
                );
                soldier.legionId = legionId;
                soldier.soldierIndex = i;
                characters.push(soldier);
            }
            return legionId;
        }
        
        function isTwinComboUnit(unit) {
            return !!(unit && (unit.isShuangshengUnit || unit.isTwinTenUnit || unit.isZihanUnit));
        }

        // 收集各队开局基准：人数、总血量、总攻击倍率（变身 / 补兵 / 克隆前的原始数值）
        // 双生组合按 1 个槽位计：两名成员各算 0.5。
        // 尼格军团同样按 1 个角色计：同一 legionId 的所有士兵合计只算 1 个槽位，
        // 每名士兵按 1/军团人数 计入人数与攻击，避免「1 人 vs 1 军团」被当成 1v3 而加额外攻击增益。
        // 血量按军团满编 10 名士兵计（当前只先上 3 名，之后持续补兵），
        // 否则军团会被严重低估：1 人 vs「尼格 + 1 人」只能拿到 1.3 倍血量补偿。
        function collectTeamPowerStats() {
            const stats = {};
            const legionSizes = new Map();
            for (const unit of characters) {
                if (!unit || unit.legionId == null) continue;
                legionSizes.set(unit.legionId, (legionSizes.get(unit.legionId) || 0) + 1);
            }
            for (const unit of characters) {
                if (!unit || !unit.team) continue;
                // 续时形态「未来的自己」是编外分身：不计入人数 / 血量 / 攻击基准，本体仍算 1 人
                if (unit.isFutureSelf) continue;
                const baseHp = (unit._baseMaxHp && unit._baseMaxHp > 0) ? unit._baseMaxHp : unit.maxHp;
                if (!Number.isFinite(baseHp) || baseHp <= 0) continue;
                let weight = isTwinComboUnit(unit) ? 0.5 : 1;
                const isLegion = unit.legionId != null;
                if (isLegion) {
                    weight = 1 / Math.max(1, legionSizes.get(unit.legionId) || 1);
                }
                const s = stats[unit.team] || (stats[unit.team] = { count: 0, hp: 0, atk: 0 });
                s.count += weight;
                s.hp += isLegion ? baseHp * 10 * weight : baseHp;
                s.atk += weight * ((Number.isFinite(unit.attackMultiplier) && unit.attackMultiplier > 0)
                    ? unit.attackMultiplier : 1);
            }
            return stats;
        }

        // 非对称配平：不再使用硬编码的 1v2 / 1v3 倍率表。
        // 弱势方（人数较少的一队）按「强势方总量 ÷ 弱势方总量」放大生命与攻击倍率：
        // 血量按 0.85 次方、攻击按 0.9 次方补偿（均低于线性，避免 1v3/1v4 少人方碾压）。
        // 后台随机阵容模拟：少人方胜率约 55%–70%（旧公式等额补血时高达 72%–83%，明显过强）。
        function computeAsymBonus(stats) {
            const teams = Object.keys(stats).filter(function (team) {
                return stats[team] && stats[team].count > 0;
            });
            if (teams.length < 2) return { side: null, hp: 1, atk: 1 };

            let weakTeam = teams[0];
            let strongTeam = teams[0];
            for (const team of teams) {
                if (stats[team].count < stats[weakTeam].count) weakTeam = team;
                if (stats[team].count > stats[strongTeam].count) strongTeam = team;
            }
            if (weakTeam === strongTeam) return { side: null, hp: 1, atk: 1 };

            const weak = stats[weakTeam];
            const strong = stats[strongTeam];
            // 单人冲阵（1vN）：血量比例^0.85、攻击比例^0.9。
            // 多人少打多（2vN / 3vN）：多个身体分摊伤害与集火效率更高，补偿再降一档，
            // 用血量^0.8、攻击^0.85，避免 2v4 / 3v5 变成少人方碾压。
            const multiWeak = weak.count >= 2;
            const hpExp = multiWeak ? 0.8 : 0.85;
            const atkExp = multiWeak ? 0.85 : 0.9;
            const hp = weak.hp > 0 ? Math.pow(strong.hp / weak.hp, hpExp) : 1;
            // 攻击上限 4.0 倍，保证极端人数差仍能正常吃到补偿
            const atk = weak.atk > 0 ? Math.pow(strong.atk / weak.atk, atkExp) : 1;
            return {
                side: weakTeam,
                hp: Number.isFinite(hp) ? Math.max(1, hp) : 1,
                atk: Number.isFinite(atk) ? Math.min(4, Math.max(1, atk)) : 1
            };
        }
        
        // 非对称配平是永久增益：变身、补兵、克隆等新建单位都要重新套用
        function applyMatchHandicap(unit) {
            if (!unit || !unit.team) return;
            // 测试模式手动指定的数值优先，不被配平覆盖
            if (unit._testNoHandicap) return;
            // 变身中的魔怔鸡血量由模仿形态决定，本体不参与基准校正
            if (unit.isTransforming && unit.currentForm) return;
            const hpMul = matchHandicap[unit.team] || 1;
            const atkMul = matchAttackHandicap[unit.team] || 1;
            // 性能：绝大多数模式的倍率是开局固定的 1:1，下面的血量/攻击校正整段都不会执行。
            // 无配平时直接返回，省去每帧每单位（含变身形态）的两次查表与分支判断。
            // 有配平时保持原有的每帧兜底语义不变（变身/补兵/克隆的新形态仍会被校正）。
            if (hpMul === 1 && atkMul <= 1) return;
            if (hpMul !== 1 && Number.isFinite(unit.maxHp) && unit.maxHp > 0) {
                if (!unit._baseMaxHp || unit._baseMaxHp <= 0) unit._baseMaxHp = unit.maxHp;
                const expectedMaxHp = Math.round(unit._baseMaxHp * hpMul);
                if (unit.maxHp !== expectedMaxHp) {
                    const ratio = Math.max(0, unit.hp / unit.maxHp);
                    unit.maxHp = expectedMaxHp;
                    unit.hp = Math.max(1, Math.round(expectedMaxHp * ratio));
                }
            }
            if (atkMul > 1) {
                unit.attackMultiplier = Math.max(unit.attackMultiplier || 1, atkMul);
            }
        }
        
