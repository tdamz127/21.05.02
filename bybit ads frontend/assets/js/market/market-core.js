(function ($) {
  if (!$) return;
  const cfg = window.BYBIT_ADS_MARKET || {};

  const refs = {
    $form: $('.bybit-market__form'),
    $status: $('.bybit-market__status'),
    $list: $('.bybit-market__list'),
    $barWrap: $('.bybit-market__progress'),
    $barFill: $('.bybit-market__progress-fill'),
    $barText: $('.bybit-market__progress-text'),
    $pagination: $('.bybit-market__pagination'),
    $token: $('.bybit-market__form').find('[name="tokenId"]'),
    $fiat:  $('.bybit-market__form').find('[name="currencyId"]'),
    $sideInput: $('.bybit-market__form').find('input[name="side"]'),
    $sideBtns:  $('.bybit-market__form').find('.market-side-btn'),
    $pageCur: $('.bybit-page-current'),
    $pageTot: $('.bybit-page-total'),
    $btnFirst: $('.bybit-page-btn[data-nav="first"]'),
    $btnPrev:  $('.bybit-page-btn[data-nav="prev"]'),
    $btnNext:  $('.bybit-page-btn[data-nav="next"]'),
    $btnLast:  $('.bybit-page-btn[data-nav="last"]'),
    $pageNums: $('.bybit-page-numbers')
  };

  const STATE = {
    DEFAULT_PAGE_SIZE: 10,
    lastQuery: null,
    totalPages: null,
    cachedPages: {},
    activePages: {},
    currentPage: 1,
    masterItems: [],
    
    // --- Filters State ---
    selectedPayments: [],
    // --- CHANGE: Đặt mặc định là false (TẮT) ---
    hideThirdAds: false,
    // ------------------------------------------
    minThresholdVal: null,
    maxThresholdVal: null,
    fiatAmountFilter: null,
    minExecRate: null, 
    // ---------------------

    paymentsMapCache: {},
    globalPaymentMap: null,
    groupsCache: [],
    cachedGroups: null,
    cachedAccountsByGroup: {},
    loadAllPromise: null,
    MAX_ACCOUNT_PICK_RETRY: 3,
    LS_KEY_GROUPS: 'bybit_market_groups',
    LS_KEY_ACCS: 'bybit_market_accountsByGroup',
    autoRefList: (cfg.autoRefresh || []).filter(v => Number(v) > 0).map(Number),
    autoRefTimer: null,
    autoRefOn: false,
    autoRefSec: null
  };

  const MAPS = {
    thirdGapMap: cfg.thirdGapMap || {},
    minThresholdsMap: cfg.minThresholds || {},
    maxThresholdsMap: cfg.maxThresholds || {}
  };

  function parseNumberLike(v) {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    if (!s) return null;
    let norm = s;
    if (s.includes(',')) norm = s.replace(/\./g, '').replace(/,/g, '.');
    const n = parseFloat(norm);
    return Number.isFinite(n) ? n : null;
  }
  function fmtDisplay(v, opts = {}) {
    const n = parseNumberLike(v);
    if (n === null) return v ?? '';
    const { maxFrac = 8, minFrac = 0 } = opts;
    return n.toLocaleString('en-US', { maximumFractionDigits: maxFrac, minimumFractionDigits: minFrac });
  }
  function setStatus(msg) { refs.$status.text(msg || ''); }
  function setProgress(percent, text) {
    const p = Math.max(0, Math.min(100, percent || 0));
    refs.$barFill.css('width', p + '%');
    if (p > 0 && p < 100) refs.$barFill.addClass('active'); else refs.$barFill.removeClass('active');
    const label = text || `${p}%`;
    refs.$barText.text(label);
    if (p > 0 && p < 100) refs.$barWrap.show(); else refs.$barWrap.hide();
  }
  function fillOptions($sel, list, placeholder) {
    $sel.empty();
    if (placeholder !== undefined && placeholder !== null) $sel.append(`<option value="">${placeholder}</option>`);
    (list || []).forEach(v => $sel.append(`<option value="${v}">${v}</option>`));
  }
  function logPaymentsForPage(items, label) {
    try {
      console.groupCollapsed(`[MARKET][payments][page ${label}]`);
      (items || []).forEach(it => {
        console.log({ adId: it.id, nickName: it.nickName, rawPayments: it.payments });
      });
      console.groupEnd();
    } catch (e) {
      console.warn('[MARKET][payments] log failed', e);
    }
  }

  window.BYBIT_MARKET_CORE = {
    cfg, refs, STATE, MAPS,
    parseNumberLike, fmtDisplay,
    setStatus, setProgress, fillOptions, logPaymentsForPage
  };
})(jQuery);