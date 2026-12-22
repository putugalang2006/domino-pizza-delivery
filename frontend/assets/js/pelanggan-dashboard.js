/* Pelacakan Pesanan Pelanggan: daftar pesanan, Domino's Tracker, ETA AI, dan badge risiko. */
(function () {
  'use strict';

  const D = window.Domino;

  const ORDER_STEPS = [
    { status: 'Menunggu', short: 'Diterima', icon: 'receipt' },
    { status: 'Diproses', short: 'Diproses', icon: 'flame' },
    { status: 'Diantar', short: 'Diantar', icon: 'truck' },
    { status: 'Tiba', short: 'Tiba', icon: 'checkCircle' }
  ];

  const el = {
    greeting: document.getElementById('pelanggan-greeting'),
    subtitle: document.getElementById('pelanggan-subtitle'),
    refresh: document.getElementById('btn-refresh'),
    lastUpdated: document.getElementById('tracking-last-updated'),
    error: document.getElementById('tracking-error'),
    content: document.getElementById('tracking-content'),
    empty: document.getElementById('tracking-empty'),
    ordersList: document.getElementById('orders-list'),
    ordersCount: document.getElementById('orders-count'),
    detail: document.getElementById('tracking-detail')
  };

  const query = new URLSearchParams(window.location.search);
  const rawOrder = query.get('order');
  const initialOrderId = rawOrder !== null && /^\d+$/.test(rawOrder) ? Number(rawOrder) : null;

  const state = {
    orders: [],
    selectedId: initialOrderId && initialOrderId > 0 ? initialOrderId : null,
    tracking: null,
    loaded: false,
    loading: false,
    detailLoading: false,
    trackingSeq: 0,
    createdFlag: query.get('created') === '1'
  };

  function renderListSkeleton() {
    el.ordersCount.classList.add('hidden');
    el.ordersList.innerHTML = [0, 1, 2].map(() => `
      <div class="rounded-2xl border border-slate-200/80 p-3.5">
        <div class="flex items-center justify-between gap-2">
          <div class="skeleton h-3.5 w-24"></div>
          <div class="skeleton h-5 w-16 rounded-full"></div>
        </div>
        <div class="mt-3 skeleton h-3 w-full"></div>
        <div class="mt-2 skeleton h-3 w-2/3"></div>
        <div class="mt-3 skeleton h-3.5 w-20"></div>
      </div>`).join('');
  }

  function skeletonDetail() {
    return `
      <div class="card p-5 sm:p-6"><div class="skeleton h-44 w-full"></div></div>
      <div class="card p-5 sm:p-6"><div class="skeleton h-36 w-full"></div></div>
      <div class="card p-5 sm:p-6"><div class="skeleton h-32 w-full"></div></div>`;
  }

  function renderDetailSkeleton() {
    el.detail.innerHTML = skeletonDetail();
    el.detail.setAttribute('aria-busy', 'true');
  }

  function riskDot(riskLabel) {
    const color = riskLabel === 'Risiko Telat' ? '#EF4444' : '#10B981';
    return `<span class="inline-block h-2 w-2 rounded-full" style="background:${color}" aria-hidden="true"></span>`;
  }

  function renderOrdersList() {
    const orders = state.orders;
    if (!orders.length) {
      el.ordersCount.classList.add('hidden');
      el.ordersList.innerHTML = '';
      return;
    }
    el.ordersCount.textContent = `${orders.length} pesanan`;
    el.ordersCount.classList.remove('hidden');
    el.ordersList.innerHTML = orders.map((order) => {
      const active = order.id === state.selectedId;
      return `
        <button type="button" class="order-pick${active ? ' is-active' : ''}" data-order-id="${order.id}" aria-pressed="${active}">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="text-[12px] font-extrabold tracking-tight text-domino-navy">Pesanan #${order.id}</p>
              <p class="mt-0.5 text-[10.5px] font-medium text-slate-400">${D.escapeHtml(D.fmt.dateTime(order.created_at, { compact: true }))}</p>
            </div>
            ${D.orderStatusBadge(order.status)}
          </div>
          <p class="line-clamp-2 text-[12px] font-medium leading-snug text-slate-600">${D.escapeHtml(order.menu_summary)}</p>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-domino-blue">${D.icon('clock', 'h-3.5 w-3.5')}±${D.fmt.int(order.predicted_eta)} menit</span>
            <span class="inline-flex items-center gap-1.5">${riskDot(order.risk_label)}${D.riskBadge(order.risk_label)}</span>
          </div>
        </button>`;
    }).join('');
  }

  function syncOrderSelection() {
    el.ordersList.querySelectorAll('[data-order-id]').forEach((button) => {
      const active = Number(button.dataset.orderId) === state.selectedId;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncUrl() {
    const url = state.selectedId
      ? `/pelanggan/dashboard?order=${state.selectedId}`
      : '/pelanggan/dashboard';
    window.history.replaceState(null, '', url);
  }

  function infoTile(iconName, label, value, tone) {
    return `
      <div class="rounded-2xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-3">
        <div class="flex items-center gap-2 text-slate-400">
          <span class="${tone || 'text-domino-blue'}">${D.icon(iconName, 'h-3.5 w-3.5')}</span>
          <span class="text-[10px] font-bold uppercase tracking-[0.1em]">${D.escapeHtml(label)}</span>
        </div>
        <p class="mt-1.5 break-words text-[12.5px] font-bold leading-snug text-domino-navy">${value}</p>
      </div>`;
  }

  function renderDetailError(message) {
    el.detail.innerHTML = `
      <div class="card p-6 sm:p-8">
        <div class="empty-state">
          <span class="empty-icon !bg-red-50 !text-domino-red">${D.icon('alertCircle', 'h-6 w-6')}</span>
          <h3 class="mt-4 text-base font-extrabold tracking-tight text-domino-navy">Gagal memuat pelacakan</h3>
          <p class="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-slate-500">${D.escapeHtml(message || 'Terjadi kesalahan saat mengambil status pesanan.')}</p>
          <button type="button" class="btn btn-secondary mt-5" data-retry-tracking>${D.icon('refresh', 'h-4 w-4')} Coba Lagi</button>
        </div>
      </div>`;
    el.detail.setAttribute('aria-busy', 'false');
  }

  function renderDetail() {
    const order = state.tracking;
    if (!order) {
      el.detail.innerHTML = '';
      return;
    }

    const currentStep = Math.max(0, Math.min(ORDER_STEPS.length - 1, Number(order.current_step) || 0));
    const isCompleted = Boolean(order.is_completed) || order.status === 'Tiba';
    const progress = Array.isArray(order.progress) ? order.progress : [];
    const eta = Number(order.predicted_eta) || 0;
    const createdMs = new Date(order.created_at).getTime();
    const arrivalMs = createdMs + eta * 60000;
    const arrivalText = Number.isFinite(arrivalMs) ? D.fmt.time(new Date(arrivalMs)) : '-';
    const currentMeta = ORDER_STEPS[currentStep];
    const currentLabel = (progress.find((item) => item.status === order.status) || progress[currentStep] || {}).label
      || 'Status pesanan sedang diperbarui.';
    const railPercent = isCompleted ? 100 : (currentStep / (ORDER_STEPS.length - 1)) * 100;

    const stepsHtml = ORDER_STEPS.map((meta, index) => {
      let stateClass = 'is-upcoming';
      let caption = 'Menunggu';
      if (isCompleted && index === ORDER_STEPS.length - 1) {
        stateClass = 'is-current is-complete';
        caption = 'Tiba';
      } else if (isCompleted || index < currentStep) {
        stateClass = 'is-done';
        caption = 'Selesai';
      } else if (index === currentStep) {
        stateClass = 'is-current';
        caption = 'Berlangsung';
      }
      return `
        <li class="tracker-step ${stateClass}">
          <span class="tracker-dot">${D.icon(meta.icon, 'h-[19px] w-[19px]')}</span>
          <span class="tracker-label">${D.escapeHtml(meta.short)}</span>
          <span class="tracker-caption hidden sm:block">${caption}</span>
        </li>`;
    }).join('');

    const completedBanner = isCompleted ? `
      <div class="form-alert form-alert-success !items-start" role="status">
        <span class="mt-0.5 shrink-0">${D.icon('packageCheck', 'h-4 w-4')}</span>
        <div class="min-w-0">
          <p class="font-bold">Pesanan telah tiba!</p>
          <p class="mt-0.5 font-medium">Pesanan #${order.id} sudah diantarkan oleh kurir. Selamat menikmati pesanan Anda.</p>
        </div>
      </div>` : '';

    const weatherLabel = order.cuaca === 1 ? 'Hujan' : 'Cerah';
    const jamSibukLabel = order.jam_sibuk === 1 ? 'Jam sibuk' : 'Jam normal';

    let courierBody;
    if (order.courier_name) {
      let statusNote;
      if (order.status === 'Diantar') {
        statusNote = 'Kurir sedang menuju alamat Anda. Status akan berubah menjadi Tiba setelah pesanan diterima.';
      } else if (order.status === 'Tiba') {
        statusNote = 'Pesanan telah diantarkan oleh kurir. Terima kasih telah memesan di Domino\'s.';
      } else {
        statusNote = 'Kurir sudah ditugaskan dan akan memperbarui status pengantaran secara bertahap.';
      }
      const batchNote = order.batch_id
        ? `<p class="flex items-start gap-2">${D.icon('route', 'h-3.5 w-3.5 mt-0.5 shrink-0 text-domino-blue')}<span>Termasuk <strong class="font-bold text-domino-navy">Batch #${order.batch_id}</strong>${order.batch_zona ? ` · rute zona ${D.escapeHtml(order.batch_zona)}` : ''}.</span></p>`
        : '';
      courierBody = `
        <div class="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
          ${D.avatarHTML(order.courier_name, 'h-11 w-11 text-xs')}
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-extrabold text-domino-navy">${D.escapeHtml(order.courier_name)}</p>
            <p class="mt-0.5 text-[11px] font-medium text-slate-500">Kurir #${order.courier_id}</p>
          </div>
          ${order.batch_status ? D.batchStatusBadge(order.batch_status) : ''}
        </div>
        <div class="mt-3.5 space-y-2 text-xs leading-relaxed text-slate-500">
          <p class="flex items-start gap-2">${D.icon('info', 'h-3.5 w-3.5 mt-0.5 shrink-0 text-domino-blue')}<span>${D.escapeHtml(statusNote)}</span></p>
          ${batchNote}
        </div>`;
    } else {
      courierBody = `
        <div class="mt-4 flex items-start gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-4">
          <span class="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-400">${D.icon('clock', 'h-4 w-4')}</span>
          <div class="min-w-0">
            <p class="text-[12.5px] font-bold text-domino-navy">Menunggu penugasan kurir</p>
            <p class="mt-1 text-xs leading-relaxed text-slate-500">Admin akan menggabungkan pesanan ini ke rute kurir terdekat. Prediksi ETA tetap dihitung oleh AI sejak pesanan dibuat.</p>
          </div>
        </div>`;
    }

    el.detail.innerHTML = `
      ${completedBanner}

      <div class="card overflow-hidden">
        <div class="relative overflow-hidden bg-gradient-to-br from-domino-navy via-domino-navyLight to-domino-blueDark p-5 text-white sm:p-6">
          <div class="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/[0.06]" aria-hidden="true"></div>
          <div class="pointer-events-none absolute -bottom-24 right-28 h-44 w-44 rounded-full bg-domino-red/20 blur-2xl" aria-hidden="true"></div>
          <div class="relative flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">
                <span>Pesanan #${order.id}</span>
                <span class="text-white/25" aria-hidden="true">•</span>
                <span>${D.escapeHtml(D.fmt.dateTime(order.created_at, { compact: true }))}</span>
              </div>
              <h3 class="mt-2 break-words text-[19px] font-extrabold leading-snug tracking-tight sm:text-[21px]">${D.escapeHtml(order.menu_summary)}</h3>
              <div class="mt-3.5 flex flex-wrap items-center gap-2">
                ${D.orderStatusBadge(order.status)}
                ${D.zonaPill(order.zona)}
              </div>
              <p class="mt-4 max-w-xl text-xs leading-relaxed text-white/55">Status pengantaran diperbarui oleh kurir. Halaman ini menyegarkan data secara otomatis setiap 30 detik.</p>
            </div>
            <div class="w-full shrink-0 rounded-2xl border border-white/15 bg-white/[0.08] p-4 text-center backdrop-blur-sm sm:w-[232px]">
              <p class="text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">Prediksi ETA AI</p>
              <p class="mt-1.5 flex items-baseline justify-center gap-1.5">
                <span class="text-[2.6rem] font-extrabold leading-none tracking-tight">±${eta}</span>
                <span class="text-sm font-bold text-white/65">menit</span>
              </p>
              <p class="mt-2 text-[11px] font-medium text-white/60">${isCompleted ? 'Estimasi tiba pukul' : 'Perkiraan tiba pukul'} <span class="font-bold text-white">${D.escapeHtml(arrivalText)} WIB</span></p>
              <div class="mt-3 border-t border-white/10 pt-3">
                <p class="text-[9.5px] font-bold uppercase tracking-[0.14em] text-white/40">Label Risiko</p>
                <div class="mt-1.5 flex justify-center">${D.riskBadge(order.risk_label)}</div>
              </div>
            </div>
          </div>
        </div>
        <div class="flex flex-col gap-2.5 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div class="flex items-start gap-2.5">
            <span class="mt-0.5 shrink-0 text-domino-blue">${D.icon('sparkles', 'h-4 w-4')}</span>
            <p class="text-[11.5px] leading-relaxed text-slate-500"><strong class="font-bold text-domino-navy">Model Random Forest</strong> menghitung ETA dari jarak, antrean dapur, cuaca, dan jam sibuk.</p>
          </div>
          <span class="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-bold text-slate-400">${D.icon('clock', 'h-3.5 w-3.5')}Dihitung saat pesanan dibuat</span>
        </div>
      </div>

      <div class="card p-5 sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="text-[10.5px] font-bold uppercase tracking-[0.16em] text-domino-red">Domino's Tracker</p>
            <h3 class="mt-1.5 text-[17px] font-extrabold tracking-tight text-domino-navy">Progres Pengantaran</h3>
          </div>
          <span class="badge badge-slate">Tahap ${currentStep + 1} / ${ORDER_STEPS.length}</span>
        </div>

        <div class="tracker mt-7${isCompleted ? ' is-complete' : ''}" role="img" aria-label="Progres pengantaran: tahap ${currentStep + 1} dari ${ORDER_STEPS.length}, status ${D.escapeHtml(order.status)}">
          <div class="tracker-rail" aria-hidden="true"><span class="tracker-rail-fill" style="width:${railPercent}%"></span></div>
          <ol class="tracker-steps">${stepsHtml}</ol>
        </div>

        <div class="mt-6 flex items-start gap-3 rounded-2xl border px-4 py-3.5 ${isCompleted ? 'border-emerald-200 bg-emerald-50/70' : 'border-slate-200/80 bg-slate-50/70'}">
          <span class="mt-0.5 shrink-0 ${isCompleted ? 'text-emerald-600' : 'text-domino-red'}">${D.icon(currentMeta.icon, 'h-4 w-4')}</span>
          <div class="min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Status Saat Ini</p>
            <p class="mt-1 text-[13px] font-extrabold leading-snug text-domino-navy">${D.escapeHtml(currentLabel)}</p>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div class="card p-5 sm:p-6">
          <div class="flex items-start gap-3">
            <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-domino-blueSoft text-domino-blue">${D.icon('receipt', 'h-5 w-5')}</span>
            <div class="min-w-0">
              <h3 class="text-[16px] font-extrabold tracking-tight text-domino-navy">Detail Pesanan</h3>
              <p class="mt-1 text-xs font-medium text-slate-500">Data yang digunakan dapur dan model AI untuk pesanan ini.</p>
            </div>
          </div>

          <div class="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
            <p class="text-[10px] font-bold uppercase tracking-[0.11em] text-slate-400">Menu</p>
            <p class="mt-1 break-words text-[13px] font-bold leading-relaxed text-domino-navy">${D.escapeHtml(order.menu_summary)}</p>
          </div>

          <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            ${infoTile('mapPin', 'Zona', D.escapeHtml(order.zona))}
            ${infoTile('navigation', 'Jarak', `${D.fmt.decimal(order.jarak_km, 1)} km`)}
            ${infoTile(order.cuaca === 1 ? 'rain' : 'sun', 'Cuaca', weatherLabel, order.cuaca === 1 ? 'text-domino-blue' : 'text-amber-500')}
            ${infoTile('clock', 'Jam Sibuk', jamSibukLabel)}
            ${infoTile('flame', 'Antrean Dapur', `${D.fmt.int(order.antrean_dapur)} pesanan`, 'text-domino-red')}
            ${infoTile('receipt', 'Dibuat', D.escapeHtml(D.fmt.dateTime(order.created_at, { compact: true })))}
          </div>
        </div>

        <div class="card p-5 sm:p-6">
          <div class="flex items-start gap-3">
            <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-domino-redSoft text-domino-red">${D.icon('truck', 'h-5 w-5')}</span>
            <div class="min-w-0">
              <h3 class="text-[16px] font-extrabold tracking-tight text-domino-navy">Kurir Pengantar</h3>
              <p class="mt-1 text-xs font-medium text-slate-500">Informasi petugas yang mengantar pesanan Anda.</p>
            </div>
          </div>

          ${courierBody}

          <a href="/pelanggan/order" class="btn btn-secondary mt-4 w-full">
            ${D.icon('plus', 'h-4 w-4')} Pesan Menu Lain
          </a>
        </div>
      </div>`;

    el.detail.setAttribute('aria-busy', 'false');
  }

  async function fetchTracking(id, options) {
    const opts = options || {};
    const seq = ++state.trackingSeq;
    state.detailLoading = true;
    el.detail.setAttribute('aria-busy', 'true');
    if (!opts.silent) renderDetailSkeleton();
    try {
      const data = await D.apiGet(`/api/pelanggan/orders/${id}/tracking`);
      if (seq !== state.trackingSeq) return;
      state.tracking = data;
      renderDetail();
    } catch (error) {
      if (error && error.status === 401) return;
      if (seq !== state.trackingSeq) return;
      const message = (error && error.message) || 'Gagal memuat pelacakan pesanan.';
      if (opts.inlineError) {
        renderDetailError(message);
      } else if (!opts.quiet) {
        D.toast(message, 'error');
      }
    } finally {
      if (seq === state.trackingSeq) {
        state.detailLoading = false;
        el.detail.setAttribute('aria-busy', 'false');
      }
    }
  }

  function updateSubtitle() {
    const count = state.orders.length;
    if (!count) {
      el.subtitle.textContent = 'Belum ada pesanan. Buat pesanan pertama Anda untuk melihat prediksi ETA dan pelacakan.';
    } else if (count === 1) {
      el.subtitle.textContent = '1 pesanan terdaftar. Pantau progres pengantaran dan estimasi tiba dari AI.';
    } else {
      el.subtitle.textContent = `${count} pesanan terdaftar. Pilih pesanan untuk melihat progres dan estimasi tiba.`;
    }
  }

  function showEmptyPage() {
    el.content.classList.add('hidden');
    el.empty.classList.remove('hidden');
    el.ordersCount.classList.add('hidden');
    el.ordersList.innerHTML = '';
    el.detail.innerHTML = '';
  }

  function showContentPage() {
    el.empty.classList.add('hidden');
    el.content.classList.remove('hidden');
  }

  async function loadAll(options) {
    const opts = options || {};
    if (state.loading) return;
    state.loading = true;
    const silent = Boolean(opts.silent && state.loaded);
    D.hideFormAlert(el.error);
    if (opts.button) D.setButtonBusy(opts.button, true, 'Memuat...');

    if (!silent) {
      renderListSkeleton();
      renderDetailSkeleton();
      showContentPage();
    }

    try {
      const orders = await D.apiGet('/api/pelanggan/orders');
      state.orders = Array.isArray(orders) ? orders : [];

      if (!state.orders.length) {
        state.trackingSeq += 1;
        state.selectedId = null;
        state.tracking = null;
        state.loaded = true;
        state.createdFlag = false;
        showEmptyPage();
        updateSubtitle();
        el.lastUpdated.textContent = `Diperbarui ${D.fmt.time(new Date())} WIB`;
        el.lastUpdated.classList.remove('hidden');
        syncUrl();
        return;
      }

      const ids = new Set(state.orders.map((order) => order.id));
      if (!state.selectedId || !ids.has(state.selectedId)) {
        state.selectedId = state.orders[0].id;
      }

      state.loaded = true;
      showContentPage();
      renderOrdersList();
      updateSubtitle();

      await fetchTracking(state.selectedId, {
        silent: true,
        quiet: Boolean(opts.quiet),
        inlineError: !silent
      });

      if (state.createdFlag) {
        state.createdFlag = false;
        D.toast('Pesanan berhasil dibuat! Prediksi ETA dan label risiko sudah dihitung oleh AI.', 'success', {
          title: 'Pesanan diterima'
        });
      }

      el.lastUpdated.textContent = `Diperbarui ${D.fmt.time(new Date())} WIB`;
      el.lastUpdated.classList.remove('hidden');
      if (!opts.quiet) syncUrl();
    } catch (error) {
      if (error && error.status === 401) return;
      const message = (error && error.message) || 'Gagal memuat daftar pesanan.';
      if (silent) {
        if (!opts.quiet) D.toast(message, 'error');
      } else {
        D.showFormAlert(el.error, message, 'error');
        el.content.classList.add('hidden');
      }
    } finally {
      state.loading = false;
      if (opts.button) D.setButtonBusy(opts.button, false);
    }
  }

  async function selectOrder(id) {
    if (state.loading || id === state.selectedId) return;
    state.selectedId = id;
    syncOrderSelection();
    syncUrl();
    el.lastUpdated.textContent = `Diperbarui ${D.fmt.time(new Date())} WIB`;
    el.lastUpdated.classList.remove('hidden');
    await fetchTracking(id, { silent: false, quiet: false, inlineError: true });
  }

  D.initRolePage({
    role: 'pelanggan',
    page: 'pelanggan-dashboard',
    loaderText: 'Memeriksa sesi pelanggan...',
    onReady: function (context) {
      const user = context.user;
      const firstName = (user.nama_lengkap || user.username || 'Pelanggan').split(' ')[0];
      el.greeting.textContent = `${D.wib.greeting()}, ${firstName}`;

      el.refresh.addEventListener('click', () => loadAll({ silent: true, quiet: false, button: el.refresh }));

      el.ordersList.addEventListener('click', (event) => {
        const button = event.target.closest('[data-order-id]');
        if (button) selectOrder(Number(button.dataset.orderId));
      });

      el.detail.addEventListener('click', (event) => {
        if (event.target.closest('[data-retry-tracking]')) {
          loadAll({ silent: true, quiet: false, button: el.refresh });
        }
      });

      // Segarkan status secara berkala saat tab aktif (tanpa mengganggu input pengguna).
      window.setInterval(() => {
        if (document.hidden || state.loading || state.detailLoading || !state.loaded) return;
        loadAll({ silent: true, quiet: true });
      }, 30000);

      loadAll();
    }
  });
})();
