const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = path.join(DATA_DIR, 'store.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const PROMO_CODES = {
  CHAI10: { discountRate: 0.10, label: '10% off your order', minSubtotal: 0 },
  WINTER15: { discountRate: 0.15, label: '15% off Winter Collection', minSubtotal: 0 },
  COZY20: { discountRate: 0.20, label: '20% off Cozy Bundles ($30+)', minSubtotal: 30 },
};

const SEASONAL_OFFERS = [
  {
    code: 'WINTER15',
    badge: 'Winter Exclusive',
    title: '15% Off Spiced Chai & Pairings',
    description: 'Warm up the season with 15% off any chai blend or dunking biscuit pairing.',
    minOrder: 'No minimum',
  },
  {
    code: 'COZY20',
    badge: 'Bundle Saver',
    title: '20% Off Fireside Orders $30+',
    description: 'Stock your winter tea shelf or send a gift box and save an extra 20%.',
    minOrder: 'Orders $30+',
  },
  {
    code: 'CHAI10',
    badge: 'Welcome Offer',
    title: '10% Off Your First Brew',
    description: 'New to ChaiBikki? Enjoy 10% off your very first online order anytime.',
    minOrder: 'No minimum',
  },
];

const WINTER_PACKAGES = [
  {
    id: 'fireside-duo',
    badge: 'Most Cozy',
    name: 'Fireside Duo Pack',
    price: 29,
    compareAt: 36,
    savings: 'Save $7',
    image: 'images/fiery-ginger-jaggery.jpg',
    description: 'Built for cold evenings by the window — bold ginger heat meets sweet jaggery crunch.',
    includes: [
      'Malabar Ginger & Pepper Chai (300g)',
      'Royal Cardamom Masala Chai (250g)',
      'Jaggery & Toasted Oat Biscuit Tin',
      'Fireside Brewing Guide Card',
    ],
  },
  {
    id: 'snow-day-comfort',
    badge: 'Winter Bestseller',
    name: 'Snow Day Comfort Bundle',
    price: 42,
    compareAt: 53,
    savings: 'Save $11',
    image: 'images/royal-cardamom-marie.jpg',
    description: 'All three signature ChaiBikki pairings in one warm parcel — made for sharing.',
    includes: [
      'Royal Cardamom & Butter Marie',
      'Fiery Ginger & Jaggery Oat',
      'Original Masala & Classic Marie',
      'Complimentary Insulated Sleeve',
    ],
  },
  {
    id: 'winter-host-trunk',
    badge: 'Limited Edition',
    name: 'Winter Host Gift Trunk',
    price: 58,
    compareAt: 74,
    savings: 'Save $16',
    image: 'images/evening-ritual-gift-box.jpg',
    description: 'Our keepsake forest-green gift box elevated with saffron shortbread and brass scoop.',
    includes: [
      'Evening Ritual Gift Box (2 tins + 3 sleeves)',
      'Pistachio & Saffron Shortbread Tin',
      'Brushed Brass Chai Measuring Spoon',
      'Handwritten Winter Note Card',
    ],
  },
];

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function createInitialDb() {
  const demoUserId = 'usr_demo_chaibikki';
  return {
    users: [
      {
        id: demoUserId,
        name: 'Aarav Mehta',
        email: 'demo@chaibikki.com',
        passwordHash: hashPassword('chai123'),
        createdAt: '2026-11-15T09:30:00.000Z',
      },
    ],
    sessions: {},
    orders: [
      {
        id: 'CB-78412',
        userId: demoUserId,
        email: 'demo@chaibikki.com',
        status: 'Delivered',
        fulfillment: 'delivery',
        destination: '218 Crosby St, New York, 10012',
        promoCode: 'WINTER15',
        items: [
          { name: 'Fireside Duo Pack', price: 29, qty: 1 },
          { name: 'Pistachio & Saffron Shortbread', price: 13.5, qty: 1 },
        ],
        subtotal: 42.5,
        discount: 6.38,
        shipping: 0,
        tax: 2.89,
        total: 39.01,
        createdAt: '2026-12-12T16:40:00.000Z',
      },
      {
        id: 'CB-75109',
        userId: demoUserId,
        email: 'demo@chaibikki.com',
        status: 'Confirmed',
        fulfillment: 'pickup',
        destination: 'SoHo Tasting Bar · 142 Mercer St',
        promoCode: null,
        items: [
          { name: 'Royal Cardamom & Butter Marie', price: 18, qty: 1 },
        ],
        subtotal: 18,
        discount: 0,
        shipping: 0,
        tax: 1.44,
        total: 19.44,
        createdAt: '2026-12-24T11:15:00.000Z',
      },
    ],
    newsletter: [],
  };
}

function readDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDb();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } catch {
    const initial = createInitialDb();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

function writeDb(db) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return null;
}

