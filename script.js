// ユーザーが入力した文字列を HTML に埋め込む前に必ず通す（XSS 対策）
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ===== Supabase 接続設定（公開キーのみ使用・secret / service_role は書かない） =====
const SUPABASE_URL = "https://ydydpdodzcfthomicpdu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_m4RCsuaMouF297E9qqDkZA_Uq7-bnwd";
const STORAGE_BUCKET = "hibi-media";

const supabaseClient =
  window.supabase &&
  SUPABASE_URL !== "YOUR_SUPABASE_URL" &&
  SUPABASE_ANON_KEY !== "YOUR_SUPABASE_ANON_KEY"
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

// ===== 都市名の正規化・表記ゆれ統一＆英語先頭大文字化 =====
const CITY_ALIAS_GROUPS = [
  { key: "toronto", aliases: ["toronto", "トロント", "とろんと", "多倫多"] },
  { key: "tokyo", aliases: ["tokyo", "東京", "とうきょう", "トウキョウ"] },
  { key: "shibuya", aliases: ["shibuya", "渋谷", "しぶや", "シブヤ"] },
  { key: "shinjuku", aliases: ["shinjuku", "新宿", "しんじゅく", "シンジュク"] },
  { key: "kyoto", aliases: ["kyoto", "京都", "きょうと", "キョウト"] },
  { key: "osaka", aliases: ["osaka", "大阪", "おおさか", "オオサカ"] },
  { key: "yokohama", aliases: ["yokohama", "横浜", "よこはま", "ヨコハマ"] },
  { key: "nagoya", aliases: ["nagoya", "名古屋", "なごや", "ナゴヤ"] },
  { key: "sapporo", aliases: ["sapporo", "札幌", "さっぽろ", "サッポロ"] },
  { key: "fukuoka", aliases: ["fukuoka", "福岡", "ふくおか", "フクオカ"] },
  { key: "kobe", aliases: ["kobe", "神戸", "こうべ", "コウベ"] },
  { key: "vancouver", aliases: ["vancouver", "バンクーバー", "ばんくーばー"] },
  { key: "montreal", aliases: ["montreal", "モントリオール", "もんとりのーる", "もんとりおーる"] },
  { key: "new york", aliases: ["new york", "newyork", "ny", "ニューヨーク", "にゅーよーく"] },
  { key: "los angeles", aliases: ["los angeles", "la", "ロサンゼルス", "ろさんぜるす"] },
  { key: "san francisco", aliases: ["san francisco", "sf", "サンフランシスコ", "さんふらんしすこ"] },
  { key: "london", aliases: ["london", "ロンドン", "ろんどん"] },
  { key: "paris", aliases: ["paris", "パリ", "ぱり"] },
  { key: "rome", aliases: ["rome", "roma", "ローマ", "ろーま"] },
  { key: "berlin", aliases: ["berlin", "ベルリン", "べるりん"] },
  { key: "seoul", aliases: ["seoul", "ソウル", "そうる"] },
  { key: "taipei", aliases: ["taipei", "台北", "たいぺい", "タイペイ"] },
  { key: "hawaii", aliases: ["hawaii", "honolulu", "ハワイ", "はわい", "ホノルル", "ほのるる"] }
];

