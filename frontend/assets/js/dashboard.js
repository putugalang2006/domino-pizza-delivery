/* Dashboard Admin: KPI, grafik pesanan per jam (WIB), status kurir, pesanan terbaru, batch aktif. */
(function () {
  'use strict';

  const D = window.Domino;
  const state = {
    orders: [],
    couriers: [],
    batches: [],
    charts: { hourly: null, courier: null }
  };

  const $ = (id) => document.getElementById(id);

  /* ------------------------------------------------------------------------
     Skeleton
     ------------------------------------------------------------------------ */
  function kpiSkeletons() {
    return Array.from({ length: 4 }).map(() => `
      <div class="card p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1 space-y-2.5">
            <div class="skeleton h-3 w-24"></div>
            <div class="skeleton h-8 w-20"></div>
          </div>
          <div class="skeleton h-11 w-11 !rounded-2xl"></div>
        </div>
        <div class="skeleton mt-5 h-3 w-36"></div>
      </div>`).join('');
  }

  function recentOrdersSkeleton() {
    return `<div class="space-y-0 border-t border-slate-100">
      ${Array.from({ length: 5 }).map(() => `
        <div class="flex items-center gap-3 border-b border-slate-100 px-5 py-4 last:border-b-0 sm:px-6">
          <div class="skeleton h-9 w-9 !rounded-full"></div>
          <div class="flex-1 space-y-2">
            <div class="skeleton h-3 w-40"></div>
            <div class="skeleton h-2.5 w-56"></div>
          </div>
          <div class="skeleton h-6 w-20 !rounded-full"></div>
        </div>`).join('')}
    </div>`;
  }

  function batchesSkeleton() {
    return Array.from({ length: 3 }).map(() => `
      <div class="rounded-2xl border border-slate-200/80 p-4">
        <div class="flex items-center justify-between gap-2">
          <div class="skeleton h-3.5 w-28"></div>
          <div class="skeleton h-5 w-16 !rounded-full"></div>
        </div>
        <div class="skeleton mt-2.5 h-3 w-36"></div>
        <div class="skeleton mt-4 h-2 w-full !rounded-full"></div>
      </div>`).join('');
  }

  function renderSkeletons() {
    $('kpi-grid').innerHTML = kpiSkeletons();
    $('hourly-badge').classList.add('hidden');
    $('hourly-empty').classList.add('hidden');
    $('hourly-chart-wrap').classList.remove('hidden');
    $('hourly-chart-wrap').innerHTML = '<div class="skeleton h-full w-full !rounded-2xl"></div>';
    $('courier-chart-wrap').innerHTML = '<div class="skeleton mx-auto h-[210px] w-[210px] !rounded-full"></div>';
    $('courier-legend').innerHTML = '<div class="skeleton h-3.5 w-full"></div><div class="skeleton h-3.5 w-4/5"></div>';
    $('recent-orders').innerHTML = recentOrdersSkeleton();
    $('active-batch-count').classList.add('hidden');
    $('active-batches').innerHTML = batchesSkeleton();
  }

  /* ------------------------------------------------------------------------
     KPI
     ------------------------------------------------------------------------ */
  function renderKpis() {
    const orders = state.orders;
    const couriers = state.couriers;
    const batches = state.batches;

    const total = orders.length;
    const waiting = orders.filter((o) => o.status === 'Menunggu').length;
    const processing = orders.filter((o) => o.status === 'Diproses').length;
    const delivering = orders.filter((o) => o.status === 'Diantar').length;
    const delivered = orders.filter((o) => o.status === 'Tiba').length;
    const activeOrders = orders.filter((o) => o.status !== 'Tiba');
    const atRisk = activeOrders.filter((o) => o.risk_label === 'Risiko Telat').length;
    const avgEta = activeOrders.length
      ? Math.round(activeOrders.reduce((sum, o) => sum + Number(o.predicted_eta || 0), 0) / activeOrders.length)
      : 0;

    const activeBatches = batches.filter((b) => b.status_batch === 'Aktif').length;
    const available = couriers.filter((c) => c.status === 'Tersedia').length;
    const onDelivery = couriers.filter((c) => c.status === 'Mengantar').length;
    const totalCouriers = couriers.length;
    const availablePct = totalCouriers ? Math.round((available / totalCouriers) * 100) : 0;

    const riskTone = atRisk > 0
      ? { box: 'bg-domino-redSoft text-domino-red', value: 'text-domino-red' }
      : { box: 'bg-emerald-50 text-emerald-600', value: 'text-emerald-600' };

    const cards = [
      `<article class="card card-interactive p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500">Total Pesanan</p>
            <p class="mt-2.5 flex items-baseline gap-1.5 text-domino-navy">
              <span class="text-[2rem] font-extrabold leading-none tracking-tight">${D.fmt.int(total)}</span>
              <span class="text-xs font-semibold text-slate-400">pesanan</span>
            </p>
          </div>
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-domino-redSoft text-domino-red">${D.icon('receipt', 'h-5 w-5')}</span>
        </div>
        <div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500">
          <span class="inline-flex items-center gap-1.5"><span class="h-1.5 w-1.5 rounded-full bg-amber-400"></span>${waiting} menunggu</span>
          <span class="inline-flex items-center gap-1.5"><span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>${delivered} tiba</span>
        </div>
      </article>`,

      `<article class="card card-interactive p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500">Dalam Pengantaran</p>
            <p class="mt-2.5 flex items-baseline gap-1.5 text-domino-navy">
              <span class="text-[2rem] font-extrabold leading-none tracking-tight">${D.fmt.int(delivering)}</span>
              <span class="text-xs font-semibold text-slate-400">pesanan di jalan</span>
            </p>
          </div>
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-domino-blueSoft text-domino-blue">${D.icon('truck', 'h-5 w-5')}</span>
        </div>
        <div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500">
          <span class="inline-flex items-center gap-1.5"><span class="h-1.5 w-1.5 rounded-full bg-domino-blue"></span>${activeBatches} batch aktif</span>
          <span class="inline-flex items-center gap-1.5"><span class="h-1.5 w-1.5 rounded-full bg-sky-400"></span>${processing} diproses</span>
        </div>
      </article>`,

      `<article class="card card-interactive p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500">Kurir Tersedia</p>
            <p class="mt-2.5 flex items-baseline gap-1.5 text-domino-navy">
              <span class="text-[2rem] font-extrabold leading-none tracking-tight">${D.fmt.int(available)}</span>
              <span class="text-xs font-semibold text-slate-400">dari ${totalCouriers} kurir</span>
            </p>
          </div>
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">${D.icon('users', 'h-5 w-5')}</span>
        </div>
        <div class="mt-4 flex items-center gap-3">
          <div class="progress is-green flex-1"><span style="width:${availablePct}%"></span></div>
          <span class="whitespace-nowrap text-xs font-semibold text-slate-500">${onDelivery} mengantar</span>
        </div>
      </article>`,

      `<article class="card card-interactive p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500">Risiko Telat</p>
            <p class="mt-2.5 flex items-baseline gap-1.5 ${riskTone.value}">
              <span class="text-[2rem] font-extrabold leading-none tracking-tight">${D.fmt.int(atRisk)}</span>
              <span class="text-xs font-semibold text-slate-400">pesanan aktif</span>
            </p>
          </div>
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${riskTone.box}">${D.icon('alert', 'h-5 w-5')}</span>
        </div>
        <div class="mt-4 text-xs font-semibold text-slate-500">
          Rata-rata ETA aktif <span class="font-extrabold text-domino-navy">${avgEta} menit</span> · ambang aman 35 menit
        </div>
      </article>`
    ];

    $('kpi-grid').innerHTML = cards.join('');
  }

  /* ------------------------------------------------------------------------
     Grafik pesanan per jam (WIB)
     ------------------------------------------------------------------------ */
  function buildHourlyData(orders) {
    const now = new Date();
    const todayKey = D.wib.dateKey(now);
    const byDate = new Map();
    orders.forEach((order) => {
      const key = D.wib.dateKey(order.created_at);
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(order);
    });

    if (byDate.size === 0) {
      return { labels: [], counts: [], total: 0, isToday: false, refKey: null };
    }

    let isToday = byDate.has(todayKey);
    const refKey = isToday ? todayKey : Array.from(byDate.keys()).sort().pop();
    const refOrders = byDate.get(refKey) || [];
    const countsByHour = new Array(24).fill(0);
    refOrders.forEach((order) => {
      const hour = D.wib.hour(order.created_at);
      countsByHour[hour] += 1;
    });

    const usedHours = [];
    countsByHour.forEach((count, hour) => { if (count > 0) usedHours.push(hour); });
    const nowHour = D.wib.hour(now);
    const earliest = usedHours.length ? Math.min.apply(null, usedHours) : nowHour;
    let latest = usedHours.length ? Math.max.apply(null, usedHours) : nowHour;
    if (isToday) latest = Math.max(latest, nowHour);

    let start = Math.max(0, earliest - 1);
    let end = Math.min(23, latest + 1);
    while (end - start < 5) {
      if (start > 0) start -= 1;
      else if (end < 23) end += 1;
      else break;
    }

    const labels = [];
    const counts = [];
    for (let hour = start; hour <= end; hour += 1) {
      labels.push(`${String(hour).padStart(2, '0')}.00`);
      counts.push(countsByHour[hour]);
    }
    return { labels, counts, total: refOrders.length, isToday, refKey };
  }

  function renderHourlyChart() {
    const data = buildHourlyData(state.orders);
    const wrap = $('hourly-chart-wrap');
    const empty = $('hourly-empty');
    const badge = $('hourly-badge');

    if (state.charts.hourly) {
      state.charts.hourly.destroy();
      state.charts.hourly = null;
    }

    if (!data.labels.length) {
      wrap.classList.add('hidden');
      wrap.innerHTML = '';
      empty.classList.remove('hidden');
      badge.classList.add('hidden');
      return;
    }

    wrap.classList.remove('hidden');
    empty.classList.add('hidden');
    wrap.innerHTML = '<canvas id="chart-orders-hourly" role="img" aria-label="Grafik jumlah pesanan per jam WIB"></canvas>';

    badge.classList.remove('hidden');
    badge.className = 'badge badge-red';
    const totalText = `${data.total} pesanan`;
    badge.textContent = data.isToday ? `Hari ini · ${totalText}` : `${D.fmt.dateMedium(`${data.refKey}T12:00:00+07:00`)} · ${totalText}`;

    if (!window.Chart) {
      wrap.innerHTML = '<div class="empty-state h-full"><p class="text-sm text-slate-500">Pustaka grafik Chart.js gagal dimuat. Periksa koneksi internet Anda.</p></div>';
      return;
    }

    const canvas = $('chart-orders-hourly');
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 280);
    gradient.addColorStop(0, '#E31837');
    gradient.addColorStop(1, 'rgba(227, 24, 55, 0.55)');
    const maxCount = Math.max.apply(null, data.counts);

    state.charts.hourly = new window.Chart(ctx, {
      type: 'bar',
      data: {
        labels: data.labels,
        datasets: [{
          label: 'Pesanan',
          data: data.counts,
          backgroundColor: gradient,
          hoverBackgroundColor: '#B3122B',
          borderRadius: 9,
          borderSkipped: false,
          maxBarThickness: 42
        }]
      },
      options: {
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
              title: (items) => `Pukul ${items[0].label} WIB`,
              label: (item) => `${item.parsed.y} pesanan masuk`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { font: { weight: '600', size: 11 }, padding: 6 }
          },
          y: {
            beginAtZero: true,
            suggestedMax: Math.max(4, maxCount + 1),
            grid: { color: 'rgba(226, 232, 240, 0.75)' },
            border: { display: false },
            ticks: { precision: 0, padding: 8, font: { weight: '600', size: 11 } }
          }
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     Grafik status kurir (doughnut)
     ------------------------------------------------------------------------ */
  function renderCourierChart() {
    const couriers = state.couriers;
    const total = couriers.length;
    const available = couriers.filter((c) => c.status === 'Tersedia').length;
    const onDelivery = couriers.filter((c) => c.status === 'Mengantar').length;
    const wrap = $('courier-chart-wrap');
    const legend = $('courier-legend');

    if (state.charts.courier) {
      state.charts.courier.destroy();
      state.charts.courier = null;
    }

    if (!total) {
      wrap.innerHTML = `<div class="empty-state h-full w-full rounded-full border border-dashed border-slate-200 bg-slate-50/70">
        <p class="px-8 text-xs font-semibold leading-relaxed text-slate-500">Belum ada data kurir</p>
      </div>`;
      legend.innerHTML = '';
      return;
    }

    const percent = (count) => Math.round((count / total) * 100);
    legend.innerHTML = `
      <div class="flex items-center justify-between gap-3 text-sm">
        <span class="flex items-center gap-2.5 font-semibold text-slate-600"><span class="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>Tersedia</span>
        <span><span class="font-extrabold text-domino-navy">${available}</span> <span class="text-xs font-semibold text-slate-400">kurir · ${percent(available)}%</span></span>
      </div>
      <div class="flex items-center justify-between gap-3 text-sm">
        <span class="flex items-center gap-2.5 font-semibold text-slate-600"><span class="h-2.5 w-2.5 rounded-full bg-domino-blue"></span>Mengantar</span>
        <span><span class="font-extrabold text-domino-navy">${onDelivery}</span> <span class="text-xs font-semibold text-slate-400">kurir · ${percent(onDelivery)}%</span></span>
      </div>`;

    wrap.innerHTML = `
      <canvas id="chart-courier-status" role="img" aria-label="Grafik komposisi status kurir: ${available} tersedia dan ${onDelivery} mengantar"></canvas>
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span class="text-[2rem] font-extrabold leading-none tracking-tight text-domino-navy">${total}</span>
        <span class="mt-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">Total Kurir</span>
      </div>`;

    if (!window.Chart) return;

    const ctx = $('chart-courier-status').getContext('2d');
    state.charts.courier = new window.Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Tersedia', 'Mengantar'],
        datasets: [{
          data: [available, onDelivery],
          backgroundColor: ['#10B981', '#006491'],
          hoverBackgroundColor: ['#059669', '#004E73'],
          borderWidth: 0,
          hoverOffset: 4,
          spacing: 2,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '72%',
        animation: { duration: 650, easing: 'easeOutQuart' },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0B1F3A',
            titleFont: { weight: '700', size: 12 },
            bodyFont: { weight: '600', size: 12 },
            padding: 11,
            cornerRadius: 10,
            callbacks: {
              label: (item) => ` ${item.label}: ${item.parsed} kurir`
            }
          }
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     Pesanan terbaru & batch aktif
     ------------------------------------------------------------------------ */
  function renderRecentOrders() {
    const orders = state.orders.slice(0, 5);
    const container = $('recent-orders');
    if (!orders.length) {
      container.innerHTML = `<div class="empty-state border-t border-slate-100">
        <span class="empty-icon">${D.icon('receipt', 'h-6 w-6')}</span>
        <h4 class="mt-3 text-sm font-extrabold text-domino-navy">Belum ada pesanan</h4>
        <p class="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">Pesanan yang dibuat akan muncul di sini beserta ETA dan status pengirimannya.</p>
        <a href="/admin/orders" class="btn btn-primary btn-sm mt-4">${D.icon('plus', 'h-4 w-4')} Tambah Pesanan</a>
      </div>`;
      return;
    }

    const rows = orders.map((order) => `
      <tr>
        <td class="!px-5 sm:!px-6">
          <div class="flex items-center gap-3">
            ${D.avatarHTML(order.customer_name, 'h-9 w-9 text-[11px]')}
            <div class="min-w-0">
              <p class="truncate text-[13.5px] font-bold text-domino-navy">
                <span class="font-semibold text-slate-400">#${order.id}</span>
                ${D.escapeHtml(order.customer_name)}
              </p>
              <p class="max-w-[240px] truncate text-xs font-medium text-slate-500">${D.escapeHtml(order.menu_summary)}</p>
            </div>
          </div>
        </td>
        <td class="!px-4">
          <div class="flex flex-col items-start gap-1">
            ${D.zonaPill(order.zona)}
            <span class="text-[11px] font-semibold text-slate-400">${D.fmt.decimal(order.jarak_km, 1)} km</span>
          </div>
        </td>
        <td class="!px-4">
          <p class="whitespace-nowrap text-[13.5px] font-extrabold text-domino-navy">${order.predicted_eta} <span class="text-[11px] font-semibold text-slate-400">mnt</span></p>
          <div class="mt-1">${D.riskBadge(order.risk_label)}</div>
        </td>
        <td class="!px-5 sm:!px-6">${D.orderStatusBadge(order.status)}</td>
      </tr>`).join('');

    container.innerHTML = `
      <table class="data-table min-w-[660px]">
        <thead>
          <tr>
            <th class="!px-5 sm:!px-6">Pesanan</th>
            <th class="!px-4">Zona</th>
            <th class="!px-4">ETA &amp; Risiko</th>
            <th class="!px-5 sm:!px-6">Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  function renderActiveBatches() {
    const active = state.batches.filter((batch) => batch.status_batch === 'Aktif');
    const badge = $('active-batch-count');
    const container = $('active-batches');

    if (active.length) {
      badge.classList.remove('hidden');
      badge.textContent = `${active.length} aktif`;
    } else {
      badge.classList.add('hidden');
    }

    if (!active.length) {
      container.innerHTML = `<div class="empty-state rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-8">
        <span class="empty-icon bg-white">${D.icon('route', 'h-6 w-6')}</span>
        <h4 class="mt-3 text-sm font-extrabold text-domino-navy">Tidak ada batch aktif</h4>
        <p class="mt-1 max-w-[230px] text-xs leading-relaxed text-slate-500">Jalankan Auto-Assign untuk mengelompokkan pesanan Menunggu menjadi rute kurir.</p>
        <a href="/admin/auto-assign" class="btn btn-blue btn-sm mt-4">${D.icon('zap', 'h-4 w-4')} Buka Auto-Assign</a>
      </div>`;
      return;
    }

    const shown = active.slice(0, 4);
    const items = shown.map((batch) => {
      const total = Number(batch.jumlah_pesanan) || 0;
      const remaining = Number(batch.jumlah_belum_tiba) || 0;
      const done = Math.max(0, total - remaining);
      const percent = total > 0 ? Math.round((done / total) * 100) : 100;
      return `
        <a href="/admin/auto-assign#batch-${batch.id}" class="block rounded-2xl border border-slate-200/80 bg-white p-4 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50/70">
          <div class="flex items-center justify-between gap-2">
            <p class="truncate text-[13px] font-extrabold text-domino-navy">Batch #${batch.id} <span class="font-semibold text-slate-300">·</span> ${D.escapeHtml(batch.zona)}</p>
            ${D.batchStatusBadge(batch.status_batch)}
          </div>
          <p class="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
            ${D.icon('truck', 'h-3.5 w-3.5 text-slate-400')}
            <span class="truncate">${D.escapeHtml(batch.courier_name)}</span>
          </p>
          <div class="mt-3 flex items-center gap-3">
            <div class="progress flex-1"><span style="width:${percent}%"></span></div>
            <span class="whitespace-nowrap text-[11px] font-bold text-slate-500">${done}/${total} tiba</span>
          </div>
        </a>`;
    }).join('');

    const more = active.length > shown.length
      ? `<a href="/admin/auto-assign" class="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-domino-blue transition-colors hover:bg-slate-50 hover:text-domino-blueDark">+${active.length - shown.length} batch aktif lainnya ${D.icon('arrowRight', 'h-3.5 w-3.5')}</a>`
      : '';

    container.innerHTML = items + more;
  }

  function renderAll() {
    renderKpis();
    renderHourlyChart();
    renderCourierChart();
    renderRecentOrders();
    renderActiveBatches();
  }

  /* ------------------------------------------------------------------------
     Memuat data
     ------------------------------------------------------------------------ */
  function showError(message) {
    const banner = $('dashboard-error');
    banner.className = '';
    banner.innerHTML = `
      <div class="card flex flex-col items-center justify-center px-6 py-12 text-center">
        <span class="empty-icon bg-red-50 text-red-500">${D.icon('alert', 'h-6 w-6')}</span>
        <h3 class="mt-4 text-base font-extrabold text-domino-navy">Gagal memuat data dashboard</h3>
        <p class="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">${D.escapeHtml(message)}</p>
        <button type="button" id="retry-dashboard" class="btn btn-primary mt-5">${D.icon('refresh', 'h-4 w-4')} Coba Lagi</button>
      </div>`;
    $('dashboard-content').classList.add('hidden');
    const retry = $('retry-dashboard');
    if (retry) retry.addEventListener('click', loadData);
  }

  async function loadData() {
    $('dashboard-error').className = 'hidden';
    $('dashboard-error').innerHTML = '';
    $('dashboard-content').classList.remove('hidden');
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
      renderAll();
    } catch (error) {
      if (error && error.status === 401) return;
      showError((error && error.message) || 'Terjadi kesalahan saat memuat data.');
    }
  }

  D.initAdminPage({
    page: 'dashboard',
    onReady: function (ctx) {
      const user = ctx.user;
      const name = (user && (user.nama_lengkap || user.username)) || 'Admin';
      $('greeting-title').textContent = `${D.wib.greeting()}, ${name}`;
      $('greeting-subtitle').textContent = `Berikut ringkasan pengiriman cabang untuk ${D.fmt.dateLong(new Date())}.`;
      loadData();
    }
  });
})();
