// ── tasks.js ──
// Tasks & Deadlines page: CRUD, completion rate, procrastination index, weekly history

const SUPABASE_URL = 'https://qxjvvpcnufkdzfruvvyh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_olFMO0QTLE429AHrgTM9EQ_BeXdrhvy';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let allTasks = [];
let currentFilter = 'all';
let taskToDelete = null;

async function init() {
  const { data: { session } } = await sb.auth.getSession();

  if (!session) {
    window.location.href = 'auth.html';
    return;
  }

  currentUser = session.user;

  const { data: profile } = await sb.from('profiles').select('*').eq('id', currentUser.id).single();
  if (profile) {
    document.getElementById('userName').textContent = profile.name;
    document.getElementById('avatarInitials').textContent = (profile.name?.[0] || '') + (profile.surname?.[0] || '');
  }

  await loadTasks();
  setupEventListeners();
}

async function loadTasks() {
  const { data, error } = await sb
    .from('tasks')
    .select('*')
    .eq('user_id', currentUser.id)
    .order('deadline', { ascending: true });

  if (error) {
    console.error(error);
    return;
  }

  allTasks = data || [];

  const today = new Date(); today.setHours(0,0,0,0);
  const toMarkMissed = allTasks.filter(t => t.status === 'pending' && new Date(t.deadline) < today);

  if (toMarkMissed.length > 0) {
    for (const t of toMarkMissed) {
      await sb.from('tasks').update({ status: 'missed' }).eq('id', t.id);
      t.status = 'missed';
    }
  }

  renderStats();
  renderTaskList();
  renderCompletionHistory();
}

function renderStats() {
  const total = allTasks.length;
  const completed = allTasks.filter(t => t.status === 'completed').length;
  const missed = allTasks.filter(t => t.status === 'missed').length;

  const completionRateEl = document.getElementById('completionRate');
  const completionLabelEl = document.getElementById('completionLabel');
  const completionBarEl = document.getElementById('completionBar');
  const missedCountEl = document.getElementById('missedCount');

  if (total === 0) {
    completionRateEl.textContent = '--';
    completionLabelEl.textContent = 'No tasks yet';
    missedCountEl.textContent = '0';
  } else {
    const rate = Math.round((completed / total) * 100);
    completionRateEl.textContent = `${rate}%`;
    completionBarEl.style.width = `${rate}%`;
    completionLabelEl.textContent = `${completed} of ${total} tasks completed`;
    completionLabelEl.className = rate >= 70 ? 'mini-change down' : 'mini-change up';
    missedCountEl.textContent = missed;
  }

  renderProcrastinationIndex();
}

function renderProcrastinationIndex() {
  const completedTasks = allTasks.filter(t => t.status === 'completed' && t.created_at && t.deadline);
  const ring = document.getElementById('procRing');
  const num = document.getElementById('procNum');
  const label = document.getElementById('procLabel');

  if (completedTasks.length === 0) {
    num.textContent = '--';
    label.textContent = 'Not enough data';
    return;
  }

  let lateCount = 0;
  completedTasks.forEach(t => {
    const created = new Date(t.created_at);
    const deadline = new Date(t.deadline);
    const totalWindowHours = Math.max((deadline - created) / (1000 * 60 * 60), 1);
    if (totalWindowHours < 48) lateCount++;
  });

  const index = Math.round((lateCount / completedTasks.length) * 100);
  const circumference = 176;
  const offset = circumference - (index / 100) * circumference;

  let color, text;
  if (index < 30) { color = '#06D6A0'; text = 'Low'; }
  else if (index < 60) { color = '#FBBF24'; text = 'Moderate'; }
  else { color = '#FF6B6B'; text = 'High'; }

  ring.style.stroke = color;
  setTimeout(() => { ring.style.strokeDashoffset = offset; }, 100);
  num.textContent = `${index}%`;
  num.style.color = color;
  label.textContent = text;
  label.style.color = color;
}