function katakanaToHiragana(str) {
  return str.replace(/[\u30a1-\u30f6]/g, ch =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

function formatLocationDisplay(rawLocation) {
  const trimmed = (rawLocation || "").trim().replace(/\s+/g, " ");
  if (!trimmed) return "";

  if (/^[A-Za-z\s\-'.]+$/.test(trimmed)) {
    return trimmed
      .split(" ")
      .map(word =>
        word
          .split("-")
          .map(part => (part ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : ""))
          .join("-")
      )
      .join(" ");
  }

  return trimmed;
}

function normalizeLocationKey(rawLocation) {
  const trimmed = (rawLocation || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!trimmed) return "";

  const hira = katakanaToHiragana(trimmed);

  for (const group of CITY_ALIAS_GROUPS) {
    for (const alias of group.aliases) {
      const aliasLower = alias.toLowerCase();
      const aliasHira = katakanaToHiragana(aliasLower);
      if (
        trimmed === aliasLower ||
        hira === aliasHira ||
        trimmed.includes(aliasLower) ||
        hira.includes(aliasHira)
      ) {
        return group.key;
      }
    }
  }

  return hira;
}

function isSameCityArea(areaA, areaB) {
  const normA = normalizeLocationKey(areaA);
  const normB = normalizeLocationKey(areaB);
  if (!normA || !normB) return false;
  return normA === normB || normA.includes(normB) || normB.includes(normA);
}

// ===== 多言語辞書（日本語 / English） =====
// 表示言語の決め方：
//   1. 本人が「表示言語」で選んだ言語（端末に記憶。サインアウトしても消えない）
//   2. まだ選んでいなければ、スマホ・ブラウザの言語設定（日本語なら日本語、それ以外は英語）
const LANG_STORAGE_KEY = "hibi_lang";
const SUPPORTED_LANGS = ["ja", "en"];

function detectDeviceLang() {
  const list =
    Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language || navigator.userLanguage || ""];
  // 設定の上から順に見て、最初に見つかった対応言語を使う（例：韓国語→日本語の順なら日本語）
  for (const tag of list) {
    const base = String(tag || "").toLowerCase().split(/[-_]/)[0];
    if (SUPPORTED_LANGS.includes(base)) return base;
  }
  return "en";
}

function readSavedLangChoice() {
  try {
    const value = localStorage.getItem(LANG_STORAGE_KEY);
    return SUPPORTED_LANGS.includes(value) ? value : null;
  } catch (_err) {
    return null;
  }
}

function saveLangChoice(lang) {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch (_err) {
    // 保存領域が使えない環境では、その場の表示だけ切り替える
  }
}

let currentLang = readSavedLangChoice() || detectDeviceLang();
document.documentElement.lang = currentLang;

const I18N = {
  ja: {
    "header.register": "登録",
    "nav.home": "ホーム",
    "nav.gallery": "ギャラリー",
    "nav.matching": "撮影仲間マッチング",
    "nav.dm": "DM",
    "nav.profile": "プロフィール",
    "nav.settings": "設定",
    "nav.contact": "お問い合わせ",
    "nav.signup": "アカウント登録",
    "album.membersOnly": "メンバー限定",
    "album.privateShort": "保存用。ほかの人には見えません",
    "album.membersShort": "招待した人だけ。みんなで写真を追加できます",
    "album.publicShort": "会員みんなが検索・閲覧できます",
    "album.membersHint": "招待したメンバーだけが見られて、写真も追加できます。検索には出ません。",
    "album.visibilityLabel": "だれが見られるか",
    "album.sharedHeading": "招待されたアルバム",
    "album.ownerLabel": "作成者",
    "album.unknownMember": "メンバー",
    "album.membersBtn": "メンバー（{n}）",
    "album.youAreMember": "メンバーとして参加しています。写真を追加できます。",
    "album.leave": "アルバムから抜ける",
    "album.leaveConfirm": "もう一度押すと抜けます（追加した写真も外れます）",
    "album.toastVisibility": "公開範囲を「{v}」にしました",
    "album.toastAdded": "{n}枚の写真を追加しました",
    "album.toastLeft": "アルバムから抜けました",
    "album.membersTitle": "メンバー",
    "album.membersIntro": "一緒に行った人を@IDで招待すると、その人たちだけがこのアルバムを見て、写真を追加できます。",
    "album.membersPrivateNote": "いまは「自分だけ」なので、メンバーにも見えません。公開範囲を「メンバー限定」にすると見られるようになります。",
    "album.memberPh": "@ID（例：@hibi_tabi）",
    "album.inviteBtn": "招待",
    "album.done": "完了",
    "album.memberCount": "メンバー {n}/{max}人",
    "album.noMembers": "まだメンバーはいません。",
    "album.removeMember": "外す",
    "album.removeMemberConfirm": "もう一度押すと外します",
    "album.memberNotFound": "その@IDのアカウントが見つかりません",
    "album.memberIsYou": "自分は最初からメンバーです",
    "album.memberAlready": "すでにメンバーです",
    "album.memberLimit": "メンバーは{n}人までです",
    "album.toastMemberAdded": "{name}さんを招待しました",
    "album.addedBy": "{name}さんが追加",
    "notif.invitedToAlbum": "さんがあなたをアルバムに招待しました",
    "nav.albums": "アルバム",
    "album.subtitle": "旅行やおでかけの写真を1冊にまとめて保存。公開したアルバムは、場所やキーワードでみんなが探せます。",
    "album.tabExplore": "みんなのアルバム",
    "album.tabMine": "マイアルバム",
    "album.searchPh": "場所・タイトル・タグで検索（例：東京、京都、紅葉）",
    "album.newBtn": "＋ 新しいアルバム",
    "album.latestHeading": "新着の公開アルバム",
    "album.mineHeading": "自分のアルバム",
    "album.resultsFor": "「{q}」のアルバム",
    "album.loading": "読み込み中...",
    "album.loadFailed": "アルバムを読み込めませんでした。時間をおいてもう一度お試しください。",
    "album.needAccount": "アルバムを使うにはログインが必要です。",
    "album.mineEmpty": "まだアルバムがありません。「＋ 新しいアルバム」から旅行の写真をまとめてみましょう。",
    "album.exploreEmpty": "まだ公開されたアルバムがありません。",
    "album.searchEmpty": "一致する公開アルバムが見つかりませんでした。別の場所やキーワードで探してみてください。",
    "album.notFound": "このアルバムは見つかりません（削除されたか、非公開になっています）。",
    "album.photoCount": "{n}枚",
    "album.noPhotos": "写真がありません",
    "album.emptyOwn": "まだ写真がありません。「写真を追加」からまとめて追加できます。",
    "album.public": "公開",
    "album.private": "自分だけ",
    "album.publicHint": "ほかの会員が検索・閲覧できます。",
    "album.privateHint": "自分だけが見られます。公開するまでほかの人には表示されません。",
    "album.addPhotos": "写真を追加",
    "album.edit": "編集",
    "album.setCover": "カバーにする",
    "album.isCover": "カバー写真です",
    "album.deletePhoto": "この写真を削除",
    "album.newTitle": "新しいアルバム",
    "album.editTitle": "アルバムを編集",
    "album.create": "作成する",
    "album.save": "保存する",
    "album.delete": "アルバムを削除",
    "album.deleteConfirm": "もう一度押すと完全に削除します",
    "album.titleLabel": "タイトル",
    "album.titlePh": "例：冬の東京ひとり旅",
    "album.placeLabel": "場所",
    "album.placePh": "例：東京、浅草",
    "album.placeHint": "検索に使われます。市区町村くらいまでがおすすめです（住所や宿の名前は入れないでください）。",
    "album.startLabel": "いつから",
    "album.endLabel": "いつまで",
    "album.tagsLabel": "タグ（10個まで）",
    "album.tagsPh": "例：夜景, 下町, 冬",
    "album.descriptionLabel": "ひとこと",
    "album.descriptionPh": "旅の思い出や、おすすめの場所など",
    "album.photosLabel": "写真（まとめて選べます）",
    "album.addPhotosLabel": "写真を追加（まとめて選べます）",
    "album.photosHint": "位置情報などの埋め込み情報は、アップロード前にこの端末で取り除きます。アルバムの写真はギャラリーには表示されません。",
    "album.selectedCount": "{n}枚を選択中",
    "album.removeSelected": "選択を外す",
    "album.onlyImages": "アルバムに追加できるのは写真だけです（動画・RAWは除きました）",
    "album.tooManyFiles": "一度に追加できるのは{n}枚までです",
    "album.tooManyPhotos": "1冊のアルバムに入れられるのは{n}枚までです",
    "album.titleRequired": "タイトルを入力してください",
    "album.dateOrder": "「いつまで」は「いつから」より後の日付にしてください",
    "album.uploading": "アップロード中 {n}/{total}",
    "album.someFailed": "{n}枚の写真を追加できませんでした",
    "album.saveFailed": "保存できませんでした。時間をおいてもう一度お試しください。",
    "album.toastCreated": "アルバムを作成しました（{v}）",
    "album.toastSaved": "アルバムを保存しました",
    "album.toastCover": "カバー写真を変更しました",
    "album.toastPhotoDeleted": "写真を削除しました",
    "album.toastDeleted": "アルバムを削除しました",
    "common.back": "← 前のページへ戻る",
    "common.cancel": "キャンセル",
    "home.heroTitle": "ここは、写真好きな人たちの集まる場所。",
    "home.heroLead": "何気ない午後の光も、旅先の静かな風も。一枚のフィルムに閉じ込めるように、日々の記憶を分かち合う場所「日々 / HIBI」。",
    "home.philHeading": "日々を味わう、三つのこと",
    "home.card1Title": "日常の光を、フィルムのように残す",
    "home.card1Body": "派手な加工や数字の競争ではなく、シャッターを切った瞬間の空気感や温度をそのまま大切に保管できる静かなギャラリーです。写真も動画も、あなたのペースで綴れます。",
    "home.card2Title": "機材や設定のこだわりを分かち合う",
    "home.card2Body": "「どのカメラで、どんな焦点距離とF値、ISO感度で撮ったのか」。一枚の写真の背景にある撮影データやその時の状況を記録し、写真好き同士で学び合えます。",
    "home.card3Title": "同じ街でシャッターを切る仲間と出会う",
    "home.card3Body": "住んでいる地域から、近くのフォトグラファーやカメラ好きを地図上で見つけることができます。週末のフォトウォークや撮影スポットの情報交換をはじめましょう。",
    "home.ctaGallery": "みんなのギャラリーを見る",
    "home.ctaMatching": "近くの撮影仲間を探す",
    "signup.subtitle": "ギャラリー・マッチング・DMを見るにはアカウント登録が必要です",
    "signup.nameLabel": "プロフィール名",
    "signup.namePh": "例：ハルト",
    "signup.handleLabel": "ユーザーネーム（@ID）",
    "signup.handlePh": "例：haruto_film",
    "signup.handleRule": "※ 半角英数字とアンダースコア（_）のみ使用できます。他の人と同じIDは使えません。",
    "signup.emailLabel": "メールアドレス",
    "signup.emailPh": "example@hibi-photo.jp",
    "signup.pwLabel": "パスワード",
    "signup.pwPh": "大文字・小文字・記号を含む8文字以上",
    "signup.pwRule": "※ 大文字アルファベット（A-Z）、小文字アルファベット（a-z）、記号（!@#$%^&* など）をすべて含めてください。既に登録済みの名前・ユーザーネーム・メールアドレスは使用できません。",
    "signup.submit": "アカウントを作成する",
    "experience.title": "HIBIの楽しみ方を選ぶ",
    "experience.subtitle": "あなたに合う表示を選んでください。あとから設定でいつでも変更できます。",
    "experience.everydayTitle": "日々をゆっくり残す",
    "experience.everydayBody": "数字を気にせず、自分の記録として写真を楽しむ。",
    "experience.enthusiastTitle": "撮影を深く楽しむ",
    "experience.enthusiastBody": "機材や設定、撮影の工夫を見つけて共有する。",
    "experience.settingsTitle": "HIBIの楽しみ方",
    "experience.settingsDesc": "表示モードはいつでも変更できます。",
    "archive.title": "日々のアーカイブ",
    "archive.subtitle": "月ごと、時間帯、撮影場所から自分の記録を振り返れます。",
    "archive.groupLabel": "まとめ方",
    "archive.byMonth": "月ごと",
    "archive.byTime": "時間帯ごと",
    "archive.byLocation": "撮影場所ごと",
    "archive.byPlaceTime": "場所と時間帯",
    "archive.empty": "写真を投稿すると、ここに撮影記録が月ごとにまとまります。",
    "archive.lastYear": "去年の今日",
    "archive.sameHour": "同じ時間帯の「日々」",
    "archive.sameHourDesc": "別の日の、同じころに撮られた写真",
    "archive.bySeasonBest": "季節ごとのベスト",
    "spots.title": "周辺の人気撮影スポット",
    "spots.subtitle": "みんなが投稿した写真の撮影場所から、よく撮られているスポットを集めています。",
    "spots.empty": "この地域の撮影スポットはまだありません。撮影場所を入れて写真を投稿すると、ここに集まっていきます。",
    "spots.photos": "枚の写真",
    "spots.oftenAt": "によく撮られています",
    "spots.see": "写真を見る",
    "role.title": "撮りたい人・撮られたい人を探す",
    "role.tabModel": "人を撮りたい",
    "role.tabModelDesc": "被写体・モデルになってくれる人を探す",
    "role.tabPhotographer": "撮ってほしい",
    "role.tabPhotographerDesc": "人物写真を撮っている写真家を探す",
    "role.keywordPh": "キーワード（例：ポートレート、着物、作品撮り）※空欄でもOK",
    "role.nearOnly": "検索した地域の近くだけ",
    "role.hint": "プロフィールや投稿の言葉と、AIによる写真の分析（人物が写っているか・ポートレートか）から探します。",
    "role.empty": "条件に合う人はまだ見つかりませんでした。キーワードを変えるか、「検索した地域の近くだけ」を外してみてください。",
    "role.profileLabel": "撮影仲間マッチングでの希望",
    "role.wantsToShoot": "人を撮りたい（被写体・モデルを探している）",
    "role.wantsToBeShot": "撮ってほしい（被写体・モデルになりたい）",
    "role.profileHint": "チェックすると、マッチングの検索結果に出やすくなります。",
    "role.reasonWantsBeShot": "被写体になりたい",
    "role.reasonWantsShoot": "人物を撮りたい",
    "role.reasonBio": "プロフィールに「{kw}」",
    "role.reasonCaption": "投稿に「{kw}」",
    "role.reasonAiPortrait": "AI判定：ポートレート {n}枚",
    "role.reasonAiPeople": "AI判定：人物写真 {n}枚",
    "role.reasonAiSelf": "AI判定：セルフポートレート {n}枚",
    "role.reasonGenre": "テーマ：ポートレート {n}枚",
    "role.reasonKeyword": "「{kw}」に一致",
    "ai.settingsTitle": "写真のAI分析",
    "ai.settingsDesc": "新しい投稿は自動で分析されます。機能を入れる前に投稿された写真は、このボタンでまとめて分析できます（1回で最大10枚ずつ）。",
    "ai.backfillBtn": "過去の写真をAIで分析する",
    "ai.backfillRunning": "分析中です…（{done}枚完了）",
    "ai.backfillDone": "分析が終わりました（{done}枚）。",
    "ai.backfillMore": "{done}枚分析しました。残り{remaining}枚あります。もう一度押すと続きを分析します。",
    "ai.backfillFailed": "分析できませんでした。Edge Function とAPIキーの設定を確認してください。",
    "gear.title": "撮影データで探す",
    "gear.focal": "焦点距離",
    "gear.aperture": "F値",
    "gear.time": "時間帯・光",
    "gear.season": "季節",
    "gear.any": "指定なし",
    "gear.focalWide": "広角（〜28mm）",
    "gear.focalTele": "望遠（70mm〜）",
    "gear.apFast": "F2以下（よくボケる）",
    "gear.apMid": "F2.8〜F5.6",
    "gear.apDeep": "F8以上（くっきり）",
    "gear.timeMorning": "朝",
    "gear.timeDay": "昼",
    "gear.timeGolden": "マジックアワー（日没前）",
    "gear.timeBlue": "ブルーアワー（日の出前・日没後）",
    "gear.timeNight": "夜",
    "gear.spring": "春",
    "gear.summer": "夏",
    "gear.autumn": "秋",
    "gear.winter": "冬",
    "gear.clear": "条件をクリア",
    "gear.hint": "検索欄に「35mm」「F1.8」「ブルーアワー」と入力しても探せます。",
    "phrase.title": "この写真に合うことば",
    "phrase.refresh": "別の候補",
    "phrase.use": "説明文に使う",
    "crop.adjustBtn": "画角を調整する",
    "crop.title": "画角を選ぶ",
    "crop.reselect": "写真を選び直す",
    "crop.done": "決定",
    "crop.hint": "写真を見ながら、残したい形を選んでください。",
    "crop.standard": "標準",
    "crop.square": "スクエア",
    "crop.wide": "ワイド",
    "crop.portrait": "縦長",
    "crop.original": "そのまま",
    "crop.originalShort": "元の比率",
    "modal.showExifFields": "＋ カメラの設定も入力する（任意）",
    "modal.hideExifFields": "− カメラの設定を閉じる",
    "signup.errEmpty": "プロフィール名、ユーザーネーム、メールアドレス、パスワードをすべて入力してください。",
    "signup.errHandle": "ユーザーネームには半角英数字とアンダースコア（_）のみを入力してください。",
    "signup.errPw": "パスワードには大文字アルファベット・小文字アルファベット・記号をすべて含めてください。",
    "signup.errDupName": "このプロフィール名はすでに使われています。別の名前を入力してください。",
    "signup.errDupHandle": "このユーザーネーム（@ID）はすでに使われています。別のIDを入力してください。",
    "signup.errDupEmail": "このメールアドレスはすでに登録されています。",
    "signup.errDupPw": "このパスワードはすでに他のアカウントで使用されています。別のパスワードを設定してください。",
    "gallery.subtitle": "みんなの「日々」の記録 — 写真をタップすると撮影データが見られます",
    "gallery.searchPh": "アカウント名・@ID・カメラ名・場所・キーワードで検索...",
    "gallery.matchedUsersTitle": "一致したアカウント",
    "gallery.sortNewest": "新着順",
    "gallery.sortPopular": "いいねが多い順",
    "gallery.sortMine": "自分の投稿のみ",
    "gallery.empty": "表示できる投稿がありません。プロフィールから最初の1枚を投稿してみましょう。",
    "matching.subtitle": "地域を入力して、人気の撮影スポットや近くの撮影仲間を探しましょう",
    "matching.areaPh": "例：東京、渋谷、京都、大阪、Toronto、トロント...",
    "matching.searchBtn": "探す",
    "matching.mapWorld": "世界地図（Google Maps）— 地域を検索すると周辺へ移動します",
    "matching.titleDefault": "周辺のフォトグラファー",
    "matching.emptyPrompt": "地域名を入力して「探す」ボタンを押してください。",
    "dm.subtitle": "撮影仲間との個人メッセージ",
    "dm.backToList": "← 一覧",
    "dm.inputPh": "メッセージを入力...",
    "dm.sendBtn": "送信",
    "dm.read": "既読",
    "dm.emptyThreads": "メッセージ履歴はありません。",
    "dm.selectPrompt": "メッセージ相手を選択してください",
    "profile.toMyProfile": "自分のプロフィールへ",
    "profile.posts": "投稿",
    "profile.followers": "フォロワー",
    "profile.following": "フォロー中",
    "profile.editBtn": "プロフィール設定",
    "profile.postBtn": "投稿する",
    "profile.msgBtn": "メッセージを送る",
    "profile.follow": "フォローする",
    "profile.followingState": "フォロー中",
    "profile.myGallery": "マイフォトギャラリー",
    "profile.empty": "まだ投稿がありません。「投稿する」ボタンから写真や動画を追加してください。",
    "notif.title": "通知",
    "notif.markAllRead": "すべて既読にする",
    "notif.empty": "新しい通知はありません（フォローや投稿へのいいねが届くとここに表示されます）。",
    "notif.followedYou": "さんがあなたをフォローしました",
    "notif.likedYourPost": "さんがあなたの投稿にいいねしました",
    "notif.commentedOnYourPost": "さんがあなたの投稿にコメントしました",
    "notif.sentMessage": "さんからメッセージが届きました",
    "settings.subtitle": "アカウント管理とデータの初期化",
    "account.langTitle": "表示言語 / Language",
    "account.locationLabel": "住んでいる場所（撮影仲間マッチングに必須）",
    "account.locationDesc": "日本語・ひらがな・カタカナ・英語いずれの表記でも同じ都市として認識されます。",
    "account.locationPh": "例：東京、渋谷、京都、大阪、Toronto、トロント...",
    "account.sessionTitle": "アカウント管理",
    "account.signOutBtn": "サインアウト",
    "account.resetBtn": "保存データを初期化",
    "account.statusRegistered": "登録済みアカウント：",
    "account.statusGuest": "未登録（ゲスト状態）",
    "account.likedTitle": "今までいいねした投稿",
    "account.likedEmpty": "まだいいねした投稿はありません。",
    "contact.subtitle": "「日々 / HIBI」へのご質問・ご要望はこちら",
    "contact.nameLabel": "お名前",
    "contact.namePh": "山田 太郎",
    "contact.emailLabel": "メールアドレス",
    "contact.emailPh": "example@hibi-photo.jp",
    "contact.msgLabel": "お問い合わせ内容",
    "contact.msgPh": "ご自由にご記入ください",
    "contact.submit": "送信する",
    "contact.sent": "お問い合わせを受け付けました。ご連絡ありがとうございます。",
    "contact.failed": "送信できませんでした。時間をおいてもう一度お試しください。",
    "contact.invalid": "お名前・メールアドレス・お問い合わせ内容を正しく入力してください。",
    "contact.emailAuto": "返信はログイン中のアカウントのメールアドレスにお送りします。",
    "contact.loggedOut": "ログインが切れていたため、メールアドレスを入力してから送信してください。",
    "modal.editProfileTitle": "プロフィール設定",
    "modal.avatarLabel": "アイコン画像を変更（現像済みの写真であれば全形式対応）",
    "modal.avatarRatioLabel": "アイコンの画角",
    "modal.postRatioLabel": "写真の画角",
    "modal.genreLabel": "写真のテーマ",
    "modal.genreNone": "選択しない",
    "modal.nameLabel": "名前",
    "modal.handleLabel": "ユーザーネーム（@ID）",
    "modal.handlePh": "",
    "modal.bioLabel": "自己紹介文",
    "modal.saveProfile": "設定する",
    "modal.newPostTitle": "新しい日々を投稿する",
    "modal.editPostTitle": "投稿を編集する",
    "modal.mediaLabel": "カメラフォルダから現像済みの写真・動画を選択",
    "modal.captionLabel": "写真の説明文",
    "modal.captionPh": "どんな瞬間の写真ですか？",
    "modal.locationLabel": "どこで撮ったか（撮影場所）",
    "modal.locationPh": "例：東京都世田谷区の路地裏",
    "modal.cameraLabel": "使用カメラ",
    "modal.cameraPh": "例：Nikon FM2 / Z5II",
    "modal.focalLabel": "焦点距離",
    "modal.focalPh": "例：50mm",
    "modal.apertureLabel": "F値",
    "modal.aperturePh": "例：f/2.0",
    "modal.isoLabel": "ISO感度",
    "modal.isoPh": "例：ISO 400",
    "modal.situationLabel": "撮影状況・メモ",
    "modal.situationPh": "例：夕方17時頃、西日が差し込むタイミング",
    "modal.shootingNoteLabel": "撮影ノート（自分用のメモ）",
    "modal.shootingNotePh": "現像レシピや、その時に考えていたことを残す",
    "modal.captureDateLabel": "撮影日時（写真に記録がある場合は自動入力）",
    "modal.locationPrivacy": "正確なGPS座標は投稿されません。公開してよい地域名を入力してください。",
    "modal.submitPost": "投稿する",
    "modal.savePost": "保存する",
    "modal.postMenuTitle": "投稿メニュー",
    "modal.editPost": "編集する",
    "modal.deletePost": "投稿を削除する",
    "modal.commentTitle": "コメント",
    "modal.commentPh": "コメントを入力...",
    "modal.shareTitle": "投稿をシェアする",
    "modal.shareDesc": "送る方法・アプリを選択してください",
    "modal.exifChoiceTitle": "撮影情報の入力方法を選択",
    "modal.exifChoiceDesc": "写真に記録されたカメラや撮影設定をこの端末で読み取ります。埋め込み情報がある項目だけ入力します。GPS座標は読み込まず、公開されません。",
    "modal.extractAutoBtn": "写真から自動で情報を抜き取る",
    "modal.extractManualBtn": "自分で入力する",
    "share.line": "LINEで送る",
    "share.instagram": "Instagramでシェア",
    "share.email": "メールで送る",
    "share.copy": "リンクをコピーする",
    "share.x": "Xでポストする",
    "share.native": "その他のアプリで送る",
    "share.nativeTitle": "日々 / HIBI",
    "share.textOwn": "日々 / HIBI に写真を載せました。",
    "share.textOther": "{name}さんの一枚。日々 / HIBI で見つけました。",
    "share.hashtag": "#日々HIBI",
    "share.emailSubject": "日々 / HIBI の写真を送ります",
    "detail.tapProfile": "（タップでプロフィールへ）",
    "detail.location": "撮影場所",
    "detail.unset": "未設定",
    "detail.camera": "使用カメラ",
    "detail.focal": "焦点距離",
    "detail.aperture": "F値",
    "detail.iso": "ISO感度",
    "detail.situation": "撮影状況",
    "detail.shootingNote": "撮影ノート",
    "detail.genre": "テーマ",
    "detail.like": "いいね",
    "detail.liked": "いいね済み",
    "detail.comment": "コメント",
    "detail.share": "シェア",
    "toast.needSignup": "閲覧するにはアカウント作成が必要です",
    "toast.needLocation": "マッチングを使うにはプロフィール設定から住んでいる場所を登録してください",
    "toast.locationSaved": "住んでいる場所を保存しました",
    "toast.registered": "アカウントを作成しました",
    "toast.signedIn": "サインインしました",
    "toast.signedOut": "サインアウトしました",
    "toast.dataReset": "保存データを初期状態にリセットしました",
    "toast.storageFull": "画像容量が大きいため一部データは現在開いている画面のみ保持されます",
    "toast.liked": "いいねしました",
    "toast.unliked": "いいねを解除しました",
    "toast.notificationFailed": "通知を送信できませんでした。データベース権限を確認してください。",
    "toast.postPermissionDenied": "投稿できません。Supabaseで .sql の権限設定を実行し、ログイン状態を確認してください。",
    "toast.realtimeUnavailable": "リアルタイム更新に接続できません。SupabaseのRealtime設定をご確認ください。",
    "signup.confirmEmail": "確認メールを送信しました。メール内のリンクから登録を完了してください。",
    "toast.notifAllRead": "すべての通知を既読にしました",
    "toast.sharedLine": "LINEの共有画面を開きました",
    "toast.sharedInsta": "リンクをコピーしてInstagramを開きました",
    "toast.sharedEmail": "メール作成画面を開きました",
    "toast.sharedCopy": "投稿のリンクをコピーしました",
    "toast.sharedX": "Xの投稿画面を開きました",
    "toast.profileUpdated": "プロフィールを更新しました",
    "toast.invalidHandle": "ユーザーネームには半角英数字とアンダースコア（_）を入力してください。",
    "toast.duplicateHandle": "このユーザーネームはすでに他のユーザーに使われています。",
    "toast.selectMedia": "現像済みの写真または動画を選択してください",
    "toast.rawNotAllowed": "未現像のRAWデータは選択できません。現像済みの写真を選んでください。",
    "toast.imageOnlyForAvatar": "アイコンには現像済みの写真（画像ファイル）を選択してください。",
    "toast.posted": "プロフィールに投稿しました",
    "toast.edited": "投稿を編集しました",
    "toast.deleted": "投稿を削除しました",
    "toast.uploadFailed": "メディアのアップロードに失敗しました。Supabaseの設定をご確認ください。",
    "toast.exifExtracted": "写真から取得できる情報を入力欄へ反映しました",
    "toast.exifNotFound": "写真に埋め込まれた撮影情報が見つかりませんでした。手入力してください",
    "toast.preferenceSaveFailed": "表示設定を保存できませんでした。Supabaseの .sql を更新しているかご確認ください。",
    "toast.privateNoteFailed": "撮影ノートを保存できませんでした。Supabaseの .sql を更新しているかご確認ください。",
    "toast.feedbackPrompt": "コメント欄に感想を入力しました",
    "genre.snapshot": "スナップ",
    "genre.landscape": "風景",
    "genre.night": "夜景・星景",
    "genre.portrait": "ポートレート",
    "genre.film": "フィルム",
    "genre.street": "街の記録",
    "genre.other": "その他"
  },
  en: {
    "header.register": "Sign Up",
    "nav.home": "Home",
    "nav.gallery": "Gallery",
    "nav.matching": "Photo Partners",
    "nav.dm": "DM",
    "nav.profile": "Profile",
    "nav.settings": "Settings",
    "nav.contact": "Contact",
    "nav.signup": "Create Account",
    "album.membersOnly": "Members only",
    "album.privateShort": "Just for keeping. Nobody else can see it",
    "album.membersShort": "Only people you invite. Everyone can add photos",
    "album.publicShort": "All members can find and view it",
    "album.membersHint": "Only invited members can see it and add photos. It doesn't appear in search.",
    "album.visibilityLabel": "Who can see it",
    "album.sharedHeading": "Albums shared with you",
    "album.ownerLabel": "Creator",
    "album.unknownMember": "Member",
    "album.membersBtn": "Members ({n})",
    "album.youAreMember": "You're a member. You can add photos.",
    "album.leave": "Leave album",
    "album.leaveConfirm": "Press again to leave (your photos will be removed)",
    "album.toastVisibility": "Visibility set to “{v}”",
    "album.toastAdded": "Added {n} photos",
    "album.toastLeft": "You left the album",
    "album.membersTitle": "Members",
    "album.membersIntro": "Invite the people you travelled with by @ID. Only they can see this album and add photos.",
    "album.membersPrivateNote": "This album is set to “Only me”, so members can't see it yet. Switch to “Members only” to share it.",
    "album.memberPh": "@ID (e.g. @hibi_tabi)",
    "album.inviteBtn": "Invite",
    "album.done": "Done",
    "album.memberCount": "{n}/{max} members",
    "album.noMembers": "No members yet.",
    "album.removeMember": "Remove",
    "album.removeMemberConfirm": "Press again to remove",
    "album.memberNotFound": "No account with that @ID",
    "album.memberIsYou": "You're already in the album",
    "album.memberAlready": "Already a member",
    "album.memberLimit": "Up to {n} members",
    "album.toastMemberAdded": "Invited {name}",
    "album.addedBy": "Added by {name}",
    "notif.invitedToAlbum": " invited you to an album",
    "nav.albums": "Albums",
    "album.subtitle": "Keep a trip or day out together in one album. Public albums can be found by place or keyword.",
    "album.tabExplore": "Explore albums",
    "album.tabMine": "My albums",
    "album.searchPh": "Search by place, title or tag (e.g. Tokyo, Kyoto, autumn)",
    "album.newBtn": "+ New album",
    "album.latestHeading": "Latest public albums",
    "album.mineHeading": "Your albums",
    "album.resultsFor": "Albums for “{q}”",
    "album.loading": "Loading...",
    "album.loadFailed": "Couldn't load albums. Please try again later.",
    "album.needAccount": "Please sign in to use albums.",
    "album.mineEmpty": "No albums yet. Use “+ New album” to gather photos from a trip.",
    "album.exploreEmpty": "No public albums yet.",
    "album.searchEmpty": "No public albums matched. Try another place or keyword.",
    "album.notFound": "This album isn't available (it was deleted or made private).",
    "album.photoCount": "{n} photos",
    "album.noPhotos": "No photos",
    "album.emptyOwn": "No photos yet. Use “Add photos” to add several at once.",
    "album.public": "Public",
    "album.private": "Only me",
    "album.publicHint": "Other members can find and view it.",
    "album.privateHint": "Only you can see it until you make it public.",
    "album.addPhotos": "Add photos",
    "album.edit": "Edit",
    "album.setCover": "Set as cover",
    "album.isCover": "Cover photo",
    "album.deletePhoto": "Delete this photo",
    "album.newTitle": "New album",
    "album.editTitle": "Edit album",
    "album.create": "Create",
    "album.save": "Save",
    "album.delete": "Delete album",
    "album.deleteConfirm": "Press again to delete permanently",
    "album.titleLabel": "Title",
    "album.titlePh": "e.g. A winter trip to Tokyo",
    "album.placeLabel": "Place",
    "album.placePh": "e.g. Tokyo, Asakusa",
    "album.placeHint": "Used for search. A city or area is enough (please don't enter an address or hotel name).",
    "album.startLabel": "From",
    "album.endLabel": "To",
    "album.tagsLabel": "Tags (up to 10)",
    "album.tagsPh": "e.g. night view, old town, winter",
    "album.descriptionLabel": "Note",
    "album.descriptionPh": "Memories from the trip, favourite spots...",
    "album.photosLabel": "Photos (select several at once)",
    "album.addPhotosLabel": "Add photos (select several at once)",
    "album.photosHint": "Location and other embedded data are removed on this device before upload. Album photos don't appear in the gallery.",
    "album.selectedCount": "{n} selected",
    "album.removeSelected": "Remove",
    "album.onlyImages": "Only photos can be added to albums (videos and RAW files were skipped)",
    "album.tooManyFiles": "You can add up to {n} photos at a time",
    "album.tooManyPhotos": "An album can hold up to {n} photos",
    "album.titleRequired": "Please enter a title",
    "album.dateOrder": "“To” must be on or after “From”",
    "album.uploading": "Uploading {n}/{total}",
    "album.someFailed": "{n} photos couldn't be added",
    "album.saveFailed": "Couldn't save. Please try again later.",
    "album.toastCreated": "Album created ({v})",
    "album.toastSaved": "Album saved",
    "album.toastCover": "Cover photo updated",
    "album.toastPhotoDeleted": "Photo deleted",
    "album.toastDeleted": "Album deleted",
    "common.back": "← Back to Previous Page",
    "common.cancel": "Cancel",
    "home.heroTitle": "A quiet gathering place for photography lovers.",
    "home.heroLead": "Gentle afternoon light and calm winds on a journey. Share your everyday memories as if sealing them inside a single roll of film — HIBI.",
    "home.philHeading": "Three Ways to Savor Your Days",
    "home.card1Title": "Preserve everyday light like film",
    "home.card1Body": "Free from heavy edits or number competition, this calm gallery keeps the atmosphere and warmth of the moment you pressed the shutter. Share photos and videos at your own pace.",
    "home.card2Title": "Share your gear and camera settings",
    "home.card2Body": "Record which camera, focal length, aperture, and ISO you used, along with the story behind the shot, and learn together with fellow photography enthusiasts.",
    "home.card3Title": "Meet photographers shooting in your town",
    "home.card3Body": "Find nearby photographers and camera lovers on the map from your area. Start weekend photowalks and exchange local shooting spots.",
    "home.ctaGallery": "Explore Everyone's Gallery",
    "home.ctaMatching": "Find Nearby Photo Partners",
    "signup.subtitle": "An account is required to view Gallery, Matching, and DM",
    "signup.nameLabel": "Profile Name",
    "signup.namePh": "e.g. Haruto",
    "signup.handleLabel": "Username (@ID)",
    "signup.handlePh": "e.g. haruto_film",
    "signup.handleRule": "* Letters, numbers, and underscores (_) only. Duplicate usernames are not allowed.",
    "signup.emailLabel": "Email Address",
    "signup.emailPh": "example@hibi-photo.jp",
    "signup.pwLabel": "Password",
    "signup.pwPh": "Uppercase, lowercase & symbol",
    "signup.pwRule": "* Must include uppercase letters (A-Z), lowercase letters (a-z), and symbols (!@#$%^&*, etc.). Duplicate names, usernames, or emails are not allowed.",
    "signup.submit": "Create Account",
    "experience.title": "Choose how you enjoy HIBI",
    "experience.subtitle": "Pick the view that feels right. You can change it anytime in Settings.",
    "experience.everydayTitle": "Keep your days, quietly",
    "experience.everydayBody": "Enjoy photos as a personal record, without focusing on numbers.",
    "experience.enthusiastTitle": "Explore photography",
    "experience.enthusiastBody": "Discover and share gear, settings, and the craft behind each shot.",
    "experience.settingsTitle": "How you enjoy HIBI",
    "experience.settingsDesc": "You can change the display mode anytime.",
    "archive.title": "Your photo journal",
    "archive.subtitle": "Look back through your photos by month, time of day, or place.",
    "archive.groupLabel": "Group by",
    "archive.byMonth": "Month",
    "archive.byTime": "Time of day",
    "archive.byLocation": "Location",
    "archive.byPlaceTime": "Place and time",
    "archive.empty": "Your photo records will be organized here as you post.",
    "archive.lastYear": "On this day last year",
    "archive.sameHour": "Moments from around this time",
    "archive.sameHourDesc": "Photos taken around the same time on other days",
    "archive.bySeasonBest": "Best of each season",
    "spots.title": "Popular photo spots nearby",
    "spots.subtitle": "Spots gathered from where everyone's photos were taken.",
    "spots.empty": "No photo spots in this area yet. Post photos with a location and they will appear here.",
    "spots.photos": " photos",
    "spots.oftenAt": " is the popular time",
    "spots.see": "See photos",
    "role.title": "Find people to photograph, or be photographed",
    "role.tabModel": "I want to photograph people",
    "role.tabModelDesc": "Find people open to being a subject or model",
    "role.tabPhotographer": "I want to be photographed",
    "role.tabPhotographerDesc": "Find photographers who shoot people",
    "role.keywordPh": "Keyword (e.g. portrait, kimono, editorial) — optional",
    "role.nearOnly": "Only near the searched area",
    "role.hint": "Matches come from words in profiles and posts, plus AI analysis of photos (people in the frame, portraits).",
    "role.empty": "No one matched yet. Try another keyword or turn off \"Only near the searched area\".",
    "role.profileLabel": "Matching preferences",
    "role.wantsToShoot": "I want to photograph people (looking for models)",
    "role.wantsToBeShot": "I want to be photographed (open to modeling)",
    "role.profileHint": "Checking these makes you easier to find in matching.",
    "role.reasonWantsBeShot": "Open to modeling",
    "role.reasonWantsShoot": "Wants to shoot people",
    "role.reasonBio": "Profile mentions \"{kw}\"",
    "role.reasonCaption": "Post mentions \"{kw}\"",
    "role.reasonAiPortrait": "AI: {n} portraits",
    "role.reasonAiPeople": "AI: {n} photos with people",
    "role.reasonAiSelf": "AI: {n} self-portraits",
    "role.reasonGenre": "Theme: {n} portraits",
    "role.reasonKeyword": "Matches \"{kw}\"",
    "ai.settingsTitle": "AI photo analysis",
    "ai.settingsDesc": "New posts are analyzed automatically. Photos posted before this feature can be analyzed here (up to 10 per run).",
    "ai.backfillBtn": "Analyze earlier photos with AI",
    "ai.backfillRunning": "Analyzing… ({done} done)",
    "ai.backfillDone": "Finished analyzing ({done} photos).",
    "ai.backfillMore": "Analyzed {done}. {remaining} left — press again to continue.",
    "ai.backfillFailed": "Could not analyze. Check the Edge Function and API key settings.",
    "gear.title": "Search by shooting data",
    "gear.focal": "Focal length",
    "gear.aperture": "Aperture",
    "gear.time": "Time & light",
    "gear.season": "Season",
    "gear.any": "Any",
    "gear.focalWide": "Wide (up to 28mm)",
    "gear.focalTele": "Telephoto (70mm+)",
    "gear.apFast": "f/2 or wider (soft background)",
    "gear.apMid": "f/2.8 to f/5.6",
    "gear.apDeep": "f/8 or narrower (sharp)",
    "gear.timeMorning": "Morning",
    "gear.timeDay": "Daytime",
    "gear.timeGolden": "Golden hour (before sunset)",
    "gear.timeBlue": "Blue hour (before sunrise / after sunset)",
    "gear.timeNight": "Night",
    "gear.spring": "Spring",
    "gear.summer": "Summer",
    "gear.autumn": "Autumn",
    "gear.winter": "Winter",
    "gear.clear": "Clear filters",
    "gear.hint": "You can also type \"35mm\", \"F1.8\" or \"blue hour\" in the search box.",
    "phrase.title": "Words for this photo",
    "phrase.refresh": "More ideas",
    "phrase.use": "Use as caption",
    "crop.adjustBtn": "Adjust framing",
    "crop.title": "Choose a frame",
    "crop.reselect": "Choose another",
    "crop.done": "Done",
    "crop.hint": "Look at your photo and pick the shape you want to keep.",
    "crop.standard": "Standard",
    "crop.square": "Square",
    "crop.wide": "Wide",
    "crop.portrait": "Portrait",
    "crop.original": "As is",
    "crop.originalShort": "Original",
    "modal.showExifFields": "+ Add camera settings (optional)",
    "modal.hideExifFields": "− Hide camera settings",
    "signup.errEmpty": "Please enter your profile name, username, email address, and password.",
    "signup.errHandle": "Username must contain only letters, numbers, or underscores (_).",
    "signup.errPw": "Password must contain uppercase letters, lowercase letters, and at least one symbol.",
    "signup.errDupName": "This profile name is already taken. Please choose another.",
    "signup.errDupHandle": "This username (@ID) is already taken. Please choose another.",
    "signup.errDupEmail": "This email address is already registered.",
    "signup.errDupPw": "This password is already used by another account. Please choose a different password.",
    "gallery.subtitle": "Everyone's everyday moments — Tap a photo to inspect camera settings",
    "gallery.searchPh": "Search accounts, @ID, camera, location, or keyword...",
    "gallery.matchedUsersTitle": "Matching Accounts",
    "gallery.sortNewest": "Newest First",
    "gallery.sortPopular": "Most Liked",
    "gallery.sortMine": "My Posts Only",
    "gallery.empty": "No posts found. Share your first shot from your Profile page.",
    "matching.subtitle": "Enter an area to find popular photo spots and photography partners nearby",
    "matching.areaPh": "e.g. Tokyo, Shibuya, Kyoto, Osaka, Toronto...",
    "matching.searchBtn": "Search",
    "matching.mapWorld": "World Map (Google Maps) — Search a region to zoom in",
    "matching.titleDefault": "Photographers Nearby",
    "matching.emptyPrompt": "Enter an area name and press Search.",
    "dm.subtitle": "Direct messages with photography partners",
    "dm.backToList": "← Chats",
    "dm.inputPh": "Write a message...",
    "dm.sendBtn": "Send",
    "dm.read": "Read",
    "dm.emptyThreads": "No message history yet.",
    "dm.selectPrompt": "Select a conversation",
    "profile.toMyProfile": "My Profile",
    "profile.posts": "Posts",
    "profile.followers": "Followers",
    "profile.following": "Following",
    "profile.editBtn": "Edit Profile",
    "profile.postBtn": "New Post",
    "profile.msgBtn": "Send Message",
    "profile.follow": "Follow",
    "profile.followingState": "Following",
    "profile.myGallery": "My Photo Gallery",
    "profile.empty": "No posts yet. Tap 'New Post' to upload a photo or video.",
    "notif.title": "Notifications",
    "notif.markAllRead": "Mark all read",
    "notif.empty": "No notifications yet. Follows and likes on your posts will appear here.",
    "notif.followedYou": " followed you",
    "notif.likedYourPost": " liked your post",
    "notif.commentedOnYourPost": " commented on your post",
    "notif.sentMessage": " sent you a message",
    "settings.subtitle": "Manage your account session and saved data",
    "account.langTitle": "Display Language",
    "account.locationLabel": "Your Location (Required for Photo Partner Matching)",
    "account.locationDesc": "Japanese, Hiragana, Katakana, and English spellings for the same city are matched automatically.",
    "account.locationPh": "e.g. Tokyo, Shibuya, Kyoto, Osaka, Toronto...",
    "account.sessionTitle": "Account Management",
    "account.signOutBtn": "Sign Out",
    "account.resetBtn": "Reset Saved Data",
    "account.statusRegistered": "Signed in as: ",
    "account.statusGuest": "Not signed in (Guest)",
    "account.likedTitle": "Posts You Liked",
    "account.likedEmpty": "You haven't liked any posts yet.",
    "contact.subtitle": "Questions or feedback about HIBI",
    "contact.nameLabel": "Name",
    "contact.namePh": "Taro Yamada",
    "contact.emailLabel": "Email Address",
    "contact.emailPh": "example@hibi-photo.jp",
    "contact.msgLabel": "Message",
    "contact.msgPh": "Write your message here",
    "contact.submit": "Send Message",
    "contact.sent": "Your inquiry has been received. Thank you for reaching out.",
    "contact.failed": "We couldn't send your message. Please try again later.",
    "contact.invalid": "Please fill in your name, email address and message correctly.",
    "contact.emailAuto": "We'll reply to the email address of the account you're signed in with.",
    "contact.loggedOut": "Your session has ended. Please enter your email address and send again.",
    "modal.editProfileTitle": "Edit Profile",
    "modal.avatarLabel": "Change Profile Icon (Any developed photo format)",
    "modal.avatarRatioLabel": "Icon Aspect Ratio",
    "modal.postRatioLabel": "Photo Aspect Ratio",
    "modal.genreLabel": "Photo theme",
    "modal.genreNone": "Not selected",
    "modal.nameLabel": "Name",
    "modal.handleLabel": "Username (@ID)",
    "modal.handlePh": "",
    "modal.bioLabel": "Bio",
    "modal.saveProfile": "Save Changes",
    "modal.newPostTitle": "Post a New Moment",
    "modal.editPostTitle": "Edit Post",
    "modal.mediaLabel": "Select Developed Photo or Video from Camera Folder",
    "modal.captionLabel": "Caption",
    "modal.captionPh": "Tell the story behind this moment...",
    "modal.locationLabel": "Location Taken",
    "modal.locationPh": "e.g. Backstreet in Setagaya, Tokyo",
    "modal.cameraLabel": "Camera",
    "modal.cameraPh": "e.g. Nikon FM2 / Z5II",
    "modal.focalLabel": "Focal Length",
    "modal.focalPh": "e.g. 50mm",
    "modal.apertureLabel": "Aperture",
    "modal.aperturePh": "e.g. f/2.0",
    "modal.isoLabel": "ISO",
    "modal.isoPh": "e.g. ISO 400",
    "modal.situationLabel": "Shooting Conditions / Notes",
    "modal.situationPh": "e.g. Around 5 PM with warm golden-hour backlight",
    "modal.shootingNoteLabel": "Shooting notes (private journal)",
    "modal.shootingNotePh": "Save your editing recipe or what you were thinking at the time",
    "modal.captureDateLabel": "Date and time taken (filled from photo metadata when available)",
    "modal.locationPrivacy": "Exact GPS coordinates are never posted. Enter a place name you are comfortable sharing.",
    "modal.submitPost": "Post",
    "modal.savePost": "Save",
    "modal.postMenuTitle": "Post Options",
    "modal.editPost": "Edit Post",
    "modal.deletePost": "Delete Post",
    "modal.commentTitle": "Comments",
    "modal.commentPh": "Add a comment...",
    "modal.shareTitle": "Share This Post",
    "modal.shareDesc": "Choose how or where you want to send it",
    "modal.exifChoiceTitle": "Choose Shooting Info Input",
    "modal.exifChoiceDesc": "Read camera and exposure settings embedded in this photo on this device. Only fields with embedded data are filled. GPS coordinates are not read or shared.",
    "modal.extractAutoBtn": "Extract Info Automatically",
    "modal.extractManualBtn": "Enter Manually",
    "share.line": "Send via LINE",
    "share.instagram": "Share on Instagram",
    "share.email": "Send via Email",
    "share.copy": "Copy Link",
    "share.x": "Post on X",
    "share.native": "Share via other apps",
    "share.nativeTitle": "HIBI",
    "share.textOwn": "I posted a new photo on HIBI.",
    "share.textOther": "A shot by {name}, found on HIBI.",
    "share.hashtag": "#日々HIBI",
    "share.emailSubject": "A photo from HIBI",
    "detail.tapProfile": " (Tap to view profile)",
    "detail.location": "Location",
    "detail.unset": "Not set",
    "detail.camera": "Camera",
    "detail.focal": "Focal Length",
    "detail.aperture": "Aperture",
    "detail.iso": "ISO",
    "detail.situation": "Shooting Notes",
    "detail.shootingNote": "Photo Journal",
    "detail.genre": "Theme",
    "detail.like": "Like",
    "detail.liked": "Liked",
    "detail.comment": "Comment",
    "detail.share": "Share",
    "toast.needSignup": "Please create an account to view this page",
    "toast.needLocation": "Please set your location in Profile Settings before using Matching",
    "toast.locationSaved": "Your location has been saved",
    "toast.registered": "Account created successfully",
    "toast.signedIn": "Signed in",
    "toast.signedOut": "Signed out",
    "toast.dataReset": "Saved data has been reset",
    "toast.storageFull": "Media file is large; kept in active session memory",
    "toast.liked": "Liked post",
    "toast.unliked": "Like removed",
    "toast.notificationFailed": "Could not send the notification. Check the database permissions.",
    "toast.postPermissionDenied": "Could not create the post. Apply the .sql permissions in Supabase and verify your session.",
    "toast.realtimeUnavailable": "Live updates are unavailable. Check the Supabase Realtime configuration.",
    "signup.confirmEmail": "Confirmation email sent. Follow its link to finish signing up.",
    "toast.notifAllRead": "All notifications marked as read",
    "toast.sharedLine": "Opened LINE share screen",
    "toast.sharedInsta": "Link copied & opened Instagram",
    "toast.sharedEmail": "Opened email composer",
    "toast.sharedCopy": "Post link copied to clipboard",
    "toast.sharedX": "Opened the X post composer",
    "toast.profileUpdated": "Profile updated",
    "toast.invalidHandle": "Please use letters, numbers, or underscores (_) for your username.",
    "toast.duplicateHandle": "This username is already taken by another user.",
    "toast.selectMedia": "Please select a developed photo or video",
    "toast.rawNotAllowed": "Undeveloped RAW files cannot be uploaded. Please select a developed photo.",
    "toast.imageOnlyForAvatar": "Please select a developed image file for your profile icon.",
    "toast.posted": "Posted to your profile",
    "toast.edited": "Post updated",
    "toast.deleted": "Post deleted",
    "toast.uploadFailed": "Failed to upload media. Please check your Supabase settings.",
    "toast.exifExtracted": "Extracted available info from the photo",
    "toast.exifNotFound": "No embedded shooting info found in the photo. Please enter manually",
    "toast.preferenceSaveFailed": "Could not save your display preference. Please make sure the Supabase .sql changes are applied.",
    "toast.privateNoteFailed": "Could not save your private photo journal. Please make sure the Supabase .sql changes are applied.",
    "toast.feedbackPrompt": "A feedback prompt has been added to the comment field",
    "genre.snapshot": "Snapshot",
    "genre.landscape": "Landscape",
    "genre.night": "Night / Astrophotography",
    "genre.portrait": "Portrait",
    "genre.film": "Film",
    "genre.street": "Street",
    "genre.other": "Other"
  }
};

function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || I18N.ja[key] || key;
}

// ===== 状態管理 =====
const STORAGE_KEY = "hibi_app_state_v5";

const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
      <rect width="200" height="200" fill="#eceae3"/>
      <circle cx="100" cy="78" r="34" fill="#a8a69e"/>
      <path d="M36 184 C36 142, 164 142, 164 184" fill="#a8a69e"/>
    </svg>`
  );

let isRegistered = false;
let registeredAccounts = [];

let currentUser = {
  id: "me",
  name: "ゲスト",
  handle: "",
  email: "",
  area: "",
  avatar: DEFAULT_AVATAR,
  avatarRatio: "1/1",
  bio: "",
  experienceMode: "",
  followers: 0,
  following: 0,
  followerIds: [],
  followingIds: []
};

let users = { me: currentUser };
let posts = [];
let notifications = [];
let dmThreads = {};
let activeDmUserId = null;
let viewedProfileUserId = "me";
let selectedOptionPostId = null;
let activeCommentPostId = null;
let activeSharePostId = null;
let activeDetailPostId = null;
let activeAlbumId = null;
let lastMemberPage = null;
let uploadedMediaData = null;
let uploadedMediaType = "image";
let uploadedMediaFile = null;
let uploadedAvatarData = null;
let uploadedAvatarFile = null;
let currentPageName = "home";
let pageHistory = ["home"];
let isHandlingPopState = false;
let realtimeChannel = null;

function isCurrentUserOwner(postUserId) {
  return postUserId === "me" || (currentUser.id !== "me" && postUserId === currentUser.id);
}

function saveStateToStorage() {
  try {
    // 端末に残す情報は最小限にする：パスワード・メールアドレス・DM・通知は保存しない
    // （共用のパソコンやスマホで他の人に見られないように。ログイン後はサーバーから読み直す）
    const { email: _email, ...currentUserWithoutEmail } = currentUser;
    // Supabase を使わない試用モードだけは、端末内のアカウント確認にメールアドレスを使う
    const keepEmail = !supabaseClient;
    const payload = {
      registeredAccounts: registeredAccounts.map(({ password: _password, ...account }) => account),
      currentUser: keepEmail ? currentUser : currentUserWithoutEmail,
      users: Object.fromEntries(
        Object.entries(users).map(([id, user]) => {
          if (!user || typeof user !== "object") return [id, user];
          const { email: _userEmail, ...rest } = user;
          return [id, rest];
        })
      ),
      posts: posts.map(post => ({ ...post, shootingNote: "" })),
      activeDmUserId,
      currentPageName,
      viewedProfileUserId,
      activeDetailPostId,
      lastMemberPage
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (_err) {
    showToast(t("toast.storageFull"));
  }
}

// サインアウト時に、DM・通知・閲覧中の情報などをこの端末から消す（共用端末で次の人に見えないように）
function clearPrivateLocalData() {
  notifications = [];
  dmThreads = {};
  activeDmUserId = null;
  activeDetailPostId = null;
  activeCommentPostId = null;
  activeSharePostId = null;
  viewedProfileUserId = "me";
  if (supabaseClient) registeredAccounts = [];
  try {
    localStorage.removeItem(STORAGE_KEY);
    // 以前のバージョンが残した古い保存データも消す
    Object.keys(localStorage)
      .filter(key => /^hibi_app_state_v\d+$/.test(key))
      .forEach(key => localStorage.removeItem(key));
  } catch (_err) {
    // 保存領域が使えない環境では何もしない
  }
}

function applyExperienceMode() {
  const mode = currentUser.experienceMode === "enthusiast" ? "enthusiast" : "everyday";
  document.body.classList.toggle("mode-everyday", mode === "everyday");
  document.body.classList.toggle("mode-enthusiast", mode === "enthusiast");
  if (mode === "everyday" && document.getElementById("gallerySortSelect")?.value === "popular") {
    document.getElementById("gallerySortSelect").value = "newest";
  }
  document.querySelectorAll('input[name="experienceMode"]').forEach(input => {
    input.checked = input.value === mode;
  });
}

function loadStateFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    // 以前のバージョンが端末に残した保存データ（パスワードやDMを含むことがある）を消す
    Object.keys(localStorage)
      .filter(key => /^hibi_app_state_v\d+$/.test(key) && key !== STORAGE_KEY)
      .forEach(key => localStorage.removeItem(key));
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved) return;
    const hadSensitiveData =
      !!saved.dmThreads ||
      !!saved.notifications ||
      (Array.isArray(saved.registeredAccounts) && saved.registeredAccounts.some(account => account && account.password));
    if (hadSensitiveData) {
      // 古い形式で保存されたパスワード・DM・通知を、すぐに保存し直して端末から消す
      setTimeout(saveStateToStorage, 0);
    }

    // 以前のバージョンは言語を全体の保存データに入れていた（初期値が日本語だったので、
    // 「en」は本人が選んだもの）。まだ新しい保存先に選択がなければ引き継ぐ。
    if (!readSavedLangChoice() && saved.currentLang === "en") {
      saveLangChoice("en");
      currentLang = "en";
    }
    if (Array.isArray(saved.registeredAccounts)) registeredAccounts = saved.registeredAccounts;
    if (saved.currentUser) {
      currentUser = {
        ...currentUser,
        ...saved.currentUser,
        followerIds: Array.isArray(saved.currentUser.followerIds) ? saved.currentUser.followerIds : [],
        followingIds: Array.isArray(saved.currentUser.followingIds) ? saved.currentUser.followingIds : []
      };
    }
    if (saved.users) {
      users = { ...saved.users, me: currentUser };
    } else {
      users = { me: currentUser };
    }
    if (Array.isArray(saved.posts)) posts = saved.posts;
    // DM・通知はログイン後にサーバーから読み込む（端末に保存されたものは使わない）
    if (!supabaseClient && Array.isArray(saved.notifications)) notifications = saved.notifications;
    if (!supabaseClient && saved.dmThreads && typeof saved.dmThreads === "object") dmThreads = saved.dmThreads;
    if (saved.activeDmUserId) activeDmUserId = saved.activeDmUserId;
    if (typeof saved.currentPageName === "string" && VALID_PAGES.includes(saved.currentPageName)) {
      currentPageName = saved.currentPageName;
    }
    if (typeof saved.viewedProfileUserId === "string") {
      viewedProfileUserId = saved.viewedProfileUserId;
    }
    if (saved.activeDetailPostId != null) activeDetailPostId = saved.activeDetailPostId;
    if (typeof saved.lastMemberPage === "string" && VALID_PAGES.includes(saved.lastMemberPage)) {
      lastMemberPage = saved.lastMemberPage;
    }
  } catch (_err) {
    // 破損データ時は初期状態で継続
  }
}

// ===== リアルタイム通知・フォロー・DM同期 =====
function setupRealtimeSubscriptions() {
  if (!supabaseClient || !isRegistered || currentUser.id === "me") return;
  if (realtimeChannel) {
    supabaseClient.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }

  realtimeChannel = supabaseClient
    .channel(`hibi-realtime-${currentUser.id}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `recipient_user_id=eq.${currentUser.id}`
      },
      async (payload) => {
        const row = payload.new;
        await fetchAllProfiles();
        const actor = users[row.actor_user_id];
        const actorName = actor?.name || (currentLang === "en" ? "Someone" : "他のユーザー");
        const actorAvatar = actor?.avatar || DEFAULT_AVATAR;

        const exists = notifications.some(n => String(n.dbId || n.id) === String(row.id));
        if (!exists) {
          notifications.unshift({
            id: row.id,
            dbId: row.id,
            type: row.type || "like",
            actorId: row.actor_user_id,
            actorName,
            actorAvatar,
            postId: row.post_id,
            postThumb: row.post_thumb || null,
            createdAt: new Date(row.created_at || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            read: !!row.read
          });
          updateNotificationBadges();
          saveStateToStorage();
          if (currentPageName === "profile") {
            renderNotifications();
          }
          const actionKey = {
            follow: "notif.followedYou",
            comment: "notif.commentedOnYourPost",
            message: "notif.sentMessage",
      album_invite: "notif.invitedToAlbum"
          }[row.type] || "notif.likedYourPost";
          const msg = `${actorName}${t(actionKey)}`;
          showToast(msg);
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "direct_messages"
      },
      async (payload) => {
        const row = payload.new || payload.old;
        if (!row) return;
        if (row.recipient_id !== currentUser.id && row.sender_id !== currentUser.id) return;
        await fetchDirectMessages();
        if (currentPageName === "dm") {
          renderDmPage();
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "post_comments"
      },
      async (payload) => {
        const row = payload.new || payload.old;
        if (!row) return;
        const post = posts.find(p => String(p.id) === String(row.post_id));
        if (!post || !isCurrentUserOwner(post.userId)) return;
        await fetchAllPosts();
        if (currentPageName === "profile") renderProfile();
        if (currentPageName === "gallery") renderGallery();
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "posts"
      },
      async () => {
        await fetchAllPosts();
        if (currentPageName === "gallery") renderGallery();
        if (currentPageName === "profile") renderProfile();
      }
    )
    .subscribe((status, error) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.error("HIBI realtime subscription failed:", error || status);
        showToast(t("toast.realtimeUnavailable"));
      }
    });
}

