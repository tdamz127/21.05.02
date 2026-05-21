<?php
if (!defined('ABSPATH')) exit;

class Bybit_Ads_Admin {
    const MENU_SLUG          = 'bybit-ads-frontend';
    const TAB_COIN           = 'coin';
    const TAB_FIAT           = 'fiat';
    const TAB_PAYMENT_DUR    = 'payment_duration';
    const TAB_PAYMENT_MAP    = 'payment_map';
    const TAB_SETTINGS       = 'settings';

    const OPTION_COINS       = 'bybit_ads_coins';
    const OPTION_FIATS       = 'bybit_ads_fiats';
    const OPTION_PAY_DURS    = 'bybit_ads_payment_durations';
    const OPTION_THIRD_GAP   = 'bybit_ads_third_gap_map';
    const OPTION_MIN_THRESH  = 'bybit_ads_min_thresholds';
    const OPTION_MAX_THRESH  = 'bybit_ads_max_thresholds';
    const OPTION_AUTO_REFRESH= 'bybit_ads_auto_refresh_intervals'; // Market Refresh
    const OPTION_AUTO_UPDATE_ADS = 'bybit_ads_auto_update_ads_intervals'; // NEW: Account Ads Update
    const OPTION_EXEC_RATES  = 'bybit_ads_exec_rates';
    const OPTION_MARKET_GROUPS = 'bybit_ads_market_groups';

    public static function init() {
        // SỬA: Thêm priority 99 để chạy sau khi menu cha đã được tạo
        add_action('admin_menu', [__CLASS__, 'register_menu'], 99);
        add_action('admin_post_bybit_ads_save_settings', [__CLASS__, 'handle_save']);
    }

    public static function register_menu() {
        // Thêm vào submenu của 'bybit-tools'
        add_submenu_page(
            'bybit-tools',                          // Slug menu cha
            __('Bybit Ads Frontend', 'bybit-ads'),  // Page title
            __('Bybit Ads', 'bybit-ads'),           // Menu title
            'manage_options',                       // Capability
            self::MENU_SLUG,                        // Menu slug
            [__CLASS__, 'render_page']              // Callback function
        );
    }

    public static function render_page() {
        if (!current_user_can('manage_options')) return;
        $active_tab = sanitize_key($_GET['tab'] ?? self::TAB_COIN);
        $tabs = [
            self::TAB_COIN => __('Coin', 'bybit-ads'), self::TAB_FIAT => __('Fiat', 'bybit-ads'),
            self::TAB_PAYMENT_DUR => __('Payment Duration', 'bybit-ads'), self::TAB_PAYMENT_MAP => __('Phương thức thanh toán', 'bybit-ads'),
            self::TAB_SETTINGS => __('Settings', 'bybit-ads'),
        ];
        ?>
        <div class="wrap">
            <h1><?php esc_html_e('Bybit Ads Frontend - Settings', 'bybit-ads'); ?></h1>
            <h2 class="nav-tab-wrapper" style="margin-top:18px;">
                <?php foreach ($tabs as $slug => $label): ?>
                    <a href="<?php echo esc_url(add_query_arg(['tab' => $slug])); ?>" class="nav-tab <?php echo $active_tab === $slug ? 'nav-tab-active' : ''; ?>"><?php echo esc_html($label); ?></a>
                <?php endforeach; ?>
            </h2>
            <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" style="margin-top:18px;" enctype="multipart/form-data">
                <?php wp_nonce_field('bybit_ads_save_settings', 'bybit_ads_nonce'); ?>
                <input type="hidden" name="action" value="bybit_ads_save_settings">
                <input type="hidden" name="tab" value="<?php echo esc_attr($active_tab); ?>">
                <?php
                switch ($active_tab) {
                    case self::TAB_COIN: self::render_tab_coin(); break;
                    case self::TAB_FIAT: self::render_tab_fiat(); break;
                    case self::TAB_PAYMENT_DUR: self::render_tab_payment_duration(); break;
                    case self::TAB_PAYMENT_MAP: self::render_tab_payment_map(); break;
                    case self::TAB_SETTINGS: self::render_tab_settings(); break;
                    default: self::render_tab_coin(); break;
                }
                if (!in_array($active_tab, [self::TAB_PAYMENT_MAP], true)) echo '<p><button type="submit" class="button button-primary">Save</button></p>';
                ?>
            </form>
        </div>
        <?php
    }

