(function (root) {
  'use strict';

  const ML = typeof require !== 'undefined' ? require('./ml.js') : root.CourseAllotML;
  const STORAGE_KEY = 'ca';

  function createInitialState() {
    return {
      students: [],
      allots: [],
      courses: ML.DEFAULT_COURSES.map(([code, name]) => ({ code, name, seats: 3 })),
      model: null,
      src: 'synthetic',
      session: null
    };
  }

  function loadState(storage) {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return createInitialState();
    try {
      const raw = store.getItem ? store.getItem(STORAGE_KEY) : store[STORAGE_KEY];
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      return {
        students: Array.isArray(parsed.students) ? parsed.students : [],
        allots: Array.isArray(parsed.allots) ? parsed.allots : [],
        courses: Array.isArray(parsed.courses) ? parsed.courses : createInitialState().courses,
        model: parsed.model || null,
        src: parsed.src || 'synthetic',
        session: parsed.session || null
      };
    } catch (_) {
      return createInitialState();
    }
  }

  function saveState(state, storage) {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return { ok: true };
    try {
      const serialized = JSON.stringify(state);
      if (store.setItem) store.setItem(STORAGE_KEY, serialized);
      else store[STORAGE_KEY] = serialized;
      return { ok: true };
    } catch (_) {
      return { ok: false, error: 'Browser storage is full. Please free space or reset data.' };
    }
  }

  async function hashPassword(str) {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return typeof btoa !== 'undefined' ? btoa(str) : Buffer.from(str).toString('base64');
  }

  function getCurrentStudent(state) {
    if (!state.session || state.session.role !== 'student') return null;
    return state.students.find(s => s.id === state.session.id) || null;
  }

  function seatsLeft(state, code) {
    const course = state.courses.find(x => x.code === code);
    if (!course) return 0;
    const filled = state.allots.filter(a => a.code === code).length;
    return Math.max(0, course.seats - filled);
  }

  function seatsFilled(state, code) {
    return state.allots.filter(a => a.code === code).length;
  }

  function predictEligibility(state, student) {
    const m = state.model;
    if (!m || !m.alt) {
      return { ok: false, error: 'Model is not ready yet. Please wait a moment or ask the admin to train it.' };
    }
    if (ML.NUM.some(k => k !== 'cs' && student[k] === undefined)) {
      return { ok: false, error: 'Please save your academic details first before running eligibility analysis.' };
    }
    const useAlt = student.cs === null || student.cs === undefined;
    const activeForest = useAlt ? m.alt : m;

    const results = state.courses
      .filter(c => m.courses.includes(c.code))
      .map(c => {
        const vec = [
          ...activeForest.keep.map(i => student[ML.NUM[i]]),
          ...m.courses.map(k => +(k === c.code))
        ];
        const p = ML.pr(activeForest.trees, vec);
        return { code: c.code, p, e: p >= 0.5 ? 1 : 0 };
      })
      .sort((a, b) => b.p - a.p);

    results.forEach((r, idx) => {
      r.rank = idx + 1;
    });

    student.pred = {
      at: new Date().toLocaleString(),
      mv: m.at,
      res: results,
      noCS: useAlt
    };

    return { ok: true, results, prediction: student.pred };
  }

  function runAllotment(state, student) {
    if (!student.prefs || !student.prefs.length) {
      return { ok: false, error: 'Please save at least one course preference before running allotment.' };
    }
    const predRes = predictEligibility(state, student);
    if (!predRes.ok) return predRes;

    state.allots = state.allots.filter(a => a.id !== student.id);
    let allotted = null;

    for (const code of student.prefs) {
      const entry = predRes.results.find(r => r.code === code);
      if (entry && entry.e && seatsLeft(state, code) > 0) {
        const record = { id: student.id, code, round: 1, p: entry.p, at: new Date().toLocaleString() };
        state.allots.push(record);
        allotted = record;
        break;
      }
    }

    return { ok: true, allotted };
  }

  function parseCsvLine(line) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function parseDatasetCsv(csvText) {
    const lines = csvText
      .trim()
      .split(/\r?\n/)
      .filter(l => l.trim().length > 0)
      .map(parseCsvLine);

    if (lines.length < 2) {
      return { ok: false, error: 'CSV file is empty or missing data rows.' };
    }

    const header = lines.shift();
    const required = ['student_id', ...ML.COL, 'course', 'eligible'];
    const indices = required.map(col => header.indexOf(col));
    if (indices.includes(-1)) {
      const missing = required.filter((_, i) => indices[i] < 0);
      return { ok: false, error: 'Missing required columns: ' + missing.join(', ') };
    }

    const rows = [];
    for (let rIdx = 0; rIdx < lines.length; rIdx++) {
      const r = lines[rIdx];
      const x = indices.slice(1, 8).map(i => Number(r[i]));
      const y = Number(r[indices[9]]);
      const sid = r[indices[0]];
      const course = r[indices[8]];

      if (x.some(v => Number.isNaN(v) || v < 0 || v > 100) || ![0, 1].includes(y) || !sid || !course) {
        return {
          ok: false,
          error: `Invalid data at row ${rIdx + 2}: ${r.join(', ')}`
        };
      }
      rows.push({ sid, x, c: course, y });
    }

    if (rows.length < 50) {
      return { ok: false, error: `Dataset needs at least 50 rows (found ${rows.length}).` };
    }

    return { ok: true, rows };
  }

  function toCsvCell(val) {
    return '"' + String(val ?? '').replace(/"/g, '""') + '"';
  }

  function buildStudentReportCsv(student) {
    const header = ['Rank', 'Name', ...ML.LAB, 'Course', 'Probability', 'Eligibility'];
    const lines = [header.map(toCsvCell).join(',')];
    for (const r of student.pred.res) {
      const row = [
        r.rank,
        student.name,
        ...ML.NUM.map(k => student[k] ?? ''),
        r.code,
        (r.p * 100).toFixed(1) + '%',
        r.e ? 'Eligible' : 'Not Eligible'
      ];
      lines.push(row.map(toCsvCell).join(','));
    }
    return lines.join('\n');
  }

  function buildAllotmentsCsv(state) {
    const header = ['Student ID', 'Student Name', 'Email', 'Allotted Course', 'AI Probability', 'Round'];
    const lines = [header.map(toCsvCell).join(',')];
    for (const a of state.allots) {
      const stu = state.students.find(s => s.id === a.id);
      lines.push(
        [
          a.id,
          stu ? stu.name : a.id,
          stu ? stu.email : '',
          a.code,
          (a.p * 100).toFixed(1) + '%',
          a.round
        ]
          .map(toCsvCell)
          .join(',')
      );
    }
    return lines.join('\n');
  }

  function buildSampleDatasetCsv(courses) {
    const codes = (courses && courses.length ? courses : ML.DEFAULT_COURSES.map(([code]) => ({ code }))).map(
      c => c.code
    );
    const rows = ML.synth(codes).slice(0, Math.max(90, codes.length * 12));
    const header = ['student_id', ...ML.COL, 'course', 'eligible'];
    const lines = [header.join(',')];
    for (const r of rows) {
      lines.push([r.sid, ...r.x, r.c, r.y].map(toCsvCell).join(','));
    }
    return lines.join('\n');
  }

  const exported = {
    STORAGE_KEY,
    createInitialState,
    loadState,
    saveState,
    hashPassword,
    getCurrentStudent,
    seatsLeft,
    seatsFilled,
    predictEligibility,
    runAllotment,
    parseDatasetCsv,
    buildStudentReportCsv,
    buildAllotmentsCsv,
    buildSampleDatasetCsv
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.CourseAllotStore = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
