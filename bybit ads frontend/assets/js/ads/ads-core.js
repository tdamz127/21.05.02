(function($){
    if (typeof $ === 'undefined') { console.error('[BYBIT ADS] jQuery missing'); return; }
    const ajaxUrl = (window.BYBIT_ADS_FRONTEND && BYBIT_ADS_FRONTEND.ajaxUrl) ? window.BYBIT_ADS_FRONTEND.ajaxUrl : '';
    if (!ajaxUrl) { console.error('[BYBIT ADS] ajaxUrl missing'); return; }

    const FIAT_FULL  = Array.isArray(window.BYBIT_ADS_FRONTEND?.fiatList) ? window.BYBIT_ADS_FRONTEND.fiatList : [];
    const TOKEN_FULL = Array.isArray(window.BYBIT_ADS_FRONTEND?.tokenList) ? window.BYBIT_ADS_FRONTEND.tokenList : [];
    const INITIAL_GROUPS = Array.isArray(window.BYBIT_ADS_FRONTEND?.initialGroups) ? window.BYBIT_ADS_FRONTEND.initialGroups : [];
    const INITIAL_ACCOUNTS = window.BYBIT_ADS_FRONTEND?.initialAccounts || {};

    const DAY_MS = 24*60*60*1000;
    const MAX_DAYS = 30;
    const STATUS_MAP = { '10': 'online', '20': 'offline', '30': 'completed', '31': 'completed2' };

    const accCache = {};
    const adsCache = {};
    const adDetailCache = {};
    const paymentsMap = {};
    const marketCheckResults = {}; 

    let selectionGuard = null;
    let groupsPrefilled = false;

    function showError(msg){ $('#error-area-ads').text(msg||''); }
    function showResult(html){ $('#result-area-ads').html(html||''); }
    function normalizeErr(data,fallback){if(!data)return fallback;if(typeof data==='string')return data;try{return JSON.stringify(data);}catch(e){return fallback;}}
    function fmtNum(v){ if(v===undefined||v===null||v==='') return ''; const n=Number(v); return Number.isFinite(n)? n.toString() : v; }
    function fmtNumPretty(v){
        if(v===undefined||v===null||v==='') return '';
        const n=Number(v);
        if(!Number.isFinite(n)) return String(v);
        const fixed = n.toFixed(6).replace(/\.?0+$/,'');
        const parts = fixed.split('.');
        parts[0] = Number(parts[0]).toLocaleString('en-US');
        return parts.join('.');
    }
    function setSelectOptions($sel, options, placeholder){
        $sel.empty();
        if(placeholder) $sel.append('<option value="">'+placeholder+'</option>');
        options.forEach(function(o){ $sel.append('<option value="'+o+'">'+o+'</option>'); });
    }
    
    // --- LOGIC TRẠNG THÁI ---
    function extractStatusCode(it){
        const qty = Number(it.lastQuantity) || 0;
        const price = Number(it.price) || 0;
        const minAmt = Number(it.minAmount) || 0;
        
        // --- CUSTOM LOGIC: Check "ve chai" (Leftover < Min) ---
        if (qty > 0 && price > 0 && minAmt > 0) {
            const remainingFiatValue = qty * price;
            if (remainingFiatValue < minAmt) {
                return '31'; // Treat as Completed2
            }
        }

        if (it.statusCode!==undefined && it.statusCode!==null) return String(it.statusCode);
        if (it.statusValue!==undefined && it.statusValue!==null) return String(it.statusValue);
        if (it.status!==undefined && it.status!==null) {
            const s=String(it.status).trim();
            if (/^\d+$/.test(s)) return s;
            const sl=s.toLowerCase();
            if (sl.startsWith('on')) return '10';
            if (sl.startsWith('off')) return '20';
            if (sl.startsWith('comp')) return '30';
        }
        return '';
    }

    function statusMatchesFilter(item, selected){
        if (!selected) return true;
        const code = extractStatusCode(item);
        const label = (STATUS_MAP[code] || '').toLowerCase();
        const targetCode = String(selected).toLowerCase();
        const targetLabel = (STATUS_MAP[selected] || '').toLowerCase();
        return (code && code.toLowerCase() === targetCode) || (label && label === targetLabel);
    }

    function startSelectionGuard(selectedAccs){
        stopSelectionGuard();
        selectionGuard = setInterval(function(){ restoreAccSelection(selectedAccs); }, 120);
    }
    function stopSelectionGuard(){ if(selectionGuard){ clearInterval(selectionGuard); selectionGuard=null; } }
    function restoreAccSelection(selected){
        $('#acc-list input[type="checkbox"]').each(function(){
            if(selected.includes($(this).val())) $(this).prop('checked', true);
        });
    }

    function formatPayments(it){
        const accKey = it.acc_idx !== undefined && it.acc_idx !== null ? String(it.acc_idx) : '';
        const payMap = paymentsMap[accKey] || paymentsMap[it.acc_idx] || {};
        const payments = (it.payments||[]).map(function(p){
            if(typeof p === 'object' && p!==null){
                return p.paymentName || p.paymentType || '';
            }
            const id = String(p||'').trim();
            return payMap[id] || id;
        }).filter(Boolean);
        return payments.join(', ');
    }

    function renderAdsTable(list){
        console.info('[BYBIT_ADS] renderAdsTable count', list ? list.length : 0);
        if(!list||!list.length) return '<p>Không có ads.</p>';

        let html='<table class="p2p-table"><thead><tr>'
            + '<th>Nhóm</th><th>Tài khoản</th><th>Loại</th><th>Trạng thái</th><th>Coin</th><th>Tiền tệ</th><th>Giá</th>'
            + '<th>Số lượng coin</th><th>Tối thiểu - Tối đa</th><th>Coin khóa</th><th>Hành động</th><th>Phương thức</th><th>Cập nhật</th><th>Ad ID</th>'
            + '</tr></thead><tbody>';
        list.forEach(function(it, idx){
            const sidePill = it.side==='Buy' ? '<span class="pill buy">Buy</span>' : '<span class="pill sell">Sell</span>';
            const payments = formatPayments(it);

            const upd = it.updateDate ? new Date(Number(it.updateDate)).toLocaleString('vi-VN') : '';
            const coin = it.tokenId || '';
            const fiat = it.currencyId || '';
            const qtyStr = fmtNumPretty(it.lastQuantity) ? `${fmtNumPretty(it.lastQuantity)} ${coin}`.trim() : '';
            const minMaxStr = ((fmtNumPretty(it.minAmount)||'') + ' - ' + (fmtNumPretty(it.maxAmount)||'') + (fiat ? ' ' + fiat : '')).trim();
            const frozenStr = fmtNumPretty(it.frozenQuantity) ? `${fmtNumPretty(it.frozenQuantity)} ${coin}`.trim() : '';

            const statusCode = extractStatusCode(it); 
            const statusLabel = STATUS_MAP[statusCode] || it.status || ''; 
            
            const isOnline = statusCode === '10';
            const isOffline = statusCode === '20';
            const isCompleted = statusCode === '30' || statusCode === '31';

            const accName = it.acc_name || '';
            const groupName = it.group || '';
            const accKey = `${accName} (${groupName})`;
            
            let accHtml = `<div>${accName}</div>`;
            if (isOnline && marketCheckResults.hasOwnProperty(accKey)) {
                const isOn = marketCheckResults[accKey];
                const modeColor = isOn ? '#16a34a' : '#dc2626'; 
                const modeText = isOn ? 'On' : 'Off';
                accHtml += `<div style="font-size: 11px; font-weight: 600; color: ${modeColor}; margin-top: 2px;">Ads mode: ${modeText}</div>`;
            }

            let mainRow = `<div class="action-main">`;
            mainRow += `<button class="p2p-btn tiny ghost btn-view-ad" data-itemid="${it.id||''}" data-acc="${it.acc_idx||''}" data-group="${it.group||''}" data-fiat="${fiat}" data-token="${coin}">Xem</button>`;
            
            if(isOnline){
                mainRow += `<button class="p2p-btn tiny ghost btn-edit-ad" data-itemid="${it.id||''}" data-acc="${it.acc_idx||''}" data-group="${it.group||''}" data-fiat="${fiat}" data-token="${coin}">Sửa</button>`;
            } else if(isOffline || isCompleted){
                // SỬA: Thêm data-status="${statusCode}" để xử lý logic relist
                mainRow += `<button class="p2p-btn tiny ghost btn-relist-ad" data-status="${statusCode}" data-itemid="${it.id||''}" data-acc="${it.acc_idx||''}" data-group="${it.group||''}" data-fiat="${fiat}" data-token="${coin}">Relist</button>`;
            }
            mainRow += `</div>`;

            let subRow = '';
            if(isOnline){
                subRow = `<div class="action-sub">`
                       + `<button class="p2p-btn tiny ghost red btn-deactivate-ad" data-itemid="${it.id||''}" data-acc="${it.acc_idx||''}" data-group="${it.group||''}">Tắt ad</button>`
                       + `</div>`;
            }

            const actionBtn = `<div class="action-wrap">${mainRow}${subRow}</div>`;

            let trStyle = '';
            if(isOnline) trStyle = ' style="background-color: #e6ffec;"';

            html += '<tr'+trStyle+'>'
                + '<td>'+ (it.group||'') +'</td>'
                + '<td>'+ accHtml +'</td>' 
                + '<td>'+ sidePill +'</td>'
                + '<td>'+ statusLabel +'</td>'
                + '<td>'+ coin +'</td>'
                + '<td>'+ fiat +'</td>'
                + '<td>'+ fmtNumPretty(it.price) +'</td>'
                + '<td>'+ qtyStr +'</td>'
                + '<td>'+ minMaxStr +'</td>'
                + '<td>'+ frozenStr +'</td>'
                + '<td>'+ actionBtn +'</td>'
                + '<td>'+ payments +'</td>'
                + '<td>'+ upd +'</td>'
                + '<td>'+ (it.id||'') +'</td>'
                + '</tr>';
        });
        html+='</tbody></table>';
        return html;
    }

    function renderAdsCombinedRaw() {
        const cutoff = Date.now() - MAX_DAYS * DAY_MS;
        let combined = [];
        for (const idx in adsCache) {
            const accName = adsCache[idx].name || '';
            const items = adsCache[idx].items || [];
            combined = combined.concat(items.map(function(it){
                return Object.assign({}, it, {
                    acc_name: it.acc_name || accName,
                    group: it.group || ($('#group-select').val() || ''),
                    acc_idx: idx
                });
            }));
        }
        combined = combined.filter(function(it){
            const t = Number(it.updateDate) || 0;
            return t >= cutoff;
        });
        return combined;
    }

    function sortAdsByStatusAndTime(list){
        const weight = (item)=>{
            const code = extractStatusCode(item);
            const isOnline = code === '10';
            return isOnline ? 0 : 1; 
        };
        return [...list].sort((a,b)=>{
            const wa = weight(a), wb = weight(b);
            if (wa !== wb) return wa - wb;
            const ta = Number(a.updateDate)||0;
            const tb = Number(b.updateDate)||0;
            return tb - ta; 
        });
    }

    function buildFiatOptionsFromAds(){
        const allItems = renderAdsCombinedRaw();
        const uniq = Array.from(new Set(allItems.map(i=>i.currencyId).filter(Boolean))).sort();
        setSelectOptions($('#ads-fiat'), uniq, 'Tất cả');
    }
    function buildAccOptionsFromAds(){
        const allItems = renderAdsCombinedRaw();
        const uniq = Array.from(new Set(allItems.map(i=>i.acc_name).filter(Boolean))).sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
        setSelectOptions($('#ads-acc'), uniq, 'Tất cả');
    }

    function applyFiltersAndRender(){
        const allItems = renderAdsCombinedRaw();
        if(!allItems.length){
            showResult('<p>Chưa có dữ liệu Ads. Hãy bấm "Tải danh sách quảng cáo" trước.</p>');
            return;
        }
        const statusFilter = $('#ads-status').val() || '';
        const sideFilter   = $('#ads-side').val() || '';
        const fiat   = ($('#ads-fiat').val()||'').trim().toLowerCase();
        const acc    = ($('#ads-acc').val()||'').trim().toLowerCase();
        const itemId = ($('#ads-itemid').val()||'').trim().toLowerCase();
        const updatedDaysSel = Number($('#ads-updated').val() || '');
        const now = Date.now();
        const cutoffSelected = Number.isFinite(updatedDaysSel) && updatedDaysSel > 0 ? now - updatedDaysSel*DAY_MS : null;

        let filtered = allItems.filter(function(it){
            if(statusFilter && !statusMatchesFilter(it, statusFilter)) return false;
            if(sideFilter !== ''){
                const itemSideCode = String(it.sideValue ?? (it.side==='Buy' ? '0':'1')).toLowerCase();
                if(itemSideCode !== String(sideFilter).toLowerCase()) return false;
            }
            if(fiat && !(it.currencyId||'').toLowerCase().includes(fiat)) return false;
            if(acc && !(it.acc_name||'').toLowerCase().includes(acc)) return false;
            if(itemId && !(String(it.id||'').toLowerCase().includes(itemId))) return false;
            if(cutoffSelected){
                const t = Number(it.updateDate) || 0;
                if(t < cutoffSelected) return false;
            }
            return true;
        });

        filtered = sortAdsByStatusAndTime(filtered);
        showResult(renderAdsTable(filtered));
    }

    function runPool(tasks, limit, onProgress){
        let done=0, idx=0, active=0;
        const results = new Array(tasks.length);
        console.log(`[POOL] Starting... Total tasks: ${tasks.length}, Limit: ${limit}`);
        return new Promise(function(resolve){
            const next = function(){
                if(done === tasks.length){
                    console.log('[POOL] All tasks finished.');
                    resolve(results);
                    return;
                }
                while(active < limit && idx < tasks.length){
                    const cur = idx++;
                    active++;
                    console.log(`[POOL] ▶ Start task ${cur+1}. Active threads: ${active}/${limit}`);
                    tasks[cur]().then(function(res){
                        results[cur] = res;
                        done++;
                        active--;
                        console.log(`[POOL] ✅ Finish task ${cur+1}. Active threads: ${active}/${limit} (Done: ${done}/${tasks.length})`);
                        if(onProgress) onProgress(done, tasks.length);
                        next();
                    });
                }
            };
            next();
        });
    }

    function setPaymentMap(accIdx, mapObj){ paymentsMap[String(accIdx)] = mapObj || {}; console.log('[BYBIT_ADS] setPaymentMap', String(accIdx), mapObj); }

    window.BYBIT_ADS_CORE = {
        ajaxUrl,
        FIAT_FULL, TOKEN_FULL,
        INITIAL_GROUPS, INITIAL_ACCOUNTS,
        accCache, adsCache, adDetailCache, paymentsMap, marketCheckResults, 
        setSelectOptions, normalizeErr, fmtNum,
        renderAdsCombinedRaw, applyFiltersAndRender,
        buildFiatOptionsFromAds, buildAccOptionsFromAds, runPool,
        startSelectionGuard, stopSelectionGuard,
        restoreAccSelection, statusMatchesFilter,
        showError, showResult,
        setPaymentMap,
        extractStatusCode // SỬA: Export hàm này để modals-post.js sử dụng
    };
})(jQuery);