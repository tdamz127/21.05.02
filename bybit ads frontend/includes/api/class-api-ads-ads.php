<?php
if (!defined('ABSPATH')) exit;

class Bybit_Ads_API extends Bybit_Ads_API_Base {

    public function fetch_ads_single_acc($api_key, $api_secret, $filters = []) {
        $payload = [
            'page' => (string)($filters['page'] ?? 1),
            'size' => (string)($filters['size'] ?? $this->page_size),
        ];
        foreach (['itemId','status','side','tokenId','currencyId'] as $k) {
            if (isset($filters[$k]) && $filters[$k] !== '') {
                $payload[$k] = (string)$filters[$k];
            }
        }

        $server_ts = $this->get_server_time_ms();
        $jsonBody = json_encode($payload, JSON_UNESCAPED_SLASHES);
        $sign = $this->sign_json($server_ts, $jsonBody, $api_key, $api_secret);
        $headers = [
            'Content-Type: application/json',
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];

        $res = $this->curl_post_proxy($this->api_base . '/v5/p2p/item/personal/list', $jsonBody, $headers, 25);
        if (!empty($res['error'])) return ['error'=>'cURL: '.$res['error']];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            error_log("[BYBIT_ADS] rc=$rc msg=$msg body=$body_raw");
            return ['error'=>"API error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }
        $items = $j['result']['items'] ?? [];
        $count = $j['result']['count'] ?? 0;
        $hidden = $j['result']['hiddenFlag'] ?? false;

        $norm = array_map(function($m){
            $sideMap = [0=>'Buy',1=>'Sell'];
            $statusMap = [10=>'Online',20=>'Offline',30=>'Completed'];
            return [
                'id' => $m['id'] ?? '',
                'userId' => $m['userId'] ?? '',
                'accountId' => $m['accountId'] ?? '',
                'nickName' => $m['nickName'] ?? '',
                'tokenId' => $m['tokenId'] ?? '',
                'currencyId' => $m['currencyId'] ?? '',
                'side' => $sideMap[$m['side'] ?? null] ?? '',
                'priceType' => $m['priceType'] ?? '',
                'price' => $m['price'] ?? '',
                'premium' => $m['premium'] ?? '',
                'lastQuantity' => $m['lastQuantity'] ?? '',
                'quantity' => $m['quantity'] ?? '',
                'minAmount' => $m['minAmount'] ?? '',
                'maxAmount' => $m['maxAmount'] ?? '',
                // SỬA: Thêm dòng này để lấy frozenQuantity
                'frozenQuantity' => $m['frozenQuantity'] ?? '',
                'status' => $statusMap[$m['status'] ?? null] ?? ('Code '.$m['status'] ?? ''),
                'remark' => $m['remark'] ?? '',
                'payments' => $m['payments'] ?? [],
                'paymentPeriod' => $m['paymentPeriod'] ?? '',
                'feeRate' => $m['feeRate'] ?? '',
                'itemType' => $m['itemType'] ?? '',
                'createDate' => $m['createDate'] ?? '',
                'updateDate' => $m['updateDate'] ?? '',
                'tradingPreferenceSet' => $m['tradingPreferenceSet'] ?? [],
                'paymentTerms' => $m['paymentTerms'] ?? [],
            ];
        }, $items);

        return ['data'=>$norm, 'meta'=>['count'=>$count, 'hiddenFlag'=>$hidden]];
    }

    public function fetch_ad_info_single_acc($api_key, $api_secret, $itemId) {
        if (!$itemId) return ['error'=>'itemId is required'];
        $payload = ['itemId' => (string)$itemId];
        $server_ts = $this->get_server_time_ms();
        $jsonBody = json_encode($payload, JSON_UNESCAPED_SLASHES);
        $sign = $this->sign_json($server_ts, $jsonBody, $api_key, $api_secret);
        $headers = [
            'Content-Type: application/json',
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];
        $res = $this->curl_post_proxy($this->api_base . '/v5/p2p/item/info', $jsonBody, $headers, 20);
        if (!empty($res['error'])) return ['error'=>'cURL: '.$res['error']];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            error_log("[BYBIT_AD_INFO] rc=$rc msg=$msg body=$body_raw");
            return ['error'=>"API error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }
        return ['data'=>$j['result'] ?? []];
    }

    public function create_ad_single_acc($api_key, $api_secret, $payload) {
        $server_ts = $this->get_server_time_ms();
        $jsonBody = json_encode($payload, JSON_UNESCAPED_SLASHES);
        $sign = $this->sign_json($server_ts, $jsonBody, $api_key, $api_secret);
        $headers = [
            'Content-Type: application/json',
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];
        $res = $this->curl_post_proxy($this->api_base . '/v5/p2p/item/create', $jsonBody, $headers, 25);
        if (!empty($res['error'])) return ['error'=>'cURL: '.$res['error']];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            error_log("[BYBIT_AD_CREATE] rc=$rc msg=$msg body=$body_raw");
            return ['error'=>"API error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }
        return ['data'=>$j['result'] ?? []];
    }

    public function fetch_user_payments($api_key, $api_secret) {
        $server_ts = $this->get_server_time_ms();
        $jsonBody = json_encode((object)[], JSON_UNESCAPED_SLASHES);
        $sign = $this->sign_json($server_ts, $jsonBody, $api_key, $api_secret);
        $headers = [
            'Content-Type: application/json',
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];
        $res = $this->curl_post_proxy($this->api_base . '/v5/p2p/user/payment/list', $jsonBody, $headers, 20);
        if (!empty($res['error'])) return ['error'=>'cURL: '.$res['error'], 'raw'=>$res];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            error_log("[BYBIT_PAYMENTS] rc=$rc msg=$msg body=$body_raw");
            $fallback = $this->fallback_fetch_user_payments_get($api_key, $api_secret);
            if (empty($fallback['error'])) return $fallback;
            return ['error'=>"API error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }
        $list = $j['result'] ?? [];
        $norm = array_map(function($p){
            $cfg = $p['paymentConfigVo'] ?? [];
            return [
                'id'            => $p['id'] ?? '',
                'paymentType'   => $p['paymentType'] ?? '',
                'paymentName'   => $cfg['paymentName'] ?? '',
                'realName'      => $p['realName'] ?? '',
                'bankName'      => $p['bankName'] ?? '',
                'accountNo'     => $p['accountNo'] ?? '',
                'online'        => $p['online'] ?? '',
                'visible'       => $p['visible'] ?? '',
                'currencyBalance' => $p['currencyBalance'] ?? [],
            ];
        }, $list);
        return ['data'=>$norm];
    }

    private function fallback_fetch_user_payments_get($api_key, $api_secret) {
        $server_ts = $this->get_server_time_ms();
        $query = '';
        $sign = $this->sign_query($server_ts, $query, $api_key, $api_secret);
        $headers = [
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];
        $res = $this->curl_get_proxy($this->api_base . '/v5/p2p/user/payment/list', $headers, 15);
        if (!empty($res['error'])) return ['error'=>'fallback GET cURL: '.$res['error'], 'raw'=>$res];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            return ['error'=>"fallback GET error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }
        $list = $j['result'] ?? [];
        $norm = array_map(function($p){
            $cfg = $p['paymentConfigVo'] ?? [];
            return [
                'id'            => $p['id'] ?? '',
                'paymentType'   => $p['paymentType'] ?? '',
                'paymentName'   => $cfg['paymentName'] ?? '',
                'realName'      => $p['realName'] ?? '',
                'bankName'      => $p['bankName'] ?? '',
                'accountNo'     => $p['accountNo'] ?? '',
                'online'        => $p['online'] ?? '',
                'visible'       => $p['visible'] ?? '',
                'currencyBalance' => $p['currencyBalance'] ?? [],
            ];
        }, $list);
        return ['data'=>$norm];
    }

    public function fetch_fund_balance($api_key, $api_secret, $coin) {
        $coin = strtoupper(trim($coin));
        if ($coin === '') return ['error'=>'coin is required'];
        $server_ts = $this->get_server_time_ms();
        $query = http_build_query(['accountType' => 'FUND','coin' => $coin], '', '&', PHP_QUERY_RFC3986);
        $sign = $this->sign_query($server_ts, $query, $api_key, $api_secret);
        $headers = [
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];
        $res = $this->curl_get_proxy($this->api_base . '/v5/asset/transfer/query-account-coins-balance?' . $query, $headers, 15);
        if (!empty($res['error'])) return ['error'=>'cURL: '.$res['error']];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            return ['error'=>"API error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }
        $balances = $j['result']['balance'] ?? [];
        $found = null;
        foreach ($balances as $b) { if (isset($b['coin']) && strtoupper($b['coin']) === $coin) { $found = $b; break; } }
        if (!$found) return ['error'=>'Coin not found in balance'];
        return ['data'=>[
            'coin' => $found['coin'] ?? $coin,
            'transferBalance' => $found['transferBalance'] ?? '',
            'walletBalance' => $found['walletBalance'] ?? '',
        ]];
    }

    public function update_ad_single_acc($api_key, $api_secret, $payload) {
        $server_ts = $this->get_server_time_ms();
        $jsonBody = json_encode($payload, JSON_UNESCAPED_SLASHES);
        $sign = $this->sign_json($server_ts, $jsonBody, $api_key, $api_secret);
        $headers = [
            'Content-Type: application/json',
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];
        $res = $this->curl_post_proxy($this->api_base . '/v5/p2p/item/update', $jsonBody, $headers, 25);
        if (!empty($res['error'])) return ['error'=>'cURL: '.$res['error']];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            error_log("[BYBIT_AD_UPDATE] rc=$rc msg=$msg body=$body_raw");
            return ['error'=>"API error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }
        return ['data'=>$j['result'] ?? []];
    }

    public function cancel_ad_single_acc($api_key, $api_secret, $itemId) {
        if (!$itemId) return ['error' => 'itemId is required'];

        $payload   = ['itemId' => (string)$itemId];
        $server_ts = $this->get_server_time_ms();
        $jsonBody  = json_encode($payload, JSON_UNESCAPED_SLASHES);
        $sign      = $this->sign_json($server_ts, $jsonBody, $api_key, $api_secret);
        $headers   = [
            'Content-Type: application/json',
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];

        $res = $this->curl_post_proxy($this->api_base . '/v5/p2p/item/cancel', $jsonBody, $headers, 20);
        if (!empty($res['error'])) return ['error' => 'cURL: '.$res['error']];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            error_log("[BYBIT_AD_CANCEL] rc=$rc msg=$msg body=$body_raw");
            return ['error'=>"API error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }
        return ['data'=>$j['result'] ?? []]; // null theo spec
    }

    public function fetch_ads_online($api_key, $api_secret, $filters = []) {
        $payload = [
            'tokenId'    => (string)($filters['tokenId'] ?? ''),
            'currencyId' => (string)($filters['currencyId'] ?? ''),
            'side'       => (string)($filters['side'] ?? ''),
            'page'       => (string)($filters['page'] ?? 1),
            'size'       => (string)($filters['size'] ?? 10),
        ];
        if ($payload['tokenId'] === '' || $payload['currencyId'] === '' || $payload['side'] === '') {
            return ['error' => 'tokenId, currencyId, side are required'];
        }

        $server_ts = $this->get_server_time_ms();
        $jsonBody  = json_encode($payload, JSON_UNESCAPED_SLASHES);
        $sign      = $this->sign_json($server_ts, $jsonBody, $api_key, $api_secret);
        $headers   = [
            'Content-Type: application/json',
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];

        $res = $this->curl_post_proxy($this->api_base . '/v5/p2p/item/online', $jsonBody, $headers, 25);
        if (!empty($res['error'])) return ['error'=>'cURL: '.$res['error']];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            error_log("[BYBIT_ADS_ONLINE] rc=$rc msg=$msg body=$body_raw");
            return ['error'=>"API error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }

        $items = $j['result']['items'] ?? [];
        $count = $j['result']['count'] ?? 0;
        $norm = array_map(function($m){
            $sideMap = [0=>'Buy',1=>'Sell'];
            return [
                'id'                => $m['id'] ?? '',
                'userId'            => $m['userId'] ?? '',
                'nickName'          => $m['nickName'] ?? '',
                'tokenId'           => $m['tokenId'] ?? '',
                'currencyId'        => $m['currencyId'] ?? '',
                'side'              => $sideMap[$m['side'] ?? null] ?? '',
                'price'             => $m['price'] ?? '',
                'lastQuantity'      => $m['lastQuantity'] ?? '',
                'minAmount'         => $m['minAmount'] ?? '',
                'maxAmount'         => $m['maxAmount'] ?? '',
                'payments'          => $m['payments'] ?? [],
                'recentOrderNum'    => $m['recentOrderNum'] ?? '',
                'recentExecuteRate' => $m['recentExecuteRate'] ?? '',
                'isOnline'          => $m['isOnline'] ?? false,
                'lastLogoutTime'    => $m['lastLogoutTime'] ?? '',
                'authTag'           => $m['authTag'] ?? [],
                'paymentPeriod'     => $m['paymentPeriod'] ?? '',
            ];
        }, $items);

        return ['data'=>$norm, 'meta'=>['count'=>$count, 'page'=>$payload['page'], 'size'=>$payload['size']]];
    }

    // --- NEW: Fetch User Info ---
    public function fetch_user_info_single_acc($api_key, $api_secret) {
        $server_ts = $this->get_server_time_ms();
        $jsonBody  = json_encode((object)[], JSON_UNESCAPED_SLASHES);
        $sign      = $this->sign_json($server_ts, $jsonBody, $api_key, $api_secret);
        $headers   = [
            'Content-Type: application/json',
            'X-BAPI-API-KEY: ' . $api_key,
            'X-BAPI-TIMESTAMP: ' . $server_ts,
            'X-BAPI-RECV-WINDOW: ' . $this->recv_window,
            'X-BAPI-SIGN: ' . $sign,
            'X-BAPI-SIGN-TYPE: 2',
        ];

        $res = $this->curl_post_proxy($this->api_base . '/v5/p2p/user/personal/info', $jsonBody, $headers, 20);
        if (!empty($res['error'])) return ['error'=>'cURL: '.$res['error']];
        $body_raw = $res['body'] ?? '';
        $j = json_decode($body_raw, true);
        $rc = $j['ret_code'] ?? $j['retCode'] ?? -1;
        if ($rc !== 0) {
            $msg = $j['ret_msg'] ?? $j['retMsg'] ?? 'Unknown';
            error_log("[BYBIT_USER_INFO] rc=$rc msg=$msg body=$body_raw");
            return ['error'=>"API error ($rc): ".$msg, 'raw'=>$body_raw, 'rc'=>$rc];
        }
        return ['data'=>$j['result'] ?? []];
    }
}