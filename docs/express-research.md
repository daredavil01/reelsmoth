# Express lane: research and design

Dec 8, 2026 · research by five parallel agents (AI video skills, token efficiency, short-form formats, template video products, plugin packaging), synthesised here. Numbers marked *(vendor)* come from vendor studies and are unverified.

## The problem

Making videos with an agent burns most of the budget on iteration: writing scene code, rendering, looking at full-size frames, fixing, re-rendering. Public write-ups describe a 39 s video taking 191 feedback rounds, "make it bigger" 23 times ([lavx](https://news.lavx.hu/article/remotion-and-claude-code-how-i-built-a-product-video-programmatically-in-2-hours)), and context drifting by scene 8-9.

## What the fast projects do

| Pattern | Seen in | Reelsmith express lane |
| --- | --- | --- |
| The agent writes props (data), not code | [short-video-maker](https://github.com/gyoridavid/short-video-maker), [template-prompt-to-video](https://github.com/remotion-dev/template-prompt-to-video), Remotion [generate docs](https://www.remotion.dev/docs/ai/generate), [json-render](https://github.com/vercel-labs/json-render) | `videos/<slug>/reel.json`: a format, an aspect and a list of scenes. 21 pre-built blocks; no TSX per video |
| Validate before rendering, fail with a fix | HyperFrames `check --json`; Remotion 4 only *warns* on bad props ([schemas](https://www.remotion.dev/docs/schemas)) | `reel check` + a PostToolUse hook: field, value, limit and how much to cut (`41 chars > 28; cut 13`) |
| Scripts own the numbers | [claude-motion](https://github.com/whaleyxbt/claude-motion), remocn's "natural length in frames" | Durations from word counts (`readingHold`), music drop on the hero, SFX on measured peaks, safe areas: all computed |
| A searchable index instead of docs | remocn `/llms-components.txt`, remotion-bits find/fetch | `reel formats`, `reel blocks`, `reel ideas`: one line per entry |
| One contact sheet at phone width | HyperFrames `snapshot --review`, claude-motion review loop | `reel sheet`: frame 0 + every beat, 360 px tiles, one image (~2.5k tokens vs ~32k for 12 full stills) |
| Machine checks before eyes | HyperFrames named warnings, motionmaxxing gates | `flash-scan`, frame-0 luma, loudness, true peak, preset checks; images only when needed |
| Plan approved in words before any build | [video-use](https://github.com/browser-use/video-use) ("never touch the cut until the plan is approved"), OpenMontage gates | One stop: plan + sheet, then "go" |
| Capped review passes | video-use (max 3), HyperFrames (second pass only for P0) | At most 2 fix rounds, then report |
| Bundle once, render many | Remotion: "calling bundle() for every video is an anti-pattern" ([bundle](https://www.remotion.dev/docs/bundle)) | `reel` caches one bundle, keyed by a hash of `src/`, `library/`, `public/` |
| Blocking commands, one-line results | short-video-maker found agents poll badly | Every `reel` command blocks and prints a few lines; full logs go to `node_modules/.cache/reel/logs/` |

Failure modes designed against: invented copy (both engines added unrequested taglines in [iArt's test](https://www.iart.ai/blog/hyperframes-vs-remotion)), blank frames between beats, text unreadable mid-fade when sampled, skills not loaded (so hard rules also live in CLAUDE.md and the hook), hard-coded colours, guessed coordinates.

## Token budget (estimate, Opus 5.5)

Image cost is ⌈w/28⌉ × ⌈h/28⌉ tokens ([vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)); a 1080×1920 still is ~2.7k, a 360×640 tile ~300.

| Step | Express lane | Code from scratch |
| --- | --- | --- |
| Skill + index | ~3k | 25-40k (rules, docs, project files) |
| Authoring | ~1.5k output (JSON) | 10-20k output (TSX) |
| Validate / fix | <1k | 15-25k (typecheck and render loops) |
| Visual check | 1 sheet, ~2.5k | 50-85k (rounds of full stills) |
| Render + checks | <1k of summaries | 2-10k of logs |
| **New tokens per video** | **~15-20k** | **~150-250k** |

Roughly 8-15x less per video. Other levers: keep CLAUDE.md under 200 lines; no `model:` in skill frontmatter (it breaks the prompt cache); images in the main context invalidate the cache as they are evicted, so batch reviews can go to the `reel-reviewer` subagent ([prompt caching](https://code.claude.com/docs/en/prompt-caching)).

## Formats, hooks, niches

- 37 formats from the short-form research; 33 are express formats (built from blocks), 4 are custom (map story, scale zoom, web hero loop, long explainer) and route to the video-director skill.
- 32 hook patterns. Show-the-result openers led a 34,635-clip TikTok study, about 2x the weakest type *(vendor, [OpusClip](https://www.opus.pro/blog/tiktok-hooks-that-go-viral-2026))*; get the hook done in 2-2.5 s and hold text >= 2 s *(vendor)*.
- 26 niches x 6 angles. Ideas = angle x format x hook whose slots the angle fills: 2,116 today, generated on demand.

**Policy constraint that shapes the library.** YouTube's "inauthentic content" policy (renamed July 2025) names "templated storylines" and "mass-produced" videos as non-monetisable, and a July 2026 clarification made template-based content grounds for removal from monetisation ([policy](https://support.google.com/youtube/answer/1311392), [TechCrunch](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/)); Instagram demotes accounts that mostly repost ([TechCrunch](https://techcrunch.com/2026/04/30/instagram-restricts-reach-of-content-aggregators-in-new-crackdown/)). So ideas are angles, not finished copy: every video needs its own narrative and a real source, the validator warns on unsourced numbers, and examples are never shipped as-is.

## Platform specs used

| | Safe box (1080x1920) | Length |
| --- | --- | --- |
| Shorts | top 288, bottom 672, right 192 ([Google Ads](https://support.google.com/google-ads/answer/13547298)) | <= 3 min; >60 s with any claim is blocked |
| Reels | top 14%, bottom 35%, sides 6% (Meta ads guidance) | 90-179 s best reach in a 2026 sample *(vendor)* |
| TikTok | top 240, bottom 660, sides 120 | >60 s +43% reach *(vendor)* |

The express lane's 9:16 text box is the intersection: x 120-960, y 288-1248.

## Template products: what we borrowed

From Creatomate, Shotstack, Plainly, JSON2Video, Templated, Placid, CapCut and Canva:
- one template, many aspects, one variable set (Plainly "additional templates", Remotion `calculateMetadata`) → every reel renders in any aspect;
- per-field limits and fail-loud text fitting (Creatomate silently overflows at its minimum size; Templated balloons short text) → `max` chars per field plus deterministic font fitting;
- job shelves, nested tags, "Copy agent prompt" on every template (Shotstack) → the gallery's "Copy Claude command";
- two statuses for planner items (human: idea → approved → posted; machine: rendering/failed/outdated) → `planner/queue.json`.

## Packaging (verified against code.claude.com docs)

- Plugin manifest `.claude-plugin/plugin.json` (only `name` required); marketplace `.claude-plugin/marketplace.json` in the same repo with `"source": "./"`.
- Skills are namespaced `/reelsmith:<skill>`; `bin/` is added to the Bash PATH; `${CLAUDE_PLUGIN_ROOT}` is substituted in skill text, not exported to Bash.
- claude.ai skill uploads accept only `name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools` in frontmatter; keep `description` under 1,024 characters. Code execution must be on; network access varies, so the claude.ai skill plans and validates but does not render.
- Cloud sessions: `extraKnownMarketplaces` + `enabledPlugins` in `.claude/settings.json` (unconfirmed that cloud sessions apply them; this repo's own skills load regardless).
