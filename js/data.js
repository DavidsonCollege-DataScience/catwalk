/*
 * Course data for CatWalk, the Data Science (CIS) major planner.
 *
 * Everything the app knows about courses, prerequisites and recommendations
 * lives in this file, so it can be updated without touching app.js.
 *
 * Sources: the Davidson College 2026–27 Catalog and the public course schedule
 * API (https://api.davidson.edu/api/public/v2/courses). The catalog wins where
 * they disagree. Each course's `prereqText` holds the official wording; run
 * `node tools/update-schedule.mjs` to refresh js/schedule.js and list courses
 * whose live wording has changed.
 *
 * Prerequisite syntax (the `prereq` field):
 *   "CSC 221"                      a single course
 *   { all: [ ... ] }               every item is required
 *   { any: [ ... ] }               one item is enough
 *   { group: "STATS" }             any course in a named group (see GROUPS)
 *   { soft: true, ...node }        recommended rather than enforced:
 *                                  a warning instead of an error
 *   { any: [...], short, label }   optional wording for an "any" node
 */

window.DS_DATA = (function () {
  // ---- Categories: drive card colors, catalog filters and breadth checks ----
  const CATEGORIES = {
    // short: label for the filter chips
    stats:      { label: "Statistics & modeling", short: "Stats", hue: "blue" },
    computing:  { label: "Computing", short: "Computing", hue: "violet" },
    data:       { label: "Data engineering", short: "Data eng.", hue: "teal" },
    ml:         { label: "Machine learning & AI", short: "ML & AI", hue: "orange" },
    viz:        { label: "Visualization & communication", short: "Viz & comm", hue: "pink" },
    ethics:     { label: "Ethics & society", short: "Ethics", hue: "green" },
    math:       { label: "Mathematics", short: "Math", hue: "amber" },
    domain:     { label: "Domain / application", short: "Domain", hue: "stone" },
    transfer:   { label: "Transfer / abroad", short: "Transfer", hue: "cyan" },
    project:    { label: "Capstone / thesis", hue: "red" },
  };

  // ---- Named "any of" groups used in prerequisites ----
  const GROUPS = {
    PROG: {
      label: "Intro programming (CSC 121 or equivalent)", short: "intro programming",
      courses: ["CSC 121", "CSC 120", "CSC 209", "CSC 240"],
    },
    STATS: {
      label: "Intro statistics (MAT 104/105 or equivalent)", short: "intro stats",
      courses: ["MAT 105", "MAT 104", "BIO 240", "ECO 204", "POL 182", "PSY 300", "SOC 201"],
    },
    CALC: {
      label: "Calculus I or equivalent", short: "calculus",
      courses: ["MAT 111", "MAT 112", "MAT 113", "MAT 140", "MAT 150", "MAT 160"],
    },
  };

  // ---- Courses ----
  // id: canonical code. aliases: cross-listings. cat: primary category.
  // also: extra categories for breadth checks. terms: typical offering (info only).
  // prereqText: the catalog/schedule prerequisite wording that `prereq` encodes.
  //   tools/update-schedule.mjs flags any course whose live text no longer matches.
  // exclusive: can't take both (either order).
  // closedTo: closed to students who already have credit for these (order matters).
  // checkCatalog: no prerequisite text captured; students are told to check the catalog.
  // prereqOnly: a major prerequisite that isn't counted toward the major's course total.
  // core: a core requirement of the major (a tag shown alongside the course's category).
  // steerTo: count this course only if already taken; if planned for later, suggest the given course.
  // variableTitle: section titles vary (independent study, topics); skip title checks.
  const STAT_CREDIT = ["MAT 104", "MAT 105", "BIO 240", "ECO 204", "MAT 341", "POL 182", "PSY 300", "SOC 201"];
  const others = (list, self) => list.filter((x) => x !== self);

  const COURSES = [
    // Major prerequisites: intro programming
    { id: "CSC 121", prereqOnly: true, title: "Programming and Problem Solving", cat: "computing",
      closedTo: ["CSC 120", "CSC 240", "CSC 209"],
      prereqText: "Not open to students with credit for CSC 120 (= DIG 120), CSC 240 (=PHY 240), or CSC 209 (= BIO 209).",
      desc: "Introductory programming. A major prerequisite: required, but ideally done before you declare." },
    { id: "CSC 120", prereqOnly: true, aliases: ["DIG 120"], title: "Programming in the Humanities", cat: "computing",
      closedTo: ["CSC 121", "CSC 240", "CSC 209"],
      prereqText: "Not open to students with credit for CSC 121, PHY 240, or CSC 209 (= BIO 209).",
      desc: "Intro programming alternative to CSC 121." },
    { id: "CSC 209", prereqOnly: true, aliases: ["BIO 209"], title: "Bioinformatics Programming", cat: "computing",
      closedTo: ["CSC 120", "CSC 121", "CSC 240"],
      prereqText: "Not open to students with credit for CSC 120 (=DIG 120), CSC 121 or PHY 240.",
      desc: "Python-based intro programming; an alternative to CSC 121." },
    { id: "CSC 240", prereqOnly: true, aliases: ["PHY 240"], title: "Computational Physics", cat: "computing", terms: "Spring",
      // Co-requisite (PHY 120/125/130) isn't modeled: the planner only checks earlier semesters.
      prereqText: "Co-requisite : Physics 120, 125, or 130 at Davidson or permission of the instructor. (Spring) Students with credit for CSC 121, MAT 150, and MAT 235 should take MAT 315 instead of PHY 240.",
      desc: "Intro programming alternative to CSC 121." },

    // Major prerequisites: intro statistics
    { id: "MAT 105", prereqOnly: true, title: "Introduction to Statistics", cat: "stats",
      closedTo: others(STAT_CREDIT, "MAT 105"),
      prereqText: "Not open to students with credit or concurrent registration in any college-level statistics course (e.g., BIO 240, ECO 204, MAT 104, MAT 341, POL 182, or SOC 201)",
      desc: "Intro statistics with a justice, equality and community theme. A major prerequisite." },
    { id: "MAT 104", prereqOnly: true, title: "Introduction to Statistics", cat: "stats",
      closedTo: others(STAT_CREDIT, "MAT 104"),
      prereqText: "Not open to students with credit or concurrent registration in any college-level statistics course (e.g., BIO 240, ECO 204, MAT 105, MAT 341, POL 182, or SOC 201)",
      desc: "Intro statistics; an alternative to MAT 105." },
    { id: "BIO 240", prereqOnly: true, title: "Biostatistics for Life Scientists", cat: "stats",
      prereq: { any: ["BIO 111", "BIO 112", "BIO 113", "BIO 114", "BIO 115", "BIO 116", "CHE 115", "ENV 101", "ENV 201"], short: "an intro BIO, CHE 115, or ENV 101/201" },
      prereqText: "Completion of ONE of the following required: BIO 111, BIO 112, BIO 113, BIO 114, BIO 115, BIO 116, CHE 115, or ENV 101 or 201",
      desc: "Discipline-based intro statistics; satisfies the intro stats prerequisite." },
    { id: "ECO 204", prereqOnly: true, title: "Statistics and Basic Econometrics", cat: "stats",
      prereq: "ECO 101",
      prereqText: "ECO 101 Do not take this course if you have taken ECO 105.",
      desc: "Discipline-based intro statistics; satisfies the intro stats prerequisite." },
    { id: "POL 182", prereqOnly: true, title: "Intro to Political Science Research Methods", cat: "stats",
      prereqText: "Not open to first-year students.",
      desc: "Discipline-based intro statistics; satisfies the intro stats prerequisite." },
    { id: "PSY 300", prereqOnly: true, title: "Research Design and Statistics 2", cat: "stats",
      prereq: "PSY 200",
      prereqText: "PSY 200",
      desc: "Discipline-based intro statistics; satisfies the intro stats prerequisite." },
    { id: "SOC 201", prereqOnly: true, title: "Social Statistics", cat: "stats",
      closedTo: others(STAT_CREDIT, "SOC 201"),
      prereqText: "Cannot be taken after another college-level introductory statistics course (such as ECO 204, POL 182, or MAT 341).",
      desc: "Discipline-based intro statistics; satisfies the intro stats prerequisite." },

    { id: "DAT 110", aliases: ["CSC 110"], title: "Data Science and Society", cat: "ethics", also: ["viz"], core: true,
      prereqText: "",
      desc: "Intro data science in R: programming, visualization and statistical analysis applied to questions of social and economic justice. A core requirement of the major." },

    // Mathematics
    { id: "MAT 111", prereqOnly: true, title: "Calculus I", cat: "math",
      prereqText: "Not open to students with one semester of a high school or college course about calculus. (Fall)",
      desc: "For students with no previous exposure to calculus." },
    { id: "MAT 112", prereqOnly: true, title: "Calculus I and Modeling", cat: "math", closedTo: ["MAT 111"],
      prereqText: "No exposure to calculus is expected Math 112 is not open for students with credit for Math 111" },
    { id: "MAT 113", title: "Calculus II", cat: "math", prereq: { any: ["MAT 111", "MAT 112"] },
      prereqText: "Mathematics 111 or 112 or equivalent preparation." },
    { id: "MAT 140", title: "Multivariable and Discrete Mathematics", cat: "math",
      prereq: { any: ["MAT 111", "MAT 112"] }, closedTo: ["MAT 150", "MAT 160"],
      prereqText: "MAT 111 or 112 or equivalent preparation. Not open to students with credit for MAT 150 or MAT 160.",
      desc: "Partial derivatives, optimization, matrix methods, graph theory and probability." },
    { id: "MAT 150", title: "Linear Algebra", cat: "math", prereq: { any: ["MAT 111", "MAT 112"] },
      prereqText: "MAT 111 or MAT 112",
      desc: "Taught with Mathematica; applications include least squares and graph theory." },
    { id: "MAT 160", title: "Calculus III", cat: "math", prereq: "MAT 113",
      prereqText: "Mathematics 113." },
    { id: "MAT 230", title: "Sets and Proofs", cat: "math",
      prereq: { any: ["MAT 113", "MAT 140", "MAT 150", "MAT 160"] },
      prereqText: "Credit for one of MAT 113, MAT 140, MAT 150, or MAT 160 from a course taken at Davidson, or permission of the instructor.",
      desc: "Proof-writing and discrete structures. Gateway to CSC 370, 371 and 372. Note: the prerequisite must be a course taken at Davidson; AP or transfer credit doesn't count." },
    { id: "MAT 210", title: "Mathematical Modeling", cat: "math", also: ["stats"],
      prereq: { all: [{ any: ["MAT 140", "MAT 150"] }, { group: "PROG" }] },
      prereqText: "MAT 140 or MAT 150, and one of CSC 120, CSC 121, CSC 240, or CSC 209.",
      desc: "Monte Carlo, Markov chains, optimization and agent-based models." },
    { id: "MAT 340", title: "Probability", cat: "math", also: ["stats"], terms: "Fall",
      prereq: { all: ["MAT 113", { any: ["MAT 140", "MAT 160"] }] },
      prereqText: "Mathematics 113, and either 140 or 160. (Fall)" },
    { id: "MAT 341", title: "Mathematical Statistics", cat: "stats", also: ["math"], terms: "Spring",
      prereq: "MAT 340",
      prereqText: "Mathematics 340. (Spring)" },

    // Statistics & modeling
    { id: "DAT 205", title: "Statistical Linear Models", cat: "stats", core: true,
      prereq: { all: [
        { any: [{ group: "STATS" }, "ECO 205"], short: "intro stats", label: "Intro statistics equivalent to MAT 104/105" },
        { soft: true, group: "CALC", short: "calculus proficiency (differentiation)", label: "Proficiency in calculus (differentiation)" },
      ] },
      // The schedule API text reads "ECO 105", a nonexistent course; the intended course is ECO 205.
      prereqText: "An introductory statistics course equivalent to MAT 104/105 (e.g., BIO 240, ECO 205, POL 182, PSY 300, SOC 201). Proficiency in calculus (differentiation).",
      desc: "OLS, GLMs, two-way ANOVA, mixed models and diagnostics, with a real-world project. A core requirement of the major; ECO 205 is a near-equivalent." },
    { id: "ECO 205", title: "Econometrics", cat: "stats", also: ["domain"], steerTo: "DAT 205",
      prereq: { all: ["ECO 101", "ECO 204", { group: "CALC" }] },
      prereqText: "Economics 101 and Economics 204. Calculus I or equivalent.",
      desc: "Counts toward the DAT 205 core requirement only if you've already taken it. If you haven't, plan DAT 205 instead." },
    { id: "DAT 305", title: "Bayesian Statistics", cat: "stats",
      prereq: { all: [
        { any: [{ group: "STATS" }, "MAT 341"], short: "intro stats (or MAT 341)" },
        { soft: true, any: ["MAT 113", "MAT 140", "MAT 160"], short: "calculus proficiency (e.g., MAT 113 or 140)", label: "Calculus proficiency (e.g., MAT 113 or MAT 140)" },
        { soft: true, any: ["CSC 121", "DAT 110"], short: "strong R or CSC 121", label: "Strong foundation in R (e.g., DAT 110) or CSC 121" },
      ] },
      prereqText: "A semester of college-level introductory statistics course in Sociology, Economics, Political Science, Psychology, or Mathematics, such as SOC 201, ECO 204, POL 182, or MAT 341. Proficiency in calculus (e.g. Math 113 or MAT140). Strong foundational knowledge in R or CSC 121.",
      desc: "Conjugate and hierarchical models, MCMC, model building and diagnostics, with a course project." },
    { id: "DAT 385", aliases: ["ECO 385"], title: "Forecasting", cat: "stats", also: ["viz"],
      prereq: { group: "STATS" },
      prereqText: "An introductory statistics course equivalent to MAT 104/105 (e.g., BIO 240, ECO 204, POL 182, PSY 300, SOC 201).",
      desc: "Regression, exponential smoothing, ARIMA, and forecast evaluation, with written reports and presentations. (Registered as ECO 385, the listed prerequisite is ECO 204.)" },

    // Computing
    { id: "CSC 221", title: "Data Structures", cat: "computing", prereq: { group: "PROG" },
      prereqText: "CSC/DIG 120, CSC 121, BIO/CSC 209, PHY 240, or permission of instructor.",
      desc: "Gateway to most upper-level CSC courses, including Data Visualization and Machine Learning." },

    // Data engineering
    { id: "DAT 153", title: "Database Programming", cat: "data",
      prereq: { any: ["DAT 110", "CSC 121", "CSC 240", "CSC 209", "CSC 120"] }, exclusive: ["CSC 353"],
      prereqText: "one of CSC 110, CSC 121, CSC 240, CSC 209, or DIG 120 Not open to students with credit for or enrolled in CSC 353",
      desc: "Applied SQL, database design, and intros to non-relational data, APIs, ETL and BI." },
    { id: "CSC 353", title: "Database Systems", cat: "data", also: ["computing"], prereq: "CSC 221", exclusive: ["DAT 153"],
      prereqText: "CSC 221",
      desc: "Database theory: indexing, concurrency control, parallelism. Can't be taken with DAT 153." },
    // Instructor's title; the registrar is updating the catalog/schedule ("Data Integration/Engineering and Analytics").
    { id: "DAT 342", title: "Data Engineering", cat: "data",
      prereq: { all: ["CSC 221", { any: ["DAT 153", "CSC 353"] }] },
      prereqText: "CSC 221, and either one of DAT 153 (Database Programming) or CSC 353 (Database Systems)",
      desc: "Data engineering: pipelines, warehouses, lakehouses, streaming and batch processing." },

    // Machine learning & AI
    { id: "CSC 171", title: "Applied Machine Learning", cat: "ml",
      prereq: { all: [{ soft: true, group: "STATS" }, { soft: true, any: [{ group: "PROG" }, "DAT 110"], short: "programming experience" }] },
      prereqText: "Comprehension of basic probability and statistics, and prior programming experience with a language like python, R or Java.",
      desc: "Applied survey of regression, classification, ensembles and dimensionality reduction." },
    { id: "CSC 370", title: "Machine Reasoning", cat: "ml", also: ["computing"],
      prereq: { all: ["CSC 221", { any: ["CSC/MAT 220", "MAT 230"] }] },
      prereqText: "CSC 221 and one of CSC/MAT 220, or MAT 230",
      desc: "Search, planning, reinforcement learning, knowledge representation." },
    { id: "CSC 371", title: "Machine Learning", cat: "ml", also: ["computing"],
      prereq: { all: ["CSC 221", { any: ["CSC/MAT 220", "MAT 230"] }] },
      prereqText: "CSC 221 and one of CSC/MAT 220 or MAT 230",
      desc: "ML algorithms and theory: regression, classification, ensembles, dimensionality reduction." },
    { id: "CSC 372", title: "Natural Language Processing", cat: "ml", also: ["computing"],
      prereq: { all: ["CSC 221", { any: ["CSC/MAT 220", "MAT 230"] }] },
      prereqText: "CSC 221 and one of CSC/MAT 220 or MAT 230" },
    { id: "CSC 374", title: "Deep Learning", cat: "ml", also: ["computing"],
      prereq: { all: ["CSC 221", "MAT 150"] },
      prereqText: "CSC 221 and MAT 150",
      desc: "SGD, network architectures and hyperparameters; implement networks from scratch." },

    // Visualization & communication
    { id: "CSC 362", title: "Data Visualization", cat: "viz", also: ["computing"], prereq: "CSC 221",
      prereqText: "CSC 221",
      desc: "Perception, color maps, interaction and visualization design." },

    // Ethics & society
    { id: "CSC 275", aliases: ["DIG 275"], title: "Critical AI Studies", cat: "ethics", prereqText: "",
      desc: "Ethical, social and cultural dimensions of AI: power, justice, labor and the environment." },
    { id: "DIG 210", title: "Data Culture", cat: "ethics", terms: "Fall", prereqText: "(Fall)" },
    { id: "DIG 211", title: "Surveillance Culture", cat: "ethics", prereqText: "" },
    { id: "POL 328", title: "Politics of Information", cat: "ethics", also: ["domain"], checkCatalog: true },

    // Domain / application electives from the DS minor list
    { id: "BIO 151", title: "Use and Misuse of Data in Biology", cat: "domain", checkCatalog: true },
    { id: "BIO 309", title: "Genomics", cat: "domain",
      prereq: { all: [
        { any: ["BIO 111", "BIO 113", "BIO 115"] },
        { any: ["BIO 112", "BIO 114", "BIO 116"] },
        { any: ["BIO 201", "BIO 202", "BIO 208", "BIO 238", "BIO 209", "BIO 303", "BIO 306", "BIO 336", "BIO 307", "BIO 337", "BIO 333", "BIO 343"], short: "a 200/300-level BIO course" },
      ] },
      prereqText: "Successful completion of BIO 111/113/115 and 112/114/116 and one of the following: BIO 201, 202, 208/238, 209, 303, 306/336, 307/337, 333, or 343 are required. Satisfies group A only in combination with BIO 343." },
    { id: "ECO 101", title: "Introductory Economics", cat: "domain", prereqText: "",
      desc: "Prerequisite for ECO 204 and ECO 205." },
    { id: "ECO 316", title: "Computational Economics", cat: "domain", also: ["computing"],
      prereq: "ECO 204",
      prereqText: "Economics 204 or permission of the instructor." },
    { id: "EDU 291", title: "Data in Education", cat: "domain", prereqText: "" },
    { id: "ENV 237", title: "Intro to Interdisciplinary GIS", cat: "domain", also: ["viz"],
      prereq: { any: ["ENV 101", "ENV 102", "ENV 103", "ENV 201", "ENV 202", "ENV 203"], short: "an intro ENV course" },
      prereqText: "ENV 101/102/103/201/202/203 or permission of the instructor." },
    { id: "DIG 270", title: "Digital Maps, Space, and Place", cat: "domain", also: ["viz"], prereqText: "" },
    { id: "ANT 377", title: "Imaging the Earth", cat: "domain", checkCatalog: true },
    { id: "PSY 313", title: "Psychological Research: Quantitative", cat: "domain", also: ["stats"],
      prereq: "PSY 200",
      prereqText: "PSY 200 or permission of the instructor." },
    { id: "PSY 367", title: "Psychological Modeling", cat: "domain", also: ["stats"],
      prereq: { all: ["PSY 101", { soft: true, group: "STATS", short: "a statistics course" }] },
      prereqText: "Students should have previously completed PSY 101. A statistics course in any department is also recommended. Instructor permission may override the requirements." },
    { id: "SOC 391", title: "Survey Research Methods", cat: "domain", also: ["stats"], prereqText: "" },
    { id: "SOC 392", title: "Quantitative Data Analysis", cat: "domain", also: ["stats"],
      prereq: { any: [{ group: "STATS" }, "MAT 341"], short: "intro stats (or MAT 341)" },
      prereqText: "A semester of college-level introductory statistics course in Sociology, Economics, Political Science, Psychology, or Mathematics, such as SOC 201, ECO 204, POL 182, or MAT 341." },

    // Section titles vary by topic (e.g., Spring 2026's "Data Engineering" pilot), so the schedule check skips its title.
    { id: "DAT 395", title: "Independent Study", cat: "domain", variableTitle: true, desc: "Requires a faculty sponsor." },
  ];

  // ---- Semesters (columns). offset = years before graduation, for labels. ----
  const SEMESTERS = [
    { key: "prior",      label: "Before declaring", sub: "Completed or in progress", prior: true },
    { key: "soph-spring", label: "Sophomore Spring", term: "Spring", yearOffset: -2 },
    // Optional summer terms (off until a student adds one); transfer credit only.
    { key: "summer1",     label: "Rising Junior Summer", short: "Summer", term: "Summer", yearOffset: -2, summer: true, after: "soph-spring" },
    { key: "jr-fall",     label: "Junior Fall",      term: "Fall",   yearOffset: -2 },
    { key: "jr-spring",   label: "Junior Spring",    term: "Spring", yearOffset: -1 },
    { key: "summer2",     label: "Rising Senior Summer", short: "Summer", term: "Summer", yearOffset: -1, summer: true, after: "jr-spring" },
    { key: "sr-fall",     label: "Senior Fall",      term: "Fall",   yearOffset: -1 },
    { key: "sr-spring",   label: "Senior Spring",    term: "Spring", yearOffset: 0 },
  ];

  // ---- Graduation timing ----
  // `last` is the final semester; later semesters leave the board. Study abroad policy follows
  // the final semester: none in it, and the semester before needs advance approval (allowed,
  // with a warning). On time, those are Senior Spring and Senior Fall.
  // https://educationabroad.davidson.edu/index.cfm?FuseAction=Abroad.ViewLink&Parent_ID=0&Link_ID=86BC469D-26B9-58D3-F5A7E43066CEC1BA
  const GRADUATION = {
    "on-time": { label: "On time", last: "sr-spring", month: "May", yearOffset: 0 },
    "early-1": { label: "1 semester early", last: "sr-fall", month: "Dec.", yearOffset: -1 },
    "early-2": { label: "2 semesters early", last: "jr-spring", month: "May", yearOffset: -1 },
  };

  // ---- Senior project options (CIS) ----
  // `when` picks each card's semester from the student's graduation timing: "Fall" or "Spring"
  // is the last fall or spring semester before graduating; "last" and "secondLast" are the
  // final two semesters. CIS (Dec. 2026): early graduates usually do a one-semester capstone,
  // most often in their final semester; junior spring has happened. Rarely a thesis.
  const SENIOR_PROJECTS = {
    "capstone-fall":   { label: "Capstone (fall)", short: "Capstone", cards: [{ when: "Fall", code: "CIS 495", title: "Capstone" }] },
    "capstone-spring": { label: "Capstone (spring)", short: "Capstone", cards: [{ when: "Spring", code: "CIS 495", title: "Capstone" }] },
    "thesis":          { label: "Thesis (fall + spring)", short: "Thesis", cards: [
      { when: "secondLast", code: "CIS 495", title: "Thesis I" },
      { when: "last", code: "CIS 496", title: "Thesis II" },
    ] },
    "none":            { label: "Not decided", short: "None", cards: [] },
  };

  // ---- Recommendations shown in the checklist ----
  const RULES = {
    typicalLoad: 4, // Davidson's standard course load per semester
    minCourses: 10, // CIS minimum, excluding major prerequisites; the capstone/thesis counts
    prerequisites: [
      { label: "Intro programming", hint: "CSC 121 or equivalent", any: GROUPS.PROG.courses },
      { label: "Intro statistics", hint: "MAT 105/104 or equivalent", any: GROUPS.STATS.courses },
    ],
    // acceptedIfCompleted: also satisfies the requirement, but only if already taken
    // (placed in "Before declaring"); students planning ahead are steered to `any`.
    core: [
      { label: "Data Science and Society", hint: "DAT/CSC 110", any: ["DAT 110"] },
      { label: "Statistical Linear Models", hint: "DAT 205", any: ["DAT 205"], acceptedIfCompleted: ["ECO 205"] },
    ],
    strongly: [],
    // Suggested breadth: not an official CIS requirement.
    breadth: [
      { label: "Data structures", any: ["CSC 221"] },
      { label: "Data engineering", cats: ["data"], hint: "e.g., DAT 153, DAT 342, CSC 353" },
      { label: "Machine learning", cats: ["ml"], hint: "e.g., CSC 371, CSC 370, CSC 374" },
      { label: "Visualization & communication", cats: ["viz"], hint: "e.g., DAT 110, CSC 362, DAT 385, ENV 237" }, // includes DAT 110
      { label: "Ethics & society", cats: ["ethics"], hint: "e.g., DAT 110, CSC 275, DIG 210, DIG 211" }, // includes DAT 110
      { label: "Math beyond calculus", any: ["MAT 140", "MAT 150", "MAT 230", "MAT 340"] },
      { label: "Domain sequence (2 courses)", cats: ["domain"], min: 2, hint: "Add courses from your application area, or + Custom." },
    ],
  };

  // ---- Starter templates ----
  // `key` identifies a sample. Sample roadmaps a student hasn't edited are rebuilt from
  // these definitions on load, so changes here reach browsers that already have them.
  const TEMPLATES = [
    {
      key: "applied-stats",
      name: "Sample: applied statistics path",
      seniorProject: "capstone-fall",
      semesters: {
        "prior": ["CSC 121", "MAT 105", "MAT 111"],
        "soph-spring": ["DAT 110", "DAT 205", "MAT 140"],
        "jr-fall": ["CSC 221", "DAT 153", "MAT 230"],
        "jr-spring": ["DAT 305", "DAT 385", "CSC 362"],
        "sr-fall": ["DAT 342", "CSC 371"],
        "sr-spring": ["SOC 392", "DIG 211"],
      },
    },
    {
      key: "computing-ml-abroad",
      name: "Sample: computing & ML path, abroad junior spring",
      seniorProject: "thesis",
      abroad: ["jr-spring"],
      customCourses: [
        { id: "X-abroad1", code: "Transfer", title: "Statistics elective abroad (pre-approved)", cat: "transfer" },
      ],
      semesters: {
        "prior": ["CSC 121", "MAT 105", "MAT 111", "MAT 113"],
        "soph-spring": ["CSC 221", "DAT 110", "MAT 150"],
        "jr-fall": ["MAT 230", "DAT 205", "DAT 153"],
        "jr-spring": ["X-abroad1"],
        "sr-fall": ["CSC 371", "CSC 362"],
        "sr-spring": ["CSC 374", "CSC 275"],
      },
    },
  ];

  return { CATEGORIES, GROUPS, COURSES, SEMESTERS, GRADUATION, SENIOR_PROJECTS, RULES, TEMPLATES,
    catalogNote: "Prerequisites from the Davidson College 2026–27 Catalog.",
    // Easter egg: type the word (outside a text box) or triple-click the logo. Plays Apple's free
    // 30-second preview of Right Said Fred's "I'm Too Sexy" (no ads, no account). `track` is the
    // iTunes track ID: if the `preview` link ever stops working, CatWalk searches iTunes for
    // `search` and takes that track's fresh link. `start` skips that many seconds into the
    // preview; `volume` is the starting volume (0 to 1). Set to null to turn the egg off.
    easterEgg: {
      word: "catwalk",
      track: 715829705,
      search: "Right Said Fred I'm Too Sexy",
      preview: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/a2/aa/3c/a2aa3c56-b1db-64f8-24fc-61b0cd33149b/mzaf_16162324708631397233.plus.aac.p.m4a",
      link: "https://music.apple.com/us/album/im-too-sexy/715829294?i=715829705",
      start: 0,
      volume: 0.5, // starting volume, 0 to 1
      fadeOut: 3, // seconds the song fades out at the end of the clip (0 for none)
      // GIPHY clip shown (silent, looping) while the song plays. Loaded from GIPHY, credited
      // with a link back to `page`. Set to null to leave it out.
      gif: {
        id: "K2hWvw8FEava8",
        page: "https://giphy.com/gifs/zoolander-walk-off-derek-K2hWvw8FEava8",
        alt: "The runway walk-off from Zoolander",
      },
    },
    // Show "Prereq" labels on major-prerequisite courses (catalog tag and filter, board badge,
    // Course details). Off: the courses still don't count toward the major either way.
    prereqLabels: false,
    // Public source code (top-bar GitHub button and About page).
    repo: "https://github.com/DavidsonCollege-DataScience/catwalk",
    // Shown on the About page.
    contact: { name: "Prof. Benbow", email: "pebenbow@davidson.edu" },
    // YouTube walkthrough shown in the Help dialog. Paste any YouTube link
    // (watch, youtu.be, shorts or embed); leave "" to show "coming soon".
    helpVideo: "https://youtu.be/8YppSNLYTMY",
    // Shown in the catalog, the checklist and the README.
    opinionNote: "The course categories and the checklist reflect Prof. Benbow's opinions only. They are not an official position of the Davidson Data Science department." };
})();
