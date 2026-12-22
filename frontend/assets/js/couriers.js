/* Manajemen Kurir: ringkasan, pencarian & filter status, kartu beban kerja, tambah/edit/hapus kurir. */
(function () {
  'use strict';

  const D = window.Domino;
  const COURIER_STATUSES = ['Tersedia', 'Mengantar'];
  const STATUS_DOTS = { Tersedia: '#10B981', Mengantar: '#006491' };
  const LOAD_SCALE = 6;

  const state = {
    couriers: [],
    loaded: false,
    filters: { search: '', status: '' }
  };

  const $ = (id) => document.getElementById(id);
  const esc = (value) => D.escapeHtml(value === null || value === undefined ? '' : value);

  /* ------------------------------------------------------------------------\n     Memuat & galat\n     ------------------------------------------------------------------------ */
  function setLoading(loading) {
    $('btn-add-courier').disabled = loading;
    $('courier-search').disabled = loading;
    if (!loading) return;
    $('courier-stats').innerHTML = Array.from({ length: 4 }).map(() => `
      <div class="card flex items-center gap-3.5 p-4">
        <div class="skeleton h-10 w-10 !rounded-xl"></div>
        <div class="flex-1 space-y-2">
          <div class="skeleton h-2.5 w-20"></div>
          <div class="skeleton h-5 w-10"></div>
        </div>
      </div>`).join('');
    $('courier-chips').innerHTML = [1, 2, 3].map(() => '<div class="skeleton h-9 w-24 !rounded-full"></div>').join('');
    $('couriers-grid').innerHTML = Array.from({ length: 6 }).map(() => `
      <div class="card p-5">
        <div class="flex items-center gap-3">
          <div class="skeleton h-12 w-12 !rounded-full"></div>
          <div class="flex-1 space-y-2">
            <div class="skeleton h-3.5 w-32"></div>
            <div class="skeleton h-2.5 w-16"></div>
          </div>
          <div class="skeleton h-6 w-20 !rounded-full"></div>
        </div>
        <div class="skeleton mt-4 h-3 w-28"></div>
        <div class="mt-4 grid grid-cols-3 gap-2">
          <div class="skeleton h-14 !rounded-xl"></div>
          <div class="skeleton h-14 !rounded-xl"></div>
          <div class="skeleton h-14 !rounded-xl"></div>
        </div>
        <div class="skeleton mt-4 h-2 w-full !rounded-full"></div>
        <div class="skeleton mt-5 h-9 w-full !rounded-xl"></div>
      </div>`).join('');
  }

  function showError(message) {
    $('couriers-content').classList.add('hidden');
    $('courier-stats').innerHTML = '';
    const banner = $('couriers-error');
    banner.className = '';
    banner.innerHTML = `
      <div class="card flex flex-col items-center justify-center px-6 py-12 text-center">
        <span class="empty-icon bg-red-50 text-red-500">${D.icon('alert', 'h-6 w-6')}</span>
        <h3 class="mt-4 text-base font-extrabold text-domino-navy">Gagal memuat data kurir</h3>
        <p class="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">${esc(message)}</p>
        <button type="button" id="retry-couriers" class="btn btn-primary mt-5">${D.icon('refresh', 'h-4 w-4')} Coba Lagi</button>
      </div>`;
    const retry = $('retry-couriers');
    if (retry) retry.addEventListener('click', loadData);
  }

  async function loadData() {
    $('couriers-error').className = 'hidden';
    $('couriers-error').innerHTML = '';
    $('couriers-content').classList.remove('hidden');
    setLoading(true);
    try {
      const couriers = await D.apiGet('/api/admin/couriers');
      state.couriers = Array.isArray(couriers) ? couriers : [];
      state.loaded = true;
      setLoading(false);
      renderAll();
    } catch (error) {
      if (error && error.status === 401) return;
      showError((error && error.message) || 'Terjadi kesalahan saat memuat data kurir.');
    }
  }

  /* ------------------------------------------------------------------------\n     Ringkasan & filter\n     ------------------------------------------------------------------------ */
  function renderStats() {
    const couriers = state.couriers;
    const total = couriers.length;
    const available = couriers.filter((c) => c.status === 'Tersedia').length;
    const onDelivery = couriers.filter((c) => c.status === 'Mengantar').length;
    const activeOrders = couriers.reduce((sum, c) => sum + Number(c.active_orders || 0), 0);

    const items = [
      { label: 'Total Kurir', value: total, icon: 'users', box: 'bg-domino-blueSoft text-domino-blue' },
      { label: 'Tersedia', value: available, icon: 'checkCircle', box: 'bg-emerald-50 text-emerald-600' },
      { label: 'Mengantar', value: onDelivery, icon: 'truck', box: 'bg-indigo-50 text-indigo-600' },
      { label: 'Pesanan Aktif', value: activeOrders, icon: 'package', box: 'bg-amber-50 text-amber-600' }
    ];
    $('courier-stats').innerHTML = items.map((item) => `
      <div class="card flex items-center gap-3.5 p-4">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.box}">${D.icon(item.icon, 'h-[18px] w-[18px]')}</span>
        <div class="min-w-0">
          <p class="truncate text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-500">${item.label}</p>
          <p class="mt-1 text-[1.35rem] font-extrabold leading-none tracking-tight text-domino-navy">${D.fmt.int(item.value)}</p>
        </div>
      </div>`).join('');
  }

  function getBaseFiltered() {
    const q = state.filters.search.trim().toLowerCase();
    return state.couriers.filter((courier) => {
      if (!q) return true;
      const haystack = [courier.id, courier.nama_kurir, courier.username || '', courier.status].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }

  function getFiltered() {
    const base = getBaseFiltered();
    return state.filters.status ? base.filter((courier) => courier.status === state.filters.status) : base;
  }

  function renderChips() {
    const base = getBaseFiltered();
    const defs = [{ key: '', label: 'Semua' }].concat(
      COURIER_STATUSES.map((status) => ({ key: status, label: status, color: STATUS_DOTS[status] }))
    );
    $('courier-chips').innerHTML = defs.map((def) => {
      const count = def.key ? base.filter((c) => c.status === def.key).length : base.length;
      const active = state.filters.status === def.key;
      const dot = def.color && !active ? `<span class="chip-dot" style="background:${def.color}"></span>` : '';
      return `<button type="button" class="chip${active ? ' is-active' : ''}" data-status="${esc(def.key)}" aria-pressed="${active ? 'true' : 'false'}">
        ${dot}<span>${esc(def.label)}</span><span class="chip-count">${count}</span>
      </button>`;
    }).join('');
  }

  /* ------------------------------------------------------------------------\n     Kartu kurir\n     ------------------------------------------------------------------------ */
  function loadTone(activeOrders) {
    if (activeOrders >= 5) return 'is-red';
    if (activeOrders >= 3) return 'is-amber';
    if (activeOrders > 0) return '';
    return 'is-green';
  }

  function courierCardHTML(courier) {
    const activeOrders = Number(courier.active_orders || 0);
    const loadPct = Math.min(100, Math.round((activeOrders / LOAD_SCALE) * 100));
    const accountLine = courier.username
      ? `<p class="mt-3 flex items-center gap-1.5 text-xs font-bold text-domino-blue">${D.icon('user', 'h-3.5 w-3.5')}<span class="truncate">@${esc(courier.username)}</span></p>`
      : `<p class="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-400">${D.icon('lock', 'h-3.5 w-3.5')}<span>Tanpa akun login</span></p>`;

    const miniStats = [
      { label: 'Antaran', title: 'Total antaran', value: D.fmt.int(courier.total_antaran) },
      { label: 'Batch Aktif', title: 'Batch aktif', value: D.fmt.int(courier.active_batches || 0) },
      { label: 'Pesanan Aktif', title: 'Pesanan aktif', value: D.fmt.int(activeOrders) }
    ].map((stat) => `
      <div class="rounded-xl bg-slate-50 px-2 py-2.5 sm:px-3" title="${stat.title}">
        <p class="text-[9px] font-bold uppercase leading-tight tracking-[0.05em] text-slate-400">${stat.label}</p>
        <p class="mt-1 text-base font-extrabold leading-none tracking-tight text-domino-navy">${stat.value}</p>
      </div>`).join('');

    return `
      <article class="card card-interactive flex flex-col p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            ${D.avatarHTML(courier.nama_kurir, 'h-12 w-12 text-sm')}
            <div class="min-w-0">
              <p class="truncate text-[15px] font-extrabold tracking-tight text-domino-navy" title="${esc(courier.nama_kurir)}">${esc(courier.nama_kurir)}</p>
              <p class="mt-0.5 text-[11.5px] font-semibold text-slate-400">Kurir #${courier.id}</p>
            </div>
          </div>
          ${D.courierStatusBadge(courier.status)}
        </div>

        ${accountLine}

        <div class="mt-4 grid grid-cols-3 gap-2">${miniStats}</div>

        <div class="mt-4">
          <div class="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
            <span>Beban pesanan aktif</span>
            <span>${activeOrders} / ${LOAD_SCALE} slot</span>
          </div>
          <div class="progress mt-1.5 ${loadTone(activeOrders)}"><span style="width:${loadPct}%"></span></div>
        </div>

        <div class="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
          <button type="button" class="btn btn-secondary btn-sm flex-1" data-action="edit-courier" data-id="${courier.id}">
            ${D.icon('edit', 'h-4 w-4')} Edit
          </button>
          <button type="button" class="btn btn-danger-soft btn-icon" data-action="delete-courier" data-id="${courier.id}" aria-label="Hapus kurir ${esc(courier.nama_kurir)}" title="Hapus kurir">
            ${D.icon('trash', 'h-4 w-4')}
          </button>
        </div>
      </article>`;
  }

  function renderGrid() {
    const grid = $('couriers-grid');
    const filtered = getFiltered();

    if (!state.couriers.length) {
      grid.innerHTML = `
        <div class="card col-span-full">
          <div class="empty-state py-12">
            <span class="empty-icon">${D.icon('users', 'h-6 w-6')}</span>
            <h3 class="mt-3 text-sm font-extrabold text-domino-navy">Belum ada data kurir</h3>
            <p class="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">Tambahkan kurir pertama untuk mulai menugaskan pesanan melalui Auto-Assign.</p>
            <button type="button" class="btn btn-primary btn-sm mt-4" data-action="add-courier">${D.icon('plus', 'h-4 w-4')} Tambah Kurir</button>
          </div>
        </div>`;
      return;
    }

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="card col-span-full">
          <div class="empty-state py-12">
            <span class="empty-icon">${D.icon('search', 'h-6 w-6')}</span>
            <h3 class="mt-3 text-sm font-extrabold text-domino-navy">Kurir tidak ditemukan</h3>
            <p class="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">Tidak ada kurir yang cocok dengan pencarian atau filter status saat ini.</p>
            <button type="button" class="btn btn-secondary btn-sm mt-4" data-action="reset-filters">${D.icon('refresh', 'h-4 w-4')} Reset Filter</button>
          </div>
        </div>`;
      return;
    }

    grid.innerHTML = filtered.map(courierCardHTML).join('');
  }

  function renderAll() {
    renderStats();
    renderChips();
    renderGrid();
  }

  /* ------------------------------------------------------------------------\n     Form tambah/edit kurir\n     ------------------------------------------------------------------------ */
  function buildStatusOptions(current) {
    return COURIER_STATUSES.map((status) => `<option value="${esc(status)}"${status === current ? ' selected' : ''}>${esc(status)}</option>`).join('');
  }

  function buildAddForm() {
    return `
      <form id="courier-form" class="space-y-4 sm:space-y-5" novalidate>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">Simpan</button>
        <div id="courier-form-alert" class="form-alert form-alert-error hidden" role="alert"></div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="form-label" for="cf-nama">Nama kurir</label>
            <input id="cf-nama" name="nama_kurir" type="text" class="input" maxlength="100" required autocomplete="off" placeholder="Contoh: Rizky Maulana" data-autofocus>
          </div>
          <div>
            <label class="form-label" for="cf-status">Status kurir</label>
            <select id="cf-status" name="status" class="select">${buildStatusOptions('Tersedia')}</select>
            <p class="form-hint">Tersedia = siap ditugaskan Auto-Assign; Mengantar = sedang bertugas.</p>
          </div>
        </div>

        <div>
          <label class="form-label" for="cf-total">Total antaran <span class="optional">(riwayat pengantaran selesai)</span></label>
          <input id="cf-total" name="total_antaran" type="number" class="input" min="0" step="1" inputmode="numeric" required value="0">
          <p class="form-hint">Dipakai Auto-Assign untuk mengutamakan kurir dengan beban paling ringan (0 = kurir baru).</p>
        </div>

        <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
          <div class="flex items-start gap-2.5">
            <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-domino-blue shadow-sm">${D.icon('lock', 'h-4 w-4')}</span>
            <div class="min-w-0">
              <p class="text-[13px] font-extrabold text-domino-navy">Akun login kurir <span class="font-semibold text-slate-400">(opsional)</span></p>
              <p class="mt-0.5 text-xs leading-relaxed text-slate-500">Isi username dan password untuk membuat akun role Kurir yang langsung tertaut ke data ini. Kosongkan keduanya bila kurir tidak perlu login.</p>
            </div>
          </div>
          <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label class="form-label" for="cf-username">Username</label>
              <input id="cf-username" name="username" type="text" class="input" maxlength="50" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Contoh: rizky">
              <p class="form-hint">3–50 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.</p>
            </div>
            <div>
              <label class="form-label" for="cf-password">Password</label>
              <input id="cf-password" name="password" type="password" class="input" maxlength="72" autocomplete="new-password" placeholder="Minimal 6 karakter">
              <p class="form-hint">6–72 karakter. Wajib diisi jika username diisi.</p>
            </div>
          </div>
        </div>
      </form>`;
  }

  function buildEditForm(courier) {
    const activeOrders = Number(courier.active_orders || 0);
    const accountText = courier.username ? `@${courier.username}` : 'Tanpa akun login';
    const statusHint = activeOrders > 0
      ? `Kurir masih memiliki ${activeOrders} pesanan aktif. Status Tersedia baru bisa dipilih setelah semua pesanan pada batch aktif selesai (Tiba).`
      : 'Tersedia = siap ditugaskan Auto-Assign; Mengantar = sedang bertugas.';

    return `
      <form id="courier-form" class="space-y-4 sm:space-y-5" novalidate>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">Simpan</button>
        <div id="courier-form-alert" class="form-alert form-alert-error hidden" role="alert"></div>

        <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
          <div class="flex items-start gap-3">
            ${D.avatarHTML(courier.nama_kurir, 'h-11 w-11 text-xs')}
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <p class="truncate text-sm font-extrabold text-domino-navy">${esc(courier.nama_kurir)}</p>
                ${D.courierStatusBadge(courier.status)}
              </div>
              <p class="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] font-semibold text-slate-500">
                <span>Kurir #${courier.id}</span>
                <span class="font-mono ${courier.username ? 'text-domino-blue' : 'text-slate-400'}">${esc(accountText)}</span>
              </p>
              <p class="mt-1.5 text-[11.5px] font-medium leading-relaxed text-slate-500">
                Saat ini: <strong class="font-bold text-domino-navy">${D.fmt.int(activeOrders)} pesanan aktif</strong> pada ${D.fmt.int(courier.active_batches || 0)} batch aktif · total antaran ${D.fmt.int(courier.total_antaran)}.
              </p>
            </div>
          </div>
        </div>

        <div>
          <label class="form-label" for="cf-nama">Nama kurir</label>
          <input id="cf-nama" name="nama_kurir" type="text" class="input" maxlength="100" required autocomplete="off" value="${esc(courier.nama_kurir)}" data-autofocus>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="form-label" for="cf-status">Status kurir</label>
            <select id="cf-status" name="status" class="select">${buildStatusOptions(courier.status)}</select>
            <p id="cf-status-hint" class="${activeOrders > 0 && courier.status === 'Tersedia' ? 'form-error-text' : 'form-hint'}">${esc(activeOrders > 0 && courier.status === 'Tersedia' ? `Kurir masih memiliki ${activeOrders} pesanan aktif pada batch berjalan — status Tersedia belum dapat dipilih.` : statusHint)}</p>
          </div>
          <div>
            <label class="form-label" for="cf-total">Total antaran <span class="optional">(riwayat)</span></label>
            <input id="cf-total" name="total_antaran" type="number" class="input" min="0" step="1" inputmode="numeric" required value="${esc(courier.total_antaran)}">
            <p class="form-hint">Dipakai Auto-Assign untuk mengurutkan beban kurir.</p>
          </div>
        </div>

        <p class="flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11.5px] font-medium leading-relaxed text-slate-500">
          ${D.icon('info', 'mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400')}
          <span>Username dan password akun tidak dapat diubah dari halaman ini. Perubahan nama kurir otomatis menyinkronkan nama akun login yang tertaut.</span>
        </p>
      </form>`;
  }

  function openCourierModal(courier) {
    const isEdit = Boolean(courier);
    let controller = null;
    let saving = false;

    controller = D.openModal({
      title: isEdit ? `Edit Kurir #${courier.id}` : 'Tambah Kurir Baru',
      subtitle: isEdit ? 'Perbarui nama, status, atau total antaran kurir.' : 'Lengkapi data kurir. Akun login bersifat opsional.',
      iconName: isEdit ? 'edit' : 'userPlus',
      size: 'lg',
      body: isEdit ? buildEditForm(courier) : buildAddForm(),
      footer: `
        <button type="button" class="btn btn-secondary" data-modal-close data-modal-cancel>Batal</button>
        <button type="submit" form="courier-form" id="courier-save-btn" class="btn btn-primary">
          ${D.icon('check', 'h-4 w-4')} ${isEdit ? 'Simpan Perubahan' : 'Simpan Kurir'}
        </button>`
    });

    const panel = controller.panel;
    const form = panel.querySelector('#courier-form');
    const alertBox = panel.querySelector('#courier-form-alert');
    const saveBtn = panel.querySelector('#courier-save-btn');
    const cancelBtn = panel.querySelector('[data-modal-cancel]');
    const namaInput = form.querySelector('#cf-nama');
    const statusSel = form.querySelector('#cf-status');
    const totalInput = form.querySelector('#cf-total');
    const usernameInput = form.querySelector('#cf-username');
    const passwordInput = form.querySelector('#cf-password');

    if (isEdit) {
      const statusHint = form.querySelector('#cf-status-hint');
      const activeOrders = Number(courier.active_orders || 0);
      const updateHint = () => {
        if (!statusHint || activeOrders <= 0) return;
        if (statusSel.value === 'Tersedia') {
          statusHint.className = 'form-error-text';
          statusHint.textContent = `Kurir masih memiliki ${activeOrders} pesanan aktif pada batch berjalan — status Tersedia belum dapat dipilih.`;
        } else {
          statusHint.className = 'form-hint';
          statusHint.textContent = `Kurir masih memiliki ${activeOrders} pesanan aktif. Status Tersedia baru bisa dipilih setelah semua pesanan pada batch aktif selesai (Tiba).`;
        }
      };
      statusSel.addEventListener('change', () => {
        updateHint();
        D.hideFormAlert(alertBox);
      });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (saving) return;
      D.hideFormAlert(alertBox);
      if (!form.reportValidity()) return;

      const nama = namaInput.value.trim();
      const status = statusSel.value;
      const totalRaw = totalInput.value.trim();
      const total = Number(totalRaw);

      if (!nama) {
        D.showFormAlert(alertBox, 'Nama kurir wajib diisi.', 'error');
        namaInput.focus();
        return;
      }
      if (totalRaw === '' || !Number.isInteger(total) || total < 0) {
        D.showFormAlert(alertBox, 'Total antaran harus berupa bilangan bulat 0 atau lebih.', 'error');
        totalInput.focus();
        return;
      }

      const payload = { nama_kurir: nama, status, total_antaran: total };

      if (!isEdit) {
        const username = usernameInput.value.trim();
        const password = passwordInput.value;
        if ((username && !password) || (!username && password)) {
          D.showFormAlert(alertBox, 'Username dan password harus diisi bersamaan, atau kosongkan keduanya.', 'error');
          (username ? passwordInput : usernameInput).focus();
          return;
        }
        if (username) {
          if (username.length < 3 || username.length > 50 || !/^[A-Za-z0-9_.-]+$/.test(username)) {
            D.showFormAlert(alertBox, 'Username harus 3–50 karakter dan hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.', 'error');
            usernameInput.focus();
            return;
          }
          if (password.length < 6 || password.length > 72) {
            D.showFormAlert(alertBox, 'Password harus 6–72 karakter.', 'error');
            passwordInput.focus();
            return;
          }
          payload.username = username;
          payload.password = password;
        }
      } else if (status === 'Tersedia' && Number(courier.active_orders || 0) > 0) {
        D.showFormAlert(
          alertBox,
          `Kurir '${courier.nama_kurir}' masih memiliki ${courier.active_orders} pesanan aktif pada batch berjalan sehingga belum dapat berstatus Tersedia.`,
          'error'
        );
        statusSel.focus();
        return;
      }

      saving = true;
      controller.setBusy(true);
      cancelBtn.disabled = true;
      D.setButtonBusy(saveBtn, true, isEdit ? 'Menyimpan perubahan...' : 'Menyimpan kurir...');
      try {
        const saved = isEdit
          ? await D.apiPatch(`/api/admin/couriers/${courier.id}`, payload)
          : await D.apiPost('/api/admin/couriers', payload);
        controller.setBusy(false);
        controller.close();
        if (isEdit) {
          D.toast(`Data kurir '${saved.nama_kurir}' berhasil diperbarui.`, 'success', { title: 'Perubahan disimpan' });
        } else {
          const accountNote = saved.username ? ` dengan akun login @${saved.username}` : '';
          D.toast(`Kurir '${saved.nama_kurir}' berhasil ditambahkan${accountNote}.`, 'success', { title: 'Kurir ditambahkan' });
        }
        await loadData();
      } catch (error) {
        if (error && error.status === 401) return;
        saving = false;
        controller.setBusy(false);
        cancelBtn.disabled = false;
        D.setButtonBusy(saveBtn, false);
        D.showFormAlert(alertBox, (error && error.message) || 'Gagal menyimpan data kurir. Silakan coba lagi.', 'error');
        alertBox.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  /* ------------------------------------------------------------------------\n     Hapus kurir\n     ------------------------------------------------------------------------ */
  async function handleDelete(courier) {
    const details = `
      <div class="flex flex-wrap items-center gap-2">
        ${D.courierStatusBadge(courier.status)}
        ${courier.username
          ? `<span class="badge badge-blue">${D.icon('user', 'h-3 w-3')} @${esc(courier.username)}</span>`
          : '<span class="badge badge-slate">Tanpa akun login</span>'}
      </div>
      <p class="mt-2">Total antaran ${D.fmt.int(courier.total_antaran)} · ${D.fmt.int(courier.active_batches || 0)} batch aktif · ${D.fmt.int(courier.active_orders || 0)} pesanan aktif</p>
      <p class="mt-2 text-[11.5px] leading-relaxed text-slate-500">Kurir yang masih memiliki riwayat batch (Aktif/Selesai) tidak dapat dihapus — server akan menolak permintaan tersebut.</p>`;

    await D.confirmDialog({
      title: `Hapus kurir ${courier.nama_kurir}?`,
      message: `Data kurir <strong class="font-bold text-domino-navy">${esc(courier.nama_kurir)}</strong> akan dihapus permanen. Jika kurir memiliki akun login, akun tersebut ikut dihapus.`,
      details,
      confirmText: 'Hapus Kurir',
      busyText: 'Menghapus...',
      tone: 'danger',
      onConfirm: async () => {
        const result = await D.apiDelete(`/api/admin/couriers/${courier.id}`);
        D.toast((result && result.message) || `Kurir '${courier.nama_kurir}' berhasil dihapus.`, 'success', { title: 'Kurir dihapus' });
        await loadData();
      }
    });
  }

  /* ------------------------------------------------------------------------\n     Event & inisialisasi\n     ------------------------------------------------------------------------ */
  function resetFilters() {
    state.filters = { search: '', status: '' };
    $('courier-search').value = '';
    renderChips();
    renderGrid();
  }

  function bindEvents() {
    $('btn-add-courier').addEventListener('click', () => openCourierModal(null));

    const onSearch = D.debounce(() => {
      const value = $('courier-search').value.trim();
      if (value === state.filters.search) return;
      state.filters.search = value;
      renderChips();
      renderGrid();
    }, 140);
    $('courier-search').addEventListener('input', onSearch);

    $('courier-chips').addEventListener('click', (event) => {
      const btn = event.target.closest('[data-status]');
      if (!btn) return;
      state.filters.status = btn.dataset.status || '';
      renderChips();
      renderGrid();
    });

    $('couriers-grid').addEventListener('click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'edit-courier') {
        const courier = state.couriers.find((c) => c.id === Number(target.dataset.id));
        if (courier) openCourierModal(courier);
      } else if (action === 'delete-courier') {
        const courier = state.couriers.find((c) => c.id === Number(target.dataset.id));
        if (courier) handleDelete(courier);
      } else if (action === 'add-courier') {
        openCourierModal(null);
      } else if (action === 'reset-filters') {
        resetFilters();
      }
    });
  }

  D.initAdminPage({
    page: 'couriers',
    onReady: function () {
      bindEvents();
      loadData();
    }
  });
})();
