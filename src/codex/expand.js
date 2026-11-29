        // 卡片展开/收起：默认只显示短描述与关键数值
        function setupCodexExpand() {
            document.querySelectorAll('.codex-card').forEach(card => {
                const btn = card.querySelector('.codex-toggle');
                if (!btn) return;

                btn.addEventListener('click', event => {
                    event.stopPropagation();
                    const expanded = card.classList.toggle('expanded');
                    btn.textContent = expanded ? '收起详情' : '展开详情';
                    btn.setAttribute('aria-expanded', String(expanded));
                });
            });
        }
