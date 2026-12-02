(function () {
  const $ = id => document.getElementById(id);
  const C = window.CFG || {};
  const KEY = 'midogram_session';
  const BASE = location.origin + location.pathname.replace(/[^/]*$/, '');
  let S = null, ME = null, PROFILE = null, tab = 'home', timer = null;
  let curUser = null, curChat = null, lastSig = '';
  const view = $('view');

  const THEME_KEY = 'midogram_theme';
  const getTheme = () => { try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) { return 'auto'; } };
  const applyTheme = t => {
    const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', dark ? '#000000' : '#ffffff');
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(getTheme()));

  // ---------- keep the installed app on the latest build ----------
  const APP_V = 1;
  (function versionCheck() {
    try {
      fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
        .then(r => r.json()).then(j => {
          if (!j || !j.v) return;
          if (String(j.v) === String(APP_V)) return;
          const u = new URL(location.href);
          if (u.searchParams.get('v') === String(j.v)) return;
          u.searchParams.set('v', String(j.v)); u.searchParams.set('t', Date.now());
          location.replace(u.toString());
        }).catch(() => { });
    } catch (e) { }
  })();

  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (k === 'on') Object.entries(v).forEach(([n, f]) => e.addEventListener(n, f));
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    kids.flat(Infinity).forEach(k => k != null && e.append(k));
    return e;
  }
  const toast = t => { const d = h('div', { class: 'toast', text: t }); document.body.append(d); setTimeout(() => d.remove(), 2800); };
  const save = s => { S = s; s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); };

  // ---------- svg icons ----------
  const P = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20.7C6.4 17 3 13.6 3 9.7 3 7 5 5 7.6 5c1.8 0 3.4 1 4.4 2.6C13 6 14.6 5 16.4 5 19 5 21 7 21 9.7c0 3.9-3.4 7.3-9 11z"/></svg>',
    heartF: '<svg viewBox="0 0 24 24"><path fill="#ed4956" stroke="#ed4956" stroke-width="1.8" d="M12 20.7C6.4 17 3 13.6 3 9.7 3 7 5 5 7.6 5c1.8 0 3.4 1 4.4 2.6C13 6 14.6 5 16.4 5 19 5 21 7 21 9.7c0 3.9-3.4 7.3-9 11z"/></svg>',
    cmt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.8-.3-4-.9L3 21l1.5-5.2A8.5 8.5 0 1 1 21 12z"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-8.5L2 8.8z"/></svg>',
    msg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-8.5L2 8.8z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="7" width="18" height="14" rx="4"/><path d="M8 7l1.5-3h5L16 7"/><circle cx="12" cy="14" r="4"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>',
    img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m4 18 5-5 3 3 4-4 4 4"/></svg>'
  };
  const ic = (n, cls) => { const s = h('span', { class: 'ic' + (cls ? ' ' + cls : '') }); s.innerHTML = P[n]; return s; };

  // ---------- session / api ----------
  async function ensure() {
    if (!S) return false;
    if (S.expires_at && S.expires_at * 1000 > Date.now() + 60000) return true;
    const r = await fetch(C.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: S.refresh_token }) });
    if (!r.ok) { save(null); return false; }
    save(await r.json()); return true;
  }
  async function api(path, opt = {}) {
    await ensure();
    if (!S) { authView(); throw new Error('no session'); }
    const r = await fetch(C.url + path, Object.assign({}, opt, { headers: Object.assign({ apikey: C.key, 'Content-Type': 'application/json' }, { Authorization: 'Bearer ' + S.access_token }, opt.headers || {}) }));
    if (r.status === 401) { save(null); authView(); throw new Error('401'); }
    return r;
  }
  const jget = async p => { const r = await api(p); return r.ok ? r.json() : []; };
  const murl = p => p ? C.url + '/storage/v1/object/public/ig-media/' + p : 'icon-192.png';
  const avatar = (p, cls) => h('img', { class: cls || '', src: p && p.avatar ? murl(p.avatar) : 'icon-192.png', alt: '', loading: 'lazy' });

  const profCache = new Map();
  async function profiles(ids) {
    const need = [...new Set(ids)].filter(x => x && !profCache.has(x));
    if (need.length) {
      const rows = await jget('/rest/v1/ig_profiles?id=in.(' + need.join(',') + ')&select=*');
      rows.forEach(r => profCache.set(r.id, r));
    }
    return ids.map(x => profCache.get(x) || { id: x, username: 'مستخدم', name: '', avatar: '' });
  }
  const p1 = async id => (await profiles([id]))[0];

  function ago(t) {
    const s = (Date.now() - new Date(t).getTime()) / 1000;
    if (s < 60) return 'دلوقتي';
    const m = Math.floor(s / 60); if (m < 60) return m === 1 ? 'من دقيقة' : m === 2 ? 'من دقيقتين' : m <= 10 ? `من ${m} دقايق` : `من ${m} دقيقة`;
    const hh = Math.floor(m / 60); if (hh < 24) return hh === 1 ? 'من ساعة' : hh === 2 ? 'من ساعتين' : hh <= 10 ? `من ${hh} ساعات` : `من ${hh} ساعة`;
    const d = Math.floor(hh / 24); if (d < 7) return d === 1 ? 'امبارح' : d === 2 ? 'من يومين' : d <= 10 ? `من ${d} أيام` : `من ${d} يوم`;
    return new Date(t).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
  }
  function modal(content, mid) {
    const s = h('div', { class: 'sheet' + (mid ? ' mid' : ''), on: { click: e => e.target === s && s.remove() } }, h('div', {}, content));
    document.body.append(s); return s;
  }
  function menu(items) {
    const btns = items.map(([t, f, red]) => h('button', { class: 'opt' + (red ? ' red' : ''), text: t, on: { click: () => { s.remove(); f && f(); } } }));
    btns.push(h('button', { class: 'opt', text: 'إلغاء', on: { click: () => s.remove() } }));
    const s = modal(btns);
    return s;
  }

  // ---------- media ----------
  function pickFile(accept, cb) {
    const i = h('input', { type: 'file', accept, style: 'display:none' });
    document.body.append(i);
    i.onchange = () => { const f = i.files[0]; i.remove(); if (f) cb(f); };
    i.click();
  }
  function compressImage(file, maxDim) {
    return new Promise((res, rej) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width: w, height: hh } = img;
        const sc = Math.min(1, maxDim / Math.max(w, hh));
        w = Math.round(w * sc); hh = Math.round(hh * sc);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
        cv.getContext('2d').drawImage(img, 0, 0, w, hh);
        cv.toBlob(b => b ? res(b) : rej(new Error('compress')), 'image/jpeg', 0.85);
      };
      img.onerror = rej; img.src = url;
    });
  }
  async function upload(blob, path, type) {
    const r = await api('/storage/v1/object/ig-media/' + path, { method: 'POST', headers: { 'Content-Type': type, 'x-upsert': 'true' }, body: blob });
    if (!r.ok) throw new Error('upload failed');
    return path;
  }
  async function prepareMedia(file, maxDim) {
    if (file.type.startsWith('video/')) {
      if (file.size > 60 * 1024 * 1024) { toast('الفيديو كبير قوي (أقصى حاجة ٦٠ ميجا)'); return null; }
      return { blob: file, ext: (file.name.split('.').pop() || 'mp4'), kind: 'video', type: file.type };
    }
    if (!file.type.startsWith('image/')) { toast('اختار صورة أو فيديو'); return null; }
    const blob = await compressImage(file, maxDim || 1600);
    return { blob, ext: 'jpg', kind: 'image', type: 'image/jpeg' };
  }

  // ---------- auth ----------
  function authView() {
    stopPoll();
    const a = $('auth'); a.hidden = false; $('shell').hidden = true; a.textContent = '';
    const msg = h('p', { class: 'msg' });
    const go = h('button', { class: 'btn', text: 'الدخول بحساب جوجل' });
    const codeBtn = h('button', { class: 'btn sec', text: 'عندي كود دخول من المتصفح', on: { click: async () => {
      const c = prompt('اكتب الكود اللي ظهرلك في المتصفح'); if (!c) return;
      const r = await fetch(C.url + '/rest/v1/rpc/chat_login_code_claim', { method: 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: c }) });
      if (!r.ok) return toast('الكود غلط أو انتهت صلاحيته');
      const rt = await r.json();
      if (typeof rt !== 'string' || !rt) return toast('الكود غلط أو انتهت صلاحيته');
      save({ refresh_token: rt, expires_at: 0 }); location.reload();
    } } });
    go.onclick = () => {
      const inApp = !!window.GramNative;
      const red = inApp ? (BASE + 'auth.html') : location.origin + location.pathname;
      const url = C.url + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(red);
      if (inApp && window.GramNative.openGoogle) { window.GramNative.openGoogle(url); return; }
      location.href = url;
    };
    a.append(
      h('img', { class: 'logo', src: 'icon-192.png', alt: '' }),
      h('h2', { text: 'ميدو جرام' }),
      h('p', { class: 'hint', text: 'شيّك صورك ولحظاتك مع صحابك، زي انستجرام بالظبط' }),
      go,
      window.GramNative ? codeBtn : null, msg,
      window.GramNative ? null : h('a', { class: 'btn sec', href: 'https://github.com/mido-nour-tareeq/midogram/releases/latest/download/midogram.apk', text: 'حمّل تطبيق أندرويد' }),
      window.GramNative ? null : h('div', { class: 'warn' }, h('b', { text: 'للآيفون 📱' }), h('div', { text: '١. افتح الموقع في سفاري.' }), h('div', { text: '٢. دوس على زر المشاركة (المربع اللي فيه سهم لفوق).' }), h('div', { text: '٣. اختار «إضافة إلى الشاشة الرئيسية» ثم «إضافة».' })),
      h('div', { class: 'warn', text: 'التسجيل بحساب جوجل بس، عشان نتأكد من الإيميل. مفيش باسورد ومفيش كود SMS. بعد الدخول هتختار اسم مستخدم.' }),
      h('p', { class: 'hint small' }, 'بالدخول إنت موافق على ', h('a', { href: 'privacy.html', target: '_blank', text: 'الخصوصية والقواعد' }))
    );
  }
  function pickSession() {
    const hp = new URLSearchParams((location.hash || '').replace(/^#/, ''));
    const at = hp.get('access_token');
    if (at) {
      const exp = parseInt(hp.get('expires_in') || '3600', 10);
      save({ access_token: at, refresh_token: hp.get('refresh_token'), expires_at: Math.floor(Date.now() / 1000) + exp, token_type: 'bearer' });
      history.replaceState(null, '', location.pathname + location.search);
      return true;
    }
    if (hp.get('error')) { history.replaceState(null, '', location.pathname); toast('مقدرناش ندخلك بجوجل. جرّب تاني.'); }
    return false;
  }

  // ---------- username setup ----------
  function setupView() {
    const a = $('auth'); a.hidden = false; $('shell').hidden = true; a.textContent = '';
    const un = h('input', { placeholder: 'اسم المستخدم (إنجليزي، زي mido.adly)', maxlength: '20' });
    const nm = h('input', { placeholder: 'اسمك (زي ميدو)', maxlength: '40' });
    const msg = h('p', { class: 'msg' });
    const btn = h('button', { class: 'btn', text: 'ابدأ', on: { click: async () => {
      const u = un.value.trim(), n = nm.value.trim();
      if (!/^[a-zA-Z0-9._]{3,20}$/.test(u)) { msg.textContent = 'اسم المستخدم لازم ٣ حروف أو أكتر، إنجليزي وأرقام و . و _ بس'; return; }
      if (!n) { msg.textContent = 'اكتب اسمك'; return; }
      btn.disabled = true;
      const r = await api('/rest/v1/ig_profiles', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ id: ME.id, username: u, name: n }) });
      if (!r.ok) { btn.disabled = false; msg.textContent = (await r.text()).includes('unique') ? 'اسم المستخدم ده متاخد، جرب غيره' : 'حصلت مشكلة، جرب تاني'; return; }
      PROFILE = (await r.json())[0]; profCache.set(ME.id, PROFILE);
      enter();
    } } });
    a.append(h('img', { class: 'logo', src: 'icon-192.png', alt: '' }), h('h2', { text: 'أهلًا بيك في ميدو جرام' }), h('p', { class: 'hint', text: 'اختار اسم مستخدم يظهر لصحابك' }), un, nm, btn, msg);
  }

  // ---------- shell ----------
  function enter() {
    $('auth').hidden = true; $('shell').hidden = false;
    go('home');
    startPoll();
    const m = (location.hash || '').match(/^#p=([0-9a-f-]{36})/i);
    if (m) openPost(m[1]);
  }
  function go(t, arg) {
    tab = t; lastSig = '__force__';
    renderTabbar();
    ({ home: homeView, explore: exploreView, create: createView, activity: activityView, profile: () => profileView(ME.id) })[t]();
    window.scrollTo(0, 0);
  }
  function renderTabbar() {
    const tb = $('tabbar'); tb.textContent = '';
    const b = (icon, t, title) => h('button', { title, on: { click: () => go(t) } }, typeof icon === 'string' ? ic(icon) : icon);
    const av = h('button', { on: { click: () => go('profile') } });
    const avi = avatar(PROFILE || {}, 'avtab' + (tab === 'profile' ? ' on' : '')); av.append(avi);
    tb.append(h('div', { class: 'in' },
      b('home', 'home', 'الرئيسية'), b('search', 'explore', 'استكشاف'), b('plus', 'create', 'بوست جديد'),
      (() => { const x = b('heart', 'activity', 'الإشعارات'); x.classList.add('badge'); return x; })(), av));
  }
  function topbar(...kids) { const t = $('topbar'); t.textContent = ''; t.append(...kids.filter(k => k != null)); }

  function stopPoll() { if (timer) { clearInterval(timer); timer = null; } }
  function startPoll() {
    stopPoll();
    timer = setInterval(() => {
      if (document.hidden) return;
      if (tab === 'home') homeView(true);
      else if (tab === 'activity') activityView(true);
      else if (curChat) chatView(curChat, true);
    }, 25000);
  }

  // ---------- post card ----------
  function postCard(p, profs) {
    const pr = profs[p.user_id] || { username: '...', avatar: '' };
    const likes = (p.ig_likes && p.ig_likes[0] && p.ig_likes[0].count) || 0;
    const cmts = (p.ig_comments && p.ig_comments[0] && p.ig_comments[0].count) || 0;
    const liked = p._liked;
    const likeBtn = h('button', { on: { click: () => toggleLike(p, likeBtn, likeCount) } }, ic(liked ? 'heartF' : 'heart'));
    if (liked) likeBtn.classList.add('liked');
    const likeCount = h('div', { class: 'likes', text: likes > 0 ? `${likes} إعجاب` : '' });
    const media = p.kind === 'video'
      ? h('video', { src: murl(p.media), controls: true, playsinline: true, preload: 'metadata' })
      : h('img', { src: murl(p.media), alt: '', loading: 'lazy' });
    const pop = h('div', { class: 'heartpop' }); pop.innerHTML = P.heartF;
    let lastTap = 0;
    const mwrap = h('div', { class: 'media', on: {
      dblclick: () => { if (!p._liked) toggleLike(p, likeBtn, likeCount); pop.classList.add('show'); setTimeout(() => pop.classList.remove('show'), 700); },
      click: () => { const n = Date.now(); if (n - lastTap < 320 && p.kind !== 'video') { if (!p._liked) toggleLike(p, likeBtn, likeCount); pop.classList.add('show'); setTimeout(() => pop.classList.remove('show'), 700); } lastTap = n; }
    } }, media, pop);
    const card = h('article', { class: 'post' },
      h('div', { class: 'phead' },
        h('img', { src: pr.avatar ? murl(pr.avatar) : 'icon-192.png', alt: '' }),
        h('button', { class: 'un', text: pr.username, on: { click: () => profileView(p.user_id) } }),
        p.user_id === ME.id ? h('button', { class: 'ic sm', on: { click: () => menu([
          ['مسح البوست', async () => { await api('/rest/v1/ig_posts?id=eq.' + p.id, { method: 'DELETE' }); api('/storage/v1/object/ig-media/' + p.media, { method: 'DELETE' }).catch(() => {}); toast('اتمسح'); go(tab); }, true]
        ]) } }, ic('more')) : null),
      mwrap,
      h('div', { class: 'acts' },
        likeBtn,
        h('button', { on: { click: () => openPost(p.id) } }, ic('cmt')),
        h('button', { on: { click: () => { const l = BASE + '#p=' + p.id; (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(() => toast('اللينك اتنسخ')).catch(() => toast(l)); } } }, ic('share'))),
      likeCount,
      p.caption ? h('div', { class: 'cap' }, h('span', { class: 'un', text: pr.username }), p.caption) : null,
      cmts > 0 ? h('button', { class: 'call', text: `عرض كل التعليقات (${cmts})`, on: { click: () => openPost(p.id) } }) : null,
      h('div', { class: 'time', text: ago(p.created_at) }));
    return card;
  }
  async function toggleLike(p, btn, countEl) {
    if (p._liked) {
      p._liked = false; btn.classList.remove('liked'); btn.textContent = ''; btn.append(ic('heart'));
      p._count = Math.max(0, (p._count ?? ((p.ig_likes && p.ig_likes[0] && p.ig_likes[0].count) || 0)) - 1);
      api('/rest/v1/ig_likes?post_id=eq.' + p.id + '&user_id=eq.' + ME.id, { method: 'DELETE' }).catch(() => {});
    } else {
      p._liked = true; btn.classList.add('liked'); btn.textContent = ''; btn.append(ic('heartF'));
      p._count = (p._count ?? ((p.ig_likes && p.ig_likes[0] && p.ig_likes[0].count) || 0)) + 1;
      api('/rest/v1/ig_likes', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ post_id: p.id, user_id: ME.id }) }).catch(() => {});
    }
    countEl.textContent = p._count > 0 ? `${p._count} إعجاب` : '';
  }

  // ---------- home ----------
  async function homeView(quiet) {
    const sig0 = 'home';
    try {
      const fol = await jget('/rest/v1/ig_follows?follower=eq.' + ME.id + '&select=following');
      const ids = fol.map(f => f.following).concat([ME.id]);
      let posts = await jget('/rest/v1/ig_posts?user_id=in.(' + ids.join(',') + ')&select=*,ig_likes(count),ig_comments(count)&order=created_at.desc&limit=30');
      let exploreHint = false;
      if (!posts.length) {
        posts = await jget('/rest/v1/ig_posts?select=*,ig_likes(count),ig_comments(count)&order=created_at.desc&limit=30');
        exploreHint = true;
      }
      const myLikes = posts.length ? await jget('/rest/v1/ig_likes?user_id=eq.' + ME.id + '&post_id=in.(' + posts.map(p => p.id).join(',') + ')&select=post_id') : [];
      const likedSet = new Set(myLikes.map(l => l.post_id));
      posts.forEach(p => p._liked = likedSet.has(p.id));
      const since = new Date(Date.now() - 864e5).toISOString();
      const stories = await jget('/rest/v1/ig_stories?created_at=gte.' + since + '&select=*&order=created_at.desc&limit=100');
      const uids = [...new Set(posts.map(p => p.user_id).concat(stories.map(s => s.user_id)))];
      const profs = {};
      (await profiles(uids)).forEach(pr => profs[pr.id] = pr);
      const sig = sig0 + JSON.stringify([posts.map(p => p.id + ((p.ig_likes[0] || {}).count || 0) + ((p.ig_comments[0] || {}).count || 0)), stories.map(s => s.id), exploreHint]);
      if (quiet && sig === lastSig) return;
      lastSig = sig;
      if (tab !== 'home' && quiet) return;

      topbar(h('div', { class: 'logo-text', text: 'ميدو جرام' }),
        h('button', { on: { click: () => go('activity') } }, ic('heart')),
        h('button', { on: { click: dmsView } }, ic('msg')));
      view.textContent = '';

      // stories
      const seen = new Set(JSON.parse(localStorage.getItem('mg_seen_stories') || '[]'));
      const byUser = new Map();
      stories.forEach(s => { if (!byUser.has(s.user_id)) byUser.set(s.user_id, []); byUser.get(s.user_id).push(s); });
      const srow = h('div', { class: 'stories' });
      const mine = h('button', { class: 'story', on: { click: () => byUser.has(ME.id) ? storyViewer(ME.id, byUser) : addStory() } },
        h('div', { class: 'ring seen' }, h('div', { class: 'add' }, avatar(PROFILE || {}, ''), h('span', { class: 'b', text: '+' }))),
        h('span', { text: 'قصتك' }));
      srow.append(mine);
      [...byUser.keys()].filter(u => u !== ME.id).forEach(u => {
        const pr = profs[u] || { username: '...' };
        const allSeen = byUser.get(u).every(s => seen.has(s.id));
        srow.append(h('button', { class: 'story', on: { click: () => storyViewer(u, byUser) } },
          h('div', { class: 'ring' + (allSeen ? ' seen' : '') }, avatar(pr, '')),
          h('span', { text: pr.username })));
      });
      view.append(srow);
      if (exploreHint) view.append(h('div', { class: 'empty', text: 'لسه مفيش بوستات من اللي بتتابعهم. تابع ناس من الاستكشاف عشان تشوف بوستاتهم هنا 👇' }));
      posts.forEach(p => view.append(postCard(p, profs)));
      if (!posts.length && !exploreHint) view.append(h('div', { class: 'empty', text: 'مفيش بوستات لسه. انزل أول بوست من زرار + تحت!' }));
    } catch (e) { if (!quiet) view.textContent = ''; }
  }

  // ---------- stories ----------
  function addStory() {
    pickFile('image/*,video/*', async f => {
      const m = await prepareMedia(f, 1920); if (!m) return;
      toast('بنرفع القصة...');
      try {
        const path = 'stories/' + ME.id + '/' + Date.now() + '.' + m.ext;
        await upload(m.blob, path, m.type);
        const r = await api('/rest/v1/ig_stories', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: ME.id, media: path, kind: m.kind }) });
        if (!r.ok) throw 0;
        toast('قصتك نزلت ✨'); homeView(true);
      } catch (e) { toast('معرفناش نرفع، جرب تاني'); }
    });
  }
  function storyViewer(uid, byUser) {
    const list = (byUser.get(uid) || []).slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    if (!list.length) return;
    let i = 0, tmr = null;
    const bars = h('div', { class: 'bars' });
    const head = h('div', { class: 'shead' });
    const body = h('div', { class: 'smedia' });
    const close = () => { clearTimeout(tmr); const v = body.querySelector('video'); if (v) v.pause(); w.remove(); homeView(true); };
    const w = h('div', { class: 'sview' }, bars, head, body);
    async function show() {
      clearTimeout(tmr);
      const s = list[i];
      const pr = await p1(s.user_id);
      bars.textContent = ''; list.forEach((_, k) => bars.append(h('i', {}, h('b', { style: k < i ? 'width:100%' : k === i ? 'transition:width 5s linear;width:0' : 'width:0' }))));
      head.textContent = '';
      head.append(avatar(pr, ''), h('span', { class: 'un', text: pr.username }), h('span', { class: 'when', text: ago(s.created_at) }),
        s.user_id === ME.id ? h('button', { class: 'x', text: '🗑', on: { click: async () => { await api('/rest/v1/ig_stories?id=eq.' + s.id, { method: 'DELETE' }); api('/storage/v1/object/ig-media/' + s.media, { method: 'DELETE' }).catch(() => {}); toast('اتمسحت'); close(); } } }) : null,
        h('button', { class: 'x', text: '✕', on: { click: close } }));
      body.textContent = '';
      body.append(h('div', { class: 'tapl', on: { click: () => { if (i > 0) { i--; show(); } } } }), h('div', { class: 'tapr', on: { click: next } }));
      const seen = new Set(JSON.parse(localStorage.getItem('mg_seen_stories') || '[]'));
      seen.add(s.id); try { localStorage.setItem('mg_seen_stories', JSON.stringify([...seen].slice(-500))); } catch (e) { }
      if (s.kind === 'video') {
        const v = h('video', { src: murl(s.media), autoplay: true, playsinline: true });
        v.onended = next; body.append(v);
        const b = bars.children[i] && bars.children[i].firstChild; if (b) { b.style.transition = 'none'; }
        v.onloadedmetadata = () => { const b2 = bars.children[i] && bars.children[i].firstChild; if (b2) { const d = Math.min(v.duration || 5, 30); b2.style.transition = `width ${d}s linear`; requestAnimationFrame(() => b2.style.width = '100%'); } };
      } else {
        body.append(h('img', { src: murl(s.media), alt: '' }));
        const b = bars.children[i] && bars.children[i].firstChild;
        if (b) requestAnimationFrame(() => { b.style.width = '100%'; });
        tmr = setTimeout(next, 5000);
      }
    }
    function next() { if (i < list.length - 1) { i++; show(); } else close(); }
    document.body.append(w); show();
  }

  // ---------- explore ----------
  async function exploreView() {
    topbar(h('div', { class: 'tb-title', text: 'استكشاف' }));
    view.textContent = '';
    const inp = h('input', { placeholder: 'دوّر على ناس...' });
    const res = h('div', { class: 'ures' });
    const grid = h('div', { class: 'grid' });
    view.append(h('div', { class: 'search' }, inp), res, h('div', { class: 'sect-title', text: 'أحدث البوستات' }), grid);
    let deb = null;
    inp.oninput = () => {
      clearTimeout(deb);
      deb = setTimeout(async () => {
        const q = inp.value.trim();
        res.textContent = '';
        if (!q) return;
        const rows = await jget('/rest/v1/ig_profiles?or=(username.ilike.*' + encodeURIComponent(q) + '*,name.ilike.*' + encodeURIComponent(q) + '*)&select=*&limit=20');
        rows.forEach(pr => res.append(userRow(pr)));
      }, 350);
    };
    const posts = await jget('/rest/v1/ig_posts?select=id,media,kind&order=created_at.desc&limit=60');
    posts.forEach(p => grid.append(h('button', { on: { click: () => openPost(p.id) } },
      p.kind === 'video' ? [h('video', { src: murl(p.media), preload: 'metadata', muted: true }), h('span', { class: 'vmark', html: P.play })] : h('img', { src: murl(p.media), alt: '', loading: 'lazy' }))));
    if (!posts.length) grid.append(h('div', { class: 'empty', text: 'مفيش بوستات لسه' }));
  }
  function userRow(pr, extra) {
    return h('button', { class: 'urow', on: { click: () => profileView(pr.id) } },
      avatar(pr, ''), h('div', {}, h('div', { class: 'n', text: pr.username }), h('div', { class: 's', text: pr.name || '' })), extra || null);
  }

  // ---------- create ----------
  function createView() {
    topbar(h('div', { class: 'tb-title', text: 'بوست جديد' }));
    view.textContent = '';
    let media = null;
    const prev = h('div');
    const cap = h('textarea', { placeholder: 'اكتب كابشن...' });
    const share = h('button', { class: 'btn', text: 'شارك', disabled: true, on: { click: async () => {
      if (!media) return;
      share.disabled = true; share.textContent = 'بينزل...';
      try {
        const path = 'posts/' + ME.id + '/' + Date.now() + '.' + media.ext;
        await upload(media.blob, path, media.type);
        const r = await api('/rest/v1/ig_posts', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: ME.id, media: path, kind: media.kind, caption: cap.value.trim() }) });
        if (!r.ok) throw 0;
        toast('البوست نزل 🎉'); go('home');
      } catch (e) { toast('معرفناش ننزل البوست، جرب تاني'); share.disabled = false; share.textContent = 'شارك'; }
    } } });
    const pick = h('button', { class: 'pick', on: { click: () => pickFile('image/*,video/*', async f => {
      const m = await prepareMedia(f, 1600); if (!m) return;
      media = m; prev.textContent = '';
      prev.className = 'prev';
      const url = URL.createObjectURL(m.blob);
      prev.append(m.kind === 'video' ? h('video', { src: url, controls: true, playsinline: true }) : h('img', { src: url, alt: '' }));
      share.disabled = false;
    }) } }, ic('cam'), h('div', { text: 'اختار صورة أو فيديو' }));
    view.append(h('div', { class: 'create' }, pick, prev, cap, share));
  }

  // ---------- activity ----------
  async function activityView(quiet) {
    try {
      const myPosts = await jget('/rest/v1/ig_posts?user_id=eq.' + ME.id + '&select=id&limit=200');
      const pids = myPosts.map(p => p.id);
      let evs = [];
      if (pids.length) {
        const q = 'post_id=in.(' + pids.join(',') + ')&user_id=neq.' + ME.id;
        const [likes, cmts] = await Promise.all([
          jget('/rest/v1/ig_likes?' + q + '&select=post_id,user_id,created_at&order=created_at.desc&limit=40'),
          jget('/rest/v1/ig_comments?' + q + '&select=post_id,user_id,body,created_at&order=created_at.desc&limit=40')]);
        likes.forEach(l => evs.push({ t: 'like', ...l }));
        cmts.forEach(c => evs.push({ t: 'cmt', ...c }));
      }
      const fols = await jget('/rest/v1/ig_follows?following=eq.' + ME.id + '&select=follower,created_at&order=created_at.desc&limit=40');
      fols.forEach(f => evs.push({ t: 'follow', user_id: f.follower, created_at: f.created_at }));
      evs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      evs = evs.slice(0, 50);
      const sig = 'act' + JSON.stringify(evs);
      if (quiet && sig === lastSig) return;
      lastSig = sig; if (tab !== 'activity' && quiet) return;
      topbar(h('div', { class: 'tb-title', text: 'الإشعارات' }));
      view.textContent = '';
      if (!evs.length) { view.append(h('div', { class: 'empty', text: 'مفيش إشعارات لسه.\nلما حد يعملك لايك أو تعليق أو يتابعك هتلاقيه هنا.' })); return; }
      const profs = {}; (await profiles(evs.map(e => e.user_id))).forEach(p => profs[p.id] = p);
      const postIds = [...new Set(evs.filter(e => e.post_id).map(e => e.post_id))];
      const postRows = postIds.length ? await jget('/rest/v1/ig_posts?id=in.(' + postIds.join(',') + ')&select=id,media,kind') : [];
      const pmap = {}; postRows.forEach(p => pmap[p.id] = p);
      evs.forEach(e => {
        const pr = profs[e.user_id] || { username: 'مستخدم' };
        const txt = e.t === 'like' ? 'عمل لايك للبوست بتاعك ❤️' : e.t === 'cmt' ? 'علّق: ' + (e.body || '').slice(0, 60) : 'بدأ يتابعك ✨';
        view.append(h('button', { class: 'arow', on: { click: () => e.t === 'follow' ? profileView(e.user_id) : openPost(e.post_id) } },
          avatar(pr, 'av'), h('div', { class: 't' }, h('b', { text: pr.username + ' ' }), txt, h('div', { class: 'when', text: ago(e.created_at) })),
          e.post_id && pmap[e.post_id] ? h('img', { class: 'thumb', src: murl(pmap[e.post_id].media), alt: '' }) : null));
      });
    } catch (e) { }
  }

  // ---------- profile ----------
  async function profileView(uid) {
    tab = 'profile'; renderTabbar();
    view.textContent = ''; view.append(h('div', { class: 'spin' }));
    try {
      const pr = await p1(uid);
      const isMe = uid === ME.id;
      const [posts, frs, fing] = await Promise.all([
        jget('/rest/v1/ig_posts?user_id=eq.' + uid + '&select=id,media,kind&order=created_at.desc&limit=90'),
        jget('/rest/v1/ig_follows?following=eq.' + uid + '&select=follower'),
        jget('/rest/v1/ig_follows?follower=eq.' + uid + '&select=following')]);
      const following = !isMe && frs.some(f => f.follower === ME.id);
      topbar(isMe ? h('div', { class: 'tb-title', text: pr.username }) : h('button', { class: 'ic', on: { click: () => go('home') } }, ic('back')), isMe ? null : h('div', { class: 'tb-title', text: pr.username }));
      view.textContent = '';
      const stat = (n, l, f) => h('button', { style: 'background:none', on: { click: f } }, h('b', { text: n }), h('span', { text: l }));
      const editBtn = h('button', { class: 'btn sec', text: 'تعديل الملف', on: { click: editProfile } });
      const setBtn = h('button', { class: 'btn sec', text: '⚙️', on: { click: settingsSheet } });
      const folBtn = h('button', { class: 'btn' + (following ? ' following' : ''), text: following ? 'بتتابعه' : 'تابِع', on: { click: async () => {
        if (following) await api('/rest/v1/ig_follows?follower=eq.' + ME.id + '&following=eq.' + uid, { method: 'DELETE' });
        else await api('/rest/v1/ig_follows', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ follower: ME.id, following: uid }) });
        profileView(uid);
      } } });
      const msgBtn = h('button', { class: 'btn sec', text: 'رسالة', on: { click: () => chatView(uid) } });
      view.append(
        h('div', { class: 'pf-head' },
          avatar(pr, 'pav'),
          h('div', { class: 'pf-stats' },
            stat(posts.length, 'بوست'),
            stat(frs.length, 'متابِع', () => followList(uid, 'followers')),
            stat(fing.length, 'بيتابع', () => followList(uid, 'following')))),
        h('div', { class: 'pf-bio' }, h('div', { class: 'n', text: pr.name || '' }), pr.bio ? h('div', { class: 'b', text: pr.bio }) : null),
        h('div', { class: 'pf-acts' }, isMe ? [editBtn, setBtn] : [folBtn, msgBtn]));
      const grid = h('div', { class: 'grid' });
      posts.forEach(p => grid.append(h('button', { on: { click: () => openPost(p.id) } },
        p.kind === 'video' ? [h('video', { src: murl(p.media), preload: 'metadata', muted: true }), h('span', { class: 'vmark', html: P.play })] : h('img', { src: murl(p.media), alt: '', loading: 'lazy' }))));
      view.append(grid);
      if (!posts.length) view.append(h('div', { class: 'empty', text: isMe ? 'مفيش بوستات لسه. نزل أول بوست من زرار + !' : 'مفيش بوستات لسه' }));
    } catch (e) { view.textContent = ''; view.append(h('div', { class: 'empty', text: 'حصلت مشكلة في التحميل' })); }
  }
  async function followList(uid, kind) {
    const rows = kind === 'followers'
      ? await jget('/rest/v1/ig_follows?following=eq.' + uid + '&select=follower')
      : await jget('/rest/v1/ig_follows?follower=eq.' + uid + '&select=following');
    const ids = rows.map(r => r.follower || r.following);
    const profs = await profiles(ids);
    const box = h('div', { class: 'frm' }, h('h3', { text: kind === 'followers' ? 'المتابِعين' : 'بيتابع' }));
    if (!profs.length) box.append(h('p', { class: 'hint center', text: 'مفيش حد هنا لسه' }));
    profs.forEach(pr => box.append(userRow(pr)));
    modal(box, true);
  }
  function editProfile() {
    const nm = h('input', { value: PROFILE.name || '', maxlength: '40' });
    const bi = h('textarea', { maxlength: '150' }); bi.value = PROFILE.bio || '';
    const msg = h('p', { class: 'msg' });
    const avBtn = h('button', { class: 'btn ghost', text: 'غيّر الصورة الشخصية', on: { click: () => pickFile('image/*', async f => {
      const m = await prepareMedia(f, 400); if (!m) return;
      try {
        const path = 'avatars/' + ME.id + '.jpg';
        await upload(m.blob, path, m.type);
        const r = await api('/rest/v1/ig_profiles?id=eq.' + ME.id, { method: 'PATCH', body: JSON.stringify({ avatar: path }) });
        if (!r.ok) throw 0;
        PROFILE.avatar = path + '?t=' + Date.now(); profCache.set(ME.id, PROFILE);
        toast('الصورة اتغيرت ✅');
      } catch (e) { toast('معرفناش نرفع الصورة'); }
    }) } });
    const saveB = h('button', { class: 'btn', text: 'احفظ', on: { click: async () => {
      saveB.disabled = true;
      const r = await api('/rest/v1/ig_profiles?id=eq.' + ME.id, { method: 'PATCH', body: JSON.stringify({ name: nm.value.trim(), bio: bi.value.trim() }) });
      saveB.disabled = false;
      if (!r.ok) { msg.textContent = 'حصلت مشكلة، جرب تاني'; return; }
      PROFILE.name = nm.value.trim(); PROFILE.bio = bi.value.trim(); profCache.set(ME.id, PROFILE);
      sh.remove(); profileView(ME.id); toast('اتحفظ ✅');
    } } });
    const sh = modal(h('div', { class: 'frm' }, h('h3', { text: 'تعديل الملف' }), h('label', { text: 'الاسم' }), nm, h('label', { text: 'البايو' }), bi, avBtn, saveB, msg), true);
  }
  function settingsSheet() {
    menu([
      ['الوضع: فاتح', () => { localStorage.setItem(THEME_KEY, 'light'); applyTheme('light'); }],
      ['الوضع: غامق', () => { localStorage.setItem(THEME_KEY, 'dark'); applyTheme('dark'); }],
      ['الوضع: تلقائي', () => { localStorage.setItem(THEME_KEY, 'auto'); applyTheme('auto'); }],
      ['تسجيل الخروج', () => { save(null); location.reload(); }, true]
    ]);
  }

  // ---------- post detail ----------
  async function openPost(pid) {
    view.textContent = ''; view.append(h('div', { class: 'spin' }));
    tab = 'post';
    try {
      const rows = await jget('/rest/v1/ig_posts?id=eq.' + pid + '&select=*,ig_likes(count),ig_comments(count)');
      if (!rows.length) { view.textContent = ''; view.append(h('div', { class: 'empty', text: 'البوست مش موجود' })); return; }
      const p = rows[0];
      const mine = await jget('/rest/v1/ig_likes?post_id=eq.' + pid + '&user_id=eq.' + ME.id + '&select=post_id');
      p._liked = mine.length > 0;
      const pr = await p1(p.user_id);
      const cmts = await jget('/rest/v1/ig_comments?post_id=eq.' + pid + '&select=*&order=created_at.asc&limit=100');
      const cprofs = {}; (await profiles(cmts.map(c => c.user_id))).forEach(x => cprofs[x.id] = x);
      topbar(h('button', { class: 'ic', on: { click: () => go('home') } }, ic('back')), h('div', { class: 'tb-title', text: 'البوست' }));
      view.textContent = '';
      const profs = {}; profs[p.user_id] = pr;
      view.append(postCard(p, profs));
      const list = h('div', {});
      const renderCmts = () => {
        list.textContent = '';
        cmts.forEach(c => {
          const cp = cprofs[c.user_id] || { username: 'مستخدم' };
          list.append(h('div', { class: 'crow' }, avatar(cp, ''),
            h('div', { class: 'cb' }, h('span', { class: 'un', text: cp.username }), c.body, h('span', { class: 'when', text: ago(c.created_at) })),
            c.user_id === ME.id ? h('button', { class: 'del', text: 'مسح', on: { click: async () => { await api('/rest/v1/ig_comments?id=eq.' + c.id, { method: 'DELETE' }); const i = cmts.indexOf(c); if (i >= 0) cmts.splice(i, 1); renderCmts(); } } }) : null));
        });
        if (!cmts.length) list.append(h('div', { class: 'empty', text: 'مفيش تعليقات لسه. كون أول واحد يعلّق!' }));
      };
      renderCmts();
      const inp = h('input', { placeholder: 'ضيف تعليق...', maxlength: '300' });
      const send = async () => {
        const b = inp.value.trim(); if (!b) return;
        inp.value = '';
        const r = await api('/rest/v1/ig_comments', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ post_id: pid, user_id: ME.id, body: b }) });
        if (r.ok) { const row = (await r.json())[0]; cmts.push(row); cprofs[ME.id] = PROFILE; renderCmts(); }
        else toast('التعليق منزلش، جرب تاني');
      };
      inp.onkeydown = e => { if (e.key === 'Enter') send(); };
      view.append(list, h('div', { class: 'cadd' }, inp, h('button', { text: 'انشر', on: { click: send } })));
    } catch (e) { view.textContent = ''; }
  }

  // ---------- messages ----------
  async function dmsView() {
    tab = 'dms'; curChat = null;
    topbar(h('button', { class: 'ic', on: { click: () => go('home') } }, ic('back')), h('div', { class: 'tb-title', text: 'الرسايل' }));
    view.textContent = ''; view.append(h('div', { class: 'spin' }));
    const msgs = await jget('/rest/v1/ig_messages?or=(sender.eq.' + ME.id + ',recipient.eq.' + ME.id + ')&select=*&order=created_at.desc&limit=300');
    view.textContent = '';
    const conv = new Map();
    msgs.forEach(m => {
      const other = m.sender === ME.id ? m.recipient : m.sender;
      if (!conv.has(other)) conv.set(other, { last: m, unread: 0 });
      if (m.recipient === ME.id && !m.read_at) conv.get(other).unread++;
    });
    if (!conv.size) view.append(h('div', { class: 'empty', text: 'مفيش رسايل لسه.\nافتح بروفايل أي حد ودوس «رسالة».' }));
    const profs = {}; (await profiles([...conv.keys()])).forEach(p => profs[p.id] = p);
    [...conv.entries()].forEach(([uid, c]) => {
      const pr = profs[uid] || { username: 'مستخدم', name: '' };
      const snip = c.last.media ? '📷 صورة' : (c.last.body || '').slice(0, 40);
      view.append(h('button', { class: 'mrow', on: { click: () => chatView(uid) } },
        avatar(pr, ''), h('div', { class: 'b' }, h('div', { class: 'n', text: pr.name || pr.username }), h('div', { class: 's', text: (c.last.sender === ME.id ? 'إنت: ' : '') + snip })),
        c.unread ? h('span', { class: 'udot' }) : null));
    });
  }
  async function chatView(uid, quiet) {
    curChat = uid;
    const pr = await p1(uid);
    const msgs = await jget('/rest/v1/ig_messages?or=(and(sender.eq.' + ME.id + ',recipient.eq.' + uid + '),and(sender.eq.' + uid + ',recipient.eq.' + ME.id + '))&select=*&order=created_at.asc&limit=200');
    const sig = 'chat' + uid + msgs.length + (msgs.length ? msgs[msgs.length - 1].id : '');
    if (quiet && sig === lastSig) return;
    lastSig = sig;
    if (msgs.some(m => m.recipient === ME.id && !m.read_at))
      api('/rest/v1/ig_messages?sender=eq.' + uid + '&recipient=eq.' + ME.id + '&read_at=is.null', { method: 'PATCH', body: JSON.stringify({ read_at: new Date().toISOString() }) }).catch(() => {});
    topbar(h('button', { class: 'ic', on: { click: dmsView } }, ic('back')), h('div', { class: 'tb-title', text: pr.name || pr.username }));
    view.textContent = '';
    const list = h('div', { class: 'cmsgs' });
    msgs.forEach(m => {
      const b = h('div', { class: 'bub ' + (m.sender === ME.id ? 'me' : 'them') },
        m.media ? h('img', { src: murl(m.media), alt: '' }) : null,
        m.body ? m.body : null,
        h('span', { class: 'wt', text: ago(m.created_at) }));
      list.append(b);
    });
    const inp = h('input', { placeholder: 'اكتب رسالة...', maxlength: '500' });
    const send = async () => {
      const b = inp.value.trim(); if (!b) return;
      inp.value = '';
      const r = await api('/rest/v1/ig_messages', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sender: ME.id, recipient: uid, body: b }) });
      if (r.ok) chatView(uid, true); else toast('الرسالة متبعتتش');
    };
    inp.onkeydown = e => { if (e.key === 'Enter') send(); };
    const imgB = h('button', { class: 'ic sm', on: { click: () => pickFile('image/*', async f => {
      const m = await prepareMedia(f, 1280); if (!m) return;
      const path = 'dms/' + ME.id + '/' + Date.now() + '.' + m.ext;
      try {
        await upload(m.blob, path, m.type);
        await api('/rest/v1/ig_messages', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sender: ME.id, recipient: uid, media: path }) });
        chatView(uid, true);
      } catch (e) { toast('الصورة متبعتتش'); }
    }) } }, ic('img'));
    view.append(h('div', { class: 'chat' }, list, h('div', { class: 'csend' }, h('div', { class: 'box' }, inp, imgB), h('button', { class: 'snd', text: 'ابعت', on: { click: send } }))));
    if (!quiet) setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 50);
  }

  // ---------- boot ----------
  async function boot() {
    applyTheme(getTheme());
    pickSession();
    try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { S = null; }
    if (!S) { authView(); return; }
    if (!(await ensure())) { authView(); return; }
    try {
      const r = await api('/auth/v1/user');
      if (!r.ok) { authView(); return; }
      ME = await r.json();
    } catch (e) { authView(); return; }
    const rows = await jget('/rest/v1/ig_profiles?id=eq.' + ME.id + '&select=*');
    PROFILE = rows[0] || null;
    if (!PROFILE) { setupView(); return; }
    profCache.set(ME.id, PROFILE);
    enter();
  }
  if ('serviceWorker' in navigator && !window.GramNative) navigator.serviceWorker.register('sw.js').catch(() => { });
  boot();
})();
