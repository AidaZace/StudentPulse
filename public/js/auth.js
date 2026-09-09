document.addEventListener('DOMContentLoaded', () => {

  const aw = document.getElementById('aw');

  // ── PANEL SWITCHING ──
  function clearMsgs() {
    ['loginMsg', 'registerMsg'].forEach(id => {
      const el = document.getElementById(id);
      el.textContent = '';
      el.className = 'msg';
    });
  }

  document.getElementById('toRegister').addEventListener('click', e => {
    e.preventDefault();
    clearMsgs();
    aw.classList.add('toggled');
  });

  document.getElementById('toLogin').addEventListener('click', e => {
    e.preventDefault();
    clearMsgs();
    aw.classList.remove('toggled');
  });

  // ── SUPABASE SETUP ──
  const SUPABASE_URL = 'https://qxjvvpcnufkdzfruvvyh.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_olFMO0QTLE429AHrgTM9EQ_BeXdrhvy';
  const hasSupabaseConfig =
    SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
    SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

  const sb = hasSupabaseConfig
    ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

  // ── HELPERS ──
  function showMsg(id, text, type) {
    const el = document.getElementById(id);
    el.textContent = text;
    el.className = `msg ${type}`;
  }

  function setLoading(id, loading, label) {
    const btn = document.getElementById(id);
    btn.disabled = loading;
    btn.textContent = loading ? 'Please wait...' : label;
  }

  // ── GENDER SELECT FILLED CLASS ──
  document.getElementById('regGender').addEventListener('change', function() {
    this.classList.toggle('filled', this.value !== '');
  });

  // ── PASSWORD VISIBILITY TOGGLE ──
  document.querySelectorAll('.toggle-pw').forEach(icon => {
    icon.addEventListener('click', () => {
      const input = document.getElementById(icon.dataset.target);
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      icon.classList.toggle('fa-eye', !isHidden);
      icon.classList.toggle('fa-eye-slash', isHidden);
    });
  });

  // ── LOGIN ──
  document.getElementById('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    if (!sb) {
      showMsg('loginMsg', 'Supabase is not configured yet.', 'error');
      return;
    }

    setLoading('loginBtn', true, 'Log in');

    const { data, error } = await sb.auth.signInWithPassword({ email, password });

    if (error) {
      showMsg('loginMsg', 'Invalid email or password.', 'error');
      setLoading('loginBtn', false, 'Log in');
      return;
    }

    showMsg('loginMsg', 'Login successful! Redirecting...', 'success');
    localStorage.setItem('sp_user', JSON.stringify(data.user));
    localStorage.setItem('sp_session', JSON.stringify(data.session));
    setTimeout(() => { window.location.href = '/public/pages/dashboard.html'; }, 1000);
  });

  // ── REGISTER ──
  document.getElementById('registerForm').addEventListener('submit', async e => {
    e.preventDefault();
    const name     = document.getElementById('regName').value.trim();
    const surname  = document.getElementById('regSurname').value.trim();
    const age      = parseInt(document.getElementById('regAge').value);
    const gender   = document.getElementById('regGender').value;
    const email    = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;
    const confirm  = document.getElementById('regConfirm').value;

    if (!name || !surname || !age || !gender) {
      showMsg('registerMsg', 'Please fill in all fields.', 'error'); return;
    }
    if (password !== confirm) {
      showMsg('registerMsg', 'Passwords do not match.', 'error'); return;
    }
    if (password.length < 6) {
      showMsg('registerMsg', 'Password must be at least 6 characters.', 'error'); return;
    }

    if (!sb) {
      showMsg('registerMsg', 'Supabase is not configured yet.', 'error');
      return;
    }

    setLoading('registerBtn', true, 'Create account');

    const { data: authData, error: authError } = await sb.auth.signUp({
      email, password,
      options: { data: { name, surname } }
    });

    if (authError) {
      showMsg('registerMsg', authError.message, 'error');
      setLoading('registerBtn', false, 'Create account');
      return;
    }

    const { error: profileError } = await sb.from('profiles').insert([{
      id: authData.user.id,
      name, surname, age, gender, email
    }]);

    if (profileError) {
      showMsg('registerMsg', 'Profile setup failed: ' + profileError.message, 'error');
      setLoading('registerBtn', false, 'Create account');
      return;
    }

    showMsg('registerMsg', 'Account created! Check your email to confirm, then log in.', 'success');
    setLoading('registerBtn', false, 'Create account');
    setTimeout(() => { aw.classList.remove('toggled'); }, 2500);
  });

  // ── PREFILL EMAIL (e.g. from landing page) ──
  const prefill = localStorage.getItem('sp_prefill_email');
  if (prefill) {
    document.getElementById('regEmail').value = prefill;
    localStorage.removeItem('sp_prefill_email');
    aw.classList.add('toggled');
  }

});