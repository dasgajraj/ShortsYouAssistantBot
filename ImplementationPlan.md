# ShortsYou — Platform Workflow & Telegram Bot Roadmap

---

## What is ShortsYou?

**ShortsYou** is an AI/ML platform that automatically generates viral **YouTube Shorts** from long-form video content.

You either connect your own YouTube channel or give any YouTube video link — the platform handles the rest: scene detection, hook writing, captions, editing, and delivery as a ready-to-publish Short.

The **Telegram bot** is the notification and approval layer — it tells you when a Short is ready, lets you review it, and approve or reject it before it goes live.

---

## Two Core Generation Workflows

---

### Workflow 1 — Connected Channel (Your Own Videos)

> You connect your YouTube channel once. ShortsYou monitors your long videos and automatically generates Shorts from them.

```
┌─────────────────────────────────────────────────────────┐
│                   ShortsYou Platform                    │
│                                                         │
│  1. User connects YouTube channel on the website        │
│         │                                               │
│         ▼                                               │
│  2. Platform fetches your long-form video library       │
│         │                                               │
│         ▼                                               │
│  3. AI/ML analyzes videos:                              │
│     • Detects viral-worthy moments & hooks              │
│     • Extracts key clips, highlights, punchlines        │
│     • Generates captions, titles, hashtags              │
│     • Edits into 30–60s YouTube Shorts format           │
│         │                                               │
│         ▼                                               │
│  4. Short is ready → Notify user                        │
└──────────────────────────┬──────────────────────────────┘
                           │
                           ▼
              ┌────────────────────────┐
              │   Telegram Bot         │
              │                        │
              │  🎬 Short Ready!       │
              │  Title: "..."          │
              │  [✅ Approve] [❌ Reject] │
              └────────────────────────┘
                           │
              ┌────────────┴────────────┐
              ▼                         ▼
      ✅ Approve                  ❌ Reject
   Queued for YouTube           Discarded / Re-generate
   publishing pipeline
```

---

### Workflow 2 — YouTube Link (Any Video, Same Style Shorts)

> You drop any YouTube video link. ShortsYou generates a Short in the same topic, style, or format — great for trend-riding or niche content creation.

```
┌─────────────────────────────────────────────────────────┐
│                   ShortsYou Platform                    │
│                                                         │
│  1. User pastes YouTube link                            │
│     e.g. https://youtube.com/watch?v=abc123             │
│         │                                               │
│         ▼                                               │
│  2. Platform fetches & analyzes the source video:       │
│     • Topic extraction, tone, pacing, style             │
│     • Key moments, viral patterns from that video       │
│         │                                               │
│         ▼                                               │
│  3. AI/ML generates a new Short inspired by it:         │
│     • Same niche/topic, remixed format                  │
│     • Captions, hook, B-roll / visuals                  │
│     • Optimized for YouTube Shorts algorithm            │
│         │                                               │
│         ▼                                               │
│  4. Short is ready → Notify user                        │
└──────────────────────────┬──────────────────────────────┘
                           │
                           ▼
              ┌────────────────────────┐
              │   Telegram Bot         │
              │                        │
              │  🚀 Short Ready!       │
              │  Source: youtube.com/… │
              │  [✅ Approve] [❌ Reject] │
              └────────────────────────┘
```

---

## Telegram Bot's Role in Both Workflows

The bot is **not** the AI engine. It is purely the **user-facing delivery & approval interface**:

| Responsibility | Bot does this? |
|---|---|
| AI video generation | ❌ No — Go backend + ML pipeline |
| Sending "Short is ready" notification | ✅ Yes |
| Delivering video preview | ✅ Yes |
| Approve / Reject inline buttons | ✅ Yes |
| Updating status in DB | ✅ Yes |
| Triggering YouTube publish | ❌ No — Go backend does |
| Account / channel linking | ✅ Yes (via deep link) |

---

## Current MVP State (Standalone, No Go Backend)

The MVP simulates both workflows with **dummy processing** — the AI generation is replaced by a 20-second timer that delivers a local `demo.mp4`. Everything else (commands, DB, approve/reject, inline buttons) is real and functional.

### MVP Stack
```
Telegram User
      │
      ▼
Telegraf Bot (Node.js + Express)
      │
      ├── MongoDB (Users + Shorts records)
      │
      └── dummyProcessor.js (setTimeout 20s → sends demo.mp4)
```

