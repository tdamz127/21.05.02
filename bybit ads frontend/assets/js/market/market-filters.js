(function ($, CORE) {
  if (!$ || !CORE) return;
  const { refs, STATE, MAPS } = CORE;

  // --- UI ELEMENTS ---
  const filterUI = {
    $container: null,
    $minSelect: null,
    $maxSelect: null,
    $fiatAmtInput: null,
    $hide3rdCheckbox: null,
    $thirdLabel: null,
    $filterSelect: null,
    $execRateSelect: null, 
    payment: {
        $wrapper: null,
        $trigger: null,
        $dropdown: null,
        $searchInput: null,
        $listContainer: null,
        $confirmBtn: null,
        $resetBtn: null
    }
  };

  // Helper để gọi Render an toàn
  function triggerRender() {
      if (window.BYBIT_MARKET_RENDER && typeof window.BYBIT_MARKET_RENDER.applyFilterAndRender === 'function') {
          window.BYBIT_MARKET_RENDER.applyFilterAndRender();
      } else {
          console.warn('[FILTERS] RENDER module not found!');
      }
  }

  // --- 1. BUILD UI ---
  function buildFiltersUI() {
    // Inject CSS để đảm bảo class ẩn hoạt động tuyệt đối
    if ($('#market-filters-css').length === 0) {
        $('head').append('<style id="market-filters-css">.d-none { display: none !important; }</style>');
    }

    $('.market-filters-box').remove();
    $('.bybit-market__payment-container').remove();

    const $box = $('<div class="market-filters-box"></div>');
    
    const $header = $(`
        <div class="market-filters-header collapsed">
            <button type="button" class="market-filters-toggle">
                <span class="filters-icon">⚙</span>
                <span class="filters-title">Bộ lọc nâng cao</span>
                <span class="filters-caret">▶</span>
            </button>
        </div>
    `);

    const $body = $('<div class="market-filters-body" style="display:none;"></div>');

    const $itemMin = $('<div class="market-filter-item"></div>');
    $itemMin.append('<label>Ẩn Ad có Số tiền tối thiểu cao hơn:</label>');
    const $minSel = $('<select></select>');
    $itemMin.append($minSel);

    const $itemMax = $('<div class="market-filter-item"></div>');
    $itemMax.append('<label>Ẩn Ad có Số tiền tối đa thấp hơn:</label>');
    const $maxSel = $('<select></select>');
    $itemMax.append($maxSel);

    const $itemExec = $('<div class="market-filter-item"></div>');
    $itemExec.append('<label>Ẩn ad có tỷ lệ hoàn thành thấp:</label>');
    const $execSel = $('<select></select>');
    $execSel.append('<option value="">-- Không lọc --</option>');
    [50, 60, 70, 80, 90, 95].forEach(r => {
        $execSel.append(`<option value="${r}">Thấp hơn ${r}%</option>`);
    });
    $itemExec.append($execSel);

    const $itemFiat = $('<div class="market-filter-item"></div>');
    $itemFiat.append('<label>Nhập số tiền fiat cụ thể:</label>');
    const $fiatInp = $('<input type="number" placeholder="Ví dụ: 1000000" />');
    $itemFiat.append($fiatInp);

    const $item3rd = $('<div class="market-filter-item"></div>');
    $item3rd.append('<label>Ẩn quảng cáo 3rd</label>');
    const $chkLabel = $('<label class="market-filter-checkbox" style="font-weight:normal; cursor:pointer;"></label>');
    
    const isChecked = STATE.hideThirdAds === true ? 'checked' : '';
    const $chk3rd = $(`<input type="checkbox" ${isChecked}>`); 
    
    const $lbl3rd = $('<span> Ẩn Ad có chênh lệch Min - Max dưới ...</span>');
    $chkLabel.append($chk3rd).append($lbl3rd);
    $item3rd.append($chkLabel);

    $body.append($itemMin, $itemMax, $itemExec, $itemFiat, $item3rd);
    $box.append($header, $body);
    refs.$form.after($box);

    $header.on('click', function() {
        const isCollapsed = $header.hasClass('collapsed');
        if (isCollapsed) {
            $header.removeClass('collapsed');
            $body.slideDown(200);
            $header.find('.filters-caret').text('▼');
        } else {
            $header.addClass('collapsed');
            $body.slideUp(200);
            $header.find('.filters-caret').text('▶');
        }
    });

    // --- PAYMENT DROPDOWN UI ---
    const $payWrapper = $('<div class="market-payment-wrapper"></div>');
    const $payTrigger = $(`
        <div class="market-payment-trigger">
            <span class="payment-trigger-text">All Payment Methods</span>
            <span class="payment-trigger-icon">▼</span>
        </div>
    `);
    const $payDropdown = $('<div class="market-payment-dropdown"></div>');
    
    const $searchBox = $('<div style="padding-bottom: 8px; position: relative;"></div>');
    const $paySearch = $('<input type="text" class="payment-search-input" placeholder="Tìm kiếm...">');
    $searchBox.append('<span class="payment-search-icon">🔍</span>').append($paySearch);
    
    const $listCont = $('<div class="payment-list-container" style="display:block;"></div>');

    const $actions = $('<div class="payment-actions"></div>');
    const $btnConfirm = $('<button type="button" class="btn-payment-confirm">Xác nhận</button>');
    const $btnReset = $('<button type="button" class="btn-payment-reset">Đặt lại</button>');
    $actions.append($btnReset, $btnConfirm);

    $payDropdown.append($searchBox, $listCont, $actions);
    $payWrapper.append($payTrigger, $payDropdown);

    filterUI.$container = $box;
    filterUI.$minSelect = $minSel;
    filterUI.$maxSelect = $maxSel;
    filterUI.$execRateSelect = $execSel;
    filterUI.$fiatAmtInput = $fiatInp;
    filterUI.$hide3rdCheckbox = $chk3rd;
    filterUI.$thirdLabel = $lbl3rd;
    
    filterUI.payment.$wrapper = $payWrapper;
    filterUI.payment.$trigger = $payTrigger;
    filterUI.payment.$dropdown = $payDropdown;
    filterUI.payment.$searchInput = $paySearch;
    filterUI.payment.$listContainer = $listCont;
    filterUI.payment.$confirmBtn = $btnConfirm;
    filterUI.payment.$resetBtn = $btnReset;

    bindFilterEvents();
  }

  function bindFilterEvents() {
    const { $minSelect, $maxSelect, $execRateSelect, $fiatAmtInput, $hide3rdCheckbox } = filterUI;
    const { $wrapper, $trigger, $dropdown, $searchInput, $listContainer, $confirmBtn, $resetBtn } = filterUI.payment;

    $minSelect.on('change', function() { STATE.minThresholdVal = parseFloat($(this).val()) || null; triggerRender(); });
    $maxSelect.on('change', function() { STATE.maxThresholdVal = parseFloat($(this).val()) || null; triggerRender(); });
    $execRateSelect.on('change', function() { STATE.minExecRate = parseFloat($(this).val()) || null; triggerRender(); });
    $fiatAmtInput.on('input', function() { 
        const val = parseFloat($(this).val()); 
        STATE.fiatAmountFilter = Number.isFinite(val) ? val : null; 
        triggerRender(); 
        const $mainInput = $('.market-fiat-input');
        if ($mainInput.length) $mainInput.val($(this).val());
    });
    $hide3rdCheckbox.on('change', function() { STATE.hideThirdAds = $(this).is(':checked'); triggerRender(); });

    // --- SEARCH LOGIC (FIXED) ---
    $searchInput.off('input propertychange').on('input propertychange', function() {
        const term = $(this).val().toLowerCase().trim();
        const $items = $listContainer.find('.payment-item');
        
        if ($items.length === 0) return;

        $listContainer.scrollTop(0);

        $items.each(function() {
            const $el = $(this);
            const text = $el.find('.payment-item-text').text().toLowerCase();
            const isMatch = text.indexOf(term) > -1;
            
            // Dùng class d-none (display: none !important) để ép buộc ẩn
            if (isMatch) {
                $el.removeClass('d-none');
            } else {
                $el.addClass('d-none');
            }
        });
    });
    // ----------------------------

    $trigger.off('click').on('click', function(e) {
        e.stopPropagation();
        $dropdown.toggleClass('show');
        $trigger.toggleClass('active');
        $trigger.find('.payment-trigger-icon').text($dropdown.hasClass('show') ? '▲' : '▼');
        if ($dropdown.hasClass('show')) setTimeout(() => $searchInput.focus(), 50);
    });

    $(document).on('click', function(e) {
        if ($wrapper && !$wrapper.is(e.target) && $wrapper.has(e.target).length === 0) {
            $dropdown.removeClass('show');
            $trigger.removeClass('active');
            $trigger.find('.payment-trigger-icon').text('▼');
        }
    });

    $confirmBtn.off('click').on('click', function() {
        const selected = [];
        $listContainer.find('input[type="checkbox"]:checked').each(function() { selected.push($(this).val()); });
        STATE.selectedPayments = selected;
        updatePaymentTriggerText(selected);
        $dropdown.removeClass('show');
        $trigger.removeClass('active');
        $trigger.find('.payment-trigger-icon').text('▼');
        triggerRender();
    });

    $resetBtn.off('click').on('click', function() {
        $listContainer.find('input[type="checkbox"]').prop('checked', false);
        $listContainer.find('.payment-item').removeClass('d-none'); // Hiện lại tất cả
        $searchInput.val('').trigger('input'); 
        STATE.selectedPayments = [];
        updatePaymentTriggerText([]);
        triggerRender();
    });
  }

  function updatePaymentTriggerText(selected) {
      const $text = filterUI.payment.$trigger.find('.payment-trigger-text');
      if (!selected || selected.length === 0) {
          $text.text('All Payment Methods');
          $text.css('color', '#111827');
      } else {
          $text.text(`Đã chọn ${selected.length} phương thức`);
          $text.css('color', '#f7a600');
      }
  }

  function renderPaymentList(options) {
      const $container = filterUI.payment.$listContainer;
      $container.empty();

      if (!options || !options.length) {
          $container.html('<div style="padding:10px; color:#999; text-align:center;">Không có dữ liệu</div>');
          return;
      }

      options.forEach(opt => {
          const isChecked = STATE.selectedPayments.includes(String(opt.val));
          const val = opt.val || opt;
          const label = opt.name || val;
          const count = opt.count ? ` <span style="font-size:11px;color:#999">(${opt.count})</span>` : '';

          const $item = $(`
            <label class="payment-item">
                <input type="checkbox" class="payment-item-checkbox" value="${val}" ${isChecked ? 'checked' : ''}>
                <span class="payment-item-decor" style="background-color: ${stringToColor(val)}"></span>
                <span class="payment-item-text">${label}${count}</span>
            </label>
          `);
          $container.append($item);
      });
  }

  function stringToColor(str) {
      let hash = 0;
      for (let i = 0; i < str.length; i++) {
          hash = str.charCodeAt(i) + ((hash << 5) - hash);
      }
      const c = (hash & 0x00FFFFFF).toString(16).toUpperCase();
      return '#' + '00000'.substring(0, 6 - c.length) + c;
  }

  function updateThirdLabel() {
    const token = (refs.$token.val() || '').toUpperCase();
    const threshold = (token && MAPS.thirdGapMap) ? MAPS.thirdGapMap[token] : null;
    if (filterUI.$thirdLabel) {
      if (threshold) filterUI.$thirdLabel.text(` Ẩn Ad có chênh lệch Min - Max dưới ${threshold} ${token}`);
      else filterUI.$thirdLabel.text(' Ẩn Ad có chênh lệch Min - Max thấp (3rd)');
    }
  }

  function updateMinSelectOptions() {
    const token = (refs.$token.val() || '').toUpperCase();
    const $sel = filterUI.$minSelect;
    if (!$sel) return;
    $sel.empty();
    $sel.append('<option value="">-- Không lọc --</option>');
    let list = [100, 200, 500, 1000, 2000, 5000, 10000];
    if (token === 'BTC') list = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05];
    else if (token === 'ETH') list = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5];
    list.forEach(v => $sel.append(`<option value="${v}">${v} ${token}</option>`));
  }

  function updateMaxSelectOptions() {
    const token = (refs.$token.val() || '').toUpperCase();
    const $sel = filterUI.$maxSelect;
    if (!$sel) return;
    $sel.empty();
    $sel.append('<option value="">-- Không lọc --</option>');
    let list = [50, 100, 200, 500, 1000, 2000, 5000];
    if (token === 'BTC') list = [0.0005, 0.001, 0.002, 0.005, 0.01];
    else if (token === 'ETH') list = [0.005, 0.01, 0.02, 0.05, 0.1];
    list.forEach(v => $sel.append(`<option value="${v}">${v} ${token}</option>`));
  }

  window.BYBIT_MARKET_FILTERS = {
    filterUI,
    buildFiltersUI,
    renderPaymentList,
    updateThirdLabel,
    updateMinSelectOptions,
    updateMaxSelectOptions
  };

})(jQuery, window.BYBIT_MARKET_CORE);