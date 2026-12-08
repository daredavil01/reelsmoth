# Reel blocks

Generated from `src/reel/blocks.json` (v1) by `npx tsx scripts/reel-docs.ts`. Do not edit by hand.

A reel is `videos/<slug>/reel.json`: a format, an aspect and 2-14 scenes. Each scene is one block. Durations, music, SFX and safe areas are computed; `reel check` validates and prints how much to cut. `?` marks an optional field.

## Reel fields

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `format` | string |  | format id from library/formats.json (reel formats) |
| `title`? | string | ≤80 chars | working title, for the README and planner |
| `aspect`? | `9:16` \| `16:9` \| `1:1` \| `4:5` |  | default `"9:16"` |
| `destinations`? | string[] |  | presets/render.json ids; aspects for other destinations are rendered from the same scenes |
| `fps`? | integer |  | default `30` |
| `idea`? | string |  | idea id from `reel ideas`, for provenance |
| `music`? | string |  | auto | none | a track id from public/audio/index.json; default `"auto"` |
| `sfx`? | boolean |  | default `true` |
| `exampleData`? | boolean |  | true when numbers are illustrative: data scenes then say Example data; default `false` |
| `sources`? | string[] |  | URLs or citations for every claim |
| `scenes` | object[] | 2-14 items |  |

## Fields on every scene

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `id`? | string |  | beat id (kebab-case); default: the block type, -2, -3 for repeats |
| `hero`? | boolean |  | the one hero moment: music drop + impact. Default: first stat/poster/race/quiz, else the second scene |
| `seconds`? | number |  | override the computed duration |
| `source`? | string | ≤60 chars | small footnote under the scene, e.g. a source |

## Aspects and destinations

| Destination | Aspects | Length |
| --- | --- | --- |
| `shorts` | 9:16 | ≤ 180 s |
| `youtube` | 16:9 | ≤ - s |
| `whatsapp` | 9:16, 16:9, 1:1, 4:5 | ≤ 180 s |
| `whatsapp-api` | 9:16, 16:9, 1:1, 4:5 | ≤ - s |
| `linkedin` | 16:9, 1:1, 4:5, 9:16 | 3-600 s |
| `x` | 16:9, 1:1, 9:16 | ≤ 1200 s |
| `web` | 16:9, 1:1, 9:16, 4:5 | ≤ - s |
| `web-loop` | 16:9, 1:1, 9:16, 4:5 | ≤ - s |

## `hook`

Scene 1 of every social video. The claim or number, readable on frame 0. No logo.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `text` | string | ≤56 chars | the claim, <= 9 words |
| `accent`? | words | ≤2 chars | word(s) of the text to colour: "word" or ["word", "word"] |
| `kicker`? | string | ≤28 chars | small label above, e.g. the topic |

Used by: stat-reveal, top-n-countdown, tip-list, before-after, myth-vs-fact, x-vs-y, timeline-history, how-it-works, quick-hack, product-launch, data-race, pov-scenario, checklist, tier-list, cost-breakdown, step-tutorial, one-chart, compound-calc, this-or-that, system-diagram, mistake-fix, ai-demo

## `title`

A section header or a calm opener: kicker, title, one sub line.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `text` | string | ≤48 chars |  |
| `kicker`? | string | ≤28 chars |  |
| `sub`? | string | ≤90 chars |  |
| `accent`? | words | ≤2 chars | word(s) of the text to colour: "word" or ["word", "word"] |

Used by: feature-drop, acronym-framework, news-recap, carousel-video, kinetic-statement, definition, teaser-countdown

## `text`

One statement, tip or line of narration, words rising in.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `text` | string | ≤110 chars |  |
| `accent`? | words | ≤2 chars | word(s) of the text to colour: "word" or ["word", "word"] |

Used by: stat-reveal, myth-vs-fact, x-vs-y, how-it-works, quote-card, quick-hack, mini-case-study, product-launch, data-race, quiz-guess, pov-scenario, tier-list, cost-breakdown, news-recap, carousel-video, one-chart, kpi-recap, system-diagram, kinetic-statement, definition

## `stat`

One number the viewer must remember: counts up and lands.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `value` | number |  | >= 0 |
| `from`? | number |  | default `0` |
| `prefix`? | string | ≤3 chars |  |
| `suffix`? | string | ≤4 chars |  |
| `decimals`? | integer |  | default `0` |
| `label` | string | ≤64 chars | what the number means |

Used by: stat-reveal, myth-vs-fact, timeline-history, compound-calc, review-score

## `item`

One entry of a listicle or countdown: big number, title, one line.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `n`? | string | ≤3 chars | number shown; default: position among item scenes (counts down if the format says so) |
| `title` | string | ≤40 chars |  |
| `body`? | string | ≤96 chars |  |

Used by: top-n-countdown, tip-list, quick-hack, feature-drop, acronym-framework, step-tutorial, news-recap

## `list`

Steps, checklists, bullet points: rows arrive one by one.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `title`? | string | ≤40 chars |  |
| `items` | string[] | 2-6 items, ≤44 chars each |  |
| `style`? | `numbered` \| `check` \| `bullet` |  | default `"numbered"` |

Used by: tip-list, before-after, how-it-works, mini-case-study, product-launch, checklist, system-diagram

## `compare`

X vs Y, before/after, myth vs fact, do vs don't: two panels side by side (stacked on portrait).

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `variant`? | `vs` \| `before-after` \| `myth-fact` \| `do-dont` |  | default `"vs"` |
| `left` | object |  |  |
| left.`label` | string | ≤20 chars |  |
| left.`items` | string[] | 1-4 items, ≤40 chars each |  |
| `right` | object |  |  |
| right.`label` | string | ≤20 chars |  |
| right.`items` | string[] | 1-4 items, ≤40 chars each |  |

