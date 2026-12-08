(function (root) {
  'use strict';

  const NUM = ['tenth', 'twelfth', 'math', 'physics', 'chemistry', 'cs', 'english'];
  const LAB = ['10th %', '12th %', 'Mathematics', 'Physics', 'Chemistry', 'Computer Science', 'English'];
  const COL = [
    'tenth_percentage',
    'twelfth_percentage',
    'mathematics_marks',
    'physics_marks',
    'chemistry_marks',
    'computer_science_marks',
    'english_marks'
  ];

  const DEFAULT_COURSES = [
    ['CSE', 'Computer Science and Engineering'],
    ['IT', 'Information Technology'],
    ['AI & DS', 'Artificial Intelligence and Data Science'],
    ['AI & ML', 'Artificial Intelligence and Machine Learning'],
    ['ECE', 'Electronics and Communication Engineering'],
    ['EEE', 'Electrical and Electronics Engineering'],
    ['Mechanical', 'Mechanical Engineering'],
    ['Civil', 'Civil Engineering'],
    ['Biomedical', 'Biomedical Engineering']
  ];

  /* Mulberry32 deterministic PRNG */
  function rng(seed) {
    let a = seed;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Built-in synthetic historical admissions dataset generator */
  function synth(codes) {
    const R = rng(42);
    const nz = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.2832 * R());
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));

    const P = {
      CSE: [[0.3, 0.1, 0, 0.4, 0.05, 0.15], 76],
      IT: [[0.25, 0.1, 0, 0.4, 0.1, 0.15], 72],
      'AI & DS': [[0.35, 0.05, 0, 0.4, 0.05, 0.15], 78],
      'AI & ML': [[0.35, 0.05, 0, 0.4, 0.05, 0.15], 80],
      ECE: [[0.3, 0.3, 0.05, 0.1, 0.05, 0.2], 68],
      EEE: [[0.3, 0.3, 0.1, 0.05, 0.05, 0.2], 64],
      Mechanical: [[0.3, 0.3, 0.1, 0, 0.05, 0.25], 58],
      Civil: [[0.3, 0.25, 0.1, 0, 0.1, 0.25], 55],
      Biomedical: [[0.15, 0.2, 0.3, 0.05, 0.1, 0.2], 62]
    };

    const rows = [];
    for (let i = 0; i < 600; i++) {
      const ab = 70 + 14 * nz();
      const s = [0, 0, 0, 0, 0].map(() => cl(ab + 9 * nz(), 30, 100));
      const tw = cl(s.reduce((a, b) => a + b, 0) / 5 + 3 * nz(), 35, 100);
      const x = [cl(ab + 3 + 7 * nz(), 35, 100), tw, ...s].map(v => Math.round(v * 10) / 10);

      for (const c of codes) {
        const [w, cut] = P[c] || [[0.2, 0.2, 0.2, 0.2, 0.1, 0.1], 65];
        const sc =
          w[0] * s[0] +
          w[1] * s[1] +
          w[2] * s[2] +
          w[3] * s[3] +
          w[4] * s[4] +
          w[5] * tw;
        rows.push({
          sid: 'S' + i,
          x,
          c,
          y: +(R() < 1 / (1 + Math.exp(-(sc - cut) / 5)))
        });
      }
    }
    return rows;
  }

  /* Recursive CART decision tree builder with balanced class weights */
  function build(X, Y, idx, d, W, imp, R, nn) {
    let a = 0;
    let b = 0;
    for (const i of idx) {
      if (Y[i]) a += W[1];
      else b += W[0];
    }
    const t = a + b;
    if (d >= 8 || idx.length < 8 || !a || !b) {
      return { v: a / t };
    }

    const F = X[0].length;
    const g0 = 1 - (a / t) ** 2 - (b / t) ** 2;
    let best = null;

    for (let k = 0; k < 4; k++) {
      const f = (R() * F) | 0;
      let th;
      if (f >= nn) {
        th = [0.5];
      } else {
        const s = [];
        for (let j = 0; j < 30; j++) {
          s.push(X[idx[(R() * idx.length) | 0]][f]);
        }
        s.sort((p, q) => p - q);
        th = [3, 6, 9, 12, 15, 18, 21, 24, 27].map(j => s[j]);
      }

      for (const h of th) {
        let la = 0;
        let lb = 0;
        for (const i of idx) {
          if (X[i][f] <= h) {
            if (Y[i]) la += W[1];
            else lb += W[0];
          }
        }
        const lt = la + lb;
        const rt = t - lt;
        if (!lt || !rt) continue;

        const g =
          g0 -
          (lt / t) * (1 - (la / lt) ** 2 - (lb / lt) ** 2) -
          (rt / t) * (1 - ((a - la) / rt) ** 2 - ((b - lb) / rt) ** 2);

        if (!best || g > best.g) {
          best = { f, h, g };
        }
      }
    }

    if (!best || best.g <= 0) {
      return { v: a / t };
    }

    imp[best.f] += best.g * t;
    const L = [];
    const Q = [];
    for (const i of idx) {
      (X[i][best.f] <= best.h ? L : Q).push(i);
    }
    return {
      f: best.f,
      h: best.h,
      l: build(X, Y, L, d + 1, W, imp, R, nn),
      r: build(X, Y, Q, d + 1, W, imp, R, nn)
    };
  }

  /* Predict mean probability across all trees in a forest */
  function pr(T, v) {
    let sum = 0;
    for (let i = 0; i < T.length; i++) {
      let t = T[i];
      while (t.f !== undefined) {
        t = v[t.f] <= t.h ? t.l : t.r;
      }
      sum += t.v;
    }
    return sum / T.length;
  }

  function prepareTrainingContext(rows, drop) {
    const keep = NUM.map((_, i) => i).filter(i => i !== drop);
    const nn = keep.length;
    const R = rng(42);
    const C = [...new Set(rows.map(r => r.c))];
    const vec = (x, c) => [...keep.map(i => x[i]), ...C.map(k => +(k === c))];

    const test = new Set([...new Set(rows.map(r => r.sid))].filter(() => R() < 0.2));
    const tr = rows.filter(r => !test.has(r.sid));
    const te = rows.filter(r => test.has(r.sid));

    const X = tr.map(r => vec(r.x, r.c));
    const Y = tr.map(r => r.y);
    const n = X.length;
    const n1 = Y.reduce((a, b) => a + b, 0);

    if (!n1 || n1 === n || !te.length) {
      throw new Error('Dataset needs both classes in training and test splits.');
    }

    const W = [n / (2 * (n - n1)), n / (2 * n1)];
    const imp = new Array(nn + C.length).fill(0);

    return { rows, keep, nn, R, C, vec, tr, te, X, Y, n, W, imp };
  }

  function finalizeModel(ctx, T) {
    const { rows, keep, nn, C, vec, tr, te, imp } = ctx;
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let tn = 0;

    for (const r of te) {
      const p = pr(T, vec(r.x, r.c)) >= 0.5 ? 1 : 0;
      if (r.y) {
        if (p) tp++;
        else fn++;
      } else {
        if (p) fp++;
        else tn++;
      }
    }

    const tot = imp.reduce((a, b) => a + b, 0) || 1;
    const fi = keep.map((i, j) => [LAB[i], imp[j] / tot]);
    fi.push(['Course', imp.slice(nn).reduce((a, b) => a + b, 0) / tot]);

    const pre = tp / (tp + fp || 1);
    const rec = tp / (tp + fn || 1);

    return {
      trees: T,
      keep,
      courses: C,
      at: new Date().toLocaleString(),
      n: rows.length,
      stu: new Set(rows.map(r => r.sid)).size,
      ntr: tr.length,
      nte: te.length,
      acc: (tp + tn) / te.length,
      pre,
      rec,
      f1: (2 * pre * rec) / (pre + rec || 1),
      cm: [
        [tn, fp],
        [fn, tp]
      ],
      fi: fi.sort((a, b) => b[1] - a[1])
    };
  }

  /* Synchronous Random Forest training (drop = numeric feature index to omit, e.g. 5 for CS) */
  function train(rows, drop = -1) {
    const ctx = prepareTrainingContext(rows, drop);
    const T = [];
    for (let k = 0; k < 100; k++) {
      const sample = Array.from({ length: Math.min(3000, ctx.n) }, () => (ctx.R() * ctx.n) | 0);
      T.push(build(ctx.X, ctx.Y, sample, 0, ctx.W, ctx.imp, ctx.R, ctx.nn));
    }
    return finalizeModel(ctx, T);
  }

  /* Non-blocking chunked training helper for responsive browser UI */
  function trainAsync(rows, drop, onProgress) {
    return new Promise((resolve, reject) => {
      let ctx;
      try {
        ctx = prepareTrainingContext(rows, drop);
      } catch (err) {
        reject(err);
        return;
      }
      const T = [];
      const total = 100;
      const chunk = 20;

      function step() {
        try {
          const end = Math.min(total, T.length + chunk);
          while (T.length < end) {
            const sample = Array.from({ length: Math.min(3000, ctx.n) }, () => (ctx.R() * ctx.n) | 0);
            T.push(build(ctx.X, ctx.Y, sample, 0, ctx.W, ctx.imp, ctx.R, ctx.nn));
          }
          if (onProgress) onProgress(T.length, total);
          if (T.length < total) {
            setTimeout(step, 0);
          } else {
            resolve(finalizeModel(ctx, T));
          }
        } catch (err) {
          reject(err);
        }
      }

      setTimeout(step, 0);
    });
  }

  const exported = {
    NUM,
    LAB,
    COL,
    DEFAULT_COURSES,
    rng,
    synth,
    build,
    pr,
    train,
    trainAsync
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.CourseAllotML = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