function renderTaskList() {
  const container = document.getElementById('taskList');
  let filtered = allTasks;

  if (currentFilter === 'pending') filtered = allTasks.filter(t => t.status === 'pending');
  else if (currentFilter === 'completed') filtered = allTasks.filter(t => t.status === 'completed');
  else if (currentFilter === 'missed') filtered = allTasks.filter(t => t.status === 'missed');

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i>📋</i>
        ${currentFilter === 'all' ? 'No tasks yet. Click "Add Task" to create your first one.' : `No ${currentFilter} tasks.`}
      </div>`;
    return;
  }

  const today = new Date(); today.setHours(0,0,0,0);

  container.innerHTML = filtered.map(t => {
    const deadline = new Date(t.deadline);
    const daysLeft = Math.ceil((deadline - today) / (1000 * 60 * 60 * 24));

    let badge, badgeClass, checkboxContent;

    if (t.status === 'completed') {
      badge = 'Completed'; badgeClass = 'badge-done'; checkboxContent = '✓';
    } else if (t.status === 'missed') {
      badge = 'Missed'; badgeClass = 'badge-missed'; checkboxContent = '✕';
    } else {
      checkboxContent = '';
      if (daysLeft <= 2) { badge = `Due in ${daysLeft}d`; badgeClass = 'badge-urgent'; }
      else if (daysLeft <= 5) { badge = `Due in ${daysLeft}d`; badgeClass = 'badge-soon'; }
      else { badge = `Due in ${daysLeft}d`; badgeClass = 'badge-ok'; }
    }

    const dateStr = deadline.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    return `
      <div class="task-item ${t.status === 'completed' ? 'completed' : ''} ${t.status === 'missed' ? 'missed' : ''}" data-id="${t.id}">
        <div class="task-checkbox" data-action="toggle" data-id="${t.id}" data-status="${t.status}">${checkboxContent}</div>
        <div class="task-content" data-action="none">
          <div class="task-title">${escapeHtml(t.title)}</div>
          <div class="task-date">Due ${dateStr}</div>
        </div>
        <span class="task-badge ${badgeClass}">${badge}</span>
        <button class="task-delete" data-action="delete" data-id="${t.id}">🗑</button>
      </div>`;
  }).join('');

  container.querySelectorAll('[data-action="toggle"]').forEach(el => {
    el.addEventListener('click', () => toggleTask(el.dataset.id, el.dataset.status));
  });
  container.querySelectorAll('[data-action="delete"]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openDeleteModal(el.dataset.id);
    });
  });
}

async function toggleTask(id, currentStatus) {
  const newStatus = currentStatus === 'completed' ? 'pending' : 'completed';

  const { error } = await sb.from('tasks').update({ status: newStatus }).eq('id', id);
  if (error) { console.error(error); return; }

  const task = allTasks.find(t => t.id === id);
  if (task) task.status = newStatus;

  renderStats();
  renderTaskList();
  renderCompletionHistory();
}

function openDeleteModal(id) {
  taskToDelete = id;
  document.getElementById('deleteModal').classList.add('open');
}

async function confirmDeleteTask() {
  if (!taskToDelete) return;

  const { error } = await sb.from('tasks').delete().eq('id', taskToDelete);
  if (!error) {
    allTasks = allTasks.filter(t => t.id !== taskToDelete);
    renderStats();
    renderTaskList();
    renderCompletionHistory();
  }

  taskToDelete = null;
  document.getElementById('deleteModal').classList.remove('open');
}

function renderCompletionHistory() {
  const container = document.getElementById('completionHistory');
  const weeks = [];

  for (let i = 4; i >= 0; i--) {
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - (weekStart.getDay() === 0 ? 6 : weekStart.getDay() - 1) - (i * 7));
    weekStart.setHours(0,0,0,0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const weekTasks = allTasks.filter(t => {
      const d = new Date(t.deadline);
      return d >= weekStart && d < weekEnd;
    });

    const completed = weekTasks.filter(t => t.status === 'completed').length;
    const rate = weekTasks.length > 0 ? Math.round((completed / weekTasks.length) * 100) : null;

    weeks.push({ label: i === 0 ? 'This week' : `${i}w ago`, rate, count: weekTasks.length });
  }

  const hasData = weeks.some(w => w.count > 0);

  if (!hasData) {
    container.innerHTML = `<div class="empty-state" style="padding:20px 10px"><i>📊</i>Not enough data yet</div>`;
    return;
  }

  container.innerHTML = weeks.map(w => {
    const rate = w.rate ?? 0;
    const color = rate >= 70 ? '#06D6A0' : rate >= 40 ? '#FBBF24' : '#FF6B6B';
    return `
      <div class="comp-row">
        <div class="comp-label">${w.label}</div>
        <div class="comp-bar"><div class="comp-fill" style="width:${rate}%;background:${color}"></div></div>
        <div class="comp-pct" style="color:${color}">${w.count > 0 ? rate + '%' : '—'}</div>
      </div>`;
  }).join('');
}

async function handleAddTask(e) {
  e.preventDefault();
  const title = document.getElementById('taskTitle').value.trim();
  const deadline = document.getElementById('taskDeadline').value;
  const msgEl = document.getElementById('addTaskMsg');
  const btn = document.getElementById('addTaskBtn');

  if (!title || !deadline) {
    showMsg(msgEl, 'Please fill in all fields.', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Adding...';

  const { data, error } = await sb.from('tasks').insert([{
    user_id: currentUser.id, title, deadline, status: 'pending'
  }]).select();

  if (error) {
    showMsg(msgEl, error.message, 'error');
    btn.disabled = false;
    btn.textContent = 'Add Task';
    return;
  }

  allTasks.push(data[0]);
  allTasks.sort((a, b) => new Date(a.deadline) - new Date(b.deadline));

  showMsg(msgEl, '✓ Task added!', 'success');
  renderStats();
  renderTaskList();
  renderCompletionHistory();

  setTimeout(() => {
    document.getElementById('addTaskForm').reset();
    msgEl.style.display = 'none';
    document.getElementById('addTaskModal').classList.remove('open');
    btn.disabled = false;
    btn.textContent = 'Add Task';
  }, 900);
}

function showMsg(el, text, type) {
  el.textContent = text;
  el.className = `modal-msg ${type}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function setupEventListeners() {
  document.querySelectorAll('.filter-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentFilter = tab.dataset.filter;
      renderTaskList();
    });
  });

  document.getElementById('openAddTask').addEventListener('click', () => {
    document.getElementById('taskDeadline').min = new Date().toISOString().split('T')[0];
    document.getElementById('addTaskModal').classList.add('open');
  });
  document.getElementById('closeAddTask').addEventListener('click', () => {
    document.getElementById('addTaskModal').classList.remove('open');
  });
  document.getElementById('addTaskModal').addEventListener('click', (e) => {
    if (e.target.id === 'addTaskModal') document.getElementById('addTaskModal').classList.remove('open');
  });
  document.getElementById('addTaskForm').addEventListener('submit', handleAddTask);

  document.getElementById('cancelDelete').addEventListener('click', () => {
    taskToDelete = null;
    document.getElementById('deleteModal').classList.remove('open');
  });
  document.getElementById('confirmDelete').addEventListener('click', confirmDeleteTask);
  document.getElementById('deleteModal').addEventListener('click', (e) => {
    if (e.target.id === 'deleteModal') {
      taskToDelete = null;
      document.getElementById('deleteModal').classList.remove('open');
    }
  });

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