async function fetchNotificationsFromSupabase() {
  if (!supabaseClient || !isRegistered || currentUser.id === "me") return;
  const { data, error } = await supabaseClient
    .from("notifications")
    .select("*")
    .eq("recipient_user_id", currentUser.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Failed to load notifications:", error);
    if (currentPageName === "profile") showToast(error.message);
    return;
  }
  if (!data) return;

  notifications = data.map(row => {
    const actor = users[row.actor_user_id];
    return {
      id: row.id,
      dbId: row.id,
      type: row.type || "like",
      actorId: row.actor_user_id,
      actorName: actor?.name || (currentLang === "en" ? "Someone" : "他のユーザー"),
      actorAvatar: actor?.avatar || DEFAULT_AVATAR,
      postId: row.post_id,
      postThumb: row.post_thumb || null,
      createdAt: new Date(row.created_at || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      read: !!row.read
    };
  });
  updateNotificationBadges();
  saveStateToStorage();
}

async function fetchFollowsFromSupabase() {
  if (!supabaseClient || !isRegistered || currentUser.id === "me") return;
  const { data, error } = await supabaseClient.from("follows").select("*");
  if (error) {
    console.error("Failed to load follows:", error);
    return;
  }
  if (!data) return;

  const followerIds = data.filter(r => r.following_id === currentUser.id).map(r => r.follower_id);
  const followingIds = data.filter(r => r.follower_id === currentUser.id).map(r => r.following_id);

  currentUser.followerIds = followerIds;
  currentUser.followingIds = followingIds;
  currentUser.followers = followerIds.length;
  currentUser.following = followingIds.length;
  users[currentUser.id] = currentUser;

  Object.values(users).forEach(u => {
    if (!u || u.id === "me") return;
    u.isFollowing = followingIds.includes(u.id);
    u.followerIds = data.filter(r => r.following_id === u.id).map(r => r.follower_id);
    u.followingIds = data.filter(r => r.follower_id === u.id).map(r => r.following_id);
    u.followers = u.followerIds.length;
    u.following = u.followingIds.length;
  });
}

async function fetchDirectMessages() {
  if (!supabaseClient || !isRegistered || currentUser.id === "me") return;
  const { data, error } = await supabaseClient
    .from("direct_messages")
    .select("*")
    .or(`sender_id.eq.${currentUser.id},recipient_id.eq.${currentUser.id}`)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Failed to load direct messages:", error);
    if (currentPageName === "dm") showToast(error.message);
    return;
  }
  if (!data) return;

  const nextThreads = { ...dmThreads };
  data.forEach(row => {
    const isMine = row.sender_id === currentUser.id;
    const partnerId = isMine ? row.recipient_id : row.sender_id;
    if (!nextThreads[partnerId]) nextThreads[partnerId] = [];
    const existingIdx = nextThreads[partnerId].findIndex(m => m.dbId === row.id);
    const msgObj = {
      dbId: row.id,
      sender: isMine ? "mine" : "theirs",
      text: row.body,
      isRead: !!row.is_read
    };
    if (existingIdx >= 0) {
      nextThreads[partnerId][existingIdx] = msgObj;
    } else {
      nextThreads[partnerId].push(msgObj);
    }
  });
  dmThreads = nextThreads;
  saveStateToStorage();
}

async function markThreadMessagesAsRead(partnerId) {
  if (!partnerId || !dmThreads[partnerId]) return;
  let changed = false;
  dmThreads[partnerId].forEach(m => {
    if (m.sender === "theirs" && !m.isRead) {
      m.isRead = true;
      changed = true;
    }
  });
  if (changed) saveStateToStorage();

  if (supabaseClient && isRegistered && currentUser.id !== "me") {
    const { error } = await supabaseClient
      .from("direct_messages")
      .update({ is_read: true })
      .eq("sender_id", partnerId)
      .eq("recipient_id", currentUser.id)
      .eq("is_read", false);
    if (error) {
      console.error("Failed to mark direct messages as read:", error);
      showToast(error.message);
    }
  }
}

// ===== Supabase 連携 =====
async function initSupabaseSession() {
  if (!supabaseClient) return;

  await fetchAllProfiles();

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session?.user) {
    await applyAuthenticatedUser(session.user);
  } else {
    isRegistered = false;
    syncAuthUiState();
  }

  supabaseClient.auth.onAuthStateChange(async (_event, nextSession) => {
    if (nextSession?.user) {
      await applyAuthenticatedUser(nextSession.user);
    } else {
      if (realtimeChannel) {
        supabaseClient.removeChannel(realtimeChannel);
        realtimeChannel = null;
      }
      isRegistered = false;
      currentUser = {
        id: "me",
        name: currentLang === "en" ? "Guest" : "ゲスト",
        handle: "",
        email: "",
        area: "",
        avatar: DEFAULT_AVATAR,
        avatarRatio: "1/1",
        bio: "",
        followers: 0,
        following: 0,
        followerIds: [],
        followingIds: []
      };
      users = { me: currentUser };
      posts = [];
      clearPrivateLocalData();
      syncAuthUiState();
      renderProfile();
    }
  });
}

async function applyAuthenticatedUser(authUser) {
  isRegistered = true;

  const { data: profileRow } = await supabaseClient
    .from("profiles")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle();

  currentUser = {
    id: authUser.id,
    name: profileRow?.name || authUser.user_metadata?.name || "HIBI Member",
    handle: profileRow?.handle || authUser.user_metadata?.handle || "",
    email: authUser.email || "",
    area: profileRow?.area || "",
    bio: profileRow?.bio || "",
    experienceMode: profileRow?.experience_mode || "",
    wantsToShoot: !!profileRow?.wants_to_shoot,
    wantsToBeShot: !!profileRow?.wants_to_be_shot,
    avatar: profileRow?.avatar_url || DEFAULT_AVATAR,
    avatarRatio: currentUser.avatarRatio || "1/1",
    followers: profileRow?.followers_count ?? 0,
    following: profileRow?.following_count ?? 0,
    followerIds: currentUser.followerIds || [],
    followingIds: currentUser.followingIds || []
  };
  users[authUser.id] = currentUser;

  await Promise.all([
    fetchAllProfiles(),
    fetchAllPosts(),
    fetchFollowsFromSupabase(),
    fetchNotificationsFromSupabase(),
    fetchDirectMessages()
  ]);

  setupRealtimeSubscriptions();
  syncAuthUiState();
  saveStateToStorage();
  renderProfile();
  if (currentPageName === "gallery") renderGallery();
  if (currentPageName === "matching") renderMatching(currentUser.area || "");
  if (currentPageName === "dm") renderDmPage();
}

async function fetchAllProfiles() {
  if (!supabaseClient) return;
  const { data, error } = await supabaseClient.from("profiles").select("*");
  if (error || !data) return;

  const nextUsers = {};
  data.forEach(row => {
    const prev = users[row.id];
    nextUsers[row.id] = {
      id: row.id,
      name: row.name,
      handle: row.handle || "",
      area: row.area || "",
      bio: row.bio || "",
      experienceMode: row.experience_mode || "",
      wantsToShoot: !!row.wants_to_shoot,
      wantsToBeShot: !!row.wants_to_be_shot,
      avatar: row.avatar_url || DEFAULT_AVATAR,
      avatarRatio: prev?.avatarRatio || "1/1",
      followers: row.followers_count ?? 0,
      following: row.following_count ?? 0,
      followerIds: prev?.followerIds || [],
      followingIds: prev?.followingIds || [],
      isFollowing: prev?.isFollowing || false
    };
  });
  if (currentUser.id !== "me") {
    nextUsers[currentUser.id] = { ...nextUsers[currentUser.id], ...currentUser };
  }
  users = { me: currentUser, ...nextUsers };
}

async function fetchAllPosts() {
  if (!supabaseClient) return;
  const { data, error } = await supabaseClient
    .from("posts")
    .select("*")
    .order("created_at", { ascending: false });

  if (error || !data) return;

  const prevLikedMap = new Map(posts.map(p => [p.id, !!p.likedByMe]));
  const prevCommentsMap = new Map(posts.map(p => [p.id, Array.isArray(p.comments) ? p.comments : []]));
  const commentsByPost = new Map();
  if (data.length > 0) {
    const { data: commentRows, error: commentsError } = await supabaseClient
      .from("post_comments")
      .select("*")
      .in("post_id", data.map(row => row.id))
      .order("created_at", { ascending: true });
    if (commentsError) {
      console.error("Failed to load post comments:", commentsError);
    } else if (commentRows) {
      commentRows.forEach(row => {
        const comments = commentsByPost.get(row.post_id) || [];
        comments.push({
          dbId: row.id,
          user: users[row.user_id]?.name || (currentLang === "en" ? "Member" : "メンバー"),
          text: row.body
        });
        commentsByPost.set(row.post_id, comments);
      });
    }
  }

  posts = data.map(row => ({
    id: row.id,
    userId: row.user_id,
    type: row.media_type || "image",
    src: row.media_url,
    aspectRatio: row.aspect_ratio || "4/3",
    caption: row.caption,
    location: row.location || "",
    camera: row.camera || "",
    focalLength: row.focal_length || "",
    aperture: row.aperture || "",
    iso: row.iso || "",
    situation: row.situation || "",
    captureDate: row.captured_at || row.created_at || "",
    genre: row.genre || "",
    ...mapAiFields(row),
    shootingNote: "",
    likes: row.likes_count ?? 0,
    likedByMe: prevLikedMap.get(row.id) || false,
    shares: row.shares_count ?? 0,
    shareId: row.share_id || "",
    comments: commentsByPost.get(row.id) || prevCommentsMap.get(row.id) || []
  }));
  const ownPostIds = posts.filter(post => isCurrentUserOwner(post.userId)).map(post => post.id);
  if (currentUser.id !== "me" && ownPostIds.length) {
    const { data: noteRows, error: notesError } = await supabaseClient
      .from("post_private_notes")
      .select("post_id, note")
      .eq("user_id", currentUser.id)
      .in("post_id", ownPostIds);
    if (notesError) {
      console.error("Failed to load private photo notes:", notesError);
    } else {
      const notesByPost = new Map((noteRows || []).map(row => [String(row.post_id), row.note]));
      posts.forEach(post => {
        if (isCurrentUserOwner(post.userId)) post.shootingNote = notesByPost.get(String(post.id)) || "";
      });
    }
  }
  if (currentPageName === "detail" && activeDetailPostId != null) {
    renderPostDetail(activeDetailPostId);
  }
}

async function uploadMediaToSupabaseStorage(file, folder = "posts") {
  if (!supabaseClient || !file || !isRegistered || currentUser.id === "me") {
    return null;
  }
  // 公開する前に、GPS（撮影場所）・シリアル番号・所有者名などの埋め込み情報をこの端末で取り除く。
  // 取り除けない形式のファイルはアップロードしない。
  if (!window.HibiMediaPrivacy) {
    throw new Error("media privacy filter is not loaded");
  }
  const safeFile = await window.HibiMediaPrivacy.sanitizeMediaFile(file);
  const rawExt = (safeFile.name || "").split(".").pop() || "";
  const ext = /^[a-z0-9]{1,5}$/i.test(rawExt) ? rawExt.toLowerCase() : "jpg";
  const randomId = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const filePath = `${currentUser.id}/${folder}/${randomId}.${ext}`;

  const { error: uploadError } = await supabaseClient.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, safeFile, { upsert: false, contentType: safeFile.type || file.type || undefined });

  if (uploadError) {
    throw uploadError;
  }

  const { data: urlData } = supabaseClient.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(filePath);

  return urlData?.publicUrl || null;
}

async function syncPrivatePhotoNote(postId, note) {
  if (!supabaseClient || !isRegistered || currentUser.id === "me" || typeof postId !== "number") {
    return null;
  }
  const { error } = await supabaseClient.from("post_private_notes").upsert({
    post_id: postId,
    user_id: currentUser.id,
    note
  }, { onConflict: "post_id" });
  if (error) {
    console.error("Failed to save private photo note:", error);
    return error;
  }
  return null;
}

async function syncProfileToSupabase() {
  if (!supabaseClient || !isRegistered || currentUser.id === "me") return;
  const { error } = await supabaseClient.from("profiles").upsert({
    id: currentUser.id,
    name: currentUser.name,
    handle: currentUser.handle || "",
    area: currentUser.area || "",
    bio: currentUser.bio || "",
    experience_mode: currentUser.experienceMode || "",
    wants_to_shoot: !!currentUser.wantsToShoot,
    wants_to_be_shot: !!currentUser.wantsToBeShot,
    avatar_url: currentUser.avatar && currentUser.avatar.startsWith("data:") ? "" : currentUser.avatar,
    followers_count: currentUser.followers ?? 0,
    following_count: currentUser.following ?? 0,
    updated_at: new Date().toISOString()
  });
  if (error) {
    console.error("Failed to save profile settings:", error);
    return error;
  }
  return null;
}

function syncAuthUiState() {
  updateContactEmailField();
  const regBtn = document.getElementById("headerRegisterBtn");
  const drawerSignupItem = document.getElementById("drawerSignupItem");
  const signOutBtn = document.getElementById("signOutBtn");
  const statusText = document.getElementById("accountStatusText");

  if (regBtn) regBtn.style.display = isRegistered ? "none" : "inline-block";
  if (drawerSignupItem) drawerSignupItem.style.display = isRegistered ? "none" : "block";
  if (signOutBtn) signOutBtn.style.display = isRegistered ? "inline-block" : "none";

  if (statusText) {
    const handleSuffix = currentUser.handle ? ` (${currentUser.handle})` : "";
    statusText.textContent = isRegistered
      ? `${t("account.statusRegistered")}${currentUser.name}${handleSuffix}`
      : t("account.statusGuest");
  }

  updateNotificationBadges();
}

