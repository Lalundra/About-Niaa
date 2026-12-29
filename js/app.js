let currentSession = null;
let galleryCache = [];
let musicUrl = '';
let isPlaying = false;
let autoplayUnlocked = false;
let chimeInterval = null;
let audioCtx = null;
let toastTimer = null;

function dismissIntro() {
  const curtain = document.getElementById('introCurtain');
  if (!curtain || curtain.classList.contains('is-done')) return;
  curtain.classList.add('is-done');
  setTimeout(() => curtain.remove(), 750);
}

function showToast(msg) {
  const el = document.getElementById('toast');
  const txt = document.getElementById('toastText');
  if (!el || !txt) return;
  txt.textContent = msg;
  el.classList.remove('opacity-0', 'translate-y-3');
  el.classList.add('opacity-100', 'translate-y-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('opacity-100', 'translate-y-0');
    el.classList.add('opacity-0', 'translate-y-3');
  }, 2800);
}

function setStatus(msg) {
  const st = document.getElementById('editorStatus');
  if (st) st.textContent = msg;
  if (msg) showToast(msg);
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el && typeof val === 'string' && val.trim() !== '') el.textContent = val;
}

function setVal(id, val) {
  const el = document.getElementById(id);
  if (el && typeof val === 'string') el.value = val;
}

