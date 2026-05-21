(function ($, CORE) {
  if (!$ || !CORE) return;
  const { cfg, refs, STATE, parseNumberLike, setStatus, setProgress, logPaymentsForPage } = CORE;

  // --- OPTIMIZATION CONFIG ---
  const FETCH_SIZE = 100;
  const MAX_CONCURRENCY = 6;
  const INITIAL_GUESS = 1;       
  // ---------------------------

  // --- STATE EXTENSIONS FOR RACE CONDITION FIX ---
  let activeXHRs = []; 
  STATE.currentFetchId = 0; // ID định danh cho phiên tải hiện tại

  function abortAllActiveRequests() {
      // 1. Tăng Fetch ID lên -> Ngay lập tức biến tất cả các process cũ thành "vô hiệu"
      STATE.currentFetchId++;
      const killedId = STATE.currentFetchId - 1;
      
      console.log(`[NETWORK] 🛑 Stopping Fetch Session #${killedId}. Starting Session #${STATE.currentFetchId}`);

      // 2. Hủy các request mạng đang treo
      if (activeXHRs.length > 0) {
          activeXHRs.forEach(xhr => {
              if (xhr && xhr.readyState !== 4) {
                  xhr.abort();
              }
          });
          activeXHRs = [];
      }
      
      // 3. Reset các biến tạm của việc fetch
      STATE.cachedChunks = {};
      STATE.fetchTotalPages = 0;
      
      // LƯU Ý: Không reset masterItems ở đây. 
      // Lý do: Nếu reset ngay, UI sẽ bị trắng xóa (blink) trước khi loading bắt đầu.
      // Ta sẽ reset masterItems ở đầu hàm fetchAllPagesWithConcurrency của phiên mới.
  }
  // ----------------------------------

  function hidePagination() { refs.$pagination.hide(); }
  function showPagination(hasItems) { hasItems ? refs.$pagination.show() : refs.$pagination.hide(); }

  function loadCacheFromLS() {
    try {
      const g = localStorage.getItem(STATE.LS_KEY_GROUPS);
      const a = localStorage.getItem(STATE.LS_KEY_ACCS);
      if (!g || !a) return null;
      const groups = JSON.parse(g);
      const accs = JSON.parse(a);
      if (!Array.isArray(groups) || typeof accs !== 'object' || !accs) return null;
      console.log('[MARKET][ls] loaded groups/accounts from localStorage');
      return { groups, accountsByGroup: accs };
    } catch (e) {
      console.warn('[MARKET][ls] parse cache failed', e);
      return null;
    }
  }

  function saveCacheToLS(groups, accountsByGroup) {
    try {
      localStorage.setItem(STATE.LS_KEY_GROUPS, JSON.stringify(groups || []));
      localStorage.setItem(STATE.LS_KEY_ACCS, JSON.stringify(accountsByGroup || {}));
      console.log('[MARKET][ls] saved groups/accounts to localStorage');
    } catch (e) {
      console.warn('[MARKET][ls] save cache failed', e);
    }
  }

  async function ensureAllGroupsAndAccounts(forceReload = false) {
    if (!forceReload && STATE.cachedGroups && STATE.cachedGroups.length && Object.keys(STATE.cachedAccountsByGroup).length) {
      console.log('[MARKET][cache] using cached groups/accounts (in-memory)');
      return { groups: STATE.cachedGroups, accountsByGroup: STATE.cachedAccountsByGroup };
    }
    if (!forceReload) {
      const ls = loadCacheFromLS();
      if (ls && Array.isArray(ls.groups) && ls.groups.length) {
        STATE.cachedGroups = ls.groups;
        STATE.cachedAccountsByGroup = ls.accountsByGroup || {};
        STATE.groupsCache = STATE.cachedGroups;
        console.log('[MARKET][cache] using cached groups/accounts (localStorage)');
        return { groups: STATE.cachedGroups, accountsByGroup: STATE.cachedAccountsByGroup };
      }
    }

    if (STATE.loadAllPromise) return STATE.loadAllPromise;

    STATE.loadAllPromise = (async () => {
      console.log('[MARKET][fetch] loading all groups and accounts from server');
      const grpResp = await $.post(cfg.ajaxUrl, {
        action: 'bybit_ads_list_groups',
        refresh: '',
        _ajax_nonce: cfg.nonce
      });
      if (!grpResp || !grpResp.success) throw new Error(grpResp?.data || 'Lỗi tải nhóm');

      const groups = grpResp.data || [];
      const accountsByGroup = {};

      await Promise.all(
        groups.map(g =>
          $.post(cfg.ajaxUrl, {
            action: 'bybit_ads_list_accounts',
            group: g,
            refresh: '',
            _ajax_nonce: cfg.nonce
          })
            .then(resp => {
              if (resp && resp.success) {
                accountsByGroup[g] = resp.data?.accounts || [];
              } else {
                accountsByGroup[g] = [];
              }
            })
            .catch(() => { accountsByGroup[g] = []; })
        )
      );

      STATE.cachedGroups = groups;
      STATE.cachedAccountsByGroup = accountsByGroup;
      STATE.groupsCache = groups;
      saveCacheToLS(groups, accountsByGroup);
      console.log('[MARKET][fetch] loaded groups:', groups.length, 'accounts map entries:', Object.keys(accountsByGroup).length);
      return { groups, accountsByGroup };
    })();

    try {
      return await STATE.loadAllPromise;
    } finally {
      STATE.loadAllPromise = null;
    }
  }

  function randomSelect($select, list) {
    const opts = list ? list.filter(v => v) : $select.find('option').toArray().map(o => o.value).filter(v => v);
    if (!opts.length) return null;
    const pick = opts[Math.floor(Math.random() * opts.length)];
    $select.val(pick);
    return pick;
  }

  function pickRandomGroupWithAccounts(attempt = 1, forceReload = false) {
    const maxTry = STATE.MAX_ACCOUNT_PICK_RETRY || 3;
    
    return new Promise(async (resolve, reject) => {
        try {
            const { groups, accountsByGroup } = await ensureAllGroupsAndAccounts(forceReload);
            let candidateGroups = groups || [];
            
            const allowed = cfg.allowedGroups || [];
            const isRestrictedMode = Array.isArray(allowed) && allowed.length > 0;

            if (isRestrictedMode) {
                console.log('[MARKET][pick] Restricted Mode ON. Allowed:', allowed);
                candidateGroups = candidateGroups.filter(g => allowed.includes(g));
                
                refs.$form.find('[name="group"]').prop('disabled', true);
                refs.$form.find('[name="acc_idx"]').prop('disabled', true);
                
                const $randCheck = refs.$form.find('[name="random_pick"]');
                if ($randCheck.length) {
                    $randCheck.prop('checked', true).prop('disabled', true);
                }
            }

            candidateGroups = candidateGroups.filter(g => (accountsByGroup[g] || []).length > 0);

            if (!candidateGroups.length) {
                throw new Error(isRestrictedMode ? 'no-allowed-groups-with-accounts' : 'no-accounts');
            }

            let validGroup = null;
            let validAccIdx = null;
            let pool = [...candidateGroups];

            while (pool.length > 0) {
                const randIdx = Math.floor(Math.random() * pool.length);
                const gName = pool[randIdx];
                const accs = accountsByGroup[gName] || [];

                const goodAccs = accs.filter(a => {
                    if (a.api3 !== undefined && a.api3 !== null) {
                        return String(a.api3).trim() !== '' && String(a.secret3).trim() !== '';
                    }
                    return true; 
                });

                if (goodAccs.length > 0) {
                    validGroup = gName;
                    const randomAcc = goodAccs[Math.floor(Math.random() * goodAccs.length)];
                    validAccIdx = randomAcc.idx;
                    
                    console.log(`[MARKET][pick] ✅ Selected Valid Account: ${randomAcc.name} (Group: ${validGroup})`);
                    break; 
                } else {
                    console.warn(`[MARKET][pick] ⚠️ Group ${gName} has accounts but ALL have empty API keys. Skipping group.`);
                    pool.splice(randIdx, 1);
                }
            }

            if (!validGroup || validAccIdx === null) {
                throw new Error('no-valid-api-accounts-found');
            }

            const $groupSelect = refs.$form.find('[name="group"]');
            
            $groupSelect.html('<option value="">-- Chọn nhóm --</option>');
            (STATE.groupsCache || []).forEach(g => { 
                $groupSelect.append(`<option value="${g}">${g}</option>`); 
            });
            $groupSelect.val(validGroup);

            const $accSelect = refs.$form.find('[name="acc_idx"]');
            const groupAccs = accountsByGroup[validGroup] || [];
            
            $accSelect.html('<option value="">-- Chọn tài khoản --</option>');
            groupAccs.forEach(acc => { 
                $accSelect.append(`<option value="${acc.idx}">${acc.name}</option>`); 
            });
            
            $accSelect.val(validAccIdx);
            
            setStatus(''); 
            resolve({group: validGroup, accIdx: validAccIdx});

        } catch (err) {
            console.warn('[MARKET] pickRandomGroupWithAccounts fail', err?.message || err);
            if (attempt < maxTry) {
                console.log(`[MARKET] Retrying pick (attempt ${attempt + 1}/${maxTry}) with force reload...`);
                try {
                    const res = await pickRandomGroupWithAccounts(attempt + 1, true);
                    resolve(res);
                } catch(e) { reject(e); }
                return;
            }
            setStatus('Không tìm thấy tài khoản khả dụng.');
            reject(err);
        }
    });
  }

  function loadGroups(forceReload = false, attempt = 1) {
    const maxTry = STATE.MAX_ACCOUNT_PICK_RETRY;
    const $group = refs.$form.find('[name="group"]');
    
    const allowed = cfg.allowedGroups || [];
    const isLockedMode = Array.isArray(allowed) && allowed.length > 0;

    if (isLockedMode) {
        $group.prop('disabled', true);
        refs.$form.find('[name="acc_idx"]').prop('disabled', true);
    }

    $group.html('<option value="">Đang tải...</option>');

    return new Promise(async (resolve, reject) => {
        try {
            const { groups } = await ensureAllGroupsAndAccounts(forceReload);
            STATE.groupsCache = groups || [];
            $group.html('<option value="">-- Chọn nhóm --</option>');
            STATE.groupsCache.forEach(g => { $group.append(`<option value="${g}">${g}</option>`); });
            console.log('[MARKET][groups] using', forceReload ? 'fresh fetch' : 'cache', 'groups:', groups.length);

            if (isLockedMode) {
                console.log('[MARKET] Allowed groups detected. Auto-picking...');
                await pickRandomGroupWithAccounts(1, forceReload);
                resolve(true); 
            } else {
                const $rand = refs.$form.find('[name="random_pick"]');
                if ($rand.is(':checked')) {
                    await pickRandomGroupWithAccounts(1, forceReload);
                    resolve(true);
                } else {
                    resolve(false); 
                }
            }

        } catch (err) {
            console.error('[MARKET] loadGroups fail', err?.message || err);
            if (attempt < maxTry) {
                try {
                    await loadGroups(forceReload, attempt + 1);
                    resolve(true);
                } catch(e) { reject(e); }
                return;
            }
            $group.html('<option value="">Lỗi tải nhóm</option>');
            if (isLockedMode) $group.prop('disabled', false);
            reject(err);
        }
    });
  }

  function loadAccounts(groupVal, doRandom = false, onEmpty, attempt = 1, forceReload = false) {
    const maxTry = STATE.MAX_ACCOUNT_PICK_RETRY;
    const $acc = refs.$form.find('[name="acc_idx"]');
    const allowed = cfg.allowedGroups || [];
    const isLockedMode = Array.isArray(allowed) && allowed.length > 0;
    
    if (isLockedMode && !doRandom) return;

    $acc.html('<option value="">Đang tải...</option>');
    if (!groupVal) { if (typeof onEmpty === 'function') onEmpty(); return; }

    (async () => {
      try {
        const { accountsByGroup } = await ensureAllGroupsAndAccounts(forceReload);
        const options = accountsByGroup[groupVal] || [];
        $acc.html('<option value="">-- Chọn tài khoản --</option>');
        
        if (!options.length) {
             console.warn('[MARKET] Group empty or not found:', groupVal);
        } else {
             options.forEach(acc => { $acc.append(`<option value="${acc.idx}">${acc.name}</option>`); });
             if (doRandom) randomSelect($acc, options.map(a => a.idx));
        }
        setStatus('');
        console.log('[MARKET][accounts] loaded for group:', groupVal, 'count:', options.length);
      } catch (err) {
        console.warn('[MARKET] loadAccounts fail', err?.message || err, 'attempt', attempt);
        if (attempt < maxTry) return loadAccounts(groupVal, doRandom, onEmpty, attempt + 1, true);
        if (typeof onEmpty === 'function') onEmpty();
        setStatus('Lỗi tải tài khoản, đã thử lại nhiều lần.');
        $acc.html('<option value="">Lỗi tải</option>');
      }
    })();
  }

  function buildBasePayload() {
    const requestedSide = refs.$sideInput.val();
    const invertedSide = (requestedSide === '0' || requestedSide === 0) ? '1' : '0';
    return {
      action: 'bybit_ads_market_online',
      _ajax_nonce: cfg.nonce,
      group: refs.$form.find('[name="group"]').val(),
      acc_idx: refs.$form.find('[name="acc_idx"]').val(),
      tokenId: refs.$token.val(),
      currencyId: refs.$fiat.val(),
      side: invertedSide,
      size: FETCH_SIZE, 
    };
  }

  // --- MODIFIED: Wrapper Native Promise cho fetchPage ---
  function fetchPage(page) {
    const base = buildBasePayload();
    const data = { ...base, page };
    const t0 = performance.now(); 
    
    const xhr = $.post(cfg.ajaxUrl, data);
    activeXHRs.push(xhr);

    return new Promise((resolve, reject) => {
        xhr.done((res) => {
            const t1 = performance.now();
            console.log(`[NETWORK] 📡 Page ${page} finished in ${(t1-t0).toFixed(1)}ms`);
            activeXHRs = activeXHRs.filter(x => x !== xhr);
            resolve(res);
        }).fail((jqXHR, textStatus, errorThrown) => {
            activeXHRs = activeXHRs.filter(x => x !== xhr);
            if (textStatus === 'abort') {
                 // Resolve null thay vì reject để flow không bị gãy
                 resolve(null);
            } else {
                 reject(errorThrown || textStatus);
            }
        });
    });
  }

  function flattenCachedPages(cacheObj) {
    const keys = Object.keys(cacheObj).map(k => Number(k)).sort((a, b) => a - b);
    const out = [];
    keys.forEach(k => { (cacheObj[k] || []).forEach(it => out.push(it)); });
    return out;
  }

  // --- CRITICAL FIX: SỬ DỤNG FETCH ID ĐỂ CHẶN RACE CONDITION ---
  async function fetchAllPagesWithConcurrency() {
    // 1. Hủy request cũ (sẽ tăng Fetch ID lên)
    abortAllActiveRequests();
    
    // 2. Lấy ID của phiên MỚI này để làm bằng chứng
    const myFetchId = STATE.currentFetchId;

    const startTime = performance.now();
    console.group(`🚀 [FETCH #${myFetchId}] START`);
    
    setProgress(10, 'Đang tải dữ liệu...');
    setStatus('Đang tải...');
    hidePagination();

    STATE.cachedChunks = {};
    STATE.fetchTotalPages = 0; 
    
    // Reset dữ liệu UI ngay tại đầu phiên mới để đảm bảo sạch sẽ
    STATE.masterItems = []; 
    
    const pagesQueue = [];
    for (let i = 1; i <= INITIAL_GUESS; i++) pagesQueue.push(i);
    
    let metaUpdated = false;
    let activeThreads = 0;
    let processedCount = 0;

    return new Promise(resolve => {
        const processQueue = () => {
            // CHECK 1: Nếu Fetch ID toàn cục đã khác myFetchId -> Phiên này đã CŨ -> DỪNG NGAY
            if (STATE.currentFetchId !== myFetchId) {
                console.warn(`[FETCH #${myFetchId}] 🚫 Aborted by newer session #${STATE.currentFetchId}. Stopping.`);
                return; // Thoát thầm lặng, KHÔNG gọi finalizeFetch
            }

            // CHECK 2: Điều kiện dừng (Hết queue & không còn thread chạy)
            if (pagesQueue.length === 0 && activeThreads === 0) {
                STATE.masterItems = flattenCachedPages(STATE.cachedChunks);
                finalizeFetch(startTime, myFetchId); // Truyền ID vào finalize để check lần cuối
                resolve(true);
                return;
            }

            while (activeThreads < MAX_CONCURRENCY && pagesQueue.length > 0) {
                // Check lại lần nữa trước khi chạy thread
                if (STATE.currentFetchId !== myFetchId) return;

                const p = pagesQueue.shift();
                activeThreads++;
                
                fetchPage(p).then(resp => {
                    // Check lại sau khi response về
                    if (STATE.currentFetchId !== myFetchId) return;
                    if (!resp) return; // Null do abort

                    if (resp && resp.success) {
                        const items = resp.data?.items || [];
                        if (items.length > 0) STATE.cachedChunks[p] = items;
                        
                        if (!metaUpdated && resp.data?.meta) {
                            const total = resp.data.meta.total || resp.data.meta.count || 0;
                            if (total > 0) {
                                const realTotal = Math.ceil(total / FETCH_SIZE);
                                STATE.fetchTotalPages = realTotal;
                                metaUpdated = true;
                                console.log(`[META] Detected Total: ${total} Ads -> ${realTotal} Pages`);

                                if (realTotal > INITIAL_GUESS) {
                                    console.log(`[PERF] ➕ Adding pages ${INITIAL_GUESS + 1} to ${realTotal} to queue`);
                                    for (let k = INITIAL_GUESS + 1; k <= realTotal; k++) {
                                        pagesQueue.push(k);
                                    }
                                }
                            }
                        }
                    }
                }).catch(e => {
                    // Chỉ log lỗi nếu đúng phiên hiện tại
                    if (STATE.currentFetchId === myFetchId) console.error(`[FETCH #${myFetchId}] ⚠️ Page ${p} failed`, e);
                }).finally(() => {
                    activeThreads--;
                    processedCount++;
                    
                    // Chỉ tiếp tục nếu đúng phiên hiện tại
                    if (STATE.currentFetchId === myFetchId) {
                        let percent = 0;
                        if (metaUpdated && STATE.fetchTotalPages > 0) {
                             const got = Object.keys(STATE.cachedChunks).length;
                             percent = Math.min(100, Math.round((got / STATE.fetchTotalPages) * 100));
                        } else {
                             percent = Math.min(50, processedCount * 15);
                        }
                        setProgress(percent, `${percent}%`);
                        
                        processQueue();
                    }
                });
            }
        };

        processQueue();
    });
  }

  function finalizeFetch(startTime, fetchId) {
    // Chốt chặn cuối cùng: Nếu ID không khớp -> KHÔNG RENDER
    if (STATE.currentFetchId !== fetchId) {
        console.warn(`[FETCH #${fetchId}] 🚫 Finalize skipped. Current is #${STATE.currentFetchId}`);
        return;
    }

    const endTime = performance.now();
    const duration = (endTime - startTime).toFixed(1);
    const totalItems = STATE.masterItems.length;
    
    console.log(`[FETCH #${fetchId}] ✅ DONE. Got ${totalItems} items in ${duration}ms`);

    const opts = window.BYBIT_MARKET_RENDER.collectPaymentOptions(STATE.masterItems);
    
    if (window.BYBIT_MARKET_FILTERS && typeof window.BYBIT_MARKET_FILTERS.renderPaymentList === 'function') {
        window.BYBIT_MARKET_FILTERS.renderPaymentList(opts);
    } else {
        window.BYBIT_MARKET_RENDER.fillPaymentOptions(opts);
    }
    
    const filters = window.BYBIT_MARKET_FILTERS;
    if (filters) {
        if (STATE.minExecRate !== null && STATE.minExecRate !== undefined) {
            if (filters.filterUI.$execRateSelect) filters.filterUI.$execRateSelect.val(String(STATE.minExecRate));
        }
        if (filters.filterUI.$hide3rdCheckbox) {
            filters.filterUI.$hide3rdCheckbox.prop('checked', STATE.hideThirdAds);
        }
        filters.updateMinSelectOptions();
        if (STATE.minThresholdVal !== null && filters.filterUI.$minSelect) filters.filterUI.$minSelect.val(String(STATE.minThresholdVal));
        filters.updateMaxSelectOptions();
        if (STATE.maxThresholdVal !== null && filters.filterUI.$maxSelect) filters.filterUI.$maxSelect.val(String(STATE.maxThresholdVal));
        if (STATE.fiatAmountFilter !== null && filters.filterUI.$fiatAmtInput) filters.filterUI.$fiatAmtInput.val(STATE.fiatAmountFilter);
        filters.updateThirdLabel();
    }

    window.BYBIT_MARKET_RENDER.applyFilterAndRender();
    console.groupEnd();
    setProgress(100, `Hoàn tất (${duration}ms)`);
  }

  async function loadSinglePage(page) {
    console.warn('[PERF] loadSinglePage is deprecated in Optimistic mode');
  }

  async function ensureGlobalPaymentMap() {
    if (cfg && cfg.preloadPaymentMap && !$.isEmptyObject(cfg.preloadPaymentMap)) {
      if (STATE.globalPaymentMap === null) STATE.globalPaymentMap = cfg.preloadPaymentMap;
      return; 
    }
    if (STATE.globalPaymentMap !== null) return;
    return new Promise(resolve => {
      $.post(cfg.ajaxUrl, {
        action: 'bybit_ads_payment_map',
        _ajax_nonce: cfg.nonce
      }).done(res => {
        if (res && res.success) {
          STATE.globalPaymentMap = res.data?.map || {};
        } else {
          STATE.globalPaymentMap = {};
        }
        resolve();
      }).fail(() => {
        STATE.globalPaymentMap = {};
        resolve();
      });
    });
  }

  async function ensurePaymentsMap() {
    const accIdx = refs.$form.find('[name="acc_idx"]').val();
    const group = refs.$form.find('[name="group"]').val();
    if (!accIdx || !group) return;
    if (STATE.paymentsMapCache[accIdx]) return;
    return new Promise(resolve => {
      $.post(cfg.ajaxUrl, {
        action: 'bybit_ads_list_payments',
        group: group,
        acc_idx: accIdx,
        _ajax_nonce: cfg.nonce
      }).done(res => {
        if (res && res.success) {
          const map = {};
          (res.data?.items || []).forEach(p => {
            const id = String(p.id || p.paymentId || p.paymentMethodId || '').trim();
            const type = String(p.paymentType || '').trim();
            const name = p.paymentName || p.paymentType || '';
            if (id) map[id] = name;
            if (type) map[type] = name;
          });
          STATE.paymentsMapCache[accIdx] = map;
        }
        resolve();
      }).fail(() => resolve());
    });
  }

  window.BYBIT_MARKET_FETCH = {
    hidePagination, showPagination,
    loadGroups, loadAccounts,
    ensurePaymentsMap, ensureGlobalPaymentMap,
    fetchAllPagesWithConcurrency, loadSinglePage
  };
})(jQuery, window.BYBIT_MARKET_CORE);