    public static function handle_save() {
        if (!current_user_can('manage_options')) wp_die(__('Not allowed', 'bybit-ads'));
        check_admin_referer('bybit_ads_save_settings', 'bybit_ads_nonce');
        $tab = sanitize_key($_POST['tab'] ?? self::TAB_COIN);

        if ($tab === self::TAB_COIN) {
            $raw = wp_unslash($_POST['bybit_ads_coins_raw'] ?? '');
            $out = array_filter(array_map('trim', preg_split('/\r\n|\r|\n/', $raw)), 'strlen');
            update_option(self::OPTION_COINS, array_values(array_unique($out)));
        } elseif ($tab === self::TAB_FIAT) {
            $raw = wp_unslash($_POST['bybit_ads_fiats_raw'] ?? '');
            $out = array_filter(array_map('trim', preg_split('/\r\n|\r|\n/', $raw)), 'strlen');
            update_option(self::OPTION_FIATS, array_values(array_unique($out)));
        } elseif ($tab === self::TAB_PAYMENT_DUR) {
            $raw = wp_unslash($_POST['bybit_ads_payment_durations_raw'] ?? '');
            $lines = preg_split('/\r\n|\r|\n/', $raw); $out = [];
            foreach ($lines as $ln) { if (preg_match('/^(\d+)\s*m?$/i', trim($ln), $m)) $out[] = $m[1]; }
            update_option(self::OPTION_PAY_DURS, array_unique($out));
        } elseif ($tab === self::TAB_PAYMENT_MAP) {
            if (!class_exists('Bybit_Ads_Paymap')) wp_die('Missing Class Paymap');
            $map = Bybit_Ads_Paymap::get_map(); $act = $_POST['action_payment_map'] ?? '';
            if ($act === 'add') {
                $k = trim($_POST['pm_add_key']??''); $v = trim($_POST['pm_add_name']??'');
                if ($k && $v) { $map[$k] = $v; Bybit_Ads_Paymap::save_map($map); }
            } elseif (str_starts_with($act, 'edit:')) {
                $orig = substr($act, 5); $nk = trim($_POST['pm_row_key'][$orig]??$orig); $nv = trim($_POST['pm_row_name'][$orig]??'');
                if ($nk && $nv) { unset($map[$orig]); $map[$nk] = $nv; Bybit_Ads_Paymap::save_map($map); }
            } elseif (str_starts_with($act, 'del:')) {
                unset($map[substr($act, 4)]); Bybit_Ads_Paymap::save_map($map);
            } elseif ($act === 'bulk_del') {
                foreach (($_POST['pm_sel']??[]) as $orig) unset($map[$orig]);
                Bybit_Ads_Paymap::save_map($map);
            } elseif ($act === 'upload_xlsx') {
                require_once __DIR__ . '/lib/simple-xlsx.php';
                if ($file = $_FILES['pm_xlsx'] ?? null) {
                    $rows = Bybit_SimpleXLSX::parse($file['tmp_name'], $err);
                    if ($rows) {
                        $added=0; foreach ($rows as $r) {
                            $c=trim($r[0]??''); $n=trim($r[1]??''); if($c&&$n&&!isset($map[$c])) { $map[$c]=$n; $added++; }
                        }
                        Bybit_Ads_Paymap::save_map($map);
                        add_action('admin_notices', function() use ($added){ echo '<div class="notice notice-success"><p>Đã nhập '.$added.' PTTT.</p></div>'; });
                    }
                }
            }
        } elseif ($tab === self::TAB_SETTINGS) {
            // Handle Group Refresh Logic
            if (!empty($_POST['refresh_groups'])) {
                $creds = new Bybit_Ads_Creds_Loader();
                $creds->list_groups(true); // Force refresh = true
                wp_redirect(add_query_arg(['page' => self::MENU_SLUG, 'tab' => $tab, 'msg' => 'refreshed'], admin_url('admin.php'))); 
                exit;
            }

            // Third Gap
            $coins = $_POST['third_gap_coin']??[]; $vals = $_POST['third_gap_val']??[]; $map3 = [];
            foreach ($coins as $i => $c) {
                $c = strtoupper(trim($c)); $v = floatval($vals[$i]??0);
                if ($c && $v > 0) $map3[$c] = $v;
            }
            update_option(self::OPTION_THIRD_GAP, $map3);

            // Min Thresh
            $mCoins = $_POST['min_thresh_coin']??[]; $mLists = $_POST['min_thresh_list']??[]; $mapMin = [];
            foreach ($mCoins as $i => $c) {
                $c = strtoupper(trim($c)); $l = trim($mLists[$i]??'');
                if ($c && $l) {
                    $arr = array_filter(array_map('trim', explode("\n", $l)), 'is_numeric');
                    if ($arr) $mapMin[$c] = array_values($arr);
                }
            }
            update_option(self::OPTION_MIN_THRESH, $mapMin);

            // Max Thresh
            $xCoins = $_POST['max_thresh_coin']??[]; $xLists = $_POST['max_thresh_list']??[]; $mapMax = [];
            foreach ($xCoins as $i => $c) {
                $c = strtoupper(trim($c)); $l = trim($xLists[$i]??'');
                if ($c && $l) {
                    $arr = array_filter(array_map('trim', explode("\n", $l)), 'is_numeric');
                    if ($arr) $mapMax[$c] = array_values($arr);
                }
            }
            update_option(self::OPTION_MAX_THRESH, $mapMax);

            // Auto Refresh Market
            $ar = wp_unslash($_POST['auto_refresh_intervals']??'');
            $ai = array_filter(array_map('intval', preg_split('/\r\n|\r|\n/', $ar)), fn($v)=>$v>0);
            update_option(self::OPTION_AUTO_REFRESH, array_values(array_unique($ai)));

            // NEW: Auto Update Account Ads
            $au = wp_unslash($_POST['auto_update_ads_intervals']??'');
            $aui = array_filter(array_map('intval', preg_split('/\r\n|\r|\n/', $au)), fn($v)=>$v>0);
            update_option(self::OPTION_AUTO_UPDATE_ADS, array_values(array_unique($aui)));

            // Exec Rates
            $er = wp_unslash($_POST['exec_rates']??'');
            $el = [];
            foreach (preg_split('/\r\n|\r|\n/', $er) as $ln) {
                $ln = str_replace(['%',' '],'',$ln); if(is_numeric($ln) && $ln>0 && $ln<=100) $el[]=(float)$ln;
            }
            sort($el); update_option(self::OPTION_EXEC_RATES, array_unique($el));

            // Market Groups
            $mGroups = isset($_POST['market_groups']) && is_array($_POST['market_groups']) ? $_POST['market_groups'] : [];
            update_option(self::OPTION_MARKET_GROUPS, $mGroups);
        }
        wp_redirect(add_query_arg(['page' => self::MENU_SLUG, 'tab' => $tab], admin_url('admin.php'))); exit;
    }

