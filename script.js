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
let currentLang = "ja";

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
    "signup.pwRule": "※ 大文字アルファベット（A-Z）、小文字アルファベット（a-z）、記号（!@#$%^&* など）をすべて含めてください。既に登録済みの名前・ユーザーネーム・メール・パスワードは使用できません。",
    "signup.submit": "アカウントを作成する",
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
    "matching.subtitle": "お住まいの地域を入力して、近くの撮影仲間を探しましょう",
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
    "modal.editProfileTitle": "プロフィール設定",
    "modal.avatarLabel": "アイコン画像を変更（現像済みの写真であれば全形式対応）",
    "modal.avatarRatioLabel": "アイコンの画角",
    "modal.postRatioLabel": "写真の画角",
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
    "modal.exifChoiceDesc": "写真に記録された撮影情報（カメラ・焦点距離・F値・ISO・GPS位置情報など）をこの端末で読み取りますか？AIによる推測ではなく、埋め込み情報がある項目だけ入力します。",
    "modal.extractAutoBtn": "写真から自動で情報を抜き取る",
    "modal.extractManualBtn": "自分で入力する",
    "share.line": "LINEで送る",
    "share.instagram": "Instagramでシェア",
    "share.email": "メールで送る",
    "share.copy": "リンクをコピーする",
    "detail.tapProfile": "（タップでプロフィールへ）",
    "detail.location": "撮影場所",
    "detail.unset": "未設定",
    "detail.camera": "使用カメラ",
    "detail.focal": "焦点距離",
    "detail.aperture": "F値",
    "detail.iso": "ISO感度",
    "detail.situation": "撮影状況",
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
    "toast.exifNotFound": "写真に埋め込まれた撮影情報が見つかりませんでした。手入力してください"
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
    "signup.pwRule": "* Must include uppercase letters (A-Z), lowercase letters (a-z), and symbols (!@#$%^&*, etc.). Duplicate names, usernames, emails, or passwords are not allowed.",
    "signup.submit": "Create Account",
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
    "matching.subtitle": "Enter your area to find photography partners nearby",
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
    "modal.editProfileTitle": "Edit Profile",
    "modal.avatarLabel": "Change Profile Icon (Any developed photo format)",
    "modal.avatarRatioLabel": "Icon Aspect Ratio",
    "modal.postRatioLabel": "Photo Aspect Ratio",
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
    "modal.exifChoiceDesc": "Read camera, focal length, aperture, ISO, and GPS data embedded in this photo on this device? This reads metadata rather than using AI, and fills only fields that contain data.",
    "modal.extractAutoBtn": "Extract Info Automatically",
    "modal.extractManualBtn": "Enter Manually",
    "share.line": "Send via LINE",
    "share.instagram": "Share on Instagram",
    "share.email": "Send via Email",
    "share.copy": "Copy Link",
    "detail.tapProfile": " (Tap to view profile)",
    "detail.location": "Location",
    "detail.unset": "Not set",
    "detail.camera": "Camera",
    "detail.focal": "Focal Length",
    "detail.aperture": "Aperture",
    "detail.iso": "ISO",
    "detail.situation": "Shooting Notes",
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
    "toast.exifNotFound": "No embedded shooting info found in the photo. Please enter manually"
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
    const payload = {
      currentLang,
      registeredAccounts,
      currentUser,
      users,
      posts,
      notifications,
      dmThreads,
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

function loadStateFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved) return;

    if (saved.currentLang) currentLang = saved.currentLang;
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
    if (Array.isArray(saved.notifications)) notifications = saved.notifications;
    if (saved.dmThreads && typeof saved.dmThreads === "object") dmThreads = saved.dmThreads;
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
            message: "notif.sentMessage"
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
    likes: row.likes_count ?? 0,
    likedByMe: prevLikedMap.get(row.id) || false,
    shares: row.shares_count ?? 0,
    comments: commentsByPost.get(row.id) || prevCommentsMap.get(row.id) || []
  }));
  if (currentPageName === "detail" && activeDetailPostId != null) {
    renderPostDetail(activeDetailPostId);
  }
}

