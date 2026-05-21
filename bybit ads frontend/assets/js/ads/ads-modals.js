(function () {
    if (typeof window === 'undefined') return;
    console.info('[BYBIT MODALS ENTRY] loaded');

    const core = window.BYBIT_ADS_MODALS_CORE || {};
    const detail = window.BYBIT_ADS_MODALS_DETAIL || {};
    const post = window.BYBIT_ADS_MODALS_POST || {};

    window.BYBIT_ADS_MODALS = { core, detail, post };
})();