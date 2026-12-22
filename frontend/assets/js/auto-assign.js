/* Auto-Assign & Pengelompokan Rute Kurir: eksekusi Auto-Assign, kesiapan antrean, dan daftar batch. */
(function () {
  'use strict';

  const D = window.Domino;

  const state = {
    orders: [],
    couriers: [],
    batches: [],
    batchFilter: 'Semua',
    running: false,
    loading: false,
    lastResult: null,
    highlightIds: new Set(),
    hashScrolled: false
  };

  const $ = (id) => document.getElementById(id);
  const esc = (value) => D.escapeHtml(value === null || value === undefined ? '' : value);

  /* ------------------------------------------------------------------------\n     Turunan data\n     ------------------------------------------------------------------------ */
  function getWaitingOrders() {
    return state.orders
      .filter((order) => order.status === 'Menunggu' && !order.batch_id)
      .sort((a, b) => {
        const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        return diff !== 0 ? diff : a.id - b.id;
      });
  }

  function getWaitingAssignedCount() {
    return state.orders.filter((order) => order.status === 'Menunggu' && order.batch_id).length;
  }

  function getAvailableCouriers() {
    return state.couriers
      .filter((courier) => courier.status === 'Tersedia')
      .sort((a, b) => (a.total_antaran - b.total_antaran) || (a.id - b.id));
  }

  /* ------------------------------------------------------------------------\n     Skeleton\n     ------------------------------------------------------------------------ */
  function renderSkeletons() {
    $('stat-waiting').textContent = '–';
    $('stat-couriers').textContent = '–';
    $('stat-batches').textContent = '–';
    $('waiting-count').textContent = '…';
    $('available-count').textContent = '…';
    $('waiting-list').innerHTML = Array.from({ length: 3 }).map(() => `
      <div class="flex items-start gap-3 rounded-2xl border border-slate-200/80 px-4 py-3">
        <div class="skeleton h-8 w-8 !rounded-xl"></div>
        <div class="flex-1 space-y-2">
          <div class="skeleton h-3 w-40"></div>
          <div class="skeleton h-2.5 w-56"></div>
        </div>
      </div>`).join('');
    $('available-couriers').innerHTML = Array.from({ length: 2 }).map(() => `
      <div class="flex items-center gap-3 rounded-2xl border border-slate-200/80 px-4 py-3">
        <div class="skeleton h-9 w-9 !rounded-full"></div>
        <div class="flex-1 space-y-2">
          <div class="skeleton h-3 w-36"></div>
          <div class="skeleton h-2.5 w-48"></div>
        </div>
      </div>`).join('');
    $('batch-tabs').innerHTML = '<div class="skeleton mx-2 my-1.5 h-6 w-48"></div>';
    $('batches-grid').innerHTML = Array.from({ length: 3 }).map(() => `
      <div class="card overflow-hidden">
        <div class="space-y-3 border-b border-slate-100 p-5">
          <div class="flex items-center justify-between"><div class="skeleton h-4 w-32"></div><div class="skeleton h-5 w-16 !rounded-full"></div></div>
          <div class="flex items-center gap-3"><div class="skeleton h-10 w-10 !rounded-full"></div><div class="skeleton h-3 w-36"></div></div>
          <div class="skeleton h-2 w-full !rounded-full"></div>
        </div>
        <div class="space-y-3 p-5">
          <div class="skeleton h-3 w-44"></div>
          <div class="skeleton h-3 w-52"></div>
        </div>
      </div>`).join('');
  }

  /* ------------------------------------------------------------------------\n     Render utama\n     ------------------------------------------------------------------------ */
  function renderStats() {
    const waiting = getWaitingOrders().length;
    const available = getAvailableCouriers().length;
    const activeBatches = state.batches.filter((b) => b.status_batch === 'Aktif').length;
    $('stat-waiting').textContent = D.fmt.int(waiting);
    $('stat-couriers').textContent = D.fmt.int(available);
    $('stat-batches').textContent = `${D.fmt.int(activeBatches)} / ${D.fmt.int(state.batches.length)}`;
  }

  function renderWaitingList() {
    const waiting = getWaitingOrders();
    const assignedWaiting = getWaitingAssignedCount();
    const countBadge = $('waiting-count');
    countBadge.textContent = `${waiting.length} pesanan`;
    countBadge.className = waiting.length ? 'badge badge-amber shrink-0' : 'badge badge-slate shrink-0';

    const note = assignedWaiting > 0
      ? `<p class="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11.5px] font-medium leading-relaxed text-slate-500">
          ${D.icon('info', 'mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400')}
          <span>${assignedWaiting} pesanan Menunggu lainnya sudah tertaut ke batch dan tinggal menunggu diproses kurir.</span>
        </p>`
      : '';

    if (!waiting.length) {
      $('waiting-list').innerHTML = `
        <div class="empty-state rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-8">
          <span class="empty-icon bg-white">${D.icon('checkCircle', 'h-6 w-6 text-emerald-500')}</span>
          <h4 class="mt-3 text-sm font-extrabold text-domino-navy">Antrean bersih</h4>
          <p class="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">Tidak ada pesanan Menunggu tanpa batch. Semua pesanan sudah ditugaskan atau belum ada pesanan baru.</p>
        </div>${note}`;
      return;
    }

    const items = waiting.map((order) => `
      <div class="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3">
        <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[11px] font-extrabold text-amber-700">#${order.id}</span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="truncate text-[13px] font-extrabold text-domino-navy">${esc(order.customer_name)}</p>
            ${D.zonaPill(order.zona)}
          </div>
          <p class="mt-0.5 truncate text-xs font-medium text-slate-500">${esc(order.menu_summary)}</p>
          <div class="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] font-semibold text-slate-500">
            <span class="inline-flex items-center gap-1">${D.icon('clock', 'h-3.5 w-3.5 text-slate-400')} ${order.predicted_eta} mnt</span>
            ${D.riskBadge(order.risk_label)}
            <span class="inline-flex items-center gap-1 text-slate-400">${D.icon('clock', 'h-3.5 w-3.5')} ${esc(D.fmt.timeAgo(order.created_at))}</span>
          </div>
        </div>
      </div>`).join('');

    $('waiting-list').innerHTML = `<div class="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">${items}</div>${note}`;
  }

  function renderAvailableCouriers() {
    const couriers = getAvailableCouriers();
    const countBadge = $('available-count');
    countBadge.textContent = `${couriers.length} kurir`;
    countBadge.className = couriers.length ? 'badge badge-green shrink-0' : 'badge badge-slate shrink-0';

    if (!couriers.length) {
      $('available-couriers').innerHTML = `
        <div class="empty-state rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-8">
          <span class="empty-icon bg-white">${D.icon('users', 'h-6 w-6')}</span>
          <h4 class="mt-3 text-sm font-extrabold text-domino-navy">Tidak ada kurir Tersedia</h4>
          <p class="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">Selesaikan batch aktif atau ubah status kurir menjadi Tersedia terlebih dahulu sebelum menjalankan Auto-Assign.</p>
          <a href="/admin/couriers" class="btn btn-secondary btn-sm mt-4">${D.icon('users', 'h-4 w-4')} Buka Manajemen Kurir</a>
        </div>`;
      return;
    }

    const items = couriers.map((courier, index) => `
      <div class="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3">
        <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-extrabold text-slate-600" title="Urutan pemilihan ke-${index + 1}">${index + 1}</span>
        ${D.avatarHTML(courier.nama_kurir, 'h-9 w-9 text-[11px]')}
        <div class="min-w-0 flex-1">
          <p class="truncate text-[13px] font-extrabold text-domino-navy">${esc(courier.nama_kurir)}</p>
          <p class="mt-0.5 truncate text-[11.5px] font-medium text-slate-500">Total antaran ${D.fmt.int(courier.total_antaran)} · ${courier.active_batches || 0} batch aktif</p>
        </div>
        ${D.courierStatusBadge(courier.status)}
      </div>`).join('');

    $('available-couriers').innerHTML = `${items}
      <p class="mt-3 flex items-start gap-2 rounded-xl bg-emerald-50/70 px-3.5 py-2.5 text-[11.5px] font-medium leading-relaxed text-emerald-800">
        ${D.icon('info', 'mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600')}
        <span>Kurir urutan ke-1 dipilih untuk batch pertama, urutan ke-2 untuk batch berikutnya, dan seterusnya sesuai urutan antrean pesanan.</span>
      </p>`;
  }

  function renderTabs() {
    const active = state.batches.filter((b) => b.status_batch === 'Aktif').length;
    const done = state.batches.filter((b) => b.status_batch === 'Selesai').length;
    const tabs = [
      { key: 'Semua', label: 'Semua', count: state.batches.length },
      { key: 'Aktif', label: 'Aktif', count: active },
      { key: 'Selesai', label: 'Selesai', count: done }
    ];
    $('batch-tabs').innerHTML = tabs.map((tab) => {
      const isActive = state.batchFilter === tab.key;
      return `<button type="button" class="tab-btn${isActive ? ' is-active' : ''}" role="tab" aria-selected="${isActive ? 'true' : 'false'}" data-batch-filter="${tab.key}">
        ${tab.label}<span class="tab-count">${tab.count}</span>
      </button>`;
    }).join('');
  }

  function renderBatchCard(batch) {
    const orders = Array.isArray(batch.orders) ? batch.orders.slice().sort((a, b) => a.id - b.id) : [];
    const total = Number(batch.jumlah_pesanan) || orders.length;
    const remaining = Number(batch.jumlah_belum_tiba) || 0;
    const done = Math.max(0, total - remaining);
    const percent = total > 0 ? Math.round((done / total) * 100) : 100;
    const isDone = batch.status_batch === 'Selesai';
    const isNew = state.highlightIds.has(batch.id);

    const orderRows = orders.length
      ? orders.map((order) => `
          <div class="flex items-start gap-3 px-5 py-3.5">
            <span class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[10.5px] font-extrabold text-slate-600">#${order.id}</span>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <p class="truncate text-[13px] font-bold text-domino-navy">${esc(order.customer_name)}</p>
                ${D.orderStatusBadge(order.status)}
              </div>
              <p class="mt-0.5 truncate text-xs font-medium text-slate-500">${esc(order.menu_summary)}</p>
              <div class="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] font-semibold text-slate-500">
                <span class="inline-flex items-center gap-1">${D.icon('clock', 'h-3.5 w-3.5 text-slate-400')} ${order.predicted_eta} mnt</span>
                ${D.riskBadge(order.risk_label)}
              </div>
            </div>
          </div>`).join('')
      : '<div class="px-5 py-6 text-center text-xs font-medium text-slate-500">Tidak ada pesanan tersisa di batch ini.</div>';

    return `
      <article id="batch-${batch.id}" class="card scroll-mt-28 overflow-hidden ${isNew ? 'ring-2 ring-domino-blue/60 ring-offset-2 ring-offset-domino-soft' : ''}">
        <div class="border-b border-slate-100 p-5">
          <div class="flex items-start justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-[15px] font-extrabold tracking-tight text-domino-navy">Batch #${batch.id}</h3>
              ${D.zonaPill(batch.zona)}
              ${D.batchStatusBadge(batch.status_batch)}
              ${isNew ? '<span class="badge badge-violet">Baru</span>' : ''}
            </div>
            <span class="whitespace-nowrap pt-0.5 text-[11px] font-semibold text-slate-400" title="${esc(D.fmt.dateTime(batch.waktu_dibuat))}">${esc(D.fmt.dateTime(batch.waktu_dibuat, { compact: true }))}</span>
          </div>

          <div class="mt-4 flex items-center gap-3">
            ${D.avatarHTML(batch.courier_name, 'h-10 w-10 text-xs')}
            <div class="min-w-0 flex-1">
              <p class="truncate text-[13.5px] font-bold text-domino-navy">${esc(batch.courier_name)}</p>
              <p class="mt-0.5 text-[11.5px] font-medium text-slate-500">Kurir · ${done}/${total} pesanan tiba</p>
            </div>
            <span class="text-right">
              <span class="block text-lg font-extrabold leading-none tracking-tight text-domino-navy">${percent}%</span>
              <span class="mt-1 block text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">Selesai</span>
            </span>
          </div>

          <div class="progress mt-3.5 ${isDone ? 'is-green' : ''}"><span style="width:${percent}%"></span></div>
        </div>
        <div class="divide-y divide-slate-100">${orderRows}</div>
      </article>`;
  }

  function renderBatches() {
    const filter = state.batchFilter;
    const filtered = filter === 'Semua'
      ? state.batches
      : state.batches.filter((batch) => batch.status_batch === filter);
    const grid = $('batches-grid');

    if (!state.batches.length) {
      grid.innerHTML = `
        <div class="card col-span-full">
          <div class="empty-state py-12">
            <span class="empty-icon">${D.icon('route', 'h-6 w-6')}</span>
            <h3 class="mt-3 text-sm font-extrabold text-domino-navy">Belum ada batch pengantaran</h3>
            <p class="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">Klik <strong class="font-bold text-domino-navy">Jalankan Auto-Assign</strong> di atas untuk mengelompokkan pesanan Menunggu menjadi batch rute kurir.</p>
          </div>
        </div>`;
      return;
    }

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="card col-span-full">
          <div class="empty-state py-12">
            <span class="empty-icon">${D.icon('layers', 'h-6 w-6')}</span>
            <h3 class="mt-3 text-sm font-extrabold text-domino-navy">Tidak ada batch berstatus ${esc(filter)}</h3>
            <p class="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">Pilih tab lain untuk melihat batch dengan status berbeda.</p>
          </div>
        </div>`;
      return;
    }

    grid.innerHTML = filtered.map(renderBatchCard).join('');
  }

  function renderAll() {
    renderStats();
    renderWaitingList();
    renderAvailableCouriers();
    renderTabs();
    renderBatches();

    if (!state.hashScrolled && window.location.hash) {
      state.hashScrolled = true;
      const targetId = window.location.hash.slice(1);
      const target = targetId ? document.getElementById(targetId) : null;
      if (target && target.closest('#batches-grid')) {
        setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          target.classList.add('ring-2', 'ring-domino-blue/60', 'ring-offset-2', 'ring-offset-domino-soft');
          setTimeout(() => target.classList.remove('ring-2', 'ring-domino-blue/60', 'ring-offset-2', 'ring-offset-domino-soft'), 2400);
        }, 80);
      }
    }
  }

  /* ------------------------------------------------------------------------\n     Panel hasil Auto-Assign\n     ------------------------------------------------------------------------ */
  function renderResultPanel() {
    const container = $('auto-assign-result');
    const result = state.lastResult;
    if (!result) {
      container.classList.add('hidden');
      container.innerHTML = '';
      return;
    }

    const hasCreated = result.batches_created > 0 && Array.isArray(result.batches) && result.batches.length > 0;
    if (hasCreated) {
      container.innerHTML = `
        <div class="card overflow-hidden border-emerald-200/80" role="status">
          <div class="flex items-start gap-3 border-b border-slate-100 bg-emerald-50/60 px-5 py-4 sm:px-6">
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">${D.icon('checkCircle', 'h-5 w-5')}</span>
            <div class="min-w-0 flex-1">
              <p class="text-[10.5px] font-bold uppercase tracking-[0.14em] text-emerald-700">Auto-Assign berhasil</p>
              <p class="mt-0.5 text-sm font-extrabold leading-snug text-domino-navy">${esc(result.message)}</p>
            </div>
            <button type="button" class="icon-btn shrink-0" id="dismiss-result-panel" aria-label="Tutup ringkasan hasil Auto-Assign">${D.icon('x', 'h-4 w-4')}</button>
          </div>
          <div class="grid grid-cols-1 gap-3 p-5 sm:grid-cols-3 sm:p-6">
            <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
              <p class="text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-400">Batch dibuat</p>
              <p class="mt-1 text-2xl font-extrabold leading-none text-domino-navy">${D.fmt.int(result.batches_created)}</p>
            </div>
            <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
              <p class="text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-400">Pesanan ditugaskan</p>
              <p class="mt-1 text-2xl font-extrabold leading-none text-domino-navy">${D.fmt.int(result.orders_assigned)}</p>
            </div>
            <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
              <p class="text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-400">Sisa antrean Menunggu</p>
              <p class="mt-1 text-2xl font-extrabold leading-none text-domino-navy">${D.fmt.int(result.remaining_waiting_orders)}</p>
            </div>
          </div>
          <div class="px-5 pb-5 sm:px-6 sm:pb-6">
            <p class="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-400">Batch yang baru dibuat — klik untuk melihat detail</p>
            <div class="flex flex-wrap gap-2">
              ${result.batches.map((batch) => `
                <a href="#batch-${batch.id}" class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-domino-navy transition-colors duration-150 hover:border-domino-blue/40 hover:bg-sky-50">
                  <span class="text-domino-blue">#${batch.id}</span>
                  <span>${esc(batch.zona)} · ${esc(batch.courier_name)}</span>
                  <span class="font-semibold text-slate-400">(${batch.jumlah_pesanan} pesanan)</span>
                </a>`).join('')}
            </div>
          </div>
        </div>`;
    } else {
      const extra = result.remaining_waiting_orders > 0
        ? `${result.remaining_waiting_orders} pesanan Menunggu masih berada di antrean. Penyebab umum: tidak ada kurir berstatus Tersedia, atau pesanan belum memenuhi syarat penugasan.`
        : 'Semua pesanan Menunggu sudah memiliki batch, sehingga tidak ada yang perlu ditugaskan ulang.';
      container.innerHTML = `
        <div class="card flex flex-col gap-4 border-sky-200/80 bg-sky-50/50 p-5 sm:flex-row sm:items-start sm:p-6" role="status">
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-domino-blue shadow-sm">${D.icon('info', 'h-5 w-5')}</span>
          <div class="min-w-0 flex-1">
            <p class="text-[10.5px] font-bold uppercase tracking-[0.14em] text-domino-blue">Auto-Assign dijalankan</p>
            <p class="mt-0.5 text-sm font-extrabold leading-snug text-domino-navy">${esc(result.message)}</p>
            <p class="mt-1.5 text-xs leading-relaxed text-slate-600">${extra}</p>
          </div>
          <button type="button" class="icon-btn shrink-0" id="dismiss-result-panel" aria-label="Tutup ringkasan hasil Auto-Assign">${D.icon('x', 'h-4 w-4')}</button>
        </div>`;
    }
    container.classList.remove('hidden');
  }

  /* ------------------------------------------------------------------------\n     Load & aksi\n     ------------------------------------------------------------------------ */
  function showError(message) {
    $('auto-content').classList.add('hidden');
    const banner = $('auto-error');
    banner.className = '';
    banner.innerHTML = `
      <div class="card flex flex-col items-center justify-center px-6 py-12 text-center">
        <span class="empty-icon bg-red-50 text-red-500">${D.icon('alert', 'h-6 w-6')}</span>
        <h3 class="mt-4 text-base font-extrabold text-domino-navy">Gagal memuat data Auto-Assign</h3>
        <p class="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">${esc(message)}</p>
        <button type="button" id="retry-auto" class="btn btn-primary mt-5">${D.icon('refresh', 'h-4 w-4')} Coba Lagi</button>
      </div>`;
    const retry = $('retry-auto');
    if (retry) retry.addEventListener('click', () => loadData());
  }

  async function loadData() {
    state.loading = true;
    const runBtn = $('run-auto-assign');
    runBtn.disabled = true;
    $('auto-error').className = 'hidden';
    $('auto-error').innerHTML = '';
    $('auto-content').classList.remove('hidden');
    renderSkeletons();
    try {
      const [orders, couriers, batches] = await Promise.all([
        D.apiGet('/api/admin/orders'),
        D.apiGet('/api/admin/couriers'),
        D.apiGet('/api/admin/batches')
      ]);
      state.orders = Array.isArray(orders) ? orders : [];
      state.couriers = Array.isArray(couriers) ? couriers : [];
      state.batches = Array.isArray(batches) ? batches : [];
      state.loading = false;
      renderAll();
    } catch (error) {
      state.loading = false;
      if (error && error.status === 401) return;
      showError((error && error.message) || 'Terjadi kesalahan saat memuat data Auto-Assign.');
    } finally {
      if (!state.running) runBtn.disabled = false;
    }
  }

  async function runAutoAssign() {
    if (state.running || state.loading) return;
    state.running = true;
    const btn = $('run-auto-assign');
    D.setButtonBusy(btn, true, 'Menjalankan Auto-Assign...');
    try {
      const result = await D.apiPost('/api/admin/auto-assign');
      state.lastResult = result;
      state.highlightIds = new Set((result.batches || []).map((batch) => batch.id));
      state.batchFilter = 'Semua';
      renderResultPanel();
      if (result.batches_created > 0) {
        D.toast(result.message, 'success', { title: 'Auto-Assign selesai' });
      } else {
        D.toast(result.message, 'info', { title: 'Tidak ada batch baru' });
      }
      await loadData();
      if (result.batches_created > 0 && result.batches.length) {
        const firstNew = document.getElementById(`batch-${result.batches[0].id}`);
        if (firstNew) {
          const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          setTimeout(() => firstNew.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }), 120);
        }
      }
    } catch (error) {
      if (error && error.status === 401) return;
      D.toast((error && error.message) || 'Gagal menjalankan Auto-Assign. Silakan coba lagi.', 'error', { title: 'Auto-Assign gagal' });
    } finally {
      state.running = false;
      D.setButtonBusy(btn, false);
    }
  }

  function bindEvents() {
    $('run-auto-assign').addEventListener('click', runAutoAssign);

    $('batch-tabs').addEventListener('click', (event) => {
      const btn = event.target.closest('[data-batch-filter]');
      if (!btn) return;
      const next = btn.dataset.batchFilter;
      if (!next || next === state.batchFilter) return;
      state.batchFilter = next;
      renderTabs();
      renderBatches();
    });

    $('auto-assign-result').addEventListener('click', (event) => {
      if (event.target.closest('#dismiss-result-panel')) {
        state.lastResult = null;
        renderResultPanel();
      }
    });
  }

  D.initAdminPage({
    page: 'auto-assign',
    onReady: function () {
      bindEvents();
      loadData();
    }
  });
})();