    private static function render_tab_coin() {
        $raw = implode("\n", get_option(self::OPTION_COINS, []));
        echo '<table class="form-table"><tr><th>Coins</th><td><textarea name="bybit_ads_coins_raw" rows="8" style="width:320px;">'.esc_textarea($raw).'</textarea></td></tr></table>';
    }
    private static function render_tab_fiat() {
        $raw = implode("\n", get_option(self::OPTION_FIATS, []));
        echo '<table class="form-table"><tr><th>Fiats</th><td><textarea name="bybit_ads_fiats_raw" rows="8" style="width:320px;">'.esc_textarea($raw).'</textarea></td></tr></table>';
    }
    private static function render_tab_payment_duration() {
        $raw = implode("\n", array_map(fn($v)=>$v.'m', get_option(self::OPTION_PAY_DURS, [])));
        echo '<table class="form-table"><tr><th>Payment Durations</th><td><textarea name="bybit_ads_payment_durations_raw" rows="6" style="width:320px;">'.esc_textarea($raw).'</textarea></td></tr></table>';
    }

    private static function render_tab_payment_map() {
        if (!class_exists('Bybit_Ads_Paymap')) { echo '<p>Missing Paymap Class</p>'; return; }
        $map = Bybit_Ads_Paymap::get_map();
        ?>
        <h3>Thêm thủ công / Upload XLSX</h3>
        <table class="form-table" style="max-width:700px;">
            <tr><th>Thủ công</th><td>
                <input type="text" name="pm_add_key" placeholder="Code"> <input type="text" name="pm_add_name" placeholder="Name">
                <button class="button button-secondary" type="submit" name="action_payment_map" value="add">Add</button>
            </td></tr>
            <tr><th>Upload XLSX</th><td>
                <input type="file" name="pm_xlsx" accept=".xlsx"> <button class="button" type="submit" name="action_payment_map" value="upload_xlsx">Upload</button>
            </td></tr>
        </table>
        <h3>Danh sách (<?php echo count($map); ?>)</h3>
        <div>
            <button type="button" class="button" id="pm-select-all">All</button> <button type="button" class="button" id="pm-deselect-all">None</button>
            <button class="button" type="submit" name="action_payment_map" value="bulk_del" onclick="return confirm('Xóa chọn?');">Del Selected</button>
        </div>
        <table class="widefat striped" style="max-width:900px; margin-top:5px;">
            <thead><tr><th width="30">#</th><th width="30"></th><th>Key</th><th>Name</th><th width="140">Act</th></tr></thead>
            <tbody>
            <?php $i=0; foreach($map as $k=>$v): $i++; ?>
            <tr>
                <td><?php echo $i; ?></td>
                <td><input type="checkbox" class="pm-row-checkbox" name="pm_sel[]" value="<?php echo esc_attr($k); ?>"></td>
                <td><input type="text" name="pm_row_key[<?php echo esc_attr($k); ?>]" value="<?php echo esc_attr($k); ?>" class="regular-text"></td>
                <td><input type="text" name="pm_row_name[<?php echo esc_attr($k); ?>]" value="<?php echo esc_attr($v); ?>" class="regular-text"></td>
                <td>
                    <button class="button button-small" type="submit" name="action_payment_map" value="edit:<?php echo esc_attr($k); ?>">Lưu</button>
                    <button class="button button-small" type="submit" name="action_payment_map" value="del:<?php echo esc_attr($k); ?>" onclick="return confirm('Xóa?');">Xóa</button>
                </td>
            </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <script>document.getElementById('pm-select-all')?.addEventListener('click',()=>document.querySelectorAll('.pm-row-checkbox').forEach(c=>c.checked=true));document.getElementById('pm-deselect-all')?.addEventListener('click',()=>document.querySelectorAll('.pm-row-checkbox').forEach(c=>c.checked=false));</script>
        <?php
    }

