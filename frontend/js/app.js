const API = '/api';
const state = {
  token: localStorage.getItem('srms_token') || sessionStorage.getItem('srms_token'),
  user: JSON.parse(localStorage.getItem('srms_user') || sessionStorage.getItem('srms_user') || 'null')
};

function qs(selector, scope = document) {
  return scope.querySelector(selector);
}

function qsa(selector, scope = document) {
  return [...scope.querySelectorAll(selector)];
}

function showLoader(show = true) {
  qs('#loader')?.classList.toggle('show', show);
}

function toast(message, type = 'info') {
  const stack = qs('#toastStack') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'toastStack', className: 'toast-stack' }));
  const note = document.createElement('div');
  note.className = 'toast-note';
  note.style.borderLeftColor = type === 'error' ? 'var(--danger)' : type === 'success' ? 'var(--accent)' : 'var(--brand)';
  note.textContent = message;
  stack.appendChild(note);
  setTimeout(() => note.remove(), 3600);
}

async function request(path, options = {}) {
  showLoader(true);
  try {
    const headers = options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    const response = await fetch(`${API}${path}`, { ...options, headers: { ...headers, ...(options.headers || {}) } });
    if (response.headers.get('content-type')?.includes('application/pdf') || response.headers.get('content-type')?.includes('text/csv')) {
      return response;
    }
    const data = await response.json();
    if (!response.ok) {
      const details = Array.isArray(data.errors)
        ? data.errors.map((item) => `${item.field}: ${item.message}`).join('; ')
        : '';
      throw new Error(details ? `${data.message}: ${details}` : data.message || 'Request failed');
    }
    return data;
  } finally {
    showLoader(false);
  }
}

function persistSession(data, remember) {
  const store = remember ? localStorage : sessionStorage;
  store.setItem('srms_token', data.token);
  store.setItem('srms_user', JSON.stringify(data.user));
}

function logout() {
  localStorage.removeItem('srms_token');
  localStorage.removeItem('srms_user');
  sessionStorage.removeItem('srms_token');
  sessionStorage.removeItem('srms_user');
  location.href = '/html/index.html';
}

function requireAuth(role) {
  if (!state.token || !state.user || (role && state.user.role !== role)) {
    const loginPath = role === 'admin' ? '/html/admin-login.html' : '/html/student-login.html';
    if (location.pathname !== loginPath) location.href = loginPath;
  }
}

function initTheme() {
  const saved = localStorage.getItem('srms_theme') || 'light';
  document.documentElement.dataset.theme = saved;
  qsa('[data-theme-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      localStorage.setItem('srms_theme', next);
    });
  });
}

function setActiveNav() {
  const page = document.body.dataset.page;
  qsa(`[data-nav="${page}"]`).forEach((item) => item.classList.add('active'));
  qsa('[data-user-name]').forEach((item) => item.textContent = state.user?.name || 'Guest');
}

