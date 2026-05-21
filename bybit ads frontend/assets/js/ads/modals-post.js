(function ($, CORE, UI, CORE_MOD) {
    if (!$ || !CORE || !CORE.ajaxUrl || !CORE_MOD) { console.error('[BYBIT MODALS POST] missing deps', { $: !!$, CORE, CORE_MOD }); return; }

    const { ajaxUrl, showError, adsCache, adDetailCache, extractStatusCode } = CORE; // SỬA: Lấy extractStatusCode từ CORE
    const {
        editState,
        cleanNumStr,
        fmtNumPretty,
        normalizeNumberInput,
        validateAmounts,
        setFormStatus,
        setActionButtonsEnabled,
        ensureQtyUI,
        setSellBalanceUI,
        fetchBalanceForSell,
        collectTradingPrefs,
        applyTradingPrefs,
        ensureSelectData,
        setTokenFiatLocked,
        setSideLocked,
        setMode,
        resolveAccAndGroup,
        getSingleCheckedAcc,
        formatApiError
    } = CORE_MOD;

    const paymentsCache = {};
    const MAX_PAYMENT = 5;
    const PRICE_TYPE_FIXED = '0';

    console.info('[BYBIT MODALS POST] init');

    $(document).ready(function() {
        if ($('#ads-confirm-popover').length === 0) {
            $('body').append(`
                <div id="ads-confirm-popover">
                    <div class="pop-content">
                        <div class="pop-icon warn" id="pop-icon">!</div>
                        <div class="pop-title" id="pop-title">Xác nhận</div>
                        <div class="pop-desc" id="pop-desc">Bạn có chắc chắn?</div>
                        <div class="pop-actions">
                            <button type="button" id="pop-btn-cancel" class="pop-btn">Hủy</button>
                            <button type="button" id="pop-btn-confirm" class="pop-btn">Đồng ý</button>
                        </div>
                    </div>
                </div>
            `);
        }
        
        $(document).on('click', function(e) {
            if ($('#ads-confirm-popover').hasClass('is-loading')) return;
            if (!$(e.target).closest('.btn-deactivate-ad, #btn-update-ad, #btn-relist-ad, #ads-confirm-popover').length) {
                $('#ads-confirm-popover').fadeOut(100);
            }
        });

        $('body').on('click', '#pop-btn-cancel', function() {
            $('#ads-confirm-popover').fadeOut(100);
        });
    });

    function showConfirmPopover($targetBtn, title, desc, onConfirmData) {
        const $pop = $('#ads-confirm-popover');
        $pop.removeClass('pop-mode-notify is-loading');
        $('#pop-icon').removeAttr('style').attr('class', 'pop-icon warn').text('!');
        $('#pop-title').text(title);
        $('#pop-desc').text(desc);
        $('.pop-actions').show();
        $('#pop-btn-confirm').data(onConfirmData);
        $('#pop-btn-confirm').data('target-btn', $targetBtn); 
        positionPopover($targetBtn, $pop);
    }

    function showNotifyPopover($targetBtn, type, title, desc, autoHide = true) {
        const $pop = $('#ads-confirm-popover');
        $pop.addClass('pop-mode-notify');
        $('.pop-actions').hide();
        $('#pop-icon').removeAttr('style');

        if ($pop.data('hide-timer')) {
            clearTimeout($pop.data('hide-timer'));
            $pop.data('hide-timer', null);
        }

        if (type === 'loading') {
            $pop.addClass('is-loading'); 
            $('#pop-icon').attr('class', 'pop-icon').css({background:'#e0f2fe', color:'#0369a1'}).html('&#8987;'); 
        } else if (type === 'success') {
            $pop.removeClass('is-loading');
            $('#pop-icon').attr('class', 'pop-icon success').html('&#10003;'); 
        } else { // error
            $pop.removeClass('is-loading');
            $('#pop-icon').attr('class', 'pop-icon error').text('X');
        }
        
        $('#pop-title').text(title);
        $('#pop-desc').text(desc);

        if ($targetBtn && $targetBtn.is(':visible')) {
            positionPopover($targetBtn, $pop);
        } else {
            $pop.fadeIn(150);
        }

        if (autoHide && type !== 'loading') {
             const timer = setTimeout(() => { $pop.fadeOut(200); }, 2500);
             $pop.data('hide-timer', timer);
        }
    }

    function positionPopover($targetBtn, $pop) {
        if (!$targetBtn || !$targetBtn.length) return;
        const offset = $targetBtn.offset();
        
        $pop.css({ display: 'block', visibility: 'hidden' });
        const popH = $pop.outerHeight();
        const popW = $pop.outerWidth();
        $pop.css({ display: 'none', visibility: 'visible' });

        const leftPos = offset.left - (popW / 2) + ($targetBtn.outerWidth() / 2);
        let topPos = offset.top - popH - 12;
        
        if (topPos < $(window).scrollTop() + 10) {
            topPos = offset.top + $targetBtn.outerHeight() + 12;
        }

        $pop.css({
            top: topPos,
            left: leftPos
        }).fadeIn(150);
    }

    function normalizeSide(raw) {
        const s = String(raw ?? '').trim().toLowerCase();
        if (s === '1' || s === 'sell') return '1';
        if (s === '0' || s === 'buy') return '0';
        return '';
    }

    function tryFetchBalanceForSell(reason) {
        const side = String($('#ad-side').val() || '');
        const token = ($('#ad-token').val() || editState.fallbackToken || '').trim();
        const fiat  = ($('#ad-fiat').val() || editState.fallbackFiat || '').trim();
        const { acc, grp } = resolveAccAndGroup();
        const hasAcc = acc !== undefined && acc !== null && acc !== '';

        if (side !== '1') {
            setSellBalanceUI(false); 
            return;
        }
        if (!grp || !hasAcc || !token) {
            console.warn('[POST] skip balance (missing info)', { reason });
            return;
        }
        editState.group = grp;
        editState.accIdx = acc;
        editState.fallbackToken = editState.fallbackToken || token;
        editState.fallbackFiat = editState.fallbackFiat || fiat;
        
        fetchBalanceForSell();
    }

    function sortPaymentsWithSelected(list, selectedIds) {
        if (!list || !list.length || !selectedIds || !selectedIds.length) return list || [];
        const normId = (x) => (x === undefined || x === null) ? '' : String(x);
        const getPid = (p) => normId(p?.id || p?.paymentMethodId || p?.paymentId || '');
        const set = new Set(selectedIds.map(normId));
        return [...list].sort((a, b) => {
            const sa = set.has(getPid(a)) ? 0 : 1;
            const sb = set.has(getPid(b)) ? 0 : 1;
            if (sa !== sb) return sa - sb;
            return (a.paymentName || a.paymentType || '').localeCompare(b.paymentName || b.paymentType || '', undefined, { sensitivity: 'base' });
        });
    }

    function refreshPaymentList(accId, list) {
        const normId = (x) => (x === undefined || x === null) ? '' : String(x);
        if (!list || !list.length) { $('#ad-payment-list').html('<p class="muted">Không có payment method.</p>'); return; }
        $('#ad-payment-list').html(list.map(function (p, idx) {
            const label = (p.paymentName || ('Type ' + p.paymentType)) + (p.realName ? (' - ' + p.realName) : '') + (p.bankName ? (' - ' + p.bankName) : '') + (p.accountNo ? (' (' + p.accountNo + ')') : '');
            return '<div class="p2p-acc-item" style="border-bottom:1px solid #f3f4f6;"><input type="checkbox" id="pay-' + idx + '" value="' + normId(p.id || p.paymentMethodId || p.paymentId || '') + '"><label for="pay-' + idx + '" style="cursor:pointer; flex:1;">' + label + '</label></div>';
        }).join(''));
    }

    function loadPaymentsForAcc(accId, group, selectedIds) {
        const acc = accId || editState.accIdx || '';
        const grp = group || editState.group || $('#group-select').val() || '';
        $('#ad-payment-status').text('Đang tải payments...'); $('#ad-payment-list').html('');
        if (!acc || !grp) { $('#ad-payment-status').text('Thiếu group/acc khi nạp payment.'); return; }
        if (paymentsCache[acc]) {
            const sorted = sortPaymentsWithSelected(paymentsCache[acc], selectedIds || []);
            refreshPaymentList(acc, sorted);
            $('#ad-payment-status').text(paymentsCache[acc].length ? 'Đã tải từ cache.' : 'Không có payment nào.');
            return;
        }
        $.post(ajaxUrl, { action: 'bybit_ads_list_payments', group: grp, acc_idx: acc }, function (res) {
            if (!res.success) { $('#ad-payment-status').text(formatApiError(res.data, 'Lỗi tải payment methods')); return; }
            paymentsCache[acc] = res.data.items || [];
            const sorted = sortPaymentsWithSelected(paymentsCache[acc], selectedIds || []);
            refreshPaymentList(acc, sorted);
            $('#ad-payment-status').text(paymentsCache[acc].length ? 'Đã tải phương thức.' : 'Không có payment nào.');
        }).fail(function (xhr) {
            $('#ad-payment-status').text('Lỗi tải payment methods: HTTP ' + xhr.status + ' ' + xhr.statusText);
        });
    }

    function getSelectedPaymentIds() {
        const ids = [];
        $('#ad-payment-list input[type="checkbox"]:checked').each(function () {
            if (ids.length < MAX_PAYMENT) ids.push(String($(this).val() || ''));
        });
        return ids;
    }

    function updatePaymentPeriodLabels() {
        $('#ad-pay-period option').each(function() {
            const $opt = $(this);
            const text = $opt.text().trim();
            if (/^\d+$/.test(text)) {
                $opt.text(text + ' phút');
            }
        });
    }

    function updatePriceTypeLabel() {
        const newVal = 'Cố định (Price fixed)';
        $('#post-ad-modal').find('input').each(function(){
            if ($(this).val() === 'Price fixed') $(this).val(newVal);
        });
        $('#post-ad-modal').find('label, div, span, option').each(function(){
            if ($(this).text().trim() === 'Price fixed' || $(this).text().trim() === 'Cố định') $(this).text(newVal);
        });
    }

    function handleRealtimeValidation() {
        validateAmounts(true);
    }

    function prefillForm(detail) {
        console.info('[POST] prefillForm', detail);
        ensureSelectData();
        ensureQtyUI(); 

        const sideNorm = normalizeSide(detail.side);
        const side = sideNorm || normalizeSide(editState.side) || normalizeSide($('#ad-side').val()) || '0';
        const token = detail.tokenId || editState.fallbackToken || '';
        const fiat  = detail.currencyId || editState.fallbackFiat || '';

        editState.balanceAvailable = null;
        setTokenFiatLocked(true);
        setSideLocked(true);
        $('#ad-token').val(token);
        $('#ad-fiat').val(fiat);
        $('#ad-side').val(side);
        $('#ad-side-toggle .side-btn').removeClass('active').filter(`[data-value="${side}"]`).addClass('active');
        
        $('#ad-price').val(fmtNumPretty(detail.price || ''));
        const qtyToShow = detail.lastQuantity ? detail.lastQuantity : (detail.quantity || '');
        $('#ad-quantity').val(fmtNumPretty(qtyToShow));
        
        $('#ad-min').val(fmtNumPretty(detail.minAmount || ''));
        $('#ad-max').val(fmtNumPretty(detail.maxAmount || ''));
        $('#ad-pay-period').val(detail.paymentPeriod || '');
        
        let rawRemark = detail.remark || '';
        if (rawRemark) {
            rawRemark = rawRemark.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
        }
        $('#ad-remark').val(rawRemark);

        applyTradingPrefs(detail.tradingPreferenceSet || detail.tradingPreferences || {});

        const { acc, grp } = resolveAccAndGroup();
        const detailPayments = detail.paymentTerms || [];
        const idsFromDetail = detailPayments.map(p => String(p?.id || p?.paymentMethodId || p?.paymentId || '')).filter(Boolean);

        if (acc && grp) {
            $('#ad-payment-status').text('');
            $.post(ajaxUrl, { action: 'bybit_ads_list_payments', group: grp, acc_idx: acc }, function (res) {
                if (res.success) {
                    paymentsCache[acc] = res.data.items || [];
                    const sorted = sortPaymentsWithSelected(paymentsCache[acc], idsFromDetail);
                    refreshPaymentList(acc, sorted);
                    $('#ad-payment-list input[type="checkbox"]').each(function () {
                        if (idsFromDetail.includes(String($(this).val()))) $(this).prop('checked', true);
                    });
                } else {
                    $('#ad-payment-status').text(formatApiError(res.data, 'Lỗi tải payment methods'));
                }
            }).fail(function (xhr) {
                $('#ad-payment-status').text('Lỗi tải payment methods: HTTP ' + xhr.status + ' ' + xhr.statusText);
            });
        }

        validateAmounts(true);
        setFormStatus('', false); 
        tryFetchBalanceForSell('prefill');
    }

    function openPostModalFor(mode) {
        setMode(mode);
        setFormStatus('', false);
        setModalStatus('', ''); 

        const lock = (mode === 'update' || mode === 'relist');
        setTokenFiatLocked(lock);
        setSideLocked(lock);
        editState.balanceAvailable = null;
        ensureQtyUI();
        updatePaymentPeriodLabels();
        updatePriceTypeLabel();

        $('#post-ad-modal').fadeIn(120, () => {
            const fiatText = ($('#ad-fiat option:selected').text() || '').trim();
            const tokenText = ($('#ad-token option:selected').text() || '').trim();
            $('.unit-qty').text(tokenText || '');
            $('.unit-min').text(fiatText || '');
            $('.unit-max').text(fiatText || '');
            $('.unit-price').text(fiatText && tokenText ? `${fiatText}/${tokenText}` : (fiatText || tokenText || ''));
            $('.unit-period').text('phút');
            
            handleRealtimeValidation();
            tryFetchBalanceForSell('open-modal');
        });
    }

    function setModalStatus(msg, type) {
        let $el = $('#post-ad-status');
        if ($el.length === 0) {
            const $footer = $('#post-ad-modal .modal-footer');
            if ($footer.length) {
                if ($footer.find('#temp-status').length === 0) {
                     $footer.append('<span id="temp-status" style="margin-left:15px; font-weight:600; font-size:13px;"></span>');
                }
                $el = $('#temp-status');
            }
        }

        $el.text(msg || '')
           .removeClass('p2p-err status-error status-pending') 
           .css({color: '', 'font-weight': '', display: 'inline-block'}); 

        if(type === 'error'){
            $el.addClass('p2p-err status-error')
               .css({ color: '#dc2626', 'font-weight': '700' });
        } else if (type === 'pending') {
            $el.addClass('status-pending')
               .css({ color: '#2563eb', 'font-weight': '600' });
        } else if (type === 'success') {
            $el.css({ color: '#16a34a', 'font-weight': '700' });
        }
        
        $el.show(); 
    }

    function submitUpdateOrRelist(mode) {
        if (!validateAmounts(true)) {
            return;
        }

        const $targetBtn = (mode === 'relist') ? $('#btn-relist-ad') : $('#btn-update-ad');
        let actionType = (mode === 'relist') ? 'ACTIVE' : 'MODIFY'; // Default

        // SỬA: Kiểm tra nếu là Completed2 (31 - ve chai) thì force action thành MODIFY
        // Vì bản chất nó vẫn đang Online, chỉ cần Update lại số lượng/giá
        if (mode === 'relist' && extractStatusCode && editState.detail) {
            const code = extractStatusCode(editState.detail);
            if (code === '31') {
                console.info('[POST] Relisting completed2 (ve chai) -> Force MODIFY');
                actionType = 'MODIFY';
            }
        }

        const payIds = getSelectedPaymentIds();
        
        if (payIds.length === 0) { 
            setModalStatus('Lỗi: Chọn ít nhất 1 phương thức thanh toán', 'error');
            return; 
        }
        if (payIds.length > MAX_PAYMENT) { 
            setModalStatus('Lỗi: Chỉ chọn tối đa 5 phương thức thanh toán', 'error');
            return; 
        }

        const payload = {
            action: 'bybit_ads_update_ad',
            group: editState.group,
            acc_idx: editState.accIdx,
            id: editState.itemId,
            actionType: actionType,
            priceType: PRICE_TYPE_FIXED,
            premium: '',
            price: cleanNumStr($('#ad-price').val()),
            minAmount: cleanNumStr($('#ad-min').val()),
            maxAmount: cleanNumStr($('#ad-max').val()),
            quantity: cleanNumStr($('#ad-quantity').val()),
            paymentPeriod: ($('#ad-pay-period').val() || '').trim(),
            remark: ($('#ad-remark').val() || '').trim(),
            paymentIds: payIds,
            tokenId: ($('#ad-token').val() || editState.fallbackToken || '').trim(),
            currencyId: ($('#ad-fiat').val() || editState.fallbackFiat || '').trim()
        };
        const tp = collectTradingPrefs();
        for (const k in tp) { payload['tp_' + k] = tp[k]; }
        payload['tradingPreferenceSet'] = tp;

        setModalStatus('Đang gửi dữ liệu...', 'pending');
        $targetBtn.prop('disabled', true);
        
        $.post(ajaxUrl, payload, function (res) {
            $targetBtn.prop('disabled', false); 
            
            if (!res.success) {
                const msg = formatApiError(res.data, 'Cập nhật thất bại');
                setModalStatus(msg, 'error');
                return;
            }
            
            const successMsg = actionType === 'ACTIVE' ? 'Relist thành công!' : 'Cập nhật thành công!';
            setModalStatus(successMsg, 'success');
            
            if (UI && UI.loadAds) UI.loadAds();
        }).fail(function (xhr) {
            $targetBtn.prop('disabled', false);
            const msg = formatApiError(xhr.responseText, 'HTTP ' + xhr.status + ' ' + xhr.statusText);
            setModalStatus(msg, 'error');
        });
    }

    $('#ad-payment-list').on('change', 'input[type="checkbox"]', function () {
        const checked = $('#ad-payment-list input[type="checkbox"]:checked');
        if (checked.length > MAX_PAYMENT) {
            $(this).prop('checked', false);
            setFormStatus('Chỉ chọn tối đa 5 phương thức thanh toán', false);
            return;
        }
        handleRealtimeValidation();
    });

    $('#ad-side-toggle .side-btn').off('click').on('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        if ($(this).prop('disabled')) return;
        const val = $(this).data('value');
        $('#ad-side').val(val);
        $('#ad-side-toggle .side-btn').removeClass('active').filter(`[data-value="${val}"]`).addClass('active');
        tryFetchBalanceForSell('side-toggle');
    });

    $('#ad-token, #ad-fiat').off('change').on('change', function () {
        ensureQtyUI(); 
        tryFetchBalanceForSell('token-fiat-change');
    });

    $('#ad-price, #ad-quantity, #ad-min, #ad-max').on('input change', function () {
        handleRealtimeValidation();
    }).on('blur', function () {
        normalizeNumberInput($(this));
        handleRealtimeValidation();
    });

    $('#result-area-ads').on('click', '.btn-relist-ad', function (e) {
        e.preventDefault(); e.stopPropagation();
        const accRaw = $(this).data('acc');
        const accIdx = (accRaw === 0 || accRaw === '0') ? '0' : (accRaw ?? '');
        const itemId = $(this).data('itemid');
        const group  = $(this).data('group') || $('#group-select').val();
        if (!itemId) return;
        
        editState.itemId = itemId; editState.accIdx = accIdx; editState.group = group || '';
        editState.fallbackFiat = $(this).data('fiat')||''; editState.fallbackToken = $(this).data('token')||'';

        $.post(ajaxUrl, { action: 'bybit_ads_ad_info', itemId: itemId, acc_idx: accIdx, group: group }, function (res) {
            if (!res.success) { showError(formatApiError(res.data, 'Lỗi tải chi tiết')); return; }
            const detail = res.data.detail || {};
            editState.detail = detail;
            if (!editState.fallbackToken && detail.tokenId) editState.fallbackToken = detail.tokenId;
            if (!editState.fallbackFiat && detail.currencyId) editState.fallbackFiat = detail.currencyId;
            prefillForm(detail);
            openPostModalFor('relist');
            tryFetchBalanceForSell('relist-open');
        }).fail(function (xhr) {
            showError('HTTP ' + xhr.status + ' ' + xhr.statusText);
        });
    });

    $('#result-area-ads').on('click', '.btn-edit-ad', function (e) {
        e.preventDefault(); e.stopPropagation();
        const accRaw = $(this).data('acc');
        const accIdx = (accRaw === 0 || accRaw === '0') ? '0' : (accRaw ?? '');
        const itemId = $(this).data('itemid');
        const group  = $(this).data('group') || $('#group-select').val();
        if (!itemId) return;

        editState.itemId = itemId; editState.accIdx = accIdx; editState.group = group || '';
        editState.fallbackFiat = $(this).data('fiat')||''; editState.fallbackToken = $(this).data('token')||'';

        $.post(ajaxUrl, { action: 'bybit_ads_ad_info', itemId: itemId, acc_idx: accIdx, group: group }, function (res) {
            if (!res.success) { showError(formatApiError(res.data, 'Lỗi tải chi tiết')); return; }
            const detail = res.data.detail || {};
            editState.detail = detail;
            if (!editState.fallbackToken && detail.tokenId) editState.fallbackToken = detail.tokenId;
            if (!editState.fallbackFiat && detail.currencyId) editState.fallbackFiat = detail.currencyId;
            prefillForm(detail);
            openPostModalFor('update');
            tryFetchBalanceForSell('edit-open');
        }).fail(function (xhr) {
            showError('HTTP ' + xhr.status + ' ' + xhr.statusText);
        });
    });

    $('#result-area-ads').on('click', '.btn-deactivate-ad', function (e) {
        e.preventDefault(); e.stopPropagation();
        const itemId = $(this).data('itemid');
        const accIdx = $(this).data('acc');
        const group  = $(this).data('group') || $('#group-select').val();
        
        if (!itemId) return;

        showConfirmPopover(
            $(this),
            'Tắt quảng cáo',
            `Bạn có chắc chắn muốn TẮT ad #${itemId}?`,
            { itemId, accIdx, group }
        );
    });

    $('body').on('click', '#pop-btn-confirm', function() {
        const itemId = $(this).data('itemId');
        const accIdx = $(this).data('accIdx');
        const group  = $(this).data('group');
        const $targetBtn = $(this).data('target-btn');

        showNotifyPopover($targetBtn, 'loading', 'Đang xử lý', 'Đang tắt ad #' + itemId + '...');

        $.post(ajaxUrl, { action:'bybit_ads_cancel_ad', itemId:itemId, acc_idx:accIdx, group:group }, function(res){
            if(!res.success){
                showNotifyPopover($targetBtn, 'error', 'Tắt ad thất bại', formatApiError(res.data, 'Lỗi không xác định'));
                return;
            }
            showNotifyPopover($targetBtn, 'success', 'Thành công', `Đã tắt ad #${itemId}`);
            
            if (UI && UI.loadAds) {
                setTimeout(() => { UI.loadAds(); }, 1500);
            }
        }).fail(function(xhr){
            showNotifyPopover($targetBtn, 'error', 'Lỗi kết nối', 'HTTP '+xhr.status);
        });
    });

    $('#ad-detail-edit').on('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        const curText = $('#ad-detail-id').text()||'';
        const itemId = curText.replace(/^#/, '').split(' - ')[0].trim();
        if(!itemId) return;
        
        const group = $('#group-select').val();
        let accIdx = '';
        for(const k in adsCache){
            const arr = adsCache[k].items || [];
            const hit = arr.find(x=>String(x.id)===itemId);
            if(hit) { accIdx = k; break; }
        }

        const detail = adDetailCache[itemId];
        if(!detail) {
            alert('Không tìm thấy dữ liệu chi tiết');
            return;
        }

        editState.itemId = itemId; 
        editState.accIdx = accIdx; 
        editState.group = group || '';
        editState.detail = detail;
        editState.fallbackFiat = detail.currencyId || ''; 
        editState.fallbackToken = detail.tokenId || '';

        $('#ad-detail-modal').fadeOut(120);
        prefillForm(detail);
        openPostModalFor('update');
        tryFetchBalanceForSell('edit-from-detail');
    });

    $('#ad-detail-relist').on('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        const curText = $('#ad-detail-id').text()||'';
        const itemId = curText.replace(/^#/, '').split(' - ')[0].trim();
        if(!itemId) return;
        
        const group = $('#group-select').val();
        let accIdx = '';
        
        for(const k in adsCache){
            const arr = adsCache[k].items || [];
            const hit = arr.find(x=>String(x.id)===itemId);
            if(hit) { accIdx = k; break; }
        }

        const detail = adDetailCache[itemId];
        if(!detail) {
             alert('Không tìm thấy dữ liệu chi tiết');
             return;
        }

        editState.itemId = itemId; 
        editState.accIdx = accIdx; 
        editState.group = group || '';
        editState.detail = detail;
        editState.fallbackFiat = detail.currencyId || ''; 
        editState.fallbackToken = detail.tokenId || '';

        $('#ad-detail-modal').fadeOut(120);

        prefillForm(detail);
        openPostModalFor('relist');
        tryFetchBalanceForSell('relist-from-detail');
    });

    $('#btn-update-ad').on('click', function (e) { e.preventDefault(); e.stopPropagation(); submitUpdateOrRelist('update'); });
    $('#btn-relist-ad').on('click', function (e) { e.preventDefault(); e.stopPropagation(); submitUpdateOrRelist('relist'); });
    
    $('#post-ad-close').on('click', function (e) { 
        e.preventDefault(); e.stopPropagation(); 
        $('#post-ad-modal').fadeOut(120); 
    });

    $('#btn-open-post-ad').off('click').on('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        window.location.href = '/post-ads';
    });

    window.BYBIT_ADS_MODALS_POST = {
        prefillForm,
        openPostModalFor,
        loadPaymentsForAcc,
        refreshPaymentList
    };
})(jQuery, window.BYBIT_ADS_CORE, window.BYBIT_ADS_UI, window.BYBIT_ADS_MODALS_CORE);