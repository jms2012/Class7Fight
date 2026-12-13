// 渲染与逐帧更新：draw / update
        // 深海遗迹区域绘制：四角热泉（橙色光晕 + 气泡）与中央洋流（青色旋流 + 箭头）
        function drawMapZones() {
            if (!mapZones || mapZones.length === 0) return;
            const t = visualClock / 1000;
            if (activeMapId === 'classroom') {
                // 黑板
                ctx.save();
                ctx.fillStyle = 'rgba(28,56,42,0.85)';
                ctx.fillRect(PADDING + 20, PADDING + 6, WIDTH - PADDING * 2 - 40, 44);
                ctx.strokeStyle = 'rgba(210,230,215,0.5)';
                ctx.lineWidth = 2;
                ctx.strokeRect(PADDING + 20, PADDING + 6, WIDTH - PADDING * 2 - 40, 44);
                ctx.fillStyle = 'rgba(220,235,225,0.55)';
                ctx.font = 'bold 16px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('今日值日：别摸鱼', WIDTH / 2, PADDING + 28);
                // 课桌阵（装饰，无碰撞）
                ctx.fillStyle = 'rgba(150,120,80,0.16)';
                for (let cx = 0; cx < 3; cx++) {
                    for (let cy = 0; cy < 2; cy++) {
                        const dx = PADDING + (WIDTH - PADDING * 2) * (0.22 + cx * 0.28);
                        const dy = PADDING + (HEIGHT - PADDING * 2) * (0.62 + cy * 0.14);
                        ctx.fillRect(dx - 26, dy - 12, 52, 24);
                    }
                }
                ctx.restore();
            }
            for (const z of mapZones) {
                if (z.type === 'vent') {
                    ctx.save();
                    const pulse = 0.5 + 0.5 * Math.sin(t * 2 + z.x * 0.05);
                    const grad = ctx.createRadialGradient(z.x, z.y, z.r * 0.12, z.x, z.y, z.r);
                    grad.addColorStop(0, `rgba(255, 150, 70, ${0.26 + 0.08 * pulse})`);
                    grad.addColorStop(0.6, 'rgba(255, 95, 45, 0.12)');
                    grad.addColorStop(1, 'rgba(255, 60, 30, 0)');
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = `rgba(255, 165, 95, ${0.3 + 0.28 * pulse})`;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([5, 7]);
                    ctx.beginPath();
                    ctx.arc(z.x, z.y, z.r * (0.88 + 0.06 * pulse), 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.fillStyle = 'rgba(255, 205, 150, 0.6)';
                    for (let i = 0; i < 5; i++) {
                        const a = t * 0.9 + i * 1.7;
                        const rr = z.r * (0.18 + 0.14 * i);
                        const bx = z.x + Math.cos(a * 1.3) * rr;
                        const by = z.y + Math.sin(a) * rr * 0.6;
                        ctx.beginPath();
                        ctx.arc(bx, by, 1.5 + (i % 2), 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();
                } else if (z.type === 'current') {
                    ctx.save();
                    const grad = ctx.createRadialGradient(z.x, z.y, z.r * 0.1, z.x, z.y, z.r);
                    grad.addColorStop(0, 'rgba(95, 215, 255, 0.18)');
                    grad.addColorStop(0.7, 'rgba(60, 150, 255, 0.10)');
                    grad.addColorStop(1, 'rgba(40, 110, 220, 0)');
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(120, 220, 255, 0.32)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([8, 8]);
                    ctx.beginPath();
                    ctx.arc(z.x, z.y, z.r * 0.92, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.strokeStyle = 'rgba(160, 235, 255, 0.55)';
                    ctx.lineWidth = 3;
                    ctx.lineCap = 'round';
                    for (let i = 0; i < 3; i++) {
                        const a = t * 0.9 + i * Math.PI * 2 / 3;
                        const rr = z.r * 0.58;
                        const ax = z.x + Math.cos(a) * rr;
                        const ay = z.y + Math.sin(a) * rr;
                        ctx.beginPath();
                        ctx.moveTo(ax - Math.cos(a + 0.5) * 7, ay - Math.sin(a + 0.5) * 7);
                        ctx.lineTo(ax, ay);
                        ctx.lineTo(ax - Math.cos(a - 0.5) * 7, ay - Math.sin(a - 0.5) * 7);
                        ctx.stroke();
                    }
                    ctx.restore();
                } else if (z.type === 'detention') {
                    ctx.save();
                    const pulse = 0.5 + 0.5 * Math.sin(t * 3 + z.x * 0.05);
                    ctx.fillStyle = `rgba(240,180,60,${0.10 + 0.06 * pulse})`;
                    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = `rgba(240,190,80,${0.5 + 0.2 * pulse})`;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([6, 6]);
                    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2); ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.fillStyle = 'rgba(255,220,150,0.85)';
                    ctx.font = 'bold 12px Arial';
                    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText('点名/罚站', z.x, z.y);
                    ctx.restore();
                } else if (z.type === 'buffpoint') {
                    ctx.save();
                    const pulse = 0.5 + 0.5 * Math.sin(t * 2);
                    ctx.strokeStyle = `rgba(120,220,255,${0.5 + 0.3 * pulse})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(z.x, z.y, z.r + 6, 0, Math.PI * 2); ctx.stroke();
                    if (z.item) {
                        ctx.fillStyle = z.item.kind === 'heal' ? '#5ee07a' : '#ffd23f';
                        ctx.beginPath(); ctx.arc(z.x, z.y, 10, 0, Math.PI * 2); ctx.fill();
                        ctx.fillStyle = '#08131f';
                        ctx.font = 'bold 12px Arial';
                        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                        ctx.fillText(z.item.kind === 'heal' ? '+' : '↑', z.x, z.y);
                    } else {
                        ctx.fillStyle = 'rgba(150,200,255,0.25)';
                        ctx.beginPath(); ctx.arc(z.x, z.y, 8, 0, Math.PI * 2); ctx.fill();
                    }
                    ctx.restore();
                }
            }
        }

        function draw() {
            // 肉鸽大地图：以玩家为中心的摄像机（世界坐标平移，边界钳制）
            const _camActive = (currentMode === 'rogue' && rogueState && rogueState.hero && CAM_SCALE > 0);
            if (_camActive) {
                const h = rogueState.hero;
                const maxCamX = Math.max(0, WIDTH - VIEW_W);
                const maxCamY = Math.max(0, HEIGHT - VIEW_H);
                const camX = Math.max(0, Math.min(maxCamX, h.x - VIEW_W / 2));
                const camY = Math.max(0, Math.min(maxCamY, h.y - VIEW_H / 2));
                ctx.save();
                ctx.scale(CAM_SCALE, CAM_SCALE);
                ctx.translate(-camX, -camY);
            }
            // 深色竞技战场：渐变底 + 网格 + 中心圆环 + 暗角
            const arenaBg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
            arenaBg.addColorStop(0, '#101c33');
            arenaBg.addColorStop(0.55, '#0b1526');
            arenaBg.addColorStop(1, '#070e1a');
            ctx.fillStyle = arenaBg;
            ctx.fillRect(0, 0, WIDTH, HEIGHT);

            ctx.save();
            ctx.strokeStyle = 'rgba(110, 155, 240, 0.09)';
            ctx.lineWidth = 1;
            const gridStep = 40;
            for (let gx = gridStep; gx < WIDTH; gx += gridStep) {
                ctx.beginPath();
                ctx.moveTo(gx + 0.5, 0);
                ctx.lineTo(gx + 0.5, HEIGHT);
                ctx.stroke();
            }
            for (let gy = gridStep; gy < HEIGHT; gy += gridStep) {
                ctx.beginPath();
                ctx.moveTo(0, gy + 0.5);
                ctx.lineTo(WIDTH, gy + 0.5);
                ctx.stroke();
            }

            ctx.strokeStyle = 'rgba(95, 145, 235, 0.18)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(WIDTH / 2, HEIGHT / 2, Math.min(WIDTH, HEIGHT) * 0.16, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(WIDTH / 2, 0);
            ctx.lineTo(WIDTH / 2, HEIGHT);
            ctx.strokeStyle = 'rgba(95, 145, 235, 0.07)';
            ctx.stroke();

            const arenaVignette = ctx.createRadialGradient(
                WIDTH / 2, HEIGHT / 2, Math.min(WIDTH, HEIGHT) * 0.32,
                WIDTH / 2, HEIGHT / 2, Math.max(WIDTH, HEIGHT) * 0.72
            );
            arenaVignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
            arenaVignette.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
            ctx.fillStyle = arenaVignette;
            ctx.fillRect(0, 0, WIDTH, HEIGHT);

            ctx.strokeStyle = 'rgba(90, 150, 255, 0.35)';
            ctx.lineWidth = 2;
            ctx.strokeRect(1, 1, WIDTH - 2, HEIGHT - 2);
            ctx.restore();
            
            if (immersiveMode && !_camActive) {
                const aliveChars = characters.filter(c => c.hp > 0);
                if (aliveChars.length > 0) {
                    const avgX = aliveChars.reduce((sum, c) => sum + c.x, 0) / aliveChars.length;
                    const avgY = aliveChars.reduce((sum, c) => sum + c.y, 0) / aliveChars.length;
                    cameraX = WIDTH / 2 - avgX;
                    cameraY = HEIGHT / 2 - avgY;
                    
                    cameraX = Math.max(0, Math.min(cameraX, WIDTH - (WIDTH - PADDING * 2)));
                    cameraY = Math.max(0, Math.min(cameraY, HEIGHT - (HEIGHT - PADDING * 2)));
                }
                
                ctx.save();
                ctx.translate(cameraX, cameraY);
            }
            
            ctx.strokeStyle = '#4a6fa5';
            ctx.lineWidth = 3;
            ctx.strokeRect(PADDING, PADDING, WIDTH - PADDING * 2, HEIGHT - PADDING * 2);
            
            ctx.strokeStyle = 'rgba(0,0,0,0.1)';
            ctx.setLineDash([10, 10]);
            ctx.beginPath();
            ctx.moveTo(WIDTH / 2, PADDING);
            ctx.lineTo(WIDTH / 2, HEIGHT - PADDING);
            ctx.stroke();
            ctx.setLineDash([]);

            // 地图区域机制绘制在角色下方
            drawMapZones();

            // 粉笔灰领域属于地面层：独立于角色自身 draw()，也不受 hp<=0 限制，
            // 白蛋阵亡后仍显示到 life 归零
            for (const char of characters) {
                if (typeof char.drawDustFields === 'function') char.drawDustFields(ctx);
                if (typeof char.drawSporeFields === 'function') char.drawSporeFields(ctx);
                if (typeof char.drawMabaPath === 'function') char.drawMabaPath(ctx);
                if (typeof char.drawRoachEggs === 'function') char.drawRoachEggs(ctx);
            }

            for (const proj of projectiles) {
                if (proj.type === 'laser') {
                    ctx.save();
                    ctx.globalAlpha = proj.life / 0.25;
                    ctx.strokeStyle = proj.color;
                    ctx.lineWidth = proj.width;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    
                    const angle = Math.atan2(proj.targetY - proj.y, proj.targetX - proj.x);
                    const farX = proj.x + Math.cos(angle) * 1000;
                    const farY = proj.y + Math.sin(angle) * 1000;
                    
                    ctx.moveTo(proj.x, proj.y);
                    ctx.lineTo(farX, farY);
                    ctx.stroke();
                    ctx.restore();
                } else if (proj.type === 'chalk') {
                    ctx.save();
                    if (proj.isDustBomb) {
                        const p = Math.min(1, (proj.travel || 0) / proj.groundRange);
                        const lift = Math.sin(p * Math.PI) * 26;
                        // 落地前不显示范围：飞行途中只画粉笔灰团本体
                        ctx.fillStyle = proj.dustColor || '#bdc3c7';
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y - lift, proj.radius, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.strokeStyle = '#7f8c8d';
                        ctx.lineWidth = 1;
                        ctx.stroke();
                    } else {
                        ctx.fillStyle = proj.color;
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.strokeStyle = '#999';
                        ctx.lineWidth = 1;
                        ctx.stroke();
                    }
                    ctx.restore();
                } else if (proj.type === 'claw') {
                    ctx.save();
                    ctx.globalAlpha = proj.life / 0.25;
                    ctx.strokeStyle = proj.color;
                    ctx.lineWidth = 6;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(proj.x, proj.y);
                    ctx.lineTo(proj.endX, proj.endY);
                    ctx.stroke();
                    ctx.restore();
                } else if (proj.type === 'ironBall') {
                    // 实心球：深灰铁球 + 高光
                    ctx.save();
                    ctx.fillStyle = proj.color || '#7f8c8d';
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#2c3e50';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                    ctx.fillStyle = 'rgba(255,255,255,0.45)';
                    ctx.beginPath();
                    ctx.arc(proj.x - proj.radius * 0.3, proj.y - proj.radius * 0.3, proj.radius * 0.3, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                } else if (proj.type === 'shockwave') {
                    // 冲击波：扩散圆环
                    ctx.save();
                    ctx.globalAlpha = Math.max(0, proj.life / proj.maxLife) * 0.8;
                    ctx.strokeStyle = proj.color || '#95a5a6';
                    ctx.lineWidth = 4;
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, Math.max(0.1, proj.radius), 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                } else if (proj.type === 'timePulse') {
                    // 简化：只保留实心圆主体，去掉白色内圈描边（冗余装饰）
                    ctx.save();
                    ctx.globalAlpha = proj.life / 1;
                    ctx.fillStyle = proj.color || '#9b59b6';
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                } else if (proj.type === 'code') {
                    ctx.save();
                    ctx.translate(proj.x, proj.y);
                    ctx.rotate(Math.atan2(proj.vy, proj.vx));
                    
                    ctx.font = 'bold 12px Arial';
                    ctx.fillStyle = proj.color;
                    ctx.textAlign = 'center';
                    
                    const text = proj.text || '{}';
                    const displayText = text.length > 15 ? text.substring(0, 15) + '...' : text;
                    ctx.fillText(displayText, 0, 4);
                    ctx.restore();
                } else if (proj.type === 'whistle') {
                    ctx.save();
                    ctx.fillStyle = proj.color;
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.fillStyle = '#fff';
                    ctx.font = 'bold 10px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(proj.text, proj.x, proj.y);
                    ctx.restore();
                } else if (proj.type === 'punish') {
                    ctx.save();
                    ctx.fillStyle = proj.color;
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.fillStyle = '#fff';
                    ctx.font = 'bold 10px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(proj.text, proj.x, proj.y);
                    ctx.restore();
                } else if (proj.type === 'whistleWave') {
                    ctx.save();
                    const progress = 1 - proj.life / 0.5;
                    const currentRadius = proj.radius + (proj.maxRadius - proj.radius) * progress;
                    ctx.globalAlpha = 1 - progress;
                    ctx.strokeStyle = proj.color;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, currentRadius, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                } else if (proj.type === 'po9Ring') {
                    ctx.save();
                    if (!proj.exploded) {
                        const progress = Math.min(1, proj.age / proj.delay);
                        ctx.fillStyle = 'rgba(223,255,0,0.10)';
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                        ctx.fill();
                        
                        ctx.strokeStyle = 'rgba(223,255,0,0.75)';
                        ctx.lineWidth = 2;
                        ctx.setLineDash([6, 5]);
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.setLineDash([]);
                        
                        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
                        ctx.stroke();
                    } else {
                        const p = Math.min(1, (proj.explodeAge || 0) / proj.fade);
                        ctx.fillStyle = `rgba(223,255,0,${0.35 * (1 - p)})`;
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                        ctx.fill();
                        
                        ctx.strokeStyle = `rgba(255,255,255,${1 - p})`;
                        ctx.lineWidth = 5;
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius * (1 + 0.5 * p), 0, Math.PI * 2);
                        ctx.stroke();
                    }
                    ctx.restore();
                } else if (proj.type === 'po9BigRing') {
                    ctx.save();
                    if (!proj.exploded) {
                        const progress = Math.min(1, proj.age / proj.delay);
                        ctx.fillStyle = 'rgba(241,196,15,0.12)';
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                        ctx.fill();
                        
                        ctx.strokeStyle = 'rgba(241,196,15,0.9)';
                        ctx.lineWidth = 3;
                        ctx.setLineDash([8, 6]);
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.setLineDash([]);
                        
                        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
                        ctx.lineWidth = 4;
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
                        ctx.stroke();
                    } else {
                        const p = Math.min(1, (proj.explodeAge || 0) / proj.fade);
                        ctx.fillStyle = `rgba(241,196,15,${0.4 * (1 - p)})`;
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                        ctx.fill();
                        
                        ctx.strokeStyle = `rgba(255,255,255,${1 - p})`;
                        ctx.lineWidth = 6;
                        ctx.beginPath();
                        ctx.arc(proj.x, proj.y, proj.radius * (1 + 0.4 * p), 0, Math.PI * 2);
                        ctx.stroke();
                    }
                    ctx.restore();
                } else if (proj.type === 'melee') {
                    ctx.save();
                    ctx.globalAlpha = proj.life / 0.15;
                    ctx.strokeStyle = proj.color;
                    ctx.lineWidth = 6;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(proj.x, proj.y);
                    ctx.lineTo(proj.endX, proj.endY);
                    ctx.stroke();
                    
                    ctx.lineWidth = 2;
                    ctx.strokeStyle = '#fff';
                    ctx.beginPath();
                    ctx.moveTo(proj.x, proj.y);
                    ctx.lineTo(proj.endX, proj.endY);
                    ctx.stroke();
                    ctx.restore();
                } else if (proj.type === 'bullet') {
                    ctx.save();
                    
                    if (proj.trail && proj.trail.length > 1) {
                        for (let i = 1; i < proj.trail.length; i++) {
                            const alpha = (i / proj.trail.length) * 0.5;
                            ctx.globalAlpha = alpha;
                            ctx.strokeStyle = proj.color;
                            ctx.lineWidth = proj.radius * (i / proj.trail.length);
                            ctx.beginPath();
                            ctx.moveTo(proj.trail[i - 1].x, proj.trail[i - 1].y);
                            ctx.lineTo(proj.trail[i].x, proj.trail[i].y);
                            ctx.stroke();
                        }
                    }
                    
                    ctx.globalAlpha = 1;
                    ctx.fillStyle = proj.color;
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                } else if (proj.type === 'spore') {
                    // 孢子弹：紫色孢子团 + 浅色内核，独立出场为双发
                    ctx.save();
                    ctx.fillStyle = proj.color || '#8e44ad';
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#d7bde2';
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, Math.max(1, proj.radius * 0.45), 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                } else if (proj.type === 'tracking') {
                    ctx.save();
                    
                    if (proj.trail && proj.trail.length > 1) {
                        for (let i = 1; i < proj.trail.length; i++) {
                            const alpha = (i / proj.trail.length) * 0.5;
                            ctx.globalAlpha = alpha;
                            ctx.strokeStyle = proj.color;
                            ctx.lineWidth = proj.radius * (i / proj.trail.length);
                            ctx.beginPath();
                            ctx.moveTo(proj.trail[i - 1].x, proj.trail[i - 1].y);
                            ctx.lineTo(proj.trail[i].x, proj.trail[i].y);
                            ctx.stroke();
                        }
                    }
                    
                    ctx.globalAlpha = 1;
                    ctx.fillStyle = proj.color;
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.strokeStyle = '#f1c40f';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(proj.x, proj.y, proj.radius + 3, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }
            }
            
            for (const char of characters) {
                if (char.hp <= 0) continue;
                
                if (char.timeFieldActive) {
                    const alpha = char.timeFieldDuration / 60;
                    ctx.fillStyle = `rgba(155, 89, 182, ${alpha * 0.3})`;
                    ctx.beginPath();
                    ctx.arc(char.timeFieldX, char.timeFieldY, char.timeFieldRadius, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.strokeStyle = `rgba(155, 89, 182, ${alpha})`;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(char.timeFieldX, char.timeFieldY, char.timeFieldRadius, 0, Math.PI * 2);
                    ctx.stroke();
                    
                    ctx.strokeStyle = `rgba(155, 89, 182, ${alpha * 0.5})`;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.arc(char.timeFieldX, char.timeFieldY, char.timeFieldRadius * 0.7, 0, Math.PI * 2);
                    ctx.stroke();
                    
                    ctx.beginPath();
                    ctx.arc(char.timeFieldX, char.timeFieldY, char.timeFieldRadius * 0.4, 0, Math.PI * 2);
                    ctx.stroke();
                }
                
                for (const frag of (char.memoryFragments || [])) {
                    if (frag.color) {
                        const r = parseInt(frag.color.slice(1, 3), 16);
                        const g = parseInt(frag.color.slice(3, 5), 16);
                        const b = parseInt(frag.color.slice(5, 7), 16);
                        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.6)`;
                    } else {
                        ctx.fillStyle = 'rgba(155, 89, 182, 0.6)';
                    }
                    ctx.beginPath();
                    ctx.arc(frag.x, frag.y, frag.radius, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            
            for (const char of characters) {
                if (char.hp <= 0) continue;
                
                if (char.splits && char.splits.length > 0) {
                    for (const split of char.splits) {
                        const splitHalf = split.isPet ? char.radius * 0.4 : char.radius * 0.7;
                        ctx.save();
                        ctx.translate(split.x, split.y);
                        ctx.globalAlpha = 0.6;
                        ctx.fillStyle = split.color || char.color;
                        ctx.fillRect(-splitHalf, -splitHalf, splitHalf * 2, splitHalf * 2);
                        
                        ctx.fillStyle = ARENA_TEXT;
                        ctx.font = 'bold 8px Arial';
                        ctx.textAlign = 'center';
                        ctx.fillText(`${Math.round(split.hp)}/${split.maxHp}`, 0, -splitHalf - 3);
                        ctx.restore();
                    }
                }

                if (char._splitBlasts && char._splitBlasts.length > 0) {
                    for (const blast of char._splitBlasts) {
                        const progress = 1 - Math.max(0, blast.life) / blast.maxLife;
                        const r = char.splitExplosion.radius * (0.35 + 0.65 * progress);
                        ctx.save();
                        ctx.globalAlpha = Math.max(0, 1 - progress);
                        ctx.fillStyle = 'rgba(230,126,34,0.35)';
                        ctx.beginPath();
                        ctx.arc(blast.x, blast.y, r, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.strokeStyle = '#e67e22';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.arc(blast.x, blast.y, r, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.restore();
                    }
                }
                
                if (char.currentForm && char.isTransforming) {
                    // 变身后直接调用被模仿角色自己的 draw()，蓄力条、体能等专属显示都能正确呈现
                    char.draw(ctx);
                } else {
                ctx.save();
                ctx.translate(char.x, char.y);
                if (char.isCloaked) ctx.globalAlpha = 0.35;
                ctx.fillStyle = char.color;
                ctx.fillRect(-char.radius, -char.radius, char.radius * 2, char.radius * 2);
                ctx.globalAlpha = 1;
                
                if (char.name === '20') {
                    // 上升/下砸阶段的落点指示圈
                    if (char.slamState === 'ascend' || char.slamState === 'dive') {
                        ctx.strokeStyle = 'rgba(231, 76, 60, 0.85)';
                        ctx.lineWidth = 2;
                        ctx.setLineDash([4, 4]);
                        ctx.beginPath();
                        ctx.arc(char.slamImpactX - char.x, char.slamImpactY - char.y, char.slamRadius, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.setLineDash([]);
                    }
                    
                    // 落地冲击波
                    if (char.slamFx > 0) {
                        const progress = 1 - char.slamFx / 0.45;
                        ctx.strokeStyle = `rgba(255, 255, 255, ${1 - progress})`;
                        ctx.lineWidth = 4;
                        ctx.beginPath();
                        ctx.arc(0, 0, char.radius + 70 * progress, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                }
                
                if (char.damageReduction > 0) {
                    ctx.strokeStyle = '#2ecc71';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, char.radius + 5, 0, Math.PI * 2);
                    ctx.stroke();
                    
                    ctx.strokeStyle = 'rgba(46, 204, 113, 0.5)';
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.arc(0, 0, char.radius + 8, 0, Math.PI * 2);
                    ctx.stroke();
                }
                
                if (char.isAssaulting && char.name === '陈治宏') {
                    const pulse = Math.sin(visualClock / 100) * 0.3 + 0.7;
                    ctx.fillStyle = `rgba(255, 242, 0, ${pulse * 0.3})`;
                    ctx.beginPath();
                    ctx.arc(0, 0, char.radius + 15, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.strokeStyle = `rgba(255, 242, 0, ${pulse})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(0, 0, char.radius + 12, 0, Math.PI * 2);
                    ctx.stroke();
                }
                
                if (char.name === '九氧化一磷') {
                    for (const trail of char.chargeTrail || []) {
                        ctx.fillStyle = `rgba(223,255,0,${(trail.life / 0.3) * 0.35})`;
                        ctx.fillRect(
                            trail.x - char.x - char.radius * 0.5,
                            trail.y - char.y - char.radius * 0.5,
                            char.radius,
                            char.radius
                        );
                    }
                    
                    if (char.chargeState === 'windup') {
                        const progress = Math.min(1, (battleNow() - char.chargePhaseStart) / (char.chargeWindupDuration / gameSpeed));
                        ctx.strokeStyle = 'rgba(241,196,15,0.9)';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(0, 0, char.radius + 10, 0, Math.PI * 2);
                        ctx.stroke();
                        
                        ctx.strokeStyle = 'rgba(241,196,15,0.55)';
                        ctx.lineWidth = 2;
                        ctx.setLineDash([4, 4]);
                        ctx.beginPath();
                        ctx.moveTo(0, 0);
                        ctx.lineTo(Math.cos(char.chargeAngle) * (char.radius + 70), Math.sin(char.chargeAngle) * (char.radius + 70));
                        ctx.stroke();
                        ctx.setLineDash([]);
                        
                        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(0, 0, char.radius + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
                        ctx.stroke();
                    }
                    
                    if (char.chargeState === 'dash') {
                        ctx.strokeStyle = 'rgba(223,255,0,0.9)';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(0, 0, char.radius + 10, 0, Math.PI * 2);
                        ctx.stroke();
                        
                        ctx.beginPath();
                        ctx.moveTo(0, 0);
                        ctx.lineTo(Math.cos(char.chargeAngle) * (char.radius + 26), Math.sin(char.chargeAngle) * (char.radius + 26));
                        ctx.stroke();
                    }
                    
                    if (char.chargeFx > 0) {
                        const progress = 1 - char.chargeFx / 0.3;
                        ctx.strokeStyle = `rgba(255,255,255,${1 - progress})`;
                        ctx.lineWidth = 4;
                        ctx.beginPath();
                        ctx.arc(0, 0, char.radius + 30 * progress, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                }
                
                if (char.name === 'Liberty' && char.isCloaked) {
                    ctx.strokeStyle = 'rgba(155,89,182,0.85)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([4, 4]);
                    ctx.beginPath();
                    ctx.arc(0, 0, char.radius + 9, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    
                    if (char.cloakFx > 0) {
                        const progress = 1 - char.cloakFx / 0.5;
                        ctx.strokeStyle = `rgba(155,89,182,${1 - progress})`;
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(0, 0, char.radius + 10 + 90 * progress, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                }
                
                if (char.isRedHot) {
                    ctx.fillStyle = 'rgba(231,76,60,0.18)';
                    ctx.beginPath();
                    ctx.arc(0, 0, char.radius * 1.15, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.strokeStyle = 'rgba(231,76,60,0.9)';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, char.radius * 1.15, 0, Math.PI * 2);
                    ctx.stroke();
                }
                
                if (char.name === '糖水') {
                    if (char.slashFx > 0) {
                        const progress = 1 - char.slashFx / 0.25;
                        const current = char.slashAngle - 0.6 + progress * 1.2;
                        const slashRange = char.slashRange || 45;
                        
                        ctx.strokeStyle = `rgba(230,126,34,${1 - progress})`;
                        ctx.lineWidth = 5;
                        ctx.beginPath();
                        ctx.arc(0, 0, slashRange * 0.9, char.slashAngle - 0.6, char.slashAngle + 0.6);
                        ctx.stroke();
                        
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.moveTo(0, 0);
                        ctx.lineTo(Math.cos(current) * slashRange, Math.sin(current) * slashRange);
                        ctx.stroke();
                    }
                    
                    for (const trail of char.dashTrail || []) {
                        ctx.fillStyle = `rgba(230,126,34,${(trail.life / 0.28) * 0.35})`;
                        ctx.fillRect(
                            trail.x - char.x - char.radius * 0.5,
                            trail.y - char.y - char.radius * 0.5,
                            char.radius,
                            char.radius
                        );
                    }
                    
                    if (char.armorTimer > 0) {
                        ctx.fillStyle = 'rgba(241,196,15,0.35)';
                        ctx.beginPath();
                        ctx.arc(0, 0, char.radius * 0.95, 0, Math.PI * 2);
                        ctx.fill();
                        
                        ctx.strokeStyle = 'rgba(241,196,15,0.9)';
                        ctx.lineWidth = 2;
                        ctx.stroke();
                    }
                }
                ctx.restore();

                // 所有角色统一调用自己的 draw()：主体、名字、血条、专属技能 / 攻击 UI
                //（蓄力条、成长数、继承清单、白蛋汉堡 / 连击等）全部由 draw() 内部绘制一次，
                // 主循环不再重复绘制这些文字，避免名字 / 血量 / 状态 HUD 重叠。
                // 变身形态上方已单独调用 draw()，这里仅处理非变身分支。
                if (typeof char.draw === 'function') char.draw(ctx);
                }
            }

            // 肉鸽：经验球 / 武器特效 / 首领血条
            if (currentMode === 'rogue' && typeof rogueDraw === 'function') rogueDraw(ctx);

            // 深海遗迹洋流加速：给处于洋流区的角色加青色速度环、拖尾箭头与「加速 ×1.35」标记
            if (mapZones && mapZones.length) {
                for (const char of characters) {
                    if (char.hp <= 0) continue;
                    if (getMapSpeedMultiplier(char) <= 1) continue;
                    ctx.save();
                    ctx.translate(char.x, char.y);
                    ctx.strokeStyle = 'rgba(120, 225, 255, 0.8)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([6, 5]);
                    ctx.beginPath();
                    ctx.arc(0, 0, char.radius + 7, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    const mag = Math.hypot(char.vx, char.vy);
                    if (mag > 0.001) {
                        const a = Math.atan2(char.vy, char.vx);
                        ctx.strokeStyle = 'rgba(170, 240, 255, 0.85)';
                        ctx.lineWidth = 2;
                        ctx.lineCap = 'round';
                        for (let i = 1; i <= 2; i++) {
                            const bx = -Math.cos(a) * (char.radius + 6 + i * 5);
                            const by = -Math.sin(a) * (char.radius + 6 + i * 5);
                            ctx.beginPath();
                            ctx.moveTo(bx - Math.cos(a + 0.5) * 4, by - Math.sin(a + 0.5) * 4);
                            ctx.lineTo(bx, by);
                            ctx.lineTo(bx - Math.cos(a - 0.5) * 4, by - Math.sin(a - 0.5) * 4);
                            ctx.stroke();
                        }
                    }
                    ctx.fillStyle = 'rgba(160, 235, 255, 0.95)';
                    ctx.font = 'bold 10px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'top';
                    ctx.fillText('加速 ×1.35', 0, char.radius + 10);
                    ctx.restore();
                }
            }
            
            for (const ft of floatingTexts) {
                ctx.save();
                ctx.globalAlpha = ft.alpha;
                ctx.fillStyle = ft.color;
                ctx.font = 'bold 14px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(ft.text, ft.x, ft.y);
                ctx.restore();
            }
            
            for (const char of characters) {
                if (char.hp <= 0) continue;
                // 变身中的模仿者由 currentForm.draw() 负责绘制名字/血量/蓄力条，避免重复绘制
                if (char.currentForm && char.isTransforming) continue;
                
                // 名字与血量已由各角色自己的 draw()（主循环统一调用）绘制，
                // 这里不再重复绘制，避免两处文字重叠。下方只保留 draw() 未覆盖的状态提示。
                
                // 邓杰算式 / 蓄力条 / 漏洞数 / 打字串均已由各角色 draw() 内部绘制，
                // 主循环不再重复绘制，避免两处文字坐标与 baseline 不一致造成重影错位。
                // 粉笔灰眩晕提示
                if (char.chalkDizzy > 0 && char.hp > 0) {
                    ctx.save();
                    ctx.fillStyle = '#9b59b6';
                    ctx.font = 'bold 11px Arial';
                    ctx.textAlign = 'center';
                    ctx.fillText('晕', char.x, char.y - char.radius - 52);
                    ctx.restore();
                }
                
                if (char.oxidationStacks > 0) {
                    ctx.fillStyle = '#9acd32';
                    ctx.font = 'bold 10px Arial';
                    ctx.textAlign = 'center';
                    ctx.fillText(`氧化 ${char.oxidationStacks}/5`, char.x, char.y - char.radius - 30);
                }
                
                if (char.viscousStacks > 0) {
                    ctx.fillStyle = '#d68910';
                    ctx.font = 'bold 10px Arial';
                    ctx.textAlign = 'center';
                    ctx.fillText(`黏稠 ${char.viscousStacks}/5`, char.x, char.y - char.radius - 42);
                }
                
                // Liberty 隐身提示、打字串、认真·陈治宏学习文字均由各自 draw() 绘制，
                // 主循环不再重复绘制（此前两处 baseline / 坐标不一致导致文字重影错位）。
                if (char.sugarStacks > 0) {
                    ctx.fillStyle = '#e67e22';
                    ctx.font = 'bold 10px Arial';
                    ctx.textAlign = 'center';
                    ctx.fillText(`糖渍 ${char.sugarStacks}/4`, char.x, char.y - char.radius - 42);
                }
                
                // 认真·陈治宏的劈砍特效（自身 draw() 只画名字/血量/学习进度，不含扇形弧线）
                if (char.name === '认真·陈治宏') {
                    // 劈砍特效：朝向目标方向的扇形弧线 + 挥动轨迹
                    if (char.slashFx > 0) {
                        const progress = 1 - char.slashFx / 0.25;
                        const current = char.slashAngle - 0.6 + progress * 1.2;
                        const slashRange = char.slashRange || char.attackRange || 50;
                        
                        ctx.strokeStyle = `rgba(46,204,113,${1 - progress})`;
                        ctx.lineWidth = 5;
                        ctx.beginPath();
                        ctx.arc(char.x, char.y, slashRange, char.slashAngle - 0.6, char.slashAngle + 0.6);
                        ctx.stroke();
                        
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.moveTo(char.x, char.y);
                        ctx.lineTo(char.x + Math.cos(current) * slashRange, char.y + Math.sin(current) * slashRange);
                        ctx.stroke();
                    }
                }
                
                if (char.name === '班草') {
                    const petY = char.y - char.radius - 30;
                    ctx.fillStyle = char.summonUnlocked ? '#27ae60' : '#95a5a6';
                    ctx.font = 'bold 10px Arial';
                    ctx.textAlign = 'center';
                    ctx.fillText(char.summonUnlocked ? `带班 ${char.alivePetCount()}/3` : '待收服', char.x, petY);
                }
            }
            
            // 测试模式：显示血量数值
            if (testShowInfo) {
                ctx.save();
                ctx.font = 'bold 9px Consolas, monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                for (const char of characters) {
                    if (char.hp <= 0) continue;
                    const text = `${Math.round(char.hp)}/${Math.round(char.maxHp)}`;
                    const labelY = char.y + char.radius + 30;
                    const width = ctx.measureText(text).width + 8;
                    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
                    ctx.fillRect(char.x - width / 2, labelY - 6, width, 12);
                    ctx.fillStyle = '#ffe66d';
                    ctx.fillText(text, char.x, labelY);
                }
                ctx.restore();
            }
            
            if (immersiveMode && !_camActive) {
                ctx.restore();
            }
            if (_camActive) ctx.restore();
        }
        
        function update() {
            // 双人同屏：先跑接管/收尾（结算后也要执行，用于退出全屏、恢复按钮）
            if (typeof updateLocal2P === 'function') updateLocal2P();
            if (gameOver) return;

            // 仅供绘制层使用的动画时钟：暂停/结算时不再推进，外观特效随之一同冻结
            visualClock += gameSpeed * deltaTime * 1000;

            // 性能：只有存在「仍持有回溯次数的续时形态」的队伍才需要血量/位置快照。
            // 判定与 tryTimeRewind 的 donor 条件一致（不要求存活，只看 isContinueUnit + 次数）。
            // 绝大多数对局没有续时形态，整段快照分配（数组 + 对象 + shift）可直接跳过。
            const rewindTeams = new Set();
            for (const c of characters) {
                if (c && c.isContinueUnit && c.rewindCharges > 0 && c.team) rewindTeams.add(c.team);
            }
            
            for (const char of characters) {
                // 每帧清零马八易伤的撞人接触标记，只保留本帧 checkSquareCollision 记录到的接触
                char._mabaCharContact = false;
                // 测试模式：无敌单位每帧回满，避免持续伤害绕过伤害结算把单位杀死
                if (char._testUid && testInvincibleUids.has(char._testUid) && char.hp < char.maxHp) {
                    char.hp = char.maxHp;
                }
                if (char.hp <= 0) continue;

                const snapNow = battleNow();
                // 续时形态时光回溯：仅该队有可用 donor 时，每 100 游戏毫秒记录一次血量/位置快照，只保留约 2.5 游戏秒
                if (rewindTeams.has(char.team)) {
                    if (!char._rewindHistory) char._rewindHistory = [];
                    if (!char._lastRewindSnap || snapNow - char._lastRewindSnap >= 100 / gameSpeed) {
                        char._lastRewindSnap = snapNow;
                        char._rewindHistory.push({ time: snapNow, x: char.x, y: char.y, hp: char.hp });
                        while (char._rewindHistory.length && snapNow - char._rewindHistory[0].time > 2500 / gameSpeed) {
                            char._rewindHistory.shift();
                        }
                    }
                }

                // 临时攻速增益 / 衰老到期自动还原（按施加时记录的字段还原，兼容盒子含的 currentAttackInterval）
                if (char._tempAttackUntil && snapNow >= char._tempAttackUntil) {
                    if (char._tempAttackUsesCurrent) char.currentAttackInterval = char._tempAttackBase;
                    else char.attackInterval = char._tempAttackBase;
                    char._tempAttackUntil = 0;
                    char._tempAttackBase = null;
                    char._tempAttackUsesCurrent = false;
                }
                if (char.ageSlowTimer && char.ageSlowTimer > 0) {
                    const ageStep = Math.min(gameSpeed * deltaTime, char.ageSlowTimer);
                    if (char._ctrlSource) recordControl(char._ctrlSource, char, ageStep);
                    char.ageSlowTimer = Math.max(0, char.ageSlowTimer - gameSpeed * deltaTime);
                }

                // 移速衰减全局生效：normalizeVelocity 已把 ageSlowTimer / slowTimer / viscousStacks 纳入幂等倍率。
                // 每帧调用一次，确保「时缚衰老」等减速对不使用 getSpeedScale 的普通角色同样生效。
                if ((char.ageSlowTimer > 0) || (char.slowTimer > 0) || (char.viscousStacks > 0)) {
                    normalizeVelocity(char);
                }

                // 非对称配平永久生效：变身/补兵/克隆产生的新形态也每帧兜底套用
                applyMatchHandicap(char);
                if (char.currentForm) applyMatchHandicap(char.currentForm);
                
                if (char.timeFieldEffect > 0) {
                    char.timeFieldEffect -= gameSpeed * deltaTime;
                }
                
                if (char.damageReduction > 0) {
                    char.damageReduction -= gameSpeed * deltaTime;
                }
                
                if (char.bugTimer && char.bugTimer > 0) {
                    char.bugTimer -= gameSpeed * deltaTime;
                    if (char.bugTimer <= 0) {
                        char.bugCount = Math.max(0, (char.bugCount || 0) - 1);
                        if (char.bugCount > 0) {
                            char.bugTimer = 10;
                        } else {
                            char.bugTimer = 0;
                        }
                    }
                }
                
                if (char.slowTimer && char.slowTimer > 0) {
                    const slowStep = Math.min(gameSpeed * deltaTime, char.slowTimer);
                    if (char._ctrlSource) recordControl(char._ctrlSource, char, slowStep);
                    char.slowTimer -= gameSpeed * deltaTime;
                    if (char.slowTimer <= 0) char.slowTimer = 0;
                }
                char.slowApplied = false;
                
                // 粉笔灰眩晕免疫计时（连续眩晕过久后的短暂免疫）
                if (char.chalkDizzyImmune > 0) {
                    char.chalkDizzyImmune = Math.max(0, char.chalkDizzyImmune - gameSpeed * deltaTime);
                }
                // 孢子云眩晕免疫计时（与粉笔灰同口径，避免永久锁死）
                if (char.sporeImmune > 0) {
                    char.sporeImmune = Math.max(0, char.sporeImmune - gameSpeed * deltaTime);
                }
                // 孢子云重眩晕冷却：与免疫分列，保证云内敌人仍可按半速移动
                if (char.sporeStunCd > 0) {
                    char.sporeStunCd = Math.max(0, char.sporeStunCd - gameSpeed * deltaTime);
                }
                // 自由·马八易伤：速度×10 到期后还原自身移速，并递减反弹伤害冷却
                if (char.mabaRushTimer > 0) {
                    char.mabaRushTimer = Math.max(0, char.mabaRushTimer - gameSpeed * deltaTime);
                    if (char.mabaRushTimer <= 0) {
                        if (Number.isFinite(char.mabaOrigSpeed)) {
                            char.currentSpeed = char.mabaOrigSpeed;
                            normalizeVelocity(char);
                            char.mabaOrigSpeed = null;
                        }
                    }
                }
                // 尼格粉笔加速：敌人速度×2 到期后还原（与马八易伤互斥，不会互相覆盖 currentSpeed）
                if (char.nigeSpeedTimer > 0) {
                    char.nigeSpeedTimer = Math.max(0, char.nigeSpeedTimer - gameSpeed * deltaTime);
                    if (char.nigeSpeedTimer <= 0) {
                        if (Number.isFinite(char.nigeOrigSpeed)) {
                            char.currentSpeed = char.nigeOrigSpeed;
                            normalizeVelocity(char);
                            char.nigeOrigSpeed = null;
                        }
                    }
                }
                
                // 娃哈哈「抓人去干活」：期间无法攻击，移速×0.4 由 normalizeVelocity 统一结算，每秒扣 25 血
                if (char.wahahaWorkUntil && snapNow < char.wahahaWorkUntil) {
                    char.lastAttackTime = snapNow;
                    char.wahahaWorkTick = (char.wahahaWorkTick || 0) + gameSpeed * deltaTime;
                    if (char.wahahaWorkTick >= 1) {
                        char.wahahaWorkTick -= 1;
                        const owner = char.wahahaWorkOwner;
                        if (owner && owner.hp > 0 && typeof char.takeDamage === 'function') {
                            const res = char.takeDamage(25, owner, floatingTexts);
                            const dealt = res && typeof res.damage === 'number' ? res.damage : 25;
                            showDamageText(char, dealt, owner);
                        }
                    }
                } else if (char.wahahaWorkUntil) {
                    char.wahahaWorkUntil = 0;
                    char.wahahaWorkTick = 0;
                    char.wahahaWorkOwner = null;
                    normalizeVelocity(char);
                }
                // 狮王实心球：命中禁锢，期间无法移动与攻击
                if (char.shiwangBindUntil && snapNow < char.shiwangBindUntil) {
                    char.lastAttackTime = snapNow;
                    char.vx = 0;
                    char.vy = 0;
                } else if (char.shiwangBindUntil) {
                    // 禁锢到期：恢复移动方向，避免 vx/vy 停留在 0 导致永久静止
                    char.shiwangBindUntil = 0;
                    const angle = rng() * Math.PI * 2;
                    char.moveAngle = angle;
                    char.vx = Math.cos(angle) * (char.speed || BASE_SPEED);
                    char.vy = Math.sin(angle) * (char.speed || BASE_SPEED);
                    normalizeVelocity(char);
                }
                // 背书沉默到期后无需还原（仅把 lastSkillTime 推后，到期后自然恢复）
                if (char.wahahaSilenceUntil && snapNow >= char.wahahaSilenceUntil) char.wahahaSilenceUntil = 0;
                // 订正 / 污蔑标记到期自动清理，避免跨局残留
                if (char.wahahaCorrectUntil && snapNow >= char.wahahaCorrectUntil) {
                    char.wahahaCorrectUntil = 0;
                    char.wahahaCorrectOwner = null;
                }
                if (char.stunTimer && char.stunTimer > 0) {
                    const stunStep = Math.min(gameSpeed * deltaTime, char.stunTimer);
                    if (char._ctrlSource) recordControl(char._ctrlSource, char, stunStep);
                    char.stunTimer -= gameSpeed * deltaTime;
                    char.vx = 0;
                    char.vy = 0;
                    if (char.stunTimer <= 0) {
                        char.stunTimer = 0;
                        const angle = rng() * Math.PI * 2;
                        char.moveAngle = angle;
                        char.vx = Math.cos(angle) * (char.speed || BASE_SPEED);
                        char.vy = Math.sin(angle) * (char.speed || BASE_SPEED);
                    }
                }
                
                if (char.punishTimer && char.punishTimer > 0) {
                    char.punishTimer -= gameSpeed * deltaTime;

                    if (char.punishTarget && char.punishTarget.hp > 0) {
                        // 罚跑为直线逃跑：沿触发时给定的方向以基础移速前进（不再额外加速），
                        // 撞到边界则反射方向继续跑，不再围绕温室大棚绕圈
                        const moveDist = (char.speed || BASE_SPEED) * gameSpeed * deltaTime * 60;
                        char.x += Math.cos(char.punishStartAngle) * moveDist;
                        char.y += Math.sin(char.punishStartAngle) * moveDist;

                        if (char.x < PADDING + char.radius || char.x > WIDTH - PADDING - char.radius) {
                            char.punishStartAngle = Math.PI - char.punishStartAngle;
                            char.x = Math.max(PADDING + char.radius, Math.min(WIDTH - PADDING - char.radius, char.x));
                        }
                        if (char.y < PADDING + char.radius || char.y > HEIGHT - PADDING - char.radius) {
                            char.punishStartAngle = -char.punishStartAngle;
                            char.y = Math.max(PADDING + char.radius, Math.min(HEIGHT - PADDING - char.radius, char.y));
                        }

                        const actualDx = char.x - char.punishLastX;
                        const actualDy = char.y - char.punishLastY;
                        const actualMoveDist = Math.min(
                            Math.sqrt(actualDx * actualDx + actualDy * actualDy),
                            moveDist
                        );

                        char.punishLastX = char.x;
                        char.punishLastY = char.y;
                        char.vx = 0;
                        char.vy = 0;

                        char.punishRunDistance += actualMoveDist;

                        while (char.punishRunDistance >= 60) {
                            char.punishRunDistance -= 60;
                            const damage = 30;
                            char.hp -= damage;
                            showDamageText(char, damage, char.punishTarget);
                            if (char.hp <= 0) {
                                char.hp = 0;
                            }
                        }
                    }

                    if (char.punishTimer <= 0) {
                        char.punishTimer = 0;
                        // 罚跑结束后必须再被命中一次，才允许重新罚跑
                        char.punishRequireHit = true;
                        char.punishTarget = null;
                        char.punishStartAngle = 0;
                        char.punishRunDistance = 0;
                        char.punishLastX = 0;
                        char.punishLastY = 0;
                        const angle = rng() * Math.PI * 2;
                        char.vx = Math.cos(angle) * (char.speed || BASE_SPEED);
                        char.vy = Math.sin(angle) * (char.speed || BASE_SPEED);
                    }
                }
            }
            
            for (const char of characters) {
                // 粉笔灰眩晕：跳过角色自身的攻击 / 技能更新，改为随机方向游走
                if (char.chalkDizzy > 0 && char.hp > 0 && !(char.stunTimer > 0)) {
                    const dizzyStep = Math.min(gameSpeed * deltaTime, char.chalkDizzy);
                    if (char._ctrlSource) recordControl(char._ctrlSource, char, dizzyStep);
                    char.chalkDizzy = Math.max(0, char.chalkDizzy - gameSpeed * deltaTime);
                    char.chalkDizzyTurn = (char.chalkDizzyTurn || 0) - gameSpeed * deltaTime;
                    if (char.chalkDizzyTurn <= 0) {
                        char.chalkDizzyTurn = 0.3;
                        const dizzyAngle = rng() * Math.PI * 2;
                        const dizzySpeed = (char.speed || BASE_SPEED) * 0.9;
                        char.vx = Math.cos(dizzyAngle) * dizzySpeed;
                        char.vy = Math.sin(dizzyAngle) * dizzySpeed;
                    }
                    char.x += char.vx * gameSpeed * deltaTime * 60;
                    char.y += char.vy * gameSpeed * deltaTime * 60;
                    clampToBounds(char);
                    continue;
                }
                // 罚跑压制：被罚跑的角色攻击与技能的使用速度下降
                if (typeof char.update !== 'function') continue;
                if (char.punishTimer > 0) {
                    const savedGameSpeed = gameSpeed;
                    gameSpeed = savedGameSpeed * PUNISH_ACTION_SPEED_FACTOR;
                    char.update(characters, projectiles, floatingTexts);
                    gameSpeed = savedGameSpeed;
                } else {
                    char.update(characters, projectiles, floatingTexts);
                }
            }
            
            // 白蛋阵亡后自身 update() 提前 return，领域 life 会停住；这里单独推进到消失
            for (const char of characters) {
                if (char.hp <= 0 && typeof char.tickDustLife === 'function') char.tickDustLife();
                // 传承·Liberty 的召唤物死亡后触发一次能力继承（死亡单位不再执行自身 update）
                if (char.hp <= 0 && char.isLegacySummon && !char.legacyInheritanceDone) {
                    const host = char.summonedBy;
                    if (host && host.hp > 0 && !host._seenSummonRefs.has(char)) {
                        char.legacyInheritanceDone = true;
                        host._seenSummonRefs.add(char);
                        host.inherit(char.summonKey, char);
                    } else if (host && host.hp <= 0) {
                        char.legacyInheritanceDone = true;
                    }
                }
            }

            resolveSameTeamCollisions();

            // 自由·马八易伤：敌人速度×10 期间撞墙 / 撞角色时受反弹伤害（无冷却，每次接触立即结算）
            for (const char of characters) {
                if (char.hp <= 0 || !(char.mabaRushTimer > 0)) continue;
                const left = PADDING + char.radius, right = WIDTH - PADDING - char.radius;
                const top = PADDING + char.radius, bottom = HEIGHT - PADDING - char.radius;
                const hitWall = char.x <= left + 0.5 || char.x >= right - 0.5 || char.y <= top + 0.5 || char.y >= bottom - 0.5;
                // 撞角色：用本帧碰撞发生时记录的接触标记。原先在这里按距离重新检测，
                // 但各角色 update() 已经把重叠双方分离，导致检测恒为 false、撞人反弹永不结算。
                const hitChar = !!char._mabaCharContact;
                if (!hitWall && !hitChar) continue;
                char._mabaCharContact = false;
                const dmg = char.mabaBounceDamage || 40;
                const owner = char.mabaRushOwner || null;
                char._hpBefore = char.hp;
                const result = char.takeDamage(dmg, owner, floatingTexts);
                showDamageText(char, result.damage, owner);
            }
            
            for (const char of characters) {
                if (char.hp <= 0) continue;

                // 氧化侵蚀：每层每秒造成 4 点伤害；每 2 秒缓慢衰减 1 层
                if (char.oxidationStacks > 0) {
                    const tickNow = battleNow();
                    if (tickNow - (char.lastOxidationTick || 0) >= 1000 / gameSpeed) {
                        char.lastOxidationTick = tickNow;
                        const dotDamage = char.oxidationStacks * 4;
                        char._hpBefore = char.hp;
                        char.hp -= dotDamage;
                        if (char.hp < 0) char.hp = 0;
                        showDamageText(char, dotDamage, char.oxidationSource || null);
                    }
                    
                    if (tickNow - (char.lastOxidationDecay || 0) >= 2000 / gameSpeed) {
                        char.lastOxidationDecay = tickNow;
                        char.oxidationStacks = Math.max(0, char.oxidationStacks - 1);
                        if (char.oxidationStacks <= 0) {
                            char.lastOxidationTick = 0;
                            char.lastOxidationDecay = 0;
                        }
                    }
                }
                
                // 黏稠：每层每秒 4 点伤害；层数存在期间持续 50% 减速；每 2 秒衰减 1 层
                if (char.viscousStacks > 0) {
                    const vtNow = battleNow();
                    char.slowTimer = Math.max(char.slowTimer || 0, 1.2);
                    char._ctrlSource = char.viscousSource || null;
                    
                    if (vtNow - (char.lastViscousTick || 0) >= 1000 / gameSpeed) {
                        char.lastViscousTick = vtNow;
                        const dotDamage = char.viscousStacks * 4;
                        char._hpBefore = char.hp;
                        char.hp -= dotDamage;
                        if (char.hp < 0) char.hp = 0;
                        showDamageText(char, dotDamage, char.viscousSource || null);
                    }
                    
                    if (vtNow - (char.lastViscousDecay || 0) >= 2000 / gameSpeed) {
                        char.lastViscousDecay = vtNow;
                        char.viscousStacks = Math.max(0, char.viscousStacks - 1);
                        if (char.viscousStacks <= 0) {
                            char.lastViscousTick = 0;
                            char.lastViscousDecay = 0;
                        }
                    }
                }
                
                // 狮王流血：每 0.5 秒结算 6 点/层，最多 2 层，持续 3 秒
                if (char.shiwangBleedUntil) {
                    const bleedNow = battleNow();
                    if (bleedNow < char.shiwangBleedUntil && char.hp > 0) {
                        if (bleedNow - (char.lastBleedTick || 0) >= 500 / gameSpeed) {
                            char.lastBleedTick = bleedNow;
                            const bleedDamage = 6 * Math.max(1, char.shiwangBleedStacks || 1);
                            char._hpBefore = char.hp;
                            char.hp -= bleedDamage;
                            if (char.hp < 0) char.hp = 0;
                            showDamageText(char, bleedDamage, char.shiwangBleedSource || null);
                        }
                    } else {
                        char.shiwangBleedUntil = 0;
                        char.shiwangBleedStacks = 0;
                        char.shiwangBleedSource = null;
                        char.lastBleedTick = 0;
                    }
                }
                
                // 糖渍：每层每秒 3 点伤害；4 秒内未被刷新则消散
                if (char.sugarStacks > 0) {
                    const sugarNow = battleNow();
                    if (sugarNow - (char.lastSugarTick || 0) >= 1000 / gameSpeed) {
                        char.lastSugarTick = sugarNow;
                        const sugarDamage = char.sugarStacks * 3;
                        char._hpBefore = char.hp;
                        char.hp -= sugarDamage;
                        if (char.hp < 0) char.hp = 0;
                        showDamageText(char, sugarDamage, char.sugarSource || null);
                    }
                    
                    if (sugarNow - (char.lastSugarStackTime || 0) >= 4000 / gameSpeed) {
                        char.sugarStacks = 0;
                        char.lastSugarTick = 0;
                        char.lastSugarStackTime = 0;
                    }
                }
            }
            
            for (const proj of projectiles) {
                if (proj.type === 'laser') {
                    proj.life -= gameSpeed * deltaTime;
                    
                    const angle = Math.atan2(proj.targetY - proj.y, proj.targetX - proj.x);
                    const cos = Math.cos(angle);
                    const sin = Math.sin(angle);
                    
                    for (const char of characters) {
                        if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (char === proj.owner || char.hp <= 0 || char.team === proj.owner.team) continue;
                        
                        const dx = char.x - proj.x;
                        const dy = char.y - proj.y;
                        const perpDist = Math.abs(dx * sin - dy * cos);
                        const alongDist = dx * cos + dy * sin;
                        
                        if (perpDist < char.radius + proj.width / 2 && alongDist >= -char.radius && alongDist <= 2000) {
                            if (!char.laserHit || char.laserHit !== proj) {
                                const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                                showDamageText(char, result.damage, proj.owner);
                                applyViscousStacks(proj.owner, char, result.damage, floatingTexts);
                                char.laserHit = proj;
                            }
                        }
                        
                        if (char.splits) {
                            for (let j = 0; j < char.splits.length; j++) {
                                const split = char.splits[j];
                                const sdx = split.x - proj.x;
                                const sdy = split.y - proj.y;
                                const sPerpDist = Math.abs(sdx * sin - sdy * cos);
                                const sAlongDist = sdx * cos + sdy * sin;
                                
                                if (sPerpDist < char.radius * 0.7 + proj.width / 2 && sAlongDist >= -char.radius * 0.7 && sAlongDist <= 2000) {
                                    if (!split.laserHit || split.laserHit !== proj) {
                                        split.hp -= proj.damage;
                                        showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                        if (split.hp <= 0) {
                                            char.splits.splice(j, 1);
                                            j--;
                                            continue;
                                        }
                                        split.laserHit = proj;
                                    }
                                } else if (split.laserHit === proj) {
                                    split.laserHit = null;
                                }
                            }
                        }
                    }
                    
                    if (proj.life <= 0) {
                        for (const char of characters) {
                            if (char.laserHit === proj) {
                                char.laserHit = null;
                            }
                            if (char.splits) {
                                for (const split of char.splits) {
                                    if (split.laserHit === proj) {
                                        split.laserHit = null;
                                    }
                                }
                            }
                        }
                    }
                } else if (proj.type === 'chalk') {
                    proj.x += proj.vx * gameSpeed * deltaTime * 60;
                    proj.y += proj.vy * gameSpeed * deltaTime * 60;

                    // 精准投掷：轻微追踪最近敌人
                    if (proj.homing && proj.owner) {
                        const tgt = findNearestEnemy(proj.owner, characters);
                        if (tgt) {
                            const want = Math.atan2(tgt.y - proj.y, tgt.x - proj.x);
                            const cur = Math.atan2(proj.vy, proj.vx);
                            let diff = want - cur;
                            while (diff > Math.PI) diff -= Math.PI * 2;
                            while (diff < -Math.PI) diff += Math.PI * 2;
                            const spd = Math.hypot(proj.vx, proj.vy);
                            const na = cur + Math.max(-0.05, Math.min(0.05, diff));
                            proj.vx = Math.cos(na) * spd;
                            proj.vy = Math.sin(na) * spd;
                        }
                    }

                    // 肉鸽回旋粉笔：返程靠近主人即回收
                    if (proj.returning && proj.owner) {
                        const backDist = Math.hypot(proj.x - proj.owner.x, proj.y - proj.owner.y);
                        if (backDist < 26) {
                            proj.active = false;
                            // 回旋粉笔返回白蛋时，回复 3% 最大生命
                            const owner = proj.owner;
                            if (owner && owner.hp > 0 && owner.maxHp > 0 && owner.hp < owner.maxHp) {
                                const heal = Math.max(1, Math.round(owner.maxHp * 0.03));
                                owner.hp = Math.min(owner.maxHp, owner.hp + heal);
                                if (typeof showDamageText === 'function') showDamageText(owner, -heal, owner);
                            }
                            continue;
                        }
                    }
                    
                    // 粉笔灰团：不参与命中判定，飞满投掷距离或碰到边界即落地展开领域
                    if (proj.isDustBomb) {
                        proj.travel = (proj.travel || 0) + Math.hypot(proj.vx, proj.vy) * gameSpeed * deltaTime * 60;
                        const landed = proj.travel >= proj.groundRange ||
                            proj.x < PADDING || proj.x > WIDTH - PADDING ||
                            proj.y < PADDING || proj.y > HEIGHT - PADDING;
                        if (landed) {
                            proj.active = false;
                            if (proj.dustOwner && proj.dustOwner.spawnChalkDust) {
                                proj.dustOwner.spawnChalkDust(proj.x, proj.y, proj.dustColor);
                            }
                        }
                        continue;
                    }
                    
                    if (proj.x < PADDING || proj.x > WIDTH - PADDING ||
                        proj.y < PADDING || proj.y > HEIGHT - PADDING) {
                        proj.active = false;
                        // 尼格的粉笔弹：撞墙/出界才爆炸，直接命中敌人时只吃 100 伤害、不再吃爆炸
                        if (proj.nigeExplode && proj.owner && typeof proj.owner.explodeChalk === 'function') {
                            proj.owner.explodeChalk(proj.x, proj.y, proj.blastDamage, proj.blastRadius, proj.blastKnockback, floatingTexts);
                        }
                        if (isChalkComboOwner(proj.owner) && !proj.keepComboOnMiss) {
                            if (typeof proj.owner.rogueComboBreak === 'function') proj.owner.rogueComboBreak();
                            else proj.owner.comboCount = 0;
                        }
                        continue;
                    }
                    
                    let hit = false;
                    for (const char of characters) {
                        if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (char.hp <= 0) continue;
                        const isOwner = char === proj.owner;
                        // 队友整体跳过（保持原有免疫）；自己只跳过本体，分身另行判断
                        if (!isOwner && proj.owner && char.team === proj.owner.team) continue;
                        
                        if (!isOwner && proj.hitSet && proj.hitSet.indexOf(char) >= 0) continue;
                        if (!isOwner && checkCircleSquareCollision(proj.x, proj.y, proj.radius, char.x, char.y, char.radius)) {
                            // 肉鸽穿透 / 回旋粉笔：已命中的目标不再重复结算
                            if (proj.isRogueChalk && proj.hitSet && proj.hitSet.indexOf(char) >= 0) continue;
                            const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                            showDamageText(char, result.damage, proj.owner);

                            // 班草·蜜蜂飞针：按百分比减速 + 命中计数（同一目标 3 次后蜜蜂自耗）
                            if (proj.bugKind && proj.owner && typeof proj.owner.onBugProjectileHit === 'function') {
                                proj.owner.onBugProjectileHit(char, proj);
                            }
                            if (proj.slowPct > 0) {
                                char.slowPctValue = Math.max(char.slowPctValue || 0, proj.slowPct);
                                char.slowPctUntil = Math.max(char.slowPctUntil || 0, battleNow() + proj.slowDuration / gameSpeed);
                                char._ctrlSource = proj.owner;
                                if (proj.owner) recordControl(proj.owner, char, proj.slowDuration / 1000);
                            }

                            // 娃哈哈「逼人背书」：单词卡命中后把目标的技能时间推到未来，1.5 游戏秒内无法起手
                            if (proj.wahahaCard && char.hp > 0 && proj.owner) {
                                const until = battleNow() + 1500 / gameSpeed;
                                char.wahahaSilenceUntil = until;
                                char.lastSkillTime = Math.max(char.lastSkillTime || 0, until);
                                char.lastCastTime = Math.max(char.lastCastTime || 0, until);
                                char._ctrlSource = proj.owner;
                                recordControl(proj.owner, char, 1.5);
                                floatingTexts.push({
                                    x: char.x, y: char.y - char.radius - 20, text: '背书！', color: '#c0392b',
                                    alpha: 1, vy: -0.5, life: 1.2, initialLife: 1.2,
                                    currentDamage: 0, targetDamage: 0, isComplete: true
                                });
                            }

                            // 尼格粉笔直接命中：击退 + 给敌人挂速度×2（0.5 游戏秒）
                            if (proj.nigeExplode && proj.owner && typeof proj.owner.applyChalkHit === 'function') {
                                proj.owner.applyChalkHit(char, proj);
                            }
                            
                            // 盒子含命中回血已取消：成长弹命中只叠织粉连击，不再为主人回血
                            if (isChalkComboOwner(proj.owner)) {
                                if (typeof proj.owner.rogueComboHit === 'function') proj.owner.rogueComboHit();
                                else proj.owner.comboCount = Math.min(proj.owner.maxCombo, proj.owner.comboCount + 1);
                            }

                            // 肉鸽专属粉笔：穿透 / 分裂 / 回旋 / 印记 / 燃烧 / 冻结 / 暴击爆破
                            if (proj.isRogueChalk && typeof rogueOnChalkHit === 'function') {
                                if (rogueOnChalkHit(proj, char, result)) {
                                    hit = true;
                                    continue;
                                }
                            }

                            // 马八粉笔扩展：减速 / 击退 / 小爆炸 / 分裂 / 弹射 / 穿透
                            if (proj.slowOnHit > 0) {
                                char.slowTimer = Math.max(char.slowTimer || 0, proj.slowOnHit);
                            }
                            if (proj.knockback > 0) {
                                const ka = Math.atan2(char.y - proj.y, char.x - proj.x);
                                char.vx += Math.cos(ka) * proj.knockback;
                                char.vy += Math.sin(ka) * proj.knockback;
                            }
                            if (proj.boomRadius > 0) {
                                for (const other of characters) {
                                    if (!other || other === char || other === proj.owner || other.hp <= 0) continue;
                                    if (proj.owner && other.team === proj.owner.team) continue;
                                    if (Math.hypot(other.x - char.x, other.y - char.y) > proj.boomRadius + other.radius) continue;
                                    const r2 = other.takeDamage(Math.max(1, Math.round(proj.damage * 0.4)), proj.owner, floatingTexts);
                                    showDamageText(other, r2.damage, proj.owner);
                                }
                            }
                            if (proj.stormZone && proj.owner && typeof proj.owner.spawnStormZone === 'function') {
                                proj.owner.spawnStormZone(proj.x, proj.y);
                            }
                            if (proj.pierce > 0) {
                                proj.pierce--;
                                if (!proj.hitSet) proj.hitSet = [];
                                proj.hitSet.push(char);
                                continue;
                            }
                            if (proj.splitOnHit > 0 && !proj._splitDone) {
                                proj._splitDone = true;
                                for (let k = 0; k < proj.splitOnHit; k++) {
                                    const sa = Math.atan2(proj.vy, proj.vx) + (k - (proj.splitOnHit - 1) / 2) * 0.5;
                                    projectiles.push({
                                        type: 'chalk', x: proj.x, y: proj.y,
                                        vx: Math.cos(sa) * 5, vy: Math.sin(sa) * 5,
                                        damage: Math.max(1, Math.round(proj.damage * 0.5)),
                                        owner: proj.owner, radius: Math.max(2, proj.radius * 0.6),
                                        color: proj.color, active: true
                                    });
                                }
                            }
                            if (proj.bounceChance > 0 && rng() < proj.bounceChance) {
                                let best = null;
                                let bestD = 1e9;
                                for (const other of characters) {
                                    if (!other || other === char || other.hp <= 0) continue;
                                    if (proj.owner && other.team === proj.owner.team) continue;
                                    if (proj.hitSet && proj.hitSet.indexOf(other) >= 0) continue;
                                    const d = Math.hypot(other.x - proj.x, other.y - proj.y);
                                    if (d < bestD) { bestD = d; best = other; }
                                }
                                if (best) {
                                    const ba = Math.atan2(best.y - proj.y, best.x - proj.x);
                                    const spd = Math.hypot(proj.vx, proj.vy);
                                    proj.vx = Math.cos(ba) * spd;
                                    proj.vy = Math.sin(ba) * spd;
                                    if (!proj.hitSet) proj.hitSet = [];
                                    proj.hitSet.push(char);
                                    continue;
                                }
                            }

                            proj.active = false;
                            hit = true;
                            break;
                        }
                        
                        // 分身（马八分身 / 班草动物）：弹幕命中后继续飞行，同一发弹幕只结算一次
                        if (char.splits) {
                            for (let j = 0; j < char.splits.length; j++) {
                                const split = char.splits[j];
                                // 动物不会被自己的粉笔打中
                                if (split === proj.sourceSplit) continue;
                                // 自己人（含马八分身）免疫自家粉笔；仅中立动物可被班草自己命中
                                if (isOwner && !split.isNeutralPet) continue;
                                const splitHalf = split.isPet ? char.radius * 0.4 : char.radius * 0.7;
                                if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, split.x, split.y, splitHalf)) {
                                    if (!split.chalkHits || !split.chalkHits.includes(proj)) {
                                        split.hp -= proj.damage;
                                        showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                        
                                        if (split.hp <= 0) {
                                            split.hp = 0;
                                            // 动物交由 BanCao.updateSplits 清理，以便触发中立动物被击杀后的解锁
                                            if (!split.isPet) {
                                                char.splits.splice(j, 1);
                                                j--;
                                            }
                                        } else {
                                            if (!split.chalkHits) split.chalkHits = [];
                                            split.chalkHits.push(proj);
                                        }
                                    }
                                } else {
                                    if (split.chalkHits && split.chalkHits.includes(proj)) {
                                        split.chalkHits = split.chalkHits.filter(p => p !== proj);
                                    }
                                }
                            }
                        }
                    }
                } else if (proj.type === 'claw') {
                    proj.life -= gameSpeed * deltaTime;
                    // 纯视觉爪痕（猫猫拳击破弹幕）：不参与任何伤害/击退判定
                    if (proj.noHit) {
                        if (proj.life <= 0) proj.active = false;
                        continue;
                    }
                    
                    const angle = Math.atan2(proj.endY - proj.y, proj.endX - proj.x);
                    const cos = Math.cos(angle);
                    const sin = Math.sin(angle);
                    
                    for (const char of characters) {
                        if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (char === proj.owner || char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                        
                        const dx = char.x - proj.x;
                        const dy = char.y - proj.y;
                        const perpDist = Math.abs(dx * sin - dy * cos);
                        const alongDist = dx * cos + dy * sin;
                        
                        if (perpDist < char.radius + (proj.thickness || 3) && alongDist >= -char.radius && alongDist <= proj.length + char.radius) {
                            if (!char.clawHits || !char.clawHits.includes(proj)) {
                                const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                                showDamageText(char, result.damage, proj.owner);
                                
                                const knockbackAngle = Math.atan2(dy, dx);
                                const kb = 1.5 + (proj.extraKnockback || 0);
                                char.vx += Math.cos(knockbackAngle) * kb;
                                char.vy += Math.sin(knockbackAngle) * kb;
                                normalizeVelocity(char);

                                // 猫猫拳：爪痕命中附带减速（与项目现有 slowTimer 口径一致，50% 移速）
                                if (proj.slowOnHit && proj.slowOnHit > 0) {
                                    char.slowTimer = Math.max(char.slowTimer || 0, proj.slowOnHit);
                                    char._ctrlSource = proj.owner;
                                }

                                // 肉鸽猫奶：连爪 / 印记 / 撕裂 / 冻结 / 回爪
                                if (proj.isRogueClaw && typeof rogueOnClawHit === 'function') {
                                    rogueOnClawHit(proj, char, result);
                                }

                                // 猫拳·猫奶：爪痕命中叠一层爪印，让后续爪痕越打越痛
                                if (proj.owner && proj.owner.clawMarkStacks !== undefined) {
                                    const owner = proj.owner;
                                    owner.clawMarkStacks = Math.min(owner.clawMarkMax || 8, owner.clawMarkStacks + 1);
                                    owner.lastClawHitTime = battleNow();
                                }

                                // 狮王爪击：附加流血（最多 2 层，持续 3 秒）
                                if (proj.bleed && proj.owner) {
                                    char.shiwangBleedUntil = battleNow() + 3000 / gameSpeed;
                                    char.shiwangBleedStacks = Math.min(2, (char.shiwangBleedStacks || 0) + 1);
                                    char.shiwangBleedSource = proj.owner;
                                    char.lastBleedTick = battleNow();
                                }

                                if (!char.clawHits) char.clawHits = [];
                                char.clawHits.push(proj);
                            }
                        } else if (char.clawHits && char.clawHits.includes(proj)) {
                            char.clawHits = char.clawHits.filter(p => p !== proj);
                        }
                        
                        if (char.splits) {
                            for (let j = 0; j < char.splits.length; j++) {
                                const split = char.splits[j];
                                const sdx = split.x - proj.x;
                                const sdy = split.y - proj.y;
                                const sPerpDist = Math.abs(sdx * sin - sdy * cos);
                                const sAlongDist = sdx * cos + sdy * sin;
                                
                                if (sPerpDist < char.radius * 0.7 + 3 && sAlongDist >= -char.radius * 0.7 && sAlongDist <= proj.length + char.radius * 0.7) {
                                    if (!split.clawHits || !split.clawHits.includes(proj)) {
                                        split.hp -= proj.damage;
                                        showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                        if (split.hp <= 0) {
                                            char.splits.splice(j, 1);
                                            j--;
                                            continue;
                                        }
                                        if (!split.clawHits) split.clawHits = [];
                                        split.clawHits.push(proj);
                                    }
                                } else if (split.clawHits && split.clawHits.includes(proj)) {
                                    split.clawHits = split.clawHits.filter(p => p !== proj);
                                }
                            }
                        }
                    }
                    
                    if (proj.life <= 0) {
                        for (const char of characters) {
                            if (char.clawHits) {
                                char.clawHits = char.clawHits.filter(p => p !== proj);
                            }
                            if (char.splits) {
                                for (const split of char.splits) {
                                    if (split.clawHits) {
                                        split.clawHits = split.clawHits.filter(p => p !== proj);
                                    }
                                }
                            }
                        }
                    }
                } else if (proj.type === 'ironBall') {
                    proj.x += proj.vx * gameSpeed * deltaTime * 60;
                    proj.y += proj.vy * gameSpeed * deltaTime * 60;
                    proj.life -= gameSpeed * deltaTime;
                    proj.travel = (proj.travel || 0) + Math.hypot(proj.vx, proj.vy) * gameSpeed * deltaTime * 60;

                    // 与粉笔之神的粉笔灰一致：飞行途中不参与碰撞，飞满投掷距离/出界即落地消失
                    const outOfBounds = proj.x < PADDING || proj.x > WIDTH - PADDING ||
                        proj.y < PADDING || proj.y > HEIGHT - PADDING;
                    const landed = proj.travel >= proj.groundRange || outOfBounds || proj.life <= 0;

                    if (landed) {
                        proj.active = false;
                        proj.x = Math.max(PADDING, Math.min(WIDTH - PADDING, proj.x));
                        proj.y = Math.max(PADDING, Math.min(HEIGHT - PADDING, proj.y));
                        // 落地瞬间：中心小范围敌人受到 50 伤害并被禁锢 0.8 秒，外围只减速，不造成伤害
                        const burstRadius = 110;
                        for (const char of characters) {
                            if (isHiddenTarget(char)) continue;
                            if (char === proj.owner || char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                            const distToBall = Math.hypot(char.x - proj.x, char.y - proj.y);
                            if (distToBall <= 45 + char.radius) {
                                const res = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                                showDamageText(char, res.damage, proj.owner);
                                char.shiwangBindUntil = battleNow() + 800 / gameSpeed;
                                char._ctrlSource = proj.owner;
                                if (typeof recordControl === 'function' && proj.owner) recordControl(proj.owner, char, 0.8);
                            }
                            if (distToBall <= burstRadius + char.radius) {
                                char.slowTimer = Math.max(char.slowTimer || 0, 2);
                                char._ctrlSource = proj.owner;
                            }
                        }
                        // 冲击波只做视觉扩散，不再造成伤害
                        projectiles.push({
                            type: 'shockwave',
                            x: proj.x,
                            y: proj.y,
                            radius: 0,
                            maxRadius: burstRadius,
                            owner: proj.owner,
                            color: '#95a5a6',
                            life: 0.45,
                            maxLife: 0.45,
                            active: true
                        });
                    }
                } else if (proj.type === 'shockwave') {
                    proj.life -= gameSpeed * deltaTime;
                    const progress = 1 - Math.max(0, proj.life) / proj.maxLife;
                    proj.radius = proj.maxRadius * progress;
                    if (proj.life <= 0) proj.active = false;
                } else if (proj.type === 'timePulse') {
                    proj.x += proj.vx * gameSpeed * deltaTime * 60;
                    proj.y += proj.vy * gameSpeed * deltaTime * 60;
                    proj.life -= gameSpeed * deltaTime;
                    
                    if (proj.x < PADDING || proj.x > WIDTH - PADDING ||
                        proj.y < PADDING || proj.y > HEIGHT - PADDING) {
                        proj.life = 0;
                        continue;
                    }
                    
                    if (!proj.hit) {
                        for (const char of characters) {
                            if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                            if (char === proj.owner || char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                            
                            if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, char.x, char.y, char.radius)) {
                                const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                                showDamageText(char, result.damage, proj.owner);

                                if (proj.owner && proj.owner.isContinueUnit) {
                                    // 续时形态掠时脉冲：抽取目标当前血量 6%（单次上限 30）注入寿元池
                                    const drain = Math.min(30, Math.round(char.hp * 0.06));
                                    proj.owner.lifespan = Math.min(proj.owner.maxLifespan, (proj.owner.lifespan || 0) + drain);
                                } else {
                                    const randomAngle = rng() * Math.PI * 2;
                                    char.vx = Math.cos(randomAngle) * (char.speed || BASE_SPEED);
                                    char.vy = Math.sin(randomAngle) * (char.speed || BASE_SPEED);
                                    char.timeFieldEffect = 1;

                                    if (proj.owner && proj.owner.hp > 0) {
                                        proj.owner.hp = Math.min(proj.owner.maxHp, proj.owner.hp + 20);
                                        showDamageText(proj.owner, -20, proj.owner);
                                    }
                                }

                                proj.hit = true;
                                proj.life = 0;
                                break;
                            }
                            
                            if (char.splits) {
                                for (let j = 0; j < char.splits.length; j++) {
                                    const split = char.splits[j];
                                    if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, split.x, split.y, char.radius * 0.7)) {
                                        if (!split.pulseHits || !split.pulseHits.includes(proj)) {
                                            split.hp -= proj.damage;
                                            showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                            if (split.hp <= 0) {
                                                char.splits.splice(j, 1);
                                                j--;
                                            } else {
                                                if (!split.pulseHits) split.pulseHits = [];
                                                split.pulseHits.push(proj);
                                            }
                                        }
                                    } else {
                                        if (split.pulseHits && split.pulseHits.includes(proj)) {
                                            split.pulseHits = split.pulseHits.filter(p => p !== proj);
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else if (proj.type === 'code') {
                    proj.x += proj.vx * gameSpeed * deltaTime * 60;
                    proj.y += proj.vy * gameSpeed * deltaTime * 60;
                    proj.life -= gameSpeed * deltaTime;
                    
                    if (proj.x < PADDING || proj.x > WIDTH - PADDING ||
                        proj.y < PADDING || proj.y > HEIGHT - PADDING) {
                        proj.life = 0;
                        continue;
                    }
                    
                    let hit = false;
                    for (const char of characters) {
                        if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (char === proj.owner || char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                        
                        if (checkCircleSquareCollision(proj.x, proj.y, 10, char.x, char.y, char.radius)) {
                            let damage = proj.damage;
                            if (char.bugCount && char.bugCount > 0) {
                                damage += char.bugCount * 10;
                            }
                            
                            const result = char.takeDamage(damage, proj.owner, floatingTexts);
                            showDamageText(char, result.damage, proj.owner);
                            
                            if (!proj.optimized) {
                                const codeLength = proj.text ? proj.text.length : 0;
                                const bugIncrease = Math.floor(codeLength / 10);
                                if (bugIncrease > 0) {
                                    if (!char.bugCount) char.bugCount = 0;
                                    if (!char.bugTimer) char.bugTimer = 0;
                                    char.bugCount += bugIncrease;
                                    char.bugTimer = 10;
                                }
                            }
                            
                            proj.life = 0;
                            hit = true;
                            break;
                        }
                        
                        if (char.splits) {
                            for (let j = 0; j < char.splits.length; j++) {
                                const split = char.splits[j];
                                if (checkCircleSquareCollision(proj.x, proj.y, 6, split.x, split.y, char.radius * 0.7)) {
                                    if (!split.codeHits || !split.codeHits.includes(proj)) {
                                        split.hp -= proj.damage;
                                        showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                        
                                        if (split.hp <= 0) {
                                            char.splits.splice(j, 1);
                                            j--;
                                        } else {
                                            if (!split.codeHits) split.codeHits = [];
                                            split.codeHits.push(proj);
                                        }
                                    }
                                } else {
                                    if (split.codeHits && split.codeHits.includes(proj)) {
                                        split.codeHits = split.codeHits.filter(p => p !== proj);
                                    }
                                }
                            }
                        }
                    }
                } else if (proj.type === 'whistle') {
                    proj.x += proj.vx * gameSpeed * deltaTime * 60;
                    proj.y += proj.vy * gameSpeed * deltaTime * 60;
                    proj.life -= gameSpeed * deltaTime;
                    
                    if (proj.x < PADDING || proj.x > WIDTH - PADDING ||
                        proj.y < PADDING || proj.y > HEIGHT - PADDING) {
                        proj.life = 0;
                        if (proj.owner && proj.owner.hitStreak !== undefined) proj.owner.hitStreak = 0;
                        continue;
                    }
                    
                    for (const char of characters) {
                        if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (char === proj.owner || char.hp <= 0) continue;
                        if (proj.owner && char.team === proj.owner.team) continue;
                        
                        if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, char.x, char.y, char.radius)) {
                            const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                            showDamageText(char, result.damage, proj.owner);
                            proj.life = 0;
                            proj.hit = true;
                            // 罚跑结束后再次被命中，解除「需重新命中」限制
                            char.punishRequireHit = false;
                            
                            if (proj.owner && proj.owner.bulletHitCount !== undefined) {
                                proj.owner.bulletHitCount++;
                                if (proj.owner.bulletHitCount >= 4) {
                                    const enemies = characters.filter(c => c !== proj.owner && c.team !== proj.owner.team && c.hp > 0);
                                    proj.owner.triggerAutoPunish(enemies, projectiles, floatingTexts);
                                    proj.owner.bulletHitCount = 0;
                                }
                            }
                            
                            if (proj.owner && proj.owner.hitStreak !== undefined) {
                                proj.owner.hitStreak++;
                                if (proj.owner.hitStreak >= proj.owner.streakStunHits) {
                                    if (char.hp > 0) {
                                        char.stunTimer = Math.max(char.stunTimer || 0, proj.owner.streakStunDuration);
                                        char._ctrlSource = proj.owner;
                                        floatingTexts.push({
                                            x: char.x,
                                            y: char.y - 32,
                                            text: `连续命中眩晕 ${proj.owner.streakStunDuration}s`,
                                            color: '#f1c40f',
                                            alpha: 1,
                                            vy: -0.5,
                                            life: 1,
                                            initialLife: 1
                                        });
                                    }
                                    proj.owner.hitStreak = 0;
                                }
                            }
                            
                            break;
                        }
                        
                        if (char.splits) {
                            for (let j = 0; j < char.splits.length; j++) {
                                const split = char.splits[j];
                                if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, split.x, split.y, char.radius * 0.7)) {
                                    if (!split.codeHits || !split.codeHits.includes(proj)) {
                                        split.hp -= proj.damage;
                                        showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                        if (split.hp <= 0) {
                                            char.splits.splice(j, 1);
                                            j--;
                                        } else {
                                            if (!split.codeHits) split.codeHits = [];
                                            split.codeHits.push(proj);
                                        }
                                    }
                                } else {
                                    if (split.codeHits && split.codeHits.includes(proj)) {
                                        split.codeHits = split.codeHits.filter(p => p !== proj);
                                    }
                                }
                            }
                        }
                    }
                    
                    // 弹幕落空（时间耗尽）时重置连续命中计数
                    if (proj.life <= 0 && !proj.hit && proj.owner && proj.owner.hitStreak !== undefined) {
                        proj.owner.hitStreak = 0;
                    }
                } else if (proj.type === 'whistleWave') {
                    proj.life -= gameSpeed * deltaTime;
                } else if (proj.type === 'po9Ring') {
                    proj.age += gameSpeed * deltaTime;
                    
                    if (!proj.exploded && proj.age >= proj.delay) {
                        proj.exploded = true;
                        proj.explodeAge = 0;
                        
                        for (const char of characters) {
                            if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                            if (char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                            
                            if (Math.hypot(char.x - proj.x, char.y - proj.y) <= proj.radius + char.radius * 0.5) {
                                const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                                showDamageText(char, result.damage, proj.owner);
                            }
                            
                            if (char.splits) {
                                for (let j = 0; j < char.splits.length; j++) {
                                    const split = char.splits[j];
                                    if (Math.hypot(split.x - proj.x, split.y - proj.y) <= proj.radius + char.radius * 0.7) {
                                        split.hp -= proj.damage;
                                        showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                        if (split.hp <= 0) {
                                            char.splits.splice(j, 1);
                                            j--;
                                        }
                                    }
                                }
                            }
                        }
                    }
                    
                    if (proj.exploded) {
                        proj.explodeAge = (proj.explodeAge || 0) + gameSpeed * deltaTime;
                        if (proj.explodeAge >= proj.fade) {
                            proj.active = false;
                            proj.life = 0;
                        }
                    }
                } else if (proj.type === 'po9BigRing') {
                    proj.age += gameSpeed * deltaTime;
                    
                    if (!proj.exploded && proj.age >= proj.delay) {
                        proj.exploded = true;
                        proj.explodeAge = 0;
                        
                        for (const char of characters) {
                            if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                            if (char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                            if (Math.hypot(char.x - proj.x, char.y - proj.y) > proj.radius + char.radius * 0.5) continue;
                            
                            const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                            showDamageText(char, result.damage, proj.owner);
                            proj.hitCount++;
                            
                            char.stunTimer = Math.max(char.stunTimer || 0, proj.stunDuration);
                            char._ctrlSource = proj.owner;
                            floatingTexts.push({
                                x: char.x,
                                y: char.y - 32,
                                text: `眩晕 ${proj.stunDuration}s`,
                                color: '#f1c40f',
                                alpha: 1,
                                vy: -0.5,
                                life: 1,
                                initialLife: 1
                            });
                            
                            if (char.splits) {
                                for (let j = 0; j < char.splits.length; j++) {
                                    const split = char.splits[j];
                                    if (Math.hypot(split.x - proj.x, split.y - proj.y) <= proj.radius + char.radius * 0.7) {
                                        split.hp -= proj.damage;
                                        showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                        if (split.hp <= 0) {
                                            char.splits.splice(j, 1);
                                            j--;
                                        }
                                    }
                                }
                            }
                        }
                        
                        if (proj.hitCount > 0 && !proj.healed && proj.owner && proj.owner.hp > 0) {
                            proj.healed = true;
                            proj.owner.hp = Math.min(proj.owner.maxHp, proj.owner.hp + 50);
                            showDamageText(proj.owner, -50, proj.owner);
                        }
                    }
                    
                    if (proj.exploded) {
                        proj.explodeAge = (proj.explodeAge || 0) + gameSpeed * deltaTime;
                        if (proj.explodeAge >= proj.fade) {
                            proj.active = false;
                            proj.life = 0;
                        }
                    }
                } else if (proj.type === 'tracking') {
                    proj.trail.push({ x: proj.x, y: proj.y });
                    if (proj.trail.length > (proj.maxTrail || 10)) {
                        proj.trail.shift();
                    }
                    
                    proj.x += proj.vx * gameSpeed * deltaTime * 60;
                    proj.y += proj.vy * gameSpeed * deltaTime * 60;
                    
                    if (proj.owner && proj.owner.target && proj.owner.target.hp > 0) {
                        const target = proj.owner.target;
                        const dx = target.x - proj.x;
                        const dy = target.y - proj.y;
                        const targetAngle = Math.atan2(dy, dx);
                        const currentAngle = Math.atan2(proj.vy, proj.vx);
                        const angleDiff = targetAngle - currentAngle;
                        const clampedDiff = ((angleDiff % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
                        let adjustedDiff = clampedDiff;
                        if (adjustedDiff > Math.PI) adjustedDiff -= Math.PI * 2;
                        const newAngle = currentAngle + adjustedDiff * (proj.trackStrength || 0.02);
                        const speed = Math.sqrt(proj.vx * proj.vx + proj.vy * proj.vy);
                        proj.vx = Math.cos(newAngle) * speed;
                        proj.vy = Math.sin(newAngle) * speed;
                    }
                    
                    let bounced = false;
                    if (proj.x < PADDING || proj.x > WIDTH - PADDING) {
                        proj.vx *= -1;
                        proj.x = Math.max(PADDING, Math.min(WIDTH - PADDING, proj.x));
                        bounced = true;
                    }
                    if (proj.y < PADDING || proj.y > HEIGHT - PADDING) {
                        proj.vy *= -1;
                        proj.y = Math.max(PADDING, Math.min(HEIGHT - PADDING, proj.y));
                        bounced = true;
                    }
                    
                    if (bounced) {
                        proj.bounces--;
                        const speed = Math.sqrt(proj.vx * proj.vx + proj.vy * proj.vy);
                        proj.vx = (proj.vx / speed) * speed * 0.7;
                        proj.vy = (proj.vy / speed) * speed * 0.7;
                        
                        if (proj.bounces <= 0) {
                            proj.life = 0;
                            proj.active = false;
                            continue;
                        }
                    }
                    
                    let hit = false;
                    for (const char of characters) {
                        if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (char === proj.owner || char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                        
                        if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, char.x, char.y, char.radius)) {
                            const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                            showDamageText(char, result.damage, proj.owner);
                            proj.life = 0;
                            // 马八粉笔扩展：减速 / 击退 / 小爆炸 / 分裂 / 弹射 / 穿透
                            if (proj.slowOnHit > 0) {
                                char.slowTimer = Math.max(char.slowTimer || 0, proj.slowOnHit);
                            }
                            if (proj.knockback > 0) {
                                const ka = Math.atan2(char.y - proj.y, char.x - proj.x);
                                char.vx += Math.cos(ka) * proj.knockback;
                                char.vy += Math.sin(ka) * proj.knockback;
                            }
                            if (proj.boomRadius > 0) {
                                for (const other of characters) {
                                    if (!other || other === char || other === proj.owner || other.hp <= 0) continue;
                                    if (proj.owner && other.team === proj.owner.team) continue;
                                    if (Math.hypot(other.x - char.x, other.y - char.y) > proj.boomRadius + other.radius) continue;
                                    const r2 = other.takeDamage(Math.max(1, Math.round(proj.damage * 0.4)), proj.owner, floatingTexts);
                                    showDamageText(other, r2.damage, proj.owner);
                                }
                            }
                            if (proj.stormZone && proj.owner && typeof proj.owner.spawnStormZone === 'function') {
                                proj.owner.spawnStormZone(proj.x, proj.y);
                            }
                            if (proj.pierce > 0) {
                                proj.pierce--;
                                if (!proj.hitSet) proj.hitSet = [];
                                proj.hitSet.push(char);
                                continue;
                            }
                            if (proj.splitOnHit > 0 && !proj._splitDone) {
                                proj._splitDone = true;
                                for (let k = 0; k < proj.splitOnHit; k++) {
                                    const sa = Math.atan2(proj.vy, proj.vx) + (k - (proj.splitOnHit - 1) / 2) * 0.5;
                                    projectiles.push({
                                        type: 'chalk', x: proj.x, y: proj.y,
                                        vx: Math.cos(sa) * 5, vy: Math.sin(sa) * 5,
                                        damage: Math.max(1, Math.round(proj.damage * 0.5)),
                                        owner: proj.owner, radius: Math.max(2, proj.radius * 0.6),
                                        color: proj.color, active: true
                                    });
                                }
                            }
                            if (proj.bounceChance > 0 && rng() < proj.bounceChance) {
                                let best = null;
                                let bestD = 1e9;
                                for (const other of characters) {
                                    if (!other || other === char || other.hp <= 0) continue;
                                    if (proj.owner && other.team === proj.owner.team) continue;
                                    if (proj.hitSet && proj.hitSet.indexOf(other) >= 0) continue;
                                    const d = Math.hypot(other.x - proj.x, other.y - proj.y);
                                    if (d < bestD) { bestD = d; best = other; }
                                }
                                if (best) {
                                    const ba = Math.atan2(best.y - proj.y, best.x - proj.x);
                                    const spd = Math.hypot(proj.vx, proj.vy);
                                    proj.vx = Math.cos(ba) * spd;
                                    proj.vy = Math.sin(ba) * spd;
                                    if (!proj.hitSet) proj.hitSet = [];
                                    proj.hitSet.push(char);
                                    continue;
                                }
                            }

                            proj.active = false;
                            hit = true;
                            break;
                        }
                        
                        if (char.splits) {
                            for (let j = 0; j < char.splits.length; j++) {
                                const split = char.splits[j];
                                if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, split.x, split.y, char.radius * 0.7)) {
                                    // 分身只结算一次伤害，弹幕继续飞行（穿透分身）
                                    if (!split.trackingHits) split.trackingHits = [];
                                    if (!split.trackingHits.includes(proj)) {
                                        split.hp -= proj.damage;
                                        showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                        if (split.hp <= 0) {
                                            char.splits.splice(j, 1);
                                            j--;
                                            continue;
                                        }
                                        split.trackingHits.push(proj);
                                    }
                                } else if (split.trackingHits && split.trackingHits.includes(proj)) {
                                    split.trackingHits = split.trackingHits.filter(p => p !== proj);
                                }
                            }
                        }
                    }
                } else if (proj.type === 'bullet') {
                    proj.trail.push({ x: proj.x, y: proj.y });
                    if (proj.trail.length > (proj.maxTrail || 10)) {
                        proj.trail.shift();
                    }
                    
                    proj.x += proj.vx * gameSpeed * deltaTime * 60;
                    proj.y += proj.vy * gameSpeed * deltaTime * 60;
                    
                    if (proj.canBounce !== false) {
                        let bounced = false;
                        if (proj.x < PADDING || proj.x > WIDTH - PADDING) {
                            proj.vx *= -1;
                            proj.x = Math.max(PADDING, Math.min(WIDTH - PADDING, proj.x));
                            bounced = true;
                        }
                        if (proj.y < PADDING || proj.y > HEIGHT - PADDING) {
                            proj.vy *= -1;
                            proj.y = Math.max(PADDING, Math.min(HEIGHT - PADDING, proj.y));
                            bounced = true;
                        }
                        
                        if (bounced) {
                            proj.bounces--;
                            const speed = Math.sqrt(proj.vx * proj.vx + proj.vy * proj.vy);
                            proj.vx = (proj.vx / speed) * speed * 0.7;
                            proj.vy = (proj.vy / speed) * speed * 0.7;
                            
                            if (proj.bounces <= 0) {
                                proj.life = 0;
                                proj.active = false;
                                continue;
                            }
                        }
                    } else {
                        if (proj.x < PADDING || proj.x > WIDTH - PADDING ||
                            proj.y < PADDING || proj.y > HEIGHT - PADDING) {
                            proj.life = 0;
                            proj.active = false;
                            continue;
                        }
                    }
                    
                    if (!proj.currentHitTargets) proj.currentHitTargets = [];
                    
                    const stillHitting = [];
                    
                    for (const char of characters) {
                        if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (char === proj.owner || char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                        
                        const isColliding = checkCircleSquareCollision(proj.x, proj.y, proj.radius, char.x, char.y, char.radius);
                        
                        if (isColliding) {
                            stillHitting.push(char);
                            
                            if (!proj.currentHitTargets.includes(char)) {
                                const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                                showDamageText(char, result.damage, proj.owner);
                                proj.currentHitTargets.push(char);
                                proj.damage = Math.floor(proj.damage * 0.7);

                                if (proj.currentHitTargets.length >= (proj.maxPenetrate || 3)) {
                                    proj.life = 0;
                                    proj.active = false;
                                    break;
                                }
                            }
                        }
                        
                        if (char.splits) {
                            for (let j = 0; j < char.splits.length; j++) {
                                const split = char.splits[j];
                                const splitColliding = checkCircleSquareCollision(proj.x, proj.y, proj.radius, split.x, split.y, char.radius * 0.7);
                                
                                if (splitColliding) {
                                    // 分身不消耗穿透次数、也不衰减伤害：子弹必须穿透分身继续飞行
                                    if (!split.bulletHits) split.bulletHits = [];
                                    if (!split.bulletHits.includes(proj)) {
                                        split.hp -= proj.damage;
                                        showDamageText({ x: split.x, y: split.y }, proj.damage, proj.owner);
                                        if (split.hp <= 0) {
                                            char.splits.splice(j, 1);
                                            j--;
                                            continue;
                                        }
                                        split.bulletHits.push(proj);
                                    }
                                } else if (split.bulletHits && split.bulletHits.includes(proj)) {
                                    split.bulletHits = split.bulletHits.filter(p => p !== proj);
                                }
                            }
                        }
                    }
                    
                    proj.currentHitTargets = stillHitting;
                } else if (proj.type === 'spore') {
                    // 孢子弹：直线飞行、撞边界反弹、命中敌人造成伤害（可穿透分身）
                    // 不再限时消失，改为按反弹次数：撞墙累计到 maxBounces 次后消失
                    if (typeof proj.bounces !== 'number') proj.bounces = 0;
                    const maxBounces = typeof proj.maxBounces === 'number' ? proj.maxBounces : 2;
                    if (proj.bounces >= maxBounces) { proj.active = false; continue; }

                    proj.x += proj.vx * gameSpeed * deltaTime * 60;
                    proj.y += proj.vy * gameSpeed * deltaTime * 60;

                    if (proj.x < PADDING) { proj.x = PADDING; proj.vx = Math.abs(proj.vx); proj.bounces++; }
                    else if (proj.x > WIDTH - PADDING) { proj.x = WIDTH - PADDING; proj.vx = -Math.abs(proj.vx); proj.bounces++; }
                    if (proj.y < PADDING) { proj.y = PADDING; proj.vy = Math.abs(proj.vy); proj.bounces++; }
                    else if (proj.y > HEIGHT - PADDING) { proj.y = HEIGHT - PADDING; proj.vy = -Math.abs(proj.vy); proj.bounces++; }

                    if (!proj.hitTargets) proj.hitTargets = [];
                    for (const char of characters) {
                        if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                        if (char === proj.owner || char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                        if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, char.x, char.y, char.radius)
                            && !proj.hitTargets.includes(char)) {
                            const result = char.takeDamage(proj.damage, proj.owner, floatingTexts);
                            showDamageText(char, result.damage, proj.owner);
                            proj.hitTargets.push(char);
                        }
                    }
                } else if (proj.type === 'punish') {
                    proj.x += proj.vx * gameSpeed * deltaTime * 60;
                    proj.y += proj.vy * gameSpeed * deltaTime * 60;
                    proj.life -= gameSpeed * deltaTime;
                    
                    if (proj.x < PADDING || proj.x > WIDTH - PADDING ||
                        proj.y < PADDING || proj.y > HEIGHT - PADDING) {
                        proj.life = 0;
                        continue;
                    }
                    
                    if (!proj.hit) {
                        for (const char of characters) {
                            if (isHiddenTarget(char)) continue; // 隐身＝完全消失，直接命中不生效（含击退/眩晕/叠层等副作用）
                            if (char === proj.owner || char.hp <= 0 || (proj.owner && char.team === proj.owner.team)) continue;
                            
                            if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, char.x, char.y, char.radius)) {
                                char.punishTimer = 6;
                                char.punishTarget = proj.owner;
                                char.punishStartAngle = rng() * Math.PI * 2;
                                char.stunTimer = 0.5;
                                char._ctrlSource = proj.owner;
                                char.punishRunDistance = 0;
                                char.punishLastX = char.x;
                                char.punishLastY = char.y;
                                
                                floatingTexts.push({
                                    x: char.x,
                                    y: char.y - 25,
                                    text: '罚跑!',
                                    color: '#e74c3c',
                                    alpha: 1,
                                    vy: -0.5,
                                    life: 1,
                                    initialLife: 1
                                });
                                
                                proj.hit = true;
                                proj.life = 0;
                                break;
                            }
                            
                            if (char.splits) {
                                for (let j = 0; j < char.splits.length; j++) {
                                    const split = char.splits[j];
                                    if (checkCircleSquareCollision(proj.x, proj.y, proj.radius, split.x, split.y, char.radius * 0.7)) {
                                        split.punishTimer = 6;
                                        split.punishTarget = proj.owner;
                                        split.punishStartAngle = rng() * Math.PI * 2;
                                        split.punishRunDistance = 0;
                                        split.punishLastX = split.x;
                                        split.punishLastY = split.y;
                                        split.vx = 0;
                                        split.vy = 0;
                                        
                                        floatingTexts.push({
                                            x: split.x,
                                            y: split.y - 25,
                                            text: '罚跑!',
                                            color: '#e74c3c',
                                            alpha: 1,
                                            vy: -0.5,
                                            life: 1,
                                            initialLife: 1
                                        });
                                        
                                        proj.hit = true;
                                        proj.life = 0;
                                        break;
                                    }
                                }
                                if (proj.hit) break;
                            }
                        }
                    }
                } else if (proj.type === 'melee') {
                    proj.life -= gameSpeed * deltaTime;
                }
            }
            
            // 清理：命中/落地后 active 被置 false 的子弹立即移除；无 life 字段的子弹只靠 active 判定
            projectiles = projectiles.filter(p => p.active !== false && (p.life === undefined || p.life > 0));
            
            for (const char of characters) {
                if (char.clawHits) {
                    char.clawHits = char.clawHits.filter(p => projectiles.includes(p));
                }
                if (char.splits) {
                    for (const split of char.splits) {
                        if (split.chalkHits) {
                            split.chalkHits = split.chalkHits.filter(p => projectiles.includes(p));
                        }
                        if (split.pulseHits) {
                            split.pulseHits = split.pulseHits.filter(p => projectiles.includes(p));
                        }
                        if (split.clawHits) {
                            split.clawHits = split.clawHits.filter(p => projectiles.includes(p));
                        }
                        if (split.codeHits) {
                            split.codeHits = split.codeHits.filter(p => projectiles.includes(p));
                        }
                        if (split.bulletHits) {
                            split.bulletHits = split.bulletHits.filter(p => projectiles.includes(p));
                        }
                        if (split.trackingHits) {
                            split.trackingHits = split.trackingHits.filter(p => projectiles.includes(p));
                        }
                    }
                }
            }
            
            const damageNow = battleNow();
            damageTracker.forEach((record, key) => {
                if (damageNow - record.lastTime >= DAMAGE_COMBINE_THRESHOLD / gameSpeed) {
                    record.floatText.isComplete = true;
                    damageTracker.delete(key);
                }
            });
            
            for (const ft of floatingTexts) {
                if (ft.vx) ft.x += ft.vx * gameSpeed * deltaTime * 60;
                if (ft.vy) ft.y += ft.vy * gameSpeed * deltaTime * 60;
                ft.life -= gameSpeed * deltaTime;
                ft.alpha = Math.max(0, ft.life / (ft.initialLife || 1));
                
                if (ft.currentDamage !== ft.targetDamage) {
                    const diff = ft.targetDamage - ft.currentDamage;
                    ft.currentDamage += diff * 0.2;
                    ft.text = `-${Math.round(ft.currentDamage)}`;
                }
            }
            
            floatingTexts = floatingTexts.filter(ft => ft.life > 0);
            
            for (const queueEntry of nigeSpawnQueue) {
                const now = battleNow();
                const spawnInterval = queueEntry.endless ? endlessSpawnInterval() : 1000;
                if (now - queueEntry.lastSpawnTime < spawnInterval / gameSpeed) continue;
                
                const legionMembers = characters.filter(c => c.name === '尼格军团' && c.legionId === queueEntry.legionId);
                const aliveCount = legionMembers.filter(c => c.hp > 0).length;
                const baseAlive = queueEntry.endless ? 2 + nigeTeamSize : 3;
                const maxAlive = queueEntry.endless
                    ? Math.min(8, baseAlive + Math.floor(endlessStats.killed / 10))
                    : 3;
                const maxTotal = queueEntry.endless ? Infinity : 10;
                
                if (aliveCount < maxAlive && queueEntry.totalSent < maxTotal) {
                    let spawnX, spawnY;
                    let attempts = 0;
                    const maxAttempts = 50;
                    
                    do {
                        const side = Math.floor(rng() * 4);
                        switch (side) {
                            case 0:
                                spawnX = PADDING - 30;
                                spawnY = PADDING + (HEIGHT - PADDING * 2) * rng();
                                break;
                            case 1:
                                spawnX = WIDTH - PADDING + 30;
                                spawnY = PADDING + (HEIGHT - PADDING * 2) * rng();
                                break;
                            case 2:
                                spawnX = PADDING + (WIDTH - PADDING * 2) * rng();
                                spawnY = PADDING - 30;
                                break;
                            case 3:
                                spawnX = PADDING + (WIDTH - PADDING * 2) * rng();
                                spawnY = HEIGHT - PADDING + 30;
                                break;
                        }
                        attempts++;
                    } while (attempts < maxAttempts && characters.some(c => {
                        const dx = c.x - spawnX;
                        const dy = c.y - spawnY;
                        return Math.sqrt(dx * dx + dy * dy) < 80;
                    }));
                    
                    const newSoldier = new NiGeJunTuan(
                        spawnX,
                        spawnY,
                        TEAM_CONFIG[queueEntry.team].color,
                        queueEntry.team,
                        characters.length
                    );
                    newSoldier.legionId = queueEntry.legionId;
                    newSoldier.soldierIndex = queueEntry.totalSent;
                    
                    // 人数补偿是永久增益：补兵/换人的新单位也要套用。
                    // 无限尼格额外按当前难度提高新兵血量；已上场士兵不追补。
                    newSoldier._baseMaxHp = newSoldier.maxHp;
                    const hpMul = (queueEntry.hpMultiplier || 1) * (queueEntry.endless ? endlessHpMultiplier() : 1);
                    if (hpMul !== 1) {
                        newSoldier.maxHp = Math.round(newSoldier.maxHp * hpMul);
                        newSoldier.hp = newSoldier.maxHp;
                    }
                    if (queueEntry.endless) {
                        newSoldier.attackMultiplier = Math.max(
                            newSoldier.attackMultiplier || 1, endlessAttackMultiplier()
                        );
                    }
                    applyMatchHandicap(newSoldier);
                    
                    const centerX = WIDTH / 2;
                    const centerY = HEIGHT / 2;
                    const dx = centerX - spawnX;
                    const dy = centerY - spawnY;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist > 0) {
                        newSoldier.vx = (dx / dist) * newSoldier.speed;
                        newSoldier.vy = (dy / dist) * newSoldier.speed;
                    }
                    
                    normalizeVelocity(newSoldier);
                    
                    characters.push(newSoldier);
                    queueEntry.totalSent++;
                    if (queueEntry.endless) endlessStats.spawned++;
                    queueEntry.lastSpawnTime = now;
                }
            }
            
            if (currentMode === 'nigeTeam') {
                // 存活时间按模拟时间累计，跟随 gameSpeed（暂停时不累加）
                endlessStats.elapsedMs += gameSpeed * deltaTime * 1000;
                
                for (const c of characters) {
                    if (c.name === '尼格军团' && c.team === 'blue' && c.hp <= 0 && !c.countedAsKilled) {
                        c.countedAsKilled = true;
                        endlessStats.killed++;
                    }
                }
                
                updateTeamStats();
                
                if (characters.length > 0 && !characters.some(c => c.team === 'red' && c.hp > 0)) {
                    endEndless();
                }
                return;
            }
            
            // 深海遗迹：热泉持续伤害（在结算队伍血量与胜负前生效）
            if (typeof updateMapZoneDamage === 'function') updateMapZoneDamage();
            updateTeamStats();
            
            // 肉鸽生存：波次推进、强化与胜负由 rogue.js 独立结算
            if (currentMode === 'rogue' && typeof rogueUpdate === 'function') {
                rogueUpdate();
                return;
            }
            
            // 联机车轮战：先补上替补，再做胜负判定
            if (typeof updateRelayReserves === 'function') updateRelayReserves();
            
            // 合作生存：波次推进、救援与胜负判定独立结算，跳过常规全灭判负
            if (currentMode === 'online' && onlineRoomMode === 'coop' && typeof coopUpdate === 'function') {
                coopUpdate();
                return;
            }
            
            const teamsInPlay = Object.keys(matchTeams).filter(team => matchTeams[team] && matchTeams[team].length > 0);
            const activeTeams = teamsInPlay.filter(team => isTeamActive(team));
            
            // 自定义模式默认是沙盒（不自动结算），勾选「自动结算」后与其他模式一致
            if (currentMode !== 'rogue' && (currentMode !== 'asym' || asymAutoEnd) && characters.length > 0 && teamsInPlay.length > 0 && activeTeams.length <= 1) {
                if (activeTeams.length === 0) {
                    endDraw();
                } else {
                    endMatch(activeTeams[0]);
                }
            }
        }
        
