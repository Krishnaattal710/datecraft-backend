/**
 * emails/templates.js
 * HTML email templates for all guest and host notifications.
 * Inline styles used for maximum email client compatibility.
 */

const base = (content) => `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5ede0;font-family:'Georgia',serif">
  <div style="max-width:580px;margin:32px auto;background:#080610;border-radius:20px;overflow:hidden">
    <!-- Header -->
    <div style="background:linear-gradient(135deg,#1a0a18,#2d0f28);padding:36px 40px;text-align:center;border-bottom:1px solid rgba(232,71,106,0.2)">
      <div style="font-size:32px;margin-bottom:8px">💌</div>
      <h1 style="font-family:'Georgia',serif;font-size:28px;color:#f2f0ff;margin:0;font-weight:400;font-style:italic">DateCraft</h1>
      <p style="font-size:13px;color:rgba(242,240,255,0.5);margin:6px 0 0;letter-spacing:2px;text-transform:uppercase">We plan. You love.</p>
    </div>
    <!-- Content -->
    <div style="padding:36px 40px">${content}</div>
    <!-- Footer -->
    <div style="padding:20px 40px 28px;border-top:1px solid rgba(255,255,255,0.06);text-align:center">
      <p style="font-size:12px;color:rgba(242,240,255,0.3);margin:0">DateCraft · Bengaluru · hello@datecraft.in</p>
      <p style="font-size:11px;color:rgba(242,240,255,0.2);margin:6px 0 0">You received this because you booked a date experience.</p>
    </div>
  </div>
</body>
</html>`;

const h2 = (text) =>
  `<h2 style="font-family:'Georgia',serif;font-size:24px;font-weight:400;color:#f2f0ff;margin:0 0 16px;font-style:italic">${text}</h2>`;

const p = (text) =>
  `<p style="font-size:15px;color:rgba(242,240,255,0.65);line-height:1.7;margin:0 0 16px">${text}</p>`;

const badge = (label, value) => `
  <div style="display:flex;justify-content:space-between;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,0.06)">
    <span style="font-size:12px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:rgba(242,240,255,0.4)">${label}</span>
    <span style="font-size:14px;font-weight:600;color:#f2f0ff">${value}</span>
  </div>`;

const infoBox = (rows) => `
  <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:14px;overflow:hidden;margin:20px 0">
    ${rows.map(([l, v]) => badge(l, v)).join('')}
  </div>`;

const cta = (text, url) => `
  <div style="text-align:center;margin:28px 0">
    <a href="${url}" style="display:inline-block;padding:14px 40px;background:#e8476a;color:#fff;text-decoration:none;border-radius:50px;font-size:15px;font-weight:600;letter-spacing:0.5px">${text}</a>
  </div>`;

// ── GUEST: Booking Received ───────────────────────────────────────────────────
export function bookingConfirmationEmail(b) {
  const fmtDate = new Date(b.date_of_plan).toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  return base(`
    ${h2(`We've got your booking, ${b.your_name}! 🌹`)}
    ${p(`You're planning something special for <strong style="color:#f2f0ff">${b.partner_name}</strong> and we're here to make it unforgettable. Our team will review your booking and confirm within <strong style="color:#f2f0ff">24 hours</strong>.`)}
    ${infoBox([
      ['Plan',      b.plan],
      ['Date',      fmtDate],
      ['For',       b.partner_name],
      ['Occasion',  b.occasion],
      ['Total',     `₹${b.plan_price_inr.toLocaleString('en-IN')}`],
      ['Advance',   `₹${b.advance_inr.toLocaleString('en-IN')} (50% on confirmation)`],
      ['Booking Ref', b.id.slice(0,8).toUpperCase()],
    ])}
    ${p(`Once confirmed, you'll receive a secure payment link for the 50% advance. The remaining balance is collected on the day of the date.`)}
    ${p(`Questions? Just reply to this email or WhatsApp us — we're here.`)}
  `);
}

// ── GUEST: Payment Confirmed ──────────────────────────────────────────────────
export function paymentReceivedEmail(b) {
  const fmtDate = new Date(b.date_of_plan).toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  return base(`
    ${h2(`Payment confirmed. You're all set! ✅`)}
    ${p(`<strong style="color:#f2f0ff">${b.partner_name}'s ${b.plan} experience</strong> is officially locked in for ${fmtDate}.`)}
    ${infoBox([
      ['Plan',      b.plan],
      ['Date',      fmtDate],
      ['Paid',      `₹${b.amount_paid_inr.toLocaleString('en-IN')}`],
      ['Remaining', `₹${(b.plan_price_inr - b.amount_paid_inr).toLocaleString('en-IN')} (on the day)`],
      ['Booking Ref', b.id.slice(0,8).toUpperCase()],
    ])}
    ${p(`We'll send you the full venue details, timeline, and any instructions <strong style="color:#f2f0ff">48 hours before the date</strong>.`)}
    ${p(`Get ready to make them feel like the most important person in the world. 💌`)}
  `);
}

// ── HOST: New Booking Alert ───────────────────────────────────────────────────
export function hostNewBookingEmail(b) {
  const fmtDate = new Date(b.date_of_plan).toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  return base(`
    ${h2(`New booking — action required 🌹`)}
    ${infoBox([
      ['Booking ID',    b.id.slice(0,8).toUpperCase()],
      ['Customer',      `${b.your_name} · ${b.your_phone}`],
      ['For',           b.partner_name],
      ['Occasion',      b.occasion],
      ['Plan',          b.plan],
      ['Date',          fmtDate],
      ['Food',          b.food_pref || '—'],
      ['Vibes',         (b.vibes || []).join(', ') || '—'],
      ['Special Note',  b.special_note || '—'],
      ['Revenue',       `₹${b.plan_price_inr.toLocaleString('en-IN')}`],
    ])}
    ${cta('Open Admin Dashboard →', `${process.env.VERCEL_URL}/admin`)}
    ${p(`Log into the dashboard to confirm or reject this booking. Once confirmed, the guest will automatically receive a payment link.`)}
  `);
}

// ── HOST: Payment Received ────────────────────────────────────────────────────
export function hostPaymentReceivedEmail(b) {
  return base(`
    ${h2(`Payment received! ✅`)}
    ${p(`<strong style="color:#f2f0ff">${b.your_name}</strong> just paid the ₹${b.advance_inr.toLocaleString('en-IN')} advance for the <strong style="color:#f2f0ff">${b.plan}</strong> booking.`)}
    ${infoBox([
      ['Booking ID',  b.id.slice(0,8).toUpperCase()],
      ['Customer',    b.your_name],
      ['Partner',     b.partner_name],
      ['Date',        new Date(b.date_of_plan).toLocaleDateString('en-IN', { day:'numeric', month:'long' })],
      ['Paid',        `₹${b.advance_inr.toLocaleString('en-IN')}`],
      ['Balance',     `₹${(b.plan_price_inr - b.advance_inr).toLocaleString('en-IN')} on the day`],
    ])}
    ${cta('View in Dashboard →', `${process.env.VERCEL_URL}/admin`)}
  `);
}
