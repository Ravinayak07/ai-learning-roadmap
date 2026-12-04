#!/usr/bin/env python3
"""Build site-data.js from the YAML files in content/.

    pip install -r requirements.txt
    python3 scripts/build.py

It checks every file first. If something is wrong it prints each problem with its file
and field, writes nothing, and exits with status 1. Text fields marked "markdown" in
CONTRIBUTING.md accept **bold**, *italic*, `code` and [links](https://...).
"""
import html
import json
import pathlib
import re
import sys

try:
    import yaml
except ImportError:
    sys.exit("PyYAML is missing. Install it with:  pip install -r requirements.txt")

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
OUT = ROOT / "site-data.js"

ERRORS = []


def err(where, msg):
    ERRORS.append("%s: %s" % (where, msg))


# =====================================================================
# Markdown (the small subset the site uses)
# =====================================================================
def inline(md):
    s = html.escape((md or "").strip(), quote=False)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(
        r"\[([^\]]+)\]\(([^)\s]+)\)",
        lambda m: '<a href="%s" target="_blank" rel="noopener">%s</a>' % (m.group(2).replace('"', "%22"), m.group(1)),
        s,
    )
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", s)
    return s


def plain(md):
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", md)
    return re.sub(r"[*`]", "", s).strip()


def urls(md):
    return re.findall(r"\]\(([^)\s]+)\)", md)


LIST_LINE = re.compile(r"^(- |\d+\. )(.*)$")


def block(md):
    """A markdown block: the first line is the text; then an optional list ("- " or "1. "), then paragraphs."""
    lines = [l for l in (md or "").split("\n") if l.strip()]
    if not lines:
        return ""
    out, sub, ordered, paras = inline(lines[0]), [], False, []
    for l in lines[1:]:
        m = LIST_LINE.match(l.strip())
        if m:
            sub.append(m.group(2))
            ordered = m.group(1)[0].isdigit()
        else:
            paras.append(l.strip())
    if sub:
        tag = "ol" if ordered else "ul"
        out += "<%s>%s</%s>" % (tag, "".join("<li>%s</li>" % inline(s) for s in sub), tag)
    return out + "".join("<p>%s</p>" % inline(p) for p in paras)


def first_line(md):
    return (md or "").split("\n")[0]


def resource(r):
    """A "going further" resource: name + url (shown bold), or a markdown title; optional meta list and why."""
    title = "**[%s](%s)**" % (r["name"], r["url"]) if "name" in r else r["title"]
    meta, why = r.get("meta"), r.get("why")
    if meta is not None:
        full = "%s — *%s* — %s" % (title, " · ".join(meta), first_line(why))
    elif why is not None:
        full = "%s — %s" % (title, first_line(why))
    else:
        full = first_line(title)
        return {"titleHtml": block(title), "meta": "", "html": "", "urls": urls(full), "text": plain(full)}
    return {"titleHtml": inline(title), "meta": ", ".join(meta or []), "html": block(why), "urls": urls(full), "text": plain(full)}


def groups(gs):
    return [{"name": g["group"], "noteHtml": inline(g["note"]) if g.get("note") else "",
             "items": [resource(r) for r in g["resources"]]} for g in gs or []]


# =====================================================================
# Checking. A spec maps field names to types; a trailing "?" marks a field as optional.
# =====================================================================
TEXT, MD, INT, BOOL, URL = "text", "markdown", "a whole number", "true or false", "a link starting with https://"


def LIST(x):
    return ("list", x)


def check(value, spec, where):
    if isinstance(spec, dict):
        if not isinstance(value, dict):
            return err(where, "expected a set of fields (key: value), got %r" % (value,))
        allowed = {k.rstrip("?") for k in spec}
        for k in value:
            if k not in allowed:
                err(where, "unknown field '%s'. Allowed here: %s" % (k, ", ".join(sorted(allowed))))
        for k, sub in spec.items():
            name = k.rstrip("?")
            if name in value and value[name] is not None:
                check(value[name], sub, "%s > %s" % (where, name))
            elif not k.endswith("?"):
                err(where, "missing required field '%s'" % name)
        return
    if isinstance(spec, tuple) and spec[0] == "list":
        if not isinstance(value, list):
            return err(where, "expected a list (lines starting with '- ')")
        for i, v in enumerate(value):
            check(v, spec[1], "%s[%d]" % (where, i + 1))
        return
    ok = {TEXT: isinstance(value, str), MD: isinstance(value, str), INT: isinstance(value, int) and not isinstance(value, bool),
          BOOL: isinstance(value, bool), URL: isinstance(value, str) and re.match(r"^https?://\S+$", value or "") is not None}[spec]
    if not ok:
        err(where, "expected %s, got %r" % (spec, value))
    elif spec in (TEXT, MD) and not value.strip():
        err(where, "is empty")


