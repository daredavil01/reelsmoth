---
name: reelsmith-planner
description: Plan short videos (Reels, Shorts, TikTok, LinkedIn, WhatsApp) with the Reelsmith library of 2,000+ ideas, 34 tested formats and 21 animated blocks. Picks an idea and format, writes a validated reel.json recipe (data, no code) and a posting plan. The recipe renders in a Reelsmith checkout with Claude Code (`reel ship`). Use when someone wants video ideas, a content calendar, a script for a short video in a proven format, or a reel.json to render later.
license: Proprietary. The skill code is part of Reelsmith.
compatibility: Needs code execution (Python 3, standard library only). No network needed. Plans and validates only; rendering needs Claude Code with a Reelsmith checkout.
---

# Reelsmith planner

This skill plans videos; it does not render them. The output is a `reel.json` recipe that validates against the same spec
the renderer uses, plus a short plan. In a Reelsmith checkout, `reel ship <slug>` (or the `/reelsmith:reel`
skill) renders it to every platform.

Run everything with `python3 scripts/reel.py <command>` from this skill's folder. Every command prints a few lines.
Never print or read the data files whole.

## Commands
- `ideas [--niche fin] [--format stat-reveal] [--q "words"] [--platform shorts] [--seed x] [--limit 10]`: one line per idea.
- `idea <id>`: the brief for one idea (format, beats, hook line, blanks to fill).
- `formats` (one line each), `format <id>` (details and an example recipe), `hooks`, and `blocks [type]` (fields and character limits).
- `new <format> [--idea <id>] --out reel.json`: copies the format's example recipe for you to rewrite.
- `check reel.json`: validates the recipe. It prints the beat table and length, then errors with how much to cut.

## Flow (one stop)
1. **Pick.**
   - From a topic, run `ideas` and pick 1-3.
   - From the user's content, read it once and pull out the claim, every number with its source, and 3-6 points. Then pick a format from `formats`.
2. **Write.** Run `new <format> --out reel.json`, then replace every string and number. The rules:
   - Words come from the user or their content. Never invent stats, quotes, names, prices or taglines.
   - Every number needs a source in `sources[]`. Otherwise set `exampleData: true`; the video then says "Example data".
   - The first scene is the hook, readable on its own: frame 0 is the feed thumbnail.
   - `destinations` take ids such as `shorts`, `linkedin`, `whatsapp`, `x`, `youtube` or `web`.
3. **Check.** Run `check reel.json`. Fix every error exactly as printed (`cut 13` means remove 13 characters). Do at most 2 rounds.
4. **Show one plan.** Give 6-10 lines: format, length, each scene's words, the hero, destinations and sources. Attach `reel.json` as a file.
   Tell the user: save it as `videos/<slug>/reel.json` in a Reelsmith checkout and run `reel ship <slug>`, or ask Claude Code to "ship <slug>".
5. **For a calendar,** give one line per video (date, format, hook line, sources still needed) and one reel.json per video.

## Policy
An idea is an angle, not finished copy. Every video needs its own narrative and a real source.
YouTube's inauthentic-content rules and Instagram's reach rules demote templated, mass-produced near-duplicates. Vary formats and hooks across a calendar.