// ===== 通知 =====
async function pushNotificationToRecipient({ recipientId, type, postId = null, postThumb = null }) {
  if (!recipientId || recipientId === "me" || recipientId === currentUser.id) return;

  if (supabaseClient && isRegistered && currentUser.id !== "me") {
    const { error } = await supabaseClient.from("notifications").insert({
      recipient_user_id: recipientId,
      actor_user_id: currentUser.id,
      type,
      post_id: typeof postId === "number" ? postId : null,
      post_thumb: postThumb && !postThumb.startsWith("data:") ? postThumb : "",
      read: false
    });
    if (error) {
      console.error("Failed to send notification:", error);
      showToast(`${t("toast.notificationFailed")} ${error.message}`);
    }
  }
}

function updateNotificationBadges() {
  const unreadCount = notifications.filter(n => !n.read).length;
  const navBadge = document.getElementById("navNotifBadge");
  const panelBadge = document.getElementById("notifUnreadCountBadge");

  if (navBadge) {
    navBadge.textContent = unreadCount;
    navBadge.style.display = unreadCount > 0 ? "inline-block" : "none";
  }
  if (panelBadge) {
    panelBadge.textContent = unreadCount;
    panelBadge.style.display = unreadCount > 0 ? "inline-block" : "none";
  }
}

function renderNotifications() {
  const listEl = document.getElementById("notificationList");
  if (!listEl) return;

  updateNotificationBadges();

  if (notifications.length === 0) {
    listEl.innerHTML = `<p class="notification-empty">${t("notif.empty")}</p>`;
    return;
  }

  listEl.innerHTML = "";
  notifications.forEach(item => {
    const row = document.createElement("div");
    row.className = `notification-item ${item.read ? "" : "unread"}`;

    const actionKey = {
      follow: "notif.followedYou",
      comment: "notif.commentedOnYourPost",
      message: "notif.sentMessage",
      album_invite: "notif.invitedToAlbum"
    }[item.type] || "notif.likedYourPost";
    const actionText = t(actionKey);

    const thumbHtml = (item.type === "like" && item.postThumb)
      ? `<img src="${escapeHtml(item.postThumb)}" alt="" class="notification-thumb" onerror="this.style.display='none'">`
      : "";

    row.innerHTML = `
      <div class="notification-item-left">
        <img src="${escapeHtml(item.actorAvatar || DEFAULT_AVATAR)}" alt="${escapeHtml(item.actorName)}" class="notification-avatar" onerror="this.src='${DEFAULT_AVATAR}'">
        <div class="notification-text">
          <strong>${escapeHtml(item.actorName)}</strong>${actionText}
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:10px;">
        ${thumbHtml}
        <span class="notification-time">${escapeHtml(item.createdAt || "")}</span>
      </div>
    `;

    row.onclick = async () => {
      item.read = true;
      saveStateToStorage();
      updateNotificationBadges();
      if (supabaseClient && item.dbId) {
        await supabaseClient.from("notifications").update({ read: true }).eq("id", item.dbId);
      }
      if (item.type === "message" && item.actorId && users[item.actorId]) {
        startDmWithUser(item.actorId);
      } else if (item.type === "album_invite") {
        albumsTab = "mine";
        navigateTo("albums");
      } else if (item.postId && posts.some(p => String(p.id) === String(item.postId))) {
        openPostDetail(item.postId);
      } else if (item.actorId && users[item.actorId]) {
        openUserProfile(item.actorId);
      } else {
        renderNotifications();
      }
    };

    listEl.appendChild(row);
  });
}

document.getElementById("markAllReadBtn").addEventListener("click", async () => {
  notifications.forEach(n => { n.read = true; });
  saveStateToStorage();
  renderNotifications();
  if (supabaseClient && isRegistered && currentUser.id !== "me") {
    await supabaseClient
      .from("notifications")
      .update({ read: true })
      .eq("recipient_user_id", currentUser.id)
      .eq("read", false);
  }
  showToast(t("toast.notifAllRead"));
});

// ===== メディアフォールバック =====
function handleMediaError(el, mediaType = "image") {
  if (!el || !el.parentElement) return;
  const fallback = document.createElement("div");
  fallback.className = "media-fallback-box";
  fallback.innerHTML =
    mediaType === "video"
      ? `<span>🎞️</span><span>${currentLang === "en" ? "Video preview unavailable" : "動画をプレビューできませんでした"}</span>`
      : `<span>📷</span><span>${currentLang === "en" ? "Photo unavailable" : "写真を読み込めませんでした"}</span>`;
  el.replaceWith(fallback);
}

// ===== 言語適用 =====
function applyLanguage(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) lang = "ja";
  currentLang = lang;
  document.documentElement.lang = lang;
  applyExperienceMode();

  document.querySelectorAll(".lang-choice-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.lang === lang);
  });

  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    if (I18N[lang][key]) {
      el.textContent = I18N[lang][key];
    }
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (I18N[lang][key]) {
      el.setAttribute("placeholder", I18N[lang][key]);
    }
  });

  if (!isRegistered && currentUser.name === "ゲスト" && lang === "en") {
    currentUser.name = "Guest";
  } else if (!isRegistered && currentUser.name === "Guest" && lang === "ja") {
    currentUser.name = "ゲスト";
  }

  syncAuthUiState();
  renderProfile();
  if (currentPageName === "gallery") renderGallery();
  if (currentPageName === "albums" && typeof renderAlbumsPage === "function") renderAlbumsPage();
  if (currentPageName === "album" && typeof drawAlbumDetail === "function") drawAlbumDetail();
  if (currentPageName === "matching") renderMatching(document.getElementById("areaInput").value);
  if (currentPageName === "dm") renderDmPage();
  if (typeof updateDocumentTitle === "function") updateDocumentTitle(currentPageName);
  saveStateToStorage();
}

document.querySelectorAll(".lang-choice-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    // 自分で選んだ言語は記憶して、次回からは端末の設定より優先する
    saveLangChoice(btn.dataset.lang);
    applyLanguage(btn.dataset.lang);
  });
});

// ===== 現像済み写真・動画判定 =====
const RAW_EXTENSIONS = [
  "nef", "nrw", "cr2", "cr3", "crw", "arw", "srf", "sr2",
  "dng", "raf", "orf", "rw2", "pef", "srw", "x3f", "3fr", "iiq", "rwl"
];

const DEVELOPED_IMAGE_EXTS = [
  "jpg", "jpeg", "png", "webp", "gif", "bmp", "tif", "tiff", "heic", "heif", "avif", "svg"
];

const VIDEO_EXTS = [
  "mp4", "mov", "webm", "m4v", "avi", "mkv", "ogv"
];

function classifyDevelopedMedia(file) {
  if (!file) return { valid: false, reason: "empty" };
  const ext = (file.name.split(".").pop() || "").toLowerCase();

  if (RAW_EXTENSIONS.includes(ext)) {
    return { valid: false, reason: "raw" };
  }

  if (file.type.startsWith("video/") || VIDEO_EXTS.includes(ext)) {
    return { valid: true, mediaType: "video" };
  }

  if (file.type.startsWith("image/") || DEVELOPED_IMAGE_EXTS.includes(ext)) {
    return { valid: true, mediaType: "image" };
  }

  return { valid: false, reason: "unsupported" };
}

// ===== 写真からの撮影情報（EXIF / ファイル情報）自動抽出 =====
function toLocalDateTimeValue(date) {
  const pad = value => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function extractPhotoMetadata(file) {
  const result = {
    camera: "",
    focalLength: "",
    aperture: "",
    iso: "",
    situation: "",
    location: "",
    captureDate: ""
  };

  if (!file) return result;

  try {
    const buf = await file.slice(0, 131072).arrayBuffer();
    const view = new DataView(buf);
    const decoder = new TextDecoder("latin1");
    const ascii = decoder.decode(buf);

    const knownCameras = [
      "Nikon", "Canon", "Sony", "Fujifilm", "FUJIFILM", "Leica",
      "Olympus", "OM System", "Ricoh", "GR", "Panasonic", "Lumix", "Pentax"
    ];
    for (const brand of knownCameras) {
      const idx = ascii.indexOf(brand);
      if (idx !== -1) {
        const snippet = ascii.slice(idx, idx + 32).replace(/[^\x20-\x7e]/g, " ").trim();
        const model = snippet.split(/\s{2,}|\0/)[0].trim();
        if (model.length >= 2) {
          result.camera = model;
          break;
        }
      }
    }

    const mmMatch = ascii.match(/\b(14|16|18|20|23|24|28|35|40|50|55|70|85|100|135|200)mm\b/i);
    if (mmMatch) {
      result.focalLength = `${mmMatch[1]}mm`;
    }

    const fMatch = ascii.match(/\bf\/?(1\.2|1\.4|1\.8|2\.0|2\.8|4\.0|5\.6|8\.0|11|16)\b/i);
    if (fMatch) {
      result.aperture = `f/${fMatch[1]}`;
    }

    const isoMatch = ascii.match(/\bISO\s?(\d{2,6})\b/i);
    if (isoMatch) {
      result.iso = `ISO ${isoMatch[1]}`;
    }

    if (file.lastModified) {
      const dt = new Date(file.lastModified);
      result.captureDate = toLocalDateTimeValue(dt);
      result.situation = dt.toLocaleString(currentLang === "en" ? "en-US" : "ja-JP", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    }

    // EXIF IFD values (JPEG APP1)
    if (view.byteLength > 12 && view.getUint16(0, false) === 0xffd8) {
      let offset = 2;
      while (offset + 4 < view.byteLength) {
        const marker = view.getUint16(offset, false);
        const size = view.getUint16(offset + 2, false);
        if (marker === 0xffe1 && offset + 10 < view.byteLength) {
          const exifHeader = decoder.decode(buf.slice(offset + 4, offset + 10));
          if (exifHeader === "Exif\0\0") {
            const tiffStart = offset + 10;
            const little = view.getUint16(tiffStart, false) === 0x4949;
            const read16 = p => view.getUint16(p, little);
            const read32 = p => view.getUint32(p, little);
            const ifd0Offset = tiffStart + read32(tiffStart + 4);
            const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8, 11: 4, 12: 8 };
            const findTag = (ifdOffset, tag) => {
              if (ifdOffset < tiffStart || ifdOffset + 2 > view.byteLength) return null;
              const entries = read16(ifdOffset);
              for (let i = 0; i < entries; i++) {
                const entryOffset = ifdOffset + 2 + i * 12;
                if (entryOffset + 12 > view.byteLength) break;
                if (read16(entryOffset) === tag) return entryOffset;
              }
              return null;
            };
            const readTag = (ifdOffset, tag) => {
              const entryOffset = findTag(ifdOffset, tag);
              if (entryOffset == null) return null;
              const type = read16(entryOffset + 2);
              const count = read32(entryOffset + 4);
              const size = typeSizes[type];
              if (!size || !count) return null;
              const byteLength = size * count;
              const valueOffset = byteLength <= 4
                ? entryOffset + 8
                : tiffStart + read32(entryOffset + 8);
              if (valueOffset < tiffStart || valueOffset + byteLength > view.byteLength) return null;

              const readValueAt = index => {
                const position = valueOffset + index * size;
                if (type === 2) {
                  return decoder.decode(buf.slice(valueOffset, valueOffset + byteLength)).replace(/\0/g, "").trim();
                }
                if (type === 3) return read16(position);
                if (type === 4) return read32(position);
                if (type === 5) {
                  const denominator = read32(position + 4);
                  return denominator ? read32(position) / denominator : null;
                }
                if (type === 9) return view.getInt32(position, little);
                if (type === 10) {
                  const denominator = view.getInt32(position + 4, little);
                  return denominator ? view.getInt32(position, little) / denominator : null;
                }
                if (type === 11) return view.getFloat32(position, little);
                if (type === 12) return view.getFloat64(position, little);
                return null;
              };
              if (type === 2) return readValueAt(0);
              return count === 1 ? readValueAt(0) : Array.from({ length: count }, (_, i) => readValueAt(i));
            };

            if (ifd0Offset + 2 < view.byteLength) {
              const make = readTag(ifd0Offset, 0x010f);
              const model = readTag(ifd0Offset, 0x0110);
              if (typeof model === "string" && model) {
                result.camera = [make, model].filter(value => typeof value === "string" && value && !model.includes(value)).join(" ") || model;
              } else if (typeof make === "string") {
                result.camera = make;
              }

              const exifIfdPointer = readTag(ifd0Offset, 0x8769);
              if (typeof exifIfdPointer === "number") {
                const exifIfdOffset = tiffStart + exifIfdPointer;
                const focalLength = readTag(exifIfdOffset, 0x920a);
                const aperture = readTag(exifIfdOffset, 0x829d);
                const iso = readTag(exifIfdOffset, 0x8827);
                const capturedAt = readTag(exifIfdOffset, 0x9003);
                const exposureTime = readTag(exifIfdOffset, 0x829a);
                if (typeof exposureTime === "number" && exposureTime > 0) {
                  result.exposureTime = exposureTime;
                }
                if (typeof focalLength === "number" && focalLength > 0) {
                  result.focalLength = `${Number(focalLength.toFixed(1))}mm`;
                }
                if (typeof aperture === "number" && aperture > 0) {
                  result.aperture = `f/${Number(aperture.toFixed(1))}`;
                }
                if (typeof iso === "number" && iso > 0) {
                  result.iso = `ISO ${iso}`;
                }
                if (typeof capturedAt === "string" && capturedAt) {
                  const normalizedCaptureDate = capturedAt.replace(
                    /^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/,
                    "$1-$2-$3T$4:$5"
                  );
                  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalizedCaptureDate)) {
                    result.captureDate = normalizedCaptureDate;
                  }
                  result.situation = capturedAt.replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3");
                }
              }

            }
          }
          break;
        }
        if ((marker & 0xff00) !== 0xff00 || size < 2) break;
        offset += 2 + size;
      }
    }
  } catch (_err) {
    // 解析不可時は空のまま返す
  }

  return result;
}

// ===== ページ移動時の入力クリア =====
function clearNonDmInputs() {
  const inputIdsToClear = [
    "signupName",
    "signupHandle",
    "signupEmail",
    "signupPassword",
    "gallerySearchInput",
    "areaInput",
    "contactName",
    "contactEmail",
    "contactMessage",
    "editAvatarInput",
    "editNameInput",
    "editHandleInput",
    "editBioInput",
    "editLocationInput",
    "postMediaInput",
    "postCaptionInput",
    "postLocationInput",
    "postCameraInput",
    "postFocalInput",
    "postApertureInput",
    "postIsoInput",
    "postSituationInput",
    "commentInput"
  ];

  inputIdsToClear.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });

  const signupError = document.getElementById("signupError");
  if (signupError) signupError.textContent = "";

  const contactFeedback = document.getElementById("contactFeedback");
  if (contactFeedback) contactFeedback.textContent = "";

  const mediaPreview = document.getElementById("mediaPreviewBox");
  if (mediaPreview) mediaPreview.innerHTML = "";

  const avatarPreview = document.getElementById("avatarPreviewBox");
  if (avatarPreview) avatarPreview.innerHTML = "";

  uploadedMediaData = null;
  uploadedMediaFile = null;
  uploadedAvatarData = null;
  uploadedAvatarFile = null;
}

// ===== ページ履歴管理＆リロード時ページ保持 =====
const VALID_PAGES = ["home", "signup", "experience", "gallery", "albums", "album", "detail", "matching", "dm", "profile", "settings", "contact"];

function getPageHashParams() {
  const hashQuery = (window.location.hash.split("?")[1] || "").split("#")[0];
  return new URLSearchParams(hashQuery);
}

function resolvePageFromHash() {
  const rawHash = (window.location.hash || "").replace(/^#/, "").split("?")[0];
  if (VALID_PAGES.includes(rawHash)) {
    return rawHash;
  }
  return null;
}

function buildPageHash(pageName) {
  const params = new URLSearchParams();
  if (pageName === "profile" && viewedProfileUserId && viewedProfileUserId !== "me") {
    params.set("user", viewedProfileUserId);
  }
  if (pageName === "detail" && activeDetailPostId != null) {
    params.set("post", activeDetailPostId);
  }
  if (pageName === "album" && activeAlbumId != null) {
    params.set("id", activeAlbumId);
  }
  const query = params.toString();
  return `#${pageName}${query ? `?${query}` : ""}`;
}

window.addEventListener("popstate", (event) => {
  const hashParams = getPageHashParams();
  const targetPage = (event.state && event.state.page)
    ? event.state.page
    : (resolvePageFromHash() || (pageHistory.length > 1 ? pageHistory[pageHistory.length - 2] : "home"));

  if (event.state && Object.hasOwn(event.state, "profileUserId")) {
    viewedProfileUserId = event.state.profileUserId;
  } else if (targetPage === "profile") {
    viewedProfileUserId = hashParams.get("user") || "me";
  }
  if (event.state && Object.hasOwn(event.state, "postId")) {
    activeDetailPostId = event.state.postId;
  } else if (targetPage === "detail") {
    activeDetailPostId = hashParams.get("post");
  }
  if (event.state && Object.hasOwn(event.state, "albumId")) {
    activeAlbumId = event.state.albumId;
  } else if (targetPage === "album") {
    activeAlbumId = hashParams.get("id");
  }

  isHandlingPopState = true;
  if (pageHistory.length > 1) {
    pageHistory.pop();
  }
  guardedNavigate(targetPage, { fromPopState: true });
  isHandlingPopState = false;
});

function goBackPage() {
  if (pageHistory.length > 1) {
    window.history.back();
  } else {
    navigateTo("home", { replace: true });
  }
}

// ===== パスワード＆ユーザーネーム検証 =====
function validatePassword(pw) {
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  return hasUpper && hasLower && hasSymbol;
}

function normalizeHandle(rawHandle) {
  const trimmed = (rawHandle || "").trim().replace(/^@+/, "");
  if (!trimmed || !/^[A-Za-z0-9_]+$/.test(trimmed)) {
    return null;
  }
  return `@${trimmed}`;
}

function isHandleTaken(formattedHandle, excludeUserId = null) {
  const targetLower = formattedHandle.toLowerCase();
  const inUsers = Object.values(users).some(
    u => u && u.id !== excludeUserId && u.handle && u.handle.toLowerCase() === targetLower
  );
  const inLocal = registeredAccounts.some(
    acc => acc.handle && acc.handle.toLowerCase() === targetLower
  );
  return inUsers || inLocal;
}

function isNameTaken(rawName, excludeUserId = null) {
  const targetLower = rawName.trim().toLowerCase();
  const inUsers = Object.values(users).some(
    u => u && u.id !== "me" && u.id !== excludeUserId && u.name && u.name.trim().toLowerCase() === targetLower
  );
  const inLocal = registeredAccounts.some(
    acc => acc.name && acc.name.trim().toLowerCase() === targetLower
  );
  return inUsers || inLocal;
}

// ===== ナビゲーション＆ドロワー =====
const drawerMenu = document.getElementById("drawerMenu");
const drawerOverlay = document.getElementById("drawerOverlay");

document.getElementById("menuOpenBtn").addEventListener("click", () => {
  drawerMenu.classList.add("open");
  drawerOverlay.classList.add("open");
});

function closeDrawer() {
  drawerMenu.classList.remove("open");
  drawerOverlay.classList.remove("open");
}

document.getElementById("menuCloseBtn").addEventListener("click", closeDrawer);
drawerOverlay.addEventListener("click", closeDrawer);

document.getElementById("headerRegisterBtn").addEventListener("click", () => {
  navigateTo("signup");
});

document.querySelectorAll(".nav-item").forEach(item => {
  item.addEventListener("click", (e) => {
    e.preventDefault();
    const targetPage = item.dataset.page;
    closeDrawer();
    if (targetPage === "profile") {
      openMyProfilePage();
      return;
    }
    guardedNavigate(targetPage);
  });
});

function openMyProfilePage() {
  viewedProfileUserId = currentUser.id !== "me" ? currentUser.id : "me";
  navigateTo("profile");
}

function guardedNavigate(pageName, options = {}) {
  const requiresRegistration = ["experience", "gallery", "albums", "album", "detail", "matching", "dm"];
  if (!isRegistered && requiresRegistration.includes(pageName)) {
    showToast(t("toast.needSignup"));
    navigateTo("signup", { replace: options.fromPopState });
    return;
  }

  if (pageName === "matching" && !currentUser.area) {
    showToast(t("toast.needLocation"));
    viewedProfileUserId = currentUser.id !== "me" ? currentUser.id : "me";
    navigateTo("profile", { replace: options.fromPopState });
    return;
  }

  navigateTo(pageName, options);
}

// ブラウザのタブや履歴に出るページ名
const PAGE_TITLE_KEYS = {
  signup: "nav.signup",
  gallery: "nav.gallery",
  albums: "nav.albums",
  album: "nav.albums",
  detail: "nav.gallery",
  matching: "nav.matching",
  dm: "nav.dm",
  profile: "nav.profile",
  settings: "nav.settings",
  contact: "nav.contact"
};

function updateDocumentTitle(pageName) {
  const key = PAGE_TITLE_KEYS[pageName];
  document.title = key
    ? `${t(key)} | ${currentLang === "en" ? "HIBI" : "日々 / HIBI"}`
    : currentLang === "en"
    ? "HIBI | A quiet photo gallery for photo lovers"
    : "日々 / HIBI｜写真好きが集まるフォトギャラリー";
}

function navigateTo(pageName, options = {}) {
  if (pageName === "experience" && !isRegistered) {
    pageName = "signup";
  }
  const { replace = false, fromPopState = false } = options;
  const pageHash = buildPageHash(pageName);

  if (currentPageName !== pageName) {
    clearNonDmInputs();
  }

  document.querySelectorAll(".page-section").forEach(sec => sec.classList.remove("active"));
  const target = document.getElementById(`page-${pageName}`);
  if (target) target.classList.add("active");

  updateDocumentTitle(pageName);

  const highlightKey = pageName === "detail" ? "gallery" : pageName === "album" ? "albums" : pageName;
  document.querySelectorAll(".nav-item").forEach(nav => {
    nav.classList.toggle("active", nav.dataset.page === highlightKey);
  });

  if (!fromPopState && !isHandlingPopState) {
    const stateObj = {
      page: pageName,
      profileUserId: pageName === "profile" ? viewedProfileUserId : null,
      postId: pageName === "detail" ? activeDetailPostId : null,
      albumId: pageName === "album" ? activeAlbumId : null
    };

    if (replace) {
      pageHistory[pageHistory.length - 1] = pageName;
      window.history.replaceState(stateObj, "", pageHash);
    } else if (
      currentPageName !== pageName ||
      pageName === "profile" ||
      window.location.hash !== pageHash
    ) {
      pageHistory.push(pageName);
      window.history.pushState(stateObj, "", pageHash);
    }
  } else if (window.location.hash !== pageHash) {
    window.history.replaceState(
      {
        page: pageName,
        profileUserId: pageName === "profile" ? viewedProfileUserId : null,
        postId: pageName === "detail" ? activeDetailPostId : null,
        albumId: pageName === "album" ? activeAlbumId : null
      },
      "",
      pageHash
    );
  }

  currentPageName = pageName;
  if (isRegistered && pageName !== "signup") {
    lastMemberPage = pageName;
  }
  saveStateToStorage();

  if (pageName === "gallery") renderGallery();
  if (pageName === "contact") updateContactEmailField();
  if (pageName === "albums" && typeof renderAlbumsPage === "function") renderAlbumsPage();
  if (pageName === "album" && typeof renderAlbumDetail === "function") renderAlbumDetail();
  if (pageName === "matching") renderMatching(currentUser.area || "");
  if (pageName === "profile") renderProfile();
  if (pageName === "dm") renderDmPage();
  if (pageName === "detail" && activeDetailPostId != null) renderPostDetail(activeDetailPostId);
  if (pageName === "experience") applyExperienceMode();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ===== 二重押し防止 =====
async function withSubmitLock(btn, fn) {
  if (btn) btn.disabled = true;
  try {
    await fn();
  } finally {
    setTimeout(() => {
      if (btn) btn.disabled = false;
    }, 350);
  }
}

// ===== アカウント登録・サインインフォーム =====
async function setExperienceMode(mode, continueToGallery = false) {
  if (!["everyday", "enthusiast"].includes(mode) || !isRegistered) return;
  currentUser.experienceMode = mode;
  users.me = currentUser;
  if (currentUser.id !== "me") users[currentUser.id] = currentUser;
  applyExperienceMode();
  saveStateToStorage();

  const error = await syncProfileToSupabase();
  if (error) {
    showToast(t("toast.preferenceSaveFailed"));
  }
  if (continueToGallery) {
    viewedProfileUserId = currentUser.id;
    navigateTo("gallery");
  }
}

document.querySelectorAll('input[name="experienceMode"]').forEach(input => {
  input.addEventListener("change", () => {
    if (input.checked) setExperienceMode(input.value);
  });
});

document.getElementById("signupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = document.getElementById("signupSubmitBtn");

  await withSubmitLock(submitBtn, async () => {
    const name = document.getElementById("signupName").value.trim();
    const rawHandle = document.getElementById("signupHandle").value.trim();
    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;
    const errorEl = document.getElementById("signupError");

    if (!name || !rawHandle || !email || !password) {
      errorEl.textContent = t("signup.errEmpty");
      return;
    }

    const formattedHandle = normalizeHandle(rawHandle);
    if (!formattedHandle) {
      errorEl.textContent = t("signup.errHandle");
      return;
    }

    if (!validatePassword(password)) {
      errorEl.textContent = t("signup.errPw");
      return;
    }

    // ログイン前はプロフィール一覧を読めないので、名前・@IDが使われているかだけをサーバーに確認する
    let remoteAvailability = null;
    if (supabaseClient) {
      const { data: availability, error: availabilityError } = await supabaseClient.rpc("check_profile_availability", {
        p_name: name,
        p_handle: formattedHandle
      });
      if (!availabilityError && availability) remoteAvailability = availability;
    }

    if (isNameTaken(name) || remoteAvailability?.name_taken) {
      errorEl.textContent = t("signup.errDupName");
      return;
    }

    if (isHandleTaken(formattedHandle) || remoteAvailability?.handle_taken) {
      errorEl.textContent = t("signup.errDupHandle");
      return;
    }

    if (registeredAccounts.some(acc => (acc.email || "").toLowerCase() === email.toLowerCase())) {
      errorEl.textContent = t("signup.errDupEmail");
      return;
    }

    errorEl.textContent = "";

    if (supabaseClient) {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: { name, handle: formattedHandle }
        }
      });

      if (error && /already registered|already exists/i.test(error.message)) {
        const { data: signInData, error: signInErr } = await supabaseClient.auth.signInWithPassword({
          email,
          password
        });
        if (signInErr) {
          errorEl.textContent = t("signup.errDupEmail");
          return;
        }
        if (signInData.user) {
          await applyAuthenticatedUser(signInData.user);
          showToast(t("toast.signedIn"));
          viewedProfileUserId = currentUser.id;
          navigateTo(currentUser.experienceMode ? "gallery" : "experience");
          return;
        }
      }

      if (error) {
        errorEl.textContent = error.message;
        return;
      }

      if (data.user && data.session) {
        await supabaseClient.from("profiles").upsert({
          id: data.user.id,
          name,
          handle: formattedHandle,
          area: currentUser.area || "",
          bio: "",
          avatar_url: ""
        });
        await applyAuthenticatedUser(data.user);
      } else if (data.user) {
        showToast(t("signup.confirmEmail"));
        return;
      } else {
        errorEl.textContent = currentLang === "en"
          ? "Account registration returned no user. Please try again."
          : "登録処理からユーザー情報が返されませんでした。もう一度お試しください。";
        return;
      }
    } else {
      registeredAccounts.push({ name, handle: formattedHandle, email });
      isRegistered = true;
      currentUser = { ...currentUser, id: "me", name, email, handle: formattedHandle, bio: "", experienceMode: "" };
      users.me = currentUser;
      syncAuthUiState();
      saveStateToStorage();
    }

    showToast(t("toast.registered"));
    viewedProfileUserId = currentUser.id;
    navigateTo("experience");
  });
});

