// Cloudflare Pages Function: GET /projects
// แทน Cloudflare Worker เดิม (spu-work-hub-proxy) — ส่งต่อไป Apps Script ?action=list
// ตั้งค่า APPS_SCRIPT_URL ได้ใน Pages > Settings > Variables (ไม่ตั้งจะใช้ค่า default ด้านล่าง)

const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxRrBgtNadgaPyzj7V7VfecZl_GuF4cxxhjtUg6ecXVmypKMSNCv_uEhlqAbXRzRHAf/exec';

const BASE_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive'
};

function json(body, status, cacheControl) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...BASE_HEADERS,
      'Content-Type': 'application/json; charset=UTF-8',
      'Cache-Control': cacheControl || 'no-store'
    }
  });
}

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const refresh = url.searchParams.get('refresh') === '1';
  const cache = caches.default;
  const cacheKey = new Request(url.origin + '/projects', { method: 'GET' });

  if (!refresh) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  const base = String(env.APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL).replace(/\/$/, '');
  const upstream = base + '?action=list' + (refresh ? '&refresh=1' : '');

  try {
    const r = await fetch(upstream, { redirect: 'follow' });
    const text = await r.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (_) {
      throw new Error('Apps Script ไม่ได้ส่ง JSON กลับมา (HTTP ' + r.status + ')');
    }
    if (!r.ok || !data || data.ok !== true) {
      throw new Error((data && data.error) || 'Apps Script ตอบกลับ HTTP ' + r.status);
    }

    const res = new Response(text, {
      headers: {
        ...BASE_HEADERS,
        'Content-Type': 'application/json; charset=UTF-8',
        'Cache-Control': 'public, max-age=120, s-maxage=120'
      }
    });
    waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  } catch (error) {
    return json({ ok: false, error: String(error && error.message || error) }, 502);
  }
}

export function onRequestOptions() {
  return new Response(null, { status: 204, headers: BASE_HEADERS });
}
