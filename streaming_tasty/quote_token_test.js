// get_dxlink_token.js (Node 18+)
const REDIRECT_URI  = 'https://app.alexvasi.ro/auth/callback';
const CLIENT_ID     = 'a0ea2c70-db86-4a11-8d9a-4ffac4739e0e';
const CLIENT_SECRET = '352198dc2e03a4f5b5d333e7bf03a61426fa7404';
const REFRESH_TOKEN = 'eyJhbGciOiJFZERTQSIsInR5cCI6InJ0K2p3dCIsImtpZCI6IkZqVTdUT25qVEQ2WnVySlg2cVlwWmVPbzBDQzQ5TnIzR1pUN1E4MTc0cUkiLCJqa3UiOiJodHRwczovL2ludGVyaW9yLWFwaS5hcjIudGFzdHl0cmFkZS5zeXN0ZW1zL29hdXRoL2p3a3MifQ.eyJpc3MiOiJodHRwczovL2FwaS50YXN0eXRyYWRlLmNvbSIsInN1YiI6IlU0N2E2ODY3Yy01MDc1LTRjYjUtYjFiMy1iYWMxYjVlZmUwMTkiLCJpYXQiOjE3NTYzMjI5MjgsImF1ZCI6ImEwZWEyYzcwLWRiODYtNGExMS04ZDlhLTRmZmFjNDczOWUwZSIsImdyYW50X2lkIjoiR2EzYzZiM2E1LWRkNGUtNDk5ZS1iYTBlLTFiNWQ5NDQ4YjUxYiIsImtpZCI6IkZqVTdUT25qVEQ2WnVySlg2cVlwWmVPbzBDQzQ5TnIzR1pUN1E4MTc0cUkiLCJzY29wZSI6InJlYWQgdHJhZGUgb3BlbmlkIn0.DrqSIgMkpE9JItzQr3WIsnt2bDK6JBePCrgkqYvdPhSz3RizFClt3Ro5VjqkqXZ3Ro3-K6T5gi3IYgBEl4llCA';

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
    headers: {
      'User-Agent':'alex-liveboard/1.0',
      'Content-Type':'application/x-www-form-urlencoded',
      'Accept':'application/json'
    },
    body
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`oauth/token ${r.status} → ${txt}`);
  const j = JSON.parse(txt);
  return j.access_token;
}

async function getQuoteToken(accessToken) {
  const r = await fetch('https://api.tastytrade.com/api-quote-tokens', {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'User-Agent': 'alex-liveboard/1.0',
      'Accept': 'application/json'
    }
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`api-quote-tokens ${r.status} → ${txt}`);
  const j = JSON.parse(txt);
  console.log('dxlink-url:', j.data['dxlink-url']);
  console.log('dxlink token:', j.data.token);
}

(async () => {
  const access = await getAccessToken();
  await getQuoteToken(access);
})();
