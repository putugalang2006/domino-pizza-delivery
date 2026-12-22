/* Dashboard Kurir: ringkasan tugas dan daftar batch aktif milik kurir yang login. */
(function () {
  'use strict';

  const D = window.Domino;

  const el = {
    greeting: document.getElementById('kurir-greeting'),
    subtitle: document.getElementById('kurir-subtitle'),
    refresh: document.getElementById('btn-refresh'),
    lastUpdated: document.getElementById('kurir-last-updated'),
    error: document.getElementById('kurir-error'),
    content: document.getElementById('kurir-content'),
    summary: document.getElementById('courier-summary'),
    batchList: document.getElementById('batch-list'),
    batchCount: document.getElementById('batch-count')
  };

  const state = { data: null, loading: false, loaded: false };

  function renderSkeleton() {
    el.summary.innerHTML = `
      <div class="card p-5 sm:p-6">
        <div class="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div class="flex items-center gap-4">
            <div class="skeleton h-14 w-14 rounded-2xl"></div>
            <div class="space-y-2">
              <div class="skeleton h-4 w-40"></div>
              <div class="skeleton h-3 w-28"></div>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:min-w-[560px]">
            ${[0, 1, 2, 3].map(() => '<div class="skeleton h-[74px] rounded-2xl"></div>').join('')}
          </div>
        </div>
      </div>`;
    el.batchList.innerHTML = [0, 1].map(() => `
      <div class="card p-5">
        <div class="skeleton h-5 w-40"></div>
        <div class="mt-4 skeleton h-20 w-full"></div>
      </div>`).join('');
    el.batchCount.classList.add('hidden');
  }

  function statTile(iconName, label, value, note, tone) {
    return `
      <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
        <div class="flex items-center gap-2 text-slate-400">
          <span class="${tone || 'text-domino-blue'}">${D.icon(iconName, 'h-3.5 w-3.5')}</span>
          <span class="text-[10px] font-bold uppercase tracking-[0.11em]">${D.escapeHtml(label)}</span>
        </div>
        <p class="mt-1.5 text-xl font-extrabold tracking-tight text-domino-navy">${D.escapeHtml(value)}</p>
        <p class="mt-0.5 truncate text-[10.5px] font-medium text-slate-400">${D.escapeHtml(note)}</p>
      </div>`;
  }

  function renderSummary(data) {
    const courier = data.courier;
    const available = courier.status === 'Tersedia';
    el.summary.innerHTML = `
      <div class="card overflow-hidden">
        <div class="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div class="flex min-w-0 items-center gap-4">
            ${D.avatarHTML(courier.nama_kurir, 'h-14 w-14 text-base')}
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="truncate text-lg font-extrabold tracking-tight text-domino-navy">${D.escapeHtml(courier.nama_kurir)}</h3>
                ${D.courierStatusBadge(courier.status)}
              </div>
              <p class="mt-1 text-xs font-medium text-slate-500">
                ${courier.username ? `@${D.escapeHtml(courier.username)} · ` : ''}Kurir #${courier.id}
                ${available ? ' · siap menerima tugas baru' : ' · sedang bertugas'}
              </p>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:min-w-[560px]">
            ${statTile('activity', 'Status', courier.status, available ? 'Siap ditugaskan' : 'Sedang mengantar', available ? 'text-emerald-600' : 'text-domino-blue')}
            ${statTile('layers', 'Batch Aktif', String(courier.active_batches), 'Batch berjalan', 'text-domino-blue')}
            ${statTile('package', 'Pesanan Aktif', String(data.total_active_orders), 'Belum Tiba', 'text-domino-red')}
            ${statTile('packageCheck', 'Total Antaran', D.fmt.int(courier.total_antaran), 'Pesanan selesai', 'text-emerald-600')}
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-xs font-medium text-slate-500 sm:px-6">
          ${D.icon('info', 'h-4 w-4 shrink-0 text-domino-blue')}
          <span>${available
            ? 'Anda belum memiliki tugas aktif. Batch baru akan muncul setelah admin menjalankan Auto-Assign.'
            : `Selesaikan ${data.total_active_orders} pesanan aktif untuk kembali berstatus Tersedia.`}</span>
        </div>
      </div>`;
  }

  function orderRow(order) {
    return `
      <div class="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex min-w-0 items-start gap-3">
          <span class="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-domino-blueSoft text-domino-blue">${D.icon('package', 'h-4 w-4')}</span>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <p class="text-[13px] font-extrabold text-domino-navy">#${order.id} · ${D.escapeHtml(order.customer_name)}</p>
              ${D.orderStatusBadge(order.status)}
            </div>
            <p class="mt-1 truncate text-xs font-medium text-slate-500">${D.escapeHtml(order.menu_summary)}</p>
          </div>
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-3 pl-12 sm:pl-0">
          <span class="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-slate-500">${D.icon('clock', 'h-3.5 w-3.5 text-domino-blue')}±${D.fmt.int(order.predicted_eta)} mnt</span>
          ${D.zonaPill(order.zona)}
          <a href="/kurir/delivery?batch=${order.batch_id}&order=${order.id}" class="btn btn-ghost btn-sm">
            Lihat
            ${D.icon('chevronRight', 'h-3.5 w-3.5')}
          </a>
        </div>
      </div>`;
  }

  function renderBatch(batch) {
    const total = batch.jumlah_pesanan;
    const done = Math.max(0, total - batch.jumlah_belum_tiba);
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    const orders = batch.orders.length
      ? batch.orders.map(orderRow).join('')
      : '<p class="py-4 text-center text-xs font-medium text-slate-400">Batch ini belum memiliki pesanan.</p>';
    return `
      <article class="card overflow-hidden">
        <div class="flex flex-col gap-4 border-b border-slate-100 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex min-w-0 items-start gap-3">
            <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-domino-blue shadow-sm">${D.icon('route', 'h-5 w-5')}</span>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="text-[15px] font-extrabold tracking-tight text-domino-navy">Batch #${batch.id}</h4>
                ${D.zonaPill(batch.zona)}
                ${D.batchStatusBadge(batch.status_batch)}
              </div>
              <p class="mt-1 text-xs font-medium text-slate-500">
                Dibuat ${D.escapeHtml(D.fmt.dateTime(batch.waktu_dibuat, { compact: true }))} · ${total} pesanan · ${batch.jumlah_belum_tiba} belum Tiba
              </p>
            </div>
          </div>
          <a href="/kurir/delivery?batch=${batch.id}" class="btn btn-primary shrink-0">
            Buka Detail Pengantaran
            ${D.icon('arrowRight', 'h-4 w-4')}
          </a>
        </div>
        <div class="px-5 py-4 sm:px-6">
          <div class="flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">
            <span>Progres batch</span>
            <span class="text-domino-navy">${done} / ${total} Tiba</span>
          </div>
          <div class="progress mt-2"><span style="width:${percent}%"></span></div>
          <div class="mt-2 divide-y divide-slate-100">${orders}</div>
        </div>
      </article>`;
  }

  function renderBatches(data) {
    const batches = data.batches || [];
    if (!batches.length) {
      el.batchCount.classList.add('hidden');
      const available = data.courier.status === 'Tersedia';
      el.batchList.innerHTML = `
        <div class="card p-8 sm:p-10">
          <div class="empty-state">
            <span class="empty-icon">${D.icon('packageCheck', 'h-6 w-6')}</span>
            <h3 class="mt-4 text-base font-extrabold tracking-tight text-domino-navy">Tidak ada batch aktif</h3>
            <p class="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-slate-500">
              ${available
                ? 'Anda sedang berstatus Tersedia dan siap menerima tugas baru. Batch akan muncul di sini setelah admin menjalankan Auto-Assign.'
                : 'Belum ada batch yang ditugaskan. Muat ulang halaman untuk memeriksa tugas terbaru.'}
            </p>
            <button type="button" class="btn btn-secondary mt-5" data-empty-refresh>
              ${D.icon('refresh', 'h-4 w-4')} Periksa Tugas
            </button>
          </div>
        </div>`;
      const emptyRefresh = el.batchList.querySelector('[data-empty-refresh]');
      if (emptyRefresh) emptyRefresh.addEventListener('click', () => loadData());
      return;
    }
    el.batchCount.textContent = `${batches.length} batch aktif`;
    el.batchCount.classList.remove('hidden');
    el.batchList.innerHTML = batches.map(renderBatch).join('');
  }

  function render(data) {
    renderSummary(data);
    renderBatches(data);
    el.greeting.textContent = `${D.wib.greeting()}, ${data.courier.nama_kurir.split(' ')[0]}`;
    el.subtitle.textContent = data.total_active_orders > 0
      ? `${data.total_active_orders} pesanan aktif dalam ${data.batches.length} batch menunggu diselesaikan.`
      : 'Belum ada pesanan aktif. Tugas baru akan tampil otomatis setelah ditugaskan.';
    el.lastUpdated.textContent = `Diperbarui ${D.fmt.time(new Date())} WIB`;
    el.lastUpdated.classList.remove('hidden');
  }

  async function loadData(options) {
    const opts = options || {};
    if (state.loading) return;
    state.loading = true;
    const silent = Boolean(opts.silent && state.loaded);
    if (!silent) renderSkeleton();
    D.hideFormAlert(el.error);
    el.content.classList.remove('hidden');
    D.setButtonBusy(el.refresh, true, 'Memuat...');
    try {
      const data = await D.apiGet('/api/kurir/deliveries');
      state.data = data;
      state.loaded = true;
      render(data);
      if (opts.notify) D.toast('Daftar tugas berhasil dimuat ulang.', 'success');
    } catch (error) {
      if (error && error.status === 401) return;
      if (state.loaded) {
        D.toast((error && error.message) || 'Gagal memuat data tugas.', 'error');
      } else {
        D.showFormAlert(el.error, (error && error.message) || 'Gagal memuat data tugas.', 'error');
        el.content.classList.add('hidden');
      }
    } finally {
      state.loading = false;
      D.setButtonBusy(el.refresh, false);
    }
  }

  D.initRolePage({
    role: 'kurir',
    page: 'kurir-dashboard',
    loaderText: 'Memeriksa sesi kurir...',
    onReady: function () {
      el.refresh.addEventListener('click', () => loadData({ notify: false }));
      loadData();
    }
  });
})();
