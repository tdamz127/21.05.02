<?php
if (!defined('ABSPATH')) exit;

class Bybit_Ads_Ajax {
    private $api;
    private $creds;

    public function __construct(Bybit_Ads_API $api, Bybit_Ads_Creds_Loader $creds) {
        $this->api = $api;
        $this->creds = $creds;

        add_action('wp_ajax_bybit_ads_list_groups',        [$this, 'list_groups']);
        add_action('wp_ajax_nopriv_bybit_ads_list_groups', [$this, 'list_groups']);

        add_action('wp_ajax_bybit_ads_list_accounts',        [$this, 'list_accounts']);
        add_action('wp_ajax_nopriv_bybit_ads_list_accounts', [$this, 'list_accounts']);

        add_action('wp_ajax_bybit_ads_list_ads',        [$this, 'list_ads']);
        add_action('wp_ajax_nopriv_bybit_ads_list_ads', [$this, 'list_ads']);

        add_action('wp_ajax_bybit_ads_create_ad',        [$this, 'create_ad']);
        add_action('wp_ajax_nopriv_bybit_ads_create_ad', [$this, 'create_ad']);

        // NEW: thị trường (cần chọn đúng 1 account để ký)
        add_action('wp_ajax_bybit_ads_market_online',        [$this, 'market_online']);
        add_action('wp_ajax_nopriv_bybit_ads_market_online', [$this, 'market_online']);

        // NEW: update / relist
        add_action('wp_ajax_bybit_ads_update_ad',        [$this, 'update_ad']);
        add_action('wp_ajax_nopriv_bybit_ads_update_ad', [$this, 'update_ad']);

        // NEW: cancel/deactivate
        add_action('wp_ajax_bybit_ads_cancel_ad',        [$this, 'cancel_ad']);
        add_action('wp_ajax_nopriv_bybit_ads_cancel_ad', [$this, 'cancel_ad']);

        add_action('wp_ajax_bybit_ads_list_payments',        [$this, 'list_payments']);
        add_action('wp_ajax_nopriv_bybit_ads_list_payments', [$this, 'list_payments']);

        // NEW: expose & clear payment map
        add_action('wp_ajax_bybit_ads_payment_map', [$this, 'payment_map']);
        add_action('wp_ajax_nopriv_bybit_ads_payment_map', [$this, 'payment_map']);
        add_action('wp_ajax_bybit_ads_payment_map_clear', [$this, 'payment_map_clear']);

        add_action('wp_ajax_bybit_ads_balance',        [$this, 'balance']);
        add_action('wp_ajax_nopriv_bybit_ads_balance', [$this, 'balance']);

        add_action('wp_ajax_bybit_ads_ad_info',        [$this, 'ad_info']);
        add_action('wp_ajax_nopriv_bybit_ads_ad_info', [$this, 'ad_info']);

        // NEW: get user info
        add_action('wp_ajax_bybit_ads_get_user_info',        [$this, 'get_user_info']);
        add_action('wp_ajax_nopriv_bybit_ads_get_user_info', [$this, 'get_user_info']);
    }

    private function json_error($msg) { wp_send_json_error($msg, 200); }

    public function list_groups() {
        // --- PERFORMANCE FIX: Release session lock ---
        if (session_id()) session_write_close();
        // ---------------------------------------------

        $force = !empty($_POST['refresh']);
        $r = $this->creds->list_groups($force);
        if (!empty($r['error'])) $this->json_error($r['error']);
        wp_send_json_success($r['data'], 200);
    }

    public function list_accounts() {
        // --- PERFORMANCE FIX: Release session lock ---
        if (session_id()) session_write_close();
        // ---------------------------------------------

        $group = isset($_POST['group']) ? sanitize_text_field($_POST['group']) : '';
        $force = !empty($_POST['refresh']);
        if (!$group) $this->json_error('Thiếu group');
        $r = $this->creds->list_accounts($group, $force);
        if (!empty($r['error'])) $this->json_error($r['error']);
        $list = $r['data'];
        $resp = [];
        foreach ($list as $i=>$a) $resp[] = ['idx'=>$i, 'name'=>$a['name']];
        wp_send_json_success(['accounts'=>$resp], 200);
    }