async function compressImageFile(file, maxWidth = 1400, quality = 0.82) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve(file);
          const nextName = file.name.replace(/\.\w+$/, '.jpg');
          resolve(new File([blob], nextName, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

async function uploadMedia(bucket, file, folder) {
  if (!sb) throw new Error('Supabase belum siap');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = folder + '/' + Date.now() + '-' + safeName;
  const { error } = await sb.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false
  });
  if (error) throw error;
  const { data } = sb.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

function applySettingsToUI(data) {
  if (!data) return;
  if (data.hero_photo_url) document.getElementById('heroPhoto').src = data.hero_photo_url;
  if (data.letter_photo_url) {
    document.getElementById('letterPhoto').src = data.letter_photo_url;
    document.getElementById('letterPhotoWrap').classList.remove('hidden');
  }
  if (data.music_url) {
    musicUrl = data.music_url;
    document.getElementById('bgMusic').src = musicUrl;
  }

  setText('heroBadge', data.hero_badge);
  setText('heroTitle', data.hero_title);
  setText('heroQuote', data.hero_quote);
  setText('about1Title', data.about_1_title);
  setText('about1Desc', data.about_1_desc);
  setText('about2Title', data.about_2_title);
  setText('about2Desc', data.about_2_desc);
  setText('about3Title', data.about_3_title);
  setText('about3Desc', data.about_3_desc);
  setText('letterHeading', data.letter_heading);
  setText('letterGreeting', data.letter_greeting);
  setText('letterBody1', data.letter_body_1);
  setText('letterBody2', data.letter_body_2);
  setText('letterSign', data.letter_sign);

  setVal('editHeroBadge', data.hero_badge || 'Edisi Spesial Untuk');
  setVal('editHeroTitle', data.hero_title || 'niaa');
  setVal('editHeroQuote', data.hero_quote || '');
  setVal('editAbout1Title', data.about_1_title || 'Senyummu');
  setVal('editAbout1Desc', data.about_1_desc || '');
  setVal('editAbout2Title', data.about_2_title || 'Caramu Bercerita');
  setVal('editAbout2Desc', data.about_2_desc || '');
  setVal('editAbout3Title', data.about_3_title || 'Kehadiranmu');
  setVal('editAbout3Desc', data.about_3_desc || '');
  setVal('editLetterHeading', data.letter_heading || 'Surat Kecil Untuk Niaa');
  setVal('editLetterGreeting', data.letter_greeting || 'Hai, Niaa...');
  setVal('editLetterBody1', data.letter_body_1 || '');
  setVal('editLetterBody2', data.letter_body_2 || '');
  setVal('editLetterSign', data.letter_sign || '— selalu untukmu ♥');
  setVal('musicTitleInput', data.music_title || '');

  const title = data.music_title || 'Memutar...';
  document.getElementById('musicLabel').textContent = isPlaying ? title : 'Putar Musik';
}

async function loadSettings() {
  if (!sb) return;
  try {
    const { data, error } = await sb.from('niaa_settings').select('*').eq('id', 1).single();
    if (!error && data) applySettingsToUI(data);
  } catch (e) {
    console.warn('loadSettings:', e);
  }
}

function renderManageGalleryList() {
  const list = document.getElementById('manageGalleryList');
  const countEl = document.getElementById('manageCount');
  if (!list || !countEl) return;

  countEl.textContent = galleryCache.length + ' foto';
  list.innerHTML = '';

  if (!currentSession || galleryCache.length === 0) {
    const note = document.createElement('p');
    note.className = 'text-xs text-roseuxe-800/70';
    note.textContent = currentSession ? 'Belum ada foto untuk diedit.' : 'Login dulu untuk mengedit foto.';
    list.appendChild(note);
    return;
  }

  galleryCache.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'p-3 rounded-2xl bg-roseuxe-50/80 border border-roseuxe-100 space-y-2.5';

    const top = document.createElement('div');
    top.className = 'flex items-center gap-3';

    const thumb = document.createElement('img');
    thumb.src = item.image_url;
    thumb.alt = item.caption || 'Foto Niaa';
    thumb.className = 'w-14 h-14 rounded-xl object-cover object-top bg-white border border-roseuxe-200 shrink-0';

    const fileWrap = document.createElement('div');
    fileWrap.className = 'flex-1 min-w-0';

    const fileLabel = document.createElement('label');
    fileLabel.className = 'block text-[11px] font-medium text-roseuxe-800 mb-1';
    fileLabel.textContent = 'Ganti file foto (opsional)';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.className = 'text-[11px] w-full';
    fileWrap.append(fileLabel, fileInput);
    top.append(thumb, fileWrap);

    const captionInput = document.createElement('input');
    captionInput.type = 'text';
    captionInput.value = item.caption || '';
    captionInput.placeholder = 'Caption foto';
    captionInput.className = 'w-full px-3 py-1.5 rounded-xl border border-roseuxe-200 bg-white text-xs';

    const metaGrid = document.createElement('div');
    metaGrid.className = 'grid grid-cols-2 gap-2';

    const dateInput = document.createElement('input');
    dateInput.type = 'text';
    dateInput.value = item.taken_date || '';
    dateInput.placeholder = 'Tanggal';
    dateInput.className = 'px-3 py-1.5 rounded-xl border border-roseuxe-200 bg-white text-xs';

    const orderInput = document.createElement('input');
    orderInput.type = 'number';
    orderInput.value = Number.isFinite(item.sort_order) ? item.sort_order : 0;
    orderInput.placeholder = 'Urutan';
    orderInput.className = 'px-3 py-1.5 rounded-xl border border-roseuxe-200 bg-white text-xs';
    metaGrid.append(dateInput, orderInput);

    const actions = document.createElement('div');
    actions.className = 'flex items-center gap-2';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'flex-1 bg-roseuxe-500 hover:bg-roseuxe-600 text-white py-1.5 rounded-xl text-xs font-semibold transition';
    saveBtn.textContent = 'Simpan Perubahan';
    saveBtn.addEventListener('click', () => updateGalleryItem(item, {
      file: fileInput.files[0] || null,
      caption: captionInput.value.trim(),
      takenDate: dateInput.value.trim(),
      sortOrder: parseInt(orderInput.value, 10) || 0,
      button: saveBtn
    }));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'px-3 py-1.5 rounded-xl border border-roseuxe-200 bg-white text-roseuxe-600 hover:bg-roseuxe-100 text-xs font-semibold transition';
    delBtn.textContent = 'Hapus';
    delBtn.addEventListener('click', () => deleteGalleryItem(item.id));

    actions.append(saveBtn, delBtn);
    row.append(top, captionInput, metaGrid, actions);
    list.appendChild(row);
  });
}

async function loadGallery() {
  const grid = document.getElementById('galleryGrid');
  const empty = document.getElementById('galleryEmpty');
  if (!grid || !empty) return;

  if (!sb) {
    empty.classList.remove('hidden');
    renderManageGalleryList();
    return;
  }

  try {
    const { data, error } = await sb
      .from('niaa_gallery')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) {
      galleryCache = [];
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      renderManageGalleryList();
      return;
    }

    galleryCache = data;
    empty.classList.add('hidden');
    grid.innerHTML = '';

    data.forEach((item, idx) => {
      const article = document.createElement('article');
      article.className = 'polaroid-lux cursor-pointer ' + (idx % 2 === 0 ? '-rotate-1' : 'rotate-1');
      article.addEventListener('click', () => openLightbox(idx));

      const wrap = document.createElement('div');
      wrap.className = 'aspect-[4/5] w-full overflow-hidden rounded-xl bg-roseuxe-100 mb-3';

      const img = document.createElement('img');
      img.src = item.image_url;
      img.alt = item.caption || 'Kenangan Niaa';
      img.loading = 'lazy';
      img.className = 'w-full h-full object-cover object-top transition-transform duration-700 hover:scale-105';
      wrap.appendChild(img);

      const cap = document.createElement('p');
      cap.className = 'font-serif text-lg font-semibold text-roseuxe-900 leading-snug';
      cap.textContent = item.caption || '';

      const dt = document.createElement('p');
      dt.className = 'text-xs text-roseuxe-500 mt-0.5';
      dt.textContent = item.taken_date || '';

      article.append(wrap, cap, dt);
      grid.appendChild(article);
    });

    renderManageGalleryList();
  } catch (e) {
    console.warn('loadGallery:', e);
  }
}

