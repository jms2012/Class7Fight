        // 角色目录：生成 #codexToc 的跳转按钮
        function renderCodexToc() {
            const toc = document.getElementById('codexToc');
            if (!toc) return;

            toc.innerHTML = NORMAL_CODEX_ENTRIES.map((entry, index) => `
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
