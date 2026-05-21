(function($){
    const CORE = window.BYBIT_POST_CORE;
    if(!CORE || !CORE.ajaxUrl){ console.error('[BYBIT POST FORM] missing core'); return; }
    const { ajaxUrl, paymentsCache, getSelectedAcc, normalizeErr, showError,
            TOKEN_FIXED, PRICE_TYPE_FIXED, ITEM_TYPE_FIXED } = CORE;

    let currentBalanceRequest = null;

    function setFieldError($i, $e, msg) {
        if (msg) {
            $e.text(msg); 
            $i.addClass('input-error');
        } else {
            $e.text('');
            $i.removeClass('input-error');
        }
    }

    // --- SỬA: Parse number kỹ hơn, loại bỏ mọi dấu phẩy ---
    function parseNumber(val){ 
        if(val==null) return NaN; 
        // Xóa hết dấu phẩy, chỉ giữ lại số và dấu chấm thập phân
        const clean = String(val).replace(/,/g,'').trim();
        return Number(clean); 
    }
    
    function cleanNumStr(val){ return (val || '').toString().replace(/,/g,'').trim(); }
    
    function fmtNumPretty(n){ if(n===null || n===undefined || n==='') return ''; const num=Number(n); return Number.isFinite(num)? num.toLocaleString('en-US'): String(n); }

    function parseApiError(raw) {
        let obj = raw;
        if (typeof raw === 'string') { try { obj = JSON.parse(raw); } catch (e) { /* keep string */ } }
        if (typeof obj === 'object' && obj !== null) {
            const code = obj.ret_code || obj.retCode || obj.code || obj.rc || obj.error_code;
            const msg = obj.ret_msg || obj.retMsg || obj.message || obj.error || obj.msg;
            if (msg) return { code, msg };
        }
        return { code: null, msg: (typeof raw === 'string') ? raw : '' };
    }
    function formatApiError(raw, fallback) {
        const parsed = parseApiError(raw);
        let msg = parsed.msg || '';
        msg = msg.replace(/\[\s*\d+\s*\]\s*$/,'').trim();
        if (msg) return parsed.code ? `Lỗi: ${msg} (Code ${parsed.code})` : `Lỗi: ${msg}`;
        return fallback || 'Có lỗi xảy ra';
    }

    function getFieldLabel($el) {
        const id = $el.attr('id');
        if (id === 'ad-price') {
            const side = String($('#ad-side').val() || '').trim();
            return (side === '1') ? 'Giá Bán' : 'Giá Mua';
        }
        if (id === 'ad-quantity') return 'Số lượng coin';
        if (id === 'ad-min') return 'Số tiền tối thiểu';
        if (id === 'ad-max') return 'Số tiền tối đa';
        return 'Giá trị';
    }

    function updatePriceLabel() {
        const side = String($('#ad-side').val() || '').trim();
        const labelText = (side === '1') ? 'Giá Bán' : 'Giá Mua';
        $('#label-ad-price').text(labelText);
    }
    
    function updateAllSuffixes() {
        let fiat = $('#ad-fiat option:selected').text().trim();
        let token = $('#ad-token option:selected').text().trim();
        if(fiat.startsWith('--')) fiat = '';
        if(token.startsWith('--')) token = '';
        if (fiat && token) {
            $('#ad-price-suffix').text(`${fiat}/${token}`);
        } else {
            $('#ad-price-suffix').text('');
        }
        $('#ad-qty-suffix').text(token);
        $('#ad-min-suffix').text(fiat);
        $('#ad-max-suffix').text(fiat);
    }

    function validateNumberField($i, $e, allowZero){
        const label = getFieldLabel($i);
        var raw = ($i.val()||'').trim();
        if(raw === ''){ setFieldError($i, $e, label + ' là bắt buộc'); return null; }
        
        var n = parseNumber(raw);
        
        if(!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)){ 
            setFieldError($i, $e, label + ' không hợp lệ'); 
            return null; 
        }
        const curErr = $e.text();
        if (curErr === label + ' là bắt buộc' || curErr === label + ' không hợp lệ') { setFieldError($i, $e, ''); }
        return raw;
    }

    // --- SỬA: Logic so sánh Min Max ---
    function checkMinMaxRelation(){
        var minv=$('#ad-min').val(); 
        var maxv=$('#ad-max').val();
        
        // Parse kỹ càng
        var nmin=parseNumber(minv); 
        var nmax=parseNumber(maxv);
        
        const $maxI=$('#ad-max'), $maxE=$('#ad-max-error');

        // Nếu chưa nhập đủ hoặc nhập sai format số thì bỏ qua check quan hệ này
        if(minv==='' || maxv==='' || !Number.isFinite(nmin) || !Number.isFinite(nmax)){
            if($maxE.text().includes('Số tiền tối thiểu phải nhỏ hơn hoặc bằng Số tiền tối đa')){ 
                setFieldError($maxI, $maxE, ''); 
            }
            return true;
        }

        // Logic chính: Min chỉ được phép LỚN HƠN Max mới báo lỗi
        // Min == Max là hợp lệ (ví dụ muốn bán đúng 1 lệnh duy nhất)
        if(nmin > nmax){
            setFieldError($maxI, $maxE, 'Số tiền tối thiểu phải nhỏ hơn hoặc bằng Số tiền tối đa');
            return false;
        }

        // Xóa lỗi cũ nếu có
        if($maxE.text().includes('Số tiền tối thiểu phải nhỏ hơn hoặc bằng Số tiền tối đa')){ 
            setFieldError($maxI, $maxE, ''); 
        }
        return true;
    }

    function checkMinLessThanTotal(){
        const safeNum = ($el) => {
            const raw = ($el.val()||'').trim();
            if(raw==='') return NaN;
            return parseNumber(raw);
        };
        const price = safeNum($('#ad-price'));
        const qty   = safeNum($('#ad-quantity'));
        const minv  = safeNum($('#ad-min'));
        const $minI = $('#ad-min'), $minE = $('#ad-min-error');

        if(!Number.isFinite(price) || !Number.isFinite(qty) || !Number.isFinite(minv)){
            if($minE.text().includes('Số tiền tối thiểu phải nhỏ hơn hoặc bằng Giá × Số lượng coin')){ setFieldError($minI, $minE, ''); }
            return true;
        }
        
        // Tính tổng tiền dự kiến
        const total = price * qty;
        
        // Min không được lớn hơn tổng tiền (cho phép sai số rất nhỏ do floating point)
        if(minv > total + 0.0001){
            const fmtPrice = price.toLocaleString('en-US');
            const fmtQty = qty.toLocaleString('en-US');
            const fmtTotal = total.toLocaleString('en-US');
            const msg = `Số tiền tối thiểu phải nhỏ hơn hoặc bằng Giá × Số lượng coin (${fmtPrice} x ${fmtQty} = ${fmtTotal})`;
            setFieldError($minI, $minE, msg);
            return false;
        }
        if($minE.text().includes('Số tiền tối thiểu phải nhỏ hơn hoặc bằng Giá × Số lượng coin')){ setFieldError($minI, $minE, ''); }
        return true;
    }

    function checkSellBalanceLimit() {
        const side = String($('#ad-side').val() || '').trim();
        const errEl = $('#ad-qty-error');
        const qtyInput = $('#ad-quantity');
        if (side !== '1') {
            if (errEl.text().includes('vượt quá Số dư')) { setFieldError(qtyInput, errEl, ''); }
            return true;
        }
        const qtyVal = parseNumber(qtyInput.val());
        const balance = parseFloat(qtyInput.data('balance'));
        if (!Number.isFinite(qtyVal)) return true; 
        if (!Number.isFinite(balance)) {
             if (errEl.text().includes('vượt quá Số dư')) { setFieldError(qtyInput, errEl, ''); }
            return true;
        }
        const EPSILON = 0.0005; 
        if (qtyVal > (balance + EPSILON)) {
            setFieldError(qtyInput, errEl, `Số lượng coin không được vượt quá Số dư Funding khả dụng (${fmtNumPretty(balance)})`);
            return false;
        } else {
            if (errEl.text().includes('vượt quá Số dư')) { setFieldError(qtyInput, errEl, ''); }
            return true;
        }
    }

    function getSelectedPaymentIds(){ var ids=[]; $('#ad-payment-list input[type="checkbox"]:checked').each(function(){ if(ids.length<5) ids.push($(this).val()); }); return ids; }

    function collectTradingPrefs(){
        const obj = {};
        obj['isKyc']='1';
        if($('#tp-isEmail').is(':checked')) obj['isEmail']='1';
        if($('#tp-isMobile').is(':checked')) obj['isMobile']='1';
        if($('#tp-hasUnPostAd').is(':checked')) obj['hasUnPostAd']='1';
        if($('#tp-hasRegisterTime').is(':checked')) obj['hasRegisterTime']='1';
        if($('#tp-hasOrderFinishNumberDay30').is(':checked')) obj['hasOrderFinishNumberDay30']='1';
        if($('#tp-hasCompleteRateDay30').is(':checked')) obj['hasCompleteRateDay30']='1';
        if($('#tp-hasNationalLimit').is(':checked')) obj['hasNationalLimit']='1';

        const rtt = ($('#tp-registerTimeThreshold').val()||'').trim();
        if($('#tp-hasRegisterTime').is(':checked') && rtt!=='') obj['registerTimeThreshold']=rtt;
        const of30= ($('#tp-orderFinishNumberDay30').val()||'').trim();
        if($('#tp-hasOrderFinishNumberDay30').is(':checked') && of30!=='') obj['orderFinishNumberDay30']=of30;
        const cr30= ($('#tp-completeRateDay30').val()||'').trim();
        if($('#tp-hasCompleteRateDay30').is(':checked') && cr30!=='') obj['completeRateDay30']=cr30;
        const nat = ($('#tp-nationalLimit').val()||'').trim();
        if($('#tp-hasNationalLimit').is(':checked') && nat!=='') obj['nationalLimit']=nat;
        return obj;
    }

    function setStatus(msg, type){
        const $el = $('#post-ad-status');
        $el.text(msg || '')
           .removeClass('p2p-err status-error status-pending') 
           .css({color: '', 'font-weight': ''}); 

        if(type === 'error'){
            $el.addClass('p2p-err status-error')
               .css({ color: '#dc2626', 'font-weight': '700' });
            if(typeof showError === 'function') showError(msg);
        } else if (type === 'pending') {
            $el.addClass('status-pending')
               .css({ color: '#2563eb', 'font-weight': '600' });
        } else {
            // Success or Info
            $el.css({ color: '#16a34a', 'font-weight': '700' });
        }
    }

    function clearStatus(){
        const $el = $('#post-ad-status');
        $el.text('').removeClass('p2p-err status-error status-pending').css({color: '', 'font-weight': ''});
    }

    function setPostButtonEnabled(enabled){
        $('#btn-post-ad')
            .prop('disabled', !enabled)
            .toggleClass('btn-disabled', !enabled)
            .attr('aria-disabled', !enabled);
    }

    function requiredFieldsFilled(){
        const group = ($('#group-select-post').val()||'').trim();
        const accId = getSelectedAcc();
        const payIds = getSelectedPaymentIds();
        const token = ($('#ad-token').val()||'').trim();
        const fiat  = ($('#ad-fiat').val()||'').trim();
        const side  = ($('#ad-side').val()||'').trim();
        const price = ($('#ad-price').val()||'').trim();
        const qty   = ($('#ad-quantity').val()||'').trim();
        const min   = ($('#ad-min').val()||'').trim();
        const max   = ($('#ad-max').val()||'').trim();
        const period= ($('#ad-pay-period').val()||'').trim();

        const hasNums = [price, qty, min, max].every(v => v !== '' && Number.isFinite(parseNumber(v)));
        return group && accId && payIds.length > 0 && token && fiat && side !== '' && period && hasNums;
    }

    function refreshButtonState(){
        const ok = requiredFieldsFilled();
        setPostButtonEnabled(ok);
    }

    function setMissingAndLock(msg){
        setStatus(msg, 'error');
        setPostButtonEnabled(false);
    }

    function reportMissing(fields){
        if(!fields.length) return;
        const labels = fields.map(f=>f.label).join(', ');
        const msg = 'Thiếu/bắt buộc: '+labels;
        setMissingAndLock(msg);
        console.log('[POST AD] missing required fields ->', labels);
    }

    function ensureQtyUI() {
        if ($('#ad-qty-balance').length === 0) {
            const balDiv = $('<div id="ad-qty-balance" class="muted" style="font-size:13px; margin-top:6px; display:none; width:100%;"></div>');
            const $row = $('#ad-quantity').closest('.field-row').length ? $('#ad-quantity').closest('.field-row') : $('#ad-quantity').parent();
            $row.append(balDiv);
        }
    }
    function showQtyBalance(text, isError) {
        ensureQtyUI();
        $('#ad-qty-balance').text(text || '');
        if (text) {
            $('#ad-qty-balance').css({ color: isError ? '#dc2626' : '#2563eb', 'font-weight': isError ? '700' : '600', display: 'block' });
        } else {
            $('#ad-qty-balance').css({ color: '', 'font-weight': '', display: 'none' });
        }
    }
    function setSellBalanceUI(isSell) {
        ensureQtyUI();
        $('#ad-qty-balance').toggle(isSell);
        if (!isSell) {
            showQtyBalance('', false);
            $('#ad-quantity').data('balance', null);
        }
    }
    
    function fetchBalanceForSell(reason) {
        if (currentBalanceRequest) {
            currentBalanceRequest.abort();
            currentBalanceRequest = null;
        }

        const currentSide = String($('#ad-side').val() || '');
        const isSell = (currentSide === '1');
        
        setSellBalanceUI(isSell);
        checkSellBalanceLimit();

        if (!isSell) return;

        const coin = ($('#ad-token').val() || '').trim();
        const acc = getSelectedAcc();
        const grp = ($('#group-select-post').val() || '').trim();

        $('#ad-quantity').data('balance', null);

        if (!coin || !acc || !grp) {
            showQtyBalance('', false);
            return;
        }

        showQtyBalance('Đang kiểm tra số dư Funding...', false);

        currentBalanceRequest = $.post(ajaxUrl, { action: 'bybit_ads_balance', group: grp, acc_idx: acc, coin: coin }, function (res) {
            currentBalanceRequest = null;
            const nowSide = String($('#ad-side').val() || '');
            if(nowSide !== '1') {
                showQtyBalance('', false);
                $('#ad-quantity').data('balance', null);
                return;
            }
            if (res.success && res.data) {
                const d = res.data;
                const bal = Number(d.transferBalance ?? d.walletBalance ?? null);
                if (Number.isFinite(bal)) {
                    showQtyBalance('Số dư Funding khả dụng: ' + fmtNumPretty(bal), false);
                    $('#ad-quantity').data('balance', bal);
                    checkSellBalanceLimit();
                } else {
                    showQtyBalance('Không lấy được số dư Funding', true);
                }
            } else {
                showQtyBalance(formatApiError(res.data, 'Không lấy được số dư Funding'), true);
            }
        }).fail(function (xhr) {
            if (xhr.statusText === 'abort') return;
            currentBalanceRequest = null;
            const nowSide = String($('#ad-side').val() || '');
            if(nowSide !== '1') {
                showQtyBalance('', false);
                return;
            }
            showQtyBalance('Lỗi lấy số dư Funding: HTTP ' + xhr.status, true);
        });
    }

    // --- NEW HELPER: Check Market after Post ---
    function verifyAdOnMarket(group, accIdx, adId, tokenId, currencyId, sideVal) {
        return new Promise((resolve) => {
            const apiSide = (String(sideVal) === '1') ? '1' : '0';

            $.post(ajaxUrl, {
                action: 'bybit_ads_market_online',
                group: group,
                acc_idx: accIdx,
                tokenId: tokenId,
                currencyId: currencyId,
                side: apiSide,
                page: 1,
                size: 600 // Check top 600
            }, function(res) {
                if (res.success) {
                    const items = res.data.items || [];
                    const foundItem = items.find(i => String(i.id) === String(adId));
                    if (foundItem) {
                        const pos = items.indexOf(foundItem) + 1;
                        resolve({ found: true, position: pos });
                    } else {
                        resolve({ found: false });
                    }
                } else {
                    resolve({ found: false, error: 'Lỗi API Market' });
                }
            }).fail(() => resolve({ found: false, error: 'Lỗi mạng' }));
        });
    }

    function submitPost(){
        setStatus('Đang gửi yêu cầu...', 'pending');
        setPostButtonEnabled(false);

        const group=$('#group-select-post').val();
        const accId = getSelectedAcc();
        const payIds = getSelectedPaymentIds();

        console.log('[POST AD] submit start', {
            group, accId, payIds,
            price: $('#ad-price').val(),
            qty: $('#ad-quantity').val(),
            min: $('#ad-min').val(),
            max: $('#ad-max').val(),
            fiat: $('#ad-fiat').val(),
            token: $('#ad-token').val(),
            side: $('#ad-side').val(),
            payPeriod: $('#ad-pay-period').val()
        });

        if(!group){ setMissingAndLock('Chọn nhóm trước'); console.log('[POST AD] missing group'); return; }
        if(!accId){ setMissingAndLock('Chọn 1 tài khoản để đăng ad'); console.log('[POST AD] missing acc'); return; }
        if(!payIds.length){ setMissingAndLock('Chọn ít nhất 1 payment method'); console.log('[POST AD] missing payments'); return; }

        const price = validateNumberField($('#ad-price'), $('#ad-price-error'), false);
        const qty   = validateNumberField($('#ad-quantity'), $('#ad-qty-error'), false);
        const minFiat= validateNumberField($('#ad-min'), $('#ad-min-error'), false);
        const maxFiat= validateNumberField($('#ad-max'), $('#ad-max-error'), false);
        
        const okMinMax = checkMinMaxRelation();
        const okMinTotal = checkMinLessThanTotal();
        const okBalance = checkSellBalanceLimit();

        if(price===null || qty===null || minFiat===null || maxFiat===null || !okMinMax || !okMinTotal || !okBalance){
            setMissingAndLock('Vui lòng kiểm tra lại thông tin nhập liệu.');
            console.log('[POST AD] validation failed');
            return;
        }

        const payload = {
            action:'bybit_ads_create_ad',
            group:group,
            acc_idx:accId,
            tokenId:($('#ad-token').val()||TOKEN_FIXED).trim() || TOKEN_FIXED,
            currencyId:($('#ad-fiat').val()||'').trim(),
            side:($('#ad-side').val()||'').trim(),
            priceType:PRICE_TYPE_FIXED,
            price:cleanNumStr(price),
            quantity:cleanNumStr(qty),
            minAmount:cleanNumStr(minFiat),
            maxAmount:cleanNumStr(maxFiat),
            paymentIds:payIds,
            paymentPeriod:($('#ad-pay-period').val()||'').trim(),
            itemType:ITEM_TYPE_FIXED,
            remark:($('#ad-remark').val()||'').trim()
        };
        const tp=collectTradingPrefs(); for (const k in tp) { payload['tp_'+k]=tp[k]; }

        const missing = [];
        if(!payload.currencyId)   missing.push({name:'currencyId', label:'Tiền tệ'});
        if(!payload.side)         missing.push({name:'side', label:'Loại (Buy/Sell)'});
        if(!payload.price)        missing.push({name:'price', label:'Giá'});
        if(!payload.quantity)     missing.push({name:'quantity', label:'Quantity'});
        if(!payload.minAmount)    missing.push({name:'minAmount', label:'Min fiat'});
        if(!payload.maxAmount)    missing.push({name:'maxAmount', label:'Max fiat'});
        if(!payload.paymentPeriod)missing.push({name:'paymentPeriod', label:'Thời gian thanh toán'});
        if(!payload.tokenId)      missing.push({name:'tokenId', label:'Coin'});
        if(missing.length){
            reportMissing(missing);
            return;
        }

        console.log('[POST AD] sending payload', payload);

        $.post(ajaxUrl,payload, async function(res){
            console.log('[POST AD] response', res);
            if(!res.success){
                const msg=formatApiError(res.data,'Đăng ad thất bại');
                setMissingAndLock(msg);
            } else {
                var itemId = res.data?.result?.itemId || '';
                const accName = $('#acc-select-post option:selected').text();
                const sideVal = ($('#ad-side').val()||'').trim();
                const tokenText = ($('#ad-token').val()||TOKEN_FIXED).trim() || TOKEN_FIXED;
                const fiatText = ($('#ad-fiat').val()||'').trim();

                // --- NEW LOGIC: Market Check ---
                // MODIFIED: Shorten Pending Text
                setStatus('Đang kiểm tra trạng thái Ads mode của tài khoản...', 'pending');
                
                // Wait 2s for propagation
                await new Promise(r => setTimeout(r, 2000));

                verifyAdOnMarket(group, accId, itemId, tokenText, fiatText, sideVal)
                    .then(checkRes => {
                        let finalMsg = '';
                        let styleType = 'success'; // default green

                        if (checkRes.found) {
                            // Found -> Green Text
                            finalMsg = `✅ Ads mode: On. Tạo thành công quảng cáo Ad ID ${itemId}. Market: ĐANG HIỂN THỊ (Top ${checkRes.position}).`;
                        } else {
                            // Not Found -> Red Text + CHANGED MESSAGE
                            finalMsg = `Ads mode: Off, vui lòng báo admin lỗi này. Tạo thành công quảng cáo Ad ID ${itemId}.`;
                            styleType = 'error'; // force red color
                        }
                        
                        setStatus(finalMsg, styleType);
                        setPostButtonEnabled(true);
                    });
            }
        }).fail(function(xhr){
            console.log('[POST AD] fail', xhr.status, xhr.statusText, xhr.responseText);
            const msg=formatApiError(xhr.responseText, 'HTTP '+xhr.status+' '+xhr.statusText);
            setMissingAndLock(msg);
        });
    }

    function bindReenableOnChange(){
        $('#post-form-body').on('input change', 'input, select, textarea', function(){
            refreshButtonState();
            clearStatus(); 
        });
    }

    $('#btn-post-ad').on('click', function(e){ e.preventDefault(); e.stopPropagation(); submitPost(); });
    bindReenableOnChange();

    $('#ad-side, #ad-token, #ad-fiat, #group-select-post, #acc-select-post').on('change', function(){ 
        fetchBalanceForSell('change'); 
        updatePriceLabel(); 
        updateAllSuffixes(); 
        clearStatus(); 
    });

    $('#ad-price, #ad-min').on('input change', function(){
        validateNumberField($(this), $('#'+this.id+'-error'), false);
        checkMinLessThanTotal();
        checkMinMaxRelation();
    });
    
    $('#ad-quantity').on('input change', function(){
        const val = validateNumberField($(this), $('#ad-qty-error'), false);
        if (val !== null) {
            checkMinLessThanTotal();
            checkSellBalanceLimit();
        }
    });

    $('#ad-max').on('input change', function(){
        validateNumberField($(this), $('#'+this.id+'-error'), false);
        checkMinMaxRelation();
    });

    $(document).ready(function(){
        refreshButtonState();
        fetchBalanceForSell('init');
        updatePriceLabel(); 
        updateAllSuffixes(); 

        $('#ad-side-toggle .side-btn').on('click', function(){ 
            setTimeout(() => {
                fetchBalanceForSell('toggle'); 
                updatePriceLabel(); 
                clearStatus(); 
            }, 0);
        });
    });
})(jQuery);