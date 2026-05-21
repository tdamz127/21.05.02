<?php
if (!defined('ABSPATH')) exit;

/**
 * Lưu / học map paymentId/paymentType -> paymentName.
 * Ưu tiên paymentType (thường là ID ngắn, ổn định).
 * Chỉ lưu paymentId dài nếu không có paymentType.
 */
class Bybit_Ads_Paymap {
    const OPTION_KEY = 'bybit_ads_payment_map';

    /** Lấy map đã lưu */
    public static function get_map() {
        $map = get_option(self::OPTION_KEY, []);
        return is_array($map) ? $map : [];
    }

    /** Lưu map */
    public static function save_map(array $map) {
        update_option(self::OPTION_KEY, $map, false);
        return $map;
    }

    /**
     * Ưu tiên key gọn:
     * - Nếu có paymentType: dùng paymentType => name
     * - Nếu không có type và id không quá dài (<= 6 ký tự): dùng id => name
     * - Nếu id quá dài nhưng không có type: vẫn lưu id (tránh mất thông tin)
     */
    private static function pick_keys($id, $type, $name) {
        $pairs = [];
        $id   = trim((string)$id);
        $type = trim((string)$type);
        $name = trim((string)$name);
        if ($name === '') return $pairs;
        if ($type !== '') {
            $pairs[$type] = $name;
        } elseif ($id !== '') {
            // chỉ lưu id dài nếu không có type
            $pairs[$id] = $name;
        }
        return $pairs;
    }

    /** Hợp nhất cặp key => name */
    public static function merge_pairs(array $pairs) {
        $map = self::get_map();
        foreach ($pairs as $k => $v) {
            $k = trim((string)$k);
            $v = trim((string)$v);
            if ($k !== '' && $v !== '') {
                $map[$k] = $v;
            }
        }
        return self::save_map($map);
    }

    /** Học từ /user/payment/list */
    public static function merge_from_payments(array $list) {
        $pairs = [];
        foreach ($list as $p) {
            $id   = $p['id'] ?? '';
            $type = $p['paymentType'] ?? '';
            $name = $p['paymentName'] ?? '';
            $pairs = array_merge($pairs, self::pick_keys($id, $type, $name));
        }
        return self::merge_pairs($pairs);
    }

    /** Học từ list ads / market */
    public static function merge_from_ads(array $ads) {
        $pairs = [];
        foreach ($ads as $it) {
            if (empty($it['payments']) || !is_array($it['payments'])) continue;
            foreach ($it['payments'] as $p) {
                if (!is_array($p)) continue;
                $id   = $p['id'] ?? ($p['paymentId'] ?? '');
                $type = $p['paymentType'] ?? '';
                $name = $p['paymentName'] ?? '';
                $pairs = array_merge($pairs, self::pick_keys($id, $type, $name));
            }
        }
        return self::merge_pairs($pairs);
    }

    /** Học từ detail ad */
    public static function merge_from_detail(array $detail) {
        $pairs = [];
        $lists = [];
        if (!empty($detail['payments']) && is_array($detail['payments'])) $lists[] = $detail['payments'];
        if (!empty($detail['paymentConfig']) && is_array($detail['paymentConfig'])) $lists[] = $detail['paymentConfig'];
        foreach ($lists as $lst) {
            foreach ($lst as $p) {
                if (!is_array($p)) continue;
                $id   = $p['id'] ?? ($p['paymentId'] ?? '');
                $type = $p['paymentType'] ?? '';
                $name = $p['paymentName'] ?? '';
                $pairs = array_merge($pairs, self::pick_keys($id, $type, $name));
            }
        }
        return self::merge_pairs($pairs);
    }

    /** Reset (không dùng trong UI nữa) */
    public static function reset() {
        delete_option(self::OPTION_KEY);
    }

    /**
     * Lấy map để hiển thị, ưu tiên loại bỏ key dài khi cùng tên có key ngắn hơn:
     * - Nếu nhiều key trùng tên: giữ key có độ dài ngắn nhất.
     */
    public static function get_map_compact() {
        $map = self::get_map();
        if (empty($map) || !is_array($map)) return [];
        $byName = [];
        foreach ($map as $k => $v) {
            $len = strlen($k);
            if (!isset($byName[$v]) || $len < $byName[$v]['len']) {
                $byName[$v] = ['key' => $k, 'len' => $len];
            }
        }
        $out = [];
        foreach ($byName as $name => $info) {
            $out[$info['key']] = $name;
        }
        return $out;
    }
}