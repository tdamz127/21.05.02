<?php if (!defined('ABSPATH')) exit; ?>

<!-- CSS: Tùy chỉnh mũi tên dropdown và chiều cao -->
<style>
    select#group-select {
        -webkit-appearance: none !important;
        -moz-appearance: none !important;
        appearance: none !important;
        
        background-image: url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23333' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e") !important;
        background-repeat: no-repeat !important;
        background-position: right 10px center !important;
        background-size: 16px !important;
        
        padding-right: 35px !important; 
        padding-left: 10px !important;
        height: 40px !important; 
        line-height: 1.5 !important;
        border: 1px solid #ccc !important;
        border-radius: 4px !important;
        background-color: #fff !important;
        color: #333 !important;
        cursor: pointer !important;
        box-shadow: none !important;
    }

    select#group-select:hover,
    select#group-select:focus {
        border-color: #0073aa !important;
        outline: none !important;
    }

    select#group-select::-ms-expand {
        display: none;
    }
</style>

<div class="p2p-wrap" id="bybit-ads-app">
    <h2 class="p2p-title">Quảng cáo của tài khoản</h2>

    <div class="p2p-section">
        <!-- HÀNG 1: CHỌN NHÓM & LÀM MỚI -->
        <div class="p2p-row" style="display: flex; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 8px;">
                <label for="group-select" style="white-space: nowrap; margin-bottom: 0;"><strong>Nhóm tài khoản:</strong></label>
                <select id="group-select" class="p2p-select select-arrow" style="width: auto; min-width: 150px; max-width: 200px;">
                    <option value="">Đang tải nhóm...</option>
                </select>
            </div>

            <button class="p2p-btn small ghost btn-equal" type="button" id="btn-refresh-lists" 
                    style="white-space: nowrap; height: 40px; display: inline-flex; align-items: center; justify-content: center; padding: 0 15px;">
                Làm mới danh sách
            </button>

            <span class="muted" style="font-size: 13px; line-height: 1.2;">
                Danh sách nhóm/tài khoản được lưu 24h. Nếu thấy chưa đúng, bấm “Làm mới danh sách”.
            </span>
        </div>

        <!-- HÀNG 2: DANH SÁCH TÀI KHOẢN -->
        <div class="p2p-row" id="acc-row">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                <strong>Danh sách tài khoản:</strong>
                <button class="p2p-btn small ghost btn-equal" type="button" id="btn-select-all">Chọn tất cả</button>
                <button class="p2p-btn small ghost btn-equal" type="button" id="btn-deselect-all">Bỏ chọn tất cả</button>
            </div>
            <div class="p2p-acc-list" id="acc-list"></div>
        </div>
    </div>

    <div class="p2p-section">
        <!-- HÀNG 3: NÚT TẢI -->
        <div class="p2p-row" style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:15px;">
            <button class="p2p-btn btn-equal" id="btn-run-ads" type="button">Tải danh sách quảng cáo</button>
            <!-- Đã xóa nút Đăng quảng cáo ở đây -->
            <span id="run-status-ads" class="muted"></span>
        </div>

        <!-- HÀNG 4: BỘ LỌC (ẨN MẶC ĐỊNH) -->
        <div id="ads-filter-container" style="display: none;">
            <div class="p2p-row" style="margin-bottom:6px;">
                <strong>Bộ lọc</strong>
            </div>
            <div class="p2p-row" style="display:flex; gap:10px; flex-wrap:wrap; margin-top:0;">
                <div>
                    <label>Trạng thái:</label>
                    <select id="ads-status" class="p2p-select ads-filter-input select-arrow" style="width:160px;">
                        <option value="">Tất cả</option>
                        <option value="10">Online</option>
                        <option value="20">Offline</option>
                        <option value="30">Completed</option>
                    </select>
                </div>
                <div>
                    <label>Loại:</label>
                    <select id="ads-side" class="p2p-select ads-filter-input select-arrow" style="width:160px;">
                        <option value="">Tất cả</option>
                        <option value="0">Buy</option>
                        <option value="1">Sell</option>
                    </select>
                </div>
                <div>
                    <label>Tiền tệ:</label>
                    <select id="ads-fiat" class="p2p-select ads-filter-input select-arrow" style="width:160px;">
                        <option value="">Tất cả</option>
                    </select>
                </div>
                <div>
                    <label>Tài khoản:</label>
                    <select id="ads-acc" class="p2p-select ads-filter-input select-arrow" style="width:200px;">
                        <option value="">Tất cả</option>
                    </select>
                </div>
                <div>
                    <label>Thời gian cập nhật:</label>
                    <select id="ads-updated" class="p2p-select ads-filter-input select-arrow" style="width:160px;">
                        <option value="">Tất cả</option>
                        <option value="1">24 giờ gần nhất</option>
                        <option value="3">3 ngày gần nhất</option>
                        <option value="7">7 ngày gần nhất</option>
                        <option value="14">14 ngày gần nhất</option>
                    </select>
                </div>
                <div>
                    <label>ID ad:</label>
                    <input type="text" id="ads-itemid" class="p2p-input ads-filter-input" style="width:180px;" placeholder="Nhập ad id cần tìm">
                </div>
            </div>
        </div>
        
        <div class="p2p-table-container">
            <div id="result-area-ads"></div>
        </div>
        <div class="p2p-err" id="error-area-ads"></div>
    </div>
</div>