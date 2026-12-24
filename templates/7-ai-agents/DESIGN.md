---
version: alpha
name: House style
description: A placeholder brand with the full set of tokens. Replace the values, keep the names.
colors:
  light:
    surface: "#f9f8f4"
    surface-raised: "#ffffff"
    surface-sunken: "#efede7"
    text: "#181715"
    text-muted: "#5c5956"
    border: "#d9d7d0"
    border-strong: "#85827c"
    accent: "#6b3f14"
    accent-soft: "#f3e6d8"
    on-accent: "#ffffff"
    chart-1: "#257de0"
    chart-2: "#f47230"
    chart-3: "#00b894"
    chart-4: "#f2a600"
    chart-5: "#ee7fac"
    chart-6: "#008a17"
    success: "#1f6b3a"
    warning: "#8a5200"
    danger: "#b3151d"
    focus: "#0053cb"
    code-key: "#ff7b72"
    code-string: "#79c0ff"
    code-call: "#d2a8ff"
    code-tag: "#7ee787"
    code-value: "#ffa657"
    code-comment: "#9198a1"
  dark:
    surface: "#121110"
    surface-raised: "#1c1b19"
    surface-sunken: "#0a0a09"
    text: "#ecebe6"
    text-muted: "#b0ada7"
    border: "#34322f"
    border-strong: "#85827c"
    accent: "#e2b27c"
    accent-soft: "#3a2814"
    on-accent: "#1d1206"
    chart-1: "#338ced"
    chart-2: "#e76624"
    chart-3: "#00a888"
    chart-4: "#d28e05"
    chart-5: "#e24d8b"
    chart-6: "#0aac23"
    success: "#7bcf98"
    warning: "#f0b45a"
    danger: "#ff9a94"
    focus: "#8ab8ff"
    code-key: "#ca1625"
    code-string: "#0560d6"
    code-call: "#8335e9"
    code-tag: "#03772a"
    code-value: "#ae4304"
    code-comment: "#59636e"
typography:
  text:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif
    fontWeight: 400
    lineHeight: 1.55
  display:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif
    fontWeight: 650
    lineHeight: 1.05
    letterSpacing: -0.03em
  figure:
    fontFamily: ui-serif, "New York", Charter, Cambria, "Times New Roman", serif
    fontWeight: 500
  mono:
    fontFamily: ui-monospace, "SF Mono", Menlo, Consolas, monospace
steps:
  "-1": [0.875rem, 0.875rem]
  "0": [1rem, 1.0625rem]
  "1": [1.1875rem, 1.375rem]
  "2": [1.625rem, 2.25rem]
  "3": [2.5rem, 5rem]
spacing:
  "1": 0.25rem
  "2": 0.5rem
  "3": 0.75rem
  "4": 1rem
  "6": 1.5rem
  "8": 2rem
  "12": 3rem
  section: [3rem, 6rem]
  gutter: [1.125rem, 2.5rem]
rounded:
  sm: 4px
  md: 8px
  lg: 14px
  full: 999px
measure:
  text: 62ch
  page: 76rem
  control: 2.75rem
motion:
  duration:
    sm: 140ms
    md: 240ms
    lg: 600ms
  ease:
    out: cubic-bezier(0.33, 1, 0.68, 1)
    out-expo: cubic-bezier(0.16, 1, 0.3, 1)
---

# House style

This file is the only place a design value is written. `bun run tokens` turns the block above into `tokens.css`. The look is a placeholder: a project replaces the values with its own brand and keeps the names, so code written on one template still works on the next.

## Overview

Calm paper, dark ink, one warm accent. Large tight headings, quiet body text, figures in a serif. Pages are built from type, spacing and thin rules before boxes.

## Colors

Use the roles, never a raw value.

| Role | Use it for |
| --- | --- |
| `surface`, `surface-raised`, `surface-sunken` | The page, things on it, wells inside it |
| `text`, `text-muted` | Reading text; labels and captions |
| `border`, `border-strong` | Separating rules; the edge of a control |
| `accent`, `accent-soft`, `on-accent` | One main action per screen, the selected state, text on accent |
| `success`, `warning`, `danger` | State, always together with a word or an icon |
| `focus` | The focus ring, nothing else |
| `code-*` | Quoted code, after GitHub's syntax theme. A code block has the `text` colour behind it, so it is dark on a light page and the other way round |

`bun run tokens` fails when a text pair falls under 4.5:1 or a control edge under 3:1, in either theme.

## Typography

`text` for reading and interface, `display` for headings, `figure` for large numbers, `mono` for code. Sizes grow with the window between a phone value (360px wide) and a desktop value (1440px). `--step-3` is for the one main heading on a page. Reading text stays under `--measure-text`.

## Spacing

Pick from the scale. More space separates groups, less space holds one together. `section` and `gutter` grow with the window.

## Shape and depth

Controls use `md`, panels `lg`, pills `full`. Depth comes from surface colour and a border. There are no shadows except on dialogs.

## Motion

`sm` for feedback, `md` for things that enter or leave, `lg` for one arrival per page. Motion follows the user's reduced-motion setting everywhere.

What a person waits for shows itself the same way everywhere: `progress`, a line at the top of the window. It waits a moment, so a fast answer never shows it. When a new page is coming, `progress leaving` also lets the old one step back. The button that started it is off until the answer is there. Never say "nothing here yet" before the answer has come.

## Do and don't

| Do | Don't |
| --- | --- |
| One accent-filled button per view | Two competing main actions |
| Sentence case, a verb on every button | "Submit", "OK", title case |
| Say what happened and what to do next in an error | "Something went wrong" |
| Show empty, loading and error states | Design only the full state |
| 44px targets, 16px inputs | Hover-only controls |
