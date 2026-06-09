/**
 * Lighter Exchange — App Logic
 * Order book simulation, live prices, UI interactions
 */

'use strict';

(function () {

  /* ══════════════════════════════════════════════════════
     CONSTANTS & STATE
  ══════════════════════════════════════════════════════ */
  const BASE_PRICE = 61304;
  let midPrice = BASE_PRICE;

  /* ══════════════════════════════════════════════════════
     INIT CHART
  ══════════════════════════════════════════════════════ */
  let chart;
  document.addEventListener('DOMContentLoaded', () => {
    chart = new LighterChart('mainChart');
    initOrderBook();
    initTicker();
    initInteractions();
    startLivePrices();
    initBlockCounter();
    animateNotification();
  });

  /* ══════════════════════════════════════════════════════
     ORDER BOOK
  ══════════════════════════════════════════════════════ */
  function genOrderBookSide(basePrice, isAsk, count) {
    const rows = [];
    let cumTotal = 0;
    let price = basePrice;
    for (let i = 0; i < count; i++) {
      const step = (Math.random() * 0.5 + 0.1);
      price = isAsk ? price + step : price - step;
      const size = +(Math.random() * 2.5 + 0.01).toFixed(5);
      cumTotal += size;
      rows.push({
        price: +price.toFixed(1),
        size:  +size.toFixed(5),
        total: +cumTotal.toFixed(5)
      });
    }
    return rows;
  }

  function renderOrderBook() {
    const asksEl = document.getElementById('obBookAsks');
    const bidsEl = document.getElementById('obBookBids');
    if (!asksEl || !bidsEl) return;

    const asks = genOrderBookSide(midPrice, true,  14);
    const bids = genOrderBookSide(midPrice, false, 14);

    const maxTotal = Math.max(
      asks[asks.length - 1]?.total || 1,
      bids[bids.length - 1]?.total || 1
    );

    // Build asks HTML (displayed bottom-to-top)
    asksEl.innerHTML = asks.slice().reverse().map(r => {
      const depthPct = (r.total / maxTotal * 100).toFixed(1);
      return `<div class="ob-row ask" style="--w:${depthPct}%">
        <span class="ob-cell-price ask">${fmt(r.price)}</span>
        <span class="ob-cell-size">${r.size.toFixed(5)}</span>
        <span class="ob-cell-total">${r.total.toFixed(5)}</span>
      </div>`;
    }).join('');

    // Build bids HTML
    bidsEl.innerHTML = bids.map(r => {
      const depthPct = (r.total / maxTotal * 100).toFixed(1);
      return `<div class="ob-row bid" style="--w:${depthPct}%">
        <span class="ob-cell-price bid">${fmt(r.price)}</span>
        <span class="ob-cell-size">${r.size.toFixed(5)}</span>
        <span class="ob-cell-total">${r.total.toFixed(5)}</span>
      </div>`;
    }).join('');

    // Update mid/spread
    const spread = asks[0]?.price - bids[0]?.price;
    const spreadPct = spread ? (spread / midPrice * 100).toFixed(3) : '0.000';
    const midEl = document.getElementById('obMidPrice');
    if (midEl) midEl.textContent = fmt(Math.round(midPrice));
    const spAbs = document.getElementById('obSpreadAbs');
    if (spAbs) spAbs.textContent = spread ? spread.toFixed(1) : '—';
    const spPct = document.getElementById('obSpreadPct');
    if (spPct) spPct.textContent = `Spread: ${spreadPct}%`;
  }

  function initOrderBook() {
    renderOrderBook();
    setInterval(() => {
      midPrice += (Math.random() - 0.499) * 8;
      midPrice = Math.max(60900, Math.min(62700, midPrice));
      renderOrderBook();
      updatePanelPrices();
    }, 900);
  }

  /* ══════════════════════════════════════════════════════
     LIVE PRICES & TICKER
  ══════════════════════════════════════════════════════ */
  const tickers = {
    BTC:  { price: 61312.8, change: -3.07, vol: 743, dir: 1 },
    LIT:  { price: 1.5481,  change: -1.34, vol: 12,  dir: -1 },
    XAG:  { price: 65.9316, change: -4.11, vol: 88,  dir: -1 },
    ETH:  { price: 1640.93, change: -2.97, vol: 218, dir: -1 },
    ZTC:  { price: 464.168, change: 4.21,  vol: 34,  dir: 1 },
    HYPE: { price: 58.8181, change: -7.66, vol: 95,  dir: -1 }
  };

  function initTicker() {
    updateTickerDOM();
  }

  function updateTickerDOM() {
    Object.entries(tickers).forEach(([sym, t]) => {
      const prEl = document.getElementById(`tp-${sym}`);
      const chEl = document.getElementById(`tc-${sym}`);
      if (prEl) {
        prEl.textContent = formatTickerPrice(sym, t.price);
      }
      if (chEl) {
        chEl.textContent = (t.change >= 0 ? '+' : '') + t.change.toFixed(2) + '%';
        chEl.className = 'ticker-chg ' + (t.change >= 0 ? 'positive' : 'negative');
      }
    });
  }

  function formatTickerPrice(sym, p) {
    if (sym === 'BTC') return p.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (sym === 'ETH' || sym === 'ZTC') return p.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (sym === 'LIT') return p.toFixed(4);
    return p.toFixed(4);
  }

  function startLivePrices() {
    setInterval(() => {
      Object.keys(tickers).forEach(sym => {
        const t = tickers[sym];
        // Random walk with bias
        const volatility = sym === 'BTC' ? 25 : sym === 'ETH' ? 1.5 : 0.08;
        t.price += (Math.random() - 0.5) * volatility * 0.4 + t.dir * volatility * 0.02;
        t.price = Math.max(t.price * 0.995, t.price);
        t.change += (Math.random() - 0.5) * 0.05;
      });
      updateTickerDOM();
    }, 1200);
  }

  function updatePanelPrices() {
    const fmt2 = v => v.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const markEl  = document.getElementById('markPrice');
    const idxEl   = document.getElementById('indexPrice');
    const tagEl   = document.getElementById('currentPriceTag');
    const lpInput = document.getElementById('limitPriceInput');
    const odLP    = document.getElementById('odLimitPrice');

    if (markEl)  markEl.textContent  = fmt2(midPrice - 1.2);
    if (idxEl)   idxEl.textContent   = fmt2(midPrice + 0.8);
    if (tagEl)   tagEl.textContent   = fmt2(midPrice);
    if (lpInput && !lpInput.dataset.userEdited) lpInput.value = fmt2(midPrice - 50);
    if (odLP)    odLP.textContent    = fmt2(midPrice - 50);

    // Avg price / distance
    const distEl = document.getElementById('distFromMid');
    const avgEl  = document.getElementById('avgPrice');
    if (distEl) distEl.textContent = (Math.random() * 0.1 + 0.05).toFixed(4) + '%';
    if (avgEl)  avgEl.textContent  = fmt2(midPrice - Math.random() * 40 - 20);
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
    // Set default active
    const tf1m = document.getElementById('tf1m');
    if (tf1m) tf1m.classList.add('tf-active');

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

    // Buy / Sell
    const buyBtn  = document.getElementById('buyLongBtn');
    const sellBtn = document.getElementById('sellShortBtn');
    const ctaBtn  = document.getElementById('connectToTradeBtn');

    buyBtn?.addEventListener('click', () => {
      buyBtn.classList.add('buy-active');
      sellBtn.classList.remove('sell-active');
      if (ctaBtn) { ctaBtn.style.background = '#00C087'; ctaBtn.style.boxShadow = '0 0 10px rgba(0,192,135,0.2)'; }
    });
    sellBtn?.addEventListener('click', () => {
      sellBtn.classList.add('sell-active');
      buyBtn.classList.remove('buy-active');
      if (ctaBtn) { ctaBtn.style.background = '#F6465D'; ctaBtn.style.boxShadow = '0 0 10px rgba(246,70,93,0.2)'; }
    });

    // Slider
    const slider = document.getElementById('pctSlider');
    const amtEl  = document.getElementById('amountInput');
    slider?.addEventListener('input', () => {
      const pct = slider.value / 100;
      if (amtEl) amtEl.value = (pct * 0.85).toFixed(2);

      // Color active dots
      document.querySelectorAll('.tp-sdot').forEach(dot => {
        const dotPct = parseInt(dot.dataset.pct);
        dot.style.background = dotPct <= slider.value
          ? 'var(--c-blue)' : 'var(--c-border2)';
      });
    });

    // Limit price user edit tracking
    const lpInput = document.getElementById('limitPriceInput');
    lpInput?.addEventListener('input', () => { lpInput.dataset.userEdited = '1'; });

    // Trading panel tabs
    document.querySelectorAll('.tp-ot').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tp-ot').forEach(t => t.classList.remove('tp-ot-active'));
        tab.classList.add('tp-ot-active');
      });
    });

    // Bottom tabs
    document.querySelectorAll('.bottom-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.bottom-tab').forEach(t => t.classList.remove('bottom-tab-active'));
        tab.classList.add('bottom-tab-active');
      });
    });

    // Drawing tools
    document.querySelectorAll('.dtool').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.dtool').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Ticker item click
    document.querySelectorAll('.ticker-item').forEach(item => {
      item.addEventListener('click', () => {
        document.querySelectorAll('.ticker-item').forEach(t => t.classList.remove('ticker-active'));
        item.classList.add('ticker-active');
      });
    });

    // Notification close
    document.getElementById('notifClose')?.addEventListener('click', dismissNotif);
    document.getElementById('gotItBtn')?.addEventListener('click', dismissNotif);

    // Connect wallet buttons
    document.getElementById('connectWalletBtn')?.addEventListener('click', () => {
      alert('Wallet connection coming soon!');
    });
    document.getElementById('connectToTradeBtn')?.addEventListener('click', () => {
      alert('Please connect your wallet first.');
    });
    document.getElementById('bottomConnectLink')?.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('connectWalletBtn')?.click();
    });
  }

  /* ══════════════════════════════════════════════════════
     NOTIFICATION
  ══════════════════════════════════════════════════════ */
  function animateNotification() {
    const popup = document.getElementById('notifPopup');
    if (!popup) return;
    // Auto dismiss after 8s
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

  // Also expose for console debugging
  window._lighterApp = { tickers, midPrice: () => midPrice };

  console.log('%c⬡ Lighter Exchange UI loaded', 'color:#00C087;font-weight:bold;font-size:12px');

})();
