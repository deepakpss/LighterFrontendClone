/**
 * Lighter Exchange — Demo Trading Engine
 * Multi-coin charts, buy/sell, demo account, live PnL, SL/TP
 */

'use strict';

(function () {

  /* ══════════════════════════════════════════════════════
     DEMO ACCOUNT STATE
  ══════════════════════════════════════════════════════ */
  const DEMO_STARTING_BALANCE = 10000;

  const demo = {
    active: false,
    balance: DEMO_STARTING_BALANCE,
    positions: [],          // open positions
    orderHistory: [],       // closed trades
    nextId: 1
  };

  /* ══════════════════════════════════════════════════════
     COIN DATA
  ══════════════════════════════════════════════════════ */
  const tickers = {
    BTC:  { price: 61312.8, change: -3.07, vol: 743,  dir: 1,  decimals: 1 },
    ETH:  { price: 1640.93, change: -2.97, vol: 218,  dir: -1, decimals: 2 },
    HYPE: { price: 58.8181, change: -7.66, vol: 95,   dir: -1, decimals: 4 },
    LIT:  { price: 1.5481,  change: -1.34, vol: 12,   dir: -1, decimals: 4 },
    XAG:  { price: 65.9316, change: -4.11, vol: 88,   dir: -1, decimals: 4 },
    ZTC:  { price: 464.168, change: 4.21,  vol: 34,   dir: 1,  decimals: 2 }
  };

  const TRADEABLE = ['BTC', 'ETH', 'HYPE']; // Demo supports these 3
  let activeCoin = 'BTC';

  /* ══════════════════════════════════════════════════════
     CHART INSTANCE
  ══════════════════════════════════════════════════════ */
  let chart;

  /* ══════════════════════════════════════════════════════
     INIT
  ══════════════════════════════════════════════════════ */
  document.addEventListener('DOMContentLoaded', () => {
    chart = new LighterChart('mainChart');
    initOrderBook();
    initTicker();
    initInteractions();
    startLivePrices();
    initBlockCounter();
    animateNotification();
    updatePanelPrices();
    renderBottomPanel();

    // Price tick callback
    window._lighterApp.onPriceTick = (symbol, price) => {
      if (tickers[symbol]) tickers[symbol].price = price;
      if (symbol === activeCoin) {
        updatePanelPrices();
      }
      checkSLTP();
    };
  });

  /* ══════════════════════════════════════════════════════
     SWITCH COIN
  ══════════════════════════════════════════════════════ */
  function switchCoin(symbol) {
    if (!tickers[symbol]) return;
    activeCoin = symbol;

    // Update chart
    if (chart) chart.switchSymbol(symbol);

    // Update pair header
    updatePairHeader(symbol);

    // Update order book mid
    const cfg = window.COIN_CONFIGS?.[symbol];
    if (cfg) midPrice = cfg.basePrice;
    renderOrderBook();

    // Update order book pair label
    const obPairSel = document.getElementById('obPairSel');
    if (obPairSel) {
      const tradeable = TRADEABLE.includes(symbol);
      obPairSel.innerHTML = `<span class="ob-pair-sym">${symbol} ▾</span><span class="ob-pair-price">▾ ${getStep(symbol)}</span>`;
      if (!tradeable) {
        obPairSel.querySelector('.ob-pair-sym').style.opacity = '0.5';
      }
    }

    // Update column headers
    const sizeCol = document.querySelector('.size-col');
    if (sizeCol) sizeCol.textContent = `Size [${symbol}]`;

    // Update OHLC label
    const ohlcLabel = document.querySelector('.ohlc-pair-label');
    if (ohlcLabel) ohlcLabel.textContent = `${symbol} · 1 · Lighter ···`;

    // Update limit price input
    const lpInput = document.getElementById('limitPriceInput');
    if (lpInput) {
      lpInput.dataset.userEdited = '';
      lpInput.value = fmtPrice(tickers[symbol].price - getOffset(symbol), symbol);
    }

    updatePanelPrices();
    updateActiveTickerUI(symbol);

    // If demo active, show trade availability
    if (demo.active && !TRADEABLE.includes(symbol)) {
      showToast(`${symbol} not available for demo trading`, 'warn');
    }
  }

  function getStep(sym) {
    return sym === 'BTC' ? '0.001' : sym === 'ETH' ? '0.01' : '0.1';
  }

  function getOffset(sym) {
    return sym === 'BTC' ? 50 : sym === 'ETH' ? 2 : 0.5;
  }

  function updateActiveTickerUI(symbol) {
    document.querySelectorAll('.ticker-item').forEach(item => {
      item.classList.toggle('ticker-active', item.dataset.pair === symbol);
    });
  }

  function updatePairHeader(symbol) {
    const t = tickers[symbol] || tickers.BTC;
    const coinColors = { BTC:'#F7931A', ETH:'#627EEA', HYPE:'#3B82F6', LIT:'#7C3AED', XAG:'#9CA3AF', ZTC:'#22C55E' };
    const coinSymbols = { BTC:'₿', ETH:'Ξ', HYPE:'H', LIT:'L', XAG:'Ag', ZTC:'Z' };
    const color = coinColors[symbol] || '#6B4FBB';
    const sym = coinSymbols[symbol] || symbol[0];

    // Update icon
    const iconSvg = document.querySelector('.pair-coin-icon');
    if (iconSvg) {
      iconSvg.innerHTML = `<circle cx="10" cy="10" r="9" fill="${color}"/><text x="10" y="14.5" text-anchor="middle" font-size="${sym.length > 1 ? 7 : 10}" fill="white" font-weight="700" font-family="Arial">${sym}</text>`;
    }

    // Update pair name
    const pairName = document.querySelector('.pair-name');
    if (pairName) pairName.textContent = symbol;

    // Update stats
    const ch = t.change;
    document.getElementById('change24h')?.classList.toggle('positive', ch >= 0);
    document.getElementById('change24h')?.classList.toggle('negative', ch < 0);
    const change24hEl = document.getElementById('change24h');
    if (change24hEl) change24hEl.textContent = (ch >= 0 ? '+' : '') + ch.toFixed(2) + '%';

    const volMap = { BTC: '$743.85M', ETH: '$218.3M', HYPE: '$95.4M', LIT: '$12.1M', XAG: '$88.2M', ZTC: '$34.7M' };
    const oiMap  = { BTC: '$184.45M', ETH: '$67.2M', HYPE: '$23.8M', LIT: '$4.1M', XAG: '$19.6M', ZTC: '$8.4M' };
    const vol24El = document.getElementById('vol24h');
    const oiEl = document.getElementById('openInterest');
    if (vol24El) vol24El.textContent = volMap[symbol] || '$—';
    if (oiEl) oiEl.textContent = oiMap[symbol] || '$—';
  }

  /* ══════════════════════════════════════════════════════
     ORDER BOOK
  ══════════════════════════════════════════════════════ */
  let midPrice = 61304;

  function genOrderBookSide(basePrice, isAsk, count) {
    const rows = [];
    let cumTotal = 0;
    let price = basePrice;
    const stepFactor = basePrice > 1000 ? 0.5 : basePrice > 10 ? 0.02 : 0.001;
    for (let i = 0; i < count; i++) {
      const step = (Math.random() * stepFactor * 1 + stepFactor * 0.2);
      price = isAsk ? price + step : price - step;
      const size = +(Math.random() * 2.5 + 0.01).toFixed(5);
      cumTotal += size;
      rows.push({ price: +price.toFixed(tickers[activeCoin]?.decimals || 1), size: +size.toFixed(5), total: +cumTotal.toFixed(5) });
    }
    return rows;
  }

  function renderOrderBook() {
    const asksEl = document.getElementById('obBookAsks');
    const bidsEl = document.getElementById('obBookBids');
    if (!asksEl || !bidsEl) return;

    const asks = genOrderBookSide(midPrice, true,  14);
    const bids = genOrderBookSide(midPrice, false, 14);
    const maxTotal = Math.max(asks[asks.length - 1]?.total || 1, bids[bids.length - 1]?.total || 1);

    asksEl.innerHTML = asks.slice().reverse().map(r => {
      const depthPct = (r.total / maxTotal * 100).toFixed(1);
      return `<div class="ob-row ask" style="--w:${depthPct}%">
        <span class="ob-cell-price ask">${r.price.toFixed(tickers[activeCoin]?.decimals || 1).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</span>
        <span class="ob-cell-size">${r.size.toFixed(5)}</span>
        <span class="ob-cell-total">${r.total.toFixed(5)}</span>
      </div>`;
    }).join('');

    bidsEl.innerHTML = bids.map(r => {
      const depthPct = (r.total / maxTotal * 100).toFixed(1);
      return `<div class="ob-row bid" style="--w:${depthPct}%">
        <span class="ob-cell-price bid">${r.price.toFixed(tickers[activeCoin]?.decimals || 1).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</span>
        <span class="ob-cell-size">${r.size.toFixed(5)}</span>
        <span class="ob-cell-total">${r.total.toFixed(5)}</span>
      </div>`;
    }).join('');

    const spread = asks[0]?.price - bids[0]?.price;
    const spreadPct = spread ? (spread / midPrice * 100).toFixed(3) : '0.000';
    const midEl = document.getElementById('obMidPrice');
    if (midEl) midEl.textContent = midPrice.toFixed(tickers[activeCoin]?.decimals || 1).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const spAbs = document.getElementById('obSpreadAbs');
    if (spAbs) spAbs.textContent = spread ? spread.toFixed(tickers[activeCoin]?.decimals || 1) : '—';
    const spPct = document.getElementById('obSpreadPct');
    if (spPct) spPct.textContent = `Spread: ${spreadPct}%`;
  }

  function initOrderBook() {
    renderOrderBook();
    setInterval(() => {
      const coin = activeCoin;
      const t = tickers[coin];
      if (t) midPrice = t.price;
      renderOrderBook();
      updatePanelPrices();
    }, 900);
  }

  /* ══════════════════════════════════════════════════════
     LIVE PRICES & TICKER
  ══════════════════════════════════════════════════════ */
  function initTicker() { updateTickerDOM(); }

  function updateTickerDOM() {
    Object.entries(tickers).forEach(([sym, t]) => {
      const prEl = document.getElementById(`tp-${sym}`);
      const chEl = document.getElementById(`tc-${sym}`);
      if (prEl) prEl.textContent = fmtPrice(t.price, sym);
      if (chEl) {
        chEl.textContent = (t.change >= 0 ? '+' : '') + t.change.toFixed(2) + '%';
        chEl.className = 'ticker-chg ' + (t.change >= 0 ? 'positive' : 'negative');
      }
    });
  }

  function fmtPrice(p, sym) {
    const dec = tickers[sym]?.decimals ?? 2;
    return p.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function startLivePrices() {
    setInterval(() => {
      Object.keys(tickers).forEach(sym => {
        const t = tickers[sym];
        const cfg = window.COIN_CONFIGS?.[sym];
        const vol = cfg ? cfg.volatility * 0.006 : 0.08;
        t.price += (Math.random() - 0.5) * vol * 10 + t.dir * vol * 0.5;
        if (cfg) t.price = Math.max(cfg.minPrice, Math.min(cfg.maxPrice, t.price));
        t.change += (Math.random() - 0.5) * 0.05;
      });
      updateTickerDOM();
    }, 1200);
  }

  function updatePanelPrices() {
    const t = tickers[activeCoin] || tickers.BTC;
    const dec = t.decimals;
    const fmt2 = v => v.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    const markEl  = document.getElementById('markPrice');
    const idxEl   = document.getElementById('indexPrice');
    const tagEl   = document.getElementById('currentPriceTag');
    const lpInput = document.getElementById('limitPriceInput');
    const odLP    = document.getElementById('odLimitPrice');

    if (markEl)  markEl.textContent  = fmt2(t.price - (t.price * 0.00002));
    if (idxEl)   idxEl.textContent   = fmt2(t.price + (t.price * 0.00001));
    if (tagEl)   tagEl.textContent   = fmt2(t.price);
    if (lpInput && !lpInput.dataset.userEdited) lpInput.value = fmt2(t.price - getOffset(activeCoin));
    if (odLP)    odLP.textContent    = fmt2(t.price - getOffset(activeCoin));

    const distEl = document.getElementById('distFromMid');
    const avgEl  = document.getElementById('avgPrice');
    if (distEl) distEl.textContent = (Math.random() * 0.1 + 0.05).toFixed(4) + '%';
    if (avgEl)  avgEl.textContent  = fmt2(t.price - Math.random() * 40 - 20);

    // Update available balance display
    const availEl = document.querySelector('.tp-avail-val');
    if (availEl && demo.active) {
      availEl.textContent = `$${demo.balance.toFixed(2)} USDC`;
    }
  }

  /* ══════════════════════════════════════════════════════
     BLOCK COUNTER
  ══════════════════════════════════════════════════════ */
  function initBlockCounter() {
    const el = document.getElementById('blockNum');
    if (!el) return;
    let num = 258350394;
    setInterval(() => {
      num += Math.floor(Math.random() * 3) + 1;
      el.textContent = num.toLocaleString();
    }, 3000);
  }

  /* ══════════════════════════════════════════════════════
     DEMO ACCOUNT — ACTIVATION
  ══════════════════════════════════════════════════════ */
  function activateDemo() {
    demo.active = true;
    demo.balance = DEMO_STARTING_BALANCE;
    demo.positions = [];
    demo.orderHistory = [];

    // Update status bar
    const sbRight = document.querySelector('.sb-right');
    if (sbRight) sbRight.innerHTML = `<span class="sb-demo-badge">🎮 DEMO MODE</span>`;

    // Update wallet button
    const walletBtn = document.getElementById('connectWalletBtn');
    if (walletBtn) {
      walletBtn.textContent = '🎮 Demo: $10,000';
      walletBtn.classList.add('demo-active');
      walletBtn.style.background = 'linear-gradient(135deg, #1E3A5F, #0D47A1)';
      walletBtn.style.border = '1px solid #2563EB';
    }

    // Replace connect-to-trade button with real trade button
    const ctaBtn = document.getElementById('connectToTradeBtn');
    if (ctaBtn) {
      ctaBtn.id = 'placeOrderBtn';
      ctaBtn.textContent = 'Buy / Long';
      ctaBtn.style.background = '#00C087';
      ctaBtn.style.boxShadow = '0 0 12px rgba(0,192,135,0.25)';
      ctaBtn.removeEventListener('click', ctaBtn._handler);
      ctaBtn.addEventListener('click', placeOrder);
    }

    // Update available balance
    const availEl = document.querySelector('.tp-avail-val');
    if (availEl) availEl.textContent = `$${demo.balance.toFixed(2)} USDC`;

    // Inject SL/TP fields
    injectSLTPFields();

    // Show bottom panel
    renderBottomPanel();
    switchBottomTab('btPos');

    showToast('🎮 Demo account activated! Balance: $10,000 USDC', 'success');
  }

  /* ══════════════════════════════════════════════════════
     SL / TP FIELDS INJECTION
  ══════════════════════════════════════════════════════ */
  function injectSLTPFields() {
    const toggleRow = document.getElementById('tpTogglesRow');
    if (!toggleRow || document.getElementById('slTpFields')) return;

    const fieldsHTML = `
      <div id="slTpFields" class="sl-tp-section" style="display:none;">
        <div class="tp-field-group">
          <label class="tp-field-lbl" for="tpPriceInput">
            <span style="color:#00C087;">▲</span> Take Profit (TP)
          </label>
          <div class="tp-field-wrap">
            <input type="number" id="tpPriceInput" class="tp-input" placeholder="Price" step="any" autocomplete="off" />
            <span class="tp-field-badge">USD</span>
          </div>
        </div>
        <div class="tp-field-group" style="margin-top:6px;">
          <label class="tp-field-lbl" for="slPriceInput">
            <span style="color:#F6465D;">▼</span> Stop Loss (SL)
          </label>
          <div class="tp-field-wrap">
            <input type="number" id="slPriceInput" class="tp-input" placeholder="Price" step="any" autocomplete="off" />
            <span class="tp-field-badge">USD</span>
          </div>
        </div>
      </div>`;

    toggleRow.insertAdjacentHTML('afterend', fieldsHTML);

    // Toggle SL/TP visibility
    const tpslToggle = toggleRow.querySelector('.tp-toggle-lbl');
    if (tpslToggle) {
      tpslToggle.style.cursor = 'pointer';
      tpslToggle.style.color = '#7C3AED';
      tpslToggle.addEventListener('click', () => {
        const fields = document.getElementById('slTpFields');
        if (fields) {
          const visible = fields.style.display !== 'none';
          fields.style.display = visible ? 'none' : 'block';
          tpslToggle.style.color = visible ? '#7C3AED' : '#A78BFA';
        }
      });
    }

    // Live update chart lines when SL/TP inputs change
    document.getElementById('tpPriceInput')?.addEventListener('input', updateChartOverlay);
    document.getElementById('slPriceInput')?.addEventListener('input', updateChartOverlay);
  }

  function updateChartOverlay() {
    if (!chart) return;
    const tp = parseFloat(document.getElementById('tpPriceInput')?.value);
    const sl = parseFloat(document.getElementById('slPriceInput')?.value);
    const lp = parseFloat(document.getElementById('limitPriceInput')?.value?.replace(/,/g, ''));
    chart.setOverlayLines(
      !isNaN(sl) ? sl : null,
      !isNaN(tp) ? tp : null,
      !isNaN(lp) ? lp : null
    );
  }

  /* ══════════════════════════════════════════════════════
     PLACE ORDER
  ══════════════════════════════════════════════════════ */
  function placeOrder() {
    if (!demo.active) return activateDemo();
    if (!TRADEABLE.includes(activeCoin)) {
      showToast(`${activeCoin} not available for demo trading. Use BTC, ETH, or HYPE.`, 'warn');
      return;
    }

    // Determine side from active button
    const buyBtn  = document.getElementById('buyLongBtn');
    const sellBtn = document.getElementById('sellShortBtn');
    const side = sellBtn?.classList.contains('sell-active') ? 'SELL' : 'BUY';

    // Get amount
    const amtRaw = parseFloat(document.getElementById('amountInput')?.value?.replace(/,/g, '') || '0');
    if (!amtRaw || amtRaw <= 0) {
      showToast('Enter a valid trade amount', 'warn');
      return;
    }
    if (amtRaw > demo.balance) {
      showToast(`Insufficient balance. Available: $${demo.balance.toFixed(2)}`, 'error');
      return;
    }

    const currentPrice = tickers[activeCoin].price;

    // Get SL / TP
    const tpInput = document.getElementById('tpPriceInput');
    const slInput = document.getElementById('slPriceInput');
    const tp = tpInput && tpInput.value ? parseFloat(tpInput.value) : null;
    const sl = slInput && slInput.value ? parseFloat(slInput.value) : null;

    // Validate SL/TP direction
    if (sl !== null && side === 'BUY'  && sl >= currentPrice) { showToast('SL must be below entry price for LONG', 'error'); return; }
    if (sl !== null && side === 'SELL' && sl <= currentPrice) { showToast('SL must be above entry price for SHORT', 'error'); return; }
    if (tp !== null && side === 'BUY'  && tp <= currentPrice) { showToast('TP must be above entry price for LONG', 'error'); return; }
    if (tp !== null && side === 'SELL' && tp >= currentPrice) { showToast('TP must be below entry price for SHORT', 'error'); return; }

    // Calculate quantity (position notional / entry price)
    const notional = amtRaw;
    const quantity = +(notional / currentPrice).toFixed(6);

    // Deduct from balance
    demo.balance -= notional;

    const pos = {
      id: demo.nextId++,
      symbol: activeCoin,
      side,
      entryPrice: +currentPrice.toFixed(tickers[activeCoin].decimals),
      quantity,
      notional,
      sl,
      tp,
      openTime: Date.now(),
      pnl: 0,
      pnlPct: 0,
      status: 'open'
    };

    demo.positions.push(pos);

    // Set chart overlay
    if (chart) {
      chart.setOverlayLines(sl, tp, pos.entryPrice);
    }

    // Reset SL/TP fields
    if (tpInput) tpInput.value = '';
    if (slInput) slInput.value = '';
    document.getElementById('amountInput').value = '0.00';
    document.getElementById('pctSlider').value = 0;

    renderBottomPanel();
    switchBottomTab('btPos');
    updateDemoBalance();
    showToast(`✅ ${side} ${quantity.toFixed(6)} ${activeCoin} @ $${fmtPrice(pos.entryPrice, activeCoin)}`, 'success');
  }

  /* ══════════════════════════════════════════════════════
     CLOSE POSITION
  ══════════════════════════════════════════════════════ */
  function closePosition(id, reason = 'Manual') {
    const idx = demo.positions.findIndex(p => p.id === id);
    if (idx === -1) return;

    const pos = demo.positions[idx];
    const currentPrice = tickers[pos.symbol]?.price || pos.entryPrice;
    const pnl = calcPnl(pos, currentPrice);

    // Return notional + PnL to balance
    demo.balance += pos.notional + pnl;

    // Move to history
    pos.closePrice = currentPrice;
    pos.pnl = pnl;
    pos.pnlPct = ((pnl / pos.notional) * 100).toFixed(2);
    pos.closeTime = Date.now();
    pos.closeReason = reason;
    pos.status = 'closed';

    demo.orderHistory.unshift({ ...pos });
    demo.positions.splice(idx, 1);

    // Clear chart overlay if closing current coin's position
    if (pos.symbol === activeCoin && chart) {
      const stillHasPos = demo.positions.some(p => p.symbol === activeCoin);
      if (!stillHasPos) chart.clearOverlayLines();
    }

    renderBottomPanel();
    updateDemoBalance();

    const sign = pnl >= 0 ? '+' : '';
    const color = pnl >= 0 ? '🟢' : '🔴';
    showToast(`${color} Position closed [${reason}] PnL: ${sign}$${pnl.toFixed(2)} (${sign}${pos.pnlPct}%)`, pnl >= 0 ? 'success' : 'error');
  }

  /* ══════════════════════════════════════════════════════
     PnL CALCULATION
  ══════════════════════════════════════════════════════ */
  function calcPnl(pos, currentPrice) {
    const diff = pos.side === 'BUY'
      ? currentPrice - pos.entryPrice
      : pos.entryPrice - currentPrice;
    return +(diff * pos.quantity).toFixed(2);
  }

  /* ══════════════════════════════════════════════════════
     SL / TP CHECKER (runs on every price tick)
  ══════════════════════════════════════════════════════ */
  function checkSLTP() {
    if (!demo.active || demo.positions.length === 0) return;

    const toClose = [];
    demo.positions.forEach(pos => {
      const price = tickers[pos.symbol]?.price;
      if (!price) return;

      let triggered = null;
      if (pos.sl !== null) {
        if (pos.side === 'BUY'  && price <= pos.sl) triggered = 'Stop Loss';
        if (pos.side === 'SELL' && price >= pos.sl) triggered = 'Stop Loss';
      }
      if (pos.tp !== null && !triggered) {
        if (pos.side === 'BUY'  && price >= pos.tp) triggered = 'Take Profit';
        if (pos.side === 'SELL' && price <= pos.tp) triggered = 'Take Profit';
      }
      if (triggered) toClose.push({ id: pos.id, reason: triggered });
    });

    toClose.forEach(({ id, reason }) => closePosition(id, reason));

    // Also update live PnL for all positions
    if (demo.positions.length > 0) updateLivePnL();
  }

  function updateLivePnL() {
    demo.positions.forEach(pos => {
      const price = tickers[pos.symbol]?.price || pos.entryPrice;
      pos.pnl = calcPnl(pos, price);
      pos.pnlPct = +((pos.pnl / pos.notional) * 100).toFixed(2);
    });
    updatePositionsTablePnL();
  }

  setInterval(() => {
    if (demo.active) updateLivePnL();
  }, 800);

  /* ══════════════════════════════════════════════════════
     UPDATE DEMO BALANCE DISPLAY
  ══════════════════════════════════════════════════════ */
  function updateDemoBalance() {
    const walletBtn = document.getElementById('connectWalletBtn');
    if (walletBtn && demo.active) {
      walletBtn.textContent = `🎮 $${demo.balance.toFixed(2)}`;
    }
    const availEl = document.querySelector('.tp-avail-val');
    if (availEl && demo.active) {
      availEl.textContent = `$${demo.balance.toFixed(2)} USDC`;
    }
  }

  /* ══════════════════════════════════════════════════════
     BOTTOM PANEL RENDERING
  ══════════════════════════════════════════════════════ */
  let activeBottomTab = 'btPos';

  function renderBottomPanel() {
    const content = document.getElementById('bottomContent');
    if (!content) return;

    if (!demo.active) {
      content.innerHTML = `<p class="bottom-empty">Please <a href="#" class="bottom-connect-link" id="bottomConnectLink">activate demo mode</a> to start trading.</p>`;
      document.getElementById('bottomConnectLink')?.addEventListener('click', (e) => {
        e.preventDefault(); activateDemo();
      });
      return;
    }

    switch (activeBottomTab) {
      case 'btPos':     renderPositionsTable(content);   break;
      case 'btAssets':  renderAssetsPanel(content);      break;
      case 'btOrders':  renderOpenOrdersPanel(content);  break;
      case 'btHistory': renderHistoryPanel(content);     break;
      default:
        content.innerHTML = `<p class="bottom-empty">No data</p>`;
    }
  }

  function switchBottomTab(tabId) {
    activeBottomTab = tabId;
    document.querySelectorAll('.bottom-tab').forEach(t => t.classList.remove('bottom-tab-active'));
    document.getElementById(tabId)?.classList.add('bottom-tab-active');
    renderBottomPanel();
  }

  function renderPositionsTable(container) {
    if (demo.positions.length === 0) {
      container.innerHTML = `
        <div class="bottom-empty-state">
          <div class="bem-icon">📊</div>
          <div class="bem-text">No open positions</div>
          <div class="bem-sub">Place a trade to see it here</div>
        </div>`;
      return;
    }

    const rows = demo.positions.map(pos => {
      const price  = tickers[pos.symbol]?.price || pos.entryPrice;
      const pnl    = calcPnl(pos, price);
      const pnlPct = ((pnl / pos.notional) * 100).toFixed(2);
      const pnlClass = pnl >= 0 ? 'pnl-positive' : 'pnl-negative';
      const sideClass = pos.side === 'BUY' ? 'side-buy' : 'side-sell';
      const dec = tickers[pos.symbol]?.decimals || 2;

      return `<tr class="position-row">
        <td><span class="pos-symbol">${pos.symbol}</span></td>
        <td><span class="pos-side ${sideClass}">${pos.side === 'BUY' ? '▲ LONG' : '▼ SHORT'}</span></td>
        <td class="mono">${pos.entryPrice.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>
        <td class="mono" id="cur-${pos.id}">${price.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>
        <td class="${pnlClass} mono" id="pnl-${pos.id}">${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)} <span class="pnl-pct">(${pnl >= 0 ? '+' : ''}${pnlPct}%)</span></td>
        <td class="mono">${pos.sl !== null ? pos.sl.toFixed(dec) : '—'}</td>
        <td class="mono">${pos.tp !== null ? pos.tp.toFixed(dec) : '—'}</td>
        <td><span class="mono notional-val">$${pos.notional.toFixed(2)}</span></td>
        <td><button class="close-pos-btn" onclick="window._lighterApp.closePos(${pos.id})">✕ Close</button></td>
      </tr>`;
    }).join('');

    container.innerHTML = `
      <div class="positions-table-wrap">
        <table class="positions-table">
          <thead>
            <tr>
              <th>Symbol</th><th>Side</th><th>Entry</th><th>Current</th>
              <th>PnL</th><th>SL</th><th>TP</th><th>Size</th><th>Action</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="pos-summary-bar">
          <span class="pos-sum-label">Total PnL:</span>
          <span class="pos-sum-val ${totalPnl() >= 0 ? 'pnl-positive' : 'pnl-negative'}" id="totalPnlDisplay">
            ${totalPnl() >= 0 ? '+' : ''}$${totalPnl().toFixed(2)}
          </span>
          <span class="pos-sum-label" style="margin-left:24px">Balance:</span>
          <span class="pos-sum-val">$${demo.balance.toFixed(2)} USDC</span>
        </div>
      </div>`;
  }

  function totalPnl() {
    return demo.positions.reduce((sum, pos) => {
      const price = tickers[pos.symbol]?.price || pos.entryPrice;
      return sum + calcPnl(pos, price);
    }, 0);
  }

  function updatePositionsTablePnL() {
    demo.positions.forEach(pos => {
      const price = tickers[pos.symbol]?.price || pos.entryPrice;
      const pnl   = calcPnl(pos, price);
      const pnlPct = ((pnl / pos.notional) * 100).toFixed(2);
      const dec   = tickers[pos.symbol]?.decimals || 2;

      const curEl = document.getElementById(`cur-${pos.id}`);
      const pnlEl = document.getElementById(`pnl-${pos.id}`);
      if (curEl) curEl.textContent = price.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      if (pnlEl) {
        pnlEl.textContent = `${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)} (${pnl >= 0 ? '+' : ''}${pnlPct}%)`;
        pnlEl.className   = `${pnl >= 0 ? 'pnl-positive' : 'pnl-negative'} mono`;
      }
    });

    const tpnlEl = document.getElementById('totalPnlDisplay');
    if (tpnlEl) {
      const tp = totalPnl();
      tpnlEl.textContent = `${tp >= 0 ? '+' : ''}$${tp.toFixed(2)}`;
      tpnlEl.className = `pos-sum-val ${tp >= 0 ? 'pnl-positive' : 'pnl-negative'}`;
    }
  }

  function renderAssetsPanel(container) {
    const totalPnlVal = demo.positions.reduce((s, p) => {
      const price = tickers[p.symbol]?.price || p.entryPrice;
      return s + calcPnl(p, price);
    }, 0);
    const totalNotional = demo.positions.reduce((s, p) => s + p.notional, 0);
    const equity = demo.balance + totalNotional + totalPnlVal;

    container.innerHTML = `
      <div class="assets-panel">
        <div class="asset-card">
          <div class="asset-card-label">Available Balance</div>
          <div class="asset-card-value">$${demo.balance.toFixed(2)}</div>
          <div class="asset-card-sub">USDC</div>
        </div>
        <div class="asset-card">
          <div class="asset-card-label">In Positions</div>
          <div class="asset-card-value">$${totalNotional.toFixed(2)}</div>
          <div class="asset-card-sub">${demo.positions.length} open</div>
        </div>
        <div class="asset-card">
          <div class="asset-card-label">Unrealized PnL</div>
          <div class="asset-card-value ${totalPnlVal >= 0 ? 'pnl-positive' : 'pnl-negative'}">${totalPnlVal >= 0 ? '+' : ''}$${totalPnlVal.toFixed(2)}</div>
          <div class="asset-card-sub">${totalPnlVal >= 0 ? '↑' : '↓'} Total</div>
        </div>
        <div class="asset-card">
          <div class="asset-card-label">Total Equity</div>
          <div class="asset-card-value" style="color:#A78BFA">$${equity.toFixed(2)}</div>
          <div class="asset-card-sub">vs $${DEMO_STARTING_BALANCE.toFixed(2)} start</div>
        </div>
      </div>`;
  }

  function renderOpenOrdersPanel(container) {
    container.innerHTML = `<p class="bottom-empty">No pending orders. Market orders execute immediately.</p>`;
  }

  function renderHistoryPanel(container) {
    if (demo.orderHistory.length === 0) {
      container.innerHTML = `<div class="bottom-empty-state"><div class="bem-icon">📋</div><div class="bem-text">No trade history yet</div></div>`;
      return;
    }

    const rows = demo.orderHistory.map(pos => {
      const pnlClass = +pos.pnl >= 0 ? 'pnl-positive' : 'pnl-negative';
      const sideClass = pos.side === 'BUY' ? 'side-buy' : 'side-sell';
      const dec = tickers[pos.symbol]?.decimals || 2;
      const openDt = new Date(pos.openTime).toLocaleTimeString();
      const closeDt = new Date(pos.closeTime).toLocaleTimeString();

      return `<tr class="position-row">
        <td><span class="pos-symbol">${pos.symbol}</span></td>
        <td><span class="pos-side ${sideClass}">${pos.side === 'BUY' ? '▲ LONG' : '▼ SHORT'}</span></td>
        <td class="mono">${pos.entryPrice.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>
        <td class="mono">${(pos.closePrice||0).toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>
        <td class="${pnlClass} mono">${pos.pnl >= 0 ? '+' : ''}$${(+pos.pnl).toFixed(2)} (${pos.pnl >= 0 ? '+' : ''}${pos.pnlPct}%)</td>
        <td class="mono">$${pos.notional.toFixed(2)}</td>
        <td><span class="close-reason-badge">${pos.closeReason || 'Manual'}</span></td>
        <td class="mono dim-text">${closeDt}</td>
      </tr>`;
    }).join('');

    const realized = demo.orderHistory.reduce((s, p) => s + (+p.pnl), 0);

    container.innerHTML = `
      <div class="positions-table-wrap">
        <table class="positions-table">
          <thead>
            <tr>
              <th>Symbol</th><th>Side</th><th>Entry</th><th>Close</th>
              <th>PnL</th><th>Size</th><th>Reason</th><th>Closed At</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="pos-summary-bar">
          <span class="pos-sum-label">Realized PnL:</span>
          <span class="pos-sum-val ${realized >= 0 ? 'pnl-positive' : 'pnl-negative'}">
            ${realized >= 0 ? '+' : ''}$${realized.toFixed(2)}
          </span>
          <span class="pos-sum-label" style="margin-left:24px">${demo.orderHistory.length} trades</span>
        </div>
      </div>`;
  }

  /* ══════════════════════════════════════════════════════
     INTERACTIONS
  ══════════════════════════════════════════════════════ */
  function initInteractions() {
    // Timeframe buttons
    document.querySelectorAll('.tf-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tf-btn').forEach(b => b.classList.remove('tf-active'));
        btn.classList.add('tf-active');
        if (chart) chart.setTimeframe(btn.textContent.trim());
      });
    });
    document.getElementById('tf1m')?.classList.add('tf-active');

    // Chart view tabs
    document.querySelectorAll('.view-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.view-tab').forEach(b => b.classList.remove('view-tab-active'));
        btn.classList.add('view-tab-active');
      });
    });

    // Order book tabs
    document.querySelectorAll('.ob-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.ob-tab').forEach(t => t.classList.remove('ob-tab-active'));
        tab.classList.add('ob-tab-active');
      });
    });

    // OB sub tabs
    document.querySelectorAll('.ob-sub-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.ob-sub-tab').forEach(t => t.classList.remove('ob-sub-active'));
        tab.classList.add('ob-sub-active');
      });
    });

    // OB view buttons
    document.querySelectorAll('.ob-view').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.ob-view').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const asksWrap = document.getElementById('obAsksWrap');
        const bidsWrap = document.getElementById('obBidsWrap');
        if (btn.id === 'obViewSell') {
          if (asksWrap) asksWrap.style.display = '';
          if (bidsWrap) bidsWrap.style.display = 'none';
        } else if (btn.id === 'obViewBuy') {
          if (asksWrap) asksWrap.style.display = 'none';
          if (bidsWrap) bidsWrap.style.display = '';
        } else {
          if (asksWrap) asksWrap.style.display = '';
          if (bidsWrap) bidsWrap.style.display = '';
        }
      });
    });

    // Buy / Sell side toggle
    const buyBtn  = document.getElementById('buyLongBtn');
    const sellBtn = document.getElementById('sellShortBtn');
    const placeBtn = () => document.getElementById('placeOrderBtn') || document.getElementById('connectToTradeBtn');

    buyBtn?.addEventListener('click', () => {
      buyBtn.classList.add('buy-active');
      sellBtn.classList.remove('sell-active');
      const btn = placeBtn();
      if (btn) { btn.textContent = 'Buy / Long'; btn.style.background = '#00C087'; btn.style.boxShadow = '0 0 12px rgba(0,192,135,0.25)'; }
    });
    sellBtn?.addEventListener('click', () => {
      sellBtn.classList.add('sell-active');
      buyBtn.classList.remove('buy-active');
      const btn = placeBtn();
      if (btn) { btn.textContent = 'Sell / Short'; btn.style.background = '#F6465D'; btn.style.boxShadow = '0 0 12px rgba(246,70,93,0.25)'; }
    });

    // Percentage slider
    const slider = document.getElementById('pctSlider');
    slider?.addEventListener('input', () => {
      const pct = slider.value / 100;
      const available = demo.active ? demo.balance : 1000;
      const amtEl = document.getElementById('amountInput');
      if (amtEl) amtEl.value = (pct * available).toFixed(2);
      document.querySelectorAll('.tp-sdot').forEach(dot => {
        const dotPct = parseInt(dot.dataset.pct);
        dot.style.background = dotPct <= slider.value ? 'var(--c-blue)' : 'var(--c-border2)';
      });
    });

    // Limit price tracking
    const lpInput = document.getElementById('limitPriceInput');
    lpInput?.addEventListener('input', () => {
      lpInput.dataset.userEdited = '1';
      updateChartOverlay();
    });

    // Trading panel tabs
    document.querySelectorAll('.tp-ot').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tp-ot').forEach(t => t.classList.remove('tp-ot-active'));
        tab.classList.add('tp-ot-active');
      });
    });

    // Bottom tabs
    document.querySelectorAll('.bottom-tab').forEach(tab => {
      tab.addEventListener('click', () => switchBottomTab(tab.id));
    });

    // Drawing tools
    document.querySelectorAll('.dtool').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.dtool').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Ticker item click → switch coin
    document.querySelectorAll('.ticker-item').forEach(item => {
      item.addEventListener('click', () => {
        const pair = item.dataset.pair;
        if (pair) switchCoin(pair);
      });
    });

    // Notification close
    document.getElementById('notifClose')?.addEventListener('click', dismissNotif);
    document.getElementById('gotItBtn')?.addEventListener('click', dismissNotif);

    // Connect wallet → activate demo
    document.getElementById('connectWalletBtn')?.addEventListener('click', () => {
      if (!demo.active) activateDemo();
    });
    document.getElementById('connectToTradeBtn')?.addEventListener('click', () => {
      if (!demo.active) activateDemo();
      else placeOrder();
    });
  }

  /* ══════════════════════════════════════════════════════
     TOAST NOTIFICATIONS
  ══════════════════════════════════════════════════════ */
  function showToast(message, type = 'info') {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.style.cssText = `
        position:fixed; bottom:60px; right:20px; z-index:9999;
        display:flex; flex-direction:column; gap:8px; pointer-events:none;`;
      document.body.appendChild(container);
    }

    const colors = { success:'#00C087', error:'#F6465D', warn:'#F59E0B', info:'#3B82F6' };
    const toast = document.createElement('div');
    toast.style.cssText = `
      background:#111827; border:1px solid ${colors[type] || '#374151'};
      border-left:3px solid ${colors[type] || '#3B82F6'};
      color:#E5E7EB; padding:10px 16px; border-radius:6px;
      font-size:12px; font-family:Inter,sans-serif;
      max-width:340px; pointer-events:all;
      animation:toastIn 0.25s ease; line-height:1.5;
      box-shadow: 0 4px 20px rgba(0,0,0,0.5);`;
    toast.textContent = message;

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      toast.style.transition = 'all 0.2s';
      setTimeout(() => toast.remove(), 200);
    }, 4000);
  }

  // Add toast animation
  if (!document.getElementById('toastStyle')) {
    const style = document.createElement('style');
    style.id = 'toastStyle';
    style.textContent = `@keyframes toastIn { from { opacity:0; transform:translateX(20px); } to { opacity:1; transform:translateX(0); } }`;
    document.head.appendChild(style);
  }

  /* ══════════════════════════════════════════════════════
     NOTIFICATION POPUP
  ══════════════════════════════════════════════════════ */
  function animateNotification() {
    const popup = document.getElementById('notifPopup');
    if (!popup) return;
    setTimeout(() => { if (popup) dismissNotif(); }, 8000);
  }

  function dismissNotif() {
    const popup = document.getElementById('notifPopup');
    if (!popup) return;
    popup.style.transition = 'opacity 0.2s, transform 0.2s';
    popup.style.opacity    = '0';
    popup.style.transform  = 'translateY(8px)';
    setTimeout(() => { popup.style.display = 'none'; }, 220);
  }

  /* ══════════════════════════════════════════════════════
     UTILITY
  ══════════════════════════════════════════════════════ */
  function fmt(n) {
    return n.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // Public API
  window._lighterApp = {
    tickers,
    midPrice:   () => midPrice,
    demo,
    closePos:   (id) => closePosition(id),
    switchCoin,
    activateDemo,
    onPriceTick: null
  };

  console.log('%c⬡ Lighter Demo Exchange loaded', 'color:#00C087;font-weight:bold;font-size:12px');
  console.log('%c BTC | ETH | HYPE trading available', 'color:#6B7280;font-size:11px');

})();
