/**
 * api/webhooks/razorpay.js
 * POST /api/webhooks/razorpay
 *
 * Razorpay calls this URL when a payment succeeds or fails.
 * Verifies the webhook signature, updates the booking status,
 * and fires guest + host notifications.
 *
 * Configure in Razorpay Dashboard → Webhooks → Add New Webhook
 * URL: https://your-vercel-app.vercel.app/api/webhooks/razorpay
 * Events: payment.captured, payment.failed
 */
import { supabase }                  from '../../lib/supabase.js';
import { verifyWebhookSignature }    from '../../lib/razorpay.js';
import {
  notifyGuestPaymentConfirmed,
  emailGuestPaymentReceived,
  emailHostNewBooking,
} from '../../lib/notifications.js';
import { hostPaymentReceivedEmail }  from '../../emails/templates.js';
import { Resend }                    from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export const config = { api: { bodyParser: false } };   // need raw body for sig verification

async function getRawBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => (body += chunk.toString()));
    req.on('end',  ()    => resolve(body));
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // ── 1. Verify signature ───────────────────────────────────────────────────
  const rawBody  = await getRawBody(req);
  const sigHeader = req.headers['x-razorpay-signature'];

  if (!verifyWebhookSignature(rawBody, sigHeader)) {
    console.error('[Webhook] Invalid Razorpay signature');
    return res.status(400).json({ error: 'Invalid signature' });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  console.log(`[Webhook] Event received: ${event.event}`);

  // ── 2. Handle payment.captured ────────────────────────────────────────────
  if (event.event === 'payment.captured') {
    const payment    = event.payload.payment.entity;
    const orderId    = payment.order_id;
    const paymentId  = payment.id;
    const amountInr  = payment.amount / 100;  // paise → INR

    // Find the booking by Razorpay order ID
    const { data: booking, error: fetchErr } = await supabase
      .from('bookings')
      .select('*')
      .eq('razorpay_order_id', orderId)
      .single();

    if (fetchErr || !booking) {
      console.error('[Webhook] Booking not found for order:', orderId);
      return res.status(200).json({ received: true });  // still 200 so Razorpay doesn't retry
    }

    if (booking.status === 'paid') {
      return res.status(200).json({ received: true });  // idempotent — already processed
    }

    // Update booking
    const { data: updated, error: updateErr } = await supabase
      .from('bookings')
      .update({
        status:               'paid',
        razorpay_payment_id:  paymentId,
        amount_paid_inr:      amountInr,
      })
      .eq('id', booking.id)
      .select()
      .single();

    if (updateErr) {
      console.error('[Webhook] Failed to update booking:', updateErr);
      return res.status(500).json({ error: 'DB update failed' });
    }

    // Fire notifications (non-blocking)
    Promise.all([
      notifyGuestPaymentConfirmed(updated),
      emailGuestPaymentReceived(updated),
      resend.emails.send({
        from:    'DateCraft Bookings <bookings@datecraft.in>',
        to:      [process.env.HOST_EMAIL],
        subject: `✅ Payment received — ${updated.your_name} paid ₹${amountInr.toLocaleString('en-IN')}`,
        html:    hostPaymentReceivedEmail(updated),
      }),
    ]).catch(err => console.error('[Webhook] Notification error:', err));

    console.log(`[Webhook] Booking ${booking.id} marked as paid. Amount: ₹${amountInr}`);
  }

  // ── 3. Handle payment.failed ──────────────────────────────────────────────
  if (event.event === 'payment.failed') {
    const payment = event.payload.payment.entity;
    console.log(`[Webhook] Payment failed for order: ${payment.order_id}`);
    // Optionally notify guest to retry
  }

  return res.status(200).json({ received: true });
}
