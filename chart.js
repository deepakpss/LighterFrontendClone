/**
 * Lighter Exchange — Professional Multi-Coin Candlestick Chart Engine
 * Supports BTC, ETH, HYPE with per-symbol configs
 */

'use strict';

const COIN_CONFIGS = {
  BTC: {
    basePrice: 61280,
    minPrice: 60900,
    maxPrice: 63000,
    volatility: 180,
    trend: [1, 3, -0.5, -5, -2, 1],
    color: '#F7931A',
    decimals: 1
  },
  ETH: {
    basePrice: 1640,
    minPrice: 1580,
    maxPrice: 1720,
    volatility: 8,
    trend: [-1, 2, -0.3, -4, -1, 0.5],
    color: '#627EEA',
    decimals: 2
  },
  HYPE: {
    basePrice: 58.8,
    minPrice: 52,
    maxPrice: 65,
    volatility: 0.6,
    trend: [0.5, -2, 1, -3, 0.8, -0.5],
    color: '#3B82F6',
    decimals: 4
  }
};

class LighterChart {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.container = this.canvas.parentElement;

    this.currentSymbol = 'BTC';
    this.candles = [];
    this.visibleCount = 90;
    this.crosshair = null;
    this.priceAxisEl = document.getElementById('priceAxis');
    this.timeAxisEl  = document.getElementById('timeAxis');
    this.currentPriceTag = document.getElementById('currentPriceTag');

    // SL/TP line prices for rendering
    this.slPrice = null;
    this.tpPrice = null;
    this.entryPrice = null;

