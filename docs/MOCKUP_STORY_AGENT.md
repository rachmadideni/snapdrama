# Story/Planning Agent — Screen Mockups

ASCII wireframes. Show flow: idea input → arc generation → episode planning → handoff to script agent.

---

## Screen 1 — Idea Input (Brief)

```
┌──────────────────────────────────────────────────────────────────────┐
│  SnapDrama  ▸  Studio  ▸  New Project                   [👤 user ▾]  │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│   Story Agent ● ──○ Script ──○ Critic ──○ Media                      │
│                                                                      │
│   ┌────────────────────────────────────────────────────────────┐     │
│   │ Logline                                                    │     │
│   │ ┌──────────────────────────────────────────────────────┐   │     │
│   │ │ Billionaire CEO secretly marries the maid he humil-  │   │     │
│   │ │ iated 5 years ago for revenge.                       │   │     │
│   │ └──────────────────────────────────────────────────────┘   │     │
│   │                                                            │     │
│   │ Genre        [ Romance ▾ ]   Tone       [ Dramatic ▾ ]     │     │
│   │ Audience     [ Female 25-45 ▾ ]   Lang  [ EN / ID ▾ ]      │     │
│   │ Episodes     [ 60 ]   Length  [ 90s ]   Format [ 9:16 ]    │     │
│   │                                                            │     │
│   │ Hooks needed   ☑ Cliffhanger   ☑ Plot twist   ☐ Mystery    │     │
│   │ Reference IP   [ + Add inspiration tags ]                  │     │
│   └────────────────────────────────────────────────────────────┘     │
│                                                                      │
│   [ Cancel ]                              [ Generate Arc → ]         │
└──────────────────────────────────────────────────────────────────────┘
```

---

## Screen 2 — Arc Generation (Streaming)

```
┌──────────────────────────────────────────────────────────────────────┐
│  Story Agent ●═══○ Script ──○ Critic ──○ Media        ⏱ 00:23        │
├──────────────────────────────────────────────────────────────────────┤
│  ◉ Generating narrative arc…                                         │
│                                                                      │
│  ┌─ Agent thoughts ────────────────────────────────────────────┐     │
│  │ ▸ Analyzing logline tropes…                          ✓      │     │
│  │ ▸ Mapping retention curve (60 ep × 90s)…             ✓      │     │
│  │ ▸ Drafting Act I (ep 1-15)…                          ●●●    │     │
│  │ ▸ Drafting Act II (ep 16-45)…                        ○      │     │
│  │ ▸ Drafting Act III (ep 46-60)…                       ○      │     │
│  └─────────────────────────────────────────────────────────────┘     │
│                                                                      │
│  ┌─ Live preview ──────────────────────────────────────────────┐     │
│  │ Title:   "Married to My Tormentor"                          │     │
│  │ Theme:   Revenge → Forgiveness → Redemption                 │     │
│  │ Hook:    Ep1 — She wakes up in his bed, ring on finger.     │     │
│  │ Twist:   Ep12 — Maid was heir all along.                    │     │
│  └─────────────────────────────────────────────────────────────┘     │
│                                                                      │
│  [ ⏸ Pause ]   [ ⟳ Regenerate ]                  Tokens: 4,231       │
└──────────────────────────────────────────────────────────────────────┘
```

---

## Screen 3 — Arc Review / Edit

```
┌──────────────────────────────────────────────────────────────────────┐
│  Arc — "Married to My Tormentor"           [ Save ] [ Approve → ]    │
├──────────────────────────────────────────────────────────────────────┤
│ ┌─ Outline ─────────────────────────┐ ┌─ Scoring (Critic) ────────┐  │
│ │ ▼ Act I — Setup        ep 1-15    │ │ Hook strength    ████░ 82 │  │
│ │   ▸ Ep 1  Wedding shock     [⚙]   │ │ Emotion          ███░░ 71 │  │
│ │   ▸ Ep 2  First humiliation [⚙]   │ │ Retention pred   ████░ 79 │  │
│ │   ▸ Ep 3  Hidden ally       [⚙]   │ │ Trope freshness  ██░░░ 48 │  │
│ │   ▸ … 12 more                     │ │ Overall          ████░ 75 │  │
│ │ ▶ Act II — Conflict    ep 16-45   │ │                           │  │
│ │ ▶ Act III — Resolve    ep 46-60   │ │ ⚠ Trope cliché in Ep 7    │  │
│ ├───────────────────────────────────┤ │ ⚠ Slow midpoint Ep 30-34  │  │
│ │ Characters                        │ │                           │  │
│ │ • Lin (maid, 24, sharp)           │ │ [ Auto-fix flagged ]      │  │
│ │ • Ren (CEO, 32, cold)             │ └───────────────────────────┘  │
│ │ • Mei (rival, 28)                 │                                │
│ ├───────────────────────────────────┤ ┌─ Memory pulls ────────────┐  │
│ │ Locations                         │ │ vector hits:              │  │
│ │ • Penthouse  • Manor  • Office    │ │  • "fake marriage" trope  │  │
│ └───────────────────────────────────┘ │  • prior winning ep cliffs│  │
│                                       └───────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
```

