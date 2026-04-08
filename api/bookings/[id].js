/**
 * api/bookings/[id].js
 * GET   /api/bookings/:id  — Get booking status (for frontend status page)
 * PATCH /api/bookings/:id  — Update booking status (host confirms/rejects/completes)
 *
 * PATCH requires Authorization: Bearer <ADMIN_PASSWORD>
 */
import { supabase } from '../../lib/supabase.js';
import { createAdvanceOrder } from '../../lib/razorpay.js';
import {
  notifyGuestPaymentLink,
  notifyGuestPaymentConfirmed,
  emailGuestPaymentReceived,
} from '../../lib/notifications.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Missing booking ID' });

  // ── GET — public status check ─────────────────────────────────────────────
  if (req.method === 'GET') {
    const { data: booking, error } = await supabase
      .from('bookings')
      .select('id, status, plan, partner_name, date_of_plan, plan_price_inr, advance_inr, amount_paid_inr, assigned_venue')
      .eq('id', id)
      .single();

    if (error || !booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    return res.json({
      id:             booking.id,
      ref:            booking.id.slice(0, 8).toUpperCase(),
      status:         booking.status,
      plan:           booking.plan,
      partner_name:   booking.partner_name,
      date_of_plan:   booking.date_of_plan,
      plan_price_inr: booking.plan_price_inr,
      advance_inr:    booking.advance_inr,
      amount_paid_inr: booking.amount_paid_inr,
      assigned_venue:  booking.assigned_venue,
    });
  }

  // ── PATCH — host confirms, rejects, or marks complete (admin only) ─────────
  if (req.method === 'PATCH') {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace('Bearer ', '');
    if (token !== process.env.ADMIN_PASSWORD) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { action, assigned_venue, planner_note } = req.body;
    const validActions = ['confirm', 'reject', 'complete', 'update_venue'];

    if (!validActions.includes(action)) {
      return res.status(400).json({ error: `Invalid action. Must be one of: ${validActions.join(', ')}` });
    }

    // Fetch existing booking
    const { data: booking, error: fetchErr } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    let updateData = {};
    let razorpayOrder = null;

    if (action === 'confirm') {
      if (booking.status !== 'pending') {
        return res.status(409).json({ error: `Cannot confirm a booking with status: ${booking.status}` });
      }

      // Create Razorpay order for 50% advance
      try {
        razorpayOrder = await createAdvanceOrder(booking.id, booking.plan);
      } catch (e) {
        console.error('[Confirm] Razorpay order creation failed:', e);
        return res.status(500).json({ error: 'Failed to create payment order' });
      }

      updateData = {
        status:             'payment_pending',
        razorpay_order_id:  razorpayOrder.id,
        host_confirmed_at:  new Date().toISOString(),
        assigned_venue:     assigned_venue || null,
        planner_note:       planner_note || null,
      };

      // Notify guest with payment link
      const paymentLink = `${process.env.VERCEL_URL}/pay/${booking.id}`;
      notifyGuestPaymentLink({ ...booking, ...updateData }, paymentLink)
        .catch(err => console.error('[Confirm] Payment link notification failed:', err));

    } else if (action === 'reject') {
      updateData = { status: 'cancelled' };

    } else if (action === 'complete') {
      updateData = { status: 'completed', completed_at: new Date().toISOString() };

    } else if (action === 'update_venue') {
      updateData = {
        assigned_venue: assigned_venue || booking.assigned_venue,
        planner_note:   planner_note || booking.planner_note,
      };
    }

    const { data: updated, error: updateErr } = await supabase
      .from('bookings')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      console.error('[PATCH] Update failed:', updateErr);
      return res.status(500).json({ error: 'Failed to update booking' });
    }

    return res.json({
      success: true,
      booking: updated,
      ...(razorpayOrder && {
        razorpay_order_id:  razorpayOrder.id,
        razorpay_key_id:    process.env.RAZORPAY_KEY_ID,
      }),
    });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
