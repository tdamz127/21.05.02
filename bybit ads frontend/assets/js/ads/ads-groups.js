(function($, CORE){
    if(!CORE || !CORE.ajaxUrl){ return; }
    const {
        ajaxUrl, INITIAL_GROUPS, INITIAL_ACCOUNTS, adsCache,
        setSelectOptions, normalizeErr, applyFiltersAndRender,
        buildFiatOptionsFromAds, buildAccOptionsFromAds, runPool,
        startSelectionGuard, stopSelectionGuard, restoreAccSelection,
        showError, showResult, setPaymentMap, paymentsMap,
        marketCheckResults // Imported from CORE
    } = CORE;

    const SELECTOR = '#group-select';
    
    let isLoadingAdsProcess = false;
    let currentGroup = '';

    // NEW: Session ID để xử lý request nhanh
    let adsSessionId = 0;
    // NEW: Timer debounce checkbox
    let autoLoadTimer = null;
    // NEW: Timer auto update interval
    let autoUpdateInterval = null;
    // NEW: Mảng chứa các request đang chạy để abort
    let activeXHRs = [];

    // NEW: Lấy cấu hình giây từ localize script, default nếu thiếu
    const AUTO_UPDATE_SECONDS = (window.BYBIT_ADS_FRONTEND && window.BYBIT_ADS_FRONTEND.autoUpdateSeconds) || [30, 60, 120, 300];

    const accountsCache = Object.assign({}, INITIAL_ACCOUNTS || {});
    let groupsCache = (Array.isArray(INITIAL_GROUPS) && INITIAL_GROUPS.length) ? INITIAL_GROUPS : null;

    function renderAccountListPlaceholder(text){
        $('#acc-list').show().html('<div class="muted" style="padding:10px; text-align:center; font-style:italic;">'+text+'</div>');
    }
    
    function accCacheClear(){ /* reserved */ }
    function adsCacheClear(){ for(const k in adsCache) delete adsCache[k]; }
    
    // Helper: Hủy các request đang chạy
    function abortRunningRequests() {
        if (activeXHRs.length > 0) {
            activeXHRs.forEach(xhr => {
                if (xhr && xhr.readyState !== 4) {
                    xhr.abort();
                }
            });
            activeXHRs = [];
        }
    }

    // Helper: Format Date
    function formatCurrentTime() {
        const now = new Date();
        const pad = (n) => n < 10 ? '0' + n : n;
        const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
        const date = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
        return `${time} ${date}`;
    }

    // Helper: Set status text with style
    function setStatus(text, type) {
        const $el = $('#run-status-ads');
        $el.text(text || '');
        
        if (type === 'loading') {
            $el.css({ color: '#2563eb', fontWeight: '700' }); // Blue bold
        } else if (type === 'success') {
            $el.css({ color: '#16a34a', fontWeight: '700' }); // Green bold
        } else if (type === 'error') {
            $el.css({ color: '#dc2626', fontWeight: '700' }); // Red bold
        } else {
            $el.css({ color: '', fontWeight: '' }); // Default
        }
    }

    // --- Helper Loading Blur Effect ---
    function toggleAdsLoadingEffect(show) {
        const $area = $('#result-area-ads');
        
        if(show) {
             if($area.height() < 100) $area.css('min-height', '200px');
             
             if($('#p2p-loading-overlay').length === 0) {
                 const overlayHtml = `
                    <div id="p2p-loading-overlay" style="
                        position: absolute;
                        top: 0; left: 0; width: 100%; height: 100%;
                        background: rgba(255, 255, 255, 0.6);
                        backdrop-filter: blur(2px);
                        -webkit-backdrop-filter: blur(2px);
                        z-index: 50;
                        display: flex;
                        align-items: flex-start; 
                        justify-content: center;
                        padding-top: 80px; 
                        border-radius: 6px;
                    ">
                        <div class="p2p-spinner" style="
                            width: 80px; height: 80px;
                            border: 6px solid #e5e7eb;
                            border-top: 6px solid #3b82f6;
                            border-radius: 50%;
                            animation: p2p-spin 0.8s linear infinite;
                            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
                        "></div>
                        <style>
                            @keyframes p2p-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
                        </style>
                    </div>
                 `;
                 
                 $area.css('position', 'relative');
                 $area.append(overlayHtml);
             }
        } else {
             $('#p2p-loading-overlay').remove();
             $area.css({'min-height': '', 'position': ''});
        }
    }

    // Helper: Add log to UI
    function logMarketCheck(msg, type = 'info') {
        const $box = $('#market-check-results');
        if (!$box.length) return;
        
        let color = '#374151'; // default gray
        if (type === 'success') color = '#16a34a';
        if (type === 'warning') color = '#ca8a04';
        if (type === 'error') color = '#dc2626';
        if (type === 'info') color = '#2563eb';

        const line = `<div style="font-size:13px; margin-bottom:4px; color:${color}; font-family:monospace;">${msg}</div>`;
        $box.append(line);
    }

    // --- Custom Confirm/Notify UI ---
    function showCustomConfirm($targetBtn, message, onYes) {
        $('.custom-confirm-popup').remove();
        const popupHtml = `
            <div class="custom-confirm-popup" style="
                position: absolute;
                z-index: 9999;
                background: #fff;
                border: 1px solid #d1d5db;
                box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
                border-radius: 6px;
                padding: 12px;
                min-width: 250px;
                margin-top: 5px;
                font-size: 13px;
                color: #374151;
            ">
                <div style="margin-bottom: 10px; font-weight: 500;">${message}</div>
                <div style="text-align: right; display: flex; gap: 8px; justify-content: flex-end;">
                    <button class="btn-confirm-no p2p-btn tiny ghost" style="border: 1px solid #d1d5db;">Hủy</button>
                    <button class="btn-confirm-yes p2p-btn tiny red" style="background-color: #dc2626; color: white;">Đồng ý tắt</button>
                </div>
                <div style="position: absolute; top: -6px; left: 20px; width: 10px; height: 10px; background: #fff; transform: rotate(45deg); border-left: 1px solid #d1d5db; border-top: 1px solid #d1d5db;"></div>
            </div>
        `;
        const $popup = $(popupHtml);
        $targetBtn.parent().css('position', 'relative'); 
        $popup.insertAfter($targetBtn);
        const btnPos = $targetBtn.position();
        $popup.css({ top: btnPos.top + $targetBtn.outerHeight() + 5, left: btnPos.left });
        $popup.find('.btn-confirm-no').on('click', function() { $popup.remove(); });
        $popup.find('.btn-confirm-yes').on('click', function() { $popup.remove(); onYes(); });
        $(document).on('mousedown.custompopup', function(e) {
            if (!$(e.target).closest('.custom-confirm-popup').length && !$(e.target).is($targetBtn)) {
                $popup.remove(); $(document).off('mousedown.custompopup');
            }
        });
    }

    function showCustomNotify($targetBtn, message, type='info') {
        $('.custom-notify-popup').remove();
        const color = type === 'error' ? '#dc2626' : (type === 'success' ? '#16a34a' : '#2563eb');
        const popupHtml = `
            <div class="custom-notify-popup" style="
                position: absolute;
                z-index: 9999;
                background: #fff;
                border: 1px solid ${color};
                border-left: 4px solid ${color};
                box-shadow: 0 4px 6px rgba(0,0,0,0.1);
                border-radius: 4px;
                padding: 8px 12px;
                font-size: 13px;
                color: #374151;
                margin-top: 5px;
                white-space: nowrap;
            ">
                ${message}
            </div>
        `;
        const $popup = $(popupHtml);
        $targetBtn.parent().css('position', 'relative');
        $popup.insertAfter($targetBtn);
        const btnPos = $targetBtn.position();
        $popup.css({ top: btnPos.top + $targetBtn.outerHeight() + 5, left: btnPos.left });
        setTimeout(() => $popup.fadeOut(300, () => $popup.remove()), 3000);
    }
    // -------------------------------------

    // --- Account Info Modal ---
    function openUserInfoModal() {
        if($('#user-info-modal').length === 0) {
            $('body').append(`
                <div id="user-info-modal" style="
                    display:none; position:fixed; z-index:10000; left:0; top:0; width:100%; height:100%; 
                    overflow:auto; background-color:rgba(0,0,0,0.5); font-family: sans-serif;
                ">
                    <div style="
                        background-color:#fff; margin:5% auto; padding:20px; border:1px solid #888; 
                        width:95%; max-width:1400px; border-radius:8px; box-shadow: 0 4px 8px rgba(0,0,0,0.2);
                    ">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
                            <h3 style="margin:0; font-size:18px; color:#1f2937;">Thông tin chi tiết tài khoản</h3>
                            <span id="close-user-info" style="color:#aaa; font-size:28px; font-weight:bold; cursor:pointer;">&times;</span>
                        </div>
                        <div id="user-info-status" style="margin-bottom:10px; font-size:14px; color:#2563eb;"></div>
                        <div style="overflow-x:auto;">
                            <table class="p2p-table" style="width:100%; border-collapse:collapse; font-size:12px;">
                                <thead style="background:#f3f4f6;">
                                    <tr>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Tài khoản</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Nick Name</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Real Name</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Email</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Tỷ lệ 30d</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Đơn 30d</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Tổng Buy/Sell</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Release TB</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Transfer TB</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Ngày tạo</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Rating % (Good/Bad)</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Cancel Limit</th>
                                        <th style="padding:8px; border:1px solid #e5e7eb;">Blocked</th>
                                    </tr>
                                </thead>
                                <tbody id="user-info-tbody"></tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `);
            $('#close-user-info').on('click', function(){ $('#user-info-modal').fadeOut(200); });
            // Close on outside click
            $('#user-info-modal').on('click', function(e){
                if(e.target === this) $(this).fadeOut(200);
            });
        }
        $('#user-info-tbody').empty();
        $('#user-info-status').text('Đang chuẩn bị...');
        $('#user-info-modal').fadeIn(200);
    }

    function fetchAndShowUserInfo() {
        const group = $(SELECTOR).val();
        const accs = getCheckedIds();
        
        if(!group || !accs.length) {
            alert('Vui lòng chọn nhóm và ít nhất 1 tài khoản.');
            return;
        }

        openUserInfoModal();
        
        const $status = $('#user-info-status');
        const $tbody = $('#user-info-tbody');
        let done = 0;
        
        const tasks = accs.map(accId => () => new Promise(resolve => {
            const accName = $('#acc-'+accId).next('label').text() || accId;
            $status.text(`Đang tải dữ liệu ${done}/${accs.length}...`);
            
            $.post(ajaxUrl, { 
                action: 'bybit_ads_get_user_info', 
                group: group, 
                acc_idx: accId 
            }, function(res) {
                let rowHtml = '';
                if(res.success && res.data && res.data.result) {
                    const d = res.data.result;
                    const safe = (v) => (v === null || v === undefined) ? '' : v;
                    const blockedText = d.blocked ? `<span style="color:red;">${d.blocked}</span>` : 'None';
                    const ratingColor = (Number(d.goodAppraiseRate) >= 90) ? '#16a34a' : ((Number(d.goodAppraiseRate) >= 80) ? '#ca8a04' : '#dc2626');
                    
                    const ratingCombined = `<span style="color:${ratingColor}; font-weight:bold;">${safe(d.goodAppraiseRate)}%</span> <span style="color:#6b7280; font-size:11px;">(${safe(d.goodAppraiseCount)}/${safe(d.badAppraiseCount)})</span>`;

                    rowHtml = `
                        <tr>
                            <td style="border:1px solid #e5e7eb; padding:6px;"><b>${accName}</b></td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${safe(d.nickName)}</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${safe(d.realName)}</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${safe(d.email)}</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${safe(d.recentRate)}%</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${safe(d.recentFinishCount)}</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">Buy: ${safe(d.totalFinishBuyCount)} / Sell: ${safe(d.totalFinishSellCount)}</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${safe(d.averageReleaseTime)}m</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${safe(d.averageTransferTime)}m</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${safe(d.accountCreateDays)} ngày</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${ratingCombined}</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${safe(d.userCancelCountLimit)}</td>
                            <td style="border:1px solid #e5e7eb; padding:6px;">${blockedText}</td>
                        </tr>
                    `;
                } else {
                    const err = normalizeErr(res.data, 'Lỗi');
                    rowHtml = `<tr><td colspan="13" style="border:1px solid #e5e7eb; padding:6px; color:red;">${accName}: ${err}</td></tr>`;
                }
                $tbody.append(rowHtml);
                done++;
                resolve();
            }).fail(function(){
                const rowHtml = `<tr><td colspan="13" style="border:1px solid #e5e7eb; padding:6px; color:red;">${accName}: Lỗi mạng</td></tr>`;
                $tbody.append(rowHtml);
                done++;
                resolve();
            });
        }));

        runPool(tasks, 5).then(() => {
            $status.text('Đã tải xong.');
        });
    }
    // --------------------------------

    function setGroupLoading(isLoading) {
        const $sel = $(SELECTOR);
        $sel.prop('disabled', isLoading);
        if (isLoading) {
            $sel.css('cursor', 'wait');
            if ($sel.find('option').length > 0) {
                const $opt = $sel.find('option:first');
                if (!$opt.data('orig-text')) $opt.data('orig-text', $opt.text());
                $opt.text('Đang tải nhóm...');
            }
        } else {
            $sel.css('cursor', 'default');
            const $opt = $sel.find('option:first');
            if ($opt.data('orig-text')) $opt.text($opt.data('orig-text'));
        }
    }

    function setAccountsLoading(isLoading) {
        const $sel = $(SELECTOR);
        const $list = $('#acc-list');
        
        if (isLoading) {
            $list.css({ 'opacity': '0.7', 'cursor': 'wait' });
            // MODIFIED: Không set pointer-events:none để user vẫn có thể đổi ý
            $list.html('<div class="muted" style="padding:15px; text-align:center;"><span class="dashicons dashicons-update" style="animation: spin 2s linear infinite;"></span> Đang tải tài khoản...</div>');
        } else {
            $list.css({ 'opacity': '1', 'cursor': 'default' });
        }
    }

    function sortGroupsClient(arr){
        if (!Array.isArray(arr)) return [];
        return arr.slice().sort(function(a,b){
            const la=String(a).toLowerCase().trim(), lb=String(b).toLowerCase().trim();
            const isAUsdt = la==='usdt-vnd'; const isBUsdt = lb==='usdt-vnd';
            if (isAUsdt && !isBUsdt) return 1; if (isBUsdt && !isAUsdt) return -1;
            const ra = /^bb(\d+)$/i.exec(la); const rb = /^bb(\d+)$/i.exec(lb);
            if (ra && rb) return Number(ra[1]) - Number(rb[1]);
            if (ra) return -1; if (rb) return 1;
            return la.localeCompare(lb, undefined, {numeric:true, sensitivity:'base'});
        });
    }

    function renderGroupsToDom($sel, groups, selectedValue) {
        if (!groups || !groups.length) return;
        let html = '<option value="">-- Chọn nhóm --</option>';
        for (let i = 0; i < groups.length; i++) {
            html += '<option value="' + groups[i] + '">' + groups[i] + '</option>';
        }
        $sel.html(html);
        
        if (selectedValue && groups.includes(selectedValue)) { 
            $sel.val(selectedValue); 
        } else if (currentGroup && groups.includes(currentGroup)) {
            $sel.val(currentGroup);
        }
    }

    function renderAccountsFromList(list){
        const box=$('#acc-list');
        if(!list || !list.length){
            renderAccountListPlaceholder('Không có tài khoản');
            return;
        }
        let html = '';
        for (let i = 0; i < list.length; i++) {
            const a = list[i];
            html += '<div class="p2p-acc-item"><input type="checkbox" value="'+a.idx+'" id="acc-'+a.idx+'"><label for="acc-'+a.idx+'">'+a.name+'</label></div>';
        }
        box.html(html);
        box.show();
    }

    function loadGroups(forceRefresh=false, preserveSelection=true){
        const sel=$(SELECTOR);
        if(!sel.length) return;
        
        let prev = currentGroup ? currentGroup : (preserveSelection ? sel.val() : '');

        setGroupLoading(true);

        const finalize = (groups) => {
            setGroupLoading(false);
            const sorted = sortGroupsClient(groups);
            
            let targetGroup = prev;
            
            // MODIFIED: Chỉ giữ lại targetGroup nếu nó vẫn tồn tại trong list mới.
            if (targetGroup && !groups.includes(targetGroup)) {
                targetGroup = '';
            }

            renderGroupsToDom(sel, sorted, targetGroup);
            
            if (targetGroup) {
                sel.val(targetGroup);
                handleGroupChange(targetGroup, forceRefresh);
            } else {
                sel.val('');
                renderAccountListPlaceholder('Chưa chọn nhóm');
            }
        };

        if (!forceRefresh && groupsCache && groupsCache.length > 0) {
            finalize(groupsCache);
            return;
        }

        sel.html('<option value="">Đang tải nhóm...</option>');
        $.post(ajaxUrl,{action:'bybit_ads_list_groups', refresh: forceRefresh ? 1 : 0},function(res){
            if(!res.success){
                setGroupLoading(false);
                sel.html('<option value="">-- Lỗi tải nhóm --</option>');
                showError(normalizeErr(res.data,'Lỗi tải nhóm'));
                return;
            }
            groupsCache = res.data || [];
            finalize(groupsCache);
        }).fail(function(xhr){
            setGroupLoading(false);
            showError('Lỗi tải nhóm: HTTP '+xhr.status);
            sel.html('<option value="">-- Lỗi tải nhóm --</option>');
        });
    }

    function handleGroupChange(groupName, forceRefreshAccounts) {
        showError('');showResult('');adsCacheClear();accCacheClear(); stopSelectionGuard();
        // Clear active timer
        if(autoLoadTimer) clearTimeout(autoLoadTimer);
        abortRunningRequests(); // Dừng request cũ nếu có

        // Reset Auto Update Interval khi đổi nhóm
        resetAutoUpdateInterval();

        if (!Array.isArray(accountsCache[groupName])) { $('#acc-list').empty(); }
        
        setAccountsLoading(true);

        if(!groupName){
            renderAccountListPlaceholder('Chưa chọn nhóm');
            setAccountsLoading(false);
            return;
        }
        
        currentGroup = groupName;

        // Xử lý cache hit
        if (!forceRefreshAccounts && Array.isArray(accountsCache[groupName])) {
            renderAccountsFromList(accountsCache[groupName]);
            setAccountsLoading(false);
            
            // Logic mặc định chọn tất cả (trừ usdt-vnd)
            if (groupName !== 'usdt-vnd' && accountsCache[groupName].length > 0) {
                if($('#acc-list input:checked').length === 0) {
                    $('#acc-list input[type="checkbox"]').prop('checked', true);
                }
                loadAds();
            }
            return;
        }
        
        // Gọi API tải danh sách tài khoản
        $.post(ajaxUrl,{action:'bybit_ads_list_accounts',group:groupName, refresh: forceRefreshAccounts ? 1 : 0},function(res){
            setAccountsLoading(false);
            if(!res.success){
                renderAccountListPlaceholder('Lỗi tải tài khoản: ' + normalizeErr(res.data,''));
                return;
            }
            const accList = res.data.accounts || [];
            accountsCache[groupName] = accList;
            renderAccountsFromList(accList);

            // Logic mặc định chọn tất cả (trừ usdt-vnd)
            if (groupName !== 'usdt-vnd' && accList.length > 0) {
                if($('#acc-list input:checked').length === 0) {
                    $('#acc-list input[type="checkbox"]').prop('checked', true);
                }
                loadAds();
            }

        }).fail(function(xhr){
            setAccountsLoading(false);
            renderAccountListPlaceholder('Lỗi kết nối: HTTP ' + xhr.status);
        });
    }

    // NEW: Check visibility of online ads using Market API
    function checkOnlineAdsVisibility() {
        const $resArea = $('#market-check-results');
        $resArea.show().html('<div style="font-weight:600; margin-bottom:5px;">Kiểm tra hiển thị Market (Top 300):</div>');
        
        for (const k in marketCheckResults) delete marketCheckResults[k];

        const onlineAds = [];
        const accountResults = {}; 

        for (const accIdx in adsCache) {
            const items = adsCache[accIdx].items || [];
            items.forEach(it => {
                const st = String(it.status).toLowerCase();
                let isOnline = st === '10' || st === 'online';
                
                if (isOnline) {
                    const qty = Number(it.lastQuantity) || 0;
                    const price = Number(it.price) || 0;
                    const minAmt = Number(it.minAmount) || 0;
                    
                    if (qty > 0 && price > 0 && minAmt > 0) {
                        const remainingFiatValue = qty * price;
                        if (remainingFiatValue < minAmt) isOnline = false;
                    }
                }

                if (isOnline) {
                    const accName = it.acc_name || '';
                    const groupName = it.group || '';
                    const accKey = `${accName} (${groupName})`;
                    if (accountResults[accKey] === undefined) accountResults[accKey] = false;

                    onlineAds.push({
                        id: it.id,
                        tokenId: it.tokenId,
                        currencyId: it.currencyId,
                        side: it.side,
                        accIdx: accIdx,
                        accKey: accKey
                    });
                }
            });
        }

        if (!onlineAds.length) {
            logMarketCheck('Không có quảng cáo Online (khả dụng) nào để kiểm tra.', 'warning');
            return;
        }

        logMarketCheck(`Đang kiểm tra ${onlineAds.length} quảng cáo online...`, 'info');

        const g = currentGroup || $(SELECTOR).val();
        const accs = accountsCache[g];
        if (!g || !accs || !accs.length) {
            logMarketCheck('Lỗi: Không tìm thấy tài khoản để check market.', 'error');
            return;
        }

        const randomAcc = accs[Math.floor(Math.random() * accs.length)];
        const checkerIdx = randomAcc.idx;

        const tasks = onlineAds.map(ad => () => new Promise(resolve => {
            const apiSide = (ad.side === 'Buy') ? '0' : '1';

            $.post(ajaxUrl, {
                action: 'bybit_ads_market_online',
                group: g,
                acc_idx: checkerIdx,
                tokenId: ad.tokenId,
                currencyId: ad.currencyId,
                side: apiSide,
                page: 1,
                size: 300 // Giữ nguyên size 300 để không bị Bybit block
            }, function(res) {
                if (res.success) {
                    const items = res.data.items || [];
                    const found = items.find(i => String(i.id) === String(ad.id));
                    if (found) {
                        accountResults[ad.accKey] = true;
                    }
                }
                resolve();
            }).fail(() => resolve());
        }));

        runPool(tasks, 5).then(() => {
            Object.assign(marketCheckResults, accountResults);

            const $box = $('#market-check-results');
            $box.empty();
            $box.append('<div style="font-weight:600; margin-bottom:5px;">Kết quả kiểm tra Market (Top 300):</div>');

            const keys = Object.keys(accountResults).sort();
            if (keys.length === 0) {
                logMarketCheck('Không có dữ liệu.', 'warning');
            } else {
                keys.forEach(accKey => {
                    const isVisible = accountResults[accKey];
                    if (isVisible) {
                        logMarketCheck(`✅ ${accKey}  Trạng thái Hoạt động của quảng cáo:BẬT`, 'success');
                    } else {
                        logMarketCheck(`⚠️ ${accKey} Trạng thái Hoạt động của quảng cáo: TẮT`, 'warning');
                    }
                });
            }
            applyFiltersAndRender();
        });
    }

    // NEW: Hàm reset interval tự động cập nhật
    function resetAutoUpdateInterval() {
        if (autoUpdateInterval) clearInterval(autoUpdateInterval);
        
        // Sửa: Lấy giá trị từ hidden input
        const sec = parseInt($('#ads-auto-update-hidden').val());
        if (sec > 0) {
            autoUpdateInterval = setInterval(function() {
                // Chỉ chạy nếu đang không loading thủ công và đã chọn tài khoản
                if (!isLoadingAdsProcess && getCheckedIds().length > 0) {
                    // Gọi loadAds nhưng ko cần hiển thị loading quá gắt nếu muốn (ở đây ta vẫn gọi loadAds full)
                    loadAds();
                }
            }, sec * 1000);
        }
    }

    $(document).ready(function(){
        // --- INJECT CSS CHO DROPDOWN (Nếu chưa có) ---
        if($('#bybit-ads-dropdown-css').length === 0){
             $('head').append(`
                <style id="bybit-ads-dropdown-css">
                    .market-autorefresh-trigger {
                        display: flex; justify-content: space-between; align-items: center;
                        background: #fff; border: 1px solid #d1d5db; border-radius: 4px;
                        padding: 0 12px; cursor: pointer; font-size: 14px; color: #374151; /* MODIFIED: Font 14px, Padding 12px */
                        height: 36px; box-sizing: border-box; /* MODIFIED: Height 36px */
                    }
                    .market-autorefresh-trigger:hover { border-color: #9ca3af; }
                    .autorefresh-icon { margin-right: 5px; color: #6b7280; font-size: 14px; }
                    .autorefresh-text { flex-grow: 1; text-align: left; }
                    .autorefresh-caret { font-size: 10px; color: #9ca3af; margin-left: 8px; transform: rotate(180deg); }
                    .market-autorefresh-dropdown {
                        display: none; position: absolute; top: 100%; left: 0; width: 100%;
                        background: #fff; border: 1px solid #d1d5db; border-radius: 4px;
                        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); z-index: 50; margin-top: 4px;
                        max-height: 200px; overflow-y: auto;
                    }
                    .market-autorefresh-dropdown.show { display: block; }
                    .autorefresh-option {
                        padding: 8px 12px; cursor: pointer; font-size: 14px; color: #374151; /* MODIFIED: Font 14px, Padding 8px 12px */
                    }
                    .autorefresh-option:hover { background-color: #f3f4f6; }
                    .autorefresh-option.selected { background-color: #eff6ff; color: #2563eb; font-weight: 600; }
                </style>
             `);
        }

        // --- ADD STOP ALL BUTTON ---
        if ($('#btn-stop-all-ads').length === 0) {
            $('<button id="btn-stop-all-ads" class="p2p-btn" disabled style="margin-left:8px; background-color: #dc2626; color: #fff; border-color: #dc2626;">Tắt tất cả quảng cáo</button>')
                .insertAfter('#btn-run-ads');
        }

        // --- ADD INFO BUTTON ---
        if ($('#btn-show-acc-info').length === 0) {
            $('<button id="btn-show-acc-info" class="p2p-btn ghost" style="margin-left:8px;">Xem thông tin các tài khoản</button>')
                .insertAfter('#btn-stop-all-ads');
        }

        // --- NEW: ADD AUTO UPDATE CUSTOM DROPDOWN ---
        if ($('.market-autorefresh-wrapper').length === 0) {
            let optsHtml = '<div class="autorefresh-option selected" data-val="0">Không tự động</div>';
            
            // Xác định giá trị mặc định (ưu tiên 60s hoặc phần tử đầu tiên)
            let defaultVal = 0;
            let defaultText = 'Không tự động';
            
            if (AUTO_UPDATE_SECONDS.includes(60)) {
                defaultVal = 60;
                defaultText = '60 giây/lần';
            } else if (AUTO_UPDATE_SECONDS.length > 0) {
                 defaultVal = AUTO_UPDATE_SECONDS[0];
                 defaultText = `${defaultVal} giây/lần`;
            }

            // Build options html
            AUTO_UPDATE_SECONDS.forEach(s => {
                const isSel = s === defaultVal ? 'selected' : '';
                // Nếu default là 60s thì option 0 phải bỏ selected
                if(s === defaultVal) optsHtml = optsHtml.replace('selected', '');
                
                optsHtml += `<div class="autorefresh-option ${isSel}" data-val="${s}">${s} giây/lần</div>`;
            });

            // MODIFIED STYLE: Width 150px, Label top -18px
            const dropdownHtml = `
                <div class="market-autorefresh-wrapper" style="display: inline-flex; flex-direction: column; gap: 0; margin-left:15px; width: 150px; position: relative;">
                    <label class="market-filter-label" style="font-size: 10px; font-weight: 600; color: #6b7280; text-transform:uppercase; position: absolute; top: -18px; left: 0;">Cập nhật tự động:</label>
                    <div style="position: relative; width: 100%;">
                        <div class="market-autorefresh-trigger">
                            <span class="autorefresh-icon">↻</span>
                            <span class="autorefresh-text">${defaultText}</span>
                            <span class="autorefresh-caret">▼</span>
                        </div>
                        <div class="market-autorefresh-dropdown">
                            ${optsHtml}
                        </div>
                    </div>
                    <input type="hidden" id="ads-auto-update-hidden" value="${defaultVal}">
                </div>
            `;
            $(dropdownHtml).insertAfter('#btn-show-acc-info');
        }
        
        // --- Sự kiện cho Custom Dropdown ---
        // 1. Toggle dropdown
        $(document).on('click', '.market-autorefresh-trigger', function(e){
            e.stopPropagation();
            $(this).next('.market-autorefresh-dropdown').toggleClass('show');
        });

        // 2. Click option
        $(document).on('click', '.autorefresh-option', function(e){
            e.stopPropagation();
            const val = $(this).data('val');
            const txt = $(this).text();
            
            // Update UI
            $(this).closest('.market-autorefresh-dropdown').find('.autorefresh-option').removeClass('selected');
            $(this).addClass('selected');
            $(this).closest('.market-autorefresh-wrapper').find('.autorefresh-text').text(txt);
            $(this).closest('.market-autorefresh-dropdown').removeClass('show');
            
            // Update value & trigger change
            $('#ads-auto-update-hidden').val(val).trigger('change');
        });

        // 3. Click outside to close
        $(document).on('click', function(e){
            if(!$(e.target).closest('.market-autorefresh-wrapper').length){
                $('.market-autorefresh-dropdown').removeClass('show');
            }
        });
        
        // 4. Handle change logic
        $(document).on('change', '#ads-auto-update-hidden', function(){
            resetAutoUpdateInterval();
        });


        $(SELECTOR).on('change', function(e, opts){
            const force = (opts && opts.forceRefreshAccounts) || (e.isTrigger && arguments[1] && arguments[1].forceRefreshAccounts);
            handleGroupChange($(this).val(), !!force);
        });

        // MODIFIED: Xử lý checkbox với Debounce và Cancel request cũ
        $(document).on('change', '#acc-list input[type="checkbox"]', function(){
            const currentG = $(SELECTOR).val();
            
            // Nếu là usdt-vnd thì behavior cũ (xóa kết quả)
            if (currentG === 'usdt-vnd') {
                if (!isLoadingAdsProcess) {
                    showResult(''); 
                    showError('');
                    $('#ads-filter-container').hide();
                    $('#ads-table-note').hide();
                    $('#market-check-results').hide().empty(); 
                    $('#btn-stop-all-ads').prop('disabled', true);
                    for (const k in marketCheckResults) delete marketCheckResults[k];
                }
                return;
            }

            // Nếu nhóm khác: 
            if(autoLoadTimer) clearTimeout(autoLoadTimer);
            abortRunningRequests();
            
            autoLoadTimer = setTimeout(function(){
                loadAds();
            }, 600);
        });

        renderAccountListPlaceholder('Chưa chọn nhóm');
        setSelectOptions($('#ads-fiat'), [], 'Tất cả');
        setSelectOptions($('#ads-acc'), [], 'Tất cả');
        $('#ads-updated').val('');
        
        if ($('#ads-table-note').length === 0) {
            const noteHtml = `
                <div id="ads-table-note" style="display:none; text-align:right; font-size:12px; color:#6b7280; margin-bottom:8px; line-height:1.4;">
                    <div><span style="font-weight:600;">Coin khóa:</span> là coin trong đơn đang xử lý</div>
                    <div><span style="font-weight:600;">Số lượng coin:</span> là coin của quảng cáo đã trừ đi coin bị khóa</div>
                    <div id="ads-last-updated" style="margin-top:2px; font-style:italic; color:#2563eb;"></div>
                </div>
            `;
            $(noteHtml).insertBefore('#result-area-ads');
        }

        if ($('#market-check-results').length === 0) {
            const checkHtml = `
                <div id="market-check-results" style="
                    display:none; 
                    background:#f9fafb; 
                    border:1px solid #e5e7eb; 
                    border-radius:6px; 
                    padding:10px; 
                    margin: 15px 0;
                    max-height: 200px;
                    overflow-y: auto;
                "></div>
            `;
            $(checkHtml).insertBefore('#ads-filter-container');
        }

        loadGroups();
    });

    // --- BUTTON INFO HANDLER ---
    $(document).on('click', '#btn-show-acc-info', function(e){
        e.preventDefault();
        fetchAndShowUserInfo();
    });

    // --- BUTTON STOP ALL CLICK HANDLER ---
    $(document).on('click', '#btn-stop-all-ads', function(e){
        e.preventDefault();
        e.stopPropagation();
        if(isLoadingAdsProcess) return;

        const onlineAdsToStop = [];
        for (const accIdx in adsCache) {
            const items = adsCache[accIdx].items || [];
            items.forEach(it => {
                const st = String(it.status).toLowerCase();
                let isOnline = st === '10' || st === 'online';
                
                if (isOnline) {
                    const qty = Number(it.lastQuantity) || 0;
                    const price = Number(it.price) || 0;
                    const minAmt = Number(it.minAmount) || 0;
                    if (qty > 0 && price > 0 && minAmt > 0) {
                        if (qty * price < minAmt) isOnline = false;
                    }
                }

                if (isOnline) {
                    onlineAdsToStop.push({
                        id: it.id,
                        accIdx: accIdx,
                        group: it.group,
                        desc: `Ad ${it.id} (${it.side} ${it.tokenId})`
                    });
                }
            });
        }

        const $btn = $(this);

        if(!onlineAdsToStop.length){
            showCustomNotify($btn, 'Không có quảng cáo nào đang bật (online) để tắt.', 'warning');
            return;
        }

        showCustomConfirm($btn, `Bạn có chắc chắn muốn <span style="color:#dc2626;font-weight:700">TẮT ${onlineAdsToStop.length} quảng cáo</span> đang hoạt động không?`, function(){
            isLoadingAdsProcess = true;
            setStatus(`Đang tắt ${onlineAdsToStop.length} quảng cáo...`, 'loading');
            $(SELECTOR).prop('disabled', true);
            $('#btn-run-ads').prop('disabled', true);
            $('#btn-stop-all-ads').prop('disabled', true).text('Đang xử lý...');

            const tasks = onlineAdsToStop.map(item => () => new Promise(resolve => {
                $.post(ajaxUrl, {
                    action: 'bybit_ads_cancel_ad',
                    group: item.group,
                    acc_idx: item.accIdx,
                    itemId: item.id
                }, function(res){
                    if(res.success){
                        resolve({ok:true});
                    } else {
                        resolve({ok:false, err: normalizeErr(res.data)});
                    }
                }).fail(() => resolve({ok:false, err:'Network error'}));
            }));

            runPool(tasks, 5).then(() => {
                showCustomNotify($btn, 'Đã tắt xong các quảng cáo. Đang tải lại...', 'success');
                isLoadingAdsProcess = false; 
                $('#btn-stop-all-ads').prop('disabled', false).text('Tắt tất cả quảng cáo');
                loadAds();
            });
        });
    });

    $('#btn-refresh-lists').on('click', function(e){
        e.preventDefault(); e.stopPropagation();
        if(isLoadingAdsProcess) return; 

        $('#acc-list').html('<div class="muted" style="padding:15px; text-align:center;">Đang làm mới cache...</div>');
        $('#ads-filter-container').hide();
        $('#ads-table-note').hide();
        $('#market-check-results').hide().empty();
        $('#btn-stop-all-ads').prop('disabled', true); 
        for (const k in marketCheckResults) delete marketCheckResults[k]; 
        
        for (const k in accountsCache) delete accountsCache[k];
        groupsCache = null;
        currentGroup = '';
        loadGroups(true, true);
    });

    $('#btn-select-all').on('click',function(e){
        e.preventDefault(); 
        $('#acc-list input[type="checkbox"]').prop('checked',true);
        // MODIFIED: Nếu là nhóm thường thì gọi loadAds luôn
        if($(SELECTOR).val() !== 'usdt-vnd') {
            abortRunningRequests();
            loadAds();
        } else if (!isLoadingAdsProcess) {
             showResult(''); $('#ads-filter-container').hide();
        }
    });
    
    $('#btn-deselect-all').on('click',function(e){
        e.preventDefault(); 
        $('#acc-list input[type="checkbox"]').prop('checked',false);
        // MODIFIED: Nếu là nhóm thường thì gọi loadAds luôn
        if($(SELECTOR).val() !== 'usdt-vnd') {
            abortRunningRequests();
            loadAds();
        } else if (!isLoadingAdsProcess) {
             showResult(''); $('#ads-filter-container').hide();
        }
    });
    
    $('#btn-run-ads').on('click',function(e){
        e.preventDefault(); 
        if(isLoadingAdsProcess) return;
        loadAds();
    });
    
    $('.ads-filter-input').on('input change', function(){ applyFiltersAndRender(); });

    function resetFiltersToDefault(){ $('#ads-status').val('');$('#ads-side').val('');$('#ads-fiat').val('');$('#ads-acc').val('');$('#ads-updated').val('');$('#ads-itemid').val(''); }
    function getCheckedIds() { const arr=[]; $('#acc-list input[type="checkbox"]:checked').each(function(){ arr.push($(this).val()); }); return arr; }
    
    function fetchPaymentsMapForAcc(accIdx, group){
        return new Promise(function(resolve){
            if(paymentsMap[accIdx]) { resolve(true); return; }
            $.post(ajaxUrl,{action:'bybit_ads_list_payments',group:group,acc_idx:accIdx},function(res){
                if(res.success){
                    const map = {}; (res.data.items||[]).forEach(p => {
                        const id = String(p.id||p.paymentId||p.paymentMethodId||'').trim();
                        const type = String(p.paymentType||'').trim();
                        const name = p.paymentName || p.paymentType || '';
                        if(id) map[id]=name; if(type) map[type]=name;
                    });
                    setPaymentMap(accIdx, map);
                }
                resolve(true);
            }).fail(() => resolve(false));
        });
    }

    function loadAds(){
        showError('');
        const g=$(SELECTOR).val(); if(!g){showError('Hãy chọn nhóm');return;}
        const accs=getCheckedIds(); 
        
        // MODIFIED: Nếu không có acc nào được chọn thì clear màn hình, ko báo lỗi đỏ nữa
        if(!accs.length){
             showResult('');
             $('#ads-filter-container').hide();
             $('#ads-table-note').hide();
             $('#market-check-results').hide().empty();
             return;
        }
        
        $('#ads-table-note').hide();
        $('#market-check-results').hide().empty(); 
        for (const k in marketCheckResults) delete marketCheckResults[k]; 

        // MODIFIED: Gọi hàm abort để hủy request cũ
        abortRunningRequests();

        isLoadingAdsProcess = true;
        
        $('#btn-run-ads').prop('disabled', true).text('Đang tải...');
        $('#btn-stop-all-ads').prop('disabled', true); 

        toggleAdsLoadingEffect(true);

        resetFiltersToDefault();
        const filters={ status:'', side:'', currencyId:'', itemId:'' };
        const selectedAccs = accs.slice();
        
        adsCacheClear();
        setStatus('Đang tải dữ liệu...', 'loading');

        // NEW: Lấy session ID hiện tại
        const thisSession = ++adsSessionId;
        
        const list=accs.map(v => ({idx:v,name:$('#acc-'+v).next('label').text()||('acc_'+v)}));
        
        const tasks=list.map(acc => () => new Promise(resolve => {
            // NEW: Kiểm tra session trước khi gửi (để skip nếu user đã đổi ý)
            if (thisSession !== adsSessionId) {
                return resolve({ok:false, aborted:true});
            }

            const payload = Object.assign({action:'bybit_ads_list_ads',group:g,acc_idx:acc.idx}, filters);
            
            const xhr = $.post(ajaxUrl,payload,r => {
                if(r.success){
                    adsCache[acc.idx]={name:acc.name,items:r.data.items||[],meta:r.data.meta||{}};
                    resolve({ok:true, data: r.data}); 
                } else resolve({ok:false,err:normalizeErr(r.data,'Lỗi')});
            }).fail(function(jqXHR, textStatus){ 
                if (textStatus === 'abort') {
                    resolve({ok:false, aborted:true});
                } else {
                    resolve({ok:false,err:'HTTP '+jqXHR.status}); 
                }
            });
            
            // NEW: Push vào mảng quản lý
            activeXHRs.push(xhr);
        }));

        runPool(tasks,6,() => { /* */ }).then(results => {
            // NEW: Kiểm tra session ID lần cuối
            if(thisSession !== adsSessionId) {
                return;
            }

            setStatus('Đang xử lý dữ liệu...', 'loading');
            
            const errs=[]; 
            results.forEach(r => {
                if (r.aborted) return; // Skip if aborted
                if(!r.ok) {
                    errs.push(r.err);
                } else if (r.data && r.data.payMap) {
                    const accIdx = r.data.acc_idx;
                    // FIX: Luôn set PaymentMap khi có dữ liệu
                    if (accIdx !== undefined) {
                        setPaymentMap(accIdx, r.data.payMap);
                    }
                    // Bổ sung: Duyệt qua các tài khoản đã chọn để gán map nếu cần thiết (fallback)
                    selectedAccs.forEach(aId => {
                        if (!paymentsMap[aId] && r.data.payMap) {
                            setPaymentMap(aId, r.data.payMap);
                        }
                    });
                }
            });
            
            activeXHRs = [];

            try {
                toggleAdsLoadingEffect(false);

                buildFiatOptionsFromAds(); 
                buildAccOptionsFromAds(); 
                applyFiltersAndRender(); 

                checkOnlineAdsVisibility();
                
                setStatus('', '');
                
                $('#ads-filter-container').show();
                $('#ads-table-note').show();
                
                // UPDATE TIME
                $('#ads-last-updated').text('Đã cập nhật lúc ' + formatCurrentTime());

                $('#btn-stop-all-ads').prop('disabled', false); 

                isLoadingAdsProcess = false;
                $(SELECTOR).prop('disabled', false);
                $('#btn-run-ads').prop('disabled', false).text('Tải danh sách quảng cáo');

                if(errs.length){
                    showError('Một số lỗi: ' + errs.join('; '));
                }
            } catch(e) {
                // Nếu lỗi render thì cũng phải tắt loading
                toggleAdsLoadingEffect(false);
                showError('Lỗi hiển thị: '+e.message);
                isLoadingAdsProcess = false;
                $(SELECTOR).prop('disabled', false);
                $('#btn-run-ads').prop('disabled', false).text('Tải danh sách quảng cáo');
            }
            
            stopSelectionGuard(); // Cleanup nếu còn

            if(errs.length) showError('Lỗi: '+errs.join(' ; '));
        });
    }

    window.BYBIT_ADS_UI = {
        loadAds, loadGroups, applyFiltersAndRender,
        buildFiatOptionsFromAds, buildAccOptionsFromAds, adsCache
    };
})(jQuery, window.BYBIT_ADS_CORE);