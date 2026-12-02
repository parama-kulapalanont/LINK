// Cloudflare Pages Function: GET /html?project={PROJECT_ID}&file={FILE_KEY}
// แทน Cloudflare Worker เดิม — ส่งต่อไป Apps Script ?action=htmlraw แล้วส่ง HTML กลับ
// ตั้งค่า APPS_SCRIPT_URL ได้ใน Pages > Settings > Variables (ไม่ตั้งจะใช้ค่า default ด้านล่าง)

const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxRrBgtNadgaPyzj7V7VfecZl_GuF4cxxhjtUg6ecXVmypKMSNCv_uEhlqAbXRzRHAf/exec';

const BASE_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Cache-Control': 'no-store'
};

const SAFE_PARAM = /^[A-Za-z0-9_-]{1,128}$/;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function errorPage(message, status) {
  const body = '<!doctype html><html lang="th"><head><meta charset="utf-8">'
    + '<meta name="robots" content="noindex,nofollow,noarchive">'
    + '<style>body{font-family:Arial,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f5f6f8;color:#333}'
    + 'div{background:#fff;border:1px solid #ddd;border-radius:14px;padding:28px}</style></head>'
    + '<body><div><h3>เปิด HTML Preview ไม่สำเร็จ</h3><p>' + escapeHtml(message) + '</p></div></body></html>';
  return new Response(body, {
    status,
    headers: { ...BASE_HEADERS, 'Content-Type': 'text/html; charset=UTF-8' }
  });
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const project = url.searchParams.get('project') || '';
  const file = url.searchParams.get('file') || 'main';

  if (!SAFE_PARAM.test(project) || !SAFE_PARAM.test(file)) {
    return errorPage('ลิงก์ไม่ถูกต้อง', 400);
  }

  const base = String(env.APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL).replace(/\/$/, '');
  const upstream = base + '?action=htmlraw'
    + '&project=' + encodeURIComponent(project)
    + '&file=' + encodeURIComponent(file);

  try {
    const r = await fetch(upstream, { redirect: 'follow' });
    const contentType = r.headers.get('content-type') || '';
    const text = await r.text();

    // Apps Script ส่ง JSON {ok:false,error} กลับมาเมื่อหาไฟล์ไม่เจอ/ไม่ได้ publish
    if (/json/i.test(contentType) || /^\s*\{/.test(text.slice(0, 20))) {
      let message = 'ไม่สามารถโหลดไฟล์ได้';
      try {
        const data = JSON.parse(text);
        if (data && data.error) message = data.error;
      } catch (_) { /* ignore */ }
      return errorPage(message, 502);
    }

    if (!r.ok) return errorPage('Apps Script ตอบกลับ HTTP ' + r.status, 502);

    return new Response(text, {
      headers: { ...BASE_HEADERS, 'Content-Type': 'text/html; charset=UTF-8' }
    });
  } catch (error) {
    return errorPage(String(error && error.message || error), 502);
  }
}

export function onRequestOptions() {
  return new Response(null, { status: 204, headers: BASE_HEADERS });
}
