<?php if (!defined('ABSPATH')) exit; ?>

<!-- ADDED: CSS cho thông báo lỗi đẹp -->
<style>
    .p2p-inline-err-box {
        display: none; /* Mặc định ẩn */
        background-color: #fef2f2; /* Nền đỏ rất nhạt */
        border: 1px solid #fee2e2; /* Viền đỏ nhạt */
        color: #991b1b; /* Chữ đỏ đậm */
        font-size: 12.5px;
        font-weight: 500;
        padding: 8px 10px;
        border-radius: 6px;
        margin-top: 6px;
        align-items: flex-start;
        gap: 8px;
        line-height: 1.4;
        animation: fadeInErr 0.2s ease-out;
    }
    
    .p2p-inline-err-box svg {
        flex-shrink: 0;
        width: 16px;
        height: 16px;
        color: #f59e0b; /* Icon màu vàng cam */
        margin-top: 1px;
    }

    .p2p-inline-err-box span {
        word-break: break-word;
    }

    @keyframes fadeInErr {
        from { opacity: 0; transform: translateY(-2px); }
        to { opacity: 1; transform: translateY(0); }
    }
</style>

<div class="modal-backdrop" id="post-ad-modal">
    <div class="modal-box">
        <!-- ... (Phần Header giữ nguyên) ... -->
        <div class="modal-header">
            <div>
                <strong id="post-ad-title">Post Ad</strong>
                <div class="muted" id="post-ad-acc-info" style="font-size:12.5px;"></div>
            </div>
            <button type="button" class="p2p-btn small ghost" id="post-ad-close">Đóng</button>
        </div>

        <div class="modal-body modal-body-scroll">
            <div class="detail-grid detail-grid-top" style="grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));">
                <div class="detail-card">
                    <div class="detail-title">Thông tin chính</div>
                    <div style="display:flex; flex-direction:column; gap:12px;">
                        
                        <!-- ... (Các field Token, Fiat, Loại, Kiểu giá giữ nguyên) ... -->
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:nowrap;">
                            <label style="min-width:60px; margin:0; padding:0; height:32px; display:flex; align-items:center;">Coin</label>
                            <select class="p2p-select select-arrow" id="ad-token" style="min-height:32px; height:32px; padding:6px 8px; width:180px; margin:0;">
                                <option value="">-- Token --</option>
                            </select>
                        </div>

                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:nowrap;">
                            <label for="ad-fiat" style="min-width:60px; margin:0; padding:0; height:32px; display:flex; align-items:center;">Tiền tệ</label>
                            <select class="p2p-select select-arrow" id="ad-fiat" style="min-height:32px; height:32px; padding:6px 8px; width:180px; margin:0;">
                                <option value="">-- Fiat --</option>
                            </select>
                        </div>

                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:nowrap;">
                            <label style="min-width:60px; margin:0; padding:0; height:32px; display:flex; align-items:center;">Loại</label>
                            <div class="side-toggle" id="ad-side-toggle" style="height:32px; min-height:32px; padding:0 4px; display:flex; align-items:center; margin:0; width:180px;">
                                <button type="button" class="side-btn side-buy active" data-value="0" style="padding:0 12px; height:28px; display:flex; align-items:center; justify-content:center; flex:1;">Buy</button>
                                <button type="button" class="side-btn side-sell" data-value="1" style="padding:0 12px; height:28px; display:flex; align-items:center; justify-content:center; flex:1;">Sell</button>
                            </div>
                            <select class="p2p-select select-arrow" id="ad-side" style="display:none;">
                                <option value="0">Buy</option><option value="1">Sell</option>
                            </select>
                        </div>

                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:nowrap;">
                            <label style="min-width:60px; margin:0; padding:0; height:32px; display:flex; align-items:center;">Kiểu giá</label>
                            <div class="p2p-input" style="background:#f3f4f6; cursor:not-allowed; min-height:32px; height:32px; padding:0 8px; width:180px; display:flex; align-items:center; margin:0;">Price fixed</div>
                        </div>

                        <!-- MODIFIED: Field Giá -->
                        <div style="display:flex; align-items:flex-start; gap:8px; flex-wrap:nowrap;">
                            <label for="ad-price" style="min-width:60px; margin:0; padding:0; height:32px; display:flex; align-items:center;">Giá</label>
                            <div style="display:flex; flex-direction:column; width:100%;">
                                <div style="display:flex; align-items:center; gap:6px; height:32px;">
                                    <input class="p2p-input" id="ad-price" placeholder="Price" style="min-height:32px; height:32px; padding:6px 8px; width:180px; margin:0;">
                                    <span class="unit-inline unit-price muted" style="display:flex; align-items:center; height:32px;"></span>
                                </div>
                                <!-- Error Box -->
                                <div id="err-msg-ad-price" class="p2p-inline-err-box">
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                                    </svg>
                                    <span class="err-text"></span>
                                </div>
                            </div>
                        </div>

                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:nowrap;">
                            <label for="ad-pay-period" style="min-width:60px; margin:0; padding:0; height:32px; display:flex; align-items:center;">Thời gian thanh toán</label>
                            <select class="p2p-select select-arrow" id="ad-pay-period" style="min-height:32px; height:32px; padding:6px 8px; width:180px; margin:0;">
                                <option value="">-- Chọn --</option>
                                <option value="15">15 phút</option>
                                <option value="30">30 phút</option>
                            </select>
                        </div>
                    </div>
                </div>

                <div class="detail-card">
                    <div class="detail-title">Số lượng & hạn mức</div>
                    <div style="display:flex; flex-direction:column; gap:12px;">
                        
                        <!-- MODIFIED: Block Số lượng coin -->
                        <div>
                            <div style="display:flex; align-items:flex-start; gap:8px; flex-wrap:nowrap; margin-bottom: 4px;">
                                <label for="ad-quantity" style="min-width:80px; margin:0; padding:0; height:32px; display:flex; align-items:center;">Số lượng coin</label>
                                <div style="display:flex; flex-direction:column; width:100%;">
                                    <div style="display:flex; align-items:center; gap:6px; height:32px;">
                                        <input class="p2p-input" id="ad-quantity" placeholder="Quantity token" style="min-height:32px; height:32px; padding:6px 8px; width:140px; margin:0;">
                                        <span class="unit-inline unit-qty muted" style="display:flex; align-items:center; height:32px;"></span>
                                    </div>
                                    <div id="sell-balance-container" style="display:none; font-size:13px; color:#6b7280; align-items:center; gap:8px; min-height: 24px; margin-top:4px;"></div>
                                    <!-- Error Box -->
                                    <div id="err-msg-ad-quantity" class="p2p-inline-err-box">
                                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                                            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                                        </svg>
                                        <span class="err-text"></span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- MODIFIED: Block Min -->
                        <div style="display:flex; align-items:flex-start; gap:8px; flex-wrap:nowrap;">
                            <label for="ad-min" style="min-width:80px; margin:0; padding:0; height:32px; display:flex; align-items:center;">Số tiền tối thiểu</label>
                            <div style="display:flex; flex-direction:column; width:100%;">
                                <div style="display:flex; align-items:center; gap:6px; height:32px;">
                                    <input class="p2p-input" id="ad-min" placeholder="Min amount fiat" style="min-height:32px; height:32px; padding:6px 8px; width:140px; margin:0;">
                                    <span class="unit-inline unit-min muted" style="display:flex; align-items:center; height:32px;"></span>
                                </div>
                                <!-- Error Box -->
                                <div id="err-msg-ad-min" class="p2p-inline-err-box">
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                                    </svg>
                                    <span class="err-text"></span>
                                </div>
                            </div>
                        </div>

                        <!-- MODIFIED: Block Max -->
                        <div style="display:flex; align-items:flex-start; gap:8px; flex-wrap:nowrap;">
                            <label for="ad-max" style="min-width:80px; margin:0; padding:0; height:32px; display:flex; align-items:center;">Số tiền tối đa</label>
                            <div style="display:flex; flex-direction:column; width:100%;">
                                <div style="display:flex; align-items:center; gap:6px; height:32px;">
                                    <input class="p2p-input" id="ad-max" placeholder="Max amount fiat" style="min-height:32px; height:32px; padding:6px 8px; width:140px; margin:0;">
                                    <span class="unit-inline unit-max muted" style="display:flex; align-items:center; height:32px;"></span>
                                </div>
                                <!-- Error Box -->
                                <div id="err-msg-ad-max" class="p2p-inline-err-box">
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                                    </svg>
                                    <span class="err-text"></span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="detail-card note-card">
                    <div class="detail-title">Ghi chú cho khách</div>
                    <textarea class="p2p-input" rows="3" id="ad-remark" placeholder="Remark (tối đa 900 ký tự)"></textarea>
                </div>
            </div>

            <div class="detail-grid detail-grid-bottom">
                <!-- ... (Giữ nguyên phần Điều kiện cho khách và Footer) ... -->
                <div class="detail-card">
                    <div class="detail-title">Điều kiện cho khách</div>
                    <div class="req-rows">
                        <div class="req-row"><label><input type="checkbox" id="tp-isKyc" value="1" checked disabled> <span>Đối tác đã xác minh danh tính</span></label></div>
                        <div class="req-row"><label><input type="checkbox" id="tp-isEmail" value="1"> <span>Đã xác minh email</span></label></div>
                        <div class="req-row"><label><input type="checkbox" id="tp-isMobile" value="1"> <span>Đã Liên Kết Số Điện Thoại Di Động</span></label></div>
                        <div class="req-row"><label><input type="checkbox" id="tp-hasUnPostAd" value="1"> <span>Không Giao Dịch Với Nhà Quảng Cáo Khác</span></label></div>

                        <div class="req-row" style="align-items:center; gap:8px; flex-wrap:wrap;">
                            <label style="margin:0;"><input type="checkbox" id="tp-hasRegisterTime" value="1"> <span>Số ngày Tài khoản được đăng ký ≥</span></label>
                            <select class="p2p-select select-arrow req-input" id="tp-registerTimeThreshold" style="width:90px; min-height:32px; padding:0 24px 0 8px; appearance:auto; -webkit-appearance:auto; background-image:none;">
                                <option value="">--</option>
                                <option value="15">15</option>
                                <option value="30">30</option>
                                <option value="90">90</option>
                                <option value="180">180</option>
                            </select>
                        </div>

                        <div class="req-row" style="align-items:center; gap:8px; flex-wrap:wrap;">
                            <label style="margin:0;"><input type="checkbox" id="tp-hasOrderFinishNumberDay30" value="1"> <span>Số đơn Đã Hoàn Thành trong 30 ngày ≥</span></label>
                            <select class="p2p-select select-arrow req-input" id="tp-orderFinishNumberDay30" style="width:90px; min-height:32px; padding:0 24px 0 8px; appearance:auto; -webkit-appearance:auto; background-image:none;">
                                <option value="">--</option>
                                <option value="5">5</option>
                                <option value="10">10</option>
                                <option value="40">40</option>
                                <option value="60">60</option>
                            </select>
                        </div>

                        <div class="req-row" style="align-items:center; gap:8px; flex-wrap:wrap;">
                            <label style="margin:0;"><input type="checkbox" id="tp-hasCompleteRateDay30" value="1"> <span>Tỷ Lệ Hoàn Thành Trong 30 Ngày ≥</span></label>
                            <select class="p2p-select select-arrow req-input" id="tp-completeRateDay30" style="width:90px; min-height:32px; padding:0 24px 0 8px; appearance:auto; -webkit-appearance:auto; background-image:none;">
                                <option value="">--</option>
                                <option value="50">50%</option>
                                <option value="85">85%</option>
                                <option value="90">90%</option>
                                <option value="95">95%</option>
                            </select>
                        </div>

                        <div class="req-row" style="align-items:center; gap:8px; flex-wrap:wrap;">
                            <label style="margin:0;"><input type="checkbox" id="tp-hasNationalLimit" value="1"> <span>Chỉ giao dịch với người dùng đến từ các quốc gia nhất định</span></label>
                            <input class="p2p-input req-input" id="tp-nationalLimit" placeholder="VD: VNM" style="min-height:32px; padding:6px 8px; width:100px;">
                        </div>
                    </div>
                </div>

                <div class="detail-card">
                    <div class="detail-title">Phương thức thanh toán (Chọn tối đa 5)</div>
                    <div id="ad-payment-list" style="margin-top:6px; max-height:220px; overflow:auto;"></div>
                </div>
            </div>
        </div>
        <div class="modal-footer">
            <button class="p2p-btn small" id="btn-post-ad" type="button" style="padding:8px 12px; min-height:32px;">Post Ad</button>
            <button class="p2p-btn small ghost" id="btn-update-ad" type="button" style="display:none; padding:8px 12px; min-height:32px;">Lưu thay đổi</button>
            <button class="p2p-btn small ghost" id="btn-relist-ad" type="button" style="display:none; padding:8px 12px; min-height:32px;">Relist</button>
            <span class="muted" id="post-ad-status-modal" style="font-size:12.5px;"></span>
        </div>
    </div>
</div>