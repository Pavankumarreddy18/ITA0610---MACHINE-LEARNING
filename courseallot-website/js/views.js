(function (root) {
  'use strict';

  const ML = root.CourseAllotML;
  const Store = root.CourseAllotStore;

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[c]);
  }

  function pct(p) {
    return (p * 100).toFixed(1) + '%';
  }

  function renderHome(ctx) {
    const { state, busy, trainStatus } = ctx;
    const m = state.model;
    const totalSeats = state.courses.reduce((s, c) => s + c.seats, 0);
    const openSeats = state.courses.reduce((s, c) => s + Store.seatsLeft(state, c.code), 0);

    return `
      <section class="card hero-card">
        <div class="hero-grid">
          <div>
            <div class="hero-badge">
              <span class="dot ${busy ? 'busy' : ''}"></span>
              ${busy ? esc(trainStatus || 'Training Random Forest model...') : (m ? 'AI Model Ready &middot; ' + pct(m.acc) + ' Test Accuracy' : 'Initializing AI Model...')}
            </div>
            <h1>Automated Course Selection &amp; Seat Allotment</h1>
            <p class="hero-lead">
              Evaluate your course eligibility with an in-browser Random Forest classifier trained on historical academic records, prioritize your preferred branches, and receive instant seat allotment.
            </p>
            <div class="hero-actions">
              ${
                state.session
                  ? `<button class="btn btn-white" data-go="${state.session.role === 'admin' ? 'admin' : 'dash'}">${state.session.role === 'admin' ? 'Open Admin Dashboard' : 'Open Student Counselling'}</button>`
                  : `<button class="btn btn-white" data-go="register">Get Started</button>
                     <button class="btn btn-ghost-light" data-go="login">Student Login</button>
                     <button class="btn btn-ghost-light" data-go="alogin">Admin Console</button>`
              }
            </div>
          </div>
          <div class="hero-stats">
            <div class="hero-stat-box">
              <div class="val">${state.courses.length}</div>
              <div class="lbl">Engineering &amp; Tech Courses</div>
            </div>
            <div class="hero-stat-box">
              <div class="val">${openSeats} / ${totalSeats}</div>
              <div class="lbl">Available Seats</div>
            </div>
            <div class="hero-stat-box">
              <div class="val">${m ? pct(m.acc) : '--'}</div>
              <div class="lbl">Holdout Test Accuracy</div>
            </div>
            <div class="hero-stat-box">
              <div class="val">100 Trees</div>
              <div class="lbl">Dual Random Forest Engine</div>
            </div>
          </div>
        </div>
      </section>

      <section class="grid-3">
        <div class="card">
          <div class="step-num">01</div>
          <h3>AI Eligibility Prediction</h3>
          <p class="muted">
            A 100-tree CART Random Forest with balanced class weights predicts eligibility across courses from your 10th, 12th, and subject marks. Leaving Computer Science blank automatically uses a dedicated no-CS forest.
          </p>
        </div>
        <div class="card">
          <div class="step-num">02</div>
          <h3>Preference Ranking</h3>
          <p class="muted">
            Order your desired branches from rank 1 upward while viewing real-time seat availability for every course in the catalog.
          </p>
        </div>
        <div class="card">
          <div class="step-num">03</div>
          <h3>Automatic Seat Allotment</h3>
          <p class="muted">
            Allotment scans your ranked preferences in order and assigns your highest-ranked course that is AI-predicted eligible and still has open seats.
          </p>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2>Live Course Catalog &amp; Seat Matrix</h2>
            <p class="small">Real-time capacity across all currently configured academic programs.</p>
          </div>
          ${!state.session ? `<button class="btn btn-outline btn-sm" data-go="register">Apply Now</button>` : ''}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Program Name</th>
                <th>Total Seats</th>
                <th>Seats Left</th>
                <th>Availability</th>
              </tr>
            </thead>
            <tbody>
              ${state.courses.map(c => {
                const left = Store.seatsLeft(state, c.code);
                const ratio = c.seats > 0 ? (left / c.seats) * 100 : 0;
                return `
                  <tr>
                    <td><strong>${esc(c.code)}</strong></td>
                    <td>${esc(c.name)}</td>
                    <td>${c.seats}</td>
                    <td><span class="pill ${left > 0 ? 'pill-ok' : 'pill-warn'}">${left} left</span></td>
                    <td style="min-width:140px"><div class="bar emerald"><i style="width:${ratio}%"></i></div></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderAuth(ctx, isAdmin) {
    return `
      <div class="card auth-wrap">
        <h2>${isAdmin ? 'Admin Console Login' : 'Student Login'}</h2>
        <p class="muted" style="margin-bottom:16px">
          ${isAdmin
            ? 'Sign in to manage the Random Forest model, training CSV dataset, course seat matrix, and allotments.'
            : 'Sign in with your Student ID and password to enter marks, rank preferences, and run allotment.'}
        </p>
        ${isAdmin ? `<div class="auth-hint">Default admin credentials: <strong>admin</strong> / <strong>Admin@12345</strong></div>` : ''}
        <form data-action="login" data-admin="${isAdmin ? '1' : '0'}">
          <div class="field">
            <label for="authId">${isAdmin ? 'Username' : 'Student ID'}</label>
            <input id="authId" type="text" required autocomplete="username" placeholder="${isAdmin ? 'admin' : 'e.g. STU202601'}">
          </div>
          <div class="field">
            <label for="authPw">Password</label>
            <input id="authPw" type="password" required autocomplete="current-password" placeholder="Enter password">
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" type="submit">Login</button>
            ${!isAdmin ? `<button class="btn btn-outline" type="button" data-go="register">Create Student Account</button>` : ''}
          </div>
        </form>
      </div>
    `;
  }

  function renderRegister() {
    return `
      <div class="card auth-wrap">
        <h2>Student Registration</h2>
        <p class="muted" style="margin-bottom:16px">Create your student profile to check course eligibility and participate in seat allotment.</p>
        <form data-action="register">
          <div class="field">
            <label for="regName">Full Name</label>
            <input id="regName" type="text" required placeholder="e.g. Ananya Sharma">
          </div>
          <div class="field">
            <label for="regId">Student ID <span class="small">(3-30 letters, digits, - or _)</span></label>
            <input id="regId" type="text" required pattern="[A-Za-z0-9_-]{3,30}" placeholder="e.g. STU2026_01">
          </div>
          <div class="field">
            <label for="regEmail">Email Address</label>
            <input id="regEmail" type="email" required placeholder="student@example.edu">
          </div>
          <div class="field">
            <label for="regPw">Password <span class="small">(minimum 8 characters)</span></label>
            <input id="regPw" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters">
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" type="submit">Register Account</button>
            <button class="btn btn-outline" type="button" data-go="login">Already registered? Login</button>
          </div>
        </form>
      </div>
    `;
  }

  function renderStudentDash(ctx) {
    const { state } = ctx;
    const u = Store.getCurrentStudent(state);
    if (!u) return '';
    const pred = u.pred;
    const allot = state.allots.find(a => a.id === u.id);
    const allottedCourse = allot ? state.courses.find(c => c.code === allot.code) : null;
    const pcmVals = [u.math, u.physics, u.chemistry].filter(v => typeof v === 'number');
    const pcmAvg = pcmVals.length === 3 ? ((pcmVals[0] + pcmVals[1] + pcmVals[2]) / 3).toFixed(1) + '%' : '--';

    return `
      <div class="card-header">
        <div>
          <h2>Student Counselling</h2>
          <p class="muted">Welcome back, <strong>${esc(u.name)}</strong> &middot; ID: <code>${esc(u.id)}</code> &middot; ${esc(u.email)}</p>
        </div>
        <div>
          ${allot
            ? `<span class="pill pill-ok">Allotted: ${esc(allot.code)}</span>`
            : `<span class="pill pill-info">Awaiting Allotment</span>`}
        </div>
      </div>

      <section class="grid-4">
        <div class="kpi-card">
          <div class="kpi-value">${u.tenth !== undefined ? esc(u.tenth) + '%' : '--'}</div>
          <div class="kpi-label">10th Percentage</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${u.twelfth !== undefined ? esc(u.twelfth) + '%' : '--'}</div>
          <div class="kpi-label">12th Percentage</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${pcmAvg}</div>
          <div class="kpi-label">PCM Average</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${u.prefs ? u.prefs.length : 0}</div>
          <div class="kpi-label">Ranked Preferences</div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h3>1. Academic Marks &amp; Course Preferences</h3>
            <p class="small">Enter marks from 0 to 100. Computer Science is optional — leaving it blank automatically selects the no-CS Random Forest.</p>
          </div>
        </div>
        <form data-action="save-details">
          <div class="grid-auto">
            ${ML.NUM.map((k, i) => `
              <div>
                <label for="mark_${k}">
                  ${ML.LAB[i]}
                  <span class="small">${i > 1 ? '(out of 100)' : 'overall %'}${k === 'cs' ? ' &middot; optional' : ''}</span>
                </label>
                <input id="mark_${k}" type="number" min="0" max="100" step="0.01" value="${u[k] ?? ''}" placeholder="${k === 'cs' ? 'Optional' : '0 - 100'}">
              </div>
            `).join('')}
          </div>

          <div style="margin-top:24px">
            <div class="card-header" style="margin-bottom:10px">
              <div>
                <h3>Course Preferences</h3>
                <p class="small">Assign unique preference ranks (1 = highest priority) or use the quick rank buttons.</p>
              </div>
              <button class="btn btn-outline btn-sm" type="button" data-action="clear-prefs">Clear Ranks</button>
            </div>
            ${state.courses.map((c, idx) => {
              const rank = u.prefs ? u.prefs.indexOf(c.code) + 1 : 0;
              const left = Store.seatsLeft(state, c.code);
              return `
                <div class="pref-row">
                  <div class="pref-left">
                    <input class="pref-input" id="pref_${idx}" type="number" min="1" value="${rank || ''}" aria-label="Preference rank for ${esc(c.code)}">
                    <div>
                      <strong>${esc(c.code)}</strong> &mdash; ${esc(c.name)}
                      <div class="small">${left} of ${c.seats} seats available</div>
                    </div>
                  </div>
                  <div class="pref-actions">
                    <button class="btn btn-outline btn-sm" type="button" data-pref-move="up" data-idx="${idx}" title="Move higher priority">&uarr;</button>
                    <button class="btn btn-outline btn-sm" type="button" data-pref-move="down" data-idx="${idx}" title="Move lower priority">&darr;</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="btn-row">
            <button class="btn btn-primary" type="submit">Save Details &amp; Preferences</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h3>2. AI Course Eligibility Analysis</h3>
            <p class="small">
              ${pred
                ? `Random Forest run on ${esc(pred.at)}${pred.noCS ? ' &mdash; Computer Science blank, so the forest trained without CS was used' : ''}`
                : 'Run the classifier to rank courses by predicted eligibility probability.'}
            </p>
          </div>
          <div class="btn-row" style="margin-top:0">
            <button class="btn btn-primary" type="button" data-action="analyse">Analyse My Eligibility</button>
            <button class="btn btn-outline" type="button" data-action="download-report" ${pred ? '' : 'disabled'}>Download Report (CSV)</button>
          </div>
        </div>

        ${
          pred
            ? `<div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Course</th>
                      <th>Probability</th>
                      <th>Confidence</th>
                      <th>Prediction</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${pred.res.map(r => `
                      <tr>
                        <td>#${r.rank}</td>
                        <td><strong>${esc(r.code)}</strong></td>
                        <td>${pct(r.p)}</td>
                        <td style="min-width:130px"><div class="bar ${r.e ? 'emerald' : ''}"><i style="width:${(r.p * 100).toFixed(1)}%"></i></div></td>
                        <td><span class="pill ${r.e ? 'pill-ok' : 'pill-no'}">${r.e ? 'Eligible' : 'Not Eligible'}</span></td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>`
            : `<p class="muted">No eligibility analysis yet. Save your academic marks above and click <strong>Analyse My Eligibility</strong>.</p>`
        }
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h3>3. Automatic Seat Allotment</h3>
            <p class="small">Assigns your highest-ranked preference that is predicted eligible and has open seats.</p>
          </div>
          <button class="btn btn-primary" type="button" data-action="allot">Run Automatic Allotment</button>
        </div>

        ${
          allot
            ? `<div class="note success">
                <strong>Seat Allotted: ${esc(allot.code)}</strong> &mdash; ${esc(allottedCourse ? allottedCourse.name : '')}
                <div class="small" style="margin-top:4px">Round ${allot.round} &middot; Predicted Probability: ${pct(allot.p)}</div>
              </div>`
            : `<div class="note">No seat allotted yet. Save your ranked preferences and click <strong>Run Automatic Allotment</strong>.</div>`
        }
      </section>
    `;
  }

  function renderAdminDash(ctx) {
    const { state, busy, trainStatus, adminTab, studentQuery } = ctx;
    const m = state.model;
    const totalSeats = state.courses.reduce((s, c) => s + c.seats, 0);
    const fillRate = totalSeats > 0 ? pct(state.allots.length / totalSeats) : '0.0%';
    const query = (studentQuery || '').trim().toLowerCase();
    const filteredStudents = state.students.filter(s => {
      if (!query) return true;
      return (
        s.name.toLowerCase().includes(query) ||
        s.id.toLowerCase().includes(query) ||
        s.email.toLowerCase().includes(query)
      );
    });

    const showModel = adminTab === 'all' || adminTab === 'model';
    const showCourses = adminTab === 'all' || adminTab === 'courses';
    const showPeople = adminTab === 'all' || adminTab === 'people';

    return `
      <div class="card-header">
        <div>
          <h2>Admin Dashboard</h2>
          <p class="muted">Monitor Random Forest performance, manage datasets, adjust course seats, and review allotments.</p>
        </div>
        <button class="btn btn-danger btn-sm" type="button" data-action="reset-all">Reset All Data</button>
      </div>

      <section class="grid-4">
        <div class="kpi-card">
          <div class="kpi-value">${state.students.length}</div>
          <div class="kpi-label">Registered Students</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${state.courses.length}</div>
          <div class="kpi-label">Configured Courses</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${state.allots.length} <span class="small">(${fillRate})</span></div>
          <div class="kpi-label">Seats Allotted</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">${m ? pct(m.acc) : '--'}</div>
          <div class="kpi-label">Model Test Accuracy</div>
        </div>
      </section>

      <div class="tabs" role="tablist">
        <button class="tab-btn ${adminTab === 'all' ? 'active' : ''}" type="button" data-admin-tab="all">All Sections</button>
        <button class="tab-btn ${adminTab === 'model' ? 'active' : ''}" type="button" data-admin-tab="model">AI Model &amp; Dataset</button>
        <button class="tab-btn ${adminTab === 'courses' ? 'active' : ''}" type="button" data-admin-tab="courses">Courses &amp; Seats</button>
        <button class="tab-btn ${adminTab === 'people' ? 'active' : ''}" type="button" data-admin-tab="people">Students &amp; Allotments</button>
      </div>

      ${showModel ? `
        <section class="card">
          <div class="card-header">
            <div>
              <h3>AI Model &mdash; Random Forest Classifier (100 CART Trees)</h3>
              <p class="small">Includes a parallel no-Computer-Science forest so applicants who omit CS marks are scored accurately.</p>
            </div>
            <div class="btn-row" style="margin-top:0">
              <button class="btn btn-primary" type="button" data-action="retrain-synth" ${busy ? 'disabled' : ''}>
                ${busy ? esc(trainStatus || 'Training...') : 'Train on Built-in Dataset'}
              </button>
              <button class="btn btn-outline" type="button" data-action="download-sample-csv">Sample CSV</button>
            </div>
          </div>

          ${
            m
              ? `
                <p class="muted">
                  Trained <strong>${esc(m.at)}</strong> on <strong>${state.src === 'synthetic' ? 'built-in synthetic dataset' : 'uploaded CSV dataset'}</strong>.
                  Records: <strong>${m.n}</strong> &middot; Unique Students: <strong>${m.stu}</strong> &middot; Train: <strong>${m.ntr}</strong> &middot; Test: <strong>${m.nte}</strong> (group-aware split by student).
                </p>

                <div class="table-wrap" style="margin:14px 0 20px">
                  <table>
                    <thead>
                      <tr><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1 Score</th></tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><strong>${pct(m.acc)}</strong></td>
                        <td>${pct(m.pre)}</td>
                        <td>${pct(m.rec)}</td>
                        <td>${pct(m.f1)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div class="split-2">
                  <div>
                    <h4>Confusion Matrix (Actual vs Predicted)</h4>
                    <table class="cm-table">
                      <thead>
                        <tr><th></th><th>Pred 0</th><th>Pred 1</th></tr>
                      </thead>
                      <tbody>
                        <tr><th>Actual 0</th><td class="cm-hit">${m.cm[0][0]}</td><td class="cm-miss">${m.cm[0][1]}</td></tr>
                        <tr><th>Actual 1</th><td class="cm-miss">${m.cm[1][0]}</td><td class="cm-hit">${m.cm[1][1]}</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div>
                    <h4>Global Feature Importance <span class="small">(model-wide; not causal, not an individual explanation)</span></h4>
                    ${m.fi.map(f => `
                      <div style="margin-bottom:8px">
                        <div style="display:flex;justify-content:space-between;font-size:0.86rem">
                          <span>${esc(f[0])}</span><strong>${pct(f[1])}</strong>
                        </div>
                        <div class="bar"><i style="width:${(f[1] * 100).toFixed(1)}%"></i></div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              `
              : `<p class="muted">${busy ? esc(trainStatus || 'Training model...') : 'No model trained yet.'}</p>`
          }

          <div class="dropzone" id="csvDropzone">
            <strong>Retrain on Your Own CSV Dataset</strong>
            <div class="small" style="margin-top:4px">
              Required columns: <code>student_id, ${ML.COL.join(', ')}, course, eligible</code> (minimum 50 rows)
            </div>
            <input type="file" id="csvFileInput" accept=".csv" ${busy ? 'disabled' : ''}>
          </div>
        </section>
      ` : ''}

      ${showCourses ? `
        <section class="card">
          <h3>Courses &amp; Seat Matrix</h3>
          <div class="table-wrap" style="margin-bottom:18px">
            <table>
              <thead>
                <tr><th>Code</th><th>Course Name</th><th>Total Seats</th><th>Filled</th><th>Left</th><th>Action</th></tr>
              </thead>
              <tbody>
                ${state.courses.map((c, idx) => {
                  const filled = Store.seatsFilled(state, c.code);
                  const left = Store.seatsLeft(state, c.code);
                  return `
                    <tr>
                      <td><strong>${esc(c.code)}</strong></td>
                      <td>${esc(c.name)}</td>
                      <td style="width:110px">
                        <input type="number" min="0" value="${c.seats}" data-seat-idx="${idx}" aria-label="Seats for ${esc(c.code)}">
                      </td>
                      <td>${filled}</td>
                      <td><span class="pill ${left > 0 ? 'pill-ok' : 'pill-warn'}">${left}</span></td>
                      <td><button class="btn btn-danger btn-sm" type="button" data-del-course="${idx}">Remove</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <form data-action="add-course">
            <h4>Add New Course</h4>
            <div class="grid-auto" style="align-items:end">
              <div>
                <label for="newCourseCode">Course Code</label>
                <input id="newCourseCode" type="text" required placeholder="e.g. Robotics">
              </div>
              <div>
                <label for="newCourseName">Full Course Name</label>
                <input id="newCourseName" type="text" required placeholder="e.g. Robotics and Automation">
              </div>
              <div>
                <label for="newCourseSeats">Seats</label>
                <input id="newCourseSeats" type="number" min="0" value="3" required>
              </div>
              <div>
                <button class="btn btn-primary" type="submit">Add Course</button>
              </div>
            </div>
            <p class="small" style="margin-top:8px">Note: A newly added course can only be predicted after it appears in the training dataset.</p>
          </form>
        </section>
      ` : ''}

      ${showPeople ? `
        <section class="card">
          <div class="card-header">
            <div>
              <h3>Registered Students (${state.students.length})</h3>
              <p class="small">Search by student name, ID, or email.</p>
            </div>
            <div style="min-width:240px">
              <input id="studentSearch" type="search" value="${esc(studentQuery || '')}" placeholder="Filter students...">
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>ID</th><th>Name</th><th>Email</th><th>10th %</th><th>12th %</th><th>Prefs</th><th>Allotment</th></tr>
              </thead>
              <tbody>
                ${filteredStudents.length
                  ? filteredStudents.map(s => {
                      const a = state.allots.find(x => x.id === s.id);
                      return `
                        <tr>
                          <td><code>${esc(s.id)}</code></td>
                          <td><strong>${esc(s.name)}</strong></td>
                          <td>${esc(s.email)}</td>
                          <td>${s.tenth ?? '-'}</td>
                          <td>${s.twelfth ?? '-'}</td>
                          <td>${s.prefs ? s.prefs.length : 0}</td>
                          <td>${a ? `<span class="pill pill-ok">${esc(a.code)}</span>` : `<span class="pill pill-no">None</span>`}</td>
                        </tr>
                      `;
                    }).join('')
                  : `<tr><td colspan="7" class="muted">No matching students found.</td></tr>`}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h3>Seat Allotments (${state.allots.length})</h3>
              <p class="small">All completed AI-assisted course seat assignments.</p>
            </div>
            <button class="btn btn-outline btn-sm" type="button" data-action="export-allots" ${state.allots.length ? '' : 'disabled'}>Export Allotments (CSV)</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Student</th><th>Course</th><th>AI Probability</th><th>Round</th></tr>
              </thead>
              <tbody>
                ${state.allots.length
                  ? state.allots.map(a => {
                      const stu = state.students.find(s => s.id === a.id);
                      return `
                        <tr>
                          <td><strong>${esc(stu ? stu.name : a.id)}</strong> <span class="small">(${esc(a.id)})</span></td>
                          <td><span class="pill pill-info">${esc(a.code)}</span></td>
                          <td>${pct(a.p)}</td>
                          <td>Round ${a.round}</td>
                        </tr>
                      `;
                    }).join('')
                  : `<tr><td colspan="4" class="muted">No allotments recorded yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </section>
      ` : ''}
    `;
  }

  root.CourseAllotViews = {
    esc,
    pct,
    renderHome,
    renderAuth,
    renderRegister,
    renderStudentDash,
    renderAdminDash
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
