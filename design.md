# AI Roadmap design

Developers return here to find a lesson, try an exercise and record what they learned. Show the actual syllabus on the first visit. On later visits, open the earliest unfinished stage of the selected path. Show both path names, durations and summaries above the syllabus. Selecting a path changes the syllabus and its primary action.

## Layout

Use Hallmark’s Studio editorial theme with an Index-First layout for the syllabus, projects, skills and library. The contour map shows both paths at once. Use numbers for Agent Engineering and letters for First Principles. Each stop is a link to the same destination as the corresponding syllabus entry. Keep optional work separate from the core count.

Use the Long Document layout for lessons, concepts and toolkit. Keep the reading column around 65 characters. Give long documents a contents rail on desktop and inline navigation on narrow screens. The masthead carries search and its keyboard shortcut (N13). A rule separates the progress tools and source links from the page (Ft2).

## Type and color

Set titles in upright Newsreader, reading text and controls in IBM Plex Sans, code in the system monospace face. The main heading scales with the viewport. Use sentence case for labels. Reserve deep green for links, progress and the next action. Use green for the numbered trail and rust for the lettered trail. A filled marker indicates the next stage on each path. Keep the paper and ink contrast in both themes. Use a four-pixel spacing unit, 16–24 px outer gutters on phones and 32–64 px between major sections.

## Behavior

Name the action and its object, such as “Start Agent Engineering” or “Compare paths”. Use a single primary action. Put practice instructions next to the resource. Keep search, folds and paths usable by keyboard. Provide a visible focus outline and a text alternative to each map stop. Respect reduced motion. Use brief color changes for hover and focus. Allow tables and code to scroll within the reading column at narrow widths.

## Exports

The site loads [tokens.css](tokens.css) in both themes. Keep the source values there. These examples map the same roles for other tools.

### CSS

```css
@import "./tokens.css";
:root {
  --background: var(--paper);
  --foreground: var(--text);
  --accent: var(--ink);
}
```

### Tailwind v4

```css
@theme inline {
  --color-paper: var(--paper);
  --color-body: var(--text);
  --color-link: var(--ink);
  --font-display: var(--heading);
  --font-body: var(--sans);
}
```

### DTCG light palette

```json
{
  "paper": { "$type": "color", "$value": { "colorSpace": "oklch", "components": [0.9835, 0.009, 95] } },
  "text": { "$type": "color", "$value": { "colorSpace": "oklch", "components": [0.24, 0.025, 163] } },
  "ink": { "$type": "color", "$value": { "colorSpace": "oklch", "components": [0.39, 0.076, 166] } },
  "trail": { "$type": "color", "$value": { "colorSpace": "oklch", "components": [0.55, 0.156, 42] } }
}
```

### shadcn/ui

```css
:root {
  --background: var(--paper);
  --foreground: var(--text);
  --primary: var(--ink);
  --primary-foreground: var(--on-fill);
  --border: var(--rule);
  --ring: var(--ink);
  --radius: var(--radius-s);
}
```
