<?php
if (!defined('ABSPATH')) exit;

class Bybit_Ads_Render_View {
    public static function render_ads_view() {
        ob_start();
        // Main shell
        include __DIR__ . '/partials/ads-shell.php';
        // Post / Update / Relist modal
        include __DIR__ . '/partials/post-modal.php';
        // Detail modal
        include __DIR__ . '/partials/detail-modal.php';
        return ob_get_clean();
    }
}