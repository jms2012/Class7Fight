// 主循环 gameLoop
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
                accumulator += Math.min(frameMs, 100) * playbackSpeed;
                let steps = 0;
                while (accumulator >= FIXED_STEP_MS && steps < MAX_STEPS_PER_FRAME) {
                    battleStep++;
                    update();                             // deltaTime 恒为 1/60
                    accumulator -= FIXED_STEP_MS;
                    steps++;
                    if (gameOver) break;
                }
                if (steps >= MAX_STEPS_PER_FRAME) accumulator = 0;  // 丢弃积压
            }
            draw();
            requestAnimationFrame(gameLoop);
        }
        