async function uploadMediaToSupabaseStorage(file, folder = "posts") {
  if (!supabaseClient || !file || !isRegistered || currentUser.id === "me") {
    return null;
  }
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const filePath = `${currentUser.id}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadError } = await supabaseClient.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, file, { upsert: false });

  if (uploadError) {
    throw uploadError;
  }

  const { data: urlData } = supabaseClient.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(filePath);

  return urlData?.publicUrl || null;
}

async function syncProfileToSupabase() {
  if (!supabaseClient || !isRegistered || currentUser.id === "me") return;
  await supabaseClient.from("profiles").upsert({
    id: currentUser.id,
    name: currentUser.name,
    handle: currentUser.handle || "",
    area: currentUser.area || "",
    bio: currentUser.bio || "",
    avatar_url: currentUser.avatar && currentUser.avatar.startsWith("data:") ? "" : currentUser.avatar,
    followers_count: currentUser.followers ?? 0,
    following_count: currentUser.following ?? 0,
    updated_at: new Date().toISOString()
  });
}

function syncAuthUiState() {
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
      message: "notif.sentMessage"
    }[item.type] || "notif.likedYourPost";
    const actionText = t(actionKey);

    const thumbHtml = (item.type === "like" && item.postThumb)
      ? `<img src="${item.postThumb}" alt="" class="notification-thumb" onerror="this.style.display='none'">`
      : "";

    row.innerHTML = `
      <div class="notification-item-left">
        <img src="${item.actorAvatar || DEFAULT_AVATAR}" alt="${item.actorName}" class="notification-avatar" onerror="this.src='${DEFAULT_AVATAR}'">
        <div class="notification-text">
          <strong>${item.actorName}</strong>${actionText}
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:10px;">
        ${thumbHtml}
        <span class="notification-time">${item.createdAt || ""}</span>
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
  currentLang = lang;
  document.documentElement.lang = lang;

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
  if (currentPageName === "matching") renderMatching(document.getElementById("areaInput").value);
  if (currentPageName === "dm") renderDmPage();
  saveStateToStorage();
}