async function updateGalleryItem(item, payload) {
  if (!sb) return;
  const { file, caption, takenDate, sortOrder, button } = payload;
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'Menyimpan...';

  try {
    let nextUrl = item.image_url;
    if (file) {
      setStatus('Mengompres & mengunggah foto pengganti...');
      const compressed = await compressImageFile(file);
      nextUrl = await uploadMedia('niaa-photos', compressed, 'gallery');
    }
    const { error } = await sb.from('niaa_gallery').update({
      image_url: nextUrl,
      caption: caption || 'Momen manis bersama Niaa',
      taken_date: takenDate || '2026',
      sort_order: sortOrder
    }).eq('id', item.id);
    if (error) throw error;
    await loadGallery();
    setStatus('Foto & detail galeri diperbarui!');
  } catch (err) {
    setStatus('Error update: ' + err.message);
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function deleteGalleryItem(id) {
  if (!sb || !confirm('Hapus foto ini dari galeri?')) return;
  const { error } = await sb.from('niaa_gallery').delete().eq('id', id);
  if (error) return showToast('Gagal hapus: ' + error.message);
  showToast('Foto dihapus');
  await loadGallery();
}

function openLightbox(idx) {
  const item = galleryCache[idx];
  if (!item) return;
  document.getElementById('lightboxImg').src = item.image_url;
  document.getElementById('lightboxCaption').textContent = item.caption || '';
  document.getElementById('lightboxDate').textContent = item.taken_date || '';
  document.getElementById('lightbox').classList.remove('hidden');
}

function playChimeNote() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const notes = [523.25, 659.25, 783.99, 987.77, 880.0];
  const freq = notes[Math.floor(Math.random() * notes.length)];
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.035, audioCtx.currentTime + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 1.8);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 1.9);
}

function syncMusicWave() {
  document.getElementById('musicWave')?.classList.toggle('is-playing', isPlaying);
}

async function startMusic() {
  const audioEl = document.getElementById('bgMusic');
  const label = document.getElementById('musicLabel');
  if (!audioEl || !label) return false;

  const title = document.getElementById('musicTitleInput')?.value || 'Memutar...';
  if (chimeInterval) { clearInterval(chimeInterval); chimeInterval = null; }

  if (musicUrl) {
    audioEl.muted = false;
    try {
      await audioEl.play();
      isPlaying = true;
      label.textContent = title;
      syncMusicWave();
      return true;
    } catch (_) {}
  }

  try {
    playChimeNote();
    chimeInterval = setInterval(playChimeNote, 2200);
    isPlaying = true;
    label.textContent = 'Chime Lembut';
    syncMusicWave();
    return true;
  } catch (_) {
    isPlaying = false;
    syncMusicWave();
    return false;
  }
}

function stopMusic() {
  autoplayUnlocked = true;
  const audioEl = document.getElementById('bgMusic');
  const label = document.getElementById('musicLabel');
  isPlaying = false;
  if (audioEl) audioEl.pause();
  if (chimeInterval) { clearInterval(chimeInterval); chimeInterval = null; }
  if (label) label.textContent = 'Putar Musik';
  syncMusicWave();
}

function bindAutoplayOnFirstInteraction() {
  const handler = async () => {
    if (autoplayUnlocked || isPlaying) return;
    const ok = await startMusic();
    if (ok) {
      autoplayUnlocked = true;
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
    }
  };
  window.addEventListener('pointerdown', handler, { passive: true });
  window.addEventListener('keydown', handler);
}

function syncAuthUI(session) {
  currentSession = session;
  document.getElementById('authSection').classList.toggle('hidden', !!session);
  document.getElementById('editorSection').classList.toggle('hidden', !session);
  if (session) document.getElementById('loggedEmail').textContent = session.user.email;
  loadGallery();
}

document.getElementById('closeLightbox')?.addEventListener('click', () => document.getElementById('lightbox').classList.add('hidden'));
document.getElementById('lightbox')?.addEventListener('click', (e) => { if (e.target.id === 'lightbox') e.target.classList.add('hidden'); });

