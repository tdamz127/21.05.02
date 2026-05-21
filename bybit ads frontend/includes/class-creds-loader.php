<?php
if (!defined('ABSPATH')) exit;

if (!defined('BYBIT_ADS_DEBUG_CREDS')) {
    // Bật log debug cho việc load/sort group
    define('BYBIT_ADS_DEBUG_CREDS', true);
}

class Bybit_Ads_Creds_Loader {
    private const TRANSIENT_GROUPS = 'bybit_ads_groups_v1';
    private const TRANSIENT_ACCOUNTS_PREFIX = 'bybit_ads_accounts_';
    private $cache_sheets = null;
    private $cache_accounts = [];

    private function dbg($tag, $data = null) {
        if (!BYBIT_ADS_DEBUG_CREDS) return;
        $msg = '[BYBIT_ADS_CREDS] ' . $tag;
        if ($data !== null) $msg .= ': ' . json_encode($data);
        error_log($msg);
    }

    private function get_accounts_key($group) { return self::TRANSIENT_ACCOUNTS_PREFIX . md5($group); }

    private function fetch_sheet_list_raw() {
        $url = add_query_arg(['action' => 'list_sheets'], BYBIT_ADS_GAS_URL);
        $res = wp_remote_get($url, ['timeout' => 20, 'sslverify' => false]);
        if (is_wp_error($res)) return ['error' => $res->get_error_message()];
        $code = wp_remote_retrieve_response_code($res);
        $body_raw = wp_remote_retrieve_body($res);
        $body = json_decode($body_raw, true);
        if ($code !== 200) return ['error' => "HTTP $code: ".$body_raw];
        if (!isset($body['sheets'])) return ['error' => 'Phản hồi không hợp lệ: '.$body_raw];
        return ['data' => array_map(fn($s)=>$s['name'], $body['sheets'])];
    }

    private function fetch_accounts_by_sheet_raw($sheet) {
        $url = add_query_arg(['sheet' => $sheet], BYBIT_ADS_GAS_URL);
        $res = wp_remote_get($url, ['timeout' => 30, 'sslverify' => false]);
        if (is_wp_error($res)) return ['error' => $res->get_error_message()];
        $code = wp_remote_retrieve_response_code($res);
        $body_raw = wp_remote_retrieve_body($res);
        $body = json_decode($body_raw, true);
        if ($code !== 200) return ['error' => "HTTP $code: ".$body_raw];
        if (!isset($body['data'])) return ['error' => 'Phản hồi không hợp lệ: '.$body_raw];
        return ['data' => $body['data']];
    }

    /**
     * Chuẩn hoá & sắp xếp nhóm:
     * - Giữ lại usdt-vnd và các nhóm dạng bb\d+
     * - Sắp xếp bb theo số tăng dần
     * - usdt-vnd đưa xuống cuối
     * - Trim tên để tránh lệch sort
     */
    private function normalize_groups($names) {
        $raw = array_values(array_filter($names ?? [], function($n){
            $low = strtolower(trim($n));
            return $low === 'usdt-vnd' || preg_match('/^bb\d+$/i', $low);
        }));

        $bb = []; $others = []; $usdt = [];
        foreach ($raw as $name) {
            $name = trim($name);
            $low = strtolower($name);
            if ($low === 'usdt-vnd') {
                $usdt[] = $name;
            } elseif (preg_match('/^bb(\d+)$/i', $name, $m)) {
                $bb[] = ['name' => $name, 'num' => intval($m[1])];
            } else {
                $others[] = $name;
            }
        }

        usort($bb, function($a,$b){ return $a['num'] <=> $b['num']; });
        sort($others, SORT_NATURAL | SORT_FLAG_CASE);

        $out = array_merge(array_map(fn($v)=>$v['name'], $bb), $others, $usdt);
        return $out;
    }

