// ── settings.js ──
// Profile editing, weekly study goal, password change, account deletion

const SUPABASE_URL = 'https://qxjvvpcnufkdzfruvvyh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_olFMO0QTLE429AHrgTM9EQ_BeXdrhvy';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let currentProfile = null;

async function init() {
  const { data: { session } } = await sb.auth.getSession();

  if (!session) {
    window.location.href = 'auth.html';
    return;
  }

  currentUser = session.user;

  const { data: profile, error } = await sb
    .from('profiles')
    .select('*')
    .eq('id', currentUser.id)
    .single();

  if (error) {
    console.error(error);
    return;
  }

  currentProfile = profile;
  populateUI();
  setupEventListeners();
}

function initials(profile) {
  return (profile?.name?.[0] || '') + (profile?.surname?.[0] || '');
}

function populateUI() {
  // Sidebar
  document.getElementById('userName').textContent = currentProfile.name;
  document.getElementById('avatarInitials').textContent = initials(currentProfile);

  // Profile card
  document.getElementById('bigAvatar').textContent = initials(currentProfile);
  document.getElementById('profileFullName').textContent = `${currentProfile.name} ${currentProfile.surname}`;
  document.getElementById('profileEmail').textContent = currentProfile.email;

  document.getElementById('settingsName').value = currentProfile.name || '';
  document.getElementById('settingsSurname').value = currentProfile.surname || '';
  document.getElementById('settingsAge').value = currentProfile.age || '';
  document.getElementById('settingsGender').value = currentProfile.gender || 'prefer_not';
  document.getElementById('settingsEmail').value = currentProfile.email || '';

  // Weekly goal (defaults to 20 if column doesn't exist yet / is null)
  const goal = currentProfile.weekly_study_goal ?? 20;
  document.getElementById('goalSlider').value = goal;
  document.getElementById('goalValue').textContent = goal;
}

