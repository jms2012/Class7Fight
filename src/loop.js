// 主循环 gameLoop
        const BACKGROUND_TICK_MS = 16;
        // 后台补帧上限：Worker 被系统降频时，用更大的时间窗把落下的模拟补回来
        const BACKGROUND_MAX_FRAME_MS = 20000;
        const BACKGROUND_MAX_STEPS = 1200;
        const backgroundTickHandlers = [];
        let backgroundTicker = null;
        let backgroundTickerUrl = '';

        function advanceSimulation(frameMs, maxFrameMs, maxSteps) {
            accumulator += Math.min(frameMs, maxFrameMs) * playbackSpeed;
            let steps = 0;
            while (accumulator >= FIXED_STEP_MS && steps < maxSteps) {
                battleStep++;
                update();                             // deltaTime 恒为 1/60
                accumulator -= FIXED_STEP_MS;
                steps++;
                if (gameOver) break;
            }
            if (steps >= maxSteps) accumulator = 0;  // 丢弃积压
        }

        function gameLoop(currentTime) {
            if (typeof currentTime !== 'number') {
                // 兼容直接调用 gameLoop()（无 rAF 时间戳）
                requestAnimationFrame(gameLoop);
                return;
            }
            if (lastTime === 0) lastTime = currentTime;   // 首帧吃掉时间戳，不补步
            const frameMs = currentTime - lastTime;
            lastTime = currentTime;

            if (gameOver) {
                // 对局结束：不再推进模拟，也不再重绘，画面保持最后一帧
                requestAnimationFrame(gameLoop);
                return;
            }

            if (!isPaused && !gameOver && !silentSimulation) {
                advanceSimulation(frameMs, 100, MAX_STEPS_PER_FRAME);
            }
            if (!document.hidden) draw();
            requestAnimationFrame(gameLoop);
        }

        // ===== 后台驱动 =====
        // 标签页隐藏时浏览器会暂停 requestAnimationFrame，并把 setTimeout 节流到约 1 秒。
        // 这里用 Web Worker 的定时器继续驱动模拟与自动测试；切回前台时画面直接呈现最新状态。
        function ensureBackgroundTicker() {
            if (backgroundTicker) return backgroundTicker;
            try {
                const source = 'let timer=null;onmessage=function(e){'
                    + 'if(e.data==="start"){if(timer)return;timer=setInterval(function(){postMessage("tick")},'
                    + BACKGROUND_TICK_MS + ')}'
                    + 'else if(e.data==="stop"){if(timer){clearInterval(timer);timer=null}}};';
                backgroundTickerUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
                backgroundTicker = new Worker(backgroundTickerUrl);
                backgroundTicker.onmessage = function () {
                    if (document.hidden) backgroundTick();
                };
            } catch (e) {
                // 浏览器不允许 Worker 时退回前台 rAF，不影响正常游戏
                backgroundTicker = null;
            }
            return backgroundTicker;
        }

        function addBackgroundTickHandler(fn) {
            if (backgroundTickHandlers.indexOf(fn) === -1) backgroundTickHandlers.push(fn);
        }

        function hasBackgroundTicker() {
            return !!ensureBackgroundTicker();
        }

        function backgroundTick() {
            // 自动测试有独立的同步模拟，此时不能再推进主模拟
            if (!silentSimulation && !isPaused && !gameOver && characters.length > 0) {
                const now = performance.now();
                const frameMs = lastTime > 0 ? now - lastTime : BACKGROUND_TICK_MS;
                lastTime = now;
                advanceSimulation(frameMs, BACKGROUND_MAX_FRAME_MS, BACKGROUND_MAX_STEPS);
            }
            for (let i = 0; i < backgroundTickHandlers.length; i++) {
                try {
                    backgroundTickHandlers[i]();
                } catch (e) { /* 单个后台任务失败不应中断主循环 */ }
            }
        }

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                lastTime = performance.now();
                const worker = ensureBackgroundTicker();
                if (worker) worker.postMessage('start');
            } else {
                if (backgroundTicker) backgroundTicker.postMessage('stop');
                lastTime = 0;   // 回到前台后从当前时刻重新计时，避免一次性补帧
            }
        });

        // 自动测试的分片在后台同样由 Worker tick 驱动（autotest.js 先于本文件加载）
        addBackgroundTickHandler(function () {
            if (document.hidden && typeof autoTestState !== 'undefined'
                && autoTestState && !autoTestState.done && typeof runAutoTestChunk === 'function') {
                runAutoTestChunk();
            }
        });

