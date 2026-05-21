(function ($, CORE, UI) {
    if (!$ || !CORE || !CORE.ajaxUrl) { console.error('[BYBIT MODALS CORE] missing deps'); return; }

    const { ajaxUrl, showError, adsCache, adDetailCache } = CORE;
    
    // State sharing
    const editState = {
        itemId: '',
        accIdx: '',
        group: '',
        detail: {},
        side: '',
        fallbackToken: '',
        fallbackFiat: '',
        balanceAvailable: null
    };

    console.info('[BYBIT MODALS CORE] init');

    /* ------------------------------------------------------------------
       Validation & Format helpers
    ------------------------------------------------------------------ */
    function cleanNumStr(s) {
        if (!s) return '';
        return String(s).replace(/,/g, '').trim();
    }

    function fmtNumPretty(n) {
        if (n === '' || n === null || n === undefined) return '';
        const num = parseFloat(n);
        if (isNaN(num)) return '';
        return num.toLocaleString('en-US', { maximumFractionDigits: 8 });
    }

    function getNum(val) {
        const s = cleanNumStr(val);
        if (s === '') return 0;
        const n = parseFloat(s);
        return isNaN(n) ? 0 : n;
    }
    
    function isInvalidNumber(val) {
        if (!val) return false;
        const s = String(val).trim();
        if (s === '') return false;
        if (/[^0-9.,]/.test(s)) return true;
        const clean = s.replace(/,/g, '');
        return isNaN(parseFloat(clean));
    }

    function normalizeNumberInput($input) {
        const val = $input.val();
        if (!val || val.trim() === '') return;
        if (isInvalidNumber(val)) return;

        const clean = cleanNumStr(val);
        const n = parseFloat(clean);
        
        if (!isNaN(n)) {
            const formatted = fmtNumPretty(n);
            if ($input.val() !== formatted) {
                $input.val(formatted);
            }
        }
    }

    /* ------------------------------------------------------------------
       Shared UI logic
    ------------------------------------------------------------------ */
    function ensureQtyUI() {
        const $input = $('#ad-quantity');
        const $cont = $input.parent(); 
        
        let $unit = $cont.find('.unit-qty-custom');
        if (!$unit.length) {
            $unit = $cont.find('.unit-qty'); 
        }
        
        const token = ($('#ad-token option:selected').text() || '').trim();
        const fiat = ($('#ad-fiat option:selected').text() || '').trim();
        
        if ($unit.length) {
            $unit.text(token); 
        }
        
        $('.unit-min').text(fiat);
        $('.unit-max').text(fiat);
        $('.unit-price').text((fiat && token) ? `${fiat}/${token}` : (fiat || token || ''));
        $('.unit-period').text('phút');
    }

    function updateSellBalanceContainer(text, isError) {
        const $cont = $('#sell-balance-container');
        if (!$cont.length) return;

        if (!text) {
            $cont.hide().empty();
        } else {
            $cont.css({
                'display': 'flex',
                'align-items': 'center',
                'justify-content': 'flex-start',
                'gap': '8px',
                'width': '100%'
            });

            if (isError) {
                $cont.html(`<span style="color:#dc2626; font-weight:600; font-size:13px; white-space:nowrap;">${text}</span>`);
            } else {
                if (text.includes('khả dụng')) {
                    const balanceVal = text.split(':').pop().trim();
                    let html = `<span style="color:#2563eb; font-weight:500; font-size:13px; white-space:nowrap;">${text}</span>`;
                    html += `<button type="button" class="p2p-btn tiny ghost" id="btn-core-max-bal" style="padding:2px 8px; font-size:11px; height:22px; line-height:1; white-space:nowrap;">MAX</button>`;
                    $cont.html(html);

                    $('#btn-core-max-bal').off('click').on('click', function() {
                        $('#ad-quantity').val(balanceVal).trigger('input');
                        validateAmounts(true);
                    });
                } else {
                    $cont.html(`<span class="muted" style="font-style:italic; font-size:13px; white-space:nowrap;">${text}</span>`);
                }
            }
        }
    }

    function setSellBalanceUI(isSell) {
        ensureQtyUI();
        const $cont = $('#sell-balance-container');
        if (!isSell) {
            editState.balanceAvailable = null;
            if ($cont.length) $cont.hide().empty();
        } 
    }

    function fetchBalanceForSell() {
        const side = String($('#ad-side').val() || '');
        const isSell = side === '1';
        setSellBalanceUI(isSell);
        if (!isSell) { setActionButtonsEnabled(true); return; }

        updateSellBalanceContainer('Đang kiểm tra số dư Funding...', false);
        editState.balanceAvailable = null;

        const acc = editState.accIdx;
        const grp = editState.group || $('#group-select').val();
        const coin = ($('#ad-token').val() || editState.fallbackToken || '').trim();
        
        if (!acc || !grp || !coin) {
            updateSellBalanceContainer('', false);
            setActionButtonsEnabled(false);
            return;
        }

        $.post(ajaxUrl, { action: 'bybit_ads_balance', group: grp, acc_idx: acc, coin: coin }, function (res) {
            const curSide = String($('#ad-side').val() || '');
            if (curSide !== '1') return;

            if (res.success && res.data) {
                const d = res.data;
                const bal = Number(d.transferBalance ?? d.walletBalance ?? null);
                if (Number.isFinite(bal)) {
                    editState.balanceAvailable = bal;
                    updateSellBalanceContainer('Số dư Funding khả dụng: ' + fmtNumPretty(bal), false);
                } else {
                    updateSellBalanceContainer('Không lấy được số dư Funding', true);
                }
            } else {
                updateSellBalanceContainer(formatApiError(res.data, 'Không lấy được số dư Funding'), true);
            }
            validateAmounts(true);
        }).fail(function (xhr) {
            const curSide = String($('#ad-side').val() || '');
            if (curSide === '1') {
                updateSellBalanceContainer('Lỗi lấy số dư Funding: HTTP ' + xhr.status, true);
            }
            validateAmounts(true);
        });
    }

    function setFormStatus(msg, isSuccess) {
        const $el = $('#post-ad-status-modal');
        $el.text(msg || '');
        if (msg) {
            if (isSuccess) {
                $el.css({ color: '#16a34a', 'font-weight': '700', 'font-size': '14px' });
            } else {
                $el.css({ color: '#dc2626', 'font-weight': '700', 'font-size': '12.5px' });
            }
        } else {
            $el.css({ color: '', 'font-weight': '', 'font-size': '12.5px' });
        }
    }

    function setActionButtonsEnabled(enabled) {
        const flag = !enabled;
        $('#btn-update-ad, #btn-relist-ad').prop('disabled', flag);
    }

    function toggleInlineError($input, msg) {
        const inputId = $input.attr('id');
        const errId = 'err-msg-' + inputId; 
        const $errBox = $('#' + errId);
        
        if (msg) {
            if ($errBox.length) {
                const $span = $errBox.find('span.err-text');
                if ($span.length) $span.text(msg);
                else $errBox.text(msg);
                $errBox.css('display', 'flex'); 
            }
            $input.addClass('error'); 
            $input.css('border-color', '#dc2626');
        } else {
            if ($errBox.length) {
                $errBox.hide();
            }
            $input.removeClass('error invalid input-error has-error');
            $input.css('border-color', '');
            if ($input[0] && $input[0].style) {
                $input[0].style.borderColor = '';
            }
        }
    }

    // MODIFIED: Cập nhật thông báo lỗi chi tiết kèm đơn vị và fix lỗi so sánh số thực
    function validateAmounts(showMessage) {
        const $price = $('#ad-price');
        const $qty = $('#ad-quantity');
        const $min = $('#ad-min');
        const $max = $('#ad-max');

        const rawPrice = $price.val();
        const rawQty = $qty.val();
        const rawMin = $min.val();
        const rawMax = $max.val();

        const price = getNum(rawPrice);
        const qty = getNum(rawQty);
        const minA = getNum(rawMin);
        const maxA = getNum(rawMax);
        const side = String($('#ad-side').val() || '');
        
        // Lấy đơn vị tiền tệ để hiển thị
        const tokenUnit = ($('#ad-token option:selected').text() || '').trim();
        const fiatUnit = ($('#ad-fiat option:selected').text() || '').trim();

        let errPrice = '', errQty = '', errMin = '', errMax = '';
        let isValid = true;

        if (isInvalidNumber(rawPrice)) {
            errPrice = 'Giá không hợp lệ';
            isValid = false;
        } else if (price <= 0) {
            errPrice = 'Giá phải > 0';
            isValid = false;
        }

        if (isInvalidNumber(rawQty)) {
            errQty = 'Số lượng coin không hợp lệ';
            isValid = false;
        } else if (qty <= 0) {
            errQty = 'Số lượng coin phải > 0';
            isValid = false;
        }

        if (side === '1' && editState.balanceAvailable !== null && !errQty) {
            if (qty > editState.balanceAvailable) {
                errQty = 'Số lượng bán vượt quá số dư Funding (' + fmtNumPretty(editState.balanceAvailable) + ')';
                isValid = false;
            }
        }

        if (isInvalidNumber(rawMin)) {
            errMin = 'Số tiền tối thiểu không hợp lệ';
            isValid = false;
        } 

        if (isInvalidNumber(rawMax)) {
            errMax = 'Số tiền tối đa không hợp lệ';
            isValid = false;
        }

        if (!errMin && !errMax && minA > 0 && maxA > 0) {
            if (minA > maxA) {
                errMin = 'Số tiền tối thiểu phải ≤ Số tiền tối đa';
                errMax = 'Số tiền tối đa phải ≥ Số tiền tối thiểu';
                isValid = false;
            }
        }
        
        const totalVal = price * qty;
        
        // Sử dụng EPSILON để so sánh an toàn với số thực
        const epsilon = 0.00000001; // 1e-8 tolerance

        if (!errMin && !errPrice && !errQty && totalVal > 0 && minA > (totalVal + epsilon)) {
             if (errMin) errMin += '; ';
             else errMin = '';
             
             const totalStr = fmtNumPretty(totalVal) + (fiatUnit ? ' ' + fiatUnit : '');
             const qtyStr = fmtNumPretty(qty) + (tokenUnit ? ' ' + tokenUnit : '');
             const priceStr = fmtNumPretty(price) + (fiatUnit ? ' ' + fiatUnit : '');
             
             errMin += `Số tiền tối thiểu không được lớn hơn ${totalStr} (Vì Số lượng coin x Giá = ${qtyStr} x ${priceStr} = ${totalStr})`;
             
             isValid = false;
        }

        if (showMessage) {
            toggleInlineError($price, errPrice);
            toggleInlineError($qty, errQty);
            toggleInlineError($min, errMin);
            toggleInlineError($max, errMax);
            setFormStatus('', false);
        } else {
            if (!errPrice) toggleInlineError($price, '');
            if (!errQty) toggleInlineError($qty, '');
            if (!errMin) toggleInlineError($min, '');
            if (!errMax) toggleInlineError($max, '');
        }
        
        setActionButtonsEnabled(isValid);
        return isValid;
    }

    // Trading Prefs
    function collectTradingPrefs() {
        const prefs = {};
        $('#post-ad-modal .req-rows input[type="checkbox"]').each(function() {
            const id = $(this).attr('id');
            const key = id.replace('tp-', '');
            if (key) prefs[key] = $(this).is(':checked') ? '1' : '0';
        });
        $('#post-ad-modal .req-rows .req-input').each(function() {
            const id = $(this).attr('id');
            const key = id.replace('tp-', '');
            const val = $(this).val();
            if (key) prefs[key] = (val === null || val === undefined) ? '' : String(val);
        });
        return prefs;
    }

    function applyTradingPrefs(prefs) {
        if (!prefs) prefs = {};
        $('#post-ad-modal .req-rows input[type="checkbox"]').each(function() {
            const id = $(this).attr('id');
            const key = id.replace('tp-', '');
            if (key) {
                const val = prefs[key];
                const checked = (val === 1 || val === '1' || val === true || val === 'true');
                if (key !== 'isKyc') $(this).prop('checked', checked); 
            }
        });
        $('#post-ad-modal .req-rows .req-input').each(function() {
            const id = $(this).attr('id');
            const key = id.replace('tp-', '');
            if (key && prefs[key] !== undefined) {
                $(this).val(prefs[key]);
            }
        });
    }

    function ensureSelectData() {
        if ($('#ad-token option').length <= 1) {
            $('#ad-token').html('<option value="USDT">USDT</option>');
        }
        if ($('#ad-fiat option').length <= 1) {
            const fiats = ['VND','USD','CNY','EUR','RUB','UAH','HKD','GBP','IDR','MYR','PHP','THB','TWD','TRY','JPY','KRW'];
            let html = '<option value="">-- Fiat --</option>';
            fiats.forEach(f => html += `<option value="${f}">${f}</option>`);
            $('#ad-fiat').html(html);
        }
    }

    function setTokenFiatLocked(locked) {
        $('#ad-token').prop('disabled', locked);
        $('#ad-fiat').prop('disabled', locked);
        if (locked) {
            $('#ad-token, #ad-fiat').css({ background:'#f3f4f6', cursor:'not-allowed' });
        } else {
            $('#ad-token, #ad-fiat').css({ background:'', cursor:'' });
        }
    }
    function setSideLocked(locked) {
        $('#ad-side-toggle .side-btn').prop('disabled', locked);
        if (locked) {
            $('#ad-side-toggle').css({ opacity: 0.6, 'pointer-events':'none' });
        } else {
            $('#ad-side-toggle').css({ opacity: 1, 'pointer-events':'auto' });
        }
    }

    function setMode(mode) {
        if (mode === 'create') {
            $('#post-ad-title').text('Post Ad');
            $('#btn-post-ad').show();
            $('#btn-update-ad').hide();
            $('#btn-relist-ad').hide();
        } else if (mode === 'update') {
            $('#post-ad-title').text('Chỉnh sửa quảng cáo Ad ID ' + (editState.itemId||''));
            $('#btn-post-ad').hide();
            $('#btn-update-ad').show();
            $('#btn-relist-ad').hide();
        } else if (mode === 'relist') {
            $('#post-ad-title').text('Relist Ad #' + (editState.itemId||''));
            $('#btn-post-ad').hide();
            $('#btn-update-ad').hide();
            $('#btn-relist-ad').show();
        }
    }

    function resolveAccAndGroup() {
        let acc = editState.accIdx;
        let grp = editState.group;
        if (!grp) grp = $('#group-select').val();
        return { acc, grp };
    }
    
    function getSingleCheckedAcc() {
        return editState.accIdx; 
    }

    function formatApiError(data, defaultMsg) {
        if (!data) return defaultMsg;
        let msg = '';
        if (typeof data === 'string') {
            msg = data;
        } else {
            msg = data.error || data.ret_msg || data.retMsg || defaultMsg;
        }
        
        // --- CUSTOM ERROR MAPPING (SỬA Ở ĐÂY) ---
        if (msg.includes('912300016') || msg.includes('Digital currency precision does not meet requirements')) {
            return 'API error (912300016): Có quá nhiều chữ số sau dấu thập phân, hãy xóa bớt và thử lại.';
        }
        
        return msg;
    }

    window.BYBIT_ADS_MODALS_CORE = {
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
    };

})(jQuery, window.BYBIT_ADS_CORE, window.BYBIT_ADS_UI);