/* Domino's Smart Delivery ETA & Route Helper — modul bersama frontend (Fase 4).
   Berisi: API client, sesi login, guard admin, kerangka sidebar/topbar, toast,
   dialog konfirmasi, modal, formatter, badge, ikon SVG, dan utilitas UI. */
(function () {
  'use strict';

  const TOKEN_KEY = 'domino_access_token';
  const USER_KEY = 'domino_user';
  const WIB_TZ = 'Asia/Jakarta';
  const APP_VERSION = 'v0.5.0';
  const ALLOWED_ADMIN_PATHS = ['/admin/dashboard', '/admin/orders', '/admin/auto-assign', '/admin/ai', '/admin/couriers'];
  const ALLOWED_KURIR_PATHS = ['/kurir/dashboard', '/kurir/delivery'];
  const ALLOWED_PELANGGAN_PATHS = ['/pelanggan/dashboard', '/pelanggan/order'];
  const ALLOWED_PATHS = [...ALLOWED_ADMIN_PATHS, ...ALLOWED_KURIR_PATHS, ...ALLOWED_PELANGGAN_PATHS];
  const ROLE_HOME = {
    admin: '/admin/dashboard',
    kurir: '/kurir/dashboard',
    pelanggan: '/pelanggan/dashboard'
  };
  const ROLE_PATHS = {
    admin: ALLOWED_ADMIN_PATHS,
    kurir: ALLOWED_KURIR_PATHS,
    pelanggan: ALLOWED_PELANGGAN_PATHS
  };

  const NAV_ITEMS = [
    { page: 'dashboard', label: 'Dashboard', href: '/admin/dashboard', icon: 'dashboard' },
    { page: 'orders', label: 'Manajemen Pesanan', href: '/admin/orders', icon: 'receipt' },
    { page: 'auto-assign', label: 'Auto-Assign & Rute', href: '/admin/auto-assign', icon: 'route' },
    { page: 'ai', label: 'Prediksi ETA & Evaluasi', href: '/admin/ai', icon: 'sparkles' },
    { page: 'couriers', label: 'Manajemen Kurir', href: '/admin/couriers', icon: 'users' }
  ];

  const NAV_ITEMS_KURIR = [
    { page: 'kurir-dashboard', label: 'Dashboard Kurir', href: '/kurir/dashboard', icon: 'dashboard' }
  ];

  const NAV_ITEMS_PELANGGAN = [
    { page: 'pelanggan-dashboard', label: 'Pelacakan Pesanan', href: '/pelanggan/dashboard', icon: 'truck' },
    { page: 'pelanggan-order', label: 'Pesan Baru', href: '/pelanggan/order', icon: 'plus' }
  ];

  const ROLE_SHELL = {
    admin: {
      home: ROLE_HOME.admin,
      label: 'Administrator',
      topbarRole: 'Administrator',
      workspaceTitle: 'Ruang Kerja',
      workspaceName: 'Panel Admin Cabang',
      workspaceDesc: 'Pesanan, rute kurir, dan prediksi ETA dalam satu tempat.',
      navLabel: 'Menu Utama',
      navAria: 'Menu utama admin',
      nav: NAV_ITEMS
    },
    kurir: {
      home: ROLE_HOME.kurir,
      label: 'Kurir Pengantaran',
      topbarRole: 'Kurir',
      workspaceTitle: 'Ruang Kerja',
      workspaceName: 'Dashboard Kurir',
      workspaceDesc: 'Batch aktif dan status pengantaran yang ditugaskan kepada Anda.',
      navLabel: 'Menu Kurir',
      navAria: 'Menu utama kurir',
      nav: NAV_ITEMS_KURIR
    },
    pelanggan: {
      home: ROLE_HOME.pelanggan,
      label: 'Pelanggan',
      topbarRole: 'Pelanggan',
      workspaceTitle: 'Akun Saya',
      workspaceName: 'Portal Pelanggan',
      workspaceDesc: 'Pesan menu favorit dan pantau ETA pesanan secara real-time.',
      navLabel: 'Menu Pelanggan',
      navAria: 'Menu utama pelanggan',
      nav: NAV_ITEMS_PELANGGAN
    }
  };

  /* ------------------------------------------------------------------------
     Ikon SVG (stroke, 24x24)
     ------------------------------------------------------------------------ */
  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8"/>',
    receipt: '<path d="M6 2.5h12a1 1 0 0 1 1 1V21l-3.2-2-2.8 2-2.8-2L7 21l-2-2V3.5a1 1 0 0 1 1-1Z"/><path d="M9 7.5h6M9 11.5h6M9 15.5h3.5"/>',
    route: '<circle cx="6" cy="19" r="2.6"/><circle cx="18" cy="5" r="2.6"/><path d="M8.8 19h7.7a3.6 3.6 0 0 0 0-7.2h-9a3.4 3.4 0 0 1 0-6.8h7.8"/>',
    sparkles: '<path d="m12 3-1.9 5.1a2 2 0 0 1-1.2 1.2L4 11l4.9 1.7a2 2 0 0 1 1.2 1.2L12 19l1.9-5.1a2 2 0 0 1 1.2-1.2L20 11l-4.9-1.7a2 2 0 0 1-1.2-1.2L12 3Z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    alert: '<path d="m10.3 3.9-8.2 14.2A2 2 0 0 0 3.7 21h16.6a2 2 0 0 0 1.7-2.9L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    alertCircle: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    mapPin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    truck: '<path d="M10 17h4V5H2v12h3"/><path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5v8h1"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    package: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/><path d="m7.5 4.27 9 5.15"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    rain: '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M16 14v6M8 14v6M12 16v6"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5Z"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.5 8 10 8a9.74 9.74 0 0 0 5.39-1.61"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M2 2l20 20"/>',
    filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3Z"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowUpRight: '<path d="M7 17 17 7M7 7h10v10"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7l10-5Z"/><path d="m2 12 10 5 10-5"/><path d="m2 17 10 5 10-5"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    externalLink: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    trendingUp: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
    packageCheck: '<path d="m16 16 2 2 4-4"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    navigation: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
    wallet: '<path d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><path d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
    shoppingBag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>'
  };

  function icon(name, cls) {
    const content = ICONS[name] || '';
    return `<svg class="${cls || 'h-5 w-5'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${content}</svg>`;
  }

  function brandMarkSvg(cls) {
    return `<svg class="${cls || 'h-10 w-10'}" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect x="4" y="2" width="32" height="36" rx="8.5" fill="#fff"/>
      <path d="M4 10.5A8.5 8.5 0 0 1 12.5 2h15A8.5 8.5 0 0 1 36 10.5V18H4v-7.5Z" fill="#E31837"/>
      <circle cx="20" cy="10" r="3" fill="#fff"/>
      <path d="M4 22h32v7.5A8.5 8.5 0 0 1 27.5 38h-15A8.5 8.5 0 0 1 4 29.5V22Z" fill="#006491"/>
      <circle cx="14" cy="30" r="2.4" fill="#fff"/>
      <circle cx="26" cy="30" r="2.4" fill="#fff"/>
      <rect x="4" y="19" width="32" height="3" fill="#fff"/>
    </svg>`;
  }

  /* ------------------------------------------------------------------------
     Utilitas dasar
     ------------------------------------------------------------------------ */
  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function debounce(fn, wait) {
    let timer = null;
    return function debounced() {
      const ctx = this;
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(ctx, args), wait || 180);
    };
  }

  function prefersReducedMotion() {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY); } catch (_) { return null; }
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function setSession(token, user) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (_) { /* storage tidak tersedia */ }
  }

  function clearSession() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch (_) { /* noop */ }
  }

  /* ------------------------------------------------------------------------
     Formatter & waktu WIB
     ------------------------------------------------------------------------ */
  const intFormatter = new Intl.NumberFormat('id-ID');
  const dtfDateLong = new Intl.DateTimeFormat('id-ID', { timeZone: WIB_TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dtfDateMedium = new Intl.DateTimeFormat('id-ID', { timeZone: WIB_TZ, day: 'numeric', month: 'short', year: 'numeric' });
  const dtfDateDayMonth = new Intl.DateTimeFormat('id-ID', { timeZone: WIB_TZ, day: 'numeric', month: 'short' });
  const dtfTime = new Intl.DateTimeFormat('id-ID', { timeZone: WIB_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const dtfHour = new Intl.DateTimeFormat('en-GB', { timeZone: WIB_TZ, hour: '2-digit', hourCycle: 'h23' });
  const dtfDateKey = new Intl.DateTimeFormat('en-CA', { timeZone: WIB_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

  function toDate(value) {
    if (value instanceof Date) return value;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function formatInt(value) {
    const num = Number(value);
    return Number.isFinite(num) ? intFormatter.format(num) : '0';
  }

  function formatDecimal(value, digits) {
    const num = Number(value);
    const d = digits === undefined ? 1 : digits;
    if (!Number.isFinite(num)) return '0';
    return num.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function formatDateLong(value) {
    const d = toDate(value || new Date());
    return d ? dtfDateLong.format(d) : '-';
  }

  function formatDateMedium(value) {
    const d = toDate(value);
    return d ? dtfDateMedium.format(d) : '-';
  }

  function formatDateDayMonth(value) {
    const d = toDate(value);
    return d ? dtfDateDayMonth.format(d) : '-';
  }

  function formatTime(value) {
    const d = toDate(value);
    return d ? dtfTime.format(d) : '-';
  }

  function formatDateTime(value, options) {
    const d = toDate(value);
    if (!d) return '-';
    const compact = options && options.compact;
    const datePart = compact ? dtfDateDayMonth.format(d) : dtfDateMedium.format(d);
    return `${datePart}, ${dtfTime.format(d)} WIB`;
  }

  function formatClock(value) {
    const d = toDate(value || new Date());
    if (!d) return '-';
    return `${dtfDateMedium.format(d)} · ${dtfTime.format(d)} WIB`;
  }

  function formatTimeAgo(value) {
    const d = toDate(value);
    if (!d) return '-';
    const diffSec = Math.max(0, Math.round((Date.now() - d.getTime()) / 1000));
    if (diffSec < 60) return 'baru saja';
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins} mnt lalu`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} jam lalu`;
    const days = Math.floor(hours / 24);
    return `${days} hari lalu`;
  }

  function wibDateKey(value) {
    const d = toDate(value || new Date());
    return d ? dtfDateKey.format(d) : '';
  }

  function wibHour(value) {
    const d = toDate(value || new Date());
    if (!d) return 0;
    const parts = dtfHour.formatToParts(d);
    const hourPart = parts.find((part) => part.type === 'hour');
    const hour = hourPart ? parseInt(hourPart.value, 10) : 0;
    return Number.isFinite(hour) ? hour % 24 : 0;
  }

  function greeting(value) {
    const hour = wibHour(value || new Date());
    if (hour >= 4 && hour < 11) return 'Selamat pagi';
    if (hour >= 11 && hour < 15) return 'Selamat siang';
    if (hour >= 15 && hour < 18) return 'Selamat sore';
    return 'Selamat malam';
  }

  /* ------------------------------------------------------------------------
     Avatar
     ------------------------------------------------------------------------ */
  const AVATAR_TONES = [
    { bg: '#E0F2FE', color: '#075985' },
    { bg: '#FEE2E2', color: '#991B1B' },
    { bg: '#DCFCE7', color: '#166534' },
    { bg: '#FEF3C7', color: '#92400E' },
    { bg: '#EDE9FE', color: '#5B21B6' },
    { bg: '#FCE7F3', color: '#9D174D' },
    { bg: '#CCFBF1', color: '#115E59' }
  ];

  function initials(name) {
    const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function avatarTone(name) {
    const text = String(name || '');
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return AVATAR_TONES[hash % AVATAR_TONES.length];
  }

  function avatarHTML(name, sizeClass) {
    const tone = avatarTone(name);
    return `<span class="avatar ${sizeClass || 'h-9 w-9 text-[11px]'}" style="background:${tone.bg};color:${tone.color}" aria-hidden="true">${escapeHtml(initials(name))}</span>`;
  }

  /* ------------------------------------------------------------------------
     Badge & label status
     ------------------------------------------------------------------------ */
  const ORDER_STATUS_META = {
    Menunggu: { cls: 'badge-amber', color: '#F59E0B' },
    Diproses: { cls: 'badge-blue', color: '#0EA5E9' },
    Diantar: { cls: 'badge-indigo', color: '#6366F1' },
    Tiba: { cls: 'badge-green', color: '#10B981' }
  };

  const RISK_META = {
    Aman: { cls: 'badge-green', iconName: 'shield' },
    'Risiko Telat': { cls: 'badge-red', iconName: 'alert' }
  };

  const COURIER_STATUS_META = {
    Tersedia: { cls: 'badge-green', color: '#10B981' },
    Mengantar: { cls: 'badge-blue', color: '#0EA5E9' }
  };

  const BATCH_STATUS_META = {
    Aktif: { cls: 'badge-blue', color: '#0EA5E9' },
    Selesai: { cls: 'badge-green', color: '#10B981' }
  };

  function simpleBadge(value, meta) {
    const info = meta[value];
    const cls = info ? info.cls : 'badge-slate';
    return `<span class="badge ${cls}"><span class="badge-dot"></span>${escapeHtml(value || '-')}</span>`;
  }

  function orderStatusBadge(status) {
    return simpleBadge(status, ORDER_STATUS_META);
  }

  function statusColor(status) {
    return (ORDER_STATUS_META[status] && ORDER_STATUS_META[status].color) || '#94A3B8';
  }

  function riskBadge(label) {
    const info = RISK_META[label];
    const cls = info ? info.cls : 'badge-slate';
    return `<span class="badge ${cls}">${escapeHtml(label || '-')}</span>`;
  }

  function courierStatusBadge(status) {
    return simpleBadge(status, COURIER_STATUS_META);
  }

  function batchStatusBadge(status) {
    return simpleBadge(status, BATCH_STATUS_META);
  }

  function zonaPill(zona) {
    return `<span class="badge badge-slate"><span class="badge-icon">${icon('mapPin', 'h-3 w-3')}</span>${escapeHtml(zona || '-')}</span>`;
  }

  const ROLE_LABELS = { admin: 'Admin', kurir: 'Kurir', pelanggan: 'Pelanggan' };
  const ROLE_BADGE_CLASSES = { admin: 'badge-red', kurir: 'badge-blue', pelanggan: 'badge-green' };

  function roleLabel(role) {
    return ROLE_LABELS[role] || String(role || '-');
  }

  function roleBadge(role) {
    return `<span class="badge ${ROLE_BADGE_CLASSES[role] || 'badge-slate'}"><span class="badge-dot"></span>${escapeHtml(roleLabel(role))}</span>`;
  }

  function equipmentLabel(cuaca, jamSibuk) {
    const parts = [];
    parts.push(cuaca === 1 ? 'Hujan' : 'Cerah');
    if (jamSibuk === 1) parts.push('Jam sibuk');
    return parts.join(' · ');
  }

  /* ------------------------------------------------------------------------
     API client
     ------------------------------------------------------------------------ */
  class ApiError extends Error {
    constructor(message, status, data) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.data = data || null;
    }
  }

  const FIELD_LABELS = {
    customer_name: 'Nama pelanggan',
    menu_summary: 'Ringkasan menu',
    zona: 'Zona',
    jarak_km: 'Jarak',
    cuaca: 'Cuaca',
    jam_sibuk: 'Jam sibuk',
    antrean_dapur: 'Antrean dapur',
    status: 'Status',
    batch_id: 'Batch',
    nama_kurir: 'Nama kurir',
    total_antaran: 'Total antaran',
    username: 'Username',
    password: 'Password'
  };

  function humanizeValidationMessage(msg) {
    let text = String(msg || 'Nilai tidak valid').replace(/^Value error,\s*/i, '');
    const rules = [
      [/^Field required$/i, 'wajib diisi'],
      [/^Input should be greater than 0$/i, 'harus lebih dari 0'],
      [/^Input should be greater than or equal to 0$/i, 'tidak boleh negatif'],
      [/^Input should be less than or equal to 500$/i, 'maksimal 500'],
      [/^Input should be less than or equal to 100$/i, 'maksimal 100'],
      [/^Input should be a valid integer/i, 'harus berupa bilangan bulat'],
      [/^Input should be a valid number/i, 'harus berupa angka'],
      [/^String should have at least (\d+) character/i, (m, n) => `minimal ${n} karakter`],
      [/^String should have at most (\d+) character/i, (m, n) => `maksimal ${n} karakter`],
      [/^String should match pattern/i, 'format tidak valid'],
      [/^Input should be '?.*$/i, 'nilai tidak valid']
    ];
    for (const [pattern, replacement] of rules) {
      if (pattern.test(text)) {
        return typeof replacement === 'function' ? text.replace(pattern, replacement) : replacement;
      }
    }
    return text;
  }

  function formatApiError(data, statusCode) {
    if (data && typeof data.detail === 'string') return data.detail;
    if (data && Array.isArray(data.detail)) {
      const messages = data.detail.map((item) => {
        const loc = Array.isArray(item.loc) ? item.loc : [];
        const last = loc.length ? loc[loc.length - 1] : '';
        const label = FIELD_LABELS[last];
        const msg = humanizeValidationMessage(item.msg);
        return label && last !== 'body' ? `${label}: ${msg}` : msg;
      });
      if (messages.length) return messages.join('; ');
    }
    if (data && typeof data.message === 'string') return data.message;
    if (statusCode === 401) return 'Sesi tidak valid. Silakan login kembali.';
    if (statusCode === 403) return 'Anda tidak memiliki izin untuk tindakan ini.';
    if (statusCode === 404) return 'Data tidak ditemukan.';
    if (statusCode >= 500) return 'Terjadi kesalahan pada server. Coba lagi beberapa saat.';
    return 'Terjadi kesalahan. Coba lagi.';
  }

  function normalizeNext(value) {
    if (!value) return null;
    try {
      const url = new URL(String(value), window.location.origin);
      if (url.origin !== window.location.origin) return null;
      if (!ALLOWED_PATHS.includes(url.pathname)) return null;
      return url.pathname + url.search;
    } catch (_) {
      return null;
    }
  }

  function nextForRole(value, role) {
    const next = normalizeNext(value);
    if (!next) return null;
    const pathname = next.split('?')[0];
    return (ROLE_PATHS[role] || []).includes(pathname) ? next : null;
  }

  function homeForRole(role) {
    return ROLE_HOME[role] || ROLE_HOME.admin;
  }

  function buildLoginUrl(reason, options) {
    const opts = options || {};
    const params = new URLSearchParams();
    if (reason) params.set(reason, '1');
    const next = normalizeNext(opts.next);
    if (next) params.set('next', next);
    const qs = params.toString();
    return `/login${qs ? `?${qs}` : ''}`;
  }

  async function api(path, options) {
    const opts = options || {};
    const method = opts.method || 'GET';
    const auth = opts.auth !== false;
    const redirectOn401 = opts.redirectOn401 !== false;
    const headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
    const token = getToken();
    if (auth && token) headers.Authorization = `Bearer ${token}`;
    let body;
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    let response;
    try {
      response = await fetch(path, { method, headers, body });
    } catch (_) {
      throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.', 0, null);
    }
    const raw = await response.text();
    let data = null;
    if (raw) {
      try { data = JSON.parse(raw); } catch (_) { data = null; }
    }
    if (!response.ok) {
      const message = formatApiError(data, response.status);
      if (response.status === 401 && auth && redirectOn401) {
        clearSession();
        const next = normalizeNext(window.location.pathname + window.location.search);
        window.location.replace(buildLoginUrl('expired', { next }));
        return new Promise(() => {});
      }
      throw new ApiError(message, response.status, data);
    }
    return data;
  }

  const apiGet = (path, options) => api(path, Object.assign({}, options, { method: 'GET' }));
  const apiPost = (path, body, options) => api(path, Object.assign({}, options, { method: 'POST', body }));
  const apiPatch = (path, body, options) => api(path, Object.assign({}, options, { method: 'PATCH', body }));
  const apiDelete = (path, options) => api(path, Object.assign({}, options, { method: 'DELETE' }));

  /* ------------------------------------------------------------------------
     Tombol busy, alert form, scroll lock
     ------------------------------------------------------------------------ */
  function setButtonBusy(button, busy, busyText) {
    if (!button) return;
    if (busy) {
      if (button.dataset.originalHtml === undefined) button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(busyText || 'Memproses...')}</span>`;
    } else {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      if (button.dataset.originalHtml !== undefined) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  }

  function showFormAlert(el, message, type) {
    if (!el) return;
    const kind = type || 'error';
    const iconName = kind === 'error' ? 'alertCircle' : kind === 'warning' ? 'alert' : kind === 'success' ? 'checkCircle' : 'info';
    el.className = `form-alert form-alert-${kind}`;
    el.innerHTML = `${icon(iconName, 'h-4 w-4 shrink-0 mt-0.5')}<span class="min-w-0 break-words">${escapeHtml(message)}</span>`;
    el.classList.remove('hidden');
  }

  function hideFormAlert(el) {
    if (!el) return;
    el.classList.add('hidden');
    el.innerHTML = '';
  }

  let scrollLockCount = 0;
  function lockScroll() {
    scrollLockCount += 1;
    document.documentElement.classList.add('no-scroll');
  }
  function unlockScroll() {
    scrollLockCount = Math.max(0, scrollLockCount - 1);
    if (scrollLockCount === 0) document.documentElement.classList.remove('no-scroll');
  }

  /* ------------------------------------------------------------------------
     Toast
     ------------------------------------------------------------------------ */
  const TOAST_META = {
    success: { iconName: 'checkCircle', title: 'Berhasil' },
    error: { iconName: 'alertCircle', title: 'Terjadi kesalahan' },
    info: { iconName: 'info', title: 'Informasi' },
    warning: { iconName: 'alert', title: 'Perhatian' }
  };

  function toast(message, type, options) {
    const kind = TOAST_META[type] ? type : 'info';
    const meta = TOAST_META[kind];
    const opts = options || {};
    const duration = opts.duration || (kind === 'error' ? 6500 : 4200);
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      container.setAttribute('aria-atomic', 'false');
      document.body.appendChild(container);
    }
    while (container.children.length >= 4) container.removeChild(container.firstElementChild);
    const el = document.createElement('div');
    el.className = `toast toast-${kind}`;
    el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    el.innerHTML = `
      <div class="toast-icon">${icon(meta.iconName, 'h-4 w-4')}</div>
      <div class="min-w-0 flex-1">
        <p class="text-[13px] font-extrabold leading-tight text-domino-navy">${escapeHtml(opts.title || meta.title)}</p>
        <p class="mt-1 break-words text-[13px] font-medium leading-snug text-slate-600">${escapeHtml(message)}</p>
      </div>
      <button type="button" class="toast-close" aria-label="Tutup notifikasi">${icon('x', 'h-4 w-4')}</button>`;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-visible'));
    let timer = null;
    let removed = false;
    const dismiss = () => {
      if (removed) return;
      removed = true;
      clearTimeout(timer);
      el.classList.remove('is-visible');
      el.classList.add('is-leaving');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 230);
    };
    el.querySelector('.toast-close').addEventListener('click', dismiss);
    timer = setTimeout(dismiss, duration);
    el.addEventListener('mouseenter', () => clearTimeout(timer));
    el.addEventListener('mouseleave', () => { if (!removed) timer = setTimeout(dismiss, 1800); });
  }

  /* ------------------------------------------------------------------------
     Dialog dasar (modal & konfirmasi)
     ------------------------------------------------------------------------ */
  const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function setupDialog(overlay, panel, options) {
    const opts = options || {};
    const returnFocus = opts.returnFocus instanceof HTMLElement ? opts.returnFocus : null;
    const isDismissible = opts.isDismissible || (() => true);
    lockScroll();
    let closed = false;

    function getFocusable() {
      return Array.from(panel.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => el.offsetParent !== null);
    }

    function onKeydown(event) {
      if (closed) return;
      if (event.key === 'Escape') {
        if (!isDismissible()) return;
        event.preventDefault();
        event.stopPropagation();
        requestClose('escape');
      } else if (event.key === 'Tab') {
        const items = getFocusable();
        if (!items.length) {
          event.preventDefault();
          panel.focus({ preventScroll: true });
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || !panel.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !panel.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    function close(reason) {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKeydown, true);
      overlay.classList.remove('is-open');
      unlockScroll();
      const remove = () => { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); };
      if (prefersReducedMotion()) remove();
      else setTimeout(remove, 200);
      if (returnFocus && document.contains(returnFocus)) {
        try { returnFocus.focus({ preventScroll: true }); } catch (_) { /* noop */ }
      }
      if (typeof opts.onClose === 'function') opts.onClose(reason || 'api');
    }

    function requestClose(reason) {
      if (closed || !isDismissible()) return false;
      close(reason);
      return true;
    }

    document.addEventListener('keydown', onKeydown, true);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (closed) return;
        overlay.classList.add('is-open');
        const target = opts.initialFocus || panel.querySelector('[data-autofocus]') || getFocusable()[0] || panel;
        if (target && typeof target.focus === 'function') {
          try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
        }
      });
    });

    return { close, requestClose, isClosed: () => closed };
  }

  function openModal(options) {
    const opts = options || {};
    const sizes = { sm: 'modal-panel-sm', md: 'modal-panel-md', lg: 'modal-panel-lg', xl: 'modal-panel-xl' };
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-panel ${sizes[opts.size] || sizes.md}" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1">
        <div class="modal-header">
          <div class="flex min-w-0 items-center gap-3">
            ${opts.iconName ? `<div class="modal-icon">${icon(opts.iconName, 'h-5 w-5')}</div>` : ''}
            <div class="min-w-0">
              <h2 id="modal-title" class="truncate text-base font-extrabold tracking-tight text-domino-navy sm:text-lg">${escapeHtml(opts.title || '')}</h2>
              ${opts.subtitle ? `<p class="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">${escapeHtml(opts.subtitle)}</p>` : ''}
            </div>
          </div>
          <button type="button" class="modal-close" data-modal-close aria-label="Tutup dialog">${icon('x', 'h-5 w-5')}</button>
        </div>
        <div class="modal-body">${opts.body || ''}</div>
        ${opts.footer ? `<div class="modal-footer">${opts.footer}</div>` : ''}
      </div>`;
    document.body.appendChild(overlay);
    const panel = overlay.querySelector('.modal-panel');
    let busy = false;
    let dismissible = opts.dismissible !== false;
    const dialog = setupDialog(overlay, panel, {
      isDismissible: () => dismissible && !busy,
      initialFocus: opts.initialFocus || null,
      returnFocus: document.activeElement,
      onClose: opts.onClose
    });
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) dialog.requestClose('backdrop');
    });
    overlay.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        dialog.requestClose('button');
      });
    });
    const controller = {
      overlay,
      panel,
      close: dialog.close,
      requestClose: dialog.requestClose,
      setBusy(value) { busy = Boolean(value); },
      setDismissible(value) { dismissible = Boolean(value); }
    };
    if (typeof opts.onMount === 'function') opts.onMount(controller);
    return controller;
  }

  function confirmDialog(options) {
    const opts = options || {};
    const tone = opts.tone === 'primary' ? 'primary' : 'danger';
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal-panel modal-panel-sm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc" tabindex="-1">
          <div class="p-5 sm:p-6">
            <div class="flex items-start gap-4">
              <div class="confirm-icon ${tone === 'danger' ? 'is-danger' : 'is-primary'}">${icon(opts.iconName || (tone === 'danger' ? 'alert' : 'info'), 'h-5 w-5')}</div>
              <div class="min-w-0 flex-1">
                <h2 id="confirm-title" class="text-base font-extrabold tracking-tight text-domino-navy sm:text-lg">${escapeHtml(opts.title || 'Konfirmasi')}</h2>
                <div id="confirm-desc" class="mt-1.5 text-sm leading-relaxed text-slate-600">${opts.message || ''}</div>
                ${opts.details ? `<div class="mt-3 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">${opts.details}</div>` : ''}
                <div class="form-alert form-alert-error mt-3 hidden" data-confirm-error role="alert"></div>
              </div>
            </div>
            <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" class="btn btn-secondary" data-confirm-cancel>${escapeHtml(opts.cancelText || 'Batal')}</button>
              <button type="button" class="btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}" data-confirm-ok>${escapeHtml(opts.confirmText || 'Ya, lanjutkan')}</button>
            </div>
          </div>
        </div>`;
      document.body.appendChild(overlay);
      const panel = overlay.querySelector('.modal-panel');
      const okBtn = overlay.querySelector('[data-confirm-ok]');
      const cancelBtn = overlay.querySelector('[data-confirm-cancel]');
      const errorBox = overlay.querySelector('[data-confirm-error]');
      let busy = false;
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const dialog = setupDialog(overlay, panel, {
        isDismissible: () => !busy,
        initialFocus: cancelBtn,
        returnFocus: document.activeElement,
        onClose: () => finish(false)
      });
      overlay.addEventListener('click', (event) => {
        if (event.target === overlay) dialog.requestClose('backdrop');
      });
      cancelBtn.addEventListener('click', () => {
        if (!busy) dialog.close('cancel');
      });
      okBtn.addEventListener('click', async () => {
        if (busy) return;
        if (typeof opts.onConfirm !== 'function') {
          finish(true);
          dialog.close('confirm');
          return;
        }
        busy = true;
        hideFormAlert(errorBox);
        cancelBtn.disabled = true;
        setButtonBusy(okBtn, true, opts.busyText || 'Memproses...');
        try {
          await opts.onConfirm();
          busy = false;
          finish(true);
          dialog.close('confirm');
        } catch (error) {
          busy = false;
          cancelBtn.disabled = false;
          setButtonBusy(okBtn, false);
          showFormAlert(errorBox, (error && error.message) || 'Terjadi kesalahan. Coba lagi.', 'error');
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     Loader global
     ------------------------------------------------------------------------ */
  function showGlobalLoader(text) {
    let loader = document.getElementById('global-loader');
    if (!loader) {
      loader = document.createElement('div');
      loader.id = 'global-loader';
      loader.className = 'global-loader';
      loader.setAttribute('role', 'status');
      loader.setAttribute('aria-live', 'polite');
      document.body.appendChild(loader);
    }
    loader.innerHTML = `
      <div class="global-loader-card">
        <div class="loader-mark">${brandMarkSvg('h-16 w-16')}</div>
        <div>
          <p class="text-sm font-extrabold tracking-tight text-domino-navy">Domino's Smart Delivery</p>
          <p class="mt-1.5 flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
            <span class="btn-spinner text-domino-red" aria-hidden="true"></span>
            <span>${escapeHtml(text || 'Memuat halaman...')}</span>
          </p>
        </div>
      </div>`;
  }

  function hideGlobalLoader() {
    const loader = document.getElementById('global-loader');
    if (!loader) return;
    loader.classList.add('is-hidden');
    setTimeout(() => { if (loader.parentNode) loader.parentNode.removeChild(loader); }, 280);
  }

  function showFatalError(message) {
    const loader = document.getElementById('global-loader');
    const html = `
      <div class="global-loader-card global-loader-error">
        <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">${icon('alert', 'h-6 w-6')}</div>
        <h2 class="mt-4 text-base font-extrabold text-domino-navy">Halaman gagal dimuat</h2>
        <p class="mt-1.5 text-sm leading-relaxed text-slate-600">${escapeHtml(message || 'Terjadi kesalahan yang tidak terduga.')}</p>
        <button type="button" class="btn btn-primary mt-5 w-full" onclick="window.location.reload()">${icon('refresh', 'h-4 w-4')} Muat Ulang Halaman</button>
      </div>`;
    if (loader) loader.innerHTML = html;
    else {
      const overlay = document.createElement('div');
      overlay.className = 'global-loader';
      overlay.innerHTML = html;
      document.body.appendChild(overlay);
    }
  }

  /* ------------------------------------------------------------------------
     Kerangka admin: sidebar + topbar
     ------------------------------------------------------------------------ */
  const shellState = { user: null, page: null, clockTimer: null, eventsBound: false };

  function shellConfigFor(user) {
    return ROLE_SHELL[(user && user.role) || 'admin'] || ROLE_SHELL.admin;
  }

  function renderSidebar(page, user) {
    const root = document.getElementById('sidebar-root');
    if (!root) return;
    const config = shellConfigFor(user);
    const name = (user && (user.nama_lengkap || user.username)) || 'Pengguna';
    const links = config.nav.map((item) => {
      const active = item.page === page;
      return `<a href="${item.href}" class="sidebar-link${active ? ' is-active' : ''}"${active ? ' aria-current="page"' : ''}>
        <span class="sidebar-icon">${icon(item.icon, 'h-[18px] w-[18px]')}</span>
        <span class="truncate">${escapeHtml(item.label)}</span>
        ${icon('chevronRight', 'sidebar-chevron h-4 w-4')}
      </a>`;
    }).join('');
    root.innerHTML = `
      <div id="sidebar-overlay" class="sidebar-overlay" data-action="close-sidebar" aria-hidden="true"></div>
      <aside id="app-sidebar" class="sidebar" aria-label="${escapeHtml(config.navAria)}">
        <div class="flex h-full flex-col">
          <div class="flex items-center justify-between px-6 pb-5 pt-6">
            <a href="${config.home}" class="flex items-center gap-3 rounded-xl" aria-label="Domino's Smart Delivery — ${escapeHtml(config.workspaceName)}">
              ${brandMarkSvg('h-10 w-10')}
              <span class="leading-tight">
                <span class="block text-[1.05rem] font-extrabold tracking-tight text-white">Domino's <span class="font-semibold text-white/55">Smart</span></span>
                <span class="block text-[9.5px] font-bold uppercase tracking-[0.19em] text-white/45">Delivery ETA &amp; Route</span>
              </span>
            </a>
            <button type="button" class="sidebar-close lg:hidden" data-action="close-sidebar" aria-label="Tutup menu">${icon('x', 'h-4 w-4')}</button>
          </div>
          <div class="px-5">
            <div class="rounded-2xl border border-white/10 bg-white/[0.045] p-3.5">
              <p class="text-[10px] font-bold uppercase tracking-[0.17em] text-white/40">${escapeHtml(config.workspaceTitle)}</p>
              <p class="mt-1 text-sm font-bold text-white">${escapeHtml(config.workspaceName)}</p>
              <p class="mt-0.5 text-xs leading-relaxed text-white/50">${escapeHtml(config.workspaceDesc)}</p>
            </div>
          </div>
          <nav class="mt-5 flex-1 space-y-1 overflow-y-auto px-5 pb-4" aria-label="${escapeHtml(config.navAria)}">
            <p class="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/35">${escapeHtml(config.navLabel)}</p>
            ${links}
          </nav>
          <div class="border-t border-white/10 p-4">
            <div class="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-3">
              <span class="relative inline-flex">
                ${avatarHTML(name, 'h-10 w-10 text-xs')}
                <span class="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-domino-navy bg-emerald-400"></span>
              </span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-bold text-white">${escapeHtml(name)}</p>
                <p class="truncate text-[10.5px] font-bold uppercase tracking-[0.12em] text-white/45">${escapeHtml(config.label)}</p>
              </div>
              <button type="button" class="sidebar-close" data-action="logout" title="Keluar dari akun" aria-label="Keluar dari akun">${icon('logout', 'h-4 w-4')}</button>
            </div>
            <p class="mt-3 px-1 text-[10.5px] font-medium text-white/35">Domino's Smart Delivery · ${APP_VERSION}</p>
          </div>
        </div>
      </aside>`;
  }

  function renderTopbar(title, subtitle, user) {
    const root = document.getElementById('topbar-root');
    if (!root) return;
    const config = shellConfigFor(user);
    const name = (user && (user.nama_lengkap || user.username)) || 'Pengguna';
    root.innerHTML = `
      <div class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
        <div class="mx-auto flex h-[72px] w-full max-w-[1400px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button type="button" class="topbar-icon-btn lg:hidden" data-action="open-sidebar" aria-label="Buka menu navigasi" aria-controls="app-sidebar" aria-expanded="false">${icon('menu', 'h-5 w-5')}</button>
          <div class="min-w-0 flex-1">
            <h1 class="truncate text-[1.05rem] font-extrabold tracking-tight text-domino-navy sm:text-xl">${escapeHtml(title)}</h1>
            <p class="hidden truncate text-xs font-medium text-slate-500 sm:block">${escapeHtml(subtitle)}</p>
          </div>
          <div class="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 2xl:flex">
            <span class="text-domino-blue">${icon('clock', 'h-3.5 w-3.5')}</span>
            <span id="topbar-clock">${escapeHtml(formatClock(new Date()))}</span>
          </div>
          <div class="flex items-center gap-2.5">
            <div class="hidden text-right md:block">
              <p class="max-w-[170px] truncate text-sm font-bold leading-tight text-domino-navy">${escapeHtml(name)}</p>
              <p class="mt-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-domino-red">${escapeHtml(config.topbarRole)}</p>
            </div>
            <span class="relative inline-flex">
              ${avatarHTML(name, 'h-10 w-10 text-xs')}
              <span class="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500"></span>
            </span>
          </div>
          <button type="button" class="topbar-logout" data-action="logout" title="Keluar dari akun" aria-label="Keluar dari akun">
            ${icon('logout', 'h-4 w-4')}
            <span class="hidden xl:inline">Keluar</span>
          </button>
        </div>
      </div>`;
  }

  function openSidebar() {
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (!sidebar) return;
    sidebar.classList.add('is-open');
    if (overlay) overlay.classList.add('is-visible');
    document.body.classList.add('no-scroll');
    document.querySelectorAll('[data-action="open-sidebar"]').forEach((btn) => btn.setAttribute('aria-expanded', 'true'));
  }

  function closeSidebar() {
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (!sidebar) return;
    sidebar.classList.remove('is-open');
    if (overlay) overlay.classList.remove('is-visible');
    document.body.classList.remove('no-scroll');
    document.querySelectorAll('[data-action="open-sidebar"]').forEach((btn) => btn.setAttribute('aria-expanded', 'false'));
  }

  async function handleLogout() {
    if (shellState.loggingOut) return;
    shellState.loggingOut = true;
    document.querySelectorAll('[data-action="logout"]').forEach((btn) => { btn.disabled = true; });
    try {
      await api('/api/auth/logout', { method: 'POST', redirectOn401: false });
    } catch (_) { /* tetap keluar di sisi klien */ }
    clearSession();
    shellState.loggingOut = false;
    window.location.replace('/login?logout=1');
  }

  function bindShellEvents() {
    if (shellState.eventsBound) return;
    shellState.eventsBound = true;
    document.addEventListener('click', (event) => {
      const openBtn = event.target.closest('[data-action="open-sidebar"]');
      if (openBtn) { openSidebar(); return; }
      const closeBtn = event.target.closest('[data-action="close-sidebar"]');
      if (closeBtn) { closeSidebar(); return; }
      const logoutBtn = event.target.closest('[data-action="logout"]');
      if (logoutBtn) { event.preventDefault(); handleLogout(); }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const sidebar = document.getElementById('app-sidebar');
      if (!sidebar || !sidebar.classList.contains('is-open')) return;
      if (document.querySelector('.modal-overlay')) return;
      closeSidebar();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth >= 1024) closeSidebar();
    });
    const tick = () => {
      const clock = document.getElementById('topbar-clock');
      if (clock) clock.textContent = formatClock(new Date());
    };
    if (shellState.clockTimer) clearInterval(shellState.clockTimer);
    shellState.clockTimer = setInterval(tick, 15000);
  }

  function setupCharts() {
    if (!window.Chart || window.Chart.__dominoConfigured) return;
    window.Chart.defaults.font.family = '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';
    window.Chart.defaults.font.size = 12;
    window.Chart.defaults.color = '#64748B';
    window.Chart.defaults.borderColor = 'rgba(226, 232, 240, 0.8)';
    window.Chart.__dominoConfigured = true;
  }

  async function initAdminPage(options) {
    const opts = options || {};
    const page = opts.page || document.body.dataset.page || '';
    const title = opts.title || document.body.dataset.title || 'Panel Admin';
    const subtitle = opts.subtitle || document.body.dataset.subtitle || '';
    shellState.page = page;
    showGlobalLoader('Memeriksa sesi admin...');
    if (!getToken()) {
      const next = ALLOWED_ADMIN_PATHS.includes(window.location.pathname) ? window.location.pathname : null;
      window.location.replace(buildLoginUrl('expired', { next }));
      return;
    }
    let user;
    try {
      user = await api('/api/auth/me', { redirectOn401: false });
    } catch (error) {
      if (error && error.status === 401) {
        clearSession();
        const next = ALLOWED_ADMIN_PATHS.includes(window.location.pathname) ? window.location.pathname : null;
        window.location.replace(buildLoginUrl('expired', { next }));
        return;
      }
      showFatalError((error && error.message) || 'Gagal memverifikasi sesi.');
      return;
    }
    if (!user || user.role !== 'admin') {
      clearSession();
      window.location.replace('/login?forbidden=1');
      return;
    }
    shellState.user = user;
    setSession(null, user);
    renderSidebar(page, user);
    renderTopbar(title, subtitle, user);
    bindShellEvents();
    setupCharts();
    document.body.classList.remove('auth-pending');
    hideGlobalLoader();
    if (typeof opts.onReady === 'function') {
      try {
        await opts.onReady({ user });
      } catch (error) {
        if (error && error.status === 401) return;
        console.error(error);
        toast((error && error.message) || 'Terjadi kesalahan saat memuat halaman.', 'error');
      }
    }
  }

  async function initRolePage(options) {
    const opts = options || {};
    const role = opts.role;
    if (!ROLE_PATHS[role]) throw new Error(`Role halaman tidak dikenal: ${role}`);
    const page = opts.page || document.body.dataset.page || '';
    const title = opts.title || document.body.dataset.title || 'Portal';
    const subtitle = opts.subtitle || document.body.dataset.subtitle || '';
    shellState.page = page;
    showGlobalLoader(opts.loaderText || `Memeriksa sesi ${roleLabel(role).toLowerCase()}...`);
    const next = normalizeNext(window.location.pathname + window.location.search);

    if (!getToken()) {
      window.location.replace(buildLoginUrl('expired', { next }));
      return;
    }

    let user;
    try {
      user = await api('/api/auth/me', { redirectOn401: false });
    } catch (error) {
      if (error && error.status === 401) {
        clearSession();
        window.location.replace(buildLoginUrl('expired', { next }));
        return;
      }
      showFatalError((error && error.message) || 'Gagal memverifikasi sesi.');
      return;
    }

    if (!user || user.role !== role) {
      clearSession();
      window.location.replace('/login?forbidden=1');
      return;
    }

    shellState.user = user;
    setSession(null, user);
    renderSidebar(opts.activeNav || page, user);
    renderTopbar(title, subtitle, user);
    bindShellEvents();
    setupCharts();
    document.body.classList.remove('auth-pending');
    hideGlobalLoader();
    if (typeof opts.onReady === 'function') {
      try {
        await opts.onReady({ user });
      } catch (error) {
        if (error && error.status === 401) return;
        console.error(error);
        toast((error && error.message) || 'Terjadi kesalahan saat memuat halaman.', 'error');
      }
    }
  }

  window.Domino = {
    TOKEN_KEY,
    USER_KEY,
    NAV_ITEMS,
    NAV_ITEMS_KURIR,
    NAV_ITEMS_PELANGGAN,
    ALLOWED_ADMIN_PATHS,
    ALLOWED_KURIR_PATHS,
    ALLOWED_PELANGGAN_PATHS,
    ALLOWED_PATHS,
    ROLE_PATHS,
    ROLE_HOME,
    APP_VERSION,
    ApiError,
    api, apiGet, apiPost, apiPatch, apiDelete,
    escapeHtml, debounce, icon, brandMarkSvg,
    getToken, getStoredUser, setSession, clearSession,
    toast, openModal, confirmDialog, setupCharts, prefersReducedMotion,
    initAdminPage, initRolePage, setButtonBusy, showFormAlert, hideFormAlert,
    buildLoginUrl, normalizeNext, nextForRole, homeForRole,
    avatarHTML, avatarTone, initials, roleLabel, roleBadge,
    orderStatusBadge, riskBadge, courierStatusBadge, batchStatusBadge, zonaPill, statusColor,
    equipmentLabel,
    fmt: {
      int: formatInt,
      decimal: formatDecimal,
      dateLong: formatDateLong,
      dateMedium: formatDateMedium,
      dateDayMonth: formatDateDayMonth,
      time: formatTime,
      dateTime: formatDateTime,
      clock: formatClock,
      timeAgo: formatTimeAgo
    },
    wib: {
      dateKey: wibDateKey,
      hour: wibHour,
      greeting
    }
  };
})();
