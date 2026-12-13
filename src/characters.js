// 角色类：所有可选战斗单位的定义
        class GuiTou {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '鸡头发言';
                this.color = color;
                this.maxHp = 1000;
                this.hp = 1000;
                this.team = team;
                this.radius = 20;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                
                this.chargeLevel = 1;
                this.maxCharge = 10;
                this.lastChargeTime = battleNow();
                this.chargeInterval = 1500 + rng() * 1200;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                this.target = null;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                this.findTarget(allChars);
                this.checkCollision(allChars);
                this.chargeAction(floatTexts);
                this.move();
            }
            
            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }
            
            chargeAction(floatTexts) {
                const now = battleNow();
                if (now - this.lastChargeTime < this.chargeInterval / gameSpeed) return;
                
                this.lastChargeTime = now;
                
                const rand = rng();
                const canFire = this.chargeLevel >= 5;
                if (this.chargeLevel >= this.maxCharge || (canFire && rand >= 0.75)) {
                    this.fireLaser(floatTexts);
                } else {
                    const add = rng() < 0.5 ? 2 : 3;
                    this.chargeLevel = Math.min(this.maxCharge, this.chargeLevel + add);
                    floatTexts.push({
                        x: this.x,
                        y: this.y - 40,
                        text: `挂挡+${add}`,
                        color: '#f39c12',
                        alpha: 1,
                        vy: -0.5,
                        life: 2,
                        initialLife: 2
                    });
                }
            }
            
            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            fireLaser(floatTexts) {
                if (!this.target) return;
                
                const damage = 50 * this.chargeLevel;
                projectiles.push({
                    type: 'laser',
                    x: this.x,
                    y: this.y,
                    targetX: this.target.x,
                    targetY: this.target.y,
                    damage: damage,
                    owner: this,
                    color: this.color,
                    life: 0.25,
                    width: 8
                });
                
                this.chargeLevel = 0;
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                const chargeWidth = 40;
                const chargeHeight = 6;
                ctx.fillStyle = '#ddd';
                ctx.fillRect(-chargeWidth/2, -this.radius - 30, chargeWidth, chargeHeight);
                ctx.fillStyle = '#f39c12';
                ctx.fillRect(-chargeWidth/2, -this.radius - 30, chargeWidth * (this.chargeLevel / this.maxCharge), chargeHeight);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${this.chargeLevel}/${this.maxCharge}`, 0, -this.radius - 28);
                
                ctx.restore();
            }
        }
        
        class BaiDan {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '白蛋';
                this.color = color;
                this.maxHp = 1000;
                this.hp = 1000;
                this.team = team;
                this.radius = 20;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 1500;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                this.target = null;
                
                this.comboCount = 0;
                this.maxCombo = 2;
                this.comboBonus = 0.1;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                this.attack(projList);
                this.checkCollision(allChars, floatTexts);
                this.move();
            }
            
            attack(projList) {
                const now = battleNow();
                const unity = this._mabaUnityUntil && battleNow() < this._mabaUnityUntil;
                const atMax = this.splitMaxRate > 0 && this.splits.length >= this.maxSplits;
                const interval = this.attackInterval / (atMax ? this.splitMaxRate : 1) / (unity ? (this._mabaUnityAtk || 1) : 1);
                if (now - this.lastAttackTime < interval / gameSpeed) return;
                
                this.lastAttackTime = now;
                
                const otherChar = findNearestEnemy(this, characters);
                if (!otherChar) return;
                
                const baseAngle = Math.atan2(otherChar.y - this.y, otherChar.x - this.x);
                const angle = baseAngle;
                
                let baseDamage = Math.floor(rng() * 31) + 50;
                if (this.comboCount > 0) {
                    baseDamage = Math.floor(baseDamage * (1 + this.comboCount * this.comboBonus));
                }
                
                projList.push({
                    type: 'chalk',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * 5,
                    vy: Math.sin(angle) * 5,
                    damage: baseDamage,
                    owner: this,
                    radius: 6,
                    color: '#fff',
                    active: true,
                    comboCount: this.comboCount
                });
            }
            
            checkCollision(chars, floatTexts) {
                const now = battleNow();
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
                
                for (const c of chars) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        if (now - this.lastCollisionTime >= this.collisionCooldown / gameSpeed) {
                            this.lastCollisionTime = now;
                            const damageResult = c.takeDamage(30, this, floatTexts);
                            showDamageText(c, damageResult.damage, this);
                            
                            this.hp = Math.min(this.maxHp, this.hp + 10);
                            showDamageText(this, -10, this);
                            
                            if (typeof this.rogueComboBreak === 'function') this.rogueComboBreak();
                            else this.comboCount = 0;
                        }
                        break;
                    }
                    
                    if (c.splits) {
                        for (let j = 0; j < c.splits.length; j++) {
                            const split = c.splits[j];
                            const splitCollision = checkSquareCollision(this, {
                                x: split.x, y: split.y, radius: c.radius * 0.7
                            });
                            
                            if (splitCollision.collision) {
                                if (!split.chalkHit) {
                                    split.hp -= 30;
                                    showDamageText({ x: split.x, y: split.y }, 30, this);
                                    split.chalkHit = true;
                                    
                                    this.hp = Math.min(this.maxHp, this.hp + 10);
                                    showDamageText(this, -10, this);
                                    
                                    if (split.hp <= 0) {
                                        c.splits.splice(j, 1);
                                        j--;
                                    }
                                }
                                break;
                            } else if (split.chalkHit) {
                                split.chalkHit = false;
                            }
                        }
                    }
                }
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                if (this.comboCount > 0) {
                    ctx.fillStyle = '#e74c3c';
                    ctx.font = 'bold 10px Arial';
                    ctx.textAlign = 'center';
                    ctx.fillText(`连击: ${this.comboCount}/${this.maxCombo}`, 0, -this.radius - 25);
                }
                
                ctx.restore();
            }
        }
        
        // 娃哈哈：班里英语老师外号的梗化角色。大量回血流 + 课堂烦人控制（T2 中等）。
        class WaHaHa {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '娃哈哈';
                this.color = color;
                this.team = team;
                this.radius = 20;
                this.maxHp = 1000;
                this.hp = 1000;
                this.speed = BASE_SPEED;
                const angle = rng() * Math.PI * 2;
                this.vx = Math.cos(angle) * this.speed;
                this.vy = Math.sin(angle) * this.speed;
                normalizeVelocity(this);

                this.target = null;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;

                this.baseAttack = 55;
                this.attackInterval = 4000;
                this.lastAttackTime = battleNow() - 800;

                // 被动「以旧换新」：每 4 秒换单回血 + 4 秒 15% 减伤
                this.lastPaperTime = battleNow();
                this.paperInterval = 4000;
                this.paperCount = 0;
                this.wahahaGuardUntil = 0;

                // 技能与大招
                this.lastDictationTime = battleNow();
                this.dictationCooldown = 12000;
                this.lastWorkTime = battleNow();
                this.workCooldown = 15000;
                this.lastAccuseTime = battleNow();
                this.accuseCooldown = 25000;
                this.accuseResolveAt = 0;

                this.letterIndex = 0;
            }

            pushText(floatTexts, text, color, dy) {
                if (!floatTexts) return;
                floatTexts.push({
                    x: this.x, y: this.y - this.radius - (dy || 8), text, color,
                    alpha: 1, vy: -0.5, life: 1.4, initialLife: 1.4,
                    currentDamage: 0, targetDamage: 0, isComplete: true
                });
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                const now = battleNow();

                // 被动：以旧换新——自身回 45、最低血量队友回 20，并挂 4 秒 15% 减伤
                if (now - this.lastPaperTime >= this.paperInterval / gameSpeed) {
                    this.lastPaperTime = now;
                    this.paperCount = (this.paperCount % 3) + 1;
                    const myHeal = Math.min(45, this.maxHp - this.hp);
                    if (myHeal > 0) {
                        this.hp += myHeal;
                        showDamageText(this, -myHeal, this);
                    }
                    let low = null;
                    for (const c of allChars) {
                        if (!c || c.team !== this.team || c.hp <= 0 || c.hp >= c.maxHp) continue;
                        if (!low || c.hp / c.maxHp < low.hp / low.maxHp) low = c;
                    }
                    if (low) {
                        const heal = Math.min(20, low.maxHp - low.hp);
                        if (heal > 0) {
                            low.hp += heal;
                            showDamageText(low, -heal, this);
                        }
                    }
                    this.wahahaGuardUntil = now + 4000 / gameSpeed;
                    this.pushText(floatTexts, '以旧换新', '#2ecc71', 8);
                }

                // 大招结算：3 秒后不管真没真讲话都算讲了——全体 80 伤害 + 1.5 秒眩晕，自己回 50
                if (this.accuseResolveAt && now >= this.accuseResolveAt) {
                    this.accuseResolveAt = 0;
                    for (const c of allChars) {
                        if (!c || c.team === this.team || c.hp <= 0 || !c.wahahaAccuseUntil) continue;
                        if (c.wahahaAccuseOwner !== this) continue;
                        c.wahahaAccuseUntil = 0;
                        c.wahahaAccuseOwner = null;
                        if (typeof c.takeDamage === 'function') {
                            const res = c.takeDamage(80, this, floatTexts);
                            const dealt = res && typeof res.damage === 'number' ? res.damage : 80;
                            showDamageText(c, dealt, this);
                        }
                        c.stunTimer = Math.max(c.stunTimer || 0, 1.5);
                        c._ctrlSource = this;
                        recordControl(this, c, 1.5);
                    }
                    const heal = Math.min(50, this.maxHp - this.hp);
                    if (heal > 0) {
                        this.hp += heal;
                        showDamageText(this, -heal, this);
                    }
                    this.pushText(floatTexts, '你讲话了！', '#c0392b', 10);
                }

                this.findTarget(allChars);
                this.attack(projList);
                this.dictation(allChars, floatTexts);
                this.work(allChars, floatTexts);
                this.accuse(allChars, floatTexts);
                this.checkCollision(allChars);
                this.move();
            }

            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }

            // 普攻：单词卡。命中后由弹幕分支挂 1.5 秒「背书」沉默
            attack(projList) {
                const now = battleNow();
                const unity = this._mabaUnityUntil && battleNow() < this._mabaUnityUntil;
                const atMax = this.splitMaxRate > 0 && this.splits.length >= this.maxSplits;
                const interval = this.attackInterval / (atMax ? this.splitMaxRate : 1) / (unity ? (this._mabaUnityAtk || 1) : 1);
                if (now - this.lastAttackTime < interval / gameSpeed) return;
                this.lastAttackTime = now;
                if (!this.target || this.target.hp <= 0) return;
                const angle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
                projList.push({
                    type: 'chalk', x: this.x, y: this.y,
                    vx: Math.cos(angle) * 5, vy: Math.sin(angle) * 5,
                    damage: 55, owner: this, radius: 7, color: '#fff',
                    active: true, wahahaCard: true
                });
            }

            // 听写必须订正：全体 70 伤害 + 3 秒标记；标记期间敌人造成伤害会被抽成回血并反伤
            dictation(allChars, floatTexts) {
                const now = battleNow();
                if (now - this.lastDictationTime < this.dictationCooldown / gameSpeed) return;
                this.lastDictationTime = now;
                for (const c of allChars) {
                    if (!c || c === this || c.team === this.team || c.hp <= 0 || isHiddenTarget(c)) continue;
                    if (typeof c.takeDamage !== 'function') continue;
                    const res = c.takeDamage(70, this, floatTexts);
                    const dealt = res && typeof res.damage === 'number' ? res.damage : 70;
                    showDamageText(c, dealt, this);
                    c.wahahaCorrectUntil = now + 3000 / gameSpeed;
                    c.wahahaCorrectOwner = this;
                }
                this.pushText(floatTexts, '听写必须订正！', '#e67e22', 20);
            }

            // 抓人去干活：远程点名最近敌人，75 伤害 + 2 秒减速/禁攻/每秒 25 伤害（不再把人拉到身边）
            work(allChars, floatTexts) {
                const now = battleNow();
                if (now - this.lastWorkTime < this.workCooldown / gameSpeed) return;
                if (!this.target || this.target.hp <= 0 || isHiddenTarget(this.target)) return;
                this.lastWorkTime = now;
                const t = this.target;
                if (typeof t.takeDamage === 'function') {
                    const res = t.takeDamage(75, this, floatTexts);
                    const dealt = res && typeof res.damage === 'number' ? res.damage : 75;
                    showDamageText(t, dealt, this);
                }
                t.wahahaWorkUntil = now + 2000 / gameSpeed;
                t.wahahaWorkTick = 0;
                t.wahahaWorkOwner = this;
                t._ctrlSource = this;
                recordControl(this, t, 2);
                normalizeVelocity(t);
                if (floatTexts) {
                    floatTexts.push({
                        x: t.x, y: t.y - t.radius - 16, text: '去干活！', color: '#c0392b',
                        alpha: 1, vy: -0.5, life: 1.4, initialLife: 1.4,
                        currentDamage: 0, targetDamage: 0, isComplete: true
                    });
                }
            }

            // 污蔑人讲话：给全场挂 3 秒标记，结算在 update 开头统一处理
            accuse(allChars, floatTexts) {
                const now = battleNow();
                if (now - this.lastAccuseTime < this.accuseCooldown / gameSpeed) return;
                this.lastAccuseTime = now;
                this.accuseResolveAt = now + 3000 / gameSpeed;
                for (const c of allChars) {
                    if (!c || c.team === this.team || c.hp <= 0 || isHiddenTarget(c)) continue;
                    c.wahahaAccuseUntil = this.accuseResolveAt;
                    c.wahahaAccuseOwner = this;
                }
                this.pushText(floatTexts, '都给我站好！', '#9b59b6', 30);
            }

            checkCollision(chars) {
                const now = battleNow();
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team || c.id < this.id) continue;
                    const result = checkSquareCollision(this, c);
                    if (!result.collision) continue;
                    reflectVelocity(this, result.nx, result.ny);
                    reflectVelocity(c, -result.nx, -result.ny);
                    const overlap = result.overlap + 0.5;
                    this.x -= result.nx * overlap * 0.5;
                    this.y -= result.ny * overlap * 0.5;
                    c.x += result.nx * overlap * 0.5;
                    c.y += result.ny * overlap * 0.5;
                    clampToBounds(this);
                    clampToBounds(c);
                    break;
                }
                this.lastCollisionTime = now;
            }

            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                normalizeVelocity(this);
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.wahahaGuardUntil && battleNow() < this.wahahaGuardUntil) damage = damage * 0.85;
                if (this.timeFieldEffect > 0) damage = damage * 1.5;
                if (this.damageReduction > 0) damage = damage * 0.9;
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);

                if (this.wahahaGuardUntil > battleNow()) {
                    ctx.strokeStyle = 'rgba(192,57,43,0.9)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 5, 0, Math.PI * 2);
                    ctx.stroke();
                }
                ctx.restore();
            }
        }

        // 狮王：前期卖血快攻。主动自损换攻速、低血狂暴，靠冲锋/爪击/实心球压制，无任何续航。
        class ShiWang {
            constructor(x, y, color, team, id) {
                this.x = x; this.y = y; this.id = id;
                this.name = '狮王';
                this.color = color;
                this.team = team;
                this.radius = 20;
                this.maxHp = 1000;
                this.hp = 1000;

                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED * 1.15;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;

                this.attackRange = 70;          // 近战爪击触发距离
                this.lastMeleeTime = battleNow();
                this.meleeInterval = 900;
                this.lastBallTime = battleNow() - 1200;
                this.ballInterval = 6000;       // 实心球投掷间隔

                this.lastRoarTime = battleNow();
                this.roarInterval = 6000;
                this.rageUntil = 0;

                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;

                // 血性：每次自损后按本次扣血量获得 3 秒限时增益
                this.bloodCostRatio = 0.05;     // 自损当前生命的 5%
                this.bloodRageUntil = 0;
                this.bloodRageDamage = 0;
                this.bloodRageAttackSpeed = 0;

                // 冲锋：比小突进更长更快，结束后沿冲刺方向继续移动；开局即进入冷却
                this.dashCooldown = 6000;
                this.lastDashTime = battleNow();
                this.dashActive = false;
                this.dashElapsed = 0;
                this.dashDuration = 0.5;
                this.dashSpeedMult = 3.0;
                this.dashDir = 0;
                this._dashHit = false;
                this.moveAngle = this.moveAngle || 0;
            }

            // 自损当前生命的 5%（至少保留 1 血），并按本次扣血量给予 3 秒血性增益
            payBlood(now) {
                const cost = Math.min(Math.round(this.hp * this.bloodCostRatio), Math.max(0, this.hp - 1));
                if (cost <= 0) return 0;
                this.hp -= cost;
                this._hpBefore = this.hp + cost;
                showDamageText(this, cost, this);
                this.bloodRageDamage = Math.min(0.25, cost * 0.004);
                this.bloodRageAttackSpeed = Math.min(0.2, cost * 0.005);
                this.bloodRageUntil = now + 3000 / gameSpeed;
                return cost;
            }

            // 血性：仅在限时增益期间生效，倍率由单次扣血量决定
            furyMultipliers() {
                const active = battleNow() < this.bloodRageUntil;
                return {
                    damage: 1 + (active ? this.bloodRageDamage : 0),
                    attackSpeed: 1 + (active ? this.bloodRageAttackSpeed : 0)
                };
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                const now = battleNow();

                // 主动卖血「咆哮」：自损当前生命 5%，换取 3 秒攻速 ×1.5
                if (now - this.lastRoarTime >= this.roarInterval / gameSpeed) {
                    this.lastRoarTime = now;
                    this.payBlood(now);
                    this.rageUntil = now + 3000 / gameSpeed;
                }

                // 冲锋突进：起手自损当前生命 5%，持续 0.5 秒、速度 ×3，撞到敌人 40 伤 + 眩晕 0.8 秒
                if (!this.dashActive && now - this.lastDashTime >= this.dashCooldown / gameSpeed) {
                    const enemy = findNearestEnemy(this, allChars);
                    if (enemy) {
                        this.lastDashTime = now;
                        this.dashActive = true;
                        this.dashElapsed = 0;
                        this.dashDir = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                        this._dashHit = false;
                        this.payBlood(now);
                    }
                }
                let dashMoved = false;
                if (this.dashActive) {
                    this.dashElapsed += gameSpeed * deltaTime;
                    const dashSpeed = (this.currentSpeed || this.speed) * this.dashSpeedMult * gameSpeed * deltaTime * 60;
                    this.x += Math.cos(this.dashDir) * dashSpeed;
                    this.y += Math.sin(this.dashDir) * dashSpeed;
                    const minX = PADDING + this.radius, maxX = WIDTH - PADDING - this.radius;
                    const minY = PADDING + this.radius, maxY = HEIGHT - PADDING - this.radius;
                    this.x = Math.max(minX, Math.min(maxX, this.x));
                    this.y = Math.max(minY, Math.min(maxY, this.y));
                    dashMoved = true;

                    if (!this._dashHit) {
                        for (const c of allChars) {
                            if (!c || c === this || c.hp <= 0 || c.team === this.team || isHiddenTarget(c)) continue;
                            if (Math.hypot(c.x - this.x, c.y - this.y) < this.radius + c.radius + 10) {
                                const res = c.takeDamage(38, this, floatTexts);
                                showDamageText(c, res.damage, this);
                                c.stunTimer = Math.max(c.stunTimer || 0, 0.8);
                                c._ctrlSource = this;
                                if (typeof recordControl === 'function') recordControl(this, c, 0.8);
                                this._dashHit = true;
                                break;
                            }
                        }
                    }

                    if (this.dashElapsed >= this.dashDuration) {
                        this.dashActive = false;
                        // 突进结束后沿冲刺方向继续移动
                        this.moveAngle = this.dashDir;
                        this.vx = Math.cos(this.dashDir);
                        this.vy = Math.sin(this.dashDir);
                        normalizeVelocity(this);
                    }
                }

                this.checkCollision(allChars);
                this.attack(allChars, projList, floatTexts);
                if (!dashMoved) this.move();
            }

            attack(chars, projList) {
                const now = battleNow();
                const enemy = findNearestEnemy(this, chars);
                if (!enemy) return;

                const dist = Math.hypot(enemy.x - this.x, enemy.y - this.y);
                const angle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                const fury = this.furyMultipliers();
                const rageMult = now < this.rageUntil ? 1.5 : 1;
                const speedMult = fury.attackSpeed * rageMult;

                if (dist <= this.attackRange) {
                    // 近战：猫奶同款三道扇形爪击，命中附加流血
                    if (now - this.lastMeleeTime < this.meleeInterval / speedMult / gameSpeed) return;
                    this.lastMeleeTime = now;

                    const clawLength = this.attackRange - this.radius;
                    for (let i = -1; i <= 1; i++) {
                        const spreadAngle = angle + i * 0.15;
                        const startX = this.x + Math.cos(angle) * this.radius;
                        const startY = this.y + Math.sin(angle) * this.radius;
                        projList.push({
                            type: 'claw',
                            x: startX,
                            y: startY,
                            endX: startX + Math.cos(spreadAngle) * clawLength,
                            endY: startY + Math.sin(spreadAngle) * clawLength,
                            damage: Math.round(20 * fury.damage),
                            owner: this,
                            color: '#e67e22',
                            life: 0.25,
                            length: clawLength,
                            bleed: true
                        });
                    }
                    return;
                }

                // 远程：实心球，飞满投掷距离即落地，不参与飞行途中的碰撞；投掷自损当前生命 5%
                if (now - this.lastBallTime < this.ballInterval / speedMult / gameSpeed) return;
                this.lastBallTime = now;
                this.payBlood(now);
                projList.push({
                    type: 'ironBall',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * 4.5,
                    vy: Math.sin(angle) * 4.5,
                    radius: 14,
                    damage: Math.round(48 * fury.damage),
                    owner: this,
                    color: '#7f8c8d',
                    life: 3,
                    travel: 0,
                    groundRange: Math.max(60, Math.min(dist, 520)),
                    active: true
                });
            }

            checkCollision(chars) {
                const now = battleNow();
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    const result = checkSquareCollision(this, c);
                    if (!result.collision) continue;
                    reflectVelocity(this, result.nx, result.ny);
                    reflectVelocity(c, -result.nx, -result.ny);
                    const overlap = result.overlap + 0.5;
                    this.x -= result.nx * overlap * 0.5;
                    this.y -= result.ny * overlap * 0.5;
                    c.x += result.nx * overlap * 0.5;
                    c.y += result.ny * overlap * 0.5;
                    clampToBounds(this);
                    clampToBounds(c);
                    break;
                }
                this.lastCollisionTime = now;
            }

            move() {
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    const moveSpeed = (this.currentSpeed || this.speed || BASE_SPEED) * getSpeedScale(this);
                    this.x += (this.vx / mag) * moveSpeed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * moveSpeed * gameSpeed * deltaTime * 60;
                }

                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }

                normalizeVelocity(this);
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) damage = damage * 1.5;
                if (this.damageReduction > 0) damage = damage * 0.9;
                this.hp -= damage;
                if (this.hp > this.maxHp) this.hp = this.maxHp;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);

                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 10);

                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 21);
                ctx.restore();
            }
        }

        // 蟑螂王：边走边撒卵（踩中掉血 / 没人踩就孵化小蟑螂），本体近战 + 远程，残血越容易闪避
        class RoachKing {
            constructor(x, y, color, team, id) {
                this.x = x; this.y = y; this.id = id;
                this.name = '蟑螂王';
                this.color = color;
                this.team = team;
                this.radius = 20;
                this.maxHp = 1000;
                this.hp = 1000;

                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;

                this.attackRange = 85;
                this.lastMeleeTime = battleNow();
                this.meleeInterval = 1200;
                this.lastSpitTime = battleNow() - 600;
                this.spitInterval = 2800;

                // 蟑螂卵：边走边掉，最多 3 枚；5 游戏秒没人踩就孵化，踩中则原地爆炸
                this.eggs = [];
                this.explosions = [];
                this.maxEggs = 3;
                this.lastEggTime = battleNow();
                this.eggDropInterval = 5000;
                this.eggRadius = 13;
                this.eggLife = 5;
                this.eggDamage = 28;
                this.eggBlastRadius = 58;

                // 低血闪避
                this.dodgeDash = null;
                this.dodgeBuffUntil = 0;

                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                this.target = null;
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) {
                    this.eggs.length = 0;
                    this.explosions.length = 0;
                    return;
                }
                for (let i = this.explosions.length - 1; i >= 0; i--) {
                    this.explosions[i].life -= gameSpeed * deltaTime;
                    if (this.explosions[i].life <= 0) this.explosions.splice(i, 1);
                }
                this.updateEggs(allChars, floatTexts);
                this.dropEgg();
                this.target = findNearestEnemy(this, allChars);
                if (this.dodgeDash) {
                    this.advanceDodgeDash();
                } else {
                    this.checkCollision(allChars);
                    this.move();
                }
                this.attack(allChars, projList);
            }

            dropEgg() {
                const now = battleNow();
                if (now - this.lastEggTime < this.eggDropInterval / gameSpeed) return;
                if (this.eggs.length >= this.maxEggs) return;
                this.lastEggTime = now;
                const ox = (rng() - 0.5) * 18;
                const oy = (rng() - 0.5) * 18;
                const x = Math.max(PADDING + 8, Math.min(WIDTH - PADDING - 8, this.x + ox));
                const y = Math.max(PADDING + 8, Math.min(HEIGHT - PADDING - 8, this.y + oy));
                this.eggs.push({ x: x, y: y, life: this.eggLife, maxLife: this.eggLife });
            }

            updateEggs(allChars, floatTexts) {
                for (let i = this.eggs.length - 1; i >= 0; i--) {
                    const egg = this.eggs[i];
                    egg.life -= gameSpeed * deltaTime;

                    let stepped = false;
                    for (const c of allChars) {
                        if (!c || c === this || c.hp <= 0 || c.team === this.team) continue;
                        if (isHiddenTarget(c)) continue;
                        if (distance(c.x, c.y, egg.x, egg.y) > this.eggRadius + c.radius * 0.55) continue;
                        stepped = true;
                        break;
                    }

                    if (stepped) {
                        this.explodeEgg(egg, allChars, floatTexts);
                        this.eggs.splice(i, 1);
                        continue;
                    }
                    if (egg.life <= 0) {
                        this.eggs.splice(i, 1);
                        this.hatchRoach(egg);
                    }
                }
            }

            // 卵被踩中：原地爆炸，对范围内所有敌人造成伤害
            explodeEgg(egg, allChars, floatTexts) {
                for (const c of allChars) {
                    if (!c || c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (isHiddenTarget(c)) continue;
                    if (distance(c.x, c.y, egg.x, egg.y) > this.eggBlastRadius + c.radius * 0.5) continue;
                    const result = c.takeDamage(this.eggDamage, this, floatTexts);
                    showDamageText(c, result.damage, this);
                }
                this.explosions.push({ x: egg.x, y: egg.y, life: 0.45, maxLife: 0.45 });
            }

            hatchRoach(egg) {
                // 每代按孵化者自身生命上限的 1/20 递减：1000 → 50 → 2 → 1
                const baseHp = this.maxHp;
                const roach = new RoachMinion(egg.x, egg.y, this.color, this.team, characters.length, baseHp);
                characters.push(roach);
            }

            attack(chars, projList) {
                const now = battleNow();
                const enemy = this.target || findNearestEnemy(this, chars);
                if (!enemy) return;
                const dist = Math.hypot(enemy.x - this.x, enemy.y - this.y);
                const angle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                // 闪避成功后的 2 秒：攻击间隔 -20%
                const speedFactor = now < this.dodgeBuffUntil ? 0.8 : 1;

                if (dist <= this.attackRange) {
                    if (now - this.lastMeleeTime < this.meleeInterval * speedFactor / gameSpeed) return;
                    this.lastMeleeTime = now;
                    const clawLength = this.attackRange - this.radius;
                    for (let i = -1; i <= 1; i += 2) {
                        const startX = this.x + Math.cos(angle) * this.radius;
                        const startY = this.y + Math.sin(angle) * this.radius;
                        projList.push({
                            type: 'claw',
                            x: startX, y: startY,
                            endX: startX + Math.cos(angle + i * 0.18) * clawLength,
                            endY: startY + Math.sin(angle + i * 0.18) * clawLength,
                            damage: 10, owner: this, color: '#8a4b1f',
                            life: 0.25, length: clawLength
                        });
                    }
                    return;
                }

                if (now - this.lastSpitTime < this.spitInterval * speedFactor / gameSpeed) return;
                this.lastSpitTime = now;
                projList.push({
                    type: 'bullet',
                    x: this.x, y: this.y,
                    vx: Math.cos(angle) * 5.5,
                    vy: Math.sin(angle) * 5.5,
                    radius: 7, damage: 10, owner: this,
                    color: '#8a4b1f', life: 3,
                    canBounce: false, maxPenetrate: 1,
                    trail: [], maxTrail: 6
                });
            }

            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    const result = checkSquareCollision(this, c);
                    if (!result.collision) continue;
                    reflectVelocity(this, result.nx, result.ny);
                    reflectVelocity(c, -result.nx, -result.ny);
                    const overlap = result.overlap + 0.5;
                    this.x -= result.nx * overlap * 0.5;
                    this.y -= result.ny * overlap * 0.5;
                    c.x += result.nx * overlap * 0.5;
                    c.y += result.ny * overlap * 0.5;
                    clampToBounds(this);
                    clampToBounds(c);
                    break;
                }
                this.lastCollisionTime = battleNow();
            }

            move() {
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    const moveSpeed = (this.currentSpeed || this.speed || BASE_SPEED) * getSpeedScale(this);
                    this.x += (this.vx / mag) * moveSpeed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * moveSpeed * gameSpeed * deltaTime * 60;
                }
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                normalizeVelocity(this);
            }

            // 安全方向：16 个方向里挑一个弹幕最稀疏的落点（不贴墙、不进危险地面、不往敌人脸上撞）
            pickSafeDirection() {
                const rays = [];
                const hazards = [];
                const enemies = [];
                for (const c of characters) {
                    if (!c || c === this || c.hp <= 0) continue;
                    if (c.team !== this.team && !isHiddenTarget(c)) enemies.push(c);
                    if (c.dustFields && c.dustFields.length) {
                        for (const d of c.dustFields) hazards.push({ x: d.x, y: d.y, r: c.dustRadius || 60 });
                    }
                    if (c.sporeFields && c.sporeFields.length) {
                        for (const f of c.sporeFields) hazards.push({ x: f.x, y: f.y, r: c.sporeRadius || 60 });
                    }
                }

                // 只把敌方弹幕/激光/爪迹当作威胁
                for (const p of projectiles) {
                    if (!p || p.active === false) continue;
                    if (p.owner === this || (p.owner && p.owner.team === this.team)) continue;
                    let dx = 0, dy = 0;
                    if (p.type === 'laser') {
                        dx = p.targetX - p.x; dy = p.targetY - p.y;
                    } else if (p.type === 'claw') {
                        dx = p.endX - p.x; dy = p.endY - p.y;
                    } else if (typeof p.vx === 'number' && typeof p.vy === 'number') {
                        dx = p.vx; dy = p.vy;
                    }
                    const len = Math.hypot(dx, dy);
                    if (len < 0.01) continue;
                    rays.push({ x: p.x, y: p.y, dx: dx / len, dy: dy / len, range: Math.max(len, 200) });
                }

                const step = 52;
                const minX = PADDING + this.radius, maxX = WIDTH - PADDING - this.radius;
                const minY = PADDING + this.radius, maxY = HEIGHT - PADDING - this.radius;
                let best = null;

                for (let i = 0; i < 16; i++) {
                    const angle = (Math.PI * 2 / 16) * i;
                    const tx = Math.max(minX, Math.min(maxX, this.x + Math.cos(angle) * step));
                    const ty = Math.max(minY, Math.min(maxY, this.y + Math.sin(angle) * step));
                    const moveLen = Math.hypot(tx - this.x, ty - this.y);

                    let score = 0;

                    // 贴墙/贴角被钳制导致几乎没位移，直接重罚
                    if (moveLen < step * 0.6) score -= 0.45;

                    const wallMargin = Math.min(tx - minX, maxX - tx, ty - minY, maxY - ty);
                    score += 0.25 * Math.min(1, wallMargin / 60);

                    // 弹道净空：落点离弹道越远越安全
                    let clear = 240;
                    for (const r of rays) {
                        const rx = tx - r.x, ry = ty - r.y;
                        const along = rx * r.dx + ry * r.dy;
                        if (along < -20 || along > r.range) continue;
                        clear = Math.min(clear, Math.abs(rx * -r.dy + ry * r.dx));
                    }
                    score += 0.6 * Math.min(1, clear / 90);

                    let inHazard = false;
                    for (const h of hazards) {
                        if (Math.hypot(h.x - tx, h.y - ty) < h.r) { inHazard = true; break; }
                    }
                    if (inHazard) score -= 0.15;

                    // 敌人压迫：落点越贴近敌人越危险（原来只看弹幕，没弹幕时会往敌人身上闪）
                    let enemyPressure = 0;
                    for (const e of enemies) {
                        const d = Math.hypot(e.x - tx, e.y - ty);
                        if (d < 130) enemyPressure = Math.max(enemyPressure, 1 - d / 130);
                    }
                    score -= 0.7 * enemyPressure;

                    if (!best || score > best.score) best = { score: score, x: tx, y: ty, angle: angle };
                }
                return best || { x: this.x, y: this.y, angle: 0 };
            }

            tryDodge(floatTexts) {
                const spot = this.pickSafeDirection();
                const dx = spot.x - this.x;
                const dy = spot.y - this.y;
                const dist = Math.hypot(dx, dy);
                // 冲刺而非瞬移：0.18 秒内滑到安全点，期间不是无敌，仍会被其他弹幕命中
                if (dist > 1) {
                    this.dodgeDash = {
                        fromX: this.x, fromY: this.y,
                        toX: spot.x, toY: spot.y,
                        elapsed: 0, duration: 180
                    };
                }
                if (floatTexts) {
                    floatTexts.push({
                        x: this.x, y: this.y - this.radius - 18, text: '闪避',
                        color: '#2ecc71', alpha: 1, vy: -0.5,
                        life: 1, initialLife: 1,
                        currentDamage: 0, targetDamage: 0, isComplete: true
                    });
                }
                return true;
            }

            advanceDodgeDash() {
                const dash = this.dodgeDash;
                dash.elapsed += gameSpeed * deltaTime * 1000;
                const t = Math.min(1, dash.elapsed / dash.duration);
                this.x = dash.fromX + (dash.toX - dash.fromX) * t;
                this.y = dash.fromY + (dash.toY - dash.fromY) * t;
                clampToBounds(this);
                if (t >= 1) this.dodgeDash = null;
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) damage = damage * 1.5;
                if (this.damageReduction > 0) damage = damage * 0.9;

                const now = battleNow();

                // 低血闪避：只对单次 ≥15 的直接伤害判定，粉笔灰/流血等持续小跳伤无法触发；
                // 不设内置冷却，每次受击都独立判定
                if (damage >= 15 && this.hp > 0) {
                    const missing = 1 - Math.max(0, this.hp) / this.maxHp;
                    const chance = Math.min(0.78, 0.18 + 0.60 * Math.pow(Math.max(0, missing), 1.5));
                    if (rng() < chance) {
                        this.tryDodge(floatTexts);
                        this.dodgeBuffUntil = now + 2000 / gameSpeed;
                        return { killed: false, damage: 0 };
                    }
                }

                this.hp -= damage;
                if (this.hp > this.maxHp) this.hp = this.maxHp;
                if (this.hp <= 0) {
                    this.hp = 0;
                    this.eggs.length = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);

                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 14);
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 25);
                ctx.restore();
            }

            // 地面层：卵画在角色下方（render 循环里通过该钩子调用）
            drawRoachEggs(ctx) {
                if (this.hp <= 0) return;
                for (const egg of this.eggs) {
                    ctx.save();
                    ctx.translate(egg.x, egg.y);
                    ctx.fillStyle = '#e8dcc4';
                    ctx.strokeStyle = '#8a6b45';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, this.eggRadius * 0.72, this.eggRadius, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    ctx.restore();
                }
                for (const fx of this.explosions) {
                    const progress = 1 - Math.max(0, fx.life) / fx.maxLife;
                    const r = this.eggBlastRadius * (0.35 + 0.65 * progress);
                    ctx.save();
                    ctx.globalAlpha = Math.max(0, 1 - progress);
                    ctx.fillStyle = 'rgba(220,120,40,0.35)';
                    ctx.beginPath();
                    ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#c85a1f';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }
            }
        }

        // 孵出的蟑螂：与蟑螂王逻辑一致（撒卵孵化 / 双爪近战 / 远程弹 / 低血闪避冲刺 / 碰撞移动），
        // 每一代生命与上限都按孵化者的 1/20 递减：1000 → 50 → 2 → 1
        class RoachMinion extends RoachKing {
            constructor(x, y, color, team, id, parentMaxHp) {
                super(x, y, color, team, id);
                this.isRoachMinion = true;
                this.name = '小蟑螂';
                this.maxHp = Math.max(1, Math.floor(parentMaxHp / 20));
                this.hp = this.maxHp;
            }
        }

        // 彩色粉笔灰调色板：每片领域独立取色，绘制阶段不调用 rng，保证战斗确定性
        const CHALK_DUST_COLORS = [
            '#e74c3c', '#e67e22', '#f1c40f', '#2ecc71',
            '#1abc9c', '#3498db', '#9b59b6', '#ff6fb5'
        ];

        // 粉笔之神·白蛋：白蛋的神格化形态，独立可选角色（平衡档）
        class BaiDanGod {
            constructor(x, y, color, team, id) {
                this.x = x; this.y = y; this.id = id;
                this.name = '粉笔之神·白蛋';
                this.color = color;
                this.maxHp = 1000; this.hp = 1000;
                this.team = team;
                this.radius = 20;               // 与其它角色统一体积

                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;

                this.lastAttackTime = battleNow();
                this.attackInterval = 1500;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                this.target = null;

                // 神之连击：上限 5，每层 +6%；打空不清零（弹体带 keepComboOnMiss）
                this.comboCount = 0;
                this.maxCombo = 5;
                this.comboBonus = 0.06;
                this.chalkCombo = true;          // 供 updateProjectiles 的连击判定识别

                // 攻击：每次出手随机三选一（散射 / 蓄力粉笔 / 粉笔灰团）
                this.isCharging = false;
                this.chargeRemain = 0;
                this.chargeTotal = 0.8;
                this.chargeDuration = 0.8;
                this.heavyChargeDuration = 1.2;
                this.scatterChance = 0.5;        // 散射 50%
                this.chargedChance = 0.25;       // 蓄力粉笔 25%，其余 25% 为纯粉笔灰团
                this.pendingAction = 'scatter';
                this.volleyCount = 3;            // 扇形散射弹数
                this.spreadAngle = 0.9;          // 扇形总张角（±0.45 rad）
                this.volleySpeed = 5.5;
                this.volleyDamage = 12;          // 12–18
                this.volleyDamageRange = 7;
                this.heavyDamage = 60;           // 60–85
                this.heavyDamageRange = 26;
                this.heavySpeed = 5;
                this.heavyRadius = 12;

                // 粉笔灰：彩色地面粉尘领域，进入者减速、掉血并眩晕
                this.dustFields = [];
                this.maxDustFields = 2;
                this.dustRadius = 65;
                this.dustLife = 5;
                this.dustSlow = 0.2;
                this.dustDamage = 12;
                this.dustTickInterval = 0.4;     // 领域内每 0.4 秒结算一次伤害
                this.dustThrowSpeed = 6.5;       // 粉笔灰团飞行速度
                this.dustThrowRange = 260;       // 粉笔灰团最远投掷距离
                this.dustStunRefresh = 0.15;     // 领域内持续刷新眩晕
                this.dustStunMaxChain = 1.2;     // 连续眩晕上限，防止被永久锁住
                this.dustStunImmune = 2.0;
                this.lastDustColorIndex = -1;

                // 全鸡汉堡：每 9 秒自动吃下，获得 4 秒限时增益（攻速 / 弹数 / 增伤 / 回血）
                this.lastBurgerTime = battleNow();
                this.burgerInterval = 9000;
                this.burgerBuffDuration = 3;
                this.burgerBuffTimer = 0;
                this.buffAttackRate = 1.5;      // 攻击间隔缩短 1/3
                this.buffExtraBullets = 1;
                this.buffDamageScale = 1.3;
                this.burgerHeal = 15;
            }

            get burgerBuffActive() { return this.burgerBuffTimer > 0; }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                this.updateDust(allChars, floatTexts);
                this.updateBurgerBuff(floatTexts);
                this.attack(projList);
                this.checkCollision(allChars, floatTexts);
                this.move();
            }

            attack(projList) {
                const now = battleNow();
                const interval = this.attackInterval / gameSpeed / (this.burgerBuffActive ? this.buffAttackRate : 1);
                if (this.isCharging) {
                    this.chargeRemain -= gameSpeed * deltaTime;
                    if (this.chargeRemain <= 0) {
                        this.isCharging = false;
                        this.executePendingAttack(projList);
                    }
                    return;
                }
                if (now - this.lastAttackTime < interval) return;
                this.lastAttackTime = now;
                this.target = findNearestEnemy(this, characters) || this.target;
                if (!this.target) return;
                this.pendingAction = this.pickAttackAction();
                this.chargeTotal = this.pendingAction === 'charged' ? this.heavyChargeDuration : this.chargeDuration;
                this.isCharging = true;
                this.chargeRemain = this.chargeTotal;
            }

            // 每次出手用种子 RNG 随机抽一种动作，保证同种子可复现
            pickAttackAction() {
                const r = rng();
                if (r < this.scatterChance) return 'scatter';
                if (r < this.scatterChance + this.chargedChance) return 'charged';
                return 'dust';
            }

            executePendingAttack(projList) {
                const action = this.pendingAction || 'scatter';
                const enemy = this.target || findNearestEnemy(this, characters);
                if (!enemy) return;
                const baseAngle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                if (action === 'scatter') this.fireChalkVolley(projList, enemy, baseAngle);
                else if (action === 'charged') this.fireChargedChalk(projList, enemy, baseAngle);
                else this.throwChalkDust(projList, enemy, baseAngle);
            }

            // 随机动作①散射：3 发扇形粉笔弹，不带粉笔灰团（Liberty 借用也走这里）
            fireChalkVolley(projList, enemy, baseAngle) {
                enemy = enemy || this.target || findNearestEnemy(this, characters);
                if (!enemy) return;
                if (typeof baseAngle !== 'number') baseAngle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                const scale = (1 + this.comboCount * this.comboBonus) * (this.burgerBuffActive ? this.buffDamageScale : 1);
                const count = this.volleyCount + (this.burgerBuffActive ? this.buffExtraBullets : 0);
                const wobble = (rng() - 0.5) * 0.12;
                for (let i = 0; i < count; i++) {
                    const t = count === 1 ? 0.5 : i / (count - 1);
                    const angle = baseAngle + wobble + (t - 0.5) * this.spreadAngle + (rng() - 0.5) * 0.08;
                    const dmg = Math.floor((this.volleyDamage + Math.floor(rng() * this.volleyDamageRange)) * scale);
                    projList.push({
                        type: 'chalk',
                        x: this.x, y: this.y,
                        vx: Math.cos(angle) * this.volleySpeed,
                        vy: Math.sin(angle) * this.volleySpeed,
                        damage: dmg, owner: this, radius: 6, color: '#fff',
                        active: true, comboCount: this.comboCount,
                        keepComboOnMiss: true
                    });
                }
            }

            // 随机动作②蓄力粉笔：蓄力 1.2 秒，只打一发大号重击，不带粉笔灰团
            fireChargedChalk(projList, enemy, baseAngle) {
                enemy = enemy || this.target || findNearestEnemy(this, characters);
                if (!enemy) return;
                if (typeof baseAngle !== 'number') baseAngle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                const scale = (1 + this.comboCount * this.comboBonus) * (this.burgerBuffActive ? this.buffDamageScale : 1);
                const heavyDmg = Math.floor((this.heavyDamage + Math.floor(rng() * this.heavyDamageRange)) * scale);
                projList.push({
                    type: 'chalk',
                    x: this.x, y: this.y,
                    vx: Math.cos(baseAngle) * this.heavySpeed,
                    vy: Math.sin(baseAngle) * this.heavySpeed,
                    damage: heavyDmg, owner: this, radius: this.heavyRadius, color: '#f1c40f',
                    active: true, comboCount: this.comboCount,
                    keepComboOnMiss: true, isChargedChalk: true
                });
            }

            // 随机动作③粉笔灰团：只扔灰、不发射弹体；飞到敌人附近落地，落地处才展开领域
            throwChalkDust(projList, enemy, baseAngle) {
                const throwDist = Math.max(60, Math.min(distance(this.x, this.y, enemy.x, enemy.y), this.dustThrowRange));
                const dustColor = this.pickDustColor();
                projList.push({
                    type: 'chalk',
                    x: this.x, y: this.y,
                    vx: Math.cos(baseAngle) * this.dustThrowSpeed,
                    vy: Math.sin(baseAngle) * this.dustThrowSpeed,
                    damage: 0, owner: this, radius: 9, color: dustColor,
                    active: true, isDustBomb: true, dustOwner: this,
                    dustColor: dustColor, dustRadius: this.dustRadius,
                    groundRange: throwDist, travel: 0
                });
            }

            pickDustColor() {
                let idx = Math.floor(rng() * CHALK_DUST_COLORS.length);
                if (idx === this.lastDustColorIndex) idx = (idx + 1) % CHALK_DUST_COLORS.length;
                this.lastDustColorIndex = idx;
                return CHALK_DUST_COLORS[idx];
            }

            spawnChalkDust(x, y, forcedColor) {
                const cx = Math.max(PADDING, Math.min(WIDTH - PADDING, x));
                const cy = Math.max(PADDING, Math.min(HEIGHT - PADDING, y));
                const color = forcedColor || this.pickDustColor();
                // 领域内的彩色颗粒在生成时固定，draw 阶段不再消耗随机数
                const specks = [];
                for (let i = 0; i < 7; i++) {
                    const a = rng() * Math.PI * 2;
                    const r = rng() * this.dustRadius * 0.8;
                    specks.push({
                        dx: Math.cos(a) * r, dy: Math.sin(a) * r,
                        radius: 2 + rng() * 3,
                        color: CHALK_DUST_COLORS[Math.floor(rng() * CHALK_DUST_COLORS.length)]
                    });
                }
                this.dustFields.push({
                    x: cx, y: cy, life: this.dustLife, tick: 0,
                    color: color, specks: specks
                });
                if (this.dustFields.length > this.maxDustFields) this.dustFields.shift();
            }

            updateDust(allChars, floatTexts) {
                for (let i = this.dustFields.length - 1; i >= 0; i--) {
                    const d = this.dustFields[i];
                    d.life -= gameSpeed * deltaTime;
                    if (d.life <= 0) { this.dustFields.splice(i, 1); continue; }
                    d.tick += gameSpeed * deltaTime;
                    const doTick = d.tick >= this.dustTickInterval;
                    if (doTick) d.tick -= this.dustTickInterval;
                    for (const c of allChars) {
                        if (c === this || c.hp <= 0 || c.team === this.team) continue;
                        if (distance(c.x, c.y, d.x, d.y) > this.dustRadius + c.radius * 0.5) continue;
                        c.slowTimer = Math.max(c.slowTimer || 0, this.dustSlow);
                        c._ctrlSource = this;
                        // 区域内持续眩晕；连续眩晕过久给一段免疫，避免被永久锁住
                        if (!(c.chalkDizzyImmune > 0) && !(c.stunTimer > 0)) {
                            c.chalkDizzy = Math.max(c.chalkDizzy || 0, this.dustStunRefresh);
                            c._ctrlSource = this;
                            c.chalkDizzyChain = (c.chalkDizzyChain || 0) + gameSpeed * deltaTime;
                            if (c.chalkDizzyChain >= this.dustStunMaxChain) {
                                c.chalkDizzyImmune = this.dustStunImmune;
                                c.chalkDizzyChain = 0;
                            }
                        }
                        // 区域内持续掉血，跳字统一红色
                        if (doTick) {
                            const result = c.takeDamage(this.dustDamage, this, floatTexts);
                            showDamageText(c, result.damage, this);
                        }
                    }
                }
            }

            updateBurgerBuff(floatTexts) {
                const now = battleNow();
                if (now - this.lastBurgerTime >= this.burgerInterval / gameSpeed) {
                    this.lastBurgerTime = now;
                    this.burgerBuffTimer = this.burgerBuffDuration;
                    if (this.hp > 0) {
                        const healed = Math.min(this.burgerHeal, this.maxHp - this.hp);
                        if (healed > 0) {
                            this.hp += healed;
                            showDamageText(this, -healed, this);
                        }
                    }
                }
                if (this.burgerBuffTimer > 0) {
                    this.burgerBuffTimer = Math.max(0, this.burgerBuffTimer - gameSpeed * deltaTime);
                }
            }

            checkCollision(chars, floatTexts) {
                const now = battleNow();
                for (const c of chars) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    const col = checkSquareCollision(this, c);
                    if (!col.collision) continue;
                    if (now - this.lastCollisionTime >= this.collisionCooldown / gameSpeed) {
                        this.lastCollisionTime = now;
                        if (typeof c.takeDamage !== 'function') continue;
                        const result = c.takeDamage(30, this, floatTexts);
                        showDamageText(c, result.damage, this);
                        const healed = Math.min(10, this.maxHp - this.hp);
                        if (healed > 0) {
                            this.hp += healed;
                            showDamageText(this, -healed, this);
                        }
                        this.comboCount = 0;
                    }
                    reflectVelocity(this, col.nx, col.ny);
                    reflectVelocity(c, -col.nx, -col.ny);
                    const overlap = col.overlap + 0.5;
                    this.x -= col.nx * overlap * 0.5;
                    this.y -= col.ny * overlap * 0.5;
                    c.x += col.nx * overlap * 0.5;
                    c.y += col.ny * overlap * 0.5;
                    clampToBounds(this);
                    clampToBounds(c);
                    break;
                }
            }

            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                normalizeVelocity(this);
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) damage = damage * 1.5;
                if (this.damageReduction > 0) damage = damage * 0.9;
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            // 粉笔灰领域：绝对坐标，由主 draw() 在地面层统一调用。
            // 不能只写在 draw(ctx) 里 —— 普通对局走的是通用绘制分支，不会调用角色自身的 draw()。
            drawDustFields(ctx) {
                for (const d of this.dustFields) {
                    ctx.save();
                    // 落地后领域与圆环常亮，不随剩余时间衰减，直到 life 归零一起消失
                    ctx.globalAlpha = 0.30;
                    ctx.fillStyle = d.color;
                    ctx.beginPath();
                    ctx.arc(d.x, d.y, this.dustRadius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.globalAlpha = 0.9;
                    ctx.strokeStyle = d.color;
                    ctx.lineWidth = 3;
                    ctx.stroke();
                    ctx.globalAlpha = 0.55;
                    ctx.lineWidth = 1.5;
                    ctx.setLineDash([6, 6]);
                    ctx.beginPath();
                    ctx.arc(d.x, d.y, this.dustRadius * 0.72, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.globalAlpha = 0.85;
                    for (const s of d.specks) {
                        ctx.fillStyle = s.color;
                        ctx.beginPath();
                        ctx.arc(d.x + s.dx, d.y + s.dy, s.radius, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();
                }
            }

            // 白蛋阵亡后 update() 会提前 return，领域 life 不再递减；由主循环单独推进
            tickDustLife() {
                for (let i = this.dustFields.length - 1; i >= 0; i--) {
                    this.dustFields[i].life -= gameSpeed * deltaTime;
                    if (this.dustFields[i].life <= 0) this.dustFields.splice(i, 1);
                }
            }

            // 相对坐标的专属 HUD：通用绘制分支与变身分支都会挂上
            // 已取消绘制：蓄力进度环、蓄力期间的动作名（下一次攻击类型）、汉堡技能冷却倒计时
            // 机制本身保留（0.8 / 1.2 秒蓄力、随机三选一、每 9 秒汉堡），只是不再提前透露信息
            drawStatusOverlay(ctx) {
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                if (this.comboCount > 0) {
                    ctx.fillStyle = '#e74c3c';
                    ctx.fillText(`连击: ${this.comboCount}/${this.maxCombo}`, 0, -this.radius - 25);
                }
                if (this.burgerBuffActive) {
                    ctx.fillStyle = '#e67e22';
                    ctx.fillText(`汉堡增益: ${this.burgerBuffTimer.toFixed(1)}s`, 0, -this.radius - 35);
                }
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);
                this.drawStatusOverlay(ctx);
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                ctx.restore();
            }
        }
        
        class HeiDan {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '黑蛋';
                this.color = color;
                this.maxHp = 1000;
                this.hp = 1000;
                this.team = team;
                this.radius = 20;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 2000;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                this.isCharging = false;
                this.chargeStartTime = 0;
                this.chargeVx = 0;
                this.chargeVy = 0;
                this.target = null;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                this.findTarget(allChars);
                this.checkCollision(allChars, floatTexts);
                this.attack(projList, floatTexts);
                this.move();
            }
            
            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }
            
            attack(projList, floatTexts) {
                const now = battleNow();
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                
                if (!this.target) return;
                
                this.lastAttackTime = now;
                this.isCharging = true;
                this.chargeStartTime = now;
                
                const angle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
                // 冲锋速度不再写死 / 覆盖 vx：基础移速 ×5，位移每帧再乘自身速度倍率
                const chargeSpeed = getChargeSpeed(this, 5);
                this.chargeVx = Math.cos(angle) * chargeSpeed;
                this.chargeVy = Math.sin(angle) * chargeSpeed;
            }
            
            checkCollision(chars, floatTexts) {
                if (this.isCharging) return;
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                if (this.isCharging) {
                    const now = battleNow();
                    if (now - this.chargeStartTime >= 0.8 * 1000 / gameSpeed) {
                        this.isCharging = false;
                        this.chargeVx = 0;
                        this.chargeVy = 0;
                        normalizeVelocity(this);
                    }
                    const chargeScale = getSpeedScale(this);
                    this.x += this.chargeVx * chargeScale * gameSpeed * deltaTime * 60;
                    this.y += this.chargeVy * chargeScale * gameSpeed * deltaTime * 60;
                    
                    if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                        // 撞墙按法线反弹冲锋向量，冲完剩余时间；普通速度同步反向以免结束后折返
                        this.chargeVx *= -1;
                        this.vx *= -1;
                        this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                        normalizeVelocity(this);
                    }
                    if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                        this.chargeVy *= -1;
                        this.vy *= -1;
                        this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                        normalizeVelocity(this);
                    }
                    
                    for (const c of characters) {
                        if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (c === this || c.hp <= 0 || c.team === this.team) continue;
                        
                        const result = checkSquareCollision(this, c);
                        if (result.collision) {
                            const damageResult = c.takeDamage(90, this, floatingTexts);
                            showDamageText(c, damageResult.damage, this);
                            
                            const nx = result.nx;
                            const ny = result.ny;
                            
                            const dotProduct = c.vx * nx + c.vy * ny;
                            c.vx -= 2 * dotProduct * nx;
                            c.vy -= 2 * dotProduct * ny;
                            
                            // 冲锋位移走 chargeVx/chargeVy，反弹必须反射这组向量；
                            // 否则黑蛋会贴着敌人继续原方向冲、反复结算 90 伤害
                            const myDot = this.chargeVx * nx + this.chargeVy * ny;
                            this.chargeVx -= 2 * myDot * nx;
                            this.chargeVy -= 2 * myDot * ny;
                            // 普通速度也沿同一法线反弹，冲锋结束后不会突然折回原方向
                            reflectVelocity(this, nx, ny);
                            
                            const overlap = result.overlap + 1;
                            c.x += nx * overlap;
                            c.y += ny * overlap;
                            
                            this.x -= nx * overlap;
                            this.y -= ny * overlap;
                            
                            break;
                        }
                        
                        if (c.splits) {
                            for (let j = 0; j < c.splits.length; j++) {
                                const split = c.splits[j];
                                const splitResult = checkSquareCollision(this, { ...split, radius: c.radius * 0.7 });
                                if (splitResult.collision) {
                                    if (!split.chargeHits || !split.chargeHits.includes(this)) {
                                        split.hp -= 75;
                                        showDamageText({ x: split.x, y: split.y }, 75, this);
                                        if (split.hp <= 0) {
                                            c.splits.splice(j, 1);
                                            j--;
                                        } else {
                                            if (!split.chargeHits) split.chargeHits = [];
                                            split.chargeHits.push(this);
                                        }
                                    }
                                } else {
                                    if (split.chargeHits && split.chargeHits.includes(this)) {
                                        split.chargeHits = split.chargeHits.filter(ch => ch !== this);
                                    }
                                }
                            }
                        }
                    }
                    
                    clampToBounds(this);
                } else {
                    this.x += this.vx * gameSpeed * deltaTime * 60;
                    this.y += this.vy * gameSpeed * deltaTime * 60;
                    
                    if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                        this.vx *= -1;
                        this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                    }
                    if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                        this.vy *= -1;
                        this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                    }
                    
                    normalizeVelocity(this);
                }
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                let reduced = false;
                if (rng() < 0.3) {
                    damage = damage * 0.5;
                    reduced = true;
                }
                this.hp -= damage;
                if (reduced && floatTexts) {
                    floatTexts.push({
                        x: this.x,
                        y: this.y - 30,
                        text: '肥肉护体!',
                        color: '#ffd700',
                        alpha: 1,
                        vy: -0.5,
                        life: 2,
                        initialLife: 2,
                        currentDamage: 0,
                        targetDamage: 0,
                        isComplete: true
                    });
                }
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                ctx.restore();
            }
        }
        
        class ShiNianZhiHou {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '十年之后';
                this.color = color;
                this.maxHp = 1000;
                this.hp = 1000;
                this.team = team;
                this.radius = 20;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.baseSpeed = BASE_SPEED;
                this.currentSpeed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.currentSpeed;
                this.vy = Math.sin(this.moveAngle) * this.currentSpeed;
                
                this.baseAttack = 16;
                this.attackBonus = 0;
                this.partnerDead = false;
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 2200;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                this.lastFragmentTime = battleNow();
                this.fragmentInterval = 5000;
                this.target = null;
                
                this.timeFieldActive = false;
                this.timeFieldDuration = 0;
                this.timeFieldRadius = 60;
                this.timeFieldX = 0;
                this.timeFieldY = 0;
                
                this.memoryFragments = [];
                
                this.timeHistory = [];
                this.lastRecordTime = battleNow();
                this.backtrackCooldown = 15000;
                this.lastBacktrackTime = battleNow();
                this.hasBacktracked = false;
                
                this.timeCorruption = 0;
                this.lastCorruptionDamageTime = battleNow();
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                updateTwinBond(this, 'isTwinTenUnit', allChars);
                
                const now = battleNow();
                
                if (now - this.lastCorruptionDamageTime >= 1000 / gameSpeed) {
                    this.timeCorruption += 5;
                    const damage = Math.min(Math.floor(this.timeCorruption * 0.05), 10);
                    const result = this.takeDamage(damage, this, floatTexts);
                    showDamageText(this, result.damage, this);
                    this.lastCorruptionDamageTime = now;
                }
                if (now - this.lastRecordTime >= 50 / gameSpeed) {
                    this.timeHistory.push({
                        time: now,
                        x: this.x,
                        y: this.y,
                        vx: this.vx,
                        vy: this.vy,
                        hp: this.hp,
                        attackBonus: this.attackBonus,
                        timeCorruption: this.timeCorruption
                    });
                    this.lastRecordTime = now;
                    
                    while (this.timeHistory.length > 0 && now - this.timeHistory[0].time > 3000 / gameSpeed) {
                        this.timeHistory.shift();
                    }
                }
                
                this.findTarget(allChars);
                this.checkCollision(allChars, floatTexts);
                this.attack(projList, floatTexts);
                this.updateFragments(allChars, floatTexts);
                this.move();
            }
            
            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }
            
            attack(projList, floatTexts) {
                const now = battleNow();
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                
                if (!this.target) return;
                
                this.lastAttackTime = now;
                
                const angle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
                const damage = Math.round((this.baseAttack + this.attackBonus) * (this.partnerDead ? TWIN_ENRAGE_MULTIPLIER : 1));
                
                projList.push({
                    type: 'timePulse',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * 3.0,
                    vy: Math.sin(angle) * 3.0,
                    damage: damage,
                    owner: this,
                    life: 1,
                    radius: 15,
                    hit: false,
                    color: this.color
                });
            }
            
            updateFragments(allChars, floatTexts) {
                const now = battleNow();
                if (now - this.lastFragmentTime < this.fragmentInterval / gameSpeed) return;
                
                this.lastFragmentTime = now;
                const angle = rng() * Math.PI * 2;
                const dist = 50 + rng() * 50;
                let x = this.x + Math.cos(angle) * dist;
                let y = this.y + Math.sin(angle) * dist;
                
                x = Math.max(PADDING + 10, Math.min(WIDTH - PADDING - 10, x));
                y = Math.max(PADDING + 10, Math.min(HEIGHT - PADDING - 10, y));
                
                this.memoryFragments.push({
                    x: x,
                    y: y,
                    radius: 8,
                    color: this.color
                });
            }
            
            checkCollision(chars, floatTexts) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0) continue;
                    if (c.slamState && c.slamState !== 'idle') continue;
                    
                    const sameTeam = c.team === this.team;
                    if (sameTeam && !(this.isTwinTenUnit && c.isTwinTenUnit)) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
                
                for (let i = this.memoryFragments.length - 1; i >= 0; i--) {
                    const frag = this.memoryFragments[i];
                    let hit = false;
                    
                    for (const c of chars) {
                        if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (c.hp <= 0) continue;
                        
                        const dist = distance(c.x, c.y, frag.x, frag.y);
                        if (dist < c.radius + frag.radius) {
                            if (c.team === this.team) {
                                c.damageReduction = 6;
                            } else {
                                const damageResult = c.takeDamage(40, this, floatTexts);
                                showDamageText(c, damageResult.damage, this);
                                
                                this.currentSpeed = Math.max(0.3, this.currentSpeed - 0.01);
                                const speedMag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                                if (speedMag > 0.01) {
                                    this.vx = (this.vx / speedMag) * this.currentSpeed;
                                    this.vy = (this.vy / speedMag) * this.currentSpeed;
                                }
                            }
                            this.memoryFragments.splice(i, 1);
                            hit = true;
                            break;
                        }
                        
                        if (c.splits) {
                            for (let j = 0; j < c.splits.length; j++) {
                                const split = c.splits[j];
                                const splitDist = distance(split.x, split.y, frag.x, frag.y);
                                if (splitDist < c.radius * 0.7 + frag.radius) {
                                    if (!split.fragmentHits || !split.fragmentHits.includes(frag)) {
                                        split.hp -= 40;
                                        showDamageText({ x: split.x, y: split.y }, 40, this);
                                        if (split.hp <= 0) {
                                            c.splits.splice(j, 1);
                                            j--;
                                        } else {
                                            if (!split.fragmentHits) split.fragmentHits = [];
                                            split.fragmentHits.push(frag);
                                        }
                                    }
                                } else {
                                    if (split.fragmentHits && split.fragmentHits.includes(frag)) {
                                        split.fragmentHits = split.fragmentHits.filter(f => f !== frag);
                                    }
                                }
                            }
                        }
                        if (hit) break;
                    }
                }
            }
            
            move() {
                if (this.timeFieldActive) {
                    this.timeFieldDuration--;
                    if (this.timeFieldDuration <= 0) {
                        this.timeFieldActive = false;
                    }
                }
                
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                
                this.attackBonus = Math.min(100, this.attackBonus + 2);
                
                if (this.hp <= 0) {
                    const now = battleNow();
                    if (!this.hasBacktracked && this.timeHistory.length > 0) {
                        const targetTime = now - 3000 / gameSpeed;
                        let bestRecord = this.timeHistory[0];
                        for (const record of this.timeHistory) {
                            if (Math.abs(record.time - targetTime) < Math.abs(bestRecord.time - targetTime)) {
                                bestRecord = record;
                            }
                        }
                        
                        this.x = bestRecord.x;
                        this.y = bestRecord.y;
                        this.vx = bestRecord.vx;
                        this.vy = bestRecord.vy;
                        const restoredHp = bestRecord.hp;
                        const healAmount = restoredHp - this.hp;
                        this.hp = restoredHp;
                        this.attackBonus = bestRecord.attackBonus;
                        this.timeCorruption = bestRecord.timeCorruption;
                        this.hasBacktracked = true;
                        
                        if (healAmount > 0) {
                            showDamageText(this, -healAmount, this);
                        }
                        
                        floatTexts.push({
                            x: this.x,
                            y: this.y - 30,
                            text: '时光回溯!',
                            color: '#9b59b6',
                            alpha: 1,
                            vy: -0.5,
                            life: 3,
                            initialLife: 3,
                            currentDamage: 0,
                            targetDamage: 0,
                            isComplete: true
                        });
                        
                        return { killed: false, damage: damage };
                    }
                    
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                const corruptionAlpha = Math.min(0.5, this.timeCorruption * 0.01);
                ctx.fillStyle = `rgba(155, 89, 182, ${corruptionAlpha})`;
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius + 10, 0, Math.PI * 2);
                ctx.fill();
                
                if (this.timeFieldActive) {
                    const alpha = this.timeFieldDuration / 60;
                    ctx.fillStyle = `rgba(155, 89, 182, ${alpha * 0.3})`;
                    ctx.beginPath();
                    ctx.arc(this.timeFieldX, this.timeFieldY, this.timeFieldRadius, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.strokeStyle = `rgba(155, 89, 182, ${alpha})`;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(this.timeFieldX, this.timeFieldY, this.timeFieldRadius, 0, Math.PI * 2);
                    ctx.stroke();
                    
                    ctx.strokeStyle = `rgba(155, 89, 182, ${alpha * 0.5})`;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.arc(this.timeFieldX, this.timeFieldY, this.timeFieldRadius * 0.7, 0, Math.PI * 2);
                    ctx.stroke();
                    
                    ctx.beginPath();
                    ctx.arc(this.timeFieldX, this.timeFieldY, this.timeFieldRadius * 0.4, 0, Math.PI * 2);
                    ctx.stroke();
                }
                
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                ctx.restore();
                
                for (const frag of this.memoryFragments) {
                    ctx.fillStyle = 'rgba(155, 89, 182, 0.6)';
                    ctx.beginPath();
                    ctx.arc(frag.x, frag.y, frag.radius, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
        
        // 续时·十年之后：辅助/生存/控制形态。核心是「寿元池」——掠时脉冲抽取敌人当前血量注入寿元，
        // 寿元再转化为治疗/护盾/衰老；保留每局 1 次的全队时光回溯；开局淡入召唤一个上限 1000、
        // 当前血量随机 300–900 的「未来的自己」作为独立友方单位参战（选人只占 1 个名额），
        // 两者互不干涉：没有淡出/换人/接替，血量高低互不影响，各自独立战斗与阵亡。
        class ShiNianContinue {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '续时·十年之后';
                this.color = color;
                this.team = team;
                this.radius = 20;
                this.maxHp = 1000;
                this.hp = 1000;
                this.speed = BASE_SPEED;

                const angle = rng() * Math.PI * 2;
                this.vx = Math.cos(angle) * this.speed;
                this.vy = Math.sin(angle) * this.speed;
                normalizeVelocity(this);

                this.target = null;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;

                this.baseAttack = 50;
                this.attackInterval = 2200;
                this.lastAttackTime = battleNow() - 1000;

                this.isContinueUnit = true;
                this.isFutureSelf = false;
                this.futureSelf = null;
                this.futureInitialHp = 0;   // 「未来的自己」入场初始血量，本体淡出离场的触发阈值
                this.isRetreating = false;  // 本体血量低于该阈值时渐渐淡出离场（不算阵亡、不被接管）
                this.retreatFadeSpeed = 2.5;
                this.rewindCharges = 1;

                this.lifespan = 0;
                this.maxLifespan = 300;
                this.lastLifespanMilestone = 0;

                this.lastGuardTime = battleNow();
                this.guardInterval = 15000;
                this.lastAgeTime = battleNow();
                this.ageInterval = 8000;

                this.fadeAlpha = 0;
                this.fadeInSpeed = 2.5;
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;

                // 本体血量低于「未来的自己」入场初始血量 → 渐渐淡出离场（不算阵亡、不被接管）。
                // 退场期间完全不行动、不可被直接命中；淡出结束血量归零，由主循环按队伍存活判定胜负。
                if (this.isRetreating) {
                    this.fadeAlpha -= gameSpeed * deltaTime * this.retreatFadeSpeed;
                    if (this.fadeAlpha <= 0) {
                        this.fadeAlpha = 0;
                        this.hp = 0;
                    }
                    return;
                }

                // 入场淡入：只在开局推进一次，淡入期间照常行动；不存在换人/接替，不再重复淡入
                if (this.fadeAlpha < 1) {
                    this.fadeAlpha = Math.min(1, this.fadeAlpha + gameSpeed * deltaTime * this.fadeInSpeed);
                }

                // 只有本体（非分身）会触发淡出离场；阈值是未来的入场初始血量，不是其当前血量
                if (!this.isFutureSelf && this.futureInitialHp > 0 && this.hp < this.futureInitialHp) {
                    this.isRetreating = true;
                    this.untargetable = true;
                    floatTexts.push({
                        x: this.x, y: this.y - 34, text: '淡出离场', color: '#f1c40f',
                        alpha: 1, vy: -0.5, life: 2, initialLife: 2,
                        currentDamage: 0, targetDamage: 0, isComplete: true
                    });
                    return;
                }

                const now = battleNow();

                // 续命输注：寿元每跨过一个 100 档位结算一次
                const milestone = Math.floor(this.lifespan / 100);
                if (milestone > this.lastLifespanMilestone) {
                    this.lastLifespanMilestone = milestone;
                    const mates = allChars.filter(c => c && c.team === this.team && c.hp > 0);
                    const injured = mates.filter(c => c.hp < c.maxHp);
                    if (injured.length) {
                        let low = injured[0];
                        for (const c of injured) {
                            if (c.hp / c.maxHp < low.hp / low.maxHp) low = c;
                        }
                        const healed = Math.min(60, low.maxHp - low.hp);
                        if (healed > 0) {
                            low.hp += healed;
                            showDamageText(low, -healed, this);
                        }
                        low.continueGuardUntil = now + 2000 / gameSpeed;
                    } else {
                        for (const c of mates) applyTempAttackSpeed(c, 1.1, 3000);
                    }
                }

                // 归元护盾：每 15 游戏秒消耗半数寿元，按 1:1.2 给全队护盾并清除负面层数
                if (now - this.lastGuardTime >= this.guardInterval / gameSpeed && this.lifespan >= 50) {
                    this.lastGuardTime = now;
                    const cost = Math.ceil(this.lifespan / 2);
                    this.lifespan -= cost;
                    this.lastLifespanMilestone = Math.floor(this.lifespan / 100);
                    const shield = Math.round(cost * 1.2);
                    for (const c of allChars) {
                        if (!c || c.team !== this.team || c.hp <= 0) continue;
                        c.continueShield = (c.continueShield || 0) + shield;
                        c.viscousStacks = Math.max(0, (c.viscousStacks || 0) - 2);
                        c.sugarStacks = Math.max(0, (c.sugarStacks || 0) - 2);
                        c.oxidationStacks = Math.max(0, (c.oxidationStacks || 0) - 2);
                    }
                }

                // 时缚衰老：每 8 游戏秒对最近敌人施加移速×0.6、攻速×0.7 的 3 秒衰老；
                // 寿元每满 100 额外附带 1 秒常规减速（最多 3 秒）
                if (now - this.lastAgeTime >= this.ageInterval / gameSpeed && this.target && this.target.hp > 0) {
                    this.lastAgeTime = now;
                    const t = this.target;
                    t.ageSlowTimer = Math.max(t.ageSlowTimer || 0, 3);
                    applyTempAttackSpeed(t, 0.7, 3000);
                    const extraSlow = Math.min(3, Math.floor(this.lifespan / 100));
                    if (extraSlow > 0) t.slowTimer = Math.max(t.slowTimer || 0, extraSlow);
                    t._ctrlSource = this;
                }

                this.findTarget(allChars);
                this.checkCollision(allChars);
                this.attack(projList);
                this.move();
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) damage = damage * 1.5;
                if (this.damageReduction > 0) damage = damage * 0.9;
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }

            attack(projList) {
                const now = battleNow();
                const unity = this._mabaUnityUntil && battleNow() < this._mabaUnityUntil;
                const atMax = this.splitMaxRate > 0 && this.splits.length >= this.maxSplits;
                const interval = this.attackInterval / (atMax ? this.splitMaxRate : 1) / (unity ? (this._mabaUnityAtk || 1) : 1);
                if (now - this.lastAttackTime < interval / gameSpeed) return;
                if (!this.target || this.target.hp <= 0) return;
                this.lastAttackTime = now;
                const angle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
                projList.push({
                    type: 'timePulse',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * 3.0,
                    vy: Math.sin(angle) * 3.0,
                    damage: this.baseAttack,
                    owner: this,
                    life: 1,
                    radius: 15,
                    hit: false,
                    color: this.color
                });
            }

            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0) continue;
                    if (c.untargetable || (c.slamState && c.slamState !== 'idle')) continue;
                    if (c.team === this.team && !(c.isTwinTenUnit && this.isTwinTenUnit)) continue;
                    if (c.id > this.id) continue;
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        reflectVelocity(this, result.nx, result.ny);
                        reflectVelocity(c, -result.nx, -result.ny);
                        const overlap = result.overlap + 0.5;
                        this.x -= result.nx * overlap * 0.5;
                        this.y -= result.ny * overlap * 0.5;
                        c.x += result.nx * overlap * 0.5;
                        c.y += result.ny * overlap * 0.5;
                        clampToBounds(this);
                        clampToBounds(c);
                        break;
                    }
                }
            }

            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.globalAlpha = Math.max(0, Math.min(1, this.fadeAlpha));
                ctx.translate(this.x, this.y);

                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);

                if (this.continueShield > 0) {
                    ctx.strokeStyle = 'rgba(46, 204, 113, 0.9)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 6, 0, Math.PI * 2);
                    ctx.stroke();
                }

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${Math.round(this.maxHp)}`, 0, -this.radius - 15);

                const barW = this.radius * 2;
                ctx.fillStyle = 'rgba(142, 68, 173, 0.3)';
                ctx.fillRect(-this.radius, this.radius + 4, barW, 4);
                ctx.fillStyle = '#8e44ad';
                ctx.fillRect(-this.radius, this.radius + 4, barW * (this.lifespan / this.maxLifespan), 4);

                ctx.restore();
            }
        }

        // 双生·十年的第二形态：20，定期飞至敌人头顶并砸落
        class ErShi {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '20';
                this.radius = 20;
                // 独立出场 1000 血；双生·十年组合在 createFighter 中显式覆盖为各 500
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;
                
                const angle = rng() * Math.PI * 2;
                this.vx = Math.cos(angle) * this.speed;
                this.vy = Math.sin(angle) * this.speed;
                normalizeVelocity(this);
                
                this.target = null;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                
                // 砸击状态机：idle → ascend → dive → recover → idle
                this.slamState = 'idle';
                this.slamInterval = 1700;   // 砸击间隔 1.7 秒（独立 20）
                this.lastSlamTime = battleNow();
                this.slamRadius = 88;       // 砸击范围 88
                this.slamDamage = 120;      // 砸击伤害 120（独立 20）
                this.slamTarget = null;
                this.slamAnchorX = 0;
                this.slamAnchorY = 0;
                this.slamImpactX = 0;
                this.slamImpactY = 0;
                this.slamStartX = 0;
                this.slamStartY = 0;
                this.slamPhaseTime = 0;
                this.slamAscendDuration = 600;
                this.slamDiveDuration = 180;
                this.slamRecoverDuration = 350;
                this.slamFx = 0;
                this.slamBonusDamage = 0;
                this.slamBonusRate = 0.4;   // 空中受击转化为砸击增伤的比例（加强：0.3 → 0.4）
                this.isTwinTenUnit = false;
                this.ignoreBodyCollision = false;
                this.partnerDead = false;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                if (!this.isStraightUnit) updateTwinBond(this, 'isTwinTenUnit', allChars);
                this.slamFx = Math.max(0, this.slamFx - gameSpeed * deltaTime);
                
                const now = battleNow();
                
                if (this.slamState === 'idle') {
                    this.target = findNearestEnemy(this, allChars);
                    this.checkCollision(allChars);
                    this.move();
                    
                    if (this.target && now - this.lastSlamTime >= this.slamInterval / gameSpeed) {
                        this.beginSlam(now);
                    }
                    return;
                }
                
                if (this.slamState === 'ascend') {
                    if (!this.slamTarget || this.slamTarget.hp <= 0) {
                        this.slamState = 'idle';
                        this.slamTarget = null;
                        this.lastSlamTime = now;
                        this.ignoreBodyCollision = false;
                        this.slamBonusDamage = 0;
                        return;
                    }
                    
                    const t = Math.min(1, (now - this.slamPhaseTime) / (this.slamAscendDuration / gameSpeed));
                    const eased = t * t * (3 - 2 * t); // smoothstep 缓动
                    this.x = this.slamStartX + (this.slamAnchorX - this.slamStartX) * eased;
                    this.y = this.slamStartY + (this.slamAnchorY - this.slamStartY) * eased;
                    this.vx = 0;
                    this.vy = 0;
                    clampToBounds(this);
                    
                    if (t >= 1) {
                        this.slamState = 'dive';
                        this.slamPhaseTime = now;
                        this.slamStartX = this.x;
                        this.slamStartY = this.y;
                    }
                    return;
                }
                
                if (this.slamState === 'dive') {
                    const t = Math.min(1, (now - this.slamPhaseTime) / (this.slamDiveDuration / gameSpeed));
                    const eased = t * t; // ease-in 加速下砸
                    // 从正上方沿 z 轴垂直砸落，x 保持锁定值
                    this.x = this.slamImpactX;
                    this.y = this.slamStartY + (this.slamImpactY - this.slamStartY) * eased;
                    this.vx = 0;
                    this.vy = 0;
                    clampToBounds(this);
                    
                    if (t >= 1) {
                        this.resolveSlam(allChars, floatTexts);
                        this.ignoreBodyCollision = false;
                        this.slamState = 'recover';
                        this.slamPhaseTime = now;
                        this.slamFx = 0.45;
                        this.lastSlamTime = now;
                        this.slamTarget = null;
                    }
                    return;
                }
                
                if (this.slamState === 'recover') {
                    if (now - this.slamPhaseTime >= this.slamRecoverDuration / gameSpeed) {
                        this.slamState = 'idle';
                        const a = rng() * Math.PI * 2;
                        this.vx = Math.cos(a) * this.speed;
                        this.vy = Math.sin(a) * this.speed;
                        normalizeVelocity(this);
                    }
                }
            }
            
            beginSlam(now) {
                this.slamState = 'ascend';
                this.slamPhaseTime = now;
                this.slamStartX = this.x;
                this.slamStartY = this.y;
                this.slamTarget = this.target;
                this.ignoreBodyCollision = true;
                // 目标位置只在发动时锁定一次
                const target = this.slamTarget;
                this.slamImpactX = target.x;
                this.slamImpactY = target.y;
                this.slamAnchorX = target.x;
                this.slamAnchorY = Math.max(
                    PADDING + this.radius,
                    target.y - target.radius - this.radius - 6
                );
            }
            
            resolveSlam(allChars, floatTexts) {
                const ix = this.slamImpactX;
                const iy = this.slamImpactY;
                const slamDamage = Math.round((this.slamDamage + this.slamBonusDamage) * (this.partnerDead ? TWIN_ENRAGE_MULTIPLIER : 1));
                this.slamBonusDamage = 0;
                
                for (const c of allChars) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (distance(c.x, c.y, ix, iy) <= this.slamRadius + c.radius) {
                        const result = c.takeDamage(slamDamage, this, floatTexts);
                        showDamageText(c, result.damage, this);
                    }
                    
                    // 与项目约定一致：范围伤害同样要打到分身
                    if (c.splits) {
                        for (let j = c.splits.length - 1; j >= 0; j--) {
                            const split = c.splits[j];
                            if (distance(split.x, split.y, ix, iy) <= this.slamRadius + c.radius * 0.7) {
                                split.hp -= slamDamage;
                                showDamageText({ x: split.x, y: split.y, name: '分身' }, slamDamage, this);
                                if (split.hp <= 0) c.splits.splice(j, 1);
                            }
                        }
                    }
                }
            }
            
            checkCollision(chars) {
                if (this.slamState !== 'idle') return;
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0) continue;
                    if (c.slamState && c.slamState !== 'idle') continue;
                    
                    const sameTeam = c.team === this.team;
                    if (sameTeam && !(this.isTwinTenUnit && c.isTwinTenUnit)) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                if (this.slamState === 'ascend' || this.slamState === 'dive') {
                    this.slamBonusDamage += damage * (this.slamBonusRate || 0.4);
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
        }
        
        class MaoNai {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '猫奶';
                this.color = color;
                this.maxHp = 1000;
                this.hp = 1000;
                this.team = team;
                this.radius = 20;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 1050;
                this.attackRange = 110;
                this.baseClawDamage = 40;
                this.partnerDead = false;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                // 只有双生·猫日里的猫奶才结算羁绊；独立出场没有同伴，不触发「同伴阵亡」增伤
                if (this.isShuangshengUnit) updateTwinBond(this, 'isShuangshengUnit', allChars);
                
                this.checkCollision(allChars);
                this.attack(allChars, projList, floatTexts);
                this.move();
            }
            
            attack(chars, projList, floatTexts) {
                const now = battleNow();
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                
                let closestEnemy = null;
                let minDist = Infinity;
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    const dist = distance(this.x, this.y, c.x, c.y);
                    if (dist < this.attackRange && dist < minDist) {
                        minDist = dist;
                        closestEnemy = c;
                    }
                }
                
                if (!closestEnemy) return;
                
                this.lastAttackTime = now;
                
                const angle = Math.atan2(closestEnemy.y - this.y, closestEnemy.x - this.x);
                const perpAngle = angle + Math.PI / 2;
                
                const clawLength = this.attackRange - this.radius;
                for (let i = -1; i <= 1; i++) {
                    const spreadAngle = angle + i * 0.15;
                    const startX = this.x + Math.cos(angle) * this.radius;
                    const startY = this.y + Math.sin(angle) * this.radius;
                    const endX = startX + Math.cos(spreadAngle) * clawLength;
                    const endY = startY + Math.sin(spreadAngle) * clawLength;
                    
                    projList.push({
                        type: 'claw',
                        x: startX,
                        y: startY,
                        endX: endX,
                        endY: endY,
                        damage: Math.round(this.baseClawDamage * (this.partnerDead ? TWIN_ENRAGE_MULTIPLIER : 1)),
                        owner: this,
                        color: this.color,
                        life: 0.25,
                        length: clawLength
                    });
                }
            }
            
            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0) continue;
                    
                    const sameTeam = c.team === this.team;
                    if (sameTeam && !(this.isShuangshengUnit && c.isShuangshengUnit)) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                ctx.save();
                ctx.translate(this.x, this.y);

                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);

                ctx.restore();
            }
        }
        
        // 猫奶新形态「猫拳·猫奶」：纯近身缠斗
        // 主动「猫猫拳」：敌人进入身周后快速连续挥出单道低伤害爪痕，命中额外减速；
        // 被动「猫爪格挡」：身周出现敌方远程弹幕时，按概率挥爪将其击破
        class MaoNaiFist {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '猫拳·猫奶';
                this.color = color;
                this.team = team;
                this.radius = 20;
                this.maxHp = 1000;
                this.hp = 1000;

                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;

                this.attackRange = 64;
                this.lastFistTime = battleNow();
                this.fistInterval = 125;
                this.fistDamage = 15;
                this.fistSlow = 1.2;

                // 爪印：连续命中叠加，每层让后续爪痕 +2 伤害（最多 8 层），3 秒未命中清空
                this.clawMarkStacks = 0;
                this.clawMarkMax = 8;
                this.clawMarkBonus = 2;
                this.clawMarkDuration = 3000;
                this.lastClawHitTime = -1e9;

                // 格挡是「偶尔神抽」，不是持续消弹：低概率 + 长冷却 + 只挡迎面弹幕
                this.deflectChance = 0.2;
                this.deflectRange = 52;
                this.deflectCooldown = 1500;
                this.lastDeflectTime = -1e9;

                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                this.deflectProjectiles(projList);
                this.checkCollision(allChars);
                this.attack(allChars, projList);
                this.move();
            }

            attack(chars, projList) {
                const now = battleNow();
                if (now - this.lastFistTime < this.fistInterval / gameSpeed) return;

                // 超过 3 游戏秒没有命中，爪印清零
                if (this.clawMarkStacks > 0 && now - this.lastClawHitTime > this.clawMarkDuration / gameSpeed) {
                    this.clawMarkStacks = 0;
                }

                const enemy = findNearestEnemy(this, chars);
                if (!enemy || enemy.hp <= 0) return;
                const dx = enemy.x - this.x;
                const dy = enemy.y - this.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist > this.attackRange + enemy.radius) return;

                this.lastFistTime = now;
                const angle = Math.atan2(dy, dx);
                // 每拳在瞄准方向左右各最多偏 30°，挥出扇形乱拳
                const swingAngle = angle + (rng() - 0.5) * (Math.PI / 3);
                const startX = this.x + Math.cos(angle) * this.radius;
                const startY = this.y + Math.sin(angle) * this.radius;
                const clawLength = this.attackRange - this.radius;
                projList.push({
                    type: 'claw',
                    x: startX,
                    y: startY,
                    endX: startX + Math.cos(swingAngle) * clawLength,
                    endY: startY + Math.sin(swingAngle) * clawLength,
                    damage: this.fistDamage + this.clawMarkStacks * this.clawMarkBonus,
                    owner: this,
                    color: this.color,
                    life: 0.16,
                    length: clawLength,
                    slowOnHit: this.fistSlow
                });
            }

            // 被动：只处理有速度的飞行弹幕（子弹 / 粉笔 / 脏话 / 代码等），
            // 激光与爪迹没有 vx/vy，不纳入格挡
            deflectProjectiles(projList) {
                const now = battleNow();
                if (now - this.lastDeflectTime < this.deflectCooldown / gameSpeed) return;

                // 先找最近的「迎面飞来」弹幕；冷却结束时只掷一次骰子，
                // 避免多枚弹幕同帧把概率叠成必定触发
                let nearest = null;
                let nearestDist = Infinity;
                for (const p of projList) {
                    if (!p || p.active === false || p.noHit || p.deflected) continue;
                    if (typeof p.vx !== 'number' || typeof p.vy !== 'number') continue;
                    if (p.owner === this || (p.owner && p.owner.team === this.team)) continue;
                    const dx = p.x - this.x;
                    const dy = p.y - this.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist > this.deflectRange + (p.radius || 0)) continue;
                    // 只挡朝自己飞来的弹幕：速度与「弹→我」方向同向
                    if (p.vx * -dx + p.vy * -dy <= 0) continue;
                    if (dist < nearestDist) {
                        nearestDist = dist;
                        nearest = p;
                    }
                }
                if (!nearest) return;
                if (rng() >= this.deflectChance) return;

                this.lastDeflectTime = now;
                nearest.active = false;
                const dx = nearest.x - this.x;
                const dy = nearest.y - this.y;
                const angle = Math.atan2(dy, dx);
                const cx = this.x + Math.cos(angle) * this.radius;
                const cy = this.y + Math.sin(angle) * this.radius;
                projList.push({
                    type: 'claw',
                    noHit: true,
                    x: cx,
                    y: cy,
                    endX: cx + Math.cos(angle) * 30,
                    endY: cy + Math.sin(angle) * 30,
                    damage: 0,
                    owner: this,
                    color: this.color,
                    life: 0.18,
                    length: 30
                });
            }

            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (c.id > this.id) continue;

                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;

                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);

                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;

                        clampToBounds(this);
                        clampToBounds(c);

                        break;
                    }
                }
            }

            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;

                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }

                normalizeVelocity(this);
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) damage = damage * 1.5;
                if (this.damageReduction > 0) damage = damage * 0.9;

                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            draw(ctx) {
                if (this.hp <= 0) return;

                ctx.save();
                ctx.translate(this.x, this.y);

                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);

                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);

                ctx.restore();
            }
        }

        // 双生·猫日的第二形态：刘川川，发射脏话文字弹幕
        class LiuChuanChuan {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '刘川川';
                this.radius = 20;
                // 独立出场 1000 血；双生·猫日组合在 createFighter 中显式覆盖为各 500
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 1300;
                this.attackRange = 220;
                this.target = null;
                this.profanities = ['废物', '菜鸡', '滚开', '闭嘴', '丢人', '胡说', '就这', '呵呵'];
                this.baseAttack = 45;
                this.partnerDead = false;
                
                // 红温模式：猫奶被击杀后永久进入，伤害与射速提升
                this.isRedHot = false;
                this.redHotInterval = 750;
                this.redHotDamage = 90;
                this.redHotWords = ['红温!', '破防!', '急了!', '炸了!'];
                // 单独出场的红温改为周期技能：每 7 游戏秒自动红温 2 游戏秒
                this.soloRedHotInterval = 7000;
                this.soloRedHotDuration = 2000;
                this.lastSoloRedHotTime = battleNow();
                this.soloRedHotEndTime = 0;
                
                // 连续命中：弹幕累计命中 5 次后眩晕目标 3 秒，任一发落空则重新计数
                this.hitStreak = 0;
                this.streakStunHits = 5;
                this.streakStunDuration = 3;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                if (!this.isStraightUnit) updateTwinBond(this, 'isShuangshengUnit', allChars);
                
                const now = battleNow();
                if (this.isStraightUnit) {
                    // 单独出场：红温改为周期自动技能，每 7 游戏秒触发、持续 2 游戏秒
                    if (!this.isRedHot) {
                        if (now - this.lastSoloRedHotTime >= this.soloRedHotInterval / gameSpeed) {
                            this.isRedHot = true;
                            this.lastSoloRedHotTime = now;
                            this.soloRedHotEndTime = now + this.soloRedHotDuration / gameSpeed;
                        }
                    } else if (now >= this.soloRedHotEndTime) {
                        this.isRedHot = false;
                    }
                } else if (this.partnerDead && !this.isRedHot) {
                    // 双生组合：猫奶阵亡后永久红温，保持原羁绊规则
                    this.isRedHot = true;
                    if (floatTexts) {
                        floatTexts.push({
                            x: this.x,
                            y: this.y - this.radius - 20,
                            text: '红温！！',
                            color: '#e74c3c',
                            alpha: 1,
                            vy: -0.5,
                            life: 1.1,
                            initialLife: 1.1
                        });
                    }
                }
                
                this.findTarget(allChars);
                this.attack(projList);
                this.checkCollision(allChars);
                this.move();
            }
            
            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }
            
            attack(projList) {
                const now = battleNow();
                const interval = this.isRedHot ? this.redHotInterval : this.attackInterval;
                if (now - this.lastAttackTime < interval / gameSpeed) return;
                if (!this.target || this.target.hp <= 0) return;
                
                const dx = this.target.x - this.x;
                const dy = this.target.y - this.y;
                if (Math.sqrt(dx * dx + dy * dy) > this.attackRange) return;
                
                this.lastAttackTime = now;
                const angle = Math.atan2(dy, dx);
                const speed = this.isRedHot ? 5.4 : 4.5;
                const words = this.isRedHot ? this.redHotWords : this.profanities;
                
                projList.push({
                    type: 'whistle',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    damage: this.isRedHot ? this.redHotDamage : this.baseAttack,
                    color: this.isRedHot ? '#e74c3c' : '#8e44ad',
                    life: this.isRedHot ? 1.4 : 1.2,
                    radius: this.isRedHot ? 16 : 13,
                    text: words[Math.floor(rng() * words.length)],
                    owner: this,
                    skipTeamHit: true
                });
            }
            
            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0) continue;
                    
                    const sameTeam = c.team === this.team;
                    if (sameTeam && !(this.isShuangshengUnit && c.isShuangshengUnit)) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
        }
        
        class MaBa {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '马八';
                this.color = color;
                this.maxHp = 1000;
                this.hp = 1000;
                this.team = team;
                this.radius = 20;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 1000;
                this.lastSplitTime = battleNow();
                this.splitInterval = 7000;
                this.maxSplits = 8;
                this.splitHp = 60;
                this.splits = [];
                this.splitExplosion = { damage: 30, radius: 60 };
                // 肉鸽流派可调参数
                this.splitAttackInterval = 1500;
                this.splitDamage = 34;
                this.splitRadius = 5;
                this.splitBullets = 1;
                this.splitPierce = 0;
                // 肉鸽卡牌扩展
                this.chalkRadiusMul = 1;
                this.chalkSpeedMul = 1;
                this.chalkPierce = 0;
                this.splitDeathBarrage = 0;   // 死亡时环形弹幕数量
                this.splitAutoDetonate = 0;   // >0 时存在该秒数后自爆
                this.splitChain = 0;          // 爆炸连锁概率
                this.splitDeathBuff = 0;      // 每次分身死亡叠加的伤害
                this.splitMaxRate = 0;        // 满分身时攻速加成（如 1.2）
                this.splitSyncChance = 0;     // 多分身同步额外弹概率
                this.splitLowHpBoom = 0;      // 残血爆炸增伤系数
                this.splitSacrificeChain = 0; // 死亡连锁引爆概率
                this.splitFocus = 0;          // 集中火力：多分身同目标增伤
                this.chalkHoming = 0;         // 轻微追踪
                this.chalkSplitOnHit = 0;     // 命中分裂数量
                this.chalkBounce = 0;         // 命中弹射概率
                this.chalkBoom = 0;           // 命中微型爆炸半径
                this.chalkSlow = 0;           // 命中减速秒数
                this.chalkKnockback = 0;      // 命中击退力度
                this.splitLinger = 0;         // 爆炸余波：区域持续时间
                this.deathField = 0;          // 死亡领域：区域附带减速
                this.chalkStorm = 0;          // 粉笔风暴：命中生成区域
                this.zones = [];
                this._splitDeathStacks = 0;
                this._splitDeathUntil = 0;
                this._splitBlasts = [];
                this.canSplit = true;
                this.target = null;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;

                for (let i = this._splitBlasts.length - 1; i >= 0; i--) {
                    this._splitBlasts[i].life -= gameSpeed * deltaTime;
                    if (this._splitBlasts[i].life <= 0) this._splitBlasts.splice(i, 1);
                }

                this.attack(projList);
                this.updateZones();
                this.split(floatTexts);
                this.updateSplits(projList);
                this.checkCollision(allChars);
                this.move();
            }
            
            attack(projList) {
                const now = battleNow();
                const unity = this._mabaUnityUntil && battleNow() < this._mabaUnityUntil;
                const atMax = this.splitMaxRate > 0 && this.splits.length >= this.maxSplits;
                const interval = this.attackInterval / (atMax ? this.splitMaxRate : 1) / (unity ? (this._mabaUnityAtk || 1) : 1);
                if (now - this.lastAttackTime < interval / gameSpeed) return;
                
                this.lastAttackTime = now;
                
                const otherChar = findNearestEnemy(this, characters);
                if (!otherChar) return;
                
                const angle = Math.atan2(otherChar.y - this.y, otherChar.x - this.x);
                projList.push({
                    type: 'chalk',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * 6 * (this.chalkSpeedMul || 1),
                    vy: Math.sin(angle) * 6 * (this.chalkSpeedMul || 1),
                    damage: 35,
                    owner: this,
                    radius: 5 * (this.chalkRadiusMul || 1),
                    pierce: this.chalkPierce || 0,
                    homing: this.chalkHoming || 0,
                    splitOnHit: this.chalkSplitOnHit || 0,
                    bounceChance: this.chalkBounce || 0,
                    boomRadius: this.chalkBoom || 0,
                    slowOnHit: this.chalkSlow || 0,
                    knockback: this.chalkKnockback || 0,
                    stormZone: this.chalkStorm || 0,
                    color: this.color,
                    active: true
                });
            }
            
            split(floatTexts) {
                if (!this.canSplit) return;
                if (this.splits.length >= this.maxSplits) return;
                
                const now = battleNow();
                if (now - this.lastSplitTime < this.splitInterval / gameSpeed) return;
                
                this.lastSplitTime = now;
                
                const angleStep = (Math.PI * 2) / this.maxSplits;
                const baseAngle = angleStep * this.splits.length;
                
                const baseDist = 40;
                const splitX = this.x + Math.cos(baseAngle) * baseDist;
                const splitY = this.y + Math.sin(baseAngle) * baseDist;
                
                const split = {
                    x: splitX,
                    y: splitY,
                    hp: this.splitHp,
                    maxHp: this.splitHp,
                    baseAngle: baseAngle,
                    target: null,
                    lastAttackTime: battleNow()
                };
                // 人数补偿是永久增益：分身同样套用
                split.team = this.team;
                split._baseMaxHp = this.splitHp;
                applyMatchHandicap(split);
                // 分身阵亡时爆炸：所有扣血入口都经过 hp 的 setter，无需逐个改伤害点
                const owner = this;
                let splitHp = split.hp;
                Object.defineProperty(split, 'hp', {
                    get: function () { return splitHp; },
                    set: function (value) {
                        splitHp = value;
                        if (splitHp <= 0 && !split._exploded) {
                            split._exploded = true;
                            owner.explodeSplit(split);
                        }
                    },
                    configurable: true,
                    enumerable: true
                });
                this.splits.push(split);
            }

            // 分身爆炸：对范围内敌人造成伤害，并留下短暂扩散圈
            explodeSplit(split) {
                const cfg = this.splitExplosion;
                for (const c of characters) {
                    if (!c || c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (isHiddenTarget(c)) continue;
                    if (Math.hypot(c.x - split.x, c.y - split.y) > cfg.radius + c.radius * 0.5) continue;
                    const eliteMul = (c.isElite || c.isRogueBoss) ? (this.splitEliteBonus || 1) : 1;
                    const lowHpMul = this.splitLowHpBoom ? (1 + (1 - Math.max(0, split.hp) / Math.max(1, split.maxHp || 1)) * this.splitLowHpBoom) : 1;
                    const res = c.takeDamage(Math.round(cfg.damage * eliteMul * lowHpMul), this, floatingTexts);
                    showDamageText(c, res.damage, this);
                }
                this._splitBlasts.push({ x: split.x, y: split.y, life: 0.4, maxLife: 0.4 });

                // 爆炸余波 / 死亡领域：留下持续伤害区域
                if (this.splitLinger > 0) {
                    this.addZone(split.x, split.y, cfg.radius, this.splitLinger, Math.max(4, Math.round(cfg.damage * 0.18)), this.deathField ? 1.2 : 0);
                }

                // 死亡弹幕：向四周发射一圈粉笔
                if (this.splitDeathBarrage > 0) {
                    for (let b = 0; b < this.splitDeathBarrage; b++) {
                        const a = (Math.PI * 2 / this.splitDeathBarrage) * b;
                        projectiles.push({
                            type: 'chalk', x: split.x, y: split.y,
                            vx: Math.cos(a) * 6, vy: Math.sin(a) * 6,
                            damage: Math.round((this.splitDamage || 34) * 0.8),
                            owner: this, radius: this.splitRadius || 5,
                            color: this.color, active: true
                        });
                    }
                }
                // 连锁爆破：概率在附近敌人处再爆一次
                if (this.splitChain > 0 && rng() < this.splitChain) {
                    const near = findNearestEnemy(this, characters);
                    if (near) {
                        const chainDmg = Math.round(cfg.damage * 0.5);
                        const res2 = near.takeDamage(chainDmg, this, floatingTexts);
                        showDamageText(near, res2.damage, this);
                        this._splitBlasts.push({ x: near.x, y: near.y, life: 0.3, maxLife: 0.3 });
                    }
                }
                // 连锁献祭：概率让附近分身立即进入自毁
                if (this.splitSacrificeChain > 0 && rng() < this.splitSacrificeChain) {
                    (this.splits || []).forEach(function (other) {
                        if (other !== split && other.hp > 0 && Math.hypot(other.x - split.x, other.y - split.y) < cfg.radius) {
                            other.hp = 0;
                        }
                    });
                }
                // 血肉燃料：每次牺牲叠短时增伤
                if (this.splitDeathBuff > 0) {
                    this._splitDeathStacks = Math.min(0.6, (this._splitDeathStacks || 0) + this.splitDeathBuff);
                    this._splitDeathUntil = battleNow() + 4000;
                }
            }
            
            addZone(x, y, radius, life, dmg, slow) {
                this.zones.push({ x: x, y: y, radius: radius, life: life, maxLife: life, tick: 0, dmg: dmg, slow: slow || 0 });
                if (this.zones.length > 8) this.zones.shift();
            }

            spawnStormZone(x, y) {
                if (!this.chalkStorm) return;
                this.addZone(x, y, 55, 3, Math.max(3, Math.round((this.splitDamage || 34) * 0.15)), 0.6);
            }

            updateZones() {
                for (let i = 0; i < this.zones.length; i++) {
                    const z = this.zones[i];
                    z.life -= gameSpeed * deltaTime;
                    z.tick -= gameSpeed * deltaTime;
                    if (z.tick <= 0) {
                        z.tick = 0.5;
                        for (const c of characters) {
                            if (!c || c === this || c.hp <= 0 || c.team === this.team) continue;
                            if (Math.hypot(c.x - z.x, c.y - z.y) > z.radius + c.radius) continue;
                            const res = c.takeDamage(z.dmg, this, floatingTexts);
                            showDamageText(c, res.damage, this);
                            if (z.slow > 0) c.slowTimer = Math.max(c.slowTimer || 0, z.slow);
                        }
                        this._splitBlasts.push({ x: z.x, y: z.y, life: 0.25, maxLife: 0.25 });
                    }
                    if (z.life <= 0) {
                        this.zones.splice(i, 1);
                        i--;
                    }
                }
            }

            updateSplits(projList) {
                const now = battleNow();
                
                for (let i = 0; i < this.splits.length; i++) {
                    const split = this.splits[i];
                    
                    if (split.hp <= 0) {
                        this.splits.splice(i, 1);
                        i--;
                        continue;
                    }
                    
                    if (!split.vx || !split.vy) {
                        const angle = rng() * Math.PI * 2;
                        split.vx = Math.cos(angle) * 0.5;
                        split.vy = Math.sin(angle) * 0.5;
                    }
                    
                    split.age = (split.age || 0) + gameSpeed * deltaTime;
                    if (this.splitAutoDetonate > 0 && split.age >= this.splitAutoDetonate) {
                        split.hp = 0;
                        continue;
                    }
                    split.x += split.vx * gameSpeed * deltaTime * 60;
                    split.y += split.vy * gameSpeed * deltaTime * 60;
                    
                    const margin = 20;
                    if (split.x < PADDING + margin || split.x > WIDTH - PADDING - margin) {
                        split.vx *= -1;
                        split.x = Math.max(PADDING + margin, Math.min(WIDTH - PADDING - margin, split.x));
                    }
                    if (split.y < PADDING + margin || split.y > HEIGHT - PADDING - margin) {
                        split.vy *= -1;
                        split.y = Math.max(PADDING + margin, Math.min(HEIGHT - PADDING - margin, split.y));
                    }
                    
                    const syncBonus = (this.splitSyncChance > 0 && this.splits.length > 1 && rng() < this.splitSyncChance) ? 1 : 0;
                    const unitySplit = this._mabaUnityUntil && now < this._mabaUnityUntil;
                    const splitGap = (this.splitAttackInterval || 1500) / (unitySplit ? (this._mabaUnityAtk || 1) : 1);
                    if (now - split.lastAttackTime >= splitGap / gameSpeed) {
                        split.lastAttackTime = now;
                        
                        const otherChar = findNearestEnemy(this, characters);
                        if (otherChar) {
                            const baseAngle = Math.atan2(otherChar.y - split.y, otherChar.x - split.x);
                            const count = Math.max(1, this.splitBullets || 1) + syncBonus + (unitySplit ? (this._mabaUnityBullets || 0) : 0);
                            for (let b = 0; b < count; b++) {
                                const spread = count === 1 ? 0 : (b - (count - 1) / 2) * 0.14;
                                const angle = baseAngle + spread;
                                let resMul = 1 + (this.splitResonance || 0) * this.splits.length;
                                if (unitySplit) resMul *= (this._mabaUnityDmg || 1);
                                if (this.splitFocus && this.splits.length >= 2) resMul *= (1 + this.splitFocus);
                                projList.push({
                                    type: 'chalk',
                                    x: split.x,
                                    y: split.y,
                                    vx: Math.cos(angle) * 6 * (this.chalkSpeedMul || 1),
                                    vy: Math.sin(angle) * 6 * (this.chalkSpeedMul || 1),
                                    damage: Math.round((this.splitDamage || 34) * resMul * (1 + (this._splitDeathStacks || 0))),
                                    owner: this,
                                    radius: this.splitRadius || 5,
                                    color: this.color,
                                    active: true,
                                    pierce: this.splitPierce || 0,
                                    homing: this.chalkHoming || 0,
                                    splitOnHit: this.chalkSplitOnHit || 0,
                                    bounceChance: this.chalkBounce || 0,
                                    boomRadius: this.chalkBoom || 0,
                                    slowOnHit: this.chalkSlow || 0,
                                    knockback: this.chalkKnockback || 0,
                                    stormZone: this.chalkStorm || 0
                                });
                            }
                        }
                    }
                }
            }
            
            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.hp <= 0) return { killed: true, damage: 0 };
                if (this._mabaInvulnUntil && battleNow() < this._mabaInvulnUntil) {
                    return { killed: false, damage: 0 };
                }
                
                damage = Math.round(damage);
                
                if (this.hp - damage <= 0 && this.splits.length > 0) {
                    let healAmount = 0;
                    for (const split of this.splits) {
                        healAmount += split.hp;
                    }
                    
                    this.hp = Math.min(this.maxHp, this.hp + healAmount);
                    this.splits = [];
                    this.canSplit = false;
                    
                    showDamageText(this, -healAmount, this);
                    floatingTexts.push({
                        x: this.x,
                        y: this.y - 40,
                        text: '归一!',
                        color: '#9b59b6',
                        alpha: 1,
                        vy: -1,
                        life: 0.5,
                        initialLife: 0.5
                    });
                    
                    return { killed: false, damage: 0 };
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                for (const split of this.splits) {
                    ctx.save();
                    ctx.translate(split.x, split.y);
                    ctx.globalAlpha = 0.6;
                    ctx.fillStyle = this.color;
                    ctx.fillRect(-this.radius * 0.7, -this.radius * 0.7, this.radius * 1.4, this.radius * 1.4);
                    
                    ctx.fillStyle = ARENA_TEXT;
                    ctx.font = 'bold 8px Arial';
                    ctx.textAlign = 'center';
                    ctx.fillText(`${Math.round(split.hp)}/${split.maxHp}`, 0, -this.radius * 0.7 - 3);
                    ctx.restore();
                }
                
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                // 名字/血量统一在本体 draw() 内绘制：普通出场也要画，不能只在 as 魔怔鸡形态时画。
                // 文字基线与位置对齐全角色标准（bottom，-radius-5 / -radius-15），避免偏移。
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);

                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);

                ctx.restore();
            }
        }
        
        // 自由·马八：周期冲撞给敌人挂「速度×10 + 反弹易伤」；技能直线高速画出完整逐帧路径，延迟整段引爆。
        // 所有时间口径：battleNow()/间隔用毫秒并除以 gameSpeed，状态计时用秒并按 gameSpeed*deltaTime 递减。
        class ZiyouMaba {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '自由·马八';
                this.color = color;
                this.team = team;
                this.radius = 20;
                this.maxHp = 1000;
                this.hp = 1000;
                this.speed = BASE_SPEED;

                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;

                this.target = null;
                this.lastAttackTime = battleNow();
                this.attackInterval = 3500;        // 冲撞间隔 3.5 游戏秒
                this.chargeDamage = 30;            // 冲撞直接伤害
                this.chargeDuration = 600;         // 单次冲撞持续 0.6 游戏秒
                this.isCharging = false;
                this.chargeStartTime = 0;
                this.chargeVx = 0;
                this.chargeVy = 0;
                this.chargeHit = new Set();        // 单次冲撞同一目标只命中一次

                // 被撞敌人的易伤状态参数
                this.rushDuration = 2;             // 速度×10 持续 2 游戏秒
                this.rushSpeedMul = 10;
                this.bounceDamage = 30;            // 反弹伤害

                // 技能：直线高速冲刺画出完整路径，停下等待后整条线段爆炸
                this.skillCooldown = 8000;         // 8 游戏秒
                this.lastSkillTime = battleNow();
                this.skillState = 'idle';          // idle | dashing | waiting
                this.skillSpeedMul = 10;           // 技能速度 ×10（不再随机转向）
                this.skillDashDuration = 2;        // 直线冲刺 2 游戏秒
                this.skillDashTimer = 0;
                this.skillDirX = 0;
                this.skillDirY = 0;
                this.pathPoints = [];
                this.waitTimer = 0;
                this.waitDuration = 1;             // 等待 1 游戏秒后引爆
                this.selfInvincible = false;       // 技能期间的自身无敌
                this.blastDamage = 100;            // 路径线段爆炸伤害（同一敌人只结算一次）
                this.blastRadius = 42;             // 线段判定半径（提高爆炸覆盖）
                this.explosionPoints = [];
                this.explosionTimer = 0;
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                if (this.explosionTimer > 0) this.explosionTimer = Math.max(0, this.explosionTimer - gameSpeed * deltaTime);
                this.updateSkill(allChars, floatTexts);
                if (this.skillState === 'idle') {
                    this.attack(allChars);
                    this.checkCollision(allChars);
                }
                this.move(allChars, floatTexts);
            }

            attack(allChars) {
                if (this.isCharging) return;
                const now = battleNow();
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                const enemy = findNearestEnemy(this, allChars);
                if (!enemy) return;
                this.lastAttackTime = now;
                this.isCharging = true;
                this.chargeStartTime = now;
                this.chargeHit.clear();
                const angle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                const chargeSpeed = getChargeSpeed(this, 5);
                this.chargeVx = Math.cos(angle) * chargeSpeed;
                this.chargeVy = Math.sin(angle) * chargeSpeed;
            }

            // 给被撞敌人挂「速度×10 + 反弹易伤」：放大 vx/vy 模长并同步 currentSpeed，
            // 这样 reflectVelocity / normalizeVelocity 都会把 10 倍速度维持到状态结束。
            applyRush(c) {
                // 撞击先清除对方所有速度效果，避免粉笔 ×2、减速、时间衰老等与 ×10 互相覆盖
                clearSpeedEffects(c);
                const base = [c.currentSpeed, c.speed, c.baseSpeed, BASE_SPEED]
                    .find(v => Number.isFinite(v) && v > 0) || BASE_SPEED;
                c.mabaOrigSpeed = base;
                c.currentSpeed = base * this.rushSpeedMul;
                const mag = Math.hypot(c.vx, c.vy);
                if (mag > 0.001) {
                    c.vx = (c.vx / mag) * c.currentSpeed;
                    c.vy = (c.vy / mag) * c.currentSpeed;
                } else {
                    const a = rng() * Math.PI * 2;
                    c.vx = Math.cos(a) * c.currentSpeed;
                    c.vy = Math.sin(a) * c.currentSpeed;
                }
                c.mabaRushTimer = this.rushDuration;
                c.mabaBounceDamage = this.bounceDamage;
                c.mabaRushOwner = this;
            }

            updateSkill(allChars, floatTexts) {
                const now = battleNow();
                if (this.skillState === 'idle') {
                    if (now - this.lastSkillTime < this.skillCooldown / gameSpeed) return;
                    this.lastSkillTime = now;
                    this.skillState = 'dashing';
                    this.isCharging = false;
                    this.ignoreBodyCollision = true;
                    this.selfInvincible = true;
                    this.skillDashTimer = 0;
                    const a = rng() * Math.PI * 2;
                    this.skillDirX = Math.cos(a);
                    this.skillDirY = Math.sin(a);
                    this.pathPoints = [{ x: this.x, y: this.y }];
                    return;
                }
                if (this.skillState === 'dashing') {
                    // 逐帧采样，画出的是完整轨迹而不是几段折线
                    this.pathPoints.push({ x: this.x, y: this.y });
                    this.skillDashTimer += gameSpeed * deltaTime;
                    if (this.skillDashTimer >= this.skillDashDuration) {
                        this.pathPoints.push({ x: this.x, y: this.y });
                        this.skillState = 'waiting';
                        this.waitTimer = this.waitDuration;
                        this.ignoreBodyCollision = false;
                        this.selfInvincible = false;
                        const a2 = rng() * Math.PI * 2;
                        this.vx = Math.cos(a2) * this.speed;
                        this.vy = Math.sin(a2) * this.speed;
                    }
                    return;
                }
                if (this.skillState === 'waiting') {
                    this.waitTimer -= gameSpeed * deltaTime;
                    if (this.waitTimer <= 0) {
                        this.explodePath(allChars, floatTexts);
                        this.skillState = 'idle';
                    }
                }
            }

            // 整条路径线段爆炸：按「目标到任意线段的最短距离」判定，避免只在采样点炸出空洞；
            // 自己与队友永远排除，每个敌人最多结算一次。
            explodePath(allChars, floatTexts) {
                const pts = this.pathPoints;
                for (const c of allChars) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    let minDist = Infinity;
                    for (let i = 0; i < pts.length - 1; i++) {
                        const a = pts[i], b = pts[i + 1];
                        const dx = b.x - a.x, dy = b.y - a.y;
                        const len2 = dx * dx + dy * dy;
                        let t = len2 > 0 ? ((c.x - a.x) * dx + (c.y - a.y) * dy) / len2 : 0;
                        t = Math.max(0, Math.min(1, t));
                        const px = a.x + t * dx, py = a.y + t * dy;
                        const d = Math.hypot(c.x - px, c.y - py);
                        if (d < minDist) minDist = d;
                    }
                    if (pts.length === 1) minDist = Math.hypot(c.x - pts[0].x, c.y - pts[0].y);
                    if (minDist > this.blastRadius + c.radius) continue;
                    c._hpBefore = c.hp;
                    const result = c.takeDamage(this.blastDamage, this, floatTexts);
                    showDamageText(c, result.damage, this);
                }
                this.explosionPoints = pts.slice();
                this.explosionTimer = 0.6;
                this.pathPoints = [];
            }

            checkCollision(chars) {
                if (this.isCharging) return;
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (c.id > this.id) continue;
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        reflectVelocity(this, result.nx, result.ny);
                        reflectVelocity(c, -result.nx, -result.ny);
                        const overlap = result.overlap + 0.5;
                        this.x -= result.nx * overlap * 0.5;
                        this.y -= result.ny * overlap * 0.5;
                        c.x += result.nx * overlap * 0.5;
                        c.y += result.ny * overlap * 0.5;
                        clampToBounds(this);
                        clampToBounds(c);
                        break;
                    }
                }
            }

            move(allChars, floatTexts) {
                // 技能突进：速度×10 直线冲刺（不随机转向），撞墙反向后继续画路径
                if (this.skillState === 'dashing') {
                    const spd = getChargeSpeed(this, this.skillSpeedMul);
                    this.x += this.skillDirX * spd * gameSpeed * deltaTime * 60;
                    this.y += this.skillDirY * spd * gameSpeed * deltaTime * 60;
                    if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                        this.skillDirX *= -1;
                        this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                    }
                    if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                        this.skillDirY *= -1;
                        this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                    }
                    return;
                }
                // 冲撞位移：自主向量 + 命中结算，命中后给敌人挂易伤并弹开
                if (this.isCharging) {
                    const now = battleNow();
                    const chargeScale = getSpeedScale(this);
                    this.x += this.chargeVx * chargeScale * gameSpeed * deltaTime * 60;
                    this.y += this.chargeVy * chargeScale * gameSpeed * deltaTime * 60;
                    if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                        this.chargeVx *= -1; this.vx *= -1;
                        this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                        normalizeVelocity(this);
                    }
                    if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                        this.chargeVy *= -1; this.vy *= -1;
                        this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                        normalizeVelocity(this);
                    }
                    for (const c of allChars) {
                        if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (c === this || c.hp <= 0 || c.team === this.team || this.chargeHit.has(c)) continue;
                        const hit = checkSquareCollision(this, c);
                        if (!hit.collision) continue;
                        this.chargeHit.add(c);
                        const result = c.takeDamage(this.chargeDamage, this, floatTexts);
                        showDamageText(c, result.damage, this);
                        this.applyRush(c);
                        const nx = hit.nx, ny = hit.ny;
                        const overlap = hit.overlap + 1;
                        c.x += nx * overlap; c.y += ny * overlap;
                        this.x -= nx * overlap; this.y -= ny * overlap;
                        reflectVelocity(c, nx, ny);
                        this.chargeVx *= -1; this.chargeVy *= -1;
                        break;
                    }
                    if (now - this.chargeStartTime >= this.chargeDuration / gameSpeed) {
                        this.isCharging = false;
                        this.chargeVx = 0; this.chargeVy = 0;
                        normalizeVelocity(this);
                    }
                    return;
                }
                // 普通移动
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
            }

            takeDamage(damage, attacker, floatTexts) {
                // 技能期间的无敌：免疫一切走 takeDamage 的正面伤害
                if (this.selfInvincible && damage > 0) return { killed: false, damage: 0 };
                damage = Math.round(damage);
                this.hp -= damage;
                if (this.hp <= 0) { this.hp = 0; return { killed: true, damage: damage }; }
                return { killed: false, damage: damage };
            }

            // 地面层绘制钩子（世界坐标）：突进路径 / 引爆预警 / 爆炸残留
            drawMabaPath(ctx) {
                if (this.hp <= 0) return;
                if (this.pathPoints.length >= 2) {
                    ctx.save();
                    const warning = this.skillState === 'waiting';
                    ctx.strokeStyle = warning ? 'rgba(255,70,70,0.95)' : 'rgba(255,205,80,0.85)';
                    ctx.lineWidth = 5;
                    ctx.lineJoin = 'round';
                    if (warning) ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(visualClock / 140));
                    ctx.beginPath();
                    ctx.moveTo(this.pathPoints[0].x, this.pathPoints[0].y);
                    for (let i = 1; i < this.pathPoints.length; i++) ctx.lineTo(this.pathPoints[i].x, this.pathPoints[i].y);
                    ctx.stroke();
                    ctx.fillStyle = warning ? '#ff4646' : '#ffcd50';
                    for (const p of this.pathPoints) { ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill(); }
                    ctx.restore();
                }
                if (this.explosionTimer > 0 && this.explosionPoints.length) {
                    ctx.save();
                    ctx.globalAlpha = Math.min(1, this.explosionTimer / 0.6);
                    const r = this.blastRadius * 2 * (0.6 + 0.4 * (1 - this.explosionTimer / 0.6));
                    ctx.strokeStyle = 'rgba(255,120,40,0.7)';
                    ctx.lineWidth = r;
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    ctx.beginPath();
                    ctx.moveTo(this.explosionPoints[0].x, this.explosionPoints[0].y);
                    for (let i = 1; i < this.explosionPoints.length; i++) {
                        ctx.lineTo(this.explosionPoints[i].x, this.explosionPoints[i].y);
                    }
                    ctx.stroke();
                    ctx.restore();
                }
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                if (this.selfInvincible) {
                    ctx.strokeStyle = 'rgba(255,215,0,0.9)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 4, 0, Math.PI * 2);
                    ctx.stroke();
                }
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${Math.round(this.maxHp)}`, 0, -this.radius - 15);
                ctx.restore();
            }
        }
        
        class HeZiHan {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '盒子含';
                this.color = color;
                this.maxHp = 1000;
                this.hp = 1000;
                this.team = team;
                this.radius = 20;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                
                this.baseDamage = 1;
                this.currentDamage = 1;
                this.baseAttackInterval = 3000;
                this.currentAttackInterval = 3000;
                this.lastAttackTime = battleNow();
                this.target = null;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                if (this.isZihanUnit) updateTwinBond(this, 'isZihanUnit', allChars);

                this.findTarget(allChars);
                this.attack(projList);
                this.checkCollision(allChars);
                this.move();
            }

            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }

            attack(projList) {
                const now = battleNow();
                if (now - this.lastAttackTime < this.currentAttackInterval / gameSpeed) return;
                
                if (!this.target) return;
                
                this.lastAttackTime = now;
                
                const angle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
                projList.push({
                    type: 'chalk',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * 6,
                    vy: Math.sin(angle) * 6,
                    damage: this.isZihanUnit && this.partnerDead
                        ? Math.round(this.currentDamage * TWIN_ENRAGE_MULTIPLIER) : this.currentDamage,
                    owner: this,
                    radius: 5,
                    color: this.color,
                    active: true
                });
                
                this.currentDamage++;
                this.currentAttackInterval *= 0.85;
                this.currentAttackInterval = Math.max(150, this.currentAttackInterval);
            }
            
            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`伤害: ${this.currentDamage}`, 0, -this.radius - 25);
                
                ctx.restore();
            }
        }
        
        // 流亡·孢子涵：靠孢子云领域减速、持续掉血与短暂眩晕来拖时间，另有低伤害孢子弹维持输出
        class LiuwangBaoZihan {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.id = id;
                this.name = '流亡·孢子涵';
                this.color = color;
                this.maxHp = 1000;
                this.hp = 1000;
                this.team = team;
                this.radius = 20;

                this.moveAngle = rng() * Math.PI * 2;
                this.speed = BASE_SPEED;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;

                // 弱弹幕：维持输出，避免完全打不出伤害导致超时判负
                this.attackInterval = 1800;   // 降低射速：1.4 秒 → 1.8 秒
                this.bulletDamage = 25;
                this.bulletSpeed = 5;
                this.lastAttackTime = battleNow();
                this.target = null;

                // 孢子云：每 7 游戏秒在最近敌人处释放，半径 110、持续 5 秒
                this.sporeInterval = 7000;
                this.sporeLife = 5;
                this.sporeRadius = 110;
                this.sporeSlow = 0.8;
                this.sporeDps = 16;
                this.sporeTickInterval = 1;
                this.sporeStun = 1.2;
                this.sporeStunMaxChain = 1.6;
                this.sporeStunImmune = 2;
                // 重新眩晕冷却：同一目标两次入场眩晕之间至少间隔 3 游戏秒，
                // 配合每朵云只眩晕一次，避免云内敌人被连续眩晕锁死无法移动。
                // 注意：这里用「秒」，与主循环里 sporeStunCd -= gameSpeed*deltaTime 的口径一致
                this.sporeStunCooldown = 3;
                this.sporeFields = [];
                this.lastSporeTime = battleNow() - this.sporeInterval;
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                if (this.isZihanUnit) updateTwinBond(this, 'isZihanUnit', allChars);
                this.findTarget(allChars);
                this.updateSpores(allChars, floatTexts);
                this.attack(projList);
                this.checkCollision(allChars);
                this.move();
            }

            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }

            updateSpores(allChars, floatTexts) {
                const now = battleNow();
                if (this.target && now - this.lastSporeTime >= this.sporeInterval / gameSpeed) {
                    this.lastSporeTime = now;
                    this.sporeFields.push({
                        x: this.target.x,
                        y: this.target.y,
                        life: this.sporeLife,
                        tick: 0,
                        stunnedTargets: new Set()
                    });
                }

                for (let i = this.sporeFields.length - 1; i >= 0; i--) {
                    const f = this.sporeFields[i];
                    f.life -= gameSpeed * deltaTime;
                    if (f.life <= 0) { this.sporeFields.splice(i, 1); continue; }
                    f.tick += gameSpeed * deltaTime;
                    const doTick = f.tick >= this.sporeTickInterval;
                    if (doTick) f.tick -= this.sporeTickInterval;
                    for (const c of allChars) {
                        if (c === this || c.hp <= 0 || c.team === this.team) continue;
                        if (distance(c.x, c.y, f.x, f.y) > this.sporeRadius + c.radius * 0.5) continue;
                        // 减速：与项目现有 slowTimer 口径一致（getSpeedScale 里折半）
                        c.slowTimer = Math.max(c.slowTimer || 0, this.sporeSlow);
                        c._ctrlSource = this;
                        // 入场眩晕：每朵云对同一目标只眩晕一次，并加全局重眩晕冷却，
                        // 避免敌人站在云里被反复眩晕而完全无法移动（减速仍然持续生效）
                        if (!(c.sporeImmune > 0) && !(c.stunTimer > 0)
                            && !(c.sporeStunCd > 0) && !f.stunnedTargets.has(c)) {
                            f.stunnedTargets.add(c);
                            c.stunTimer = Math.max(c.stunTimer || 0, this.sporeStun);
                            c._ctrlSource = this;
                            c.sporeStunCd = this.sporeStunCooldown;
                            c.sporeChain = (c.sporeChain || 0) + this.sporeStun;
                            if (c.sporeChain >= this.sporeStunMaxChain) {
                                c.sporeImmune = this.sporeStunImmune;
                                c.sporeChain = 0;
                            }
                        }
                        if (doTick) {
                            const dps = this.isZihanUnit && this.partnerDead
                                ? Math.round(this.sporeDps * TWIN_ENRAGE_MULTIPLIER) : this.sporeDps;
                            const result = c.takeDamage(dps, this, floatTexts);
                            showDamageText(c, result.damage, this);
                        }
                    }
                }
            }

            attack(projList) {
                const now = battleNow();
                const unity = this._mabaUnityUntil && battleNow() < this._mabaUnityUntil;
                const atMax = this.splitMaxRate > 0 && this.splits.length >= this.maxSplits;
                const interval = this.attackInterval / (atMax ? this.splitMaxRate : 1) / (unity ? (this._mabaUnityAtk || 1) : 1);
                if (now - this.lastAttackTime < interval / gameSpeed) return;
                if (!this.target) return;
                this.lastAttackTime = now;
                const angle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
                // 独立出场：双发散弹增强正面进攻；双生/召唤继承仍为单发
                const angles = this.soloOffense ? [angle - 0.14, angle + 0.14] : [angle];
                for (const a of angles) {
                    projList.push({
                        type: 'spore',
                        x: this.x,
                        y: this.y,
                        vx: Math.cos(a) * this.bulletSpeed,
                        vy: Math.sin(a) * this.bulletSpeed,
                        damage: this.isZihanUnit && this.partnerDead
                            ? Math.round(this.bulletDamage * TWIN_ENRAGE_MULTIPLIER) : this.bulletDamage,
                        owner: this,
                        radius: 5,
                        color: this.color,
                        bounces: 0,          // 孢子弹按反弹次数消失，不限时
                        maxBounces: 2,       // 撞墙 2 次后消失
                        active: true
                    });
                }
            }

            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (c.id > this.id) continue;
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        clampToBounds(this);
                        clampToBounds(c);
                        break;
                    }
                }
            }

            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                normalizeVelocity(this);
            }

            takeDamage(damage, attacker, floatTexts) {
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            // 孢子云属于地面层：主渲染循环不会调用角色的自定义 draw()，必须走独立钩子
            drawSporeFields(ctx) {
                if (this.hp <= 0 || !this.sporeFields || !this.sporeFields.length) return;
                ctx.save();
                for (const f of this.sporeFields) {
                    ctx.globalAlpha = 0.22;
                    ctx.fillStyle = '#8e44ad';
                    ctx.beginPath();
                    ctx.arc(f.x, f.y, this.sporeRadius, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                ctx.restore();
            }
        }

        class DiKeDeHeiDiao {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '低客的黑调';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = 0.8;
                this.vx = (rng() - 0.5) * this.speed;
                this.vy = (rng() - 0.5) * this.speed;
                normalizeVelocity(this);
                
                this.attackInterval = 1800;
                this.lastAttackTime = 0;
                this.currentDamage = 50;
                
                this.lastCrashTime = battleNow();
                this.crashInterval = 8000;
                
                this.collisionCooldown = 1000;
                this.lastCollisionTime = battleNow();
                
                this.codeLibrary = [
                    'console.log("Hello");',
                    'function foo() {}',
                    'const x = 123;',
                    'if (true) { return; }',
                    'for(let i=0;i<10;i++){}',
                    'while(true){break;}',
                    'class Foo extends Bar {}',
                    'async function* gen() {}',
                    'const [a,b,c] = arr;',
                    '({x,y} = obj);',
                    'new Promise((r)=>r());',
                    'Array.from({length:10});',
                    'Object.keys(obj).map(k=>v);',
                    '(async()=>{})();',
                    'function* yieldForever() { while(true) yield; }',
                    'const result = await fetch(url).then(r=>r.json());',
                    'document.querySelector(".class").addEventListener("click", handler);',
                    'Promise.all([p1,p2,p3]).then(results=>console.log(results));',
                    'const debounce = (fn,d)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),d);}};',
                    'function deepClone(obj){return JSON.parse(JSON.stringify(obj));}',
                    'const throttle = (fn,d)=>{let l=0;return(...a)=>{if(Date.now()-l>=d){fn(...a);l=Date.now();}};};',
                    'Array.prototype.flatMap = function(cb){return this.map(cb).flat();};',
                    'const curry = (fn,...a)=>a.length>=fn.length?fn(...a):(...b)=>curry(fn,...a,...b);',
                    'const memoize = (fn)=>{const m=new Map();return(...a)=>{const k=JSON.stringify(a);return m.has(k)?m.get(k):(r=fn(...a),m.set(k,r),r);}};',
                    '(function(){const s=document.createElement("script");s.src="data:text/javascript,...";document.head.appendChild(s);})();',
                    'const pipe = (...fns)=>x=>fns.reduce((v,f)=>f(v),x);',
                    'const compose = (...fns)=>x=>fns.reduceRight((v,f)=>f(v),x);',
                    'const uuid = ()=>Math.random().toString(36).substr(2,9);',
                    'const formatDate = (d)=>new Date(d).toLocaleDateString();',
                    'const getQueryParams = (url)=>Object.fromEntries(new URL(url).searchParams);',
                    'const delay = (ms)=>new Promise(r=>setTimeout(r,ms));',
                    'const shuffle = (arr)=>arr.sort(()=>Math.random()-0.5);',
                    'const clamp = (val,min,max)=>Math.min(Math.max(val,min),max);',
                    'const randomInt = (min,max)=>Math.floor(Math.random()*(max-min+1))+min;',
                    'const sum = (arr)=>arr.reduce((a,b)=>a+b,0);',
                    'const avg = (arr)=>sum(arr)/arr.length;',
                    'const unique = (arr)=>[...new Set(arr)];',
                    'const flatten = (arr)=>arr.reduce((a,b)=>a.concat(Array.isArray(b)?flatten(b):b),[]);',
                    'const groupBy = (arr,fn)=>arr.reduce((g,v)=>(g[fn(v)]=[...g[fn(v)]||[],v],g),{});',
                    'const debouncePromise = (fn,d)=>{let p;return(...a)=>{if(p)clearTimeout(p);return new Promise(r=>{p=setTimeout(()=>r(fn(...a)),d);});};};',
                    'const createStore = (reducer)=>{let state;const listeners=[];return{getState:()=>state,dispatch:(a)=>(state=reducer(state,a),listeners.forEach(l=>l()),state),subscribe:(l)=>listeners.push(l)}};',
                    'const useReducer = (reducer,init)=>{const[state,set]=useState(init);return[state,(a)=>set(s=>reducer(s,a))];};',
                    'const useEffect = (fn,deps)=>{const prev=useRef();if(!prev.current||deps.some((d,i)=>d!==prev.current[i])){fn();prev.current=deps;}};',
                    'const virtualDOM = (type,props,...children)=>{if(typeof type==="function")return type(props,children);return{type,props,children}};',
                    'const render = (vdom,container)=>{if(typeof vdom==="string")return container.textContent=vdom;const el=document.createElement(vdom.type);Object.keys(vdom.props).forEach(k=>el[k]=vdom.props[k]);vdom.children.forEach(c=>render(c,el));container.appendChild(el);};',
                    'const eventEmitter = ()=>{const e={};return{on:(n,f)=>{(e[n]=e[n]||[]).push(f)},emit:(n,...a)=>(e[n]||[]).forEach(f=>f(...a))}};'
                ];
                
                this.isTyping = false;
                this.currentTypingCode = '';
                this.typingIndex = 0;
                this.lastTypeTime = 0;
                this.typeSpeed = 45;      // 打字间隔（ms/字）：越大越慢
                
                // 代码优化暂时停用：整段逻辑保留，把 optimizationEnabled 改回 true 即可一键恢复
                this.optimizationEnabled = false;
                this.optimizationTimer = 0;
                this.optimizationBonus = 0.3;
                this.optimizationSpeedBoost = 0.5;
                this.optimizationChance = 0.3;
            }
            
            update(characters, projectiles, floatingTexts) {
                if (this.hp <= 0) return;
                
                if (this.optimizationTimer > 0) {
                    this.optimizationTimer -= gameSpeed * deltaTime;
                    if (this.optimizationTimer <= 0) {
                        this.optimizationTimer = 0;
                    }
                }
                
                this.attack(characters, projectiles, floatingTexts);
                this.crashAttack(characters, floatingTexts);
                this.checkCollision(characters, floatingTexts);
                this.move();
            }
            
            attack(characters, projectiles, floatingTexts) {
                const now = battleNow();
                const currentTypeSpeed = this.optimizationTimer > 0 ? this.typeSpeed * (1 - this.optimizationSpeedBoost) : this.typeSpeed;
                
                if (this.isTyping) {
                    if (now - this.lastTypeTime >= currentTypeSpeed / gameSpeed) {
                        this.typingIndex++;
                        this.lastTypeTime = now;
                        
                        if (this.typingIndex >= this.currentTypingCode.length) {
                            const enemies = characters.filter(c => c !== this && c.team !== this.team && c.hp > 0);
                            if (enemies.length > 0) {
                                let minDist = Infinity;
                                let target = enemies[0];
                                for (const e of enemies) {
                                    const dist = Math.hypot(e.x - this.x, e.y - this.y);
                                    if (dist < minDist) {
                                        minDist = dist;
                                        target = e;
                                    }
                                }
                                const angle = Math.atan2(target.y - this.y, target.x - this.x);
                                
                                let damage = Math.floor(this.currentTypingCode.length * 4);
                                if (this.optimizationTimer > 0) {
                                    damage = Math.floor(damage * (1 + this.optimizationBonus));
                                }
                                
                                projectiles.push({
                                    type: 'code',
                                    x: this.x,
                                    y: this.y,
                                    vx: Math.cos(angle) * 5,
                                    vy: Math.sin(angle) * 5,
                                    damage: damage,
                                    owner: this,
                                    color: this.color,
                                    life: 2,
                                    width: 4,
                                    height: 15,
                                    text: this.currentTypingCode,
                                    optimized: this.optimizationTimer > 0
                                });
                            }
                            
                            if (this.optimizationTimer > 0) {
                                floatingTexts.push({
                                    x: this.x,
                                    y: this.y - 35,
                                    text: '优化完成!',
                                    color: '#3498db',
                                    alpha: 1,
                                    vy: -0.5,
                                    life: 1.5,
                                    initialLife: 1.5
                                });
                                this.optimizationTimer = 0;
                            } else if (this.optimizationEnabled && rng() < this.optimizationChance) {
                                this.optimizationTimer = 5;
                                floatingTexts.push({
                                    x: this.x,
                                    y: this.y - 35,
                                    text: '代码优化!',
                                    color: '#3498db',
                                    alpha: 1,
                                    vy: -0.5,
                                    life: 1.5,
                                    initialLife: 1.5
                                });
                            }
                            
                            this.isTyping = false;
                            this.currentTypingCode = '';
                            this.typingIndex = 0;
                            this.lastAttackTime = now;
                        }
                    }
                    return;
                }
                
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                
                const enemies = characters.filter(c => c !== this && c.team !== this.team && c.hp > 0);
                if (enemies.length === 0) return;
                
                this.isTyping = true;
                this.currentTypingCode = this.selectCodeByHp();
                this.typingIndex = 0;
                this.lastTypeTime = now;
            }
            
            selectCodeByHp() {
                const hpPercent = this.hp / this.maxHp;
                const longCodeChance = 1 - hpPercent;
                
                const shortCodes = this.codeLibrary.filter(c => c.length < 30);
                const longCodes = this.codeLibrary.filter(c => c.length >= 30);
                
                if (longCodes.length === 0) {
                    return this.codeLibrary[Math.floor(rng() * this.codeLibrary.length)];
                }
                
                if (rng() < longCodeChance) {
                    return longCodes[Math.floor(rng() * longCodes.length)];
                }
                
                if (shortCodes.length > 0) {
                    return shortCodes[Math.floor(rng() * shortCodes.length)];
                }
                
                return this.codeLibrary[Math.floor(rng() * this.codeLibrary.length)];
            }
            
            crashAttack(characters, floatingTexts) {
                const now = battleNow();
                if (now - this.lastCrashTime < this.crashInterval / gameSpeed) return;
                
                const enemies = characters.filter(c => c !== this && c.team !== this.team && c.hp > 0);
                if (enemies.length === 0) return;
                
                let minDist = Infinity;
                let target = enemies[0];
                for (const e of enemies) {
                    const dist = Math.hypot(e.x - this.x, e.y - this.y);
                    if (dist < minDist) {
                        minDist = dist;
                        target = e;
                    }
                }
                
                this.lastCrashTime = now;
                
                const crashBugCount = target.bugCount || 0;
                
                let damage = 40;
                if (crashBugCount > 0) {
                    damage += crashBugCount * 30;
                    target.bugCount = 0;
                    target.bugTimer = 0;
                    target.slowTimer = 1;
                    target._ctrlSource = this;
                }
                
                const result = target.takeDamage(damage, this, floatingTexts);
                showDamageText(target, result.damage, this);
                
                floatingTexts.push({
                    x: target.x,
                    y: target.y - 40,
                    text: '系统崩溃',
                    color: '#9b59b6',
                    alpha: 1,
                    vy: -0.5,
                    life: 3,
                    initialLife: 3
                });
                
                const particleCount = crashBugCount;
                for (let i = 0; i < particleCount; i++) {
                    const angle = (Math.PI * 2 / particleCount) * i;
                    const speed = 2;
                    floatingTexts.push({
                        x: target.x,
                        y: target.y,
                        text: ['Error', 'Bug', 'Crash', 'Fail'][Math.floor(rng() * 4)],
                        color: '#ff0000',
                        alpha: 1,
                        vx: Math.cos(angle) * speed,
                        vy: Math.sin(angle) * speed,
                        life: 0.5,
                        initialLife: 0.5
                    });
                }
            }
            
            checkCollision(chars, floatTexts) {
                const now = battleNow();
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                ctx.save();
                ctx.translate(this.x, this.y);

                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);

                // 技能文字统一放到角色下方并加大行距，避免与名字/血量及其他角色头顶文字挤在一起。
                // 传承 Liberty 的继承代理不再绘制，宿主用「已继承」清单显示能力。
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';
                let line = 0;
                const nextY = () => this.radius + 6 + (line++) * 12;
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 9px Arial';
                ctx.fillText(`漏洞 ${this.bugCount || 0}`, 0, nextY());
                if (this.optimizationTimer > 0) {
                    ctx.fillStyle = '#2980b9';
                    ctx.fillText(`优化 ${this.optimizationTimer.toFixed(1)}s`, 0, nextY());
                }
                if (this.isTyping && this.currentTypingCode) {
                    const typedText = this.currentTypingCode.substring(0, this.typingIndex + 1);
                    ctx.fillStyle = this.color;
                    ctx.font = 'bold 11px Arial';
                    ctx.fillText(typedText + '|', 0, nextY());
                }

                ctx.restore();
            }
        }
        
        class WenShiDaPeng {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '温室大棚';
                this.radius = 20;
                this.maxHp = 1000;
                this.hp = 1000;
                this.speed = 0.8;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 1200;
                
                this.lastWhistleTime = battleNow();
                this.whistleInterval = 3600;
                this.whistleStun = 2;   // 吹哨眩晕时长（游戏秒）
                
                this.lastPunishTime = battleNow();
                this.punishCooldown = 12000;
                
                this.bulletHitCount = 0;
                
                this.runDistance = 0;
                this.lastRunPosX = x;
                this.lastRunPosY = y;
                this.fitnessStack = 0;
                this.maxFitnessStack = 6;
                this.fitnessBonus = 0.05;
                
                this.collisionCooldown = 1000;
                this.lastCollisionTime = battleNow();
                this.target = null;
            }
            
            update(characters, projectiles, floatingTexts) {
                if (this.hp <= 0) return;
                
                this.hasPunishedEnemy = characters.some(c => c !== this && c.team !== this.team && c.hp > 0 && c.punishTimer && c.punishTimer > 0);
                
                this.checkCollision(characters, floatingTexts);
                this.move();
                this.attack(characters, projectiles, floatingTexts);
                this.passiveAbility(characters, floatingTexts);
                this.fitnessTraining();
            }
            
            move() {
                let currentSpeed = this.currentSpeed || this.speed;
                if (this.hasPunishedEnemy) {
                    currentSpeed *= 1.5;
                }
                
                const speedMag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (speedMag > 0.001) {
                    this.x += (this.vx / speedMag) * currentSpeed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / speedMag) * currentSpeed * gameSpeed * deltaTime * 60;
                }
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            checkCollision(chars, floatTexts) {
                const now = battleNow();
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            fitnessTraining() {
                const dx = this.x - this.lastRunPosX;
                const dy = this.y - this.lastRunPosY;
                this.runDistance += Math.sqrt(dx * dx + dy * dy);
                
                this.lastRunPosX = this.x;
                this.lastRunPosY = this.y;
                
                const circleDistance = Math.PI * 2 * 100;
                while (this.runDistance >= circleDistance && this.fitnessStack < this.maxFitnessStack) {
                    this.runDistance -= circleDistance;
                    this.fitnessStack++;
                }
                
                this.currentSpeed = this.speed * (1 + this.fitnessStack * this.fitnessBonus);
            }
            
            triggerAutoPunish(enemies, projectiles, floatingTexts) {
                // 正在被罚跑、或罚跑刚结束还没再被命中的敌人，不进入新的罚跑候选
                const eligible = enemies.filter(function (c) {
                    return !(c.punishTimer > 0) && !c.punishRequireHit;
                });
                if (eligible.length === 0) return;

                const target = eligible[Math.floor(rng() * eligible.length)];
                target.punishRequireHit = false;
                target.punishTimer = 6;
                target.punishTarget = this;
                target.punishStartAngle = rng() * Math.PI * 2;
                target.stunTimer = 0.5;
                target._ctrlSource = this;
                target.punishRunDistance = 0;
                target.punishLastX = target.x;
                target.punishLastY = target.y;
                target.vx = 0;
                target.vy = 0;
                
                floatingTexts.push({
                    x: target.x,
                    y: target.y - 25,
                    text: '罚跑!',
                    color: '#e74c3c',
                    alpha: 1,
                    vy: -0.5,
                    life: 1,
                    initialLife: 1
                });
                
                if (target.splits) {
                    for (const split of target.splits) {
                        split.punishTimer = 6;
                        split.punishTarget = this;
                        split.punishStartAngle = rng() * Math.PI * 2;
                        split.punishRunDistance = 0;
                        split.punishLastX = split.x;
                        split.punishLastY = split.y;
                        split.vx = 0;
                        split.vy = 0;
                    }
                }
            }
            
            passiveAbility(characters, floatingTexts) {
                if (this.punishTimer && this.punishTimer > 0) return;
                
                const now = battleNow();
                if (now - this.lastWhistleTime < this.whistleInterval / gameSpeed) return;
                
                this.lastWhistleTime = now;
                
                const enemies = characters.filter(c => c !== this && c.team !== this.team && c.hp > 0);
                if (enemies.length === 0) return;
                
                projectiles.push({
                    type: 'whistleWave',
                    x: this.x,
                    y: this.y,
                    radius: 20,
                    maxRadius: 200,
                    color: '#f39c12',
                    life: 0.5,
                    owner: this
                });
                
                for (const enemy of enemies) {
                    const newAngle = rng() * Math.PI * 2;
                    const oldSpeed = Math.sqrt(enemy.vx * enemy.vx + enemy.vy * enemy.vy);
                    enemy.vx = Math.cos(newAngle) * oldSpeed * 0.8;
                    enemy.vy = Math.sin(newAngle) * oldSpeed * 0.8;
                    enemy.stunTimer = this.whistleStun;
                    enemy._ctrlSource = this;
                }
            }
            
            attack(characters, projectiles, floatingTexts) {
                if (this.punishTimer && this.punishTimer > 0) return;
                // 罚跑敌人期间仍可正常发射哨弹，不再因场上有人罚跑而停火
                
                const now = battleNow();
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                
                const enemies = characters.filter(c => c !== this && c.team !== this.team && c.hp > 0);
                if (enemies.length === 0) return;
                
                const target = enemies[Math.floor(rng() * enemies.length)];
                this.target = target;
                
                const damage = 32 * (1 + this.fitnessStack * this.fitnessBonus);
                
                const angle = Math.atan2(target.y - this.y, target.x - this.x);
                const speed = 4;
                
                projectiles.push({
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    damage: damage,
                    color: this.color,
                    life: 1,
                    radius: 8,
                    type: 'whistle',
                    text: '哨',
                    owner: this
                });
                
                this.lastAttackTime = now;
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                if (this.fitnessStack > 0) {
                    ctx.fillStyle = '#f39c12';
                    ctx.font = 'bold 10px Arial';
                    ctx.fillText(`体能 x${this.fitnessStack}`, 0, this.radius + 15);
                }
                
                ctx.restore();
            }
        }
        
        class Test {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '测试单位';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = 0.8;
                this.vx = (rng() - 0.5) * this.speed;
                this.vy = (rng() - 0.5) * this.speed;
                normalizeVelocity(this);
                
                this.collisionCooldown = 1000;
                this.lastCollisionTime = battleNow();
            }
            
            update(characters, projectiles, floatingTexts) {
                this.checkCollision(characters, floatingTexts);
                this.move();
            }
            
            checkCollision(chars, floatTexts) {
                const now = battleNow();
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                ctx.restore();
            }
        }
        
        class ShiBing {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '陈治宏';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 1200;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                
                // 发情：血量首次跌破 30% 自动触发，之后一直维持（无回血，不会退出）
                this.lastAssaultTime = battleNow();
                this.isAssaulting = false;
                this.assaultExtraCount = 0;
                this.faQingThreshold = 0.3;
                this.spreadAngle = 0.28;   // 三向弹夹角（原 0.35，略微收窄）
                this.jitter = 0.12;        // 普通 / 追加弹随机散布（原 0.15，略微收窄）
                
                this.target = null;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                const now = battleNow();
                
                // 血量低于 30% 自动进入发情；触发后一直维持到终局
                if (!this.isAssaulting && this.maxHp > 0 && this.hp / this.maxHp < this.faQingThreshold) {
                    this.isAssaulting = true;
                    this.lastAssaultTime = now;
                }
                
                this.findTarget(allChars);
                this.checkCollision(allChars);
                this.attack(projList);
                this.fireAssaultExtra(projList);
                this.move();
            }
            
            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }
            
            attack(projList) {
                const now = battleNow();
                const unity = this._mabaUnityUntil && battleNow() < this._mabaUnityUntil;
                const atMax = this.splitMaxRate > 0 && this.splits.length >= this.maxSplits;
                const interval = this.attackInterval / (atMax ? this.splitMaxRate : 1) / (unity ? (this._mabaUnityAtk || 1) : 1);
                if (now - this.lastAttackTime < interval / gameSpeed) return;
                
                if (!this.target) return;
                
                this.lastAttackTime = now;
                
                const dx = this.target.x - this.x;
                const dy = this.target.y - this.y;
                const baseAngle = Math.atan2(dy, dx);
                
                let damage = 25;
                if (this.isAssaulting) {
                    damage = Math.floor(damage * 1.5);
                }
                
                const bulletType = Math.floor(rng() * 3);
                
                if (bulletType === 0) {
                    const angle = baseAngle + (rng() - 0.5) * this.jitter;
                    projList.push({
                        type: 'bullet',
                        x: this.x,
                        y: this.y,
                        vx: Math.cos(angle) * 6,
                        vy: Math.sin(angle) * 6,
                        damage: damage,
                        owner: this,
                        radius: 3,
                        color: '#fff200',
                        bounces: 4,
                        maxBounces: 4,
                        trail: [],
                        maxTrail: 40,
                        active: true
                    });
                    
                    if (this.isAssaulting) {
                        this.assaultExtraCount = 2;
                        this.lastAssaultExtraTime = now;
                        this.lastAssaultBulletType = 0;
                    }
                } else if (bulletType === 1) {
                    projList.push({
                        type: 'tracking',
                        x: this.x,
                        y: this.y,
                        vx: Math.cos(baseAngle) * 5,
                        vy: Math.sin(baseAngle) * 5,
                        damage: damage,
                        owner: this,
                        radius: 3,
                        color: '#fff200',
                        bounces: 3,
                        maxBounces: 3,
                        trail: [],
                        maxTrail: 40,
                        trackStrength: 0.03,
                        active: true
                    });
                    
                    if (this.isAssaulting) {
                        this.assaultExtraCount = 2;
                        this.lastAssaultExtraTime = now;
                        this.lastAssaultBulletType = 1;
                    }
                } else {
                    for (let i = -1; i <= 1; i++) {
                        const angle = baseAngle + i * this.spreadAngle;
                        projList.push({
                            type: 'bullet',
                            x: this.x,
                            y: this.y,
                            vx: Math.cos(angle) * 5,
                            vy: Math.sin(angle) * 5,
                            damage: damage,
                            owner: this,
                            radius: 3,
                            color: '#fff200',
                            bounces: 0,
                            maxBounces: 0,
                            canBounce: false,
                            maxPenetrate: 1,
                            trail: [],
                            maxTrail: 30,
                            active: true
                        });
                    }
                    if (this.isAssaulting) {
                        this.assaultExtraCount = 2;
                        this.lastAssaultExtraTime = now;
                        this.lastAssaultBulletType = 2;
                    }
                }
            }
            
            fireAssaultExtra(projList) {
                if (!this.isAssaulting || this.assaultExtraCount <= 0) return;
                if (!this.target) return;
                
                const now = battleNow();
                const extraInterval = 200;
                if (now - this.lastAssaultExtraTime < extraInterval / gameSpeed) return;
                
                const dx = this.target.x - this.x;
                const dy = this.target.y - this.y;
                const baseAngle = Math.atan2(dy, dx);
                
                let damage = 25;
                if (this.isAssaulting) {
                    damage = Math.floor(damage * 1.5);
                }
                
                const extraAngle = baseAngle + (rng() - 0.5) * this.jitter;
                
                if (this.lastAssaultBulletType === 0) {
                    projList.push({
                        type: 'bullet',
                        x: this.x,
                        y: this.y,
                        vx: Math.cos(extraAngle) * 6,
                        vy: Math.sin(extraAngle) * 6,
                        damage: damage,
                        owner: this,
                        radius: 3,
                        color: '#fff200',
                        bounces: 4,
                        maxBounces: 4,
                        trail: [],
                        maxTrail: 40,
                        active: true
                    });
                } else if (this.lastAssaultBulletType === 1) {
                    projList.push({
                        type: 'tracking',
                        x: this.x,
                        y: this.y,
                        vx: Math.cos(extraAngle) * 5,
                        vy: Math.sin(extraAngle) * 5,
                        damage: damage,
                        owner: this,
                        radius: 3,
                        color: '#fff200',
                        bounces: 3,
                        maxBounces: 3,
                        trail: [],
                        maxTrail: 40,
                        trackStrength: 0.03,
                        active: true
                    });
                } else if (this.lastAssaultBulletType === 2) {
                    for (let i = -1; i <= 1; i++) {
                        const angle = extraAngle + i * this.spreadAngle;
                        projList.push({
                            type: 'bullet',
                            x: this.x,
                            y: this.y,
                            vx: Math.cos(angle) * 5,
                            vy: Math.sin(angle) * 5,
                            damage: damage,
                            owner: this,
                            radius: 3,
                            color: '#fff200',
                            bounces: 0,
                            maxBounces: 0,
                            canBounce: false,
                            maxPenetrate: 1,
                            trail: [],
                            maxTrail: 30,
                            active: true
                        });
                    }
                }
                
                this.assaultExtraCount--;
                this.lastAssaultExtraTime = now;
            }
            
            checkCollision(chars) {
                const now = battleNow();
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                let currentSpeed = this.speed;
                if (this.isAssaulting) {
                    currentSpeed = this.speed * 1.5;
                }
                
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    this.x += (this.vx / mag) * currentSpeed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * currentSpeed * gameSpeed * deltaTime * 60;
                }
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                ctx.save();
                ctx.translate(this.x, this.y);
                
                if (this.isAssaulting) {
                    ctx.fillStyle = 'rgba(255, 200, 0, 0.3)';
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 15, 0, Math.PI * 2);
                    ctx.fill();
                }
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                if (this.isAssaulting) {
                    ctx.fillStyle = '#f1c40f';
                    ctx.font = 'bold 9px Arial';
                    ctx.fillText('发情!', 0, -this.radius - 25);
                }
                
                ctx.restore();
            }
        }
        
        class ChenZhiChong {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '认真·陈治宏';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 800;       // 近战攻击间隔
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                
                // 学习机制：平时持续学习，伤害 +10/次；进入近战攻击范围时中断
                this.learnCount = 0;             // 已学习次数
                this.learnDamage = 0;            // 累计伤害加成（每次学习 +10）
                this.learnInterval = 800;        // 当前学习间隔(毫秒)，从 0.8 秒起越学越快
                this.learnStreak = 0;            // 连续学习次数，近战中断后归零
                this.lastLearnTime = battleNow();
                this.isLearning = true;
                this.attackRange = 70;           // 近战攻击范围（进入后才近战，本体不射击）
                
                // 劈砍特效
                this.slashFx = 0;
                this.slashAngle = 0;
                this.slashRange = this.attackRange;
                
                this.target = null;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                const now = battleNow();
                
                if (this.slashFx > 0) this.slashFx = Math.max(0, this.slashFx - gameSpeed * deltaTime);
                
                // 寻找最近的敌人，判断是否进入近战攻击范围
                const enemy = findNearestEnemy(this, allChars);
                this.target = enemy;
                const inAttackRange = enemy && Math.hypot(enemy.x - this.x, enemy.y - this.y) <= this.attackRange;
                
                if (inAttackRange) {
                    // 进入攻击范围：朝目标方向劈砍（本体不射击），并中断学习
                    this.isLearning = false;
                    if (now - this.lastAttackTime >= this.attackInterval / gameSpeed) {
                        this.lastAttackTime = now;
                        const dmg = Math.max(10, this.learnDamage);
                        const swingAngle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                        for (const c of allChars) {
                            if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                            if (c === this || c.hp <= 0 || c.team === this.team) continue;
                            const dist = Math.hypot(c.x - this.x, c.y - this.y);
                            if (dist > this.attackRange + c.radius) continue;
                            const angleToTarget = Math.atan2(c.y - this.y, c.x - this.x);
                            const angleDiff = Math.abs(Math.atan2(
                                Math.sin(angleToTarget - swingAngle),
                                Math.cos(angleToTarget - swingAngle)
                            ));
                            if (angleDiff > 0.6) continue;
                            const result = c.takeDamage(dmg, this, floatTexts);
                            showDamageText(c, result.damage, this);
                        }
                        this.slashAngle = swingAngle;
                        this.slashRange = this.attackRange;
                        this.slashFx = 0.25;
                        // 近战中断连续学习：节奏重置，下次学习重新从 0.8 秒开始
                        this.learnStreak = 0;
                        this.learnInterval = 800;
                        this.lastLearnTime = now;
                    }
                } else {
                    // 远离敌人：持续学习，伤害 +10/次；间隔从 0.8 秒起每次缩短 10%（下限 120ms）
                    this.isLearning = true;
                    this.learnInterval = Math.max(120, 800 * Math.pow(0.9, this.learnStreak));
                    if (now - this.lastLearnTime >= this.learnInterval / gameSpeed) {
                        this.learnCount++;
                        this.learnStreak++;
                        this.learnDamage += 10;
                        this.lastLearnTime = now;
                    }
                }
                
                this.checkCollision(allChars);
                this.move();
            }
            
            checkCollision(chars) {
                const now = battleNow();
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    const moveSpeed = (this.currentSpeed || this.speed || BASE_SPEED) * getSpeedScale(this);
                    this.x += (this.vx / mag) * moveSpeed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * moveSpeed * gameSpeed * deltaTime * 60;
                }
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp > this.maxHp) {
                    this.hp = this.maxHp;
                }
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textBaseline = 'bottom';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                ctx.fillStyle = '#2ecc71';
                ctx.font = 'bold 9px Arial';
                ctx.textBaseline = 'top';
                ctx.fillText(`学${this.learnCount} 伤+${this.learnDamage}`, 0, this.radius + 5);
                
                ctx.restore();
            }
        }
        
        class NiGeJunTuan {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '尼格军团';
                this.radius = 20;
                this.hp = 100;
                this.maxHp = 100;
                this.speed = BASE_SPEED;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 900;   // 近战攻击间隔（降低攻击速度：500 → 900ms）
                this.attackRange = 80;   // 近战攻击距离
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                
                this.legionId = Math.floor(rng() * 10000);
                this.soldierIndex = 0;
                
                this.lastDirectionChange = battleNow();
                this.directionChangeInterval = 2000 + rng() * 2000;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                this.checkCollision(allChars, floatTexts);
                this.attack(allChars, floatTexts);
                this.move();
            }
            
            attack(chars, floatTexts) {
                const now = battleNow();
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                
                let nearestEnemy = null;
                let nearestDist = Infinity;
                let attacked = false;
                
                for (const c of chars) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    const dx = c.x - this.x;
                    const dy = c.y - this.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    
                    if (dist < nearestDist) {
                        nearestDist = dist;
                        nearestEnemy = c;
                    }
                    
                    if (c.splits) {
                        for (let j = 0; j < c.splits.length; j++) {
                            const split = c.splits[j];
                            const splitDx = split.x - this.x;
                            const splitDy = split.y - this.y;
                            const splitDist = Math.sqrt(splitDx * splitDx + splitDy * splitDy);
                            
                            if (splitDist < this.attackRange) {
                                if (!split.meleeHit) {
                                    this.lastAttackTime = now;
                                    split.hp -= 60;
                                    showDamageText({ x: split.x, y: split.y }, 60, this);
                                    split.meleeHit = true;
                                    attacked = true;
                                    
                                    if (split.hp <= 0) {
                                        c.splits.splice(j, 1);
                                        j--;
                                    }
                                }
                            } else if (split.meleeHit) {
                                split.meleeHit = false;
                            }
                        }
                    }
                }
                
                if (nearestEnemy && nearestDist < this.attackRange) {
                    this.lastAttackTime = now;
                    const result = nearestEnemy.takeDamage(60, this, floatTexts);
                    showDamageText(nearestEnemy, result.damage, this);
                    attacked = true;
                    
                    const angle = Math.atan2(nearestEnemy.y - this.y, nearestEnemy.x - this.x);
                    projectiles.push({
                        type: 'melee',
                        x: this.x,
                        y: this.y,
                        endX: this.x + Math.cos(angle) * 30,
                        endY: this.y + Math.sin(angle) * 30,
                        color: this.color,
                        life: 0.15
                    });
                }
            }
            
            checkCollision(chars, floatTexts) {
                const now = battleNow();
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const result = checkSquareCollision(this, c);
                    if (result.collision) {
                        const nx = result.nx;
                        const ny = result.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = result.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                ctx.restore();
            }
        }
        
        // 尼格：挥砍击退 → 5 次后隐身召唤 3 个尼格军团 → 军团全灭现身 →
        // 3 轮粉笔弹（命中 100 / 撞墙爆炸 50 + 击退）→ 回归挥砍，循环。
        class NiGe {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '尼格';
                this.radius = 20;
                this.maxHp = 1000;
                this.hp = 1000;
                this.speed = BASE_SPEED;

                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);

                this.phase = 'slash';            // slash | cloaked | chalk
                this.slashInterval = 1300;
                this.lastAttackTime = battleNow();
                this.slashNeeded = 5;
                this.slashCount = 0;
                this.slashDamage = 68;
                this.slashRange = 100;
                this.slashHalfAngle = 0.6;       // 扇形 ±0.6 rad，与现有挥砍方式一致
                this.slashKnockback = 2.2;       // 命中击退力度
                this.slashFx = 0;
                this.slashAngle = 0;

                this.isCloaked = false;
                this.untargetable = false;
                this.ignoreBodyCollision = false;
                this.legions = [];
                this.cloakElapsed = 0;
                this.cloakTimeout = 30;          // 30 游戏秒保底，防止军团卡住不现身

                this.chalkVolley = 0;
                this.chalkVolleys = 3;
                this.chalkInterval = 1500;
                this.lastChalkTime = battleNow();
                this.chalkDamage = 118;
                this.chalkBlastDamage = 68;
                this.chalkBlastRadius = 45;
                this.chalkKnockback = 2.2;
                // 粉笔命中 / 爆炸给「敌人」挂速度×2，持续 0.5 游戏秒
                this.chalkSpeedMul = 2;
                this.chalkSpeedDuration = 0.5;
                this.blastFx = [];
                initSmallDash(this);
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                if (this.slashFx > 0) this.slashFx = Math.max(0, this.slashFx - gameSpeed * deltaTime);
                for (const b of this.blastFx) b.t = Math.max(0, b.t - gameSpeed * deltaTime);
                this.blastFx = this.blastFx.filter(b => b.t > 0);

                if (this.phase === 'slash') this.updateSlash(allChars, floatTexts);
                else if (this.phase === 'cloaked') this.updateCloak(allChars);
                else this.updateChalk(allChars, projList);

                // 小幅突进：仅在近战挥砍阶段启动；已启动的突进继续推进完毕以避免状态残留
                if (this.phase === 'slash') tryStartSmallDash(this, allChars);
                if (!advanceSmallDash(this, allChars)) this.move();
            }

            updateSlash(allChars, floatTexts) {
                const now = battleNow();
                // 沿用「认真·陈治宏」的近战挥砍方式：只在敌人进入攻击范围时才出手
                const enemy = findNearestEnemy(this, allChars);
                if (!enemy || Math.hypot(enemy.x - this.x, enemy.y - this.y) > this.slashRange) return;
                if (now - this.lastAttackTime < this.slashInterval / gameSpeed) return;
                this.lastAttackTime = now;
                const swingAngle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                // 扇形 ±0.6 rad 直接结算，命中扇形内所有敌人并击退（与现有挥砍一致）
                for (const c of allChars) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    const dx = c.x - this.x, dy = c.y - this.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist > this.slashRange + c.radius) continue;
                    const angleToTarget = Math.atan2(dy, dx);
                    const angleDiff = Math.abs(Math.atan2(
                        Math.sin(angleToTarget - swingAngle),
                        Math.cos(angleToTarget - swingAngle)
                    ));
                    if (angleDiff > this.slashHalfAngle) continue;
                    c._hpBefore = c.hp;
                    const result = c.takeDamage(this.slashDamage, this, floatTexts);
                    showDamageText(c, result.damage, this);
                    if (dist > 0.001) {
                        c.vx += dx / dist * this.slashKnockback;
                        c.vy += dy / dist * this.slashKnockback;
                        normalizeVelocity(c);
                    }
                }
                this.slashAngle = swingAngle;
                this.slashFx = 0.25;
                this.slashCount++;
                if (this.slashCount >= this.slashNeeded) this.enterCloak(allChars);
            }

            enterCloak(allChars) {
                this.phase = 'cloaked';
                this.isCloaked = true;
                this.untargetable = true;
                this.ignoreBodyCollision = true;
                this.slashCount = 0;
                this.cloakElapsed = 0;
                this.legions = [];
                let maxId = 0;
                for (const c of allChars) if (c.id > maxId) maxId = c.id;
                for (let i = 0; i < 3; i++) {
                    const a = Math.PI * 2 * i / 3 + rng() * 0.4;
                    const sx = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x + Math.cos(a) * 48));
                    const sy = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y + Math.sin(a) * 48));
                    const legion = new NiGeJunTuan(sx, sy, this.color, this.team, maxId + 1 + i);
                    // 军团必须吃本局人数/属性倍率：先记基准血量再按队伍倍率缩放，攻击倍率由 applyMatchHandicap 写入，
                    // 伤害在 showDamageText 里按 attacker.attackMultiplier 补扣。此前误设 _testNoHandicap 会让倍率直接跳过。
                    legion._baseMaxHp = legion.maxHp;
                    applyMatchHandicap(legion);
                    legion.ownerNige = this;
                    legion.isNigeLegion = true;
                    allChars.push(legion);
                    this.legions.push(legion);
                }
            }

            updateCloak(allChars) {
                this.cloakElapsed += gameSpeed * deltaTime;
                this.legions = this.legions.filter(l => l.hp > 0);
                // 军团全灭才现身；30 游戏秒保底避免出现永久隐身的无解局面
                if (this.legions.length === 0 || this.cloakElapsed >= this.cloakTimeout) this.reveal();
            }

            reveal() {
                this.phase = 'chalk';
                this.isCloaked = false;
                this.untargetable = false;
                this.ignoreBodyCollision = false;
                this.chalkVolley = 0;
                this.lastChalkTime = battleNow();
            }

            updateChalk(allChars, projList) {
                const now = battleNow();
                if (now - this.lastChalkTime < this.chalkInterval / gameSpeed) return;
                const enemy = findNearestEnemy(this, allChars);
                if (!enemy) return;
                this.lastChalkTime = now;
                const angle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
                // 命中敌人：直接 100，不再吃爆炸；撞墙/出界：半径 45 爆炸 50 + 击退
                projList.push({
                    type: 'chalk',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * 7,
                    vy: Math.sin(angle) * 7,
                    damage: this.chalkDamage,
                    owner: this,
                    radius: 7,
                    color: '#ffe680',
                    active: true,
                    nigeExplode: true,
                    blastDamage: this.chalkBlastDamage,
                    blastRadius: this.chalkBlastRadius,
                    blastKnockback: this.chalkKnockback
                });
                this.chalkVolley++;
                if (this.chalkVolley >= this.chalkVolleys) {
                    this.phase = 'slash';
                    this.chalkVolley = 0;
                    this.slashCount = 0;
                    this.lastAttackTime = now;
                }
            }

            // 粉笔命中 / 爆炸给敌人挂「速度×2 持续 0.5 游戏秒」：
            // 放大 vx/vy 模长并同步 currentSpeed，reflectVelocity / normalizeVelocity 都会维持倍率到到期。
            // 已在马八 ×10 易伤期的目标不叠加，避免两个状态互相覆盖 currentSpeed。
            applyChalkSpeed(c) {
                if (!c || c === this || c.hp <= 0 || c.team === this.team || c.mabaRushTimer > 0) return;
                if (c.nigeSpeedTimer > 0) { c.nigeSpeedTimer = this.chalkSpeedDuration; return; }
                // 部分角色（如十年之后）没有 speed 字段，只有 baseSpeed/currentSpeed；
                // 直接用 c.speed 会算出 NaN，速度与坐标随后被污染，人会被“打到场外”消失。
                const baseSpeed = [c.currentSpeed, c.speed, c.baseSpeed, BASE_SPEED]
                    .find(v => Number.isFinite(v) && v > 0) || BASE_SPEED;
                c.nigeOrigSpeed = baseSpeed;
                c.currentSpeed = baseSpeed * this.chalkSpeedMul;
                const mag = Math.hypot(c.vx, c.vy);
                if (mag > 0.001) {
                    c.vx = (c.vx / mag) * c.currentSpeed;
                    c.vy = (c.vy / mag) * c.currentSpeed;
                } else {
                    const a = rng() * Math.PI * 2;
                    c.vx = Math.cos(a) * c.currentSpeed;
                    c.vy = Math.sin(a) * c.currentSpeed;
                }
                c.nigeSpeedTimer = this.chalkSpeedDuration;
            }

            // 粉笔直接命中：沿弹道方向击退 + 速度×2（命中只吃 100，不再叠加爆炸伤害）
            applyChalkHit(c, proj) {
                if (!c || c === this || c.hp <= 0 || c.team === this.team) return;
                const vx = proj.vx || 0, vy = proj.vy || 0;
                const mag = Math.hypot(vx, vy) || 1;
                c.vx += (vx / mag) * this.chalkKnockback;
                c.vy += (vy / mag) * this.chalkKnockback;
                this.applyChalkSpeed(c);
            }

            // 撞墙爆炸：只伤敌人并击退，自己与队友不受影响
            explodeChalk(x, y, damage, radius, knockback, floatTexts) {
                x = Math.max(PADDING, Math.min(WIDTH - PADDING, x));
                y = Math.max(PADDING, Math.min(HEIGHT - PADDING, y));
                this.blastFx.push({ x: x, y: y, t: 0.35 });
                for (const c of characters) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    const dx = c.x - x, dy = c.y - y;
                    const dist = Math.hypot(dx, dy);
                    if (dist > radius + c.radius) continue;
                    c._hpBefore = c.hp;
                    const result = c.takeDamage(damage, this, floatTexts);
                    showDamageText(c, result.damage, this);
                    if (dist > 0.001) {
                        c.vx += dx / dist * knockback;
                        c.vy += dy / dist * knockback;
                        normalizeVelocity(c);
                    }
                    this.applyChalkSpeed(c);
                }
            }

            move() {
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                normalizeVelocity(this);
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.isCloaked && damage > 0) return { killed: false, damage: 0 };
                damage = Math.round(damage);
                this.hp -= damage;
                if (this.hp <= 0) { this.hp = 0; return { killed: true, damage: damage }; }
                return { killed: false, damage: damage };
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);
                if (this.isCloaked) ctx.globalAlpha = 0.35;
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                if (this.isCloaked) {
                    ctx.strokeStyle = 'rgba(142,68,173,0.9)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([4, 3]);
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 5, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }
                if (this.slashFx > 0) {
                    // 糖水同款挥砍特效：橙色固定扇形弧 + 从中心射向当前角度的射线，透明度随挥动衰减
                    const progress = 1 - this.slashFx / 0.25;
                    const current = this.slashAngle - 0.6 + progress * 1.2;
                    const fxRange = this.slashRange || 45;

                    ctx.strokeStyle = `rgba(230,126,34,${1 - progress})`;
                    ctx.lineWidth = 5;
                    ctx.beginPath();
                    ctx.arc(0, 0, fxRange * 0.9, this.slashAngle - 0.6, this.slashAngle + 0.6);
                    ctx.stroke();

                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(Math.cos(current) * fxRange, Math.sin(current) * fxRange);
                    ctx.stroke();
                }
                ctx.globalAlpha = 1;
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${Math.round(this.maxHp)}`, 0, -this.radius - 15);
                ctx.font = 'bold 9px Arial';
                ctx.fillStyle = '#8e44ad';
                const status = this.phase === 'slash' ? `挥砍 ${this.slashCount}/${this.slashNeeded}`
                    : (this.phase === 'cloaked' ? `隐身·军团 ${this.legions.length}` : `粉笔 ${this.chalkVolley}/${this.chalkVolleys}`);
                ctx.textBaseline = 'top';
                ctx.fillText(status, 0, this.radius + 6);
                ctx.restore();

                for (const b of this.blastFx) {
                    ctx.save();
                    ctx.globalAlpha = Math.min(1, b.t / 0.35);
                    ctx.fillStyle = 'rgba(255,190,70,0.5)';
                    ctx.beginPath();
                    ctx.arc(b.x, b.y, this.chalkBlastRadius * (0.6 + 0.4 * (1 - b.t / 0.35)), 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
            }
        }
        
        class MoFangZhe {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '魔怔鸡';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                // 本体基准血量：普通出场 1000，传承 Liberty 召唤时会被覆盖为 summonHp（50）。
                // 变身/变回都以此为准，避免 50 血召唤物变身成其他角色时被误当成满血 1000。
                this._baseMaxHp = 1000;
                this.speed = BASE_SPEED;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);
                
                this.lastTransformTime = battleNow();
                this.transformInterval = 3000;
                this.transformDuration = 15000;
                // 变身期间个人时间流速倍率：只加速自己，不影响全局
                this.transformTimeBoost = 1.5;
                // 变身形态产生的弹幕伤害倍率：1 = 完全沿用被模仿角色的原始伤害
                this.transformDamageMultiplier = 1;
                this.isTransforming = false;
                this.currentForm = null;
                this.originalName = '魔怔鸡';
                this.savedSplits = [];
                
                this.target = null;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                const now = battleNow();
                
                if (this.isTransforming) {
                    if (now - this.lastTransformTime >= this.transformDuration / gameSpeed) {
                        this.revertToNormal();
                    } else {
                        if (this.currentForm) {
                            this.currentForm.x = this.x;
                            this.currentForm.y = this.y;
                            this.currentForm.vx = this.vx;
                            this.currentForm.vy = this.vy;
                            this.currentForm.hp = this.hp;
                            this.maxHp = this.currentForm.maxHp;
                            this.currentForm.team = this.team;
                            this.currentForm.id = this.id;
                            
                            const beforeCount = projList.length;
                            // 变身期间个人时间加速：临时提升 gameSpeed 仅作用于当前形态的 update，调用后立即还原，不影响全局
                            const savedGameSpeed = gameSpeed;
                            gameSpeed = savedGameSpeed * this.transformTimeBoost;
                            // 排除宿主自身：模仿形态与宿主坐标/id 相同，若不排除会被当作另一个角色反复推挤（陈治宏形态会卡在底部）
                            const otherChars = allChars.filter(c => c !== this);
                            this.currentForm.update(otherChars, projList, floatTexts);
                            gameSpeed = savedGameSpeed;
                            
                            for (let i = beforeCount; i < projList.length; i++) {
                                projList[i].owner = this;
                                // 倍率为 1 时完全沿用被模仿角色的原始伤害，不放大也不额外取整
                                if (this.transformDamageMultiplier !== 1 && projList[i].damage) {
                                    projList[i].damage = Math.floor(projList[i].damage * this.transformDamageMultiplier);
                                }
                            }
                            
                            this.x = this.currentForm.x;
                            this.y = this.currentForm.y;
                            this.vx = this.currentForm.vx;
                            this.vy = this.currentForm.vy;
                            this.hp = this.currentForm.hp;
                            // 兜底：确保变身后模仿者始终在地图边界内，避免任何来源导致的越界卡死
                            clampToBounds(this);

                            // 把模仿者身上由全局弹幕逻辑写入的状态（连击计数等）同步回被模仿角色
                            if (this.comboCount !== undefined && this.currentForm.comboCount !== undefined) this.currentForm.comboCount = this.comboCount;
                            
                            if (this.currentForm.splits) {
                                this.splits = this.currentForm.splits;
                            }
                        }
                    }
                } else {
                    if (now - this.lastTransformTime >= this.transformInterval / gameSpeed) {
                        this.transform(allChars);
                    }
                    
                    this.findTarget(allChars);
                    this.checkCollision(allChars);
                    this.move();
                }
            }
            
            transform(allChars) {
                this.savedSplits = this.splits || [];
                
                const charClasses = {
                    GUITOU: GuiTou,
                    BAIDAN: BaiDan,
                    BAIDANGOD: BaiDanGod,
                    MAONAI: MaoNai,
                    HEIDAN: HeiDan,
                    SHINIAN: ShiNianZhiHou,
                    MABA: MaBa,
                    HEZIHAN: HeZiHan,
                    DIKE: DiKeDeHeiDiao,
                    WENSHI: WenShiDaPeng,
                    SHIBING: ShiBing,
                    PO9: PO9,
                    LIBERTY: Liberty,
                    TANGSHUI: TangShui,
                    DENGJIE: DengJie,
                    // 近期新增角色同步进变身池（召唤链角色不进，避免无限召唤）
                    MAONAI_FIST: MaoNaiFist,
                    ROACHKING: RoachKing,
                    SHIWANG: ShiWang,
                    WAHAHA: WaHaHa,
                    SHINIAN_CONTINUE: ShiNianContinue,
                    ZIYOU_MABA: ZiyouMaba,
                    DENGJIEA: DengJiePlus,
                    CHENZHICHONG: ChenZhiChong
                };
                
                const classKeys = Object.keys(charClasses);
                let randomKey;
                do {
                    randomKey = classKeys[Math.floor(rng() * classKeys.length)];
                } while (charClasses[randomKey].name === '魔怔鸡' || 
                         (this.currentForm && charClasses[randomKey].name === this.currentForm.name));
                
                this.currentForm = new charClasses[randomKey](this.x, this.y, this.color, this.team, this.id);
                this.currentForm.x = this.x;
                this.currentForm.y = this.y;
                this.currentForm.vx = this.vx;
                this.currentForm.vy = this.vy;
                // 变身形态的血量上限必须继承「本体当前上限」，而不是被模仿角色的默认上限：
                // 传承 Liberty 召唤的魔怔鸡本体只有 50 血，若沿用模仿角色 1000 上限并按 100% 血量带入，
                // 就会在变身瞬间凭空回满到 1000。这里先把形态上限压回本体上限，再套用人数倍率。
                this.currentForm._baseMaxHp = this._baseMaxHp > 0 ? this._baseMaxHp : this.maxHp;
                this.currentForm.maxHp = this.currentForm._baseMaxHp;
                applyMatchHandicap(this.currentForm);
                // 变身不重置血量：按当前血量百分比带入变身形态
                const hpRatio = this.maxHp > 0 ? Math.max(0, this.hp / this.maxHp) : 1;
                this.currentForm.hp = Math.max(1, Math.round(this.currentForm.maxHp * hpRatio));
                this.currentForm.mofangOwner = this;
                this.currentForm.mofangDamageBoost = true;

                // 让模仿者作为弹幕拥有者时也能正确触发被模仿角色依赖 owner 的机制
                // （如温室大棚的“罚跑”、白蛋的连击计数等）
                this.bulletHitCount = this.currentForm.bulletHitCount !== undefined ? this.currentForm.bulletHitCount : 0;
                if (this.currentForm.maxCombo !== undefined) this.maxCombo = this.currentForm.maxCombo;
                if (this.currentForm.comboCount !== undefined) this.comboCount = this.currentForm.comboCount;
                this.triggerAutoPunish = (enemies, projectiles, floatingTexts) => {
                    if (this.currentForm && this.currentForm.triggerAutoPunish) {
                        return this.currentForm.triggerAutoPunish(enemies, projectiles, floatingTexts);
                    }
                };

                this.isTransforming = true;
                this.lastTransformTime = battleNow();
                this.name = this.currentForm.name;
                this.maxHp = this.currentForm.maxHp;
                this.hp = this.currentForm.hp;
            }
            
            revertToNormal() {
                this.isTransforming = false;
                this.currentForm = null;
                this.name = this.originalName;
                this.lastTransformTime = battleNow();
                this.splits = this.savedSplits;
                this.savedSplits = [];
                // 变回原形：按百分比还原到「本体基准上限」（普通 1000 / 传承召唤 50），再套用永久人数补偿。
                // 之前硬编码 1000 会让 50 血召唤物变回原形后凭空涨到 1000 血。
                const oldHp = this.hp;
                const hpRatio = this.maxHp > 0 ? Math.max(0, this.hp / this.maxHp) : 1;
                const baseMaxHp = this._baseMaxHp > 0 ? this._baseMaxHp : 1000;
                this.maxHp = baseMaxHp;
                this.hp = Math.max(1, Math.round(this.maxHp * hpRatio));
                applyMatchHandicap(this);
                // +100 治疗在补偿之后结算，避免被倍率放大
                this.hp = Math.min(this.maxHp, this.hp + 100);
                const healed = this.hp - oldHp;
                if (healed > 0) {
                    showDamageText(this, -healed, this);
                }
                this.bulletHitCount = 0;
                this.maxCombo = undefined;
                this.triggerAutoPunish = undefined;
            }
            
            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }
            
            attack(projList) {
                if (this.isTransforming) return;
                
                const now = battleNow();
                if (now - this.lastAttackTime < (this.attackInterval || 800) / gameSpeed) return;
                
                if (!this.target) return;
                
                this.lastAttackTime = now;
                
                const dx = this.target.x - this.x;
                const dy = this.target.y - this.y;
                const angle = Math.atan2(dy, dx);
                
                projList.push({
                    type: 'bullet',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * 7,
                    vy: Math.sin(angle) * 7,
                    damage: 30,
                    owner: this,
                    radius: 3,
                    color: '#9b59b6',
                    bounces: 0,
                    maxBounces: 0,
                    maxPenetrate: 1,
                    trail: [],
                    maxTrail: 30,
                    active: true
                });
            }
            
            checkCollision(chars) {
                const now = battleNow();
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    this.x += (this.vx / mag) * this.speed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * this.speed * gameSpeed * deltaTime * 60;
                }
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.isTransforming && this.currentForm) {
                    // currentForm.draw() 内部已自行 translate 到角色坐标，这里不要再平移一次
                    this.currentForm.draw(ctx);
                    
                    // 叠加“模仿者”虚线标识圈
                    ctx.save();
                    ctx.translate(this.x, this.y);
                    ctx.strokeStyle = '#9b59b6';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([5, 5]);
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 8, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.restore();
                } else {
                    ctx.save();
                    ctx.translate(this.x, this.y);
                    ctx.fillStyle = this.color;
                    ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                    
                    // 名字/血量位置与全角色标准对齐：名字在上方 -radius-5、血量在上方 -radius-15，
                    // 均用 bottom 基线。之前血量画在角色下方（top 基线，+radius+5），整体向下偏移。
                    ctx.fillStyle = ARENA_TEXT;
                    ctx.font = 'bold 11px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'bottom';
                    ctx.fillText(this.name, 0, -this.radius - 5);

                    ctx.font = 'bold 10px Arial';
                    ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                    ctx.restore();
                }
            }
        }
        
        // 班草的小动物种类（与马八分身同构，均以粉笔攻击）
        const PET_SPECIES = {
            dog:    { label: '小狗', color: '#c0392b', hp: 100, interval: 900,  damage: 12 },
            chick:  { label: '小鸡', color: '#f1c40f', hp: 70,  interval: 1400, damage: 16 },
            rabbit: { label: '兔子', color: '#e8a0bf', hp: 80,  interval: 2200, damage: 22 }
        };

        function pickPetSpeciesKey() {
            const keys = Object.keys(PET_SPECIES);
            return keys[Math.floor(rng() * keys.length)];
        }

        // 与马八分身同构：随机漫游、以粉笔攻击、被弹幕命中后弹幕继续飞行
        function createPetSplit(owner, speciesKey, isNeutral) {
            const spec = PET_SPECIES[speciesKey] || PET_SPECIES.dog;
            const angle = rng() * Math.PI * 2;
            const dist = isNeutral ? 150 : 40;
            const pet = {
                isPet: true,
                isNeutralPet: isNeutral,
                speciesKey: speciesKey,
                species: spec,
                name: (isNeutral ? '野生' : '班草的') + spec.label,
                color: isNeutral ? '#7f8c8d' : spec.color,
                x: owner.x + Math.cos(angle) * dist,
                y: owner.y + Math.sin(angle) * dist,
                vx: Math.cos(angle) * 0.5,
                vy: Math.sin(angle) * 0.5,
                hp: spec.hp,
                maxHp: spec.hp,
                team: owner.team,
                lastAttackTime: battleNow()
            };
            // 人数补偿是永久增益：动物同样套用
            pet._baseMaxHp = spec.hp;
            applyMatchHandicap(pet);
            return pet;
        }
        
        // ===== 召唤物通用受击钩子 =====
        // 渲染核心对 char.splits 的扣血是直接 `split.hp -= dmg`，这里用属性拦截器统一接管：
        // 1) 支持硬壳减伤；2) 把「实际承受伤害」回传给主人，用于虫卵/速度势能等累计。
        // 只作用于显式挂了钩子的分身，对现有马八分身 / 旧小动物零影响。
        function attachSplitDamageHook(split, owner, callbackName, reduction) {
            Object.defineProperty(split, 'hp', {
                configurable: true,
                enumerable: true,
                get: function () { return this._hp; },
                set: function (v) {
                    if (v < this._hp) {
                        const before = this._hp;
                        let dmg = before - v;
                        if (reduction > 0) dmg *= 1 - reduction;
                        // 实际承受伤害：溢出部分（致命一击的超额伤害）不重复计入累计
                        const actual = Math.min(before, dmg);
                        this._hp = Math.max(0, before - dmg);
                        if (owner && typeof owner[callbackName] === 'function') owner[callbackName](this, actual);
                    } else {
                        this._hp = v;
                    }
                }
            });
        }

        // 点到线段的最短距离：突刺 / 贯穿判定用，避免只按终点命中导致“穿过目标不算”。
        function pointSegmentDistance(px, py, x1, y1, x2, y2) {
            const dx = x2 - x1;
            const dy = y2 - y1;
            const lenSq = dx * dx + dy * dy;
            if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
            let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
            t = Math.max(0, Math.min(1, t));
            return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
        }

        // 班草的小昆虫（新方案）：蚂蚁近战 / 蜜蜂远程 / 瓢虫肉盾，各带一个自动触发的本能。
        const BUG_SPECIES = {
            ant:     { label: '蚂蚁', color: '#8e44ad', hp: 70,  interval: 900,  damage: 12, mode: 'melee'  },
            bee:     { label: '蜜蜂', color: '#f1c40f', hp: 60,  interval: 1400, damage: 16, mode: 'ranged' },
            ladybug: { label: '瓢虫', color: '#c0392b', hp: 100, interval: 2200, damage: 22, mode: 'ram', damageReduction: 0.3 }
        };

        function pickBugSpeciesKey() {
            const keys = Object.keys(BUG_SPECIES);
            return keys[Math.floor(rng() * keys.length)];
        }

        // 小昆虫分身：随机漫游、按物种方式攻击；受击走 attachSplitDamageHook（瓢虫硬壳）。
        function createBugSplit(owner, speciesKey, isNeutral) {
            const spec = BUG_SPECIES[speciesKey] || BUG_SPECIES.ant;
            const angle = rng() * Math.PI * 2;
            const dist = isNeutral ? 150 : 40;
            const split = {
                isPet: true,
                isBug: true,
                isNeutralPet: isNeutral,
                speciesKey: speciesKey,
                species: spec,
                name: (isNeutral ? '野生' : '班草的') + spec.label,
                color: isNeutral ? '#7f8c8d' : spec.color,
                x: owner.x + Math.cos(angle) * dist,
                y: owner.y + Math.sin(angle) * dist,
                vx: Math.cos(angle) * 0.5,
                vy: Math.sin(angle) * 0.5,
                _hp: spec.hp,
                maxHp: spec.hp,
                team: owner.team,
                owner: owner,
                lastAttackTime: battleNow(),
                beeHits: new Map()
            };
            attachSplitDamageHook(split, owner, 'onBugDamage', spec.damageReduction || 0);
            split._baseMaxHp = spec.hp;
            applyMatchHandicap(split);
            split._hp = split.maxHp;
            return split;
        }

        // 班草（重做版）：近战掏取生命与增益 → 虫卵 → 孵化小昆虫 → 大招召回自爆。
        // 小昆虫用 splits 承载：弹幕命中不消耗继续飞行，与马八分身同构。
        class BanCao {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '班草';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;

                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);

                this.attackInterval = 1300;
                this.lastAttackTime = battleNow();
                this.target = null;

                // 虫卵资源 / 小昆虫
                this.eggs = 0;
                this.eggCapacity = 3;
                this.petCap = 2;
                this.splits = [];
                this.spawnedNeutral = false;

                // 技能冷却
                this.stealCooldown = 6000;
                this.lastStealTime = battleNow() - this.stealCooldown / gameSpeed;
                this.hatchCooldown = 4000;
                this.lastHatchTime = battleNow() - this.hatchCooldown / gameSpeed;
                this.ultCooldown = 18000;
                this.lastUltTime = battleNow() - this.ultCooldown / gameSpeed;
                this.lastStealBuffTime = -Infinity;

                // 掏取突进状态
                this.isStealing = false;
                this.stealStart = 0;
                this.stealDuration = 220;
                this.stealFromX = x;
                this.stealFromY = y;
                this.stealToX = x;
                this.stealToY = y;
                this.stealTarget = null;
                this.stealGuardUntil = 0;
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) {
                    this.splits = [];
                    this.eggs = 0;
                    return;
                }
                if (!this.spawnedNeutral) this.spawnNeutralBug();
                this.updateSplits(allChars, projList, floatTexts);
                this.updateSteal(allChars, floatTexts);
                this.tryAttack(allChars, projList);
                if (!this.isStealing) {
                    this.trySteal(allChars, floatTexts);
                    this.tryHatch(floatTexts);
                    this.tryUltimate(allChars, floatTexts);
                    this.checkCollision(allChars);
                    this.move();
                }
            }

            // 被动：入场生成 1 只中立小昆虫，被击杀后掉落 1 枚虫卵
            spawnNeutralBug() {
                this.spawnedNeutral = true;
                const bug = createBugSplit(this, pickBugSpeciesKey(), true);
                for (let i = 0; i < 20; i++) {
                    const px = PADDING + 40 + rng() * (WIDTH - PADDING * 2 - 80);
                    const py = PADDING + 40 + rng() * (HEIGHT - PADDING * 2 - 80);
                    if (Math.hypot(px - this.x, py - this.y) >= 150) {
                        bug.x = px;
                        bug.y = py;
                        break;
                    }
                }
                this.splits.push(bug);
            }

            onBugDamage(bug, dmg) {
                // 瓢虫硬壳已在 attachSplitDamageHook 中减免；这里预留给后续被动扩展。
            }

            aliveBugCount() {
                let n = 0;
                for (const bug of this.splits) {
                    if (!bug.isNeutralPet && bug.hp > 0) n++;
                }
                return n;
            }

            addEgg(n, floatTexts) {
                let added = 0;
                let healed = 0;
                for (let i = 0; i < n; i++) {
                    if (this.eggs < this.eggCapacity) {
                        this.eggs++;
                        added++;
                    } else {
                        const heal = Math.min(40, this.maxHp - this.hp);
                        if (heal > 0) {
                            this.hp += heal;
                            healed += heal;
                        }
                    }
                }
                // 满卵转治疗只走通用的绿色回血飘字（showDamageText 自带合并），不再另写文案：
                // 治疗在项目里统一是绿色 +N，重复播报「+40 治疗」属于同帧同事件的冗余信息。
                if (healed > 0) showDamageText(this, -healed, this);
                // 一次调用只弹一条「虫卵 +N」：旧实现（掏取 + 偷增益、大招多目标）会在同一帧、
                // 同一坐标叠出几条完全重合的「虫卵 +1」，玩家只看到一团加粗的字，属于无用特效。
                if (floatTexts && added > 0) {
                    floatTexts.push({
                        x: this.x, y: this.y - 40, text: `虫卵 +${added}`, color: '#f1c40f',
                        alpha: 1, vy: -0.5, life: 1, initialLife: 1,
                        currentDamage: 0, targetDamage: 0, isComplete: true
                    });
                }
                return added;
            }

            updateSplits(allChars, projList, floatTexts) {
                const now = battleNow();
                for (let i = this.splits.length - 1; i >= 0; i--) {
                    const bug = this.splits[i];

                    if (bug.hp <= 0) {
                        if (bug.isNeutralPet) this.addEgg(1, floatTexts);
                        // 瓢虫「硬壳反震」：死亡时对周围 60 范围造成 20 伤害
                        if (bug.speciesKey === 'ladybug' && !bug.exploded) {
                            bug.exploded = true;
                            for (const c of allChars) {
                                if (c === this || c.hp <= 0 || c.team === this.team) continue;
                                if (isHiddenTarget(c)) continue;
                                if (distance(bug.x, bug.y, c.x, c.y) <= 60 + c.radius) {
                                    const res = c.takeDamage(20, this, floatTexts);
                                    showDamageText(c, res.damage, this);
                                }
                            }
                        }
                        this.splits.splice(i, 1);
                        continue;
                    }

                    bug.x += bug.vx * gameSpeed * deltaTime * 60;
                    bug.y += bug.vy * gameSpeed * deltaTime * 60;
                    const margin = 20;
                    if (bug.x < PADDING + margin || bug.x > WIDTH - PADDING - margin) {
                        bug.vx *= -1;
                        bug.x = Math.max(PADDING + margin, Math.min(WIDTH - PADDING - margin, bug.x));
                    }
                    if (bug.y < PADDING + margin || bug.y > HEIGHT - PADDING - margin) {
                        bug.vy *= -1;
                        bug.y = Math.max(PADDING + margin, Math.min(HEIGHT - PADDING - margin, bug.y));
                    }

                    if (now - bug.lastAttackTime < bug.species.interval / gameSpeed) continue;
                    const target = findNearestEnemy(bug, allChars);
                    if (!target) continue;
                    bug.lastAttackTime = now;
                    this.bugAttack(bug, target, projList, floatTexts);
                }
            }

            bugAttack(bug, target, projList, floatTexts) {
                const spec = bug.species;
                const ang = Math.atan2(target.y - bug.y, target.x - bug.x);
                if (spec.mode === 'ranged') {
                    // 蜜蜂：远程飞针，命中减速 20% / 1 秒；同一目标命中 3 次后自耗死亡
                    projList.push({
                        type: 'chalk',
                        x: bug.x, y: bug.y,
                        vx: Math.cos(ang) * 8, vy: Math.sin(ang) * 8,
                        radius: 3, damage: spec.damage, color: bug.color,
                        owner: this, sourceSplit: bug,
                        slowPct: 0.2, slowDuration: 1000, bugKind: 'bee',
                        life: 1, active: true
                    });
                    return;
                }
                // 蚂蚁近身啃咬 / 瓢虫滚撞：短距位移后判定一次
                const reach = spec.mode === 'melee' ? 34 : 44;
                bug.x += Math.cos(ang) * 14;
                bug.y += Math.sin(ang) * 14;
                if (distance(bug.x, bug.y, target.x, target.y) > reach + target.radius) return;
                let dmg = spec.damage;
                if (bug.speciesKey === 'ant') {
                    // 群体嗅觉：附近每有其他小昆虫 1 只，伤害 +10%（最多 +30%）
                    let nearby = 0;
                    for (const s of this.splits) {
                        if (s !== bug && s.hp > 0 && distance(s.x, s.y, bug.x, bug.y) <= 90) nearby++;
                    }
                    dmg *= 1 + Math.min(3, nearby) * 0.1;
                }
                const res = target.takeDamage(dmg, this, floatTexts);
                showDamageText(target, res.damage, this);
            }

            // 蜜蜂飞针命中回调（由渲染核心在 chalk 命中敌人时调用）
            onBugProjectileHit(target, proj) {
                if (proj.bugKind !== 'bee' || !proj.sourceSplit) return;
                const bug = proj.sourceSplit;
                if (bug.hp <= 0) return;
                const hits = (bug.beeHits.get(target) || 0) + 1;
                bug.beeHits.set(target, hits);
                if (hits >= 3) bug.hp = 0;
            }

            // 普攻：点名粉笔（30 伤害 / 1.3 秒）
            tryAttack(allChars, projList) {
                const now = battleNow();
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                const target = findNearestEnemy(this, allChars);
                if (!target) return;
                this.lastAttackTime = now;
                this.target = target;
                const ang = Math.atan2(target.y - this.y, target.x - this.x);
                projList.push({
                    type: 'chalk',
                    x: this.x, y: this.y,
                    vx: Math.cos(ang) * 9, vy: Math.sin(ang) * 9,
                    radius: 4, damage: 30, color: '#f39c12',
                    owner: this, life: 1, active: true
                });
            }

            // 技能 1：掏取（近战突进 90，70 伤害 + 10% 当前生命，产 1 枚虫卵）
            trySteal(allChars, floatTexts) {
                const now = battleNow();
                if (now - this.lastStealTime < this.stealCooldown / gameSpeed) return;
                let target = null;
                // 掏取突进固定 90px，索敌半径同步取 90（旧值 110）：
                // 110 时会出现「选中的目标超出突进距离、掏空」的情况。
                let best = 90;
                for (const c of allChars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (isHiddenTarget(c)) continue;
                    // 不能对小昆虫 / 召唤物 / 替身 / 假人 / 分身掏取，防止刷卵
                    if (c.isPet || c.isLegacySummon || c.isNigeLegion || c.isRoachMinion || c.isDecoy || c.isZhuipeiDecoy || c.isFutureSelf) continue;
                    const d = distance(this.x, this.y, c.x, c.y);
                    if (d < best) {
                        best = d;
                        target = c;
                    }
                }
                if (!target) return;
                const ang = Math.atan2(target.y - this.y, target.x - this.x);
                this.lastStealTime = now;
                this.isStealing = true;
                this.stealStart = now;
                this.stealTarget = target;
                this.stealFromX = this.x;
                this.stealFromY = this.y;
                this.stealToX = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x + Math.cos(ang) * 90));
                this.stealToY = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y + Math.sin(ang) * 90));
                this.stealGuardUntil = now + 500 / gameSpeed;
            }

            updateSteal(allChars, floatTexts) {
                if (!this.isStealing) return;
                const now = battleNow();
                const prog = Math.min(1, (now - this.stealStart) / (this.stealDuration / gameSpeed));
                this.x = this.stealFromX + (this.stealToX - this.stealFromX) * prog;
                this.y = this.stealFromY + (this.stealToY - this.stealFromY) * prog;
                if (prog < 1) return;
                this.isStealing = false;
                const target = this.stealTarget;
                this.stealTarget = null;
                if (!target || target.hp <= 0) return;
                if (distance(this.x, this.y, target.x, target.y) > 90 + target.radius) return;
                const extra = Math.min(120, target.hp * 0.1);
                const res = target.takeDamage(70 + extra, this, floatTexts);
                showDamageText(target, res.damage, this);
                // 掏取本体 + 偷到增益的补偿卵合并成一次结算，避免同帧弹出两条「虫卵 +1」
                let eggCount = 1;
                if (now - this.lastStealBuffTime >= 8000 / gameSpeed && this.hasStealableBuff(target)) {
                    this.lastStealBuffTime = now;
                    eggCount++;
                }
                this.addEgg(eggCount, floatTexts);
            }

            hasStealableBuff(t) {
                return !!(t.speedStacks > 0 || (t.currentSpeed && t.speed && t.currentSpeed > t.speed) ||
                    (t.currentAttackInterval && t.attackInterval && t.currentAttackInterval < t.attackInterval) ||
                    t.damageReduction > 0 || t.continueGuardUntil > battleNow() || t.continueShield > 0);
            }

            // 技能 2：孵化（消耗 1 枚虫卵，最多 2 只）
            tryHatch(floatTexts) {
                const now = battleNow();
                if (now - this.lastHatchTime < this.hatchCooldown / gameSpeed) return;
                if (this.eggs <= 0 || this.aliveBugCount() >= this.petCap) return;
                this.lastHatchTime = now;
                this.eggs--;
                const bug = createBugSplit(this, pickBugSpeciesKey(), false);
                this.splits.push(bug);
                if (floatTexts) {
                    floatTexts.push({
                        x: bug.x, y: bug.y - 24, text: `孵化 ${bug.species.label}`, color: '#f1c40f',
                        alpha: 1, vy: -0.5, life: 1, initialLife: 1,
                        currentDamage: 0, targetDamage: 0, isComplete: true
                    });
                }
            }

            // 大招：一兜端（200 范围 100 伤害 + 8% 当前生命，最多 3 卵；小昆虫召回自爆）
            tryUltimate(allChars, floatTexts) {
                const now = battleNow();
                if (now - this.lastUltTime < this.ultCooldown / gameSpeed) return;
                let hasTarget = false;
                for (const c of allChars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (isHiddenTarget(c)) continue;
                    if (distance(this.x, this.y, c.x, c.y) <= 200 + c.radius) {
                        hasTarget = true;
                        break;
                    }
                }
                if (!hasTarget) return;
                this.lastUltTime = now;

                let made = 0;
                for (const c of allChars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (isHiddenTarget(c)) continue;
                    if (distance(this.x, this.y, c.x, c.y) > 200 + c.radius) continue;
                    const extra = Math.min(160, c.hp * 0.08);
                    const res = c.takeDamage(100 + extra, this, floatTexts);
                    showDamageText(c, res.damage, this);
                    // 只记数，循环结束后统一入账一次：旧实现每个目标都 addEgg(1)，
                    // 命中 3 人时同一帧同一坐标叠出 3 条重合的「虫卵 +1」。
                    if (made < 3) made++;
                }
                this.addEgg(made, floatTexts);

                const bugs = this.splits.filter(s => !s.isNeutralPet && s.hp > 0);
                for (const bug of bugs) {
                    for (const c of allChars) {
                        if (c === this || c.hp <= 0 || c.team === this.team) continue;
                        if (isHiddenTarget(c)) continue;
                        if (distance(bug.x, bug.y, c.x, c.y) <= 80 + c.radius) {
                            const res = c.takeDamage(80, this, floatTexts);
                            showDamageText(c, res.damage, this);
                        }
                    }
                    bug.hp = 0;
                }
                this.splits = this.splits.filter(s => s.hp > 0);

                while (this.eggs > 0 && this.aliveBugCount() < this.petCap) {
                    this.eggs--;
                    const bug = createBugSplit(this, pickBugSpeciesKey(), false);
                    this.splits.push(bug);
                }
            }

            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (c.id > this.id) continue;
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        clampToBounds(this);
                        clampToBounds(c);
                        break;
                    }
                }
            }

            move() {
                // 位移直接用 vx / vy：normalizeVelocity 已把各项减速倍率烘焙进速度模长，
                // 若再按 this.speed 重新缩放（旧写法 (vx/mag)*this.speed）会把减速整段丢掉，
                // 蜜蜂飞针 20% / 黏稠 50% / 衰老 0.6 / 哇哈哈 0.4 对班草将完全无效。
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                normalizeVelocity(this);
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.stealGuardUntil > battleNow() && damage > 0) damage *= 0.7;
                if (this.timeFieldEffect > 0) damage *= 1.5;
                if (this.damageReduction > 0) damage *= 0.9;
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    // 阵亡时昆虫与虫卵一起清空（图鉴口径），避免残局/复活场景带着虫卵回来
                    this.splits = [];
                    this.eggs = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                ctx.fillText(`${Math.round(this.hp)}/${Math.round(this.maxHp)}`, 0, -this.radius - 15);
                ctx.fillStyle = '#8e44ad';
                ctx.font = 'bold 9px Arial';
                ctx.fillText(`卵 ${this.eggs}/${this.eggCapacity}`, 0, this.radius + 12);
                ctx.restore();
            }
        }

        // 坠培的替身：作为独立角色上场（不占分身份额、不按 pet 处理），会自行游走，
        // 受伤时把实际承伤转成主人的速度势能；不攻击，存活时间到后离场。
        class ZhuiPeiDecoy {
            constructor(owner, x, y, team) {
                this.x = Math.max(PADDING + 20, Math.min(WIDTH - PADDING - 20, x));
                this.y = Math.max(PADDING + 20, Math.min(HEIGHT - PADDING - 20, y));
                this.name = '"坠培"';
                this.color = owner.color || '#95a5a6';
                this.team = team;
                this.owner = owner;
                this.radius = 20;
                this.hp = 100;
                this.maxHp = 100;
                this.speed = BASE_SPEED * 0.6;
                const angle = rng() * Math.PI * 2;
                this.vx = Math.cos(angle) * this.speed;
                this.vy = Math.sin(angle) * this.speed;
                this.born = battleNow();
                this.layers = 0;
                this.damageAccum = 0;
                this.exploded = false;
                this.isZhuipeiDecoy = true;
            }

            update() {
                if (this.hp <= 0) return;
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                if (battleNow() - this.born >= this.owner.decoyInterval / gameSpeed) {
                    this.hp = 0;
                }
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                ctx.fillText(`${Math.round(this.hp)}/${Math.round(this.maxHp)}`, 0, -this.radius - 15);
                ctx.restore();
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.hp <= 0) return { killed: false, damage: 0 };
                const actual = Math.max(0, Math.min(this.hp, damage));
                this.hp -= actual;
                if (this.hp <= 0) this.hp = 0;
                if (this.owner && typeof this.owner.onDecoyDamage === 'function') {
                    this.owner.onDecoyDamage(this, actual);
                }
                return { killed: this.hp <= 0, damage: actual };
            }
        }

        // 坠培（新角色）：突刺型刺客。默认突刺期间取消碰撞、按速度倍率结算伤害；
        // 技能 1 放 3 个假人替身，假人每承受 20 伤害为坠培叠加 1% 速度；
        // 技能 2 与最近假人交换位置并回收部分层数；大招蓄力后贯穿全场并兑现层数。
        class ZhuiPei {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '坠培';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;

                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);

                // 普攻间隔 3.0 秒
                this.attackInterval = 3000;
                this.lastAttackTime = battleNow();
                this.target = null;

                // 速度势能：每层 +1% 移速 / +1% 突刺伤害，12 游戏秒，最多 15 层
                this.speedStacks = 0;
                this.speedStackTimes = [];
                this.maxSpeedStacks = 15;
                this.stackDurationMs = 12000;

                // 突刺状态（与 PO9 冲锋同款：先蓄力，再以身体碰撞结算）
                this.dashState = null;          // null | 'windup' | 'dash'
                this.dashPhaseStart = 0;
                this.dashWindupDuration = 300;
                // 冲刺速度×4、时长÷4（蓄力不变）：位移距离与旧版相近，但突刺更迅捷
                this.dashDuration = 262;
                this.isDashing = false;
                this.dashStart = 0;
                this.dashVx = 0;
                this.dashVy = 0;
                this.dashAngle = 0;
                this.dashHitSet = new Set();
                this.dashHitCount = 0;
                this.dashDamage = 0;
                this.dashBonusUntil = 0;
                // 拖影数组：与 PO9 的 chargeTrail 同结构，逐帧记录位置并淡出
                this.dashTrail = [];
                this.dashFx = 0;

                // 假人替身
                this.decoys = [];
                this.splits = [];
                this.decoyCooldown = 8000;
                this.decoyInterval = 10000;
                this.decoySpeed = BASE_SPEED * 0.6;
                // 召唤物不再开局就放：第一次替身要等完整冷却（旧值 battleNow()-冷却 → 开局即放）
                this.lastDecoyTime = battleNow();

                // 技能 2 / 大招：初值取 battleNow()。
                // 旧值 -Infinity → 新值 battleNow()：原写法首帧就满足冷却，会和开局造的假人同帧
                // 触发「瞬移 + 60 AoE」并立刻进入大招蓄力，等于白送两个技能。
                this.swapCooldown = 3000;
                this.lastSwapTime = battleNow();
                this.swapPreview = null;          // 本帧即将换位的替身（用于绘制提示）
                this.ultCooldown = 15000;
                this.lastUltTime = battleNow();
                this.isCharging = false;
                this.chargeEnd = 0;
                this.isPiercing = false;
                this.ultAngle = 0;
                this.ultHitSet = new Set();
                this.ultStacks = 0;
                this.pierceSteps = 0;
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                this.updateDecoys(allChars, floatTexts);

                for (const t of this.dashTrail) t.life -= gameSpeed * deltaTime;
                this.dashTrail = this.dashTrail.filter(t => t.life > 0);
                if (this.dashFx > 0) this.dashFx = Math.max(0, this.dashFx - gameSpeed * deltaTime);

                if (this.dashState === 'windup') {
                    if (battleNow() - this.dashPhaseStart < this.dashWindupDuration / gameSpeed) {
                        return;
                    }
                    this.beginDash();
                }
                if (this.dashState === 'dash') {
                    if (battleNow() - this.dashPhaseStart >= this.dashDuration / gameSpeed) {
                        this.finishDash();
                    } else {
                        this.moveDash(allChars, floatTexts);
                        return;
                    }
                }

                if (this.isCharging) {
                    if (battleNow() >= this.chargeEnd) {
                        this.isCharging = false;
                        this.isPiercing = true;
                    }
                    return;
                }
                if (this.isPiercing) {
                    this.updatePierce(allChars, floatTexts);
                    return;
                }

                this.tryDecoy(allChars, floatTexts);
                this.trySwap(allChars, floatTexts);
                this.tryUltimate(allChars, floatTexts);
                if (this.isPiercing || this.isCharging) return;
                this.tryDash(allChars, floatTexts);
                if (this.dashState) return;
                this.checkCollision(allChars);
                this.move();
            }

            // 速度势能随时间衰减
            updateStacks() {
                const now = battleNow();
                const cutoff = now - this.stackDurationMs / gameSpeed;
                let changed = false;
                while (this.speedStackTimes.length && this.speedStackTimes[0] < cutoff) {
                    this.speedStackTimes.shift();
                    changed = true;
                }
                if (changed) {
                    this.speedStacks = this.speedStackTimes.length;
                    this.currentSpeed = this.speed * (1 + this.speedStacks * 0.01);
                    normalizeVelocity(this);
                }
            }

            addSpeedStack(n) {
                const now = battleNow();
                for (let i = 0; i < n && this.speedStacks < this.maxSpeedStacks; i++) {
                    this.speedStacks++;
                    this.speedStackTimes.push(now);
                }
                this.currentSpeed = this.speed * (1 + this.speedStacks * 0.01);
                normalizeVelocity(this);
            }

            clearSpeedStacks() {
                this.speedStacks = 0;
                this.speedStackTimes.length = 0;
                this.currentSpeed = this.speed;
                normalizeVelocity(this);
            }

            dashMultiplier() {
                // 突刺倍率 = 4 ×（当前速度 / 基础速度）：伤害直接随坠培当前移速结算；再叠加外部减速
                let decel = 1;
                const now = battleNow();
                if (this.viscousStacks > 0 || this.slowTimer > 0) decel *= 0.5;
                if (this.slowPctUntil && now < this.slowPctUntil && this.slowPctValue > 0) decel *= (1 - this.slowPctValue);
                if (this.ageSlowTimer > 0) decel *= 0.6;
                if (this.wahahaWorkUntil && now < this.wahahaWorkUntil) decel *= 0.4;
                const ratio = (this.currentSpeed || this.speed) / BASE_SPEED;
                return 4 * ratio * decel;
            }

            // 普攻：PO9 同款突刺——先短蓄力，再以身体碰撞逐帧结算
            tryDash(allChars, floatTexts) {
                if (this.dashState) return;
                const now = battleNow();
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                const target = findNearestEnemy(this, allChars);
                if (!target) return;
                const dist = distance(this.x, this.y, target.x, target.y);
                // 320 是「接近半径」而不是「伤害半径」：远端突刺负责贴脸，
                // 真正伤害由冲刺过程中的身体碰撞决定（与 PO9 冲锋一致）。
                if (dist > 320) return;
                this.startDash(target, floatTexts);
            }

            startDash(target, floatTexts) {
                const now = battleNow();
                const bonus = now < this.dashBonusUntil ? 1.4 : 1;
                this.dashBonusUntil = 0;
                const mul = this.dashMultiplier() * bonus;
                this.dashDamage = Math.min(200, 40 + 30 * (mul - 1));
                this.lastAttackTime = now;
                this.dashState = 'windup';
                this.dashPhaseStart = now;
                this.isDashing = true;
                this.dashAngle = Math.atan2(target.y - this.y, target.x - this.x);
                this.dashHitSet = new Set();
                this.dashHitCount = 0;
                this.dashTrail = [];
                this.ignoreBodyCollision = true;
            }

            beginDash() {
                this.dashState = 'dash';
                this.dashPhaseStart = battleNow();
                const dashSpeed = getChargeSpeed(this, 16);
                this.dashVx = Math.cos(this.dashAngle) * dashSpeed;
                this.dashVy = Math.sin(this.dashAngle) * dashSpeed;
            }

            moveDash(allChars, floatTexts) {
                this.dashTrail.push({ x: this.x, y: this.y, life: 0.28 });
                if (this.dashTrail.length > 8) this.dashTrail.shift();

                const dashScale = getSpeedScale(this);
                this.x += this.dashVx * dashScale * gameSpeed * deltaTime * 60;
                this.y += this.dashVy * dashScale * gameSpeed * deltaTime * 60;
                clampToBounds(this);

                for (const c of allChars) {
                    if (isHiddenTarget(c)) continue;
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (Math.hypot(c.x - this.x, c.y - this.y) <= this.radius + c.radius + 4) {
                        if (!this.dashHitSet.has(c)) {
                            this.dashHitSet.add(c);
                            this.dashHitCount++;
                            const res = c.takeDamage(this.dashDamage, this, floatTexts);
                            showDamageText(c, res.damage, this);
                        }
                    }
                    if (c.splits) {
                        for (let j = 0; j < c.splits.length; j++) {
                            const split = c.splits[j];
                            if (Math.hypot(split.x - this.x, split.y - this.y) <= this.radius + c.radius * 0.7 + 4 &&
                                !this.dashHitSet.has(split)) {
                                this.dashHitSet.add(split);
                                this.dashHitCount++;
                                split.hp -= this.dashDamage;
                                showDamageText({ x: split.x, y: split.y }, this.dashDamage, this);
                                if (split.hp <= 0) {
                                    c.splits.splice(j, 1);
                                    j--;
                                }
                            }
                        }
                    }
                }
            }

            finishDash() {
                this.dashState = null;
                this.isDashing = false;
                this.ignoreBodyCollision = false;
                this.dashFx = 0.3;
                this.dashVx = 0;
                this.dashVy = 0;
                this.vx = Math.cos(this.dashAngle) * this.speed;
                this.vy = Math.sin(this.dashAngle) * this.speed;
                normalizeVelocity(this);
                this.dashTrail = [];
            }

            // 技能 1：三替身（每个 100 血，作为独立角色上场，每受 20 伤害 +1 层）
            tryDecoy(allChars, floatTexts) {
                const now = battleNow();
                // 召唤假人冷却固定 8 游戏秒（移形换影的 3 秒是另一个技能）
                if (now - this.lastDecoyTime < this.decoyCooldown / gameSpeed) return;
                this.lastDecoyTime = now;
                // 重放时先让旧替身离场，避免场上同时存在两批"坠培"
                if (this.decoys.length) {
                    this.decoys.forEach(d => { d.hp = 0; d.exploded = true; });
                    this.decoys = [];
                }
                for (let i = 0; i < 3; i++) {
                    const ang = this.moveAngle + (Math.PI * 2 / 3) * i;
                    const decoy = new ZhuiPeiDecoy(
                        this,
                        this.x + Math.cos(ang) * 120,
                        this.y + Math.sin(ang) * 120,
                        this.team
                    );
                    allChars.push(decoy);
                    this.decoys.push(decoy);
                }
                if (floatTexts) {
                    floatTexts.push({
                        x: this.x, y: this.y - 36, text: '三人替身', color: '#95a5a6',
                        alpha: 1, vy: -0.5, life: 1, initialLife: 1,
                        currentDamage: 0, targetDamage: 0, isComplete: true
                    });
                }
            }

            onDecoyDamage(decoy, dmg) {
                // 主动引爆（大招贯穿撞到）不是「承伤」：那里用 decoy.hp = 0 清场，
                // 属性拦截器会把它当成一次满额伤害回调进来，若不拦住就会白送层数。
                if (decoy.exploded) return;
                // hook 已传入「实际承受伤害」（含溢出裁剪）；即便这一击打死假人也要计入累计
                decoy.damageAccum += dmg;
                // 实际承受伤害每 20 点转化 1 层（单个假人最多 5 层），层数逻辑保持不变
                while (decoy.damageAccum >= 20 && decoy.layers < 5) {
                    decoy.damageAccum -= 20;
                    decoy.layers++;
                }
            }

            updateDecoys(allChars, floatTexts) {
                const now = battleNow();
                for (let i = this.decoys.length - 1; i >= 0; i--) {
                    const decoy = this.decoys[i];
                    if (decoy.hp > 0 && now - decoy.born < this.decoyInterval / gameSpeed) continue;
                    // 到期或阵亡：从替身列表移除；角色列表保留 hp=0 的单位由渲染/索敌统一跳过
                    if (decoy.hp > 0) decoy.hp = 0;
                    this.decoys.splice(i, 1);
                }
            }

            // 预览：本帧最可能被换位的替身（离敌人最近，且比本体更靠近敌人）
            getSwapPreview(allChars) {
                const now = battleNow();
                // 只跟「已经站住脚」的替身换位：刚放下的替身不参与
                const alive = this.decoys.filter(d => d.hp > 0 && now - d.born >= 500 / gameSpeed);
                if (!alive.length) return null;
                const enemy = findNearestEnemy(this, allChars);
                if (!enemy) return null;
                const selfDist = distance(this.x, this.y, enemy.x, enemy.y);
                let nearest = null;
                let best = Infinity;
                for (const d of alive) {
                    const dist = distance(d.x, d.y, enemy.x, enemy.y);
                    if (dist < best) {
                        best = dist;
                        nearest = d;
                    }
                }
                if (!nearest || selfDist <= best) return null;
                return nearest;
            }

            // 技能 2：移形换影（与「离敌人最近」的替身交换；自己更近则不换）
            trySwap(allChars, floatTexts) {
                const now = battleNow();
                // 无论冷却是否结束都记录预览，供 draw() 显示「即将换位」提示
                this.swapPreview = this.getSwapPreview(allChars);
                if (now - this.lastSwapTime < this.swapCooldown / gameSpeed) return;
                const nearest = this.swapPreview;
                if (!nearest) return;
                this.lastSwapTime = now;
                const ox = this.x;
                const oy = this.y;
                this.x = nearest.x;
                this.y = nearest.y;
                nearest.x = ox;
                nearest.y = oy;
                clampToBounds(this);
                clampToBounds(nearest);
                normalizeVelocity(this);

                for (const c of allChars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (isHiddenTarget(c)) continue;
                    if (distance(this.x, this.y, c.x, c.y) <= 90 + c.radius) {
                        const res = c.takeDamage(60, this, floatTexts);
                        showDamageText(c, res.damage, this);
                        c.slowTimer = Math.max(c.slowTimer || 0, 0.8);
                        c._ctrlSource = this;
                        recordControl(this, c, 0.8);
                    }
                }
                this.dashBonusUntil = now + 2000 / gameSpeed;
                if (floatTexts) {
                    floatTexts.push({
                        x: this.x, y: this.y - 36, text: '移形换影', color: '#9b59b6',
                        alpha: 1, vy: -0.5, life: 1, initialLife: 1,
                        currentDamage: 0, targetDamage: 0, isComplete: true
                    });
                }
            }

            // 大招：坠界贯刺（蓄力 1.2 秒后贯穿全场，结束兑现层数回血）
            tryUltimate(allChars, floatTexts) {
                const now = battleNow();
                if (now - this.lastUltTime < this.ultCooldown / gameSpeed) return;
                let target = null;
                let minHp = Infinity;
                for (const c of allChars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (isHiddenTarget(c)) continue;
                    if (c.hp < minHp) {
                        minHp = c.hp;
                        target = c;
                    }
                }
                if (!target) return;
                this.lastUltTime = now;
                this.isCharging = true;
                this.ignoreBodyCollision = true;
                this.chargeEnd = now + 1200 / gameSpeed;
                this.ultAngle = Math.atan2(target.y - this.y, target.x - this.x);
                this.ultHitSet = new Set();
                this.ultStacks = 0;
                this.pierceSteps = 0;
                if (floatTexts) {
                    floatTexts.push({
                        x: this.x, y: this.y - 40, text: '坠界贯刺·蓄力', color: '#8e44ad',
                        alpha: 1, vy: -0.5, life: 1.2, initialLife: 1.2,
                        currentDamage: 0, targetDamage: 0, isComplete: true
                    });
                }
            }

            updatePierce(allChars, floatTexts) {
                const prevX = this.x;
                const prevY = this.y;
                const step = getChargeSpeed(this, 9) * getSpeedScale(this) * gameSpeed * deltaTime * 60;
                this.x += Math.cos(this.ultAngle) * step;
                this.y += Math.sin(this.ultAngle) * step;
                const damage = 180 + 12 * this.ultStacks;

                for (const c of allChars) {
                    if (this.ultHitSet.has(c)) continue;
                    if (isHiddenTarget(c)) continue;
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (pointSegmentDistance(c.x, c.y, prevX, prevY, this.x, this.y) <= c.radius + this.radius) {
                        this.ultHitSet.add(c);
                        const res = c.takeDamage(damage, this, floatTexts);
                        showDamageText(c, res.damage, this);
                    }
                }

                // 撞到自己的假人：提前引爆，层数转化为范围伤害
                for (const decoy of this.decoys.slice()) {
                    if (decoy.exploded || decoy.hp <= 0) continue;
                    if (pointSegmentDistance(decoy.x, decoy.y, prevX, prevY, this.x, this.y) <= this.radius + 16) {
                        decoy.exploded = true;
                        const blast = decoy.layers * 25;
                        if (blast > 0) {
                            for (const c of allChars) {
                                if (c === this || c.hp <= 0 || c.team === this.team) continue;
                                if (isHiddenTarget(c)) continue;
                                if (distance(decoy.x, decoy.y, c.x, c.y) <= 90 + c.radius) {
                                    const res = c.takeDamage(blast, this, floatTexts);
                                    showDamageText(c, res.damage, this);
                                }
                            }
                        }
                        decoy.hp = 0;
                    }
                }

                this.pierceSteps++;
                const wallX = this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius;
                const wallY = this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius;
                clampToBounds(this);
                if (wallX || wallY || this.pierceSteps > 220) {
                    this.isPiercing = false;
                    this.ignoreBodyCollision = false;
                    const healed = Math.min(225, this.ultStacks * 15);
                    if (healed > 0) {
                        this.hp = Math.min(this.maxHp, this.hp + healed);
                        showDamageText(this, -healed, this);
                    }
                    this.clearSpeedStacks();
                    this.vx = Math.cos(this.ultAngle) * this.speed;
                    this.vy = Math.sin(this.ultAngle) * this.speed;
                    normalizeVelocity(this);
                }
            }

            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (c.id > this.id) continue;
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        clampToBounds(this);
                        clampToBounds(c);
                        break;
                    }
                }
            }

            move() {
                // 同班草：速度势能与各项减速都已经由 normalizeVelocity 写进 vx / vy 的模长，
                // 这里直接前推，避免用 currentSpeed 覆盖掉减速倍率。
                this.x += this.vx * gameSpeed * deltaTime * 60;
                this.y += this.vy * gameSpeed * deltaTime * 60;
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                normalizeVelocity(this);
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) damage *= 1.5;
                if (this.damageReduction > 0) damage *= 0.9;
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    // 阵亡时替身一起离场（它们已是独立角色，需显式清空）
                    this.decoys.forEach(d => { d.hp = 0; d.exploded = true; });
                    this.splits = [];
                    this.decoys = [];
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);
                if (this.isCharging) {
                    const pulse = 0.5 + 0.5 * Math.sin(battleNow() * 0.02);
                    ctx.strokeStyle = '#8e44ad';
                    ctx.globalAlpha = pulse;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 8, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.globalAlpha = 1;
                }
                // PO9 同款拖影：逐帧记录冲刺位置并淡出；蓄力阶段画蓄力圈提示
                if (this.dashState === 'windup') {
                    const pulse = 0.5 + 0.5 * Math.sin(battleNow() * 0.03);
                    ctx.strokeStyle = 'rgba(243,156,18,' + (0.35 + pulse * 0.35) + ')';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 7, 0, Math.PI * 2);
                    ctx.stroke();
                }
                if (this.dashFx > 0) {
                    const k = 1 - this.dashFx / 0.3;
                    ctx.strokeStyle = 'rgba(243,156,18,' + (0.6 * (1 - k)) + ')';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 10 + k * 26, 0, Math.PI * 2);
                    ctx.stroke();
                }
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);

                // 普攻突刺瞄准：蓄力阶段显示方向虚线、箭头与落点圈
                if (this.dashState === 'windup') {
                    const a = this.dashAngle;
                    const len = 220;
                    const ax = Math.cos(a) * len;
                    const ay = Math.sin(a) * len;
                    ctx.save();
                    ctx.strokeStyle = 'rgba(243, 156, 18, 0.85)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([9, 6]);
                    ctx.beginPath();
                    ctx.moveTo(Math.cos(a) * (this.radius + 6), Math.sin(a) * (this.radius + 6));
                    ctx.lineTo(ax, ay);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    ctx.moveTo(ax - Math.cos(a + 0.35) * 12, ay - Math.sin(a + 0.35) * 12);
                    ctx.lineTo(ax, ay);
                    ctx.lineTo(ax - Math.cos(a - 0.35) * 12, ay - Math.sin(a - 0.35) * 12);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(ax, ay, 6, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }

                // 大招贯刺瞄准：蓄力阶段显示更长的紫色贯穿方向
                if (this.isCharging && !this.isPiercing) {
                    const a = this.ultAngle;
                    const len = 430;
                    const ax = Math.cos(a) * len;
                    const ay = Math.sin(a) * len;
                    ctx.save();
                    ctx.strokeStyle = 'rgba(190, 120, 255, 0.9)';
                    ctx.lineWidth = 3;
                    ctx.setLineDash([12, 7]);
                    ctx.beginPath();
                    ctx.moveTo(Math.cos(a) * (this.radius + 6), Math.sin(a) * (this.radius + 6));
                    ctx.lineTo(ax, ay);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    ctx.moveTo(ax - Math.cos(a + 0.32) * 15, ay - Math.sin(a + 0.32) * 15);
                    ctx.lineTo(ax, ay);
                    ctx.lineTo(ax - Math.cos(a - 0.32) * 15, ay - Math.sin(a - 0.32) * 15);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(ax, ay, 8, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }

                // 移形换影预览：标出即将交换的替身与连线
                const preview = this.swapPreview;
                if (preview && preview.hp > 0) {
                    const dx = preview.x - this.x;
                    const dy = preview.y - this.y;
                    const ready = battleNow() - this.lastSwapTime >= this.swapCooldown / gameSpeed;
                    const pulse = 0.5 + 0.5 * Math.sin(battleNow() * 0.02);
                    ctx.save();
                    ctx.strokeStyle = ready
                        ? 'rgba(190, 120, 255, ' + (0.55 + pulse * 0.4) + ')'
                        : 'rgba(155, 89, 182, 0.35)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([5, 7]);
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(dx, dy);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    ctx.arc(dx, dy, preview.radius + 8 + (ready ? pulse * 3 : 0), 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.fillStyle = ready ? '#d8b4fe' : '#9b7bb8';
                    ctx.font = 'bold 10px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'bottom';
                    ctx.fillText(ready ? '即将换位' : '换位目标', dx, dy - preview.radius - 12);
                    ctx.restore();
                }

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                ctx.fillText(`${Math.round(this.hp)}/${Math.round(this.maxHp)}`, 0, -this.radius - 15);
                ctx.restore();
            }
        }

        
        class PO9 {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '九氧化一磷';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);
                
                // 三技能独立冷却
                this.lastRingTime = battleNow();
                this.ringCooldown = 4000;
                this.lastBigRingTime = battleNow();
                this.bigRingCooldown = 7000;
                this.lastChargeTime = battleNow();
                this.chargeCooldown = 6000;
                
                // 冲锋状态
                this.chargeState = null;         // null | 'windup' | 'dash'
                this.chargePhaseStart = 0;
                this.chargeWindupDuration = 600;
                this.chargeDuration = 450;
                this.chargeVx = 0;
                this.chargeVy = 0;
                this.chargeAngle = 0;
                this.chargeHit = new Set();
                this.chargeHitCount = 0;
                this.chargeTrail = [];
                this.chargeFx = 0;
                
                this.target = null;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                for (const t of this.chargeTrail) t.life -= gameSpeed * deltaTime;
                this.chargeTrail = this.chargeTrail.filter(t => t.life > 0);
                if (this.chargeFx > 0) this.chargeFx = Math.max(0, this.chargeFx - gameSpeed * deltaTime);
                
                if (this.chargeState === 'windup') {
                    if (battleNow() - this.chargePhaseStart < this.chargeWindupDuration / gameSpeed) {
                        return;
                    }
                    this.beginDash();
                }
                if (this.chargeState === 'dash') {
                    if (battleNow() - this.chargePhaseStart >= this.chargeDuration / gameSpeed) {
                        this.finishDash(allChars);
                    } else {
                        this.moveCharge(allChars, floatTexts);
                        return;
                    }
                }
                
                this.castSmallRings(projList);
                this.castBigRing(projList);
                this.tryCharge(allChars);
                this.checkCollision(allChars);
                this.move();
            }
            
            castSmallRings(projList) {
                const now = battleNow();
                if (now - this.lastRingTime < this.ringCooldown / gameSpeed) return;
                
                this.lastRingTime = now;
                
                for (let i = 0; i < 5; i++) {
                    projList.push({
                        type: 'po9Ring',
                        x: PADDING + 36 + rng() * (WIDTH - PADDING * 2 - 72),
                        y: PADDING + 36 + rng() * (HEIGHT - PADDING * 2 - 72),
                        radius: 36,
                        delay: 0.9,
                        age: 0,
                        fade: 0.35,
                        damage: 70,
                        exploded: false,
                        owner: this,
                        color: '#dfff00',
                        life: 1,
                        active: true
                    });
                }
            }
            
            castBigRing(projList) {
                const now = battleNow();
                if (now - this.lastBigRingTime < this.bigRingCooldown / gameSpeed) return;
                
                const target = findNearestEnemy(this, characters);
                if (!target) return;
                
                this.lastBigRingTime = now;
                
                projList.push({
                    type: 'po9BigRing',
                    x: target.x,
                    y: target.y,
                    radius: 110,
                    delay: 1.0,
                    fade: 0.35,
                    damage: 100,
                    stunDuration: 2,
                    hitCount: 0,
                    healed: false,
                    exploded: false,
                    owner: this,
                    age: 0,
                    life: 1,
                    active: true
                });
            }
            
            tryCharge(allChars) {
                const now = battleNow();
                if (this.chargeState) return;
                if (now - this.lastChargeTime < this.chargeCooldown / gameSpeed) return;
                
                const target = findNearestEnemy(this, allChars);
                if (!target) return;
                
                const dist = Math.hypot(target.x - this.x, target.y - this.y);
                if (dist <= 50) return;
                
                this.chargeState = 'windup';
                this.chargePhaseStart = now;
                this.chargeAngle = Math.atan2(target.y - this.y, target.x - this.x);
                this.chargeHit = new Set();
                this.chargeHitCount = 0;
                this.chargeTrail = [];
                this.ignoreBodyCollision = true;
            }
            
            beginDash() {
                this.chargeState = 'dash';
                this.chargePhaseStart = battleNow();
                const dashSpeed = getChargeSpeed(this, 6);
                this.chargeVx = Math.cos(this.chargeAngle) * dashSpeed;
                this.chargeVy = Math.sin(this.chargeAngle) * dashSpeed;
                this.chargeTrail = [];
            }
            
            moveCharge(allChars, floatTexts) {
                this.chargeTrail.push({ x: this.x, y: this.y, life: 0.3 });
                if (this.chargeTrail.length > 10) this.chargeTrail.shift();
                
                const chargeScale = getSpeedScale(this);
                this.x += this.chargeVx * chargeScale * gameSpeed * deltaTime * 60;
                this.y += this.chargeVy * chargeScale * gameSpeed * deltaTime * 60;
                clampToBounds(this);
                
                for (const c of allChars) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (Math.hypot(c.x - this.x, c.y - this.y) <= this.radius + c.radius + 4) {
                        if (!this.chargeHit.has(c)) {
                            this.chargeHit.add(c);
                            this.chargeHitCount++;
                            const result = c.takeDamage(70, this, floatTexts);
                            showDamageText(c, result.damage, this);
                        }
                    }
                    
                    if (c.splits) {
                        for (let j = 0; j < c.splits.length; j++) {
                            const split = c.splits[j];
                            if (Math.hypot(split.x - this.x, split.y - this.y) <= this.radius + c.radius * 0.7 + 4 &&
                                !this.chargeHit.has(split)) {
                                this.chargeHit.add(split);
                                this.chargeHitCount++;
                                split.hp -= 70;
                                showDamageText({ x: split.x, y: split.y }, 70, this);
                                if (split.hp <= 0) {
                                    c.splits.splice(j, 1);
                                    j--;
                                }
                            }
                        }
                    }
                }
            }
            
            finishDash(allChars) {
                this.ignoreBodyCollision = false;
                this.chargeFx = 0.3;
                this.chargeVx = 0;
                this.chargeVy = 0;
                this.vx = Math.cos(this.chargeAngle) * this.speed;
                this.vy = Math.sin(this.chargeAngle) * this.speed;
                normalizeVelocity(this);
                this.chargeTrail = [];
                
                if (this.chargeHitCount > 0) {
                    const next = findNearestEnemy(this, allChars);
                    if (next) {
                        this.chargeState = 'windup';
                        this.chargePhaseStart = battleNow();
                        this.chargeAngle = Math.atan2(next.y - this.y, next.x - this.x);
                        this.chargeHit = new Set();
                        this.chargeHitCount = 0;
                        this.ignoreBodyCollision = true;
                        return;
                    }
                }
                
                this.chargeState = null;
                this.chargeHitCount = 0;
                this.chargeHit.clear();
                this.lastChargeTime = battleNow();
            }
            
            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    this.x += (this.vx / mag) * this.speed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * this.speed * gameSpeed * deltaTime * 60;
                }
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                ctx.save();
                ctx.translate(this.x, this.y);
                
                for (const trail of this.chargeTrail) {
                    ctx.fillStyle = `rgba(223,255,0,${(trail.life / 0.3) * 0.35})`;
                    ctx.fillRect(
                        trail.x - this.x - this.radius * 0.5,
                        trail.y - this.y - this.radius * 0.5,
                        this.radius,
                        this.radius
                    );
                }
                
                if (this.chargeState === 'windup') {
                    const progress = Math.min(1, (battleNow() - this.chargePhaseStart) / (this.chargeWindupDuration / gameSpeed));
                    ctx.strokeStyle = 'rgba(241,196,15,0.9)';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 10, 0, Math.PI * 2);
                    ctx.stroke();
                    
                    ctx.strokeStyle = 'rgba(241,196,15,0.55)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([4, 4]);
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(Math.cos(this.chargeAngle) * (this.radius + 70), Math.sin(this.chargeAngle) * (this.radius + 70));
                    ctx.stroke();
                    ctx.setLineDash([]);
                    
                    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
                    ctx.stroke();
                }
                
                if (this.chargeState === 'dash') {
                    ctx.strokeStyle = 'rgba(223,255,0,0.9)';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 10, 0, Math.PI * 2);
                    ctx.stroke();
                    
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(Math.cos(this.chargeAngle) * (this.radius + 26), Math.sin(this.chargeAngle) * (this.radius + 26));
                    ctx.stroke();
                }
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                if (this.chargeFx > 0) {
                    const progress = 1 - this.chargeFx / 0.3;
                    ctx.strokeStyle = `rgba(255,255,255,${1 - progress})`;
                    ctx.lineWidth = 4;
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 30 * progress, 0, Math.PI * 2);
                    ctx.stroke();
                }
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                ctx.restore();
            }
        }
        
        // Liberty 借用池：攻击覆盖 12 名常规角色，技能只取有独立技能实现的角色
        const LIBERTY_ATTACK_POOL = ['GUITOU', 'BAIDAN', 'BAIDANGOD', 'HEIDAN', 'SHINIAN', 'MAONAI', 'MABA', 'HEZIHAN', 'DIKE', 'WENSHI', 'SHIBING', 'TANGSHUI', 'DENGJIE', 'ROACHKING', 'MAONAI_FIST'];
        const LIBERTY_SKILL_POOL = ['SHINIAN', 'WENSHI', 'SHIBING', 'PO9', 'TANGSHUI', 'GUITOU', 'BAIDANGOD'];
        
        class Liberty {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = 'Liberty';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);
                
                this.target = null;
                this.memoryFragments = [];
                
                // 隐身：每 6 秒自动半透明 2.5 秒
                this.cloakInterval = 6000;
                this.cloakDuration = 2500;
                this.lastCloakTime = battleNow();
                this.cloakEndTime = 0;
                this.cloakRemain = 0;
                this.isCloaked = false;
                this.cloakFx = 0;
                
                // 随机借用：每 2 秒借一次攻击，每 5 秒借一次技能
                this.attackCastInterval = 2000;
                this.lastAttackCastTime = battleNow();
                this.skillCastInterval = 5000;
                this.lastSkillCastTime = battleNow();
                this.borrowedAttackKey = '';
                this.borrowedSkillKey = '';
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                this.updateCloak();
                this.updateBorrowedAttack(projList, floatTexts);
                this.updateBorrowedSkill(projList, floatTexts);
                this.resolveFragments(allChars, floatTexts);
                this.checkCollision(allChars);
                this.move();
                
                if (this.cloakFx > 0) this.cloakFx = Math.max(0, this.cloakFx - gameSpeed * deltaTime);
            }
            
            updateCloak() {
                const now = battleNow();
                if (this.isCloaked) {
                    if (now >= this.cloakEndTime) {
                        this.isCloaked = false;
                        this.untargetable = false;
                        this.ignoreBodyCollision = false;
                        this.cloakFx = 0;
                        this.cloakRemain = 0;
                    } else {
                        // 用游戏时间计算剩余隐身，暂停时会冻结、不同倍速下读数一致
                        this.cloakRemain = Math.max(0, (this.cloakEndTime - now) / gameSpeed / 1000);
                    }
                    return;
                }
                
                if (now - this.lastCloakTime < this.cloakInterval / gameSpeed) return;
                
                this.lastCloakTime = now;
                this.isCloaked = true;
                this.untargetable = true;
                this.ignoreBodyCollision = true;
                this.cloakEndTime = now + this.cloakDuration / gameSpeed;
                this.cloakFx = 0.5;
            }
            
            updateBorrowedAttack(projList, floatTexts) {
                const now = battleNow();
                if (now - this.lastAttackCastTime < this.attackCastInterval / gameSpeed) return;
                
                this.lastAttackCastTime = now;
                const key = LIBERTY_ATTACK_POOL[Math.floor(rng() * LIBERTY_ATTACK_POOL.length)];
                this.borrowedAttackKey = key;
                this.castBorrowedAttack(key, projList, floatTexts);
            }
            
            updateBorrowedSkill(projList, floatTexts) {
                const now = battleNow();
                if (now - this.lastSkillCastTime < this.skillCastInterval / gameSpeed) return;
                
                this.lastSkillCastTime = now;
                const key = LIBERTY_SKILL_POOL[Math.floor(rng() * LIBERTY_SKILL_POOL.length)];
                this.borrowedSkillKey = key;
                this.castBorrowedSkill(key, projList, floatTexts);
            }
            
            // 按被借角色的构造参数铸造一个临时代理，坐标/队伍/伤害归属都与 Liberty 保持一致
            makeBorrowProxy(key) {
                const proxy = new CHAR_CLASSES[key](this.x, this.y, this.color, this.team, this.id);
                proxy.name = this.name;
                proxy.color = this.color;
                proxy.team = this.team;
                proxy.id = this.id;
                proxy.x = this.x;
                proxy.y = this.y;
                proxy.vx = this.vx;
                proxy.vy = this.vy;
                proxy.attackMultiplier = this.attackMultiplier;
                proxy.punishTimer = this.punishTimer;
                proxy.ignoreBodyCollision = true;
                proxy.target = findNearestEnemy(this, characters);
                return proxy;
            }
            
            // 代理新生成的弹幕改记为 Liberty 发射，伤害统计仍归 Liberty
            collectBorrowedProjectiles(proxy, projList, beforeCount) {
                for (let i = beforeCount; i < projList.length; i++) {
                    if (projList[i] && projList[i].owner === proxy) {
                        projList[i].owner = this;
                    }
                    // 临时代理不会 update / draw，借来的粉笔弹不该把粉尘挂在代理上
                    if (projList[i] && projList[i].dustOwner === proxy) {
                        projList[i].dustOwner = null;
                    }
                }
            }
            
            castBorrowedAttack(key, projList, floatTexts) {
                const chars = characters.filter(c => c !== this);
                const proxy = this.makeBorrowProxy(key);
                const beforeCount = projList.length;
                
                // 代理刚构造时冷却都还在计时，借用前统一清掉，保证这一次必定出手
                proxy.lastAttackTime = 0;
                proxy.lastChargeTime = 0;
                
                switch (key) {
                    case 'GUITOU':
                        // 随机充能层激光：伤害 = 50 × 层数，层数取 1..maxCharge
                        proxy.chargeLevel = 1 + Math.floor(rng() * proxy.maxCharge);
                        proxy.fireLaser(floatTexts);
                        break;
                    case 'BAIDAN':
                        proxy.attack(projList);
                        break;
                    case 'BAIDANGOD':
                        proxy.attack(projList);
                        break;
                    case 'HEIDAN':
                        // 黑蛋的攻击是冲锋撞击：按其冲锋伤害直接结算到最近的敌人
                        if (proxy.target) {
                            const result = proxy.target.takeDamage(90, this, floatTexts);
                            showDamageText(proxy.target, result.damage, this);
                        }
                        break;
                    case 'SHINIAN':
                        proxy.attack(projList, floatTexts);
                        break;
                    case 'MAONAI':
                        proxy.attack(chars, projList, floatTexts);
                        break;
                    case 'MABA':
                        proxy.attack(projList);
                        break;
                    case 'HEZIHAN':
                        proxy.attack(projList);
                        break;
                    case 'DIKE':
                        // 黑调先敲代码：直接把敲字进度推到末尾，让它立刻发射
                        proxy.attack(chars, projList, floatTexts);
                        if (proxy.isTyping) {
                            proxy.typingIndex = proxy.currentTypingCode.length - 1;
                            proxy.lastTypeTime = 0;
                            proxy.attack(chars, projList, floatTexts);
                        }
                        break;
                    case 'WENSHI':
                        proxy.attack(chars, projList, floatTexts);
                        break;
                    case 'SHIBING':
                        proxy.attack(projList);
                        break;
                    case 'TANGSHUI':
                        // 随机糖度（30–100）决定挥砍伤害与范围
                        proxy.sugar = 30 + Math.floor(rng() * (proxy.maxSugar - 30 + 1));
                        proxy.attack(chars, projList, floatTexts);
                        break;
                    case 'DENGJIE':
                        proxy.startTyping(battleNow());
                        proxy.fire(projList, battleNow());
                        break;
                    case 'ROACHKING':
                        proxy.attack(chars, projList);
                        break;
                    case 'MAONAI_FIST':
                        proxy.attack(chars, projList);
                        break;
                }
                
                this.collectBorrowedProjectiles(proxy, projList, beforeCount);
            }
            
            castBorrowedSkill(key, projList, floatTexts) {
                const chars = characters.filter(c => c !== this);
                const proxy = this.makeBorrowProxy(key);
                const beforeCount = projList.length;
                
                switch (key) {
                    case 'GUITOU':
                        // 随机充能层激光：与攻击借用同样的合法范围
                        proxy.chargeLevel = 1 + Math.floor(rng() * proxy.maxCharge);
                        proxy.fireLaser(floatTexts);
                        break;
                    case 'SHINIAN':
                        // 记忆碎片生成在 Liberty 身边，继续由 Liberty 自行结算
                        proxy.lastFragmentTime = 0;
                        proxy.updateFragments(chars, floatTexts);
                        for (const frag of proxy.memoryFragments) {
                            this.memoryFragments.push(frag);
                        }
                        break;
                    case 'WENSHI':
                        proxy.lastWhistleTime = 0;
                        proxy.passiveAbility(chars, floatTexts);
                        break;
                    case 'SHIBING':
                        // 借用陈治宏的发情连射：补齐发情状态与剩余弹数（三向弹也可追加）
                        proxy.isAssaulting = true;
                        proxy.assaultExtraCount = 2;
                        proxy.lastAssaultBulletType = Math.floor(rng() * 3);
                        proxy.lastAssaultExtraTime = 0;
                        proxy.fireAssaultExtra(projList);
                        break;
                    case 'BAIDANGOD':
                        // 借用粉笔之神的散射：立刻打出 3 发扇形散射（不带粉笔灰团），并吃到汉堡的即时回血
                        proxy.fireChalkVolley(projList);
                        if (this.hp > 0) {
                            const borrowedHeal = Math.min(15, this.maxHp - this.hp);
                            if (borrowedHeal > 0) {
                                this.hp += borrowedHeal;
                                showDamageText(this, -borrowedHeal, this);
                            }
                        }
                        break;
                    case 'PO9': {
                        // 原地大圆环：范围内敌人眩晕 2 秒，命中至少 1 人回复 50
                        const targets = characters.filter(c => c !== this && c.hp > 0 && c.team !== this.team);
                        let hitAny = false;
                        for (const t of targets) {
                            if (distance(t.x, t.y, this.x, this.y) <= 170 + t.radius * 0.5) {
                                t.stunTimer = Math.max(t.stunTimer || 0, 2);
                                t._ctrlSource = this;
                                hitAny = true;
                                floatTexts.push({
                                    x: t.x,
                                    y: t.y - 32,
                                    text: '眩晕 2s',
                                    color: '#f1c40f',
                                    alpha: 1,
                                    vy: -0.5,
                                    life: 1,
                                    initialLife: 1
                                });
                            }
                        }
                        if (hitAny && this.hp > 0) {
                            this.hp = Math.min(this.maxHp, this.hp + 50);
                            showDamageText(this, -50, this);
                        }
                        break;
                    }
                    case 'TANGSHUI':
                        // 随机糖度（30–100）决定冲刺劈砍伤害
                        proxy.sugar = 30 + Math.floor(rng() * (proxy.maxSugar - 30 + 1));
                        proxy.lastDashTime = 0;
                        proxy.tryDash(chars);
                        proxy.finishDash(chars, floatTexts);
                        break;
                }
                
                this.collectBorrowedProjectiles(proxy, projList, beforeCount);
            }
            
            // 借来的记忆碎片：敌人碰到即受 40 伤害，碎片随即消失
            resolveFragments(allChars, floatTexts) {
                for (let i = this.memoryFragments.length - 1; i >= 0; i--) {
                    const frag = this.memoryFragments[i];
                    for (const c of allChars) {
                        if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (c === this || c.hp <= 0 || c.team === this.team) continue;
                        if (distance(c.x, c.y, frag.x, frag.y) < c.radius + frag.radius) {
                            const result = c.takeDamage(40, this, floatTexts);
                            showDamageText(c, result.damage, this);
                            this.memoryFragments.splice(i, 1);
                            break;
                        }
                    }
                }
            }
            
            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    this.x += (this.vx / mag) * this.speed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * this.speed * gameSpeed * deltaTime * 60;
                }
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                // 隐身期间不结算任何伤害（治疗等负伤害仍可生效）
                if (this.isCloaked && damage > 0) {
                    return { killed: false, damage: 0 };
                }
                
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                ctx.save();
                ctx.translate(this.x, this.y);
                
                if (this.isCloaked) ctx.globalAlpha = 0.35;
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                ctx.globalAlpha = 1;
                
                if (this.isCloaked) {
                    ctx.strokeStyle = 'rgba(155, 89, 182, 0.85)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([4, 4]);
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius + 9, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    
                    if (this.cloakFx > 0) {
                        const progress = 1 - this.cloakFx / 0.5;
                        ctx.strokeStyle = `rgba(155, 89, 182, ${1 - progress})`;
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(0, 0, this.radius + 10 + 90 * progress, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                }
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                if (this.isCloaked) {
                    const remain = this.cloakRemain || 0;
                    ctx.fillStyle = 'rgba(155, 89, 182, 1)';
                    ctx.font = 'bold 10px Arial';
                    ctx.textBaseline = 'top';
                    ctx.fillText(`隐身 ${remain.toFixed(1)}s`, 0, this.radius + 5);
                }
                
                ctx.restore();
            }
        }
        
        // 20 / 刘川川单独特色出场时不触发双生羁绊，避免白嫖同伴阵亡增伤/红温
        const SOLO_TWIN_KEYS = new Set(['ERSHI', 'LIUCHUANCHUAN']);
        function applySoloTwinRules(unit, key) {
            if (unit && SOLO_TWIN_KEYS.has(key)) unit.isStraightUnit = true;
            // 流亡·孢子涵独立出场（含传承召唤/继承形态）：强化正面输出，
            // 双生·子涵分支不调用本函数，因此双生版本仍保持原有弱弹幕定位
            if (unit && key === 'LIUWANG_BAOZIHAN') {
                unit.soloOffense = true;
                unit.attackInterval = 1700;   // 再次降低射速：1.3 秒 → 1.7 秒，配合双发散弹
                unit.bulletDamage = 36;
                unit.sporeDps = 20;
            }
        }

        // 传承·Liberty：开局一无所有，靠召唤物的死亡累积他人能力
        // 不召唤双生组合角色（双生·猫日 / 双生·十年 / 双生·子涵）：它们是双人羁绊单位，
        // 单实例降级后只剩半个角色，继承形态也容易产生重复角色视觉，直接从池中排除。
        const LEGACY_TWIN_KEYS = new Set(['SHUANGSHENG', 'SHUANGSHINIAN', 'SHUANGSHIZIHAN']);
        const LEGACY_SUMMON_POOL = ROLE_LIST
            .filter(role => role.key !== 'LIBERTY_LEGACY' && !['TEST', 'BANCAO'].includes(role.key) && !LEGACY_TWIN_KEYS.has(role.key))
            .map(role => role.key);

        class LibertyLegacy {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '传承·Liberty';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;
                this.target = null;

                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);

                // 召唤间隔递增：首次 7 秒，之后每成功召唤 1 个角色 +1 秒
                this.baseSummonInterval = 7000;
                this.summonIntervalStep = 1000;
                this.summonInterval = this.baseSummonInterval;
                this.lastSummonTime = battleNow();
                this.summonHp = 50;
                this.availableSummonKeys = LEGACY_SUMMON_POOL.slice();
                this.summonedKeys = new Set();

                this.inheritedKeys = new Set();
                this.proxies = new Map();
                this._seenSummonRefs = new Set();
                this._failedProxyKeys = new Set();
            }

            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                this.updateSummon();
                this.updateProxies(projList, floatTexts);
                this.checkCollision(allChars);
                this.move();
            }

            // 本体没有任何主动攻击；能力全部来自已继承的持久代理
            attack() {}

            updateSummon() {
                const now = battleNow();
                // 间隔随已召唤角色数递增：7 秒 + 1 秒 × 已召唤数
                const interval = this.baseSummonInterval + this.summonedKeys.size * this.summonIntervalStep;
                if (now - this.lastSummonTime < interval / gameSpeed) return;
                this.lastSummonTime = now;
                if (!this.availableSummonKeys.length) return;

                const index = Math.floor(rng() * this.availableSummonKeys.length);
                const key = this.availableSummonKeys.splice(index, 1)[0];
                this.summonedKeys.add(key);
                this.summonInterval = interval + this.summonIntervalStep;
                this.spawnSummon(key);
            }

            spawnSummon(key) {
                if (!CHAR_CLASSES[key]) return;
                const unit = new CHAR_CLASSES[key](this.x, this.y, this.color, this.team, characters.length);
                unit.hp = this.summonHp;
                unit.maxHp = this.summonHp;
                unit._baseMaxHp = this.summonHp;
                unit._testNoHandicap = true;
                unit.isLegacySummon = true;
                unit.summonedBy = this;
                unit.summonKey = key;
                unit.legacyInheritanceDone = false;
                applySoloTwinRules(unit, key);
                unit.lastAttackTime = 0;
                unit.lastChargeTime = 0;
                characters.push(unit);
            }

            inherit(key, summon) {
                if (!key || this.inheritedKeys.has(key)) return;
                this.inheritedKeys.add(key);
                if (summon) this._seenSummonRefs.add(summon);
                if (!CHAR_CLASSES[key] || this.proxies.has(key)) return;

                const proxy = new CHAR_CLASSES[key](this.x, this.y, this.color, this.team, this.id);
                proxy.name = this.name;
                proxy.originalName = this.name;
                proxy.ignoreBodyCollision = true;
                applySoloTwinRules(proxy, key);
                this.proxies.set(key, proxy);
            }

            // 位移型近战必须让代理在位移期间保留自己的坐标，否则每帧被锁回本体永远撞不到目标。
            // 覆盖所有已知位移状态：冲锋/冲刺/砸击/蓄力、小突进、自由马八直线技能、尼格隐身阶段。
            _proxyInMotion(proxy) {
                return !!(
                    proxy.isCharging || proxy.isDashing || proxy.isRushing ||
                    proxy.smallDashActive ||
                    (proxy.skillState && proxy.skillState !== 'idle') ||
                    (proxy.slamState && proxy.slamState !== 'idle') ||
                    (proxy.chargeState && proxy.chargeState !== null)
                );
            }

            updateProxies(projList, floatTexts) {
                if (!this.proxies.size) return;
                // 直接传真实 characters：近战代理的击退/召唤（如尼格军团）必须落到实际战场数组，
                // 之前传临时 enemies 副本会让召唤物凭空消失、位移碰撞也结算不到真实敌人。
                const arena = characters;

                for (const [key, proxy] of this.proxies) {
                    const inMotion = this._proxyInMotion(proxy);
                    if (!inMotion) {
                        proxy.x = this.x;
                        proxy.y = this.y;
                        proxy.vx = this.vx;
                        proxy.vy = this.vy;
                        proxy.ignoreBodyCollision = true;
                    } else {
                        // 位移技能进行中允许碰撞判定，否则 checkSquareCollision 会因
                        // ignoreBodyCollision 直接跳过，黑蛋冲撞永远结算不到伤害
                        proxy.ignoreBodyCollision = false;
                    }
                    proxy.hp = this.hp;
                    proxy.maxHp = this.maxHp;
                    proxy.team = this.team;
                    proxy.id = this.id;
                    proxy.color = this.color;
                    proxy.attackMultiplier = this.attackMultiplier;
                    proxy.punishTimer = this.punishTimer;
                    proxy.target = findNearestEnemy(proxy, arena);

                    const before = projList.length;
                    const wasInMotion = inMotion;
                    try {
                        proxy.update(arena, projList, floatTexts);
                    } catch (err) {
                        if (!this._failedProxyKeys.has(key)) {
                            this._failedProxyKeys.add(key);
                            console.warn('[传承·Liberty] 继承形态更新失败:', key, err);
                        }
                    }
                    // 位移已经结束：收回代理坐标，避免下一帧从远处启动攻击
                    const stillInMotion = this._proxyInMotion(proxy);
                    if (wasInMotion && !stillInMotion) {
                        proxy.x = this.x;
                        proxy.y = this.y;
                        proxy.vx = this.vx;
                        proxy.vy = this.vy;
                        proxy.ignoreBodyCollision = true;
                    }
                    // 位移碰撞的伤害归属是代理本身，统一改记为宿主
                    if (proxy.originalName !== this.name) {
                        proxy.originalName = this.name;
                        proxy.name = this.name;
                    }
                    for (let i = before; i < projList.length; i++) {
                        const proj = projList[i];
                        if (!proj) continue;
                        if (proj.owner === proxy) proj.owner = this;
                        if (proj.dustOwner === proxy) proj.dustOwner = this;
                    }
                }
            }

            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (c.id > this.id) continue;

                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        clampToBounds(this);
                        clampToBounds(c);
                        break;
                    }
                }
            }

            move() {
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    this.x += (this.vx / mag) * this.speed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * this.speed * gameSpeed * deltaTime * 60;
                }
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                normalizeVelocity(this);
            }

            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) damage = damage * 1.5;
                if (this.damageReduction > 0) damage = damage * 0.9;
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }

            // 传承角色 UI：已继承清单放在角色下方，两列短标签 + 加大行距，避免与名字/血量行重叠
            drawStatusOverlay(ctx) {
                if (this.hp <= 0) return;
                const inheritedNames = Array.from(this.inheritedKeys).map(k => ROLE_NAME_MAP[k] || k);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';

                ctx.font = 'bold 9px Arial';
                ctx.fillStyle = '#8e44ad';
                ctx.fillText(`已继承 ${inheritedNames.length}`, 0, this.radius + 8);

                const maxShown = 8;
                const shown = inheritedNames.slice(0, maxShown);
                const extra = inheritedNames.length - shown.length;
                const rows = [];
                for (let i = 0; i < shown.length; i += 2) rows.push(shown.slice(i, i + 2).join('·'));
                if (extra > 0) rows.push(`+${extra}`);
                ctx.font = 'bold 8px Arial';
                ctx.fillStyle = '#7f8c8d';
                for (let r = 0; r < rows.length; r++) {
                    ctx.fillText(rows[r], 0, this.radius + 21 + r * 10);
                }
            }

            draw(ctx) {
                if (this.hp <= 0) return;
                ctx.save();
                ctx.translate(this.x, this.y);
                this.drawStatusOverlay(ctx);
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);

                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                ctx.restore();

                // 继承代理只承担逻辑（攻击/技能/位移），不再调用 proxy.draw()。
                // 之前按索引把代理右移绘制，会画出额外方块和名字，看起来像召唤了双生角色，
                // 且技能弧线/文字会偏离本体。已继承能力统一由 drawStatusOverlay() 列出。
            }
        }

        class TangShui {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '糖水';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 1300;
                
                // 糖度：随时间与命中上升，越高伤害越高、移速越慢
                this.sugar = 30;
                this.maxSugar = 100;
                this.slashFx = 0;
                this.slashAngle = 0;
                this.slashRange = 0;
                this.target = null;
                
                // 冲刺劈砍
                this.lastDashTime = battleNow();
                this.isDashing = false;
                this.dashStartTime = 0;
                this.dashDuration = 600;
                this.dashVx = 0;
                this.dashVy = 0;
                this.dashAngle = 0;
                this.dashTrail = [];
                
                // 铠甲合体
                this.armorTimer = 0;
                this.lastArmorTime = battleNow();
                this.armorCooldown = 10000;
                this.armorDuration = 4;
                // 铠甲固定回血：4 秒内每秒 20，共 80
                this.armorHealAccum = 0;
                this.armorHealPerTick = 20;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                this.sugar = Math.min(this.maxSugar, this.sugar + 6 * gameSpeed * deltaTime);
                this.updateArmor(floatTexts);
                if (this.armorTimer > 0) {
                    this.armorTimer = Math.max(0, this.armorTimer - gameSpeed * deltaTime);

                    this.armorHealAccum += gameSpeed * deltaTime;
                    while (this.armorHealAccum >= 1) {
                        this.armorHealAccum -= 1;
                        const before = this.hp;
                        this.hp = Math.min(this.maxHp, this.hp + this.armorHealPerTick);
                        const healed = this.hp - before;
                        if (healed > 0) showDamageText(this, -healed, this);
                    }
                }
                
                for (const trail of this.dashTrail) trail.life -= gameSpeed * deltaTime;
                this.dashTrail = this.dashTrail.filter(t => t.life > 0);
                
                if (this.isDashing) {
                    if (battleNow() - this.dashStartTime >= this.dashDuration / gameSpeed) {
                        this.finishDash(allChars, floatTexts);
                        this.checkCollision(allChars);
                        this.move();
                    } else {
                        this.moveDash();
                    }
                } else {
                    this.tryDash(allChars);
                    if (this.isDashing) {
                        this.moveDash();
                    } else {
                        this.attack(allChars, projList, floatTexts);
                        this.checkCollision(allChars);
                        this.move();
                    }
                }
                
                if (this.slashFx > 0) this.slashFx = Math.max(0, this.slashFx - gameSpeed * deltaTime);
            }
            
            tryDash(chars) {
                const now = battleNow();
                if (now - this.lastDashTime < 3500 / gameSpeed) return;
                
                let closestEnemy = null;
                let minDist = Infinity;
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    const dist = distance(this.x, this.y, c.x, c.y);
                    if (dist < minDist) {
                        minDist = dist;
                        closestEnemy = c;
                    }
                }
                
                // 只在敌人处于中距离时冲刺；贴身时保留冷却
                if (!closestEnemy || minDist <= 60 || minDist > 300) return;
                
                this.lastDashTime = now;
                this.isDashing = true;
                this.dashStartTime = now;
                this.dashAngle = Math.atan2(closestEnemy.y - this.y, closestEnemy.x - this.x);
                const dashSpeed = getChargeSpeed(this, 3.2);
                this.dashVx = Math.cos(this.dashAngle) * dashSpeed;
                this.dashVy = Math.sin(this.dashAngle) * dashSpeed;
            }
            
            moveDash() {
                this.dashTrail.push({ x: this.x, y: this.y, life: 0.28 });
                if (this.dashTrail.length > 8) this.dashTrail.shift();
                
                const dashScale = getSpeedScale(this);
                this.x += this.dashVx * dashScale * gameSpeed * deltaTime * 60;
                this.y += this.dashVy * dashScale * gameSpeed * deltaTime * 60;
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.dashVx = 0;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.dashVy = 0;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
            }
            
            finishDash(chars, floatTexts) {
                this.isDashing = false;
                this.dashStartTime = 0;
                this.dashVx = 0;
                this.dashVy = 0;
                this.vx = Math.cos(this.dashAngle) * this.speed;
                this.vy = Math.sin(this.dashAngle) * this.speed;
                normalizeVelocity(this);
                
                const slashRange = this.getAttackRange() + 20;
                const damage = (45 + this.sugar * 0.22) * 1.5;
                
                for (const c of chars) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    const dist = distance(this.x, this.y, c.x, c.y);
                    if (dist > slashRange + c.radius) continue;
                    
                    const angleToTarget = Math.atan2(c.y - this.y, c.x - this.x);
                    const angleDiff = Math.abs(Math.atan2(
                        Math.sin(angleToTarget - this.dashAngle),
                        Math.cos(angleToTarget - this.dashAngle)
                    ));
                    if (angleDiff > 0.85) continue;
                    
                    const result = c.takeDamage(damage, this, floatTexts);
                    showDamageText(c, result.damage, this);
                    this.applySugarStacks(c, floatTexts);
                }
                
                // 分身同样吃冲刺劈砍伤害
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team || !c.splits || c.splits.length === 0) continue;
                    for (let j = c.splits.length - 1; j >= 0; j--) {
                        const split = c.splits[j];
                        const dist = distance(this.x, this.y, split.x, split.y);
                        if (dist > slashRange + c.radius * 0.7) continue;
                        
                        const angleToTarget = Math.atan2(split.y - this.y, split.x - this.x);
                        const angleDiff = Math.abs(Math.atan2(
                            Math.sin(angleToTarget - this.dashAngle),
                            Math.cos(angleToTarget - this.dashAngle)
                        ));
                        if (angleDiff > 0.85) continue;
                        
                        split.hp -= damage;
                        showDamageText({ x: split.x, y: split.y }, damage, this);
                        if (split.hp <= 0) c.splits.splice(j, 1);
                    }
                }
                
                this.slashAngle = this.dashAngle;
                this.slashRange = slashRange;
                this.slashFx = 0.3;
            }
            
            updateArmor(floatTexts) {
                if (this.armorTimer > 0) return;
                
                const now = battleNow();
                if (now - this.lastArmorTime < this.armorCooldown / gameSpeed) return;
                
                this.armorTimer = this.armorDuration;
                this.armorHealAccum = 0;
                this.lastArmorTime = now;
            }
            
            getAttackRange() {
                return 45 + this.sugar * 0.3;
            }
            
            attack(chars, projList, floatTexts) {
                const now = battleNow();
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                
                const attackRange = this.getAttackRange();
                let closestEnemy = null;
                let minDist = Infinity;
                
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    const dist = distance(this.x, this.y, c.x, c.y);
                    if (dist <= attackRange && dist < minDist) {
                        minDist = dist;
                        closestEnemy = c;
                    }
                }
                
                if (!closestEnemy) return;
                
                this.lastAttackTime = now;
                
                const swingAngle = Math.atan2(closestEnemy.y - this.y, closestEnemy.x - this.x);
                const damage = 45 + this.sugar * 0.22;
                
                // 挥砍：朝目标方向劈出扇形，命中范围内所有敌人
                for (const c of chars) {
                    if (isHiddenTarget(c)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    
                    const dist = distance(this.x, this.y, c.x, c.y);
                    if (dist > attackRange + c.radius) continue;
                    
                    const angleToTarget = Math.atan2(c.y - this.y, c.x - this.x);
                    const angleDiff = Math.abs(Math.atan2(
                        Math.sin(angleToTarget - swingAngle),
                        Math.cos(angleToTarget - swingAngle)
                    ));
                    if (angleDiff > 0.6) continue;
                    
                    const result = c.takeDamage(damage, this, floatTexts);
                    showDamageText(c, result.damage, this);
                    this.applySugarStacks(c, floatTexts);
                }
                
                // 分身同样吃挥砍伤害，且不阻挡扇形内的其他目标
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team || !c.splits || c.splits.length === 0) continue;
                    for (let j = c.splits.length - 1; j >= 0; j--) {
                        const split = c.splits[j];
                        const dist = distance(this.x, this.y, split.x, split.y);
                        if (dist > attackRange + c.radius * 0.7) continue;
                        
                        const angleToTarget = Math.atan2(split.y - this.y, split.x - this.x);
                        const angleDiff = Math.abs(Math.atan2(
                            Math.sin(angleToTarget - swingAngle),
                            Math.cos(angleToTarget - swingAngle)
                        ));
                        if (angleDiff > 0.6) continue;
                        
                        split.hp -= damage;
                        showDamageText({ x: split.x, y: split.y }, damage, this);
                        if (split.hp <= 0) c.splits.splice(j, 1);
                    }
                }
                
                this.slashAngle = swingAngle;
                this.slashRange = attackRange;
                this.slashFx = 0.25;
            }
            
            gainSugar(amount) {
                this.sugar = Math.max(0, Math.min(this.maxSugar, this.sugar + amount));
            }
            
            applySugarStacks(target, floatTexts) {
                if (target.hp <= 0) return;
                
                const stacksToAdd = this.sugar >= 90 ? 2 : 1;
                target.sugarStacks = Math.min(4, (target.sugarStacks || 0) + stacksToAdd);
                target.sugarSource = this;
                target.lastSugarStackTime = battleNow();
                if (!target.lastSugarTick) target.lastSugarTick = battleNow();
                
                this.gainSugar(12);
                
                floatTexts.push({
                    x: target.x,
                    y: target.y - target.radius - 12,
                    text: `糖渍 ${target.sugarStacks}/4`,
                    color: '#e67e22',
                    alpha: 1,
                    vy: -0.5,
                    life: 0.8,
                    initialLife: 0.8
                });
                
                if (target.sugarStacks >= 4) {
                    target.sugarStacks = 0;
                    target.lastSugarTick = 0;
                    target.stunTimer = Math.max(target.stunTimer || 0, 1.2);
                    target._ctrlSource = this;
                    
                    const result = target.takeDamage(40, this, floatTexts);
                    showDamageText(target, result.damage, this);
                    
                    this.gainSugar(-40);
                    
                    floatTexts.push({
                        x: target.x,
                        y: target.y - 45,
                        text: '结晶！',
                        color: '#f39c12',
                        alpha: 1,
                        vy: -0.5,
                        life: 1.1,
                        initialLife: 1.1
                    });
                }
            }
            
            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                const sugarSpeed = 1.1 - this.sugar * 0.0025;
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    this.x += (this.vx / mag) * this.speed * sugarSpeed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * this.speed * sugarSpeed * gameSpeed * deltaTime * 60;
                }
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.armorTimer > 0) {
                    damage = damage * 0.55;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                if (this.hp <= 0) return;
                
                ctx.save();
                ctx.translate(this.x, this.y);
                
                if (this.slashFx > 0) {
                    const progress = 1 - this.slashFx / 0.25;
                    const current = this.slashAngle - 0.6 + progress * 1.2;
                    const slashRange = this.slashRange || 45;
                    
                    ctx.strokeStyle = `rgba(230,126,34,${1 - progress})`;
                    ctx.lineWidth = 5;
                    ctx.beginPath();
                    ctx.arc(0, 0, slashRange * 0.9, this.slashAngle - 0.6, this.slashAngle + 0.6);
                    ctx.stroke();
                    
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(Math.cos(current) * slashRange, Math.sin(current) * slashRange);
                    ctx.stroke();
                }
                
                for (const trail of this.dashTrail) {
                    ctx.fillStyle = `rgba(230,126,34,${(trail.life / 0.28) * 0.35})`;
                    ctx.fillRect(
                        trail.x - this.x - this.radius * 0.5,
                        trail.y - this.y - this.radius * 0.5,
                        this.radius,
                        this.radius
                    );
                }
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                if (this.armorTimer > 0) {
                    ctx.fillStyle = 'rgba(241,196,15,0.35)';
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius * 0.95, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.strokeStyle = 'rgba(241,196,15,0.9)';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                }
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                ctx.restore();
            }
        }
        
        class DengJie {
            constructor(x, y, color, team, id) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.team = team;
                this.id = id;
                this.name = '邓杰';
                this.radius = 20;
                this.hp = 1000;
                this.maxHp = 1000;
                this.speed = BASE_SPEED;
                
                this.moveAngle = rng() * Math.PI * 2;
                this.vx = Math.cos(this.moveAngle) * this.speed;
                this.vy = Math.sin(this.moveAngle) * this.speed;
                normalizeVelocity(this);
                
                this.lastAttackTime = battleNow();
                this.attackInterval = 800;
                this.lastCollisionTime = battleNow();
                this.collisionCooldown = 1000;
                
                this.isTyping = false;
                this.currentExpression = '';
                this.typingIndex = 0;
                this.lastTypeTime = 0;
                this.typeSpeed = 90;
                this.pendingValue = 0;
                
                this.expression = '';
                this.expressionRemain = 0;
                
                this.target = null;
            }
            
            update(allChars, projList, floatTexts) {
                if (this.hp <= 0) return;
                
                // 算式字幕按游戏时间倒计时：暂停/结算时冻结，不同倍速下显示时长一致
                if (this.expressionRemain > 0) {
                    this.expressionRemain = Math.max(0, this.expressionRemain - gameSpeed * deltaTime);
                }
                
                this.findTarget(allChars);
                this.checkCollision(allChars);
                this.attack(projList);
                this.move();
            }
            
            findTarget(chars) {
                this.target = findNearestEnemy(this, chars);
            }
            
            // 血量越低，数字区间越大、乘号权重越高，更容易算出大数
            getExpressionRange() {
                const hpRatio = this.maxHp > 0 ? this.hp / this.maxHp : 0;
                if (hpRatio < 0.3) {
                    return { min: 12, max: 36, plus: 0.22, times: 0.60 };
                }
                if (hpRatio < 0.6) {
                    return { min: 8, max: 24, plus: 0.22, times: 0.60 };
                }
                return { min: 5, max: 15, plus: 0.25, times: 0.45 };
            }
            
            // 像低客的黑调一样，把算式一个字一个字敲出来，敲完才发射
            attack(projList) {
                const now = battleNow();
                
                if (this.isTyping) {
                    if (now - this.lastTypeTime < this.typeSpeed / gameSpeed) return;
                    this.typingIndex++;
                    this.lastTypeTime = now;
                    
                    if (this.typingIndex >= this.currentExpression.length) {
                        this.fire(projList, now);
                        this.isTyping = false;
                        this.currentExpression = '';
                        this.typingIndex = 0;
                        this.lastAttackTime = now;
                    }
                    return;
                }
                
                if (now - this.lastAttackTime < this.attackInterval / gameSpeed) return;
                if (!this.target) return;
                
                this.startTyping(now);
            }
            
            startTyping(now) {
                const range = this.getExpressionRange();
                const rollInt = (min, max) => Math.floor(rng() * (max - min + 1)) + min;
                const a = rollInt(range.min, range.max);
                const b = rollInt(range.min, range.max);
                
                const roll = rng();
                let op;
                let value;
                let left = a;
                let right = b;
                if (roll < range.plus) {
                    op = '+';
                    value = left + right;
                } else if (roll < range.plus + range.times) {
                    op = '×';
                    value = left * right;
                } else {
                    // 两个数字仍取正数，但按随机顺序相减，因此计算结果可能为负（负伤害会治疗敌人）
                    op = '-';
                    left = a;
                    right = b;
                    if (left === right) {
                        right = right < range.max ? right + 1 : right - 1;
                    }
                    value = left - right;
                }
                
                this.currentExpression = `${left} ${op} ${right} = ${value}`;
                this.pendingValue = value;
                this.typingIndex = 0;
                this.lastTypeTime = now;
                this.isTyping = true;
            }
            
            fire(projList, now) {
                this.expression = this.currentExpression;
                this.expressionRemain = 0.7;
                
                if (!this.target) return;
                
                const value = this.pendingValue;
                const angle = Math.atan2(this.target.y - this.y, this.target.x - this.x) + (rng() - 0.5) * 0.12;
                const bulletRadius = value >= 100 ? 7 : (value >= 50 ? 5 : 4);
                const bulletColor = value < 0 ? '#2ecc71' : (value >= 100 ? '#e74c3c' : '#f39c12');
                
                projList.push({
                    type: 'bullet',
                    x: this.x,
                    y: this.y,
                    vx: Math.cos(angle) * 7,
                    vy: Math.sin(angle) * 7,
                    damage: value,
                    owner: this,
                    radius: bulletRadius,
                    color: bulletColor,
                    bounces: 0,
                    maxBounces: 0,
                    canBounce: false,
                    maxPenetrate: 1,
                    trail: [],
                    maxTrail: 20,
                    active: true
                });
            }
            
            checkCollision(chars) {
                for (const c of chars) {
                    if (c === this || c.hp <= 0 || c.team === this.team) continue;
                    if (c.id > this.id) continue;
                    
                    const collisionResult = checkSquareCollision(this, c);
                    if (collisionResult.collision) {
                        const nx = collisionResult.nx;
                        const ny = collisionResult.ny;
                        
                        reflectVelocity(this, nx, ny);
                        reflectVelocity(c, -nx, -ny);
                        
                        const overlap = collisionResult.overlap + 0.5;
                        this.x -= nx * overlap * 0.5;
                        this.y -= ny * overlap * 0.5;
                        c.x += nx * overlap * 0.5;
                        c.y += ny * overlap * 0.5;
                        
                        clampToBounds(this);
                        clampToBounds(c);
                        
                        break;
                    }
                }
            }
            
            move() {
                const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                if (mag > 0.001) {
                    this.x += (this.vx / mag) * this.speed * gameSpeed * deltaTime * 60;
                    this.y += (this.vy / mag) * this.speed * gameSpeed * deltaTime * 60;
                }
                
                if (this.x < PADDING + this.radius || this.x > WIDTH - PADDING - this.radius) {
                    this.vx *= -1;
                    this.x = Math.max(PADDING + this.radius, Math.min(WIDTH - PADDING - this.radius, this.x));
                }
                if (this.y < PADDING + this.radius || this.y > HEIGHT - PADDING - this.radius) {
                    this.vy *= -1;
                    this.y = Math.max(PADDING + this.radius, Math.min(HEIGHT - PADDING - this.radius, this.y));
                }
                
                normalizeVelocity(this);
            }
            
            takeDamage(damage, attacker, floatTexts) {
                if (this.timeFieldEffect > 0) {
                    damage = damage * 1.5;
                }
                
                if (this.damageReduction > 0) {
                    damage = damage * 0.9;
                }
                
                this.hp -= damage;
                if (this.hp > this.maxHp) {
                    this.hp = this.maxHp;
                }
                if (this.hp <= 0) {
                    this.hp = 0;
                    return { killed: true, damage: damage };
                }
                return { killed: false, damage: damage };
            }
            
            draw(ctx) {
                ctx.save();
                ctx.translate(this.x, this.y);
                
                ctx.fillStyle = this.color;
                ctx.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(this.name, 0, -this.radius - 5);
                
                ctx.fillStyle = ARENA_TEXT;
                ctx.font = 'bold 10px Arial';
                ctx.fillText(`${Math.round(this.hp)}/${this.maxHp}`, 0, -this.radius - 15);
                
                if (this.isTyping && this.currentExpression) {
                    const typedText = this.currentExpression.substring(0, this.typingIndex + 1);
                    ctx.fillStyle = this.color;
                    ctx.font = 'bold 10px Arial';
                    ctx.fillText(typedText + '|', 0, -this.radius - 26);
                } else if (this.expression && this.expressionRemain > 0) {
                    ctx.fillStyle = this.color;
                    ctx.font = 'bold 9px Arial';
                    ctx.fillText(this.expression, 0, -this.radius - 26);
                }
                
                ctx.restore();
            }
        }
        
        // 全A+·邓杰：打字速度快，血量越低解锁越多高伤运算
        class DengJiePlus extends DengJie {
            constructor(x, y, color, team, id) {
                super(x, y, color, team, id);
                this.name = '全A+·邓杰';
                this.attackInterval = 1000;
                this.typeSpeed = 80;   // 打字间隔 80ms / 字（越小越快）；普通邓杰为 90ms
            }
            
            startTyping(now) {
                const ratio = this.maxHp > 0 ? this.hp / this.maxHp : 0;
                const rollInt = (min, max) => Math.floor(rng() * (max - min + 1)) + min;
                // 数字范围随生命比例变化：≥60% 血 1~10，30%~60% 血 5~15，<30% 血 10~20
                let MIN = 1;
                let MAX = 10;
                if (ratio < 0.3) {
                    MIN = 10;
                    MAX = 20;
                } else if (ratio < 0.6) {
                    MIN = 5;
                    MAX = 15;
                }
                
                let weights = { '+': 0.20, '-': 0.10, '×': 0.45, 'sum3': 0.13, 'mul3': 0.12 };
                
                if (ratio < 0.3) {
                    weights = { '+': 0.08, '-': 0.05, '×': 0.15, 'sum3': 0.07, 'mul3': 0.05, 'C': 0.12, 'T': 0.14, 'F': 0.10, '^': 0.12, '!': 0.12 };
                } else if (ratio < 0.6) {
                    // 30% 以上提高乘号权重；阶乘在 30% 以下仍可用
                    weights = { '+': 0.10, '-': 0.04, '×': 0.30, 'sum3': 0.06, 'mul3': 0.04, 'C': 0.08, 'T': 0.12, 'F': 0.12, '!': 0.14 };
                }
                
                const weightSum = Object.values(weights).reduce((sum, w) => sum + w, 0);
                const ops = Object.keys(weights);
                let roll = rng() * weightSum;
                let op = ops[ops.length - 1];
                for (const key of ops) {
                    roll -= weights[key];
                    if (roll <= 0) {
                        op = key;
                        break;
                    }
                }
                
                let left = 0;
                let right = 0;
                let value = 0;
                let expression = '';
                
                if (op === '+') {
                    left = rollInt(MIN, MAX);
                    right = rollInt(MIN, MAX);
                    value = left + right;
                    expression = `${left} + ${right} = ${value}`;
                } else if (op === '-') {
                    left = rollInt(MIN, MAX);
                    right = rollInt(MIN, MAX);
                    if (left === right) right = right < MAX ? right + 1 : right - 1;
                    value = left - right;
                    expression = `${left} - ${right} = ${value}`;
                } else if (op === '×') {
                    left = rollInt(MIN, MAX);
                    right = rollInt(MIN, MAX);
                    value = left * right;
                    expression = `${left} × ${right} = ${value}`;
                } else if (op === '^') {
                    left = rollInt(MIN, MAX);
                    right = rollInt(MIN, MAX);
                    value = Math.pow(left, right);
                    expression = `${left} ^ ${right} = ${value}`;
                } else if (op === 'sum3') {
                    const a = rollInt(MIN, MAX);
                    const b = rollInt(MIN, MAX);
                    const c = rollInt(MIN, MAX);
                    value = a + b + c;
                    expression = `${a} + ${b} + ${c} = ${value}`;
                } else if (op === 'mul3') {
                    const a = rollInt(MIN, MAX);
                    const b = rollInt(MIN, MAX);
                    const c = rollInt(MIN, MAX);
                    value = a * b * c;
                    expression = `${a} × ${b} × ${c} = ${value}`;
                } else if (op === 'C') {
                    const n = rollInt(MIN, MAX);
                    const k = Math.min(rollInt(MIN, MAX), n);
                    value = 1;
                    for (let i = 1; i <= k; i++) value = value * (n - k + i) / i;
                    value = Math.round(value);
                    expression = `C(${n}, ${k}) = ${value}`;
                } else if (op === 'T') {
                    const n = rollInt(MIN, MAX);
                    value = n * (n + 1) / 2;
                    expression = `T(${n}) = ${value}`;
                } else if (op === 'F') {
                    const n = rollInt(MIN, MAX);
                    let prev = 1;
                    let cur = 1;
                    for (let i = 3; i <= n; i++) {
                        const next = prev + cur;
                        prev = cur;
                        cur = next;
                    }
                    value = cur;
                    expression = `Fib(${n}) = ${value}`;
                } else {
                    const n = rollInt(MIN, MAX);
                    value = 1;
                    for (let i = 2; i <= n; i++) value *= i;
                    expression = `${n}! = ${value}`;
                }
                
                this.currentExpression = expression;
                this.pendingValue = value;
                this.typingIndex = 0;
                this.lastTypeTime = now;
                this.isTyping = true;
            }
        }
        
