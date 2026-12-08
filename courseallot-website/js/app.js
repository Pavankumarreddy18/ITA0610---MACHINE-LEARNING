(function (root) {
  'use strict';

  const ML = root.CourseAllotML;
  const Store = root.CourseAllotStore;
  const Views = root.CourseAllotViews;

  const state = Store.loadState();
  let currentView = resolveInitialView();
  let customRows = null;
  let banner = null;
  let busy = false;
  let trainStatus = '';
  let adminTab = 'all';
  let studentQuery = '';

  const el = id => document.getElementById(id);

  function resolveInitialView() {
    const h = (window.location.hash || '').replace(/^#/, '');
    const valid = ['home', 'login', 'register', 'alogin', 'dash', 'admin'];
    return valid.includes(h) ? h : 'home';
  }

  function setBanner(text, kind) {
    banner = text ? { text, kind: kind || 'info' } : null;
  }

  function persist() {
    const res = Store.saveState(state);
    if (!res.ok) setBanner(res.error, 'er');
  }

  function go(view) {
    currentView = view;
    if (window.location.hash !== '#' + view) {
      window.location.hash = '#' + view;
    }
    const navEl = el('nv');
    const toggleEl = el('navToggle');
    if (navEl) navEl.classList.remove('open');
    if (toggleEl) toggleEl.setAttribute('aria-expanded', 'false');
    render();
  }

  function downloadCsv(filename, csvText) {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function trainModel(rowsOverride, sourceName) {
    if (busy) return;
    busy = true;
    trainStatus = 'Training primary forest (0/100 trees)...';
    setBanner('Training dual Random Forest classifier (100 trees each)...', 'info');
    render();

    try {
      const rows = rowsOverride || ML.synth(state.courses.map(c => c.code));
      const primary = await ML.trainAsync(rows, -1, (done, total) => {
        trainStatus = `Training primary forest (${done}/${total} trees)...`;
        render();
      });

      trainStatus = 'Training no-CS fallback forest (0/100 trees)...';
      render();
      const alt = await ML.trainAsync(rows, 5, (done, total) => {
        trainStatus = `Training no-CS fallback forest (${done}/${total} trees)...`;
        render();
      });

      primary.alt = alt;
      state.model = primary;
      state.src = sourceName;
      persist();
      setBanner(`Random Forest trained successfully. Holdout test accuracy: ${Views.pct(primary.acc)}.`, 'ok');
    } catch (err) {
      setBanner(err && err.message ? err.message : String(err), 'er');
    } finally {
      busy = false;
      trainStatus = '';
      render();
    }
  }

  function handleCsvFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = Store.parseDatasetCsv(String(reader.result || ''));
      if (!parsed.ok) {
        setBanner(parsed.error, 'er');
        render();
        return;
      }
      customRows = parsed.rows;
      trainModel(customRows, 'uploaded');
    };
    reader.onerror = () => {
      setBanner('Unable to read the selected CSV file.', 'er');
      render();
    };
    reader.readAsText(file);
  }

  async function handleLogin(form) {
    const isAdmin = form.dataset.admin === '1';
    const id = el('authId').value.trim();
    const pw = el('authPw').value;

    if (isAdmin) {
      if (id === 'admin' && pw === 'Admin@12345') {
        state.session = { role: 'admin', id };
        persist();
        setBanner('Signed in to Admin Console.', 'ok');
        go('admin');
        return;
      }
      setBanner('Invalid admin credentials.', 'er');
      render();
      return;
    }

    const hash = await Store.hashPassword(pw);
    const user = state.students.find(s => s.id === id && s.pw === hash);
    if (user) {
      state.session = { role: 'student', id };
      persist();
      setBanner(`Welcome back, ${user.name}.`, 'ok');
      go('dash');
      return;
    }
    setBanner('Invalid Student ID or password.', 'er');
    render();
  }

  async function handleRegister() {
    const name = el('regName').value.trim();
    const id = el('regId').value.trim();
    const email = el('regEmail').value.trim().toLowerCase();
    const pw = el('regPw').value;

    if (!name || !/^[A-Za-z0-9_-]{3,30}$/.test(id)) {
      setBanner('Enter your full name and a valid Student ID (3-30 letters, digits, - or _).', 'er');
      render();
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setBanner('Please enter a valid email address.', 'er');
      render();
      return;
    }
    if (pw.length < 8) {
      setBanner('Password must be at least 8 characters long.', 'er');
      render();
      return;
    }
    if (state.students.some(s => s.id === id || s.email === email)) {
      setBanner('Student ID or email address is already registered.', 'er');
      render();
      return;
    }

    const pwHash = await Store.hashPassword(pw);
    state.students.push({
      id,
      name,
      email,
      pw: pwHash,
      prefs: [],
      at: new Date().toISOString().slice(0, 10)
    });
    persist();
    setBanner('Account registered successfully. Please log in.', 'ok');
    go('login');
  }

  function handleSaveDetails() {
    const u = Store.getCurrentStudent(state);
    if (!u) return;

    const marks = {};
    for (let i = 0; i < ML.NUM.length; i++) {
      const key = ML.NUM[i];
      const raw = el('mark_' + key).value.trim();
      if (key === 'cs' && raw === '') {
        marks.cs = null;
        continue;
      }
      const num = Number(raw);
      if (raw === '' || Number.isNaN(num) || num < 0 || num > 100) {
        setBanner(`Marks must be between 0 and 100; only Computer Science is optional (${ML.LAB[i]}).`, 'er');
        render();
        return;
      }
      marks[key] = num;
    }

    const prefs = state.courses
      .map((c, idx) => [el('pref_' + idx).value.trim(), c.code])
      .filter(pair => pair[0] !== '');

    if (
      prefs.some(pair => !/^\d+$/.test(pair[0]) || Number(pair[0]) < 1) ||
      new Set(prefs.map(pair => pair[0])).size !== prefs.length
    ) {
      setBanner('Preference ranks must be unique whole numbers (1 = highest priority).', 'er');
      render();
      return;
    }

    Object.assign(u, marks);
    u.prefs = prefs.sort((a, b) => Number(a[0]) - Number(b[0])).map(pair => pair[1]);
    persist();
    setBanner('Academic details and course preferences saved.', 'ok');
    render();
  }

  function movePreference(idx, dir) {
    const inputs = state.courses.map((_, i) => el('pref_' + i));
    const ranks = inputs.map(inp => {
      const val = parseInt(inp.value.trim(), 10);
      return Number.isInteger(val) && val > 0 ? val : null;
    });

    const cur = ranks[idx];
    if (cur === null) {
      if (dir === 'up') {
        const maxRank = ranks.reduce((m, r) => (r !== null && r > m ? r : m), 0);
        inputs[idx].value = String(maxRank + 1);
      }
      return;
    }

    const target = dir === 'up' ? cur - 1 : cur + 1;
    if (target < 1) return;

    const swapIdx = ranks.indexOf(target);
    if (swapIdx !== -1) {
      inputs[swapIdx].value = String(cur);
      inputs[idx].value = String(target);
    } else if (dir === 'down') {
      inputs[idx].value = String(target);
    } else {
      inputs[idx].value = String(target);
    }
  }

  function clearPreferences() {
    state.courses.forEach((_, i) => {
      const inp = el('pref_' + i);
      if (inp) inp.value = '';
    });
  }

  function handleAnalyse() {
    const u = Store.getCurrentStudent(state);
    if (!u) return;
    const res = Store.predictEligibility(state, u);
    if (!res.ok) {
      setBanner(res.error, 'er');
    } else {
      persist();
      const eligibleCount = res.results.filter(r => r.e).length;
      setBanner(`Analysis complete: predicted eligible for ${eligibleCount} of ${res.results.length} courses.`, 'ok');
    }
    render();
  }

  function handleAllot() {
    const u = Store.getCurrentStudent(state);
    if (!u) return;
    const res = Store.runAllotment(state, u);
    if (!res.ok) {
      setBanner(res.error, 'er');
    } else {
      persist();
      if (res.allotted) {
        setBanner(`Seat allotted: ${res.allotted.code} (Round ${res.allotted.round}).`, 'ok');
      } else {
        setBanner('No seat allotted: none of your preferred courses is predicted eligible with open seats.', 'info');
      }
    }
    render();
  }

  function handleAddCourse() {
    const code = el('newCourseCode').value.trim();
    const name = el('newCourseName').value.trim();
    const seats = Math.max(0, parseInt(el('newCourseSeats').value, 10) || 0);

    if (!code || !name) {
      setBanner('Provide both a course code and full name.', 'er');
      render();
      return;
    }
    if (state.courses.some(c => c.code.toLowerCase() === code.toLowerCase())) {
      setBanner(`Course "${code}" already exists.`, 'er');
      render();
      return;
    }
    state.courses.push({ code, name, seats });
    persist();
    setBanner(`Added course ${code}. Note: predictions apply once included in training data.`, 'ok');
    render();
  }

  function renderNav() {
    const s = state.session;
    const links = s
      ? [
          ['home', 'Home', false],
          [s.role === 'student' ? 'dash' : 'admin', s.role === 'student' ? 'Student Counselling' : 'Dashboard', false]
        ]
      : [
          ['home', 'Home', false],
          ['login', 'Student Login', false],
          ['alogin', 'Admin', false],
          ['register', 'Register', true]
        ];

    const navHtml = links
      .map(
        ([view, label, isCta]) =>
          `<a class="nav-link ${currentView === view ? 'active' : ''} ${isCta ? 'cta' : ''}" href="#${view}" data-go="${view}">${label}</a>`
      )
      .join('');

    el('nv').innerHTML =
      navHtml + (s ? `<button class="btn btn-ghost-light btn-sm" type="button" data-action="logout">Logout</button>` : '');
  }

  function renderBanner() {
    const ms = el('ms');
    if (!banner) {
      ms.innerHTML = '';
      return;
    }
    ms.innerHTML = `
      <div class="alert ${banner.kind}">
        <span>${Views.esc(banner.text)}</span>
        <button class="alert-close" type="button" aria-label="Dismiss message" data-action="dismiss-msg">&times;</button>
      </div>
    `;
  }

  function render() {
    const s = state.session;
    if (currentView === 'dash' && !(s && s.role === 'student')) currentView = 'login';
    if (currentView === 'admin' && !(s && s.role === 'admin')) currentView = 'alogin';

    const activeEl = document.activeElement;
    const wasSearch = activeEl && activeEl.id === 'studentSearch';
    const selStart = wasSearch ? activeEl.selectionStart : null;

    renderNav();
    renderBanner();

    const ctx = {
      state,
      busy,
      trainStatus,
      adminTab,
      studentQuery
    };

    let html = '';
    if (currentView === 'home') html = Views.renderHome(ctx);
    else if (currentView === 'login') html = Views.renderAuth(ctx, false);
    else if (currentView === 'alogin') html = Views.renderAuth(ctx, true);
    else if (currentView === 'register') html = Views.renderRegister();
    else if (currentView === 'dash') html = Views.renderStudentDash(ctx);
    else if (currentView === 'admin') html = Views.renderAdminDash(ctx);

    el('app').innerHTML = html;

    if (wasSearch) {
      const searchInp = el('studentSearch');
      if (searchInp) {
        searchInp.focus();
        if (selStart !== null) searchInp.setSelectionRange(selStart, selStart);
      }
    }
  }

  /* Global Event Delegation */
  document.addEventListener('click', evt => {
    const target = evt.target.closest('[data-go], [data-nav], [data-action], [data-pref-move], [data-admin-tab], [data-del-course]');
    if (!target) return;

    if (target.dataset.go || target.dataset.nav) {
      evt.preventDefault();
      banner = null;
      go(target.dataset.go || target.dataset.nav);
      return;
    }

    if (target.dataset.adminTab) {
      adminTab = target.dataset.adminTab;
      render();
      return;
    }

    if (target.dataset.prefMove) {
      movePreference(Number(target.dataset.idx), target.dataset.prefMove);
      return;
    }

    if (target.dataset.delCourse !== undefined) {
      const idx = Number(target.dataset.delCourse);
      const removed = state.courses[idx];
      if (!removed) return;
      state.courses.splice(idx, 1);
      state.allots = state.allots.filter(a => a.code !== removed.code);
      persist();
      setBanner(`Removed course ${removed.code}.`, 'info');
      render();
      return;
    }

    const action = target.dataset.action;
    if (!action) return;

    if (action === 'dismiss-msg') {
      banner = null;
      renderBanner();
    } else if (action === 'logout') {
      state.session = null;
      persist();
      setBanner('Logged out.', 'info');
      go('home');
    } else if (action === 'clear-prefs') {
      clearPreferences();
    } else if (action === 'analyse') {
      handleAnalyse();
    } else if (action === 'allot') {
      handleAllot();
    } else if (action === 'download-report') {
      const u = Store.getCurrentStudent(state);
      if (u && u.pred) {
        const fname = 'eligibility_report_' + u.name.replace(/\W+/g, '_') + '.csv';
        downloadCsv(fname, Store.buildStudentReportCsv(u));
      }
    } else if (action === 'retrain-synth') {
      customRows = null;
      trainModel(null, 'synthetic');
    } else if (action === 'download-sample-csv') {
      downloadCsv('courseallot_sample_dataset.csv', Store.buildSampleDatasetCsv(state.courses));
    } else if (action === 'export-allots') {
      downloadCsv('courseallot_allotments.csv', Store.buildAllotmentsCsv(state));
    } else if (action === 'reset-all') {
      if (window.confirm('Erase all students, courses, allotments, and trained models?')) {
        localStorage.removeItem(Store.STORAGE_KEY);
        window.location.reload();
      }
    }
  });

  document.addEventListener('submit', evt => {
    const form = evt.target;
    if (!form.dataset || !form.dataset.action) return;
    evt.preventDefault();

    const action = form.dataset.action;
    if (action === 'login') handleLogin(form);
    else if (action === 'register') handleRegister();
    else if (action === 'save-details') handleSaveDetails();
    else if (action === 'add-course') handleAddCourse();
  });

  document.addEventListener('change', evt => {
    const t = evt.target;
    if (t.id === 'csvFileInput' && t.files && t.files[0]) {
      handleCsvFile(t.files[0]);
    } else if (t.dataset && t.dataset.seatIdx !== undefined) {
      const idx = Number(t.dataset.seatIdx);
      if (state.courses[idx]) {
        state.courses[idx].seats = Math.max(0, parseInt(t.value, 10) || 0);
        persist();
        render();
      }
    }
  });

  document.addEventListener('input', evt => {
    if (evt.target && evt.target.id === 'studentSearch') {
      studentQuery = evt.target.value;
      render();
    }
  });

  document.addEventListener('dragover', evt => {
    const dz = evt.target.closest('#csvDropzone');
    if (!dz) return;
    evt.preventDefault();
    dz.classList.add('dragover');
  });

  document.addEventListener('dragleave', evt => {
    const dz = evt.target.closest('#csvDropzone');
    if (!dz) return;
    dz.classList.remove('dragover');
  });

  document.addEventListener('drop', evt => {
    const dz = evt.target.closest('#csvDropzone');
    if (!dz) return;
    evt.preventDefault();
    dz.classList.remove('dragover');
    if (!busy && evt.dataTransfer && evt.dataTransfer.files && evt.dataTransfer.files[0]) {
      handleCsvFile(evt.dataTransfer.files[0]);
    }
  });

  window.addEventListener('hashchange', () => {
    currentView = resolveInitialView();
    render();
  });

  el('navToggle').addEventListener('click', () => {
    const navEl = el('nv');
    const isOpen = navEl.classList.toggle('open');
    el('navToggle').setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });

  render();
  if (!state.model || !state.model.alt) {
    trainModel(null, 'synthetic');
  }
})(window);
