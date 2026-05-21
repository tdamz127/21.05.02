(function ($, CORE) {
  if (!$ || !CORE) return;
  const { refs, STATE, MAPS, parseNumberLike, fmtDisplay, setStatus, logPaymentsForPage } = CORE;
  const FILTERS = window.BYBIT_MARKET_FILTERS;

  function renderHeaderRow() {
    return `
      <div class="market-header-row">
        <div class="market-header-cell">Nhà Quảng Cáo</div>
        <div class="market-header-cell">Giá</div>
        <div class="market-header-cell">Khả Dụng | Hạn Mức</div>
        <div class="market-header-cell">Phương Thức Thanh Toán</div>
        <div class="market-header-cell">Ad ID</div>
      </div>`;
  }

  function resolveAccKey(it) {
    const sel = refs.$form.find('[name="acc_idx"]').val?.() || refs.$form.find('[name="acc_idx"]').val();
    return sel ? String(sel).trim() : '';
  }

  function formatPaymentsForRow(it) {
    const list = it.payments || [];
    const accKey = resolveAccKey(it);
    const payMapAcc = STATE.paymentsMapCache[accKey] || {};
    const payMapGlobal = STATE.globalPaymentMap || {};
    const names = list
      .map(function (p) {
        if (typeof p === 'object' && p !== null) return p.paymentName || p.paymentType || '';
        const id = String(p || '').trim();
        return payMapAcc[id] || payMapGlobal[id] || id;
      })
      .filter(Boolean);
    return names;
  }

  function renderRows(items) {
    refs.$list.empty();
    
    if (!items || !items.length) {
      refs.$list.html('<div class="market-empty">Không có kết quả phù hợp với bộ lọc.</div>');
      window.BYBIT_MARKET_FETCH.hidePagination();
      return;
    }

    let htmlBuffer = renderHeaderRow();

    const rowsHtml = items.map(it => {
      const paymentsArr = formatPaymentsForRow(it);
      const execRate = (it.recentExecuteRate ?? it.recentExecuteRate === 0) ? `${it.recentExecuteRate}%` : '—';
      const orders = it.recentOrderNum ?? '—';
      const period = it.paymentPeriod ?? '—';
      const price = parseNumberLike(it.price);
      const priceDisp = fmtDisplay(it.price);
      const qty   = fmtDisplay(it.lastQuantity);
      const minA  = parseNumberLike(it.minAmount);
      const maxA  = parseNumberLike(it.maxAmount);
      const minADisp = fmtDisplay(it.minAmount);
      const maxADisp = fmtDisplay(it.maxAmount);
      const token = (it.tokenId || '').toUpperCase();
      const fiat  = (it.currencyId || '').toUpperCase();

      let limitCoinLine = '';
      if (price && price > 0 && minA !== null && maxA !== null) {
        const minCoin = (minA / price).toFixed(2);
        const maxCoin = (maxA / price).toFixed(2);
        limitCoinLine = `(${minCoin} ~ ${maxCoin} ${token})`;
      }

      const paymentBadges = paymentsArr.map(name => `<span class="market-chip">${name}</span>`).join('') || '<span class="market-chip market-chip--ghost">No payment</span>';
      const avatarChar = (it.nickName || 'U').trim().charAt(0).toUpperCase();

      // Chỉ hiện mã số ID, không hiện chữ "Ad ID:"
      const adIdHtml = `<div class="market-adid" title="Click để copy">${it.id || ''}</div>`;

      return `<div class="market-card">
          <div class="market-card__left">
            <div class="market-avatar">${avatarChar}</div>
            <div class="market-maker">
              <div class="market-maker__name">${it.nickName || ''}</div>
              <div class="market-maker__stats">
                <span>${orders} Lệnh</span>
                <span class="dot">•</span>
                <span>${execRate}</span>
              </div>
              <div class="market-maker__period">⏱ ${period}p</div>
            </div>
          </div>
          <div class="market-card__price">
            <div class="market-price">
              <span class="market-price__value">${priceDisp}</span>
              <span class="market-price__fiat">${fiat || ''}</span>
            </div>
          </div>
          <div class="market-card__amount">
            <div class="row">
              <span class="val">${qty} ${token}</span>
            </div>
            <div class="row">
              <span class="val">${minADisp} ~ ${maxADisp} ${fiat}</span>
            </div>
            ${limitCoinLine ? `
            <div class="row limit-coin-row">
              <span class="label"></span>
              <span class="val limit-coin">${limitCoinLine}</span>
            </div>` : ``}
          </div>
          <div class="market-card__payments">
            ${paymentBadges}
          </div>
          <div class="market-card__adid">
            ${adIdHtml}
          </div>
        </div>`;
    });

    htmlBuffer += rowsHtml.join('');
    refs.$list.html(htmlBuffer);

    window.BYBIT_MARKET_FETCH.showPagination(true);
  }

  function updatePagerUI(page) {
    refs.$pageCur.text(page);
    refs.$pageTot.text(STATE.totalPages || '?');
    refs.$btnFirst.prop('disabled', page <= 1);
    refs.$btnPrev.prop('disabled', page <= 1);
    if (STATE.totalPages) { 
        refs.$btnNext.prop('disabled', page >= STATE.totalPages); 
        refs.$btnLast.prop('disabled', page >= STATE.totalPages); 
    } else { 
        refs.$btnNext.prop('disabled', false); 
        refs.$btnLast.prop('disabled', false); 
    }
    renderPageNumbers(page, STATE.totalPages);
  }

  function renderPageNumbers(current, total) {
    refs.$pageNums.empty();
    
    let $container = refs.$pageNums.find('.bybit-page-numbers');
    if (!$container.length) {
        $container = $('<div class="bybit-page-numbers"></div>');
        refs.$pageNums.append($container);
    } else {
        $container.empty();
    }

    if (!total || total < 2) return;
    const pages = calcPageList(current, total);
    let pagerHtml = '';
    pages.forEach(p => {
      if (p === '...') pagerHtml += '<span class="bybit-page-dots">...</span>';
      else {
        const activeClass = (p === current) ? ' active' : '';
        pagerHtml += `<button type="button" class="bybit-page-num${activeClass}" data-page="${p}">${p}</button>`;
      }
    });
    pagerHtml += `<span class="bybit-page-total">Trang ${current} / ${total}</span>`;
    $container.html(pagerHtml);
  }

  function calcPageList(current, total) {
    const set = new Set();
    set.add(1); set.add(total);
    for (let d = -2; d <= 2; d++) {
      const p = current + d;
      if (p >= 1 && p <= total) set.add(p);
    }
    const arr = Array.from(set).sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      if (i > 0 && arr[i] - arr[i - 1] > 1) out.push('...');
      out.push(arr[i]);
    }
    return out;
  }

  function collectPaymentOptions(items) {
    const set = new Set();
    items.forEach(it => { formatPaymentsForRow(it).forEach(name => set.add(name)); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function fillPaymentOptions(list) {
    // Fallback cho hàm cũ
    if (window.BYBIT_MARKET_FILTERS && window.BYBIT_MARKET_FILTERS.filterUI.$filterSelect) {
        const $sel = window.BYBIT_MARKET_FILTERS.filterUI.$filterSelect;
        $sel.empty();
        if (!list || !list.length) return;
        const opts = list.map(v => `<option value="${v}">${v}</option>`).join('');
        $sel.html(opts);
    }
  }

  // --- FILTER LOGIC ---
  
  function isThirdAd(it) {
    if (!STATE.hideThirdAds) return false;
    const token = (it.tokenId || '').toUpperCase();
    const thresholdRaw = token && MAPS.thirdGapMap ? MAPS.thirdGapMap[token] : null;
    const threshold = thresholdRaw !== undefined ? parseFloat(thresholdRaw) : null;
    
    // Nếu chưa cấu hình ngưỡng gap, coi như không phải 3rd party (hoặc logic ngược lại tùy bạn)
    if (threshold === null || !Number.isFinite(threshold)) return false;

    const minA = parseNumberLike(it.minAmount);
    const maxA = parseNumberLike(it.maxAmount);
    const price = parseNumberLike(it.price);
    if (minA === null || maxA === null || price === null || price <= 0) return false;
    
    const gapFiat = maxA - minA;
    if (gapFiat < 0) return false; // Dữ liệu lỗi
    const gapCoin = gapFiat / price;
    
    // Nếu chênh lệch (Min - Max) quy đổi ra coin mà NHỎ HƠN ngưỡng -> coi là 3rd Party Ads
    return gapCoin <= threshold;
  }

  function isMinTooHigh(it) {
    if (!STATE.minThresholdVal || !Number.isFinite(STATE.minThresholdVal)) return false;
    const price = parseNumberLike(it.price);
    const minA  = parseNumberLike(it.minAmount);
    if (price === null || price <= 0 || minA === null) return false;
    const minCoin = minA / price;
    // Lọc: Nếu Min Limit của ad (quy ra coin) > Giá trị user chọn -> Ẩn
    return minCoin > STATE.minThresholdVal;
  }

  function isMaxTooLow(it) {
    if (!STATE.maxThresholdVal || !Number.isFinite(STATE.maxThresholdVal)) return false;
    const price = parseNumberLike(it.price);
    const maxA  = parseNumberLike(it.maxAmount);
    if (price === null || price <= 0 || maxA === null) return false;
    const maxCoin = maxA / price;
    // Lọc: Nếu Max Limit của ad (quy ra coin) < Giá trị user chọn -> Ẩn
    return maxCoin < STATE.maxThresholdVal;
  }

  function isFiatOutsideRange(it) {
    if (!Number.isFinite(STATE.fiatAmountFilter)) return false;
    const minA = parseNumberLike(it.minAmount);
    const maxA = parseNumberLike(it.maxAmount);
    if (minA === null || maxA === null) return false;
    
    // Người dùng muốn mua số tiền X. Ad phải thỏa mãn: Min <= X <= Max
    const want = STATE.fiatAmountFilter;
    // Nếu số tiền muốn mua nằm ngoài khoảng [Min, Max] của Ad -> Ẩn
    return !(want >= minA && want <= maxA);
  }

  function rebuildPagesFromItems(items) {
    const pages = {};
    const size = STATE.DEFAULT_PAGE_SIZE;
    items.forEach((it, idx) => {
      const p = Math.floor(idx / size) + 1;
      if (!pages[p]) pages[p] = [];
      pages[p].push(it);
    });
    STATE.activePages = pages;
    STATE.totalPages = Math.max(1, Math.ceil((items.length || 0) / size));
    STATE.currentPage = 1;
  }

  function describeFilters() {
    const parts = [];
    const tokenName = (refs.$token.val() || 'Coin').toUpperCase();

    if (STATE.selectedPayments.length) {
        parts.push(`PTTT: ${STATE.selectedPayments.length} chọn`);
    }
    if (STATE.hideThirdAds) {
        parts.push('Ẩn 3rd');
    }
    if (STATE.minThresholdVal) {
        parts.push(`Min > ${STATE.minThresholdVal} ${tokenName}`);
    }
    if (STATE.maxThresholdVal) {
        parts.push(`Max < ${STATE.maxThresholdVal} ${tokenName}`);
    }
    if (Number.isFinite(STATE.fiatAmountFilter)) {
        parts.push(`Fiat = ${STATE.fiatAmountFilter}`);
    }
    if (Number.isFinite(STATE.minExecRate)) {
        parts.push(`Exec >= ${STATE.minExecRate}%`);
    }
    
    if (!parts.length) return '';
    return ` (Lọc: ${parts.join(' | ')})`;
  }

  function applyFilterAndRender() {
    console.log('[DEBUG] applyFilterAndRender called with STATE:', {
        totalMaster: STATE.masterItems ? STATE.masterItems.length : 0,
        selectedPayments: STATE.selectedPayments,
        hideThirdAds: STATE.hideThirdAds,
        minExecRate: STATE.minExecRate,
        minThreshold: STATE.minThresholdVal,
        maxThreshold: STATE.maxThresholdVal,
        fiatAmount: STATE.fiatAmountFilter
    });

    if (!STATE.masterItems) STATE.masterItems = [];

    const filtered = STATE.masterItems.filter(it => {
      // 1. Payment Filter
      if (STATE.selectedPayments && STATE.selectedPayments.length > 0) {
        const names = formatPaymentsForRow(it);
        const has = STATE.selectedPayments.some(n => names.includes(n));
        if (!has) return false;
      }

      // 2. Third Party Filter
      if (isThirdAd(it)) return false;

      // 3. Min/Max Threshold Filter
      if (isMinTooHigh(it)) return false;
      if (isMaxTooLow(it)) return false;

      // 4. Fiat Amount Filter
      if (isFiatOutsideRange(it)) return false;
      
      // 5. Execution Rate Filter
      if (STATE.minExecRate && Number.isFinite(STATE.minExecRate)) {
          const rate = parseFloat(it.recentExecuteRate);
          if (Number.isFinite(rate) && rate < STATE.minExecRate) return false;
      }
      
      return true;
    });

    rebuildPagesFromItems(filtered);
    renderRows(STATE.activePages[1] || []);
    updatePagerUI(1);
    
    // Log data page 1
    logPaymentsForPage(STATE.activePages[1] || [], 'filtered p1');

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const filterText = describeFilters();
    
    const statusText = `Đã tải xong (Cập nhật lúc ${hh}:${mm}).\nĐang hiển thị ${filtered.length} ads${filterText}`;
    setStatus(statusText);
    
    window.BYBIT_MARKET_FETCH.showPagination(filtered.length > 0);
  }

  function showPage(page) {
    if (STATE.activePages && Object.keys(STATE.activePages).length) {
      STATE.currentPage = page;
      const data = STATE.activePages[page] || [];
      logPaymentsForPage(data, page);
      renderRows(data);
      updatePagerUI(page);
      return;
    }
    // Logic fallback cho legacy loading (loadSinglePage)
    STATE.currentPage = page;
    if (STATE.cachedPages[page]) {
      const data = STATE.cachedPages[page];
      logPaymentsForPage(data, page);
      renderRows(data);
      updatePagerUI(page);
      return;
    }
    window.BYBIT_MARKET_FETCH.loadSinglePage(page);
  }

  window.BYBIT_MARKET_RENDER = {
    renderRows,
    updatePagerUI,
    collectPaymentOptions,
    fillPaymentOptions,
    applyFilterAndRender,
    showPage
  };
})(jQuery, window.BYBIT_MARKET_CORE);