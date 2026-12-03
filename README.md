# AI Learning Roadmap

A free, guided roadmap for learning AI engineering: from how large language models work to building, evaluating and shipping AI agents. It tells you what to study, in what order, how deep to go, and what to build along the way. Each concept gets one recommended resource, so you don't have to choose from a hundred.

**Open the roadmap: https://ravinayak07.github.io/ai-learning-roadmap/**

There are two routes through the same milestones. Pick the one that fits you:

- **Agent Engineering (16 weeks).** A course-based route through OpenAI Academy, Anthropic Academy, Hugging Face, LangChain Academy, DeepLearning.AI and official docs, with one portfolio project per phase. Best if you can code and want to build LLM apps and agents soon.
- **First Principles (about 15 months).** The most beginner-friendly video, article or course for each concept, from math and ML basics through neural networks and transformers to agent architecture, with a project in every stage and a capstone. Best if you want to understand how AI works under the hood.

## How to use it

1. On the Start page, choose a route.
2. Open the stage you're on. Work through its resources from top to bottom; labels such as *Learn briefly* or *Complete + learn deeply* tell you how deep to go.
3. Build the stage's project, check yourself against its list, then move to the next stage.

Your ticks are saved in your own browser. Use **Export progress** in the footer to back them up or move them to another computer.

## What's in the site

| Page | What it's for |
| --- | --- |
| Start | Choose a route, and see both routes side by side |
| Roadmap | Your route's stages, with what to do next |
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
| `index.html`, `app.js`, `styles.css` | The site |

## A note on links

Course catalogs change. The 16-week route was last reviewed on 18 October 2026, and the 15-month route's links were checked on 22 September 2026. A scheduled job checks every link weekly. If a link has moved, check the provider's course catalog, then [report it](../../issues/new/choose).

## License

The code is under the [MIT License](LICENSE). The roadmap content in `content/` is under [CC BY-SA 4.0](LICENSE-CONTENT). Linked courses, videos, articles and papers belong to their authors.
