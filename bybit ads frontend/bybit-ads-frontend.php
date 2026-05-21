<?php
/**
 * Plugin Name: Bybit Ads Frontend
 * Description: Xem và đăng Ads P2P Bybit (frontend).
 * Version: 2.2.1
 * Author: Nexcom
 */

if (!defined('ABSPATH')) exit;

define('BYBIT_ADS_FRONTEND_VERSION', '2.2.1');
define('BYBIT_ADS_FRONTEND_PATH', plugin_dir_path(__FILE__));
define('BYBIT_ADS_FRONTEND_URL',  plugin_dir_url(__FILE__));

if (!defined('BYBIT_ADS_GAS_URL')) {
    define('BYBIT_ADS_GAS_URL', 'https://script.google.com/macros/s/AKfycbxEGL7rgE4cN0KWaUoCmY9lqN13Iy_Bh1ScWqv9BjnFwayp8FJkl3kJqnNAX4LWY7WYSA/exec');
}
if (!defined('BYBIT_ADS_API_BASE')) {
    define('BYBIT_ADS_API_BASE', 'https://api.bybit.com');
}

require_once BYBIT_ADS_FRONTEND_PATH . 'includes/class-creds-loader.php';
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/api/class-api-ads-base.php';
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/api/class-api-ads-ads.php';
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/class-paymap.php';            // NEW: lưu/học map PTTT
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/class-ajax-ads.php';
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/class-admin-ads.php';
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/admin/payment-map-page.php';  // NEW: trang admin PTTT
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/render/class-render-ads-view.php';
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/render/class-render-ads.php';
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/class-render-post.php';
require_once BYBIT_ADS_FRONTEND_PATH . 'includes/render/class-render-market.php'; // NEW

Bybit_Ads_Admin::init();
Bybit_Ads_Render::init();       // shortcode: [bybit_ads_frontend]
Bybit_Ads_Render_Post::init();  // shortcode: [bybit_ads_post]
Bybit_Ads_Render_Market::init(); // shortcode: [bybit_ads_market] (NEW)