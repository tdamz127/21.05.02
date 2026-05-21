<div class="bybit-market">
    <h3>Thị trường P2P</h3>

    <form class="bybit-market__form">
        <!-- Modified: Hidden as requested to force random account selection -->
        <div class="market-acc-box" style="display:none;">
            <div class="market-acc-box__header">
                <button type="button" class="market-acc-toggle market-filters-toggle">
                    <span class="acc-icon">👤</span>
                    <span class="acc-title">Tài khoản truy vấn dữ liệu</span>
                    <span class="acc-caret">▸</span>
                </button>
            </div>
            <div class="market-acc-box__body" style="display:none;">
                <div class="bybit-market__notice">Vui lòng chọn nhóm &amp; tài khoản trước khi tải danh sách.</div>

                <div class="bybit-market__row bybit-market__row--random">
                    <label class="bybit-market__checkbox">
                        <input type="checkbox" name="random_pick" checked />
                        <span>Chọn nhóm &amp; tài khoản ngẫu nhiên</span>
                    </label>
                </div>

                <div class="bybit-market__row bybit-market__row--accounts">
                    <label>
                        Nhóm (group)
                        <select name="group" required disabled>
                            <option value="">Đang tải...</option>
                        </select>
                    </label>
                    <label>
                        Tài khoản (account)
                        <select name="acc_idx" required disabled>
                            <option value="">Đang tải...</option>
                        </select>
                    </label>
                </div>
            </div>
        </div>

        <div class="bybit-market__row bybit-market__row--filters">
            <label>
                Coin
                <select name="tokenId" required></select>
            </label>
            <label>
                Tiền tệ
                <select name="currencyId" required></select>
            </label>

            <div class="bybit-market__side">
                <span class="bybit-market__side-label">Loại quảng cáo</span>
                <div class="bybit-market__side-switch">
                    <button type="button" data-side="0" class="market-side-btn market-side-btn--buy active">Mua</button>
                    <button type="button" data-side="1" class="market-side-btn market-side-btn--sell">Bán</button>
                    <input type="hidden" name="side" value="0" />
                </div>
            </div>

            <div class="bybit-market__action">
                <button type="submit">Tải danh sách</button>
            </div>
        </div>

        <!-- Auto-refresh controls -->
        <div class="market-autorefresh">
            <label class="market-autorefresh__label">Tự động cập nhật</label>
            <div class="market-autorefresh__controls">
                <button type="button" class="market-autorefresh__toggle">Tắt</button>
                <select class="market-autorefresh__select"></select>
                <span class="market-autorefresh__status">Tắt</span>
            </div>
        </div>
    </form>

    <div class="bybit-market__status"></div>
    <div class="bybit-market__progress" style="display:none;">
        <div class="bybit-market__progress-fill"></div>
        <div class="bybit-market__progress-text">0%</div>
    </div>

    <div class="bybit-market__list"></div>

    <div class="bybit-market__pagination">
        <button type="button" class="bybit-page-btn" data-nav="first" disabled>«</button>
        <button type="button" class="bybit-page-btn" data-nav="prev" disabled>‹</button>
        <div class="bybit-page-numbers"></div>
        <button type="button" class="bybit-page-btn" data-nav="next" disabled>›</button>
        <button type="button" class="bybit-page-btn" data-nav="last" disabled>»</button>
        <span class="bybit-page-info">Trang <span class="bybit-page-current">1</span> / <span class="bybit-page-total">?</span></span>
    </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function(){
    const toggleBtn = document.querySelector('.market-acc-toggle');
    const body = document.querySelector('.market-acc-box__body');
    const caret = document.querySelector('.market-acc-toggle .acc-caret');
    const header = document.querySelector('.market-acc-box__header');
    if (!toggleBtn || !body || !caret || !header) return;
    let collapsed = true; // default hidden
    const applyState = () => {
        if (collapsed) {
            body.style.display = 'none';
            header.classList.add('collapsed');
            caret.textContent = '▸';
        } else {
            body.style.display = 'block';
            header.classList.remove('collapsed');
            caret.textContent = '▾';
        }
    };
    applyState();
    toggleBtn.addEventListener('click', function(){
        collapsed = !collapsed;
        applyState();
    });
});
</script>