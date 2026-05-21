<?php
if (!defined('ABSPATH')) exit;

class Bybit_Ads_Render_Post {
    private static $api;
    private static $ajax;
    private static $creds;

    public static function init() {
        self::$api  = new Bybit_Ads_API();
        self::$creds = new Bybit_Ads_Creds_Loader();
        self::$ajax = new Bybit_Ads_Ajax(self::$api, self::$creds);
        add_action('wp_enqueue_scripts', [__CLASS__, 'enqueue_assets']);
        add_shortcode('bybit_ads_post', [__CLASS__, 'render_shortcode']);
    }

    public static function enqueue_assets() {
        wp_enqueue_script('jquery');
        wp_register_style('bybit-ads-css-base', BYBIT_ADS_FRONTEND_URL . 'assets/css/layout-base.css', [], BYBIT_ADS_FRONTEND_VERSION);
        wp_register_style('bybit-ads-css-components', BYBIT_ADS_FRONTEND_URL . 'assets/css/components.css', [], BYBIT_ADS_FRONTEND_VERSION);
        wp_register_style('bybit-ads-css', BYBIT_ADS_FRONTEND_URL . 'assets/css/frontend.css', ['bybit-ads-css-base','bybit-ads-css-components'], BYBIT_ADS_FRONTEND_VERSION);

        // JS đã tách nhỏ: post-main, post-form, post-payments
        wp_register_script('bybit-ads-post-main', BYBIT_ADS_FRONTEND_URL . 'assets/js/post/post-main.js', ['jquery'], BYBIT_ADS_FRONTEND_VERSION, true);
        wp_register_script('bybit-ads-post-form', BYBIT_ADS_FRONTEND_URL . 'assets/js/post/post-form.js', ['jquery','bybit-ads-post-main'], BYBIT_ADS_FRONTEND_VERSION, true);
        wp_register_script('bybit-ads-post-pay',  BYBIT_ADS_FRONTEND_URL . 'assets/js/post/post-payments.js', ['jquery','bybit-ads-post-main'], BYBIT_ADS_FRONTEND_VERSION, true);

        $groups = [];
        $initial_accounts = [];
        
        // --- SỬA ĐỔI: Dùng list_user_groups thay vì list_groups để check quyền ---
        $prefetched_groups = self::$creds->list_user_groups(get_current_user_id());
        
        if (empty($prefetched_groups['error'])) {
            $raw_groups = $prefetched_groups['data'];
            
            // --- LOGIC SẮP XẾP (Copy từ class-render-ads.php) ---
            if (!empty($raw_groups)) {
                $usdt = [];
                $others = [];
                
                foreach ($raw_groups as $g) {
                    // Tách riêng usdt-vnd để đưa xuống cuối
                    if ($g === 'usdt-vnd') {
                        $usdt[] = $g;
                    } else {
                        $others[] = $g;
                    }
                }
                
                // Sử dụng natsort để sắp xếp tự nhiên: bb1, bb2, ..., bb10
                natsort($others);
                
                // Gộp lại: Nhóm thường (đã sort) + usdt-vnd
                $groups = array_merge($others, $usdt);
                
                // Lấy tài khoản của nhóm đầu tiên (nếu có)
                if (!empty($groups)) {
                    $first = $groups[0];
                    $accs = self::$creds->list_accounts($first);
                    if (empty($accs['error'])) {
                        $initial_accounts[$first] = array_map(fn($a)=>['idx'=>$a['idx'],'name'=>$a['name']], $accs['data']);
                    }
                }
            }
        }

        $payment_durations = method_exists('Bybit_Ads_Admin', 'get_payment_durations')
            ? Bybit_Ads_Admin::get_payment_durations()
            : [];

        wp_localize_script('bybit-ads-post-main', 'BYBIT_ADS_FRONTEND', [
            'ajaxUrl' => admin_url('admin-ajax.php'),
            'fiatList' => Bybit_Ads_Admin::get_fiats(),
            'tokenList'=> Bybit_Ads_Admin::get_tokens(),
            'paymentDurations' => $payment_durations,
            'initialGroups' => $groups,
            'initialAccounts' => $initial_accounts,
        ]);
        wp_enqueue_style('bybit-ads-css');
        wp_enqueue_script('bybit-ads-post-main');
        wp_enqueue_script('bybit-ads-post-form');
        wp_enqueue_script('bybit-ads-post-pay');
    }