// ===== 画角クラス変換 =====
function getAspectRatioClass(ratio) {
  switch (ratio) {
    case "1/1":
      return "ratio-1-1";
    case "16/9":
      return "ratio-16-9";
    case "3/4":
      return "ratio-3-4";
    case "auto":
      return "ratio-auto";
    default:
      return "";
  }
}

const PHOTO_PHRASES = {
  ja: {
    // 0:早朝(4-6) 1:朝(7-9) 2:午前(10-11) 3:昼・午後(12-15) 4:夕方(16-18) 5:夜(19-22) 6:深夜(23-3)
    time: [
      ["夜明けの静けさ", "まだ街が眠る時間", "朝焼けのグラデーション", "一番最初の光", "朝の深呼吸", "静かなはじまり", "誰もいない朝の空気", "早起きの特権", "白んでいく空", "朝露の気配"],
      ["朝のひかり", "心地よい朝のはじまり", "目覚めのひとコマ", "朝の支度と光", "清々しい朝の空気", "窓辺の朝", "新しい1日の入り口", "朝のコーヒーと光", "澄んだ朝の気配"],
      ["穏やかな午前", "軽やかな昼前の空気", "陽が昇りきる前", "気持ちのいい午前中", "散歩日和の光", "透き通るような昼前", "少し動き出した街"],
      ["真昼のひだまり", "昼下がりの空気", "ゆるやかな午後の時間", "太陽が一番高いころ", "まぶしい昼の光", "ひと息つく午後", "気ままな昼休み", "陽だまりの記録", "明るい日常の断片"],
      ["夕暮れのマジックアワー", "帰り道の光", "1日が溶けていく時間", "琥珀色の空", "夕焼けの余韻", "影が長くなるころ", "暮れなずむ街", "今日が終わる前の光", "黄昏時のひとコマ", "少しずつ夜に近づく空"],
      ["夜の帳（とばり）", "街の灯りがともる時間", "1日のおわりに", "落ち着いた夜の空気", "ほっとひと息つく夜", "夜風と街明かり", "静かに更けていく夜", "今日の振り返り", "灯りのある風景"],
      ["深夜のひとりごと", "夜ふかしの記録", "眠れない夜の断片", "静まり返った世界", "自分だけの深夜時間", "真夜中の空気感", "音のない時間", "明日に変わる境目", "夜更けの静寂"]
    ],
    // 0:日 1:月 ... 6:土（火・木は控えめな汎用表現）
    weekday: [
      ["日曜日の余韻", "明日に備える静かな休日"],
      ["週のはじまりの1枚", "新しい1週間のスタート"],
      ["火曜日のいつもの景色", "少しずつ進む1週間"],
      ["週の折り返しのひと息", "水曜日の小さな休憩"],
      ["木曜日のひとコマ", "週末まであと少し"],
      ["週末の入り口", "1週間おつかれさまの光", "金曜夜の解放感"],
      ["気ままな土曜日", "休日のゆるやかな時間"]
    ],
    season: [
      ["春の気配", "やわらかな季節の風", "新しい空気の匂い"],
      ["夏の日差しと影", "濃い緑と青い空", "短い夏の記憶"],
      ["秋めく空気", "少し肌寒い季節の入口", "深まる秋の彩り"],
      ["澄み切った冬の空気", "冷たい風と温かい光", "静かな冬の1日"]
    ],
    wide: ["目の前の景色をまるごと残した1枚", "その場の空気ごと閉じ込めた記録", "広がりのある風景", "開放感のある視線", "見たままの広がり", "空間の心地よさをそのままに", "景色に包まれる感覚"],
    standard: ["ふと目が止まった、ありのままの視線", "気負わない自然な距離感", "歩幅に合わせた切り取り方", "目の前の愛おしい日常", "そのままの空気感", "飾らない視点", "心が動いた瞬間そのまま"],
    tele: ["遠くの気配をそっと引き寄せた1枚", "気になったものだけを見つめた視線", "人混みの中で見つけた静けさ", "遠くの景色に近づいた瞬間", "視線の先の小さな発見", "狙いを定めた1枚"],
    shallow: ["主役だけにピントを合わせた優しい空気", "背景をふんわり溶かした1枚", "柔らかな光に包まれた記録", "空気の奥行きを感じる写真", "夢の中のようなボケ味", "温かい眼差し"],
    deep: ["細部までくっきり残した澄んだ記録", "風景の隅々まで見渡す1枚", "凛とした空気感", "透明感のあるクリアな視線", "記憶を鮮明に残す記録"],
    highIso: ["わずかな光をすくい取った1枚", "暗がりの中の温もり", "夜の静けさと粒子の余韻", "光と影のコントラスト", "ドラマチックな夜の記録"],
    slowShutter: ["時間の流れと余韻を閉じ込めた1枚", "動きの気配を残した記録", "過ぎゆく瞬間の軌跡", "静と動が混ざる空気"],
    local: ["いつもの街角", "見慣れた風景", "日常のすぐそば", "いつもの帰り道", "生活のなかの1枚", "変わらない場所", "歩き慣れた道", "自分のテリトリー", "気取らない日常の景色"],
    near: ["ちょっと寄り道", "休日の散歩道", "少しだけ離れた街", "気分転換のひとコマ", "週末の小さな発見", "隣の街の空気", "いつもと違う景色"],
    away: ["ちょっと遠くへ", "小さな旅の記録", "知らない街の空気", "非日常のひとコマ", "旅先の記憶", "遠くまで来た日", "特別な日の風景", "地図を広げたくなる場所", "思い出の座標"],
    universal: ["何気ない日常のひとコマ", "残しておきたかった瞬間", "今日という日の断片", "名前のない時間", "ふとした瞬間のメモ", "記憶のしおり", "今日の気配", "ただ残したいと思った1枚"]
  },
  en: {
    time: [
      ["The stillness of dawn", "A city still asleep", "The gradient of first light", "The day's first light", "A deep morning breath", "A quiet beginning", "Morning air with no one around", "The gift of an early start", "A sky turning pale", "A hint of morning dew"],
      ["Morning light", "A gentle start to the day", "A waking moment", "Getting ready in the light", "Fresh morning air", "Morning by the window", "The doorway to a new day", "Coffee and morning light", "A clear morning moment"],
      ["A gentle morning", "Light air before noon", "Before the sun climbs high", "A pleasant late morning", "Light made for a walk", "The clear air before noon", "A city slowly waking"],
      ["A patch of midday sun", "Early afternoon air", "A slow afternoon", "When the sun is highest", "Bright midday light", "A pause in the afternoon", "An easy lunch break", "A record of sunlight", "A bright fragment of the day"],
      ["Magic hour at dusk", "Light on the way home", "When the day melts away", "An amber sky", "The afterglow of sunset", "When shadows grow long", "A town in lingering dusk", "Light before today ends", "A moment at twilight", "The sky slowly turning to night"],
      ["The curtain of night", "When the city lights come on", "At the end of the day", "Calm evening air", "A quiet evening pause", "Night air and city lights", "A night quietly deepening", "Looking back on today", "A scene held by lamplight"],
      ["Midnight murmurs", "A late-night record", "A fragment of a sleepless night", "A world gone still", "My own midnight hour", "The feeling of midnight", "A moment without sound", "Where today becomes tomorrow", "Late-night quiet"]
    ],
    weekday: [
      ["The afterglow of Sunday", "A quiet day before the week"],
      ["The first frame of the week", "A fresh week begins"],
      ["An ordinary Tuesday view", "The week moving along"],
      ["A breather at midweek", "A small Wednesday pause"],
      ["A Thursday moment", "Almost the weekend"],
      ["The doorway to the weekend", "Light after a long week", "Friday night freedom"],
      ["An easygoing Saturday", "Slow weekend hours"]
    ],
    season: [
      ["A hint of spring", "A softer seasonal breeze", "The scent of new beginnings"],
      ["Summer sun and shadow", "Deep green and blue skies", "A brief summer memory"],
      ["The feel of autumn", "The first chill in the air", "Autumn in deeper color"],
      ["The clear air of winter", "Cold wind and warm light", "A quiet winter day"]
    ],
    wide: ["The whole scene just as it was", "A frame holding the air of the place", "A landscape with room to breathe", "An open, airy view", "The breadth of what I saw", "The comfort of the space, kept as is", "A view that surrounds you"],
    standard: ["An honest view of what caught my eye", "A natural, unhurried distance", "A frame at walking pace", "The everyday I hold dear", "The air just as it was", "A simple point of view", "The moment my heart moved"],
    tele: ["A distant presence, gently drawn closer", "A gaze resting on one small thing", "Stillness found in a crowd", "A faraway scene brought near", "A small find at the end of my gaze", "A frame with a clear aim"],
    shallow: ["A gentle focus on the subject", "The background softly dissolving", "A moment held in soft light", "A photo with depth in the air", "Dreamlike softness", "A warm way of seeing"],
    deep: ["A clear record, sharp in every detail", "A view across the whole landscape", "A crisp, composed atmosphere", "A clear, transparent gaze", "A memory kept vivid"],
    highIso: ["Gathering the little light that remained", "Warmth inside the dark", "Quiet night and a trace of grain", "A dramatic study of light and shadow", "A dramatic night record"],
    slowShutter: ["Time and its echo, held in a frame", "A record with a trace of motion", "The trail of a passing moment", "Where stillness meets motion"],
    local: ["A familiar corner", "A well-known view", "Everyday life, close by", "The usual way home", "A frame from daily life", "A place that never changes", "A well-worn path", "My own territory", "An unpretentious everyday scene"],
    near: ["A little detour", "A weekend walk", "A town a little farther", "A change of scenery", "A small weekend discovery", "The air of the next town", "A view different from usual"],
    away: ["A little farther away", "A record of a small trip", "The air of an unfamiliar town", "A moment out of the ordinary", "A memory from the road", "The day I came this far", "A scene from a special day", "A place that makes you open a map", "Coordinates of a memory"],
    universal: ["A small part of an ordinary day", "A moment worth keeping", "A fragment of today", "A time without a name", "A note from a passing moment", "A bookmark in memory", "The feeling of today", "One frame I wanted to keep"]
  }
};

// 写真ごとに「今日はどんな言葉がつくかな」を楽しめるよう、
// 写真の内容から作るシードで固定ランダム、「別の候補」で次の組み合わせへ進む
let phraseShuffleSeed = 0;
let phraseExtraMeta = {};

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function choosePhrase(phrases, key = "") {
  if (!phrases || !phrases.length) return "";
  if (!key) return phrases[Math.floor(Math.random() * phrases.length)];
  return phrases[hashString(`${key}:${phraseShuffleSeed}`) % phrases.length];
}

function getTimeSlotIndex(hour) {
  if (hour >= 4 && hour < 7) return 0;
  if (hour >= 7 && hour < 10) return 1;
  if (hour >= 10 && hour < 12) return 2;
  if (hour >= 12 && hour < 16) return 3;
  if (hour >= 16 && hour < 19) return 4;
  if (hour >= 19 && hour < 23) return 5;
  return 6;
}

function extractPrefecture(area) {
  const match = String(area || "").match(/^(東京都|北海道|(?:京都|大阪)府|.{2,3}県)/);
  return match ? match[1] : "";
}

// GPSは読まないため、プロフィールの活動エリアと撮影場所の文字列から距離感を推定
function getDistanceCategory(homeArea, photoArea) {
  if (!photoArea) return "";
  if (!homeArea) return "";
  if (isSameCityArea(homeArea, photoArea)) return "local";
  const homePref = extractPrefecture(homeArea);
  const photoPref = extractPrefecture(photoArea);
  if (homePref && photoPref && homePref === photoPref) return "near";
  return "away";
}

function getSeasonIndex(date) {
  const month = date.getMonth() + 1;
  if (month >= 3 && month <= 5) return 0;
  if (month >= 6 && month <= 8) return 1;
  if (month >= 9 && month <= 11) return 2;
  return 3;
}

function renderPhraseSuggestions() {
  const container = document.getElementById("phraseSuggestions");
  if (!container) return;
  const library = PHOTO_PHRASES[currentLang] || PHOTO_PHRASES.ja;
  const dateValue = document.getElementById("postCaptureDateInput")?.value;
  const date = dateValue ? new Date(dateValue) : null;
  const hasDate = !!date && !Number.isNaN(date.getTime());
  const focal = Number.parseFloat(document.getElementById("postFocalInput")?.value || phraseExtraMeta.focalLength || "");
  const aperture = Number.parseFloat(String(document.getElementById("postApertureInput")?.value || phraseExtraMeta.aperture || "").replace(/[^\d.]/g, ""));
  const iso = Number.parseInt(String(document.getElementById("postIsoInput")?.value || phraseExtraMeta.iso || "").replace(/[^\d]/g, ""), 10);
  const exposure = Number(phraseExtraMeta.exposureTime);
  const photoArea = (document.getElementById("postLocationInput")?.value || "").trim();
  const distance = getDistanceCategory(currentUser.area, photoArea);
  const baseKey = `${uploadedMediaFile?.name || ""}|${uploadedMediaFile?.size || ""}|${dateValue || ""}`;

  // 優先度順に集め、最大5つ＋余白フレーズ1つを表示
  const candidates = [];
  if (hasDate) candidates.push(choosePhrase(library.time[getTimeSlotIndex(date.getHours())], `${baseKey}:time`));
  if (distance) candidates.push(choosePhrase(library[distance], `${baseKey}:place`));
  if (Number.isFinite(focal) && focal > 0) {
    candidates.push(choosePhrase(focal <= 28 ? library.wide : focal >= 70 ? library.tele : library.standard, `${baseKey}:focal`));
  }
  if (Number.isFinite(aperture) && aperture > 0 && aperture <= 2.8) candidates.push(choosePhrase(library.shallow, `${baseKey}:ap`));
  if (Number.isFinite(aperture) && aperture >= 7.1) candidates.push(choosePhrase(library.deep, `${baseKey}:ap`));
  if (Number.isFinite(exposure) && exposure > 0 && exposure >= 1 / 15) candidates.push(choosePhrase(library.slowShutter, `${baseKey}:ss`));
  if (Number.isFinite(iso) && iso >= 1600) candidates.push(choosePhrase(library.highIso, `${baseKey}:iso`));
  if (hasDate) {
    candidates.push(choosePhrase(library.season[getSeasonIndex(date)], `${baseKey}:season`));
    candidates.push(choosePhrase(library.weekday[date.getDay()], `${baseKey}:weekday`));
  }
  candidates.splice(5);
  // データが何もない時も雰囲気を壊さない余白フレーズ（データ不足時は2つ）
  candidates.push(choosePhrase(library.universal, `${baseKey}:u1`));
  if (candidates.length < 3) candidates.push(choosePhrase(library.universal, `${baseKey}:u2`));

  container.replaceChildren();
  [...new Set(candidates.filter(Boolean))].forEach(phrase => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "phrase-chip";
    button.textContent = phrase;
    button.title = t("phrase.use");
    button.addEventListener("click", () => {
      document.getElementById("postCaptionInput").value = phrase;
    });
    container.appendChild(button);
  });
}

function updatePostPreviewRatio() {
  const ratio = document.getElementById("postAspectRatioSelect")?.value || "4/3";
  const preview = document.getElementById("mediaPreviewBox");
  if (preview) preview.dataset.ratio = ratio;
  updateCurrentRatioLabel();
}

document.getElementById("postCaptureDateInput").addEventListener("change", renderPhraseSuggestions);
document.getElementById("postLocationInput").addEventListener("input", renderPhraseSuggestions);
document.getElementById("postFocalInput").addEventListener("input", renderPhraseSuggestions);
document.getElementById("postApertureInput").addEventListener("input", renderPhraseSuggestions);
document.getElementById("postIsoInput").addEventListener("input", renderPhraseSuggestions);
document.getElementById("refreshPhraseBtn").addEventListener("click", () => {
  phraseShuffleSeed += 1;
  renderPhraseSuggestions();
});

// ===== ギャラリー描画（アカウント検索＋キーワード検索対応） =====
function createPhotoCard(post, allowOptions = false) {
  const author = users[post.userId] || currentUser;
  const card = document.createElement("div");
  card.className = "photo-card";

  const mediaHtml = post.type === "video"
    ? `<video src="${escapeHtml(post.src)}" muted loop playsinline onerror="handleMediaError(this, 'video')"></video>`
    : `<img src="${escapeHtml(post.src)}" alt="${escapeHtml(post.caption)}" onerror="handleMediaError(this, 'image')">`;

  const optionBtnHtml = (allowOptions && isCurrentUserOwner(post.userId))
    ? `<button class="post-option-trigger" type="button" onclick="event.stopPropagation(); openPostOptionModal(${post.id})">※</button>`
    : "";

  card.innerHTML = `
    <div class="photo-thumb-wrap" onclick="openPostDetail(${post.id})">
      ${mediaHtml}
      ${optionBtnHtml}
    </div>
    <div class="photo-card-footer">
      <div class="card-author-link" onclick="openUserProfile('${author.id}')">
        <img src="${escapeHtml(author.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(author.name)}" class="card-author-mini-avatar" onerror="this.src='${DEFAULT_AVATAR}'">
        <span>${escapeHtml(author.name)}</span>
      </div>
      <div class="card-actions">
        <button class="action-btn ${post.likedByMe ? "liked" : ""}" type="button" onclick="toggleLike(${post.id})">
          ${post.likedByMe ? "♥" : "♡"} <span class="metric-count">${post.likes}</span>
        </button>
        <button class="action-btn" type="button" onclick="openCommentModal(${post.id})">
          💬 <span class="metric-count">${post.comments.length}</span>
        </button>
        <button class="action-btn" type="button" onclick="openShareModal(${post.id})">
          ↗ <span class="metric-count">${post.shares}</span>
        </button>
      </div>
    </div>
  `;
  return card;
}

function renderMatchedUsersInGallery(query) {
  const wrap = document.getElementById("galleryUserResultsWrap");
  const grid = document.getElementById("galleryMatchedUsersGrid");
  if (!wrap || !grid) return;

  const cleanQuery = (query || "").trim().toLowerCase().replace(/^@/, "");
  if (!cleanQuery) {
    wrap.style.display = "none";
    grid.innerHTML = "";
    return;
  }

  const allProfiles = Object.values(users).filter(u => u && u.id !== "me");
  const matchedUsers = allProfiles.filter(u => {
    const nameMatch = (u.name || "").toLowerCase().includes(cleanQuery);
    const handleMatch = (u.handle || "").toLowerCase().replace(/^@/, "").includes(cleanQuery);
    const areaMatch = u.area && isSameCityArea(u.area, cleanQuery);
    return nameMatch || handleMatch || areaMatch;
  });

  if (matchedUsers.length === 0) {
    wrap.style.display = "none";
    grid.innerHTML = "";
    return;
  }

  wrap.style.display = "block";
  grid.innerHTML = "";
  matchedUsers.forEach(u => {
    const card = document.createElement("div");
    card.className = "photographer-card";
    card.style.cursor = "pointer";
    card.onclick = () => openUserProfile(u.id);
    card.innerHTML = `
      <div class="photographer-card-top">
        <img src="${escapeHtml(u.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(u.name)}" onerror="this.src='${DEFAULT_AVATAR}'">
        <div>
          <strong>${escapeHtml(u.name)}</strong>
          <div class="photographer-meta">${escapeHtml(u.handle || "")} ${u.area ? `・📍 ${escapeHtml(u.area)}` : ""}</div>
        </div>
      </div>
      ${u.bio ? `<p style="font-size:0.84rem; margin:0;">${escapeHtml(u.bio)}</p>` : ""}
    `;
    grid.appendChild(card);
  });
}

