const { createHmac } = require('node:crypto');

function relayConfigured() {
  return Boolean(process.env.MAIL_RELAY_URL || process.env.MAIL_RELAY_SECRET);
}

async function sendRecruitmentMail(mail) {
  const { MAIL_RELAY_URL, MAIL_RELAY_SECRET } = process.env;
  if (!MAIL_RELAY_URL || !/^[a-f0-9]{64}$/i.test(MAIL_RELAY_SECRET ?? '')) {
    throw new Error('Mail relay configuration is incomplete.');
  }
  const url = new URL(MAIL_RELAY_URL);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Mail relay URL must be an HTTPS endpoint.');
  }
  const payload = JSON.stringify(mail);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', MAIL_RELAY_SECRET).update(timestamp + '.' + payload).digest('hex');
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: {
      'Content-Type': 'application/json',
      'X-HOS-Timestamp': timestamp,
      'X-HOS-Signature': signature,
    },
    body: JSON.stringify({ payload }),
  });
  if (!response.ok) throw new Error('Mail relay rejected the request.');
}

module.exports = { relayConfigured, sendRecruitmentMail };
