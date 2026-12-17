// ===== アルバム（旅行などの写真をまとめて保存。公開したものだけ他の会員が検索・閲覧できる） =====
// ギャラリー（1枚ずつの投稿）とは別のデータ（albums / album_photos テーブル）なので、
// アルバムに入れた写真はギャラリーには表示されない。

const ALBUM_MAX_PHOTOS = 200;
const ALBUM_MAX_FILES_PER_SAVE = 50;
const ALBUM_STORAGE_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/`;

let albumsTab = "explore"; // "explore"（みんなのアルバム） | "mine"（マイアルバム）
let albumSearchQuery = "";
let activeAlbum = null; // { ...album, photos: [] }
let albumLightboxIndex = 0;
let albumPendingFiles = [];
let albumDeleteArmed = false;
let albumListRequestSeq = 0;

function albumText(key, vars = {}) {
  return Object.entries(vars).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    t(key)
  );
}

function canUseAlbums() {
  return !!supabaseClient && isRegistered && currentUser.id !== "me";
}

function parseAlbumTags(raw) {
  const seen = new Set();
  return String(raw || "")
    .split(/[,、，\s#＃]+/)
    .map(tag => tag.trim().slice(0, 30))
    .filter(tag => tag && !seen.has(tag.toLowerCase()) && seen.add(tag.toLowerCase()))
    .slice(0, 10);
}

function formatAlbumDate(value) {
  if (!value) return "";
  const [y, m, d] = String(value).split("-").map(Number);
  if (!y || !m || !d) return "";
  return currentLang === "en" ? `${m}/${d}/${y}` : `${y}年${m}月${d}日`;
}

function formatAlbumDateRange(start, end) {
  const a = formatAlbumDate(start);
  const b = formatAlbumDate(end);
  if (a && b && a !== b) return `${a} 〜 ${b}`;
  return a || b;
}

function mapAlbumRow(row) {
  const countFromJoin = Array.isArray(row.album_photos) ? row.album_photos[0]?.count : undefined;
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title || "",
    place: row.place || "",
    description: row.description || "",
    tags: Array.isArray(row.tags) ? row.tags : [],
    coverUrl: row.cover_url || "",
    isPublic: !!row.is_public,
    tripStart: row.trip_start || "",
    tripEnd: row.trip_end || "",
    createdAt: row.created_at || "",
    photoCount: Number(row.photo_count ?? countFromJoin ?? 0)
  };
}

function albumStoragePathFromUrl(url) {
  if (!url || !url.startsWith(ALBUM_STORAGE_PREFIX)) return null;
  const path = decodeURIComponent(url.slice(ALBUM_STORAGE_PREFIX.length));
  // アルバム用にアップロードした本人のファイルだけを消す
  return path.startsWith(`${currentUser.id}/albums/`) ? path : null;
}

async function removeAlbumStorageFiles(urls) {
  const paths = [...new Set(urls.map(albumStoragePathFromUrl).filter(Boolean))];
  if (!paths.length) return;
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabaseClient.storage.from(STORAGE_BUCKET).remove(paths.slice(i, i + 100));
    if (error) console.error("Failed to remove album files:", error);
  }
}

// ===== 一覧ページ =====
function setAlbumsTab(tab) {
  albumsTab = tab === "mine" ? "mine" : "explore";
  renderAlbumsPage();
}

function createAlbumCard(album) {
  const author = users[album.userId];
  const isMine = album.userId === currentUser.id;
  const card = document.createElement("button");
  card.type = "button";
  card.className = "album-card";
  card.addEventListener("click", () => openAlbum(album.id));

  const coverHtml = album.coverUrl
    ? `<img src="${escapeHtml(album.coverUrl)}" alt="" loading="lazy" onerror="handleMediaError(this, 'image')">`
    : `<div class="album-cover-empty">${escapeHtml(t("album.noPhotos"))}</div>`;
  const metaParts = [
    album.place ? `<span class="album-card-place">${escapeHtml(album.place)}</span>` : "",
    `<span>${escapeHtml(albumText("album.photoCount", { n: album.photoCount }))}</span>`
  ].filter(Boolean).join("");
  const badge = isMine
    ? `<span class="album-visibility-badge ${album.isPublic ? "is-public" : ""}">${escapeHtml(t(album.isPublic ? "album.public" : "album.private"))}</span>`
    : "";
  const authorHtml = !isMine && author
    ? `<span class="album-card-author"><img src="${escapeHtml(author.avatar || DEFAULT_AVATAR)}" alt="" onerror="this.src='${DEFAULT_AVATAR}'">${escapeHtml(author.name)}</span>`
    : "";

  card.innerHTML = `
    <div class="album-cover">${coverHtml}${badge}</div>
    <div class="album-card-body">
      <strong class="album-card-title">${escapeHtml(album.title)}</strong>
      <div class="album-card-meta">${metaParts}</div>
      ${authorHtml}
    </div>
  `;
  return card;
}

async function renderAlbumsPage() {
  if (!isRegistered) {
    navigateTo("signup", { replace: true });
    return;
  }
  document.querySelectorAll(".album-tab-btn").forEach(btn => {
    const active = btn.dataset.albumTab === albumsTab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  document.getElementById("albumSearchForm").hidden = albumsTab !== "explore";
  document.getElementById("newAlbumBtn").hidden = albumsTab !== "mine";
  const searchInput = document.getElementById("albumSearchInput");
  if (document.activeElement !== searchInput) searchInput.value = albumSearchQuery;

  const grid = document.getElementById("albumGrid");
  const empty = document.getElementById("albumEmptyMsg");
  const heading = document.getElementById("albumListHeading");
  const requestSeq = ++albumListRequestSeq;

  if (!canUseAlbums()) {
    grid.innerHTML = "";
    empty.textContent = t("album.needAccount");
    empty.style.display = "block";
    heading.textContent = "";
    return;
  }

  grid.innerHTML = `<p class="album-loading">${escapeHtml(t("album.loading"))}</p>`;
  empty.style.display = "none";

  let rows = [];
  let error = null;
  if (albumsTab === "mine") {
    heading.textContent = t("album.mineHeading");
    ({ data: rows, error } = await supabaseClient
      .from("albums")
      .select("*, album_photos(count)")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false }));
  } else {
    heading.textContent = albumSearchQuery
      ? albumText("album.resultsFor", { q: albumSearchQuery })
      : t("album.latestHeading");
    ({ data: rows, error } = await supabaseClient.rpc("search_public_albums", {
      p_query: albumSearchQuery,
      p_limit: 60
    }));
  }
  if (requestSeq !== albumListRequestSeq) return;

  grid.innerHTML = "";
  if (error) {
    console.error("Failed to load albums:", error);
    empty.textContent = t("album.loadFailed");
    empty.style.display = "block";
    return;
  }
  const albums = (rows || []).map(mapAlbumRow);
  albums.forEach(album => grid.appendChild(createAlbumCard(album)));
  if (!albums.length) {
    empty.textContent = albumsTab === "mine"
      ? t("album.mineEmpty")
      : albumSearchQuery ? t("album.searchEmpty") : t("album.exploreEmpty");
    empty.style.display = "block";
  }
}

// ===== アルバム詳細ページ =====
function openAlbum(albumId) {
  if (!isRegistered) {
    showToast(t("toast.needSignup"));
    navigateTo("signup");
    return;
  }
  activeAlbumId = String(albumId);
  activeAlbum = null;
  navigateTo("album");
}

async function fetchAlbum(albumId) {
  const { data: albumRow, error } = await supabaseClient
    .from("albums")
    .select("*")
    .eq("id", albumId)
    .maybeSingle();
  if (error || !albumRow) return { album: null, error };
  const { data: photoRows, error: photosError } = await supabaseClient
    .from("album_photos")
    .select("id, media_url, caption, position, created_at")
    .eq("album_id", albumId)
    .order("position", { ascending: true })
    .order("id", { ascending: true });
  if (photosError) return { album: null, error: photosError };
  const album = mapAlbumRow(albumRow);
  album.photos = (photoRows || []).map(row => ({
    id: row.id,
    src: row.media_url,
    caption: row.caption || "",
    position: row.position ?? 0
  }));
  album.photoCount = album.photos.length;
  return { album, error: null };
}

async function renderAlbumDetail() {
  const container = document.getElementById("albumDetailContainer");
  if (!isRegistered) {
    navigateTo("signup", { replace: true });
    return;
  }
  if (!canUseAlbums() || !activeAlbumId) {
    container.innerHTML = `<p class="empty-state-msg">${escapeHtml(t("album.notFound"))}</p>`;
    return;
  }
  if (!activeAlbum || String(activeAlbum.id) !== String(activeAlbumId)) {
    container.innerHTML = `<p class="album-loading">${escapeHtml(t("album.loading"))}</p>`;
    const requestedId = activeAlbumId;
    const { album, error } = await fetchAlbum(requestedId);
    if (requestedId !== activeAlbumId) return;
    if (error) console.error("Failed to load album:", error);
    if (!album) {
      container.innerHTML = `<p class="empty-state-msg">${escapeHtml(t("album.notFound"))}</p>`;
      return;
    }
    activeAlbum = album;
  }
  drawAlbumDetail();
}

function drawAlbumDetail() {
  const album = activeAlbum;
  const container = document.getElementById("albumDetailContainer");
  if (!album) return;
  const isMine = album.userId === currentUser.id;
  const author = users[album.userId];
  const dateText = formatAlbumDateRange(album.tripStart, album.tripEnd);
  const metaParts = [
    album.place ? `<span>📍 ${escapeHtml(album.place)}</span>` : "",
    dateText ? `<span>${escapeHtml(dateText)}</span>` : "",
    `<span>${escapeHtml(albumText("album.photoCount", { n: album.photos.length }))}</span>`
  ].filter(Boolean).join("");
  const tagsHtml = album.tags.length
    ? `<div class="album-tags">${album.tags.map(tag => `<button type="button" class="album-tag" data-album-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`).join("")}</div>`
    : "";
  const authorHtml = author
    ? `<button type="button" class="album-author" onclick="openUserProfile('${escapeHtml(author.id)}')"><img src="${escapeHtml(author.avatar || DEFAULT_AVATAR)}" alt="" onerror="this.src='${DEFAULT_AVATAR}'"><span>${escapeHtml(author.name)}</span></button>`
    : "";
  const ownerHtml = isMine
    ? `
      <div class="album-owner-bar">
        <span class="album-visibility-badge ${album.isPublic ? "is-public" : ""}">${escapeHtml(t(album.isPublic ? "album.public" : "album.private"))}</span>
        <span class="form-hint">${escapeHtml(t(album.isPublic ? "album.publicHint" : "album.privateHint"))}</span>
        <div class="album-owner-actions">
          <button type="button" class="btn-light-border btn-sm" id="albumAddPhotosBtn">${escapeHtml(t("album.addPhotos"))}</button>
          <button type="button" class="btn-light-border btn-sm" id="albumEditBtn">${escapeHtml(t("album.edit"))}</button>
          <button type="button" class="btn-light-border btn-sm" id="albumToggleVisibilityBtn">${escapeHtml(t(album.isPublic ? "album.makePrivate" : "album.makePublic"))}</button>
        </div>
      </div>`
    : "";

  container.innerHTML = `
    <header class="album-detail-head">
      <h1 class="page-title">${escapeHtml(album.title)}</h1>
      <div class="album-detail-meta">${metaParts}</div>
      ${authorHtml}
      ${album.description ? `<p class="album-description">${escapeHtml(album.description)}</p>` : ""}
      ${tagsHtml}
      ${ownerHtml}
    </header>
    <div class="album-photo-grid" id="albumPhotoGrid"></div>
    ${album.photos.length ? "" : `<p class="empty-state-msg">${escapeHtml(t(isMine ? "album.emptyOwn" : "album.noPhotos"))}</p>`}
  `;

  const grid = container.querySelector("#albumPhotoGrid");
  album.photos.forEach((photo, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "album-photo-thumb";
    btn.innerHTML = `<img src="${escapeHtml(photo.src)}" alt="${escapeHtml(photo.caption)}" loading="lazy" onerror="handleMediaError(this, 'image')">`;
    btn.addEventListener("click", () => openAlbumLightbox(index));
    grid.appendChild(btn);
  });

  container.querySelectorAll("[data-album-tag]").forEach(btn => {
    btn.addEventListener("click", () => searchAlbumsFor(btn.dataset.albumTag));
  });
  if (isMine) {
    container.querySelector("#albumAddPhotosBtn").addEventListener("click", () => openAlbumEditor(album, { focusPhotos: true }));
    container.querySelector("#albumEditBtn").addEventListener("click", () => openAlbumEditor(album));
    container.querySelector("#albumToggleVisibilityBtn").addEventListener("click", toggleAlbumVisibility);
  }
}

function searchAlbumsFor(query) {
  albumSearchQuery = String(query || "").trim().slice(0, 50);
  albumsTab = "explore";
  navigateTo("albums");
}

async function toggleAlbumVisibility() {
  const album = activeAlbum;
  if (!album || album.userId !== currentUser.id) return;
  const btn = document.getElementById("albumToggleVisibilityBtn");
  await withSubmitLock(btn, async () => {
    const nextPublic = !album.isPublic;
    const { error } = await supabaseClient.from("albums").update({ is_public: nextPublic }).eq("id", album.id);
    if (error) {
      console.error("Failed to change album visibility:", error);
      showToast(t("album.saveFailed"));
      return;
    }
    album.isPublic = nextPublic;
    showToast(t(nextPublic ? "album.toastPublic" : "album.toastPrivate"));
    drawAlbumDetail();
  });
}

// ===== 写真の拡大表示 =====
function openAlbumLightbox(index) {
  if (!activeAlbum || !activeAlbum.photos.length) return;
  albumLightboxIndex = Math.max(0, Math.min(index, activeAlbum.photos.length - 1));
  drawAlbumLightbox();
  openModal("albumLightboxModal");
}

function drawAlbumLightbox() {
  const album = activeAlbum;
  const photo = album?.photos[albumLightboxIndex];
  if (!photo) {
    closeModal("albumLightboxModal");
    return;
  }
  const isMine = album.userId === currentUser.id;
  const img = document.getElementById("albumLightboxImg");
  img.src = photo.src;
  img.alt = photo.caption || album.title;
  document.getElementById("albumLightboxCounter").textContent = `${albumLightboxIndex + 1} / ${album.photos.length}`;
  document.getElementById("albumLightboxCaption").textContent = photo.caption;
  document.getElementById("albumLightboxPrev").disabled = albumLightboxIndex === 0;
  document.getElementById("albumLightboxNext").disabled = albumLightboxIndex >= album.photos.length - 1;
  const ownerActions = document.getElementById("albumLightboxOwnerActions");
  ownerActions.hidden = !isMine;
  document.getElementById("albumSetCoverBtn").disabled = album.coverUrl === photo.src;
  document.getElementById("albumSetCoverBtn").textContent = t(album.coverUrl === photo.src ? "album.isCover" : "album.setCover");
}

function stepAlbumLightbox(delta) {
  if (!activeAlbum) return;
  const next = albumLightboxIndex + delta;
  if (next < 0 || next >= activeAlbum.photos.length) return;
  albumLightboxIndex = next;
  drawAlbumLightbox();
}

async function setAlbumCoverFromLightbox() {
  const album = activeAlbum;
  const photo = album?.photos[albumLightboxIndex];
  if (!photo || album.userId !== currentUser.id) return;
  const { error } = await supabaseClient.from("albums").update({ cover_url: photo.src }).eq("id", album.id);
  if (error) {
    console.error("Failed to set album cover:", error);
    showToast(t("album.saveFailed"));
    return;
  }
  album.coverUrl = photo.src;
  showToast(t("album.toastCover"));
  drawAlbumLightbox();
}

async function deleteAlbumPhotoFromLightbox() {
  const album = activeAlbum;
  const photo = album?.photos[albumLightboxIndex];
  if (!photo || album.userId !== currentUser.id) return;
  const btn = document.getElementById("albumDeletePhotoBtn");
  await withSubmitLock(btn, async () => {
    const { error } = await supabaseClient.from("album_photos").delete().eq("id", photo.id);
    if (error) {
      console.error("Failed to delete album photo:", error);
      showToast(t("album.saveFailed"));
      return;
    }
    await removeAlbumStorageFiles([photo.src]);
    album.photos.splice(albumLightboxIndex, 1);
    if (album.coverUrl === photo.src) {
      const nextCover = album.photos[0]?.src || "";
      const { error: coverError } = await supabaseClient.from("albums").update({ cover_url: nextCover }).eq("id", album.id);
      if (!coverError) album.coverUrl = nextCover;
    }
    showToast(t("album.toastPhotoDeleted"));
    if (!album.photos.length) {
      closeModal("albumLightboxModal");
    } else {
      albumLightboxIndex = Math.min(albumLightboxIndex, album.photos.length - 1);
      drawAlbumLightbox();
    }
    drawAlbumDetail();
  });
}

// ===== アルバムの作成・編集 =====
function resetAlbumDeleteButton() {
  albumDeleteArmed = false;
  const btn = document.getElementById("albumDeleteBtn");
  btn.textContent = t("album.delete");
  btn.classList.remove("armed");
}

function openAlbumEditor(album = null, { focusPhotos = false } = {}) {
  if (!canUseAlbums()) {
    showToast(t("toast.needSignup"));
    return;
  }
  const form = document.getElementById("albumForm");
  form.reset();
  albumPendingFiles = [];
  renderAlbumPendingPreview();
  resetAlbumDeleteButton();
  document.getElementById("albumFormError").textContent = "";
  document.getElementById("albumEditId").value = album ? album.id : "";
  document.getElementById("albumModalTitle").textContent = t(album ? "album.editTitle" : "album.newTitle");
  document.getElementById("albumSubmitBtn").textContent = t(album ? "album.save" : "album.create");
  document.getElementById("albumDeleteBtn").hidden = !album;
  document.getElementById("albumPhotosLabel").textContent = t(album ? "album.addPhotosLabel" : "album.photosLabel");
  if (album) {
    document.getElementById("albumTitleInput").value = album.title;
    document.getElementById("albumPlaceInput").value = album.place;
    document.getElementById("albumStartInput").value = album.tripStart || "";
    document.getElementById("albumEndInput").value = album.tripEnd || "";
    document.getElementById("albumTagsInput").value = album.tags.join(", ");
    document.getElementById("albumDescriptionInput").value = album.description;
    document.getElementById("albumPublicInput").checked = album.isPublic;
  }
  updateAlbumPublicHint();
  openModal("albumModal");
  if (focusPhotos) {
    setTimeout(() => document.getElementById("albumPhotosInput").click(), 50);
  }
}

function updateAlbumPublicHint() {
  const isPublic = document.getElementById("albumPublicInput").checked;
  document.getElementById("albumPublicHint").textContent = t(isPublic ? "album.publicHint" : "album.privateHint");
}

function renderAlbumPendingPreview() {
  const box = document.getElementById("albumPendingPreview");
  box.querySelectorAll("img").forEach(img => URL.revokeObjectURL(img.src));
  box.innerHTML = "";
  albumPendingFiles.forEach((file, index) => {
    const item = document.createElement("div");
    item.className = "album-pending-item";
    const img = document.createElement("img");
    img.src = URL.createObjectURL(file);
    img.alt = "";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "album-pending-remove";
    remove.setAttribute("aria-label", t("album.removeSelected"));
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      albumPendingFiles.splice(index, 1);
      renderAlbumPendingPreview();
    });
    item.append(img, remove);
    box.appendChild(item);
  });
  document.getElementById("albumPendingCount").textContent = albumPendingFiles.length
    ? albumText("album.selectedCount", { n: albumPendingFiles.length })
    : "";
}

function addAlbumPendingFiles(fileList) {
  const files = Array.from(fileList || []);
  const images = files.filter(file => classifyDevelopedMedia(file).mediaType === "image");
  if (images.length < files.length) showToast(t("album.onlyImages"));
  const room = ALBUM_MAX_FILES_PER_SAVE - albumPendingFiles.length;
  if (images.length > room) showToast(albumText("album.tooManyFiles", { n: ALBUM_MAX_FILES_PER_SAVE }));
  albumPendingFiles = albumPendingFiles.concat(images.slice(0, Math.max(0, room)));
  renderAlbumPendingPreview();
}

async function uploadAlbumPhotos(album, files, onProgress) {
  const startPosition = (album.photos?.length ?? album.photoCount ?? 0);
  const inserted = [];
  let failed = 0;
  for (let i = 0; i < files.length; i++) {
    onProgress(i + 1, files.length);
    try {
      const url = await uploadMediaToSupabaseStorage(files[i], "albums");
      if (!url) throw new Error("upload failed");
      const { data, error } = await supabaseClient
        .from("album_photos")
        .insert({ album_id: album.id, user_id: currentUser.id, media_url: url, position: startPosition + i })
        .select("id, media_url, caption, position")
        .single();
      if (error) {
        await removeAlbumStorageFiles([url]);
        throw error;
      }
      inserted.push({ id: data.id, src: data.media_url, caption: data.caption || "", position: data.position });
    } catch (err) {
      console.error("Failed to add album photo:", err);
      failed++;
    }
  }
  return { inserted, failed };
}

async function submitAlbumForm(e) {
  e.preventDefault();
  const btn = document.getElementById("albumSubmitBtn");
  const errorEl = document.getElementById("albumFormError");
  errorEl.textContent = "";

  const title = document.getElementById("albumTitleInput").value.trim();
  const place = formatLocationDisplay(document.getElementById("albumPlaceInput").value.trim()).slice(0, 80);
  const tripStart = document.getElementById("albumStartInput").value || null;
  const tripEnd = document.getElementById("albumEndInput").value || null;
  const tags = parseAlbumTags(document.getElementById("albumTagsInput").value);
  const description = document.getElementById("albumDescriptionInput").value.trim().slice(0, 1000);
  const isPublic = document.getElementById("albumPublicInput").checked;
  const editId = document.getElementById("albumEditId").value;

  if (!title) {
    errorEl.textContent = t("album.titleRequired");
    return;
  }
  if (tripStart && tripEnd && tripStart > tripEnd) {
    errorEl.textContent = t("album.dateOrder");
    return;
  }
  const existingCount = editId && activeAlbum ? activeAlbum.photos.length : 0;
  if (existingCount + albumPendingFiles.length > ALBUM_MAX_PHOTOS) {
    errorEl.textContent = albumText("album.tooManyPhotos", { n: ALBUM_MAX_PHOTOS });
    return;
  }

  const originalLabel = btn.textContent;
  await withSubmitLock(btn, async () => {
    const fields = {
      title: title.slice(0, 80),
      place,
      trip_start: tripStart,
      trip_end: tripEnd,
      tags,
      description,
      is_public: isPublic
    };
    let album;
    if (editId) {
      const { data, error } = await supabaseClient.from("albums").update(fields).eq("id", editId).select("*").single();
      if (error) {
        console.error("Failed to update album:", error);
        errorEl.textContent = t("album.saveFailed");
        return;
      }
      album = { ...mapAlbumRow(data), photos: activeAlbum?.photos || [] };
    } else {
      const { data, error } = await supabaseClient
        .from("albums")
        .insert({ ...fields, user_id: currentUser.id })
        .select("*")
        .single();
      if (error) {
        console.error("Failed to create album:", error);
        errorEl.textContent = t("album.saveFailed");
        return;
      }
      album = { ...mapAlbumRow(data), photos: [] };
    }

    if (albumPendingFiles.length) {
      const { inserted, failed } = await uploadAlbumPhotos(album, albumPendingFiles, (n, total) => {
        btn.textContent = albumText("album.uploading", { n, total });
      });
      album.photos = album.photos.concat(inserted);
      if (!album.coverUrl && album.photos.length) {
        const { error } = await supabaseClient.from("albums").update({ cover_url: album.photos[0].src }).eq("id", album.id);
        if (!error) album.coverUrl = album.photos[0].src;
      }
      if (failed) showToast(albumText("album.someFailed", { n: failed }));
    }
    album.photoCount = album.photos.length;

    albumPendingFiles = [];
    renderAlbumPendingPreview();
    closeModal("albumModal");
    if (!editId) showToast(t(isPublic ? "album.toastCreatedPublic" : "album.toastCreated"));
    else showToast(t("album.toastSaved"));

    activeAlbum = album;
    activeAlbumId = String(album.id);
    if (currentPageName === "album") drawAlbumDetail();
    else navigateTo("album");
  });
  btn.textContent = originalLabel;
}

async function deleteActiveAlbum() {
  const btn = document.getElementById("albumDeleteBtn");
  if (!albumDeleteArmed) {
    albumDeleteArmed = true;
    btn.textContent = t("album.deleteConfirm");
    btn.classList.add("armed");
    return;
  }
  const album = activeAlbum;
  const editId = document.getElementById("albumEditId").value;
  if (!album || String(album.id) !== String(editId) || album.userId !== currentUser.id) return;
  await withSubmitLock(btn, async () => {
    const urls = album.photos.map(photo => photo.src);
    const { error } = await supabaseClient.from("albums").delete().eq("id", album.id);
    if (error) {
      console.error("Failed to delete album:", error);
      showToast(t("album.saveFailed"));
      return;
    }
    await removeAlbumStorageFiles(urls);
    closeModal("albumModal");
    activeAlbum = null;
    activeAlbumId = null;
    albumsTab = "mine";
    showToast(t("album.toastDeleted"));
    navigateTo("albums", { replace: true });
  });
  resetAlbumDeleteButton();
}

// ===== イベント登録 =====
document.querySelectorAll(".album-tab-btn").forEach(btn => {
  btn.addEventListener("click", () => setAlbumsTab(btn.dataset.albumTab));
});
document.getElementById("albumSearchForm").addEventListener("submit", e => {
  e.preventDefault();
  albumSearchQuery = document.getElementById("albumSearchInput").value.trim().slice(0, 50);
  renderAlbumsPage();
});
document.getElementById("albumSearchInput").addEventListener("search", e => {
  if (!e.target.value) {
    albumSearchQuery = "";
    renderAlbumsPage();
  }
});
document.querySelectorAll("[data-album-suggest]").forEach(btn => {
  btn.addEventListener("click", () => {
    albumSearchQuery = btn.dataset.albumSuggest;
    renderAlbumsPage();
  });
});
document.getElementById("newAlbumBtn").addEventListener("click", () => openAlbumEditor());
document.getElementById("albumForm").addEventListener("submit", submitAlbumForm);
document.getElementById("albumPublicInput").addEventListener("change", updateAlbumPublicHint);
document.getElementById("albumPhotosInput").addEventListener("change", e => {
  addAlbumPendingFiles(e.target.files);
  e.target.value = "";
});
document.getElementById("albumDeleteBtn").addEventListener("click", deleteActiveAlbum);
document.getElementById("albumLightboxPrev").addEventListener("click", () => stepAlbumLightbox(-1));
document.getElementById("albumLightboxNext").addEventListener("click", () => stepAlbumLightbox(1));
document.getElementById("albumSetCoverBtn").addEventListener("click", setAlbumCoverFromLightbox);
document.getElementById("albumDeletePhotoBtn").addEventListener("click", deleteAlbumPhotoFromLightbox);
document.addEventListener("keydown", e => {
  if (!document.getElementById("albumLightboxModal").classList.contains("open")) return;
  if (e.key === "ArrowLeft") stepAlbumLightbox(-1);
  if (e.key === "ArrowRight") stepAlbumLightbox(1);
});