    private static function render_tab_settings() {
        if(($_GET['msg']??'')==='refreshed') echo '<div class="notice notice-success is-dismissible"><p>Đã cập nhật danh sách nhóm từ Google Sheet.</p></div>';

        $map3 = get_option(self::OPTION_THIRD_GAP, []);
        $mapMin = get_option(self::OPTION_MIN_THRESH, []);
        $mapMax = get_option(self::OPTION_MAX_THRESH, []);
        $ar = get_option(self::OPTION_AUTO_REFRESH, []);
        $au = get_option(self::OPTION_AUTO_UPDATE_ADS, []); // NEW
        $er = get_option(self::OPTION_EXEC_RATES, []);
        
        $creds = new Bybit_Ads_Creds_Loader();
        $allG = $creds->list_groups()['data'] ?? [];
        $savedG = get_option(self::OPTION_MARKET_GROUPS, []);
        ?>
        
        <div style="display:flex;align-items:center;gap:10px;">
            <h3>Lựa chọn nhóm tài khoản chạy Market</h3>
            <!-- Button Cập nhật nhóm mới -->
            <button type="submit" name="refresh_groups" value="1" class="button button-secondary button-small">🔄 Cập nhật nhóm mới</button>
        </div>
        <div style="max-height:150px;overflow-y:auto;border:1px solid #ddd;padding:10px;background:#fff;margin-bottom:20px;max-width:600px;">
            <?php if(!$allG): echo 'Không tìm thấy nhóm.'; else: foreach($allG as $g): ?>
                <label style="display:block;margin-bottom:3px;"><input type="checkbox" name="market_groups[]" value="<?php echo esc_attr($g); ?>" <?php checked(in_array($g, $savedG)); ?>> <?php echo esc_html($g); ?></label>
            <?php endforeach; endif; ?>
        </div>

        <h3>Khoảng cách min max (3rd)</h3>
        <div id="third-gap-rows">
            <?php foreach($map3 as $c=>$v): ?>
            <div style="display:flex;gap:5px;margin-bottom:5px;"><input type="text" name="third_gap_coin[]" value="<?php echo esc_attr($c); ?>" style="width:100px"><input type="number" step="0.0001" name="third_gap_val[]" value="<?php echo esc_attr($v); ?>" style="width:100px"></div>
            <?php endforeach; ?>
        </div>
        <button type="button" class="button" onclick="addGenRow('third-gap-rows','third_gap')">Thêm dòng</button>

        <h3>Bộ lọc Min cao</h3>
        <div id="min-thresh-rows">
            <?php foreach($mapMin as $c=>$arr): ?>
            <div style="display:flex;gap:5px;margin-bottom:5px;"><input type="text" name="min_thresh_coin[]" value="<?php echo esc_attr($c); ?>" style="width:100px"><textarea name="min_thresh_list[]" rows="2" style="width:150px"><?php echo esc_textarea(implode("\n", $arr)); ?></textarea></div>
            <?php endforeach; ?>
        </div>
        <button type="button" class="button" onclick="addGenRow('min-thresh-rows','min_thresh',true)">Thêm dòng</button>

        <h3>Bộ lọc Max thấp</h3>
        <div id="max-thresh-rows">
            <?php foreach($mapMax as $c=>$arr): ?>
            <div style="display:flex;gap:5px;margin-bottom:5px;"><input type="text" name="max_thresh_coin[]" value="<?php echo esc_attr($c); ?>" style="width:100px"><textarea name="max_thresh_list[]" rows="2" style="width:150px"><?php echo esc_textarea(implode("\n", $arr)); ?></textarea></div>
            <?php endforeach; ?>
        </div>
        <button type="button" class="button" onclick="addGenRow('max-thresh-rows','max_thresh',true)">Thêm dòng</button>

        <div style="display:flex; gap:20px; margin-top:20px; flex-wrap:wrap;">
            <div>
                <h3>Tỷ lệ hoàn thành (%)</h3>
                <textarea name="exec_rates" rows="5" style="width:200px;"><?php echo esc_textarea(implode("\n", $er)); ?></textarea>
            </div>
            <div>
                <h3>Auto Refresh Market (giây)</h3>
                <textarea name="auto_refresh_intervals" rows="5" style="width:200px;"><?php echo esc_textarea(implode("\n", $ar)); ?></textarea>
            </div>
            <!-- NEW -->
            <div>
                <h3>Auto Update Account Ads (giây)</h3>
                <textarea name="auto_update_ads_intervals" rows="5" style="width:200px;"><?php echo esc_textarea(implode("\n", $au)); ?></textarea>
                <p class="description">Mỗi dòng 1 số. Dòng 1 là mặc định.</p>
            </div>
        </div>

        <script>
        function addGenRow(id, pfx, isText=false) {
            const d = document.createElement('div'); d.style='display:flex;gap:5px;margin-bottom:5px;';
            d.innerHTML = `<input type="text" name="${pfx}_coin[]" placeholder="Coin" style="width:100px">` +
                (isText ? `<textarea name="${pfx}_list[]" rows="2" style="width:150px"></textarea>` : `<input type="number" step="0.0001" name="${pfx}_val[]" style="width:100px">`);
            document.getElementById(id).appendChild(d);
        }
        </script>
        <?php
    }

    public static function get_tokens() { return array_values(array_filter(get_option(self::OPTION_COINS, []), 'strlen')); }
    public static function get_fiats() { return array_values(array_filter(get_option(self::OPTION_FIATS, []), 'strlen')); }
    public static function get_payment_durations() { return array_values(array_filter(get_option(self::OPTION_PAY_DURS, []), fn($v)=>is_numeric($v))); }
    public static function get_third_gap_map() { return get_option(self::OPTION_THIRD_GAP, []); }
    public static function get_min_thresholds() { return get_option(self::OPTION_MIN_THRESH, []); }
    public static function get_max_thresholds() { return get_option(self::OPTION_MAX_THRESH, []); }
    public static function get_exec_rates() { return get_option(self::OPTION_EXEC_RATES, []); }
    public static function get_auto_update_ads_intervals() { return get_option(self::OPTION_AUTO_UPDATE_ADS, [60, 120, 300]); } // NEW Helper
}