function getPostCaptureDate(post) {
  const rawDate = post.captureDate || post.createdAt || post.created_at;
  if (rawDate) {
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const idDate = Number(post.id);
  return Number.isFinite(idDate) && idDate > 1000000000000 ? new Date(idDate) : new Date();
}

function getPhotoTimeBand(date) {
  const hour = date.getHours();
  if (hour < 5) return currentLang === "en" ? "Late night" : "深夜";
  if (hour < 8) return currentLang === "en" ? "Early morning" : "早朝";
  if (hour < 11) return currentLang === "en" ? "Morning" : "朝";
  if (hour < 16) return currentLang === "en" ? "Daytime" : "昼";
  if (hour < 19) return currentLang === "en" ? "Evening" : "夕方";
  return currentLang === "en" ? "Night" : "夜";
}

function renderMemoryCard(container, post, title) {
  container.replaceChildren();
  if (!post) {
    container.style.display = "none";
    return;
  }
  container.style.display = "block";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const description = document.createElement("p");
  description.textContent = post.caption || (currentLang === "en" ? "A moment from your photo journal" : "写真の記録を振り返ってみましょう");
  const photo = createPhotoCard(post, true);
  container.append(heading, description, photo);
}

function renderGalleryFeatures() {
  const now = new Date();
  const ownPosts = posts.filter(post => isCurrentUserOwner(post.userId));
  const memory = ownPosts.find(post => {
    const date = getPostCaptureDate(post);
    return date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate() &&
      date.getFullYear() < now.getFullYear();
  });
  const galleryMemory = document.getElementById("galleryMemoryStrip");
  renderMemoryCard(galleryMemory, memory, t("archive.lastYear"));

  const sameHour = posts.filter(post => {
    if (isCurrentUserOwner(post.userId)) return false;
    const date = getPostCaptureDate(post);
    return date.getHours() === now.getHours() &&
      (date.getFullYear() !== now.getFullYear() || date.getMonth() !== now.getMonth() || date.getDate() !== now.getDate());
  }).slice(0, 4);
  const sameHourStrip = document.getElementById("sameHourStrip");
  sameHourStrip.replaceChildren();
  sameHourStrip.style.display = sameHour.length ? "block" : "none";
  if (sameHour.length) {
    const heading = document.createElement("h3");
    heading.textContent = t("archive.sameHour");
    const description = document.createElement("p");
    description.textContent = t("archive.sameHourDesc");
    const grid = document.createElement("div");
    grid.className = "photo-grid";
    sameHour.forEach(post => grid.appendChild(createPhotoCard(post, false)));
    sameHourStrip.append(heading, description, grid);
  }
}

// ===== 撮影データからの逆引き検索 =====
// 日本付近の月ごとのおおよその日の出・日の入り時刻（時）
const APPROX_SUNRISE = [6.8, 6.5, 5.9, 5.3, 4.7, 4.4, 4.6, 5.0, 5.4, 5.8, 6.2, 6.7];
const APPROX_SUNSET = [16.8, 17.3, 17.8, 18.2, 18.6, 19.0, 19.0, 18.6, 18.0, 17.4, 16.8, 16.6];

function hasRealCaptureDate(post) {
  return !!(post.captureDate && !Number.isNaN(new Date(post.captureDate).getTime()));
}

function getLightCategory(date) {
  const h = date.getHours() + date.getMinutes() / 60;
  const sunrise = APPROX_SUNRISE[date.getMonth()];
  const sunset = APPROX_SUNSET[date.getMonth()];
  if ((h >= sunrise - 0.6 && h < sunrise) || (h >= sunset && h < sunset + 0.6)) return "blue";
  if (h >= sunset - 1 && h < sunset) return "golden";
  if (h >= sunrise && h < 10) return "morning";
  if (h >= 10 && h < sunset - 1) return "day";
  return "night";
}

function parseNumberFrom(text) {
  const n = Number.parseFloat(String(text || "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

function matchesFocalFilter(post, value) {
  if (!value) return true;
  const focal = parseNumberFrom(post.focalLength);
  if (!Number.isFinite(focal)) return false;
  if (value === "wide") return focal <= 28;
  if (value === "tele") return focal >= 70;
  const target = Number(value);
  return Math.abs(focal - target) <= Math.max(3, target * 0.1);
}

function matchesApertureFilter(post, value) {
  if (!value) return true;
  const ap = parseNumberFrom(post.aperture);
  if (!Number.isFinite(ap)) return false;
  if (value === "fast") return ap <= 2;
  if (value === "mid") return ap >= 2.8 && ap <= 5.6;
  return ap >= 8;
}

// 検索欄の「35mm」「F1.8」「ブルーアワー」などを撮影データの条件として解釈する
function parseGearQuery(rawQuery) {
  const conditions = [];
  const rest = [];
  String(rawQuery || "").split(/\s+/).filter(Boolean).forEach(token => {
    const lower = token.toLowerCase();
    let m;
    if ((m = lower.match(/^(\d+(?:\.\d+)?)\s*mm$/))) {
      const target = Number(m[1]);
      conditions.push(post => {
        const focal = parseNumberFrom(post.focalLength);
        return Number.isFinite(focal) && Math.abs(focal - target) <= 1;
      });
    } else if ((m = lower.match(/^f\/?(\d+(?:\.\d+)?)$/))) {
      const target = Number(m[1]);
      conditions.push(post => {
        const ap = parseNumberFrom(post.aperture);
        return Number.isFinite(ap) && Math.abs(ap - target) < 0.05;
      });
    } else if (/^(ブルーアワー|bluehour)$/.test(lower)) {
      conditions.push(post => hasRealCaptureDate(post) && getLightCategory(getPostCaptureDate(post)) === "blue");
    } else if (/^(マジックアワー|ゴールデンアワー|goldenhour|magichour)$/.test(lower)) {
      conditions.push(post => hasRealCaptureDate(post) && getLightCategory(getPostCaptureDate(post)) === "golden");
    } else {
      rest.push(token);
    }
  });
  return { conditions, rest: rest.join(" ") };
}

function applyGearFilters(list) {
  const focal = document.getElementById("filterFocal")?.value || "";
  const aperture = document.getElementById("filterAperture")?.value || "";
  const time = document.getElementById("filterTime")?.value || "";
  const season = document.getElementById("filterSeason")?.value || "";
  return list.filter(post => {
    if (!matchesFocalFilter(post, focal) || !matchesApertureFilter(post, aperture)) return false;
    if (time || season) {
      if (!hasRealCaptureDate(post)) return false;
      const date = getPostCaptureDate(post);
      if (time && getLightCategory(date) !== time) return false;
      if (season && getSeasonIndex(date) !== Number(season)) return false;
    }
    return true;
  });
}

["filterFocal", "filterAperture", "filterTime", "filterSeason"].forEach(id => {
  document.getElementById(id).addEventListener("change", () => renderGallery());
});
document.getElementById("clearGearFilterBtn").addEventListener("click", () => {
  ["filterFocal", "filterAperture", "filterTime", "filterSeason"].forEach(id => {
    document.getElementById(id).value = "";
  });
  renderGallery();
});

function renderGallery() {
  if (!isRegistered) {
    navigateTo("signup", { replace: true });
    return;
  }
  const grid = document.getElementById("galleryGrid");
  const emptyMsg = document.getElementById("galleryEmptyMsg");
  const fullQuery = (document.getElementById("gallerySearchInput")?.value || "").trim();
  const gearQuery = parseGearQuery(fullQuery);
  const rawQuery = gearQuery.rest.trim();
  const query = rawQuery.toLowerCase();
  let sortMode = document.getElementById("gallerySortSelect")?.value || "newest";
  if (currentUser.experienceMode !== "enthusiast" && sortMode === "popular") {
    sortMode = "newest";
    document.getElementById("gallerySortSelect").value = "newest";
  }

  renderMatchedUsersInGallery(rawQuery);
  renderGalleryFeatures();
  grid.innerHTML = "";

  let filtered = [...posts];

  if (sortMode === "mine") {
    filtered = filtered.filter(p => isCurrentUserOwner(p.userId));
  }

  filtered = applyGearFilters(filtered).filter(post => gearQuery.conditions.every(test => test(post)));

  if (query) {
    const cleanHandleQuery = query.replace(/^@/, "");
    filtered = filtered.filter(p => {
      const author = users[p.userId] || currentUser;
      const haystack = [
        p.caption,
        p.location,
        p.camera,
        p.focalLength,
        p.aperture,
        p.iso,
        p.situation,
        p.genre,
        p.captureDate,
        author.name,
        author.handle,
        author.area
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      const locNormalizedMatch = galleryExactLocation !== rawQuery && p.location && isSameCityArea(p.location, rawQuery);
      return (
        haystack.includes(query) ||
        haystack.includes(cleanHandleQuery) ||
        locNormalizedMatch
      );
    });
  }

  if (sortMode === "popular") {
    filtered.sort((a, b) => b.likes - a.likes);
  } else {
    filtered.sort((a, b) => Number(b.id) - Number(a.id));
  }

  if (filtered.length === 0) {
    emptyMsg.style.display = "block";
    return;
  }
  emptyMsg.style.display = "none";
  filtered.forEach(post => {
    grid.appendChild(createPhotoCard(post, false));
  });
}

document.getElementById("gallerySearchForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (supabaseClient) {
    await Promise.all([fetchAllProfiles(), fetchAllPosts()]);
  }
  renderGallery();
});

document.getElementById("gallerySearchInput").addEventListener("input", renderGallery);
document.getElementById("gallerySortSelect").addEventListener("change", renderGallery);

// ===== 写真詳細ページ =====
function renderPostDetail(postId = activeDetailPostId) {
  const post = posts.find(p => String(p.id) === String(postId));
  if (!post) return;
  activeDetailPostId = post.id;
  const author = users[post.userId] || currentUser;

  const mediaTag = post.type === "video"
    ? `<video src="${escapeHtml(post.src)}" controls autoplay loop onerror="handleMediaError(this, 'video')"></video>`
    : `<img src="${escapeHtml(post.src)}" alt="${escapeHtml(post.caption)}" onerror="handleMediaError(this, 'image')">`;

  const detailPage = document.getElementById("page-detail");
  detailPage.classList.remove("ambience-dawn", "ambience-day", "ambience-dusk", "ambience-night");
  const hour = getPostCaptureDate(post).getHours();
  detailPage.classList.add(hour < 6 ? "ambience-night" : hour < 11 ? "ambience-dawn" : hour < 16 ? "ambience-day" : hour < 20 ? "ambience-dusk" : "ambience-night");
  const hasPrivateNote = isCurrentUserOwner(post.userId) && post.shootingNote;
  const container = document.getElementById("detailContainer");
  container.innerHTML = `
    <div class="detail-media"><div class="detail-media-frame ${getAspectRatioClass(post.aspectRatio || "4/3")}">${mediaTag}</div></div>
    <div class="detail-info">
      <div class="detail-author-box" onclick="openUserProfile('${author.id}')">
        <img src="${escapeHtml(author.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(author.name)}" onerror="this.src='${DEFAULT_AVATAR}'">
        <div>
          <strong>${escapeHtml(author.name)}</strong>
          <div style="font-size:0.8rem; color:#767570;">${escapeHtml(author.handle || "")}${t("detail.tapProfile")}</div>
        </div>
      </div>
      <p class="detail-caption">${escapeHtml(post.caption)}</p>
      <p class="detail-location">📍 ${t("detail.location")}: ${escapeHtml(post.location || t("detail.unset"))}</p>
      ${post.genre ? `<p class="detail-genre">${t("detail.genre")}: ${escapeHtml(t(`genre.${post.genre}`))}</p>` : ""}
      <table class="exif-table">
        <tr><th>${t("detail.camera")}</th><td>${escapeHtml(post.camera || t("detail.unset"))}</td></tr>
        <tr><th>${t("detail.focal")}</th><td>${escapeHtml(post.focalLength || t("detail.unset"))}</td></tr>
        <tr><th>${t("detail.aperture")}</th><td>${escapeHtml(post.aperture || t("detail.unset"))}</td></tr>
        <tr><th>${t("detail.iso")}</th><td>${escapeHtml(post.iso || t("detail.unset"))}</td></tr>
        <tr><th>${t("detail.situation")}</th><td>${escapeHtml(post.situation || t("detail.unset"))}</td></tr>
        ${hasPrivateNote ? `<tr><th>${t("detail.shootingNote")}</th><td class="private-note-cell"></td></tr>` : ""}
      </table>
      <div class="photo-feedback">
        <p>${currentLang === "en" ? "A few ways to share what you noticed" : "写真の好きなところを伝えてみる"}</p>
        <div id="photoFeedbackSuggestions" class="feedback-suggestions"></div>
      </div>
      <div class="card-actions">
        <button class="action-btn ${post.likedByMe ? "liked" : ""}" type="button" onclick="toggleLike(${post.id}, true)">
          ${post.likedByMe ? `♥ ${t("detail.liked")}` : `♡ ${t("detail.like")}`} <span class="metric-count">(${post.likes})</span>
        </button>
        <button class="action-btn" type="button" onclick="openCommentModal(${post.id})">
          💬 ${t("detail.comment")} <span class="metric-count">(${post.comments.length})</span>
        </button>
        <button class="action-btn" type="button" onclick="openShareModal(${post.id})">
          ↗ ${t("detail.share")} <span class="metric-count">(${post.shares})</span>
        </button>
      </div>
    </div>
  `;
  if (hasPrivateNote) {
    container.querySelector(".private-note-cell").textContent = post.shootingNote;
  }
  const feedback = currentLang === "en"
    ? ["I love how the composition holds the light.", "The softness of this lens really works here.", "The colors leave such a lovely aftertaste."]
    : ["この構図と光の捉え方が好きです", "このレンズのボケ味が活きていますね", "色の余韻がとても心地いいです"];
  const feedbackContainer = document.getElementById("photoFeedbackSuggestions");
  feedback.forEach(phrase => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "feedback-chip";
    button.textContent = phrase;
    button.addEventListener("click", () => openPhotoFeedback(post.id, phrase));
    feedbackContainer.appendChild(button);
  });
}

function openPhotoFeedback(postId, phrase) {
  openCommentModal(postId);
  document.getElementById("commentInput").value = phrase;
}

function openPostDetail(postId) {
  if (!isRegistered) {
    navigateTo("signup");
    return;
  }
  activeDetailPostId = postId;
  renderPostDetail(postId);
  navigateTo("detail");
}

// ===== いいね（投稿者本人への通知送信） =====
async function toggleLike(postId, refreshDetail = false) {
  const post = posts.find(p => String(p.id) === String(postId));
  if (!post) return;

  if (post.likedByMe) {
    post.likedByMe = false;
    post.likes = Math.max(0, post.likes - 1);
    showToast(t("toast.unliked"));
  } else {
    post.likedByMe = true;
    post.likes += 1;
    showToast(t("toast.liked"));

    if (!isCurrentUserOwner(post.userId) && post.userId) {
      await pushNotificationToRecipient({
        recipientId: post.userId,
        type: "like",
        postId: post.id,
        postThumb: post.type === "image" ? post.src : null
      });
    }
  }

  if (supabaseClient && typeof post.id === "number" && post.id < 1000000000000) {
    const { data, error } = await supabaseClient.rpc("adjust_post_likes", {
      p_post_id: post.id,
      p_delta: post.likedByMe ? 1 : -1
    });
    if (error) {
      console.error("Failed to update post likes:", error);
      showToast(error.message);
    } else if (typeof data === "number") {
      post.likes = data;
    }
  }

  saveStateToStorage();

  if (refreshDetail || currentPageName === "detail") {
    openPostDetail(postId);
  }
  renderGallery();
  renderProfile();
}

// ===== シェアポップアップ =====
function openShareModal(postId) {
  activeSharePostId = postId;
  updateShareModalOptions();
  openModal("shareModal");
}

// シェア用のURL。サーバー側でプレビュー（OGP）を返す /p/<シェアID> を使い、
// 投稿番号は外に出さない。シェアIDがまだない投稿はアプリ内のリンクにする。
function buildPostShareUrl(post) {
  if (post.shareId) return `${window.location.origin}/p/${encodeURIComponent(post.shareId)}`;
  return `${window.location.origin}/#detail?post=${encodeURIComponent(post.id)}`;
}

function truncateShareText(text, maxLength) {
  const chars = Array.from(String(text || "").replace(/\s+/g, " ").trim());
  return chars.length > maxLength ? `${chars.slice(0, maxLength - 1).join("")}…` : chars.join("");
}

// URLと一緒に送る文。自分の投稿と他の人の投稿で言い方を変える。
function buildPostShareText(post, { withHashtag = false } = {}) {
  const caption = truncateShareText(post.caption, 60);
  const quoted = caption ? (currentLang === "en" ? `"${caption}"` : `「${caption}」`) : "";
  let lead;
  if (isCurrentUserOwner(post.userId)) {
    lead = t("share.textOwn");
  } else {
    const author = users[post.userId]?.name || "HIBI Member";
    lead = t("share.textOther").replace("{name}", author);
  }
  const lines = [quoted, lead].filter(Boolean);
  if (withHashtag) lines.push(t("share.hashtag"));
  return lines.join("\n");
}

function updateShareModalOptions() {
  const nativeBtn = document.getElementById("shareNativeBtn");
  if (nativeBtn) nativeBtn.style.display = typeof navigator.share === "function" ? "" : "none";
}

async function executeShareChannel(channel) {
  const post = posts.find(p => String(p.id) === String(activeSharePostId));
  if (!post) return;

  const shareUrl = buildPostShareUrl(post);
  const shareText = buildPostShareText(post);

  if (channel === "native") {
    try {
      await navigator.share({ title: t("share.nativeTitle"), text: shareText, url: shareUrl });
    } catch (err) {
      // キャンセルされた場合は何もしない
      return;
    }
  } else if (channel === "x") {
    const xText = buildPostShareText(post, { withHashtag: true });
    const xUrl = `https://x.com/intent/post?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(shareUrl)}`;
    window.open(xUrl, "_blank", "noopener");
    showToast(t("toast.sharedX"));
  } else if (channel === "line") {
    const lineUrl = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
    window.open(lineUrl, "_blank", "noopener");
    showToast(t("toast.sharedLine"));
  } else if (channel === "instagram") {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(`${shareText}\n${shareUrl}`).catch(() => {});
    }
    window.open("https://www.instagram.com/", "_blank", "noopener");
    showToast(t("toast.sharedInsta"));
  } else if (channel === "email") {
    const mailtoUrl = `mailto:?subject=${encodeURIComponent(t("share.emailSubject"))}&body=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;
    window.location.href = mailtoUrl;
    showToast(t("toast.sharedEmail"));
  } else {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    showToast(t("toast.sharedCopy"));
  }

  post.shares += 1;
  if (supabaseClient && typeof post.id === "number" && post.id < 1000000000000) {
    const { data, error } = await supabaseClient.rpc("increment_post_shares", { p_post_id: post.id });
    if (error) {
      console.error("Failed to update post shares:", error);
    } else if (typeof data === "number") {
      post.shares = data;
    }
  }
  saveStateToStorage();

  closeModal("shareModal");
  if (currentPageName === "detail") {
    openPostDetail(post.id);
  }
  renderGallery();
  renderProfile();
}

// ===== コメントモーダル =====
function openCommentModal(postId) {
  activeCommentPostId = postId;
  renderCommentList();
  openModal("commentModal");
}

function renderCommentList() {
  const post = posts.find(p => String(p.id) === String(activeCommentPostId));
  const listEl = document.getElementById("commentList");
  if (!post) return;

  listEl.replaceChildren();
  if (!post.comments.length) {
    const empty = document.createElement("p");
    empty.className = "notification-empty";
    empty.textContent = currentLang === "en" ? "No comments yet." : "まだコメントはありません。";
    listEl.appendChild(empty);
    return;
  }

  post.comments.forEach(comment => {
    const row = document.createElement("div");
    row.className = "comment-item";
    const author = document.createElement("strong");
    author.textContent = comment.user;
    row.append(author, document.createTextNode(`: ${comment.text}`));
    listEl.appendChild(row);
  });
}

document.getElementById("commentForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("commentInput");
  const text = input.value.trim();
  if (!text) return;

  const post = posts.find(p => String(p.id) === String(activeCommentPostId));
  if (post) {
    const comment = { user: currentUser.name, text };
    const isRemotePost = supabaseClient && isRegistered &&
      currentUser.id !== "me" &&
      typeof post.id === "number" &&
      post.id < 1000000000000;
    if (isRemotePost) {
      const { data, error } = await supabaseClient
        .from("post_comments")
        .insert({ post_id: post.id, user_id: currentUser.id, body: text })
        .select()
        .single();
      if (error) {
        console.error("Failed to post comment:", error);
        showToast(error.code === "42501" ? t("toast.postPermissionDenied") : error.message);
        return;
      }
      comment.dbId = data.id;
    }

    post.comments.push(comment);
    if (!isCurrentUserOwner(post.userId) && post.userId) {
      await pushNotificationToRecipient({
        recipientId: post.userId,
        type: "comment",
        postId: post.id,
        postThumb: post.type === "image" ? post.src : null
      });
    }
    input.value = "";
    saveStateToStorage();
    renderCommentList();
    renderGallery();
    renderProfile();
  }
});

// ===== AIによる写真分析（Supabase Edge Function「analyze-photo」経由で Claude を呼ぶ） =====
function mapAiFields(row) {
  return {
    aiHasPerson: row.ai_has_person ?? null,
    aiSubject: row.ai_subject || "",
    aiTags: Array.isArray(row.ai_tags) ? row.ai_tags : [],
    aiSummary: row.ai_summary || ""
  };
}

function applyAiResultToPost(result) {
  if (!result || result.error || result.skipped || result.refused) return;
  const post = posts.find(item => String(item.id) === String(result.id));
  if (!post) return;
  post.aiHasPerson = !!result.has_person;
  post.aiSubject = result.subject || "";
  post.aiTags = Array.isArray(result.tags) ? result.tags : [];
}

// 投稿の保存は待たせずに、裏で分析を依頼する（失敗しても投稿には影響しない）
function requestPhotoAnalysis(postId) {
  if (!supabaseClient?.functions || !postId) return;
  supabaseClient.functions
    .invoke("analyze-photo", { body: { post_id: postId } })
    .then(({ data, error }) => {
      if (error) {
        console.warn("Photo analysis unavailable:", error.message || error);
        return;
      }
      (data?.analyzed || []).forEach(applyAiResultToPost);
      saveStateToStorage();
    })
    .catch(err => console.warn("Photo analysis unavailable:", err));
}

document.getElementById("aiBackfillBtn").addEventListener("click", async () => {
  const btn = document.getElementById("aiBackfillBtn");
  const status = document.getElementById("aiBackfillStatus");
  const format = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));
  if (!supabaseClient?.functions || !isRegistered || currentUser.id === "me") {
    status.textContent = t("ai.backfillFailed");
    return;
  }
  btn.disabled = true;
  let done = 0;
  let remaining = 0;
  try {
    // 1回の呼び出しで最大10枚。止まらないよう最大5回（50枚）まで続けて実行する
    for (let round = 0; round < 5; round++) {
      status.textContent = format("ai.backfillRunning", { done });
      const { data, error } = await supabaseClient.functions.invoke("analyze-photo", { body: { backfill: true } });
      if (error) throw error;
      const analyzed = data?.analyzed || [];
      analyzed.forEach(applyAiResultToPost);
      done += analyzed.filter(item => !item.error).length;
      remaining = data?.remaining || 0;
      if (!analyzed.length || !remaining) break;
    }
    status.textContent = remaining
      ? format("ai.backfillMore", { done, remaining })
      : format("ai.backfillDone", { done });
    await fetchAllPosts();
  } catch (err) {
    console.error("Backfill failed:", err);
    status.textContent = t("ai.backfillFailed");
  } finally {
    btn.disabled = false;
  }
});

// ===== 撮りたい人・撮られたい人マッチング =====
// 被写体・モデルとして撮られたい人のサイン
const MODEL_SIDE_PATTERNS = [
  /被写体(活動|やって|になり|として|してい)/, /撮られたい/, /撮って(ほしい|欲しい|ください|下さい)/,
  /サロモ/, /モデル(活動|やって|してい|経験|になり)/, /作品撮りモデル/, /\bmodel(ing)?\b/i, /撮影モデル/
];
// 人物を撮る写真家のサイン
const PHOTOGRAPHER_SIDE_PATTERNS = [
  /ポートレート/, /ポトレ/, /\bportrait/i, /人物(写真|撮影)/, /撮影依頼/, /ポートフォリオ/, /\bportfolio/i,
  /撮ります/, /撮影します/, /カメラマン/, /フォトグラファー/, /\bphotographer/i, /被写体(さん)?募集/, /モデル(さん)?募集/, /作品撮り/
];

let activeMatchRole = "model";

function findPatternWord(text, patterns) {
  for (const pattern of patterns) {
    const match = String(text || "").match(pattern);
    if (match) return match[0];
  }
  return "";
}

function formatRoleText(key, values) {
  return Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));
}

function scoreUserForRole(user, userPosts, role, keyword) {
  let score = 0;
  const reasons = [];
  const highlight = [];
  const patterns = role === "model" ? MODEL_SIDE_PATTERNS : PHOTOGRAPHER_SIDE_PATTERNS;

  if (role === "model" && user.wantsToBeShot) {
    score += 6;
    reasons.push(t("role.reasonWantsBeShot"));
  }
  if (role === "photographer" && user.wantsToShoot) {
    score += 6;
    reasons.push(t("role.reasonWantsShoot"));
  }

  const bioWord = findPatternWord(user.bio, patterns);
  if (bioWord) {
    score += 3;
    reasons.push(formatRoleText("role.reasonBio", { kw: bioWord }));
  }

  let captionHits = 0;
  let captionWord = "";
  userPosts.forEach(post => {
    const word = findPatternWord(`${post.caption || ""} ${post.situation || ""}`, patterns);
    if (word) {
      captionHits++;
      captionWord = captionWord || word;
      highlight.push(post);
    }
  });
  if (captionHits) {
    score += Math.min(3, captionHits * (role === "model" ? 1.5 : 1));
    reasons.push(formatRoleText("role.reasonCaption", { kw: captionWord }));
  }

  if (role === "photographer") {
    const portraits = userPosts.filter(post => post.aiSubject === "portrait");
    const people = userPosts.filter(post => post.aiSubject === "people" || (post.aiHasPerson && post.aiSubject !== "portrait" && post.aiSubject !== "self_portrait"));
    const genrePortraits = userPosts.filter(post => post.genre === "portrait" && post.aiSubject !== "portrait");
    if (portraits.length) {
      score += Math.min(6, portraits.length * 2);
      reasons.push(formatRoleText("role.reasonAiPortrait", { n: portraits.length }));
      highlight.unshift(...portraits);
    }
    if (people.length) {
      score += Math.min(2, people.length * 0.5);
      reasons.push(formatRoleText("role.reasonAiPeople", { n: people.length }));
      highlight.push(...people);
    }
    if (genrePortraits.length) {
      score += Math.min(3, genrePortraits.length);
      reasons.push(formatRoleText("role.reasonGenre", { n: genrePortraits.length }));
      highlight.push(...genrePortraits);
    }
  } else {
    const selfPortraits = userPosts.filter(post => post.aiSubject === "self_portrait");
    if (selfPortraits.length) {
      score += Math.min(3, selfPortraits.length * 1.5);
      reasons.push(formatRoleText("role.reasonAiSelf", { n: selfPortraits.length }));
      highlight.unshift(...selfPortraits);
    }
  }

  if (keyword) {
    const lower = keyword.toLowerCase();
    const keywordPosts = userPosts.filter(post =>
      [post.caption, post.situation, post.location, post.aiSummary, ...(post.aiTags || [])]
        .filter(Boolean).join(" ").toLowerCase().includes(lower));
    const inBio = String(user.bio || "").toLowerCase().includes(lower);
    if (!keywordPosts.length && !inBio) return null;
    score += 2;
    reasons.push(formatRoleText("role.reasonKeyword", { kw: keyword }));
    highlight.unshift(...keywordPosts);
  }

  if (score <= 0) return null;
  const uniqueHighlight = [...new Map(highlight.map(post => [post.id, post])).values()]
    .filter(post => post.type !== "video" && post.src)
    .slice(0, 3);
  return { user, score, reasons, highlight: uniqueHighlight };
}

function renderRoleMatching(area = "") {
  const container = document.getElementById("roleMatchResults");
  if (!container) return;
  const keyword = (document.getElementById("roleKeywordInput")?.value || "").trim();
  const nearOnly = document.getElementById("roleNearOnlyInput")?.checked;
  const targetArea = (area || document.getElementById("areaInput")?.value || currentUser.area || "").trim();

  const candidates = Object.values(users).filter(user =>
    user && user.id && user.id !== "me" && user.id !== currentUser.id);
  const results = candidates
    .map(user => {
      const userPosts = posts.filter(post => post.userId === user.id);
      if (nearOnly && targetArea) {
        const nearUser = user.area && isSameCityArea(user.area, targetArea);
        const nearPost = userPosts.some(post => post.location && isSameCityArea(post.location, targetArea));
        if (!nearUser && !nearPost) return null;
      }
      return scoreUserForRole(user, userPosts, activeMatchRole, keyword);
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  container.replaceChildren();
  if (!results.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state-msg";
    empty.style.gridColumn = "1 / -1";
    empty.textContent = t("role.empty");
    container.appendChild(empty);
    return;
  }

  results.forEach(({ user, reasons, highlight }) => {
    const card = document.createElement("div");
    card.className = "photographer-card role-card";

    const top = document.createElement("div");
    top.className = "photographer-card-top";
    const avatar = document.createElement("img");
    avatar.src = user.avatar || DEFAULT_AVATAR;
    avatar.alt = user.name || "";
    avatar.onerror = () => { avatar.src = DEFAULT_AVATAR; };
    const nameWrap = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = user.name || "";
    const meta = document.createElement("div");
    meta.className = "photographer-meta";
    meta.textContent = [user.handle, user.area].filter(Boolean).join(" ・ ");
    nameWrap.append(name, meta);
    top.append(avatar, nameWrap);

    const chips = document.createElement("div");
    chips.className = "role-reasons";
    reasons.slice(0, 4).forEach(reason => {
      const chip = document.createElement("span");
      chip.className = "role-reason-chip";
      chip.textContent = reason;
      chips.appendChild(chip);
    });

    card.append(top, chips);

    if (highlight.length) {
      const thumbs = document.createElement("div");
      thumbs.className = "role-thumbs";
      highlight.forEach(post => {
        const img = document.createElement("img");
        img.src = post.src;
        img.alt = post.caption || "";
        img.loading = "lazy";
        img.onerror = () => img.remove();
        img.addEventListener("click", () => openPostDetail(post.id));
        thumbs.appendChild(img);
      });
      card.appendChild(thumbs);
    }

    const actions = document.createElement("div");
    actions.className = "role-card-actions";
    const profileBtn = document.createElement("button");
    profileBtn.type = "button";
    profileBtn.className = "btn-light-border";
    profileBtn.textContent = t("nav.profile");
    profileBtn.addEventListener("click", () => openUserProfile(user.id));
    const dmBtn = document.createElement("button");
    dmBtn.type = "button";
    dmBtn.className = "btn-solid-dark";
    dmBtn.textContent = t("profile.msgBtn");
    dmBtn.addEventListener("click", () => startDmWithUser(user.id));
    actions.append(profileBtn, dmBtn);
    card.appendChild(actions);

    container.appendChild(card);
  });
}

document.querySelectorAll(".role-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    activeMatchRole = tab.dataset.role;
    document.querySelectorAll(".role-tab").forEach(other => {
      const active = other === tab;
      other.classList.toggle("active", active);
      other.setAttribute("aria-selected", active ? "true" : "false");
    });
    renderRoleMatching();
  });
});
document.getElementById("roleSearchForm").addEventListener("submit", e => {
  e.preventDefault();
  renderRoleMatching();
});
document.getElementById("roleNearOnlyInput").addEventListener("change", () => renderRoleMatching());

// ===== 撮影仲間マッチング（人気撮影スポット＋周辺のフォトグラファー） =====
// スポットから開いたときは、その場所名だけで絞り込む（同じ都市の別の場所は含めない）
var galleryExactLocation = "";

// みんなの投稿の撮影場所から、指定エリア周辺でよく撮られている場所を集計する
function getPopularSpots(area) {
  const target = (area || "").trim();
  if (!target) return [];
  const targetPref = extractPrefecture(target);
  const spots = new Map();
  posts.forEach(post => {
    const location = (post.location || "").trim();
    if (!location) return;
    const near = isSameCityArea(location, target) ||
      (targetPref && extractPrefecture(location) === targetPref);
    if (!near) return;
    const key = katakanaToHiragana(location.toLowerCase().replace(/[\s　・,、]+/g, ""));
    if (!spots.has(key)) spots.set(key, { name: location, posts: [], likes: 0, authors: new Set() });
    const spot = spots.get(key);
    spot.posts.push(post);
    spot.likes += post.likes || 0;
    if (post.userId) spot.authors.add(post.userId);
  });
  return [...spots.values()]
    .map(spot => {
      const bands = new Map();
      spot.posts.forEach(post => {
        if (!hasRealCaptureDate(post)) return;
        const band = getPhotoTimeBand(getPostCaptureDate(post));
        bands.set(band, (bands.get(band) || 0) + 1);
      });
      const topBand = [...bands.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
      const cover = [...spot.posts]
        .filter(post => post.type !== "video" && post.src)
        .sort((a, b) => (b.likes || 0) - (a.likes || 0))[0] || null;
      // 投稿者の多さを重視し、同じ人の連投だけで上位にならないようにする
      const score = spot.authors.size * 3 + spot.posts.length + spot.likes * 0.5;
      return { ...spot, topBand, cover, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

function renderPopularSpots(area) {
  const list = document.getElementById("popularSpotsList");
  const title = document.getElementById("popularSpotsTitle");
  if (!list) return;
  const target = (area || "").trim();
  title.textContent = target
    ? (currentLang === "en" ? `Popular photo spots near "${target}"` : `「${target}」周辺の人気撮影スポット`)
    : t("spots.title");
  list.replaceChildren();
  const spots = getPopularSpots(target);
  if (!spots.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state-msg";
    empty.style.gridColumn = "1 / -1";
    empty.textContent = t("spots.empty");
    list.appendChild(empty);
    return;
  }
  spots.forEach((spot, index) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "spot-card";
    const thumb = document.createElement("div");
    thumb.className = "spot-thumb";
    if (spot.cover) {
      const img = document.createElement("img");
      img.src = spot.cover.src;
      img.alt = spot.name;
      img.loading = "lazy";
      img.onerror = () => img.remove();
      thumb.appendChild(img);
    }
    const rank = document.createElement("span");
    rank.className = "spot-rank";
    rank.textContent = String(index + 1);
    thumb.appendChild(rank);
    const info = document.createElement("div");
    info.className = "spot-info";
    const name = document.createElement("strong");
    name.textContent = spot.name;
    const meta = document.createElement("span");
    meta.className = "spot-meta";
    meta.textContent = `${spot.posts.length}${t("spots.photos")}`;
    info.append(name, meta);
    if (spot.topBand) {
      const band = document.createElement("span");
      band.className = "spot-band";
      band.textContent = `${spot.topBand}${t("spots.oftenAt")}`;
      info.appendChild(band);
    }
    card.append(thumb, info);
    card.title = t("spots.see");
    card.addEventListener("click", () => {
      navigateTo("gallery");
      // ページ移動で検索欄がクリアされるため、移動後に場所名を入れて絞り込む
      const input = document.getElementById("gallerySearchInput");
      if (input) input.value = spot.name;
      galleryExactLocation = spot.name;
      renderGallery();
    });
    list.appendChild(card);
  });
}

function renderMatching(areaQuery = "") {
  if (!currentUser.area) {
    showToast(t("toast.needLocation"));
    viewedProfileUserId = currentUser.id !== "me" ? currentUser.id : "me";
    navigateTo("profile", { replace: true });
    return;
  }

  const rawQuery = (areaQuery || currentUser.area || "").trim();
  const formattedTargetArea = formatLocationDisplay(rawQuery);
  const bannerEl = document.getElementById("matchingMyLocationBanner");
  bannerEl.textContent = currentLang === "en"
    ? `Your registered location: ${currentUser.area}`
    : `あなたの登録エリア：${currentUser.area}`;


  document.getElementById("matchingResultTitle").textContent = formattedTargetArea
    ? (currentLang === "en" ? `Photographers near "${formattedTargetArea}"` : `「${formattedTargetArea}」周辺のフォトグラファー`)
    : t("matching.titleDefault");

  renderPopularSpots(formattedTargetArea);
  renderRoleMatching(formattedTargetArea);

  const listContainer = document.getElementById("photographerList");
  listContainer.innerHTML = "";

  const otherUsers = Object.values(users).filter(u => u && u.id !== "me" && u.id !== currentUser.id && u.area);
  const matched = formattedTargetArea
    ? otherUsers.filter(u => isSameCityArea(u.area, formattedTargetArea))
    : [];

  if (matched.length === 0) {
    const emptyText = formattedTargetArea
      ? (currentLang === "en"
          ? `No registered photo partners found around "${escapeHtml(formattedTargetArea)}" yet.`
          : `「${escapeHtml(formattedTargetArea)}」周辺に登録されている撮影仲間はまだありません。`)
      : t("matching.emptyPrompt");
    listContainer.innerHTML = `<p class="empty-state-msg" style="grid-column: 1 / -1;">${emptyText}</p>`;
    return;
  }

  matched.forEach(user => {
    const card = document.createElement("div");
    card.className = "photographer-card";
    card.innerHTML = `
      <div class="photographer-card-top">
        <img src="${escapeHtml(user.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(user.name)}" onerror="this.src='${DEFAULT_AVATAR}'">
        <div>
          <strong>${escapeHtml(user.name)}</strong>
          <div class="photographer-meta">${user.handle ? `${escapeHtml(user.handle)} ・ ` : ""}${currentLang === "en" ? "Area" : "活動エリア"}: ${escapeHtml(user.area)}</div>
        </div>
      </div>
      ${user.bio ? `<p style="font-size:0.84rem; margin:0;">${escapeHtml(user.bio)}</p>` : ""}
      <div style="display:flex; gap:8px; margin-top:auto;">
        <button class="btn-light-border" type="button" style="flex:1;" onclick="openUserProfile('${user.id}')">${t("nav.profile")}</button>
        <button class="btn-solid-dark" type="button" style="flex:1;" onclick="startDmWithUser('${user.id}')">${t("profile.msgBtn")}</button>
      </div>
    `;
    listContainer.appendChild(card);
  });
}

document.getElementById("matchingSearchForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isRegistered) {
    navigateTo("signup");
    return;
  }
  if (!currentUser.area) {
    showToast(t("toast.needLocation"));
    viewedProfileUserId = currentUser.id !== "me" ? currentUser.id : "me";
    navigateTo("profile");
    return;
  }
  await fetchAllProfiles();
  const val = document.getElementById("areaInput").value.trim() || currentUser.area;
  renderMatching(val);
});

// ===== アイコン拡大＆フォロワー／フォロー中一覧モーダル =====
function openAvatarZoomModal(src, titleText) {
  const img = document.getElementById("avatarZoomImg");
  const title = document.getElementById("avatarZoomTitle");
  if (img) img.src = src || DEFAULT_AVATAR;
  if (title) title.textContent = titleText || "プロフィールアイコン";
  openModal("avatarZoomModal");
}

function openFollowListModal(mode, targetUser) {
  const titleEl = document.getElementById("followListModalTitle");
  const itemsEl = document.getElementById("followListItems");
  if (!titleEl || !itemsEl) return;

  const isFollowers = mode === "followers";
  titleEl.textContent = isFollowers
    ? `${targetUser.name} - ${t("profile.followers")}`
    : `${targetUser.name} - ${t("profile.following")}`;

  const idList = isFollowers
    ? (targetUser.followerIds || [])
    : (targetUser.followingIds || []);

  if (idList.length === 0) {
    itemsEl.innerHTML = `<p class="notification-empty">${currentLang === "en" ? "No users yet." : "表示できるユーザーはまだいません。"}</p>`;
    openModal("followListModal");
    return;
  }

  itemsEl.innerHTML = "";
  idList.forEach(uid => {
    const person = users[uid] || {
      id: uid,
      name: currentLang === "en" ? "Member" : "メンバー",
      handle: "",
      avatar: DEFAULT_AVATAR
    };
    const row = document.createElement("div");
    row.className = "follow-user-row";
    row.onclick = () => {
      closeModal("followListModal");
      openUserProfile(person.id);
    };
    row.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px;">
        <img src="${escapeHtml(person.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(person.name)}" class="notification-avatar" onerror="this.src='${DEFAULT_AVATAR}'">
        <div>
          <strong style="font-size:0.9rem;">${escapeHtml(person.name)}</strong>
          ${person.handle ? `<div class="photographer-meta">${escapeHtml(person.handle)}</div>` : ""}
        </div>
      </div>
      <span style="font-size:0.8rem; color:#767570;">→</span>
    `;
    itemsEl.appendChild(row);
  });

  openModal("followListModal");
}