LINK = {"text": TEXT, "url": URL}
RESOURCE = {"name?": TEXT, "url?": URL, "title?": MD, "meta?": LIST(TEXT), "why?": MD}
GROUPS = LIST({"group": TEXT, "note?": MD, "resources": LIST(RESOURCE)})
ROUTE_CARD = {"name": TEXT, "length": TEXT, "length_short": TEXT, "start_label": TEXT, "best_for": TEXT, "summary": TEXT, "pace": TEXT,
              "cross_text": TEXT}
COURSE = {"num": TEXT, "title": TEXT, "provider?": TEXT, "url?": URL, "links?": LIST(LINK), "topics": TEXT, "when": TEXT,
          "practice": MD, "recommendation": MD, "action": TEXT}

SPECS = {
    "milestones": {"milestones": LIST({"id": TEXT, "name": TEXT, "text": TEXT})},
    "agents-route": dict(ROUTE_CARD, **{"goal": MD, "important": MD, "last_reviewed": TEXT,
                                        "legend": LIST({"action": TEXT, "what": MD, "counts_toward_16_weeks": MD}), "optional_intro": MD}),
    "agents-stage": {"id": TEXT, "phase": INT, "marker": TEXT, "label": TEXT, "title": TEXT, "when": TEXT, "milestone": TEXT,
                     "optional?": BOOL, "intro": TEXT, "courses": LIST(COURSE),
                     "project?": {"title": TEXT, "when": TEXT, "credible": MD, "checkpoint": MD}},
    "agents-optional": {"courses": LIST(COURSE)},
    "plan-route": dict(ROUTE_CARD, **{"goal": TEXT, "timeline_note": TEXT,
                                      "timeline": LIST({"month": TEXT, "weekdays": TEXT, "weekends": TEXT, "milestone": TEXT}),
                                      "fast_track": MD, "caveat": MD}),
    "plan-stage": {
        "id": TEXT, "title": TEXT, "phase": TEXT, "when": TEXT, "hours": TEXT, "milestone": TEXT, "why": TEXT, "model": TEXT,
        "ideas": LIST(TEXT),
        "steps": LIST({"id": TEXT, "title": TEXT, "by?": TEXT, "url?": URL, "links?": LIST(LINK), "type": TEXT, "time": TEXT,
                       "cost?": TEXT, "note?": TEXT, "optional?": BOOL}),
        "tip?": {"text": TEXT, "label": TEXT, "url": URL}, "note?": TEXT, "project?": {"title": TEXT, "text": TEXT},
        "check": LIST(TEXT), "skip?": TEXT, "alongside?": LIST(TEXT),
        "going_further?": LIST({"phase": INT, "name?": TEXT, "after_this_stage?": MD, "project_ideas?": LIST(MD),
                                "misconceptions?": LIST(MD), "more_resources?": GROUPS}),
        "big_picture?": GROUPS,
        "math?": {"need": LIST(MD), "skip_until_expert": MD, "tip": MD, "resources": GROUPS},
    },
    "capstone": {"steps": LIST(TEXT), "electives": LIST({"topic": TEXT, "why": TEXT, "start_with": MD, "deeper": MD})},
    "concepts": {
        "core": TEXT, "consequences": LIST({"point": TEXT, "detail": TEXT}), "llm_os": LIST({"part": TEXT, "like": TEXT}),
        "anatomy": LIST({"id": TEXT, "name": TEXT, "sub?": TEXT, "does": TEXT, "why": TEXT, "alt": TEXT}),
        "around": LIST({"id": TEXT, "name": TEXT, "sub?": TEXT, "does": TEXT, "why": TEXT, "alt": TEXT}),
        "walkthrough": {"title": TEXT, "key": MD, "steps": LIST(MD), "lesson": MD},
        "loop_code": TEXT, "loop_map": LIST({"code": TEXT, "meaning": TEXT}), "lives": LIST({"concept": TEXT, "lives_in": TEXT}),
        "evolution": LIST({"step": TEXT, "idea": TEXT, "new_problem": TEXT}),
        "what_lasts": {"rows": LIST({"skill": TEXT, "risk": TEXT, "recommendation": MD}), "note": MD},
        "hype": {"durable": LIST(TEXT), "overhyped": LIST(TEXT), "noise": LIST(TEXT), "note": TEXT},
    },
    "skills": {"checklist": LIST({"group": TEXT, "items": LIST({"id": TEXT, "level": TEXT, "text": TEXT})}),
               "topic_map": LIST({"topic": MD, "depth": TEXT, "type": TEXT})},
    "toolkit": {"habits": LIST({"habit": TEXT, "why": TEXT}), "strategy": LIST({"cadence": TEXT, "activity": TEXT, "rule": TEXT}),
                "golden_rule": MD, "prompts": LIST(TEXT), "prompts_note": TEXT, "paper_steps": LIST(TEXT),
                "paper_questions": LIST(TEXT), "xray": LIST({"topic": TEXT, "questions": TEXT})},
    "library": {"papers": LIST({"after": TEXT, "papers": LIST({"title": TEXT, "url": URL, "difficulty": INT, "note?": TEXT})}),
                "core_shelf": LIST(MD), "staying_current": LIST(RESOURCE),
                "catalogs": LIST({"name": TEXT, "link": MD, "notes": MD})},
}

