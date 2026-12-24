# Contributing

AI changes every month. One person can't keep a roadmap like this current, but a few people who each watch one stage can. Thank you for helping.

## The one rule: replace, don't append

This roadmap exists to cut through information overload. Its value is in what it leaves out.

- Each concept gets **one** recommended resource. To add a resource, say which one it replaces and why it's better for a learner at that stage.
- The resource you replace moves to that stage's optional `going_further` section, or is removed. It doesn't stay as a second step.
- A new topic needs a reason a learner on this route can't skip it. "It's popular this week" isn't one.

A pull request that only adds links will be asked to choose what it replaces.

## What makes a good pick

A resource belongs here when it is:

1. **Right for its stage.** It assumes only what earlier stages teach.
2. **Current.** Published or updated in the last two years, or a classic that hasn't aged. If it's a classic, say why.
3. **Free, or its cost is stated.** Use the `cost` field.
4. **From the source.** Official docs, the author's own course, a known educator. No re-uploads, no SEO list posts.
5. **Done by you.** You've worked through it yourself, not just heard it's good.

No affiliate links and no tracking parameters (`utm_...`). If you made the resource or work with whoever did, say so in the pull request. It can still be accepted.

## Ways to help, easiest first

| You want to | Do this |
| --- | --- |
| Report a dead or outdated link | [Open an issue](../../issues/new/choose): *Broken link* or *Outdated content* |
| Suggest a better resource | [Open an issue](../../issues/new/choose): *Suggest a better resource*, or edit the file directly |
| Fix a typo or a moved link | Open the file on GitHub, select the pencil icon, edit, and propose the change. No setup needed |
| Look after one stage | Say so in an issue. Stage owners review changes to their stage and re-read it every three months |

## Where things live

All text and links are YAML files in `content/`. `scripts/build.py` checks them and turns them into `site-data.js`, which the site (`index.html`, `app.js`, `styles.css`) reads.

| On the site | File |
| --- | --- |
| A stage of the 16-week route | `content/16-week/<number>-<name>.yaml` |
| Optional courses (16-week) | `content/16-week/optional-courses.yaml` |
| 16-week route card and the "Learn briefly / Complete" legend | `content/16-week/route.yaml` |
| A stage of the 15-month route | `content/15-month/<letter>-<name>.yaml` |
| Capstone and electives (15-month) | `content/15-month/capstone.yaml` |
| 15-month route card and month-by-month timeline | `content/15-month/route.yaml` |
| Concepts page | `content/concepts.yaml` |
| Skills page | `content/skills.yaml` |
| Toolkit page | `content/toolkit.yaml` |
| Library: papers, core shelf, staying current, course catalogs | `content/library.yaml` |
| Milestones on the Home page | `content/milestones.yaml` |

Every resource in a stage also appears in the Library automatically. Each file starts with a comment saying what it holds.

## Common edits

### A step on the 15-month route

The steps are the beginner-friendly spine of a stage, done in order.

```yaml
steps:
  - id: C6                    # stage letter + the next number never used in this stage
    title: Building micrograd
    by: Andrej Karpathy       # optional
    url: https://www.youtube.com/watch?v=VMj-3S1tku0
    type: Video               # Video, Article, Course, Docs, Book, Interactive, ...
    time: 2.5 hrs
    cost: Free                # optional: include it whenever it isn't free
    note: One sentence on how to use it.   # optional
    optional: true            # optional: moves the step to Optional lessons
```

For a resource in several parts, use `links` (a list of `text` and `url`) instead of `url`.

### A stage done alongside others (15-month route)

Some stages are meant to run at the same time as others. For example, Stage E's weekend builds run while you work through Stages B–D on weekdays. Mark this with `alongside`, at the top of the stage file:

```yaml
id: E
when: Weekends, months 1–4
alongside: [B, C, D]          # optional: ids of the stages this one runs next to
```

While a learner is on one of those stages, "Up next" also shows this stage's next step. It's labelled "This weekend" when `when` mentions weekends, and "Alongside it" otherwise. The build checks that each id is another stage on the route.

### A "going further" resource (15-month route)

```yaml
going_further:
  - phase: 1
    more_resources:
      - group: Start here
        resources:
          - name: Google — Machine Learning Crash Course
            url: https://developers.google.com/machine-learning/crash-course
            meta: [Course, Beginner, Free, ~15 hrs]
            why: Modern, interactive, concise, with in-browser exercises.
```

When one entry needs several links, replace `name` and `url` with a markdown `title`, for example `title: "**[Part 1](https://...)** and **[Part 2](https://...)**"`.

### A course on the 16-week route

```yaml
courses:
  - num: "14"                 # a progress id: never reuse or renumber one
    title: Build with Retrieval-Augmented Generation
    provider: OpenAI          # optional
    url: https://academy.openai.com/public/courses/build-with-retrieval-augmented-generation-2v6xg
    topics: Retrieval pipeline construction, document grounding, evidence quality.
    when: Week 4
    practice: Prototype semantic retrieval over a small documentation corpus.
    action: Complete          # use an exact label from 16-week/route.yaml's legend
    optional: false           # true excludes this lesson from Up next and core progress
    cost: Free                # include when access requires payment
```

### Formatting text

These fields accept a little markdown, `**bold**`, `*italic*`, `` `code` `` and `[links](https://...)`: `practice` and `project` description text on the 16-week route; everything inside `going_further`, `big_picture` and `math` on the 15-month route; and the longer text in `route.yaml`, `capstone.yaml`, `library.yaml` and the walkthrough in `concepts.yaml`. Everything else, including `steps`, is plain text shown exactly as written.

YAML tips:

- Put text in double quotes when it starts with `[`, `*`, `"` or `'`, or contains a colon followed by a space.
- Indent with spaces, never tabs.
- If something is wrong, the build names the file and the field.

## Ids: never reuse or renumber

Learners' ticks are saved against ids: step ids such as `C3`, course numbers such as `"14"`, checklist ids such as `f1`, and stage ids. Change one and everyone's tick for it disappears. Reuse one and people see something ticked that they never did.

- A **different** resource gets a **new** id, even when it replaces an old one.
- A fixed typo or a moved link for the **same** resource keeps its id.

## Check the interface

Open both paths at desktop and mobile widths. Check off a core lesson and an optional lesson. Only the core lesson should move the progress bar. Search for an optional lesson and confirm it opens inside its stage. Test the weekend link after Stage A. Use a disposable browser profile for import and reset tests.

## Try your change locally (optional)

Every pull request runs these checks automatically, so you can skip this.

```bash
pip install -r requirements.txt
python3 scripts/build.py                                   # checks every file, then builds site-data.js
python3 scripts/check_links.py content/15-month/c-neural-networks.yaml
```

Then open `index.html` in a browser.

## How changes are merged

1. CI checks the YAML and every link in the files you changed.
2. A maintainer or the stage's owner reviews it against the rules above.
3. One approving review merges it. The site redeploys on its own.

## Keeping it current

- **Every week**, a scheduled job checks every link and opens an issue listing broken ones.
- **Every three months**, each stage owner re-reads their stage: are these still the best resources for a beginner?
- **After reviewing both paths and shared pages**, update `last_reviewed` in `content/16-week/route.yaml`. The footer reads the date from that file.
