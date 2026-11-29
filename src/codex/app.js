        // 图鉴页入口：初始化渲染、目录、标签与返回顶部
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

        function initCodexPage() {
            renderCodex();
            renderCodexToc();
            setupCodexExpand();
            setupCodexDemo();
            switchTab('codex');
            setupBackToTop();
        }

        initCodexPage();