LEVELS = ["MUST", "SHOULD", "ADVANCED", "EXPERT", "ARCHITECT"]
ACTIONS = ("Complete", "Learn", "Skip")


def load(path, kind):
    rel = path.relative_to(ROOT).as_posix()
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as e:
        err(rel, "isn't valid YAML. %s\n    Tip: put text that starts with [ or * or contains ': ' inside double quotes." % e)
        return None
    except FileNotFoundError:
        err(rel, "file is missing")
        return None
    before = len(ERRORS)
    check(data, SPECS[kind], rel)
    return data if len(ERRORS) == before else None


def check_resources(where, rs):
    for i, r in enumerate(rs or []):
        has_link = "name" in r or "url" in r
        if has_link == ("title" in r) or ("name" in r) != ("url" in r):
            err("%s[%d]" % (where, i + 1), "give either name + url, or a markdown title, not both")


def check_course(where, c):
    if ("url" in c) == ("links" in c) and "url" in c:
        err(where, "give either url or links, not both")
    if not c["action"].startswith(ACTIONS):
        err(where, "action '%s' should start with Complete, Learn or Skip (see the legend in 16-week/route.yaml)" % c["action"])


def stage_files(folder, pattern):
    return sorted((p for p in (CONTENT / folder).glob("*.yaml") if re.match(pattern, p.name)),
                  key=lambda p: (len(p.name.split("-")[0]), p.name))


# =====================================================================
# Build
# =====================================================================
def camel_card(c, with_goal):
    keys = [("name", "name"), ("length", "length"), ("length_short", "lengthShort"), ("start_label", "startLabel"), ("best_for", "bestFor"),
            ("summary", "summary"), ("goal", "goal"), ("pace", "pace"), ("cross_text", "crossText")]
    return {j: c[k] for k, j in keys if k in c and (with_goal or k != "goal")}


def course_row(c, phase=None, special=False, listed_optional=False):
    if c.get("links"):
        links = c["links"]
    elif c.get("url"):
        links = [{"text": "%s — %s" % (c["provider"], c["title"]) if c.get("provider") else c["title"], "url": c["url"]}]
    else:
        links = []
    if listed_optional:
        timeline = c["when"]
        when = timeline.split(" — ", 1)[1] if " — " in timeline else timeline
        m = re.search(r"Phase (\d)", timeline)
        phase, special = (int(m.group(1)) if m else 0), "optional specialization" in timeline
    else:
        timeline = when = c["when"]
    return {"num": c["num"], "title": c["title"], "provider": c.get("provider"), "links": links, "topics": c["topics"],
            "timeline": timeline, "when": when, "phase": phase, "special": special, "practiceHtml": inline(c["practice"]),
            "recHtml": inline(c["recommendation"]), "action": c["action"]}


