/* Panel AI: simulasi prediksi ETA + evaluasi model (MAE, RMSE, R2, feature importance, retrain). */
(function () {
  'use strict';

  const D = window.Domino;

  const DEFAULT_INPUT = { jarak_km: 4.2, antrean_dapur: 8, cuaca: 0, jam_sibuk: 0 };
  const PRESETS = {
    normal: { label: 'Sepi & Lancar', jarak_km: 2.5, antrean_dapur: 3, cuaca: 0, jam_sibuk: 0 },
    busy: { label: 'Jam Sibuk', jarak_km: 4.2, antrean_dapur: 8, cuaca: 0, jam_sibuk: 1 },
    rain: { label: 'Hujan + Jam Sibuk', jarak_km: 4.2, antrean_dapur: 8, cuaca: 1, jam_sibuk: 1 }
  };
  const FEATURE_LABELS = {
    jarak_km: 'Jarak (km)',
    antrean_dapur: 'Antrean dapur',
    cuaca: 'Cuaca',
    jam_sibuk: 'Jam sibuk'
  };
  const FEATURE_COLORS = {
    jarak_km: '#E31837',
    antrean_dapur: '#006491',
    cuaca: '#0EA5E9',
    jam_sibuk: '#F59E0B'
  };
  const METER_MAX = 60;

  const state = {
    eval: null,
    lastResult: null,
    lastInput: null,
    predicting: false,
    training: false,
    featureChart: null
  };

  const $ = (id) => document.getElementById(id);
  const esc = (value) => D.escapeHtml(value === null || value === undefined ? '' : value);

  /* ------------------------------------------------------------------------\n     Form prediksi\n     ------------------------------------------------------------------------ */
  const els = {
    form: null,
    error: null,
    submit: null,
    reset: null,
    jarakRange: null,
    jarakNumber: null,
    antreanRange: null,
    antreanNumber: null,
    result: null,
    presetButtons: []
  };

  function setRadio(name, value) {
    els.form.querySelectorAll(`input[name="${name}"]`).forEach((radio) => {
      radio.checked = String(radio.value) === String(value);
    });
  }

  function syncRange(range) {
    const min = Number(range.min);
    const max = Number(range.max);
    const value = Number(range.value);
    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return;
    const clamped = Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
    const pct = ((clamped - min) / (max - min)) * 100;
    range.style.setProperty('--range-progress', `${pct.toFixed(1)}%`);
  }

  function readInput() {
    const cuacaEl = els.form.querySelector('input[name="cuaca"]:checked');
    const sibukEl = els.form.querySelector('input[name="jam_sibuk"]:checked');
    return {
      jarak_km: Number(els.jarakNumber.value),
      antrean_dapur: Number(els.antreanNumber.value),
      cuaca: cuacaEl ? Number(cuacaEl.value) : 0,
      jam_sibuk: sibukEl ? Number(sibukEl.value) : 0
    };
  }

  function applyInput(input) {
    els.jarakNumber.value = Number(input.jarak_km).toFixed(1);
    els.jarakRange.value = String(Math.min(20, Math.max(0.5, Number(input.jarak_km))));
    syncRange(els.jarakRange);

    els.antreanNumber.value = String(Math.round(input.antrean_dapur));
    els.antreanRange.value = String(Math.min(40, Math.max(0, Math.round(input.antrean_dapur))));
    syncRange(els.antreanRange);

    setRadio('cuaca', input.cuaca);
    setRadio('jam_sibuk', input.jam_sibuk);
    updatePresetActive();
  }

  function updatePresetActive() {
    const input = readInput();
    els.presetButtons.forEach((btn) => {
      const preset = PRESETS[btn.dataset.preset];
      if (!preset) return;
      const matches = Number.isFinite(input.jarak_km)
        && Math.abs(input.jarak_km - preset.jarak_km) < 0.05
        && input.antrean_dapur === preset.antrean_dapur
        && input.cuaca === preset.cuaca
        && input.jam_sibuk === preset.jam_sibuk;
      btn.classList.toggle('is-active', matches);
      btn.setAttribute('aria-pressed', matches ? 'true' : 'false');
    });
  }

  function setPredictBusy(busy) {
    state.predicting = busy;
    D.setButtonBusy(els.submit, busy, 'Menghitung ETA...');
    els.presetButtons.forEach((btn) => { btn.disabled = busy; });
    if (els.reset) els.reset.disabled = busy;
  }

  /* ------------------------------------------------------------------------\n     Panel hasil prediksi\n     ------------------------------------------------------------------------ */
  function renderResultPlaceholder() {
    els.result.innerHTML = `
      <div class="relative z-10 flex w-full flex-col items-center justify-center text-center">
        <span class="flex h-16 w-16 items-center justify-center rounded-3xl border border-white/10 bg-white/10 text-white/80">${D.icon('sparkles', 'h-7 w-7')}</span>
        <h3 class="mt-5 text-lg font-extrabold text-white">Belum ada hasil prediksi</h3>
        <p class="mt-2 max-w-xs text-sm leading-relaxed text-white/60">Isi parameter pengiriman di samping lalu tekan <strong class="font-bold text-white">Prediksi ETA</strong> untuk melihat estimasi waktu tiba dan label risiko.</p>
      </div>`;
  }

  function renderResultLoading() {
    els.result.innerHTML = `
      <div class="relative z-10 flex w-full flex-col items-center justify-center text-center">
        <span class="btn-spinner !h-8 !w-8 !border-[3px] text-white/80" aria-hidden="true"></span>
        <h3 class="mt-5 text-lg font-extrabold text-white">Menghitung estimasi ETA...</h3>
        <p class="mt-2 max-w-xs text-sm leading-relaxed text-white/60">Model Random Forest sedang memproses parameter pengiriman Anda.</p>
      </div>`;
  }

  function renderResult(result, input) {
    const eta = Number(result.predicted_eta) || 0;
    const risk = result.risk_label || 'Aman';
    const isRisk = risk === 'Risiko Telat';
    const threshold = (state.eval && Number(state.eval.eta_threshold_menit)) || 35;
    const thresholdPct = Math.min(92, Math.max(8, (threshold / METER_MAX) * 100));
    const markerPct = Math.max(1.5, Math.min(98.5, (eta / METER_MAX) * 100));
    const diff = Math.abs(eta - threshold);

    let summary;
    if (isRisk) {
      summary = `Estimasi tiba <strong class="font-bold text-white">${eta} menit</strong> — melewati ambang aman ${threshold} menit sebesar ${diff} menit. Pertimbangkan menambah kurir atau memprioritaskan rute ini.`;
    } else if (eta === threshold) {
      summary = `Estimasi tiba <strong class="font-bold text-white">${eta} menit</strong> — tepat di ambang aman ${threshold} menit. Pengiriman masih tergolong aman.`;
    } else {
      summary = `Estimasi tiba <strong class="font-bold text-white">${eta} menit</strong> — masih ${diff} menit di bawah ambang aman ${threshold} menit. Pengiriman tergolong aman.`;
    }

    const facts = [
      { iconName: 'mapPin', label: 'Jarak', value: `${D.fmt.decimal(input.jarak_km, 1)} km` },
      { iconName: 'package', label: 'Antrean dapur', value: `${input.antrean_dapur} pesanan` },
      { iconName: input.cuaca === 1 ? 'rain' : 'sun', label: 'Cuaca', value: input.cuaca === 1 ? 'Hujan' : 'Cerah' },
      { iconName: input.jam_sibuk === 1 ? 'flame' : 'clock', label: 'Waktu', value: input.jam_sibuk === 1 ? 'Jam sibuk' : 'Normal' }
    ];

    const riskPill = isRisk
      ? 'bg-red-500/20 text-red-100 ring-1 ring-inset ring-red-400/40'
      : 'bg-emerald-400/15 text-emerald-100 ring-1 ring-inset ring-emerald-300/30';
    const riskDot = isRisk ? 'bg-red-400' : 'bg-emerald-400';

    els.result.innerHTML = `
      <div class="ai-result-enter relative z-10 flex w-full flex-col">
        <div class="flex items-center justify-between gap-2">
          <p class="text-[11px] font-bold uppercase tracking-[0.16em] text-white/50">Hasil Prediksi</p>
          <span class="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-white/80">
            ${D.icon('cpu', 'h-3.5 w-3.5')} Random Forest
          </span>
        </div>

        <div class="mt-6">
          <div class="flex flex-wrap items-end gap-x-4 gap-y-3">
            <p class="flex items-baseline gap-2 text-white">
              <span class="text-[4.1rem] font-extrabold leading-[0.86] tracking-tight">${eta}</span>
              <span class="text-lg font-bold text-white/60">menit</span>
            </p>
            <span class="mb-1.5 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-extrabold ${riskPill}">
              <span class="h-2 w-2 rounded-full ${riskDot}"></span>${esc(risk)}
            </span>
          </div>
          <p class="mt-4 text-sm leading-relaxed text-white/70">${summary}</p>
        </div>

        <div class="mt-7">
          <div class="flex items-center justify-between gap-2 text-[10.5px] font-bold uppercase tracking-[0.1em] text-white/45">
            <span>0 mnt</span>
            <span class="text-white/60">Ambang aman ${threshold} mnt</span>
            <span>${METER_MAX}+ mnt</span>
          </div>
          <div class="result-meter mt-3" style="--threshold:${thresholdPct.toFixed(2)}%">
            <span class="result-meter-marker" style="left:${markerPct.toFixed(2)}%"></span>
          </div>
        </div>

        <div class="mt-7 grid grid-cols-2 gap-2.5">
          ${facts.map((fact) => `
            <div class="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3">
              <p class="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-white/45">
                ${D.icon(fact.iconName, 'h-3.5 w-3.5')} ${fact.label}
              </p>
              <p class="mt-1.5 text-sm font-extrabold text-white">${esc(fact.value)}</p>
            </div>`).join('')}
        </div>

        <p class="mt-auto pt-6 text-[11px] leading-relaxed text-white/35">
          Prediksi dihasilkan model RandomForestRegressor dan bukan jaminan waktu aktual di lapangan.
        </p>
      </div>`;
  }

  async function predict(input) {
    if (state.predicting) return;
    if (!state.lastResult) renderResultLoading();
    setPredictBusy(true);
    D.hideFormAlert(els.error);
    try {
      const payload = {
        jarak_km: Number(Number(input.jarak_km).toFixed(2)),
        antrean_dapur: Math.round(input.antrean_dapur),
        cuaca: Number(input.cuaca),
        jam_sibuk: Number(input.jam_sibuk)
      };
      const result = await D.apiPost('/api/ai/predict', payload);
      state.lastResult = result;
      state.lastInput = payload;
      renderResult(result, payload);
    } catch (error) {
      if (error && error.status === 401) return;
      if (!state.lastResult) renderResultPlaceholder();
      D.showFormAlert(els.error, (error && error.message) || 'Gagal menghitung prediksi ETA. Silakan coba lagi.', 'error');
    } finally {
      setPredictBusy(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (state.predicting) return;
    const input = readInput();
    if (!Number.isFinite(input.jarak_km) || input.jarak_km <= 0 || input.jarak_km > 100) {
      D.showFormAlert(els.error, 'Jarak pengiriman harus berupa angka lebih dari 0 dan maksimal 100 km.', 'error');
      els.jarakNumber.focus();
      return;
    }
    if (!Number.isInteger(input.antrean_dapur) || input.antrean_dapur < 0 || input.antrean_dapur > 500) {
      D.showFormAlert(els.error, 'Antrean dapur harus berupa bilangan bulat antara 0 dan 500.', 'error');
      els.antreanNumber.focus();
      return;
    }
    predict(input);
  }

  function bindPredictForm() {
    els.form = $('predict-form');
    els.error = $('predict-error');
    els.submit = $('predict-submit');
    els.reset = $('reset-predict');
    els.jarakRange = $('ai-jarak-range');
    els.jarakNumber = $('ai-jarak-number');
    els.antreanRange = $('ai-antrean-range');
    els.antreanNumber = $('ai-antrean-number');
    els.result = $('predict-result');
    els.presetButtons = Array.from(document.querySelectorAll('[data-preset]'));

    els.jarakRange.addEventListener('input', () => {
      els.jarakNumber.value = Number(els.jarakRange.value).toFixed(1);
      syncRange(els.jarakRange);
      updatePresetActive();
      D.hideFormAlert(els.error);
    });
    els.jarakNumber.addEventListener('input', () => {
      const value = Number(els.jarakNumber.value);
      if (Number.isFinite(value)) {
        els.jarakRange.value = String(Math.min(20, Math.max(0.5, value)));
        syncRange(els.jarakRange);
      }
      updatePresetActive();
      D.hideFormAlert(els.error);
    });

    els.antreanRange.addEventListener('input', () => {
      els.antreanNumber.value = els.antreanRange.value;
      syncRange(els.antreanRange);
      updatePresetActive();
      D.hideFormAlert(els.error);
    });
    els.antreanNumber.addEventListener('input', () => {
      const value = Number(els.antreanNumber.value);
      if (Number.isFinite(value)) {
        els.antreanRange.value = String(Math.min(40, Math.max(0, Math.round(value))));
        syncRange(els.antreanRange);
      }
      updatePresetActive();
      D.hideFormAlert(els.error);
    });

    els.form.querySelectorAll('input[type="radio"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        updatePresetActive();
        D.hideFormAlert(els.error);
      });
    });

    els.form.addEventListener('submit', handleSubmit);

    els.reset.addEventListener('click', () => {
      if (state.predicting) return;
      applyInput(DEFAULT_INPUT);
      D.hideFormAlert(els.error);
      predict(DEFAULT_INPUT);
    });

    els.presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.predicting) return;
        const preset = PRESETS[btn.dataset.preset];
        if (!preset) return;
        applyInput(preset);
        D.hideFormAlert(els.error);
        predict(preset);
      });
    });

    applyInput(DEFAULT_INPUT);
  }

  /* ------------------------------------------------------------------------\n     Evaluasi model\n     ------------------------------------------------------------------------ */
  function renderEvalSkeletons() {
    $('eval-error').className = 'hidden';
    $('eval-error').innerHTML = '';
    $('eval-content').classList.remove('hidden');
    $('eval-meta').textContent = 'Memuat metrik evaluasi model...';
    $('eval-metrics').innerHTML = Array.from({ length: 4 }).map(() => `
      <div class="card p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1 space-y-2.5">
            <div class="skeleton h-3 w-24"></div>
            <div class="skeleton h-8 w-24"></div>
          </div>
          <div class="skeleton h-11 w-11 !rounded-2xl"></div>
        </div>
        <div class="skeleton mt-5 h-5 w-32 !rounded-full"></div>
      </div>`).join('');
    $('eval-details').innerHTML = Array.from({ length: 8 }).map(() => `
      <div class="detail-row">
        <div class="skeleton h-3 w-24"></div>
        <div class="skeleton h-3 w-28"></div>
      </div>`).join('');
    $('feature-chart-wrap').innerHTML = '<div class="skeleton h-full w-full !rounded-2xl"></div>';
  }

  function showEvalError(message) {
    $('eval-content').classList.add('hidden');
    $('eval-meta').textContent = 'Metrik evaluasi belum dapat ditampilkan.';
    const banner = $('eval-error');
    banner.className = '';
    banner.innerHTML = `
      <div class="card flex flex-col items-center justify-center px-6 py-10 text-center">
        <span class="empty-icon bg-red-50 text-red-500">${D.icon('alert', 'h-6 w-6')}</span>
        <h3 class="mt-4 text-base font-extrabold text-domino-navy">Gagal memuat evaluasi model</h3>
        <p class="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">${esc(message)}</p>
        <button type="button" id="retry-eval" class="btn btn-primary mt-5">${D.icon('refresh', 'h-4 w-4')} Coba Lagi</button>
      </div>`;
    const retry = $('retry-eval');
    if (retry) retry.addEventListener('click', () => loadEvaluation());
  }

  function formatPercent(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '0%';
    return `${D.fmt.decimal(num * 100, 1)}%`;
  }

  function renderFeatureChart(importances) {
    const wrap = $('feature-chart-wrap');
    if (state.featureChart) {
      state.featureChart.destroy();
      state.featureChart = null;
    }

    const entries = Object.keys(importances || {})
      .map((key) => ({ key, label: FEATURE_LABELS[key] || key, value: Number(importances[key]) || 0 }))
      .sort((a, b) => b.value - a.value);

    if (!entries.length) {
      wrap.innerHTML = '<div class="empty-state h-full"><p class="text-xs font-semibold text-slate-500">Data feature importance tidak tersedia.</p></div>';
      return;
    }

    wrap.innerHTML = '<canvas id="chart-feature-importance" role="img" aria-label="Grafik pengaruh fitur terhadap prediksi ETA"></canvas>';
    if (!window.Chart) {
      wrap.innerHTML = '<div class="empty-state h-full"><p class="text-xs font-semibold text-slate-500">Pustaka grafik Chart.js gagal dimuat.</p></div>';
      return;
    }

    const ctx = $('chart-feature-importance').getContext('2d');
    state.featureChart = new window.Chart(ctx, {
      type: 'bar',
      data: {
        labels: entries.map((entry) => entry.label),
        datasets: [{
          label: 'Kepentingan fitur',
          data: entries.map((entry) => Number((entry.value * 100).toFixed(2))),
          backgroundColor: entries.map((entry) => FEATURE_COLORS[entry.key] || '#64748B'),
          hoverBackgroundColor: entries.map((entry) => FEATURE_COLORS[entry.key] || '#64748B'),
          borderRadius: 8,
          borderSkipped: false,
          maxBarThickness: 26
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 650, easing: 'easeOutQuart' },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0B1F3A',
            titleFont: { weight: '700', size: 12 },
            bodyFont: { weight: '600', size: 12 },
            padding: 11,
            cornerRadius: 10,
            displayColors: false,
            callbacks: {
              label: (item) => ` ${D.fmt.decimal(item.parsed.x, 1)}% pengaruh terhadap ETA`
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            max: 100,
            grid: { color: 'rgba(226, 232, 240, 0.75)' },
            border: { display: false },
            ticks: { stepSize: 25, callback: (value) => `${value}%`, font: { weight: '600', size: 11 } }
          },
          y: {
            grid: { display: false },
            border: { display: false },
            ticks: { font: { weight: '700', size: 12 }, color: '#334155', padding: 6 }
          }
        }
      }
    });
  }

  function renderEvaluation(data) {
    state.eval = data;
    $('eval-error').className = 'hidden';
    $('eval-error').innerHTML = '';
    $('eval-content').classList.remove('hidden');

    const params = data.model_params || {};
    const estimatorText = params.n_estimators ? ` · ${params.n_estimators} estimator` : '';
    $('eval-meta').textContent = `${data.model_type || 'RandomForestRegressor'}${estimatorText} · Terakhir dilatih ${D.fmt.dateTime(data.trained_at)}`;

    const maeValue = Number(data.mae);
    const targetMet = Number.isFinite(maeValue) && maeValue < 4;
    const maeBadge = targetMet
      ? '<span class="badge badge-green">Target &lt; 4 mnt tercapai</span>'
      : '<span class="badge badge-red">Di atas target 4 mnt</span>';

    const cards = [
      `<article class="card card-interactive p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500">MAE · Data Uji</p>
            <p class="mt-2.5 flex items-baseline gap-1.5 text-domino-navy">
              <span class="text-[2rem] font-extrabold leading-none tracking-tight">${D.fmt.decimal(data.mae, 3)}</span>
              <span class="text-xs font-semibold text-slate-400">menit</span>
            </p>
          </div>
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-domino-redSoft text-domino-red">${D.icon('target', 'h-5 w-5')}</span>
        </div>
        <div class="mt-4">${maeBadge}</div>
        <p class="mt-2 text-xs font-medium leading-relaxed text-slate-500">Rata-rata kesalahan absolut prediksi ETA terhadap waktu aktual.</p>
      </article>`,

      `<article class="card card-interactive p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500">RMSE · Data Uji</p>
            <p class="mt-2.5 flex items-baseline gap-1.5 text-domino-navy">
              <span class="text-[2rem] font-extrabold leading-none tracking-tight">${D.fmt.decimal(data.rmse, 3)}</span>
              <span class="text-xs font-semibold text-slate-400">menit</span>
            </p>
          </div>
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-domino-blueSoft text-domino-blue">${D.icon('activity', 'h-5 w-5')}</span>
        </div>
        <div class="mt-4"><span class="badge badge-blue">Root Mean Squared Error</span></div>
        <p class="mt-2 text-xs font-medium leading-relaxed text-slate-500">Penalti lebih besar untuk kesalahan prediksi yang menyimpang jauh.</p>
      </article>`,

      `<article class="card card-interactive p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500">R² · Data Uji</p>
            <p class="mt-2.5 flex items-baseline gap-1.5 text-domino-navy">
              <span class="text-[2rem] font-extrabold leading-none tracking-tight">${D.fmt.decimal(data.r2, 4)}</span>
            </p>
          </div>
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">${D.icon('trendingUp', 'h-5 w-5')}</span>
        </div>
        <div class="mt-4"><span class="badge badge-green">Koefisien determinasi</span></div>
        <p class="mt-2 text-xs font-medium leading-relaxed text-slate-500">Proporsi variasi waktu aktual yang dapat dijelaskan model (maks. 1).</p>
      </article>`,

      `<article class="card card-interactive p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500">Data Uji</p>
            <p class="mt-2.5 flex items-baseline gap-1.5 text-domino-navy">
              <span class="text-[2rem] font-extrabold leading-none tracking-tight">${D.fmt.int(data.n_test)}</span>
              <span class="text-xs font-semibold text-slate-400">dari ${D.fmt.int(data.n_total)} baris</span>
            </p>
          </div>
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">${D.icon('layers', 'h-5 w-5')}</span>
        </div>
        <div class="mt-4"><span class="badge badge-amber">${D.fmt.int(data.n_train)} latih · ${D.fmt.int(data.n_test)} uji</span></div>
        <p class="mt-2 text-xs font-medium leading-relaxed text-slate-500">Split ${Math.round(Number(data.test_size) * 100)}% data uji dengan random state ${data.random_state}.</p>
      </article>`
    ];
    $('eval-metrics').innerHTML = cards.join('');

    const features = Array.isArray(data.features) ? data.features.join(', ') : '-';
    const paramParts = [];
    if (params.n_estimators !== undefined) paramParts.push(`n_estimators=${params.n_estimators}`);
    if (params.max_depth !== undefined) paramParts.push(`max_depth=${params.max_depth === null ? 'None' : params.max_depth}`);
    if (params.min_samples_leaf !== undefined) paramParts.push(`min_samples_leaf=${params.min_samples_leaf}`);
    if (params.min_samples_split !== undefined) paramParts.push(`min_samples_split=${params.min_samples_split}`);

    const rows = [
      ['Algoritma', data.model_type || '-'],
      ['Sumber data', data.data_source || '-'],
      ['Fitur input', features],
      ['Target', data.target || '-'],
      ['Split data', `${D.fmt.int(data.n_train)} latih / ${D.fmt.int(data.n_test)} uji (${Math.round(Number(data.test_size) * 100)}% uji)`],
      ['Random state', String(data.random_state)],
      ['Ambang risiko', `≤ ${data.eta_threshold_menit} menit = Aman`],
      ['Terakhir dilatih', D.fmt.dateTime(data.trained_at)]
    ];
    if (paramParts.length) rows.push(['Hyperparameter', paramParts.join(' · ')]);

    $('eval-details').innerHTML = rows.map(([label, value]) => `
      <div class="detail-row">
        <dt>${esc(label)}</dt>
        <dd>${esc(value)}</dd>
      </div>`).join('');

    renderFeatureChart(data.feature_importances || {});
  }

  async function loadEvaluation() {
    renderEvalSkeletons();
    try {
      const data = await D.apiGet('/api/ai/evaluate');
      renderEvaluation(data);
    } catch (error) {
      if (error && error.status === 401) return;
      showEvalError((error && error.message) || 'Terjadi kesalahan saat memuat evaluasi model.');
    }
  }

  async function handleRetrain() {
    if (state.training) return;
    state.training = true;
    const btn = $('retrain-btn');
    D.setButtonBusy(btn, true, 'Melatih model...');
    try {
      const data = await D.apiPost('/api/ai/train');
      renderEvaluation(data);
      D.toast(
        `Model selesai dilatih ulang. MAE ${D.fmt.decimal(data.mae, 3)} menit · RMSE ${D.fmt.decimal(data.rmse, 3)} menit · R² ${D.fmt.decimal(data.r2, 4)}.`,
        'success',
        { title: 'Model AI diperbarui' }
      );
    } catch (error) {
      if (error && error.status === 401) return;
      D.toast((error && error.message) || 'Gagal melatih ulang model. Silakan coba lagi.', 'error');
    } finally {
      state.training = false;
      D.setButtonBusy(btn, false);
    }
  }

  D.initAdminPage({
    page: 'ai',
    onReady: function () {
      bindPredictForm();
      $('retrain-btn').addEventListener('click', handleRetrain);
      renderResultPlaceholder();
      renderEvalSkeletons();
      // Evaluasi dimuat lebih dulu agar ambang risiko pada meter mengikuti model, tanpa menahan prediksi.
      loadEvaluation();
      predict(DEFAULT_INPUT);
    }
  });
})();
