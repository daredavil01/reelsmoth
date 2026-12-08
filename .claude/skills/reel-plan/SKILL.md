---
name: reel-plan
description: Plan and batch-produce short videos with the Reelsmith idea library (2,000+ ideas across 26 niches) and the content planner (planner/queue.json). Find ideas, schedule them, draft several reel.json files, review all sheets in one pass, and ship everything approved. Use when the user wants a content calendar, a week or month of posts, ideas for a niche, or many videos at once.
---

# Reel plan: library, planner, batches

`reel` means `reel` on PATH (plugin) or `./bin/reel` in a checkout. Statuses run
idea → drafted → approved → shipped → posted, or `dropped`.

## Find ideas (cheap: one line per idea)
- `reel ideas --niche fin --limit 12` lists ideas. You can also filter with `--format <id>`, `--hook <id>`, `--platform shorts` and `--q "words"`.
- `--seed <any>` gives a different, repeatable mix. The default spreads results across angles and formats.
- `reel idea <id>` shows the brief: format, beats, hook line, and the blanks to fill with sourced numbers.
- An idea is an **angle**, not finished copy. Each video needs its own narrative and a real source. YouTube's inauthentic-content policy and Instagram's reach rules demote templated, mass-produced near-duplicates. Vary the formats and hooks across a calendar.

## Schedule
- `reel plan add --idea <id> --date 2026-12-15 [--platform shorts,linkedin]`, or `--title "..." --format <id>`.
- `reel plan list [--status idea]` and `reel plan show <id>`.
- `reel plan set <id> status=approved date=... notes=...`
- The gallery site has a planner board that exports the same JSON. Rebuild it with `npm run site`.

## Batch: one stop for the whole batch
1. For each item, write `videos/<slug>/reel.json` with the rules from the reel skill: the user's words only, every number sourced or `exampleData: true`, and `idea` set for provenance.
2. `reel batch --status idea --sheets` renders every sheet and moves those items to `drafted`.
3. Review the sheets with the **reel-reviewer** agent, one call per slug, run in parallel. Its scorecards come back and the images stay out of this context. Fix anything under 8 in reel.json, at most 2 rounds.
4. Show one table: item, date, format, length, hook line, sources, sheet path, review verdict.
   Ask which to approve. Then run `reel plan set <id> status=approved` for each.
5. `reel batch` ships every approved item and moves it to `shipped`. Report one line per item with its exports.
6. After the user posts, run `reel plan set <id> status=posted`.

## Keep it cheap
- Never `cat` the library files. The `reel` commands print a few lines each.
- Write reel.json files directly. The hook validates on save.
- Shipping is CPU-bound, about 1-2 min per 20 s video per aspect. Use `--fast` for quick looks.