document.getElementById('musicToggle')?.addEventListener('click', async (e) => {
  e.stopPropagation();
  autoplayUnlocked = true;
  if (!isPlaying) await startMusic();
  else stopMusic();
});

document.getElementById('toggleLetterBtn')?.addEventListener('click', (e) => {
  const box = document.getElementById('envelopeBox');
  box.classList.toggle('envelope-open');
  e.currentTarget.textContent = box.classList.contains('envelope-open') ? 'Tutup Surat' : 'Buka Surat 💌';
});

const modal = document.getElementById('adminModal');
document.getElementById('openAdminBtn')?.addEventListener('click', () => modal.classList.remove('hidden'));
document.getElementById('closeAdminBtn')?.addEventListener('click', () => modal.classList.add('hidden'));

document.getElementById('loginBtn')?.addEventListener('click', async () => {
  if (!sb) return showToast('Supabase belum siap');
  const email = document.getElementById('adminEmail').value.trim();
  const password = document.getElementById('adminPassword').value;
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return showToast('Login gagal: ' + error.message);
  syncAuthUI(data.session);
  showToast('Berhasil masuk Mode Edit');
});

document.getElementById('logoutBtn')?.addEventListener('click', async () => {
  if (!sb) return;
  await sb.auth.signOut();
  syncAuthUI(null);
  showToast('Keluar dari Mode Edit');
});

document.getElementById('saveTextsBtn')?.addEventListener('click', async () => {
  if (!sb) return;
  try {
    setStatus('Menyimpan kalimat...');
    const payload = {
      hero_badge: document.getElementById('editHeroBadge').value.trim(),
      hero_title: document.getElementById('editHeroTitle').value.trim(),
      hero_quote: document.getElementById('editHeroQuote').value.trim(),
      about_1_title: document.getElementById('editAbout1Title').value.trim(),
      about_1_desc: document.getElementById('editAbout1Desc').value.trim(),
      about_2_title: document.getElementById('editAbout2Title').value.trim(),
      about_2_desc: document.getElementById('editAbout2Desc').value.trim(),
      about_3_title: document.getElementById('editAbout3Title').value.trim(),
      about_3_desc: document.getElementById('editAbout3Desc').value.trim(),
      letter_heading: document.getElementById('editLetterHeading').value.trim(),
      letter_greeting: document.getElementById('editLetterGreeting').value.trim(),
      letter_body_1: document.getElementById('editLetterBody1').value.trim(),
      letter_body_2: document.getElementById('editLetterBody2').value.trim(),
      letter_sign: document.getElementById('editLetterSign').value.trim(),
      updated_at: new Date().toISOString()
    };
    const { error } = await sb.from('niaa_settings').update(payload).eq('id', 1);
    if (error) throw error;
    applySettingsToUI(payload);
    setStatus('Semua kalimat tersinkron!');
  } catch (err) {
    setStatus('Error simpan teks: ' + err.message);
  }
});

document.getElementById('heroFileInput')?.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    setStatus('Mengompres & mengunggah foto hero...');
    const compressed = await compressImageFile(file);
    const url = await uploadMedia('niaa-photos', compressed, 'hero');
    const { error } = await sb.from('niaa_settings').update({ hero_photo_url: url, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) throw error;
    document.getElementById('heroPhoto').src = url;
    setStatus('Foto hero tersinkron!');
  } catch (err) { setStatus('Error: ' + err.message); }
});

document.getElementById('letterFileInput')?.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    setStatus('Mengompres & mengunggah foto surat...');
    const compressed = await compressImageFile(file);
    const url = await uploadMedia('niaa-photos', compressed, 'letter');
    const { error } = await sb.from('niaa_settings').update({ letter_photo_url: url, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) throw error;
    document.getElementById('letterPhoto').src = url;
    document.getElementById('letterPhotoWrap').classList.remove('hidden');
    setStatus('Foto surat tersinkron!');
  } catch (err) { setStatus('Error: ' + err.message); }
});

document.getElementById('saveMusicBtn')?.addEventListener('click', async () => {
  const file = document.getElementById('musicFileInput').files[0];
  const title = document.getElementById('musicTitleInput').value.trim() || 'Lagu Spesial';
  try {
    setStatus('Menyimpan musik...');
    const payload = { music_title: title, updated_at: new Date().toISOString() };
    if (file) payload.music_url = await uploadMedia('niaa-audio', file, 'bgm');
    const { error } = await sb.from('niaa_settings').update(payload).eq('id', 1);
    if (error) throw error;
    await loadSettings();
    setStatus('Musik tersinkron!');
  } catch (err) { setStatus('Error: ' + err.message); }
});

