# DateCraft Backend

> Node.js serverless API — Vercel + Supabase + Razorpay + Resend + Twilio

The backend that powers DateCraft's booking flow, payments, notifications, and host dashboard.

---

## Architecture

```
Guest submits form (datecraft-blr frontend)
          │
          ▼
POST /api/bookings
          │
          ├─► Save to Supabase (status: pending)
          ├─► WhatsApp host (Twilio)
          └─► Email guest + host (Resend)
          │
          ▼
Host logs into /admin dashboard
          │
          ▼
PATCH /api/bookings/:id { action: "confirm" }
          │
          ├─► Create Razorpay order (50% advance)
          └─► Send guest payment link via WhatsApp + email
          │
          ▼
Guest pays via Razorpay checkout
          │
          ▼
POST /api/webhooks/razorpay (payment.captured)
          │
          ├─► Update booking status → paid
          ├─► WhatsApp guest confirmation
          └─► Email guest + host
```

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/bookings` | Public | Submit a new booking |
| `GET`  | `/api/bookings/:id` | Public | Check booking status |
| `PATCH`| `/api/bookings/:id` | Admin | Confirm / reject / complete |
| `GET`  | `/api/admin/bookings` | Admin | List all bookings (dashboard) |
| `POST` | `/api/webhooks/razorpay` | Razorpay signature | Payment events |
| `POST` | `/api/ai/chat` | Public (rate limited) | Claude AI planner proxy |

---

## Setup

### 1. Clone and install

```bash
git clone https://github.com/Krishnaattal710/datecraft-backend.git
cd datecraft-backend
npm install
```

### 2. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com)
2. Open **SQL Editor** and run `supabase/migrations/001_initial_schema.sql`
3. Copy your **Project URL** and **service_role key** from Settings → API

### 3. Set up Razorpay

1. Create account at [dashboard.razorpay.com](https://dashboard.razorpay.com)
2. Get Test API keys from Settings → API Keys
3. Create a webhook pointing to `https://your-app.vercel.app/api/webhooks/razorpay`
4. Enable events: `payment.captured`, `payment.failed`

### 4. Set up Resend

1. Create account at [resend.com](https://resend.com)
2. Add and verify your domain
3. Create an API key

### 5. Set up Twilio (WhatsApp)

1. Create account at [console.twilio.com](https://console.twilio.com)
2. Enable WhatsApp sandbox (for testing)
3. For production: apply for WhatsApp Business API

### 6. Configure environment

```bash
cp .env.example .env
# Fill in all values
```

### 7. Deploy to Vercel

```bash
npm install -g vercel
vercel login
vercel          # preview deploy
vercel --prod   # production deploy
```

Add all env variables in Vercel Dashboard → Project → Settings → Environment Variables.

---

## Host Dashboard

Access at `https://your-app.vercel.app/admin`

Features:
- Live booking stats (total, pending, paid, completed, revenue)
- Filter by status (pending / paid / completed)
- Confirm or reject bookings (triggers payment link to guest)
- View full booking details with edit notes
- Mark dates as completed
- Auto-refreshes every 60 seconds

---

## Frontend Integration

Update `datecraft-blr/index.html` to point to your API:

```javascript
// In the submitPlan() function, replace the WhatsApp-only flow with:
const res = await fetch('https://your-app.vercel.app/api/bookings', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(formData)
});
const { booking_ref } = await res.json();
```

Update the AI planner to use the secure proxy:

```javascript
// In sendAiMsg(), call your proxy instead of Anthropic directly:
const res = await fetch('https://your-app.vercel.app/api/ai/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ messages: chatHistory })
});
```

---

## Tech Stack

| Service | Purpose |
|---------|---------|
| **Vercel** | Serverless API hosting |
| **Supabase** | PostgreSQL database + Row Level Security |
| **Razorpay** | Indian payment gateway (UPI, cards, net banking) |
| **Resend** | Transactional email |
| **Twilio** | WhatsApp notifications |
| **Claude Sonnet** | AI planner (proxied securely) |
| **Zod** | Request validation |

---

## License

MIT © Krishnaattal710