### What Works Right Now

| Feature | Status |
|---|---|
| `/start` welcome | ✅ Working |
| `/start <token>` account linking | ✅ Working (no backend verification yet) |
| `/generate` — dummy short generation | ✅ Working |
| 20s simulated processing | ✅ Working |
| Auto video delivery with Approve/Reject | ✅ Working |
| Inline button Approve → DB update | ✅ Working |
| Inline button Reject → DB update | ✅ Working |
| `/latest` — fetch most recent short | ✅ Working |
| `/status` — account stats | ✅ Working |
| YouTube link detection (Workflow 2) | ✅ Working (dummy only) |
| `POST /simulate/video-ready` API | ✅ Working |

---

## Deep Link Account Linking — How It Works

When a user wants to receive bot notifications, they must connect their ShortsYou account to Telegram. This uses Telegram's built-in deep link mechanism.

### Flow

```
1. User logs into ShortsYou website
         │
         ▼
2. User goes to "Settings → Connect Telegram"
         │
         ▼
3. Website generates a one-time token for this user
   e.g. token = "a3f9c2b1-xyz" (short-lived, expires in 10 min)
   Website stores: { webUserId: "...", token: "a3f9c2b1-xyz", expiresAt: ... }
         │
         ▼
4. Website shows a button:
   "Open in Telegram →"
   URL: t.me/ShortsYouAssistantBot?start=a3f9c2b1-xyz
         │
         ▼
5. User taps → Telegram opens → bot receives:
   /start a3f9c2b1-xyz
         │
         ▼
6. [FUTURE] Bot calls Go backend to verify:
   POST /api/v1/telegram/verify
   { "token": "a3f9c2b1-xyz", "telegramId": 1376743035, "username": "dasgajraj" }
         │
         ▼
7. [FUTURE] Go backend:
   • Checks token exists and is not expired
   • Finds the associated web user
   • Links: webUserId ↔ telegramId in the database
   • Invalidates the token (one-time use)
         │
         ▼
8. Bot replies:
   "🎉 ShortsYou connected! You'll receive Short approvals here."
```

### In the MVP (Right Now)

Step 6–7 is skipped. Any string after `/start` is saved as the `authCode` and the user is marked as linked. No backend call, no expiry — purely for testing the UX flow.

```
/start anything123
  → user.authCode = "anything123"
  → user.linked = true
  → "🎉 Connected!"   ← this already works
```

---

## Future Plan — Real Go Backend Integration

> Nothing fundamental changes. Only the dummy parts get replaced with real API calls.

### Phase 9 Swap-Out Table

| Current (MVP) | Future (Real Backend) |
|---|---|
| `setTimeout(20s)` in `dummyProcessor.js` | Go backend ML pipeline triggers on `/generate` API call |
| `demo.mp4` local file | Supabase/CDN video URL returned by Go backend |
| Deep link saves any token blindly | Bot calls `POST /api/v1/telegram/verify` to validate token |
| Approve/Reject only updates MongoDB | Also calls `POST /api/v1/shorts/:id/approve` or `/reject` |
| `/simulate/video-ready` (manual test) | Go backend automatically POSTs here when ML job finishes |

### Integration Architecture (Future)

```
ShortsYou Website
      │ (user connects channel or submits YouTube link)
      ▼
Go Backend (main platform API)
      │
      ├── ML Pipeline (video analysis, Short generation)
      │         │
      │         ▼ (when Short is ready)
      │   POST /webhooks/video-ready → Telegram Bot (Node.js)
      │                                      │
      │                                      ▼
      │                              Telegram notification
      │                              Video preview + Buttons
      │
      └── Auth API: POST /api/v1/telegram/verify
                    (validates deep link token, links accounts)
```

### Files That Change in Phase 9

```
src/
├── bot/commands.js           ← /start: add Go backend token verification call
├── jobs/dummyProcessor.js    ← replace setTimeout with real job receipt
├── services/
│   ├── generation.service.js ← approveShort/rejectShort: notify Go backend
│   └── telegram.service.js   ← replace local video path with remote URL
└── routes/simulate.routes.js ← rename to webhooks.routes.js, add auth header
```

**Every other file stays exactly as-is.**