    public static function render_shortcode() {
        if (!is_user_logged_in()) return '<p>Cần đăng nhập.</p>';
        ob_start(); ?>
        <style>
        /* Chỉ áp dụng cho trang Post Ad */
        #bybit-ads-post .side-toggle-post {
            display:flex;
            align-items:center;
            justify-content:center;
            box-sizing:border-box;
            background:#f5f7fa;
            border:1px solid #e5e7eb;
            border-radius:8px;
            padding:0 4px !important;
            gap:4px;
            height:36px !important;
            min-height:36px !important;
            box-shadow:none;
            margin-top:0 !important;
            row-gap:0; column-gap:4px;
            width:100%; /* SỬA: Full width cho đẹp trong layout inline */
        }
        #bybit-ads-post .side-btn-pill {
            display:flex;
            align-items:center;
            justify-content:center;
            min-width:68px;
            height:28px;
            line-height:28px;
            border:none;
            border-radius:6px;
            background:transparent;
            color:#6b7280;
            font-weight:700;
            letter-spacing:0.2px;
            padding:0 10px;
            transition:all 0.12s ease;
            margin:0;
            flex:1; /* SỬA: Chia đều 2 nút */
        }
        #bybit-ads-post .side-btn-pill.active.side-buy { background:#43c38c; color:#fff; }
        #bybit-ads-post .side-btn-pill.active.side-sell { background:#ef4444; color:#fff; }
        #bybit-ads-post .side-btn-pill:focus { outline:none; }

        #bybit-ads-post .balance-available { color:#10b981; font-weight:600; margin-top:4px; }
        #bybit-ads-post .balance-available.error { color:#ef4444; }

        /* Style disable nút Post Ad */
        #bybit-ads-post #btn-post-ad.btn-disabled,
        #bybit-ads-post #btn-post-ad:disabled {
            opacity: 0.55;
            cursor: not-allowed;
            pointer-events: none;
        }

        /* Form row system */
        #bybit-ads-post .form-card { padding:10px !important; }
        #bybit-ads-post .form-stack { display:flex; flex-direction:column; gap:16px; }
        #bybit-ads-post .form-row {
            display:flex;
            align-items:center;
            gap:12px;
            flex-wrap:wrap;
        }
        
        /* Default label styles (cho phần Số lượng & hạn mức - giữ nguyên) */
        #bybit-ads-post .form-row label {
            margin:0;
            min-width:130px; 
            display:flex;
            align-items:center;
            min-height:36px;
            height:36px;
            font-weight:600;
            line-height: 1;
            padding: 0;
        }

        /* Default field box styles (cho phần Số lượng & hạn mức - giữ nguyên) */
        #bybit-ads-post .form-row .field-box { flex:0 0 auto; width:200px; }
        #bybit-ads-post .form-row .field-box-small { flex:0 0 auto; width:160px; }
        #bybit-ads-post .form-row .field-box-narrow { flex:0 0 auto; width:170px; }
        #bybit-ads-post .form-row .field-box-narrow.quantity-box { width:185px; } 

        /* --- SỬA: STYLE RIÊNG CHO CÁC DÒNG "INLINE" (Thông tin chính) --- */
        #bybit-ads-post .form-row.inline-row {
            flex-wrap: nowrap; /* Bắt buộc cùng dòng */
            gap: 8px;          /* Khoảng cách nhỏ hơn */
        }
        #bybit-ads-post .form-row.inline-row label {
            min-width: 90px;   /* Label nhỏ hơn */
            white-space: normal;
            line-height: 1.2;
        }
        #bybit-ads-post .form-row.inline-row .field-box,
        #bybit-ads-post .form-row.inline-row .field-box-small {
            flex: 1;           /* Tự động co giãn */
            width: auto;       /* Bỏ width cố định */
            min-width: 0;      /* Cho phép co nhỏ tối đa */
        }
        /* --- HẾT PHẦN SỬA --- */
        
        #bybit-ads-post .form-row .field-box input,
        #bybit-ads-post .form-row .field-box select,
        #bybit-ads-post .form-row .field-box-small select,
        #bybit-ads-post .form-row .field-box-narrow input,
        #bybit-ads-post .p2p-input.fixed-height {
            width:100%;
            min-height:36px !important;
            height:36px !important;
            padding:0 8px;
            box-sizing:border-box;
            display: flex;
            align-items: center;
            margin: 0;
            line-height: 34px;
        }
        
        /* Riêng cho div "Price fixed" */
        #bybit-ads-post .form-row .field-box .p2p-input {
             min-height:36px !important;
             height:36px !important;
             display: flex;
             align-items: center;
        }

        /* Select Arrow Style */
        #bybit-ads-post .p2p-select.select-arrow {
            appearance: none;
            -moz-appearance: none;
            -webkit-appearance: none;
            background-color: #fff;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%236b7280' d='M6 8.825L1.175 4 2.238 2.938 6 6.7 9.763 2.938 10.825 4z'/%3E%3C/svg%3E");
            background-repeat: no-repeat;
            background-position: right 10px center;
            background-size: 12px 12px;
            padding-right: 30px !important;
            cursor: pointer;
        }

        /* Input + suffix trên cùng một dòng */
        #bybit-ads-post .input-suffix {
            display:flex;
            align-items:center;
            gap:8px;
            height: 36px !important;
        }
        #bybit-ads-post .input-suffix input {
            flex:1 1 auto;
            height: 36px !important;
            min-height: 36px !important;
        }
        #bybit-ads-post .input-suffix .suffix {
            flex:0 0 auto;
            white-space:nowrap;
            font-weight:700;
            color:#4b5563;
            font-size:12px; 
            height: 36px;
            display: flex;
            align-items: center;
        }

        /* Ghi chú full chiều cao card */
        #bybit-ads-post .note-card {
            display:flex;
            flex-direction:column;
            height:100%;
        }
        #bybit-ads-post .note-card textarea {
            flex:1 1 auto;
            min-height:240px;
            resize:vertical;
        }

        /* Số dư Funding */
        #ad-qty-balance { font-size:13px; }

        /* --- STYLING ERROR MESSAGES --- */
        #bybit-ads-post .p2p-err {
            color: #d32f2f;
            font-size: 12.5px;
            font-weight: 500;
            margin-top: 5px;
            display: flex;
            align-items: flex-start;
            gap: 5px;
            background-color: #fef2f2;
            padding: 6px 8px;
            border-radius: 6px;
            border-left: 3px solid #ef4444;
            line-height: 1.4;
        }
        #bybit-ads-post .p2p-err::before {
            content: "⚠️";
            font-size: 12px;
            color: #ef4444;
            flex-shrink: 0;
            margin-top: 1px;
        }
        #bybit-ads-post .p2p-err:empty {
            display: none;
            padding: 0;
            border: none;
        }

        /* --- STYLE CHO ĐIỀU KIỆN KHÁCH (REQ ROWS) --- */
        #bybit-ads-post .req-rows {
            display: flex;
            flex-direction: column;
            gap: 4px; 
        }
        #bybit-ads-post .req-row {
            display: flex;
            align-items: center; 
            gap: 10px; 
            min-height: 36px; 
        }
        #bybit-ads-post .req-row label {
            display: flex;
            align-items: center; 
            margin: 0;
            font-weight: normal;
            cursor: pointer;
            line-height: 1.3;
        }
        #bybit-ads-post .req-row label input[type="checkbox"] {
            margin: 0 8px 0 0; 
            width: 16px;
            height: 16px;
            flex-shrink: 0;
        }
        #bybit-ads-post .req-row .req-input {
            height: 36px !important;
            min-height: 36px !important;
            padding: 0 8px;
            border: 1px solid #d1d5db;
            border-radius: 6px;
            font-size: 14px;
            width: auto;
            flex: 0 0 auto;
        }
        #bybit-ads-post .req-row select.req-input {
            min-width: 80px;
        }

        /* --- STYLE CHO PAYMENT LIST (ĐÃ CHỈNH SỬA) --- */
        #ad-payment-list {
            /* Tinh chỉnh container */
            padding: 4px !important; /* Giảm padding tổng thể */
        }
        /* Style cho từng dòng payment được sinh ra bởi JS */
        #ad-payment-list .p2p-acc-item {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 8px 10px; /* Padding thoáng hơn cho từng dòng */
            border-bottom: 1px solid #f3f4f6;
            transition: background-color 0.2s;
            border-radius: 6px; /* Bo góc nhẹ */
        }
        #ad-payment-list .p2p-acc-item:last-child {
            border-bottom: none; /* Bỏ border dòng cuối */
        }
        #ad-payment-list .p2p-acc-item:hover {
            background-color: #f9fafb; /* Hover sáng nhẹ */
        }
        #ad-payment-list .p2p-acc-item input[type="checkbox"] {
            width: 16px;
            height: 16px;
            cursor: pointer;
            flex-shrink: 0;
            margin: 0;
        }
        #ad-payment-list .p2p-acc-item label {
            font-size: 14px; /* Font size chuẩn */
            color: #374151; /* Màu chữ xám đậm dễ đọc */
            font-weight: 500; /* Đậm vừa phải, không quá dày */
            cursor: pointer;
            flex: 1;
            line-height: 1.4;
            margin: 0;
        }
        /* Style khi không có payment */
        #ad-payment-list .muted {
            font-size: 14px;
            color: #6b7280;
            padding: 10px;
            text-align: center;
        }
        </style>

        <div class="p2p-wrap" id="bybit-ads-post">
            <h2 class="p2p-title">Tạo quảng cáo</h2>

            <div class="p2p-section">
                <!-- Khung chọn nhóm & tài khoản -->
                <div class="detail-card" style="margin-bottom:12px;">
                    <div class="detail-title">Chọn nhóm & tài khoản</div>
                    <div class="p2p-row" style="display:flex; gap:12px; flex-wrap:wrap; align-items:flex-end;">
                        <!-- Nhóm tài khoản -->
                        <div style="width: 220px; flex:0 0 auto;">
                            <label for="group-select-post" style="display:block; margin-bottom:4px; min-width:auto;"><strong>Nhóm tài khoản:</strong></label>
                            <select id="group-select-post" class="p2p-select select-arrow" style="width:100%;">
                                <option value="">Đang tải nhóm...</option>
                            </select>
                        </div>
                        
                        <!-- Chọn tài khoản -->
                        <div style="width: 240px; flex:0 0 auto;">
                            <label for="acc-select-post" style="display:block; margin-bottom:4px; min-width:auto;"><strong>Chọn tài khoản:</strong></label>
                            <select id="acc-select-post" class="p2p-select select-arrow" style="width:100%;">
                                <option value="">Chưa chọn nhóm</option>
                            </select>
                        </div>

                        <!-- Nút làm mới -->
                        <div style="flex:0 0 auto; margin-bottom: 2px;">
                            <button class="p2p-btn small ghost btn-equal" type="button" id="btn-refresh-lists-post" style="height: 44px; padding: 0 16px;">
                                Làm mới danh sách
                            </button>
                        </div>
                    </div>
                    
                    <div class="p2p-row" style="margin-top:6px; margin-bottom:0;">
                        <span class="muted" style="font-size:12.5px;">Danh sách nhóm/tài khoản được lưu trong 24h. Nếu thấy chưa đúng, bấm “Làm mới danh sách”.</span>
                        <div id="acc-loading-text-post" class="muted" style="margin-top:2px;"></div>
                    </div>
                </div>

                <!-- Form post -->
                <div id="post-form-body" style="display:none;">
                    <div class="detail-grid detail-grid-top" style="grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); margin-top:6px;">
                        <!-- Card thông tin chính -->
                        <div class="detail-card form-card">
                            <div class="detail-title">Thông tin chính</div>
                            <div class="form-stack">
                                <!-- ĐÃ THÊM CLASS 'inline-row' VÀO CÁC DÒNG NÀY -->
                                <div class="form-row inline-row">
                                    <label>Coin</label>
                                    <div class="field-box">
                                        <select class="p2p-select select-arrow" id="ad-token">
                                            <option value="">-- Chọn loại coin --</option>
                                        </select>
                                    </div>
                                </div>
                                <div class="form-row inline-row">
                                    <label for="ad-fiat">Tiền tệ</label>
                                    <div class="field-box">
                                        <select class="p2p-select select-arrow" id="ad-fiat">
                                            <option value="">-- Chọn tiền tệ --</option>
                                        </select>
                                    </div>
                                </div>
                                <div class="form-row inline-row">
                                    <label>Loại</label>
                                    <div class="field-box">
                                        <div class="side-toggle side-toggle-post" id="ad-side-toggle">
                                            <button type="button" class="side-btn side-btn-pill side-buy active" data-value="0">BUY</button>
                                            <button type="button" class="side-btn side-btn-pill side-sell" data-value="1">SELL</button>
                                        </div>
                                        <select class="p2p-select select-arrow" id="ad-side" style="display:none;">
                                            <option value="0">Buy</option><option value="1">Sell</option>
                                        </select>
                                    </div>
                                </div>
                                <div class="form-row inline-row">
                                    <label id="label-ad-price">Giá Mua</label>
                                    <div class="field-box">
                                        <input class="p2p-input fixed-height" id="ad-price" placeholder="Giá">
                                        <div class="p2p-err" id="ad-price-error"></div>
                                    </div>
                                </div>
                                <div class="form-row inline-row">
                                    <label>Kiểu giá</label>
                                    <div class="field-box">
                                        <div class="p2p-input fixed-height" style="background:#f3f4f6; cursor:not-allowed; display:flex; align-items:center;">Cố định (Price fixed)</div>
                                    </div>
                                </div>
                                <div class="form-row inline-row">
                                    <label>Thời gian thanh toán</label>
                                    <div class="field-box-small">
                                        <select class="p2p-select select-arrow fixed-height" id="ad-pay-period">
                                            <!-- Không có placeholder, script sẽ tự điền -->
                                        </select>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Card số lượng & hạn mức (GIỮ NGUYÊN CLASS CŨ) -->
                        <div class="detail-card form-card">
                            <div class="detail-title">Số lượng & hạn mức</div>
                            <div class="form-stack">
                                <div class="form-row flex-1">
                                    <label for="ad-quantity">Số lượng coin</label>
                                    <div class="field-box-narrow quantity-box input-suffix">
                                        <input class="p2p-input fixed-height" id="ad-quantity" placeholder="Total quantity">
                                        <span class="suffix" id="ad-qty-suffix"></span>
                                    </div>
                                    <div class="muted" id="ad-balance" style="margin-top:2px;"></div>
                                    <div class="p2p-err" id="ad-qty-error"></div>
                                    <div id="ad-qty-balance" class="muted" style="display:none;"></div>
                                </div>
                                <div class="form-row">
                                    <label for="ad-min">Số tiền tối thiểu</label>
                                    <div class="field-box-narrow input-suffix">
                                        <input class="p2p-input fixed-height" id="ad-min" placeholder="Min amount fiat">
                                        <span class="suffix" id="ad-min-suffix"></span>
                                    </div>
                                    <div class="p2p-err" id="ad-min-error"></div>
                                </div>
                                <div class="form-row">
                                    <label for="ad-max">Số tiền tối đa</label>
                                    <div class="field-box-narrow input-suffix">
                                        <input class="p2p-input fixed-height" id="ad-max" placeholder="Max amount fiat">
                                        <span class="suffix" id="ad-max-suffix"></span>
                                    </div>
                                    <div class="p2p-err" id="ad-max-error"></div>
                                </div>
                            </div>
                        </div>

                        <!-- Card ghi chú -->
                        <div class="detail-card form-card note-card">
                            <div class="detail-title">Ghi chú cho khách</div>
                            <textarea class="p2p-input p2p-textarea" rows="6" id="ad-remark" placeholder="Tối đa 900 ký tự"></textarea>
                        </div>
                    </div>

                    <!-- Requirements (left) & Payment (right) -->
                    <div class="detail-grid detail-grid-bottom" style="grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap:16px; margin-top:12px;">
                        <div class="detail-card">
                            <div class="detail-title">Điều kiện cho khách</div>
                            <div class="req-rows">
                                <div class="req-row"><label><input type="checkbox" id="tp-isKyc" value="1" checked disabled> <span>Đối tác đã xác minh danh tính</span></label></div>
                                <div class="req-row"><label><input type="checkbox" id="tp-isEmail" value="1"> <span>Đã xác minh email</span></label></div>
                                <div class="req-row"><label><input type="checkbox" id="tp-isMobile" value="1"> <span>Đã Liên Kết Số Điện Thoại Di Động</span></label></div>
                                <div class="req-row"><label><input type="checkbox" id="tp-hasUnPostAd" value="1"> <span>Không Giao Dịch Với Nhà Quảng Cáo Khác</span></label></div>

                                <div class="req-row">
                                    <label><input type="checkbox" id="tp-hasRegisterTime" value="1"> <span>Số ngày Tài khoản được đăng ký ≥</span></label>
                                    <select class="p2p-select select-arrow req-input" id="tp-registerTimeThreshold">
                                        <option value="">--</option>
                                        <option value="15">15</option>
                                        <option value="30">30</option>
                                        <option value="90">90</option>
                                        <option value="180">180</option>
                                    </select>
                                </div>

                                <div class="req-row">
                                    <label><input type="checkbox" id="tp-hasOrderFinishNumberDay30" value="1"> <span>Số đơn Đã Hoàn Thành trong 30 ngày ≥</span></label>
                                    <select class="p2p-select select-arrow req-input" id="tp-orderFinishNumberDay30">
                                        <option value="">--</option>
                                        <option value="5">5</option>
                                        <option value="10">10</option>
                                        <option value="40">40</option>
                                        <option value="60">60</option>
                                    </select>
                                </div>

                                <div class="req-row">
                                    <label><input type="checkbox" id="tp-hasCompleteRateDay30" value="1"> <span>Tỷ Lệ Hoàn Thành Trong 30 Ngày ≥</span></label>
                                    <select class="p2p-select select-arrow req-input" id="tp-completeRateDay30">
                                        <option value="">--</option>
                                        <option value="50">50%</option>
                                        <option value="85">85%</option>
                                        <option value="90">90%</option>
                                        <option value="95">95%</option>
                                    </select>
                                </div>

                                <div class="req-row">
                                    <label><input type="checkbox" id="tp-hasNationalLimit" value="1"> <span>Chỉ giao dịch với người dùng đến từ các quốc gia nhất định</span></label>
                                    <input class="p2p-input req-input" id="tp-nationalLimit" placeholder="VD: VNM">
                                </div>
                            </div>
                        </div>

                        <div class="detail-card">
                            <div class="detail-title">Phương thức thanh toán (Chọn tối đa 5)</div>
                            <div id="ad-payment-list" style="margin-top:6px; min-height:260px; max-height:340px; overflow:auto; border:1px solid #e5e7eb; border-radius:8px; padding:8px; background:#fff;"></div>
                            <div class="muted" id="ad-payment-status" style="margin-top:4px;"></div>
                        </div>
                    </div>

                    <!-- Submit -->
                    <div class="p2p-row" style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:12px;">
                        <button class="p2p-btn" id="btn-post-ad" type="button">Đăng quảng cáo</button>
                        <span class="muted" id="post-ad-status"></span>
                    </div>
                </div>
            </div>
        </div>

        <script>
        jQuery(function($){
            function localizeSelectPlaceholders() {
                const $token = $('#ad-token');
                const $fiat  = $('#ad-fiat');
                const setFirst = ($sel, text) => {
                    const $opt0 = $sel.find('option').first();
                    if (!$opt0.length) return;
                    if ($opt0.text().trim() !== text) $opt0.text(text);
                };
                setFirst($token, '-- Chọn loại coin --');
                setFirst($fiat,  '-- Chọn tiền tệ --');
            }

            function localizePayPeriod() {
                $('#ad-pay-period option').each(function(){
                    const txt = $(this).text();
                    const m = txt.match(/^(\d+)\s*minutes?$/i);
                    if (m) $(this).text(m[1] + ' phút');
                });
            }

            localizeSelectPlaceholders();
            localizePayPeriod();
            setTimeout(localizeSelectPlaceholders, 400);
            setTimeout(localizePayPeriod, 400);
            setTimeout(localizePayPeriod, 1200);
        });
        </script>
        <?php
        return ob_get_clean();
    }
}