// server.js  (Node 18+)
// rulează: node server.js  -> deschide: http://localhost:8080
const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const REDIRECT_URI  = 'my_redirect_url';
const CLIENT_ID     = 'my_CLIENT_ID';
const CLIENT_SECRET = 'my_CLIENT_SECRET';
const REFRESH_TOKEN = 'my_REFRESH_TOKEN';

// Simbolurile dorite (Last price)
const SYMS = ['NVDA','MSFT','AAPL','GOOG','AMZN','META','AVGO','TSM','JPM','TSLA'];

// === HTTP server: servește index.html + WS pe același port ===
const PORT = 8080;
const server = http.createServer((req, res) => {
  const file = req.url === '/' ? 'index.html' : req.url.slice(1);
  const fp = path.join(__dirname, file);
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200);
    res.end(data);
  });
});
const wss = new WebSocket.Server({ server });
const clients = new Set();
wss.on('connection', (ws) => { clients.add(ws); ws.on('close', () => clients.delete(ws)); });
server.listen(PORT, () => console.log(`HTTP+WS on http://localhost:${PORT}`));

// === Helpers OAuth + Quote token ===
async function getAccessToken() {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: REFRESH_TOKEN,
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    redirect_uri: REDIRECT_URI
  });
  const r = await fetch('https://api.tastytrade.com/oauth/token', {
    method: 'POST',
    headers: {'User-Agent':'alex-liveboard/1.0','Content-Type':'application/x-www-form-urlencoded','Accept':'application/json'},
    body
  });
  if (!r.ok) throw new Error('oauth/token ' + (await r.text()));
  const j = await r.json();
  return j.access_token;
}
async function getDxlinkCreds(accessToken) {
  const r = await fetch('https://api.tastytrade.com/api-quote-tokens', {
    headers: {'Authorization':`Bearer ${accessToken}`,'User-Agent':'alex-liveboard/1.0','Accept':'application/json'}
  });
  if (!r.ok) throw new Error('api-quote-tokens ' + (await r.text()));
  const j = await r.json();
  return { url: j.data['dxlink-url'], token: j.data.token };
}

// === DXLink connect (doar Last: Trade/TradeETH) & broadcast către clienți ===
function broadcast(obj) {
  const msg = JSON.stringify(obj);
  for (const c of clients) if (c.readyState === 1) c.send(msg);
}
async function startDxlink() {
  try {
    const access = await getAccessToken();
    const { url, token } = await getDxlinkCreds(access);
    if ((token.match(/\./g) || []).length !== 1) throw new Error('DXLINK token invalid');

    const dx = new WebSocket(url);
    let keepaliveTimer;

    dx.on('open', () => {
      console.log('DXLink connected');
      dx.send(JSON.stringify({ type:'SETUP', channel:0, version:'0.1-DXF-JS/0.3.0', keepaliveTimeout:60, acceptKeepaliveTimeout:60 }));
    });

    dx.on('message', (raw) => {
      const msg = JSON.parse(raw);

      if (msg.type === 'AUTH_STATE' && msg.state === 'UNAUTHORIZED') {
        dx.send(JSON.stringify({ type:'AUTH', channel:0, token }));
      }
      if (msg.type === 'AUTH_STATE' && msg.state === 'AUTHORIZED') {
        dx.send(JSON.stringify({ type:'CHANNEL_REQUEST', channel:3, service:'FEED', parameters:{ contract:'AUTO' }}));
      }
      if (msg.type === 'CHANNEL_OPENED' && msg.channel === 3) {
        dx.send(JSON.stringify({
          type:'FEED_SETUP', channel:3, acceptAggregationPeriod:0.5, acceptDataFormat:'COMPACT',
          acceptEventFields:{
            Trade:    ['eventType','eventSymbol','price'],
            TradeETH: ['eventType','eventSymbol','price']
          }
        }));
        dx.send(JSON.stringify({
          type:'FEED_SUBSCRIPTION', channel:3, reset:true,
          add:[ ...SYMS.map(s=>({type:'Trade',symbol:s})), ...SYMS.map(s=>({type:'TradeETH',symbol:s})) ]
        }));
        keepaliveTimer = setInterval(() => dx.readyState===1 && dx.send(JSON.stringify({type:'KEEPALIVE',channel:0})), 30000);
      }

      // FEED_DATA → doar 3 câmpuri (evType, symbol, price)
      if (msg.type === 'FEED_DATA' && Array.isArray(msg.data)) {
        const d = msg.data;
        const out = [];
        const push = (ev, sym, price) => {
          if ((ev==='Trade'||ev==='TradeETH') && Number.isFinite(price)) {
            // normalizare simbol pt UI (BRK.B -> BRK-B) + 2 zecimale ca string
            const uiSym = sym === 'BRK.B' ? 'BRK-B' : sym;
            out.push({ symbol: uiSym, price: price.toFixed(2) });
          }
        };

        if (typeof d[0]==='string' && typeof d[1]==='string') {
          push(d[0], d[1], d[2]);
        } else if (Array.isArray(d[1])) {
          const flat = d[1];
          for (let i=0;i<flat.length;) {
            const ev=flat[i], sym=flat[i+1];
            if (ev==='Trade' || ev==='TradeETH') { push(ev, sym, flat[i+2]); i+=3; }
            else break; // în setup nu cerem alte tipuri, deci ieșim dacă apar
          }
        }

        if (out.length) out.forEach(o => broadcast(o));
      }
    });

    dx.on('error', e => console.error('DX error:', e.message));
    dx.on('close', () => {
      console.warn('DXLink closed — reconnecting soon…');
      if (keepaliveTimer) clearInterval(keepaliveTimer);
      setTimeout(startDxlink, 3000);
    });
  } catch (e) {
    console.error('startDxlink error:', e.message);
    setTimeout(startDxlink, 5000);
  }
}
startDxlink();