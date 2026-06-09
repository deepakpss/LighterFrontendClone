/**
 * Lighter Exchange — Professional Candlestick Chart Engine
 * Renders a realistic BTC/USD perpetual chart on <canvas>
 */

'use strict';

class LighterChart {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.container = this.canvas.parentElement;

    // Chart state
    this.candles = [];
    this.visibleCount = 90;
    this.crosshair = null;
    this.priceAxisEl = document.getElementById('priceAxis');
    this.timeAxisEl  = document.getElementById('timeAxis');
    this.currentPriceTag = document.getElementById('currentPriceTag');

    // Generate data and init
    this.generateRealisticBTCData();
    this.initEvents();
    this.resize();
  }

  /* ── Data generation ── */
  generateRealisticBTCData() {
    // Simulate a realistic BTC price action: pumps from ~61k to ~62.6k, then sells off to ~61k
    const points = [];
    let price = 61280;
    const now = Date.now();
    const interval = 60 * 1000; // 1 minute bars
    const totalBars = 300;

    // Price trajectory: starts flat, pumps, sells off sharply (like image)
    for (let i = 0; i < totalBars; i++) {
      const t = i / totalBars;
      let trend = 0;
      if (t < 0.2) trend = 1;                    // slow rise
      else if (t < 0.35) trend = 3;               // pump to peak
      else if (t < 0.55) trend = -0.5;            // slow drift
      else if (t < 0.7) trend = -5;               // sharp selloff
      else if (t < 0.85) trend = -2;              // continued fall
      else trend = 1;                             // slight recovery

      const noise = (Math.random() - 0.5) * 180;
      const open = price;
      price = Math.max(60900, Math.min(62700, price + trend * 30 + noise));
      const close = price;
      const range = Math.abs(close - open);
      const high = Math.max(open, close) + Math.random() * range * 0.6 + 20;
      const low  = Math.min(open, close) - Math.random() * range * 0.6 - 20;
      const vol  = 200 + Math.random() * 1500;

      points.push({
        time: now - (totalBars - i) * interval,
        open, high, low, close, vol
      });
    }
    this.candles = points;
  }

  /* ── Resize handler ── */
  resize() {
    const rect = this.container.getBoundingClientRect();
    // Canvas occupies area minus axes
    const W = rect.width - 62;
    const H = rect.height - 20;
    this.canvas.width  = W > 0 ? W : 800;
    this.canvas.height = H > 0 ? H : 400;
    this.W = this.canvas.width;
    this.H = this.canvas.height;
    this.rebuildAxes();
    this.render();
  }

  /* ── Build price / time axis DOM ── */
  rebuildAxes() {
    // Price axis
    if (this.priceAxisEl) {
      this.priceAxisEl.innerHTML = '';
      const { min, max } = this.getPriceRange();
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const p = max - (max - min) * (i / steps);
        const tick = document.createElement('div');
        tick.className = 'price-axis-tick';
        tick.textContent = p.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        this.priceAxisEl.appendChild(tick);
      }
    }

    // Time axis
    if (this.timeAxisEl) {
      this.timeAxisEl.innerHTML = '';
      const visible = this.candles.slice(-this.visibleCount);
      const step = Math.ceil(this.visibleCount / 8);
      visible.forEach((c, i) => {
        if (i % step === 0) {
          const d = new Date(c.time);
          const lbl = document.createElement('span');
          lbl.className = 'time-axis-label';
          lbl.textContent = d.getHours().toString().padStart(2,'0') + ':' +
                            d.getMinutes().toString().padStart(2,'0');
          this.timeAxisEl.appendChild(lbl);
        }
      });
    }
  }

  /* ── Price range ── */
  getPriceRange() {
    const visible = this.candles.slice(-this.visibleCount);
    let min = Infinity, max = -Infinity;
    visible.forEach(c => {
      if (c.low  < min) min = c.low;
      if (c.high > max) max = c.high;
    });
    const pad = (max - min) * 0.08;
    return { min: min - pad, max: max + pad, visible };
  }

  /* ── Y coordinate for price ── */
  priceToY(price, min, max) {
    return this.H - ((price - min) / (max - min)) * this.H;
  }

  /* ── Main render ── */
  render() {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const { min, max, visible } = this.getPriceRange();

    // Clear
    ctx.fillStyle = '#05070D';
    ctx.fillRect(0, 0, W, H);

    /* ── Grid lines ── */
    ctx.strokeStyle = '#0D1521';
    ctx.lineWidth = 0.5;
    // Horizontal
    const hGrid = 8;
    for (let i = 0; i <= hGrid; i++) {
      const y = (H / hGrid) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    // Vertical
    const vGrid = 12;
    for (let i = 0; i <= vGrid; i++) {
      const x = (W / vGrid) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    /* ── Volume bars (background) ── */
    const candleW = W / visible.length;
    const volMax = Math.max(...visible.map(c => c.vol));
    const volHeight = H * 0.10; // 10% of chart height

    visible.forEach((c, i) => {
      const x = i * candleW;
      const isGreen = c.close >= c.open;
      const volH = (c.vol / volMax) * volHeight;

      ctx.fillStyle = isGreen
        ? 'rgba(0,192,135,0.12)'
        : 'rgba(246,70,93,0.12)';
      ctx.fillRect(x + 1, H - volH, candleW - 2, volH);
    });

    /* ── Candles ── */
    const bodyPad = Math.max(1, candleW * 0.15);

    visible.forEach((c, i) => {
      const x = i * candleW + candleW / 2;
      const openY  = this.priceToY(c.open,  min, max);
      const closeY = this.priceToY(c.close, min, max);
      const highY  = this.priceToY(c.high,  min, max);
      const lowY   = this.priceToY(c.low,   min, max);
      const isGreen = c.close >= c.open;

      const green = '#00C087';
      const red   = '#F6465D';
      const color = isGreen ? green : red;

      // Wick
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.8;
      ctx.moveTo(x, highY);
      ctx.lineTo(x, lowY);
      ctx.stroke();

      // Body
      const bodyTop = Math.min(openY, closeY);
      const bodyH   = Math.max(1, Math.abs(closeY - openY));
      const bw = candleW - bodyPad * 2;
      ctx.fillStyle = color;
      ctx.fillRect(x - bw / 2, bodyTop, bw, bodyH);
    });

    /* ── Current price horizontal line ── */
    const last = visible[visible.length - 1];
    if (last) {
      const y = this.priceToY(last.close, min, max);

      // Dashed line
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(59,130,246,0.5)';
      ctx.lineWidth = 0.7;
      ctx.setLineDash([3, 4]);
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Update price tag position
      if (this.currentPriceTag) {
        const containerRect = this.container.getBoundingClientRect();
        const canvasTop = this.canvas.getBoundingClientRect().top - containerRect.top;
        this.currentPriceTag.style.top = (canvasTop + y) + 'px';
        this.currentPriceTag.textContent = last.close.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      }

      // Avg price indicator line (green dashed, slightly lower)
      const avgY = this.priceToY(last.close - 30, min, max);
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(0,192,135,0.4)';
      ctx.lineWidth = 0.7;
      ctx.setLineDash([3, 4]);
      ctx.moveTo(0, avgY);
      ctx.lineTo(W, avgY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Green price pill on avg line
      const pillW = 68;
      const pillX = W - pillW - 72;
      ctx.fillStyle = '#00C087';
      ctx.fillRect(pillX, avgY - 8, pillW, 16);
      ctx.fillStyle = '#001A11';
      ctx.font = '600 9px JetBrains Mono';
      ctx.textAlign = 'left';
      ctx.fillText((last.close - 30).toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ','), pillX + 4, avgY + 3.5);
    }

    /* ── Crosshair ── */
    if (this.crosshair) {
      const { x, y } = this.crosshair;
      ctx.strokeStyle = 'rgba(139,149,165,0.25)';
      ctx.lineWidth = 0.7;
      ctx.setLineDash([4, 4]);

      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x, H);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, y); ctx.lineTo(W, y);
      ctx.stroke();

      ctx.setLineDash([]);

      // Crosshair price label
      const hoverPrice = max - (y / H) * (max - min);
      ctx.fillStyle = '#1A2130';
      ctx.fillRect(W + 1, y - 8, 62, 16);
      ctx.fillStyle = '#C9D1D9';
      ctx.font = '9px JetBrains Mono';
      ctx.textAlign = 'right';
      ctx.fillText(
        hoverPrice.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ','),
        W + 58, y + 3
      );
    }
  }

  /* ── Events ── */
  initEvents() {
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.crosshair = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      this.render();
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.crosshair = null;
      this.render();
    });

    window.addEventListener('resize', () => this.resize());

    // Live candle update
    setInterval(() => {
      this.updateLastCandle();
      this.render();
    }, 800);
  }

  /* ── Live price simulation ── */
  updateLastCandle() {
    if (!this.candles.length) return;
    const last = this.candles[this.candles.length - 1];
    const delta = (Math.random() - 0.495) * 60;
    last.close = Math.max(60900, Math.min(62700, last.close + delta));
    last.high  = Math.max(last.high, last.close);
    last.low   = Math.min(last.low,  last.close);
    last.vol  += Math.random() * 50;

    // Occasionally add a new candle
    if (Math.random() < 0.025) {
      this.candles.push({
        time:  Date.now(),
        open:  last.close,
        high:  last.close + Math.random() * 80,
        low:   last.close - Math.random() * 80,
        close: last.close + (Math.random() - 0.5) * 100,
        vol:   200 + Math.random() * 800
      });
      if (this.candles.length > 350) this.candles.shift();
    }

    // Sync OHLC row
    const ohlcC = document.getElementById('ohlcC');
    const ohlcH = document.getElementById('ohlcH');
    const ohlcL = document.getElementById('ohlcL');
    if (ohlcC) ohlcC.textContent = last.close.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (ohlcH) ohlcH.textContent = last.high.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (ohlcL) ohlcL.textContent = last.low.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* ── Timeframe change (rebuild data) ── */
  setTimeframe(tf) {
    this.generateRealisticBTCData();
    this.rebuildAxes();
    this.render();
  }
}

// Export
window.LighterChart = LighterChart;
