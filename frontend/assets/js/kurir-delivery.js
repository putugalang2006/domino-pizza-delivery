/* Detail Pengantaran Kurir: detail batch dan tombol update status berurutan. */
(function () {
  'use strict';

  const D = window.Domino;

  const el = {
    subtitle: document.getElementById('delivery-subtitle'),
    refresh: document.getElementById('btn-refresh'),
    lastUpdated: document.getElementById('delivery-last-updated'),
    error: document.getElementById('delivery-error'),
    empty: document.getElementById('delivery-empty'),
    content: document.getElementById('delivery-content'),
    hero: document.getElementById('batch-hero'),
    orderList: document.getElementById('order-list'),
    orderCount: document.getElementById('order-count')
  };

  const ORDER_STEPS = [
    { status: 'Menunggu', label: 'Diterima', icon: 'receipt' },
    { status: 'Diproses', label: 'Diproses', icon: 'flame' },
    { status: 'Diantar', label: 'Diantar', icon: 'truck' },
    { status: 'Tiba', label: 'Tiba', icon: 'checkCircle' }
  ];

  const NEXT_ACTION = {
    Menunggu: { next: 'Diproses', label: 'Proses Pesanan', busy: 'Memproses...', icon: 'flame' },
    Diproses: { next: 'Diantar', label: 'Mulai Antar', busy: 'Memperbarui...', icon: 'truck' },
    Diantar: { next: 'Tiba', label: 'Tandai Tiba', busy: 'Menyelesaikan...', icon: 'checkCircle' }
  };

  const params = new URLSearchParams(window.location.search);
  const rawBatch = params.get('batch');
  const parsedBatch = rawBatch !== null && /^\d+$/.test(rawBatch) ? Number(rawBatch) : null;
  const parsedOrder = params.get('order') !== null && /^\d+$/.test(params.get('order')) ? Number(params.get('order')) : null;

  const state = {
    batchId: parsedBatch && parsedBatch > 0 ? parsedBatch : null,
    highlightOrderId: parsedOrder || null,
    batch: null,
    courier: null,
    activeBatches: [],
    loading: false,
    loaded: false,
    updating: false,
    scrolledToHighlight: false
  };

  function renderSkeleton() {
    el.hero.innerHTML = '<div class="card p-5 sm:p-6"><div class="skeleton h-28 w-full"></div></div>';
    el.orderList.innerHTML = [0, 1].map(() => '<div class="card p-5 sm:p-6"><div class="skeleton h-24 w-full"></div></div>').join('');
    el.orderCount.classList.add('hidden');
  }

  function miniTrack(status) {
    const index = Math.max(0, ORDER_STEPS.findIndex((step) => step.status === status));
    const complete = status === 'Tiba';
    return `<div class="mini-track" aria-hidden="true">${ORDER_STEPS.map((step, i) => {
      let cls = '';
      if (complete || i < index) cls = 'is-done';
      else if (i === index) cls = 'is-current';
      return `<span class="${cls}"></span>`;
    }).join('')}</div>`;
  }

  function renderHero() {
    const batch = state.batch;
    const courier = state.courier;
    const total = batch.jumlah_pesanan;
    const remaining = batch.jumlah_belum_tiba;
    const done = Math.max(0, total - remaining);
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    const complete = batch.status_batch === 'Selesai';

    const banner = complete
      ? `<div class="form-alert form-alert-success !items-start" role="status">
          <span class="mt-0.5 shrink-0">${D.icon('packageCheck', 'h-4 w-4')}</span>
          <div class="min-w-0">
            <p class="font-bold">Batch #${batch.id} telah selesai</p>
            <p class="mt-1 font-medium">Semua pesanan dalam batch ini sudah berstatus Tiba.${courier.status === 'Tersedia' ? ' Anda otomatis kembali berstatus Tersedia.' : ''}</p>
          </div>
          <a href="/kurir/dashboard" class="ml-auto ${complete ? '' : 'hidden'} shrink-0 rounded-lg text-[12.5px] font-bold underline decoration-1 underline-offset-2 hover:opacity-80">Kembali ke Dashboard</a>
        </div>`
      : '';

    el.hero.innerHTML = `
      <div class="space-y-4">
        <div class="card overflow-hidden">
          <div class="relative overflow-hidden bg-gradient-to-br from-domino-navy via-domino-navyLight to-domino-blueDark p-5 text-white sm:p-6">
            <div class="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/[0.06]" aria-hidden="true"></div>
            <div class="pointer-events-none absolute -bottom-24 right-24 h-44 w-44 rounded-full bg-domino-red/20 blur-2xl" aria-hidden="true"></div>
            <div class="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-3">
                  <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10">${D.icon('route', 'h-5 w-5')}</span>
                  <div class="min-w-0">
                    <p class="text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">Detail Batch</p>
                    <div class="mt-0.5 flex flex-wrap items-center gap-2">
                      <h3 class="text-xl font-extrabold tracking-tight">Batch #${batch.id}</h3>
                      ${D.batchStatusBadge(batch.status_batch)}
                    </div>
                  </div>
                </div>
                <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-white/70">
                  <span class="inline-flex items-center gap-1.5">${D.icon('mapPin', 'h-3.5 w-3.5')}Zona ${D.escapeHtml(batch.zona)}</span>
                  <span class="inline-flex items-center gap-1.5">${D.icon('clock', 'h-3.5 w-3.5')}Dibuat ${D.escapeHtml(D.fmt.dateTime(batch.waktu_dibuat, { compact: true }))}</span>
                  <span class="inline-flex items-center gap-1.5">${D.icon('layers', 'h-3.5 w-3.5')}${state.activeBatches.length} batch aktif</span>
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/10 p-3 backdrop-blur-sm">
                ${D.avatarHTML(courier.nama_kurir, 'h-11 w-11 text-xs')}
                <div class="min-w-0">
                  <p class="truncate text-sm font-bold text-white">${D.escapeHtml(courier.nama_kurir)}</p>
                  <div class="mt-1 flex flex-wrap items-center gap-2">
                    ${D.courierStatusBadge(courier.status)}
                    <span class="text-[10.5px] font-bold uppercase tracking-[0.1em] text-white/45">Kurir #${courier.id}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="p-5 sm:p-6">
            <div class="grid gap-3 sm:grid-cols-3">
              <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
                <p class="text-[10px] font-bold uppercase tracking-[0.11em] text-slate-400">Total Pesanan</p>
                <p class="mt-1 text-xl font-extrabold text-domino-navy">${total}</p>
              </div>
              <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
                <p class="text-[10px] font-bold uppercase tracking-[0.11em] text-slate-400">Belum Tiba</p>
                <p class="mt-1 text-xl font-extrabold text-domino-red">${remaining}</p>
              </div>
              <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
                <p class="text-[10px] font-bold uppercase tracking-[0.11em] text-slate-400">Sudah Tiba</p>
                <p class="mt-1 text-xl font-extrabold text-emerald-600">${done}</p>
              </div>
            </div>
            <div class="mt-5">
              <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">
                <span>Progres pengantaran batch</span>
                <span class="text-domino-navy">${done} / ${total} Tiba</span>
              </div>
              <div class="progress mt-2"><span style="width:${percent}%"></span></div>
            </div>
          </div>
        </div>
        ${banner}
      </div>`;

    el.subtitle.textContent = complete
      ? `Batch #${batch.id} selesai · seluruh pesanan telah Tiba.`
      : `Batch #${batch.id} · Zona ${batch.zona} · ${done}/${total} pesanan Tiba.`;
  }

  function renderOrder(order) {
    const action = NEXT_ACTION[order.status];
    const currentIndex = ORDER_STEPS.findIndex((step) => step.status === order.status);
    const nextInfo = action ? ORDER_STEPS[currentIndex + 1] : null;
    const highlighted = state.highlightOrderId === order.id;
    const weatherIcon = order.cuaca === 1 ? 'rain' : 'sun';
    const weatherLabel = order.cuaca === 1 ? 'Hujan' : 'Cerah';

    const actionHtml = action
      ? `<button type="button" class="btn btn-primary w-full" data-advance="${order.id}" data-next="${action.next}"${state.updating ? ' disabled' : ''}>
          ${D.icon(action.icon, 'h-4 w-4')} ${action.label}
        </button>
        <p class="text-center text-[11px] font-medium leading-relaxed text-slate-400">
          Saat ini <strong class="font-bold text-slate-500">${D.escapeHtml(order.status)}</strong> → berikutnya <strong class="font-bold text-domino-navy">${D.escapeHtml(action.next)}</strong>
        </p>`
      : `<div class="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] font-bold text-emerald-700">
          ${D.icon('checkCircle', 'h-4 w-4')} Pesanan telah Tiba
        </div>
        <p class="text-center text-[11px] font-medium text-slate-400">Tidak ada perubahan status lagi.</p>`;

    return `
      <article id="order-card-${order.id}" class="card overflow-hidden scroll-mt-24${highlighted ? ' ring-2 ring-domino-red ring-offset-2' : ''}">
        <div class="p-5 sm:p-6">
          <div class="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div class="min-w-0 flex-1">
              <div class="flex min-w-0 items-start gap-3">
                <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-domino-blueSoft text-domino-blue">${D.icon('package', 'h-5 w-5')}</span>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <h4 class="text-[15px] font-extrabold tracking-tight text-domino-navy">#${order.id} · ${D.escapeHtml(order.customer_name)}</h4>
                    ${D.orderStatusBadge(order.status)}
                    ${D.riskBadge(order.risk_label)}
                  </div>
                  <p class="mt-1 break-words text-[13px] font-medium leading-relaxed text-slate-600">${D.escapeHtml(order.menu_summary)}</p>
                </div>
              </div>
              <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500">
                <span class="inline-flex items-center gap-1.5">${D.icon('mapPin', 'h-3.5 w-3.5 text-domino-blue')}Zona ${D.escapeHtml(order.zona)}</span>
                <span class="inline-flex items-center gap-1.5">${D.icon('navigation', 'h-3.5 w-3.5 text-domino-blue')}${D.fmt.decimal(order.jarak_km, 1)} km</span>
                <span class="inline-flex items-center gap-1.5">${D.icon(weatherIcon, `h-3.5 w-3.5 ${order.cuaca === 1 ? 'text-domino-blue' : 'text-amber-500'}`)}${weatherLabel}</span>
                <span class="inline-flex items-center gap-1.5">${D.icon('clock', 'h-3.5 w-3.5 text-domino-blue')}ETA ±${D.fmt.int(order.predicted_eta)} mnt</span>
                <span class="inline-flex items-center gap-1.5">${D.icon('receipt', 'h-3.5 w-3.5 text-domino-blue')}Dibuat ${D.escapeHtml(D.fmt.dateTime(order.created_at, { compact: true }))}</span>
              </div>
              <div class="mt-4 max-w-sm">
                ${miniTrack(order.status)}
                <div class="mt-1.5 flex justify-between text-[10px] font-bold uppercase tracking-[0.06em] text-slate-400">
                  <span>Tahap ${currentIndex + 1} dari ${ORDER_STEPS.length}${nextInfo ? ` · berikutnya ${D.escapeHtml(nextInfo.label)}` : ' · selesai'}</span>
                  <span>${D.escapeHtml(order.status)}</span>
                </div>
              </div>
            </div>
            <div class="flex shrink-0 flex-col justify-center gap-2.5 lg:w-[230px]">
              ${actionHtml}
            </div>
          </div>
        </div>
      </article>`;
  }

  function renderOrders() {
    const orders = state.batch.orders || [];
    el.orderCount.textContent = `${orders.length} pesanan`;
    el.orderCount.classList.remove('hidden');
    if (!orders.length) {
      el.orderList.innerHTML = `
        <div class="card p-8">
          <div class="empty-state">
            <span class="empty-icon">${D.icon('inbox', 'h-6 w-6')}</span>
            <h3 class="mt-4 text-base font-extrabold tracking-tight text-domino-navy">Batch tanpa pesanan</h3>
            <p class="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-slate-500">Belum ada pesanan yang tergabung dalam batch ini.</p>
          </div>
        </div>`;
      return;
    }
    el.orderList.innerHTML = orders.map(renderOrder).join('');

    if (!state.scrolledToHighlight && state.highlightOrderId) {
      const target = document.getElementById(`order-card-${state.highlightOrderId}`);
      if (target) {
        state.scrolledToHighlight = true;
        setTimeout(() => {
          target.scrollIntoView({ behavior: D.prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
        }, 120);
      }
    }
  }

  function render() {
    renderHero();
    renderOrders();
    el.lastUpdated.textContent = `Diperbarui ${D.fmt.time(new Date())} WIB`;
    el.lastUpdated.classList.remove('hidden');
  }

  function showNoBatch() {
    el.subtitle.textContent = 'Pilih batch aktif dari dashboard untuk melihat detail pengantaran.';
    el.refresh.classList.add('hidden');
    el.content.classList.add('hidden');
    el.empty.classList.remove('hidden');
  }

  async function loadData(options) {
    const opts = options || {};
    if (!state.batchId || state.loading) return;
    state.loading = true;
    const silent = Boolean(opts.silent && state.loaded);
    if (!silent) renderSkeleton();
    D.hideFormAlert(el.error);
    el.content.classList.remove('hidden');
    if (!el.refresh.classList.contains('hidden')) D.setButtonBusy(el.refresh, true, 'Memuat...');
    try {
      const results = await Promise.all([
        D.apiGet(`/api/kurir/batches/${state.batchId}`),
        D.apiGet('/api/kurir/deliveries')
      ]);
      state.batch = results[0];
      state.courier = results[1].courier;
      state.activeBatches = results[1].batches || [];
      state.loaded = true;
      render();
    } catch (error) {
      if (error && error.status === 401) return;
      if (state.loaded) {
        D.toast((error && error.message) || 'Gagal memuat detail batch.', 'error');
      } else {
        D.showFormAlert(el.error, (error && error.message) || 'Gagal memuat detail batch.', 'error');
        el.content.classList.add('hidden');
      }
    } finally {
      state.loading = false;
      if (!el.refresh.classList.contains('hidden')) D.setButtonBusy(el.refresh, false);
    }
  }

  async function handleAdvance(button) {
    if (state.updating || !state.batch) return;
    const orderId = Number(button.dataset.advance);
    const order = (state.batch.orders || []).find((item) => item.id === orderId);
    if (!order) return;
    const meta = NEXT_ACTION[order.status];
    if (!meta) return;

    const confirmed = await D.confirmDialog({
      title: `Perbarui status pesanan #${order.id}?`,
      message: `Status pesanan akan diubah dari <strong>${D.escapeHtml(order.status)}</strong> menjadi <strong>${D.escapeHtml(meta.next)}</strong>.`,
      details: `<p><strong class="font-bold text-domino-navy">Pelanggan:</strong> ${D.escapeHtml(order.customer_name)}</p>
        <p class="mt-1"><strong class="font-bold text-domino-navy">Menu:</strong> ${D.escapeHtml(order.menu_summary)}</p>
        <p class="mt-1">Perubahan status tidak dapat dibatalkan atau diulang.</p>`,
      confirmText: `Ya, ubah ke ${meta.next}`,
      cancelText: 'Batal',
      tone: 'primary',
      iconName: meta.icon
    });
    if (!confirmed) return;
    if (state.updating) return;
    state.updating = true;
    const buttons = Array.from(el.orderList.querySelectorAll('[data-advance]'));
    buttons.forEach((b) => { b.disabled = true; });
    D.setButtonBusy(button, true, meta.busy);
    try {
      const result = await D.apiPatch(`/api/kurir/orders/${order.id}/status`, { status: meta.next });
      D.toast(result.message || `Status pesanan #${order.id} diperbarui menjadi ${meta.next}.`, 'success', {
        title: `Pesanan #${order.id} → ${meta.next}`
      });
      await loadData({ silent: true });
    } catch (error) {
      if (error && error.status === 401) return;
      D.toast((error && error.message) || 'Gagal memperbarui status pesanan.', 'error');
      if (error && error.status === 409) {
        await loadData({ silent: true });
      }
    } finally {
      state.updating = false;
      if (document.body.contains(button)) D.setButtonBusy(button, false);
      el.orderList.querySelectorAll('[data-advance]').forEach((b) => { b.disabled = false; });
    }
  }

  D.initRolePage({
    role: 'kurir',
    page: 'kurir-delivery',
    activeNav: 'kurir-dashboard',
    loaderText: 'Memuat detail pengantaran...',
    onReady: function () {
      el.refresh.addEventListener('click', () => loadData());
      el.orderList.addEventListener('click', (event) => {
        const button = event.target.closest('[data-advance]');
        if (button) handleAdvance(button);
      });
      if (!state.batchId) {
        showNoBatch();
        return;
      }
      loadData();
    }
  });
})();
