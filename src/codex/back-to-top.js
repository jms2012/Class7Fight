        // 返回顶部按钮：滚动超过 320px 显示
        function setupBackToTop() {
            const btn = document.getElementById('backToTop');
            if (!btn) return;

            const sync = () => btn.classList.toggle('show', window.scrollY > 320);
            window.addEventListener('scroll', sync, { passive: true });
            btn.addEventListener('click', () => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
            sync();
        }
