import { claimJob, clip, rateLimited, releaseJob, verifyRecentOrder } from '../_lib/security.js';
import { savedOrderTotal } from '../_lib/pricing.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (rateLimited(req, res, 'flottex', 40, 10 * 60 * 1000)) return;

  const body = req.body || {};
  const customerName = clip(body.customerName, 100);
  const phone = clip(body.phone, 20).replace(/\s+/g, '');
  const address = clip(body.address, 500);
  const governorate = clip(body.governorate, 60);
  const products = clip(body.products, 500);
  const orderId = body.orderId;
  const price = Number(body.price);
  const paymentMethod = body.paymentMethod === 'InstaPay' ? 'InstaPay' : 'COD';

  if (!customerName || !phone || !address || !governorate) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  if (!/^01[0125][0-9]{8}$/.test(phone)) {
    return res.status(400).json({ error: 'Invalid phone number' });
  }
  if (!Number.isFinite(price) || price < 0 || price > 100000) {
    return res.status(400).json({ error: 'Invalid price' });
  }

  // This endpoint creates a real (paid) courier shipment, so only do it
  // for an order that was really just placed on the site.
  const check = await verifyRecentOrder(orderId, phone);
  if (!check.ok) {
    return res.status(check.status).json({ error: check.error });
  }

  // InstaPay is paid by transfer, and the website can't see whether the money
  // arrived. So no shipment is made here: the store creates it in Flottex by hand
  // after checking the transfer (the order email says so).
  if (paymentMethod === 'InstaPay') {
    return res.status(200).json({ success: true, awaitingPayment: true });
  }

  // The amount the courier collects comes from the saved order, never from the
  // browser (otherwise anyone could place an order and have 1 EGP collected).
  let amount = price;
  try {
    const saved = await savedOrderTotal(orderId, body.coupon);
    if (saved !== null) {
      if (Math.abs(saved - price) > 0.5) {
        console.warn(`[security] order ${Number(orderId)}: browser sent ${price}, collecting ${saved}`);
      }
      amount = saved;
    }
  } catch (err) {
    console.error(`Could not price order ${Number(orderId)} - create its shipment manually:`, err);
    return res.status(502).json({ error: 'Could not verify the order total' });
  }

  // One (paid) shipment per order, even if the request is repeated.
  const job = Number(orderId) > 0 ? `flottex:${Number(orderId)}` : null;
  if (job && !claimJob(job)) {
    return res.status(200).json({ success: true, duplicate: true });
  }
  const fail = (status, error) => {
    if (job) releaseJob(job);
    return res.status(status).json({ error });
  };

  try {
    // Check for flottex credentials in env
    if (!process.env.FLOTTEX_USERNAME || !process.env.FLOTTEX_PASSWORD) {
      console.error('Flottex API credentials missing from environment variables');
      return fail(500, 'Shipping is not configured');
    }

    const flottexApiUrl = 'https://flottex.lg.accuratess.com:8443/graphql';
    
    // 1. Authenticate with Flottex
    const loginQuery = `
      mutation Login($input: LoginInput!) {
        login(input: $input) {
          token
        }
      }
    `;

    const loginVariables = {
      input: {
        username: process.env.FLOTTEX_USERNAME,
        password: process.env.FLOTTEX_PASSWORD
      }
    };

    const loginRes = await fetch(flottexApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: loginQuery, variables: loginVariables }),
    });

    const loginData = await loginRes.json();
    if (loginData.errors || !loginData.data?.login?.token) {
      console.error('Flottex authentication failed:', loginData.errors || loginData);
      return fail(502, 'Flottex authentication failed');
    }

    const token = loginData.data.login.token;

    // 2. Create Shipment
    const createShipmentMutation = `
      mutation CreateShipment($input: ShipmentInput!) {
        saveShipment(input: $input) {
          id
          trackingUrl
        }
      }
    `;

    const zoneMap = {
      "Cairo": { zone: 1, subzone: 344 },
      "Giza": { zone: 2, subzone: 330 },
      "Alexandria": { zone: 3, subzone: 308 }, // 308 = "غير محدد" (was 61 = المنشية only)
      "Qalyubia": { zone: 4, subzone: 107 },
      "Dakahlia": { zone: 7, subzone: 136 },
      "Damietta": { zone: 9, subzone: 162 },
      "Port Said": { zone: 10, subzone: 169 },
      "Ismailia": { zone: 11, subzone: 176 },
      "Suez": { zone: 12, subzone: 184 },
      "Sharqia": { zone: 14, subzone: 200 },
      "Kafr El Sheikh": { zone: 8, subzone: 153 },
      "Beheira": { zone: 15, subzone: 214 },
      "Matrouh": { zone: 16, subzone: 229 },
      "South Sinai": { zone: 29, subzone: 297 },
      "North Sinai": { zone: 1, subzone: 307 },
      "Faiyum": { zone: 17, subzone: 238 },
      "Minya": { zone: 19, subzone: 248 },
      "Asyut": { zone: 20, subzone: 255 },
      "Sohag": { zone: 21, subzone: 262 },
      "Qena": { zone: 22, subzone: 269 },
      "Luxor": { zone: 23, subzone: 276 },
      "Aswan": { zone: 24, subzone: 318 }, // 318 = اسوان (was 280 = ادفو)
      "Red Sea": { zone: 26, subzone: 310 }, // 310 = الغردقة (was 288 = سفاجا)
      "New Valley": { zone: 25, subzone: 286 }, // 286 = الخارجة, the capital (was 285 = الداخلة)
      "Beni Suef": { zone: 18, subzone: 243 },
      "Monufia": { zone: 5, subzone: 119 },
      "Gharbia": { zone: 6, subzone: 128 }
    };
    
    const mappedZone = zoneMap[governorate] || { zone: 1, subzone: 344 };

    const variables = {
      input: {
        recipientName: customerName,
        recipientMobile: phone,
        recipientAddress: address,
        recipientZoneId: mappedZone.zone,
        recipientSubzoneId: mappedZone.subzone,
        description: products,
        price: amount, // cash the courier collects
        refNumber: `ORDER-${orderId}`,
        serviceId: 1, // Default service ID (e.g. Next Day Delivery)
        weight: 1.0,
        piecesCount: 1,
        typeCode: "FDP",
        priceTypeCode: "INCLD",
        paymentTypeCode: "COLC",
        openableCode: "N"
      }
    };

    const shipmentRes = await fetch(flottexApiUrl, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}` 
      },
      body: JSON.stringify({ 
        query: createShipmentMutation,
        variables 
      })
    });

    const shipmentData = await shipmentRes.json();

    if (shipmentData.errors) {
      console.error('Flottex create shipment error:', JSON.stringify(shipmentData.errors, null, 2));
      return fail(500, 'Failed to create Flottex shipment');
    }

    return res.status(200).json({ success: true, shipment: shipmentData.data.saveShipment });

  } catch (err) {
    // Outcome unknown (Flottex may have saved it before the connection dropped),
    // so the claim is kept: better one missing shipment than two paid ones.
    console.error(`Flottex API error for order ${Number(orderId) || '?'} - check Flottex manually:`, err);
    return res.status(500).json({ error: 'Internal server error while calling Flottex' });
  }
}
