/**
 * api/admin/bookings.js
 * GET /api/admin/bookings — List all bookings for the host dashboard.
 * Requires Authorization: Bearer <ADMIN_PASSWORD>
 *
 * Query params:
 *  ?status=pending|confirmed|paid|completed|cancelled|all (default: all)
 *  ?limit=20 (default: 50)
 *  ?page=1
 */
import { supabase } from '../../lib/supabase.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Auth check
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (token !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { status = 'all', limit = '50', page = '1' } = req.query;
  const pageSize = Math.min(parseInt(limit) || 50, 100);
  const offset   = (Math.max(parseInt(page) || 1, 1) - 1) * pageSize;

  let query = supabase
    .from('bookings')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (status !== 'all') {
    query = query.eq('status', status);
  }

  const { data: bookings, error, count } = await query;

  if (error) {
    console.error('[Admin] Fetch bookings failed:', error);
    return res.status(500).json({ error: 'Failed to fetch bookings' });
  }

  // Calculate summary stats
  const allBookings = bookings || [];
  const stats = {
    total:     count,
    pending:   allBookings.filter(b => b.status === 'pending').length,
    confirmed: allBookings.filter(b => b.status === 'confirmed' || b.status === 'payment_pending').length,
    paid:      allBookings.filter(b => b.status === 'paid').length,
    completed: allBookings.filter(b => b.status === 'completed').length,
    revenue:   allBookings.filter(b => b.status === 'paid' || b.status === 'completed')
                          .reduce((s, b) => s + (b.amount_paid_inr || 0), 0),
  };

  return res.json({ bookings: allBookings, stats, total: count, page: parseInt(page), limit: pageSize });
}
