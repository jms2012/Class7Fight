        // 图鉴卡片渲染：只负责生成 #codexGrid 内容
        function renderCodex() {
            const grid = document.getElementById('codexGrid');
            document.getElementById('codexCount').textContent = NORMAL_CODEX_ENTRIES.length;
            grid.innerHTML = NORMAL_CODEX_ENTRIES.map((entry, index) => {
                const stats = entry.stats.map(stat => `
                    <span class="stat-chip">${stat.label}<b>${stat.value}</b></span>
                `).join('');

                const blocks = entry.blocks.map(block => {
                    if (block.items) {
                        return `
                            <div class="block">
                                <span class="block-title">${block.title}</span>
                                <ul class="block-list">
                                    ${block.items.map(item => `<li><strong>${item.name}</strong>${item.detail}</li>`).join('')}
                                </ul>
                            </div>
                        `;
                    }
                    return `
                        <div class="block">
                            <span class="block-title">${block.title}</span>
                            <p class="block-text">${block.text}</p>
                        </div>
                    `;
                }).join('');

                const keyNums = entry.keyNums.map(num => `<span class="key-num">${num}</span>`).join('');

                return `
                    <article class="codex-card tone-${entry.tone}" id="codex-card-${index}">
                        <div class="codex-top">
                            <div class="avatar">${entry.icon}</div>
                            <div class="codex-title">
                                <div class="codex-name">${entry.name}</div>
                                <span class="role-tag">${entry.role}</span>
                            </div>
                            <button type="button" class="codex-toggle" aria-expanded="false">展开详情</button>
                        </div>
                        <p class="summary">${entry.summary}</p>
                        <div class="stat-row">${stats}</div>
                        <div class="codex-detail">
                            ${blocks}
                            <div class="key-nums">${keyNums}</div>
                        </div>
                    </article>
                `;
            }).join('');
        }
