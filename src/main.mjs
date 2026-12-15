import { Actor } from 'apify';
import { searchTedTenders } from './engine.mjs';

await Actor.init();
try {
  const input = (await Actor.getInput()) || {};
  const result = await searchTedTenders(input);
  for (const t of result.tenders) {
    await Actor.pushData(t);
    try { await Actor.charge({ eventName: 'tender-qualified', count: 1 }); } catch {}
  }
} finally {
  await Actor.exit();
}