Used by: stat-reveal, before-after, myth-vs-fact, x-vs-y, this-or-that, mistake-fix

## `quote`

A line worth quoting, with attribution. Exact words only.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `text` | string | ≤140 chars |  |
| `by` | string | ≤48 chars |  |
| `accent`? | words | ≤2 chars | word(s) of the text to colour: "word" or ["word", "word"] |

Used by: quote-card, review-score

## `bars`

A ranking or comparison of 2-6 values at one moment: bars grow, the leader takes the accent.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `title`? | string | ≤44 chars |  |
| `items` | object[] | 2-6 items |  |
| items.`label` | string | ≤18 chars |  |
| items.`value` | number |  |  |
| `unit`? | string | ≤6 chars | suffix after each value, e.g. %, k, h |
| `prefix`? | string | ≤2 chars |  |

Used by: x-vs-y, this-or-that

## `race`

A ranking that changes over time (years, rounds): a bar chart race.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `title`? | string | ≤44 chars |  |
| `steps` | string[] | 2-12 items, ≤8 chars each | labels per snapshot, e.g. years |
| `series` | object[] | 2-6 items |  |
| series.`label` | string | ≤14 chars |  |
| series.`values` | number[] |  | one value per step |
| `stepSec`? | number |  | default `1` |

Used by: data-race

## `timeline`

History, roadmaps, how something evolved: dated events along a line.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `title`? | string | ≤40 chars |  |
| `events` | object[] | 2-5 items |  |
| events.`when` | string | ≤10 chars |  |
| events.`what` | string | ≤44 chars |  |

Used by: timeline-history

## `prompt`

AI and product demos: a prompt is typed, sent, and the answer appears.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `prompt` | string | ≤90 chars |  |
| `result` | string | ≤120 chars |  |

Used by: product-launch, pov-scenario, ai-demo

## `screen`

A real screenshot (product, site, app) rising out of a perspective tilt.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `src` | string |  | image path under public/, e.g. shots/home.png, or an https URL |
| `caption`? | string | ≤60 chars |  |
| `ratio`? | number |  | screen width / height: 1.6 desktop, 0.46 phone; default `1.6` |

Used by: -

## `quiz`

Guess / quiz: a question, options, a 3-2-1 countdown, the answer lights up.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `question` | string | ≤70 chars |  |
| `options` | string[] | 2-4 items, ≤28 chars each |  |
| `answer` | integer |  | index of the right option, from 0 |
| `countdown`? | integer |  | default `3` |

Used by: quiz-guess

## `poster`

Editorial opener for data stories and essays: one huge figure, a short headline.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `figure` | string | ≤6 chars | e.g. 73%, 4x, $9 |
| `lines` | string[] | 1-3 items, ≤28 chars each |  |
| `kicker`? | string | ≤28 chars |  |

Used by: mini-case-study, kpi-recap, teaser-countdown

## `kpis`

2-4 numbers at a glance: a results dashboard, a spec sheet, a recap.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `title`? | string | ≤40 chars |  |
| `items` | object[] | 2-4 items |  |
| items.`value` | string | ≤7 chars | already formatted, e.g. 3.2x, $40k |
| items.`label` | string | ≤24 chars |  |

Used by: mini-case-study, product-launch, compound-calc, kpi-recap

## `breakdown`

Where a total goes: a stacked bar fills part by part (cost, paycheck, price, time).

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `title`? | string | ≤44 chars |  |
| `parts` | object[] | 2-6 items |  |
| parts.`label` | string | ≤26 chars |  |
| parts.`value` | number |  |  |
| `prefix`? | string | ≤2 chars |  |
| `unit`? | string | ≤6 chars |  |

Used by: cost-breakdown

## `chart`

One line over time that draws itself, ending on an annotated value (one-chart, growth, prices).

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `title`? | string | ≤44 chars |  |
| `points` | object[] | 3-40 items |  |
| points.`x` | string | ≤8 chars |  |
| points.`y` | number |  |  |
| `prefix`? | string | ≤2 chars |  |
| `unit`? | string | ≤6 chars |  |
| `note`? | string | ≤70 chars | the takeaway under the chart |

Used by: one-chart, compound-calc

## `tiers`

Tier list: S/A/B/C rows, items drop into place, top tier in the accent.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `title`? | string | ≤40 chars |  |
| `rows` | object[] | 2-5 items |  |
| rows.`tier` | string | ≤2 chars |  |
| rows.`items` | string[] | 1-4 items, ≤14 chars each |  |

Used by: tier-list

## `flow`

How something works as 2-5 steps joined by arrows (system diagrams, pipelines, processes).

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `title`? | string | ≤40 chars |  |
| `nodes` | string[] | 2-5 items, ≤30 chars each |  |
| `focus`? | integer |  | index of the node to highlight (the bottleneck, the key step) |

Used by: how-it-works, system-diagram

## `cta`

Last scene: one line and the URL or handle, held >= 2.5 s.

| Field | Type | Limit | Notes |
| --- | --- | --- | --- |
| `line` | string | ≤40 chars |  |
| `url` | string | ≤32 chars |  |

Used by: stat-reveal, top-n-countdown, tip-list, before-after, myth-vs-fact, x-vs-y, timeline-history, how-it-works, quote-card, quick-hack, mini-case-study, product-launch, feature-drop, data-race, quiz-guess, pov-scenario, checklist, acronym-framework, tier-list, cost-breakdown, step-tutorial, news-recap, carousel-video, one-chart, compound-calc, this-or-that, kpi-recap, system-diagram, mistake-fix, kinetic-statement, definition, teaser-countdown, review-score, ai-demo
