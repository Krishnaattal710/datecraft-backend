/**
 * api/bookings/index.js
 * POST /api/bookings — Guest submits a date booking.
 *
 * Flow:
 *  1. Validate input with Zod
 *  2. Save booking to Supabase (status: 'pending')
 *  3. Notify host via WhatsApp + email
 *  4. Send guest a confirmation WhatsApp + email
 *  5. Return booking ID to frontend
 */
import { z } from 'zod';
import { supabase } from '../../lib/supabase.js';
import { PLAN_PRICES } from '../../lib/razorpay.js';
import {
  notifyHostNewBooking,
  notifyGuestBookingReceived,
  emailGuestBookingReceived,
  emailHostNewBooking,
} from '../../lib/notifications.js';

// ── Validation schema ─────────────────────────────────────────────────────────
const BookingSchema = z.object({
  your_name:     z.string().min(2).max(100),
  your_phone:    z.string().min(10).max(20),
  your_email:    z.string().email().optional().or(z.literal('')),
  partner_name:  z.string().min(2).max(100),
  occasion:      z.string().min(2).max(100),
  date_of_plan:  z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  plan:          z.enum(['Spark', 'Romance', 'Fairytale']),
  food_pref:     z.string().optional(),
  vibes:         z.array(z.string()).optional(),
  special_note:  z.string().max(1000).optional(),
});

export default async function handler(req, res) {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // ── 1. Validate ──────────────────────────────────────────────────────────────
  const parsed = BookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid booking data',
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const data = parsed.data;

  // Ensure date is in the future
  if (new Date(data.date_of_plan) < new Date()) {
    return res.status(400).json({ error: 'Date of plan must be in the future' });
  }

  const planPrice = PLAN_PRICES[data.plan];
  const advance   = Math.round(planPrice / 2);

  // ── 2. Save to Supabase ───────────────────────────────────────────────────────
  const { data: booking, error: dbError } = await supabase
    .from('bookings')
    .insert({
      your_name:       data.your_name.trim(),
      your_phone:      data.your_phone.trim(),
      your_email:      data.your_email?.trim() || null,
      partner_name:    data.partner_name.trim(),
      occasion:        data.occasion,
      date_of_plan:    data.date_of_plan,
      plan:            data.plan,
      food_pref:       data.food_pref || null,
      vibes:           data.vibes || [],
      special_note:    data.special_note?.trim() || null,
      status:          'pending',
      plan_price_inr:  planPrice,
      advance_inr:     advance,
    })
    .select()
    .single();

  if (dbError) {
    console.error('[Booking] DB insert failed:', dbError);
    return res.status(500).json({ error: 'Failed to save booking. Please try again.' });
  }

  // ── 3 & 4. Notifications (fire and forget — don't block response) ────────────
  Promise.all([
    notifyHostNewBooking(booking),
    notifyGuestBookingReceived(booking),
    emailGuestBookingReceived(booking),
    emailHostNewBooking(booking),
  ]).catch(err => console.error('[Booking] Notification error:', err));

  // ── 5. Respond ───────────────────────────────────────────────────────────────
  return res.status(201).json({
    success: true,
    booking_id:   booking.id,
    booking_ref:  booking.id.slice(0, 8).toUpperCase(),
    plan:         booking.plan,
    plan_price:   planPrice,
    advance:      advance,
    message:      'Booking received! We\'ll confirm within 24 hours.',
  });
}
