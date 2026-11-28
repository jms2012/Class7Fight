        function renderCodex() {
            const grid = document.getElementById('codexGrid');
            document.getElementById('codexCount').textContent = CODEX_ENTRIES.length;
            grid.innerHTML = CODEX_ENTRIES.map((entry, index) => {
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
                            <div>
                                <div class="codex-name">${entry.name}</div>
                                <span class="role-tag">${entry.role}</span>
                            </div>
                        </div>
                        <p class="summary">${entry.summary}</p>
                        <div class="stat-row">${stats}</div>
                        ${blocks}
                        <div class="key-nums">${keyNums}</div>
                    </article>
                `;
            }).join('');

            const toc = document.getElementById('codexToc');
            if (toc) {
                toc.innerHTML = CODEX_ENTRIES.map((entry, index) => `
                    <button type="button" class="toc-chip" data-target="codex-card-${index}">${entry.name}</button>
                `).join('');
                toc.querySelectorAll('.toc-chip').forEach(chip => {
                    chip.addEventListener('click', () => {
                        const target = document.getElementById(chip.dataset.target);
                        if (!target) return;
                        toc.querySelectorAll('.toc-chip').forEach(c => c.classList.remove('active'));
                        chip.classList.add('active');
                        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });
                });
            }
        }

        function switchTab(tab) {
            document.querySelectorAll('.tab-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.tab === tab);
            });
            document.getElementById('codexPanel').classList.add('active');

            try {
                history.replaceState(null, '', '#codex');
            } catch (e) {
                // 某些本地 file:// 环境可能不允许修改 history，忽略即可
            }
        }

        renderCodex();
        switchTab('codex');

        (function setupBackToTop() {
            const btn = document.getElementById('backToTop');
            if (!btn) return;
            const sync = () => btn.classList.toggle('show', window.scrollY > 320);
            window.addEventListener('scroll', sync, { passive: true });
            btn.addEventListener('click', () => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
            sync();
        })();
    