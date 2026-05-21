<?php
if (!defined('ABSPATH')) exit;

class Bybit_Ads_Admin_Paymap_Page {
    // Không đăng ký submenu nữa (tab đã có trong trang tổng quan)
    public static function init() {
        // intentionally left blank
    }
}

// Gọi init nhưng không thêm menu
Bybit_Ads_Admin_Paymap_Page::init();