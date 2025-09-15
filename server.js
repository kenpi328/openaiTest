import express from 'express';
import cors from 'cors';
import axios from 'axios';
import { load as cheerioLoad } from 'cheerio';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));

export function normalizeUrl(input) {
  try {
    const url = new URL(input);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function safeResolve(base, maybeUrl) {
  if (!maybeUrl) return null;
  try {
    return new URL(maybeUrl, base).toString();
  } catch {
    return null;
  }
}

export function truncate(text, max) {
  if (!text) return '';
  const t = text.trim().replace(/\s+/g, ' ');
  if (t.length <= max) return t;
  return t.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

export function extractTags(html, baseUrl) {
  const $ = cheerioLoad(html);
  const getMeta = (selector) => $(selector).attr('content')?.trim() || null;
  const getProp = (prop) => getMeta(`meta[property="${prop}"]`);
  const getName = (name) => getMeta(`meta[name="${name}"]`);

  const title = $('title').first().text().trim() || null;
  const description = getName('description');
  const robots = getName('robots');
  const canonical = $('link[rel="canonical"]').attr('href') || null;

  const og = {
    title: getProp('og:title'),
    description: getProp('og:description'),
    image: safeResolve(baseUrl, getProp('og:image')),
    type: getProp('og:type'),
    url: safeResolve(baseUrl, getProp('og:url')),
    site_name: getProp('og:site_name')
  };

  const twitter = {
    card: getName('twitter:card'),
    title: getName('twitter:title'),
    description: getName('twitter:description'),
    image: safeResolve(baseUrl, getName('twitter:image')) || safeResolve(baseUrl, getName('twitter:image:src'))
  };

  return { title, description, robots, canonical: safeResolve(baseUrl, canonical), og, twitter };
}

export function runChecks(tags) {
  const checks = [];

  // Title
  if (!tags.title) {
    checks.push({ id: 'title.missing', label: 'Title tag present', result: 'fail', details: 'Missing <title> tag.' });
  } else {
    const len = tags.title.length;
    if (len > 60) {
      checks.push({ id: 'title.length', label: 'Title length ≤ 60', result: 'warn', details: `Length ${len}. May truncate in SERP.` });
    } else if (len < 10) {
      checks.push({ id: 'title.length', label: 'Title length ≥ 10', result: 'warn', details: `Length ${len}. May be too short.` });
    } else {
      checks.push({ id: 'title.ok', label: 'Title length looks good', result: 'pass', details: `Length ${len}.` });
    }
  }

  // Description
  if (!tags.description) {
    checks.push({ id: 'description.missing', label: 'Meta description present', result: 'warn', details: 'Missing meta description.' });
  } else {
    const len = tags.description.length;
    if (len < 50 || len > 160) {
      checks.push({ id: 'description.length', label: 'Description 50–160 chars', result: 'warn', details: `Length ${len}.` });
    } else {
      checks.push({ id: 'description.ok', label: 'Description length looks good', result: 'pass', details: `Length ${len}.` });
    }
  }

  // Canonical
  if (!tags.canonical) {
    checks.push({ id: 'canonical.missing', label: 'Canonical link present', result: 'warn', details: 'Missing <link rel="canonical">.' });
  } else {
    checks.push({ id: 'canonical.ok', label: 'Canonical link present', result: 'pass', details: 'Found canonical link.' });
  }

  // Robots
  if (tags.robots) {
    const value = tags.robots.toLowerCase();
    if (/(^|[,;\s])noindex([,;\s]|$)/.test(value)) {
      checks.push({ id: 'robots.noindex', label: 'Robots allows indexing', result: 'fail', details: `robots="${tags.robots}" includes noindex.` });
    } else if (/(^|[,;\s])nofollow([,;\s]|$)/.test(value)) {
      checks.push({ id: 'robots.nofollow', label: 'Robots allows following links', result: 'warn', details: `robots="${tags.robots}" includes nofollow.` });
    } else {
      checks.push({ id: 'robots.ok', label: 'Robots meta looks OK', result: 'pass', details: tags.robots });
    }
  } else {
    checks.push({ id: 'robots.absent', label: 'Robots meta present (optional)', result: 'pass', details: 'No robots meta tag (defaults to index,follow).' });
  }

  // Open Graph
  const hasOg = !!(tags.og.title || tags.og.description || tags.og.image);
  if (!hasOg) {
    checks.push({ id: 'og.missing', label: 'Open Graph tags present', result: 'warn', details: 'Missing og:* tags.' });
  } else {
    checks.push({ id: 'og.ok', label: 'Open Graph tags present', result: 'pass', details: 'Some og:* tags found.' });
  }
  if (!tags.og.image) {
    checks.push({ id: 'og.image.missing', label: 'OG image present', result: 'warn', details: 'og:image missing.' });
  }

  // Twitter
  if (!tags.twitter.card) {
    checks.push({ id: 'twitter.card.missing', label: 'Twitter Card present', result: 'fail', details: 'twitter:card is required for previews.' });
  } else {
    checks.push({ id: 'twitter.card.ok', label: 'Twitter Card present', result: 'pass', details: `twitter:card=${tags.twitter.card}` });
  }
  if (!tags.twitter.image && !tags.og.image) {
    checks.push({ id: 'twitter.image.missing', label: 'Social image present', result: 'warn', details: 'No twitter:image or og:image.' });
  }

  // Compute score
  let score = 100;
  for (const c of checks) {
    if (c.result === 'fail') score -= 20;
    if (c.result === 'warn') score -= 8;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  const rating = score >= 80 ? 'Good' : score >= 60 ? 'Fair' : 'Poor';

  return { checks, score, rating };
}

export function buildPreviews(baseUrl, tags) {
  const urlObj = new URL(baseUrl);
  const displayHost = urlObj.hostname.replace(/^www\./, '');

  // Prefer Twitter values for Twitter, OG values for Facebook/LinkedIn
  const title = tags.title || tags.og.title || tags.twitter.title || '';
  const desc = tags.description || tags.og.description || tags.twitter.description || '';

  const search = {
    title: truncate(title, 60),
    description: truncate(desc, 160),
    url: displayHost + (urlObj.pathname === '/' ? '' : urlObj.pathname)
  };

  const social = {
    facebook: {
      title: tags.og.title || title,
      description: tags.og.description || desc,
      image: tags.og.image || tags.twitter.image || null,
      site_name: tags.og.site_name || displayHost
    },
    twitter: {
      card: tags.twitter.card || 'summary',
      title: tags.twitter.title || tags.og.title || title,
      description: tags.twitter.description || tags.og.description || desc,
      image: tags.twitter.image || tags.og.image || null
    }
  };

  return { search, social };
}

app.post('/api/analyze', async (req, res) => {
  const rawUrl = req.body?.url;
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) {
    return res.status(400).json({ ok: false, error: 'Invalid URL. Include protocol (https://).', input: rawUrl });
  }

  try {
    const response = await axios.get(normalized, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      timeout: 10000,
      maxRedirects: 5,
      responseType: 'text',
      transformResponse: r => r // keep as text
    });

    const finalUrl = response.request?.res?.responseUrl || normalized;
    const html = response.data || '';
    if (!html || typeof html !== 'string') {
      return res.status(422).json({ ok: false, error: 'Received empty or non-HTML response.' });
    }

    const tags = extractTags(html, finalUrl);
    const { checks, score, rating } = runChecks(tags);
    const preview = buildPreviews(finalUrl, tags);

    const summary = {
      title: tags.title || null,
      description: tags.description || null,
      canonical: tags.canonical || null,
      robots: tags.robots || null,
      og: tags.og,
      twitter: tags.twitter
    };

    return res.json({
      ok: true,
      url: normalized,
      finalUrl,
      fetchedAt: new Date().toISOString(),
      score,
      rating,
      checks,
      tags: summary,
      preview
    });
  } catch (err) {
    const status = err.response?.status || 500;
    const message = err.response?.statusText || err.message || 'Fetch error';
    return res.status(502).json({ ok: false, error: `Failed to fetch: ${message}`, status });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, status: 'healthy', time: new Date().toISOString() });
});

const HOST = '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`SEO Meta Tag Visualizer listening on http://${HOST}:${PORT}`);
});
