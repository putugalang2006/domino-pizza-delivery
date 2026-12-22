/* Manajemen Pesanan: daftar, filter, pencarian, paginasi, tambah/edit/hapus. */
(function () {
  'use strict';

  const D = window.Domino;
  const ZONES = ['Utara', 'Selatan', 'Timur', 'Barat', 'Pusat'];
  const ORDER_STATUSES = ['Menunggu', 'Diproses', 'Diantar', 'Tiba'];
  const PER_PAGE = 8;

  const state = {
    orders: [],
    batches: [],
    loaded: false,
    filters: { search: '', zona: '', status: '' },
    page: 1
  };

  const $ = (id) => document.getElementById(id);
  const esc = (value) => D.escapeHtml(value === null || value === undefined ? '' : value);
  const selectedAttr = (value, current) => (String(value) === String(current) ? ' selected' : '');
  const checkedAttr = (value, current) => (String(value) === String(current) ? ' checked' : '');

  /* ------------------------------------------------------------------------
     Memuat & galat
     ------------------------------------------------------------------------ */
  function statsSkeleton() {
    return Array.from({ length: 4 }).map(() => `
      <div class="card flex items-center gap-3.5 p-4">
        <div class="skeleton h-10 w-10 !rounded-xl"></div>
        <div class="flex-1 space-y-2">
          <div class="skeleton h-2.5 w-20"></div>
          <div class="skeleton h-5 w-10"></div>
        </div>
      </div>`).join('');
  }

  function setLoading(loading) {
    $('btn-add-order').disabled = loading;
    $('filter-search').disabled = loading;
    $('filter-zona').disabled = loading;
    if (!loading) return;
    $('order-stats').innerHTML = statsSkeleton();
    $('orders-total-badge').textContent = '…';
    $('status-chips').innerHTML = [1, 2, 3, 4, 5].map(() => '<div class="skeleton h-9 w-24 !rounded-full"></div>').join('');
    const rows = Array.from({ length: 6 }).map(() => `
      <tr>
        <td class="!px-5 sm:!px-6">
          <div class="flex items-center gap-3">
            <div class="skeleton h-9 w-9 !rounded-full"></div>
            <div class="space-y-2">
              <div class="skeleton h-3 w-36"></div>
              <div class="skeleton h-2.5 w-56"></div>
            </div>
          </div>
        </td>
        <td class="!px-4"><div class="skeleton h-5 w-16 !rounded-full"></div></td>
        <td class="!px-4"><div class="skeleton h-5 w-14"></div></td>
        <td class="!px-4"><div class="skeleton h-5 w-20 !rounded-full"></div></td>
        <td class="!px-5 sm:!px-6"><div class="skeleton ml-auto h-8 w-16"></div></td>
      </tr>`).join('');
    $('orders-table-wrap').innerHTML = `
      <table class="data-table min-w-[980px]">
        <thead>
          <tr>
            <th class="!px-5 sm:!px-6">Pesanan</th>
            <th class="!px-4">Zona &amp; Jarak</th>
            <th class="!px-4">ETA &amp; Risiko</th>
            <th class="!px-4">Status &amp; Batch</th>
            <th class="!px-5 text-right sm:!px-6">Aksi</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
    $('orders-pagination').innerHTML = '<div class="skeleton h-3 w-44"></div><div class="skeleton h-9 w-48"></div>';
  }

  function showError(message) {
    $('orders-card').classList.add('hidden');
    $('order-stats').innerHTML = '';
    const banner = $('orders-error');
    banner.className = '';
    banner.innerHTML = `
      <div class="card flex flex-col items-center justify-center px-6 py-12 text-center">
        <span class="empty-icon bg-red-50 text-red-500">${D.icon('alert', 'h-6 w-6')}</span>
        <h3 class="mt-4 text-base font-extrabold text-domino-navy">Gagal memuat daftar pesanan</h3>
        <p class="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">${esc(message)}</p>
        <button type="button" id="retry-orders" class="btn btn-primary mt-5">${D.icon('refresh', 'h-4 w-4')} Coba Lagi</button>
      </div>`;
    const retry = $('retry-orders');
    if (retry) retry.addEventListener('click', loadData);
  }

  async function loadData() {
    $('orders-error').className = 'hidden';
    $('orders-error').innerHTML = '';
    $('orders-card').classList.remove('hidden');
    setLoading(true);
    try {
      const [orders, batches] = await Promise.all([
        D.apiGet('/api/admin/orders'),
        D.apiGet('/api/admin/batches')
      ]);
      state.orders = Array.isArray(orders) ? orders : [];
      state.batches = Array.isArray(batches) ? batches : [];
      state.loaded = true;
      setLoading(false);
      renderZonaOptions();
      renderAll();
    } catch (error) {
      if (error && error.status === 401) return;
      showError((error && error.message) || 'Terjadi kesalahan saat memuat pesanan.');
    }
  }

  /* ------------------------------------------------------------------------
     Ringkasan, filter, chips
     ------------------------------------------------------------------------ */
  function renderStats() {
    const orders = state.orders;
    const items = [
      { label: 'Total Pesanan', value: orders.length, icon: 'receipt', box: 'bg-domino-redSoft text-domino-red' },
      { label: 'Menunggu', value: orders.filter((o) => o.status === 'Menunggu').length, icon: 'clock', box: 'bg-amber-50 text-amber-600' },
      { label: 'Dalam Proses', value: orders.filter((o) => o.status === 'Diproses' || o.status === 'Diantar').length, icon: 'truck', box: 'bg-domino-blueSoft text-domino-blue' },
      { label: 'Tiba', value: orders.filter((o) => o.status === 'Tiba').length, icon: 'checkCircle', box: 'bg-emerald-50 text-emerald-600' }
    ];
    $('order-stats').innerHTML = items.map((item) => `
      <div class="card flex items-center gap-3.5 p-4">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.box}">${D.icon(item.icon, 'h-[18px] w-[18px]')}</span>
        <div class="min-w-0">
          <p class="truncate text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-500">${item.label}</p>
          <p class="mt-1 text-[1.35rem] font-extrabold leading-none tracking-tight text-domino-navy">${D.fmt.int(item.value)}</p>
        </div>
      </div>`).join('');
  }

  function renderZonaOptions() {
    const zones = ZONES.slice();
    state.orders.forEach((order) => {
      if (order.zona && !zones.includes(order.zona)) zones.push(order.zona);
    });
    if (state.filters.zona && !zones.includes(state.filters.zona)) state.filters.zona = '';
    $('filter-zona').innerHTML = '<option value="">Semua Zona</option>' + zones
      .map((zona) => `<option value="${esc(zona)}">${esc(zona)}</option>`).join('');
    $('filter-zona').value = state.filters.zona;
  }

  function syncFilterInputs() {
    $('filter-search').value = state.filters.search;
    $('filter-zona').value = state.filters.zona;
  }

  function getBaseFiltered() {
    const q = state.filters.search.trim().toLowerCase();
    return state.orders.filter((order) => {
      if (state.filters.zona && order.zona !== state.filters.zona) return false;
      if (!q) return true;
      const haystack = [order.id, order.customer_name, order.menu_summary, order.zona, order.status, order.courier_name || '']
        .join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }

  function getFiltered() {
    const base = getBaseFiltered();
    return state.filters.status ? base.filter((order) => order.status === state.filters.status) : base;
  }

  function renderChips() {
    const base = getBaseFiltered();
    const defs = [{ key: '', label: 'Semua' }].concat(
      ORDER_STATUSES.map((status) => ({ key: status, label: status, color: D.statusColor(status) }))
    );
    $('status-chips').innerHTML = defs.map((def) => {
      const count = def.key ? base.filter((order) => order.status === def.key).length : base.length;
      const active = state.filters.status === def.key;
      const dot = def.color && !active ? `<span class="chip-dot" style="background:${def.color}"></span>` : '';
      return `<button type="button" class="chip${active ? ' is-active' : ''}" data-status="${esc(def.key)}" aria-pressed="${active ? 'true' : 'false'}">
        ${dot}<span>${esc(def.label)}</span><span class="chip-count">${count}</span>
      </button>`;
    }).join('');
  }

  /* ------------------------------------------------------------------------
     Tabel & paginasi
     ------------------------------------------------------------------------ */
  function orderRowHTML(order) {
    const batchInfo = order.batch_id
      ? `<p class="mt-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-500">
          ${D.icon('layers', 'h-3.5 w-3.5 shrink-0 text-slate-400')}
          <span class="max-w-[150px] truncate">Batch #${order.batch_id}${order.courier_name ? ` · ${esc(order.courier_name)}` : ''}</span>
        </p>`
      : '<p class="mt-1.5 text-[11.5px] font-medium text-slate-400">Belum ada batch</p>';

    return `
      <tr>
        <td class="!px-5 sm:!px-6">
          <div class="flex items-start gap-3">
            ${D.avatarHTML(order.customer_name, 'mt-0.5 h-9 w-9 text-[11px]')}
            <div class="min-w-0">
              <p class="text-[13.5px] font-bold text-domino-navy">
                <span class="font-semibold text-slate-400">#${order.id}</span> ${esc(order.customer_name)}
              </p>
              <p class="mt-0.5 max-w-[300px] truncate text-xs font-medium text-slate-600" title="${esc(order.menu_summary)}">${esc(order.menu_summary)}</p>
              <p class="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-slate-400">
                <span>${order.cuaca === 1 ? 'Hujan' : 'Cerah'}</span><span>·</span>
                <span>${order.jam_sibuk === 1 ? 'Jam sibuk' : 'Normal'}</span><span>·</span>
                <span>Antrean ${order.antrean_dapur}</span><span>·</span>
                <span>${esc(D.fmt.dateTime(order.created_at, { compact: true }))}</span>
              </p>
            </div>
          </div>
        </td>
        <td class="!px-4">
          <div class="flex flex-col items-start gap-1.5">
            ${D.zonaPill(order.zona)}
            <span class="text-[11.5px] font-semibold text-slate-500">${D.fmt.decimal(order.jarak_km, 1)} km</span>
          </div>
        </td>
        <td class="!px-4">
          <p class="whitespace-nowrap text-[15px] font-extrabold leading-none text-domino-navy">${order.predicted_eta} <span class="text-[11px] font-semibold text-slate-400">mnt</span></p>
          <div class="mt-2">${D.riskBadge(order.risk_label)}</div>
        </td>
        <td class="!px-4">
          ${D.orderStatusBadge(order.status)}
          ${batchInfo}
        </td>
        <td class="!px-5 sm:!px-6">
          <div class="flex items-center justify-end gap-1">
            <button type="button" class="icon-btn is-blue" data-action="edit-order" data-id="${order.id}" aria-label="Edit pesanan #${order.id}" title="Edit pesanan">${D.icon('edit', 'h-4 w-4')}</button>
            <button type="button" class="icon-btn is-danger" data-action="delete-order" data-id="${order.id}" aria-label="Hapus pesanan #${order.id}" title="Hapus pesanan">${D.icon('trash', 'h-4 w-4')}</button>
          </div>
        </td>
      </tr>`;
  }

  function pageList(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = new Set([1, total, current - 1, current, current + 1]);
    if (current <= 3) { pages.add(2); pages.add(3); pages.add(4); }
    if (current >= total - 2) { pages.add(total - 1); pages.add(total - 2); pages.add(total - 3); }
    const sorted = Array.from(pages).filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    const out = [];
    let prev = 0;
    sorted.forEach((p) => {
      if (p - prev > 1) out.push('ellipsis');
      out.push(p);
      prev = p;
    });
    return out;
  }

  function renderTable() {
    const wrap = $('orders-table-wrap');
    const pager = $('orders-pagination');
    const badge = $('orders-total-badge');
    const filtered = getFiltered();
    const totalAll = state.orders.length;
    badge.textContent = totalAll ? D.fmt.int(totalAll) : '0';

    if (!state.orders.length) {
      wrap.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">${D.icon('receipt', 'h-6 w-6')}</span>
          <h3 class="mt-3 text-sm font-extrabold text-domino-navy">Belum ada pesanan</h3>
          <p class="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">Mulai dengan menambahkan pesanan pertama. ETA dan label risiko akan dihitung otomatis oleh model AI.</p>
          <button type="button" class="btn btn-primary btn-sm mt-4" data-action="add-order">${D.icon('plus', 'h-4 w-4')} Tambah Pesanan</button>
        </div>`;
      pager.innerHTML = '';
      return;
    }

    if (!filtered.length) {
      wrap.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">${D.icon('search', 'h-6 w-6')}</span>
          <h3 class="mt-3 text-sm font-extrabold text-domino-navy">Pesanan tidak ditemukan</h3>
          <p class="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">Tidak ada pesanan yang cocok dengan pencarian atau filter saat ini. Coba kata kunci lain atau reset filter.</p>
          <button type="button" class="btn btn-secondary btn-sm mt-4" data-action="reset-filters">${D.icon('refresh', 'h-4 w-4')} Reset Filter</button>
        </div>`;
      pager.innerHTML = '';
      return;
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;
    const startIndex = (state.page - 1) * PER_PAGE;
    const paged = filtered.slice(startIndex, startIndex + PER_PAGE);

    wrap.innerHTML = `
      <table class="data-table min-w-[980px]">
        <thead>
          <tr>
            <th class="!px-5 sm:!px-6">Pesanan</th>
            <th class="!px-4">Zona &amp; Jarak</th>
            <th class="!px-4">ETA &amp; Risiko</th>
            <th class="!px-4">Status &amp; Batch</th>
            <th class="!px-5 text-right sm:!px-6">Aksi</th>
          </tr>
        </thead>
        <tbody>${paged.map(orderRowHTML).join('')}</tbody>
      </table>`;

    const from = startIndex + 1;
    const to = Math.min(startIndex + PER_PAGE, filtered.length);
    const suffix = filtered.length !== totalAll ? ` <span class="text-slate-400">(difilter dari ${D.fmt.int(totalAll)})</span>` : '';
    const pageItems = pageList(state.page, totalPages).map((item) => {
      if (item === 'ellipsis') return '<span class="px-1 text-xs font-bold text-slate-400" aria-hidden="true">…</span>';
      const active = item === state.page;
      return `<button type="button" class="btn btn-sm !min-w-[38px] !px-2.5 ${active ? 'btn-primary' : 'btn-secondary'}" data-page="${item}" aria-label="Halaman ${item}"${active ? ' aria-current="page"' : ''}>${item}</button>`;
    }).join('');

    pager.innerHTML = `
      <p class="text-xs font-medium text-slate-500">
        Menampilkan <span class="font-extrabold text-domino-navy">${from}–${to}</span> dari
        <span class="font-extrabold text-domino-navy">${D.fmt.int(filtered.length)}</span> pesanan${suffix}
      </p>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" class="btn btn-secondary btn-icon" data-page="${state.page - 1}" aria-label="Halaman sebelumnya"${state.page <= 1 ? ' disabled' : ''}>${D.icon('chevronLeft', 'h-4 w-4')}</button>
        ${pageItems}
        <button type="button" class="btn btn-secondary btn-icon" data-page="${state.page + 1}" aria-label="Halaman berikutnya"${state.page >= totalPages ? ' disabled' : ''}>${D.icon('chevronRight', 'h-4 w-4')}</button>
      </div>`;
  }

  function renderAll() {
    renderStats();
    renderChips();
    renderTable();
  }

  /* ------------------------------------------------------------------------
     Form tambah/edit pesanan
     ------------------------------------------------------------------------ */
  function sortedBatches() {
    return state.batches.slice().sort((a, b) => {
      if (a.status_batch !== b.status_batch) return a.status_batch === 'Aktif' ? -1 : 1;
      return a.id - b.id;
    });
  }

  function batchOptionLabel(batch) {
    return `#${batch.id} · ${batch.zona} · ${batch.courier_name} · ${batch.status_batch}`;
  }

  function buildOrderForm(order) {
    const isEdit = Boolean(order);
    const zonaList = ZONES.slice();
    if (order && order.zona && !zonaList.includes(order.zona)) zonaList.push(order.zona);
    const zonaValue = order ? order.zona : 'Utara';
    const jarakValue = order ? Number(order.jarak_km) : 3;
    const antreanValue = order ? order.antrean_dapur : 5;
    const cuacaValue = order ? order.cuaca : 0;
    const sibukValue = order ? order.jam_sibuk : 0;
    const statusValue = order ? order.status : 'Menunggu';
    const batchValue = order && order.batch_id ? String(order.batch_id) : '';

    const zonaOptions = zonaList.map((zona) => `<option value="${esc(zona)}"${selectedAttr(zona, zonaValue)}>${esc(zona)}</option>`).join('');
    const statusOptions = ORDER_STATUSES.map((status) => `<option value="${esc(status)}"${selectedAttr(status, statusValue)}>${esc(status)}</option>`).join('');
    const batchOptions = [
      `<option value=""${selectedAttr('', batchValue)}>Tanpa batch (hanya untuk Menunggu)</option>`
    ].concat(sortedBatches().map((batch) => {
      const isCurrent = order && String(order.batch_id) === String(batch.id);
      const disabled = batch.status_batch === 'Selesai' && !isCurrent;
      return `<option value="${batch.id}"${selectedAttr(String(batch.id), batchValue)}${disabled ? ' disabled' : ''}>${esc(batchOptionLabel(batch))}${disabled ? ' — tidak tersedia' : ''}</option>`;
    })).join('');

    const editSection = isEdit ? `
      <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-[13px] font-extrabold text-domino-navy">Status &amp; Batch Pengantaran</p>
            <p class="mt-0.5 text-xs leading-relaxed text-slate-500">Pesanan non-Menunggu wajib terhubung ke batch dengan zona yang sama.</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
            ETA saat ini: <span class="font-extrabold text-domino-navy">${order.predicted_eta} mnt</span> ${D.riskBadge(order.risk_label)}
          </div>
        </div>
        <div class="mt-3.5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="form-label" for="of-status">Status pengiriman</label>
            <select id="of-status" name="status" class="select">${statusOptions}</select>
          </div>
          <div>
            <label class="form-label" for="of-batch">Batch pengantaran</label>
            <select id="of-batch" name="batch_id" class="select">${batchOptions}</select>
          </div>
        </div>
        <div id="order-relation-hint" class="form-alert form-alert-warning mt-3 hidden" role="status"></div>
      </div>` : '';

    return `
      <form id="order-form" class="space-y-4 sm:space-y-5" novalidate>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">Simpan</button>
        <div id="order-form-alert" class="form-alert form-alert-error hidden" role="alert"></div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="form-label" for="of-customer">Nama pelanggan</label>
            <input id="of-customer" name="customer_name" type="text" class="input" maxlength="100" required autocomplete="off" placeholder="Contoh: Rina Wijaya" data-autofocus value="${esc(order ? order.customer_name : '')}">
          </div>
          <div>
            <label class="form-label" for="of-zona">Zona pengiriman</label>
            <select id="of-zona" name="zona" class="select" required>${zonaOptions}</select>
          </div>
        </div>

        <div>
          <label class="form-label" for="of-menu">Ringkasan menu</label>
          <input id="of-menu" name="menu_summary" type="text" class="input" maxlength="255" required autocomplete="off" placeholder="Contoh: Pizza Pepperoni Large + 2x Cola" value="${esc(order ? order.menu_summary : '')}">
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="form-label" for="of-jarak">Jarak pengiriman <span class="optional">(km)</span></label>
            <input id="of-jarak" name="jarak_km" type="number" class="input" min="0.1" max="100" step="0.1" inputmode="decimal" required value="${esc(jarakValue)}">
            <p class="form-hint">Rentang 0,1–100 km dari cabang.</p>
          </div>
          <div>
            <label class="form-label" for="of-antrean">Antrean dapur <span class="optional">(pesanan aktif)</span></label>
            <input id="of-antrean" name="antrean_dapur" type="number" class="input" min="0" max="500" step="1" inputmode="numeric" required value="${esc(antreanValue)}">
            <p class="form-hint">Jumlah pesanan aktif di dapur saat ini (0–500).</p>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <span class="form-label" id="of-cuaca-label">Cuaca saat pengiriman</span>
            <div class="segmented" role="radiogroup" aria-labelledby="of-cuaca-label">
              <label>
                <input type="radio" name="cuaca" value="0"${checkedAttr(0, cuacaValue)}>
                <span class="segmented-item">${D.icon('sun', 'h-4 w-4 text-amber-500')} Cerah</span>
              </label>
              <label>
                <input type="radio" name="cuaca" value="1"${checkedAttr(1, cuacaValue)}>
                <span class="segmented-item is-blue">${D.icon('rain', 'h-4 w-4 text-sky-500')} Hujan</span>
              </label>
            </div>
          </div>
          <div>
            <span class="form-label" id="of-sibuk-label">Kondisi waktu</span>
            <div class="segmented" role="radiogroup" aria-labelledby="of-sibuk-label">
              <label>
                <input type="radio" name="jam_sibuk" value="0"${checkedAttr(0, sibukValue)}>
                <span class="segmented-item">Normal</span>
              </label>
              <label>
                <input type="radio" name="jam_sibuk" value="1"${checkedAttr(1, sibukValue)}>
                <span class="segmented-item is-amber">${D.icon('flame', 'h-4 w-4 text-amber-500')} Jam Sibuk</span>
              </label>
            </div>
          </div>
        </div>

        ${editSection}

        <div class="flex items-start gap-2.5 rounded-2xl border border-sky-200/70 bg-sky-50/70 px-4 py-3">
          <span class="mt-0.5 shrink-0 text-domino-blue">${D.icon('sparkles', 'h-4 w-4')}</span>
          <p class="text-xs leading-relaxed text-slate-600">${isEdit
            ? 'Perubahan jarak, antrean dapur, cuaca, atau jam sibuk akan menghitung ulang ETA dan label risiko secara otomatis memakai model AI.'
            : 'ETA dan label risiko akan dihitung otomatis oleh model AI setelah pesanan disimpan.'}</p>
        </div>
      </form>`;
  }

  function getRelationIssue(status, batchRaw, zona, order) {
    const batch = batchRaw ? state.batches.find((b) => String(b.id) === String(batchRaw)) : null;
    if (batchRaw && !batch) {
      return { field: 'batch', message: 'Batch yang dipilih tidak ditemukan. Tutup dialog lalu muat ulang data.' };
    }
    const isCurrentBatch = batch && order && String(order.batch_id) === String(batch.id);
    if (batch && batch.status_batch === 'Selesai' && !isCurrentBatch) {
      return { field: 'batch', message: `Batch #${batch.id} sudah berstatus Selesai dan tidak dapat ditambahi pesanan baru. Pilih batch Aktif atau kosongkan batch.` };
    }
    if (status !== 'Menunggu' && !batchRaw) {
      return { field: 'status', message: `Pesanan berstatus "${status}" wajib memiliki batch. Pilih batch pengantaran terlebih dahulu, atau ubah status ke Menunggu.` };
    }
    if (batch && batch.zona !== zona) {
      return { field: 'zona', message: `Zona pesanan "${zona}" tidak sama dengan zona batch #${batch.id} ("${batch.zona}"). Samakan zona, atau pilih batch dengan zona ${zona}.` };
    }
    return null;
  }

  function openOrderModal(order) {
    const isEdit = Boolean(order);
    let controller = null;
    let saving = false;

    controller = D.openModal({
      title: isEdit ? `Edit Pesanan #${order.id}` : 'Tambah Pesanan Baru',
      subtitle: isEdit ? 'Perbarui data, status, atau batch pengantaran pesanan.' : 'Lengkapi detail pesanan — ETA dihitung otomatis oleh AI.',
      iconName: isEdit ? 'edit' : 'plus',
      size: 'lg',
      body: buildOrderForm(order),
      footer: `
        <button type="button" class="btn btn-secondary" data-modal-close data-modal-cancel>Batal</button>
        <button type="submit" form="order-form" id="order-save-btn" class="btn btn-primary">
          ${D.icon('check', 'h-4 w-4')} ${isEdit ? 'Simpan Perubahan' : 'Simpan Pesanan'}
        </button>`
    });

    const panel = controller.panel;
    const form = panel.querySelector('#order-form');
    const alertBox = panel.querySelector('#order-form-alert');
    const saveBtn = panel.querySelector('#order-save-btn');
    const cancelBtn = panel.querySelector('[data-modal-cancel]');
    const hint = panel.querySelector('#order-relation-hint');
    const statusSel = form.querySelector('#of-status');
    const batchSel = form.querySelector('#of-batch');
    const zonaSel = form.querySelector('#of-zona');

    function refreshHint() {
      if (!isEdit || !hint || !statusSel || !batchSel) return;
      const issue = getRelationIssue(statusSel.value, batchSel.value, zonaSel.value, order);
      if (issue) D.showFormAlert(hint, issue.message, 'warning');
      else D.hideFormAlert(hint);
    }

    if (isEdit) {
      batchSel.addEventListener('change', () => {
        const batch = state.batches.find((b) => String(b.id) === batchSel.value);
        if (batch) {
          if (!Array.from(zonaSel.options).some((opt) => opt.value === batch.zona)) {
            const opt = document.createElement('option');
            opt.value = batch.zona;
            opt.textContent = batch.zona;
            zonaSel.appendChild(opt);
          }
          zonaSel.value = batch.zona;
        }
        refreshHint();
      });
      statusSel.addEventListener('change', refreshHint);
      zonaSel.addEventListener('change', refreshHint);
      refreshHint();
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (saving) return;
      D.hideFormAlert(alertBox);
      if (!form.reportValidity()) return;

      const fd = new FormData(form);
      const customerName = String(fd.get('customer_name') || '').trim();
      const menuSummary = String(fd.get('menu_summary') || '').trim();
      const zona = String(fd.get('zona') || '').trim();
      const jarak = Number(fd.get('jarak_km'));
      const antrean = Number(fd.get('antrean_dapur'));
      const cuaca = Number(fd.get('cuaca'));
      const jamSibuk = Number(fd.get('jam_sibuk'));

      if (!customerName || !menuSummary || !zona) {
        D.showFormAlert(alertBox, 'Nama pelanggan, ringkasan menu, dan zona wajib diisi.', 'error');
        return;
      }
      if (!Number.isFinite(jarak) || jarak <= 0 || jarak > 100) {
        D.showFormAlert(alertBox, 'Jarak pengiriman harus berupa angka lebih dari 0 dan maksimal 100 km.', 'error');
        form.querySelector('#of-jarak').focus();
        return;
      }
      if (!Number.isInteger(antrean) || antrean < 0 || antrean > 500) {
        D.showFormAlert(alertBox, 'Antrean dapur harus berupa bilangan bulat antara 0 dan 500.', 'error');
        form.querySelector('#of-antrean').focus();
        return;
      }

      const payload = {
        customer_name: customerName,
        menu_summary: menuSummary,
        zona,
        jarak_km: jarak,
        cuaca,
        jam_sibuk: jamSibuk,
        antrean_dapur: antrean
      };

      if (isEdit) {
        const status = statusSel.value;
        const batchRaw = batchSel.value;
        const issue = getRelationIssue(status, batchRaw, zona, order);
        if (issue) {
          refreshHint();
          D.showFormAlert(alertBox, issue.message, 'error');
          alertBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          const focusTarget = issue.field === 'zona' ? zonaSel : issue.field === 'batch' ? batchSel : statusSel;
          if (focusTarget) focusTarget.focus();
          return;
        }
        payload.status = status;
        payload.batch_id = batchRaw ? Number(batchRaw) : null;
      }

      saving = true;
      controller.setBusy(true);
      cancelBtn.disabled = true;
      D.setButtonBusy(saveBtn, true, isEdit ? 'Menyimpan perubahan...' : 'Menyimpan pesanan...');
      try {
        const saved = isEdit
          ? await D.apiPatch(`/api/admin/orders/${order.id}`, payload)
          : await D.apiPost('/api/admin/orders', payload);
        controller.setBusy(false);
        controller.close();
        if (isEdit) {
          D.toast(`Pesanan #${saved.id} berhasil diperbarui. ETA ${saved.predicted_eta} menit · ${saved.risk_label}.`, 'success', { title: 'Perubahan disimpan' });
        } else {
          state.filters = { search: '', zona: '', status: '' };
          state.page = 1;
          syncFilterInputs();
          D.toast(`Pesanan #${saved.id} untuk ${saved.customer_name} dibuat. ETA ${saved.predicted_eta} menit · ${saved.risk_label}.`, 'success', { title: 'Pesanan ditambahkan' });
        }
        await loadData();
      } catch (error) {
        if (error && error.status === 401) return;
        saving = false;
        controller.setBusy(false);
        cancelBtn.disabled = false;
        D.setButtonBusy(saveBtn, false);
        D.showFormAlert(alertBox, (error && error.message) || 'Gagal menyimpan pesanan. Silakan coba lagi.', 'error');
        alertBox.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  /* ------------------------------------------------------------------------
     Hapus pesanan
     ------------------------------------------------------------------------ */
  async function handleDelete(order) {
    const batchText = order.batch_id ? `Batch #${order.batch_id}` : 'Tanpa batch';
    const details = `
      <p class="font-semibold text-slate-700">${esc(order.menu_summary)}</p>
      <div class="mt-2 flex flex-wrap items-center gap-2">
        ${D.orderStatusBadge(order.status)}
        ${D.riskBadge(order.risk_label)}
        <span class="badge badge-slate">${esc(batchText)}</span>
        <span class="badge badge-slate">ETA ${order.predicted_eta} mnt</span>
      </div>
      <p class="mt-2 text-[11.5px] leading-relaxed text-slate-500">Jika pesanan tergabung dalam batch, status batch dan kurir akan disinkronkan ulang secara otomatis.</p>`;

    await D.confirmDialog({
      title: `Hapus pesanan #${order.id}?`,
      message: `Pesanan atas nama <strong class="font-bold text-domino-navy">${esc(order.customer_name)}</strong> akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`,
      details,
      confirmText: 'Hapus Pesanan',
      busyText: 'Menghapus...',
      tone: 'danger',
      onConfirm: async () => {
        const result = await D.apiDelete(`/api/admin/orders/${order.id}`);
        D.toast((result && result.message) || `Pesanan #${order.id} berhasil dihapus.`, 'success', { title: 'Pesanan dihapus' });
        await loadData();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Event & inisialisasi
     ------------------------------------------------------------------------ */
  function resetFilters() {
    state.filters = { search: '', zona: '', status: '' };
    state.page = 1;
    syncFilterInputs();
    renderChips();
    renderTable();
  }

  function bindEvents() {
    $('btn-add-order').addEventListener('click', () => openOrderModal(null));

    const onSearch = D.debounce(() => {
      const value = $('filter-search').value.trim();
      if (value === state.filters.search) return;
      state.filters.search = value;
      state.page = 1;
      renderChips();
      renderTable();
    }, 140);
    $('filter-search').addEventListener('input', onSearch);

    $('filter-zona').addEventListener('change', () => {
      state.filters.zona = $('filter-zona').value;
      state.page = 1;
      renderChips();
      renderTable();
    });

    $('status-chips').addEventListener('click', (event) => {
      const btn = event.target.closest('[data-status]');
      if (!btn) return;
      state.filters.status = btn.dataset.status || '';
      state.page = 1;
      renderChips();
      renderTable();
    });

    $('orders-table-wrap').addEventListener('click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'edit-order') {
        const order = state.orders.find((o) => o.id === Number(target.dataset.id));
        if (order) openOrderModal(order);
      } else if (action === 'delete-order') {
        const order = state.orders.find((o) => o.id === Number(target.dataset.id));
        if (order) handleDelete(order);
      } else if (action === 'add-order') {
        openOrderModal(null);
      } else if (action === 'reset-filters') {
        resetFilters();
      }
    });

    $('orders-pagination').addEventListener('click', (event) => {
      const btn = event.target.closest('[data-page]');
      if (!btn || btn.disabled) return;
      const nextPage = Number(btn.dataset.page);
      if (!Number.isFinite(nextPage) || nextPage === state.page) return;
      state.page = nextPage;
      renderTable();
    });
  }

  D.initAdminPage({
    page: 'orders',
    onReady: function () {
      bindEvents();
      loadData();
    }
  });
})();
