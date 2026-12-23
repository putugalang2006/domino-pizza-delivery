/* Pemesanan Baru Pelanggan: pilihan menu, zona/jarak, cuaca, dan submit ke API. */
(function () {
  'use strict';

  const D = window.Domino;

  const MENU = [
    { id: 'pepperoni', name: 'Pizza Pepperoni Large', category: 'Pizza', desc: 'Keju mozzarella, saus tomat, dan pepperoni sapi.', price: 89000 },
    { id: 'meatlovers', name: 'Pizza Meat Lovers Large', category: 'Pizza', desc: 'Sosis, beef, dan smoked beef dengan keju melimpah.', price: 99000 },
    { id: 'cheese', name: 'Pizza Cheese Medium', category: 'Pizza', desc: 'Keju mozzarella panggang dengan saus tomat klasik.', price: 65000 },
    { id: 'wings', name: 'Chicken Wings (6 pcs)', category: 'Sampingan', desc: 'Sayap ayam panggang dengan saus BBQ.', price: 42000 },
    { id: 'breadsticks', name: 'Garlic Breadsticks', category: 'Sampingan', desc: 'Roti bawang panggang dengan saus garlic.', price: 28000 },
    { id: 'chocolava', name: 'Choco Lava Cake', category: 'Dessert', desc: 'Kue cokelat hangat dengan isian lumer.', price: 32000 },
    { id: 'cola', name: 'Cola 1.5L', category: 'Minuman', desc: 'Minuman bersoda dingin untuk berbagi.', price: 22000 }
  ];

  const ZONES = [
    { name: 'Utara', range: '2–7 km', distance: 3.4 },
    { name: 'Timur', range: '2–8 km', distance: 5.2 },
    { name: 'Selatan', range: '2–7 km', distance: 4.6 },
    { name: 'Barat', range: '3–9 km', distance: 6.1 },
    { name: 'Pusat', range: '1–4 km', distance: 2.4 }
  ];

  const ADDRESSES = [
    { id: 'sudirman', label: 'Jl. Sudirman No. 12', zone: 'Pusat', distance: 2.4 },
    { id: 'thamrin', label: 'Jl. Thamrin No. 5', zone: 'Pusat', distance: 1.5 },
    { id: 'ahmad-yani', label: 'Jl. Ahmad Yani No. 20', zone: 'Utara', distance: 4.2 },
    { id: 'diponegoro', label: 'Jl. Diponegoro No. 8', zone: 'Timur', distance: 5.0 },
    { id: 'gatot-subroto', label: 'Jl. Gatot Subroto No. 15', zone: 'Selatan', distance: 3.8 },
    { id: 'pahlawan', label: 'Jl. Pahlawan No. 3', zone: 'Barat', distance: 6.0 }
  ];

  const WEATHER = [
    { value: 0, label: 'Cerah', desc: 'Pengantaran normal', icon: 'sun' },
    { value: 1, label: 'Hujan', desc: 'Waktu tempuh bertambah', icon: 'rain' }
  ];

  const el = {
    form: document.getElementById('order-form'),
    alert: document.getElementById('order-alert'),
    menuGrid: document.getElementById('menu-grid'),
    addressGrid: document.getElementById('address-grid'),
    zoneGrid: document.getElementById('zone-grid'),
    weatherGrid: document.getElementById('weather-grid'),
    manualToggle: document.getElementById('manual-toggle'),
    manualPanel: document.getElementById('manual-panel'),
    jarak: document.getElementById('jarak-input'),
    jarakHint: document.getElementById('jarak-hint'),
    reset: document.getElementById('order-reset'),
    submit: document.getElementById('order-submit'),
    customer: document.getElementById('order-customer'),
    summaryItems: document.getElementById('summary-items'),
    summaryCount: document.getElementById('summary-count'),
    summaryTotal: document.getElementById('summary-total'),
    summaryMeta: document.getElementById('summary-meta')
  };

  const state = {
    user: null,
    quantities: Object.fromEntries(MENU.map((item) => [item.id, 0])),
    addressId: ADDRESSES[0].id,
    zone: ADDRESSES[0].zone,
    jarak: ADDRESSES[0].distance,
    cuaca: 0,
    manualOpen: false,
    manualOverride: false,
    submitting: false
  };

  const rupiah = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  });

  function formatRupiah(value) {
    return rupiah.format(Number(value) || 0);
  }

  function formatKm(value) {
    return `${D.fmt.decimal(value, 1)} km`;
  }

  function currentAddress() {
    return ADDRESSES.find((address) => address.id === state.addressId) || null;
  }

  function selectedItems() {
    return MENU
      .filter((item) => state.quantities[item.id] > 0)
      .map((item) => ({
        ...item,
        qty: state.quantities[item.id],
        subtotal: item.price * state.quantities[item.id]
      }));
  }

  function totals() {
    const items = selectedItems();
    return {
      items,
      count: items.reduce((sum, item) => sum + item.qty, 0),
      total: items.reduce((sum, item) => sum + item.subtotal, 0)
    };
  }

  function menuSummary(items) {
    return items.map((item) => `${item.name} x${item.qty}`).join(', ');
  }

  function renderMenu() {
    el.menuGrid.innerHTML = MENU.map((item) => {
      const qty = state.quantities[item.id];
      return `
        <article class="menu-card${qty > 0 ? ' is-selected' : ''}" data-menu-card="${item.id}">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <span class="badge badge-slate">${D.escapeHtml(item.category)}</span>
              <h4 class="mt-2 text-[13.5px] font-extrabold leading-snug text-domino-navy">${D.escapeHtml(item.name)}</h4>
            </div>
            <span class="shrink-0 text-[12.5px] font-extrabold text-domino-red">${formatRupiah(item.price)}</span>
          </div>
          <p class="text-[11.5px] leading-relaxed text-slate-500">${D.escapeHtml(item.desc)}</p>
          <div class="menu-qty">
            <span class="text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400">Jumlah</span>
            <div class="qty-stepper">
              <button type="button" class="qty-btn" data-qty="-1" data-id="${item.id}" aria-label="Kurangi ${D.escapeHtml(item.name)}"${qty === 0 ? ' disabled' : ''}>
                <span class="text-lg leading-none" aria-hidden="true">−</span>
              </button>
              <span class="qty-value" data-qty-value="${item.id}" aria-live="polite">${qty}</span>
              <button type="button" class="qty-btn" data-qty="1" data-id="${item.id}" aria-label="Tambah ${D.escapeHtml(item.name)}">
                ${D.icon('plus', 'h-4 w-4')}
              </button>
            </div>
          </div>
        </article>`;
    }).join('');
  }

  function renderAddresses() {
    el.addressGrid.innerHTML = ADDRESSES.map((address) => {
      const active = !state.manualOverride && state.addressId === address.id;
      const km = formatKm(address.distance);
      return `
        <button type="button" class="choice-card address-card${active ? ' is-selected' : ''}" data-address="${address.id}" aria-pressed="${active}" aria-label="${D.escapeHtml(`${address.label}, zona ${address.zone}, jarak ${km}`)}">
          <span class="choice-icon">${D.icon('mapPin', 'h-4 w-4')}</span>
          <span class="min-w-0 flex-1">
            <span class="block text-[13px] font-extrabold leading-snug text-domino-navy">${D.escapeHtml(address.label)}</span>
            <span class="mt-1.5 flex items-center gap-2 whitespace-nowrap">
              <span class="badge badge-slate">${D.escapeHtml(address.zone)}</span>
              <span class="address-km">${km}</span>
            </span>
          </span>
          <span class="address-check" aria-hidden="true">${D.icon('check', 'h-3.5 w-3.5')}</span>
        </button>`;
    }).join('');
  }

  function renderZones() {
    el.zoneGrid.innerHTML = ZONES.map((zone) => `
      <button type="button" class="choice-card${state.zone === zone.name ? ' is-selected' : ''}" data-zone="${zone.name}" aria-pressed="${state.zone === zone.name}">
        <span class="choice-icon">${D.icon('mapPin', 'h-4 w-4')}</span>
        <span class="min-w-0">
          <span class="block text-[12.5px] font-extrabold text-domino-navy">${zone.name}</span>
          <span class="block text-[10.5px] font-medium text-slate-400 whitespace-nowrap">${zone.range}</span>
        </span>
      </button>`).join('');
  }

  function renderWeather() {
    el.weatherGrid.innerHTML = WEATHER.map((weather) => `
      <button type="button" class="choice-card${state.cuaca === weather.value ? ' is-selected' : ''}" data-cuaca="${weather.value}" aria-pressed="${state.cuaca === weather.value}">
        <span class="choice-icon">${D.icon(weather.icon, 'h-4 w-4')}</span>
        <span class="min-w-0">
          <span class="block text-[13px] font-extrabold text-domino-navy">${weather.label}</span>
          <span class="block text-[10.5px] font-medium text-slate-400">${weather.desc}</span>
        </span>
      </button>`).join('');
  }

  function syncAddressButtons() {
    el.addressGrid.querySelectorAll('[data-address]').forEach((button) => {
      const active = !state.manualOverride && button.dataset.address === state.addressId;
      button.classList.toggle('is-selected', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncZoneButtons() {
    el.zoneGrid.querySelectorAll('[data-zone]').forEach((button) => {
      const active = button.dataset.zone === state.zone;
      button.classList.toggle('is-selected', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncWeatherButtons() {
    el.weatherGrid.querySelectorAll('[data-cuaca]').forEach((button) => {
      const active = Number(button.dataset.cuaca) === state.cuaca;
      button.classList.toggle('is-selected', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncDistanceChips() {
    document.querySelectorAll('[data-distance]').forEach((button) => {
      const value = Number(button.dataset.distance);
      button.classList.toggle('is-active', Math.abs(value - state.jarak) < 0.001);
    });
  }

  function renderCustomer() {
    const user = state.user;
    if (!user) return;
    el.customer.innerHTML = `
      ${D.avatarHTML(user.nama_lengkap || user.username, 'h-10 w-10 text-xs')}
      <div class="min-w-0">
        <p class="truncate text-[13px] font-extrabold text-domino-navy">${D.escapeHtml(user.nama_lengkap || user.username)}</p>
        <p class="mt-0.5 truncate text-[11px] font-medium text-slate-400">@${D.escapeHtml(user.username)} · akan diantar ke alamat Anda</p>
      </div>
      ${D.roleBadge(user.role)}`;
  }

  function renderSummary() {
    const { items, count, total } = totals();
    el.summaryCount.textContent = `${count} item`;
    if (!items.length) {
      el.summaryItems.innerHTML = `
        <div class="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-center">
          <span class="mx-auto inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-300">${D.icon('shoppingBag', 'h-4 w-4')}</span>
          <p class="mt-2 text-[11.5px] font-medium text-slate-400">Belum ada menu dipilih.</p>
        </div>`;
    } else {
      el.summaryItems.innerHTML = items.map((item) => `
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="truncate text-[12px] font-bold text-domino-navy">${D.escapeHtml(item.name)}</p>
            <p class="mt-0.5 text-[10.5px] font-medium text-slate-400">${item.qty} × ${formatRupiah(item.price)}</p>
          </div>
          <span class="shrink-0 text-[12px] font-extrabold text-domino-navy">${formatRupiah(item.subtotal)}</span>
        </div>`).join('');
    }
    el.summaryTotal.textContent = formatRupiah(total);
    const distance = Number(state.jarak);
    const distanceText = Number.isFinite(distance) && distance > 0 ? formatKm(distance) : '—';
    const weather = state.cuaca === 1 ? 'Hujan' : 'Cerah';
    const address = currentAddress();
    const locationText = address ? address.label : 'Manual (simulasi)';
    el.summaryMeta.innerHTML = `
      <div class="flex items-start justify-between gap-3"><span class="shrink-0">Alamat</span><span class="max-w-[190px] text-right font-bold leading-snug text-domino-navy">${D.escapeHtml(locationText)}</span></div>
      <div class="flex items-center justify-between gap-3"><span>Zona</span><span class="font-bold text-domino-navy">${D.escapeHtml(state.zone)}</span></div>
      <div class="flex items-center justify-between gap-3"><span>Jarak</span><span class="font-bold text-domino-navy whitespace-nowrap">${distanceText}</span></div>
      <div class="flex items-center justify-between gap-3"><span>Cuaca</span><span class="inline-flex items-center gap-1.5 font-bold text-domino-navy">${D.icon(state.cuaca === 1 ? 'rain' : 'sun', 'h-3.5 w-3.5 text-domino-blue')}${weather}</span></div>`;
  }

  function renderAll() {
    renderMenu();
    renderAddresses();
    renderZones();
    renderWeather();
    renderCustomer();
    renderSummary();
    syncDistanceChips();
    setManualOpen(state.manualOpen);
  }

  function setManualOpen(open) {
    state.manualOpen = Boolean(open);
    if (el.manualPanel) el.manualPanel.hidden = !state.manualOpen;
    if (el.manualToggle) el.manualToggle.setAttribute('aria-expanded', state.manualOpen ? 'true' : 'false');
  }

  function updateMenuCard(id) {
    const item = MENU.find((entry) => entry.id === id);
    const card = el.menuGrid.querySelector(`[data-menu-card="${id}"]`);
    if (!item || !card) return;
    const qty = state.quantities[id];
    card.classList.toggle('is-selected', qty > 0);
    const value = card.querySelector(`[data-qty-value="${id}"]`);
    if (value) value.textContent = String(qty);
    const minus = card.querySelector('[data-qty="-1"]');
    if (minus) minus.disabled = qty === 0;
    const add = card.querySelector('[data-qty="1"]');
    if (add) add.setAttribute('aria-label', `Tambah ${item.name}`);
  }

  function changeQuantity(id, delta) {
    if (!(id in state.quantities)) return;
    const next = Math.max(0, Math.min(99, state.quantities[id] + delta));
    if (next === state.quantities[id]) return;
    state.quantities[id] = next;
    updateMenuCard(id);
    renderSummary();
    D.hideFormAlert(el.alert);
  }

  function selectAddress(id) {
    const address = ADDRESSES.find((entry) => entry.id === id);
    if (!address) return;
    state.addressId = address.id;
    state.zone = address.zone;
    state.jarak = address.distance;
    state.manualOverride = false;
    el.jarak.value = address.distance.toFixed(1);
    el.jarakHint.textContent = `Terisi otomatis dari ${address.label}: zona ${address.zone}, jarak ${formatKm(address.distance)}.`;
    setManualOpen(false);
    syncAddressButtons();
    syncZoneButtons();
    syncDistanceChips();
    renderSummary();
    D.hideFormAlert(el.alert);
  }

  function selectZone(name) {
    const zone = ZONES.find((entry) => entry.name === name);
    if (!zone) return;
    state.zone = zone.name;
    state.jarak = zone.distance;
    state.addressId = null;
    state.manualOverride = true;
    el.jarak.value = zone.distance.toFixed(1);
    el.jarakHint.textContent = `Jarak ${zone.distance.toFixed(1)} km disarankan untuk zona ${zone.name}. Anda tetap bisa mengubahnya manual (0,5–100 km).`;
    syncAddressButtons();
    syncZoneButtons();
    syncDistanceChips();
    renderSummary();
    D.hideFormAlert(el.alert);
  }

  function selectWeather(value) {
    state.cuaca = value === 1 ? 1 : 0;
    syncWeatherButtons();
    renderSummary();
    D.hideFormAlert(el.alert);
  }

  function setDistance(value) {
    const distance = Number(value);
    if (!Number.isFinite(distance)) return;
    state.jarak = distance;
    state.addressId = null;
    state.manualOverride = true;
    el.jarak.value = String(distance);
    syncAddressButtons();
    syncDistanceChips();
    renderSummary();
  }

  function resetForm() {
    const defaultAddress = ADDRESSES[0];
    Object.keys(state.quantities).forEach((id) => { state.quantities[id] = 0; });
    state.addressId = defaultAddress.id;
    state.zone = defaultAddress.zone;
    state.jarak = defaultAddress.distance;
    state.cuaca = 0;
    state.manualOverride = false;
    state.manualOpen = false;
    el.jarak.value = defaultAddress.distance.toFixed(1);
    el.jarakHint.textContent = 'Jarak dapat diubah manual (0,5–100 km) untuk kebutuhan pengujian.';
    D.hideFormAlert(el.alert);
    renderAll();
    const firstAdd = el.menuGrid.querySelector('[data-qty="1"]');
    if (firstAdd) firstAdd.focus();
  }

  function showValidation(message, focusEl) {
    D.showFormAlert(el.alert, message, 'error');
    if (focusEl && typeof focusEl.focus === 'function') focusEl.focus();
    const target = el.alert;
    if (target) target.scrollIntoView({ behavior: D.prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (state.submitting) return;
    D.hideFormAlert(el.alert);
    const { items } = totals();
    if (!items.length) {
      showValidation('Pilih minimal satu menu sebelum membuat pesanan.', el.menuGrid.querySelector('[data-qty="1"]'));
      return;
    }
    const distance = Number(el.jarak.value);
    if (!Number.isFinite(distance) || distance < 0.5 || distance > 100) {
      setManualOpen(true);
      showValidation('Jarak pengantaran harus berupa angka minimal 0,5 km dan maksimal 100 km.', el.jarak);
      return;
    }
    const summary = menuSummary(items);
    if (summary.length > 255) {
      showValidation('Ringkasan menu terlalu panjang. Kurangi jumlah item lalu coba lagi.', el.menuGrid);
      return;
    }

    state.submitting = true;
    D.setButtonBusy(el.submit, true, 'Membuat pesanan...');
    try {
      const order = await D.apiPost('/api/pelanggan/orders', {
        menu_summary: summary,
        zona: state.zone,
        jarak_km: distance,
        cuaca: state.cuaca
      });
      window.location.replace(`/pelanggan/dashboard?order=${order.id}&created=1`);
    } catch (error) {
      state.submitting = false;
      D.setButtonBusy(el.submit, false);
      if (error && error.status === 401) return;
      showValidation((error && error.message) || 'Gagal membuat pesanan. Coba lagi.', el.submit);
    }
  }

  D.initRolePage({
    role: 'pelanggan',
    page: 'pelanggan-order',
    loaderText: 'Memeriksa sesi pelanggan...',
    onReady: function (context) {
      state.user = context.user;
      renderAll();

      el.menuGrid.addEventListener('click', (event) => {
        const button = event.target.closest('[data-qty]');
        if (!button) return;
        const delta = Number(button.dataset.qty);
        changeQuantity(button.dataset.id, delta);
      });

      el.zoneGrid.addEventListener('click', (event) => {
        const button = event.target.closest('[data-zone]');
        if (button) selectZone(button.dataset.zone);
      });

      el.addressGrid.addEventListener('click', (event) => {
        const button = event.target.closest('[data-address]');
        if (button) selectAddress(button.dataset.address);
      });

      el.manualToggle.addEventListener('click', () => {
        setManualOpen(!state.manualOpen);
      });

      el.weatherGrid.addEventListener('click', (event) => {
        const button = event.target.closest('[data-cuaca]');
        if (button) selectWeather(Number(button.dataset.cuaca));
      });

      document.querySelectorAll('[data-distance]').forEach((button) => {
        button.addEventListener('click', () => setDistance(button.dataset.distance));
      });

      el.jarak.addEventListener('input', () => {
        const distance = Number(el.jarak.value);
        state.jarak = Number.isFinite(distance) ? distance : NaN;
        state.addressId = null;
        state.manualOverride = true;
        syncAddressButtons();
        syncDistanceChips();
        renderSummary();
        D.hideFormAlert(el.alert);
      });

      el.reset.addEventListener('click', resetForm);
      el.form.addEventListener('submit', handleSubmit);
    }
  });
})();