    this.generateData('BTC');
    this.initEvents();
    this.resize();
  }

  /* ── Switch symbol ── */
  switchSymbol(symbol) {
    this.currentSymbol = symbol;
    this.slPrice = null;
    this.tpPrice = null;
    this.entryPrice = null;
    this.generateData(symbol);
    this.rebuildAxes();
    this.render();
  }

  /* ── Data generation ── */
  generateData(symbol) {
    const cfg = COIN_CONFIGS[symbol] || COIN_CONFIGS.BTC;
    const points = [];
    let price = cfg.basePrice;
    const now = Date.now();
    const interval = 60 * 1000;
    const totalBars = 300;
    const trendPhases = cfg.trend;

    for (let i = 0; i < totalBars; i++) {
      const t = i / totalBars;
      let trendIdx = Math.floor(t * trendPhases.length);
      if (trendIdx >= trendPhases.length) trendIdx = trendPhases.length - 1;
      const trend = trendPhases[trendIdx];

      const noise = (Math.random() - 0.5) * cfg.volatility;
      const open = price;
      price = Math.max(cfg.minPrice, Math.min(cfg.maxPrice, price + trend * (cfg.volatility * 0.18) + noise));
      const close = price;
      const range = Math.abs(close - open);
      const high = Math.max(open, close) + Math.random() * range * 0.6 + cfg.volatility * 0.1;
      const low  = Math.min(open, close) - Math.random() * range * 0.6 - cfg.volatility * 0.1;
      const vol  = 200 + Math.random() * 1500;

      points.push({ time: now - (totalBars - i) * interval, open, high, low, close, vol });
    }
    this.candles = points;
  }

  /* ── Set overlay lines ── */
  setOverlayLines(sl, tp, entry) {
    this.slPrice = sl || null;
    this.tpPrice = tp || null;
    this.entryPrice = entry || null;
    this.render();
  }

  clearOverlayLines() {
    this.slPrice = null;
    this.tpPrice = null;
    this.entryPrice = null;
    this.render();
  }

  /* ── Current price ── */
  getCurrentPrice() {
    if (!this.candles.length) return 0;
    return this.candles[this.candles.length - 1].close;
  }

  /* ── Resize handler ── */
  resize() {
    const rect = this.container.getBoundingClientRect();
    const W = rect.width - 62;
    const H = rect.height - 20;
    this.canvas.width  = W > 0 ? W : 800;
    this.canvas.height = H > 0 ? H : 400;
    this.W = this.canvas.width;
    this.H = this.canvas.height;
    this.rebuildAxes();
    this.render();
  }

  /* ── Build axes DOM ── */
  rebuildAxes() {
    const cfg = COIN_CONFIGS[this.currentSymbol] || COIN_CONFIGS.BTC;
    if (this.priceAxisEl) {
      this.priceAxisEl.innerHTML = '';
      const { min, max } = this.getPriceRange();
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const p = max - (max - min) * (i / steps);
        const tick = document.createElement('div');
        tick.className = 'price-axis-tick';
        tick.textContent = p.toFixed(cfg.decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        this.priceAxisEl.appendChild(tick);
      }
    }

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

    // Expand range if SL/TP outside
    if (this.slPrice)    { min = Math.min(min, this.slPrice); max = Math.max(max, this.slPrice); }
    if (this.tpPrice)    { min = Math.min(min, this.tpPrice); max = Math.max(max, this.tpPrice); }
    if (this.entryPrice) { min = Math.min(min, this.entryPrice); max = Math.max(max, this.entryPrice); }

    const pad = (max - min) * 0.08;
    return { min: min - pad, max: max + pad, visible };
  }

  priceToY(price, min, max) {
    return this.H - ((price - min) / (max - min)) * this.H;
  }

  /* ── Main render ── */
  render() {
    const ctx = this.ctx;
    const W = this.W, H = this.H;
    const { min, max, visible } = this.getPriceRange();
    const cfg = COIN_CONFIGS[this.currentSymbol] || COIN_CONFIGS.BTC;

    ctx.fillStyle = '#05070D';
    ctx.fillRect(0, 0, W, H);

    /* Grid */
    ctx.strokeStyle = '#0D1521';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 8; i++) {
      const y = (H / 8) * i;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for (let i = 0; i <= 12; i++) {
      const x = (W / 12) * i;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }

    /* Volume bars */
    const candleW = W / visible.length;
    const volMax = Math.max(...visible.map(c => c.vol));
    const volHeight = H * 0.10;
    visible.forEach((c, i) => {
      const x = i * candleW;
      const isGreen = c.close >= c.open;
      const volH = (c.vol / volMax) * volHeight;
      ctx.fillStyle = isGreen ? 'rgba(0,192,135,0.12)' : 'rgba(246,70,93,0.12)';
      ctx.fillRect(x + 1, H - volH, candleW - 2, volH);
    });

    /* Candles */
    const bodyPad = Math.max(1, candleW * 0.15);
    visible.forEach((c, i) => {
      const x = i * candleW + candleW / 2;
      const openY  = this.priceToY(c.open,  min, max);
      const closeY = this.priceToY(c.close, min, max);
      const highY  = this.priceToY(c.high,  min, max);
      const lowY   = this.priceToY(c.low,   min, max);
      const isGreen = c.close >= c.open;
      const color = isGreen ? '#00C087' : '#F6465D';

      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.8;
      ctx.moveTo(x, highY); ctx.lineTo(x, lowY); ctx.stroke();

      const bodyTop = Math.min(openY, closeY);
      const bodyH   = Math.max(1, Math.abs(closeY - openY));
      const bw = candleW - bodyPad * 2;
      ctx.fillStyle = color;
      ctx.fillRect(x - bw / 2, bodyTop, bw, bodyH);
    });

    /* Current price line */
    const last = visible[visible.length - 1];
    if (last) {
      const y = this.priceToY(last.close, min, max);
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(59,130,246,0.5)';
      ctx.lineWidth = 0.7;
      ctx.setLineDash([3, 4]);
      ctx.moveTo(0, y); ctx.lineTo(W, y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (this.currentPriceTag) {
        const containerRect = this.container.getBoundingClientRect();
        const canvasTop = this.canvas.getBoundingClientRect().top - containerRect.top;
        this.currentPriceTag.style.top = (canvasTop + y) + 'px';
        this.currentPriceTag.textContent = last.close.toFixed(cfg.decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      }
    }

    /* Entry price line */
    if (this.entryPrice) {
      const ey = this.priceToY(this.entryPrice, min, max);
      this._drawAnnotationLine(ctx, W, ey, '#A78BFA', `Entry ${this.entryPrice.toFixed(cfg.decimals)}`);
    }

    /* TP line */
    if (this.tpPrice) {
      const ty = this.priceToY(this.tpPrice, min, max);
      this._drawAnnotationLine(ctx, W, ty, '#00C087', `TP ${this.tpPrice.toFixed(cfg.decimals)}`);
    }

    /* SL line */
    if (this.slPrice) {
      const sy = this.priceToY(this.slPrice, min, max);
      this._drawAnnotationLine(ctx, W, sy, '#F6465D', `SL ${this.slPrice.toFixed(cfg.decimals)}`);
    }

    /* Crosshair */
    if (this.crosshair) {
      const { x, y } = this.crosshair;
      ctx.strokeStyle = 'rgba(139,149,165,0.25)';
      ctx.lineWidth = 0.7;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      ctx.setLineDash([]);

      const hoverPrice = max - (y / H) * (max - min);
      ctx.fillStyle = '#1A2130';
      ctx.fillRect(W + 1, y - 8, 62, 16);
      ctx.fillStyle = '#C9D1D9';
      ctx.font = '9px JetBrains Mono';
      ctx.textAlign = 'right';
      ctx.fillText(hoverPrice.toFixed(cfg.decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ','), W + 58, y + 3);
    }
  }

  _drawAnnotationLine(ctx, W, y, color, label) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.8;
    ctx.setLineDash([5, 3]);
    ctx.moveTo(0, y); ctx.lineTo(W, y);
    ctx.stroke();
    ctx.setLineDash([]);

    const pillW = 90;
    ctx.fillStyle = color + '33';
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.roundRect(W - pillW - 5, y - 9, pillW, 16, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 9px JetBrains Mono';
    ctx.textAlign = 'right';
    ctx.fillText(label, W - 8, y + 3.5);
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

    setInterval(() => {
      this.updateLastCandle();
      this.render();
    }, 800);
  }

  /* ── Live candle update ── */
  updateLastCandle() {
    if (!this.candles.length) return;
    const cfg = COIN_CONFIGS[this.currentSymbol] || COIN_CONFIGS.BTC;
    const last = this.candles[this.candles.length - 1];
    const delta = (Math.random() - 0.495) * cfg.volatility * 0.3;
    last.close = Math.max(cfg.minPrice, Math.min(cfg.maxPrice, last.close + delta));
    last.high  = Math.max(last.high, last.close);
    last.low   = Math.min(last.low,  last.close);
    last.vol  += Math.random() * 50;

    if (Math.random() < 0.025) {
      this.candles.push({
        time:  Date.now(),
        open:  last.close,
        high:  last.close + Math.random() * cfg.volatility * 0.4,
        low:   last.close - Math.random() * cfg.volatility * 0.4,
        close: last.close + (Math.random() - 0.5) * cfg.volatility * 0.5,
        vol:   200 + Math.random() * 800
      });
      if (this.candles.length > 350) this.candles.shift();
    }

    const decFmt = (n) => n.toFixed(cfg.decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const ohlcC = document.getElementById('ohlcC');
    const ohlcH = document.getElementById('ohlcH');
    const ohlcL = document.getElementById('ohlcL');
    if (ohlcC) ohlcC.textContent = decFmt(last.close);
    if (ohlcH) ohlcH.textContent = decFmt(last.high);
    if (ohlcL) ohlcL.textContent = decFmt(last.low);

    // Notify app of price update
    if (window._lighterApp && window._lighterApp.onPriceTick) {
      window._lighterApp.onPriceTick(this.currentSymbol, last.close);
    }
  }

  setTimeframe(tf) {
    this.generateData(this.currentSymbol);
    this.rebuildAxes();
    this.render();
  }
}

window.LighterChart = LighterChart;
window.COIN_CONFIGS = COIN_CONFIGS;
