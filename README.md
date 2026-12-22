# WhatsApp AI Support Bot

A customer support bot for WhatsApp that answers in **English and Kinyarwanda** from a company's own documents, and hands the conversation to a person when it doesn't know.

![The web demo: a chat in English and Kinyarwanda beside the alert a human agent receives](docs/demo.png)

The demo business, *Kivu Ridge Advisory*, is a fictional mining consultancy in Kigali.

## What it does

- **Answers from real documents.** Put PDF, Word, Excel, Google Docs, Google Sheets, text or CSV files in a Drive folder and the bot picks up changes within about 30 minutes, with no redeploy.
- **Follows the conversation.** "And how long does that take?" works, because recent messages are remembered.
- **Knows when to stop.** If the documents don't cover a question, a human agent is alerted on WhatsApp with a link to the customer.
- **Tells the truth about handoffs.** If the alert can't be sent, or WhatsApp later reports it undelivered, the customer is told and given another way to get in touch.
- **Keeps working when AI doesn't.** Menu topics have fixed answers that don't depend on the model.

## Try it in two minutes

You need Node 22.12+ and a free [Gemini API key](https://aistudio.google.com). No WhatsApp account, Redis or Drive.

```bash
npm install
echo "GEMINI_API_KEY=your-key" > .env
npm run demo   # web page at http://localhost:3000
npm run chat   # or in the terminal
```

## How it works

```mermaid
flowchart LR
  C[Customer] <-->|WhatsApp| M[Meta Cloud API]
  M -->|signed webhook| W[Verify and parse]
  W --> Q[Per-customer queue]
  Q --> B[Bot]
  B <--> R[(Redis)]
  B <--> G[Gemini]
  D[Google Drive] --> K[Knowledge cache] --> G
  B -->|handoff| A[Human agent]
```

`src/bot.ts` holds the whole conversation and depends only on small interfaces, so the same code runs behind WhatsApp, in the terminal demo and in tests.

| Path | Responsibility |
|---|---|
| `src/bot.ts` | Conversation flow |
| `src/business.ts`, `src/copy.ts` | Company details, menu and wording |
| `src/app.ts`, `src/webhook.ts` | HTTP routes, signature check, payload parsing |
| `src/services/` | WhatsApp, Gemini and Redis |
| `src/demo/`, `public/` | Public web demo |
| `src/knowledge/` | Reading, parsing and caching documents |

## Design decisions

- **Schema-enforced model output.** Gemini returns `{ action, language, text }` as JSON that is validated before use, so choosing a handoff never depends on matching words in a reply.
- **Whole documents instead of vector search.** A small business's documents fit in the model's context, which avoids retrieval misses and another service to run. The limit is about 400,000 characters; past that, retrieval would be the next step.
- **Acknowledge first, work second.** Meta retries slow webhooks, so the server replies at once and processes afterwards. Message ids are claimed in Redis so a redelivery is never answered twice.
- **One message at a time per customer.** Two quick messages can't overwrite each other's history.
- **A backup model, asked early.** If the main model is overloaded, or silent for 3 seconds, a second one is asked too and the first answer wins. Slow replies cost customers more than an occasional extra request.
- **Privacy.** Logs contain no message text and only the last four digits of phone numbers. Conversations expire after four hours.

### Known limits

- The queue is in memory. If the process crashes, messages being handled at that moment are lost, and running several instances would need a shared queue such as BullMQ.
- Voice notes and images get a polite "text only" reply.

## Security

- **Webhooks** must carry a valid Meta signature. The server refuses to start without the app secret unless `NODE_ENV=development`.
- **The model has no tools.** It can only return a reply or ask for a handoff, so a manipulated prompt cannot reach files, other customers or any system.
- **Google Drive** is read with a read-only service account that sees only the folder shared with it. The web demo never connects to Drive or WhatsApp.
- **Logs** leave out message text, full phone numbers, and the request details that HTTP errors carry.
- **Secrets** are read only from the environment. `.env` is ignored by Git and by Docker.
- `npm run eval` includes attempts to change the bot's rules and extract its instructions.

**Treat everything in the knowledge folder as public.** The bot exists to repeat it to anyone who asks, so never put customer data, contracts, passwords or internal prices there.

## Deploying

1. Create a Meta app with the WhatsApp product, and a Redis database.
2. Fill in the variables from [.env.example](.env.example) on your host. Any platform that runs a Dockerfile works; `railway.toml` is included.
3. In Meta's webhook settings, use `https://your-domain/webhook` with your verify token, and subscribe to `messages`.
4. For Drive, share the folder with your service account's email as Viewer.
5. Create the agent alert template below and set `AGENT_TEMPLATE_NAME`.

WhatsApp only delivers free-form messages to people who wrote to the business in the last 24 hours. The agent usually hasn't, so alerts need an approved **utility** template with two body variables:

```
New customer request. Contact them at {{1}} about: {{2}}. Please reply soon.
```

### Web demo

The demo is a separate entry point in the same Docker image. It needs only `GEMINI_API_KEY`, and runs with:

```bash
node dist/demo.js
```

To protect the Gemini quota, it allows 20 AI questions per visitor and 300 in total per day; both can be changed in the environment. Visitors are told apart by IP address, so set `DEMO_PROXIES` to the number of proxies in front of the server. Counts are kept in memory and reset on restart.

## Development

```bash
npm run dev         # WhatsApp server with reload
npm test            # set REDIS_TEST_URL to include real Redis
npm run eval        # asks the live model real questions and checks the answers
npm run typecheck
npm run build
```

To adapt the bot to another business, edit `src/business.ts` and replace the files in `knowledge/`.
