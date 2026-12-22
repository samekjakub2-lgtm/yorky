// Cloudflare Worker: každých 5 minút zavolá /api/health a pri výpadku pošle správu na webhook.
// Nastavenie: docs/monitoring.md. Secrets: HEALTHCHECK_URL, HEALTHCHECK_TOKEN, ALERT_WEBHOOK_URL.
const TIMEOUT_MS = 15_000;
const RETRY_AFTER_MS = 20_000;

async function isHealthy(env) {
  try {
    const response = await fetch(env.HEALTHCHECK_URL, {
      headers: { Authorization: `Bearer ${env.HEALTHCHECK_TOKEN}` },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.status === 200;
  } catch {
    return false;
  }
}

const worker = {
  async scheduled(_controller, env) {
    if (await isHealthy(env)) return;
    // Krátky výpadok siete nie je dôvod na poplach.
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    if (await isHealthy(env)) return;
    const key = env.ALERT_WEBHOOK_URL.startsWith('https://hooks.slack.com/') ? 'text' : 'content';
    await fetch(env.ALERT_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: `healthcheck_failed · ${new Date().toISOString()}` }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  },
};

export default worker;