    public function list_ads() {
        // --- PERFORMANCE FIX: Release session lock ---
        // Cho phép xử lý song song khi Client gọi nhiều request cùng lúc (Pool)
        if (session_id()) {
            session_write_close();
        }
        // ---------------------------------------------

        $group = sanitize_text_field($_POST['group'] ?? '');
        $acc_idx = intval($_POST['acc_idx'] ?? -1);
        if (!$group || $acc_idx<0) $this->json_error('Thiếu tham số');

        $filters = [
            'status' => sanitize_text_field($_POST['status'] ?? ''),
            'side' => sanitize_text_field($_POST['side'] ?? ''),
            'tokenId' => sanitize_text_field($_POST['tokenId'] ?? ''),
            'currencyId' => sanitize_text_field($_POST['currencyId'] ?? ''),
            'itemId' => sanitize_text_field($_POST['itemId'] ?? ''),
            'page' => sanitize_text_field($_POST['page'] ?? ''),
            'size' => sanitize_text_field($_POST['size'] ?? ''),
        ];

        $creds = $this->creds->get_creds($group, $acc_idx);
        if (!empty($creds['error'])) $this->json_error($creds['error']);
        $api_key = $creds['data']['api_key']; $api_sec = $creds['data']['api_sec'];

        $r = $this->api->fetch_ads_single_acc($api_key, $api_sec, $filters);
        if (!empty($r['error'])) $this->json_error($r);
        $items = array_map(function($it) use($group,$acc_idx,$creds){
            return array_merge($it, [
                'group' => $group,
                'acc_idx' => $acc_idx,
                'acc_name' => $creds['data']['name'],
            ]);
        }, $r['data']);

        // [REMOVED] Auto-learn payment map from ads list
        
        // --- NEW: Lấy luôn Payment Map trả về để Frontend không phải gọi request lẻ ---
        $payMap = class_exists('Bybit_Ads_Paymap') ? Bybit_Ads_Paymap::get_map() : [];
        // ----------------------------------------------------------------------------

        wp_send_json_success(['items'=>$items, 'meta'=>$r['meta'], 'payMap'=>$payMap], 200);
    }

    public function create_ad() {
        // Ghi dữ liệu: Giữ session lock hoặc xử lý cẩn thận nếu cần. Để nguyên cho an toàn.
        $group = sanitize_text_field($_POST['group'] ?? '');
        $acc_idx = intval($_POST['acc_idx'] ?? -1);
        if (!$group || $acc_idx<0) $this->json_error('Thiếu tham số group/acc');

        $required = ['tokenId','currencyId','side','priceType','price','minAmount','maxAmount','quantity','paymentPeriod','itemType'];
        foreach ($required as $k) {
            if (!isset($_POST[$k]) || $_POST[$k]==='') $this->json_error("Thiếu $k");
        }

        $rawPay = $_POST['paymentIds'] ?? '';
        $paymentIds = [];
        if (is_array($rawPay)) {
            foreach ($rawPay as $v) { $v = trim((string)$v); if ($v!=='') $paymentIds[] = $v; }
        } else {
            $paymentIds = array_filter(array_map('trim', explode(',', sanitize_text_field($rawPay))));
        }
        $paymentIds = array_values(array_unique($paymentIds));
        if (empty($paymentIds)) $this->json_error('Thiếu paymentIds');
        if (count($paymentIds) > 5) $paymentIds = array_slice($paymentIds, 0, 5);

        $payload = [
            'tokenId'    => sanitize_text_field($_POST['tokenId']),
            'currencyId' => sanitize_text_field($_POST['currencyId']),
            'side'       => (string)sanitize_text_field($_POST['side']),
            'priceType'  => (string)sanitize_text_field($_POST['priceType']),
            'premium'    => (string)sanitize_text_field($_POST['premium'] ?? ''),
            'price'      => (string)sanitize_text_field($_POST['price']),
            'minAmount'  => (string)sanitize_text_field($_POST['minAmount']),
            'maxAmount'  => (string)sanitize_text_field($_POST['maxAmount']),
            'quantity'   => (string)sanitize_text_field($_POST['quantity']),
            'paymentIds' => $paymentIds,
            'paymentPeriod' => (string)sanitize_text_field($_POST['paymentPeriod']),
            'itemType'   => sanitize_text_field($_POST['itemType']),
            'remark'     => isset($_POST['remark']) ? wp_kses_post(wp_unslash($_POST['remark'])) : '',
        ];

        $tp = [
            'hasUnPostAd','isKyc','isEmail','isMobile','hasRegisterTime','registerTimeThreshold',
            'orderFinishNumberDay30','completeRateDay30','nationalLimit','hasOrderFinishNumberDay30',
            'hasCompleteRateDay30','hasNationalLimit'
        ];
        $tpset = [];
        foreach ($tp as $k) {
            if (isset($_POST['tp_'.$k]) && $_POST['tp_'.$k] !== '') {
                $tpset[$k] = (string)sanitize_text_field($_POST['tp_'.$k]);
            }
        }
        if (!empty($tpset)) $payload['tradingPreferenceSet'] = $tpset;

        $creds = $this->creds->get_creds($group, $acc_idx);
        if (!empty($creds['error'])) $this->json_error($creds['error']);
        $api_key = $creds['data']['api_key']; $api_sec = $creds['data']['api_sec'];

        $r = $this->api->create_ad_single_acc($api_key, $api_sec, $payload);
        if (!empty($r['error'])) $this->json_error($r);

        wp_send_json_success(['result'=>$r['data']], 200);
    }

