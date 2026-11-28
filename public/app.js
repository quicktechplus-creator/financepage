/* Ledgerly front-end: navigation, uploads, forms, and canvas charts. */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const money = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const moneyRounded = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });

  function formatMoney(cents) {
    return money.format(Number(cents || 0) / 100);
  }

  function formatCompact(cents) {
    const value = Math.abs(Number(cents || 0)) / 100;
    if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}m`;
    if (value >= 1000) return `$${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
    if (value >= 100) return moneyRounded.format(value);
    return `$${value.toFixed(value < 10 ? 2 : 0)}`;
  }

  function readJson(element, attribute, fallback) {
    try {
      const raw = element.getAttribute(attribute);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function setupCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height };
  }

  function roundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, Math.abs(height) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function watchResize(element, callback) {
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        window.requestAnimationFrame(callback);
      });
      observer.observe(element);
      return;
    }
    window.addEventListener('resize', callback);
  }

  function initCashflowChart(canvas) {
    const series = readJson(canvas, 'data-series', []);
    if (!Array.isArray(series) || !series.length) return;
    const card = canvas.closest('.chart-card') || document;
    const readout = $('[data-chart-readout]', card);
    const defaultText = readout ? readout.textContent : '';
    let geometry = null;
    let active = -1;

    function draw() {
      const { ctx, width, height } = setupCanvas(canvas);
      if (width < 80 || height < 80) return;
      const pad = { top: 16, right: 8, bottom: 28, left: 48 };
      const plotWidth = width - pad.left - pad.right;
      const plotHeight = height - pad.top - pad.bottom;
      const maxValue = Math.max(
        1,
        ...series.map((item) => Math.max(Number(item.income) || 0, Number(item.expenses) || 0)),
      );
      const magnitude = 10 ** Math.floor(Math.log10(maxValue));
      const normalized = maxValue / magnitude;
      const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
      const top = nice * magnitude;

      ctx.font = '500 10px "Inter", "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';

      const gridCount = 4;
      for (let index = 0; index <= gridCount; index += 1) {
        const value = (top / gridCount) * index;
        const y = pad.top + plotHeight - (value / top) * plotHeight;
        ctx.strokeStyle = index === 0 ? '#dfe6df' : '#edf1ec';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad.left, y + 0.5);
        ctx.lineTo(width - pad.right, y + 0.5);
        ctx.stroke();
        ctx.fillStyle = '#93a198';
        ctx.textAlign = 'right';
        ctx.fillText(formatCompact(value), pad.left - 8, y);
      }

      const groupWidth = plotWidth / series.length;
      const barWidth = Math.max(7, Math.min(30, groupWidth * 0.27));
      const gap = Math.min(6, Math.max(3, barWidth * 0.2));
      geometry = { pad, plotWidth, plotHeight, groupWidth, barWidth, gap };

      series.forEach((item, index) => {
        const center = pad.left + groupWidth * (index + 0.5);
        if (index === active) {
          ctx.fillStyle = 'rgba(15, 138, 101, 0.055)';
          ctx.fillRect(pad.left + groupWidth * index, pad.top - 4, groupWidth, plotHeight + 8);
        }
        const values = [
          { value: Number(item.income) || 0, color: '#0f8a65', x: center - barWidth - gap / 2 },
          { value: Number(item.expenses) || 0, color: '#f43f5e', x: center + gap / 2 },
        ];
        for (const bar of values) {
          const barHeight = bar.value > 0 ? Math.max(2, (bar.value / top) * plotHeight) : 0;
          if (!barHeight) continue;
          ctx.fillStyle = bar.color;
          ctx.globalAlpha = active === -1 || active === index ? 1 : 0.55;
          roundRect(ctx, bar.x, pad.top + plotHeight - barHeight, barWidth, barHeight, 4);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = active === index ? '#17211b' : '#8c9a91';
        ctx.font = `${active === index ? '700' : '600'} 10px "Inter", "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(item.label || '', center, height - 12);
      });
    }

    function show(index) {
      active = index;
      draw();
      if (!readout) return;
      if (index < 0) {
        readout.textContent = defaultText;
        return;
      }
      const item = series[index];
      const net = (Number(item.income) || 0) - (Number(item.expenses) || 0);
      readout.textContent = `${item.fullLabel || item.label}: ${formatMoney(item.income)} in · ${formatMoney(
        item.expenses,
      )} out · ${net >= 0 ? '+' : '−'}${formatMoney(Math.abs(net))} net`;
    }

    canvas.addEventListener('pointermove', (event) => {
      if (!geometry) return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const index = Math.floor((x - geometry.pad.left) / geometry.groupWidth);
      if (index < 0 || index >= series.length) {
        if (active !== -1) show(-1);
        return;
      }
      if (index !== active) show(index);
    });

    canvas.addEventListener('pointerleave', () => show(-1));
    watchResize(canvas.parentElement || canvas, draw);
    draw();
  }

  function initDonutChart(canvas) {
    const slices = readJson(canvas, 'data-slices', []);
    if (!Array.isArray(slices) || !slices.length) return;
    const card = canvas.closest('.chart-card') || document;
    const readout = $('[data-chart-readout]', card);
    const defaultText = readout ? readout.textContent : '';
    const total = slices.reduce((sum, slice) => sum + (Number(slice.value) || 0), 0);
    let geometry = null;
    let active = -1;

    function draw() {
      const { ctx, width, height } = setupCanvas(canvas);
      if (width < 60 || height < 60) return;
      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) / 2 - 14;
      const thickness = Math.max(16, radius * 0.29);
      geometry = { cx, cy, radius, thickness };

      if (!total) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius - thickness / 2, 0, Math.PI * 2);
        ctx.strokeStyle = '#e7ece8';
        ctx.lineWidth = thickness;
        ctx.stroke();
        return;
      }

      let angle = -Math.PI / 2;
      const gap = 0.028;
      slices.forEach((slice, index) => {
        const share = (Number(slice.value) || 0) / total;
        const span = share * Math.PI * 2;
        const isActive = index === active;
        const start = angle + (span > gap * 2 ? gap / 2 : 0);
        const end = angle + span - (span > gap * 2 ? gap / 2 : 0);
        ctx.beginPath();
        ctx.arc(cx, cy, radius - thickness / 2 + (isActive ? 3 : 0), start, end);
        ctx.strokeStyle = slice.color || '#9ca3af';
        ctx.lineWidth = thickness + (isActive ? 5 : 0);
        ctx.lineCap = 'butt';
        ctx.globalAlpha = active === -1 || isActive ? 1 : 0.45;
        ctx.stroke();
        ctx.globalAlpha = 1;
        angle += span;
      });
    }

    function show(index) {
      active = index;
      draw();
      if (!readout) return;
      if (index < 0) {
        readout.textContent = defaultText;
        return;
      }
      const slice = slices[index];
      const share = total ? ((Number(slice.value) || 0) / total) * 100 : 0;
      readout.textContent = `${slice.name}: ${formatMoney(slice.value)} (${share.toFixed(1)}% of spending)`;
    }

    canvas.addEventListener('pointermove', (event) => {
      if (!geometry || !total) return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left - geometry.cx;
      const y = event.clientY - rect.top - geometry.cy;
      const distance = Math.hypot(x, y);
      const inner = geometry.radius - geometry.thickness - 5;
      const outer = geometry.radius + 6;
      if (distance < inner || distance > outer) {
        if (active !== -1) show(-1);
        return;
      }
      let angle = Math.atan2(y, x) + Math.PI / 2;
      if (angle < 0) angle += Math.PI * 2;
      const fraction = angle / (Math.PI * 2);
      let cursor = 0;
      let found = -1;
      slices.forEach((slice, index) => {
        const share = (Number(slice.value) || 0) / total;
        if (fraction >= cursor && fraction < cursor + share) found = index;
        cursor += share;
      });
      if (found !== active) show(found);
    });

    canvas.addEventListener('pointerleave', () => show(-1));
    watchResize(canvas.parentElement || canvas, draw);
    draw();
  }

  function initCharts() {
    $$('canvas[data-chart="cashflow"]').forEach(initCashflowChart);
    $$('canvas[data-chart="donut"]').forEach(initDonutChart);
  }

  function initNavigation() {
    const body = document.body;
    const open = () => body.classList.add('nav-open');
    const close = () => body.classList.remove('nav-open');
    $$('[data-nav-toggle]').forEach((button) => button.addEventListener('click', open));
    $$('[data-nav-close]').forEach((button) => button.addEventListener('click', close));
    $$('.sidebar .nav-link').forEach((link) => link.addEventListener('click', close));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close();
    });
  }

  function initNotices() {
    $$('[data-dismiss-notice]').forEach((button) => {
      button.addEventListener('click', () => {
        const notice = button.closest('.notice');
        if (!notice) return;
        notice.classList.add('is-dismissing');
        window.setTimeout(() => notice.remove(), 160);
      });
    });
  }

  function initConfirmations() {
    $$('form[data-confirm]').forEach((form) => {
      form.addEventListener('submit', (event) => {
        const message = form.getAttribute('data-confirm') || 'Are you sure?';
        if (!window.confirm(message)) {
          event.preventDefault();
        }
      });
    });
  }

  function initAutoSubmit() {
    $$('select[data-autosubmit]').forEach((select) => {
      select.addEventListener('change', () => {
        const form = select.closest('form');
        if (!form) return;
        if (typeof form.requestSubmit === 'function') form.requestSubmit();
        else form.submit();
      });
    });
  }

  function initPasswordToggles() {
    $$('[data-password-toggle]').forEach((button) => {
      const input = document.getElementById(button.getAttribute('data-password-toggle'));
      if (!input) return;
      button.addEventListener('click', () => {
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        button.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
        button.setAttribute('aria-pressed', showing ? 'false' : 'true');
      });
    });
  }

  function initStrengthMeter() {
    const meter = $('[data-strength-meter]');
    if (!meter) return;
    const password = $('#password');
    if (!password) return;
    password.addEventListener('input', () => {
      const value = password.value;
      let score = 0;
      if (value.length >= 8) score += 1;
      if (value.length >= 12) score += 1;
      if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
      if (/\d/.test(value) || /[^A-Za-z0-9]/.test(value)) score += 1;
      meter.classList.remove('is-1', 'is-2', 'is-3', 'is-4');
      if (value) meter.classList.add(`is-${Math.min(4, Math.max(1, score))}`);
    });
  }

  function formatBytes(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${bytes} B`;
  }

  function initUpload() {
    const form = $('[data-upload-form]');
    if (!form) return;
    const fileInput = $('[data-file-input]', form);
    const textarea = $('[data-csv-input]', form);
    const dropzone = $('[data-dropzone]', form);
    const status = $('[data-file-status]', form);
    const filenameInput = $('[data-filename-input]', form);
    const error = $('[data-upload-error]', form);
    const submit = $('[data-upload-submit]', form);

    const clearError = () => {
      if (!error) return;
      error.hidden = true;
      error.textContent = '';
    };
    const showError = (message) => {
      if (!error) return;
      error.textContent = message;
      error.hidden = false;
    };
    const setFile = (file) => {
      if (!file || !fileInput) return;
      clearError();
      if (file.size > 5 * 1024 * 1024) {
        showError('That file is larger than 5 MB. Split the statement or remove old rows first.');
        fileInput.value = '';
        return;
      }
      if (dropzone) dropzone.classList.add('has-file');
      if (status) {
        status.hidden = false;
        status.textContent = `${file.name} · ${formatBytes(file.size)}`;
      }
      if (filenameInput) filenameInput.value = file.name;
      if (textarea) textarea.value = '';
    };

    fileInput?.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (file) setFile(file);
      else {
        if (dropzone) dropzone.classList.remove('has-file');
        if (status) status.hidden = true;
        if (filenameInput) filenameInput.value = 'pasted-import.csv';
      }
    });

    textarea?.addEventListener('input', () => {
      if (!textarea.value.trim()) return;
      if (fileInput && fileInput.value) fileInput.value = '';
      if (dropzone) dropzone.classList.remove('has-file');
      if (status) status.hidden = true;
      if (filenameInput) filenameInput.value = 'pasted-import.csv';
      clearError();
    });

    ['dragenter', 'dragover'].forEach((type) => {
      dropzone?.addEventListener(type, (event) => {
        event.preventDefault();
        dropzone.classList.add('is-dragging');
      });
    });
    ['dragleave', 'drop'].forEach((type) => {
      dropzone?.addEventListener(type, (event) => {
        event.preventDefault();
        dropzone.classList.remove('is-dragging');
      });
    });
    dropzone?.addEventListener('drop', (event) => {
      const file = event.dataTransfer?.files?.[0];
      if (!file || !fileInput) return;
      try {
        const transfer = new DataTransfer();
        transfer.items.add(file);
        fileInput.files = transfer.files;
        setFile(file);
      } catch {
        showError('Your browser could not attach that file. Use “click to browse” instead.');
      }
    });

    form.addEventListener('submit', (event) => {
      clearError();
      const hasFile = fileInput && fileInput.files && fileInput.files.length > 0;
      const hasText = textarea && textarea.value.trim().length > 0;
      if (!hasFile && !hasText) {
        event.preventDefault();
        showError('Choose a CSV file or paste its contents before previewing.');
        textarea?.focus();
        return;
      }
      if (submit) {
        submit.disabled = true;
        submit.textContent = 'Reading CSV…';
      }
    });
  }

  function initMappingModes() {
    const mode = document.getElementById('map-amount_mode');
    if (!mode) return;
    const single = $('[data-amount-single]');
    const split = $('[data-amount-split]');
    const sync = () => {
      const isSplit = mode.value === 'debitcredit';
      if (single) single.classList.toggle('is-hidden', isSplit);
      if (split) split.classList.toggle('is-hidden', !isSplit);
    };
    mode.addEventListener('change', sync);
    sync();
  }

  function initCopyButtons() {
    $$('[data-copy]').forEach((button) => {
      button.addEventListener('click', async () => {
        const value = button.getAttribute('data-copy');
        if (!value) return;
        try {
          await navigator.clipboard.writeText(value);
          const original = button.textContent;
          button.textContent = 'Copied';
          window.setTimeout(() => {
            button.textContent = original;
          }, 1400);
        } catch {
          /* Clipboard access is optional. */
        }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initNotices();
    initConfirmations();
    initAutoSubmit();
    initPasswordToggles();
    initStrengthMeter();
    initUpload();
    initMappingModes();
    initCopyButtons();
    initCharts();
  });
})();
