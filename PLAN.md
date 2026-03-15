# WhatsApp Chatbot — Project Plan

## Overview

A WhatsApp chatbot for customer service that greets users, asks them to choose a language (English or Kinyarwanda), presents a menu of frequently asked questions, and routes complex conversations to a human agent. Built to be fast to ship, low cost to run, and easy to upgrade with AI later.

---

## Phases

### Phase 1 — Core Bot (Now)
**Goal:** Get a working bot live that handles language selection, FAQ menus, and routes to a human agent when needed.

- [x] Project setup (Node.js + TypeScript + Express)
- [ ] Meta Cloud API webhook verification
- [ ] Redis session management (track each user's state)
- [ ] Language selection flow (English / Kinyarwanda)
- [ ] Main FAQ menu (interactive buttons/list)
- [ ] Static FAQ answers
- [ ] Free-text + "Talk to a person" → Chatwoot handoff
- [ ] Deployment to Railway/Render

**Outcome:** Customers can reach the business on WhatsApp, browse FAQs, and be connected to a human agent.

---

### Phase 2 — AI Upgrade (Later)
**Goal:** Replace the human-first approach with AI that handles most questions automatically, only escalating when not confident.

- [ ] Integrate OpenAI or Gemini API
- [ ] Build a system prompt describing the business and FAQs
- [ ] Route free-text messages to AI first
- [ ] Escalate to Chatwoot only when AI confidence is low or customer requests human
- [ ] Conversation memory (last N messages passed as context to AI)

**Outcome:** Most conversations handled fully automatically, 24/7, without a human.

---

### Phase 3 — Improvements (Future)
**Goal:** Productionize and improve over time.

- [ ] Analytics dashboard (conversation volume, FAQ hit rates, escalation rate)
- [ ] Admin panel to update FAQs without code changes
- [ ] PostgreSQL for persistent conversation history
- [ ] Multi-business support (if product expands)
- [ ] Automated testing suite
- [ ] CI/CD pipeline

---

## Repository Structure

```
whats-chatbot/
├── src/
│   ├── index.ts                  # Express server entry point + webhook verification
│   ├── handlers/
│   │   └── messageHandler.ts     # Routes incoming messages based on user state
│   ├── flows/
│   │   ├── languageFlow.ts       # Language selection (English / Kinyarwanda)
│   │   └── menuFlow.ts           # Main FAQ menu + static answers
│   ├── services/
│   │   ├── whatsapp.ts           # Sends messages via Meta Cloud API
│   │   ├── redis.ts              # Get/set user session state
│   │   └── chatwoot.ts           # Creates Chatwoot conversation on escalation
│   └── types/
│       └── index.ts              # TypeScript types for WhatsApp payloads
├── .env.example                  # All required environment variables (no secrets)
├── .env                          # Actual secrets — never commit this
├── .gitignore
├── package.json
├── tsconfig.json
├── railway.toml                  # Deployment config for Railway
└── PLAN.md                       # This file
```

---

## Technology Stack

### Phase 1

| Layer | Technology | Why | Cost |
|---|---|---|---|
| WhatsApp API | Meta Cloud API | Official, free, no BSP markup | Free |
| Backend runtime | Node.js | Native JSON handling, huge ecosystem | Free |
| Language | TypeScript | Type safety, better AI-assisted code, catches bugs early | Free |
| Web framework | Express.js | Simple, fast webhook server | Free |
| Session state | Redis (Upstash free tier) | Tracks where each user is in the flow; survives restarts | Free (10k cmd/day) |
| Agent inbox | Chatwoot Cloud (free tier) | Open-source, WhatsApp-native shared inbox for agents | Free (2 agents) |
| Hosting | Railway (free tier) | One-command deploy, env var management, free to start | Free |
| Local dev tunneling | Ngrok | Exposes localhost to Meta's webhook during development | Free |

### Phase 2 (additions)

| Layer | Technology | Why | Cost |
|---|---|---|---|
| AI model | OpenAI API (GPT-4o-mini) | Best quality/cost ratio for FAQ handling | Pay per use |
| AI framework | LangChain.js | Conversation memory, prompt management | Free |

### Phase 3 (additions)

| Layer | Technology | Why | Cost |
|---|---|---|---|
| Database | PostgreSQL (Railway) | Persistent conversation history, analytics | ~$5/month |
| ORM | Prisma | TypeScript-native, great migrations | Free |

---

## Environment Variables

Create a `.env` file (never commit it). See `.env.example` for the template.

```
# Meta / WhatsApp
WHATSAPP_TOKEN=           # Access token from Meta Developer Dashboard
WHATSAPP_PHONE_NUMBER_ID= # Phone number ID from Meta Dashboard
WEBHOOK_VERIFY_TOKEN=     # Any secret string you choose (e.g. "my-secret-123")

# Redis
REDIS_URL=                # From Upstash dashboard (e.g. rediss://...)

# Chatwoot
CHATWOOT_API_URL=         # e.g. https://app.chatwoot.com
CHATWOOT_API_TOKEN=       # From Chatwoot profile settings
CHATWOOT_INBOX_ID=        # ID of the WhatsApp inbox in Chatwoot

# Server
PORT=3000
```

---

## Accounts to Set Up

| Service | Where | Notes |
|---|---|---|
| Meta Developer Account | developers.facebook.com | Free — needed to get WhatsApp Cloud API access |
| WhatsApp Business Account | Via Meta dashboard | Attach a phone number (can use a test number for dev) |
| Upstash | upstash.com | Free Redis instance |
| Chatwoot Cloud | app.chatwoot.com | Free tier, up to 2 agents |
| Railway | railway.app | Free tier for hosting the backend |
| Ngrok | ngrok.com | Free tier for local webhook testing |

---

## User Conversation Flow

```
Customer sends any message
  │
  ▼
Bot: "Welcome! / Murakaza neza!
     Please choose your language:
     [🇬🇧 English]  [🇷🇼 Kinyarwanda]"
  │
  ▼ (language saved in Redis)
Bot: Main menu
     [❓ FAQ 1]
     [❓ FAQ 2]
     [❓ FAQ 3]
     [💬 Talk to a person]
  │
  ├─ FAQ selected ──► Static answer sent
  │                   (optionally: sub-menu if topic is broad)
  │
  └─ "Talk to a person"
     OR customer types free text
          │
          ▼
     Conversation created in Chatwoot
     Agent notified → replies in Chatwoot inbox
     Customer receives reply on WhatsApp
```

---

## Phase 1 Development Checklist

### Setup
- [ ] `git init` + push to GitHub
- [ ] `npm init` + install dependencies
- [ ] Configure TypeScript (`tsconfig.json`)
- [ ] Create `.env` and `.env.example`

### Meta Setup
- [ ] Create Meta Developer App
- [ ] Enable WhatsApp product
- [ ] Get Phone Number ID + Access Token
- [ ] Configure webhook URL (Ngrok during dev, Railway URL in production)

### Bot Logic
- [ ] Webhook verification endpoint (`GET /webhook`)
- [ ] Incoming message handler (`POST /webhook`)
- [ ] Redis session service
- [ ] WhatsApp outbound message service
- [ ] Language selection flow
- [ ] Main menu flow (list message with FAQ options)
- [ ] FAQ answer handler
- [ ] Chatwoot escalation service

### Deployment
- [ ] Push to GitHub
- [ ] Connect Railway to GitHub repo
- [ ] Set environment variables in Railway
- [ ] Update Meta webhook URL to Railway URL
- [ ] End-to-end test on live URL

---

## Cost Summary

| Stage | Monthly Cost |
|---|---|
| Phase 1 launch | ~$0 (free tiers + tiny Meta conversation fees) |
| Phase 1 at scale (10k conversations) | ~$40–100 (Meta fees + paid tiers) |
| Phase 2 with AI | +$10–30 for OpenAI (GPT-4o-mini is cheap) |
| Phase 3 with DB | +$5 for PostgreSQL on Railway |
