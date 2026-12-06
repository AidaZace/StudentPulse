// ── analytics.js ──
// Full semester analytics: 8-week trends, mood calendar, study by day, completion history, CSV export

const SUPABASE_URL = 'https://qxjvvpcnufkdzfruvvyh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_olFMO0QTLE429AHrgTM9EQ_BeXdrhvy';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const MOOD_EMOJI = { 1: '😫', 2: '😔', 3: '😐', 4: '😊', 5: '😄' };

let currentUser = null;
let currentProfile = null;
let allLogs = [];
let allTasks = [];

async function init() {
  const { data: { session } } = await sb.auth.getSession();

  if (!session) {
    window.location.href = 'auth.html';
    return;
  }

  currentUser = session.user;

  const { data: profile } = await sb.from('profiles').select('*').eq('id', currentUser.id).single();
  currentProfile = profile;
  if (profile) {
    document.getElementById('userName').textContent = profile.name;
    document.getElementById('avatarInitials').textContent = (profile.name?.[0] || '') + (profile.surname?.[0] || '');
  }

  await loadData();
  setupEventListeners();
}

async function loadData() {
  const eightWeeksAgo = new Date();
  eightWeeksAgo.setDate(eightWeeksAgo.getDate() - 56);
  const fromDate = eightWeeksAgo.toISOString().split('T')[0];

  const [{ data: logs, error: logsError }, { data: tasks, error: tasksError }] = await Promise.all([
    sb.from('daily_logs').select('*').eq('user_id', currentUser.id).gte('date', fromDate).order('date', { ascending: true }),
    sb.from('tasks').select('*').eq('user_id', currentUser.id)
  ]);

  if (logsError) console.error(logsError);
  if (tasksError) console.error(tasksError);

  allLogs = logs || [];
  allTasks = tasks || [];

  renderTopStats();
  renderSemesterChart();
  renderMoodCalendar();
  renderDayOfWeekBreakdown();
  renderCompletionChart();
}

