/* Halaman login: pemilihan role, kredensial demo, validasi role, dan portal notice. */
(function () {
  'use strict';

  const D = window.Domino;

  const DEMO = {
    admin: { username: 'admin', password: 'admin123', label: 'Admin' },
    kurir: { username: 'kurir', password: 'kurir123', label: 'Kurir' },
    pelanggan: { username: 'pelanggan', password: 'pelanggan123', label: 'Pelanggan' }
  };

  const PORTAL_COPY = {
    kurir: {
      title: 'Portal Kurir segera hadir',
      body: 'Sesi Anda aktif dan login berhasil. Halaman operasional untuk role <strong>Kurir</strong> belum termasuk dalam rilis antarmuka Fase 4 — saat ini web berfokus pada 6 halaman panel Admin.',
      api: 'Endpoint tugas aktif dan pembaruan status pengantaran sudah tersedia di REST API.'
    },
    pelanggan: {
      title: 'Portal Pelanggan segera hadir',
      body: 'Sesi Anda aktif dan login berhasil. Halaman operasional untuk role <strong>Pelanggan</strong> belum termasuk dalam rilis antarmuka Fase 4 — saat ini web berfokus pada 6 halaman panel Admin.',
      api: 'Endpoint pemesanan simulasi dan tracking ETA sudah tersedia di REST API.'
    }
  };

  const el = {
    alert: document.getElementById('auth-alert'),
    loginPanel: document.getElementById('login-panel'),
    portalPanel: document.getElementById('portal-panel'),
    form: document.getElementById('login-form'),
    username: document.getElementById('username'),
    password: document.getElementById('password'),
    togglePassword: document.getElementById('toggle-password'),
    togglePasswordIcon: document.getElementById('toggle-password-icon'),
    submit: document.getElementById('login-submit'),
    fillDemo: document.getElementById('fill-demo'),
    demoRoleLabel: document.getElementById('demo-role-label'),
    demoUsername: document.getElementById('demo-username'),
    demoPassword: document.getElementById('demo-password'),
    roleButtons: Array.from(document.querySelectorAll('.role-card[data-role]'))
  };

  const state = { role: 'admin', busy: false, portalBusy: false, portalUser: null };

  function showAlert(message, type) {
    D.showFormAlert(el.alert, message, type || 'error');
  }

  function hideAlert() {
    D.hideFormAlert(el.alert);
  }

  function readNext() {
    const value = new URLSearchParams(window.location.search).get('next');
    return value && D.ALLOWED_ADMIN_PATHS.includes(value) ? value : null;
  }

  function setPasswordVisibility(visible) {
    el.password.type = visible ? 'text' : 'password';
    el.togglePassword.setAttribute('aria-pressed', visible ? 'true' : 'false');
    el.togglePassword.setAttribute('aria-label', visible ? 'Sembunyikan password' : 'Tampilkan password');
    el.togglePasswordIcon.innerHTML = visible
      ? '<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.5 8 10 8a9.74 9.74 0 0 0 5.39-1.61"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M2 2l20 20"/>'
      : '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>';
  }

  function setRole(role, options) {
    if (!DEMO[role]) role = 'admin';
    const opts = options || {};
    state.role = role;
    el.roleButtons.forEach((btn) => {
      const active = btn.dataset.role === role;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const demo = DEMO[role];
    if (el.demoRoleLabel) el.demoRoleLabel.textContent = demo.label;
    if (el.demoUsername) el.demoUsername.textContent = demo.username;
    if (el.demoPassword) el.demoPassword.textContent = demo.password;
    if (el.submit && !state.busy) {
      el.submit.innerHTML = `<span>Masuk sebagai ${D.escapeHtml(demo.label)}</span>${D.icon('arrowRight', 'h-4 w-4')}`;
    }
    if (opts.fill !== false) {
      el.username.value = demo.username;
      el.password.value = demo.password;
      setPasswordVisibility(false);
    }
    if (!opts.keepAlert) hideAlert();
  }

  function showPortal(user) {
    const role = user.role === 'kurir' ? 'kurir' : 'pelanggan';
    const copy = PORTAL_COPY[role];
    state.portalUser = user;
    hideAlert();
    el.loginPanel.classList.add('hidden');
    el.portalPanel.classList.remove('hidden');
    el.portalPanel.innerHTML = `
      <div class="text-center">
        ${D.avatarHTML(user.nama_lengkap || user.username, 'h-16 w-16 text-lg')}
        <p class="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-domino-blue">Login berhasil</p>
        <h2 class="mt-2 text-[1.6rem] font-extrabold leading-tight tracking-tight text-domino-navy">Halo, ${D.escapeHtml(user.nama_lengkap || user.username)}</h2>
        <div class="mt-3 flex flex-wrap items-center justify-center gap-2">
          ${D.roleBadge(user.role)}
          <span class="badge badge-slate">@${D.escapeHtml(user.username)}</span>
        </div>
      </div>

      <div class="mt-6 rounded-2xl border border-sky-200/70 bg-sky-50/70 p-4 sm:p-5">
        <div class="flex items-start gap-3">
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-domino-blue shadow-sm">${D.icon('clock', 'h-5 w-5')}</span>
          <div class="min-w-0">
            <h3 class="text-sm font-extrabold text-domino-navy">${copy.title}</h3>
            <p class="mt-1.5 text-[13px] leading-relaxed text-slate-600">${copy.body}</p>
          </div>
        </div>
        <ul class="mt-4 space-y-2.5 text-[13px] leading-relaxed text-slate-600">
          <li class="flex items-start gap-2">${D.icon('checkCircle', 'mt-0.5 h-4 w-4 shrink-0 text-domino-blue')}<span>${copy.api}</span></li>
          <li class="flex items-start gap-2">${D.icon('checkCircle', 'mt-0.5 h-4 w-4 shrink-0 text-domino-blue')}<span>Gunakan tombol di bawah untuk keluar, atau beralih masuk sebagai Admin guna membuka panel manajemen.</span></li>
        </ul>
        <a href="/docs" target="_blank" rel="noopener" class="mt-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-domino-blue transition-colors hover:text-domino-blueDark">
          ${D.icon('externalLink', 'h-4 w-4')} Lihat dokumentasi API (Swagger)
        </a>
      </div>

      <div class="mt-6 space-y-2.5">
        <button type="button" class="btn btn-primary btn-lg w-full" data-portal-action="switch-admin">
          ${D.icon('refresh', 'h-4 w-4')} Keluar &amp; masuk sebagai Admin
        </button>
        <button type="button" class="btn btn-secondary w-full" data-portal-action="logout">
          ${D.icon('logout', 'h-4 w-4')} Keluar dari akun
        </button>
      </div>
      <p class="mt-4 text-center text-[11.5px] text-slate-400">Sesi berlaku 12 jam sejak login · ${D.escapeHtml(D.fmt.dateTime(new Date()))}</p>`;
  }

  function hidePortal() {
    state.portalUser = null;
    el.portalPanel.classList.add('hidden');
    el.portalPanel.innerHTML = '';
    el.loginPanel.classList.remove('hidden');
  }

  async function revokeSession() {
    try {
      await D.api('/api/auth/logout', { method: 'POST', redirectOn401: false });
    } catch (_) { /* sesi lokal tetap dibersihkan */ }
    D.clearSession();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (state.busy) return;
    hideAlert();
    const username = el.username.value.trim();
    const password = el.password.value;
    if (!username) {
      showAlert('Username wajib diisi.', 'error');
      el.username.focus();
      return;
    }
    if (!password) {
      showAlert('Password wajib diisi.', 'error');
      el.password.focus();
      return;
    }
    state.busy = true;
    el.roleButtons.forEach((btn) => { btn.disabled = true; });
    D.setButtonBusy(el.submit, true, 'Memeriksa akun...');
    try {
      const result = await D.api('/api/auth/login', {
        method: 'POST',
        body: { username, password },
        auth: false,
        redirectOn401: false
      });
      const user = result.user;
      if (user.role !== state.role) {
        // Akun valid tetapi bukan role yang dipilih: cabut sesi agar tidak menggantung.
        try {
          await D.api('/api/auth/logout', {
            method: 'POST',
            auth: false,
            redirectOn401: false,
            headers: { Authorization: `Bearer ${result.access_token}` }
          });
        } catch (_) { /* noop */ }
        state.busy = false;
        el.roleButtons.forEach((btn) => { btn.disabled = false; });
        D.setButtonBusy(el.submit, false);
        showAlert(
          `Akun "${username}" terdaftar sebagai ${D.roleLabel(user.role)}, bukan ${DEMO[state.role].label}. ` +
          `Pilih role ${D.roleLabel(user.role)} pada kartu di atas, lalu masuk kembali.`,
          'warning'
        );
        const targetBtn = el.roleButtons.find((btn) => btn.dataset.role === user.role);
        if (targetBtn) targetBtn.focus();
        return;
      }
      D.setSession(result.access_token, user);
      if (user.role === 'admin') {
        const next = readNext();
        window.location.replace(next || '/admin/dashboard');
        return; // tetap dalam keadaan sibuk selama redirect
      }
      state.busy = false;
      el.roleButtons.forEach((btn) => { btn.disabled = false; });
      D.setButtonBusy(el.submit, false);
      showPortal(user);
    } catch (error) {
      state.busy = false;
      el.roleButtons.forEach((btn) => { btn.disabled = false; });
      D.setButtonBusy(el.submit, false);
      showAlert((error && error.message) || 'Login gagal. Silakan coba lagi.', 'error');
      el.password.focus();
      el.password.select();
    }
  }

  function bindEvents() {
    el.roleButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.busy) return;
        setRole(btn.dataset.role, { fill: true });
      });
    });

    el.fillDemo.addEventListener('click', () => {
      if (state.busy) return;
      setRole(state.role, { fill: true });
      hideAlert();
    });

    el.togglePassword.addEventListener('click', () => {
      setPasswordVisibility(el.password.type === 'password');
    });

    el.form.addEventListener('submit', handleSubmit);

    el.portalPanel.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-portal-action]');
      if (!btn || state.portalBusy) return;
      const action = btn.dataset.portalAction;
      const username = state.portalUser ? state.portalUser.username : 'Anda';
      state.portalBusy = true;
      el.portalPanel.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      await revokeSession();
      state.portalBusy = false;
      hidePortal();
      if (action === 'switch-admin') {
        setRole('admin', { fill: true, keepAlert: true });
        showAlert(`Sesi @${username} telah dicabut. Silakan masuk menggunakan akun Admin.`, 'info');
      } else {
        setRole(state.role || 'admin', { fill: true, keepAlert: true });
        showAlert(`Anda telah keluar dari akun @${username}.`, 'success');
      }
      el.username.focus();
    });
  }

  async function init() {
    el.demoUsername.textContent = DEMO.admin.username;
    el.demoPassword.textContent = DEMO.admin.password;
    bindEvents();
    const params = new URLSearchParams(window.location.search);
    const expired = params.has('expired');
    const forbidden = params.has('forbidden');
    const logout = params.has('logout');
    setRole('admin', { fill: true, keepAlert: true });

    if (expired || forbidden || logout) {
      D.clearSession();
      const next = readNext();
      window.history.replaceState(null, '', next ? `/login?next=${encodeURIComponent(next)}` : '/login');
      if (logout) showAlert('Anda telah berhasil keluar. Sampai jumpa kembali!', 'success');
      else if (forbidden) showAlert('Halaman tersebut hanya dapat diakses oleh Admin. Silakan masuk menggunakan akun Admin.', 'warning');
      else showAlert('Sesi Anda telah berakhir atau belum login. Silakan masuk kembali untuk melanjutkan.', 'warning');
      return;
    }

    // Pulihkan sesi tersimpan bila token masih valid.
    if (!D.getToken()) return;
    try {
      const user = await D.api('/api/auth/me', { redirectOn401: false });
      D.setSession(null, user);
      if (user.role === 'admin') {
        window.location.replace(readNext() || '/admin/dashboard');
      } else {
        showPortal(user);
      }
    } catch (error) {
      if (error && error.status === 401) D.clearSession();
    }
  }

  init();
})();