// ── Profile form ──
async function handleProfileSave(e) {
  e.preventDefault();
  const btn = document.getElementById('saveProfileBtn');
  const msgEl = document.getElementById('profileMsg');

  const name = document.getElementById('settingsName').value.trim();
  const surname = document.getElementById('settingsSurname').value.trim();
  const age = parseInt(document.getElementById('settingsAge').value);
  const gender = document.getElementById('settingsGender').value;

  if (!name || !surname || !age) {
    showMsg(msgEl, 'Please fill in all fields.', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Saving...';

  const { error } = await sb
    .from('profiles')
    .update({ name, surname, age, gender })
    .eq('id', currentUser.id);

  btn.disabled = false;
  btn.textContent = 'Save Changes';

  if (error) {
    showMsg(msgEl, error.message, 'error');
    return;
  }

  currentProfile = { ...currentProfile, name, surname, age, gender };
  populateUI();
  showMsg(msgEl, '✓ Profile updated successfully.', 'success');
  setTimeout(() => { msgEl.style.display = 'none'; }, 3000);
}

// ── Weekly goal form ──
async function handleGoalSave(e) {
  e.preventDefault();
  const btn = document.getElementById('saveGoalBtn');
  const msgEl = document.getElementById('goalMsg');
  const goal = parseFloat(document.getElementById('goalSlider').value);

  btn.disabled = true;
  btn.textContent = 'Saving...';

  const { error } = await sb
    .from('profiles')
    .update({ weekly_study_goal: goal })
    .eq('id', currentUser.id);

  btn.disabled = false;
  btn.textContent = 'Save Goal';

  if (error) {
    // Most likely cause: the weekly_study_goal column doesn't exist yet in Supabase.
    showMsg(msgEl, 'Could not save. Make sure the weekly_study_goal column exists on the profiles table.', 'error');
    return;
  }

  currentProfile.weekly_study_goal = goal;
  showMsg(msgEl, `✓ Weekly goal set to ${goal}h.`, 'success');
  setTimeout(() => { msgEl.style.display = 'none'; }, 3000);
}

// ── Password form ──
async function handlePasswordSave(e) {
  e.preventDefault();
  const btn = document.getElementById('savePasswordBtn');
  const msgEl = document.getElementById('passwordMsg');

  const newPassword = document.getElementById('newPassword').value;
  const confirmPassword = document.getElementById('confirmPassword').value;

  if (newPassword.length < 6) {
    showMsg(msgEl, 'Password must be at least 6 characters.', 'error');
    return;
  }
  if (newPassword !== confirmPassword) {
    showMsg(msgEl, 'Passwords do not match.', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Updating...';

  const { error } = await sb.auth.updateUser({ password: newPassword });

  btn.disabled = false;
  btn.textContent = 'Update Password';

  if (error) {
    showMsg(msgEl, error.message, 'error');
    return;
  }

  document.getElementById('passwordForm').reset();
  showMsg(msgEl, '✓ Password updated successfully.', 'success');
  setTimeout(() => { msgEl.style.display = 'none'; }, 3000);
}

// ── Delete account ──
function setupDeleteModal() {
  const modal = document.getElementById('deleteModal');
  const input = document.getElementById('deleteConfirmInput');
  const confirmBtn = document.getElementById('confirmDeleteAccount');

  document.getElementById('openDeleteModal').addEventListener('click', () => {
    modal.classList.add('open');
  });

  document.getElementById('cancelDeleteAccount').addEventListener('click', () => {
    modal.classList.remove('open');
    input.value = '';
    confirmBtn.disabled = true;
  });

  modal.addEventListener('click', (e) => {
    if (e.target.id === 'deleteModal') {
      modal.classList.remove('open');
      input.value = '';
      confirmBtn.disabled = true;
    }
  });

  input.addEventListener('input', () => {
    confirmBtn.disabled = input.value !== 'DELETE';
  });

  confirmBtn.addEventListener('click', async () => {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Deleting...';

    try {
      // Delete dependent rows first (in case cascading deletes aren't configured)
      await sb.from('daily_logs').delete().eq('user_id', currentUser.id);
      await sb.from('tasks').delete().eq('user_id', currentUser.id);
      await sb.from('weekly_scores').delete().eq('user_id', currentUser.id);
      await sb.from('profiles').delete().eq('id', currentUser.id);

      // Note: deleting the underlying auth.users record requires admin/service-role
      // privileges and cannot be done securely from the browser. The user's data
      // is fully removed; their login will simply have no profile on next visit.
      await sb.auth.signOut();
      localStorage.clear();
      alert('Your data has been deleted. You will now be logged out.');
      window.location.href = 'auth.html';
    } catch (err) {
      confirmBtn.textContent = 'Delete Account';
      alert('Something went wrong while deleting your account. Please try again.');
    }
  });
}

function showMsg(el, text, type) {
  el.textContent = text;
  el.className = `msg ${type}`;
}

// ── Password visibility toggle ──
function setupPasswordToggles() {
  document.querySelectorAll('.toggle-pw').forEach(icon => {
    icon.addEventListener('click', () => {
      const input = document.getElementById(icon.dataset.target);
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      icon.classList.toggle('fa-eye', !isHidden);
      icon.classList.toggle('fa-eye-slash', isHidden);
    });
  });
}

function setupEventListeners() {
  document.getElementById('profileForm').addEventListener('submit', handleProfileSave);
  document.getElementById('goalForm').addEventListener('submit', handleGoalSave);
  document.getElementById('passwordForm').addEventListener('submit', handlePasswordSave);

  const slider = document.getElementById('goalSlider');
  const valueEl = document.getElementById('goalValue');
  slider.addEventListener('input', () => { valueEl.textContent = slider.value; });

  setupDeleteModal();
  setupPasswordToggles();

  document.getElementById('logoutBtn').addEventListener('click', () => {
  document.getElementById('logoutOverlay').classList.add('open');
});

document.getElementById('cancelLogout').addEventListener('click', () => {
  document.getElementById('logoutOverlay').classList.remove('open');
});

document.getElementById('confirmLogout').addEventListener('click', async () => {
  await sb.auth.signOut();
  localStorage.clear();
  window.location.href = '../index.html';
});
}

init();

// Mobile sidebar drawer
(function () {
  var sidebar = document.querySelector('.sidebar');
  var ov = document.getElementById('sidebarOverlay');
  var btn = document.getElementById('menuBtn');
  if (!sidebar || !ov || !btn) return;

  function toggle(open) {
    sidebar.classList.toggle('open', open);
    ov.classList.toggle('show', open);
  }

  btn.addEventListener('click', function () { toggle(!sidebar.classList.contains('open')); });
  ov.addEventListener('click', function () { toggle(false); });
  sidebar.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function () { toggle(false); });
  });
  window.addEventListener('resize', function () {
    if (window.innerWidth > 768) toggle(false);
  });
})();
