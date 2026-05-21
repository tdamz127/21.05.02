<?php
if (!defined('ABSPATH')) exit;

class Bybit_Ads_Render {
    private static $api;
    private static $ajax;
    private static $creds;

    public static function init() {
        self::$api  = new Bybit_Ads_API();
        self::$creds = new Bybit_Ads_Creds_Loader();
        self::$ajax = new Bybit_Ads_Ajax(self::$api, self::$creds);
        add_action('wp_enqueue_scripts', [__CLASS__, 'enqueue_assets']);
        add_shortcode('bybit_ads_frontend', [__CLASS__, 'render_shortcode']);
    }

    public static function enqueue_assets() {
        wp_enqueue_script('jquery');
        wp_register_style('bybit-ads-css-base', BYBIT_ADS_FRONTEND_URL . 'assets/css/layout-base.css', [], BYBIT_ADS_FRONTEND_VERSION);
        wp_register_style('bybit-ads-css-components', BYBIT_ADS_FRONTEND_URL . 'assets/css/components.css', [], BYBIT_ADS_FRONTEND_VERSION);
        wp_register_style('bybit-ads-css', BYBIT_ADS_FRONTEND_URL . 'assets/css/frontend.css', ['bybit-ads-css-base','bybit-ads-css-components'], BYBIT_ADS_FRONTEND_VERSION);

        wp_register_script('bybit-ads-core',   BYBIT_ADS_FRONTEND_URL . 'assets/js/ads/ads-core.js',   ['jquery'], BYBIT_ADS_FRONTEND_VERSION, true);
        wp_register_script('bybit-ads-groups', BYBIT_ADS_FRONTEND_URL . 'assets/js/ads/ads-groups.js', ['jquery','bybit-ads-core'], BYBIT_ADS_FRONTEND_VERSION, true);

        // Modals tách nhỏ
        wp_register_script('bybit-ads-modals-core',   BYBIT_ADS_FRONTEND_URL . 'assets/js/ads/modals-core.js',   ['jquery','bybit-ads-core','bybit-ads-groups'], BYBIT_ADS_FRONTEND_VERSION, true);
        wp_register_script('bybit-ads-modals-detail', BYBIT_ADS_FRONTEND_URL . 'assets/js/ads/modals-detail.js', ['jquery','bybit-ads-core','bybit-ads-groups','bybit-ads-modals-core'], BYBIT_ADS_FRONTEND_VERSION, true);
        wp_register_script('bybit-ads-modals-post',   BYBIT_ADS_FRONTEND_URL . 'assets/js/ads/modals-post.js',   ['jquery','bybit-ads-core','bybit-ads-groups','bybit-ads-modals-core'], BYBIT_ADS_FRONTEND_VERSION, true);

        // Entry gom module
        wp_register_script(
            'bybit-ads-modals',
            BYBIT_ADS_FRONTEND_URL . 'assets/js/ads/ads-modals.js',
            ['jquery','bybit-ads-core','bybit-ads-groups','bybit-ads-modals-core','bybit-ads-modals-detail','bybit-ads-modals-post'],
            BYBIT_ADS_FRONTEND_VERSION,
            true
        );

        $groups = [];
        $initial_accounts = [];
        
        // MODIFIED: Dùng list_user_groups thay vì list_groups
        $prefetched_groups = self::$creds->list_user_groups(get_current_user_id());
        
        if (empty($prefetched_groups['error'])) {
            $raw_groups = $prefetched_groups['data'];
            
            // --- LOGIC SẮP XẾP CHUẨN (Fix lỗi bb1 -> bb10 -> bb2) ---
            // Vẫn giữ lại logic sắp xếp này cho dù list_user_groups đã trả về tương đối chuẩn,
            // để đảm bảo usdt-vnd (nếu có quyền) luôn ở cuối và các nhóm khác được sort natural.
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

        wp_localize_script('bybit-ads-core', 'BYBIT_ADS_FRONTEND', [
            'ajaxUrl' => admin_url('admin-ajax.php'),
            'fiatList' => Bybit_Ads_Admin::get_fiats(),
            'tokenList'=> Bybit_Ads_Admin::get_tokens(),
            'initialGroups' => $groups,
            'initialAccounts' => $initial_accounts,
            // NEW: Truyền danh sách giây xuống frontend
            'autoUpdateSeconds' => Bybit_Ads_Admin::get_auto_update_ads_intervals(),
        ]);
        
        wp_enqueue_style('bybit-ads-css');
        wp_enqueue_script('bybit-ads-core');
        wp_enqueue_script('bybit-ads-groups');
        wp_enqueue_script('bybit-ads-modals-core');
        wp_enqueue_script('bybit-ads-modals-detail');
        wp_enqueue_script('bybit-ads-modals-post');
        wp_enqueue_script('bybit-ads-modals');
    }

    public static function render_shortcode() {
        if (!is_user_logged_in()) return '<p>Cần đăng nhập.</p>';
        return Bybit_Ads_Render_View::render_ads_view();
    }
}