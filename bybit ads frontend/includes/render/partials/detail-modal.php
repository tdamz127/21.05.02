<?php if (!defined('ABSPATH')) exit; ?>
<div class="modal-backdrop" id="ad-detail-modal">
    <div class="modal-box modal-detail-box">
        <div class="modal-header">
            <div>
                <strong>Chi tiết Ad</strong>
                <div class="muted" id="ad-detail-id" style="font-size:12.5px;"></div>
            </div>
            <div style="display:flex; gap:8px; align-items:center;">
                <button type="button" class="p2p-btn small ghost" id="ad-detail-edit">Sửa</button>
                <button type="button" class="p2p-btn small ghost" id="ad-detail-relist">Relist</button>
                <button type="button" class="p2p-btn small ghost" id="ad-detail-close">Đóng</button>
            </div>
        </div>
        <div class="modal-body modal-body-scroll">
            <div id="ad-detail-loading" class="muted">Đang tải...</div>
            <div id="ad-detail-error" class="p2p-err" style="display:none;"></div>
            <div id="ad-detail-content" style="display:none;">
                <!-- Lưới trên -->
                <div class="detail-grid detail-grid-top">
                    <div class="detail-card">
                        <div class="detail-title">Thông tin chính</div>
                        <div class="detail-row"><span>ID</span><span id="ad-d-id"></span></div>
                        <div class="detail-row"><span>Trạng thái</span><span id="ad-d-status"></span></div>
                        <div class="detail-row"><span>Loại</span><span id="ad-d-side"></span></div>
                        <div class="detail-row"><span>Coin/Tiền tệ</span><span id="ad-d-pair"></span></div>
                        <div class="detail-row"><span>Kiểu giá</span><span id="ad-d-price-type"></span></div>
                        <div class="detail-row"><span>Giá</span><span id="ad-d-price"></span></div>
                        <div class="detail-row"><span>Thời gian thanh toán</span><span id="ad-d-period"></span></div>
                        <div class="detail-row"><span>Cập nhật</span><span id="ad-d-updated"></span></div>
                        <div class="detail-row"><span>Tạo lúc</span><span id="ad-d-created"></span></div>
                    </div>
                    <div class="detail-card">
                        <div class="detail-title">Số lượng & hạn mức</div>
                        <div class="detail-row"><span>Số lượng coin</span><span id="ad-d-qty"></span></div>
                        <div class="detail-row"><span>Coin bị khóa</span><span id="ad-d-frozen"></span></div>
                        <div class="detail-row"><span>Min - Max</span><span id="ad-d-minmax"></span></div>
                        <div class="detail-row"><span>Phí sàn</span><span id="ad-d-fee"></span></div>
                    </div>
                    <div class="detail-card">
                        <div class="detail-title">Ghi chú cho khách</div>
                        <div id="ad-d-remark" class="detail-remark"></div>
                    </div>
                </div>

                <!-- Lưới dưới: 2 khung chia đôi -->
                <div class="detail-grid detail-grid-bottom">
                    <div class="detail-card">
                        <div class="detail-title" id="ad-d-tp-title">Điều kiện cho khách</div>
                        <div id="ad-d-tp" class="detail-list"></div>
                    </div>
                    <div class="detail-card">
                        <div class="detail-title">Phương thức thanh toán</div>
                        <div id="ad-d-payments" class="detail-list"></div>
                    </div>
                </div>
            </div>
        </div>
        <div class="modal-footer">
            <button class="p2p-btn small ghost" id="ad-detail-refresh" type="button">Tải lại</button>
            <span class="muted" id="ad-detail-status"></span>
        </div>
    </div>
</div>