    public function market_online() {
        // --- PERFORMANCE FIX: Release session lock ---
        // Cho phép xử lý song song nhiều request Ajax đọc dữ liệu
        if (session_id()) {
            session_write_close();
        }
        // ---------------------------------------------

        $group   = sanitize_text_field($_POST['group'] ?? '');
        $acc_idx = intval($_POST['acc_idx'] ?? -1);
        $tokenId    = sanitize_text_field($_POST['tokenId'] ?? '');
        $currencyId = sanitize_text_field($_POST['currencyId'] ?? '');
        $side       = sanitize_text_field($_POST['side'] ?? '');
        $page       = sanitize_text_field($_POST['page'] ?? '1');
        
        // --- MODIFIED: Nhận size từ Frontend hoặc mặc định 10 ---
        // Frontend gửi 50, Server sẽ nhận 50. 
        $size       = sanitize_text_field($_POST['size'] ?? '10');
        // --------------------------------------------------------

        if (!$group || $acc_idx < 0) $this->json_error('Thiếu group/acc');
        if ($tokenId==='' || $currencyId==='' || $side==='') {
            $this->json_error('Thiếu tokenId/currencyId/side');
        }

        $creds = $this->creds->get_creds($group, $acc_idx);
        if (!empty($creds['error'])) $this->json_error($creds['error']);
        $api_key = $creds['data']['api_key']; $api_sec = $creds['data']['api_sec'];

        $filters = compact('tokenId','currencyId','side','page','size');
        $r = $this->api->fetch_ads_online($api_key, $api_sec, $filters);
        if (!empty($r['error'])) $this->json_error($r['error']);

        // [REMOVED] Auto-learn payment map from market results

        wp_send_json_success(['items'=>$r['data'], 'meta'=>$r['meta']], 200);
    }