document.querySelectorAll(".lang-choice-btn").forEach(btn => {
  btn.addEventListener("click", () => {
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
async function extractPhotoMetadata(file) {
  const result = {
    camera: "",
    focalLength: "",
    aperture: "",
    iso: "",
    situation: "",
    location: ""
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
            const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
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
                  result.situation = capturedAt.replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3");
                }
              }

              const gpsIfdPointer = readTag(ifd0Offset, 0x8825);
              if (typeof gpsIfdPointer === "number") {
                const gpsIfdOffset = tiffStart + gpsIfdPointer;
                const latitude = readTag(gpsIfdOffset, 0x0002);
                const latitudeRef = readTag(gpsIfdOffset, 0x0001);
                const longitude = readTag(gpsIfdOffset, 0x0004);
                const longitudeRef = readTag(gpsIfdOffset, 0x0003);
                if (
                  Array.isArray(latitude) && latitude.length >= 3 &&
                  Array.isArray(longitude) && longitude.length >= 3
                ) {
                  let lat = latitude[0] + latitude[1] / 60 + latitude[2] / 3600;
                  let lon = longitude[0] + longitude[1] / 60 + longitude[2] / 3600;
                  if (latitudeRef === "S") lat *= -1;
                  if (longitudeRef === "W") lon *= -1;
                  if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
                    result.location = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
                  }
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
const VALID_PAGES = ["home", "signup", "gallery", "detail", "matching", "dm", "profile", "settings", "contact"];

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
  const requiresRegistration = ["gallery", "detail", "matching", "dm"];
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

function navigateTo(pageName, options = {}) {
  const { replace = false, fromPopState = false } = options;
  const pageHash = buildPageHash(pageName);

  if (currentPageName !== pageName) {
    clearNonDmInputs();
  }

  document.querySelectorAll(".page-section").forEach(sec => sec.classList.remove("active"));
  const target = document.getElementById(`page-${pageName}`);
  if (target) target.classList.add("active");

  const highlightKey = pageName === "detail" ? "gallery" : pageName;
  document.querySelectorAll(".nav-item").forEach(nav => {
    nav.classList.toggle("active", nav.dataset.page === highlightKey);
  });

  if (!fromPopState && !isHandlingPopState) {
    const stateObj = {
      page: pageName,
      profileUserId: pageName === "profile" ? viewedProfileUserId : null,
      postId: pageName === "detail" ? activeDetailPostId : null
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
        postId: pageName === "detail" ? activeDetailPostId : null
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
  if (pageName === "matching") renderMatching(currentUser.area || "");
  if (pageName === "profile") renderProfile();
  if (pageName === "dm") renderDmPage();
  if (pageName === "detail" && activeDetailPostId != null) renderPostDetail(activeDetailPostId);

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

    if (supabaseClient) {
      await fetchAllProfiles();
    }

    if (isNameTaken(name)) {
      errorEl.textContent = t("signup.errDupName");
      return;
    }

    if (isHandleTaken(formattedHandle)) {
      errorEl.textContent = t("signup.errDupHandle");
      return;
    }

    if (registeredAccounts.some(acc => acc.email.toLowerCase() === email.toLowerCase())) {
      errorEl.textContent = t("signup.errDupEmail");
      return;
    }

    if (registeredAccounts.some(acc => acc.password === password)) {
      errorEl.textContent = t("signup.errDupPw");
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
          navigateTo("gallery");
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
      registeredAccounts.push({ name, handle: formattedHandle, email, password });
      isRegistered = true;
      currentUser = { ...currentUser, name, email, handle: formattedHandle, bio: "" };
      users.me = currentUser;
      syncAuthUiState();
      saveStateToStorage();
    }

    showToast(t("toast.registered"));
    viewedProfileUserId = currentUser.id;
    navigateTo("gallery");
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

// ===== ギャラリー描画（アカウント検索＋キーワード検索対応） =====
function createPhotoCard(post, allowOptions = false) {
  const author = users[post.userId] || currentUser;
  const card = document.createElement("div");
  card.className = "photo-card";
  const ratioClass = getAspectRatioClass(post.aspectRatio || "4/3");

  const mediaHtml = post.type === "video"
    ? `<video src="${post.src}" muted loop playsinline onerror="handleMediaError(this, 'video')"></video>`
    : `<img src="${post.src}" alt="${post.caption}" onerror="handleMediaError(this, 'image')">`;

  const optionBtnHtml = (allowOptions && isCurrentUserOwner(post.userId))
    ? `<button class="post-option-trigger" type="button" onclick="event.stopPropagation(); openPostOptionModal(${post.id})">※</button>`
    : "";

  card.innerHTML = `
    <div class="photo-thumb-wrap ${ratioClass}" onclick="openPostDetail(${post.id})">
      ${mediaHtml}
      ${optionBtnHtml}
    </div>
    <div class="photo-card-footer">
      <div class="card-author-link" onclick="openUserProfile('${author.id}')">
        <img src="${author.avatar || DEFAULT_AVATAR}" alt="${author.name}" class="card-author-mini-avatar" onerror="this.src='${DEFAULT_AVATAR}'">
        <span>${author.name}</span>
      </div>
      <div class="card-actions">
        <button class="action-btn ${post.likedByMe ? "liked" : ""}" type="button" onclick="toggleLike(${post.id})">
          ${post.likedByMe ? "♥" : "♡"} <span>${post.likes}</span>
        </button>
        <button class="action-btn" type="button" onclick="openCommentModal(${post.id})">
          💬 <span>${post.comments.length}</span>
        </button>
        <button class="action-btn" type="button" onclick="openShareModal(${post.id})">
          ↗ <span>${post.shares}</span>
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
        <img src="${u.avatar || DEFAULT_AVATAR}" alt="${u.name}" onerror="this.src='${DEFAULT_AVATAR}'">
        <div>
          <strong>${u.name}</strong>
          <div class="photographer-meta">${u.handle || ""} ${u.area ? `・📍 ${u.area}` : ""}</div>
        </div>
      </div>
      ${u.bio ? `<p style="font-size:0.84rem; margin:0;">${u.bio}</p>` : ""}
    `;
    grid.appendChild(card);
  });
}

function renderGallery() {
  if (!isRegistered) {
    navigateTo("signup", { replace: true });
    return;
  }
  const grid = document.getElementById("galleryGrid");
  const emptyMsg = document.getElementById("galleryEmptyMsg");
  const rawQuery = (document.getElementById("gallerySearchInput")?.value || "").trim();
  const query = rawQuery.toLowerCase();
  const sortMode = document.getElementById("gallerySortSelect")?.value || "newest";

  renderMatchedUsersInGallery(rawQuery);
  grid.innerHTML = "";

  let filtered = [...posts];

  if (sortMode === "mine") {
    filtered = filtered.filter(p => isCurrentUserOwner(p.userId));
  }

  if (query) {
    const cleanHandleQuery = query.replace(/^@/, "");
    filtered = filtered.filter(p => {
      const author = users[p.userId] || currentUser;
      const haystack = [
        p.caption,
        p.location,
        p.camera,
        p.focalLength,
        p.situation,
        author.name,
        author.handle,
        author.area
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      const locNormalizedMatch = p.location && isSameCityArea(p.location, rawQuery);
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
    ? `<video src="${post.src}" controls autoplay loop onerror="handleMediaError(this, 'video')"></video>`
    : `<img src="${post.src}" alt="${post.caption}" onerror="handleMediaError(this, 'image')">`;

  const container = document.getElementById("detailContainer");
  container.innerHTML = `
    <div class="detail-media">${mediaTag}</div>
    <div class="detail-info">
      <div class="detail-author-box" onclick="openUserProfile('${author.id}')">
        <img src="${author.avatar || DEFAULT_AVATAR}" alt="${author.name}" onerror="this.src='${DEFAULT_AVATAR}'">
        <div>
          <strong>${author.name}</strong>
          <div style="font-size:0.8rem; color:#767570;">${author.handle || ""}${t("detail.tapProfile")}</div>
        </div>
      </div>
      <p class="detail-caption">${post.caption}</p>
      <p class="detail-location">📍 ${t("detail.location")}: ${post.location || t("detail.unset")}</p>
      <table class="exif-table">
        <tr><th>${t("detail.camera")}</th><td>${post.camera || t("detail.unset")}</td></tr>
        <tr><th>${t("detail.focal")}</th><td>${post.focalLength || t("detail.unset")}</td></tr>
        <tr><th>${t("detail.aperture")}</th><td>${post.aperture || t("detail.unset")}</td></tr>
        <tr><th>${t("detail.iso")}</th><td>${post.iso || t("detail.unset")}</td></tr>
        <tr><th>${t("detail.situation")}</th><td>${post.situation || t("detail.unset")}</td></tr>
      </table>
      <div class="card-actions">
        <button class="action-btn ${post.likedByMe ? "liked" : ""}" type="button" onclick="toggleLike(${post.id}, true)">
          ${post.likedByMe ? `♥ ${t("detail.liked")}` : `♡ ${t("detail.like")}`} (${post.likes})
        </button>
        <button class="action-btn" type="button" onclick="openCommentModal(${post.id})">
          💬 ${t("detail.comment")} (${post.comments.length})
        </button>
        <button class="action-btn" type="button" onclick="openShareModal(${post.id})">
          ↗ ${t("detail.share")} (${post.shares})
        </button>
      </div>
    </div>
  `;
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
    const { error } = await supabaseClient.from("posts").update({ likes_count: post.likes }).eq("id", post.id);
    if (error) {
      console.error("Failed to update post likes:", error);
      showToast(error.message);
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
  openModal("shareModal");
}

async function executeShareChannel(channel) {
  const post = posts.find(p => String(p.id) === String(activeSharePostId));
  if (!post) return;

  post.shares += 1;
  if (supabaseClient && typeof post.id === "number" && post.id < 1000000000000) {
    await supabaseClient.from("posts").update({ shares_count: post.shares }).eq("id", post.id);
  }
  saveStateToStorage();

  const shareUrl = `${window.location.origin}${window.location.pathname}#post-${post.id}`;
  const shareText = `${post.caption} - 日々 / HIBI`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(`${shareText} ${shareUrl}`).catch(() => {});
  }

  if (channel === "line") {
    const lineUrl = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
    window.open(lineUrl, "_blank", "noopener");
    showToast(t("toast.sharedLine"));
  } else if (channel === "instagram") {
    window.open("https://www.instagram.com/", "_blank", "noopener");
    showToast(t("toast.sharedInsta"));
  } else if (channel === "email") {
    const mailtoUrl = `mailto:?subject=${encodeURIComponent("日々 / HIBI - 写真のシェア")}&body=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;
    window.location.href = mailtoUrl;
    showToast(t("toast.sharedEmail"));
  } else {
    showToast(t("toast.sharedCopy"));
  }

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

// ===== 撮影仲間マッチング（表記ゆれ統一＋ピン＆人数バッジ＋一覧スクロール） =====
function updateGoogleMapEmbed(queryArea) {
  const mapFrame = document.getElementById("googleMapFrame");
  const clean = (queryArea || "").trim();
  if (!clean) {
    mapFrame.src = "https://maps.google.com/maps?q=World&t=&z=2&ie=UTF8&iwloc=&output=embed";
  } else {
    mapFrame.src = `https://maps.google.com/maps?q=${encodeURIComponent(clean)}&t=&z=11&ie=UTF8&iwloc=&output=embed`;
  }
}

function scrollToMatchingResults() {
  const section = document.getElementById("matchingResultsSection");
  if (!section) return;
  section.scrollIntoView({ behavior: "smooth", block: "start" });
  section.classList.remove("highlight-flash");
  void section.offsetWidth;
  section.classList.add("highlight-flash");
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

  document.getElementById("mapAreaLabel").textContent = formattedTargetArea
    ? (currentLang === "en" ? `Google Maps: ${formattedTargetArea}` : `Googleマップ表示：${formattedTargetArea} 周辺`)
    : t("matching.mapWorld");

  document.getElementById("matchingResultTitle").textContent = formattedTargetArea
    ? (currentLang === "en" ? `Photographers near "${formattedTargetArea}"` : `「${formattedTargetArea}」周辺のフォトグラファー`)
    : t("matching.titleDefault");

  updateGoogleMapEmbed(formattedTargetArea);

  const pinCluster = document.getElementById("mapCityPinCluster");
  const pinsContainer = document.getElementById("mapPinsContainer");
  const listContainer = document.getElementById("photographerList");
  pinCluster.innerHTML = "";
  pinCluster.style.display = "none";
  pinsContainer.innerHTML = "";
  listContainer.innerHTML = "";

  const otherUsers = Object.values(users).filter(u => u && u.id !== "me" && u.id !== currentUser.id && u.area);
  const matched = formattedTargetArea
    ? otherUsers.filter(u => isSameCityArea(u.area, formattedTargetArea))
    : [];

  if (matched.length === 0) {
    const emptyText = formattedTargetArea
      ? (currentLang === "en"
          ? `No registered photo partners found around "${formattedTargetArea}" yet.`
          : `「${formattedTargetArea}」周辺に登録されている撮影仲間はまだありません。`)
      : t("matching.emptyPrompt");
    listContainer.innerHTML = `<p class="empty-state-msg" style="grid-column: 1 / -1;">${emptyText}</p>`;
    return;
  }

  pinCluster.style.display = "inline-flex";
  const cityPinBtn = document.createElement("button");
  cityPinBtn.type = "button";
  cityPinBtn.className = "map-city-pin-btn";
  cityPinBtn.innerHTML = `<span>📍 ${formattedTargetArea}</span><span class="map-city-pin-count">${matched.length}</span>`;
  cityPinBtn.onclick = scrollToMatchingResults;
  pinCluster.appendChild(cityPinBtn);

  matched.forEach(user => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "map-pin-chip";
    chip.textContent = `📍 ${user.name} (${user.area})`;
    chip.onclick = () => openUserProfile(user.id);
    pinsContainer.appendChild(chip);

    const card = document.createElement("div");
    card.className = "photographer-card";
    card.innerHTML = `
      <div class="photographer-card-top">
        <img src="${user.avatar || DEFAULT_AVATAR}" alt="${user.name}" onerror="this.src='${DEFAULT_AVATAR}'">
        <div>
          <strong>${user.name}</strong>
          <div class="photographer-meta">${user.handle ? `${user.handle} ・ ` : ""}${currentLang === "en" ? "Area" : "活動エリア"}: ${user.area}</div>
        </div>
      </div>
      ${user.bio ? `<p style="font-size:0.84rem; margin:0;">${user.bio}</p>` : ""}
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
        <img src="${person.avatar || DEFAULT_AVATAR}" alt="${person.name}" class="notification-avatar" onerror="this.src='${DEFAULT_AVATAR}'">
        <div>
          <strong style="font-size:0.9rem;">${person.name}</strong>
          ${person.handle ? `<div class="photographer-meta">${person.handle}</div>` : ""}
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

function renderProfile() {
  const targetId = viewedProfileUserId === "me" && currentUser.id !== "me" ? currentUser.id : viewedProfileUserId;
  const user = users[targetId] || currentUser;
  const isMe = user.id === "me" || (currentUser.id !== "me" && user.id === currentUser.id);
  const userPosts = posts.filter(p => p.userId === user.id || (isMe && isCurrentUserOwner(p.userId)));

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

// ===== 新規投稿＆編集モーダル（写真選択時の自動抽出確認ポップアップ対応） =====
document.getElementById("openNewPostBtn").addEventListener("click", () => {
  document.getElementById("postModalTitle").textContent = t("modal.newPostTitle");
  document.getElementById("postSubmitBtn").textContent = t("modal.submitPost");
  document.getElementById("editPostId").value = "";
  document.getElementById("fileSelectGroup").style.display = "block";
  document.getElementById("postForm").reset();
  document.getElementById("postAspectRatioSelect").value = "4/3";
  document.getElementById("mediaPreviewBox").innerHTML = "";
  uploadedMediaData = null;
  uploadedMediaFile = null;
  openModal("postModal");
});

document.getElementById("postMediaInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) {
    uploadedMediaData = null;
    uploadedMediaFile = null;
    document.getElementById("mediaPreviewBox").innerHTML = "";
    return;
  }

  const result = classifyDevelopedMedia(file);
  if (!result.valid) {
    e.target.value = "";
    uploadedMediaData = null;
    uploadedMediaFile = null;
    document.getElementById("mediaPreviewBox").innerHTML = "";
    showToast(result.reason === "raw" ? t("toast.rawNotAllowed") : t("toast.selectMedia"));
    return;
  }

  uploadedMediaType = result.mediaType;
  uploadedMediaFile = file;
  const reader = new FileReader();
  reader.onload = (ev) => {
    uploadedMediaData = ev.target.result;
    const previewBox = document.getElementById("mediaPreviewBox");
    previewBox.innerHTML = uploadedMediaType === "video"
      ? `<video src="${uploadedMediaData}" controls onerror="handleMediaError(this, 'video')"></video>`
      : `<img src="${uploadedMediaData}" alt="Preview" onerror="handleMediaError(this, 'image')">`;

    if (uploadedMediaType === "image") {
      openModal("exifExtractChoiceModal");
    }
  };
  reader.readAsDataURL(file);
});

document.getElementById("extractExifAutoBtn").addEventListener("click", async () => {
  closeModal("exifExtractChoiceModal");
  if (!uploadedMediaFile) return;

  const meta = await extractPhotoMetadata(uploadedMediaFile);
  let foundAny = false;

  if (meta.location) {
    document.getElementById("postLocationInput").value = meta.location;
    foundAny = true;
  }
  if (meta.camera) {
    document.getElementById("postCameraInput").value = meta.camera;
    foundAny = true;
  }
  if (meta.focalLength) {
    document.getElementById("postFocalInput").value = meta.focalLength;
    foundAny = true;
  }
  if (meta.aperture) {
    document.getElementById("postApertureInput").value = meta.aperture;
    foundAny = true;
  }
  if (meta.iso) {
    document.getElementById("postIsoInput").value = meta.iso;
    foundAny = true;
  }
  if (meta.situation) {
    document.getElementById("postSituationInput").value = meta.situation;
    foundAny = true;
  }

  showToast(foundAny ? t("toast.exifExtracted") : t("toast.exifNotFound"));
});

document.getElementById("extractExifManualBtn").addEventListener("click", () => {
  closeModal("exifExtractChoiceModal");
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

    if (editId) {
      const post = posts.find(p => String(p.id) === String(editId));
      if (post) {
        post.caption = caption;
        post.location = location;
        post.aspectRatio = aspectRatio;
        post.camera = camera;
        post.focalLength = focalLength;
        post.aperture = aperture;
        post.iso = iso;
        post.situation = situation;

        if (supabaseClient && typeof post.id === "number" && post.id < 1000000000000) {
          await supabaseClient.from("posts").update({
            caption,
            location,
            aspect_ratio: aspectRatio,
            camera,
            focal_length: focalLength,
            aperture,
            iso,
            situation
          }).eq("id", post.id);
        }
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
            situation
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
          likes: insertedRow.likes_count ?? 0,
          likedByMe: false,
          shares: insertedRow.shares_count ?? 0,
          comments: []
        });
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
  document.getElementById("fileSelectGroup").style.display = "none";
  document.getElementById("postAspectRatioSelect").value = post.aspectRatio || "4/3";
  document.getElementById("postCaptionInput").value = post.caption;
  document.getElementById("postLocationInput").value = post.location || "";
  document.getElementById("postCameraInput").value = post.camera || "";
  document.getElementById("postFocalInput").value = post.focalLength || "";
  document.getElementById("postApertureInput").value = post.aperture || "";
  document.getElementById("postIsoInput").value = post.iso || "";
  document.getElementById("postSituationInput").value = post.situation || "";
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
      <img src="${user.avatar || DEFAULT_AVATAR}" alt="${user.name}" onerror="this.src='${DEFAULT_AVATAR}'">
      <div>
        <div class="dm-thread-name">${user.name}</div>
        <div class="dm-thread-preview">${lastMsg}</div>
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
        <div class="dm-bubble ${m.sender}">${m.text}</div>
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
document.getElementById("contactForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const btn = document.getElementById("contactSubmitBtn");
  withSubmitLock(btn, () => {
    document.getElementById("contactFeedback").textContent = t("contact.sent");
    e.target.reset();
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

  const restoredPage = currentPageName;
  const pageToOpen = isRegistered && restoredPage === "signup"
    ? (lastMemberPage && lastMemberPage !== "signup" ? lastMemberPage : "gallery")
    : restoredPage;
  navigateTo(pageToOpen, { replace: true });
}

initializeApp();