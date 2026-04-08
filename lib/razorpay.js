/**
 * lib/razorpay.js
 * Razorpay client + helpers for creating orders and verifying payments.
 */
import Razorpay from 'razorpay';
import crypto   from 'crypto';

export const razorpay = new Razorpay({
  key_id:     process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

/** Plan prices in INR */
export const PLAN_PRICES = {
  Spark:     3000,
  Romance:   6000,
  Fairytale: 9000,
};

/**
 * Create a Razorpay order for 50% advance.
 * @param {string} bookingId
 * @param {string} plan
 * @returns {Promise<Object>} Razorpay order object
 */
export async function createAdvanceOrder(bookingId, plan) {
  const totalInr   = PLAN_PRICES[plan];
  const advanceInr = Math.round(totalInr / 2);

  return razorpay.orders.create({
    amount:   advanceInr * 100,   // Razorpay uses paise
    currency: 'INR',
    receipt:  bookingId,
    notes:    { booking_id: bookingId, plan, type: 'advance_50pct' },
  });
}

/**
 * Verify a Razorpay payment signature.
 * @param {string} orderId
 * @param {string} paymentId
 * @param {string} signature — from Razorpay checkout callback
 * @returns {boolean}
 */
export function verifyPaymentSignature(orderId, paymentId, signature) {
  const body      = `${orderId}|${paymentId}`;
  const expected  = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(body)
    .digest('hex');
  return expected === signature;
}

/**
 * Verify an incoming Razorpay webhook signature.
 * @param {string} rawBody  — raw request body string
 * @param {string} receivedSig — X-Razorpay-Signature header
 * @returns {boolean}
 */
export function verifyWebhookSignature(rawBody, receivedSig) {
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
  return expected === receivedSig;
}
