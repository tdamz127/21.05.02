<?php
if (!defined('ABSPATH')) exit;

class Bybit_Ads_API_Base {
    protected $api_base;
    protected $recv_window = 20000;
    protected $proxy_host  = '82.24.73.237:6443';
    protected $proxy_auth  = 'proxyadminz:ambition20';
    protected $page_size   = 50;
    protected $max_pages   = 5;
    protected $sleep_us    = 20000;

    public function __construct() {
        $this->api_base = BYBIT_ADS_API_BASE ?: 'https://api.bybit.com';
    }

    protected function get_server_time_ms() {
        $resp = wp_remote_get($this->api_base . '/v5/market/time', ['timeout'=>10, 'sslverify'=>false]);
        $j = json_decode(wp_remote_retrieve_body($resp), true);
        if (isset($j['time'])) return intval($j['time']);
        if (isset($j['result']['timeSecond'])) return intval($j['result']['timeSecond'])*1000;
        return intval(round(microtime(true)*1000));
    }

    protected function sign_json($ts, $jsonBody, $api_key, $api_secret) {
        $plain = $ts . $api_key . $this->recv_window . $jsonBody;
        return hash_hmac('sha256', $plain, $api_secret);
    }

    protected function sign_query($ts, $queryString, $api_key, $api_secret) {
        $plain = $ts . $api_key . $this->recv_window . $queryString;
        return hash_hmac('sha256', $plain, $api_secret);
    }

    protected function curl_post_proxy($url, $body, $headers, $timeout=20) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_PROXY => $this->proxy_host,
            CURLOPT_PROXYUSERPWD => $this->proxy_auth,
            CURLOPT_PROXYTYPE => CURLPROXY_HTTP,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_HEADER => true,
        ]);
        $resp = curl_exec($ch);
        $err  = curl_error($ch);
        $info = curl_getinfo($ch);
        curl_close($ch);
        if ($err) return ['error'=>$err,'info'=>$info];
        $hs = $info['header_size'] ?? 0;
        return ['body'=>substr($resp,$hs), 'header'=>substr($resp,0,$hs), 'info'=>$info];
    }

    protected function curl_get_proxy($url, $headers, $timeout=20) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_PROXY => $this->proxy_host,
            CURLOPT_PROXYUSERPWD => $this->proxy_auth,
            CURLOPT_PROXYTYPE => CURLPROXY_HTTP,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_HEADER => true,
        ]);
        $resp = curl_exec($ch);
        $err  = curl_error($ch);
        $info = curl_getinfo($ch);
        curl_close($ch);
        if ($err) return ['error'=>$err,'info'=>$info];
        $hs = $info['header_size'] ?? 0;
        return ['body'=>substr($resp,$hs), 'header'=>substr($resp,0,$hs), 'info'=>$info];
    }
}