def build():
    milestones = load(CONTENT / "milestones.yaml", "milestones")
    milestone_ids = {m["id"] for m in milestones["milestones"]} if milestones else set()

    def check_milestone(where, s):
        if milestone_ids and s["milestone"] not in milestone_ids:
            err(where, "milestone '%s' isn't one of: %s" % (s["milestone"], ", ".join(sorted(milestone_ids))))

    # ---------- 16-week route ----------
    a_route = load(CONTENT / "16-week" / "route.yaml", "agents-route")
    months = "January|February|March|April|May|June|July|August|September|October|November|December"
    if a_route and not re.fullmatch(r"\d{1,2} (%s) \d{4}" % months, a_route["last_reviewed"]):
        err("content/16-week/route.yaml > last_reviewed", "should be a date like '18 October 2026'")
    agent_stages, core, deliverables, nums = [], [], [], {}
    for f in stage_files("16-week", r"^\d+-.*\.yaml$"):
        s = load(f, "agents-stage")
        if not s:
            continue
        rel = f.relative_to(ROOT).as_posix()
        check_milestone(rel, s)
        if s["id"] != "r" + f.name.split("-")[0]:
            err(rel, "id should be 'r%s' to match the file name" % f.name.split("-")[0])
        special = bool(s.get("optional"))
        st = {k: s[k] for k in ["id", "phase", "marker", "label", "title", "when", "milestone", "intro"]}
        if special:
            st.update(special=True, optional=True)
        p = s.get("project")
        if p:
            st["deliverable"] = len(deliverables)
            deliverables.append({"when": p["when"], "project": p["title"], "credibleHtml": inline(p["credible"]),
                                 "checkpointHtml": inline(p["checkpoint"])})
        for i, c in enumerate(s["courses"]):
            where = "%s > courses[%d]" % (rel, i + 1)
            check_course(where, c)
            if c["num"] in nums:
                err(where, "num '%s' is already used in %s" % (c["num"], nums[c["num"]]))
            nums[c["num"]] = where
            core.append(course_row(c, s["phase"], special))
        agent_stages.append(st)
    opt = load(CONTENT / "16-week" / "optional-courses.yaml", "agents-optional")
    optional = []
    for i, c in enumerate(opt["courses"] if opt else []):
        where = "content/16-week/optional-courses.yaml > courses[%d]" % (i + 1)
        check_course(where, c)
        if c["num"] in nums:
            err(where, "num '%s' is already used in %s" % (c["num"], nums[c["num"]]))
        nums[c["num"]] = where
        optional.append(course_row(c, listed_optional=True))

    # ---------- 15-month route ----------
    f_route = load(CONTENT / "15-month" / "route.yaml", "plan-route")
    capstone = load(CONTENT / "15-month" / "capstone.yaml", "capstone")
    stages, plan_ms, plan_phases, phase_short, phases, step_ids = [], {}, {}, {}, {}, {}
    big_picture, math = [], None
    for f in stage_files("15-month", r"^[a-z]-.*\.yaml$"):
        s = load(f, "plan-stage")
        if not s:
            continue
        rel = f.relative_to(ROOT).as_posix()
        check_milestone(rel, s)
        sid = s["id"]
        if sid.lower() != f.name[0]:
            err(rel, "id should be '%s' to match the file name" % f.name[0].upper())
        items = []
        for i, it in enumerate(s["steps"]):
            where = "%s > steps[%d]" % (rel, i + 1)
            if it["id"] in step_ids:
                err(where, "id '%s' is already used in %s" % (it["id"], step_ids[it["id"]]))
            step_ids[it["id"]] = where
            if not it["id"].startswith(sid):
                err(where, "id '%s' should start with the stage letter %s" % (it["id"], sid))
            if ("url" in it) == ("links" in it):
                err(where, "give either url or links (one of them, not both)")
            item = {k: it[k] for k in ["id", "by", "title", "url", "type", "time", "cost", "note", "optional"] if k in it}
            if "links" in it:
                item["links"] = [[l["text"], l["url"]] for l in it["links"]]
            items.append(item)
        stage = {k: s.get(k) for k in ["id", "title", "phase", "when", "hours", "why", "model", "ideas"]}
        stage.update(items=items, project=s.get("project"), check=s["check"], skip=s.get("skip"))
        for k in ["tip", "note", "alongside"]:
            if s.get(k):
                stage[k] = s[k]
        stages.append(stage)
        plan_ms[sid] = s["milestone"]
        gf = s.get("going_further") or []
        plan_phases[sid] = [g["phase"] for g in gf]
        for gi, g in enumerate(gf):
            where = "%s > going_further[%d]" % (rel, gi + 1)
            if len(gf) > 1 and not g.get("name"):
                err(where, "this stage covers more than one phase, so each needs a short 'name'")
            if g.get("name"):
                phase_short[str(g["phase"])] = g["name"]
            for j, grp in enumerate(g.get("more_resources") or []):
                check_resources("%s > more_resources[%d] > resources" % (where, j + 1), grp["resources"])
            phases[str(g["phase"])] = {"num": g["phase"], "afterHtml": inline(g.get("after_this_stage", "")),
                                       "misconceptions": [block(x) for x in g.get("misconceptions") or []],
                                       "resources": groups(g.get("more_resources")),
                                       "projects": [block(x) for x in g.get("project_ideas") or []]}
        if s.get("big_picture"):
            big_picture += groups(s["big_picture"])
        if s.get("math"):
            math = s["math"]
    stage_ids = [st["id"] for st in stages]
    for st in stages:
        for a in st.get("alongside", []):
            if a == st["id"] or a not in stage_ids:
                err("content/15-month stage %s > alongside" % st["id"], "'%s' should be the id of another stage" % a)

    # ---------- pages ----------
    concepts = load(CONTENT / "concepts.yaml", "concepts")
    skills = load(CONTENT / "skills.yaml", "skills")
    toolkit = load(CONTENT / "toolkit.yaml", "toolkit")
    library = load(CONTENT / "library.yaml", "library")
    if skills:
        seen = {}
        for g in skills["checklist"]:
            for it in g["items"]:
                where = "content/skills.yaml > checklist '%s' > %s" % (g["group"], it["id"])
                if it["level"] not in LEVELS:
                    err(where, "level '%s' should be one of %s" % (it["level"], ", ".join(LEVELS)))
                if it["id"] in seen:
                    err(where, "id '%s' is used twice" % it["id"])
                seen[it["id"]] = True
    if library:
        check_resources("content/library.yaml > staying_current", library["staying_current"])

    if ERRORS:
        return None
    C, K, T, L = concepts, skills, toolkit, library

    roadmap = {
        "stages": stages,
        "finish": {"capstone": capstone["steps"]},
        "ideas": {
            "core": C["core"],
            "consequences": [[x["point"], x["detail"]] for x in C["consequences"]],
            "llmOs": [[x["part"], x["like"]] for x in C["llm_os"]],
            "anatomy": C["anatomy"], "around": C["around"],
            "lives": [[x["concept"], x["lives_in"]] for x in C["lives"]],
            "loopCode": C["loop_code"],
            "loopMap": [[x["code"], x["meaning"]] for x in C["loop_map"]],
            "evolution": [[x["step"], x["idea"], x["new_problem"]] for x in C["evolution"]],
        },
        "checklist": [{"group": g["group"], "items": [[i["id"], i["level"], i["text"]] for i in g["items"]]} for g in K["checklist"]],
        "toolkit": {
            "habits": [[x["habit"], x["why"]] for x in T["habits"]],
            "prompts": T["prompts"], "promptsNote": T["prompts_note"],
            "paperSteps": T["paper_steps"], "paperQuestions": T["paper_questions"],
            "xray": [[x["topic"], x["questions"]] for x in T["xray"]],
            "hype": {k: C["hype"][k] for k in ["durable", "overhyped", "noise"]}, "hypeNote": C["hype"]["note"],
            "timeline": [[r["month"], r["weekdays"], r["weekends"], r["milestone"]] for r in f_route["timeline"]],
            "timelineNote": f_route["timeline_note"],
            "papers": [{"after": g["after"], "list": [[p["title"], p["url"], p["difficulty"], p.get("note", "")] for p in g["papers"]]}
                       for g in L["papers"]],
        },
    }
    w = C["walkthrough"]
    generated = {
        "plan": {
            "phases": phases,
            "mathNeed": [block(x) for x in math["need"]] if math else [],
            "mathSkipHtml": inline(math["skip_until_expert"]) if math else "",
            "mathResources": groups(math["resources"]) if math else [],
            "mathTipHtml": inline(math["tip"]) if math else "",
            "bigPicture": big_picture,
            "walkTitle": w["title"], "walkKeyHtml": inline(w["key"]), "walk": [block(x) for x in w["steps"]],
            "walkLessonHtml": inline(w["lesson"]),
            "topicMap": [{"topicHtml": inline(t["topic"]), "depth": t["depth"], "type": t["type"]} for t in K["topic_map"]],
            "fastTrackHtml": inline(f_route["fast_track"]), "caveatHtml": inline(f_route["caveat"]),
            "coreShelf": [{"html": block(x), "urls": urls(first_line(x)), "text": plain(first_line(x))} for x in L["core_shelf"]],
            "current": [resource(r) for r in L["staying_current"]],
            "electives": [{"topic": e["topic"], "why": e["why"], "entryHtml": inline(e["start_with"]), "deeperHtml": inline(e["deeper"]),
                           "urls": urls(e["start_with"]) + urls(e["deeper"]),
                           "text": plain(" ".join([e["topic"], e["why"], e["start_with"], e["deeper"]]))} for e in capstone["electives"]],
        },
        "agents": {
            "goalHtml": inline(a_route["goal"]), "reviewed": a_route["last_reviewed"],
            "importantHtml": inline(a_route["important"]),
            "legend": [{"action": l["action"], "whatHtml": inline(l["what"]), "deadlineHtml": inline(l["counts_toward_16_weeks"])}
                       for l in a_route["legend"]],
            "core": core, "optionalIntroHtml": inline(a_route["optional_intro"]), "optional": optional, "deliverables": deliverables,
            "future": [{"skill": r["skill"], "risk": r["risk"], "recHtml": inline(r["recommendation"])} for r in C["what_lasts"]["rows"]],
            "futureNoteHtml": inline(C["what_lasts"]["note"]),
            "strategy": T["strategy"], "goldenRuleHtml": inline(T["golden_rule"]),
            "catalogs": [{"name": c["name"], "linkHtml": inline(c["link"]), "notesHtml": inline(c["notes"]), "urls": urls(c["link"]),
                          "text": plain(" ".join([c["name"], c["link"], c["notes"]]))} for c in L["catalogs"]],
        },
    }
    meta = {
        "routes": {"agents": camel_card(a_route, False), "foundations": camel_card(f_route, True)},
        "agentStages": agent_stages,
        "planMilestones": plan_ms, "planPhases": plan_phases, "phaseShort": phase_short,
        "milestones": milestones["milestones"],
    }
    return roadmap, generated, meta


def main():
    result = build()
    if ERRORS:
        print("Found %d problem%s. Nothing was written.\n" % (len(ERRORS), "" if len(ERRORS) == 1 else "s"), file=sys.stderr)
        for e in ERRORS:
            print("  - " + e, file=sys.stderr)
        sys.exit(1)
    roadmap, generated, meta = result
    dumps = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    OUT.write_text(
        "// Generated by scripts/build.py from content/. Don't edit this file: edit content/ and rebuild.\n"
        "window.ROADMAP = %s;\nwindow.GENERATED = %s;\nwindow.ROUTES_META = %s;\n" % (dumps(roadmap), dumps(generated), dumps(meta)),
        encoding="utf-8")
    n_res = sum(len(g["items"]) for p in generated["plan"]["phases"].values() for g in p["resources"])
    print("Built %s: %d + %d courses (16-week), %d stages and %d extra resources (15-month), %d checklist items."
          % (OUT.name, len(generated["agents"]["core"]), len(generated["agents"]["optional"]), len(roadmap["stages"]), n_res,
             sum(len(g["items"]) for g in roadmap["checklist"])))


if __name__ == "__main__":
    main()