function bindAuthForms() {
  const loginForm = qs('[data-login-form]');
  loginForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(loginForm);
    try {
      const data = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: form.get('email'),
          password: form.get('password'),
          role: loginForm.dataset.role
        })
      });
      persistSession(data, qs('#remember')?.checked);
      toast('Welcome back', 'success');
      location.href = data.user.role === 'admin' ? '/html/admin-dashboard.html' : '/html/student-dashboard.html';
    } catch (error) {
      toast(error.message, 'error');
    }
  });

  const registerForm = qs('[data-register-form]');
  registerForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(registerForm).entries());
    try {
      const data = await request('/auth/register', { method: 'POST', body: JSON.stringify(payload) });
      persistSession(data, true);
      toast('Registration complete', 'success');
      location.href = '/html/student-dashboard.html';
    } catch (error) {
      toast(error.message, 'error');
    }
  });

  const forgotForm = qs('[data-forgot-form]');
  forgotForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(forgotForm).entries());
    try {
      const data = await request('/auth/forgot-password', { method: 'POST', body: JSON.stringify(payload) });
      toast(data.message, 'success');
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

function renderRows(target, rows, empty = 'No records found') {
  const body = qs(target);
  if (!body) return;
  body.innerHTML = rows.length ? rows.join('') : `<tr><td colspan="8" class="text-center muted py-4">${empty}</td></tr>`;
}

async function initStudentPage(page) {
  requireAuth('student');
  if (page === 'student-dashboard') {
    const [profile, records, attendance, notices] = await Promise.all([
      request('/student/profile'),
      request('/student/results'),
      request('/student/attendance'),
      request('/notices')
    ]);
    qs('#studentName').textContent = profile.student.name;
    qs('#studentMeta').textContent = `${profile.student.roll_no} • ${profile.student.department} • Semester ${profile.student.semester}`;
    qs('#qrCode').src = profile.qrCode;
    qs('#attendanceRate').textContent = `${attendance.percentage}%`;
    qs('#cgpaValue').textContent = records.summary.at(-1)?.cgpa || '0.0';
    qs('#noticeCount').textContent = notices.notices.length;
    drawLineChart('resultChart', records.summary.map((item) => item.semester), records.summary.map((item) => item.cgpa), 'CGPA');
  }

  if (page === 'profile') {
    const { student, qrCode } = await request('/student/profile');
    qs('#profileBlock').innerHTML = `
      <div class="d-flex align-items-center gap-3">
        <img class="avatar" src="${student.profile_image || 'https://api.dicebear.com/8.x/initials/svg?seed=' + encodeURIComponent(student.name)}" alt="">
        <div><h3 class="mb-1">${student.name}</h3><p class="muted mb-0">${student.email}</p></div>
      </div>
      <hr><p><strong>Roll No:</strong> ${student.roll_no}</p><p><strong>Department:</strong> ${student.department}</p><p><strong>Semester:</strong> ${student.semester}</p><img src="${qrCode}" width="132" alt="QR student ID">`;
  }

  if (page === 'academic-records' || page === 'results') {
    const data = page === 'results' ? await request('/student/results') : await request('/student/academic-records');
    if (page === 'results') {
      renderRows('#recordsBody', data.summary.map((item) => `<tr><td>${item.semester}</td><td>${item.percentage}%</td><td>${item.cgpa}</td></tr>`));
      drawBarChart('recordsChart', data.summary.map((item) => `Sem ${item.semester}`), data.summary.map((item) => item.percentage), 'Percentage');
    } else {
      renderRows('#recordsBody', data.records.map((item) => `<tr><td>${item.subject_code}</td><td>${item.subject_name}</td><td>${item.semester}</td><td>${item.marks_obtained}/${item.max_marks}</td><td>${item.grade}</td><td>${item.grade_points}</td></tr>`));
    }
  }

  if (page === 'attendance') {
    const data = await request('/student/attendance');
    qs('#attendanceRate').textContent = `${data.percentage}%`;
    renderRows('#attendanceBody', data.attendance.map((item) => `<tr><td>${item.attendance_date.slice(0, 10)}</td><td>${item.subject_name}</td><td><span class="badge text-bg-${item.status === 'present' ? 'success' : item.status === 'late' ? 'warning' : 'danger'}">${item.status}</span></td></tr>`));
  }

  if (page === 'notices') {
    const data = await request('/notices');
    qs('#noticeList').innerHTML = data.notices.map((notice) => `<div class="app-card mb-3"><div class="d-flex justify-content-between"><h5>${notice.title}</h5><span class="badge text-bg-primary">${notice.priority}</span></div><p class="muted mb-0">${notice.body}</p></div>`).join('');
  }

  if (page === 'settings') {
    bindSettingsForms();
  }
}

async function initAdminPage(page) {
  requireAuth('admin');
  if (page === 'admin-dashboard') {
    const [dash, analytics] = await Promise.all([request('/admin/dashboard'), request('/analytics/overview')]);
    qs('#totalStudents').textContent = dash.stats.total_students || 0;
    qs('#attendanceRate').textContent = `${dash.stats.attendance_rate || 0}%`;
    qs('#failedStudents').textContent = dash.stats.failed_students || 0;
    drawBarChart('attendanceChart', analytics.attendance.map((item) => item.subject), analytics.attendance.map((item) => item.rate), 'Attendance %');
    drawLineChart('performanceChart', analytics.performance.map((item) => item.subject), analytics.performance.map((item) => item.score), 'Average score');
    renderRows('#topperBody', analytics.toppers.map((item) => `<tr><td>${item.name}</td><td>${item.roll_no}</td><td>${item.cgpa}</td></tr>`));
    renderRows('#failedBody', analytics.failed.map((item) => `<tr><td>${item.name}</td><td>${item.roll_no}</td><td>${item.subject}</td></tr>`));
  }

  if (page === 'manage-students') {
    await loadStudents();
    qs('#studentSearch')?.addEventListener('input', debounce(loadStudents, 350));
    qs('#exportStudents')?.addEventListener('click', exportStudents);
  }

  if (page === 'add-student' || page === 'edit-student') bindStudentAdminForm();
  if (page === 'attendance-management') {
    await populateAdminLookups();
    bindSimplePostForm('[data-attendance-form]', '/admin/attendance', 'Attendance saved');
  }
  if (page === 'result-management') {
    await populateAdminLookups();
    bindSimplePostForm('[data-marks-form]', '/admin/marks', 'Result saved');
  }
  if (page === 'notices-management') {
    bindSimplePostForm('[data-notice-form]', '/notices', 'Notice published');
    const data = await request('/notices');
    qs('#noticeList').innerHTML = data.notices.map((notice) => `<div class="app-card mb-3"><h5>${notice.title}</h5><p class="muted">${notice.body}</p></div>`).join('');
  }
  if (page === 'reports-analytics') {
    const analytics = await request('/analytics/overview');
    drawBarChart('attendanceChart', analytics.attendance.map((item) => item.subject), analytics.attendance.map((item) => item.rate), 'Attendance %');
    drawBarChart('performanceChart', analytics.performance.map((item) => item.subject), analytics.performance.map((item) => item.score), 'Performance %');
    qs('#exportStudents')?.addEventListener('click', exportStudents);
  }

  if (page === 'admin-settings') {
    bindSettingsForms();
  }
}

async function loadStudents() {
  const search = qs('#studentSearch')?.value || '';
  const data = await request(`/admin/students?search=${encodeURIComponent(search)}&limit=20`);
  renderRows('#studentsBody', data.students.map((student) => `
    <tr><td>${student.roll_no}</td><td>${student.name}</td><td>${student.email}</td><td>${student.department}</td><td>${student.semester}</td><td>${student.status}</td>
    <td><button class="btn btn-sm btn-outline-danger" data-delete-student="${student.id}">Delete</button></td></tr>`));
  qsa('[data-delete-student]').forEach((button) => button.addEventListener('click', async () => {
    if (!confirm('Delete this student?')) return;
    await request(`/admin/students/${button.dataset.deleteStudent}`, { method: 'DELETE' });
    toast('Student deleted', 'success');
    loadStudents();
  }));
}

async function populateAdminLookups() {
  const studentSelects = qsa('[data-student-select]');
  const subjectSelects = qsa('[data-subject-select]');
  if (!studentSelects.length && !subjectSelects.length) return;

  const [studentsData, subjectsData] = await Promise.all([
    studentSelects.length ? request('/admin/students?search=&limit=50') : Promise.resolve({ students: [] }),
    subjectSelects.length ? request('/admin/subjects') : Promise.resolve({ subjects: [] })
  ]);

  studentSelects.forEach((select) => {
    select.innerHTML = '<option value="">Select student</option>' + studentsData.students
      .map((student) => `<option value="${student.id}">${student.name} (${student.roll_no})</option>`)
      .join('');
  });

  subjectSelects.forEach((select) => {
    select.innerHTML = '<option value="">Select subject</option>' + subjectsData.subjects
      .map((subject) => `<option value="${subject.id}">${subject.code} - ${subject.name}</option>`)
      .join('');
  });
}

function bindStudentAdminForm() {
  const form = qs('[data-student-admin-form]');
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(form).entries());
    try {
      await request('/admin/students', { method: 'POST', body: JSON.stringify(payload) });
      toast('Student saved', 'success');
      form.reset();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

function bindSimplePostForm(selector, path, message) {
  const form = qs(selector);
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await request(path, { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form).entries())) });
      toast(message, 'success');
      form.reset();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

