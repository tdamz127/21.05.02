(function ($, CORE, FILTERS, FETCH, RENDER) {
  if (!$ || !CORE || !FILTERS || !FETCH || !RENDER) return;
  const { cfg, refs, STATE, setStatus, setProgress, fillOptions } = CORE;

  // --- 1. INITIALIZE UI ---
  function initMainUI() {
    // A. Move Status Bar & Add Top Pagination Info
    // Tạo container chứa Status (trái) và Page Info (phải)
    if (!$('.market-status-container').length) {
        const $statusContainer = $('<div class="market-status-container"></div>');
        const $topPageInfo = $('<div class="market-top-pagination"></div>');
        
        // Chèn container vào vị trí thích hợp (dưới bộ lọc)
        if ($('.market-filters-box').length) {
            $statusContainer.insertAfter('.market-filters-box');
        } else {
            refs.$form.after($statusContainer);
        }

        // Di chuyển status bar vào trong container
        if (refs.$status.length) {
            refs.$status.appendTo($statusContainer);
        } else {
            // Nếu chưa có status bar thì tạo mới
            const $newStatus = $('<div class="bybit-market__status"></div>');
            $statusContainer.append($newStatus);
            refs.$status = $newStatus; // Cập nhật ref
        }

        $statusContainer.append($topPageInfo);
        
        // Lưu ref cho page info để dùng sau
        refs.$topPageInfo = $topPageInfo;
    }

    // B. Transform Fiat Input
    const $fiatSelect = refs.$fiat;
    const $fiatLabelContainer = $fiatSelect.closest('label');

    if ($fiatLabelContainer.length && !$fiatLabelContainer.find('.market-input-group').length) {
        const $group = $('<div class="market-input-group"></div>');
        const $amountInput = $('<input type="number" class="market-fiat-input" placeholder="Nhập số tiền" min="0" step="any">');
        
        $fiatSelect.addClass('market-fiat-select');
        $group.append($amountInput);
        $group.append($fiatSelect);
        
        const labelText = $fiatLabelContainer.find('span').text() || 'Tiền tệ';
        $fiatLabelContainer.empty();
        $fiatLabelContainer.append(`<span style="margin-bottom:4px">${labelText}</span>`);
        $fiatLabelContainer.append($group);

        $amountInput.on('input', function() {
            const val = parseFloat($(this).val());
            STATE.fiatAmountFilter = Number.isFinite(val) ? val : null;
            if (FILTERS.filterUI && FILTERS.filterUI.$fiatAmtInput) {
                FILTERS.filterUI.$fiatAmtInput.val($(this).val());
            }
            RENDER.applyFilterAndRender();
            updateTopPageInfo(); // Cập nhật số trang khi lọc
        });

        if (STATE.fiatAmountFilter) $amountInput.val(STATE.fiatAmountFilter);
    }

    // C. Payment Dropdown
    if (FILTERS.filterUI && FILTERS.filterUI.payment && FILTERS.filterUI.payment.$wrapper) {
        const $payWrapper = FILTERS.filterUI.payment.$wrapper;
        if (!$('.bybit-market__payment-container').length) {
            const $payContainer = $('<div class="bybit-market__payment-container"></div>');
            $payContainer.append('<label class="market-filter-label" style="margin-bottom:4px">Phương thức thanh toán</label>');
            $payContainer.append($payWrapper);
            
            if ($fiatLabelContainer.length) {
                $fiatLabelContainer.after($payContainer);
            }
        }
    }

    // D. Side Hints
    const $sideContainer = refs.$sideInput.closest('.bybit-market__side');
    if ($sideContainer.length && !$sideContainer.find('.market-side-hints').length) {
        const hintHtml = `
            <div class="market-side-hints">
                <span class="hint">Hiện các nhà quảng cáo bán ra</span>
                <span class="hint">Hiện các nhà quảng cáo mua vào</span>
            </div>
        `;
        $sideContainer.find('.bybit-market__side-switch').after(hintHtml);
    }

    // E. Rename Button
    const $submitBtn = refs.$form.find('button[type="submit"]');
    if ($submitBtn.length) {
        $submitBtn.text('Làm mới ngay');
    }

    // F. Clean up legacy labels/text
    refs.$form.find('label').each(function() {
        const text = $(this).text().trim().toLowerCase();
        if (text.includes('tự động cập nhật') && !$(this).closest('.market-autorefresh-wrapper').length) {
            $(this).hide();
            $(this).next().hide();
            $(this).parent().contents().filter(function() {
                return this.nodeType === 3 && this.nodeValue.trim() !== ''; 
            }).remove();
        }
    });
    $('.market-autorefresh-control').hide();
    
    // G. Xóa các dòng text "Đang tải..." trôi nổi nếu có
    $('.bybit-market').contents().filter(function() {
        return this.nodeType === 3 && (this.nodeValue.includes('Đang tải') || this.nodeValue.includes('Loading'));
    }).remove();
  }

  // Hàm cập nhật số trang ở góc phải
  function updateTopPageInfo() {
      if (refs.$topPageInfo) {
          const current = STATE.currentPage || 1;
          const total = STATE.totalPages || 1;
          if (STATE.masterItems && STATE.masterItems.length > 0) {
              refs.$topPageInfo.text(`Trang ${current}/${total}`);
              refs.$topPageInfo.show();
          } else {
              refs.$topPageInfo.hide();
          }
      }
  }

  function setDisabledByRandom() {
    const $rand = refs.$form.find('[name="random_pick"]');
    const disable = $rand.is(':checked');
    refs.$form.find('[name="group"]').prop('disabled', disable);
    refs.$form.find('[name="acc_idx"]').prop('disabled', disable);
  }

  function storeQueryState() {
    STATE.lastQuery = {
      group: refs.$form.find('[name="group"]').val(),
      acc_idx: refs.$form.find('[name="acc_idx"]').val(),
      tokenId: refs.$token.val(),
      currencyId: refs.$fiat.val(),
      side: refs.$sideInput.val(),
      size: STATE.DEFAULT_PAGE_SIZE
    };
  }

  function isSameQuery() {
    if (!STATE.lastQuery) return false;
    return (
      STATE.lastQuery.group === refs.$form.find('[name="group"]').val() &&
      STATE.lastQuery.acc_idx === refs.$form.find('[name="acc_idx"]').val() &&
      STATE.lastQuery.tokenId === refs.$token.val() &&
      STATE.lastQuery.currencyId === refs.$fiat.val() &&
      STATE.lastQuery.side === refs.$sideInput.val() &&
      STATE.lastQuery.size === STATE.DEFAULT_PAGE_SIZE
    );
  }

  // --- 2. AUTO REFRESH LOGIC ---
  function initAutoRefresh() {
    const $container = $('.bybit-market__action'); 
    $('.market-autorefresh-wrapper').remove(); 
    $('.market-autorefresh-control').hide();

    const $wrapper = $(`
        <div class="market-autorefresh-wrapper" style="display: flex; flex-direction: column; gap: 4px; width: 100%;">
            <label class="market-filter-label" style="font-size: 13px; font-weight: 600; color: #333;">Cập nhật tự động</label>
            <div style="position: relative; width: 100%;">
                <div class="market-autorefresh-trigger">
                    <span class="autorefresh-icon">↻</span>
                    <span class="autorefresh-text">Không tự động</span>
                    <span class="autorefresh-caret">▲</span>
                </div>
                <div class="market-autorefresh-dropdown">
                    <div class="autorefresh-option selected" data-val="0">Không tự động</div>
                </div>
            </div>
        </div>
    `);
    
    $container.prepend($wrapper);

    const $trigger = $wrapper.find('.market-autorefresh-trigger');
    const $text = $wrapper.find('.autorefresh-text');
    const $icon = $wrapper.find('.autorefresh-icon');
    const $dropdown = $wrapper.find('.market-autorefresh-dropdown');
    
    const refList = STATE.autoRefList || [5, 10, 20, 30, 60];
    STATE.autoRefOn = false;
    STATE.autoRefSec = 0;

    refList.forEach(sec => {
        $dropdown.append(`<div class="autorefresh-option" data-val="${sec}">${sec} giây/lần</div>`);
    });

    $trigger.on('click', function(e) {
        e.stopPropagation();
        $dropdown.toggleClass('show');
        $trigger.toggleClass('active');
        const $caret = $trigger.find('.autorefresh-caret');
        $caret.text($dropdown.hasClass('show') ? '▼' : '▲');
    });

    $(document).on('click', function(e) {
        if(!$wrapper.is(e.target) && $wrapper.has(e.target).length === 0) {
            $dropdown.removeClass('show');
            $trigger.removeClass('active');
            $trigger.find('.autorefresh-caret').text('▲');
        }
    });

    $dropdown.on('click', '.autorefresh-option', function() {
        const val = parseInt($(this).data('val'));
        $dropdown.find('.autorefresh-option').removeClass('selected');
        $(this).addClass('selected');
        
        if (val > 0) {
            STATE.autoRefOn = true;
            STATE.autoRefSec = val;
            $text.text(`${val} giây/lần`);
            $text.css('color', '#f7a600');
            $icon.addClass('active-icon'); 
        } else {
            STATE.autoRefOn = false;
            STATE.autoRefSec = 0;
            $text.text('Không tự động');
            $text.css('color', '#333');
            $icon.removeClass('active-icon');
        }

        $dropdown.removeClass('show');
        $trigger.removeClass('active');
        $trigger.find('.autorefresh-caret').text('▲');

        startAutoRefresh();
    });

    function stopAutoRefresh() {
        if (STATE.autoRefTimer) clearInterval(STATE.autoRefTimer);
        STATE.autoRefTimer = null;
    }

    function startAutoRefresh() {
        stopAutoRefresh();
        if (!STATE.autoRefOn || !STATE.autoRefSec) return;
        STATE.autoRefTimer = setInterval(() => {
            if (!validateRequired()) return;
            refs.$form.trigger('submit'); 
        }, STATE.autoRefSec * 1000);
    }

    window.BYBIT_MARKET_AUTOREFRESH = { startAutoRefresh, stopAutoRefresh };
  }

  function validateRequired() {
    const groupVal = refs.$form.find('[name="group"]').val();
    const accVal   = refs.$form.find('[name="acc_idx"]').val();
    if (!groupVal || accVal === '') {
      setStatus('Vui lòng chọn group và 1 tài khoản.');
      refs.$list.empty().append('<div class="market-empty">Vui lòng chọn group và tài khoản.</div>');
      window.BYBIT_MARKET_FETCH.hidePagination();
      updateTopPageInfo();
      return false;
    }
    if (!refs.$token.val() || !refs.$fiat.val() || refs.$sideInput.val() === '') {
      setStatus('Thiếu Coin / Tiền tệ / Loại quảng cáo');
      window.BYBIT_MARKET_FETCH.hidePagination();
      updateTopPageInfo();
      return false;
    }
    return true;
  }

  function triggerReload() {
      if(validateRequired()) {
          refs.$form.trigger('submit');
      }
  }

  function bindEvents() {
    refs.$form.find('[name="random_pick"]').on('change', function () {
      setDisabledByRandom();
      if ($(this).is(':checked')) window.BYBIT_MARKET_FETCH.loadGroups(false, true);
    });
    refs.$form.find('[name="group"]').on('change', function () {
      if (refs.$form.find('[name="random_pick"]').is(':checked')) return;
      window.BYBIT_MARKET_FETCH.loadAccounts($(this).val(), false);
    });

    refs.$token.on('change', function () {
      FILTERS.updateThirdLabel();
      FILTERS.updateMinSelectOptions();
      FILTERS.updateMaxSelectOptions();
      triggerReload();
    });

    refs.$fiat.on('change', function() {
        triggerReload();
    });

    refs.$form.on('submit', async function (e) {
      e.preventDefault();
      if (!validateRequired()) return;

      if (!isSameQuery()) {
        STATE.cachedPages = {}; 
        STATE.masterItems = []; 
        STATE.activePages = {}; 
        STATE.totalPages = null; 
        STATE.currentPage = 1;
        storeQueryState();
      }

      // RESET UI TRƯỚC KHI TẢI
      refs.$list.empty(); 
      window.BYBIT_MARKET_FETCH.hidePagination();
      if (refs.$topPageInfo) refs.$topPageInfo.hide(); // Ẩn số trang khi đang tải
      
      // Chuyển status xuống dưới bộ lọc nếu nó đang ở chỗ khác
      if ($('.market-status-container').length && !$('.market-status-container').prev('.market-filters-box').length) {
          $('.market-status-container').insertAfter('.market-filters-box');
      }

      setProgress(10, 'Đang tải... (10%)');
      setStatus('Đang kết nối...'); 
      
      await window.BYBIT_MARKET_FETCH.ensureGlobalPaymentMap();
      await window.BYBIT_MARKET_FETCH.ensurePaymentsMap();
      await window.BYBIT_MARKET_FETCH.fetchAllPagesWithConcurrency();
      
      updateTopPageInfo(); // Cập nhật lại sau khi tải xong
    });

    refs.$btnFirst.on('click', () => { if (STATE.currentPage > 1) { RENDER.showPage(1); updateTopPageInfo(); } });
    refs.$btnPrev.on('click',  () => { if (STATE.currentPage > 1) { RENDER.showPage(STATE.currentPage - 1); updateTopPageInfo(); } });
    refs.$btnNext.on('click',  () => { const p = STATE.currentPage + 1; if (!STATE.totalPages || p <= STATE.totalPages) { RENDER.showPage(p); updateTopPageInfo(); } });
    refs.$btnLast.on('click',  () => { if (STATE.totalPages) { RENDER.showPage(STATE.totalPages); updateTopPageInfo(); } });
    refs.$pageNums.on('click', '.bybit-page-num', function () {
      const p = $(this).data('page');
      if (!p || p === STATE.currentPage) return;
      RENDER.showPage(Number(p));
      updateTopPageInfo();
    });
  }

  function bootstrap() {
    const { buildFiltersUI, updateThirdLabel, updateMinSelectOptions, updateMaxSelectOptions } = FILTERS;

    fillOptions(refs.$token, cfg.tokens || [], '-- Chọn coin --');
    fillOptions(refs.$fiat,  cfg.fiats  || [], '-- Chọn tiền tệ --');
    const defaultCoin = 'USDT';
    const defaultFiat = 'VND';
    if (refs.$token.find(`option[value="${defaultCoin}"]`).length) refs.$token.val(defaultCoin);
    else { const firstOpt = refs.$token.find('option[value!=""]').first(); if (firstOpt.length) refs.$token.val(firstOpt.val()); }
    if (refs.$fiat.find(`option[value="${defaultFiat}"]`).length) refs.$fiat.val(defaultFiat);
    else { const firstFiat = refs.$fiat.find('option[value!=""]').first(); if (firstFiat.length) refs.$fiat.val(firstFiat.val()); }

    refs.$sideBtns.on('click', function () { 
        refs.$sideBtns.removeClass('active'); 
        $(this).addClass('active'); 
        refs.$sideInput.val($(this).data('side')); 
        triggerReload();
    });
    refs.$sideBtns.removeClass('active'); refs.$sideBtns.filter('[data-side="0"]').addClass('active'); refs.$sideInput.val('0');

    buildFiltersUI();
    updateThirdLabel();
    updateMinSelectOptions();
    updateMaxSelectOptions();

    initMainUI(); 
    
    if (FILTERS.filterUI && FILTERS.filterUI.$fiatAmtInput) {
        FILTERS.filterUI.$fiatAmtInput.closest('.market-filter-item').hide();
    }

    setDisabledByRandom();
    
    // Clear status ban đầu
    setProgress(0, '');
    setStatus('Đang khởi tạo...'); 
    updateTopPageInfo();
    
    window.BYBIT_MARKET_FETCH.hidePagination();

    initAutoRefresh(); 
    bindEvents();

    // --- NEW FIX: Sử dụng Async/Await để chờ loadGroups xong mới triggerReload ---
    // Điều này khắc phục lỗi "Vui lòng chọn group và tài khoản" khi mới vào trang do mạng chậm
    (async () => {
        try {
            console.log('[MARKET] Bootstrap: Waiting for groups...');
            
            // Gọi loadGroups và chờ nó chọn xong group/account (nếu ở chế độ random/restricted)
            await window.BYBIT_MARKET_FETCH.loadGroups();
            
            console.log('[MARKET] Bootstrap: Groups loaded. Triggering fetch...');
            
            // Render UI phân trang ban đầu
            RENDER.updatePagerUI(1);
            
            // Nếu đã có đủ điều kiện (group/acc được chọn), tự động tải
            if(validateRequired()) {
                triggerReload();
            } else {
                setStatus(''); // Xóa chữ "Đang khởi tạo..." nếu chưa đủ điều kiện
            }
        } catch (e) {
            console.error('[MARKET] Init failed', e);
            setStatus('Lỗi khởi tạo: ' + (e.message || e));
        }
    })();
  }

  $(bootstrap);
})(jQuery, window.BYBIT_MARKET_CORE, window.BYBIT_MARKET_FILTERS, window.BYBIT_MARKET_FETCH, window.BYBIT_MARKET_RENDER);