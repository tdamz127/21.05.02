(function($){
    const CORE = window.BYBIT_POST_CORE;
    if(!CORE){ console.error('[BYBIT POST PAY] core missing'); return; }
    const { ajaxUrl, paymentsCache, getSelectedAcc, normalizeErr } = CORE;

    // Biến lưu trữ request AJAX hiện tại
    let currentPaymentRequest = null;

    // Helper: hiển thị thông báo bên trong khung list
    function showListMessage(msg, isError) {
        const $list = $('#ad-payment-list');
        $list.empty();
        const color = isError ? '#dc2626' : '#6b7280';
        $list.append(`<div style="padding:20px; text-align:center; color:${color}; font-size:14px;">${msg}</div>`);
    }

    // Helper: hiển thị status bên dưới
    function setStatus(msg){ 
        if(msg === 'Đã tải xong' || msg.includes('Đã tải')) {
            $('#ad-payment-status').text('');
            return;
        }
        $('#ad-payment-status').text(msg||''); 
    }

    function renderPayments(list){
        const $cont = $('#ad-payment-list');
        $cont.empty();
        
        if(!list || !list.length){
            showListMessage('Tài khoản này chưa cài đặt phương thức thanh toán nào.', false);
            return;
        }

        // Render từng dòng
        list.forEach(function(pm){
            const pid = pm.id || pm.paymentMethodId || pm.paymentId || '';
            
            let labelText = (pm.paymentName || ('Type ' + pm.paymentType));
            if(pm.realName) labelText += ' - ' + pm.realName;
            if(pm.bankName) labelText += ' - ' + pm.bankName;
            if(pm.accountNo) labelText += ' (' + pm.accountNo + ')';
            
            const row = `
            <div class="p2p-acc-item">
                <label>
                    <input type="checkbox" value="${pid}">
                    <span>${labelText}</span>
                </label>
            </div>
            `;
            $cont.append(row);
        });

        // Xử lý giới hạn 5
        $cont.find('input[type="checkbox"]').on('change', function(){
            const checked = $cont.find('input:checked').length;
            if(checked > 5){
                $(this).prop('checked', false);
                alert('Chỉ được chọn tối đa 5 phương thức thanh toán.');
            }
        });
    }

    function loadPaymentsForAcc(accIdx, group){
        // Hủy request cũ nếu đang chạy
        if (currentPaymentRequest) {
            currentPaymentRequest.abort();
            currentPaymentRequest = null;
        }

        if(!accIdx || !group){
            $('#ad-payment-list').empty();
            setStatus('');
            return;
        }

        const cacheKey = group + '_' + accIdx;

        // Nếu có cache
        if(paymentsCache[cacheKey]){
            renderPayments(paymentsCache[cacheKey]);
            setStatus('');
            return;
        }

        // Bắt đầu tải: Hiện thông báo TRONG khung
        showListMessage('Đang tải phương thức thanh toán...', false);
        setStatus(''); 

        // Lưu request vào biến
        currentPaymentRequest = $.post(ajaxUrl, {
            action: 'bybit_ads_list_payments', 
            group: group,
            acc_idx: accIdx
        }, function(res){
            // Request thành công -> Reset biến
            currentPaymentRequest = null;

            if(!res.success){
                showListMessage(normalizeErr(res.data, 'Lỗi tải phương thức thanh toán'), true);
                return;
            }
            
            const list = res.data.items || res.data || [];
            paymentsCache[cacheKey] = list;
            
            renderPayments(list);
            
        }).fail(function(xhr){
            // Nếu bị abort (hủy) thì không báo lỗi, cứ để yên đó (vì request mới sẽ update UI sau)
            if (xhr.statusText === 'abort') return;

            currentPaymentRequest = null;
            showListMessage('Lỗi kết nối: HTTP ' + xhr.status, true);
        });
    }

    // Lắng nghe sự thay đổi tài khoản
    $('#acc-select-post').on('change', function(){
        const accId = getSelectedAcc();
        const group = $('#group-select-post').val();
        if(accId && group) {
            loadPaymentsForAcc(accId, group);
        } else {
            $('#ad-payment-list').empty();
        }
    });

    // Khi đổi Group thì clear list và cũng HỦY request cũ nếu có
    $('#group-select-post').on('change', function(){
        if (currentPaymentRequest) {
            currentPaymentRequest.abort();
            currentPaymentRequest = null;
        }
        $('#ad-payment-list').empty();
        setStatus('');
    });

    // Init
    $(document).ready(function(){
        setTimeout(function(){
            const accId = getSelectedAcc();
            const group = $('#group-select-post').val();
            if(accId && group) loadPaymentsForAcc(accId, group);
        }, 800); 
    });

})(jQuery);