import axios from 'axios';
import { normalizeUrl, extractTags, runChecks, buildPreviews } from '../server.js';

async function main() {
  const urlArg = process.argv[2] || 'https://example.com';
  const url = normalizeUrl(urlArg);
  if (!url) {
    console.error('Invalid URL. Usage: node scripts/analyze.js https://example.com');
    process.exit(1);
  }
  const res = await axios.get(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    },
    timeout: 10000,
    maxRedirects: 5,
    responseType: 'text',
    transformResponse: r => r
  });
  const finalUrl = res.request?.res?.responseUrl || url;
  const html = res.data || '';
  const tags = extractTags(html, finalUrl);
  const { checks, score, rating } = runChecks(tags);
  const preview = buildPreviews(finalUrl, tags);
  const out = { ok: true, url, finalUrl, score, rating, checks, tags, preview };
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error('Analyze failed:', e?.message || e);
  process.exit(2);
});

