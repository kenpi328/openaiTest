const form = document.getElementById('analyzeForm');
const urlInput = document.getElementById('urlInput');
const analyzeBtn = document.getElementById('analyzeBtn');
const loadingEl = document.getElementById('loading');
const errorEl = document.getElementById('error');
const scoreGauge = document.getElementById('scoreGauge');
const scoreValue = document.getElementById('scoreValue');
const scoreLabel = document.getElementById('scoreLabel');
const issuesEl = document.getElementById('issues');
const tagsTable = document.getElementById('tagsTable').querySelector('tbody');
const searchPreview = document.getElementById('searchPreview');
const ogPreview = document.getElementById('ogPreview');
const twPreview = document.getElementById('twPreview');
const exportBtn = document.getElementById('exportJson');

let lastResult = null;

function setLoading(isLoading) {
  loadingEl.classList.toggle('hidden', !isLoading);
  analyzeBtn.disabled = isLoading;
  errorEl.classList.add('hidden');
}

function setError(msg) {
  errorEl.textContent = msg;
  errorEl.classList.remove('hidden');
}

function clampText(str, max) {
  if (!str) return '';
  str = String(str).trim().replace(/\s+/g, ' ');
  return str.length <= max ? str : str.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

function updateGauge(score, rating) {
  const turns = (score / 100).toFixed(3);
  const color = score >= 80 ? '#2ecc71' : score >= 60 ? '#f1c40f' : '#e74c3c';
  scoreGauge.style.background = `conic-gradient(${color} ${turns}turn, #334155 ${turns}turn)`;
  scoreValue.textContent = isFinite(score) ? score : '—';
  scoreLabel.textContent = rating || 'Score';
}

function pillClass(result) {
  if (result === 'pass') return 'pill pass';
  if (result === 'warn') return 'pill warn';
  return 'pill fail';
}

function renderIssues(checks) {
  issuesEl.innerHTML = '';
  for (const c of checks) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="${pillClass(c.result)}">${c.result}</span>${c.label}<div class="muted">${c.details || ''}</div>`;
    issuesEl.appendChild(li);
  }
}

function addTagRow(name, value) {
  const tr = document.createElement('tr');
  const present = !!value;
  const status = present ? 'Present' : 'Missing';
  const cls = present ? 'pass' : 'fail';
  tr.innerHTML = `<td>${name}</td><td><span class="pill ${cls}">${status}</span></td><td class="value">${value ? escapeHtml(String(value)) : '—'}</td>`;
  tagsTable.appendChild(tr);
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[s]));
}

function renderTags(tags) {
  tagsTable.innerHTML = '';
  addTagRow('title', tags.title);
  addTagRow('meta:description', tags.description);
  addTagRow('meta:robots', tags.robots);
  addTagRow('link:canonical', tags.canonical);
  addTagRow('og:title', tags.og?.title);
  addTagRow('og:description', tags.og?.description);
  addTagRow('og:image', tags.og?.image);
  addTagRow('twitter:card', tags.twitter?.card);
  addTagRow('twitter:title', tags.twitter?.title);
  addTagRow('twitter:description', tags.twitter?.description);
  addTagRow('twitter:image', tags.twitter?.image);
}

function renderPreviews(preview, baseUrl) {
  // Search
  searchPreview.querySelector('.title').textContent = preview.search.title || '—';
  searchPreview.querySelector('.url').textContent = preview.search.url || '—';
  searchPreview.querySelector('.desc').textContent = preview.search.description || '—';

  // OG
  ogPreview.querySelector('.site').textContent = preview.social.facebook.site_name || new URL(baseUrl).hostname;
  ogPreview.querySelector('.title').textContent = clampText(preview.social.facebook.title || '—', 80);
  ogPreview.querySelector('.desc').textContent = clampText(preview.social.facebook.description || '—', 140);
  const ogThumb = ogPreview.querySelector('.thumb');
  if (preview.social.facebook.image) {
    ogThumb.innerHTML = `<img src="${encodeURI(preview.social.facebook.image)}" alt="OG image" width="120" height="120" style="object-fit:cover;width:120px;height:120px;" />`;
  } else {
    ogThumb.textContent = 'No image';
  }

  // Twitter
  twPreview.querySelector('.site').textContent = new URL(baseUrl).hostname.replace(/^www\./, '');
  twPreview.querySelector('.title').textContent = clampText(preview.social.twitter.title || '—', 80);
  twPreview.querySelector('.desc').textContent = clampText(preview.social.twitter.description || '—', 140);
  const twThumb = twPreview.querySelector('.thumb');
  if (preview.social.twitter.image) {
    twThumb.innerHTML = `<img src="${encodeURI(preview.social.twitter.image)}" alt="Twitter image" width="120" height="120" style="object-fit:cover;width:120px;height:120px;" />`;
  } else {
    twThumb.textContent = 'No image';
  }
}

function enableExport(json) {
  exportBtn.disabled = false;
  exportBtn.onclick = () => {
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'seo-analysis.json';
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  };
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = urlInput.value.trim();
  if (!url) return;
  setLoading(true);
  try {
    const res = await fetch('/api/analyze', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json.error || 'Request failed');
    lastResult = json;

    updateGauge(json.score, json.rating);
    renderIssues(json.checks);
    renderTags(json.tags);
    renderPreviews(json.preview, json.finalUrl || json.url);
    enableExport(json);
  } catch (err) {
    console.error(err);
    setError(err.message || 'Something went wrong');
  } finally {
    setLoading(false);
  }
});

// Prefill sample for quick demo
urlInput.value = 'https://example.com';