---

## Screen 4 — Episode Beat Sheet (Drill-down)

```
┌──────────────────────────────────────────────────────────────────────┐
│  ◀ Back   Episode 1 — "Wedding Shock"            90s · 9:16 · EN     │
├──────────────────────────────────────────────────────────────────────┤
│ ┌─ Beats (drag to reorder) ───────────────────────────────────┐      │
│ │ 0:00–0:08  HOOK    Lin wakes, sees ring, gasps        🎯 92 │      │
│ │ 0:08–0:25  SETUP   Flashback fragment — humiliation   ❤ 70  │      │
│ │ 0:25–0:50  RISE    Ren enters, smirks, "Good morning  ⚡ 85 │      │
│ │                    wife."                                   │      │
│ │ 0:50–1:15  TURN    Lin discovers contract clause      💥 88 │      │
│ │ 1:15–1:25  PEAK    She slaps him. He smiles.          🔥 95 │      │
│ │ 1:25–1:30  CLIFF   Phone rings: "Madam, your mother…" ⏭ 91 │      │
│ └─────────────────────────────────────────────────────────────┘      │
│                                                                      │
│ ┌─ Continuity check ──────────────────────────────────────────┐      │
│ │ ✓ Char traits consistent w/ bible                           │      │
│ │ ✓ Hook lands < 8s (algo-friendly)                           │      │
│ │ ⚠ No location set — auto-pick "penthouse"? [Yes] [Pick]     │      │
│ └─────────────────────────────────────────────────────────────┘      │
│                                                                      │
│ [ 💬 Chat w/ agent ]   [ ⟳ Regen beat ]   [ Send to Script → ]       │
└──────────────────────────────────────────────────────────────────────┘
```

---

## Screen 5 — Multi-Episode Pipeline View (Dashboard)

```
┌──────────────────────────────────────────────────────────────────────┐
│  Project: Married to My Tormentor                  Status: PLANNING  │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│   Ep │ Title              │ Story │ Script │ Critic │ Media │ Score  │
│  ────┼────────────────────┼───────┼────────┼────────┼───────┼─────── │
│   1  │ Wedding Shock      │  ✅   │   ✅   │   ✅   │  🎬   │  92    │
│   2  │ First Humiliation  │  ✅   │   ✅   │   🔄   │   ─   │  78    │
│   3  │ Hidden Ally        │  ✅   │   🔄   │   ─    │   ─   │  ─     │
│   4  │ Mother's Secret    │  ✅   │   ⏳   │   ─    │   ─   │  ─     │
│   5  │ Boardroom Trap     │  🔄   │   ─    │   ─    │   ─   │  ─     │
│   6  │ —                  │  ⏳   │   ─    │   ─    │   ─   │  ─     │
│   …  │                    │       │        │        │       │        │
│                                                                      │
│   Legend  ✅ done  🔄 running  ⏳ queued  ─ waiting  🎬 rendered      │
│                                                                      │
│   [ ▶ Run all queued ]   [ ⚙ Agent settings ]   [ 📊 Analytics ]     │
└──────────────────────────────────────────────────────────────────────┘
```

---

## Screen 6 — Agent Chat / Manual Steer

```
┌──────────────────────────────────────────────────────────────────────┐
│  💬 Story Agent — Ep 7                                       ☆ ⋯    │
├──────────────────────────────────────────────────────────────────────┤
│  🤖  Ep 7 draft ready. Hook score 64. Want me to push harder        │
│      on betrayal beat? Memory shows similar arc spiked at 0:12.     │
│                                                                      │
│  👤  Yes, move betrayal to 0:08. Add visual sting.                  │
│                                                                      │
│  🤖  Updated. New hook score 81. Diff:                              │
│      - Ep7.beat[0]: "morning routine"                               │
│      + Ep7.beat[0]: "Lin finds Ren's hidden phone — wife's photo"   │
│      [ Accept ] [ Revert ] [ Try alt ]                              │
│                                                                      │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ Type instruction… (slash for cmds: /regen /tone /trope)      │   │
│  └──────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────────┘
```

---

## Component Inventory (for build)

| Block | Reusable component |
|-------|--------------------|
| Stepper (Story/Script/Critic/Media) | `<AgentPipeline />` |
| Streaming agent thoughts | `<AgentTrace />` |
| Score radar/bar | `<CriticScore />` |
| Beat list w/ drag | `<BeatSheet />` |
| Episode grid | `<EpisodeMatrix />` |
| Chat steer panel | `<AgentChat />` |
| Memory pulls | `<MemoryHits />` |

Stack: Next.js 15 + React 19 + Tailwind v4 + shadcn/ui + Radix + dnd-kit (drag) + TanStack Query (poll job state) + SSE/WebSocket (stream agent tokens).