    public function update_ad() {
        $group   = sanitize_text_field($_POST['group'] ?? '');
        $acc_idx = intval($_POST['acc_idx'] ?? -1);
        $id      = sanitize_text_field($_POST['id'] ?? '');
        $actionType = sanitize_text_field($_POST['actionType'] ?? '');
        if (!$group || $acc_idx<0 || !$id) $this->json_error('Thiếu group/acc/id');
        if ($actionType !== 'MODIFY' && $actionType !== 'ACTIVE') $this->json_error('actionType phải là MODIFY hoặc ACTIVE');

        $required = ['priceType','price','minAmount','maxAmount','quantity','paymentPeriod','paymentIds'];
        foreach ($required as $k) {
            if (!isset($_POST[$k]) || $_POST[$k]==='') $this->json_error("Thiếu $k");
        }

        $rawPay = $_POST['paymentIds'];
        $paymentIds = [];
        if (is_array($rawPay)) {
            foreach ($rawPay as $v) { $v = trim((string)$v); if ($v!=='') $paymentIds[] = $v; }
        } else {
            $paymentIds = array_filter(array_map('trim', explode(',', sanitize_text_field($rawPay))));
        }
        $paymentIds = array_values(array_unique($paymentIds));
        if (empty($paymentIds)) $this->json_error('Thiếu paymentIds');
        if (count($paymentIds) > 5) $paymentIds = array_slice($paymentIds, 0, 5);

        $payload = [
            'id'          => $id,
            'actionType'  => $actionType,
            'priceType'   => (string)sanitize_text_field($_POST['priceType']),
            'price'       => (string)sanitize_text_field($_POST['price']),
            'premium'     => (string)sanitize_text_field($_POST['premium'] ?? ''),
            'minAmount'   => (string)sanitize_text_field($_POST['minAmount']),
            'maxAmount'   => (string)sanitize_text_field($_POST['maxAmount']),
            'quantity'    => (string)sanitize_text_field($_POST['quantity']),
            'paymentPeriod' => (string)sanitize_text_field($_POST['paymentPeriod']),
            'remark'      => isset($_POST['remark']) ? wp_kses_post(wp_unslash($_POST['remark'])) : '',
            'paymentIds'  => $paymentIds,
        ];

        if (!empty($_POST['tokenId']))    $payload['tokenId']    = sanitize_text_field($_POST['tokenId']);
        if (!empty($_POST['currencyId'])) $payload['currencyId'] = sanitize_text_field($_POST['currencyId']);

        $tp_keys = [
            'hasUnPostAd','isKyc','isEmail','isMobile','hasRegisterTime','registerTimeThreshold',
            'orderFinishNumberDay30','completeRateDay30','nationalLimit','hasOrderFinishNumberDay30',
            'hasCompleteRateDay30','hasNationalLimit'
        ];
        $tpset = [];
        foreach ($tp_keys as $k) {
            if (isset($_POST['tp_'.$k]) && $_POST['tp_'.$k] !== '') {
                $tpset[$k] = (string)sanitize_text_field($_POST['tp_'.$k]);
            }
        }
        if (!empty($tpset)) $payload['tradingPreferenceSet'] = $tpset;

        $creds = $this->creds->get_creds($group, $acc_idx);
        if (!empty($creds['error'])) $this->json_error($creds['error']);
        $api_key = $creds['data']['api_key']; $api_sec = $creds['data']['api_sec'];

        $r = $this->api->update_ad_single_acc($api_key, $api_sec, $payload);
        if (!empty($r['error'])) $this->json_error($r);

        // [REMOVED] Auto-learn payment map from updated ad data

        wp_send_json_success(['result'=>$r['data']], 200);
    }

    public function cancel_ad() {
        $group   = sanitize_text_field($_POST['group'] ?? '');
        $acc_idx = intval($_POST['acc_idx'] ?? -1);
        $itemId  = sanitize_text_field($_POST['itemId'] ?? '');
        if (!$group || $acc_idx<0 || !$itemId) $this->json_error('Thiếu tham số');

        $creds = $this->creds->get_creds($group, $acc_idx);
        if (!empty($creds['error'])) $this->json_error($creds['error']);
        $api_key = $creds['data']['api_key']; $api_sec = $creds['data']['api_sec'];

        $r = $this->api->cancel_ad_single_acc($api_key, $api_sec, $itemId);
        if (!empty($r['error'])) $this->json_error($r['error']);

        wp_send_json_success(['result'=>$r['data']], 200);
    }

