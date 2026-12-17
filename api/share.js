// シェアされた投稿リンク（/p/<シェアID>）のページ。
// X・LINE・Facebook などはJavaScriptを実行しないため、プレビュー用のOGPタグをサーバー側で返す。
// 返すのはキャプション・写真・投稿者名だけ（データベース側の get_post_share_preview で制限）。
const SUPABASE_URL = process.env.SUPABASE_URL || "https://ydydpdodzcfthomicpdu.supabase.co";
// サイトにも書かれている公開用キー（publishable key）。管理者用の秘密キーは使わない。
const SUPABASE_PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_m4RCsuaMouF297E9qqDkZA_Uq7-bnwd";
const SITE_NAME = "日々 / HIBI";
const DEFAULT_DESCRIPTION =
  "写真好きが集まる、静かなフォトギャラリー。日々の一枚と撮影データを分かち合い、近くの撮影仲間とつながれます。";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function truncate(text, maxLength) {
  const chars = Array.from(String(text || "").replace(/\s+/g, " ").trim());
  return chars.length > maxLength ? `${chars.slice(0, maxLength - 1).join("")}…` : chars.join("");
}

// 画面に表示する文言は、見ている人のブラウザの言語に合わせる（日本語以外は英語）。
// プレビュー用のOGPタグ（タイトル・説明）は、SNSのクローラーによって言語がばらつかないよう日本語で固定する。
function pickLang(req) {
  const header = String((req.headers && req.headers["accept-language"]) || "");
  const tags = header
    .split(",")
    .map(part => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map(p => p.trim()).find(p => p.startsWith("q="));
      return { base: tag.toLowerCase().split(/[-_]/)[0], q: q ? Number(q.slice(2)) || 0 : 1 };
    })
    .filter(item => item.base && item.q > 0)
    .sort((a, b) => b.q - a.q);
  const match = tags.find(item => item.base === "ja" || item.base === "en");
  return match ? match.base : header ? "en" : "ja";
}

const TEXT = {
  ja: {
    photoAlt: "投稿された写真",
    authorPost: name => `${name}さんの投稿`,
    open: "日々 / HIBI で見る",
    note: "写真の撮影データやコメントは、アカウント登録（無料）をすると見られます。",
    missing: "この投稿は削除されたか、リンクが正しくありません。",
    top: "日々 / HIBI のトップへ"
  },
  en: {
    photoAlt: "Shared photo",
    authorPost: name => `Posted by ${name}`,
    open: "View on HIBI",
    note: "Sign up for free to see the shooting data and comments.",
    missing: "This post has been deleted, or the link is incorrect.",
    top: "Go to HIBI"
  }
};

function siteOrigin(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const host = req.headers["x-forwarded-host"] || req.headers.host || "hibi-photo.vercel.app";
  const proto = req.headers["x-forwarded-proto"] || "https";
  return `${proto}://${host}`;
}

function isSafeMediaUrl(url) {
  return typeof url === "string" && url.startsWith(`${SUPABASE_URL}/storage/v1/object/public/`);
}

async function fetchPreview(shareId) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_post_share_preview`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ p_share_id: shareId })
  });
  if (!response.ok) throw new Error(`preview lookup failed: ${response.status}`);
  const rows = await response.json();
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

function renderPage({ origin, pageUrl, preview, lang = "ja" }) {
  const text = TEXT[lang] || TEXT.ja;
  const defaultImage = `${origin}/assets/og-default.jpg`;
  const authorName = preview ? truncate(preview.author_name, 40) : "";
  const caption = preview ? truncate(preview.caption, 120) : "";
  const title = preview ? `${authorName}さんの写真 | ${SITE_NAME}` : `投稿が見つかりません | ${SITE_NAME}`;
  const description = preview ? (caption || `${authorName}さんが${SITE_NAME}に投稿した写真です。`) : DEFAULT_DESCRIPTION;
  const photoUrl = preview && isSafeMediaUrl(preview.media_url) ? preview.media_url : "";
  const ogImage = photoUrl || defaultImage;
  const appUrl = preview ? `${origin}/#detail?post=${encodeURIComponent(preview.post_id)}` : `${origin}/`;

  const body = preview
    ? `
      <figure class="card">
        ${photoUrl ? `<img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(caption || text.photoAlt)}" />` : ""}
        <figcaption>
          ${caption ? `<p class="caption">${escapeHtml(caption)}</p>` : ""}
          <p class="author">${escapeHtml(text.authorPost(authorName))}</p>
        </figcaption>
      </figure>
      <a class="btn" href="${escapeHtml(appUrl)}">${text.open}</a>
      <p class="note">${text.note}</p>`
    : `
      <p class="caption">${text.missing}</p>
      <a class="btn" href="${escapeHtml(appUrl)}">${text.top}</a>`;

  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="noindex, follow" />
    <link rel="canonical" href="${escapeHtml(pageUrl)}" />
    <link rel="icon" type="image/jpeg" href="/assets/camera-icon.jpeg" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:locale" content="ja_JP" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta property="og:image" content="${escapeHtml(ogImage)}" />
    <meta property="og:image:alt" content="${escapeHtml(caption || SITE_NAME)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
    <style>
      body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", sans-serif; background: #f7f4ef; color: #2b2723; }
      main { max-width: 560px; margin: 0 auto; padding: 32px 20px 48px; text-align: center; }
      .brand { display: inline-block; margin-bottom: 24px; font-weight: 700; letter-spacing: 0.08em; color: inherit; text-decoration: none; }
      .card { margin: 0 0 24px; background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
      .card img { display: block; width: 100%; height: auto; }
      figcaption { padding: 16px 20px; text-align: left; }
      .caption { margin: 0 0 8px; line-height: 1.7; white-space: pre-wrap; }
      .author { margin: 0; font-size: 0.9rem; color: #7a716a; }
      .btn { display: inline-block; padding: 14px 28px; border-radius: 999px; background: #2b2723; color: #fff; text-decoration: none; font-weight: 600; }
      .note { margin-top: 16px; font-size: 0.85rem; color: #7a716a; }
    </style>
  </head>
  <body>
    <main>
      <a class="brand" href="${escapeHtml(origin)}/">${SITE_NAME}</a>
      ${body}
    </main>
  </body>
</html>`;
}

module.exports = async function handler(req, res) {
  const origin = siteOrigin(req);
  const shareId = String((req.query && req.query.id) || "").trim();
  const pageUrl = `${origin}/p/${encodeURIComponent(shareId)}`;

  let preview = null;
  let failed = false;
  if (UUID_PATTERN.test(shareId)) {
    try {
      preview = await fetchPreview(shareId);
    } catch (err) {
      console.error(err);
      failed = true;
    }
  }

  res.statusCode = preview ? 200 : failed ? 503 : 404;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  // 投稿が削除されたらすぐに見えなくなるよう、キャッシュは短めにする
  res.setHeader("Cache-Control", preview ? "public, s-maxage=300, stale-while-revalidate=600" : "no-store");
  // 言語によって本文が変わるので、キャッシュも言語ごとに分ける
  res.setHeader("Vary", "Accept-Language");
  res.end(renderPage({ origin, pageUrl, preview, lang: pickLang(req) }));
};