function bindSettingsForms() {
  const passwordForm = qs('[data-change-password]');
  passwordForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await request('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(passwordForm).entries()))
      });
      toast('Password updated', 'success');
      passwordForm.reset();
    } catch (error) {
      toast(error.message, 'error');
    }
  });

  const uploadForm = qs('[data-upload-image]');
  uploadForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await request('/auth/profile-image', { method: 'POST', body: new FormData(uploadForm) });
      toast('Profile picture uploaded', 'success');
      uploadForm.reset();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

async function exportStudents() {
  try {
    const response = await fetch('/api/admin/export/students', {
      headers: { Authorization: `Bearer ${state.token}` }
    });
    if (!response.ok) throw new Error('Export failed');
    const blob = await response.blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'students.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  } catch (error) {
    toast(error.message, 'error');
  }
}

function drawBarChart(id, labels, values, label) {
  const canvas = qs(`#${id}`);
  if (!canvas || !window.Chart) return;
  new Chart(canvas, {
    type: 'bar',
    data: { labels, datasets: [{ label, data: values, backgroundColor: '#2563eb', borderRadius: 8 }] },
    options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
  });
}

function drawLineChart(id, labels, values, label) {
  const canvas = qs(`#${id}`);
  if (!canvas || !window.Chart) return;
  new Chart(canvas, {
    type: 'line',
    data: { labels, datasets: [{ label, data: values, borderColor: '#06b6d4', backgroundColor: 'rgba(6,182,212,.16)', tension: 0.42, fill: true }] },
    options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
  });
}

function debounce(fn, wait) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn(...args), wait);
  };
}

document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  setActiveNav();
  bindAuthForms();
  qsa('[data-logout]').forEach((button) => button.addEventListener('click', logout));
  const page = document.body.dataset.page;
  const studentPages = ['student-dashboard', 'profile', 'academic-records', 'attendance', 'results', 'notices', 'settings'];
  const adminPages = ['admin-dashboard', 'admin-settings', 'manage-students', 'add-student', 'edit-student', 'attendance-management', 'result-management', 'notices-management', 'reports-analytics'];
  try {
    if (studentPages.includes(page)) {
      await initStudentPage(page);
    }
    if (adminPages.includes(page)) {
      await initAdminPage(page);
    }
  } catch (error) {
    toast(error.message, 'error');
  }
});
