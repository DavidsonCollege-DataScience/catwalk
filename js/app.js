/* CatWalk (Data Science Major Planner): app logic (no build step, no framework). */
(function () {
  "use strict";

  const D = window.DS_DATA;
  const STORE_KEY = "dsplanner.v1";
  const THEME_KEY = "dsplanner.theme";
  const FORMAT = "davidson-ds-major-roadmap";
  const SEMS = D.SEMESTERS;
  const PREREQ_LABELS = D.prereqLabels === true;
  const SEM_KEYS = SEMS.map((s) => s.key);
  const LOAD = D.RULES.typicalLoad;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const norm = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = (p = "r") => p + "-" + Math.random().toString(36).slice(2, 9);

  // ---------- Catalog index ----------
  const CATALOG = new Map();
  const ALIAS = new Map(); // normalized code -> canonical id
  D.COURSES.forEach((c) => {
    CATALOG.set(c.id, c);
    ALIAS.set(norm(c.id), c.id);
    (c.aliases || []).forEach((a) => ALIAS.set(norm(a), c.id));
  });

  // Every course id a prerequisite node mentions (groups expanded).
  function idsInNode(node, out = new Set()) {
    if (!node) return out;
    if (typeof node === "string") { out.add(ALIAS.get(norm(node)) || node); return out; }
    if (node.group) D.GROUPS[node.group].courses.forEach((c) => idsInNode(c, out));
    (node.any || node.all || []).forEach((n) => idsInNode(n, out));
    return out;
  }
  const UNLOCKS = new Map(); // id -> [ids that list it as a prerequisite]
  D.COURSES.forEach((c) => idsInNode(c.prereq).forEach((p) => {
    if (!UNLOCKS.has(p)) UNLOCKS.set(p, []);
    UNLOCKS.get(p).push(c.id);
  }));

  // ---------- Defaults ----------
  function defaultClassYear() {
    const now = new Date();
    return now.getMonth() >= 6 ? now.getFullYear() + 3 : now.getFullYear() + 2;
  }

  function blankSemesters() {
    const s = {};
    SEMS.forEach((x) => (s[x.key] = x.summer ? { on: false, abroad: false, courses: [] } : { abroad: false, courses: [] }));
    return s;
  }

  function makeRoadmap(name, template, classYear) {
    const rm = {
      id: uid(), name, classYear: classYear || defaultClassYear(),
      seniorProject: "capstone-fall", graduation: "on-time", semesters: blankSemesters(),
      customCourses: [], parked: [], notes: "", updated: Date.now(),
    };
    if (template) {
      if (template.key) { rm.template = template.key; rm.pristine = true; }
      rm.seniorProject = template.seniorProject || rm.seniorProject;
      if (template.graduation) rm.graduation = template.graduation;
      rm.customCourses = (template.customCourses || []).map((c) => ({ prereq: [], note: "", ...JSON.parse(JSON.stringify(c)) }));
      Object.entries(template.semesters || {}).forEach(([k, list]) => { if (rm.semesters[k]) rm.semesters[k].courses = list.slice(); });
      (template.abroad || []).forEach((k) => { if (rm.semesters[k]) rm.semesters[k].abroad = true; });
    }
    return rm;
  }

  // ---------- Persistence ----------
  let store;
  function loadStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY));
      if (raw && Array.isArray(raw.roadmaps) && raw.roadmaps.length) {
        raw.roadmaps = raw.roadmaps.map((r) => normalizeRoadmap(r, r.id)).filter(Boolean);
        if (raw.roadmaps.length) {
          // Rebuild unedited sample roadmaps from the current sample definitions.
          raw.roadmaps = raw.roadmaps.map((r) => {
            const t = r.pristine && D.TEMPLATES.find((x) => x.key === r.template);
            if (!t) return r;
            const fresh = makeRoadmap(r.name, t, r.classYear);
            fresh.id = r.id;
            return fresh;
          });
          if (!raw.roadmaps.some((r) => r.id === raw.activeId)) raw.activeId = raw.roadmaps[0].id;
          return raw;
        }
      }
    } catch (e) { /* fall through to a fresh store */ }
    const samples = D.TEMPLATES.map((t) => makeRoadmap(t.name, t));
    const mine = makeRoadmap("My roadmap");
    return { activeId: samples[0] ? samples[0].id : mine.id, roadmaps: [mine, ...samples] };
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
    catch (e) { toast("Couldn't save to this browser's storage. Export your roadmap to keep it.", true); }
  }
  const active = () => store.roadmaps.find((r) => r.id === store.activeId);

  // Validate and clean a roadmap object (from storage or an imported file).
  function normalizeRoadmap(obj, keepId) {
    if (!obj || typeof obj !== "object" || !obj.semesters || typeof obj.semesters !== "object") return null;
    const rm = makeRoadmap(String(obj.name || "Imported roadmap").slice(0, 80), null, Number(obj.classYear) || defaultClassYear());
    if (keepId) rm.id = keepId;
    rm.seniorProject = D.SENIOR_PROJECTS[obj.seniorProject] ? obj.seniorProject : "none";
    rm.notes = typeof obj.notes === "string" ? obj.notes : "";
    rm.updated = Number(obj.updated) || Date.now();
    // Only stored roadmaps can stay "pristine" samples; imports and copies never are.
    if (keepId && typeof obj.template === "string") { rm.template = obj.template; rm.pristine = obj.pristine === true; }
    if (keepId && typeof obj.copiedFrom === "string") rm.copiedFrom = obj.copiedFrom;
    const cats = Object.keys(D.CATEGORIES);
    const idMap = new Map();
    rm.customCourses = (Array.isArray(obj.customCourses) ? obj.customCourses : []).filter((c) => c && c.id).map((c) => ({
      id: (() => { const nid = String(c.id).startsWith("X-") ? String(c.id) : "X-" + norm(c.id).toLowerCase(); idMap.set(String(c.id), nid); return nid; })(),
      code: String(c.code || c.id).slice(0, 24),
      title: String(c.title || "Custom course").slice(0, 120),
      cat: cats.includes(c.cat) ? c.cat : "domain",
      prereq: (Array.isArray(c.prereq) ? c.prereq : []).map(String).slice(0, 10),
      note: typeof c.note === "string" ? c.note.slice(0, 500) : "",
    }));
    const customIds = new Set(rm.customCourses.map((c) => c.id));
    const seen = new Set();
    const take = (list, into) => (Array.isArray(list) ? list : []).forEach((raw) => {
      let id = ALIAS.get(norm(raw)) || idMap.get(String(raw)) || null;
      if (!id) {
        // Unknown course code: keep it as a custom course rather than dropping it.
        id = "X-" + norm(raw).toLowerCase();
        if (!customIds.has(id)) {
          rm.customCourses.push({ id, code: String(raw).slice(0, 24), title: "(not in planner catalog)", cat: "domain", prereq: [], note: "" });
          customIds.add(id);
        }
      }
      if (!seen.has(id)) { seen.add(id); into.push(id); }
    });
    SEM_KEYS.forEach((k) => {
      const src = obj.semesters[k];
      if (!src) return;
      rm.semesters[k].abroad = !!src.abroad && k !== "prior" && !isSummer(k);
      take(src.courses, rm.semesters[k].courses);
      if (isSummer(k)) rm.semesters[k].on = !!src.on || rm.semesters[k].courses.length > 0;
    });
    take(obj.parked, rm.parked);
    rm.graduation = GRAD[obj.graduation] ? obj.graduation : "on-time";
    // A file with courses after its graduation semester (edited by hand) keeps them: plan on time.
    if (SEM_KEYS.some((k, i) => i > lastIdx(rm) && rm.semesters[k].courses.length)) rm.graduation = "on-time";
    SEM_KEYS.forEach((k, i) => {
      const s = rm.semesters[k];
      if (i > lastIdx(rm) && isSummer(k)) s.on = false;
      if (i > lastIdx(rm) || noAbroad(rm, k)) s.abroad = false;
    });
    return rm;
  }

  function exportObject(rm) {
    const semesters = {};
    SEM_KEYS.forEach((k) => {
      if (!inPlan(rm, k)) return; // after graduation
      if (isSummer(k) && !rm.semesters[k].on) return; // optional summer terms only when used
      semesters[k] = { label: semLabel(k), term: termLabel(rm, k), abroad: rm.semesters[k].abroad, courses: rm.semesters[k].courses.slice() };
      if (isSummer(k)) { semesters[k].on = true; delete semesters[k].abroad; }
    });
    return {
      format: FORMAT, version: 1, exported: new Date().toISOString(),
      name: rm.name, classYear: rm.classYear, graduation: gradOf(rm), seniorProject: rm.seniorProject,
      semesters, ...(rm.parked.length ? { parked: rm.parked.slice() } : {}), customCourses: rm.customCourses, notes: rm.notes,
    };
  }

  // ---------- Course lookup ----------
  function getCourse(id, rm = active()) {
    if (CATALOG.has(id)) return CATALOG.get(id);
    const c = rm.customCourses.find((x) => x.id === id);
    if (!c) return null;
    return { id: c.id, code: c.code, title: c.title, cat: c.cat, custom: true, note: c.note,
      prereq: c.prereq && c.prereq.length ? { all: c.prereq } : null, desc: c.note };
  }
  const codeOf = (c) => (c ? c.code || c.id : "?");
  const catsOf = (c) => [c.cat, ...(c.also || [])];
  const hue = (cat) => "hue-" + (D.CATEGORIES[cat] || D.CATEGORIES.domain).hue;
  const semLabel = (k) => (k === "parked" ? "Parking lot" : SEMS.find((s) => s.key === k).label);
  const isSummer = (k) => !!(SEMS.find((s) => s.key === k) || {}).summer;
  // ---------- Graduation timing ----------
  const GRAD = D.GRADUATION;
  const gradOf = (rm) => (GRAD[rm.graduation] ? rm.graduation : "on-time");
  const lastIdx = (rm) => SEM_KEYS.indexOf(GRAD[gradOf(rm)].last);
  const inPlan = (rm, k) => SEM_KEYS.indexOf(k) <= lastIdx(rm);
  const gradDate = (rm, g = gradOf(rm)) => `${GRAD[g].month} ${rm.classYear + GRAD[g].yearOffset}`;
  // Fall/spring semesters from declaring through graduation, in order.
  const regularKeys = (rm) => SEM_KEYS.filter((k, i) => i > 0 && i <= lastIdx(rm) && !isSummer(k));
  // Study abroad policy: never in the final semester; the one before needs advance approval.
  const noAbroad = (rm, k) => k === SEM_KEYS[lastIdx(rm)];
  const abroadApproval = (rm, k) => { const r = regularKeys(rm); return r.length > 1 && k === r[r.length - 2]; };
  const ABROAD_POLICY = "https://educationabroad.davidson.edu/index.cfm?FuseAction=Abroad.ViewLink&Parent_ID=0&Link_ID=86BC469D-26B9-58D3-F5A7E43066CEC1BA";
  const isTransfer = (c) => !!c && !!c.custom && c.cat === "transfer";
  // Can this course go in this term? Summer terms must be switched on and take transfer credit only.
  // The parking lot holds courses that aren't scheduled yet (e.g., after choosing to graduate early).
  const PARK = "parked";
  const isParked = (id, rm = active()) => rm.parked.includes(id);
  function canPlace(rm, id, k) {
    if (k === PARK) return true;
    if (!inPlan(rm, k)) return false; // after graduation
    if (!isSummer(k)) return true;
    return !!rm.semesters[k].on && isTransfer(getCourse(id, rm));
  }
  // Offering history from js/schedule.js (generated from the public course schedule API).
  const SCHED = window.DS_SCHEDULE || null;
  const schedOf = (c) => (SCHED && c && !c.custom ? SCHED.courses[c.id] || null : null);
  const notRecent = (c) => !!SCHED && !!c && !c.custom && CATALOG.has(c.id) && !SCHED.courses[c.id];
  // Catalog wording worth showing (ignores a bare "(Fall)"/"(Spring)" note).
  const meaningfulText = (t) => !!t && !!t.replace(/\((Fall|Spring)\)/g, "").trim();
  function termLabel(rm, k) {
    const s = SEMS.find((x) => x.key === k);
    return s.prior ? s.sub : `${s.term} ${rm.classYear + s.yearOffset}`;
  }
  function placementOf(id, rm = active()) {
    for (let i = 0; i < SEM_KEYS.length; i++) if (rm.semesters[SEM_KEYS[i]].courses.includes(id)) return i;
    return -1;
  }
  // Senior project cards, each placed in a semester that fits the graduation timing.
  function projectCards(rm, key = rm.seniorProject) {
    const regs = regularKeys(rm);
    const pick = (when) => when === "last" ? regs[regs.length - 1]
      : when === "secondLast" ? regs[regs.length - 2]
      : [...regs].reverse().find((k) => SEMS.find((s) => s.key === k).term === when);
    return (D.SENIOR_PROJECTS[key] || D.SENIOR_PROJECTS.none).cards
      .map((c) => ({ ...c, sem: pick(c.when) })).filter((c) => c.sem);
  }
  // A thesis spans the last two semesters, which aren't always fall + spring when graduating early.
  function projectLabel(rm, key = rm.seniorProject) {
    const sp = D.SENIOR_PROJECTS[key] || D.SENIOR_PROJECTS.none;
    if (key !== "thesis") return sp.label;
    return `Thesis (${projectCards(rm, key).map((p) => SEMS.find((s) => s.key === p.sem).term.toLowerCase()).join(" + ")})`;
  }
  // CIS guidance on timing: warnings, not rules.
  function projectAdvice(rm, key = rm.seniorProject) {
    const g = gradOf(rm);
    if (key === "capstone-spring" && g === "on-time") return "CIS strongly recommends completing the capstone in the fall of senior year.";
    if (key === "capstone-fall" && g === "early-2") return "A capstone in junior fall is unusual. Students graduating a year early have done it in junior spring. Check with CIS.";
    if (key === "thesis" && g !== "on-time") return "Students graduating early generally do a one-semester capstone, not a two-semester thesis. Check with CIS and your advisers.";
    return null;
  }
  const loadOf = (rm, k) => rm.semesters[k].courses.length + projectCards(rm).filter((p) => p.sem === k).length;

  // ---------- Prerequisite evaluation ----------
  function placedIndex(rm, exclude) {
    const byKey = new Map();
    SEM_KEYS.forEach((k, idx) => rm.semesters[k].courses.forEach((id) => {
      if (id === exclude) return;
      const c = getCourse(id, rm);
      if (!c) return;
      const keys = [id, ...(c.aliases || [])];
      if (c.custom) keys.push(c.code);
      keys.forEach((key) => { if (!byKey.has(norm(key))) byKey.set(norm(key), { id, idx }); });
    }));
    return byKey;
  }

  function evalNode(node, idx, P, inheritedSoft) {
    const soft = !!inheritedSoft || !!(node && node.soft);
    if (typeof node === "string") {
      const p = P.get(norm(node));
      const id = p ? p.id : ALIAS.get(norm(node)) || node;
      return { type: "leaf", id, code: CATALOG.has(id) ? id : node, ok: !!p && p.idx < idx, late: !!p && p.idx >= idx, soft };
    }
    if (node.group) {
      const g = D.GROUPS[node.group];
      const items = g.courses.map((c) => evalNode(c, idx, P, soft));
      return { type: "any", label: node.label || g.label, short: node.short || g.short, items, ok: items.some((i) => i.ok), soft };
    }
    if (node.any) {
      const items = node.any.map((n) => evalNode(n, idx, P, soft));
      return { type: "any", label: node.label, short: node.short, items, ok: items.some((i) => i.ok), soft };
    }
    const items = (node.all || []).map((n) => evalNode(n, idx, P, soft));
    return { type: "all", items, ok: items.every((i) => i.ok), soft };
  }

  // Walk an evaluated tree: edges for satisfied requirements, messages for missing ones.
  function collect(r, out) {
    if (r.ok) {
      if (r.type === "leaf") out.edges.push({ from: r.id, soft: r.soft });
      else if (r.type === "any") collect(r.items.find((i) => i.ok), out);
      else r.items.forEach((i) => collect(i, out));
      return;
    }
    if (r.type === "all") { r.items.forEach((i) => collect(i, out)); return; }
    (r.soft ? out.soft : out.missing).push(r);
  }

  function describe(r, top = true) {
    if (r.type === "leaf") return r.code + (r.late ? " (planned too late)" : "");
    if (r.type === "any") {
      if (r.short) return r.short;
      const s = r.items.map((i) => describe(i, false)).join(" or ");
      return top ? s : `(${s})`;
    }
    return r.items.map((i) => describe(i, false)).join(" + ");
  }

  function summarize(node, top = true) {
    if (!node) return "";
    if (typeof node === "string") return node;
    let s;
    if (node.short) s = node.short;
    else if (node.group) s = D.GROUPS[node.group].short;
    else if (node.any) { s = node.any.map((n) => summarize(n, false)).join(" or "); if (!top && node.any.length > 1) s = `(${s})`; }
    else s = node.all.map((n) => summarize(n, false)).join(" + ");
    return node.soft ? `${s} (rec.)` : s;
  }

  // ---------- Analysis of a whole roadmap ----------
  function analyze(rm) {
    const P = placedIndex(rm);
    const cards = new Map();
    const issues = [];
    const issueKeys = new Set();
    const addIssue = (level, msg, id, key) => {
      if (key && issueKeys.has(key)) return;
      if (key) issueKeys.add(key);
      issues.push({ level, msg, id });
    };
    const edges = [];

    SEM_KEYS.forEach((k, idx) => {
      const sem = rm.semesters[k];
      sem.courses.forEach((id) => {
        const c = getCourse(id, rm);
        const info = { idx, errors: [], warnings: [] };
        cards.set(id, info);
        if (!c) return;
        if (idx > 0 && c.prereq) {
          const out = { edges: [], missing: [], soft: [] };
          collect(evalNode(c.prereq, idx, P), out);
          out.edges.forEach((e) => edges.push({ from: e.from, to: id, soft: e.soft }));
          out.missing.forEach((m) => {
            info.errors.push("Needs " + describe(m));
            addIssue("err", `<b>${esc(codeOf(c))}</b> needs ${esc(describe(m))} in an earlier semester.`, id);
          });
          out.soft.forEach((m) => {
            info.warnings.push("Rec: " + describe(m));
            addIssue("warn", `<b>${esc(codeOf(c))}</b>: ${esc(describe(m))} is recommended beforehand.`, id);
          });
        }
        (c.exclusive || []).forEach((x) => {
          if (placementOf(x, rm) >= 0) {
            info.warnings.push("Conflicts with " + x);
            addIssue("warn", `You can't take both <b>${esc(codeOf(c))}</b> and <b>${esc(x)}</b>. Keep one.`, id, [c.id, x].sort().join("|"));
          }
        });
        (c.closedTo || []).forEach((x) => {
          const xi = placementOf(x, rm);
          if (xi >= 0 && (xi < idx || (xi === idx && idx > 0))) {
            info.warnings.push("Closed: has " + x);
            addIssue("warn", `<b>${esc(codeOf(c))}</b> is closed to students who already have credit for <b>${esc(x)}</b>.`, id);
          }
        });
        if (c.steerTo && idx > 0) {
          info.warnings.push("Take " + c.steerTo + " instead");
          addIssue("warn", `<b>${esc(codeOf(c))}</b> counts toward the major only if you've already taken it. Plan <b>${esc(c.steerTo)}</b> instead.`, id);
        }
        if (isSummer(k) && !isTransfer(c)) {
          info.errors.unshift("Summer: transfer only");
          addIssue("err", `<b>${esc(codeOf(c))}</b> is in a summer term, which takes transfer credit only. Move it, or add it with <b>+ Custom</b> as a transfer course.`, id);
        }
        if (sem.abroad && c.cat !== "transfer") {
          info.warnings.push("Abroad semester");
          addIssue("warn", `<b>${esc(codeOf(c))}</b> is a Davidson course in a study-abroad semester. Use a transfer course card instead.`, id);
        }
      });
      if (sem.abroad && abroadApproval(rm, k)) {
        addIssue("warn", `Studying abroad in <b>${esc(semLabel(k))}</b> needs advance approval and is allowed only in specific circumstances. Talk with Education Abroad and your advisers first. <a href="${ABROAD_POLICY}" target="_blank" rel="noopener">Policy</a>`, null, "abroad-approval-" + k);
      }
      if (k !== "prior" && !isSummer(k) && loadOf(rm, k) > LOAD) {
        addIssue("warn", `${semLabel(k)} has ${loadOf(rm, k)} major courses. The usual full load is ${LOAD} courses in total.`, null);
      }
    });

    // Senior project
    projectCards(rm).forEach((p) => {
      if (rm.semesters[p.sem].abroad) addIssue("err", `${esc(p.code)} ${esc(p.title)} meets weekly on campus, but ${semLabel(p.sem)} is marked as study abroad.`, null, "proj-" + p.sem);
    });
    const advice = projectAdvice(rm);
    if (advice) addIssue("warn", esc(advice), null);

    if (rm.parked.length) {
      const n = rm.parked.length;
      addIssue("warn", `${n} course${n === 1 ? " is" : "s are"} in the parking lot. Drag ${n === 1 ? "it" : "them"} into a semester, or remove ${n === 1 ? "it" : "them"}. Parked courses don't count toward the major.`, null);
    }

    let majorCount = 0;
    SEM_KEYS.forEach((k) => rm.semesters[k].courses.forEach((id) => { const c = getCourse(id, rm); if (c && !c.prereqOnly) majorCount++; }));
    majorCount += projectCards(rm).length;
    const checklist = buildChecklist(rm, P, majorCount);

    const errCount = issues.filter((i) => i.level === "err").length;
    const warnCount = issues.length - errCount;
    const checkItems = checklist.flatMap((s) => s.items);
    return { P, cards, edges, issues, checklist, majorCount, errCount, warnCount,
      checkDone: checkItems.filter((i) => i.status === "done").length, checkTotal: checkItems.length };
  }

  function buildChecklist(rm, P, majorCount) {
    const placedList = [];
    SEM_KEYS.forEach((k, idx) => rm.semesters[k].courses.forEach((id) => placedList.push({ id, idx, c: getCourse(id, rm) })));
    const findAny = (ids) => placedList.filter((p) => ids.includes(p.id)).sort((a, b) => a.idx - b.idx)[0];
    const sections = [];

    sections.push({
      title: "Major prerequisites", sub: "Required before or early in the major; not counted toward it.",
      items: D.RULES.prerequisites.map((r) => {
        const p = findAny(r.any);
        if (!p) return { status: "err", label: r.label, detail: `Add ${r.hint}.` };
        if (p.idx === 0) return { status: "done", label: r.label, detail: `${codeOf(p.c)} completed.` };
        if (p.idx === 1) return { status: "done", label: r.label, detail: `${codeOf(p.c)} planned for ${termLabel(rm, SEM_KEYS[1])}.` };
        return { status: "warn", label: r.label, detail: `${codeOf(p.c)} is planned late (${semLabel(SEM_KEYS[p.idx])}). Finish it early; later courses depend on it.` };
      }),
    });

    const min = D.RULES.minCourses;
    sections.push({
      title: "Course count", sub: "Major prerequisites don't count; the capstone or thesis does.",
      items: [majorCount >= min
        ? { status: "done", label: `At least ${min} courses toward the major`, detail: `${majorCount} planned or completed.` }
        : { status: "err", label: `At least ${min} courses toward the major`, detail: `${majorCount} so far; add ${min - majorCount} more.` }],
    });

    sections.push({
      title: "Core requirements",
      items: D.RULES.core.map((r) => {
        const p = findAny(r.any);
        if (p) return { status: "done", label: r.label, detail: `${codeOf(p.c)} ${p.idx === 0 ? "completed" : "in " + semLabel(SEM_KEYS[p.idx])}.` };
        const alt = r.acceptedIfCompleted && findAny(r.acceptedIfCompleted);
        if (alt && alt.idx === 0) return { status: "done", label: r.label, detail: `${codeOf(alt.c)} completed; accepted in place of ${r.hint}.` };
        if (alt) return { status: "warn", label: r.label, detail: `${codeOf(alt.c)} counts only if you've already taken it. Plan ${r.hint} instead.` };
        return { status: "err", label: r.label, detail: `Required: add ${r.hint}.` };
      }),
    });

    if ((D.RULES.strongly || []).length) sections.push({
      title: "Strongly recommended",
      items: D.RULES.strongly.map((r) => {
        const p = findAny(r.any);
        return p ? { status: "done", label: r.label, detail: `${codeOf(p.c)} in ${semLabel(SEM_KEYS[p.idx])}.` }
                 : { status: "warn", label: r.label, detail: `Not yet planned: ${r.hint}.` };
      }),
    });

    const sp = rm.seniorProject;
    const early = gradOf(rm) !== "on-time";
    const advice = projectAdvice(rm, sp);
    const where = projectCards(rm, sp).map((p) => `${p.code} in ${semLabel(p.sem)}`).join(", ");
    sections.push({
      title: "Senior capstone or thesis", sub: "Required of all CIS majors.",
      items: [
        sp === "none" ? { status: "err", label: "Choose a capstone or thesis", detail: early
            ? "Capstone: one semester, usually your final semester. Students graduating early generally don't do a thesis."
            : "Capstone: one semester (fall strongly recommended). Thesis: fall + spring." }
        : { status: advice ? "warn" : "done", label: projectLabel(rm, sp), detail: `${where}.${advice ? " " + advice : ""}` },
      ],
    });

    sections.push({
      title: "Suggested breadth", sub: "Unofficial guidance for a well-rounded plan; discuss with your advisers.",
      items: D.RULES.breadth.map((r) => {
        const hits = placedList.filter((p) => p.c && (r.any ? r.any.includes(p.id) : catsOf(p.c).some((x) => r.cats.includes(x))));
        const need = r.min || 1;
        const codes = hits.map((h) => codeOf(h.c)).join(", ");
        if (hits.length >= need) return { status: "done", label: r.label, detail: codes };
        return { status: "todo", label: r.label, detail: hits.length ? `${codes} (${hits.length} of ${need})` : r.hint || "e.g., " + (r.any || []).slice(0, 4).join(", ") };
      }),
    });
    return sections;
  }

  // ---------- UI state ----------
  let analysis = null;
  let selectedId = null;
  let filters = { q: "", cat: null };
  let drag = null; // { kind: "add"|"move", id }
  let pendingFocus = null;

  function commit(opts = {}) {
    const rm = active();
    rm.updated = Date.now();
    rm.pristine = false;
    save();
    render(opts);
  }

  // ---------- Rendering ----------
  function render() {
    const rm = active();
    analysis = analyze(rm);
    renderRoadmapSelect();
    renderSettings(rm);
    renderCatalog(rm);
    renderBoard(rm);
    renderChecklist(rm);
    renderDetails(rm);
    if (dock.h == null && !dock.collapsed) applyDock();
    const notes = $("#notes");
    if (document.activeElement !== notes) notes.value = rm.notes || "";
    requestAnimationFrame(drawEdges);
  }

  function renderRoadmapSelect() {
    const sel = $("#roadmapSelect");
    sel.innerHTML = store.roadmaps.map((r) => `<option value="${esc(r.id)}"${r.id === store.activeId ? " selected" : ""}>${esc(r.name)}</option>`).join("");
  }

  function renderSettings(rm) {
    const cy = $("#classYear");
    const base = defaultClassYear();
    const years = new Set([base - 1, base, base + 1, base + 2, base + 3, rm.classYear]);
    cy.innerHTML = [...years].sort().map((y) => `<option${y === rm.classYear ? " selected" : ""}>${y}</option>`).join("");

    const gsel = $("#graduation");
    gsel.innerHTML = Object.entries(GRAD).map(([k, v]) =>
      `<option value="${k}"${gradOf(rm) === k ? " selected" : ""} title="Graduate ${esc(gradDate(rm, k))}">${esc(v.label)}</option>`).join("");
    gsel.title = `Graduating ${gradDate(rm)}`;

    $("#seniorProject").innerHTML = Object.keys(D.SENIOR_PROJECTS).map((k) => {
      const advice = projectAdvice(rm, k);
      const where = projectCards(rm, k).map((p) => semLabel(p.sem)).join(" + ");
      return `<button type="button" role="radio" data-sp="${k}" aria-checked="${rm.seniorProject === k}"${where ? ` title="${esc(where)}"` : ""}>${k === "thesis" ? esc(projectLabel(rm, k)).replace(/^Thesis /, 'Thesis<span class="sp-long"> ') + "</span>" : esc(projectLabel(rm, k))}${advice ? `<span class="warn-dot" title="${esc(advice)}">•</span>` : ""}</button>`;
    }).join("");

    const a = analysis;
    $("#stats").innerHTML = `
      <span class="stat ${a.majorCount >= D.RULES.minCourses ? "ok" : ""}" data-open-checklist title="Courses counted toward the major (excludes major prerequisites; includes capstone/thesis). Minimum ${D.RULES.minCourses}."><b>${a.majorCount}/${D.RULES.minCourses}</b> courses<span class="stat-long"> toward major</span></span>
      <span class="stat ${a.errCount ? "err" : "ok"}" data-open-checklist title="Missing prerequisites and conflicts"><b>${a.errCount}</b> ${a.errCount === 1 ? "problem" : "problems"}</span>
      <span class="stat ${a.warnCount ? "warn" : ""}" data-open-checklist><b>${a.warnCount}</b> ${a.warnCount === 1 ? "warning" : "warnings"}</span>
      <span class="stat ${a.checkDone === a.checkTotal ? "ok" : ""}" data-open-checklist title="Checklist items complete (each item counts once, however many courses satisfy it)"><b>${a.checkDone}/${a.checkTotal}</b> checklist items</span>`;
    const n = a.errCount + a.warnCount;
    $('.tab[data-tab="checklist"]').innerHTML = "Checklist" + (n
      ? `<span class="count${a.errCount ? "" : " warn"}" title="${a.errCount} problems, ${a.warnCount} warnings">${n}</span>` : "");
  }

  function renderCatalog(rm) {
    const chips = $("#catFilters");
    if (!chips.childElementCount) {
      chips.innerHTML = `<button class="chip active" data-cat="">All</button><button class="chip hue-indigo" data-cat="core" title="Core requirements of the major">Core</button>${PREREQ_LABELS ? `<button class="chip hue-slate" data-cat="prereq" title="Major prerequisites and preparatory courses (not counted toward the major)">Prereq</button>` : ""}` + Object.entries(D.CATEGORIES)
        .filter(([k]) => k !== "project")
        .map(([k, v]) => `<button class="chip ${hue(k)}" data-cat="${k}" title="${esc(v.label)}">${esc(v.short || v.label)}</button>`).join("");
    }
    $$(".chip", chips).forEach((ch) => ch.classList.toggle("active", (ch.dataset.cat || null) === filters.cat));

    const q = filters.q.trim().toLowerCase();
    const qn = norm(q);
    const match = (c) => {
      if (filters.cat === "core" ? !c.core : filters.cat === "prereq" ? !c.prereqOnly : filters.cat && !catsOf(c).includes(filters.cat)) return false;
      if (!q) return true;
      const hay = [c.id, c.code, ...(c.aliases || []), c.title, c.desc, D.CATEGORIES[c.cat]?.label, c.core ? "core requirement" : "", c.prereqOnly ? "major prerequisite" : ""].join(" ").toLowerCase();
      return hay.includes(q) || (qn && [c.id, c.code, ...(c.aliases || [])].some((x) => x && norm(x).includes(qn)));
    };
    const custom = rm.customCourses.map((c) => getCourse(c.id, rm)).filter(match);
    let html = `<li class="cat-hint">Drag a course onto a semester, or press <b>+</b> to place it in the earliest semester where its prerequisites are met.<br><span class="opinion-inline">${esc(D.opinionNote)}</span></li>`;
    if (custom.length) html += `<li class="cat-heading">Your custom courses</li>` + custom.map((c) => catalogItem(c, rm)).join("");
    // Core requirements are pinned first; each tile keeps its own category color.
    const core = D.COURSES.filter((c) => c.core && match(c));
    if (core.length) html += `<li class="cat-heading">Core requirements</li>` + core.map((c) => catalogItem(c, rm)).join("");
    Object.keys(D.CATEGORIES).forEach((cat) => {
      const list = D.COURSES.filter((c) => c.cat === cat && !c.core && match(c));
      if (list.length) html += `<li class="cat-heading">${esc(D.CATEGORIES[cat].label)}</li>` + list.map((c) => catalogItem(c, rm)).join("");
    });
    if (!html.includes("cat-item")) html = `<li class="cat-hint">No courses match. Use <b>+ Custom</b> to add one.</li>`;
    $("#catalogList").innerHTML = html;
  }

  function catalogItem(c, rm) {
    const placed = placementOf(c.id, rm) >= 0;
    const parked = !placed && isParked(c.id, rm);
    const pre = c.prereq ? "Prereq: " + summarize(c.prereq) : c.checkCatalog ? "Prereqs: check catalog"
      : c.custom ? (c.cat === "transfer" ? "Transfer credit" : "Custom course")
      : meaningfulText(c.prereqText) ? "Restrictions: see details" : "No prerequisites";
    const aka = c.aliases && c.aliases.length ? ` <span style="font-weight:500;color:var(--text-3)">/ ${esc(c.aliases.join(" / "))}</span>` : "";
    return `<li class="cat-item ${hue(c.cat)}${placed ? " placed" : ""}" draggable="true" data-id="${esc(c.id)}" tabindex="0" title="${esc(`${codeOf(c)}: ${c.title}\n${pre}\n${placed ? "Already in your plan. Drag to move it." : parked ? "In your parking lot. Press + to schedule it." : "Drag onto a semester"}`)}">
      <span class="code"><span class="cc">${esc(codeOf(c))}${aka}</span>${c.core ? ` <span class="tag-core hue-indigo">Core</span>` : ""}${PREREQ_LABELS && c.prereqOnly ? ` <span class="tag-core hue-slate" title="Major prerequisite: doesn't count toward the 10-course minimum">Prereq</span>` : ""}</span>
      <span class="title">${esc(c.title)}</span>
      <span class="pre">${esc(pre)}${notRecent(c) ? ` · <span class="stale" title="Not on the course schedule ${esc(SCHED.firstTerm)} – ${esc(SCHED.lastTerm)}">not offered recently</span>` : ""}</span>
      <button class="add" data-add="${esc(c.id)}" title="${placed ? "Show in plan" : "Add to the earliest semester that works"}" aria-label="Add ${esc(codeOf(c))}">${placed ? "→" : "+"}</button>
    </li>`;
  }

  const SUN = `<svg class="sun" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></g></svg>`;
  function renderBoard(rm) {
    const board = $("#board");
    $$(".column", board).forEach((el) => el.remove());
    const frag = document.createDocumentFragment();
    const shown = SEMS.filter((s) => inPlan(rm, s.key) && (!s.summer || rm.semesters[s.key].on));
    const parking = rm.parked.length > 0;
    // Summer columns are narrower; the CSS uses these counts for the board's minimum width.
    board.style.gridTemplateColumns = shown.map((s) => s.summer ? "minmax(var(--sum-min), .72fr)" : "minmax(var(--col-min), 1fr)").join(" ")
      + (parking ? " minmax(var(--col-min), 1fr)" : "");
    board.style.setProperty("--n-reg", shown.filter((s) => !s.summer).length + (parking ? 1 : 0));
    board.style.setProperty("--n-sum", shown.filter((s) => s.summer).length);
    board.classList.toggle("has-summer", shown.some((s) => s.summer));
    shown.forEach((s) => {
      const sem = rm.semesters[s.key];
      const col = document.createElement("div");
      if (s.summer) {
        col.className = "column summer";
        col.dataset.sem = s.key;
        col.innerHTML = `
        <div class="col-head">
          <div class="col-title"><h3 title="${esc(s.label)}">${SUN}${esc(s.short)}</h3><button class="icon-x" data-summer-off="${s.key}" title="Remove this summer term" aria-label="Remove ${esc(s.label)}">×</button></div>
          <div class="col-sub"><span>${rm.classYear + s.yearOffset}</span><span class="summer-tag" title="Only transfer courses can go in a summer term">Transfer only</span></div>
        </div>
        <div class="col-body">
          ${sem.courses.map((id) => cardHtml(id, rm)).join("")}
          ${!sem.courses.length ? `<div class="col-empty">Summer courses taken elsewhere for transfer credit</div>` : ""}
          <button type="button" class="add-summer" data-summer-add="${s.key}">+ Transfer course</button>
        </div>`;
        frag.appendChild(col);
        return;
      }
      const summerAfter = SEMS.find((x) => x.summer && x.after === s.key && !rm.semesters[x.key].on && inPlan(rm, x.key));
      const final = noAbroad(rm, s.key), approval = abroadApproval(rm, s.key);
      col.className = "column" + (s.prior ? " prior" : "") + (sem.abroad ? " abroad" : "");
      col.dataset.sem = s.key;
      const load = loadOf(rm, s.key);
      const heavy = !s.prior && load > LOAD;
      const projects = projectCards(rm).filter((p) => p.sem === s.key);
      col.innerHTML = `
        <div class="col-head">
          <div class="col-title"><h3>${esc(s.label)}</h3>${s.prior ? "" : `<span class="load${heavy ? " heavy" : ""}" title="${load} major course${load === 1 ? "" : "s"} this semester${heavy ? ` (more than the usual ${LOAD}-course load)` : ""}">${load}</span>`}</div>
          <div class="col-sub"><span>${esc(termLabel(rm, s.key))}</span>
            ${final ? `<span class="grad-tag" title="Your final semester: graduating ${esc(gradDate(rm))}. No study abroad in the final semester.">Graduate</span>` : ""}
            ${s.prior || final ? "" : `<button class="abroad-toggle" data-abroad="${s.key}" aria-pressed="${sem.abroad}" title="${sem.abroad ? "Studying abroad this semester. Click to undo." : approval ? "Mark as study abroad (needs advance approval; only in specific circumstances)" : "Mark this semester as study abroad"}">✈ Abroad</button>`}
          </div>
        </div>
        ${sem.abroad ? `<div class="col-note abroad-note" style="padding-top:8px">${approval ? `<b class="approval">⚠ Needs advance approval.</b> ` : ""}Study abroad: Davidson courses aren't available. Add pre-approved transfer courses with <b>+ Custom</b>.</div>` : ""}
        <div class="col-body">
          ${projects.map((p) => `<div class="card project ${hue("project")}" data-project="${esc(p.sem)}" title="Set by the senior project choice above"><div class="row1"><span class="code">${esc(p.code)}</span><svg class="lock" viewBox="0 0 24 24" width="13" height="13" role="img" aria-label="Locked: set by your senior project choice"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="currentColor"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></div><div class="title">${esc(p.title)}</div></div>`).join("")}
          ${sem.courses.map((id) => cardHtml(id, rm)).join("")}
          ${!sem.courses.length && !projects.length ? `<div class="col-empty">${s.prior ? "Courses you've completed or are taking now" : "Drop courses here"}</div>` : ""}
          ${summerAfter ? `<button type="button" class="add-summer" data-summer-on="${summerAfter.key}" title="Add an optional ${esc(termLabel(rm, summerAfter.key))} term for transfer credit">${SUN}Add summer term</button>` : ""}
        </div>`;
      frag.appendChild(col);
    });
    if (parking) {
      const col = document.createElement("div");
      col.className = "column parking";
      col.dataset.sem = PARK;
      col.innerHTML = `
        <div class="col-head">
          <div class="col-title"><h3><span class="p-sign" aria-hidden="true">P</span>Parking lot</h3><span class="load" title="${rm.parked.length} parked">${rm.parked.length}</span></div>
          <div class="col-sub"><span>Not scheduled</span></div>
        </div>
        <div class="col-note">Drag these into a semester, or remove them. They don't count toward the major until they're scheduled.</div>
        <div class="col-body">${rm.parked.map((id) => cardHtml(id, rm)).join("")}</div>`;
      frag.appendChild(col);
    }
    board.appendChild(frag);
    board.classList.toggle("hide-lines", !$("#showLines").checked);
    applySelectionClasses();
    if (pendingFocus) {
      const el = board.querySelector(`.card[data-id="${CSS.escape(pendingFocus)}"]`);
      if (el) el.focus();
      pendingFocus = null;
    }
  }

  function cardHtml(id, rm) {
    const c = getCourse(id, rm) || { id, title: "Unknown course", cat: "domain" };
    const info = analysis.cards.get(id) || { errors: [], warnings: [] };
    const badges = [];
    info.errors.slice(0, 2).forEach((e) => badges.push(`<span class="badge err">${esc(e)}</span>`));
    if (info.errors.length > 2) badges.push(`<span class="badge err">+${info.errors.length - 2} more</span>`);
    info.warnings.slice(0, 2).forEach((w) => badges.push(`<span class="badge warn">${esc(w)}</span>`));
    if (PREREQ_LABELS && c.prereqOnly) badges.push(`<span class="badge core hue-slate" title="Doesn't count toward the 10-course minimum">Major prereq</span>`);
    if (c.core) badges.push(`<span class="badge core hue-indigo">Core requirement</span>`);
    return `<div class="card ${hue(c.cat)}${info.errors.length ? " has-err" : ""}" draggable="true" tabindex="0" data-id="${esc(id)}" aria-label="${esc(codeOf(c) + " " + c.title)}">
      <div class="row1"><span class="code">${esc(codeOf(c))}</span><button class="x" data-remove="${esc(id)}" title="Remove from plan" aria-label="Remove ${esc(codeOf(c))}">×</button></div>
      <div class="title">${esc(c.title)}</div>
      ${badges.length ? `<div class="badges">${badges.join("")}</div>` : ""}
    </div>`;
  }

  // ---------- Prerequisite lines ----------
  function relatedSet() {
    if (!selectedId || !analysis.cards.has(selectedId)) return null;
    const set = new Set([selectedId]);
    const walk = (id, dir) => analysis.edges.forEach((e) => {
      const [a, b] = dir === "up" ? [e.to, e.from] : [e.from, e.to];
      if (a === id && !set.has(b)) { set.add(b); walk(b, dir); }
    });
    walk(selectedId, "up");
    const up = new Set(set);
    walk(selectedId, "down");
    // walking down from the selection may re-enter ancestors; that's fine
    return { set, up };
  }

  function applySelectionClasses() {
    const rel = relatedSet();
    $$("#board .card[data-id]").forEach((el) => {
      el.classList.toggle("selected", el.dataset.id === selectedId);
      el.classList.toggle("dim", !!rel && !rel.set.has(el.dataset.id));
    });
  }

  function drawEdges() {
    const board = $("#board");
    const svg = $("#edges");
    const top = $("#edgesTop"); // highlighted chain, drawn above the cards
    if (!board || !analysis) return;
    // The layer is sized by CSS (100% of the board), so it can never make the board
    // scroll; setting pixel sizes here caused stray scrollbars at fractional zoom levels.
    const bRect = board.getBoundingClientRect();
    const rel = relatedSet();
    // Lines end in a dot (arrowheads looked odd on steep curves). Fixed size, whatever the stroke width.
    const dot = (id, style) => `<defs><marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8"><circle cx="5" cy="5" r="4"${style ? ` style="${style}"` : ""}/></marker></defs>`;
    const parts = [dot("dot")];
    const topParts = [dot("dot-hl", "fill:var(--accent)")];
    analysis.edges.forEach((e) => {
      const a = board.querySelector(`.card[data-id="${CSS.escape(e.from)}"]`);
      const b = board.querySelector(`.card[data-id="${CSS.escape(e.to)}"]`);
      if (!a || !b) return;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const x1 = ra.right - bRect.left, y1 = ra.top + ra.height / 2 - bRect.top;
      const x2 = rb.left - bRect.left - 4, y2 = rb.top + rb.height / 2 - bRect.top; // dot just touches the card
      const dx = Math.max(28, (x2 - x1) * 0.45);
      const hl = rel && rel.set.has(e.from) && rel.set.has(e.to);
      const cls = [e.soft ? "soft" : "", hl ? "hl" : rel ? "dim" : ""].join(" ").trim();
      (hl ? topParts : parts).push(`<path class="${cls}" d="M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}" marker-end="url(#${hl ? "dot-hl" : "dot"})"/>`);
    });
    svg.innerHTML = parts.join("");
    top.innerHTML = topParts.length > 1 ? topParts.join("") : "";
  }

  // ---------- Checklist & details panels ----------
  function renderChecklist(rm) {
    const a = analysis;
    const icon = { done: "✓", warn: "!", todo: "○", err: "✕" };
    let html = "";
    if (a.issues.length) {
      const sorted = a.issues.slice().sort((x, y) => (x.level === y.level ? 0 : x.level === "err" ? -1 : 1));
      html += `<div class="check-section"><h3>Plan issues</h3>${sorted.map((i) =>
        `<div class="issue ${i.level}"${i.id ? ` data-select="${esc(i.id)}" role="button" tabindex="0"` : ""}>${i.msg}</div>`).join("")}</div>`;
    } else {
      html += `<div class="check-section"><h3>Plan issues</h3><div class="issue" style="background:color-mix(in srgb, var(--ok) 10%, transparent)">No prerequisite problems or conflicts.</div></div>`;
    }
    html += `<p class="opinion-note">${esc(D.opinionNote)}</p>`;
    a.checklist.forEach((s) => {
      html += `<div class="check-section"><h3>${esc(s.title)}</h3>${s.sub ? `<p class="sub">${esc(s.sub)}</p>` : ""}${s.items.map((i) =>
        `<div class="check ${i.status}"><span class="ic">${icon[i.status]}</span><span class="lbl">${esc(i.label)}</span><span class="det">${esc(i.detail)}</span></div>`).join("")}</div>`;
    });
    html += `<p class="disclaimer"><strong>Unofficial planning tool.</strong> ${esc(D.opinionNote)} Your CIS plan of study must be approved by your advisers and the Center for Interdisciplinary Studies. Prerequisites follow the 2026–27 catalog; always confirm in the <a href="https://catalog.davidson.edu/preview_program.php?catoid=28&amp;poid=1794" target="_blank" rel="noopener">Davidson catalog</a>. Roadmaps are stored only in this browser. Export them to keep a copy.</p>`;
    $("#tab-checklist").innerHTML = html;
  }

  // alt: this node is an unneeded alternative inside an "any of" that's already satisfied.
  function treeHtml(r, courseIdx, alt = false, parentSoft = false) {
    const mark = r.ok ? "✓" : alt ? "·" : r.soft ? "~" : "✕";
    const cls = r.ok ? "ok" : alt ? "alt" : r.soft ? "softmiss" : "miss";
    const soft = r.soft && !parentSoft ? ` <span class="opt">(recommended)</span>` : "";
    if (r.type === "leaf") {
      const add = !r.ok && !alt && !r.late && placementOf(r.id) < 0 && getCourse(r.id)
        ? ` <button class="btn btn-sm mini" data-addpre="${esc(r.id)}" data-before="${courseIdx}">Add</button>` : "";
      const late = r.late ? ` <span class="opt">planned in ${esc(semLabel(SEM_KEYS[placementOf(r.id)]))}, too late</span>` : "";
      const outside = !r.ok && !alt && !getCourse(r.id) && !/220$/.test(r.code) ? ` <span class="opt">not in this planner's list; add it with + Custom</span>` : "";
      const retired = /^CSC\/MAT 220$/.test(r.code) ? ` <span class="opt">retired</span>` : "";
      return `<li class="${cls}"><span class="mk">${mark}</span><code>${esc(r.code)}</code>${getCourse(r.id) && CATALOG.has(r.id) ? ` <span class="opt">${esc(CATALOG.get(r.id).title)}</span>` : ""}${retired}${late}${outside}${add}${soft}</li>`;
    }
    const head = r.type === "any" ? (r.label ? esc(r.label) : "One of:") : "All of:";
    return `<li class="${cls}"><span class="mk">${mark}</span>${head}${soft}<ul class="tree">${r.items.map((i) => treeHtml(i, courseIdx, alt || (r.type === "any" && r.ok), r.soft)).join("")}</ul></li>`;
  }

  function offeringHtml(c) {
    if (!SCHED || !c || c.custom) return "";
    const s = schedOf(c);
    if (!s) return `<div class="det-section"><h4>Course schedule</h4><p class="stale-box">Not scheduled in any term from ${esc(SCHED.firstTerm)} to ${esc(SCHED.lastTerm)}. Ask the department whether it will be offered before planning around it.</p></div>`;
    const next = s.terms[0] === SCHED.lastTerm;
    const recent = s.terms.slice(0, 6).join(", ") + (s.terms.length > 6 ? ", …" : ".");
    return `<div class="det-section"><h4>Course schedule</h4><p>${next ? `<b>Offered ${esc(SCHED.lastTerm)}.</b> ` : ""}Scheduled: ${esc(recent)}</p></div>`;
  }

  function renderDetails(rm) {
    const body = $("#tab-details");
    const c = selectedId ? getCourse(selectedId, rm) : null;
    if (!c) {
      body.innerHTML = `<div class="details-empty">Select a course on the board or in the catalog to see its prerequisites, what it unlocks, and quick actions.</div>`;
      return;
    }
    const idx = placementOf(c.id, rm);
    const parked = isParked(c.id, rm);
    const info = analysis.cards.get(c.id);
    const evalIdx = idx >= 0 ? idx : Infinity;
    const tree = c.prereq ? evalNode(c.prereq, evalIdx, placedIndex(rm, c.id)) : null;
    const unlocks = UNLOCKS.get(c.id) || [];
    const catNames = catsOf(c).map((x) => D.CATEGORIES[x]?.label).filter(Boolean);

    const semOptions = SEMS.filter((s) => inPlan(rm, s.key) && (!s.summer || rm.semesters[s.key].on))
      .map((s) => `<option value="${s.key}"${s.key === SEM_KEYS[idx] ? " selected" : ""}>${esc(s.label)} · ${esc(termLabel(rm, s.key))}</option>`).join("")
      + `<option value="${PARK}"${parked ? " selected" : ""}>Parking lot (not scheduled)</option>`;
    body.innerHTML = `
      <div class="det-head ${hue(c.cat)}">
        <div class="code">${esc(codeOf(c))}</div>
        ${c.aliases && c.aliases.length ? `<div class="aka">Cross-listed as ${esc(c.aliases.join(", "))}</div>` : ""}
        <div class="title">${esc(c.title)}</div>
        <div class="cat">${esc(catNames.join(" · "))}${PREREQ_LABELS && c.prereqOnly ? " · Major prerequisite" : ""}${c.core ? " · Core requirement" : ""}</div>
      </div>
      ${c.desc ? `<div class="det-section"><p>${esc(c.desc)}</p></div>` : ""}
      ${c.terms ? `<div class="det-section"><p><b>Typically offered:</b> ${esc(c.terms)}</p></div>` : ""}
      ${offeringHtml(c)}
      <div class="det-section">
        <h4>In your plan</h4>
        <div class="row-actions">
          <select class="select select-sm" id="detSem" aria-label="Semester">${idx < 0 && !parked ? `<option value="" selected>Not planned</option>` : ""}${semOptions}</select>
          ${idx >= 0 || parked ? `<button class="btn btn-sm" data-remove="${esc(c.id)}">Remove</button>` : `<button class="btn btn-sm btn-primary" data-add="${esc(c.id)}">Add to plan</button>`}
          ${c.custom ? `<button class="btn btn-sm" data-editcustom="${esc(c.id)}">Edit</button><button class="btn btn-sm btn-danger-ghost" data-deletecustom="${esc(c.id)}">Delete</button>` : ""}
        </div>
      </div>
      ${info && (info.errors.length || info.warnings.length) ? `<div class="det-section"><h4>Issues</h4><div class="badges" style="display:flex;flex-wrap:wrap;gap:4px">${info.errors.map((e) => `<span class="badge err">${esc(e)}</span>`).join("")}${info.warnings.map((w) => `<span class="badge warn">${esc(w)}</span>`).join("")}</div></div>` : ""}
      <div class="det-section">
        <h4>Prerequisites${idx > 0 ? ` (before ${esc(semLabel(SEM_KEYS[idx]))})` : ""}</h4>
        ${idx === 0 ? `<p>Marked as completed before declaring.</p>` : tree ? `<ul class="tree">${treeHtml(tree, idx < 0 ? SEM_KEYS.length : idx)}</ul>` : c.checkCatalog ? `<p>Not captured in this planner. Check the catalog.</p>` : `<p>None listed.</p>`}
        ${meaningfulText(c.prereqText) ? `<p class="catalog-text"><span>Catalog wording</span>${esc(c.prereqText)}</p>` : ""}
      </div>
      ${(c.closedTo || []).length ? `<div class="det-section"><h4>Closed to students with credit for</h4><div class="linklist">${c.closedTo.map((x) => `<button class="pill" data-select="${esc(x)}">${esc(x)}</button>`).join("")}</div></div>` : ""}
      ${(c.exclusive || []).length ? `<div class="det-section"><h4>Can't take both</h4><div class="linklist">${c.exclusive.map((x) => `<button class="pill" data-select="${esc(x)}">${esc(x)}</button>`).join("")}</div></div>` : ""}
      ${unlocks.length ? `<div class="det-section"><h4>Leads to</h4><div class="linklist">${unlocks.map((u) => `<button class="pill ${placementOf(u, rm) >= 0 ? "on " + hue(CATALOG.get(u).cat) : ""}" data-select="${esc(u)}" title="${esc(CATALOG.get(u).title)}">${esc(u)}</button>`).join("")}</div></div>` : ""}
    `;
  }

  // ---------- Mutations ----------
  function removeEverywhere(rm, id) {
    SEM_KEYS.forEach((k) => { rm.semesters[k].courses = rm.semesters[k].courses.filter((x) => x !== id); });
    rm.parked = rm.parked.filter((x) => x !== id);
  }

  function placeCourse(id, semKey, index) {
    const rm = active();
    if (!canPlace(rm, id, semKey)) {
      toast(!inPlan(rm, semKey) ? `That semester is after your graduation (${gradDate(rm)}).`
        : `Summer terms take transfer credit only. Add it with + Custom and choose “Transfer / abroad.”`, true);
      render();
      return false;
    }
    removeEverywhere(rm, id);
    const list = semKey === PARK ? rm.parked : rm.semesters[semKey].courses;
    const i = index == null || index > list.length ? list.length : index;
    list.splice(i, 0, id);
    pendingFocus = id;
    commit();
  }

  function hardOk(c, idx, P) {
    if (!c.prereq) return true;
    const out = { edges: [], missing: [], soft: [] };
    collect(evalNode(c.prereq, idx, P), out);
    return out.missing.length === 0;
  }

  // Lowest semester index a course could occupy once its missing prerequisite chain is added
  // (major prerequisites can go in "Before declaring", index 0).
  function minFeasible(id, P, memo = new Map(), stack = new Set()) {
    const p = P.get(norm(id));
    if (p) return p.idx;
    if (memo.has(id)) return memo.get(id);
    const c = getCourse(ALIAS.get(norm(id)) || id);
    if (!c || stack.has(id)) return 0;
    if (c.prereqOnly) return 0;
    stack.add(id);
    const need = (node) => {
      if (!node || node.soft) return -1;
      if (typeof node === "string") return minFeasible(node, P, memo, stack);
      if (node.group) return Math.min(...D.GROUPS[node.group].courses.map((x) => minFeasible(x, P, memo, stack)));
      if (node.any) {
        // Skip options that aren't real courses (e.g., the retired CSC/MAT 220).
        const real = node.any.filter((n) => typeof n !== "string" || getCourse(ALIAS.get(norm(n)) || n));
        return real.length ? Math.min(...real.map(need)) : -1;
      }
      return Math.max(-1, ...node.all.map(need));
    };
    const v = Math.max(1, need(c.prereq) + 1);
    stack.delete(id);
    memo.set(id, v);
    return v;
  }

  // Earliest semester (within [lo, hi]) where hard prerequisites are met, preferring ones with room.
  function bestSemester(id, lo, hi) {
    const rm = active();
    const c = getCourse(id, rm);
    const P = placedIndex(rm, id);
    const transfer = c.cat === "transfer";
    const range = [];
    for (let i = lo; i <= hi; i++) {
      const k = SEM_KEYS[i];
      if (!transfer && rm.semesters[k].abroad) continue;
      if (!canPlace(rm, id, k)) continue;
      range.push(i);
    }
    if (transfer) {
      const ab = range.find((i) => rm.semesters[SEM_KEYS[i]].abroad);
      if (ab != null) return { idx: ab, ok: true };
      const su = range.find((i) => isSummer(SEM_KEYS[i]));
      if (su != null) return { idx: su, ok: true };
    }
    const eligible = range.filter((i) => hardOk(c, i, P));
    const roomy = eligible.find((i) => loadOf(rm, SEM_KEYS[i]) < LOAD);
    if (roomy != null) return { idx: roomy, ok: true };
    if (eligible.length) return { idx: eligible[0], ok: true };
    // Nothing works yet: leave room for the missing chain of prerequisites.
    const floor = minFeasible(id, P);
    const fit = range.find((i) => i >= floor);
    return { idx: fit != null ? fit : range.length ? range[range.length - 1] : null, ok: false };
  }

  function autoAdd(id) {
    const rm = active();
    const c = getCourse(id, rm);
    if (!c) return;
    const cur = placementOf(id, rm);
    if (cur >= 0) { select(id); scrollToCard(id); return; }
    if (c.prereqOnly) {
      placeCourse(id, "prior");
      toast(`${codeOf(c)} added to “Before declaring.” Drag it to a later semester if you haven't taken it yet.`);
      select(id, false);
      return;
    }
    const best = bestSemester(id, 1, lastIdx(rm));
    if (best.idx == null) { toast("Every semester is marked abroad. Turn one off first.", true); return; }
    placeCourse(id, SEM_KEYS[best.idx]);
    toast(best.ok ? `${codeOf(c)} → ${semLabel(SEM_KEYS[best.idx])}` : `${codeOf(c)} → ${semLabel(SEM_KEYS[best.idx])}. Its prerequisites aren't in your plan yet. See Course details.`);
    select(id, false);
  }

  function addPrereqBefore(id, beforeIdx) {
    const rm = active();
    const c = getCourse(id, rm);
    if (beforeIdx <= 1) {
      placeCourse(id, "prior");
      toast(`${codeOf(c)} added to “Before declaring.” If you haven't taken it, move the later course back a semester.`);
      return;
    }
    const best = bestSemester(id, 1, beforeIdx - 1);
    if (best.idx == null) { toast(`No on-campus semester before that one. Move the later course instead.`, true); return; }
    placeCourse(id, SEM_KEYS[best.idx]);
    toast(`${codeOf(c)} → ${semLabel(SEM_KEYS[best.idx])}${best.ok ? "" : " (its own prerequisites still need attention)"}`);
  }

  // Graduating earlier drops the later semesters; their courses go back to the course list.
  function setGraduation(g) {
    const rm = active();
    if (!GRAD[g] || gradOf(rm) === g) return;
    const before = JSON.parse(JSON.stringify(rm));
    rm.graduation = g;
    const last = lastIdx(rm);
    let moved = 0;
    SEM_KEYS.forEach((k, i) => {
      if (i <= last) return;
      const s = rm.semesters[k];
      moved += s.courses.length;
      rm.parked.push(...s.courses);
      s.courses = []; s.abroad = false;
      if (isSummer(k)) s.on = false;
    });
    const finalSem = rm.semesters[SEM_KEYS[last]];
    const wasAbroad = finalSem.abroad;
    finalSem.abroad = false;
    // Move a capstone to the semester CIS recommends for this timing (e.g., junior spring when
    // graduating a year early). A thesis stays put; its warning explains the trade-off.
    const CAPSTONES = ["capstone-fall", "capstone-spring"];
    let capstoneMoved = null;
    if (CAPSTONES.includes(rm.seniorProject) && projectAdvice(rm)) {
      const better = CAPSTONES.find((k) => k !== rm.seniorProject && !projectAdvice(rm, k));
      if (better) { rm.seniorProject = better; capstoneMoved = semLabel(projectCards(rm)[0].sem); }
    }
    if (selectedId && placementOf(selectedId, rm) < 0) selectedId = null;
    commit();
    const notes = [];
    if (moved) notes.push(`${moved} course${moved === 1 ? "" : "s"} from later semesters moved to the parking lot.`);
    if (wasAbroad) notes.push(`${semLabel(SEM_KEYS[last])} is your final semester now, so it's no longer marked abroad.`);
    if (capstoneMoved) notes.push(`Your capstone moved to ${capstoneMoved}, the usual semester for this timing.`);
    const msg = `Graduating ${gradDate(rm)}.${notes.length ? " " + notes.join(" ") : ""}`;
    if (!notes.length) { toast(msg); return; }
    toast(msg, false, { label: "Undo", run: () => {
      const i = store.roadmaps.findIndex((r) => r.id === before.id);
      if (i < 0) return;
      store.roadmaps[i] = before;
      save(); render();
    } });
  }

  function removeCourse(id) {
    const rm = active();
    removeEverywhere(rm, id);
    commit();
  }

  // ---------- Dock (bottom panel) ----------
  const DOCK_KEY = "dsplanner.dock";
  let dock = { h: null, collapsed: false };
  try { dock = { ...dock, ...JSON.parse(localStorage.getItem(DOCK_KEY) || "{}") }; } catch (e) { /* ignore */ }
  // Keep at least ~300px of board visible below the header, whatever height was saved.
  const clampDock = (h) => {
    const top = $("#boardScroll") ? $("#boardScroll").getBoundingClientRect().top : 160;
    return Math.round(Math.max(150, Math.min(h, window.innerHeight - top - 300)));
  };
  // Until the student drags the dock, size it so the tallest semester fits without
  // scrolling (between 200px and 36% of the window). A dragged height is kept as is.
  function autoDockHeight() {
    const def = window.innerHeight * 0.36;
    const board = $("#board"), scroll = $("#boardScroll");
    if (!board || !scroll || !scroll.clientHeight) return def;
    // Measure with a vertical scrollbar in place: narrower columns wrap titles taller.
    const keep = board.style.minHeight, keepY = scroll.style.overflowY;
    board.style.minHeight = "0";
    scroll.style.overflowY = "scroll";
    const need = 2 + board.offsetHeight + parseFloat(getComputedStyle(scroll).paddingBottom || 0)
      + (scroll.scrollWidth > scroll.clientWidth ? scroll.offsetHeight - scroll.clientHeight : 0);
    board.style.minHeight = keep;
    scroll.style.overflowY = keepY;
    const current = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dock-h")) || def;
    const room = scroll.clientHeight + current; // board + dock space to share
    return Math.max(200, Math.min(def, room - need));
  }
  function applyDock() {
    const h = clampDock(dock.h == null ? autoDockHeight() : dock.h);
    document.documentElement.style.setProperty("--dock-h", h + "px");
    $("#app").classList.toggle("dock-collapsed", dock.collapsed);
    const btn = $("#btnDock");
    btn.setAttribute("aria-expanded", String(!dock.collapsed));
    btn.title = dock.collapsed ? "Expand panel" : "Collapse panel";
    btn.setAttribute("aria-label", btn.title);
    const rz = $("#dockResizer");
    rz.setAttribute("aria-valuenow", String(dock.collapsed ? 0 : h));
    requestAnimationFrame(drawEdges);
  }
  function saveDock() { try { localStorage.setItem(DOCK_KEY, JSON.stringify(dock)); } catch (e) { /* ignore */ } }
  function setDockCollapsed(on) { dock.collapsed = on; applyDock(); saveDock(); }
  function bindDock() {
    const rz = $("#dockResizer");
    rz.setAttribute("aria-valuemin", "0");
    rz.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      rz.setPointerCapture(e.pointerId);
      const startY = e.clientY;
      const startH = dock.collapsed ? 170 : $("#dock").getBoundingClientRect().height;
      dock.collapsed = false;
      document.body.classList.add("resizing");
      const move = (ev) => { dock.h = clampDock(startH - (ev.clientY - startY)); applyDock(); };
      const up = () => {
        rz.removeEventListener("pointermove", move);
        rz.removeEventListener("pointerup", up);
        rz.removeEventListener("pointercancel", up);
        document.body.classList.remove("resizing");
        saveDock();
      };
      rz.addEventListener("pointermove", move);
      rz.addEventListener("pointerup", up);
      rz.addEventListener("pointercancel", up);
    });
    rz.addEventListener("dblclick", () => setDockCollapsed(!dock.collapsed));
    rz.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        dock.collapsed = false;
        dock.h = clampDock($("#dock").getBoundingClientRect().height + (e.key === "ArrowUp" ? 32 : -32));
        applyDock(); saveDock();
      } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setDockCollapsed(!dock.collapsed); }
    });
    $("#btnDock").addEventListener("click", () => setDockCollapsed(!dock.collapsed));
    $("#catalogSearch").addEventListener("focus", () => { if (dock.collapsed) setDockCollapsed(false); });
    // Chips scroll sideways: let a vertical wheel scroll them, and fade the edge that has more.
    const chips = $("#catFilters");
    const fade = () => {
      const more = chips.scrollWidth - chips.clientWidth;
      chips.classList.toggle("fade-right", more > 2 && chips.scrollLeft < more - 2);
      chips.classList.toggle("fade-left", chips.scrollLeft > 2);
    };
    chips.addEventListener("wheel", (e) => {
      if (chips.scrollWidth <= chips.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      chips.scrollLeft += e.deltaY;
    }, { passive: false });
    chips.addEventListener("scroll", fade);
    new ResizeObserver(fade).observe(chips);
    window.addEventListener("resize", applyDock);
  }

  function select(id, switchTab = true) {
    selectedId = id;
    if (switchTab && id) { showTab("details"); if (dock.collapsed) setDockCollapsed(false); }
    renderDetails(active());
    applySelectionClasses();
    drawEdges();
  }

  function scrollToCard(id) {
    const el = $(`#board .card[data-id="${CSS.escape(id)}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }

  function showTab(name) {
    $$(".tab").forEach((t) => { const on = t.dataset.tab === name; t.classList.toggle("active", on); t.setAttribute("aria-selected", on); });
    $$(".tab-body").forEach((b) => (b.hidden = b.id !== "tab-" + name));
  }

  // ---------- Dialogs ----------
  const dialog = $("#dialog");
  function openDialog(html, wide) {
    dialog.className = "dialog" + (wide ? " wide" : "");
    dialog.innerHTML = html;
    dialog.showModal();
    const first = dialog.querySelector("input, select, textarea, button.btn-primary");
    if (first) first.focus();
    return dialog;
  }
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) dialog.close();
  });

  // YouTube won't play embeds on a page opened from disk (file://): it shows "Error 153"
  // because there's no web address to identify the page. Fall back to a link there.
  const canEmbedYouTube = /^https?:$/.test(location.protocol);

  // ---------- Easter egg ----------
  // A song preview, a GIF and a little turn for every card, centered over the board.
  // Audio is Apple's free 30-second preview: no ads, no account, and it works from file:// too.
  let eggTimer = null, eggReturnFocus = null;
  function closeEgg() {
    clearTimeout(eggTimer);
    const el = $("#egg");
    if (!el || el.classList.contains("egg-out")) return;
    el.classList.add("egg-out"); // CSS fades the pop-up away
    const audio = el.querySelector("audio");
    const finish = () => {
      if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
      el.remove();
      if (eggReturnFocus && eggReturnFocus.isConnected && !document.querySelector("dialog[open]")) eggReturnFocus.focus({ preventScroll: true });
    };
    if (audio && !audio.paused) fadeAudio(audio, 500, finish); else setTimeout(finish, 300);
  }
  // Ramp the volume to 0 over `ms`, then call done. (iPhones and iPads don't let pages set the
  // volume, so there it simply stops.)
  function fadeAudio(audio, ms, done) {
    const from = audio.volume, t0 = performance.now();
    let over = false;
    const end = () => { if (!over) { over = true; done(); } };
    const step = (t) => {
      if (over) return;
      const k = Math.min(1, (t - t0) / ms);
      audio.volume = from * (1 - k);
      if (k < 1) requestAnimationFrame(step); else end();
    };
    requestAnimationFrame(step);
    setTimeout(end, ms + 100); // animation frames pause in background tabs
  }
  // Every card does its own little turn, one after another.
  function cardsTurn() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const board = $("#board");
    $$("#board .card").forEach((c, i) => c.style.setProperty("--turn-delay", `${Math.min(i * 45, 900)}ms`));
    board.classList.remove("catwalk-turn");
    void board.offsetWidth; // restart the animation
    board.classList.add("catwalk-turn");
    setTimeout(() => board.classList.remove("catwalk-turn"), 2200);
  }
  // Uses iTunes "search", not "lookup": lookup doesn't send the CORS header browsers need.
  async function lookUpPreview(egg) {
    const q = new URLSearchParams({ term: egg.search || "", media: "music", entity: "song", limit: "50" });
    const r = await fetch(`https://itunes.apple.com/search?${q}`);
    const hit = (await r.json()).results.find((x) => x.trackId === Number(egg.track) && x.previewUrl);
    if (!hit) throw new Error("no preview");
    return hit.previewUrl;
  }
  // GIPHY's MP4 rendition is far lighter than the .gif; people who prefer reduced motion get a still.
  function eggGif(g) {
    if (!g || !g.id) return "";
    const base = `https://media.giphy.com/media/${encodeURIComponent(g.id)}`;
    const still = `${base}/480w_s.jpg`;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? `<img src="${still}" alt="${esc(g.alt || "")}">`
      : `<video src="${base}/giphy.mp4" poster="${still}" muted loop autoplay playsinline aria-label="${esc(g.alt || "")}"></video>`;
    return `<figure class="egg-gif">${media}<figcaption><a href="${esc(g.page || "https://giphy.com")}" target="_blank" rel="noopener">via GIPHY</a></figcaption></figure>`;
  }
  function strikeAPose() {
    const egg = D.easterEgg;
    if (!egg || !(egg.preview || egg.track) || $("#egg")) return;
    const el = document.createElement("div");
    el.id = "egg"; el.className = "egg-layer";
    el.innerHTML = `<div class="egg" role="dialog" aria-label="On the CatWalk">
      <div class="egg-head"><span>Take a turn on the CatWalk, Wildcat.</span><button type="button" class="icon-x" aria-label="Stop and close">×</button></div>
      <div class="egg-body">
        ${eggGif(egg.gif)}
        <div class="egg-track"><b>I'm Too Sexy</b> · Right Said Fred</div>
        <audio controls preload="auto" aria-label="I'm Too Sexy, 30-second preview"></audio>
        <p class="egg-msg" hidden>The preview couldn't load right now.</p>
        <div class="egg-foot"><span>30-second preview</span>${egg.link ? `<a href="${esc(egg.link)}" target="_blank" rel="noopener">Listen on Apple Music ↗</a>` : ""}</div>
      </div>
    </div>`;
    el.querySelector("button").addEventListener("click", closeEgg);
    el.addEventListener("click", (e) => { if (e.target === el) closeEgg(); }); // click outside the card
    const gif = el.querySelector(".egg-gif video, .egg-gif img");
    if (gif) gif.addEventListener("error", () => gif.closest(".egg-gif").remove());
    eggReturnFocus = document.activeElement;
    document.body.appendChild(el);
    el.querySelector(".icon-x").focus({ preventScroll: true });

    const audio = el.querySelector("audio");
    const vol = Number(egg.volume ?? 0.5);
    audio.volume = Math.min(1, Math.max(0, Number.isFinite(vol) ? vol : 0.5)); // starting volume; the slider still goes to 100%
    const frag = egg.start > 0 ? `#t=${Number(egg.start)}` : "";
    let turned = false, lookedUp = false;
    const turnOnce = () => { if (!turned) { turned = true; cardsTurn(); } };
    const fail = () => { if (!el.isConnected) return; audio.hidden = true; el.querySelector(".egg-msg").hidden = false; turnOnce(); };
    const play = (url) => {
      audio.src = url + frag;
      // Started by a key press or click, so browsers allow sound. If one still blocks it,
      // the player's own controls are right there.
      audio.play().catch((e) => { if (e.name === "NotAllowedError") turnOnce(); });
    };
    const fresh = () => {
      lookedUp = true;
      lookUpPreview(egg).then((url) => { if (el.isConnected) play(url); }, fail);
    };
    audio.addEventListener("playing", turnOnce);
    // Fade out over the clip's last few seconds. The volume is worked out from the time left on
    // every frame, so seeking back restores it; moving the volume slider sets the new level.
    const fadeSecs = Math.max(0, Number(egg.fadeOut ?? 3) || 0);
    let level = audio.volume, lastSet = audio.volume;
    audio.addEventListener("volumechange", () => { if (Math.abs(audio.volume - lastSet) > 0.002) level = audio.volume; });
    const tick = () => {
      if (!el.isConnected || audio.paused || el.classList.contains("egg-out")) return;
      const left = audio.duration - audio.currentTime;
      const v = level * (fadeSecs && Number.isFinite(left) ? Math.min(1, Math.max(0, left / fadeSecs)) : 1);
      if (Math.abs(audio.volume - v) > 0.002) { lastSet = v; audio.volume = v; }
      requestAnimationFrame(tick);
    };
    audio.addEventListener("playing", () => requestAnimationFrame(tick));
    audio.addEventListener("ended", () => { eggTimer = setTimeout(closeEgg, 1500); });
    audio.addEventListener("error", () => { if (!el.isConnected || !audio.getAttribute("src")) return; if (egg.track && egg.search && !lookedUp) fresh(); else fail(); });
    if (egg.preview) play(egg.preview); else if (egg.track && egg.search) fresh(); else fail();
  }
  function bindEasterEgg() {
    const egg = D.easterEgg;
    if (!egg || !egg.word) return;
    let typed = "";
    document.addEventListener("keydown", (e) => {
      const t = e.target;
      if (dialog.open || e.ctrlKey || e.metaKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
      if (e.key === "Escape") { closeEgg(); return; }
      if (e.key.length !== 1) return;
      typed = (typed + e.key.toLowerCase()).slice(-egg.word.length);
      if (typed === egg.word.toLowerCase()) { typed = ""; strikeAPose(); }
    });
    $(".logo").addEventListener("click", (e) => { if (e.detail === 3) strikeAPose(); });
  }

  // ---------- Help ----------
  function youTubeId(url) {
    const m = String(url || "").match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
    return m ? m[1] : null;
  }
  function helpDialog() {
    const vid = youTubeId(D.helpVideo);
    const video = vid && !canEmbedYouTube
      ? `<div class="help-video empty"><a class="btn btn-primary" href="https://www.youtube.com/watch?v=${vid}" target="_blank" rel="noopener">▶ Watch the walkthrough on YouTube</a></div>`
      : vid
      ? `<div class="help-video"><iframe src="https://www.youtube-nocookie.com/embed/${vid}?rel=0" title="CatWalk walkthrough video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
         <p class="help-link"><a href="https://www.youtube.com/watch?v=${vid}" target="_blank" rel="noopener">Watch on YouTube ↗</a></p>`
      : `<div class="help-video empty"><span>Video walkthrough coming soon.</span></div>`;
    openDialog(`<div class="dlg"><h2>How to use CatWalk</h2><p class="dlg-sub">A quick tour of wargaming your Data Science major.</p>
      ${video}
      <ol class="help-steps">
        <li>Choose your <b>class year</b>, when you plan to <b>graduate</b> (on time or a semester or two early) and a <b>senior project</b> (capstone or thesis) in the bar above the board.</li>
        <li>Put courses you've finished or are taking now in <b>Before declaring</b>.</li>
        <li>Drag courses from the <b>Courses</b> panel onto a semester, or press <b>+</b> to place one in the earliest semester that works.</li>
        <li>Lines show prerequisites; red marks a missing one. Click a card to highlight its chain and see details.</li>
        <li>Mark a semester <b>Abroad</b> to plan study away, and use <b>+ Custom</b> for transfer credit. Need a summer course elsewhere? Use <b>Add summer term</b> at the bottom of a spring column.</li>
        <li>Want just the board? <b>Focus mode</b> (the corners icon at the top right) hides the panels and controls. Press <b>Esc</b> to come back.</li>
        <li>Keep the <b>Checklist</b> tab green: core requirements, at least ${D.RULES.minCourses} courses and a senior project.</li>
        <li>Try other routes with <b>New</b> or <b>Duplicate</b>, then <b>Compare</b> them.</li>
        <li>Roadmaps live only in this browser. Use <b>Export</b> to keep a copy or share it with your advisers.</li>
      </ol>
      <p class="help-note">${esc(D.opinionNote)}</p>
      <div class="dlg-actions"><button type="button" class="btn" data-about>About CatWalk</button><button type="button" class="btn btn-primary" data-close>Got it</button></div></div>`);
    dialog.classList.add("help");
  }

  function aboutDialog() {
    const sched = SCHED ? `the public Davidson course schedule (${esc(SCHED.firstTerm)} – ${esc(SCHED.lastTerm)}, last updated ${esc(new Date(SCHED.generated).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }))})` : "the public Davidson course schedule";
    openDialog(`<div class="dlg about"><h2>About CatWalk</h2><p class="dlg-sub">The Data Science major planner · Davidson College</p>
      <h3>What it is</h3>
      <p>Davidson students can design their own Data Science major through the Center for Interdisciplinary Studies (CIS). CatWalk lets you walk through that major semester by semester, from declaring in sophomore spring to graduation. Use it to see how prerequisites connect, try alternate routes such as study abroad or a thesis, and bring a draft to your advisers.</p>
      <h3>Who made it</h3>
      <p>Prof. Benbow in the Davidson Data Science department built CatWalk for students and advisers.${D.contact && D.contact.email
        ? ` Questions, corrections or ideas? Email <a href="mailto:${esc(D.contact.email)}?subject=${encodeURIComponent("CatWalk (Data Science Major Planner)")}">${esc(D.contact.email)}</a>.` : ""}</p>
      ${D.repo ? `<p class="about-src">CatWalk is open source: <a href="${esc(D.repo)}" target="_blank" rel="noopener">view the code on GitHub</a>.</p>` : ""}
      <h3>Not official</h3>
      <p>${esc(D.opinionNote)} CatWalk doesn't check which courses will actually be offered. Your CIS plan of study must be approved by your advisers and the Center for Interdisciplinary Studies.</p>
      <h3>Where the course data comes from</h3>
      <p>Prerequisites follow the <a href="https://catalog.davidson.edu/preview_program.php?catoid=28&amp;poid=1794" target="_blank" rel="noopener">Davidson College 2026–27 Catalog</a>. Course titles and offering history come from ${sched}. Always confirm details in the catalog.</p>
      <h3>Your privacy</h3>
      <p>There are no accounts and no tracking. Roadmaps are saved only in this browser, and nothing is sent to a server. Clearing your browser data deletes them, so use <b>Export</b> to keep a copy. The page loads one small library (for YAML files) from jsDelivr, YouTube loads only when a video is shown, and Apple Music and GIPHY are contacted only if you find the easter egg.</p>
      <p class="about-actions"><button type="button" class="btn btn-sm btn-danger-ghost" data-wipe-open>Delete all my CatWalk data…</button></p>
      <div class="dlg-actions"><button type="button" class="btn" data-help>How to use it</button><button type="button" class="btn btn-primary" data-close>Close</button></div></div>`);
    dialog.classList.add("help");
  }
  function wipeDialog() {
    const n = store.roadmaps.length;
    openDialog(`<div class="dlg"><h2>Delete all your CatWalk data?</h2>
      <p class="dlg-sub">This removes everything CatWalk has saved in this browser: your ${n} ${n === 1 ? "roadmap" : "roadmaps"} and their notes, plus your light/dark and panel-size settings. It can't be undone.</p>
      <p class="dlg-text">Download a backup first if you might want your roadmaps later. You can bring it back in with <b>Import</b>.</p>
      <div class="dlg-actions"><button type="button" class="btn" data-backup>Download a backup</button><span class="spacer"></span><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn btn-danger" data-wipe>Delete everything</button></div></div>`);
    dialog.querySelector("[data-close]").focus(); // safe default for Enter
  }
  function wipeAll() {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith("dsplanner.")).forEach((k) => localStorage.removeItem(k));
      sessionStorage.setItem("dsplanner.wiped", "1");
    } catch (e) { /* ignore */ }
    location.reload();
  }
  dialog.addEventListener("click", (e) => {
    if (e.target.closest("[data-about]")) aboutDialog();
    else if (e.target.closest("[data-help]")) helpDialog();
    else if (e.target.closest("[data-wipe-open]")) wipeDialog();
    else if (e.target.closest("[data-backup]")) { exportAs("all"); toast("Backup downloaded: catwalk-roadmaps.json"); }
    else if (e.target.closest("[data-wipe]")) wipeAll();
  });
  // Deep links (e.g., from the video description): #help or #about
  function openFromHash() {
    if (location.hash === "#help") helpDialog();
    else if (location.hash === "#about") aboutDialog();
  }
  // Stop the video when the dialog closes.
  dialog.addEventListener("close", () => { const f = dialog.querySelector(".help-video iframe"); if (f) f.remove(); });

  function promptDialog(title, label, value, okLabel = "Save") {
    return new Promise((resolve) => {
      openDialog(`<form class="dlg" id="pf"><h2>${esc(title)}</h2>
        <div class="field" style="margin-top:12px"><label for="pfv">${esc(label)}</label><input id="pfv" class="input" maxlength="80" value="${esc(value || "")}" required></div>
        <div class="dlg-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-primary">${esc(okLabel)}</button></div></form>`);
      const inp = $("#pfv");
      inp.select();
      let done = false;
      $("#pf").addEventListener("submit", (e) => { e.preventDefault(); done = true; const v = inp.value.trim(); dialog.close(); resolve(v || null); });
      dialog.addEventListener("close", () => { if (!done) resolve(null); }, { once: true });
    });
  }

  function confirmDialog(title, msg, okLabel = "Delete") {
    return new Promise((resolve) => {
      openDialog(`<div class="dlg"><h2>${esc(title)}</h2><p class="dlg-sub" style="margin-top:8px">${msg}</p>
        <div class="dlg-actions"><button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="cfOk">${esc(okLabel)}</button></div></div>`);
      let done = false;
      $("#cfOk").addEventListener("click", () => { done = true; dialog.close(); resolve(true); });
      dialog.addEventListener("close", () => { if (!done) resolve(false); }, { once: true });
    });
  }

  function newRoadmapDialog() {
    const opts = [{ v: "", t: "Blank roadmap", d: "Start from an empty board." },
      ...D.TEMPLATES.map((t, i) => ({ v: String(i), t: t.name.replace(/^Sample: /, "Sample: "), d: `Pre-filled example (${D.SENIOR_PROJECTS[t.seniorProject].label.toLowerCase()}). Use this to restore a deleted sample.` }))];
    const blankName = `Roadmap ${store.roadmaps.length + 1}`;
    openDialog(`<form class="dlg" id="nf"><h2>New roadmap</h2><p class="dlg-sub">Make several roadmaps to compare different routes through the major.</p>
      <div class="field"><label for="nfName">Name</label><input id="nfName" class="input" maxlength="80" value="${esc(blankName)}" required></div>
      <div class="field"><label>Start from</label><div class="template-list">${opts.map((o, i) =>
        `<label class="template-opt"><input type="radio" name="tpl" value="${o.v}"${i === 0 ? " checked" : ""}><span><span class="t">${esc(o.t)}</span><br><span class="d">${esc(o.d)}</span></span></label>`).join("")}</div></div>
      <div class="dlg-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-primary">Create</button></div></form>`);
    // Picking a sample names the roadmap after it, unless the student typed a name.
    const nameEl = $("#nfName");
    let autoName = true;
    nameEl.addEventListener("input", () => { autoName = false; });
    $("#nf").addEventListener("change", (e) => {
      if (e.target.name !== "tpl" || !autoName) return;
      nameEl.value = e.target.value === "" ? blankName : D.TEMPLATES[Number(e.target.value)].name;
    });
    $("#nf").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("#nfName").value.trim() || "Untitled roadmap";
      const tv = $("#nf").querySelector("input[name=tpl]:checked").value;
      const rm = makeRoadmap(name, tv === "" ? null : D.TEMPLATES[Number(tv)], active().classYear);
      store.roadmaps.push(rm);
      store.activeId = rm.id;
      selectedId = null;
      dialog.close();
      save(); render(); // a new sample stays unedited, so it keeps getting sample updates
      toast(`Created “${name}”`);
    });
  }

  function customCourseDialog(existing, presetSem) {
    const rm = active();
    const c = existing || { code: "", title: "", cat: presetSem || Object.values(rm.semesters).some((s) => s.abroad) ? "transfer" : "domain", prereq: [], note: "" };
    const catOpts = Object.entries(D.CATEGORIES).filter(([k]) => k !== "project")
      .map(([k, v]) => `<option value="${k}"${k === c.cat ? " selected" : ""}>${esc(v.label)}</option>`).join("");
    const semOpts = `<option value="">Earliest semester that works</option>` + SEMS.filter((s) => inPlan(rm, s.key) && (!s.summer || rm.semesters[s.key].on))
      .map((s) => `<option value="${s.key}"${s.key === presetSem ? " selected" : ""}>${esc(s.label)} · ${esc(termLabel(rm, s.key))}${rm.semesters[s.key].abroad ? " (abroad)" : s.summer ? " (transfer only)" : ""}</option>`).join("");
    openDialog(`<form class="dlg" id="cf"><h2>${existing ? "Edit" : "Add a"} custom course</h2>
      <p class="dlg-sub">For domain courses, transfer or study-abroad credit, or anything not in the planner's list.</p>
      <div class="field-row">
        <div class="field"><label for="cfCode">Code</label><input id="cfCode" class="input" maxlength="24" placeholder="ECO 101 or Transfer" value="${esc(c.code)}" required></div>
        <div class="field"><label for="cfTitle">Title</label><input id="cfTitle" class="input" maxlength="120" placeholder="Principles of Economics" value="${esc(c.title)}" required></div>
      </div>
      <div class="field-row">
        <div class="field"><label for="cfCat">Category</label><select id="cfCat" class="select">${catOpts}</select></div>
        <div class="field"><label for="cfPre">Prerequisites (optional, all required)</label><input id="cfPre" class="input" placeholder="e.g., ECO 204, CSC 121" value="${esc(c.prereq.join(", "))}"></div>
      </div>
      ${existing ? "" : `<div class="field"><label for="cfSem">Place in</label><select id="cfSem" class="select">${semOpts}</select></div>`}
      <div class="field"><label for="cfNote">Note (optional)</label><input id="cfNote" class="input" maxlength="500" placeholder="e.g., DIS Copenhagen; pre-approved by registrar" value="${esc(c.note)}"></div>
      <div class="dlg-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-primary">${existing ? "Save" : "Add course"}</button></div></form>`);
    // Choosing a summer term means transfer credit.
    if (!existing) $("#cfSem").addEventListener("change", (e) => { if (isSummer(e.target.value)) $("#cfCat").value = "transfer"; });
    $("#cf").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!existing && isSummer($("#cfSem").value) && $("#cfCat").value !== "transfer") {
        toast("Summer terms take transfer credit only. Category set to “Transfer / abroad.”");
        $("#cfCat").value = "transfer";
        return;
      }
      const data = {
        code: $("#cfCode").value.trim(), title: $("#cfTitle").value.trim(), cat: $("#cfCat").value,
        prereq: $("#cfPre").value.split(/[,;]+/).map((s) => s.trim()).filter(Boolean).map((s) => ALIAS.get(norm(s)) || s.toUpperCase()),
        note: $("#cfNote").value.trim(),
      };
      if (!existing && ALIAS.has(norm(data.code))) {
        dialog.close();
        toast(`${ALIAS.get(norm(data.code))} is already in the course list.`);
        filters.q = data.code; $("#catalogSearch").value = data.code; render();
        return;
      }
      if (existing) {
        Object.assign(rm.customCourses.find((x) => x.id === existing.id), data);
        dialog.close();
        commit();
        return;
      }
      const id = uid("X");
      rm.customCourses.push({ id, ...data });
      const sem = $("#cfSem").value;
      dialog.close();
      if (sem) placeCourse(id, sem); else autoAdd(id);
      select(id);
    });
  }

  // Compare: a base roadmap and a compare roadmap (like comparing branches), or all side by side.
  let compareOther = null; // remembered while the page is open
  function compareDialog() {
    const rms = store.roadmaps;
    if (rms.length < 2) { toast("Make a second roadmap with New or Duplicate, then compare the two."); return; }
    const byId = (id) => rms.find((r) => r.id === id);
    let base = store.activeId;
    // Default: the roadmap this one was copied from, else the most recently changed non-empty one.
    const filled = (r) => SEM_KEYS.some((k) => r.semesters[k].courses.length);
    const src = byId(active().copiedFrom);
    let other = compareOther === "all" || (byId(compareOther) && compareOther !== base) ? compareOther
      : src && src.id !== base ? src.id
      : rms.filter((r) => r.id !== base).sort((a, b) => (filled(b) - filled(a)) || (b.updated - a.updated))[0].id;
    const opts = (sel, withAll) => rms.map((r) => `<option value="${esc(r.id)}"${r.id === sel ? " selected" : ""}>${esc(r.name)}${r.id === store.activeId ? " (current)" : ""}</option>`).join("")
      + (withAll ? `<option value="all"${sel === "all" ? " selected" : ""}>All roadmaps, side by side</option>` : "");
    openDialog(`<div class="dlg"><h2>Compare roadmaps</h2>
      <div class="cmp-pick">
        <label class="cmp-field"><span>base</span><select id="cmpBase" class="select select-sm"></select></label>
        <button type="button" class="btn btn-sm" id="cmpSwap" title="Swap base and compare" aria-label="Swap base and compare">⇆</button>
        <label class="cmp-field"><span>compare</span><select id="cmpOther" class="select select-sm"></select></label>
      </div>
      <div id="cmpBody"></div>
      <div class="dlg-actions"><button class="btn" data-close>Close</button></div></div>`, true);
    const baseSel = $("#cmpBase"), otherSel = $("#cmpOther");

    const semRows = (list) => SEMS.filter((s) => list.some((r) => inPlan(r, s.key) && (!s.summer || r.semesters[s.key].on)))
      .concat(list.some((r) => r.parked.length) ? [{ key: PARK, label: "Parking lot" }] : []);
    const coursesIn = (r, k) => (k === PARK ? r.parked : r.semesters[k].courses);
    const offCell = (r, k) => !inPlan(r, k) ? '<span class="cmp-none" title="After graduation">graduated</span>'
      : isSummer(k) && !r.semesters[k].on ? '<span class="cmp-none">—</span>' : null;
    const semOf = (r, id) => SEM_KEYS.find((k) => r.semesters[k].courses.includes(id)) || (r.parked.includes(id) ? PARK : undefined);
    const statRows = (results) => {
      const cell = (fn) => results.map((x) => `<td class="${x.r.id === store.activeId ? "current" : ""}">${fn(x)}</td>`).join("");
      return `<tr><th>Class of</th>${cell((x) => x.r.classYear)}</tr>
        <tr><th>Graduating</th>${cell((x) => esc(gradDate(x.r)) + (gradOf(x.r) === "on-time" ? "" : ` <span class="cmp-early">${esc(GRAD[gradOf(x.r)].label)}</span>`))}</tr>
        <tr><th>Senior project</th>${cell((x) => esc(projectLabel(x.r)))}</tr>
        <tr><th>Courses toward major</th>${cell((x) => `<b>${x.a.majorCount}</b> / ${D.RULES.minCourses}`)}</tr>
        <tr><th>Problems</th>${cell((x) => `<span class="${x.a.errCount ? "num-err" : "num-ok"}">${x.a.errCount}</span>`)}</tr>
        <tr><th>Warnings</th>${cell((x) => `<span class="${x.a.warnCount ? "num-warn" : ""}">${x.a.warnCount}</span>`)}</tr>
        <tr><th>Checklist items</th>${cell((x) => `${x.a.checkDone}/${x.a.checkTotal}`)}</tr>`;
    };
    const head = (r) => `<th class="${r.id === store.activeId ? "current" : ""}">${esc(r.name)}<br><button class="btn btn-sm" style="margin-top:6px" data-open="${esc(r.id)}">${r.id === store.activeId ? "Current" : "Open"}</button></th>`;
    const extras = (r, k) => projectCards(r).filter((p) => p.sem === k).map((p) => `<span>${esc(p.code)}</span>`);
    const wrapCodes = (r, k, list) => `<div class="codes">${list.join("") || '<span class="none">—</span>'}</div>${k !== PARK && r.semesters[k].abroad ? '<div class="cmp-abroad">✈ abroad</div>' : ""}`;

    function drawPair() {
      const A = byId(base), B = byId(other);
      const results = [A, B].map((r) => ({ r, a: analyze(r) }));
      const counts = { base: 0, cmp: 0, moved: 0 };
      const codes = (r, k, o, side) => {
        const off = offCell(r, k);
        if (off) return off;
        const list = coursesIn(r, k).map((id) => {
          const ok = semOf(o, id);
          const code = esc(codeOf(getCourse(id, r)));
          if (!ok) { counts[side]++; return side === "base" ? `<span class="only-base" title="Only in “${esc(r.name)}”">− ${code}</span>` : `<span class="only-cmp" title="Only in “${esc(r.name)}”">+ ${code}</span>`; }
          if (ok !== k) { if (side === "base") counts.moved++; return `<span class="moved" title="In “${esc(o.name)}”: ${esc(semLabel(ok))}">${code}</span>`; }
          return `<span>${code}</span>`;
        });
        return wrapCodes(r, k, list.concat(extras(r, k)));
      };
      const rows = semRows([A, B]).map((s) => `<tr><th>${esc(s.label)}</th><td class="${A.id === store.activeId ? "current" : ""}">${codes(A, s.key, B, "base")}</td><td class="${B.id === store.activeId ? "current" : ""}">${codes(B, s.key, A, "cmp")}</td></tr>`).join("");
      const same = !counts.base && !counts.cmp && !counts.moved;
      const summary = same ? `<p class="cmp-summary">Same courses in the same semesters.</p>`
        : `<p class="cmp-summary">${counts.base ? `<span class="pill only-base">− ${counts.base} only in base</span>` : ""}${counts.cmp ? `<span class="pill only-cmp">+ ${counts.cmp} only in compare</span>` : ""}${counts.moved ? `<span class="pill moved">${counts.moved} in a different semester</span>` : ""}</p>`;
      $("#cmpBody").innerHTML = `${summary}<div class="compare-wrap"><table class="compare pair">
        <thead><tr><th></th>${head(A)}${head(B)}</tr></thead>
        <tbody>${statRows(results)}${rows}</tbody></table></div>
        <p class="cmp-legend"><span class="only-base">− only in base</span> <span class="only-cmp">+ only in compare</span> <span class="moved">different semester</span> (hover a course for details)</p>`;
    }
    function drawAll() {
      const results = rms.map((r) => ({ r, a: analyze(r) }));
      const sets = rms.map((r) => new Set(SEM_KEYS.flatMap((k) => r.semesters[k].courses).concat(r.parked)));
      const codes = (r, i, k) => {
        const off = offCell(r, k);
        if (off) return off;
        const list = coursesIn(r, k).map((id) => {
          const unique = sets.every((s, j) => j === i || !s.has(id));
          return `<span class="${unique ? "unique" : ""}" title="${unique ? "Only in this roadmap" : ""}">${esc(codeOf(getCourse(id, r)))}</span>`;
        });
        return wrapCodes(r, k, list.concat(extras(r, k)));
      };
      const rows = semRows(rms).map((s) => `<tr><th>${esc(s.label)}</th>${rms.map((r, i) => `<td class="${r.id === store.activeId ? "current" : ""}">${codes(r, i, s.key)}</td>`).join("")}</tr>`).join("");
      $("#cmpBody").innerHTML = `<p class="cmp-summary">Highlighted course codes appear in only one roadmap.</p><div class="compare-wrap"><table class="compare">
        <thead><tr><th></th>${rms.map(head).join("")}</tr></thead>
        <tbody>${statRows(results)}${rows}</tbody></table></div>`;
    }
    function draw() {
      compareOther = other;
      baseSel.innerHTML = opts(base, false);
      otherSel.innerHTML = opts(other, true);
      baseSel.disabled = other === "all";
      $("#cmpSwap").disabled = other === "all";
      if (other === "all") drawAll(); else drawPair();
      $$("[data-open]", dialog).forEach((b) => b.addEventListener("click", () => {
        store.activeId = b.dataset.open; selectedId = null; dialog.close(); save(); render();
      }));
    }
    // Picking the same roadmap on both sides swaps them, as GitHub's compare does.
    baseSel.addEventListener("change", () => { const v = baseSel.value; if (v === other) other = base; base = v; draw(); });
    otherSel.addEventListener("change", () => { const v = otherSel.value; if (v === base) base = other === "all" ? rms.find((r) => r.id !== v).id : other; other = v; draw(); });
    $("#cmpSwap").addEventListener("click", () => { [base, other] = [other, base]; draw(); });
    draw();
  }

  // ---------- Import / export ----------
  function download(filename, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "roadmap";

  function exportAs(kind) {
    const rm = active();
    const obj = exportObject(rm);
    if (kind === "json") download(`${slug(rm.name)}.json`, JSON.stringify(obj, null, 2), "application/json");
    else if (kind === "yaml") {
      if (!window.jsyaml) { toast("YAML support didn't load (offline?). Use JSON instead.", true); return; }
      download(`${slug(rm.name)}.yaml`, "# CatWalk: Data Science major roadmap (Davidson CIS)\n" + window.jsyaml.dump(obj, { lineWidth: 100 }), "text/yaml");
    } else if (kind === "all") {
      const all = { format: FORMAT + "-collection", version: 1, exported: new Date().toISOString(), roadmaps: store.roadmaps.map(exportObject) };
      download("catwalk-roadmaps.json", JSON.stringify(all, null, 2), "application/json");
    } else if (kind === "print") { selectedId = null; render(); setTimeout(() => window.print(), 50); }
  }

  function importFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let obj = null;
      const text = String(reader.result);
      try { obj = JSON.parse(text); }
      catch (e) {
        if (window.jsyaml) { try { obj = window.jsyaml.load(text); } catch (e2) { obj = null; } }
      }
      const list = obj && Array.isArray(obj.roadmaps) ? obj.roadmaps : [obj];
      const imported = list.map((o) => normalizeRoadmap(o)).filter(Boolean);
      if (!imported.length) { toast("That file doesn't look like a roadmap export.", true); return; }
      imported.forEach((rm) => {
        const base = rm.name.replace(/ \(imported(?: \d+)?\)$/, "");
        let n = 0;
        while (store.roadmaps.some((r) => r.name === rm.name)) { n++; rm.name = `${base} (imported${n > 1 ? " " + n : ""})`; }
        store.roadmaps.push(rm);
      });
      store.activeId = imported[imported.length - 1].id;
      selectedId = null;
      commit();
      toast(`Imported “${imported.map((r) => r.name).join("”, “")}”`);
    };
    reader.readAsText(file);
  }

  // ---------- Toasts ----------
  // action: optional { label, run } shown as a button (e.g., Undo); such toasts stay longer.
  function toast(msg, isErr, action) {
    const el = document.createElement("div");
    el.className = "toast" + (isErr ? " err" : "");
    el.textContent = msg;
    if (action) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "toast-act"; b.textContent = action.label;
      b.addEventListener("click", () => { el.remove(); action.run(); });
      el.appendChild(b);
    }
    $("#toasts").appendChild(el);
    setTimeout(() => el.remove(), action ? 9000 : isErr ? 5000 : 3200);
  }

  // ---------- Focus mode ----------
  // Just the board: hides the panels, the settings bar and most controls until Esc or "Exit focus mode".
  const inFocusMode = () => document.body.classList.contains("focus-mode");
  function setFocusMode(on) {
    document.body.classList.toggle("focus-mode", on);
    $("#btnFocus").setAttribute("aria-pressed", String(on));
    if (on) {
      $("#btnFocusExit").focus({ preventScroll: true });
      toast("Focus mode. Press Esc or “Exit focus mode” to bring the panels back.");
    } else $("#btnFocus").focus({ preventScroll: true });
    requestAnimationFrame(drawEdges);
  }

  // ---------- Theme ----------
  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* ignore */ }
  }

  // ---------- Drag and drop ----------
  function dropIndex(colBody, y) {
    const cards = $$(".card[data-id]:not(.dragging)", colBody);
    for (let i = 0; i < cards.length; i++) {
      const r = cards[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return { index: i, before: cards[i] };
    }
    return { index: cards.length, before: null };
  }
  function clearDropUi() {
    $$(".column.drag-over, .column.drag-deny").forEach((c) => c.classList.remove("drag-over", "drag-deny"));
    $$(".drop-marker").forEach((m) => m.remove());
  }

  function bindDnD() {
    document.addEventListener("dragstart", (e) => {
      const card = e.target.closest && e.target.closest(".card[data-id]");
      const item = e.target.closest && e.target.closest(".cat-item");
      if (card) { drag = { kind: "move", id: card.dataset.id }; card.classList.add("dragging"); }
      else if (item) drag = { kind: "add", id: item.dataset.id };
      else return;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", drag.id);
    });
    document.addEventListener("dragend", () => {
      drag = null;
      $$(".card.dragging").forEach((c) => c.classList.remove("dragging"));
      clearDropUi();
    });
    const board = $("#board");
    board.addEventListener("dragover", (e) => {
      if (!drag) return;
      const col = e.target.closest(".column");
      if (!col) return;
      if (!canPlace(active(), drag.id, col.dataset.sem)) {
        if (!col.classList.contains("drag-deny")) { clearDropUi(); col.classList.add("drag-deny"); }
        return; // no preventDefault: the browser shows "can't drop here"
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (!col.classList.contains("drag-over")) { clearDropUi(); col.classList.add("drag-over"); }
      const body = $(".col-body", col);
      const { before } = dropIndex(body, e.clientY);
      let marker = $(".drop-marker", body);
      if (!marker) { marker = document.createElement("div"); marker.className = "drop-marker"; }
      if (before) { if (marker.nextSibling !== before) body.insertBefore(marker, before); }
      else {
        const empty = $(".col-empty", body) || $(".add-summer", body);
        if (empty) { if (marker.nextSibling !== empty) body.insertBefore(marker, empty); }
        else if (body.lastElementChild !== marker) body.appendChild(marker);
      }
    });
    board.addEventListener("dragleave", (e) => {
      const col = e.target.closest(".column");
      if (col && !col.contains(e.relatedTarget)) { col.classList.remove("drag-over", "drag-deny"); const m = $(".drop-marker", col); if (m) m.remove(); }
    });
    board.addEventListener("drop", (e) => {
      if (!drag) return;
      const col = e.target.closest(".column");
      if (!col) return;
      e.preventDefault();
      const body = $(".col-body", col);
      const { index } = dropIndex(body, e.clientY);
      const id = drag.id;
      clearDropUi();
      drag = null;
      placeCourse(id, col.dataset.sem, index);
      select(id, false);
    });
  }

  // ---------- Events ----------
  function bindEvents() {
    $("#roadmapSelect").addEventListener("change", (e) => { store.activeId = e.target.value; selectedId = null; save(); render(); });
    $("#btnNew").addEventListener("click", newRoadmapDialog);
    $("#btnDuplicate").addEventListener("click", () => {
      const src = active();
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = uid(); copy.name = src.name + " (copy)"; copy.updated = Date.now(); copy.pristine = false;
      copy.copiedFrom = src.id; // Compare defaults to the original
      store.roadmaps.push(copy); store.activeId = copy.id;
      commit();
      toast(`Duplicated as “${copy.name}”. Change it and use Compare to see the difference.`);
    });
    $("#btnRename").addEventListener("click", async () => {
      const name = await promptDialog("Rename roadmap", "Name", active().name);
      if (name) { active().name = name; active().updated = Date.now(); save(); render(); } // renaming a sample keeps it up to date
    });
    $("#btnDelete").addEventListener("click", async () => {
      const rm = active();
      const sample = D.TEMPLATES.find((t) => t.key === rm.template);
      const ok = await confirmDialog("Delete roadmap?", `“${esc(rm.name)}” will be removed from this browser. ` + (sample
        ? `You can bring back a fresh copy of this sample anytime with <b>New</b> → <b>Start from</b>.`
        : `Export it first if you want a copy.`));
      if (!ok) return;
      const idx = store.roadmaps.indexOf(rm);
      const before = store.roadmaps.slice();
      store.roadmaps = store.roadmaps.filter((r) => r.id !== rm.id);
      if (!store.roadmaps.length) store.roadmaps.push(makeRoadmap("My roadmap"));
      store.activeId = store.roadmaps[Math.max(0, idx - 1)].id;
      selectedId = null;
      save(); render(); // not commit(): the roadmap now shown wasn't edited
      toast(`Deleted “${rm.name}”.`, false, { label: "Undo", run: () => {
        store.roadmaps = before; store.activeId = rm.id; selectedId = null;
        save(); render(); toast(`Restored “${rm.name}”.`);
      } });
    });
    $("#btnCompare").addEventListener("click", compareDialog);
    $("#btnHelp").addEventListener("click", helpDialog);
    if (D.repo) $("#lnkGitHub").href = D.repo; // single source of truth: data.js
    $("#btnAbout").addEventListener("click", aboutDialog);
    window.addEventListener("hashchange", openFromHash);

    const menu = $("#exportMenu"), btnExp = $("#btnExport");
    btnExp.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; btnExp.setAttribute("aria-expanded", !menu.hidden); });
    menu.addEventListener("click", (e) => { const b = e.target.closest("[data-export]"); if (b) { menu.hidden = true; exportAs(b.dataset.export); } });
    document.addEventListener("click", (e) => { if (!menu.hidden && !e.target.closest(".menu-wrap")) menu.hidden = true; });

    $("#btnImport").addEventListener("click", () => $("#importFile").click());
    $("#importFile").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ""; });
    $("#btnTheme").addEventListener("click", toggleTheme);
    $("#btnFocus").addEventListener("click", () => setFocusMode(true));
    $("#btnFocusExit").addEventListener("click", () => setFocusMode(false));

    $("#classYear").addEventListener("change", (e) => { active().classYear = Number(e.target.value); commit(); });
    $("#graduation").addEventListener("change", (e) => setGraduation(e.target.value));
    $("#seniorProject").addEventListener("click", (e) => {
      const b = e.target.closest("[data-sp]");
      if (b) { active().seniorProject = b.dataset.sp; commit(); }
    });

    $("#catalogSearch").addEventListener("input", (e) => { filters.q = e.target.value; renderCatalog(active()); });
    $("#catFilters").addEventListener("click", (e) => {
      const ch = e.target.closest(".chip");
      if (!ch) return;
      const cat = ch.dataset.cat || null;
      filters.cat = filters.cat === cat ? null : cat;
      renderCatalog(active());
    });
    $("#btnCustom").addEventListener("click", () => customCourseDialog());
    $("#showLines").addEventListener("change", (e) => $("#board").classList.toggle("hide-lines", !e.target.checked));

    $$(".tab").forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));
    $("#stats").addEventListener("click", (e) => {
      if (!e.target.closest("[data-open-checklist]")) return;
      showTab("checklist");
      if (dock.collapsed) setDockCollapsed(false);
    });
    $("#notes").addEventListener("input", (e) => { active().notes = e.target.value; active().updated = Date.now(); active().pristine = false; save(); });

    // Delegated clicks across catalog, board and panels.
    document.addEventListener("click", (e) => {
      const t = e.target;
      let el;
      if ((el = t.closest("[data-remove]"))) { e.stopPropagation(); removeCourse(el.dataset.remove); return; }
      if ((el = t.closest("[data-add]"))) { e.stopPropagation(); autoAdd(el.dataset.add); return; }
      if ((el = t.closest("[data-addpre]"))) { addPrereqBefore(el.dataset.addpre, Number(el.dataset.before)); return; }
      if ((el = t.closest("[data-abroad]"))) {
        const rm = active(); const k = el.dataset.abroad;
        if (noAbroad(rm, k) || !inPlan(rm, k)) return;
        rm.semesters[k].abroad = !rm.semesters[k].abroad;
        commit();
        if (rm.semesters[k].abroad) toast(abroadApproval(rm, k)
          ? `${semLabel(k)} marked as study abroad. This needs advance approval and is allowed only in specific circumstances.`
          : `${semLabel(k)} marked as study abroad. Add transfer courses with + Custom.`);
        return;
      }
      if ((el = t.closest("[data-summer-on]"))) {
        const rm = active(); const k = el.dataset.summerOn;
        rm.semesters[k].on = true;
        commit();
        toast(`Added ${termLabel(rm, k)}. Summer terms take transfer credit only.`);
        return;
      }
      if ((el = t.closest("[data-summer-add]"))) { customCourseDialog(null, el.dataset.summerAdd); return; }
      if ((el = t.closest("[data-summer-off]"))) {
        const rm = active(); const k = el.dataset.summerOff;
        const n = rm.semesters[k].courses.length;
        const off = () => {
          rm.parked.push(...rm.semesters[k].courses);
          rm.semesters[k].on = false; rm.semesters[k].courses = [];
          if (selectedId && placementOf(selectedId, rm) < 0) selectedId = null;
          commit();
        };
        if (!n) { off(); return; }
        confirmDialog(`Remove ${termLabel(rm, k)}?`, `Its ${n} transfer ${n === 1 ? "course moves" : "courses move"} to the parking lot, so you can drag ${n === 1 ? "it" : "them"} into another semester.`, "Remove")
          .then((ok) => { if (ok) off(); });
        return;
      }
      if ((el = t.closest("[data-editcustom]"))) { customCourseDialog(active().customCourses.find((c) => c.id === el.dataset.editcustom)); return; }
      if ((el = t.closest("[data-deletecustom]"))) {
        const rm = active(); const id = el.dataset.deletecustom;
        removeEverywhere(rm, id);
        rm.customCourses = rm.customCourses.filter((c) => c.id !== id);
        selectedId = null; commit(); return;
      }
      if ((el = t.closest("[data-select]"))) { const id = el.dataset.select; select(id); scrollToCard(id); return; }
      if ((el = t.closest("#board .card[data-id]"))) { select(el.dataset.id); return; }
      if ((el = t.closest(".cat-item"))) { select(el.dataset.id); return; }
      if (t.closest("#board") && !t.closest(".card")) { if (selectedId) select(null, false); }
    });

    document.addEventListener("change", (e) => {
      if (e.target.id === "detSem" && selectedId && e.target.value) placeCourse(selectedId, e.target.value);
    });

    document.addEventListener("keydown", (e) => {
      if (dialog.open) return;
      const card = e.target.closest && e.target.closest("#board .card[data-id]");
      if (card) {
        const id = card.dataset.id;
        const idx = placementOf(id);
        if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeCourse(id); return; }
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(id); return; }
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          const step = e.key === "ArrowRight" ? 1 : -1;
          if (isParked(id)) { if (step > 0) return; }
          let j = isParked(id) ? SEM_KEYS.length - 1 : idx + step;
          while (j >= 0 && j < SEM_KEYS.length && !canPlace(active(), id, SEM_KEYS[j])) j += step;
          if (j >= 0 && j < SEM_KEYS.length) placeCourse(id, SEM_KEYS[j]);
          else if (step > 0 && idx > 0) placeCourse(id, PARK);
          return;
        }
      }
      const item = e.target.closest && e.target.closest(".cat-item");
      if (item && (e.key === "Enter" || e.key === "+")) { e.preventDefault(); autoAdd(item.dataset.id); return; }
      if (e.key === "Escape") {
        // First Esc clears a selection; the next one leaves focus mode (unless the easter egg is open).
        if (selectedId) select(null, false);
        else if (inFocusMode() && !$("#egg")) setFocusMode(false);
      }
    });

    const ro = new ResizeObserver(() => requestAnimationFrame(drawEdges));
    ro.observe($("#board"));
    window.addEventListener("resize", () => requestAnimationFrame(drawEdges));
    window.addEventListener("storage", (e) => {
      if (e.key === null || (e.key === STORE_KEY && e.newValue === null)) { location.reload(); return; } // wiped in another tab
      if (e.key === STORE_KEY) { store = loadStore(); render(); }
    });
    bindDnD();
  }

  // ---------- Boot ----------
  store = loadStore();
  save();
  bindEvents();
  bindDock();
  bindEasterEgg();
  applyDock();
  render();
  openFromHash();
  try { if (sessionStorage.getItem("dsplanner.wiped")) { sessionStorage.removeItem("dsplanner.wiped"); toast("All CatWalk data deleted. You're starting fresh."); } } catch (e) { /* ignore */ }
})();
