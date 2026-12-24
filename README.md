# AI Learning Roadmap

Learn AI engineering through short lessons, hands-on projects and a checklist of skills you can demonstrate.

[Open the published roadmap](https://ravinayak07.github.io/ai-learning-roadmap/)

## Choose a path

| Path | Starting point | What you’ll build |
| --- | --- | --- |
| Agent Engineering, 16 weeks | You can already code and want to build AI applications. | Five projects from invoice extraction to a release dashboard. Fine-tuning is an optional extension. |
| First Principles, about 15 months | You want to understand the math and models. Projects use Python. | Nine practice projects and a capstone. Work on Stage E on weekends while studying B–D. |

The roadmap is free. Some labs, books, model calls and GPU sessions cost money. Check provider pricing before an exercise.

## How to use it

1. Both paths appear on the map. Select either summary to open its syllabus, or use **Compare paths** to see both schedules.
2. Start the selected path or jump to a stage on either trail. Expand a syllabus row to check off lessons and projects. Optional work stays separate from path progress.
3. Use **Resume** to return to your next step. Search with **Ctrl K** or **⌘ K** to jump to a stage, lesson or project.

### Save progress

You can study as a guest. Your checkmarks stay in this browser. Use **Export progress** and **Import progress** in the footer to move a backup.

On sites with syncing enabled, choose **Sign in → Sign in with GitHub**. After signing in, you can copy existing guest checkmarks to your account. The original guest copy stays on the device. Your account saves both paths, projects, optional work and skills. Theme and path preferences stay local.

Open **Account** for sync status, **Sync now** or **Sign out**. After a failed save, keep the browser data intact and retry when online. Importing a backup or resetting progress while signed in replaces account progress across devices.

If the header shows **Progress** instead of **Sign in**, this copy uses local storage only. Site owners can [enable GitHub sign-in](supabase/README.md).

## Curriculum review

The engineering path starts with a small evaluation set in week 1. The same tests grow through retrieval, access checks, handoffs and a rollback rehearsal in week 16. The longer path keeps the math and model-building sequence and now includes a free reranking tutorial, with the paid book as optional reading.

The review checked course availability against [Claude Academy](https://academy.claude.com/courses) and [OpenAI Academy](https://help.openai.com/en/articles/20001270-openai-academy-courses). For version-sensitive exercises, follow the [MCP specification](https://modelcontextprotocol.io/specification/latest), [structured output guide](https://developers.openai.com/api/docs/guides/structured-outputs), [agent evaluation guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) and [OWASP agent risk guidance](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/).

## What's in the site

| Page | What it's for |
| --- | --- |
| Roadmap | Switch paths, compare schedules, open a stage or resume the next lesson |
| Projects | Every project from both routes |
| Concepts | The mental models every stage builds on, including an interactive anatomy of an agent |
| Library | Every resource in one searchable list, plus papers and ways to stay current |
| Skills | A checklist of what you should be able to demonstrate |
| Toolkit | Study habits, prompts for using AI as a tutor, and questions to ask of any agent design |

## Contributing

Found a dead link, an outdated course, or a resource that beats the current pick? See [CONTRIBUTING.md](CONTRIBUTING.md). The short version: every resource you suggest replaces one, so the roadmap stays short.

## Run it on your computer

You need Python 3.9 or newer.

```bash
pip install -r requirements.txt
python3 scripts/build.py
```

Then open `index.html` in any modern browser. Run the build again after you edit anything in `content/`.

| Path | What it is |
| --- | --- |
| `content/` | Every piece of text and every link, as YAML. Edit these |
| `scripts/build.py` | Checks `content/` and builds `site-data.js` |
| `scripts/check_links.py` | Checks the links in `content/` |
| `index.html`, `app.js`, `styles.css`, `tokens.css` | The site |
| `progress.js`, `supabase/` | Browser storage, optional GitHub sign-in and database setup |
| `design.md` | Layout, typography and color conventions |
| `assets/` | Local illustrations, fonts and font licenses |

## A note on links

Course catalogs change. The footer shows the curriculum review date. A weekly job checks whether links respond. It cannot confirm lesson quality or access behind sign-in. If a link has moved, check the provider's course catalog, then [report it](../../issues/new/choose).

## License

The code is under the [MIT License](LICENSE). The roadmap content in `content/` is under [CC BY-SA 4.0](LICENSE-CONTENT). Linked courses, videos, articles and papers belong to their authors. The interface uses Newsreader and IBM Plex Sans. Font licenses are included in `assets/`.