function getCurrentUser(req, db) {
  const token = getAuthToken(req);
  if (!token) return null;
  const userId = db.sessions[token];
  if (!userId) return null;
  return db.users.find((u) => u.id === userId) || null;
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

async function handleApi(req, res, pathname) {
  const method = req.method || 'GET';

  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, service: 'ChaiBikki API', timestamp: new Date().toISOString() });
  }

  if (method === 'GET' && pathname === '/api/offers') {
    return sendJson(res, 200, { offers: SEASONAL_OFFERS, packages: WINTER_PACKAGES, promos: PROMO_CODES });
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await parseJsonBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!name || name.length < 2) {
      return sendJson(res, 400, { error: 'Please enter your full name.' });
    }
    if (!email || !email.includes('@')) {
      return sendJson(res, 400, { error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
    }

    const db = readDb();
    if (db.users.some((u) => u.email === email)) {
      return sendJson(res, 409, { error: 'An account with this email already exists.' });
    }

    const user = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      name,
      email,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    const token = crypto.randomBytes(24).toString('hex');
    db.users.push(user);
    db.sessions[token] = user.id;
    writeDb(db);

    return sendJson(res, 201, { token, user: sanitizeUser(user) });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await parseJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    const db = readDb();
    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Invalid email or password.' });
    }

    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = user.id;
    writeDb(db);

    return sendJson(res, 200, { token, user: sanitizeUser(user) });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    const token = getAuthToken(req);
    if (token) {
      const db = readDb();
      delete db.sessions[token];
      writeDb(db);
    }
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const db = readDb();
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Not signed in.' });
    return sendJson(res, 200, { user: sanitizeUser(user) });
  }

  if (method === 'GET' && pathname === '/api/orders') {
    const db = readDb();
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Please sign in to view your order history.' });
    const orders = db.orders
      .filter((o) => o.userId === user.id || o.email.toLowerCase() === user.email.toLowerCase())
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return sendJson(res, 200, { orders });
  }

  if (method === 'POST' && pathname === '/api/orders') {
    const body = await parseJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const items = Array.isArray(body.items) ? body.items : [];
    const fulfillment = ['delivery', 'shipping', 'pickup'].includes(body.fulfillment) ? body.fulfillment : 'delivery';
    const promoCodeRaw = body.promoCode ? String(body.promoCode).trim().toUpperCase() : null;

    if (!email || !email.includes('@')) {
      return sendJson(res, 400, { error: 'Please enter a valid email address.' });
    }
    if (items.length === 0) {
      return sendJson(res, 400, { error: 'Your bag is empty.' });
    }

    const sanitizedItems = items.map((item) => ({
      name: String(item.name || 'ChaiBikki Item').slice(0, 120),
      price: Math.max(0, Number(item.price) || 0),
      qty: Math.max(1, Math.min(50, Math.round(Number(item.qty) || 1))),
    }));

    const subtotal = Number(sanitizedItems.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2));
    let promoCode = null;
    let discount = 0;
    if (promoCodeRaw && PROMO_CODES[promoCodeRaw] && subtotal >= PROMO_CODES[promoCodeRaw].minSubtotal) {
      promoCode = promoCodeRaw;
      discount = Number((subtotal * PROMO_CODES[promoCodeRaw].discountRate).toFixed(2));
    }

    const discounted = subtotal - discount;
    let shipping = 0;
    if (fulfillment === 'delivery' && discounted < 35 && discounted > 0) shipping = 4.5;
    if (fulfillment === 'shipping' && discounted < 35 && discounted > 0) shipping = 6.0;
    const tax = Number((discounted * 0.08).toFixed(2));
    const total = Number((discounted + shipping + tax).toFixed(2));

    const db = readDb();
    const user = getCurrentUser(req, db);
    const order = {
      id: `CB-${Math.floor(10000 + Math.random() * 90000)}`,
      userId: user ? user.id : null,
      email,
      status: 'Confirmed',
      fulfillment,
      destination: String(body.destination || (fulfillment === 'pickup' ? 'SoHo Tasting Bar · 142 Mercer St' : 'Local Delivery')).slice(0, 180),
      promoCode,
      items: sanitizedItems,
      subtotal,
      discount,
      shipping,
      tax,
      total,
      createdAt: new Date().toISOString(),
    };

    db.orders.unshift(order);
    writeDb(db);
    return sendJson(res, 201, { order });
  }

  const cancelMatch = pathname.match(/^\/api\/orders\/(CB-\d+)\/cancel$/);
  if (method === 'PATCH' && cancelMatch) {
    const orderId = cancelMatch[1];
    const db = readDb();
    const user = getCurrentUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });
    const order = db.orders.find((o) => o.id === orderId && (o.userId === user.id || o.email.toLowerCase() === user.email.toLowerCase()));
    if (!order) return sendJson(res, 404, { error: 'Order not found.' });
    if (order.status === 'Delivered') {
      return sendJson(res, 400, { error: 'Delivered orders cannot be cancelled.' });
    }
    order.status = 'Cancelled';
    writeDb(db);
    return sendJson(res, 200, { order });
  }

  if (method === 'POST' && pathname === '/api/newsletter') {
    const body = await parseJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return sendJson(res, 400, { error: 'Please enter a valid email address.' });
    }
    const db = readDb();
    if (!db.newsletter.includes(email)) {
      db.newsletter.push(email);
      writeDb(db);
    }
    return sendJson(res, 201, { ok: true, message: 'Welcome to the winter chai list! Use code WINTER15 for 15% off.' });
  }

  return sendJson(res, 404, { error: 'API route not found.' });
}

async function handleRequest(req, res) {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath.startsWith('/api/')) {
    try {
      await handleApi(req, res, urlPath);
    } catch (err) {
      sendJson(res, 400, { error: err.message || 'Bad request' });
    }
    return;
  }

  const safePath = path.normalize(urlPath === '/' ? '/index.html' : urlPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(ROOT, safePath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isImage = ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': isImage ? 'public, max-age=86400' : 'no-cache',
    });

    fs.createReadStream(filePath).pipe(res);
  });
}

if (require.main === module) {
  readDb();
  const server = http.createServer(handleRequest);
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`ChaiBikki full-stack winter edition running at http://localhost:${PORT}`);
  });
}

module.exports = handleRequest;
