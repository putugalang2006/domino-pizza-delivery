/* Halaman login: pemilihan role, kredensial demo, validasi role, dan redirect dashboard per role. */
(function () {
  'use strict';

  const D = window.Domino;

  const DEMO = {
    admin: { username: 'admin', password: 'admin123', label: 'Admin' },
    kurir: { username: 'kurir', password: 'kurir123', label: 'Kurir' },
    pelanggan: { username: 'pelanggan', password: 'pelanggan123', label: 'Pelanggan' }
  };

  const el = {
    alert: document.getElementById('auth-alert'),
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

  const state = { role: 'admin', busy: false };

  const SLIDE_INTERVAL = 4500;
  const reducedMotionQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  const slideshow = {
    slides: Array.from(document.querySelectorAll('[data-login-slide]')),
    dots: Array.from(document.querySelectorAll('[data-slide-to]')),
    index: 0,
    timer: null
  };

  function showSlide(index) {
    if (!slideshow.slides.length) return;
    const total = slideshow.slides.length;
    slideshow.index = ((Number(index) || 0) % total + total) % total;
    slideshow.slides.forEach((slide, i) => {
      const active = i === slideshow.index;
      slide.classList.toggle('is-active', active);
      slide.classList.toggle('opacity-100', active);
      slide.classList.toggle('opacity-0', !active);
    });
    slideshow.dots.forEach((dot, i) => {
      const active = i === slideshow.index;
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function stopSlideshow() {
    if (slideshow.timer) {
      clearInterval(slideshow.timer);
      slideshow.timer = null;
    }
  }

  function startSlideshow() {
    stopSlideshow();
    if (slideshow.slides.length < 2) return;
    if (reducedMotionQuery && reducedMotionQuery.matches) return;
    if (document.hidden) return;
    slideshow.timer = setInterval(() => showSlide(slideshow.index + 1), SLIDE_INTERVAL);
  }

  function initSlideshow() {
    if (!slideshow.slides.length) return;
    showSlide(0);
    slideshow.dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        showSlide(Number(dot.dataset.slideTo));
        startSlideshow();
      });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopSlideshow();
      else startSlideshow();
    });
    if (reducedMotionQuery && typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', () => {
        if (reducedMotionQuery.matches) stopSlideshow();
        else startSlideshow();
      });
    }
    startSlideshow();
  }

  function showAlert(message, type) {
    D.showFormAlert(el.alert, message, type || 'error');
  }

  function hideAlert() {
    D.hideFormAlert(el.alert);
  }

  function readNext() {
    return D.normalizeNext(new URLSearchParams(window.location.search).get('next'));
  }

  function destinationFor(user) {
    return D.nextForRole(readNext(), user.role) || D.homeForRole(user.role);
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
      window.location.replace(destinationFor(user));
      // Tetap dalam keadaan sibuk selama redirect.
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
  }

  async function init() {
    el.demoUsername.textContent = DEMO.admin.username;
    el.demoPassword.textContent = DEMO.admin.password;
    bindEvents();
    initSlideshow();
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
      else if (forbidden) showAlert('Halaman tersebut tidak dapat diakses oleh role akun Anda. Silakan masuk menggunakan akun yang sesuai.', 'warning');
      else showAlert('Sesi Anda telah berakhir atau belum login. Silakan masuk kembali untuk melanjutkan.', 'warning');
      return;
    }

    // Pulihkan sesi tersimpan bila token masih valid, lalu arahkan ke dashboard role.
    if (!D.getToken()) return;
    try {
      const user = await D.api('/api/auth/me', { redirectOn401: false });
      D.setSession(null, user);
      window.location.replace(destinationFor(user));
    } catch (error) {
      if (error && error.status === 401) D.clearSession();
    }
  }

  init();
})();
