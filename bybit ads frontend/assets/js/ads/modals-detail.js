(function ($, CORE, UI, CORE_MOD) {
    if (!$ || !CORE || !CORE.ajaxUrl || !CORE_MOD) { console.error('[BYBIT MODALS DETAIL] missing deps', { $: !!$, CORE, CORE_MOD }); return; }

    const { ajaxUrl, adDetailCache, showError, adsCache } = CORE;
    const { fmtNumPretty, formatApiError } = CORE_MOD;

    console.info('[BYBIT MODALS DETAIL] init');

    function openDetailModal() { console.info('[DETAIL] open modal'); $('#ad-detail-modal').fadeIn(120); }
    function closeDetailModal() { console.info('[DETAIL] close modal'); $('#ad-detail-modal').fadeOut(120); }

    function setDetailHeader(itemId, group, accIdx) {
        const accName = adsCache[accIdx]?.name || '';
        const groupName = group || $('#group-select').val() || '';
        console.info('[DETAIL] set header', { itemId, groupName, accIdx, accName });
        $('#ad-detail-id').text(`#${itemId} - Nhóm tài khoản: ${groupName} - Tài khoản: ${accName}`);
    }

    function formatDateTimeVN(ts) {
        if (!ts) return '';
        const d = new Date(Number(ts));
        const pad = (n) => n.toString().padStart(2, '0');
        
        const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
        
        return `${time} ${date}`;
    }

    function renderPaymentTerms(ptList) {
        if (!ptList || !ptList.length) return '<span class="muted">Không có payment method.</span>';
        return ptList.map(function (p) {
            const cfgName = p.paymentConfig?.paymentName || '';
            const baseName = p.paymentName || cfgName || p.paymentType || ('Type ' + (p.paymentType || ''));
            const holder = p.realName ? (' - ' + p.realName) : '';
            const bankLabel = p.bankName ? (' - Bank: ' + p.bankName) : '';
            const accLabel = p.accountNo ? (' (' + p.accountNo + ')') : '';
            const extra = [];
            if (p.branch) extra.push('Chi nhánh: ' + p.branch);
            if (p.accountUid) extra.push('UID: ' + p.accountUid);
            if (p.ifscCode) extra.push('IFSC: ' + p.ifscCode);
            if (p.email) extra.push('Email: ' + p.email);
            if (p.mobile) extra.push('Mobile: ' + p.mobile);
            const extraLine = extra.length ? ('<div class="muted" style="font-size:12px;">' + extra.join(' • ') + '</div>') : '';
            return '<div>' + baseName + holder + bankLabel + accLabel + extraLine + '</div>';
        }).join('');
    }

    function renderDetail(data) {
        console.info('[DETAIL] render', data);
        $('#ad-detail-content').show(); $('#ad-detail-error').hide().text('');
        $('#ad-detail-loading').hide();
        $('#ad-d-tp-title').text('Điều kiện cho khách');

        const status = data.status; const side = data.side;
        $('#ad-d-id').text(data.id || '');
        $('#ad-d-status').text(status == 10 ? 'Online' : status == 20 ? 'Offline' : status == 30 ? 'Completed' : status);

        const sideLabel = side == 0 ? 'Buy' : side == 1 ? 'Sell' : side;
        const sideColor = side == 1 ? '#ef4444' : '#16a34a';
        $('#ad-d-side').text(sideLabel).css({ color: sideColor, 'font-weight': '700' });

        $('#ad-d-pair').text((data.tokenId || '') + ' / ' + (data.currencyId || ''));

        const priceTypeLabel = data.priceType == 1 ? 'Thả nổi' : 'Cố định (price fixed)';
        $('#ad-d-price-type').text(priceTypeLabel);
        
        // --- BẮT ĐẦU LOGIC SỬA LABEL GIÁ MUA/BÁN ---
        const lblPrice = side == 1 ? 'Giá Bán:' : 'Giá Mua:';
        
        // Cách 1: Tìm label nằm ngay trước span chứa giá (#ad-d-price)
        const $priceEl = $('#ad-d-price');
        const $prevLabel = $priceEl.prev('strong, label, span'); 
        if ($prevLabel.length) {
            $prevLabel.text(lblPrice);
        } else {
            // Cách 2: Nếu không tìm thấy ngay cạnh, thử tìm parent rồi tìm label chứa text "Giá"
            $('#ad-detail-content').find('strong, label').each(function() {
                const txt = $(this).text().trim();
                if (txt === 'Giá' || txt === 'Giá:') {
                    $(this).text(lblPrice);
                }
            });
        }
        // --- KẾT THÚC LOGIC SỬA LABEL ---

        $('#ad-d-price').text(fmtNumPretty(data.price));

        $('#ad-d-period').text(data.paymentPeriod ? (data.paymentPeriod + ' phút') : '');
        
        $('#ad-d-updated').text(formatDateTimeVN(data.updateDate));
        $('#ad-d-created').text(formatDateTimeVN(data.createDate));

        $('#ad-d-qty').text(fmtNumPretty(data.lastQuantity) + (data.tokenId ? ' ' + data.tokenId : ''));
        $('#ad-d-frozen').text(fmtNumPretty(data.frozenQuantity) + (data.tokenId ? ' ' + data.tokenId : ''));
        $('#ad-d-minmax').text(fmtNumPretty(data.minAmount) + ' - ' + fmtNumPretty(data.maxAmount) + (data.currencyId ? ' ' + data.currencyId : ''));
        $('#ad-d-fee').text((data.feeRate ?? ''));
        
        // --- FIX: Hiển thị ghi chú cho khách (Unescape) ---
        let rawRemark = data.remark || '';
        // Loại bỏ ký tự escape thừa (nếu có) trước khi hiển thị
        if (rawRemark) {
            rawRemark = rawRemark.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
        }
        console.log('[DETAIL] rendering remark:', rawRemark); 
        $('#ad-d-remark').text(rawRemark);
        // --------------------------------------------------

        $('#ad-d-payments').html(renderPaymentTerms(data.paymentTerms || []));

        const tp = data.tradingPreferenceSet || data.tradingPreferences || {};
        const rows = [];
        const yn = (v) => (String(v) === '1' || v === true) ? 'Có' : 'Không';
        rows.push(`<div><strong>Đối tác đã xác minh danh tính:</strong> ${yn(tp.isKyc)}</div>`);
        rows.push(`<div><strong>Đã xác minh email:</strong> ${yn(tp.isEmail)}</div>`);
        rows.push(`<div><strong>Đã Liên Kết Số Điện Thoại Di Động:</strong> ${yn(tp.isMobile)}</div>`);
        rows.push(`<div><strong>Không Giao Dịch Với Nhà Quảng Cáo Khác:</strong> ${yn(tp.hasUnPostAd)}</div>`);
        
        rows.push(`<div><strong>Số ngày Tài khoản được đăng ký ≥:</strong> ${tp.hasRegisterTime ? (tp.registerTimeThreshold || '0') : 'Không yêu cầu'}</div>`);
        rows.push(`<div><strong>Số đơn Đã Hoàn Thành trong 30 ngày ≥:</strong> ${tp.hasOrderFinishNumberDay30 ? (tp.orderFinishNumberDay30 || '0') : 'Không yêu cầu'}</div>`);
        rows.push(`<div><strong>Tỷ lệ hoàn thành 30 ngày ≥:</strong> ${tp.hasCompleteRateDay30 ? ((tp.completeRateDay30 || '0') + '%') : 'Không yêu cầu'}</div>`);
        rows.push(`<div><strong>Quốc gia hạn chế (ISO3):</strong> ${tp.hasNationalLimit ? (tp.nationalLimit || '-') : 'Không'}</div>`);
        $('#ad-d-tp').html(rows.join(''));

        const stNum = Number(status);
        const stStr = (status || '').toString().toLowerCase();
        const isOnline = stNum === 10 || stStr === 'online';
        $('#ad-detail-edit').toggle(isOnline);
        $('#ad-detail-relist').toggle(!isOnline);
    }

    function loadAdDetail(itemId, accIdx, group) {
        console.info('[DETAIL] loadAdDetail start', { itemId, accIdx, group });
        setDetailHeader(itemId, group, accIdx);
        $('#ad-detail-loading').show().text('Đang tải...'); $('#ad-detail-error').hide(); $('#ad-detail-content').hide(); $('#ad-detail-status').text('');
        const cache = adDetailCache[itemId];
        if (cache) { renderDetail(cache); $('#ad-detail-status').text('Hiển thị từ cache'); }
        const payload = { action: 'bybit_ads_ad_info', itemId: itemId, acc_idx: accIdx, group: group };
        console.info('[DETAIL] ajax payload', payload);
        $.post(ajaxUrl, payload, function (res) {
            console.info('[DETAIL] ajax response', res);
            if (!res.success) {
                $('#ad-detail-loading').hide();
                $('#ad-detail-error').text(formatApiError(res.data, 'Lỗi tải chi tiết')).css({ color: '#dc2626', 'font-weight': '700' }).show();
                return;
            }
            adDetailCache[itemId] = res.data.detail || {};
            renderDetail(res.data.detail || {});
            $('#ad-detail-status').text('Đã cập nhật');
        }).fail(function (xhr) {
            console.error('[DETAIL] ajax fail', { status: xhr.status, statusText: xhr.statusText, response: xhr.responseText });
            $('#ad-detail-loading').hide();
            const parsed = formatApiError(xhr.responseText, 'HTTP ' + xhr.status + ' ' + xhr.statusText);
            $('#ad-detail-error').text(parsed).css({ color: '#dc2626', 'font-weight': '700' }).show();
        });
    }

    // Bindings
    $('#result-area-ads').on('click', '.btn-view-ad', function (e) {
        e.preventDefault(); e.stopPropagation();
        const itemId = $(this).data('itemid');
        const accIdx = $(this).data('acc');
        const group = $(this).data('group') || $('#group-select').val();
        console.info('[DETAIL] click view', { itemId, accIdx, group });
        if (!itemId) { alert('Không có itemId'); return; }
        setDetailHeader(itemId, group, accIdx);
        openDetailModal();
        loadAdDetail(itemId, accIdx, group);
    });

    $('#ad-detail-refresh').on('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        const curText = $('#ad-detail-id').text() || '';
        const cur = curText.replace(/^#/, '').split(' - ')[0].trim();
        if (!cur) return;
        const group = $('#group-select').val();
        let accIdx = '';
        for (const k in adsCache) {
            const arr = adsCache[k].items || [];
            if (arr.find(x => String(x.id) === cur)) { accIdx = k; break; }
        }
        console.info('[DETAIL] refresh', { cur, group, accIdx });
        setDetailHeader(cur, group, accIdx);
        loadAdDetail(cur, accIdx, group);
    });

    $('#ad-detail-close').on('click', function (e) { e.preventDefault(); e.stopPropagation(); console.info('[DETAIL] close via button'); closeDetailModal(); });
    $('#ad-detail-modal').on('click', function (e) { if (e.target === this) { e.preventDefault(); e.stopPropagation(); console.info('[DETAIL] close via backdrop'); closeDetailModal(); } });

    window.BYBIT_ADS_MODALS_DETAIL = { loadAdDetail };
})(jQuery, window.BYBIT_ADS_CORE, window.BYBIT_ADS_UI, window.BYBIT_ADS_MODALS_CORE);