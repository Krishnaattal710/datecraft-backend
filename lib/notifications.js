/**
 * lib/notifications.js
 * Handles all outbound notifications:
 *  - WhatsApp via Twilio (host alerts + guest confirmations)
 *  - Email via Resend
 */
import twilio from 'twilio';
import { Resend } from 'resend';
import {
  bookingConfirmationEmail,
  paymentReceivedEmail,
  hostNewBookingEmail,
  hostPaymentReceivedEmail,
} from '../emails/templates.js';

const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);
const resend = new Resend(process.env.RESEND_API_KEY);

// ── WHATSAPP ─────────────────────────────────────────────────────────────────

/**
 * Send a WhatsApp message via Twilio.
 * @param {string} to   — e.g. 'whatsapp:+919876543210'
 * @param {string} body — plain text message
 */
async function sendWhatsApp(to, body) {
  try {
    await twilioClient.messages.create({
      from: process.env.TWILIO_WHATSAPP_FROM,
      to,
      body,
    });
  } catch (err) {
    console.error('[WhatsApp] Failed to send:', err.message);
  }
}

/**
 * Notify the host of a new booking.
 */
export async function notifyHostNewBooking(booking) {
  const msg =
    `🌹 *New DateCraft Booking!*\n\n` +
    `👤 ${booking.your_name} (${booking.your_phone})\n` +
    `💑 Partner: ${booking.partner_name}\n` +
    `🎉 Occasion: ${booking.occasion}\n` +
    `📅 Date: ${new Date(booking.date_of_plan).toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long', year:'numeric' })}\n` +
    `💰 Plan: *${booking.plan}* (₹${booking.plan_price_inr.toLocaleString('en-IN')})\n` +
    `📋 Notes: ${booking.special_note || 'None'}\n\n` +
    `Reply CONFIRM or REJECT with booking ID:\n` +
    `*${booking.id.slice(0,8).toUpperCase()}*`;

  await sendWhatsApp(process.env.HOST_PHONE, msg);
}

/**
 * Send guest a booking received confirmation.
 */
export async function notifyGuestBookingReceived(booking) {
  const msg =
    `💌 *Hi ${booking.your_name}!*\n\n` +
    `We've received your DateCraft booking for *${booking.partner_name}*.\n\n` +
    `📦 Plan: ${booking.plan} (₹${booking.plan_price_inr.toLocaleString('en-IN')})\n` +
    `📅 Date: ${new Date(booking.date_of_plan).toLocaleDateString('en-IN', { day:'numeric', month:'long' })}\n\n` +
    `Our team will confirm within *24 hours* and send you a payment link for the 50% advance.\n\n` +
    `Booking ref: *${booking.id.slice(0,8).toUpperCase()}*\n\n` +
    `Questions? Just reply here 🙏`;

  await sendWhatsApp(`whatsapp:${booking.your_phone}`, msg);
}

/**
 * Send guest a payment link after host confirms.
 */
export async function notifyGuestPaymentLink(booking, paymentLink) {
  const msg =
    `🎉 *Your date is confirmed, ${booking.your_name}!*\n\n` +
    `We've locked in everything for *${booking.partner_name}'s ${booking.plan} experience* on ` +
    `${new Date(booking.date_of_plan).toLocaleDateString('en-IN', { day:'numeric', month:'long' })}.\n\n` +
    `To finalise your booking, please pay the *50% advance of ₹${booking.advance_inr.toLocaleString('en-IN')}*:\n\n` +
    `👉 ${paymentLink}\n\n` +
    `The remaining ₹${(booking.plan_price_inr - booking.advance_inr).toLocaleString('en-IN')} is collected on the day.\n\n` +
    `This link expires in 24 hours 🌹`;

  await sendWhatsApp(`whatsapp:${booking.your_phone}`, msg);
}

/**
 * Notify guest that payment was received.
 */
export async function notifyGuestPaymentConfirmed(booking) {
  const msg =
    `✅ *Payment received! You're all set.*\n\n` +
    `*${booking.partner_name}'s ${booking.plan} date* is fully booked for ` +
    `${new Date(booking.date_of_plan).toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long' })}.\n\n` +
    `We'll send you the full venue details and timeline *48 hours before the date*.\n\n` +
    `Can't wait to make this unforgettable 💌`;

  await sendWhatsApp(`whatsapp:${booking.your_phone}`, msg);
}

// ── EMAIL ─────────────────────────────────────────────────────────────────────

/**
 * Send booking confirmation email to guest.
 */
export async function emailGuestBookingReceived(booking) {
  if (!booking.your_email) return;
  await resend.emails.send({
    from:    'DateCraft <hello@datecraft.in>',
    to:      [booking.your_email],
    subject: `💌 We got your booking, ${booking.your_name}!`,
    html:    bookingConfirmationEmail(booking),
  });
}

/**
 * Send payment confirmation email to guest.
 */
export async function emailGuestPaymentReceived(booking) {
  if (!booking.your_email) return;
  await resend.emails.send({
    from:    'DateCraft <hello@datecraft.in>',
    to:      [booking.your_email],
    subject: `✅ Payment confirmed — ${booking.partner_name}'s date is locked in!`,
    html:    paymentReceivedEmail(booking),
  });
}

/**
 * Send new booking alert email to host.
 */
export async function emailHostNewBooking(booking) {
  await resend.emails.send({
    from:    'DateCraft Bookings <bookings@datecraft.in>',
    to:      [process.env.HOST_EMAIL],
    subject: `🌹 New booking — ${booking.your_name} for ${booking.partner_name} (${booking.plan})`,
    html:    hostNewBookingEmail(booking),
  });
}
