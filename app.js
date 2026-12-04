(function () {
  "use strict";

  const P = window.ROADMAP;        // 15-month route: stages, concepts, checklist, toolkit
  const G = window.GENERATED;      // course rows, extra resources and notes for both routes
  const M = window.ROUTES_META;    // stage names and the shared milestones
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
      ? "Your ticks are saved in this browser on this computer."
      : "This browser isn't saving your ticks (a private window or blocked storage). Use Export progress to keep a copy.";
  }

  // =====================================================================
  // The two routes
  // =====================================================================
  function tierOf(action) {
    const a = action.toLowerCase();
    if (a.startsWith("skip")) return "skip";
    if (a.startsWith("complete + learn deeply") || a.startsWith("learn deeply")) return "deep";
    if (a.startsWith("complete")) return "complete";
    return "brief";
  }

  function agentItem(r, optional) {
    const single = r.links.length === 1 ? r.links[0] : null;
    return {
      id: "AE-" + r.num, num: r.num, title: r.title, provider: r.provider,
      url: single ? single.url : null, links: r.links.length > 1 ? r.links : null,
      when: optional ? r.timeline : r.when, topics: r.topics, practiceHtml: r.practiceHtml, recHtml: r.recHtml,
      action: r.action, tier: tierOf(r.action), optional: !!optional, kind: "course"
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
    id: "END", route: "foundations", finish: true, label: "Finish line", marker: "✓", title: "Capstone: prove it end to end",
    phase: "Phase 11 and section 8", when: "Months 13–15", why: "Pick a domain you know from work and prove it end to end.",
    milestone: "prove", phases: [11], items: [],
    project: { kind: "project", id: "P-END", title: "Your capstone", textHtml: "Design doc, build, evaluation, red-team and postmortem, all five steps below." }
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
    if (prefs.route && ROUTES[prefs.route]) return prefs.route;
    if (routeStarted("foundations") && !routeStarted("agents")) return "foundations";
    return "agents";
  }

  // =====================================================================
  // Shared pieces
  // =====================================================================
  function itemTitleHTML(it) {
    if (it.url) return link(it.url, esc(it.title));
    if (it.links && it.links.length) {
      return Array.isArray(it.links[0])
        ? `${esc(it.title)}: ${it.links.map((l) => link(l[1], esc(l[0]))).join(", ")}`
        : it.links.map((l) => link(l.url, esc(l.text))).join(" + ");
    }
    return esc(it.title);
  }
  function spineMeta(it) {
    const kind = it.by ? `${it.type} by ${it.by}` : it.type;
    return `${kind}, ${it.time}${it.cost ? `. ${it.cost}` : ""}`;
  }
  const actionPill = (it) => `<span class="pill tier-${it.tier}">${esc(it.action)}</span>`;
  const optionalPill = '<span class="pill tier-skip">Optional</span>';

  function progress(done, total, noun, label) {
    const pct = total ? Math.round((done / total) * 100) : 0;
    return `
      <div class="progress">
        <div class="progress-bar" role="progressbar" aria-label="${esc(label || "Progress")}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><span style="width:${pct}%"></span></div>
        <p class="progress-text">${done} of ${total} ${noun} done</p>
      </div>`;
  }

  function fold(key, summary, body, open) {
    return `<details class="fold" data-fold="${esc(key)}"${open ? " open" : ""}><summary>${summary}</summary><div class="fold-body">${body}</div></details>`;
  }

  function itemHTML(it, nextId, nextLabel) {
    const done = !!state.done[it.id];
    const isNext = it.id === nextId;
    const cls = `item${done ? " is-done" : ""}${isNext ? " is-next" : ""}`;
    const box = `<input type="checkbox" data-id="${it.id}"${done ? " checked" : ""} aria-label="Done: ${esc(it.title)}">`;
    const flag = isNext ? `<span class="next-flag">${nextLabel || "Up next"}</span>` : "";
    if (it.kind === "course") {
      return `
        <li class="${cls}">
          ${box}
          <div class="item-main">
            <p class="item-title"><span class="item-num">${esc(it.num)}</span> ${itemTitleHTML(it)}</p>
            <p class="item-sub">${it.provider ? `${esc(it.provider)}, ` : ""}${esc(it.when)} ${actionPill(it)}${flag}</p>
            <p class="item-topics">${esc(it.topics)}</p>
            <p class="item-do"><strong>Practice:</strong> ${it.practiceHtml}</p>
            <p class="item-rec">${it.recHtml}</p>
          </div>
        </li>`;
    }
    return `
      <li class="${cls}">
        ${box}
        <div class="item-main">
          <p class="item-title">${itemTitleHTML(it)}${it.optional ? ` ${optionalPill}` : ""}</p>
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
          <p>${p.checkHtml ? "<strong>What makes it credible:</strong> " : ""}${p.textHtml}</p>
          ${p.checkHtml ? `<p><strong>Completion checkpoint:</strong> ${p.checkHtml}</p>` : ""}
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
          <dd>${l.whatHtml} <span class="legend-deadline">Counts toward the 16 weeks? ${l.deadlineHtml}</span></dd>
        </div>`).join("")}
      </dl>`;
  }

  function stageName(s) { return s.finish ? s.title : `${s.label}: ${s.title}`; }
  function stageHref(s) { return `#/route/${s.route}/${s.id}`; }

  // =====================================================================
  // Home
  // =====================================================================
  function viewHome() {
    return `
      <div class="wrap-wide home">
        <section class="hero">
          <h1>Learn AI engineering, one step at a time</h1>
          <p class="lede">This guide brings two roadmaps together. Pick the route that fits you, work through its steps in order, and tick each one off. You only ever need the next step.</p>
          ${continueHTML()}
        </section>

        <section class="choose" aria-labelledby="choose-h">
          <h2 id="choose-h">Choose your route</h2>
          <div class="route-cards">${ROUTE_IDS.map(routeCardHTML).join("")}</div>
          <p class="unsure"><strong>Not sure?</strong> If you want to build sooner, take Agent Engineering. The 15-month route suggests a similar fast track: build first, then go back for the foundations. Its warning is that until you do, you're building on a shaky model of the model, and you'll notice it when debugging. You can switch routes at any time; each keeps its own progress.</p>
        </section>

        <section class="journey" aria-labelledby="journey-h">
          <h2 id="journey-h">Both routes, side by side</h2>
          <p class="section-lede">Both routes pass through the same milestones in the same order. The 15-month route spends much longer on how models work before you start building. Select any stop to open it.</p>
          ${journeyHTML()}
        </section>

        <section class="howto" aria-labelledby="how-h">
          <h2 id="how-h">How each stage works</h2>
          <ol class="how-steps">
            <li><strong>Open the stage you're on.</strong> The roadmap marks it for you. Each stage has its own page, so you only see what you need now.</li>
            <li><strong>Work through it top to bottom.</strong> Labels such as <span class="pill tier-brief">Learn briefly</span> or <span class="pill tier-deep">Complete + learn deeply</span> tell you how deep to go.</li>
            <li><strong>Build, check, move on.</strong> Build the stage's project, check yourself against its list, then open the next stage.</li>
          </ol>
        </section>

        <section class="keep" aria-labelledby="keep-h">
          <h2 id="keep-h">Worth remembering</h2>
          <ul class="keep-list">
            <li>If you feel overwhelmed, follow only the steps on your route, in order. Everything else here is optional depth.</li>
            <li>Your project work matters more than badge completion.</li>
            <li>In the from-scratch projects, AI may explain but you type. After that, use coding agents freely: by then you can review what they write.</li>
            <li>${G.agents.goldenRuleHtml}</li>
          </ul>
        </section>
      </div>`;
  }

  function continueHTML() {
    const candidates = [defaultRoute(), other(defaultRoute())].filter(routeStarted);
    if (!candidates.length) return "";
    const route = candidates[0];
    const nu = nextUp(route);
    const R = ROUTES[route];
    if (!nu) {
      return `
        <div class="continue route-${route}">
          <p class="continue-label">You've finished the ${esc(R.name)} route.</p>
          <a class="btn" href="#/route/${route}">See your route</a>
        </div>`;
    }
    const title = nu.step.kind === "project" ? `Build ${nu.step.title}` : nu.step.title;
    return `
      <div class="continue route-${route}">
        <p class="continue-label">Pick up where you left off</p>
        <p class="continue-title">${esc(title)}</p>
        <p class="continue-where">${esc(R.name)}, ${esc(stageName(nu.stage))}</p>
        <a class="btn" href="${stageHref(nu.stage)}">Continue</a>
        ${alsoLine(nu.stage)}
      </div>`;
  }

  function alsoLine(stage) {
    const al = alongsideOf(stage);
    if (!al) return "";
    const t = al.step.kind === "project" ? `Build ${al.step.title}` : al.step.title;
    return `<p class="continue-also"><strong>${alongsideLabel(al.stage)}:</strong> <a href="${stageHref(al.stage)}">${esc(t)}</a>, ${esc(stageName(al.stage))}</p>`;
  }

  function routeFacts(route) {
    const R = ROUTES[route];
    const core = R.stages.filter((s) => !s.optional);
    const items = core.flatMap((s) => s.items.filter((i) => !i.optional)).length;
    const projects = core.filter((s) => s.project && !s.finish).length;
    if (route === "agents") {
      return [
        `${items} courses and docs in ${core.length} stages`,
        `${projects} portfolio projects, plus an optional sixth`,
        `Optional extras: a fine-tuning specialisation and ${R.extras.length} catalog courses`
      ];
    }
    return [
      `${items} resources in ${core.filter((s) => !s.finish).length} stages`,
      `${projects} projects and a capstone`,
      "About 155 hours of content at 10–12 hours a week"
    ];
  }

  function routeCardHTML(route) {
    const R = ROUTES[route];
    const all = routeSteps(route);
    const d = countDone(all);
    const started = routeStarted(route);
    return `
      <article class="route-card route-${route}">
        <h3>${esc(R.name)}</h3>
        <p class="route-length">${esc(R.length)}</p>
        <p class="route-best"><strong>Best if</strong> ${esc(R.bestFor)}</p>
        <p class="route-summary">${esc(R.summary)}</p>
        <ul class="route-facts">${routeFacts(route).map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
        ${started ? progress(d, all.length, "steps", `${R.name} progress`) : ""}
        <a class="btn" href="#/route/${route}">${started ? "Continue this route" : esc(R.startLabel)}</a>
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
      <nav class="switch" aria-label="Routes">
        ${ROUTE_IDS.map((id) => `<a class="switch-opt route-${id}" href="#/route/${id}"${id === active ? ' aria-current="page"' : ""}><span class="switch-name">${esc(ROUTES[id].name)}</span><span class="switch-len">${esc(ROUTES[id].lengthShort)}</span></a>`).join("")}
      </nav>`;
  }

  function upNextHTML(route, nu) {
    if (!nu) {
      const extra = route === "agents"
        ? `<p class="upnext-note">You've done the core 16 weeks. If you want to specialise, the optional <a href="#/route/agents/r6">fine-tuning stage</a> is next.</p>`
        : `<p class="upnext-note">Every stage and the capstone are ticked. Keep the checklist and the X-ray questions handy.</p>`;
      return `<section class="upnext" aria-labelledby="upnext-h"><h2 id="upnext-h" class="upnext-label">Up next</h2><p class="upnext-title">You've finished this route</p>${extra}</section>`;
    }
    const st = nu.step, s = nu.stage;
    const inStage = steps(s);
    const where = `<p class="upnext-where">${esc(stageName(s))}. ${countDone(inStage)} of ${inStage.length} done in this stage.</p>`;
    let body, actions;
    if (st.kind === "project") {
      body = `<p class="upnext-note">${st.textHtml}</p>`;
      actions = `<a class="btn" href="${stageHref(s)}">Open the stage</a><button type="button" class="btn-secondary" data-mark="${st.id}">Mark as built</button>`;
    } else if (st.kind === "course") {
      body = `<p class="upnext-sub">${st.provider ? `${esc(st.provider)}, ` : ""}${esc(st.when)} ${actionPill(st)}</p><p class="upnext-note"><strong>Practice:</strong> ${st.practiceHtml}</p>`;
      actions = (st.url ? link(st.url, "Open the course", "btn") : `<a class="btn" href="${stageHref(s)}">Open the stage</a>`) +
        `<button type="button" class="btn-secondary" data-mark="${st.id}">Mark as done</button>`;
    } else {
      body = `<p class="upnext-sub">${esc(spineMeta(st))}</p>${st.note ? `<p class="upnext-note">${esc(st.note)}</p>` : ""}${st.links ? `<p class="upnext-note">Open: ${st.links.map((l) => link(l[1], esc(l[0]))).join(", ")}</p>` : ""}`;
      actions = (st.url ? link(st.url, "Open the resource", "btn") : `<a class="btn" href="${stageHref(s)}">Open the stage</a>`) +
        `<button type="button" class="btn-secondary" data-mark="${st.id}">Mark as done</button>`;
    }
    const title = st.kind === "project" ? `Build ${st.title}` : st.title;
    return `
      <section class="upnext" aria-labelledby="upnext-h">
        <h2 id="upnext-h" class="upnext-label">${routeStarted(route) ? "Up next" : "Start here"}</h2>
        <p class="upnext-title"><span class="hl">${esc(title)}</span></p>
        ${where}${body}
        <div class="actions">${actions}</div>
        ${upNextAlsoHTML(s)}
      </section>`;
  }

  function upNextAlsoHTML(stage) {
    const al = alongsideOf(stage);
    if (!al) return "";
    const st = al.step, s = al.stage, inStage = steps(s);
    const title = st.kind === "project" ? `Build ${st.title}` : st.title;
    const open = st.url ? link(st.url, "Open the resource", "btn-secondary") : `<a class="btn-secondary" href="${stageHref(s)}">Open the stage</a>`;
    return `
      <div class="upnext-also">
        <h3 class="upnext-label">${alongsideLabel(s)}</h3>
        <p class="upnext-also-title">${esc(title)}</p>
        <p class="upnext-where">${esc(stageName(s))}, ${esc(lcFirst(s.when))}. ${countDone(inStage)} of ${inStage.length} done in this stage.</p>
        <div class="actions">${open}<button type="button" class="btn-secondary" data-mark="${st.id}">Mark as done</button></div>
      </div>`;
  }

  function stageRowHTML(s, nu) {
    const st = stageStatus(s, nu);
    const list = s.optional ? allSteps(s) : steps(s);
    const res = s.items.filter((i) => !i.optional).length;
    const bits = [s.when];
    if (res) bits.push(`${res} ${res === 1 ? "resource" : "resources"}`);
    if (s.project) bits.push(s.finish ? "1 project in 5 steps" : "1 project");
    if (s.optional) bits.push("optional");
    return `
      <li class="srow is-${st}${s.optional ? " is-optional" : ""}">
        <span class="marker" aria-hidden="true">${esc(s.marker)}</span>
        <a class="srow-link" href="${stageHref(s)}">
          <span class="srow-title">${esc(stageName(s))}</span>
          <span class="srow-meta">${esc(bits.join(", "))}</span>
          ${st === "current" ? `<span class="here">${routeStarted(s.route) ? "You are here" : "Start here"}</span>` : ""}
          ${st !== "current" && nu && (alongsideOf(nu.stage) || {}).stage === s ? `<span class="here here-also">${alongsideLabel(s)}</span>` : ""}
          <span class="sr-only">(${statusWord[st]})</span>
        </a>
        <span class="srow-count">${countDone(list)} of ${list.length}</span>
      </li>`;
  }

  function viewRoute(r) {
    const route = r.route;
    const R = ROUTES[route];
    const nu = nextUp(route);
    const all = routeSteps(route);
    const isAgents = route === "agents";
    const intro = isAgents
      ? fold("legend", "What do labels like “Learn briefly” mean?", legendHTML())
      : `<p class="note">This route is a <strong>beginner-friendly spine</strong>: the single most beginner-friendly resource for each concept, in order. Do each stage's project alongside it. Everything else is optional depth, folded away under “Going further” on each stage page.</p>`;
    const after = isAgents
      ? fold("optional", `Optional courses: listed, but not required for the 16 weeks (${R.extras.length})`,
          `<p>${G.agents.optionalIntroHtml}</p><ul class="items">${R.extras.map((it) => itemHTML(it)).join("")}</ul>`) +
        `<p class="note"><strong>Important:</strong> ${G.agents.importantHtml}</p>
         <p class="small muted">Last reviewed: ${esc(G.agents.reviewed)}.</p>`
      : fold("timeline", "Month-by-month timeline", timelineHTML());
    return `
      <div class="wrap">
        ${routeSwitchHTML(route)}
        <header class="page-head">
          <h1>${esc(R.name)}</h1>
          <p class="lede">${isAgents ? G.agents.goalHtml : esc(R.goal)}</p>
          <p class="facts">${esc(R.pace)}</p>
          ${progress(countDone(all), all.length, "steps", `${R.name} progress`)}
        </header>
        ${upNextHTML(route, nu)}
        ${intro}
        <h2 class="list-h">The stages</h2>
        <ol class="stage-list">${R.stages.map((s) => stageRowHTML(s, nu)).join("")}</ol>
        ${after}
      </div>`;
  }

  function timelineHTML() {
    const T = P.toolkit;
    return `
      <p class="muted">${esc(T.timelineNote)}</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th scope="col">Month</th><th scope="col">Weekdays: theory</th><th scope="col">Weekends: build</th><th scope="col">Milestone</th></tr></thead>
          <tbody>${T.timeline.map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>
      </div>
      <p><strong>Fast track, if work demands it:</strong> ${G.plan.fastTrackHtml} <span class="muted">(Phases 3, 4, 5, 6 and 9 are stages D, E, F, G and I.)</span></p>
      <p><strong>An honest caveat:</strong> ${G.plan.caveatHtml}</p>`;
  }

  // =====================================================================
  // Stage page
  // =====================================================================
  function stageKicker(s) {
    if (s.route === "agents") return s.phase > 0 && !s.special ? `Phase ${s.phase} of 5, ${s.when}` : `${s.label}, ${s.when}`;
    if (s.finish) return `Finish line, ${lcFirst(s.when)}`;
    return `Stage ${s.id} of 10, ${lcFirst(s.when)}, ${s.hours}`;
  }

  function crossHTML(s) {
    const o = other(s.route);
    const O = ROUTES[o];
    const match = O.stages.filter((x) => x.milestone === s.milestone);
    let links;
    if (match.length) links = match.map((x) => `<a href="${stageHref(x)}">${esc(stageName(x))}</a>`).join(", ");
    else if (s.milestone === "prove") links = '<a href="#/projects">its six projects</a>';
    else links = `<a href="#/route/agents/r0">Get started</a>, briefly (courses 03 and 04)`;
    const ms = M.milestones.find((m) => m.id === s.milestone);
    return `
      <aside class="cross route-${o}" aria-label="The other route">
        <p class="cross-title">${esc(ms.name)} in the ${esc(O.name)} route</p>
        <p>${esc(ROUTES[s.route].crossText)} See ${links}.</p>
      </aside>`;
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
        `<p class="muted small">These are grouped as start here, core and go deeper. They're optional: dip in when a topic grabs you or you need it at work.</p>` +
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
    return fold(`proj-${s.id}`, `All project ideas for this stage (${n})`, body);
  }

  // On B to D: point to the stage that runs alongside them. (Stage E's own page says so in its content note.)
  function alongsideNoteHTML(s) {
    const list = ROUTES[s.route].stages;
    const par = list.find((x) => x.alongside && x.alongside.includes(s.id));
    if (!par) return "";
    const d = countDone(steps(par)), n = steps(par).length;
    return `<p class="note"><strong>${/weekend/i.test(par.when) ? "On weekends" : "In parallel"}, alongside this stage:</strong> <a href="${stageHref(par)}">${esc(stageName(par))}</a>. ${d} of ${n} done.</p>`;
  }

  function viewStage(r) {
    const s = stageById(r.route, r.stage);
    const nu = nextUp(r.route);
    const al = nu && nu.stage !== s ? alongsideOf(nu.stage) : null;
    const weekend = al && al.stage === s;
    const nextId = nu && nu.stage === s ? nu.step.id : weekend ? al.step.id : null;
    const nextLabel = weekend ? alongsideLabel(s) : routeStarted(r.route) ? "Up next" : "Start here";
    const list = s.optional ? allSteps(s) : steps(s);
    const head = (lede, extra) => `
      <nav class="crumbs" aria-label="Breadcrumb"><a href="#/route/${s.route}">${esc(ROUTES[s.route].name)}</a> <span aria-hidden="true">/</span> <span>${esc(s.label)}</span></nav>
      <header class="page-head stage-head">
        <p class="kicker">${esc(stageKicker(s))}${s.optional ? " (optional)" : ""}</p>
        <h1>${esc(s.title)}</h1>
        <p class="lede">${lede}</p>
        ${extra || ""}
        ${list.length ? progress(countDone(list), list.length, "steps", `${s.label} progress`) : ""}
      </header>`;
    const itemsBlock = s.items.length
      ? `<section aria-labelledby="do-h"><h2 id="do-h">Do these, in order</h2><ul class="items">${s.items.map((it) => itemHTML(it, nextId, nextLabel)).join("")}</ul>
         ${s.tip ? `<p class="tip">${esc(s.tip.text)} ${link(s.tip.url, esc(s.tip.label))}</p>` : ""}
         ${s.note ? `<p class="note">${esc(s.note)}</p>` : ""}</section>`
      : "";

    if (s.route === "agents") {
      return `
        <div class="wrap">
          ${head(esc(s.intro))}
          ${itemsBlock}
          ${fold("legend", "What do the labels mean?", legendHTML())}
          ${s.project ? `<section aria-labelledby="build-h"><h2 id="build-h">Build</h2>${projectHTML(s.project, { isNext: nextId === s.project.id, where: esc(s.project.when) })}
            <p class="muted small">One project per phase. Add features rather than endlessly restart.</p></section>` : ""}
          ${crossHTML(s)}
          ${pagerHTML(s)}
        </div>`;
    }

    if (s.finish) {
      return `
        <div class="wrap">
          ${head(esc(s.why))}
          <section aria-labelledby="cap-h"><h2 id="cap-h">The five steps</h2><ol class="finish-list">${P.finish.capstone.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
            ${projectHTML(s.project, { isNext: nextId === s.project.id })}</section>
          <section aria-labelledby="el-h"><h2 id="el-h">Electives, only if curious</h2>
            <p>Pick by interest and postpone freely.</p>
            <ul class="electives">${G.plan.electives.map((e) => `
              <li><p class="res-title"><strong>${esc(e.topic)}</strong></p><p class="res-meta">${esc(e.why)}</p>
                <p><span class="muted">Start with:</span> ${e.entryHtml}</p><p><span class="muted">Deeper:</span> ${e.deeperHtml}</p></li>`).join("")}</ul>
          </section>
          ${crossHTML(s)}
          ${pagerHTML(s)}
        </div>`;
    }

    const afters = s.phases.map((k) => G.plan.phases[k] && G.plan.phases[k].afterHtml).filter(Boolean);
    const afterLine = afters.length
      ? `<p class="after"><strong>After this stage you can</strong> ${afters.map((h, i) => (i < afters.length - 1 ? h.replace(/\.$/, "") : h)).join("; and ")}</p>`
      : "";
    return `
      <div class="wrap">
        ${head(esc(s.why), afterLine)}
        <blockquote class="model"><span class="model-label">Mental model</span>${esc(s.model)}</blockquote>
        <section aria-labelledby="ideas-h"><h2 id="ideas-h">Key ideas</h2><ul class="ideas">${s.ideas.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>
        ${itemsBlock}
        ${alongsideNoteHTML(s)}
        ${s.project ? `<section aria-labelledby="build-h"><h2 id="build-h">Build</h2>${projectHTML(s.project, { isNext: nextId === s.project.id, nextLabel })}${moreProjectsHTML(s)}</section>` : ""}
        <section aria-labelledby="check-h"><h2 id="check-h">You've got it when…</h2><ul class="checks">${s.check.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>
        ${goingFurtherHTML(s)}
        ${crossHTML(s)}
        ${pagerHTML(s)}
      </div>`;
  }

  // =====================================================================
  // Projects
  // =====================================================================
  function viewProjects() {
    const section = (route, heading, lede) => {
      const R = ROUTES[route];
      const withProjects = R.stages.filter((s) => s.project);
      const ps = withProjects.map((s) => s.project);
      return `
        <section class="route-${route}" aria-labelledby="pr-${route}">
          <h2 id="pr-${route}">${esc(R.name)}: ${esc(heading)}</h2>
          <p class="muted">${lede}</p>
          ${progress(countDone(ps), ps.length, "projects", `${R.name} projects`)}
          <div class="project-list">${withProjects.map((s) => projectHTML(s.project, {
            where: `<a href="${stageHref(s)}">${esc(stageName(s))}</a>${s.project.when ? `, ${esc(s.project.when)}` : ""}${s.optional && !/optional/i.test(s.project.when || "") ? " (optional)" : ""}`
          })).join("")}</div>
        </section>`;
    };
    return `
      <div class="wrap">
        <header class="page-head">
          <h1>Projects</h1>
          <p class="lede">Building is where the learning sticks. Each route has its own projects; tick them off here or on their stage pages.</p>
        </header>
        ${section("agents", "one project per phase", "Add features rather than endlessly restart. Your project work matters more than badge completion.")}
        ${section("foundations", "a project in every stage, then a capstone", "Every experiment ends with a written result: a table of numbers plus a paragraph on what surprised you. Each stage page lists more project ideas.")}
      </div>`;
  }

  // =====================================================================
  // Concepts
  // =====================================================================
  let selectedNode = "ingress";

  function viewConcepts() {
    const I = P.ideas;
    const A = G.agents;
    const nodeBtn = (n) => `<button type="button" class="node" data-node="${n.id}" aria-pressed="false"><span class="node-name">${esc(n.name)}</span>${n.sub ? `<span class="node-sub">${esc(n.sub)}</span>` : ""}</button>`;
    const toc = [["c-model", "The one mental model"], ["c-harness", "Model + harness"], ["c-anatomy", "Anatomy of an agent"], ["c-code", "The loop in code"], ["c-lives", "Where things live"], ["c-history", "How we got here"], ["c-lasts", "What lasts"]];
    const riskClass = (r) => (/high/i.test(r) ? "risk-high" : /medium/i.test(r) ? "risk-mid" : "risk-low");
    return `
      <div class="wrap">
        <header class="page-head">
          <h1>Concepts</h1>
          <p class="lede">The ideas every stage builds on. Read the first section before you start; come back to the rest as the stages reach them.</p>
          <ul class="jump" aria-label="On this page">${toc.map((t) => `<li><a href="#/concepts" data-scroll="${t[0]}">${t[1]}</a></li>`).join("")}</ul>
        </header>

        <h2 id="c-model">The one mental model</h2>
        <p class="core">${esc(I.core)}</p>
        <p class="muted">Five consequences you'll keep coming back to:</p>
        <ul class="leads">${I.consequences.map((c) => `<li><strong>${esc(c[0])}</strong> ${esc(c[1])}</li>`).join("")}</ul>

        <h2 id="c-harness">Agent = model + harness</h2>
        <p>When a coding agent feels smart, much of that comes from the harness around the model. Karpathy's “LLM OS” analogy:</p>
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
        <p>Everything else in agent engineering elaborates these lines.</p>
        <pre class="code"><code>${esc(I.loopCode)}</code></pre>
        <dl class="pairs">${I.loopMap.map((p) => `<dt><code>${esc(p[0])}</code></dt><dd>${esc(p[1])}</dd>`).join("")}</dl>

        <h2 id="c-lives">Where does it actually live?</h2>
        <dl class="lives">${I.lives.map((p) => `<div><dt>${esc(p[0])}</dt><dd>${esc(p[1])}</dd></div>`).join("")}</dl>

        <h2 id="c-history">How we got here</h2>
        <p>Each step solved one problem and created the next.</p>
        ${fold("evolution", "Show the 16 steps from rules to agents",
          `<ol class="evo">${I.evolution.map((e) => `<li><strong>${esc(e[0])}</strong><span>${esc(e[1])}</span><span class="then">New problem: ${esc(e[2])}</span></li>`).join("")}</ol>
           <p class="small muted">Workflows actually came before agents. Teams usually learn to step back to more constrained designs after building agents, so treat “workflow vs agent” as a dial, not a ladder.</p>`)}

        <h2 id="c-lasts">What lasts, and what changes</h2>
        <p>Frameworks and products change quickly; the concepts underneath them mostly don't. Spend most of your time on what lasts.</p>
        <div class="table-wrap">
          <table class="risk">
            <thead><tr><th scope="col">Skill or technology</th><th scope="col">Risk of going out of date</th><th scope="col">Recommendation</th></tr></thead>
            <tbody>${A.future.map((f) => `<tr><td>${esc(f.skill)}</td><td><span class="risk-tag ${riskClass(f.risk)}">${esc(f.risk)}</span></td><td>${f.recHtml}</td></tr>`).join("")}</tbody>
          </table>
        </div>
        <p class="small muted">${A.futureNoteHtml}</p>
        <h3>Hype check</h3>
        <div class="hype">
          <div><h4>Durable and essential</h4><ul>${P.toolkit.hype.durable.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
          <div><h4>Useful but overhyped</h4><ul>${P.toolkit.hype.overhyped.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
          <div><h4>Mostly noise</h4><ul>${P.toolkit.hype.noise.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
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
  const LIB_KINDS = [["all", "Everything"], ["agents", "16-week route"], ["foundations", "15-month route"], ["more", "More reading"], ["optional", "Optional courses"], ["papers", "Papers"], ["current", "Stay current"]];
  const LIB_GROUPS = M.milestones.map((m) => [m.id, m.name]).concat([
    ["electives", "Expert and research electives"], ["optional", "Optional and catalog courses"], ["catalogs", "Official course catalogs"],
    ["shelf", "The core shelf: if you only use ten resources"], ["papers", "Papers, in reading order"], ["current", "Staying current"]
  ]);
  const lib = { q: "", kind: "all", entries: null };

  function libraryEntries() {
    const out = [];
    const seen = new Set();
    const where = (s, extra) => `<a href="${stageHref(s)}">${esc(ROUTES[s.route].name)}, ${esc(s.label)}</a>${extra || ""}`;
    const text = (parts) => parts.filter(Boolean).join(" ").toLowerCase();
    ROUTE_IDS.forEach((rid) => ROUTES[rid].stages.forEach((s) => s.items.forEach((it) => {
      if (it.url) seen.add(it.url);
      (it.links || []).forEach((l) => seen.add(Array.isArray(l) ? l[1] : l.url));
      out.push({
        group: s.milestone, kind: rid, titleHtml: itemTitleHTML(it),
        metaHtml: where(s, it.kind === "course" ? ` ${actionPill(it)}` : `, ${esc(spineMeta(it))}${it.optional ? ` ${optionalPill}` : ""}`),
        search: text([it.title, it.provider, it.by, it.topics, it.note, it.type, it.links && it.links.map((l) => (Array.isArray(l) ? l[0] : l.text)).join(" ")])
      });
    })));
    ROUTES.agents.extras.forEach((it) => out.push({
      group: "optional", kind: "optional", titleHtml: itemTitleHTML(it),
      metaHtml: `${esc(it.provider ? `${it.provider}, ` : "")}${esc(it.when)} ${actionPill(it)}<span class="lib-desc">${esc(it.topics)}</span>`,
      search: text([it.title, it.provider, it.topics, it.recHtml])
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
          <p class="lede">Every resource from both roadmaps in one place, grouped by milestone. Your route already tells you what to do next; use this when you're looking for something specific.</p>
        </header>
        <div class="lib-tools">
          <label class="lib-search"><span class="sr-only">Search the library</span>
            <input type="search" id="lib-q" value="${esc(lib.q)}" placeholder="Search, for example RAG, Karpathy or MCP" autocomplete="off">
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
    const hits = lib.entries.filter((e) => (lib.kind === "all" || e.kind === lib.kind) && words.every((w) => e.search.includes(w)));
    const groups = LIB_GROUPS.map(([id, name]) => [id, name, hits.filter((e) => e.group === id)]).filter((g) => g[2].length);
    $("#lib-count").textContent = active
      ? `${hits.length} of ${lib.entries.length} resources match.`
      : `${lib.entries.length} resources in ${groups.length} groups. Open a group, or search.`;
    box.innerHTML = hits.length
      ? groups.map(([id, name, list]) => `
          <details class="lib-group" data-fold="lib-${id}"${active ? " open" : ""}>
            <summary><span>${esc(name)}</span><span class="count">${list.length}</span></summary>
            <ul class="lib-list">${list.map((e) => `<li><p class="lib-title">${e.titleHtml}</p>${e.metaHtml ? `<p class="lib-meta">${e.metaHtml}</p>` : ""}</li>`).join("")}</ul>
          </details>`).join("")
      : `<p class="empty">Nothing matches “${esc(lib.q.trim())}”${lib.kind !== "all" ? " in this filter" : ""}. Try a shorter word${lib.kind !== "all" ? ", or choose Everything" : ""}.</p>`;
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
          <p class="lede">Tick an item only when you can demonstrate it: built, measured, or explained without notes. Reading about it doesn't count.</p>
          <p class="muted">Solid AI engineer: every Must item. Agent architect: every Must and Should item, plus the capstone. Advanced is senior or specialist; Expert is the research track.</p>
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
           <div class="table-wrap"><table><thead><tr><th scope="col">Topic</th><th scope="col">Depth</th><th scope="col">Type</th></tr></thead>
           <tbody>${G.plan.topicMap.map((t) => `<tr><td>${t.topicHtml}</td><td>${esc(t.depth)}</td><td>${esc(t.type)}</td></tr>`).join("")}</tbody></table></div>
           <p class="small">Security, evals and observability are Must, not production extras. Most real agent failures happen there.</p>`)}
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
          <p class="lede">Habits and questions to reach for while you study, and for judging any agent design later.</p>
          <ul class="jump" aria-label="On this page">${toc.map((t) => `<li><a href="#/toolkit" data-scroll="${t[0]}">${t[1]}</a></li>`).join("")}</ul>
        </header>

        <h2 id="tk-study">How to study</h2>
        <ul class="leads">${T.habits.map((h) => `<li><strong>${esc(h[0])}</strong> ${esc(h[1])}</li>`).join("")}</ul>

        <h2 id="tk-strategy">Long-term learning strategy</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th scope="col">When</th><th scope="col">Activity</th><th scope="col">Rule</th></tr></thead>
            <tbody>${G.agents.strategy.map((s) => `<tr><td>${esc(s.cadence)}</td><td>${esc(s.activity)}</td><td>${esc(s.rule)}</td></tr>`).join("")}</tbody>
          </table>
        </div>
        <p class="note"><strong>Golden rule:</strong> ${G.agents.goldenRuleHtml}</p>

        <h2 id="tk-prompts">Ask AI to teach you</h2>
        <p>Use AI as a tutor, not a ghostwriter. Prompts that speed up understanding:</p>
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
    const [view, a, b] = h.replace(/^#\/?/, "").split("/").filter(Boolean);
    if (!view) return { view: "home" };
    if (view === "route" && ROUTES[a]) return b && stageById(a, b) ? { view: "stage", route: a, stage: b } : { view: "route", route: a };
    if (VIEWS[view] && view !== "route" && view !== "stage") return { view };
    return { view: "home" };
  }

  function titleFor(r) {
    const base = "AI Learning Roadmap";
    if (r.view === "stage") { const s = stageById(r.route, r.stage); return `${stageName(s)} | ${ROUTES[r.route].name} | ${base}`; }
    if (r.view === "route") return `${ROUTES[r.route].name} route | ${base}`;
    if (r.view === "home") return base;
    return `${$(`[data-nav="${r.view}"]`).textContent} | ${base}`;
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

    if (changed && !o.initial && !o.keep) {
      window.scrollTo(0, 0);
      const h1 = $("h1", main);
      if (h1) { h1.setAttribute("tabindex", "-1"); h1.focus({ preventScroll: true }); }
    }
  }

  // Re-render in place after a tick: keep scroll position, open folds and focus.
  function rerender(opts) {
    const y = window.scrollY;
    const active = document.activeElement;
    const focusId = active && active.dataset ? active.dataset.id : null;
    const wasInUpNext = active && active.closest && active.closest(".upnext");
    const open = $$("details[data-fold]").filter((d) => d.open).map((d) => d.dataset.fold);
    render({ keep: true });
    open.forEach((k) => { const d = $(`details[data-fold="${k}"]`); if (d) d.open = true; });
    window.scrollTo(0, y);
    if (wasInUpNext) { const b = $(".upnext .btn, .upnext button, .upnext a"); if (b) b.focus({ preventScroll: true }); }
    else if (focusId) { const el = $(`[data-id="${focusId}"]`); if (el) el.focus({ preventScroll: true }); }
    if (opts && opts.fresh && !reduceMotion) { const u = $(".upnext"); if (u) u.classList.add("is-fresh"); }
  }

  function markDone(id) {
    const step = findStep(id);
    setDone(id, true);
    rerender({ fresh: true });
    toast(`Marked “${step ? step.title : id}” as done.`, () => { setDone(id, false); rerender(); });
  }

  function wire() {
    const main = $("#main");
    main.addEventListener("click", (e) => {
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
      setDone(cb.dataset.id, cb.checked);
      rerender();
    });
    main.addEventListener("input", (e) => {
      if (e.target.id === "lib-q") { lib.q = e.target.value; renderLibraryResults(); }
    });

    $("#reviewed-note").textContent = `The 16-week route was last reviewed on ${G.agents.reviewed}. `;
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
          if (!data || typeof data.done !== "object" || Array.isArray(data.done)) throw new Error("no progress");
          if (!confirm("Replace your current ticks with the ones in this file?")) return;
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
