// 日々 / HIBI — 写真をAI（Claude）で分析して、マッチング用のタグを付ける Edge Function
//
// 呼び出し方（ログイン中のユーザーのみ）:
//   { "post_id": 123 }      … 1枚を分析（投稿直後にサイトから自動で呼ばれます）
//   { "backfill": true }    … まだ分析していない過去の投稿を最大10枚ずつ分析
//
// 必要なシークレット（Supabase の Edge Functions > Secrets で登録）:
//   ANTHROPIC_API_KEY   … Anthropic のAPIキー
//   SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY は Supabase が自動で用意します

import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

// 写真分析に使うモデル。費用を抑えたいときは "claude-haiku-5-5" に変更できます。
const MODEL = "claude-opus-5-5";
const BACKFILL_LIMIT = 10;

// 呼び出しを許可するサイトのURL（カンマ区切り）。Secrets に ALLOWED_ORIGINS を登録すると、そのサイト以外のブラウザからは呼べなくなる。
// 例: https://hibi-photo.vercel.app,http://localhost:3000
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);

function buildCorsHeaders(req: Request) {
  const origin = req.headers.get("Origin") || "";
  const allowOrigin = ALLOWED_ORIGINS.length === 0 ? "*" : ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

const SUBJECT_TYPES = ["none", "portrait", "people", "self_portrait", "pet", "other"] as const;

const ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    has_person: { type: "boolean", description: "人物（顔・全身・後ろ姿など）が写真の主役または目立つ位置に写っているか" },
    subject_type: {
      type: "string",
      enum: [...SUBJECT_TYPES],
      description:
        "portrait=特定の人物を主題にしたポートレート・モデル撮影 / people=街角などで人が写り込んだスナップ / self_portrait=自撮り・セルフポートレート / pet=動物が主役 / other=風景や物 / none=判断できない",
    },
    tags: {
      type: "array",
      items: { type: "string" },
      description: "写真の内容を表す日本語の短いタグ（3〜8個）。例: ポートレート, 夕景, 着物, 街角, 逆光, 海",
    },
    summary: { type: "string", description: "写真の内容を日本語で1文（40文字以内）。人物の容姿や個人を特定する推測は書かない" },
  },
  required: ["has_person", "subject_type", "tags", "summary"],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `あなたは写真SNS「日々 / HIBI」の写真分類アシスタントです。
写真を見て、撮影仲間マッチングに使うタグを付けます。
- 「人物を撮りたい人」と「人物写真を撮っている写真家」を結びつけるのが目的です。人物が主題かどうかを特に丁寧に判断してください。
- 人物の名前、年齢、国籍、容姿の評価など、個人を特定・評価する内容は書かないでください。
- タグは日本語の短い名詞で、写真の主題・光・場所・雰囲気を表してください。`;

function jsonResponse(corsHeaders: Record<string, string>, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type PostRow = { id: number; user_id: string; media_type: string; media_url: string; caption: string | null };

async function analyzeOne(anthropic: Anthropic, admin: SupabaseClient, post: PostRow, storagePrefix: string) {
  // 動画や、このサイトのストレージ以外の画像は分析しない
  if (post.media_type === "video" || !post.media_url?.startsWith(storagePrefix)) {
    await admin.from("posts").update({ ai_analyzed_at: new Date().toISOString(), ai_subject: "none" }).eq("id", post.id);
    return { id: post.id, skipped: true };
  }

  const response = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM_PROMPT,
    output_config: {
      effort: "low",
      format: { type: "json_schema", schema: ANALYSIS_SCHEMA },
    },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "url", url: post.media_url } },
          { type: "text", text: `投稿の説明文（参考）: ${(post.caption || "").slice(0, 300)}` },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    await admin.from("posts").update({ ai_analyzed_at: new Date().toISOString(), ai_subject: "none" }).eq("id", post.id);
    return { id: post.id, refused: true };
  }

  const text = response.content.find(block => block.type === "text");
  if (!text || text.type !== "text") throw new Error("no text in response");
  const result = JSON.parse(text.text);
  const subject = SUBJECT_TYPES.includes(result.subject_type) ? result.subject_type : "other";
  const tags = Array.isArray(result.tags)
    ? result.tags.filter((tag: unknown) => typeof tag === "string").map((tag: string) => tag.trim().slice(0, 20)).filter(Boolean).slice(0, 8)
    : [];

  const { error } = await admin
    .from("posts")
    .update({
      ai_has_person: !!result.has_person,
      ai_subject: subject,
      ai_tags: tags,
      ai_summary: String(result.summary || "").slice(0, 80),
      ai_analyzed_at: new Date().toISOString(),
    })
    .eq("id", post.id);
  if (error) throw error;
  return { id: post.id, has_person: !!result.has_person, subject, tags };
}

Deno.serve(async req => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse(corsHeaders, { error: "method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY is not set");
    return jsonResponse(corsHeaders, { error: "not configured" }, 500);
  }

  // ログイン中のユーザーか確認する
  const authHeader = req.headers.get("Authorization") || "";
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData?.user) return jsonResponse(corsHeaders, { error: "unauthorized" }, 401);

  const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const anthropic = new Anthropic({ apiKey });
  const storagePrefix = `${supabaseUrl}/storage/v1/object/public/hibi-media/`;

  let body: { post_id?: number; backfill?: boolean } = {};
  try {
    body = await req.json();
  } catch (_err) {
    return jsonResponse(corsHeaders, { error: "invalid json" }, 400);
  }

  const columns = "id, user_id, media_type, media_url, caption";
  let targets: PostRow[] = [];
  if (body.backfill) {
    const { data, error } = await admin
      .from("posts")
      .select(columns)
      .is("ai_analyzed_at", null)
      .order("id", { ascending: false })
      .limit(BACKFILL_LIMIT);
    if (error) {
      console.error("load posts failed", error);
      return jsonResponse(corsHeaders, { error: "internal error" }, 500);
    }
    targets = data || [];
  } else if (Number.isFinite(Number(body.post_id))) {
    // 投稿者本人の、まだ分析していない投稿だけを分析する（同じ写真を何度も分析して費用がかからないように）
    const { data, error } = await admin
      .from("posts")
      .select(columns)
      .eq("id", Number(body.post_id))
      .eq("user_id", userData.user.id)
      .is("ai_analyzed_at", null)
      .maybeSingle();
    if (error) {
      console.error("load posts failed", error);
      return jsonResponse(corsHeaders, { error: "internal error" }, 500);
    }
    if (data) targets = [data];
  } else {
    return jsonResponse(corsHeaders, { error: "post_id or backfill is required" }, 400);
  }

  const results = [];
  for (const post of targets) {
    try {
      results.push(await analyzeOne(anthropic, admin, post, storagePrefix));
    } catch (err) {
      console.error("analyze failed", post.id, err);
      results.push({ id: post.id, error: true });
    }
  }

  let remaining = 0;
  if (body.backfill) {
    const { count } = await admin.from("posts").select("id", { count: "exact", head: true }).is("ai_analyzed_at", null);
    remaining = count || 0;
  }
  return jsonResponse(corsHeaders, { analyzed: results, remaining });
});
