(function () {
  "use strict";

  const P = window.ROADMAP;        // 15-month route: stages, concepts, checklist, toolkit
  const G = window.GENERATED;      // course rows, extra resources and notes for both routes
  const M = window.ROUTES_META;    // stage names and the shared milestones
  if (!P || !G || !M) return;
  const KEY = "ai-roadmap-progress-v1";
  const PREFS_KEY = "ai-roadmap-prefs-v1";
  const ROUTE_IDS = ["agents", "foundations"];
  const LEVELS = [["MUST", "Must"], ["SHOULD", "Should"], ["ADVANCED", "Advanced"], ["EXPERT", "Expert"], ["ARCHITECT", "Architect"]];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const link = (url, html, cls) => `<a href="${esc(url)}" target="_blank" rel="noopener"${cls ? ` class="${cls}"` : ""}>${html}</a>`;
  const lcFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

  // =====================================================================
  // Progress storage (same key and shape as earlier versions, so old ticks survive)
  // =====================================================================
  let storageOK = true;
  function load(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
    catch (e) { storageOK = false; return null; }
  }
  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); storageOK = true; }
    catch (e) { storageOK = false; }
  }
  const saved = load(KEY);
  const state = { done: saved && saved.done && typeof saved.done === "object" && !Array.isArray(saved.done) ? saved.done : {} };
  const prefs = Object.assign({ route: null }, load(PREFS_KEY) || {});

  function save() { store(KEY, { version: 1, done: state.done }); updateStorageNote(); }
  function setDone(id, on) { if (on) state.done[id] = true; else delete state.done[id]; save(); }
  function updateStorageNote() {
    $("#storage-note").textContent = storageOK
      ? "Progress is saved in this browser."
      : "Browser storage is unavailable. Export progress to keep a copy.";
  }

  // =====================================================================
  // The two routes
  // =====================================================================
  function tierOf(action) {
    const a = action.toLowerCase();
    if (a.startsWith("learn deeply")) return "deep";
    if (a.startsWith("complete")) return "complete";
    return "brief";
  }

  function agentItem(r, optional) {
    const single = r.links.length === 1 ? r.links[0] : null;
    return {
      id: "AE-" + r.num, title: r.title, provider: r.provider, cost: r.cost,
      url: single ? single.url : null, links: r.links.length > 1 ? r.links : null,
      when: r.when, topics: r.topics, practiceHtml: r.practiceHtml,
      action: r.action, tier: tierOf(r.action), optional: !!(optional || r.optional), kind: "course"
    };
  }

  const agentStages = M.agentStages.map((s) => {
    const rows = G.agents.core.filter((r) => (s.special ? r.special : !r.special && r.phase === s.phase));
    const d = s.deliverable != null ? G.agents.deliverables[s.deliverable] : null;
    return Object.assign({}, s, {
      route: "agents",
      items: rows.map((r) => agentItem(r, false)),
      project: d ? { kind: "project", id: "AE-P" + (s.deliverable + 1), title: d.project, when: d.when, textHtml: d.credibleHtml, checkHtml: d.checkpointHtml } : null
    });
  });

  const planStages = P.stages.map((s) => Object.assign({}, s, {
    route: "foundations", label: "Stage " + s.id, marker: s.id,
    milestone: M.planMilestones[s.id], phases: M.planPhases[s.id],
    items: s.items.map((i) => Object.assign({ kind: "spine" }, i)),
    project: s.project ? { kind: "project", id: "P-" + s.id, title: s.project.title, textHtml: esc(s.project.text) } : null
  }));
  planStages.push({
    id: "END", route: "foundations", finish: true, label: "Finish line", marker: "✓", title: "Capstone project",
    when: "Months 13–15", why: "Solve one problem in a domain you know.",
    milestone: "prove", phases: [11], items: [],
    project: { kind: "project", id: "P-END", title: "Your capstone", textHtml: "Include your design, working demo, evaluation results, safety checks and postmortem." }
  });

  const ROUTES = {
    agents: Object.assign({ id: "agents", stages: agentStages, extras: G.agents.optional.map((r) => agentItem(r, true)) }, M.routes.agents),
    foundations: Object.assign({ id: "foundations", stages: planStages, extras: [] }, M.routes.foundations)
  };
  const stageById = (route, id) => ROUTES[route].stages.find((s) => s.id === id);
  const other = (route) => (route === "agents" ? "foundations" : "agents");

  // A "step" is a required resource or a stage project, in the order you should do them.
  const allSteps = (s) => s.items.concat(s.project ? [s.project] : []);
  const steps = (s) => (s.optional ? [] : allSteps(s).filter((x) => !x.optional));
  const countDone = (list) => list.filter((x) => state.done[x.id]).length;
  const routeSteps = (route) => ROUTES[route].stages.flatMap(steps);
  const routeStarted = (route) => ROUTES[route].stages.flatMap(allSteps).some((x) => state.done[x.id]);

  function nextUp(route) {
    for (const s of ROUTES[route].stages) for (const st of steps(s)) if (!state.done[st.id]) return { stage: s, step: st };
    return null;
  }
  // A stage marked `alongside` (Stage E) is weekend work done during other stages (B to D).
  // While you're on one of those, its next step is shown next to "Up next".
  function alongsideOf(stage) {
    if (!stage) return null;
    const par = ROUTES[stage.route].stages.find((x) => x.alongside && x.alongside.includes(stage.id));
    const step = par ? steps(par).find((x) => !state.done[x.id]) : null;
    return step ? { stage: par, step } : null;
  }
  const alongsideLabel = (s) => (/weekend/i.test(s.when) ? "This weekend" : "Alongside it");
  function stageStatus(s, nu) {
    const list = s.optional ? allSteps(s) : steps(s);
    const d = countDone(list);
    if (list.length && d === list.length) return "done";
    if (nu && nu.stage === s) return "current";
    return d > 0 ? "started" : "todo";
  }
  const statusWord = { done: "done", current: "you are here", started: "started", todo: "not started" };

  function findStep(id) {
    for (const r of ROUTE_IDS) for (const s of ROUTES[r].stages) for (const st of allSteps(s)) if (st.id === id) return st;
    return ROUTES.agents.extras.find((x) => x.id === id) || null;
  }
  function defaultRoute() {
    if (ROUTE_IDS.includes(prefs.route)) return prefs.route;
    if (routeStarted("foundations") && !routeStarted("agents")) return "foundations";
    return "agents";
  }

  // =====================================================================
  // Shared pieces
  // =====================================================================
  function itemTitleHTML(it) {
    if (it.url) return link(it.url, esc(it.title) + icon("external"));
    if (it.links && it.links.length) {
      return Array.isArray(it.links[0])
        ? `${esc(it.title)}: ${it.links.map((l) => link(l[1], esc(l[0]))).join(", ")}`
        : it.links.map((l) => link(l.url, esc(l.text))).join(" + ");
    }
    return esc(it.title);
  }
  function spineMeta(it) {
    const kind = it.by ? `${it.type} by ${it.by}` : it.type;
    return [kind, it.time, it.cost].filter(Boolean).join(" · ");
  }
  const actionPill = (it) => `<span class="pill tier-${it.tier}">${esc(it.action)}</span>`;
  const optionalPill = '<span class="pill tier-skip">Optional</span>';

  function progress(done, total, noun, label) {
    const pct = total ? Math.round((done / total) * 100) : 0;
    return `
      <div class="progress">
        <div class="progress-bar" role="progressbar" aria-label="${esc(label || "Progress")}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><span style="width:${pct}%"></span></div>
        <p class="progress-text">${done} of ${total} ${noun} complete <strong>${pct}%</strong></p>
      </div>`;
  }

  function fold(key, summary, body, open) {
    return `<details class="fold" data-fold="${esc(key)}"${open ? " open" : ""}><summary>${summary}</summary><div class="fold-body">${body}</div></details>`;
  }

  function itemHTML(it, nextId, nextLabel) {
    const done = !!state.done[it.id];
    const isNext = it.id === nextId;
    const cls = `item${done ? " is-done" : ""}${isNext ? " is-next" : ""}`;
    const box = `<input type="checkbox" data-id="${esc(it.id)}"${done ? " checked" : ""} aria-label="Done: ${esc(it.title)}">`;
    const flag = isNext ? `<span class="next-flag">${nextLabel || "Up next"}</span>` : "";
    if (it.kind === "course") {
      return `
        <li class="${cls}">
          ${box}
          <div class="item-main">
            <p class="item-title">${itemTitleHTML(it)}</p>
            <p class="item-sub">${esc([it.provider, it.when, it.cost].filter(Boolean).join(" · "))} ${actionPill(it)}${flag}</p>
            <p class="item-do">${it.practiceHtml}</p>
          </div>
        </li>`;
    }
    return `
      <li class="${cls}">
        ${box}
        <div class="item-main">
          <p class="item-title">${itemTitleHTML(it)}</p>
          <p class="item-sub">${esc(spineMeta(it))}${flag}</p>
          ${it.note ? `<p class="item-note">${esc(it.note)}</p>` : ""}
        </div>
      </li>`;
  }

  function projectHTML(p, opts) {
    const done = !!state.done[p.id];
    const o = opts || {};
    return `
      <div class="project${done ? " is-done" : ""}${o.isNext ? " is-next" : ""}">
        <input type="checkbox" data-id="${p.id}"${done ? " checked" : ""} aria-label="Built: ${esc(p.title)}">
        <div class="project-main">
          <p class="project-title">${esc(p.title)}${o.isNext ? `<span class="next-flag">${esc(o.nextLabel || "Up next")}</span>` : ""}</p>
          ${o.where ? `<p class="project-where">${o.where}</p>` : ""}
          <p>${p.textHtml}</p>
          ${p.checkHtml ? `<p><strong>To finish</strong> · ${p.checkHtml}</p>` : ""}
        </div>
      </div>`;
  }

  function resourceHTML(r) {
    return `<li class="res"><p class="res-title">${r.titleHtml}</p>${r.meta ? `<p class="res-meta">${esc(r.meta)}</p>` : ""}${r.html ? `<div class="res-body">${r.html}</div>` : ""}</li>`;
  }

  function legendHTML() {
    return `
      <dl class="legend">${G.agents.legend.map((l) => `
        <div>
          <dt><span class="pill tier-${tierOf(l.action)}">${esc(l.action)}</span></dt>
          <dd>${l.whatHtml}</dd>
        </div>`).join("")}
      </dl>`;
  }

  function stageName(s) { return s.finish ? s.title : `${s.label}: ${s.title}`; }
  function stageHref(s, item) {
    return `#/route/${s.route}/${s.id}` + (item ? "/" + encodeURIComponent(item.id) : "");
  }

  // =====================================================================
  // Home
  // =====================================================================
  const symbols = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    stages: '<path d="m2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
    lessons: '<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14"/>',
    projects: '<path d="M3 18V6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2Zm0-8h18"/>',
    arrow: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    check: '<path d="m4 12 5 5 11-11"/>',
    external: '<path d="M5 19 19 5H7m12 0v12"/>',
    compare: '<path d="M12 3v18M8 5H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4M16 5h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4M6 10h2m8 0h2M6 14h2m8 0h2"/>',
    flag: '<path d="M5 22V4c5-5 9 4 15 0v11c-6 4-10-5-15 0"/>',
  };
  function icon(name) {
    return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${symbols[name]}</svg>`;
  }

  function viewHome() {
    const active = ROUTE_IDS.some(routeStarted);
    return `
      <div class="wrap-wide home">
        <header class="hero">
          <h1>${active ? "Your learning paths" : "Choose your learning path"}</h1>
          <p>${active ? "Pick up where you left off. Each path saves its own progress." : "Learn AI engineering with guided lessons and hands-on projects."}</p>
        </header>
        <div class="route-cards">${ROUTE_IDS.map(routeCardHTML).join("")}</div>
        <details class="fold comparison" data-fold="comparison">
          <summary>${icon("compare")} Compare paths <span>See the stages side by side</span></summary>
          ${journeyHTML()}
        </details>
      </div>`;
  }

  function routeCardHTML(route) {
    const R = ROUTES[route];
    const core = R.stages.filter((s) => !s.optional);
    const list = routeSteps(route);
    const done = countDone(list);
    const next = nextUp(route);
    const started = done > 0;
    const weekend = next && alongsideOf(next.stage);
    const projects = list.filter((x) => x.kind === "project").length;
    const facts = [
      ["stages", core.length, "stages"],
      ["lessons", list.length - projects, "lessons"],
      ["projects", projects, "projects"]
    ];
    return `
      <article class="route-card route-${route}">
        <div class="landscape">
          <img src="assets/${route}.svg" width="1080" height="410" alt="">
          <span class="length">${icon("clock")}${esc(R.lengthShort)}</span>
        </div>
        <div class="card-body">
          <h2><a href="#/route/${route}">${esc(R.name)}</a></h2>
          <p class="route-summary">${esc(R.summary)}</p>
          <ul class="route-facts">${facts.map(([symbol, n, label]) => `<li>${icon(symbol)}${n} ${label}</li>`).join("")}</ul>
          ${started ? `<div class="resume">
            ${progress(done, list.length, "steps", R.name)}
            ${next ? `<p>Next up &nbsp;<a href="${stageHref(next.stage, next.step)}">${esc(next.step.title)}</a></p>` : "<p>Path complete!</p>"}
            ${weekend ? `<p>This weekend &nbsp;<a href="${stageHref(weekend.stage, weekend.step)}">${esc(weekend.step.title)}</a></p>` : ""}
          </div>` : ""}
          <a class="btn" href="${started && next ? stageHref(next.stage, next.step) : `#/route/${route}`}">
            ${started ? (next ? "Continue learning" : "Review path") : "Start path"}<span class="sr-only"> — ${esc(R.name)}</span>${icon("arrow")}
          </a>
        </div>
      </article>`;
  }

  function stopHTML(href, name, sub, status, title) {
    return `
      <a class="stop is-${status}" href="${href}"${title ? ` title="${esc(title)}"` : ""}>
        <span class="dot" aria-hidden="true"></span>
        <span class="stop-name">${esc(name)}</span>
        <span class="stop-sub">${esc(sub)}</span>
        <span class="sr-only">(${statusWord[status]})</span>
      </a>`;
  }

  function journeyHTML() {
    const nu = { agents: routeStarted("agents") ? nextUp("agents") : null, foundations: routeStarted("foundations") ? nextUp("foundations") : null };
    const agentProjects = ROUTES.agents.stages.filter((s) => !s.optional && s.project).map((s) => s.project);
    const pd = countDone(agentProjects);
    const projStatus = pd === agentProjects.length ? "done" : pd ? "started" : "todo";
    const rows = M.milestones.map((m) => {
      const a = ROUTES.agents.stages.filter((s) => s.milestone === m.id);
      const f = ROUTES.foundations.stages.filter((s) => s.milestone === m.id);
      let aCell;
      let pass = false;
      if (m.id === "prove") aCell = stopHTML("#/projects", "Projects", `${agentProjects.length} built along the way`, projStatus);
      else if (!a.length) { pass = true; aCell = `<a class="pass" href="#/route/agents/r0">Covered briefly in Get started</a>`; }
      else aCell = a.map((s) => stopHTML(stageHref(s), s.label, s.when, stageStatus(s, nu.agents), s.title)).join("");
      const fCell = f.map((s) => stopHTML(stageHref(s), s.finish ? "Capstone" : s.label, s.when, stageStatus(s, nu.foundations), s.title)).join("");
      return `
        <tr>
          <th scope="row"><span class="ms-name">${esc(m.name)}</span><span class="ms-text">${esc(m.text)}</span></th>
          <td class="lane route-agents${pass ? " is-pass" : ""}">${aCell}</td>
          <td class="lane route-foundations">${fCell}</td>
        </tr>`;
    });
    return `
      <div class="map-wrap">
        <table class="map">
          <caption class="sr-only">Milestones, and the stages of each route that cover them</caption>
          <colgroup><col class="col-ms"><col><col></colgroup>
          <thead>
            <tr>
              <th scope="col">Milestone</th>
              ${ROUTE_IDS.map((r) => `<th scope="col" class="lane-head route-${r}"><a href="#/route/${r}">${esc(ROUTES[r].name)}</a><span>${esc(ROUTES[r].lengthShort)}</span></th>`).join("")}
            </tr>
          </thead>
          <tbody>${rows.join("")}</tbody>
        </table>
      </div>`;
  }

  // =====================================================================
  // Route overview
  // =====================================================================
  function routeSwitchHTML(active) {
    return `
      <nav class="switch" aria-label="Learning paths">
        ${ROUTE_IDS.map((id) => `<a class="route-${id}" href="#/route/${id}"${id === active ? ' aria-current="page"' : ""}>${esc(ROUTES[id].name)}</a>`).join("")}
      </nav>`;
  }

  function upNextHTML(route, nu) {
    if (!nu) return `
      <section class="upnext">
        <h2>${icon("check")} Path complete!</h2>
        <p>${route === "agents" ? 'Your core work is done. You can explore <a href="#/route/agents/r6">fine-tuning</a> next.' : "Your capstone is complete."}</p>
        <a class="btn" href="#/skills">Review your skills</a>
      </section>`;
    const { step, stage } = nu;
    const weekend = alongsideOf(stage);
    const label = step.kind === "project" ? "Open project" : "Open stage";
    return `
      <section class="upnext">
        <h2>${icon("flag")}${routeStarted(route) ? "Up next" : "Start here"}</h2>
        <p class="upnext-meta">${esc([stage.label, step.when || step.time || stage.when, step.cost].filter(Boolean).join(" · "))}</p>
        <h3>${esc(step.title)}</h3>
        <p>${step.practiceHtml || step.textHtml || esc(step.note || (step.links ? "Work through the linked resources in order." : stage.why))}</p>
        <div class="actions">
          <a class="btn" href="${stageHref(stage, step)}">${label}${icon("arrow")}</a>
          ${step.url ? link(step.url, `Open lesson ${icon("external")}`, "btn-secondary") : ""}
          <button type="button" class="mark" data-mark="${step.id}">${icon("check")}Mark as done</button>
        </div>
        ${weekend ? `<div class="weekend"><strong>${alongsideLabel(weekend.stage)}</strong>
          <a href="${stageHref(weekend.stage, weekend.step)}">${esc(weekend.step.title)}</a>
          <button type="button" class="mark" data-mark="${weekend.step.id}">${icon("check")}Mark weekend step done</button></div>` : ""}
      </section>`;
  }

  function stageRowHTML(s, nu, selected) {
    const st = stageStatus(s, nu);
    const list = s.optional ? allSteps(s) : steps(s);
    const meta = [s.when];
    if (s.project && !s.finish) meta.push("1 project");
    if (s.optional) meta.push("Optional");
    const alongside = nu && alongsideOf(nu.stage);
    const flag = st === "current" ? "Next up" : alongside && alongside.stage === s ? alongsideLabel(s) : "";
    return `
      <li class="srow is-${st}">
        <a href="${stageHref(s)}"${selected === s ? ' aria-current="page"' : ""}>
          <span class="marker" aria-hidden="true">${st === "done" ? icon("check") : s.finish ? icon("flag") : esc(s.marker)}</span>
          <span class="srow-body">
            <span class="srow-title">${esc(s.title)}</span>
            <span class="srow-meta">${esc(meta.join(" · "))}${flag ? ` <strong>${flag}</strong>` : ""}</span>
          </span>
          <span class="sr-only">${esc(s.label)}, ${statusWord[st]}</span>
          <span class="srow-count">${countDone(list)}/${list.length}<span class="sr-only"> steps done</span></span>
          ${icon("chevron")}
        </a>
      </li>`;
  }

  function viewRoute(r) {
    const route = r.route;
    const R = ROUTES[route];
    const nu = nextUp(route);
    const all = routeSteps(route);
    const guide = route === "agents"
      ? fold("legend", "Study labels explained", legendHTML()) +
        fold("optional", `More optional courses (${R.extras.length})`, `<ul class="items">${R.extras.map((it) => itemHTML(it)).join("")}</ul>`)
      : fold("timeline", "Month-by-month schedule", timelineHTML());
    return `
      <div class="wrap-wide route-page">
        ${routeSwitchHTML(route)}
        <header class="route-head">
          <div><p class="kicker">${icon("clock")}${esc(R.lengthShort)}</p>
            <h1>${esc(R.name)}</h1>
            <p>${esc(R.goal)}</p>
            ${progress(countDone(all), all.length, "steps", R.name)}
          </div>
          <img src="assets/${route}.svg" alt="" width="1080" height="410">
        </header>
        <div class="route-layout">
          <aside class="next-column">${upNextHTML(route, nu)}<p class="pace">${esc(R.pace)}</p></aside>
          <div class="path-column">
            <h2>Learning stages</h2>
            <ol class="stage-list">${R.stages.map((s) => stageRowHTML(s, nu)).join("")}</ol>
            ${guide}
          </div>
        </div>
      </div>`;
  }

  function timelineHTML() {
    const T = P.toolkit;
    return `
      <p class="muted">${esc(T.timelineNote)}</p>
      <div class="table-wrap" tabindex="0">
        <table>
          <thead><tr><th scope="col">Month</th><th scope="col">Weekday study</th><th scope="col">Weekend practice</th><th scope="col">Milestone</th></tr></thead>
          <tbody>${T.timeline.map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>
      </div>
      <p class="note">${G.plan.fastTrackHtml}</p>`;
  }

  function crossHTML(s) {
    const id = other(s.route);
    const match = ROUTES[id].stages.filter((x) => x.milestone === s.milestone);
    if (!match.length) return "";
    return `<aside class="cross route-${id}"><strong>${esc(ROUTES[id].name)}</strong> ·
      ${match.map((x) => `<a href="${stageHref(x)}">${esc(x.title)}</a>`).join(", ")}</aside>`;
  }

  function pagerHTML(s) {
    const list = ROUTES[s.route].stages;
    const i = list.indexOf(s);
    const prev = list[i - 1], next = list[i + 1];
    const a = (x, dir) => x
      ? `<a class="pager-${dir}" href="${stageHref(x)}"><span class="pager-dir">${dir === "prev" ? "Previous" : "Next"}</span><span class="pager-title">${esc(stageName(x))}</span></a>`
      : `<a class="pager-${dir}" href="#/route/${s.route}"><span class="pager-dir">Back to</span><span class="pager-title">All ${esc(ROUTES[s.route].name)} stages</span></a>`;
    return `<nav class="pager" aria-label="Stages">${a(prev, "prev")}${a(next, "next")}</nav>`;
  }

  function stageUrls(s) {
    const set = new Set();
    s.items.forEach((it) => {
      if (it.url) set.add(it.url);
      (it.links || []).forEach((l) => set.add(Array.isArray(l) ? l[1] : l.url));
    });
    return set;
  }

  // Extra resource groups for a stage, minus anything already on the spine.
  function extraGroups(s) {
    const seen = stageUrls(s);
    const titles = s.items.map((it) => it.title);
    const onSpine = (it) => (it.urls[0] ? seen.has(it.urls[0]) : titles.some((t) => it.text.includes(t)));
    const prefix = s.phases.length > 1;
    let groups = [];
    if (s.id === "A") groups = G.plan.bigPicture.map((g) => Object.assign({}, g));
    s.phases.forEach((n) => {
      const ph = G.plan.phases[n];
      if (!ph) return;
      ph.resources.forEach((g) => groups.push(Object.assign({}, g, { name: prefix ? `${M.phaseShort[n]}: ${lcFirst(g.name)}` : g.name })));
    });
    if (s.id === "B") G.plan.mathResources.forEach((g) => groups.push(Object.assign({}, g, { name: `Math: ${lcFirst(g.name)}` })));
    return groups
      .map((g) => Object.assign({}, g, { items: g.items.filter((it) => !onSpine(it)) }))
      .filter((g) => g.items.length);
  }

  function goingFurtherHTML(s) {
    const parts = [];
    const groups = extraGroups(s);
    const n = groups.reduce((k, g) => k + g.items.length, 0);
    if (n) {
      parts.push(fold(`more-${s.id}`, `More resources for this stage (${n})`,
        `<p class="muted small">Choose a reference when you need more detail.</p>` +
        groups.map((g) => `<h3>${esc(g.name)}</h3>${g.noteHtml ? `<p class="muted small">${g.noteHtml}</p>` : ""}<ul class="res-list">${g.items.map(resourceHTML).join("")}</ul>`).join("")));
    }
    if (s.id === "B") {
      parts.push(fold("math", "The math you need, and what you can skip",
        `<p><strong>Need:</strong></p><ul class="ideas">${G.plan.mathNeed.map((h) => `<li>${h}</li>`).join("")}</ul>
         <p><strong>Skip until Expert level:</strong> ${G.plan.mathSkipHtml}</p><p class="note">${G.plan.mathTipHtml}</p>`));
    }
    const mis = s.phases.flatMap((k) => (G.plan.phases[k] ? G.plan.phases[k].misconceptions : []));
    if (mis.length) parts.push(fold(`mis-${s.id}`, `Common misconceptions (${mis.length})`, `<ul class="ideas">${mis.map((h) => `<li>${h}</li>`).join("")}</ul>`));
    if (s.skip) parts.push(`<p class="skip"><strong>Skip for now:</strong> ${esc(s.skip)}</p>`);
    return `<section aria-labelledby="further-h"><h2 id="further-h">Going further</h2>${parts.join("")}</section>`;
  }

  function moreProjectsHTML(s) {
    const lists = s.phases.map((k) => G.plan.phases[k]).filter((ph) => ph && ph.projects.length);
    const n = lists.reduce((k, ph) => k + ph.projects.length, 0);
    if (!n) return "";
    const body = lists.map((ph) => `${lists.length > 1 ? `<h3>${esc(M.phaseShort[ph.num])}</h3>` : ""}<ol class="steps">${ph.projects.map((h) => `<li>${h}</li>`).join("")}</ol>`).join("");
    return fold(`proj-${s.id}`, `More project ideas (${n})`, body);
  }

  // On B to D: point to the stage that runs alongside them. (Stage E's own page says so in its content note.)
  function alongsideNoteHTML(s) {
    const list = ROUTES[s.route].stages;
    const par = list.find((x) => x.alongside && x.alongside.includes(s.id));
    if (!par) return "";
    const d = countDone(steps(par)), n = steps(par).length;
    return `<p class="note"><strong>${/weekend/i.test(par.when) ? "On weekends" : "In parallel"}</strong> · <a href="${stageHref(par)}">${esc(stageName(par))}</a>. ${d} of ${n} done.</p>`;
  }

  function viewStage(r) {
    const s = stageById(r.route, r.stage);
    const R = ROUTES[r.route];
    const nu = nextUp(r.route);
    const list = s.optional ? allSteps(s) : steps(s);
    const next = list.find((item) => !state.done[item.id]);
    const lessons = s.items.filter((it) => !it.optional);
    const extra = s.items.filter((it) => it.optional);
    const items = (rows) => `<ul class="items">${rows.map((it) => itemHTML(it, next?.id)).join("")}</ul>`;
    const stages = `<ol class="stage-list">${R.stages.map((stage) => stageRowHTML(stage, nu, s)).join("")}</ol>`;
    const isPlan = s.route === "foundations";
    const intro = s.ideas ? fold("ideas", "Key ideas", `<p>${esc(s.model)}</p>
      <ul class="ideas">${s.ideas.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`) : "";
    const resources = lessons.length ? `
      <section><h2>Lessons</h2>
        ${items(lessons)}
        ${s.tip ? `<p class="tip">${esc(s.tip.text)} ${link(s.tip.url, esc(s.tip.label))}</p>` : ""}
        ${s.note ? `<p class="note">${esc(s.note)}</p>` : ""}
        ${extra.length ? fold("extra", `Optional lessons (${extra.length})`, items(extra)) : ""}
      </section>` : "";
    const build = s.project ? `
      <section><h2>${s.finish ? "Capstone checklist" : "Project"}</h2>
        ${s.finish ? `<ol class="finish-list">${P.finish.capstone.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}
        ${projectHTML(s.project, { isNext: next?.id === s.project.id })}
        ${isPlan ? moreProjectsHTML(s) : ""}
      </section>` : "";
    const checks = s.check ? `<section><h2>Check your understanding</h2><ul class="checks">
      ${s.check.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>` : "";
    const electives = s.finish ? fold("electives", "Optional electives", `
      <ul class="electives">${G.plan.electives.map((e) => `
        <li><p><strong>${esc(e.topic)}</strong></p><p class="muted">${esc(e.why)}</p>
          <p>${e.entryHtml}</p><p>${e.deeperHtml}</p></li>`).join("")}</ul>`) : "";
    return `
      <div class="wrap-wide study">
        <nav class="outline" aria-label="Stages">
          <a class="back" href="#/route/${r.route}">${icon("arrow")}${esc(R.name)}</a>
          ${stages}
        </nav>
        <div class="lesson-page">
          <div class="mobile-outline">
            <a class="back" href="#/route/${r.route}">${icon("arrow")}${esc(R.name)}</a>
            ${fold("outline", "All stages", stages)}
          </div>
          <header class="page-head">
            <p class="kicker">${esc([s.label, s.when, s.hours].filter(Boolean).join(" · "))}</p>
            <h1>${esc(s.title)}</h1>
            <p class="lede">${esc(s.intro || s.why)}</p>
            ${progress(countDone(list), list.length, "steps", s.label)}
          </header>
          ${intro}${resources}${build}${checks}${electives}
          ${isPlan && !s.finish ? alongsideNoteHTML(s) + goingFurtherHTML(s) : ""}
          ${!isPlan ? fold("legend", "Study labels explained", legendHTML()) : ""}
          ${crossHTML(s)}
          ${pagerHTML(s)}
        </div>
      </div>`;
  }

  // Projects
  let projectFilter = "all";
  function viewProjects() {
    const section = (route) => {
      const R = ROUTES[route];
      const withProjects = R.stages.filter((s) => s.project);
      const ps = withProjects.filter((s) => !s.optional).map((s) => s.project);
      return `
        <section class="route-${route}">
          <h2>${esc(R.name)}</h2>
          ${progress(countDone(ps), ps.length, "core projects", R.name)}
          <div class="project-list">${withProjects.map((s) => projectHTML(s.project, {
            where: `<a href="${stageHref(s, s.project)}">${esc(stageName(s))}</a>${s.optional ? " (optional)" : ""}`
          })).join("")}</div>
        </section>`;
    };
    return `
      <div class="wrap">
        <header class="page-head">
          <h1>Projects</h1>
          <p class="lede">Check off a build here to update its stage.</p>
        </header>
        <div class="filters" role="group" aria-label="Filter projects">
          ${["all", ...ROUTE_IDS].map((id) => `<button class="chip" data-project="${id}" aria-pressed="${id === projectFilter}">${id === "all" ? "All paths" : esc(ROUTES[id].name)}</button>`).join("")}
        </div>
        ${ROUTE_IDS.filter((id) => projectFilter === "all" || id === projectFilter).map(section).join("")}
      </div>`;
  }

  // Concepts
  // =====================================================================
  let selectedNode = "ingress";

  function viewConcepts() {
    const I = P.ideas;
    const A = G.agents;
    const nodeBtn = (n) => `<button type="button" class="node" data-node="${n.id}" aria-pressed="false"><span class="node-name">${esc(n.name)}</span>${n.sub ? `<span class="node-sub">${esc(n.sub)}</span>` : ""}</button>`;
    const toc = [["c-model", "How an LLM works"], ["c-harness", "Model + harness"], ["c-anatomy", "Anatomy of an agent"], ["c-code", "The loop in code"], ["c-lives", "Where things live"], ["c-history", "How we got here"], ["c-lasts", "What lasts"]];
    const riskClass = (r) => (/high/i.test(r) ? "risk-high" : /medium/i.test(r) ? "risk-mid" : "risk-low");
    return `
      <div class="wrap">
        <header class="page-head">
          <h1>Concepts</h1>
          <p class="lede">Explore how a model, its tools and the surrounding software work together.</p>
          <ul class="jump" aria-label="On this page">${toc.map((t) => `<li><a href="#/concepts" data-scroll="${t[0]}">${t[1]}</a></li>`).join("")}</ul>
        </header>

        <h2 id="c-model">How an LLM works</h2>
        <p class="core">${esc(I.core)}</p>
        <ul class="leads">${I.consequences.map((c) => `<li><strong>${esc(c[0])}</strong> ${esc(c[1])}</li>`).join("")}</ul>

        <h2 id="c-harness">Agent = model + harness</h2>
        <p>The harness runs the agent. In Andrej Karpathy’s operating system analogy, each part has a familiar counterpart.</p>
        <dl class="pairs">${I.llmOs.map((p) => `<dt>${esc(p[0])}</dt><dd>is ${esc(p[1])}</dd>`).join("")}</dl>

        <h2 id="c-anatomy">Anatomy of an agent</h2>
        <p>Select a part to see what it does. The loop runs from State to Observation and back, once per step.</p>
        <div class="anatomy">
          <div>
            <div class="flow-wrap" id="flow">
              <div class="loop-rail" id="loop-rail" aria-hidden="true"><span class="loop-label">repeat</span></div>
              <ol class="flow">${I.anatomy.map((n) => `<li>${nodeBtn(n)}</li>`).join("")}</ol>
            </div>
            <p class="around-label">Around the loop</p>
            <div class="around">${I.around.map(nodeBtn).join("")}</div>
          </div>
          <div class="detail" id="detail" aria-live="polite"></div>
        </div>
        ${fold("walk", `Watch it work: “${esc(G.plan.walkTitle)}”`,
          `<p class="muted">${G.plan.walkKeyHtml}</p><ol class="steps walk">${G.plan.walk.map((h) => `<li>${h}</li>`).join("")}</ol><p>${G.plan.walkLessonHtml}</p>`)}

        <h2 id="c-code">The whole loop in code</h2>
        <p>This pseudocode shows where to check permissions, stop a run and recover from errors.</p>
        <pre class="code" tabindex="0"><code>${esc(I.loopCode)}</code></pre>
        <dl class="pairs">${I.loopMap.map((p) => `<dt><code>${esc(p[0])}</code></dt><dd>${esc(p[1])}</dd>`).join("")}</dl>

        <h2 id="c-lives">Where does it actually live?</h2>
        <dl class="lives">${I.lives.map((p) => `<div><dt>${esc(p[0])}</dt><dd>${esc(p[1])}</dd></div>`).join("")}</dl>

        <h2 id="c-history">How we got here</h2>
        <p>Explore the trade-offs behind each design.</p>
        ${fold("evolution", "Show the 16 steps from rules to agents",
          `<ol class="evo">${I.evolution.map((e) => `<li><strong>${esc(e[0])}</strong><span>${esc(e[1])}</span><span class="then">New problem: ${esc(e[2])}</span></li>`).join("")}</ol>
           <p class="small muted">Many systems mix fixed workflows with model-directed decisions.</p>`)}

        <h2 id="c-lasts">What lasts, and what changes</h2>
        <p>Frameworks and products change quickly; the concepts underneath them mostly don't. Spend most of your time on what lasts.</p>
        <div class="table-wrap" tabindex="0">
          <table class="risk">
            <thead><tr><th scope="col">Skill or technology</th><th scope="col">Risk of going out of date</th><th scope="col">Recommendation</th></tr></thead>
            <tbody>${A.future.map((f) => `<tr><td>${esc(f.skill)}</td><td><span class="risk-tag ${riskClass(f.risk)}">${esc(f.risk)}</span></td><td>${f.recHtml}</td></tr>`).join("")}</tbody>
          </table>
        </div>
        <p class="small muted">${A.futureNoteHtml}</p>
        <h3>How to assess a new tool</h3>
        <div class="hype">
          <div><h4>Keep practising</h4><ul>${P.toolkit.hype.durable.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
          <div><h4>Test on your task</h4><ul>${P.toolkit.hype.overhyped.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
          <div><h4>Question the evidence</h4><ul>${P.toolkit.hype.noise.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
        </div>
        <p class="note">${esc(P.toolkit.hypeNote)}</p>
      </div>`;
  }

  function selectNode(id) {
    const I = P.ideas;
    const n = I.anatomy.concat(I.around).find((x) => x.id === id);
    if (!n || !$("#detail")) return;
    selectedNode = id;
    $$("[data-node]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.node === id)));
    $("#detail").innerHTML = `
      <h3>${esc(n.name)}</h3>
      ${n.sub ? `<span class="node-sub">${esc(n.sub)}</span>` : ""}
      <dl>
        <dt>What it does</dt><dd>${esc(n.does)}</dd>
        <dt>Why it exists</dt><dd>${esc(n.why)}</dd>
        <dt>Alternatives and trade-offs</dt><dd>${esc(n.alt)}</dd>
      </dl>`;
  }

  function placeRail() {
    const flow = $("#flow"), rail = $("#loop-rail");
    if (!flow || !rail || flow.offsetParent === null) return;
    const a = $('[data-node="state"]', flow).getBoundingClientRect();
    const b = $('[data-node="obs"]', flow).getBoundingClientRect();
    const f = flow.getBoundingClientRect();
    const top = a.top + a.height / 2 - f.top;
    rail.style.top = `${top}px`;
    rail.style.height = `${b.top + b.height / 2 - f.top - top}px`;
  }

  // =====================================================================
  // Library
  // =====================================================================
  const LIB_KINDS = [["all", "All"], ["agents", "16 weeks"], ["foundations", "15 months"], ["more", "Further reading"], ["optional", "Optional"], ["papers", "Papers"], ["current", "Stay current"]];
  const LIB_GROUPS = M.milestones.map((m) => [m.id, m.name]).concat([
    ["electives", "Expert and research electives"], ["optional", "Optional and catalog courses"], ["catalogs", "Official course catalogs"],
    ["shelf", "Core references"], ["papers", "Papers, in reading order"], ["current", "Staying current"]
  ]);
  const lib = { q: "", kind: "all", entries: null };

  function libraryEntries() {
    const out = [];
    const seen = new Set();
    const where = (s, extra, item) => `<a href="${stageHref(s, item)}">${esc(ROUTES[s.route].name)}, ${esc(s.label)}</a>${extra || ""}`;
    const text = (parts) => parts.filter(Boolean).join(" ").toLowerCase();
    ROUTE_IDS.forEach((rid) => ROUTES[rid].stages.forEach((s) => s.items.forEach((it) => {
      if (it.url) seen.add(it.url);
      (it.links || []).forEach((l) => seen.add(Array.isArray(l) ? l[1] : l.url));
      out.push({
        group: s.milestone, kind: rid, optional: s.optional || it.optional, titleHtml: itemTitleHTML(it),
        metaHtml: where(s, it.kind === "course" ? ` · ${esc([it.provider || it.when, it.cost].filter(Boolean).join(" · "))}` : ` · ${esc(spineMeta(it))}`, it) + (s.optional || it.optional ? ` ${optionalPill}` : ""),
        search: text([it.title, it.provider, it.by, it.topics, it.note, it.type, it.links && it.links.map((l) => (Array.isArray(l) ? l[0] : l.text)).join(" ")])
      });
    })));
    ROUTES.agents.extras.forEach((it) => out.push({
      group: "optional", kind: "optional", titleHtml: itemTitleHTML(it),
      metaHtml: `${esc(it.provider ? `${it.provider}, ` : "")}${esc(it.when)}<span class="lib-desc">${esc(it.topics)}</span>`,
      search: text([it.title, it.provider, it.topics])
    }));
    G.agents.catalogs.forEach((c) => out.push({
      group: "catalogs", kind: "optional", titleHtml: `<strong>${esc(c.name)}</strong>: ${c.linkHtml}`, metaHtml: `<span class="lib-desc">${c.notesHtml}</span>`, search: c.text.toLowerCase()
    }));
    P.toolkit.papers.forEach((g) => g.list.forEach((p) => {
      seen.add(p[1]);
      out.push({
        group: "papers", kind: "papers", titleHtml: link(p[1], esc(p[0])),
        metaHtml: `${esc(g.after)} <span class="stars" aria-label="difficulty ${p[2]} of 3">${"★".repeat(p[2])}${"☆".repeat(3 - p[2])}</span>${p[3] ? `<span class="lib-desc">${esc(p[3])}</span>` : ""}`,
        search: text([p[0], p[3], g.after])
      });
    }));
    ROUTES.foundations.stages.forEach((s) => {
      if (s.finish) return;
      extraGroups(s).forEach((g) => g.items.forEach((r) => {
        if (r.urls[0] && seen.has(r.urls[0])) return;
        if (r.urls[0]) seen.add(r.urls[0]);
        out.push({
          group: s.milestone, kind: "more", titleHtml: r.titleHtml,
          metaHtml: where(s, `, ${esc(lcFirst(g.name))}${r.meta ? `. ${esc(r.meta)}` : ""}`) + (r.html ? `<span class="lib-desc">${r.html}</span>` : ""),
          search: r.text.toLowerCase()
        });
      }));
    });
    G.plan.electives.forEach((e) => out.push({
      group: "electives", kind: "more", titleHtml: `<strong>${esc(e.topic)}</strong>`,
      metaHtml: `<span class="lib-desc">${esc(e.why)}. Start with ${e.entryHtml}. Deeper: ${e.deeperHtml}</span>`, search: e.text.toLowerCase()
    }));
    G.plan.coreShelf.forEach((c) => out.push({ group: "shelf", kind: "more", titleHtml: c.html, metaHtml: "", search: c.text.toLowerCase() }));
    G.plan.current.forEach((c) => out.push({
      group: "current", kind: "current", titleHtml: c.titleHtml, metaHtml: c.html ? `<span class="lib-desc">${c.html}</span>` : "", search: c.text.toLowerCase()
    }));
    return out;
  }

  function viewLibrary() {
    if (!lib.entries) lib.entries = libraryEntries();
    return `
      <div class="wrap">
        <header class="page-head">
          <h1>Library</h1>
          <p class="lede">Search both paths by topic, resource or author.</p>
        </header>
        <div class="lib-tools">
          <label class="lib-search"><span class="sr-only">Search the library</span>
            <input type="search" id="lib-q" value="${esc(lib.q)}" placeholder="Search for RAG, Karpathy, MCP…" autocomplete="off">
          </label>
          <div class="filters" role="group" aria-label="Show">
            ${LIB_KINDS.map((k) => `<button type="button" class="chip" data-kind="${k[0]}" aria-pressed="${lib.kind === k[0]}">${k[1]}</button>`).join("")}
          </div>
        </div>
        <p class="lib-count" id="lib-count" aria-live="polite"></p>
        <div id="lib-results"></div>
      </div>`;
  }

  function renderLibraryResults() {
    const box = $("#lib-results");
    if (!box) return;
    const words = lib.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const active = words.length > 0 || lib.kind !== "all";
    const hits = lib.entries.filter((e) => (lib.kind === "all" || e.kind === lib.kind || (lib.kind === "optional" && e.optional)) && words.every((w) => e.search.includes(w)));
    const groups = LIB_GROUPS.map(([id, name]) => [id, name, hits.filter((e) => e.group === id)]).filter((g) => g[2].length);
    $("#lib-count").textContent = active
      ? `${hits.length} of ${lib.entries.length} resources match.`
      : `${lib.entries.length} resources in ${groups.length} groups.`;
    box.innerHTML = hits.length
      ? groups.map(([id, name, list]) => `
          <details class="lib-group" data-fold="lib-${id}"${active ? " open" : ""}>
            <summary><span>${esc(name)}</span><span class="count">${list.length}</span></summary>
            <ul class="lib-list">${list.map((e) => `<li><p class="lib-title">${e.titleHtml}</p>${e.metaHtml ? `<div class="lib-meta">${e.metaHtml}</div>` : ""}</li>`).join("")}</ul>
          </details>`).join("")
      : `<p class="empty">Nothing matches “${esc(lib.q.trim())}”${lib.kind !== "all" ? " in this filter" : ""}. Try a shorter word${lib.kind !== "all" ? ", or choose All" : ""}.</p>`;
  }

  // =====================================================================
  // Skills checklist
  // =====================================================================
  let ckFilter = "ALL";

  function viewSkills() {
    const all = R_checklist();
    const levelRows = LEVELS.map(([key, label]) => {
      const items = all.filter((i) => i[1] === key);
      const d = items.filter((i) => state.done[`ck-${i[0]}`]).length;
      const pct = items.length ? Math.round((d / items.length) * 100) : 0;
      return `<li><span>${label}</span><span class="bar" role="img" aria-label="${label}: ${d} of ${items.length}"><span style="width:${pct}%"></span></span><span class="num">${d} of ${items.length}</span></li>`;
    }).join("");
    return `
      <div class="wrap">
        <header class="page-head">
          <h1>Skills checklist</h1>
          <p class="lede">Check off skills you can demonstrate or explain without notes. Start with the Must filter.</p>
        </header>
        <ul class="levels">${levelRows}</ul>
        <div class="filters" role="group" aria-label="Show items by level">
          <button type="button" class="chip" data-filter="ALL" aria-pressed="${ckFilter === "ALL"}">All</button>
          ${LEVELS.map((l) => `<button type="button" class="chip" data-filter="${l[0]}" aria-pressed="${ckFilter === l[0]}">${l[1]}</button>`).join("")}
        </div>
        ${P.checklist.map((g) => {
          const items = g.items.filter((it) => ckFilter === "ALL" || it[1] === ckFilter);
          if (!items.length) return "";
          return `
            <div class="ck-group">
              <h2>${esc(g.group)}</h2>
              <ul class="ck-list">${items.map((it) => {
                const id = `ck-${it[0]}`, done = !!state.done[id];
                return `<li class="ck${done ? " is-done" : ""}"><input type="checkbox" id="${id}" data-id="${id}"${done ? " checked" : ""}><label for="${id}">${esc(it[2])}<span class="tag lvl-${it[1]}">${LEVELS.find((l) => l[0] === it[1])[1]}</span></label></li>`;
              }).join("")}</ul>
            </div>`;
        }).join("")}
        ${fold("topics", "Topic map: what to learn, and how deep",
          `<p class="muted small">Depth: Must, Should, Advanced or Expert. Type: F is foundations every AI engineer should understand, A is specific to LLM apps and agents, R is research level and can wait.</p>
           <div class="table-wrap" tabindex="0"><table><thead><tr><th scope="col">Topic</th><th scope="col">Depth</th><th scope="col">Type</th></tr></thead>
           <tbody>${G.plan.topicMap.map((t) => `<tr><td>${t.topicHtml}</td><td>${esc(t.depth)}</td><td>${esc(t.type)}</td></tr>`).join("")}</tbody></table></div>
`)}
      </div>`;
  }
  function R_checklist() { return P.checklist.flatMap((g) => g.items); }

  // =====================================================================
  // Toolkit
  // =====================================================================
  function viewToolkit() {
    const T = P.toolkit;
    const toc = [["tk-study", "How to study"], ["tk-strategy", "Long-term strategy"], ["tk-prompts", "Ask AI to teach you"], ["tk-papers", "Reading a paper"], ["tk-xray", "Architecture X-ray"]];
    return `
      <div class="wrap">
        <header class="page-head">
          <h1>Toolkit</h1>
          <p class="lede">Study habits, prompts and questions for reviewing an agent design.</p>
          <ul class="jump" aria-label="On this page">${toc.map((t) => `<li><a href="#/toolkit" data-scroll="${t[0]}">${t[1]}</a></li>`).join("")}</ul>
        </header>

        <h2 id="tk-study">How to study</h2>
        <ul class="leads">${T.habits.map((h) => `<li><strong>${esc(h[0])}</strong> ${esc(h[1])}</li>`).join("")}</ul>

        <h2 id="tk-strategy">Long-term learning strategy</h2>
        <div class="table-wrap" tabindex="0">
          <table>
            <thead><tr><th scope="col">When</th><th scope="col">Activity</th><th scope="col">Rule</th></tr></thead>
            <tbody>${G.agents.strategy.map((s) => `<tr><td>${esc(s.cadence)}</td><td>${esc(s.activity)}</td><td>${esc(s.rule)}</td></tr>`).join("")}</tbody>
          </table>
        </div>
        <p class="note">${G.agents.goldenRuleHtml}</p>

        <h2 id="tk-prompts">Ask AI to teach you</h2>
        <p>Copy a prompt and adapt it to the topic you’re studying.</p>
        <ul class="prompts">${T.prompts.map((p) => `<li><q>${esc(p)}</q><button type="button" class="copy" data-copy="${esc(p)}">Copy</button></li>`).join("")}</ul>
        <p class="note">${esc(T.promptsNote)}</p>

        <h2 id="tk-papers">Reading a paper without getting lost</h2>
        <ol class="steps">${T.paperSteps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        <p>Then answer five questions in your log:</p>
        <ul class="ideas">${T.paperQuestions.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>
        <p class="small">The papers themselves, in reading order, are in the <a href="#/library">Library</a>.</p>

        <h2 id="tk-xray">Architecture X-ray</h2>
        <p>Ask these of any agent design, including one an AI coding agent generated for you.</p>
        <ol class="xray">${T.xray.map((x) => `<li><strong>${esc(x[0])}:</strong> ${esc(x[1])}</li>`).join("")}</ol>
      </div>`;
  }

  function copyText(text, btn) {
    const done = () => { btn.textContent = "Copied"; setTimeout(() => { btn.textContent = "Copy"; }, 1500); };
    const fallback = () => {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { btn.textContent = "Select and copy"; }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }

  // =====================================================================
  // Toast
  // =====================================================================
  let toastTimer = null;
  function toast(msg, undo) {
    const t = $("#toast");
    t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Undo</button>' : ""}`;
    t.hidden = false;
    if (undo) t.querySelector("button").addEventListener("click", () => { undo(); hideToast(); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 6000);
  }
  function hideToast() { $("#toast").hidden = true; }

  // =====================================================================
  // Routing and rendering
  // =====================================================================
  const LEGACY = { "#path": "#/route/foundations", "#ideas": "#/concepts", "#checklist": "#/skills", "#toolkit": "#/toolkit" };
  const VIEWS = { home: viewHome, route: viewRoute, stage: viewStage, projects: viewProjects, concepts: viewConcepts, library: viewLibrary, skills: viewSkills, toolkit: viewToolkit };
  const NAV_OF = { home: "home", route: "route", stage: "route", projects: "projects", concepts: "concepts", library: "library", skills: "skills", toolkit: "toolkit" };

  function parseHash() {
    let h = location.hash;
    if (LEGACY[h]) { history.replaceState(null, "", LEGACY[h]); h = LEGACY[h]; }
    const [view, a, b, item] = h.replace(/^#\/?/, "").split("/").filter(Boolean);
    if (!view) return { view: "home" };
    if (view === "route" && ROUTE_IDS.includes(a)) return b && stageById(a, b) ? { view: "stage", route: a, stage: b, item } : { view: "route", route: a };
    if (Object.hasOwn(VIEWS, view) && view !== "route" && view !== "stage") return { view };
    return { view: "home" };
  }

  function titleFor(r) {
    const base = "AI Learning Roadmap";
    if (r.view === "stage") { const s = stageById(r.route, r.stage); return `${stageName(s)} | ${ROUTES[r.route].name} | ${base}`; }
    if (r.view === "route") return `${ROUTES[r.route].name} route | ${base}`;
    if (r.view === "home") return base;
    return `${$(`[data-nav="${r.view}"]`).textContent} | ${base}`;
  }

  function revealItem(encoded) {
    const box = $$("input[data-id]", $("#main")).find((el) => encodeURIComponent(el.dataset.id) === encoded);
    if (!box) return;
    const fold = box.closest("details");
    if (fold) fold.open = true;
    const row = box.closest(".item, .project");
    const bounds = row.getBoundingClientRect();
    if (bounds.top < 90 || bounds.bottom > window.innerHeight) {
      row.scrollIntoView({ block: "center" });
    }
    row.setAttribute("tabindex", "-1");
    row.focus({ preventScroll: true });
    row.classList.add("located");
  }

  let current = null;
  function render(opts) {
    const o = opts || {};
    const r = parseHash();
    const key = JSON.stringify(r);
    const changed = current !== key;
    current = key;
    if (r.route && prefs.route !== r.route) { prefs.route = r.route; store(PREFS_KEY, prefs); }

    const main = $("#main");
    main.className = r.route ? `route-${r.route}` : "";
    main.innerHTML = VIEWS[r.view](r);

    if (r.view === "concepts") { selectNode(selectedNode); placeRail(); }
    if (r.view === "library") renderLibraryResults();

    $$("[data-nav]").forEach((a) => {
      if (a.dataset.nav === NAV_OF[r.view]) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    $('[data-nav="route"]').setAttribute("href", `#/route/${defaultRoute()}`);
    document.title = titleFor(r);

    if (changed) hideToast();
    if (changed && !o.initial && !o.keep) {
      window.scrollTo(0, 0);
      const h1 = $("h1", main);
      if (h1) { h1.setAttribute("tabindex", "-1"); h1.focus({ preventScroll: true }); }
    }
    if (changed && r.item) revealItem(r.item);
    if (changed && r.view === "stage") {
      const nav = $(".outline");
      const selected = $("a[aria-current]", nav);
      if (selected && nav.scrollHeight > nav.clientHeight) {
        nav.scrollTop = selected.getBoundingClientRect().top - nav.getBoundingClientRect().top - nav.clientHeight / 2;
      }
    }
  }

  // Re-render in place after a tick: keep scroll position, open folds and focus.
  function rerender() {
    const y = window.scrollY;
    const active = document.activeElement;
    const focusId = active && active.dataset ? active.dataset.id : null;
    const outlineScroll = $(".outline")?.scrollTop;
    const wasInUpNext = active && active.closest && active.closest(".upnext");
    const open = new Map($$("details[data-fold]").map((d) => [d.dataset.fold, d.open]));
    render({ keep: true });
    $$("details[data-fold]").forEach((d) => { if (open.has(d.dataset.fold)) d.open = open.get(d.dataset.fold); });
    if (outlineScroll) $(".outline").scrollTop = outlineScroll;
    window.scrollTo(0, y);
    if (wasInUpNext) { const b = $(".upnext .btn, .upnext button, .upnext a"); if (b) b.focus({ preventScroll: true }); }
    else if (focusId) { const el = $(`[data-id="${focusId}"]`); if (el) el.focus({ preventScroll: true }); }
  }

  function markDone(id) {
    const step = findStep(id);
    setDone(id, true);
    rerender();
    toast(`Marked “${step ? step.title : id}” as done.`, () => { setDone(id, false); rerender(); });
  }

  function wireHeader() {
    const menu = $("#menu-btn");
    const closeMenu = () => menu.setAttribute("aria-expanded", "false");
    menu.onclick = () => {
      const expanded = menu.getAttribute("aria-expanded") !== "true";
      menu.setAttribute("aria-expanded", String(expanded));
      if (expanded) $("#nav a").focus();
    };
    document.addEventListener("click", (e) => { if (!menu.contains(e.target)) closeMenu(); });
    document.addEventListener("focusin", (e) => { if (!e.target.closest(".topbar")) closeMenu(); });

    const theme = $("#theme-btn");
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    function syncTheme() {
      const dark = prefs.theme ? prefs.theme === "dark" : system.matches;
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      theme.setAttribute("aria-pressed", String(dark));
      theme.title = dark ? "Switch to light mode" : "Switch to dark mode";
    }
    syncTheme();
    system.addEventListener("change", syncTheme);
    theme.onclick = () => {
      prefs.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      syncTheme();
      store(PREFS_KEY, prefs);
    };

    const dialog = $("#search-dialog"), query = $("#quick-search"), results = $("#quick-results");
    const choices = ROUTE_IDS.flatMap((id) => ROUTES[id].stages.flatMap((s) => {
      const path = ROUTES[id].name + " · " + s.label;
      return [{ title: s.title, path, href: stageHref(s) },
        ...allSteps(s).map((item) => ({ title: item.title, path, href: stageHref(s, item),
          description: [item.provider, item.by, item.topics, item.kind === "project" ? "Project" : ""].join(" ") }))];
    }));
    function suggest() {
      const q = query.value.trim();
      const words = q.toLowerCase().split(/\s+/);
      const matches = q ? choices.filter((c) => {
        const full = [c.title, c.path, c.description].join(" ").toLowerCase();
        return words.every((w) => full.includes(w));
      }).sort((a, b) => Number(b.title.toLowerCase().includes(q.toLowerCase())) -
          Number(a.title.toLowerCase().includes(q.toLowerCase()))).slice(0, 7) : choices.filter((c) => !c.description && c.href.startsWith(`#/route/${defaultRoute()}/`)).slice(0, 5);
      results.innerHTML = matches.map((c) => `
        <a href="${c.href}"><strong>${esc(c.title)}</strong><span>${esc(c.path)}</span></a>`).join("") +
        `<a href="#/library" data-library>Search the full library${q ? ` for “${esc(q)}”` : ""} ${icon("arrow")}</a>`;
    }
    function openSearch() {
      closeMenu();
      query.value = "";
      suggest();
      dialog.showModal();
      query.focus();
    }
    $("#search-btn").onclick = openSearch;
    $("#close-search").onclick = () => dialog.close();
    query.oninput = suggest;
    results.onclick = (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      dialog.close();
      if (a.hash === location.hash && parseHash().item) revealItem(parseHash().item);
      if (a.hasAttribute("data-library")) {
        lib.q = query.value.trim();
        lib.kind = "all";
        if (location.hash === "#/library") { render(); $("#lib-q").focus(); }
      }
    };
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
        closeMenu(); menu.focus();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!dialog.open) openSearch();
      }
      if (!dialog.open) return;
      if (e.key === "Enter" && e.target === query) { e.preventDefault(); $("a", results).click(); }
      if (["ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        const opts = [query, ...$$("a", results)];
        opts[(opts.indexOf(document.activeElement) + (e.key === "ArrowUp" ? -1 : 1) + opts.length) % opts.length].focus();
      }
    });
  }

  function wire() {
    wireHeader();
    document.fonts.ready.then(placeRail);
    const main = $("#main");
    main.addEventListener("click", (e) => {
      const project = e.target.closest("[data-project]");
      if (project) {
        projectFilter = project.dataset.project;
        rerender();
        $(`[data-project="${projectFilter}"]`).focus({ preventScroll: true });
        return;
      }
      const mark = e.target.closest("[data-mark]");
      if (mark) { markDone(mark.dataset.mark); return; }
      const node = e.target.closest("[data-node]");
      if (node) {
        selectNode(node.dataset.node);
        if (window.matchMedia("(max-width: 46rem)").matches) $("#detail").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
        return;
      }
      const jump = e.target.closest("[data-scroll]");
      if (jump) {
        e.preventDefault();
        const target = document.getElementById(jump.dataset.scroll);
        target.setAttribute("tabindex", "-1");
        target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        target.focus({ preventScroll: true });
        return;
      }
      const copy = e.target.closest("[data-copy]");
      if (copy) { copyText(copy.dataset.copy, copy); return; }
      const filter = e.target.closest("[data-filter]");
      if (filter) { ckFilter = filter.dataset.filter; rerender(); const c = $(`[data-filter="${ckFilter}"]`); if (c) c.focus(); return; }
      const kind = e.target.closest("[data-kind]");
      if (kind) {
        lib.kind = kind.dataset.kind;
        $$("[data-kind]").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.kind === lib.kind)));
        renderLibraryResults();
      }
    });
    main.addEventListener("change", (e) => {
      const cb = e.target.closest("input[type=checkbox][data-id]");
      if (!cb) return;
      const r = parseHash();
      const s = r.view === "stage" && stageById(r.route, r.stage);
      const list = s && (s.optional ? allSteps(s) : steps(s));
      setDone(cb.dataset.id, cb.checked);
      rerender();
      if (cb.checked && list && list.some((x) => x.id === cb.dataset.id) && countDone(list) === list.length) {
        toast(nextUp(r.route) ? "Stage complete!" : "Path complete! Review your projects and skills.");
      }
    });
    main.addEventListener("input", (e) => {
      if (e.target.id === "lib-q") { lib.q = e.target.value; renderLibraryResults(); }
    });

    $("#reviewed-note").textContent = `Curriculum reviewed ${G.agents.reviewed}.`;
    $(".skip-link").addEventListener("click", (e) => {
      e.preventDefault();
      const h1 = $("#main h1");
      const target = h1 || $("#main");
      target.setAttribute("tabindex", "-1");
      target.focus();
    });

    $("#export-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ version: 1, exported: new Date().toISOString(), done: state.done }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "ai-roadmap-progress.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast("Progress exported to ai-roadmap-progress.json in your Downloads folder.");
    });

    $("#import-input").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (!data || !data.done || typeof data.done !== "object" || Array.isArray(data.done)) throw new Error("no progress");
          if (!confirm("Replace your current progress with this backup?")) return;
          state.done = {};
          Object.keys(data.done).forEach((k) => { if (data.done[k] === true) state.done[k] = true; });
          save(); rerender();
          toast(`Progress imported: ${Object.keys(state.done).length} ticks.`);
        } catch (err) {
          toast("That file isn't a progress export from this page. Choose the ai-roadmap-progress.json file you exported.");
        }
      };
      reader.readAsText(file);
    });

    $("#reset-btn").addEventListener("click", () => {
      if (!confirm("Clear every tick on both routes, the projects and the checklist? Export your progress first if you might want it back.")) return;
      state.done = {};
      save(); rerender();
      toast("Progress reset.");
    });

    window.addEventListener("hashchange", () => render());
    window.addEventListener("resize", () => placeRail());
  }

  wire();
  updateStorageNote();
  render({ initial: true });
})();