    public function list_payments() {
        // --- PERFORMANCE FIX: Release session lock ---
        if (session_id()) session_write_close();
        // ---------------------------------------------

        $group = sanitize_text_field($_POST['group'] ?? '');
        $acc_idx = intval($_POST['acc_idx'] ?? -1);
        if (!$group || $acc_idx<0) $this->json_error('Thiếu tham số');
        $creds = $this->creds->get_creds($group, $acc_idx);
        if (!empty($creds['error'])) $this->json_error($creds['error']);
        $api_key = $creds['data']['api_key']; $api_sec = $creds['data']['api_sec'];
        $r = $this->api->fetch_user_payments($api_key, $api_sec);
        if (!empty($r['error'])) $this->json_error($r['error']);

        // [REMOVED] Auto-learn payment map from user payments

        wp_send_json_success(['items'=>$r['data']], 200);
    }

    public function balance() {
        // --- PERFORMANCE FIX: Release session lock ---
        if (session_id()) session_write_close();
        // ---------------------------------------------

        $group = sanitize_text_field($_POST['group'] ?? '');
        $acc_idx = intval($_POST['acc_idx'] ?? -1);
        $coin = sanitize_text_field($_POST['coin'] ?? '');
        if (!$group || $acc_idx<0 || !$coin) $this->json_error('Thiếu tham số');
        $creds = $this->creds->get_creds($group, $acc_idx);
        if (!empty($creds['error'])) $this->json_error($creds['error']);
        $api_key = $creds['data']['api_key']; $api_sec = $creds['data']['api_sec'];
        $r = $this->api->fetch_fund_balance($api_key, $api_sec, $coin);
        if (!empty($r['error'])) $this->json_error($r['error']);
        wp_send_json_success($r['data'], 200);
    }

    public function ad_info() {
        // --- PERFORMANCE FIX: Release session lock ---
        if (session_id()) session_write_close();
        // ---------------------------------------------

        $group = sanitize_text_field($_POST['group'] ?? '');
        $acc_idx = intval($_POST['acc_idx'] ?? -1);
        $itemId = sanitize_text_field($_POST['itemId'] ?? '');
        if (!$group || $acc_idx<0 || !$itemId) $this->json_error('Thiếu tham số');
        $creds = $this->creds->get_creds($group, $acc_idx);
        if (!empty($creds['error'])) $this->json_error($creds['error']);
        $api_key = $creds['data']['api_key']; $api_sec = $creds['data']['api_sec'];
        $r = $this->api->fetch_ad_info_single_acc($api_key, $api_sec, $itemId);
        if (!empty($r['error'])) $this->json_error($r['error']);

        // [REMOVED] Auto-learn payment map from ad detail

        wp_send_json_success(['detail'=>$r['data'] ?? []], 200);
    }

    public function payment_map() {
        $map = class_exists('Bybit_Ads_Paymap') ? Bybit_Ads_Paymap::get_map() : [];
        wp_send_json_success(['map'=>$map], 200);
    }

    public function payment_map_clear() {
        if (!current_user_can('manage_options')) $this->json_error('No permission');
        if (class_exists('Bybit_Ads_Paymap')) Bybit_Ads_Paymap::reset();
        wp_send_json_success(['cleared'=>true], 200);
    }

    public function get_user_info() {
        // --- PERFORMANCE FIX: Release session lock ---
        if (session_id()) session_write_close();
        // ---------------------------------------------

        $group = sanitize_text_field($_POST['group'] ?? '');
        $acc_idx = intval($_POST['acc_idx'] ?? -1);
        if (!$group || $acc_idx<0) $this->json_error('Thiếu tham số group/acc');

        $creds = $this->creds->get_creds($group, $acc_idx);
        if (!empty($creds['error'])) $this->json_error($creds['error']);
        $api_key = $creds['data']['api_key']; $api_sec = $creds['data']['api_sec'];

        $r = $this->api->fetch_user_info_single_acc($api_key, $api_sec);
        if (!empty($r['error'])) $this->json_error($r['error']);

        wp_send_json_success(['result'=>$r['data']], 200);
    }
}