const API_BASE = 'http://localhost:3000/api';

async function apiCall(endpoint, method = 'GET', body = null) {
  const options = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) options.body = JSON.stringify(body);
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, options);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  } catch (err) { throw err; }
}

const Auth = {
  register: (name, email, password, weekly_study_goal) => apiCall('/auth/register', 'POST', { name, email, password, weekly_study_goal }),
  login: (email, password) => apiCall('/auth/login', 'POST', { email, password }),
  logout: () => apiCall('/auth/logout', 'POST'),
};

const Checkin = {
  submit: (data) => apiCall('/checkin', 'POST', data),
  getLogs: (user_id) => apiCall(`/checkin/${user_id}`),
};

const Tasks = {
  getAll: (user_id) => apiCall(`/tasks/${user_id}`),
  create: (user_id, title, deadline) => apiCall('/tasks', 'POST', { user_id, title, deadline }),
  update: (id, status) => apiCall(`/tasks/${id}`, 'PATCH', { status }),
  delete: (id) => apiCall(`/tasks/${id}`, 'DELETE'),
};

const Scores = {
  weekly: (user_id) => apiCall(`/scores/weekly/${user_id}`),
  trend: (user_id) => apiCall(`/scores/trend/${user_id}`),
};

const Session = {
  save: (user, session) => { localStorage.setItem('sp_user', JSON.stringify(user)); localStorage.setItem('sp_session', JSON.stringify(session)); },
  getUser: () => JSON.parse(localStorage.getItem('sp_user')),
  getSession: () => JSON.parse(localStorage.getItem('sp_session')),
  clear: () => { localStorage.removeItem('sp_user'); localStorage.removeItem('sp_session'); },
  isLoggedIn: () => !!localStorage.getItem('sp_user'),
  redirect: (path) => window.location.href = path,
};