// ===== プロフィール画面 =====
function openUserProfile(userId) {
  if (!isRegistered && userId !== "me") {
    navigateTo("signup");
    return;
  }
  viewedProfileUserId = userId;
  navigateTo("profile");
}

function viewMyProfile() {
  viewedProfileUserId = currentUser.id !== "me" ? currentUser.id : "me";
  navigateTo("profile");
}

function renderProfileLikedPosts() {
  const likedGrid = document.getElementById("profileLikedGrid");
  const likedEmpty = document.getElementById("profileLikedEmptyMsg");
  if (!likedGrid || !likedEmpty) return;

  likedGrid.innerHTML = "";
  const likedPosts = posts.filter(p => p.likedByMe);

  if (likedPosts.length === 0) {
    likedEmpty.style.display = "block";
    return;
  }

  likedEmpty.style.display = "none";
  likedPosts.forEach(post => {
    likedGrid.appendChild(createPhotoCard(post, false));
  });
}

function renderProfileArchive(userPosts, isMe) {
  const section = document.getElementById("profileArchiveSection");
  if (!section) return;
  section.style.display = isMe ? "block" : "none";
  if (!isMe) return;

  const groupsContainer = document.getElementById("profileArchiveGroups");
  const empty = document.getElementById("profileArchiveEmpty");
  const memoryCard = document.getElementById("profileMemoryCard");
  const groupMode = document.getElementById("archiveGroupSelect").value;
  const now = new Date();
  const memory = userPosts.find(post => {
    const date = getPostCaptureDate(post);
    return date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate() &&
      date.getFullYear() < now.getFullYear();
  });
  renderMemoryCard(memoryCard, memory, t("archive.lastYear"));
  groupsContainer.replaceChildren();

  if (!userPosts.length) {
    empty.style.display = "block";
    return;
  }
  empty.style.display = "none";

  const groups = new Map();
  userPosts.forEach(post => {
    const date = getPostCaptureDate(post);
    let key;
    if (groupMode === "time") {
      key = getPhotoTimeBand(date);
    } else if (groupMode === "location") {
      key = post.location || (currentLang === "en" ? "Location not set" : "場所未設定");
    } else if (groupMode === "seasonBest") {
      const seasonNames = currentLang === "en" ? ["Spring", "Summer", "Autumn", "Winter"] : ["春", "夏", "秋", "冬"];
      // 12〜2月の冬は12月の年にまとめる
      const seasonYear = date.getMonth() < 2 ? date.getFullYear() - 1 : date.getFullYear();
      key = currentLang === "en"
        ? `${seasonNames[getSeasonIndex(date)]} ${seasonYear}`
        : `${seasonYear}年の${seasonNames[getSeasonIndex(date)]}`;
    } else if (groupMode === "placeTime") {
      const location = post.location || (currentLang === "en" ? "Location not set" : "場所未設定");
      key = `${location} · ${getPhotoTimeBand(date)}`;
    } else {
      key = new Intl.DateTimeFormat(currentLang === "en" ? "en-US" : "ja-JP", {
        year: "numeric",
        month: "long"
      }).format(date);
    }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(post);
  });

  [...groups.entries()]
    .sort((a, b) => getPostCaptureDate(b[1][0]) - getPostCaptureDate(a[1][0]))
    .forEach(([title, groupPosts]) => {
      const group = document.createElement("section");
      group.className = "archive-group";
      const heading = document.createElement("h3");
      heading.textContent = title;
      const grid = document.createElement("div");
      grid.className = "photo-grid";
      const ordered = groupMode === "seasonBest"
        // いいね数・コメント数が多い順に上位3枚（同数なら新しい順）
        ? [...groupPosts].sort((a, b) =>
            ((b.likes || 0) + (b.comments?.length || 0)) - ((a.likes || 0) + (a.comments?.length || 0)) ||
            getPostCaptureDate(b) - getPostCaptureDate(a)).slice(0, 3)
        : groupPosts.sort((a, b) => getPostCaptureDate(b) - getPostCaptureDate(a));
      ordered.forEach(post => grid.appendChild(createPhotoCard(post, true)));
      group.append(heading, grid);
      groupsContainer.appendChild(group);
    });
}

document.getElementById("archiveGroupSelect").addEventListener("change", () => {
  const targetId = viewedProfileUserId === "me" && currentUser.id !== "me" ? currentUser.id : viewedProfileUserId;
  const user = users[targetId] || currentUser;
  const isMe = user.id === "me" || (currentUser.id !== "me" && user.id === currentUser.id);
  const userPosts = posts.filter(post => post.userId === user.id || (isMe && isCurrentUserOwner(post.userId)));
  renderProfileArchive(userPosts, isMe);
});

function renderProfile() {
  const targetId = viewedProfileUserId === "me" && currentUser.id !== "me" ? currentUser.id : viewedProfileUserId;
  const user = users[targetId] || currentUser;
  const isMe = user.id === "me" || (currentUser.id !== "me" && user.id === currentUser.id);
  const userPosts = posts.filter(p => p.userId === user.id || (isMe && isCurrentUserOwner(p.userId)));
  renderProfileArchive(userPosts, isMe);

  document.getElementById("otherUserBackBtn").style.display = isMe ? "none" : "inline-block";
  const avatarEl = document.getElementById("profileAvatar");
  avatarEl.src = user.avatar || DEFAULT_AVATAR;
  avatarEl.className = `profile-avatar ${getAspectRatioClass(user.avatarRatio || "1/1")}`;
  avatarEl.onerror = () => { avatarEl.src = DEFAULT_AVATAR; };
  avatarEl.onclick = () => openAvatarZoomModal(user.avatar || DEFAULT_AVATAR, user.name);

  document.getElementById("profileName").textContent = user.name;
  const handleEl = document.getElementById("profileHandle");
  handleEl.textContent = user.handle || "";
  handleEl.style.display = user.handle ? "block" : "none";

  const bioEl = document.getElementById("profileBio");
  bioEl.textContent = user.bio || "";
  bioEl.style.display = user.bio ? "block" : "none";

  const locTag = document.getElementById("profileLocationTag");
  locTag.textContent = user.area
    ? `📍 ${currentLang === "en" ? "Area" : "活動エリア"}: ${user.area}`
    : "";

  document.getElementById("profilePostCount").textContent = userPosts.length;
  document.getElementById("profileFollowerCount").textContent = user.followers;
  document.getElementById("profileFollowingCount").textContent = user.following;

  document.getElementById("openFollowersBtn").onclick = () => openFollowListModal("followers", user);
  document.getElementById("openFollowingBtn").onclick = () => openFollowListModal("following", user);

  document.getElementById("myProfileActions").style.display = isMe ? "flex" : "none";
  document.getElementById("otherProfileActions").style.display = isMe ? "none" : "flex";

  const bottomSplit = document.getElementById("profileBottomSplit");
  if (bottomSplit) {
    bottomSplit.style.display = isMe ? "grid" : "none";
  }
  if (isMe) {
    renderNotifications();
    renderProfileLikedPosts();
  }

  document.getElementById("profileGalleryTitle").textContent = isMe
    ? t("profile.myGallery")
    : (currentLang === "en" ? `${user.name}'s Photo Gallery` : `${user.name}のフォトギャラリー`);

  if (!isMe) {
    const followBtn = document.getElementById("followUserBtn");
    followBtn.textContent = user.isFollowing ? t("profile.followingState") : t("profile.follow");
    followBtn.classList.toggle("following", !!user.isFollowing);
    followBtn.onclick = async () => {
      const nextFollow = !user.isFollowing;
      user.isFollowing = nextFollow;
      user.followerIds = Array.isArray(user.followerIds) ? [...user.followerIds] : [];
      currentUser.followingIds = Array.isArray(currentUser.followingIds) ? [...currentUser.followingIds] : [];

      if (nextFollow) {
        if (!user.followerIds.includes(currentUser.id)) user.followerIds.push(currentUser.id);
        if (!currentUser.followingIds.includes(user.id)) currentUser.followingIds.push(user.id);
        await pushNotificationToRecipient({ recipientId: user.id, type: "follow" });
        if (supabaseClient && isRegistered && currentUser.id !== "me") {
          await supabaseClient.from("follows").upsert({
            follower_id: currentUser.id,
            following_id: user.id
          });
        }
      } else {
        user.followerIds = user.followerIds.filter(id => id !== currentUser.id);
        currentUser.followingIds = currentUser.followingIds.filter(id => id !== user.id);
        if (supabaseClient && isRegistered && currentUser.id !== "me") {
          await supabaseClient
            .from("follows")
            .delete()
            .eq("follower_id", currentUser.id)
            .eq("following_id", user.id);
        }
      }

      user.followers = user.followerIds.length;
      currentUser.following = currentUser.followingIds.length;
      saveStateToStorage();
      renderProfile();
    };

    document.getElementById("messageUserBtn").onclick = () => {
      startDmWithUser(user.id);
    };
  }

  const grid = document.getElementById("profilePhotoGrid");
  const emptyMsg = document.getElementById("profileEmptyMsg");
  grid.innerHTML = "";

  if (userPosts.length === 0) {
    emptyMsg.style.display = "block";
    return;
  }
  emptyMsg.style.display = "none";
  userPosts.forEach(post => {
    grid.appendChild(createPhotoCard(post, isMe));
  });
}

// ===== 設定ページ（サインアウト・データ初期化） =====
document.getElementById("signOutBtn").addEventListener("click", async () => {
  if (supabaseClient) {
    await supabaseClient.auth.signOut();
  }
  isRegistered = false;
  currentUser = {
    id: "me",
    name: currentLang === "en" ? "Guest" : "ゲスト",
    handle: "",
    email: "",
    area: "",
    avatar: DEFAULT_AVATAR,
    avatarRatio: "1/1",
    bio: "",
    followers: 0,
    following: 0,
    followerIds: [],
    followingIds: []
  };
  users = { me: currentUser };
  posts = [];
  clearPrivateLocalData();
  syncAuthUiState();
  saveStateToStorage();
  renderProfile();
  showToast(t("toast.signedOut"));
  navigateTo("home");
});

document.getElementById("resetAllDataBtn").addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  isRegistered = false;
  registeredAccounts = [];
  posts = [];
  notifications = [];
  dmThreads = {};
  activeDmUserId = null;
  currentUser = {
    id: "me",
    name: currentLang === "en" ? "Guest" : "ゲスト",
    handle: "",
    email: "",
    area: "",
    avatar: DEFAULT_AVATAR,
    avatarRatio: "1/1",
    bio: "",
    followers: 0,
    following: 0,
    followerIds: [],
    followingIds: []
  };
  users = { me: currentUser };
  syncAuthUiState();
  renderProfile();
  showToast(t("toast.dataReset"));
  navigateTo("home");
});

// ===== プロフィール設定モーダル（初期値空白・言語＆居住地設定も統合） =====
document.getElementById("openEditProfileBtn").addEventListener("click", () => {
  document.getElementById("editNameInput").value = currentUser.name && currentUser.name !== "ゲスト" && currentUser.name !== "Guest" ? currentUser.name : "";
  document.getElementById("editHandleInput").value = currentUser.handle || "";
  document.getElementById("editBioInput").value = currentUser.bio || "";
  document.getElementById("editLocationInput").value = currentUser.area || "";
  document.getElementById("editWantsToShootInput").checked = !!currentUser.wantsToShoot;
  document.getElementById("editWantsToBeShotInput").checked = !!currentUser.wantsToBeShot;
  document.getElementById("editAvatarRatioSelect").value = currentUser.avatarRatio || "1/1";
  document.getElementById("editAvatarInput").value = "";
  document.getElementById("avatarPreviewBox").innerHTML = "";
  uploadedAvatarData = null;
  uploadedAvatarFile = null;
  openModal("editProfileModal");
});

document.getElementById("editAvatarInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) {
    uploadedAvatarData = null;
    uploadedAvatarFile = null;
    document.getElementById("avatarPreviewBox").innerHTML = "";
    return;
  }

  const result = classifyDevelopedMedia(file);
  if (!result.valid || result.mediaType !== "image") {
    e.target.value = "";
    uploadedAvatarData = null;
    uploadedAvatarFile = null;
    document.getElementById("avatarPreviewBox").innerHTML = "";
    showToast(result.reason === "raw" ? t("toast.rawNotAllowed") : t("toast.imageOnlyForAvatar"));
    return;
  }

  uploadedAvatarFile = file;
  const reader = new FileReader();
  reader.onload = (ev) => {
    uploadedAvatarData = ev.target.result;
    document.getElementById("avatarPreviewBox").innerHTML = `<img src="${uploadedAvatarData}" alt="Avatar Preview">`;
  };
  reader.readAsDataURL(file);
});

document.getElementById("editProfileForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("saveProfileBtn");

  await withSubmitLock(btn, async () => {
    const newName = document.getElementById("editNameInput").value.trim() || currentUser.name;
    const rawHandle = document.getElementById("editHandleInput").value.trim();
    const formattedHandle = normalizeHandle(rawHandle);

    if (!formattedHandle) {
      showToast(t("toast.invalidHandle"));
      return;
    }

    if (isHandleTaken(formattedHandle, currentUser.id)) {
      showToast(t("toast.duplicateHandle"));
      return;
    }

    const formattedLoc = formatLocationDisplay(document.getElementById("editLocationInput").value.trim());
    const avatarRatio = document.getElementById("editAvatarRatioSelect").value || "1/1";

    currentUser.name = newName;
    currentUser.handle = formattedHandle;
    currentUser.bio = document.getElementById("editBioInput").value.trim();
    currentUser.area = formattedLoc;
    currentUser.avatarRatio = avatarRatio;
    currentUser.wantsToShoot = document.getElementById("editWantsToShootInput").checked;
    currentUser.wantsToBeShot = document.getElementById("editWantsToBeShotInput").checked;

    if (uploadedAvatarFile && supabaseClient && isRegistered && currentUser.id !== "me") {
      try {
        const publicAvatarUrl = await uploadMediaToSupabaseStorage(uploadedAvatarFile, "avatars");
        if (publicAvatarUrl) currentUser.avatar = publicAvatarUrl;
      } catch (_err) {
        if (uploadedAvatarData) currentUser.avatar = uploadedAvatarData;
      }
    } else if (uploadedAvatarData) {
      currentUser.avatar = uploadedAvatarData;
    }

    users.me = currentUser;
    if (currentUser.id !== "me") {
      users[currentUser.id] = currentUser;
    }

    await syncProfileToSupabase();
    syncAuthUiState();
    saveStateToStorage();
    renderProfile();
    if (isRegistered) renderGallery();
    closeModal("editProfileModal");
    showToast(t("toast.profileUpdated"));
  });
});

