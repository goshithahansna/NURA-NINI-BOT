import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import QRCode from 'qrcode';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const PREFIX = process.env.BOT_PREFIX || '.';
let botMode = process.env.BOT_MODE || 'private';
let sock;
let qrData = '';
let pairingCode = '';
let connected = false;
let connectionStatus = 'Not connected';
let startedAt = Date.now();
let lastMessageAt = null;

if (!ADMIN_PASSWORD) {
  console.error('Set ADMIN_PASSWORD in your .env file before starting.');
  process.exit(1);
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'replace-this-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));
app.use((req, res, next) => {
  if (req.path === '/login' || req.path === '/api/login' || req.path === '/health') return next();
  if (!req.session.authenticated) return req.path.startsWith('/api/') ? res.status(401).json({ error: 'Login required' }) : res.redirect('/login');
  next();
});
app.use(express.static('public'));

app.get('/health', (_req, res) => res.json({ ok: true }));
app.get('/login', (_req, res) => res.sendFile(new URL('./public/login.html', import.meta.url).pathname));
app.post('/api/login', (req, res) => {
  if (req.body.password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Incorrect password' });
  req.session.authenticated = true;
  res.json({ ok: true });
});
app.post('/api/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.get('/api/status', (_req, res) => res.json({
  connected, connectionStatus, botMode, prefix: PREFIX,
  uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
  lastMessageAt
}));
app.get('/api/qr', (_req, res) => res.json({ qr: qrData, pairingCode }));
app.post('/api/connect', async (req, res) => {
  try {
    const phone = String(req.body.phone || '').replace(/\D/g, '');
    await startBot(phone || undefined);
    res.json({ ok: true, message: phone ? 'Pairing request started' : 'QR connection started' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not start WhatsApp connection' });
  }
});
app.post('/api/mode', (req, res) => {
  botMode = req.body.mode === 'public' ? 'public' : 'private';
  res.json({ botMode });
});

async function startBot(phoneNumber) {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
  const { version } = await fetchLatestBaileysVersion();
  sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    logger: pino({ level: 'silent' }),
    browser: ['NURA NINI BOT', 'Chrome', '1.0.0']
  });

  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      qrData = await QRCode.toDataURL(qr);
      pairingCode = '';
      connectionStatus = 'Scan QR code with WhatsApp';
    }
    if (connection === 'open') {
      connected = true;
      connectionStatus = 'Connected';
      qrData = '';
      pairingCode = '';
    }
    if (connection === 'close') {
      connected = false;
      const code = new Boom(lastDisconnect?.error)?.output?.statusCode;
      connectionStatus = 'Disconnected';
      if (code !== DisconnectReason.loggedOut) {
        setTimeout(() => startBot().catch(console.error), 5000);
      }
    }
  });

  if (phoneNumber && !state.creds.registered) {
    setTimeout(async () => {
      try {
        pairingCode = await sock.requestPairingCode(phoneNumber);
        connectionStatus = 'Enter pairing code in WhatsApp';
      } catch (err) {
        console.error('Pairing code request failed:', err);
      }
    }, 2500);
  }

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe || !msg.key.remoteJid) continue;
      lastMessageAt = new Date().toISOString();
      const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
      if (!text.startsWith(PREFIX)) continue;
      if (botMode === 'private') {
        const sender = (msg.key.participant || msg.key.remoteJid).split('@')[0];
        const owner = (process.env.OWNER_NUMBER || '').replace(/\D/g, '');
        if (!owner || sender !== owner) continue;
      }
      const command = text.slice(PREFIX.length).trim().toLowerCase();
      let reply = '';
      if (command === 'menu') reply = '🌸 NURA NINI BOT\\n.menu - Show menu\\n.ping - Check response\\n.owner - Owner information';
      else if (command === 'ping') reply = 'Pong! 🌸';
      else if (command === 'owner') reply = process.env.OWNER_NUMBER ? `Owner: ${process.env.OWNER_NUMBER}` : 'Owner number is not configured.';
      if (reply) await sock.sendMessage(msg.key.remoteJid, { text: reply }, { quoted: msg });
    }
  });
}

app.listen(PORT, '0.0.0.0', () => console.log(`NURA NINI BOT dashboard running on port ${PORT}`));
