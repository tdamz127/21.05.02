(function($){
    if (typeof $ === 'undefined') { console.error('[BYBIT ADS POST MAIN] jQuery missing'); return; }
    const ajaxUrl = window.BYBIT_ADS_FRONTEND?.ajaxUrl || '';
    if (!ajaxUrl) { console.error('[BYBIT ADS POST MAIN] ajaxUrl missing'); return; }

    const FIAT_FULL  = Array.isArray(window.BYBIT_ADS_FRONTEND?.fiatList) ? window.BYBIT_ADS_FRONTEND.fiatList : [];
    const TOKEN_FULL = Array.isArray(window.BYBIT_ADS_FRONTEND?.tokenList) ? window.BYBIT_ADS_FRONTEND.tokenList : [];
    const PAYMENT_DURS = Array.isArray(window.BYBIT_ADS_FRONTEND?.paymentDurations) ? window.BYBIT_ADS_FRONTEND.paymentDurations : [];
    const INITIAL_GROUPS = Array.isArray(window.BYBIT_ADS_FRONTEND?.initialGroups) ? window.BYBIT_ADS_FRONTEND.initialGroups : [];
    const INITIAL_ACCOUNTS = window.BYBIT_ADS_FRONTEND?.initialAccounts || {};

    const TOKEN_DEFAULT = 'USDT';
    const TOKEN_FIXED = 'USDT';
    const PRICE_TYPE_FIXED = '0';
    const ITEM_TYPE_FIXED = 'ORIGIN';

    const paymentsCache = {};
    let groupsPrefilled = false;

    function normalizeErr(data,fallback){ if(!data) return fallback; if(typeof data==='string') return data; try{return JSON.stringify(data);}catch(e){return fallback;} }
    
    function setSelectOptions($sel, options, placeholder){
        $sel.empty();
        if(placeholder) $sel.append('<option value="">'+placeholder+'</option>');
        options.forEach(function(o){
            if(typeof o === 'object' && o.value!==undefined) $sel.append('<option value="'+o.value+'">'+(o.label??o.value)+'</option>');
            else $sel.append('<option value="'+o+'">'+o+'</option>');
        });
    }
    
    function showError(msg){ $('#post-ad-status').text(msg||''); }
    function showBalance(text){ $('#ad-balance').text(text||''); } 
    function showQtyError(text){ $('#ad-qty-error').text(text||''); }
    function setQtyEnabled(flag){ $('#ad-quantity').prop('disabled', !flag); }
    function showAvailable(text, isError){
        const el = $('#ad-available');
        if(!text){
            el.hide().text('').removeClass('error');
            return;
        }
        el.text(text).toggleClass('error', !!isError).show();
    }

    function sortGroupsClient(arr){
        return arr.slice().sort(function(a,b){
            const la=a.toLowerCase(), lb=b.toLowerCase();
            const isAUsdt = la==='usdt-vnd';
            const isBUsdt = lb==='usdt-vnd';
            if (isAUsdt && !isBUsdt) return 1;
            if (isBUsdt && !isAUsdt) return -1;
            const ra = /^bb(\d+)$/i.exec(a);
            const rb = /^bb(\d+)$/i.exec(b);
            if (ra && rb) return Number(ra[1]) - Number(rb[1]);
            if (ra) return -1;
            if (rb) return 1;
            return a.localeCompare(b, undefined, {numeric:true,sensitivity:'base'});
        });
    }

    function renderAccountsFromList(list){
        const $sel = $('#acc-select-post');
        // Lấy giá trị hiện tại người dùng đang chọn (nếu có)
        const currentVal = $sel.val();
        
        $sel.empty();
        if(!list.length){
            // SỬA: Đổi text ở đây
            $sel.append('<option value="">Không có tài khoản</option>');
            return;
        }
        $sel.append('<option value="">-- Chọn tài khoản --</option>');
        list.forEach(function(a){
            $sel.append('<option value="'+a.idx+'">'+a.name+'</option>');
        });

        // Nếu giá trị cũ vẫn nằm trong danh sách mới, chọn lại nó
        if(currentVal && list.some(a => String(a.idx) === String(currentVal))) {
            $sel.val(currentVal);
        }
    }

    function getSelectedAcc(){ var v=$('#acc-select-post').val(); return v!==undefined ? v : null; }
    function updateFormVisibility(){ $('#post-form-body').toggle(!!getSelectedAcc()); }

    function updateFiatDependentFields(){
        var fiat=($('#ad-fiat').val()||'').trim();
        $('#ad-min-suffix').text(fiat);
        $('#ad-max-suffix').text(fiat);
        $('#ad-price-suffix').text(fiat);
    }
    
    function updateCoinDependentFields(){
        var coin=($('#ad-token').val()||'').trim();
        $('#ad-qty-suffix').text(coin);
    }

    function loadGroups(forceRefresh=false, preserveSelection=true){
        const sel=$('#group-select-post');
        // Lấy giá trị hiện tại người dùng đang chọn
        const userSelectedGroup = sel.val();
        // Ưu tiên giá trị người dùng chọn, nếu không có thì lấy giá trị từ logic cũ (preserveSelection)
        const prev = (userSelectedGroup && userSelectedGroup !== "") ? userSelectedGroup : (preserveSelection ? sel.val() : '');
        
        const useInitial = !forceRefresh && INITIAL_GROUPS.length && !groupsPrefilled;

        if (useInitial) {
            const sortedInitial = sortGroupsClient(INITIAL_GROUPS);
            sel.empty().append('<option value="">-- Chọn nhóm --</option>');
            sortedInitial.forEach(function(g){ sel.append('<option value="'+g+'">'+g+'</option>'); });
            
            // Chỉ reset ô tài khoản nếu chưa chọn nhóm nào
            if (!prev) {
                $('#acc-select-post').empty().append('<option value="">Chưa chọn nhóm</option>');
            }
            
            groupsPrefilled = true;
            sel.prop('disabled', false); 
            if(prev && sortedInitial.includes(prev)){ 
                sel.val(prev);
                // Nếu người dùng đã chọn nhóm, trigger change để load tài khoản (nhưng cẩn thận loop)
                // Tuy nhiên, nếu ô tài khoản đã có dữ liệu rồi thì không cần trigger
                if ($('#acc-select-post option').length <= 1) {
                     sel.trigger('change');
                }
            }
            return;
        }

        sel.prop('disabled', true);
        // Chỉ hiện "Đang tải" nếu chưa có dữ liệu nào
        if (sel.find('option').length <= 1) {
             sel.html('<option value="">Đang tải nhóm...</option>');
        }

        $.post(ajaxUrl,{action:'bybit_ads_list_groups', refresh: forceRefresh ? 1 : 0},function(res){
            sel.empty();
            sel.prop('disabled', false);

            if(!res.success){
                sel.append('<option value="">-- Lỗi tải nhóm --</option>');
                if(!prev) $('#acc-select-post').empty().append('<option value="">Lỗi tải nhóm</option>');
                showError(normalizeErr(res.data,'Lỗi tải nhóm'));
                return;
            }
            const sorted = sortGroupsClient(res.data || []);
            sel.append('<option value="">-- Chọn nhóm --</option>');
            sorted.forEach(function(g){ sel.append('<option value="'+g+'">'+g+'</option>'); });
            
            if(!prev) {
                $('#acc-select-post').empty().append('<option value="">Chưa chọn nhóm</option>');
            }

            if(prev && sorted.includes(prev)){
                sel.val(prev);
                // Trigger change để load accounts cho group này nếu accounts chưa load
                // Kiểm tra xem ô account đã có dữ liệu chưa
                const accVal = $('#acc-select-post').val();
                if (!accVal || $('#acc-select-post option').length <= 1) {
                    sel.trigger('change', [{forceRefreshAccounts: forceRefresh}]);
                }
            }
        }).fail(function(xhr){
            sel.prop('disabled', false);
            showError('Lỗi tải nhóm: HTTP '+xhr.status);
            // Giữ nguyên option cũ nếu lỗi, hoặc hiện lỗi
            if (sel.find('option').length <= 1) {
                sel.html('<option value="">-- Lỗi tải nhóm --</option>');
                $('#acc-select-post').empty().append('<option value="">Lỗi tải nhóm</option>');
            }
        });
    }

    $('#group-select-post').on('change',function(e, opts){
        opts = opts || {}; const forceRefreshAccounts = !!opts.forceRefreshAccounts;
        e.preventDefault(); e.stopPropagation();
        const g=$('#group-select-post').val();
        showError(''); 
        
        // Lưu lại account đang chọn (nếu có) trước khi reset
        const currentAcc = $('#acc-select-post').val();

        // Chỉ hiện "Đang tải" nếu không phải là load ngầm
        // Nhưng logic ở đây là khi đổi group thì phải load lại account của group đó
        $('#acc-select-post').prop('disabled', false);
        
        updateFormVisibility();
        $('#ad-payment-list').empty(); $('#ad-payment-status').text(''); showAvailable(''); showBalance('');
        
        if(!g){ 
            $('#acc-select-post').empty().append('<option value="">Chưa chọn nhóm</option>');
            return; 
        }

        const hasInitial = !forceRefreshAccounts && Array.isArray(INITIAL_ACCOUNTS[g]);
        if (hasInitial) {
            renderAccountsFromList(INITIAL_ACCOUNTS[g]);
            $('#acc-select-post').prop('disabled', false);
            // Restore selection if exists
            if(currentAcc && INITIAL_ACCOUNTS[g].some(a => String(a.idx) === String(currentAcc))) {
                $('#acc-select-post').val(currentAcc);
                updateFormVisibility(); // Show form lại vì có acc
            }
            return;
        }

        $('#acc-select-post').prop('disabled', true);
        $('#acc-select-post').html('<option value="">Đang tải tài khoản...</option>');
        
        $.post(ajaxUrl,{action:'bybit_ads_list_accounts',group:g, refresh: forceRefreshAccounts ? 1 : 0},function(res){
            $('#acc-select-post').prop('disabled', false);

            if(!res.success){
                showError(normalizeErr(res.data,'Lỗi tải tài khoản'));
                $('#acc-select-post').empty().append('<option value="">Lỗi tải tài khoản</option>');
                return;
            }
            renderAccountsFromList(res.data.accounts||[]);
            
            // Restore selection if match found in new list
            // Lấy lại giá trị currentAcc vì closure
            if(currentAcc) {
                 // Check if currentAcc is in the new list
                 const exists = (res.data.accounts||[]).some(a => String(a.idx) === String(currentAcc));
                 if(exists) {
                     $('#acc-select-post').val(currentAcc);
                     updateFormVisibility();
                 }
            }
        }).fail(function(xhr){
            $('#acc-select-post').prop('disabled', false);
            showError('Lỗi tải tài khoản: HTTP '+xhr.status);
            $('#acc-select-post').empty().append('<option value="">Lỗi tải tài khoản</option>');
        });
    });

    $('#btn-refresh-lists-post').on('click', function(e){
        e.preventDefault(); e.stopPropagation();
        // Reset sạch sẽ khi bấm nút refresh thủ công
        $('#acc-select-post').html('<option value="">Đang làm mới...</option>').prop('disabled', true);
        loadGroups(true, true);
    });

    $('#acc-select-post').on('change',function(){
        updateFormVisibility();
        $('#ad-payment-list').empty(); $('#ad-payment-status').text('');
        fetchBalanceIfNeeded(true);
    });

    function fetchBalanceIfNeeded(force=false){
        const accId = getSelectedAcc();
        const group = $('#group-select-post').val();
        const coin = ($('#ad-token').val()||'').trim() || TOKEN_FIXED;
        if(!accId || !group || !coin){ showAvailable(''); showBalance(''); return; }
        $.post(ajaxUrl,{action:'bybit_ads_balance', group:group, acc_idx:accId, coin:coin},function(res){
            showBalance(''); 
            if(res.success && res.data){
                const d=res.data;
                setQtyEnabled(true);
                const side = ($('#ad-side').val()||'0').trim();
                if(side === '1'){ 
                    const avail = d.transferBalance || d.walletBalance || '';
                    if(avail){
                        showAvailable('Số dư Funding khả dụng: '+avail, false);
                    } else {
                        showAvailable('Không lấy được số dư khả dụng', true);
                    }
                } else {
                    showAvailable('');
                }
            } else {
                setQtyEnabled(true);
                const side = ($('#ad-side').val()||'0').trim();
                if(side === '1'){ showAvailable('Không lấy được số dư khả dụng', true); }
                else { showAvailable(''); }
            }
        }).fail(function(xhr){
            showBalance('');
            setQtyEnabled(true);
            const side = ($('#ad-side').val()||'0').trim();
            if(side === '1'){ showAvailable('Không lấy được số dư khả dụng: HTTP '+xhr.status, true); }
            else { showAvailable(''); }
        });
    }

    function handleSideToggle(value){
        $('#ad-side').val(value);
        if(value === '1'){ 
            fetchBalanceIfNeeded(true);
        } else { 
            showAvailable('');
        }
    }

    $('#ad-token').on('change', function(){ updateCoinDependentFields(); fetchBalanceIfNeeded(true); });
    $('#ad-fiat').on('change', function(){ updateFiatDependentFields(); });

    function initRequirementInputs(){
        const reqPairs = [
            {flag: '#tp-hasRegisterTime', input: '#tp-registerTimeThreshold'},
            {flag: '#tp-hasOrderFinishNumberDay30', input: '#tp-orderFinishNumberDay30'},
            {flag: '#tp-hasCompleteRateDay30', input: '#tp-completeRateDay30'},
            {flag: '#tp-hasNationalLimit', input: '#tp-nationalLimit'},
        ];
        function syncRequirementInputs(){
            reqPairs.forEach(function(pair){
                const enabled = $(pair.flag).is(':checked');
                const $inp = $(pair.input);
                $inp.prop('disabled', !enabled);
                $inp.toggleClass('field-disabled', !enabled);
            });
        }
        $('#tp-isKyc').prop('checked', true).prop('disabled', true);
        $('#tp-isEmail').prop('checked', true);
        $('#tp-isMobile').prop('checked', true);
        syncRequirementInputs();
        reqPairs.forEach(function(pair){ $(pair.flag).on('change', syncRequirementInputs); });
    }

    function initSideToggle(){
        $('#ad-side-toggle .side-btn').on('click', function(e){
            e.preventDefault(); e.stopPropagation();
            $('#ad-side-toggle .side-btn').removeClass('active');
            $(this).addClass('active');
            handleSideToggle(String($(this).data('value')));
        });
    }

    $(document).ready(function(){
        setSelectOptions($('#ad-fiat'), FIAT_FULL, '-- Fiat --');
        setSelectOptions($('#ad-token'), TOKEN_FULL, '-- Token --');
        
        // SỬA: Bỏ placeholder tham số th 3, để mặc định chọn cái đầu tiên
        setSelectOptions($('#ad-pay-period'),
            PAYMENT_DURS.map(function(v){ var val=(v||'').trim(); return {value:val,label:val?val+' minutes':'-- Payment duration --'}; })
            // không truyền '-- Payment duration --' vào đây nữa
        );

        if ($('#ad-token option[value="'+TOKEN_DEFAULT+'"]').length) {
            $('#ad-token').val(TOKEN_DEFAULT);
        } else {
            const firstToken = $('#ad-token option[value!=""]').first().val();
            if (firstToken) $('#ad-token').val(firstToken);
        }
        updateCoinDependentFields();
        updateFiatDependentFields();
        fetchBalanceIfNeeded(true);

        initRequirementInputs();
        initSideToggle();
        
        // Load groups nhưng tôn trọng selection hiện tại (nếu có do browser cache hoặc user nhanh tay)
        loadGroups();
        
        $('#acc-loading-text-post').hide();
    });

    window.BYBIT_POST_CORE = {
        ajaxUrl,
        paymentsCache,
        getSelectedAcc,
        setSelectOptions,
        normalizeErr,
        showError,
        showBalance,
        showQtyError,
        setQtyEnabled,
        updateFiatDependentFields,
        updateCoinDependentFields,
        fetchBalanceIfNeeded,
        TOKEN_FIXED, PRICE_TYPE_FIXED, ITEM_TYPE_FIXED
    };
})(jQuery);