// ===== 新規投稿＆編集モーダル =====
function setPostPreviewContent(src, mediaType = "image") {
  const previewBox = document.getElementById("mediaPreviewBox");
  previewBox.replaceChildren();
  if (!src) {
    previewBox.classList.remove("has-preview");
    updatePostPreviewRatio();
    return;
  }
  const media = document.createElement(mediaType === "video" ? "video" : "img");
  media.src = src;
  if (mediaType === "video") {
    media.controls = true;
    media.playsInline = true;
  } else {
    media.alt = currentLang === "en" ? "Selected photo preview" : "選択した写真のプレビュー";
    media.onerror = () => handleMediaError(media, "image");
  }
  previewBox.replaceChildren(media);
  previewBox.classList.add("has-preview");
  updatePostPreviewRatio();
}

function applyPhotoMetadataToForm(meta) {
  let foundAny = false;
  const fields = [
    ["postCameraInput", meta.camera],
    ["postFocalInput", meta.focalLength],
    ["postApertureInput", meta.aperture],
    ["postIsoInput", meta.iso],
    ["postSituationInput", meta.situation],
    ["postCaptureDateInput", meta.captureDate]
  ];
  fields.forEach(([id, value]) => {
    const input = document.getElementById(id);
    if (value && input && !input.value) {
      input.value = value;
      foundAny = true;
    }
  });
  if (meta.location && !document.getElementById("postLocationInput").value) {
    document.getElementById("postLocationInput").value = meta.location;
    foundAny = true;
  }
  renderPhraseSuggestions();
  return foundAny;
}

document.getElementById("openNewPostBtn").addEventListener("click", () => {
  document.getElementById("postModalTitle").textContent = t("modal.newPostTitle");
  document.getElementById("postSubmitBtn").textContent = t("modal.submitPost");
  document.getElementById("editPostId").value = "";
  document.getElementById("fileSelectGroup").style.display = "block";
  document.getElementById("postForm").reset();
  document.getElementById("postForm").classList.remove("show-exif");
  phraseExtraMeta = {};
  phraseShuffleSeed = 0;
  document.getElementById("postAspectRatioSelect").value = "4/3";
  document.getElementById("postMediaInput").disabled = false;
  setPostPreviewContent("");
  document.querySelector("#postModal .post-editor-card").classList.remove("has-media");
  uploadedMediaData = null;
  uploadedMediaFile = null;
  renderPhraseSuggestions();
  openModal("postModal");
});

document.getElementById("postMediaInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) {
    uploadedMediaData = null;
    uploadedMediaFile = null;
    setPostPreviewContent("");
    document.querySelector("#postModal .post-editor-card").classList.remove("has-media");
    return;
  }

  const result = classifyDevelopedMedia(file);
  if (!result.valid) {
    e.target.value = "";
    uploadedMediaData = null;
    uploadedMediaFile = null;
    setPostPreviewContent("");
    document.querySelector("#postModal .post-editor-card").classList.remove("has-media");
    showToast(result.reason === "raw" ? t("toast.rawNotAllowed") : t("toast.selectMedia"));
    return;
  }

  uploadedMediaType = result.mediaType;
  uploadedMediaFile = file;
  const reader = new FileReader();
  reader.onload = (ev) => {
    if (typeof ev.target.result !== "string") {
      showToast(t("toast.selectMedia"));
      return;
    }
    uploadedMediaData = ev.target.result;
    setPostPreviewContent(uploadedMediaData, uploadedMediaType);
    document.querySelector("#postModal .post-editor-card").classList.add("has-media");
    document.getElementById("postCaptureDateInput").value = file.lastModified
      ? toLocalDateTimeValue(new Date(file.lastModified))
      : "";
    phraseExtraMeta = {};
    phraseShuffleSeed = 0;
    renderPhraseSuggestions();
    // 写真を選んだらすぐに拡大画面で画角を選べるようにする
    openCropEditor();
    // ことば候補用に撮影情報を端末内で読み取る（入力欄には自動で入れない／GPSは読まない）
    if (uploadedMediaType === "image") {
      extractPhotoMetadata(file).then(meta => {
        if (uploadedMediaFile !== file) return;
        phraseExtraMeta = meta || {};
        if (meta?.captureDate) document.getElementById("postCaptureDateInput").value = meta.captureDate;
        renderPhraseSuggestions();
      }).catch(() => {});
    }
  };
  reader.onerror = () => showToast(t("toast.selectMedia"));
  reader.readAsDataURL(file);
});

// ===== 画角調整画面（写真選択後の拡大プレビュー） =====
const RATIO_LABELS = { "4/3": "4:3", "1/1": "1:1", "16/9": "16:9", "3/4": "3:4" };
let cropEditorInitialRatio = "4/3";

function getRatioLabel(ratio) {
  return RATIO_LABELS[ratio] || t("crop.originalShort");
}

function setCropEditorRatio(ratio) {
  const frame = document.getElementById("cropEditorFrame");
  if (frame) frame.dataset.ratio = ratio;
  document.querySelectorAll(".crop-ratio-btn").forEach(btn => {
    const active = btn.dataset.ratio === ratio;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-checked", active ? "true" : "false");
  });
}

function updateCurrentRatioLabel() {
  const ratio = document.getElementById("postAspectRatioSelect")?.value || "4/3";
  const label = document.getElementById("currentRatioLabel");
  if (label) label.textContent = getRatioLabel(ratio);
}

function openCropEditor() {
  const src = uploadedMediaData || document.querySelector("#mediaPreviewBox img, #mediaPreviewBox video")?.src;
  if (!src) return;
  const frame = document.getElementById("cropEditorFrame");
  const media = document.createElement(uploadedMediaType === "video" ? "video" : "img");
  media.src = src;
  if (uploadedMediaType === "video") {
    media.muted = true;
    media.playsInline = true;
    media.autoplay = true;
    media.loop = true;
  } else {
    media.alt = currentLang === "en" ? "Selected photo" : "選択した写真";
  }
  frame.replaceChildren(media);
  cropEditorInitialRatio = document.getElementById("postAspectRatioSelect").value || "4/3";
  setCropEditorRatio(cropEditorInitialRatio);
  // 編集時は写真の差し替えができないため「選び直す」を隠す
  document.getElementById("cropEditorReselectBtn").hidden = document.getElementById("postMediaInput").disabled;
  const editor = document.getElementById("cropEditor");
  editor.hidden = false;
  document.body.classList.add("crop-editor-open");
  document.getElementById("cropEditorDoneBtn").focus();
}

function closeCropEditor(apply) {
  const editor = document.getElementById("cropEditor");
  if (editor.hidden) return;
  const ratio = document.getElementById("cropEditorFrame").dataset.ratio || cropEditorInitialRatio;
  document.getElementById("postAspectRatioSelect").value = apply ? ratio : cropEditorInitialRatio;
  updatePostPreviewRatio();
  editor.hidden = true;
  document.body.classList.remove("crop-editor-open");
  document.getElementById("cropEditorFrame").replaceChildren();
}

document.querySelectorAll(".crop-ratio-btn").forEach(btn => {
  btn.addEventListener("click", () => setCropEditorRatio(btn.dataset.ratio));
});
document.getElementById("cropEditorDoneBtn").addEventListener("click", () => closeCropEditor(true));
document.getElementById("cropEditorReselectBtn").addEventListener("click", () => {
  closeCropEditor(false);
  document.getElementById("postMediaInput").click();
});
document.getElementById("openCropEditorBtn").addEventListener("click", openCropEditor);
document.getElementById("mediaPreviewBox").addEventListener("click", e => {
  if (e.target.tagName !== "VIDEO") openCropEditor();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !document.getElementById("cropEditor").hidden) {
    e.stopPropagation();
    closeCropEditor(false);
  }
}, true);

// 日々モードではカメラ設定の入力欄を折りたたむ
document.getElementById("toggleExifFieldsBtn").addEventListener("click", () => {
  const form = document.getElementById("postForm");
  form.classList.toggle("show-exif");
});

document.getElementById("extractExifAutoBtn").addEventListener("click", async () => {
  if (!uploadedMediaFile) return;
  const meta = await extractPhotoMetadata(uploadedMediaFile);
  phraseExtraMeta = meta || {};
  if (Object.values(meta || {}).some(Boolean)) document.getElementById("postForm").classList.add("show-exif");
  const foundAny = applyPhotoMetadataToForm(meta);
  showToast(foundAny ? t("toast.exifExtracted") : t("toast.exifNotFound"));
});

document.getElementById("postForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("postSubmitBtn");

  await withSubmitLock(btn, async () => {
    const editId = document.getElementById("editPostId").value;
    const caption = document.getElementById("postCaptionInput").value.trim();
    const location = formatLocationDisplay(document.getElementById("postLocationInput").value.trim());
    const aspectRatio = document.getElementById("postAspectRatioSelect").value || "4/3";
    const camera = document.getElementById("postCameraInput").value.trim();
    const focalLength = document.getElementById("postFocalInput").value.trim();
    const aperture = document.getElementById("postApertureInput").value.trim();
    const iso = document.getElementById("postIsoInput").value.trim();
    const situation = document.getElementById("postSituationInput").value.trim();
    const genre = document.getElementById("postGenreSelect").value;
    const shootingNote = document.getElementById("postShootingNoteInput").value.trim();
    const captureDateValue = document.getElementById("postCaptureDateInput").value;
    const captureDate = captureDateValue && !Number.isNaN(new Date(captureDateValue).getTime())
      ? new Date(captureDateValue).toISOString()
      : "";

    if (editId) {
      const post = posts.find(p => String(p.id) === String(editId));
      if (post) {
        if (supabaseClient && typeof post.id === "number" && post.id < 1000000000000) {
          const { error } = await supabaseClient.from("posts").update({
            caption,
            location,
            aspect_ratio: aspectRatio,
            camera,
            focal_length: focalLength,
            aperture,
            iso,
            situation,
            genre,
            captured_at: captureDate || null
          }).eq("id", post.id);
          if (error) {
            console.error("Failed to update post:", error);
            showToast(error.message);
            return;
          }
          const noteError = await syncPrivatePhotoNote(post.id, shootingNote);
          if (noteError) showToast(t("toast.privateNoteFailed"));
        }
        post.caption = caption;
        post.location = location;
        post.aspectRatio = aspectRatio;
        post.camera = camera;
        post.focalLength = focalLength;
        post.aperture = aperture;
        post.iso = iso;
        post.situation = situation;
        post.genre = genre;
        post.shootingNote = shootingNote;
        post.captureDate = captureDate;
      }
      saveStateToStorage();
      showToast(t("toast.edited"));
    } else {
      if (!uploadedMediaData && !uploadedMediaFile) {
        showToast(t("toast.selectMedia"));
        return;
      }

      let finalMediaUrl = uploadedMediaData;
      if (supabaseClient && uploadedMediaFile && isRegistered && currentUser.id !== "me") {
        try {
          const uploadedUrl = await uploadMediaToSupabaseStorage(uploadedMediaFile, "posts");
          if (uploadedUrl) {
            finalMediaUrl = uploadedUrl;
          }
        } catch (_err) {
          showToast(t("toast.uploadFailed"));
          return;
        }
      }

      if (supabaseClient && isRegistered && currentUser.id !== "me") {
        const { data: insertedRow, error } = await supabaseClient
          .from("posts")
          .insert({
            user_id: currentUser.id,
            media_type: uploadedMediaType,
            media_url: finalMediaUrl,
            aspect_ratio: aspectRatio,
            caption,
            location,
            camera,
            focal_length: focalLength,
            aperture,
            iso,
            situation,
            genre,
            captured_at: captureDate || null
          })
          .select()
          .single();

        if (error) {
          console.error("Failed to create post:", error);
          showToast(error.code === "42501" ? t("toast.postPermissionDenied") : error.message);
          return;
        }

        posts.unshift({
          id: insertedRow.id,
          userId: insertedRow.user_id,
          type: insertedRow.media_type,
          src: insertedRow.media_url,
          aspectRatio: insertedRow.aspect_ratio || aspectRatio,
          caption: insertedRow.caption,
          location: insertedRow.location || "",
          camera: insertedRow.camera || "",
          focalLength: insertedRow.focal_length || "",
          aperture: insertedRow.aperture || "",
          iso: insertedRow.iso || "",
          situation: insertedRow.situation || "",
          captureDate: insertedRow.captured_at || insertedRow.created_at || captureDate,
          genre: insertedRow.genre || genre,
          ...mapAiFields(insertedRow),
          shootingNote,
          likes: insertedRow.likes_count ?? 0,
          likedByMe: false,
          shares: insertedRow.shares_count ?? 0,
          shareId: insertedRow.share_id || "",
          comments: []
        });
        requestPhotoAnalysis(insertedRow.id);
        const noteError = await syncPrivatePhotoNote(insertedRow.id, shootingNote);
        if (noteError) showToast(t("toast.privateNoteFailed"));
      } else {
        posts.unshift({
          id: Date.now(),
          userId: currentUser.id,
          type: uploadedMediaType,
          src: finalMediaUrl,
          aspectRatio,
          caption,
          location,
          camera,
          focalLength,
          aperture,
          iso,
          situation,
          captureDate,
          genre,
          shootingNote,
          likes: 0,
          likedByMe: false,
          shares: 0,
          comments: []
        });
      }

      saveStateToStorage();
      showToast(t("toast.posted"));
    }

    closeModal("postModal");
    renderProfile();
    if (isRegistered) renderGallery();
  });
});

// ===== 投稿の「※」メニュー =====
function openPostOptionModal(postId) {
  selectedOptionPostId = postId;
  openModal("postOptionModal");
}

document.getElementById("triggerEditPostBtn").addEventListener("click", () => {
  closeModal("postOptionModal");
  const post = posts.find(p => String(p.id) === String(selectedOptionPostId));
  if (!post) return;

  document.getElementById("postModalTitle").textContent = t("modal.editPostTitle");
  document.getElementById("postSubmitBtn").textContent = t("modal.savePost");
  document.getElementById("editPostId").value = post.id;
  document.getElementById("fileSelectGroup").style.display = "block";
  document.getElementById("postMediaInput").disabled = true;
  document.getElementById("postAspectRatioSelect").value = post.aspectRatio || "4/3";
  phraseExtraMeta = {};
  document.getElementById("postForm").classList.toggle("show-exif", !!(post.camera || post.focalLength || post.aperture || post.iso));
  document.getElementById("postGenreSelect").value = post.genre || "";
  document.getElementById("postCaptionInput").value = post.caption;
  document.getElementById("postLocationInput").value = post.location || "";
  document.getElementById("postCameraInput").value = post.camera || "";
  document.getElementById("postFocalInput").value = post.focalLength || "";
  document.getElementById("postApertureInput").value = post.aperture || "";
  document.getElementById("postIsoInput").value = post.iso || "";
  document.getElementById("postSituationInput").value = post.situation || "";
  document.getElementById("postShootingNoteInput").value = post.shootingNote || "";
  const captureDate = post.captureDate ? new Date(post.captureDate) : null;
  document.getElementById("postCaptureDateInput").value =
    captureDate && !Number.isNaN(captureDate.getTime()) ? toLocalDateTimeValue(captureDate) : "";
  uploadedMediaType = post.type || "image";
  setPostPreviewContent(post.src, uploadedMediaType);
  document.querySelector("#postModal .post-editor-card").classList.add("has-media");
  renderPhraseSuggestions();
  openModal("postModal");
});

document.getElementById("triggerDeletePostBtn").addEventListener("click", async () => {
  const targetPost = posts.find(p => String(p.id) === String(selectedOptionPostId));
  posts = posts.filter(p => String(p.id) !== String(selectedOptionPostId));

  if (supabaseClient && targetPost && typeof targetPost.id === "number" && targetPost.id < 1000000000000) {
    await supabaseClient.from("posts").delete().eq("id", targetPost.id);
  }

  saveStateToStorage();
  closeModal("postOptionModal");
  renderProfile();
  if (isRegistered) renderGallery();
  showToast(t("toast.deleted"));
});

// ===== DM（相手アイコンタップでプロフィール遷移＋既読表示） =====
function startDmWithUser(userId) {
  if (!isRegistered) {
    navigateTo("signup");
    return;
  }
  if (!dmThreads[userId]) {
    dmThreads[userId] = [];
  }
  activeDmUserId = userId;
  saveStateToStorage();
  const dmLayout = document.getElementById("dmLayout");
  if (dmLayout && window.innerWidth <= 768) {
    dmLayout.classList.add("mobile-chat-open");
  }
  navigateTo("dm");
}

function openActiveDmPartnerProfile() {
  if (activeDmUserId && users[activeDmUserId]) {
    openUserProfile(activeDmUserId);
  }
}

const dmMobileBackBtn = document.getElementById("dmMobileBackBtn");
if (dmMobileBackBtn) {
  dmMobileBackBtn.addEventListener("click", () => {
    const dmLayout = document.getElementById("dmLayout");
    if (dmLayout) dmLayout.classList.remove("mobile-chat-open");
  });
}

async function renderDmPage() {
  if (!isRegistered) {
    navigateTo("signup", { replace: true });
    return;
  }
  const threadListEl = document.getElementById("dmThreadList");
  const headerEl = document.getElementById("dmChatHeader");
  const partnerAvatarEl = document.getElementById("dmChatPartnerAvatar");
  const messagesBox = document.getElementById("dmMessagesBox");
  const dmLayout = document.getElementById("dmLayout");
  threadListEl.innerHTML = "";

  const threadIds = Object.keys(dmThreads);
  if (threadIds.length === 0) {
    if (dmLayout) dmLayout.classList.remove("mobile-chat-open");
    threadListEl.innerHTML = `<p style="padding:16px; font-size:0.82rem; color:#767570;">${t("dm.emptyThreads")}</p>`;
    headerEl.textContent = t("dm.selectPrompt");
    if (partnerAvatarEl) partnerAvatarEl.style.display = "none";
    messagesBox.innerHTML = "";
    return;
  }

  if (!activeDmUserId || !dmThreads[activeDmUserId]) {
    activeDmUserId = threadIds[0];
  }

  await markThreadMessagesAsRead(activeDmUserId);

  threadIds.forEach(uid => {
    const user = users[uid];
    if (!user) return;
    const msgs = dmThreads[uid];
    const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1].text : "";

    const item = document.createElement("div");
    item.className = `dm-thread-item ${uid === activeDmUserId ? "active" : ""}`;
    item.innerHTML = `
      <img src="${escapeHtml(user.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(user.name)}" onerror="this.src='${DEFAULT_AVATAR}'">
      <div>
        <div class="dm-thread-name">${escapeHtml(user.name)}</div>
        <div class="dm-thread-preview">${escapeHtml(lastMsg)}</div>
      </div>
    `;
    item.onclick = () => {
      activeDmUserId = uid;
      if (dmLayout && window.innerWidth <= 768) {
        dmLayout.classList.add("mobile-chat-open");
      }
      renderDmPage();
    };
    threadListEl.appendChild(item);
  });

  const activeUser = users[activeDmUserId];
  headerEl.textContent = activeUser ? `${activeUser.name}${activeUser.handle ? ` (${activeUser.handle})` : ""}` : "DM";
  if (partnerAvatarEl) {
    if (activeUser) {
      partnerAvatarEl.src = activeUser.avatar || DEFAULT_AVATAR;
      partnerAvatarEl.alt = activeUser.name;
      partnerAvatarEl.style.display = "inline-block";
    } else {
      partnerAvatarEl.style.display = "none";
    }
  }

  const msgs = dmThreads[activeDmUserId] || [];
  messagesBox.innerHTML = msgs.map(m => {
    const readLabel = m.sender === "mine" && m.isRead
      ? `<span class="dm-read-status">${t("dm.read")}</span>`
      : "";
    return `
      <div class="dm-bubble-row ${m.sender}">
        <div class="dm-bubble ${m.sender}">${escapeHtml(m.text)}</div>
        ${readLabel}
      </div>
    `;
  }).join("");
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

document.getElementById("dmForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isRegistered) {
    navigateTo("signup");
    return;
  }
  const input = document.getElementById("dmInput");
  const text = input.value.trim();
  if (!text || !activeDmUserId) return;

  if (!dmThreads[activeDmUserId]) dmThreads[activeDmUserId] = [];
  const newMsg = { sender: "mine", text, isRead: false };
  dmThreads[activeDmUserId].push(newMsg);

  if (supabaseClient && isRegistered && currentUser.id !== "me" && activeDmUserId !== "me") {
    const { data: inserted, error } = await supabaseClient
      .from("direct_messages")
      .insert({
        sender_id: currentUser.id,
        recipient_id: activeDmUserId,
        body: text,
        is_read: false
      })
      .select()
      .single();
    if (error) {
      console.error("Failed to send direct message:", error);
      dmThreads[activeDmUserId] = dmThreads[activeDmUserId].filter(message => message !== newMsg);
      showToast(error.message);
      renderDmPage();
      return;
    }
    if (inserted) {
      newMsg.dbId = inserted.id;
      await pushNotificationToRecipient({
        recipientId: activeDmUserId,
        type: "message"
      });
    }
  }

  input.value = "";
  saveStateToStorage();
  renderDmPage();
});

// ===== お問い合わせ =====
// ログイン中はメール欄を隠し、アカウントのメールアドレスを使う（保存時にデータベース側で自動で入る）
function isContactSignedIn() {
  return !!supabaseClient && isRegistered && currentUser.id !== "me";
}

function updateContactEmailField(signedIn = isContactSignedIn()) {
  const group = document.getElementById("contactEmailGroup");
  const input = document.getElementById("contactEmail");
  const note = document.getElementById("contactEmailAuto");
  if (!group || !input || !note) return;
  group.hidden = signedIn;
  input.required = !signedIn;
  if (signedIn) input.value = "";
  note.hidden = !signedIn;
}

document.getElementById("contactForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  const btn = document.getElementById("contactSubmitBtn");
  const feedback = document.getElementById("contactFeedback");
  withSubmitLock(btn, async () => {
    // 迷惑投稿対策：人には見えない欄が埋まっていたら保存せずに終える
    if (document.getElementById("contactWebsite").value) {
      feedback.textContent = t("contact.sent");
      form.reset();
      return;
    }

    if (!supabaseClient) {
      feedback.textContent = t("contact.failed");
      return;
    }

    // 実際のログイン状態で判断する（画面の表示が古い場合に備える）
    const { data: { session } } = await supabaseClient.auth.getSession();
    const signedIn = !!session;
    const emailWasHidden = document.getElementById("contactEmailGroup").hidden;
    updateContactEmailField(signedIn);
    if (!signedIn && emailWasHidden) {
      feedback.textContent = t("contact.loggedOut");
      return;
    }

    const name = document.getElementById("contactName").value.trim();
    const email = document.getElementById("contactEmail").value.trim();
    const message = document.getElementById("contactMessage").value.trim();
    if (
      !name || name.length > 100 ||
      (!signedIn &&
        (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) ||
      !message || message.length > 5000
    ) {
      feedback.textContent = t("contact.invalid");
      return;
    }

    // 保存のみ（読み取り権限はないため、結果の行は受け取らない）
    // ログイン中はメールアドレスを送らず、データベース側でアカウントのものが入る
    const row = signedIn ? { name, message } : { name, email, message };
    const { error } = await supabaseClient
      .from("contact_messages")
      .insert(row);
    if (error) {
      console.error("お問い合わせの保存に失敗しました", error);
      feedback.textContent = t("contact.failed");
      return;
    }

    feedback.textContent = t("contact.sent");
    form.reset();
  });
});

// ===== モーダル＆トースト =====
function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add("open");
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove("open");
}

function closeAllModals() {
  document.querySelectorAll(".modal-backdrop.open").forEach(m => m.classList.remove("open"));
}

document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      backdrop.classList.remove("open");
    }
  });
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeAllModals();
    closeDrawer();
  }
});

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2600);
}

// ===== 初期起動（認証状態の復元後に対象ページを表示） =====
async function initializeApp() {
  loadStateFromStorage();
  applyLanguage(currentLang);
  renderProfile();

  const initialPage =
    resolvePageFromHash() ||
    (currentPageName !== "signup" ? currentPageName : lastMemberPage) ||
    "home";
  const initialHashParams = getPageHashParams();
  const initialHistoryState = window.history.state;
  if (initialPage === "profile") {
    viewedProfileUserId =
      initialHashParams.get("user") ||
      initialHistoryState?.profileUserId ||
      viewedProfileUserId;
  }
  if (initialPage === "album") {
    activeAlbumId =
      initialHashParams.get("id") ||
      initialHistoryState?.albumId ||
      null;
  }
  if (initialPage === "detail") {
    activeDetailPostId =
      initialHashParams.get("post") ||
      initialHistoryState?.postId ||
      activeDetailPostId;
  }

  currentPageName = initialPage;
  await initSupabaseSession();

  if (!supabaseClient) {
    isRegistered = currentUser.id !== "me" ||
      registeredAccounts.some(account => account.email === currentUser.email);
    syncAuthUiState();
  }
  applyExperienceMode();

  const restoredPage = currentPageName;
  const pageToOpen = isRegistered && !currentUser.experienceMode
    ? "experience"
    : isRegistered && restoredPage === "signup"
    ? (lastMemberPage && lastMemberPage !== "signup" ? lastMemberPage : "gallery")
    : restoredPage;
  navigateTo(pageToOpen, { replace: true });
}

initializeApp();