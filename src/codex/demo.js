// 图鉴技能演示：在展开详情里生成技能按钮与内嵌演示画布
function setupCodexDemo() {
    const roleByName = {};
    ROLE_LIST.forEach(function (role) { roleByName[role.name] = role.key; });

    const cards = document.querySelectorAll('.codex-card');

    function stopAllDemos() {
        document.querySelectorAll('.codex-demo-stage').forEach(function (stage) {
            stage.innerHTML = '';
            stage.hidden = true;
        });
        document.querySelectorAll('.codex-demo-chip').forEach(function (chip) {
            chip.classList.remove('active');
        });
    }

    cards.forEach(function (card, index) {
        const entry = CODEX_ENTRIES[index];
        if (!entry) return;
        const detail = card.querySelector('.codex-detail');
        if (!detail || detail.querySelector('.codex-demo')) return;

        const roleKey = roleByName[entry.name] || '';
        const scenario = (roleKey && typeof DEMO_SCENARIOS !== 'undefined') ? DEMO_SCENARIOS[roleKey] : null;
        const skills = (scenario && scenario.skills) ? scenario.skills.slice() : [];
        skills.push({ id: 'all', label: '综合演示' });

        const wrap = document.createElement('div');
        wrap.className = 'codex-demo';
        wrap.innerHTML = `
            <div class="codex-demo-head">
                <span>技能演示</span>
                <span class="codex-demo-tip">点击播放，同一时间只演示一个</span>
            </div>
            <div class="codex-demo-chips">
                ${skills.map(function (s) {
                    return `<button type="button" class="codex-demo-chip" data-skill="${s.id}">${s.label}</button>`;
                }).join('')}
            </div>
            <div class="codex-demo-stage" hidden></div>
        `;
        detail.appendChild(wrap);

        const stage = wrap.querySelector('.codex-demo-stage');

        wrap.querySelectorAll('.codex-demo-chip').forEach(function (chip) {
            chip.addEventListener('click', function () {
                if (!roleKey) return;
                stopAllDemos();
                chip.classList.add('active');
                stage.hidden = false;

                const label = chip.textContent.trim();
                const title = entry.name + ' · ' + label;
                const src = 'game.html?demo=1'
                    + '&char=' + encodeURIComponent(roleKey)
                    + '&skill=' + encodeURIComponent(chip.dataset.skill)
                    + '&title=' + encodeURIComponent(title)
                    + '&t=' + Date.now();

                stage.innerHTML = '<div class="codex-demo-loading">正在载入演示…</div>';
                const iframe = document.createElement('iframe');
                iframe.className = 'codex-demo-frame';
                iframe.title = title;
                iframe.setAttribute('loading', 'lazy');
                iframe.addEventListener('load', function () {
                    const loading = stage.querySelector('.codex-demo-loading');
                    if (loading) loading.remove();
                });
                iframe.src = src;
                stage.appendChild(iframe);
            });
        });

        // 收起卡片时停掉内嵌演示，避免后台继续运行
        const toggle = card.querySelector('.codex-toggle');
        if (toggle) {
            toggle.addEventListener('click', function () {
                setTimeout(function () {
                    if (!card.classList.contains('expanded')) {
                        stage.innerHTML = '';
                        stage.hidden = true;
                        wrap.querySelectorAll('.codex-demo-chip').forEach(function (chip) {
                            chip.classList.remove('active');
                        });
                    }
                }, 0);
            });
        }
    });
}
