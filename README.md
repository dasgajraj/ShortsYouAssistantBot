# ShortsYou Telegram Assistant Bot MVP 🎬

A standalone MERN-style companion service for **ShortsYou** that powers the Telegram Bot workflow (video review, approvals/rejections, simulated generation jobs, and website event hooks) with zero dependencies or modifications to your existing Go backend during the MVP stage.

---

## 🏗️ Architecture

```
Telegram User ──> Telegraf Bot (src/bot/)
                         │
        ┌────────────────┼────────────────┐
        ▼                ▼                ▼
 MongoDB Models    Dummy Processor    Express API (src/routes/)
 (User, Short)     (20s timer)        (POST /simulate/video-ready)
                         │
                         ▼
                 Local Video Delivery (videos/demo.mp4)
                         │
                         ▼
             [ ✅ Approve ]  [ ❌ Reject ] Inline Buttons
```

---

## 🚀 Quick Start

### 1. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your Telegram Bot Token:
```bash
cp .env.example .env
```

Edit `.env`:
```env
BOT_TOKEN=your_bot_token_from_botfather
PORT=3001
MONGO_URI=mongodb://localhost:27017/shortsyou_bot
DEMO_VIDEO_PATH=videos/demo.mp4
PROCESSING_DELAY_MS=20000
SHORTSYOU_API_URL=http://localhost:5050
INTERNAL_API_KEY=replace_with_the_same_INTERNAL_API_KEY_as_the_Go_server
TELEGRAM_SERVICE_KEY=replace_with_the_same_TELEGRAM_SERVICE_KEY_as_the_Go_server
```

### 2. Configure Telegram Bot Commands
Open `@BotFather` on Telegram, run `/setcommands`, select your bot, and paste:
```
start - Start bot & link account
help - Help menu & commands
generate - Generate dummy short
latest - View latest generated short
status - Check account connection status
```

### 3. Add Sample Video (Optional)
Place any MP4 video inside `videos/demo.mp4`.
*(If no video is present, the bot will fall back gracefully to text previews with inline buttons).*

### 4. Run with Docker Compose
```bash
docker compose up --build
```

Or run locally (requires local MongoDB):
```bash
# Development mode with nodemon
npm run dev

# Production mode
npm start
```

---

## 🤖 Available Bot Commands & Flows

| Command / Trigger | Action |
|---|---|
| `/start` | Welcome guide and quick commands. |
| `/start <authCode>` | Deep-link account connection (e.g. `t.me/ShortsYouAssistantBot?start=demo123`). Links Telegram ID with user in MongoDB. |
| `/generate` | Initiates dummy short generation ("How To Grow On YouTube"). Simulates 20s background AI processing before delivering video review. |
| `/latest` | Fetches your most recently generated Short and its status. |
| `/status` | Displays linked status, total generated shorts, in-progress shorts, and approval counts. |
| `https://youtube.com/...` | Automatic URL listener! Detects YouTube links, initiates processing, and delivers preview video. |
| Inline Buttons | Click **`✅ Approve`** or **`❌ Reject`** under any delivered video to update database state. |

---

## 🌐 Simulation REST API

You can test external website webhook triggers without touching the Go backend:

### Simulate Video Ready Event
```bash
curl -X POST http://localhost:3000/simulate/video-ready \
  -H "Content-Type: application/json" \
  -d '{
    "telegramId": 123456789,
    "title": "React 19 Complete Crash Course",
    "sourceUrl": "https://youtube.com/watch?v=demo"
  }'
```

---

## 🔄 Future Migration to Go Backend (Phase 9)

When ready to connect to your real ShortsYou Go backend:
1. **Trigger Real Generation**: In `src/services/generation.service.js`, replace `dummyProcessor` with `axios.post('http://go-backend:8080/api/v1/generate', ...)`.
2. **Real Video Assets**: Replace `videos/demo.mp4` path with Supabase signed video URLs returned by the Go backend.
3. **Approve/Reject Hook**: In `src/services/generation.service.js`, update `approveShort` and `rejectShort` to notify Go backend API (`POST /shorts/:id/approve` and `POST /shorts/:id/reject`).
4. **Go Backend Webhook**: Have your Go backend call `POST /simulate/video-ready` on this service whenever a worker finishes rendering a short.
