<?php
if (!defined('ABSPATH')) exit;

class Bybit_Ads_Render_Market {

    public static function init() {
        add_action('wp_enqueue_scripts', [__CLASS__, 'enqueue_assets']);
        add_shortcode('bybit_ads_market', [__CLASS__, 'render_shortcode']);
    }

    public static function enqueue_assets() {
        wp_register_style('bybit-ads-market-css', BYBIT_ADS_FRONTEND_URL . 'assets/css/market.css', [], BYBIT_ADS_FRONTEND_VERSION);

        // JS modules (split)
        wp_register_script('bybit-ads-market-core',    BYBIT_ADS_FRONTEND_URL . 'assets/js/market/market-core.js',    ['jquery'], BYBIT_ADS_FRONTEND_VERSION, true);
        wp_register_script('bybit-ads-market-filters', BYBIT_ADS_FRONTEND_URL . 'assets/js/market/market-filters.js', ['jquery','bybit-ads-market-core'], BYBIT_ADS_FRONTEND_VERSION, true);

        wp_register_script('bybit-ads-market-fetch',   BYBIT_ADS_FRONTEND_URL . 'assets/js/market/market-fetch.js',   ['jquery','bybit-ads-market-core'], BYBIT_ADS_FRONTEND_VERSION, true);
        wp_register_script('bybit-ads-market-render',  BYBIT_ADS_FRONTEND_URL . 'assets/js/market/market-render.js',  ['jquery','bybit-ads-market-core','bybit-ads-market-filters'], BYBIT_ADS_FRONTEND_VERSION, true);

        // Entry
        wp_register_script(
            'bybit-ads-market-js',
            BYBIT_ADS_FRONTEND_URL . 'assets/js/market/market.js',
            ['jquery','bybit-ads-market-core','bybit-ads-market-filters','bybit-ads-market-fetch','bybit-ads-market-render'],
            BYBIT_ADS_FRONTEND_VERSION,
            true
        );

        // --- OPTIMIZATION START: Lấy map ngay tại server ---
        $preloadMap = [];
        if (class_exists('Bybit_Ads_Paymap')) {
            $preloadMap = Bybit_Ads_Paymap::get_map();
        }
        // --- OPTIMIZATION END ---

        // Localize sớm vào script core để các module dùng ngay
        wp_localize_script('bybit-ads-market-core', 'BYBIT_ADS_MARKET', [
            'ajaxUrl'       => admin_url('admin-ajax.php'),
            'nonce'         => wp_create_nonce('bybit_ads_market'),
            'tokens'        => Bybit_Ads_Admin::get_tokens(),
            'fiats'         => Bybit_Ads_Admin::get_fiats(),
            'thirdGapMap'   => method_exists('Bybit_Ads_Admin', 'get_third_gap_map') ? Bybit_Ads_Admin::get_third_gap_map() : [],
            'minThresholds' => method_exists('Bybit_Ads_Admin', 'get_min_thresholds') ? Bybit_Ads_Admin::get_min_thresholds() : [],
            'maxThresholds' => method_exists('Bybit_Ads_Admin', 'get_max_thresholds') ? Bybit_Ads_Admin::get_max_thresholds() : [],
            'autoRefresh'   => get_option(Bybit_Ads_Admin::OPTION_AUTO_REFRESH, []),
            'execRates'     => method_exists('Bybit_Ads_Admin', 'get_exec_rates') ? Bybit_Ads_Admin::get_exec_rates() : [],
            
            // NEW: Truyền danh sách nhóm được phép chạy Market
            'allowedGroups' => get_option(Bybit_Ads_Admin::OPTION_MARKET_GROUPS, []),
            
            'preloadPaymentMap' => $preloadMap
        ]);
    }

    public static function render_shortcode() {
        wp_enqueue_style('bybit-ads-market-css');
        wp_enqueue_script('bybit-ads-market-core');
        wp_enqueue_script('bybit-ads-market-filters');
        wp_enqueue_script('bybit-ads-market-fetch');
        wp_enqueue_script('bybit-ads-market-render');
        wp_enqueue_script('bybit-ads-market-js');

        ob_start();
        include __DIR__ . '/partials/market-shell.php';
        return ob_get_clean();
    }
}