document.getElementById('newPhotoFile')?.addEventListener('change', (e) => {
  const wrap = document.getElementById('newPhotoPreview');
  if (!wrap) return;
  wrap.innerHTML = '';
  const files = Array.from(e.target.files || []);
  files.slice(0, 8).forEach((file) => {
    const img = document.createElement('img');
    img.src = URL.createObjectURL(file);
    img.alt = file.name;
    img.className = 'w-full aspect-square object-cover object-top rounded-xl border border-roseuxe-200';
    img.onload = () => URL.revokeObjectURL(img.src);
    wrap.appendChild(img);
  });
});

document.getElementById('addGalleryBtn')?.addEventListener('click', async (e) => {
  const input = document.getElementById('newPhotoFile');
  const files = Array.from(input?.files || []);
  const captionBase = document.getElementById('newPhotoCaption')?.value.trim() || 'Momen manis bersama Niaa';
  const takenDate = document.getElementById('newPhotoDate')?.value.trim() || '2026';

  if (files.length === 0) return setStatus('Pilih minimal 1 foto dulu ya.');

  const btn = e.currentTarget;
  const originalText = btn.textContent;
  btn.disabled = true;

  try {
    const maxOrder = galleryCache.reduce(
      (max, item) => Math.max(max, Number.isFinite(item.sort_order) ? item.sort_order : 0),
      0
    );

    const rows = [];
    for (let i = 0; i < files.length; i++) {
      setStatus(`Mengompres & mengunggah (${i + 1}/${files.length})...`);
      const compressed = await compressImageFile(files[i]);
      const url = await uploadMedia('niaa-photos', compressed, 'gallery');
      rows.push({
        image_url: url,
        caption: files.length > 1 ? `${captionBase} #${i + 1}` : captionBase,
        taken_date: takenDate,
        sort_order: maxOrder + i + 1
      });
    }

    const { error } = await sb.from('niaa_gallery').insert(rows);
    if (error) throw error;

    input.value = '';
    document.getElementById('newPhotoPreview').innerHTML = '';
    document.getElementById('newPhotoCaption').value = '';
    await loadGallery();
    setStatus(`${rows.length} foto berhasil ditambahkan ke galeri!`);
  } catch (err) {
    setStatus('Error upload: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
});

const scrollBar = document.getElementById('scrollBar');
window.addEventListener('scroll', () => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const pct = max > 0 ? window.scrollY / max : 0;
  if (scrollBar) scrollBar.style.transform = 'scaleX(' + Math.min(Math.max(pct, 0), 1) + ')';
}, { passive: true });

const revealEls = Array.from(document.querySelectorAll('.reveal'));
revealEls.forEach((el) => el.classList.add('will-reveal'));
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (en.isIntersecting) {
      en.target.classList.add('visible');
      io.unobserve(en.target);
    }
  });
}, { threshold: 0.08 });
revealEls.forEach((el) => io.observe(el));
setTimeout(() => revealEls.forEach((el) => el.classList.add('visible')), 1800);

const canvas = document.getElementById('petalCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;
let w = 0, h = 0, rafId = null, petals = [];

function resize() {
  if (!canvas || !ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  w = window.innerWidth; h = window.innerHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (petals.length === 0) {
    petals = Array.from({ length: 18 }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: 3.5 + Math.random() * 4,
      vy: 0.4 + Math.random() * 0.65, vx: -0.3 + Math.random() * 0.6,
      angle: Math.random() * Math.PI * 2, opacity: 0.18 + Math.random() * 0.22
    }));
  }
}
window.addEventListener('resize', resize);
resize();

function drawPetals() {
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  for (const p of petals) {
    p.y += p.vy; p.x += p.vx + Math.sin(p.angle) * 0.25; p.angle += 0.012;
    if (p.y > h + 12) { p.y = -12; p.x = Math.random() * w; }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    ctx.fillStyle = 'rgba(222, 71, 138, ' + p.opacity + ')';
    ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.58, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  rafId = requestAnimationFrame(drawPetals);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelAnimationFrame(rafId);
  else drawPetals();
});
drawPetals();

(async () => {
  setTimeout(dismissIntro, 950);
  await loadSettings();
  dismissIntro();

  const attempted = await startMusic();
  if (!attempted) bindAutoplayOnFirstInteraction();

  if (!sb) return syncAuthUI(null);
  sb.auth.onAuthStateChange((_event, session) => syncAuthUI(session));
  const { data } = await sb.auth.getSession();
  syncAuthUI(data.session);
})();