// ── Build week buckets (last 8 weeks, Monday start) ──
function buildWeekBuckets() {
  const weeks = [];
  const now = new Date();
  const todayDow = now.getDay();
  const daysSinceMonday = todayDow === 0 ? 6 : todayDow - 1;
  const thisMonday = new Date(now);
  thisMonday.setDate(now.getDate() - daysSinceMonday);
  thisMonday.setHours(0, 0, 0, 0);

  for (let i = 7; i >= 0; i--) {
    const start = new Date(thisMonday);
    start.setDate(start.getDate() - (i * 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    weeks.push({ start, end, label: i === 0 ? 'This wk' : `W-${i}` });
  }
  return weeks;
}

// ── Top stats cards ──
function renderTopStats() {
  const totalStudyHours = allLogs.reduce((sum, l) => sum + (l.study_hours || 0), 0);
  document.getElementById('totalStudyHours').textContent = `${Math.round(totalStudyHours)}h`;

  if (allLogs.length > 0) {
    const avgBurnout = Math.round(allLogs.reduce((sum, l) => sum + l.burnout_score, 0) / allLogs.length);
    document.getElementById('avgBurnout').textContent = avgBurnout;
    const label = avgBurnout < 40 ? 'Low risk average' : avgBurnout < 70 ? 'Moderate risk average' : 'High risk average';
    document.getElementById('avgBurnoutLabel').textContent = label;
  } else {
    document.getElementById('avgBurnout').textContent = '--';
    document.getElementById('avgBurnoutLabel').textContent = 'No data yet';
  }

  // Streak (current + best, computed over allLogs date set)
  const dateSet = new Set(allLogs.map(l => l.date));
  let currentStreak = 0;
  let cursor = new Date();
  if (!dateSet.has(cursor.toISOString().split('T')[0])) cursor.setDate(cursor.getDate() - 1);
  while (dateSet.has(cursor.toISOString().split('T')[0])) {
    currentStreak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Best streak: scan sorted unique dates for longest consecutive run
  const sortedDates = [...dateSet].sort();
  let bestStreak = 0, run = 0, prev = null;
  sortedDates.forEach(d => {
    if (prev) {
      const diff = (new Date(d) - new Date(prev)) / (1000 * 60 * 60 * 24);
      run = diff === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    bestStreak = Math.max(bestStreak, run);
    prev = d;
  });

  document.getElementById('streakDays').textContent = `${currentStreak}d`;
  document.getElementById('bestStreakLabel').textContent = `Personal best: ${bestStreak} days`;

  // Tasks
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter(t => t.status === 'completed').length;
  document.getElementById('tasksCompleted').textContent = `${completedTasks}/${totalTasks}`;
  const rate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  document.getElementById('tasksRateLabel').textContent = totalTasks > 0 ? `${rate}% completion rate` : 'No tasks yet';
}

// ── Main semester chart: burnout (avg) + study hours (sum) per week ──
let semesterChartInstance = null;
function renderSemesterChart() {
  const weeks = buildWeekBuckets();
  const ctx = document.getElementById('semesterChart');

  const burnoutData = weeks.map(w => {
    const weekLogs = allLogs.filter(l => {
      const d = new Date(l.date);
      return d >= w.start && d < w.end;
    });
    if (weekLogs.length === 0) return null;
    return Math.round(weekLogs.reduce((s, l) => s + l.burnout_score, 0) / weekLogs.length);
  });

  const studyData = weeks.map(w => {
    const weekLogs = allLogs.filter(l => {
      const d = new Date(l.date);
      return d >= w.start && d < w.end;
    });
    return Math.round(weekLogs.reduce((s, l) => s + (l.study_hours || 0), 0));
  });

  const labels = weeks.map(w => w.label);

  if (semesterChartInstance) semesterChartInstance.destroy();

  semesterChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Avg Burnout Score',
          data: burnoutData,
          borderColor: '#8B5CF6',
          backgroundColor: 'rgba(139,92,246,0.12)',
          fill: true, tension: 0.4, yAxisID: 'y',
          pointBackgroundColor: '#8B5CF6', pointRadius: 4, spanGaps: true,
        },
        {
          label: 'Study Hours',
          data: studyData,
          borderColor: '#06D6A0',
          backgroundColor: 'rgba(6,214,160,0.1)',
          fill: true, tension: 0.4, yAxisID: 'y1',
          pointBackgroundColor: '#06D6A0', pointRadius: 4, spanGaps: true,
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { min: 0, max: 100, position: 'left', grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#6B7280', font: { size: 10 } } },
        y1: { min: 0, position: 'right', grid: { display: false }, ticks: { color: '#6B7280', font: { size: 10 } } },
        x: { grid: { display: false }, ticks: { color: '#6B7280', font: { size: 10 } } }
      }
    }
  });
}

// ── Mood calendar (56 days) ──
function renderMoodCalendar() {
  const grid = document.getElementById('moodGrid');
  document.querySelectorAll('.mcell').forEach(c => c.remove());

  const logMap = {};
  allLogs.forEach(l => logMap[l.date] = l);

  const today = new Date();
  const cells = [];
  for (let i = 55; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    cells.push(d.toISOString().split('T')[0]);
  }

  const firstDay = new Date(cells[0]).getDay();
  const padding = firstDay === 0 ? 6 : firstDay - 1;
  for (let i = 0; i < padding; i++) {
    const c = document.createElement('div');
    c.className = 'mcell empty';
    grid.appendChild(c);
  }

  const moodColors = {
    1: 'rgba(255,107,107,0.18)', 2: 'rgba(255,107,107,0.1)',
    3: 'rgba(139,92,246,0.1)', 4: 'rgba(6,214,160,0.1)', 5: 'rgba(6,214,160,0.18)',
  };

  cells.forEach(date => {
    const cell = document.createElement('div');
    cell.className = 'mcell';
    const log = logMap[date];
    if (log) {
      cell.textContent = MOOD_EMOJI[log.mood] || '';
      cell.style.background = moodColors[log.mood] || 'var(--surface2)';
      cell.title = `${date}`;
    } else {
      cell.classList.add('empty');
      cell.title = `${date}: No data`;
    }
    if (date === today.toISOString().split('T')[0]) cell.style.border = '2px solid var(--accent)';
    grid.appendChild(cell);
  });
}

// ── Average study hours by day of week ──
function renderDayOfWeekBreakdown() {
  const container = document.getElementById('dowBreakdown');

  if (allLogs.length === 0) {
    container.innerHTML = `<div class="empty-state" style="padding:20px 10px"><i>📊</i>Not enough data yet</div>`;
    return;
  }

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const sums = [0,0,0,0,0,0,0];
  const counts = [0,0,0,0,0,0,0];

  allLogs.forEach(l => {
    const dow = new Date(l.date).getDay();
    const idx = dow === 0 ? 6 : dow - 1;
    sums[idx] += (l.study_hours || 0);
    counts[idx] += 1;
  });

  const avgs = sums.map((s, i) => counts[i] > 0 ? s / counts[i] : 0);
  const max = Math.max(...avgs, 1);

  container.innerHTML = dayNames.map((day, i) => {
    const pct = (avgs[i] / max) * 100;
    return `
      <div class="dow-row">
        <div class="dow-label">${day}</div>
        <div class="dow-bar"><div class="dow-fill" style="width:${pct}%"></div></div>
        <div class="dow-val">${avgs[i].toFixed(1)}h</div>
      </div>`;
  }).join('');
}

// ── Task completion rate per week (bar chart) ──
let completionChartInstance = null;
function renderCompletionChart() {
  const weeks = buildWeekBuckets();
  const ctx = document.getElementById('completionChart');

  const rates = weeks.map(w => {
    const weekTasks = allTasks.filter(t => {
      const d = new Date(t.deadline);
      return d >= w.start && d < w.end;
    });
    if (weekTasks.length === 0) return 0;
    const completed = weekTasks.filter(t => t.status === 'completed').length;
    return Math.round((completed / weekTasks.length) * 100);
  });

  const colors = rates.map(r => r >= 70 ? '#06D6A0' : r >= 40 ? '#FBBF24' : r > 0 ? '#FF6B6B' : 'rgba(255,255,255,0.06)');
  const labels = weeks.map(w => w.label);

  if (completionChartInstance) completionChartInstance.destroy();

  completionChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{ data: rates, backgroundColor: colors, borderRadius: 6, maxBarThickness: 36 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { min: 0, max: 100, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#6B7280', font: { size: 10 }, callback: v => v + '%' } },
        x: { grid: { display: false }, ticks: { color: '#6B7280', font: { size: 10 } } }
      }
    }
  });
}

// ── Export report as CSV ──
function exportReport() {
  const lines = [];
  lines.push('StudentPulse Weekly Report');
  lines.push(`Student: ${currentProfile?.name || ''} ${currentProfile?.surname || ''}`);
  lines.push(`Generated: ${new Date().toLocaleDateString()}`);
  lines.push('');
  lines.push('Date,Mood,Sleep Hours,Stress Level,Study Hours,Physical Activity (min),Burnout Score');

  allLogs.forEach(l => {
    lines.push(`${l.date},${l.mood},${l.sleep_hours},${l.stress_level},${l.study_hours},${l.physical_activity_mins},${l.burnout_score}`);
  });

  lines.push('');
  lines.push('Tasks');
  lines.push('Title,Deadline,Status');
  allTasks.forEach(t => {
    lines.push(`"${(t.title || '').replace(/"/g, '""')}",${t.deadline},${t.status}`);
  });

  const csvContent = lines.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `studentpulse_report_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function setupEventListeners() {
  document.getElementById('exportBtn').addEventListener('click', exportReport);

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
