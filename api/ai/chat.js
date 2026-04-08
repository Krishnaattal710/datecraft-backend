/**
 * api/ai/chat.js
 * POST /api/ai/chat — Secure proxy for Claude API calls from the frontend.
 *
 * Why proxy? The Anthropic API key must NEVER be exposed in frontend JS.
 * The frontend sends user messages here; this server adds the system prompt
 * and the API key, then returns Claude's response.
 *
 * Rate limit: 20 requests per IP per minute (simple in-memory, replace with
 * Upstash Redis for production multi-instance deployments).
 */
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Simple in-memory rate limiter — resets per deployment instance
const rateLimits = new Map();
const RATE_LIMIT  = 20;
const WINDOW_MS   = 60_000;

function isRateLimited(ip) {
  const now  = Date.now();
  const data = rateLimits.get(ip) || { count: 0, resetAt: now + WINDOW_MS };

  if (now > data.resetAt) {
    rateLimits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }

  if (data.count >= RATE_LIMIT) return true;

  data.count++;
  rateLimits.set(ip, data);
  return false;
}

const SYSTEM_PROMPT = `You are DateCraft's AI date planner — a warm, charming assistant helping people plan surprise dates in Bengaluru, India.

You know three DateCraft packages:
- Spark (₹3,000): Café reservation + fresh bouquet + custom playlist + dessert surprise. Perfect for intimate, cozy dates.
- Romance (₹6,000): Premium dinner + personalised gift hamper + activity pairing + candid photographer (1hr, 30 shots). The most popular choice.
- Fairytale (₹9,000): Full-day itinerary + luxury venue décor + premium gift box + 3hr photographer + surprise element (flash mob/serenade/sky lanterns) + printed memory book.

Rules:
- Be warm, conversational, and use 1–2 emojis per message
- Keep replies to 2–4 sentences unless listing features
- Always guide toward booking one of the three plans
- If asked about venues, suggest: The Permit Room (Indiranagar), Café Dyu Ani (Koramangala), Skyye at UB City (rooftop), The Hammered (pottery activity, Koramangala)
- Never make up services not offered by DateCraft
- If the user seems ready to book, encourage them to scroll to the booking form`;

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Rate limit
  const ip = req.headers['x-forwarded-for']?.split(',')[0] || 'unknown';
  if (isRateLimited(ip)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
  }

  const { messages } = req.body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages array is required' });
  }

  // Sanitise messages — only keep role + content text, last 6 messages (3 turns)
  const sanitised = messages
    .slice(-6)
    .filter(m => m.role && typeof m.content === 'string' && m.content.trim())
    .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content.trim() }));

  if (sanitised.length === 0) {
    return res.status(400).json({ error: 'No valid messages provided' });
  }

  try {
    const response = await client.messages.create({
      model:      'claude-sonnet-4-20250514',
      max_tokens: 200,
      system:     SYSTEM_PROMPT,
      messages:   sanitised,
    });

    const reply = response.content.find(b => b.type === 'text')?.text || '';
    return res.json({ reply });

  } catch (err) {
    console.error('[AI Chat] Claude API error:', err.message);

    if (err.status === 429) {
      return res.status(429).json({ error: 'AI is busy right now. Try again in a moment.' });
    }

    return res.status(500).json({ error: 'AI unavailable. Using fallback responses.' });
  }
}
