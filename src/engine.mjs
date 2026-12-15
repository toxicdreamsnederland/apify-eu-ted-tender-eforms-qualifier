/**
 * Official EU TED API v3 (api.ted.europa.eu) Open-Data Tender Harvester & Deterministic Qualifier
 * 0% personal data scraping, 100% official EU public procurement data (CC-BY / EU Open Data).
 */
export async function searchTedTenders({ cpvCodes = ['72000000'], countries = ['NLD', 'BEL', 'DEU'], daysBack = 30, limit = 20, keywords = [] } = {}) {
  const since = new Date(Date.now() - Math.max(1, Number(daysBack || 30)) * 86400000);
  const ymd = since.toISOString().slice(0, 10).replace(/-/g, '');
  const parts = [`publication-date >= ${ymd}`];
  if (cpvCodes.length) parts.push('(' + cpvCodes.map(c => `classification-cpv="${c}"`).join(' OR ') + ')');
  if (countries.length) parts.push('(' + countries.map(c => `buyer-country="${c}"`).join(' OR ') + ')');
  const query = parts.join(' AND ');

  const body = {
    query,
    fields: ['publication-number', 'notice-title', 'buyer-name', 'buyer-country', 'classification-cpv', 'publication-date', 'deadline-receipt-tender-date-lot', 'estimated-value-glo'],
    limit: Math.max(1, Math.min(Number(limit || 20), 100)),
    page: 1
  };

  const res = await fetch('https://api.ted.europa.eu/v3/notices/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'DynoNode-TED-Qualifier/1.0' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    return { ok: false, status: res.status, query, error: txt.slice(0, 300), tenders: [] };
  }
  const data = await res.json();
  const notices = Array.isArray(data.notices) ? data.notices : [];
  const kwLower = keywords.map(k => String(k).toLowerCase()).filter(Boolean);

  const tenders = notices.map((n) => {
    const titleObj = n['notice-title'] || {};
    const title = typeof titleObj === 'string' ? titleObj : (titleObj.eng || titleObj.nld || titleObj.deu || Object.values(titleObj)[0] || '');
    const buyerObj = n['buyer-name'] || {};
    const buyer = typeof buyerObj === 'string' ? buyerObj : (Array.isArray(buyerObj) ? buyerObj[0] : (buyerObj.eng || buyerObj.nld || Object.values(buyerObj)[0] || ''));
    const pubNum = n['publication-number'] || '';
    const titleStr = String(Array.isArray(title) ? title[0] : title);
    const matchedKeywords = kwLower.filter(k => titleStr.toLowerCase().includes(k));
    const fitScore = Math.min(100, 50 + matchedKeywords.length * 15 + (n['estimated-value-glo'] ? 10 : 0));
    return {
      publicationNumber: pubNum,
      tedUrl: pubNum ? `https://ted.europa.eu/en/notice/-/detail/${pubNum}` : null,
      title: titleStr.slice(0, 300),
      buyer: String(Array.isArray(buyer) ? buyer[0] : buyer).slice(0, 200),
      buyerCountry: n['buyer-country'] || null,
      cpv: n['classification-cpv'] || null,
      publicationDate: n['publication-date'] || null,
      deadline: n['deadline-receipt-tender-date-lot'] || null,
      estimatedValue: n['estimated-value-glo'] || null,
      matchedKeywords,
      deterministicFitScore: fitScore,
      sourceLicense: 'EU Open Data / TED Public API v3'
    };
  });

  return { ok: true, status: res.status, query, totalNoticeCount: data.totalNoticeCount ?? tenders.length, tenders };
}
