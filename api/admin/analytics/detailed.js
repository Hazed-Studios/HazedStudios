import { rateLimited } from '../../_lib/security.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (rateLimited(req, res, 'admin-analytics', 60, 10 * 60 * 1000)) return;

  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Verify this is a real, currently-valid Supabase session - not a
  // separately-stored password. Avoids ever needing the admin password
  // to live in the browser beyond the moment it's typed.
  try {
    const verifyRes = await fetch(`${process.env.VITE_SUPABASE_URL}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: process.env.VITE_SUPABASE_ANON_KEY,
      },
    });
    if (!verifyRes.ok) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    // A valid session alone isn't enough (anyone who can sign up to Supabase
    // would have one) - it must be the store admin account.
    const user = await verifyRes.json();
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@hazedstudios.com').toLowerCase();
    if ((user?.email || '').toLowerCase() !== adminEmail) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  } catch {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (!process.env.VERCEL_TOKEN || !process.env.VERCEL_PROJECT_ID) {
    return res.status(400).json({ error: 'Vercel Analytics not configured' });
  }

  try {
    const errors = {};
    const fetchVercel = async (endpoint, query = '', type = 'visits') => {
      // Last 30 days including today. Whole UTC days: Vercel rounds the end of
      // "count" down to midnight, which would leave today out of the totals.
      const day = 24 * 60 * 60 * 1000;
      const tomorrow = (Math.floor(Date.now() / day) + 1) * day;
      const since = new Date(tomorrow - 30 * day).toISOString();
      const until = new Date(tomorrow).toISOString();
      
      let q = `since=${encodeURIComponent(since)}&until=${encodeURIComponent(until)}`;
      if (query) q += `&${query}`;

      const response = await fetch(`https://api.vercel.com/v1/query/web-analytics/${type}/${endpoint}?projectId=${process.env.VERCEL_PROJECT_ID}&${q}`, {
        headers: {
          'Authorization': `Bearer ${process.env.VERCEL_TOKEN}`
        }
      });
      const dataRes = await response.json().catch(() => ({}));
      if (!response.ok || !dataRes.data) {
        const part = /by=(\w+)/.exec(query)?.[1] || endpoint;
        errors[part] = response.status === 402 ? 'Needs the Vercel Pro plan' : `Vercel error ${response.status}`;
        return null;
      }
      return dataRes.data;
    };

    const [
      countData,
      countryData,
      referrerData,
      pageData,
      deviceData,
      browserData,
      osData,
      eventsData
    ] = await Promise.all([
      fetchVercel('count'),
      fetchVercel('aggregate', 'by=country'),
      fetchVercel('aggregate', 'by=referrerHostname'),
      fetchVercel('aggregate', 'by=requestPath'),
      fetchVercel('aggregate', 'by=deviceType'),
      fetchVercel('aggregate', 'by=browserName'),
      fetchVercel('aggregate', 'by=osName'),
      fetchVercel('aggregate', 'by=eventName', 'events')
    ]);

    return res.status(200).json({
      data: {
        count: countData,
        countries: countryData,
        referrers: referrerData,
        pages: pageData,
        devices: deviceData,
        browsers: browserData,
        os: osData,
        events: eventsData,
        errors
      }
    });
  } catch (err) {
    console.error('Vercel API error:', err);
    return res.status(500).json({ error: 'Failed to fetch detailed analytics' });
  }
}