    public function list_groups($force_refresh = false) {
        // Cache trong phiên
        if (!$force_refresh && $this->cache_sheets !== null) {
            $norm = $this->normalize_groups($this->cache_sheets['data']);
            $this->cache_sheets = ['data' => $norm];
            $this->dbg('list_groups memory', ['force'=>$force_refresh, 'data'=>$norm]);
            return $this->cache_sheets;
        }

        // Cache transient
        if (!$force_refresh) {
            $cached = get_transient(self::TRANSIENT_GROUPS);
            if ($cached !== false) {
                $norm = $this->normalize_groups($cached);
                $this->cache_sheets = ['data' => $norm];
                $this->dbg('list_groups transient', ['force'=>$force_refresh, 'cached_raw'=>$cached, 'data'=>$norm]);
                return $this->cache_sheets;
            }
        }

        // Fetch mới
        $r = $this->fetch_sheet_list_raw();
        if (!empty($r['error'])) {
            $this->dbg('list_groups fetch_error', $r['error']);
            return $r;
        }

        $norm = $this->normalize_groups($r['data']);
        $this->cache_sheets = ['data' => $norm];
        set_transient(self::TRANSIENT_GROUPS, $norm, DAY_IN_SECONDS);
        $this->dbg('list_groups fetched', ['force'=>$force_refresh, 'raw'=>$r['data'], 'data'=>$norm]);
        return $this->cache_sheets;
    }

    /**
     * NEW: Lấy danh sách nhóm theo quyền của User (Plugin Tab ACL)
     */
    public function list_user_groups($user_id = null) {
        if (!$user_id) $user_id = get_current_user_id();

        // 1. Lấy danh sách toàn bộ groups (System groups)
        $all_groups_res = $this->list_groups();
        if (!empty($all_groups_res['error'])) return $all_groups_res;
        $all_groups = $all_groups_res['data'];

        // 2. Nếu không có hook của plugin phân quyền -> Trả về full (hoặc rỗng tùy chính sách, ở đây fallback về full)
        if (!has_filter('tab_acl_user_data')) {
            return $all_groups_res;
        }

        // 3. Lấy thông tin quyền user
        $user_acl = apply_filters('tab_acl_user_data', null, $user_id);
        
        // Nếu không lấy được data hoặc user bị locked -> Không có quyền
        if (empty($user_acl) || (isset($user_acl['status']) && $user_acl['status'] === 'locked')) {
            return ['data' => []];
        }

        // 4. Lấy danh sách các tab được phép (key của tab_roles)
        $allowed_tabs = [];
        if (!empty($user_acl['tab_roles']) && is_array($user_acl['tab_roles'])) {
            $allowed_tabs = array_keys($user_acl['tab_roles']);
        }

        // 5. Lọc danh sách gốc để giữ đúng thứ tự sort
        $filtered = [];
        foreach ($all_groups as $g) {
            // So sánh tên tab (case-sensitive theo in_array, nhưng tên tab thường chuẩn hóa)
            if (in_array($g, $allowed_tabs)) {
                $filtered[] = $g;
            }
        }

        return ['data' => $filtered];
    }

    public function list_accounts($group, $force_refresh = false) {
        $group = trim($group);
        if ($group === '') return ['error'=>'Thiếu group'];

        if (!$force_refresh && isset($this->cache_accounts[$group])) return ['data'=>$this->cache_accounts[$group]];
        if (!$force_refresh) {
            $cached = get_transient($this->get_accounts_key($group));
            if ($cached !== false) { $this->cache_accounts[$group] = $cached; return ['data'=>$cached]; }
        }

        $r = $this->fetch_accounts_by_sheet_raw($group);
        if (!empty($r['error'])) return $r;
        $accounts = array_values(array_filter($r['data'], function($a){
            return isset($a['platform']) && stripos($a['platform'], 'bybit')!==false
                   && !empty($a['api3']) && !empty($a['secret3']);
        }));
        $list = [];
        foreach ($accounts as $i=>$a) {
            $list[] = [
                'idx'=>$i,
                'name'=>$a['name'] ?? ('acc_'.$i),
                'api3'=>$a['api3'] ?? '',
                'secret3'=>$a['secret3'] ?? ''
            ];
        }
        $this->cache_accounts[$group] = $list;
        set_transient($this->get_accounts_key($group), $list, DAY_IN_SECONDS);
        return ['data'=>$list];
    }

    public function get_creds($group, $acc_idx) {
        $r = $this->list_accounts($group);
        if (!empty($r['error'])) return $r;
        $accounts = $r['data'];
        if (!isset($accounts[$acc_idx])) return ['error'=>'Account không tồn tại'];
        $acc = $accounts[$acc_idx];
        return ['data'=>[
            'api_key' => trim($acc['api3']),
            'api_sec' => trim($acc['secret3']),
            'name'    => $acc['name'] ?? ''
        ]];
    }
}