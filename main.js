
fetch('data.json')
  .then(r => { if (!r.ok) throw new Error('data.json could not be loaded (' + r.status + ')'); return r.text(); })
  .then(text => {
    try { return JSON.parse(text); }
    catch (err) {   // a typing slip in data.json: say roughly where
      const at = +((/position (\d+)/.exec(err.message) || [])[1]);
      const line = at >= 0 ? text.slice(0, at).split('\n').length : null;
      throw new Error('data.json has a mistake' + (line ? ' near line ' + line : '') + ': ' + err.message);
    }
  })
  .then(build)
  .catch(err => {
    console.error(err);
    const main = document.getElementById('top');
    if (main) main.insertAdjacentHTML('afterbegin', '<p class="none" role="alert">Some content could not load. Please try again later.</p>');
  });

function build(DATA){
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const rich = s => esc(s).replace(/\*([^*]+)\*/g, '<i>$1</i>');
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  /* ---------- about ---------- */
  // Biographies live in "about" in the data block: "long", "medium" and "short", each a list of paragraphs.
  const bio = document.getElementById('bio'), bioSwitch = document.getElementById('bioSwitch');
  const BIOS = Array.isArray(DATA.about) ? {long: DATA.about} : DATA.about;
  function showBio(len){
    const ps = BIOS[len] || [];
    bio.innerHTML = '';
    const two = len === 'long' && ps.length > 2;
    bio.classList.toggle('single', !two);
    const half = two ? Math.ceil(ps.length / 2) : ps.length;
    [ps.slice(0, half), ps.slice(half)].filter(p => p.length).forEach(part => {
      const col = el('div'); part.forEach(p => col.appendChild(el('p', null, p))); bio.appendChild(col);
    });
    bioSwitch.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.len === len)));
    // word count is worked out from the text; the updated date comes from "aboutUpdated" in the data block
    const words = ps.join(' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
    const updated = (DATA.aboutUpdated || {})[len];
    document.getElementById('bioMeta').textContent = `${words} words${updated ? ' · Updated ' + updated : ''}`;
  }
  // hide any length that has no text yet
  bioSwitch.querySelectorAll('button').forEach(b => {
    if (!(BIOS[b.dataset.len] || []).length) { b.hidden = true; if (b.previousElementSibling) b.previousElementSibling.hidden = true; }
    b.addEventListener('click', () => showBio(b.dataset.len));
  });
  if ([...bioSwitch.querySelectorAll('button')].filter(b => !b.hidden).length < 2) bioSwitch.hidden = true;
  // opens on the medium biography (falls back to long, then short, if medium is empty)
  showBio(['medium', 'long', 'short'].find(k => (BIOS[k] || []).length) || 'medium');

  /* ---------- videos ----------
     "videos" in the data block: up to three {url, piece, performer, concert}.
     url can be any YouTube or Vimeo link (watch, share or embed). Players load only when clicked. */
  // Media links can be pasted in whatever form the site gives you: a normal share link,
  // an embed link, or the whole <iframe …> embed code. This turns any of them into a player address.
  function embedSrc(raw){
    let u = String(raw || '').trim();
    const code = /src=["']([^"']+)["']/i.exec(u); if (code) u = code[1].replace(/&amp;/g, '&');
    let m;
    if ((m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(u))) return `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0`;
    if ((m = /vimeo\.com\/(?:video\/)?(\d+)(?:\/(\w+))?/.exec(u))) {   // keeps the private code of unlisted videos
      const h = m[2] || (/[?&]h=(\w+)/.exec(u) || [])[1];
      return `https://player.vimeo.com/video/${m[1]}${h ? '?h=' + h : ''}`;
    }
    if ((m = /open\.spotify\.com\/(?:intl-\w+\/)?(?:embed\/)?(track|album|playlist|episode)\/(\w+)/.exec(u))) return `https://open.spotify.com/embed/${m[1]}/${m[2]}`;
    if (/^https?:\/\/(?:www\.|m\.)?soundcloud\.com\//.test(u))
      return `https://w.soundcloud.com/player/?url=${encodeURIComponent(u.split('?')[0])}&color=%230d9488&auto_play=false&hide_related=true&show_comments=false&show_user=false&show_reposts=false&show_teaser=false`;
    return u;   // Bandcamp and anything else: used as given (Bandcamp needs its embed code; see notes in the data block)
  }
  function videoEmbed(url){
    url = embedSrc(url);
    let m;
    if ((m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(url || '')))
      return {src: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&rel=0`, thumb: `https://img.youtube.com/vi/${m[1]}/hqdefault.jpg`, name: 'YouTube'};
    if ((m = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url || '')))
      return {src: `https://player.vimeo.com/video/${m[1]}?autoplay=1`, thumb: '', name: 'Vimeo'};
    return null;
  }
  const vGrid = document.getElementById('vGrid');
  const VIDEOS = (DATA.videos || []).slice(0, 3);
  if (!VIDEOS.length) document.getElementById('videos').hidden = true;
  VIDEOS.forEach(v => {
    const item = el('figure', 'v-item'); item.style.margin = '0';
    const frame = el('div', 'v-frame'); const emb = videoEmbed(v.url);
    if (emb){
      { const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; frame.appendChild(img); setCover(img, v.url, v.cover); }
      const b = el('button', 'v-play', `<span>Play · ${emb.name}</span>`); b.type = 'button';
      b.setAttribute('aria-label', `Play ${v.piece || 'video'} on ${emb.name}`);
      b.addEventListener('click', () => {
        const f = document.createElement('iframe'); f.src = emb.src; f.title = v.piece || 'Video';
        f.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media'; f.allowFullscreen = true;
        frame.innerHTML = ''; frame.appendChild(f);
      });
      frame.appendChild(b);
    } else frame.appendChild(el('div', 'v-empty', 'Video to come'));
    const cap = el('figcaption', 'v-cap');
    cap.innerHTML = `<span class="piece">${rich(v.piece || '')}</span>${v.performer ? `<span class="perf">${rich(v.performer)}</span>` : ''}${v.concert ? `<span class="conc">${rich(v.concert)}</span>` : ''}`;
    item.append(frame, cap); vGrid.appendChild(item);
  });

  /* ---------- press ---------- */
  // Each quote: {"quote": "…", "source": "Publication", "author": "optional", "date": "optional", "work": "optional work title", "link": "optional https://…"}
  const quotes = DATA.press || [];
  const pressEl = document.getElementById('press'), pBtn = pressEl.querySelector('.p-btn'), pBody = document.getElementById('press-body');
  if (!quotes.length) pressEl.hidden = true;
  document.getElementById('pressCount').textContent = quotes.length;
  quotes.forEach(q => {
    const li = el('li');
    const bits = [q.author, q.date].filter(Boolean).map(esc).join(', ');
    li.innerHTML = `<blockquote>${rich(q.quote)}</blockquote><div class="cite">— <b>${esc(q.source || '')}</b>${bits ? ', ' + bits : ''}${q.work ? ` · on <i>${esc(q.work)}</i>` : ''}${q.link ? ` <a class="ext" href="${esc(q.link)}" target="_blank" rel="noopener">Read ↗</a>` : ''}</div>`;
    document.getElementById('quotes').appendChild(li);
  });
  pBtn.addEventListener('click', () => {
    const open = !pressEl.classList.contains('open');
    pBtn.setAttribute('aria-expanded', String(open)); pressEl.classList.toggle('open', open); slide(pBody, open);
  });

  /* ---------- players (load on request: no third-party requests until a visitor asks) ---------- */
  function sourceOf(src){
    if (src.includes('soundcloud')) return 'SoundCloud';
    if (src.includes('spotify')) return 'Spotify';
    if (src.includes('bandcamp')) return 'Bandcamp';
    if (src.includes('youtube')) return 'YouTube';
    return 'Recording';
  }
  function heightOf(src){
    if (src.includes('youtube')) return null;
    if (src.includes('spotify')) return src.includes('/album/') ? 352 : 152;
    if (src.includes('bandcamp')) return 470;
    return src.includes('playlists') ? 300 : 166;
  }
  // Cover images: "covers" in the data block maps a recording's ID to its image.
  // YouTube thumbnails are found automatically; SoundCloud and Spotify covers are looked up
  // automatically if missing; Bandcamp covers need adding by hand.
  function coverKey(src){
    let m;
    if ((m = /api\.soundcloud\.com\/(tracks|playlists)\/(?:soundcloud:(?:tracks|playlists):)?(\d+)/.exec(decodeURIComponent(decodeURIComponent(src || ''))))) return `soundcloud:${m[1] === 'playlists' ? 'playlist:' : ''}${m[2]}`;
    if ((m = /w\.soundcloud\.com\/player\/\?url=([^&]+)/.exec(src || ''))) return `soundcloud-url:${decodeURIComponent(m[1])}`;
    if ((m = /spotify\.com\/embed\/(track|album|playlist|episode)\/(\w+)/.exec(src || ''))) return `spotify:${m[2]}`;
    if ((m = /vimeo\.com\/(?:video\/)?(\d+)/.exec(src || ''))) return `vimeo:${m[1]}`;
    if ((m = /bandcamp\.com\/EmbeddedPlayer\/album=(\d+)/.exec(src || ''))) return `bandcamp:${m[1]}`;
    if ((m = /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=)|youtu\.be\/)([\w-]{11})/.exec(src || ''))) return `youtube:${m[1]}`;
    return '';
  }
  // Cover image, in this order: a "cover" you gave for that item; the "covers" list (keyed by an ID or by
  // the exact link you pasted); YouTube's own thumbnail; or a lookup on SoundCloud, Spotify or Vimeo.
  // Bandcamp can't be looked up, so give Bandcamp items a "cover".
  function setCover(img, raw, own){
    const src = embedSrc(raw), key = coverKey(src), covers = DATA.covers || {};
    const known = own || covers[key] || covers[String(raw || '').trim()];
    img.onerror = () => img.remove();
    if (known) { img.src = known; return; }
    if (key.startsWith('youtube:')) { img.src = `https://img.youtube.com/vi/${key.slice(8)}/hqdefault.jpg`; return; }
    let page = '';
    if (key.startsWith('soundcloud-url:')) page = `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(key.slice(15))}`;
    else if (key.startsWith('soundcloud:')) { const p = key.split(':'); page = `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(`https://api.soundcloud.com/${p.length === 3 ? 'playlists' : 'tracks'}/${p[p.length - 1]}`)}`; }
    else if (key.startsWith('spotify:')) { const kind = (/\/embed\/(\w+)\//.exec(src) || [, 'track'])[1]; page = `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${kind}/${key.slice(8)}`)}`; }
    else if (key.startsWith('vimeo:')) page = `https://vimeo.com/api/oembed.json?width=640&url=${encodeURIComponent(`https://vimeo.com/${key.slice(6)}`)}`;
    if (!page) { img.remove(); return; }
    fetch(page).then(r => r.json()).then(j => { if (j.thumbnail_url) img.src = j.thumbnail_url; else img.remove(); }).catch(() => img.remove());
  }

  function player(m){
    const raw = typeof m === 'string' ? m : (m && m.url) || '', own = typeof m === 'object' && m ? m.cover : '';
    const src = embedSrc(raw);
    const box = el('div', 'player');
    const slot = el('div', 'slot');
    const art = document.createElement('img'); art.className = 'art'; art.alt = ''; art.loading = 'lazy'; slot.appendChild(art); setCover(art, raw, own);
    slot.appendChild(el('span', 'src', 'Recording · ' + sourceOf(src)));
    const b = el('button', 'btn', 'Load player'); b.type = 'button';
    slot.appendChild(b); box.appendChild(slot);
    b.addEventListener('click', () => {
      const f = document.createElement('iframe');
      f.src = src; f.loading = 'lazy'; f.title = sourceOf(src) + ' player';
      f.allow = 'autoplay; encrypted-media; clipboard-write; picture-in-picture';
      const h = heightOf(src); if (h) f.height = h; else f.style.aspectRatio = '16/9';
      slot.replaceWith(f);
      const out = el('a', 'out', 'Open player in a new tab ↗'); out.href = src; out.target = '_blank'; out.rel = 'noopener';
      box.appendChild(out);
    });
    return box;
  }

  /* ---------- work ---------- */
  const CATS = [['all','all'],['large','large ensemble'],['fiveplus','5+ players'],['twotofive','2–5 players'],['solo','solo'],['vocal','vocal'],['electronics','electronics'],['stage','stage']];
  function detail(rows){
    const d = el('dl', 'detail');
    rows.forEach(([k, vals]) => {
      d.appendChild(el('dt', null, esc(k)));
      const dd = el('dd'); vals.forEach(v => dd.appendChild(el('span', null, rich(v)))); d.appendChild(dd);
    });
    return d;
  }
  function textBlock(t){
    const q = /^['‘“]/.test(t);
    return el('p', 'w-text' + (q ? ' quote' : ''), rich(t));
  }
  // Scores: every work has a "score" field (a version can have its own too):
  //   "score": "https://…/score.pdf"   → a "Score ↗" link to that page
  //   "score": "yes"                  → "Score available on request", linking to Contact
  //   "score": "no" (or left out)     → nothing shown
  // Score and parts as separate links: "score": [{"url": "https://…", "text": "Score"}, {"url": "https://…", "text": "Parts"}]
  function scoreLine(sc){
    const v = typeof sc === 'string' ? sc.trim() : sc;
    if (v === true || (typeof v === 'string' && v.toLowerCase() === 'yes')) {
      const p = el('p', 'w-score'); p.innerHTML = '<a class="ext req" href="#contact">Score available on request →</a>'; return p;
    }
    const list = [].concat(v || []).map(x => typeof x === 'string' ? {url: x} : x)
      .filter(x => x && typeof x.url === 'string' && /^(https?:|#|\/|\.)|\.pdf$/i.test(x.url.trim()));
    if (!list.length) return null;   // "no", false, "" or missing
    const p = el('p', 'w-score');
    p.innerHTML = list.map(x => `<a class="ext" href="${esc(x.url.trim())}" target="_blank" rel="noopener">${esc(x.text || 'Score')} ↗</a>`).join('');
    return p;
  }
  const rows = new Map();
  function workRow(w){
    const li = el('li', 'work' + (w.status === 'progress' ? ' progress' : ''));
    li.id = w.id; li.dataset.cats = w.cats.join(' ');
    const bid = w.id + '-body';
    const btn = el('button', 'w-btn');
    btn.type = 'button'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', bid);
    btn.innerHTML = `<span class="w-year">${esc(w.year)}</span><span class="w-titles"><span class="w-title">${esc(w.title)}</span><span class="w-scoring">${esc(w.scoring)}</span></span><span class="w-tog" aria-hidden="true">+</span>`;
    const body = el('div', 'w-body'); body.id = bid;
    const wrap = el('div', 'w-anim'); wrap.hidden = true; wrap.appendChild(body);
    li.append(btn, wrap);
    // the details are built the first time the work is opened, not when the page loads
    li._build = () => { li._build = null; fillWork(w, body); linkNames(body); };
    btn.addEventListener('click', () => { const opening = !li.classList.contains('open'); if (opening) closeOthers(li); setOpen(li, opening); });
    rows.set(w.id, li);
    return li;
  }
  function fillWork(w, body){
    if (w.detail.length) body.appendChild(detail(w.detail));
    w.text.forEach(t => body.appendChild(textBlock(t)));
    (w.versions || []).forEach(v => {
      const box = el('div', 'version'); box.appendChild(el('h4', null, esc(v.label)));
      if (v.detail.length) box.appendChild(detail(v.detail));
      v.text.forEach(t => box.appendChild(textBlock(t)));
      { const sl = scoreLine(v.score); if (sl) box.appendChild(sl); }
      body.appendChild(box);
    });
    { const sl = scoreLine(w.score); if (sl) body.appendChild(sl); }
    w.media.forEach(src => body.appendChild(player(src)));
  }
  function closeOthers(keep){
    document.querySelectorAll('.work.open').forEach(o => { if (o !== keep) setOpen(o, false); });
  }
  // Slide a panel open or closed (the original site's accordion motion)
  function slide(panel, open){
    if (panel._end) { panel.removeEventListener('transitionend', panel._end); panel._end = null; }
    const done = () => { panel.classList.remove('anim'); panel.style.height = ''; panel.style.opacity = ''; if (!open) panel.hidden = true; };
    if (reduce) { panel.hidden = !open; return; }
    if (open) {
      panel.hidden = false; const h = panel.scrollHeight;
      panel.style.height = '0px'; panel.style.opacity = '0'; panel.offsetHeight;
      panel.classList.add('anim'); panel.style.height = h + 'px'; panel.style.opacity = '1';
    } else {
      if (panel.hidden) return;
      panel.style.height = panel.scrollHeight + 'px'; panel.offsetHeight;
      panel.classList.add('anim'); panel.style.height = '0px'; panel.style.opacity = '0';
    }
    panel._end = e => { if (e.target === panel && e.propertyName === 'height') { panel.removeEventListener('transitionend', panel._end); panel._end = null; done(); } };
    panel.addEventListener('transitionend', panel._end);
    setTimeout(() => { if (panel._end) { panel.removeEventListener('transitionend', panel._end); panel._end = null; done(); } }, 500);
  }
  function setOpen(li, open){
    const wrap = li.querySelector('.w-anim'), btn = li.querySelector('.w-btn');
    if (li.classList.contains('open') === open) return;
    if (open && li._build) li._build();
    btn.setAttribute('aria-expanded', String(open)); li.classList.toggle('open', open);
    slide(wrap, open);
  }
  const prog = DATA.works.filter(w => w.status === 'progress'), done = DATA.works.filter(w => w.status !== 'progress');
  const progList = document.getElementById('progList'), doneList = document.getElementById('doneList');
  prog.forEach(w => progList.appendChild(workRow(w)));
  done.forEach(w => doneList.appendChild(workRow(w)));
  document.getElementById('progCount').textContent = prog.length;
  const doneCount = document.getElementById('doneCount');
  doneCount.textContent = done.length;

  const fbox = document.getElementById('filters');
  CATS.forEach(([key, label], i) => {
    const count = key === 'all' ? done.length : done.filter(w => w.cats.includes(key)).length;
    const b = el('button', 'chip', `${esc(label)}<span class="n">${count}</span>`);
    b.type = 'button'; b.id = 'filter-' + key; b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
    b.addEventListener('click', () => {
      fbox.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      let shown = 0;
      doneList.querySelectorAll('.work').forEach(li => {
        const on = key === 'all' || li.dataset.cats.split(' ').includes(key);
        li.hidden = !on; if (on) shown++;
      });
      doneCount.textContent = key === 'all' ? done.length : `${shown} of ${done.length}`;
    });
    fbox.appendChild(b);
  });

  /* ---------- listen ---------- */
  const discs = document.getElementById('discs');
  DATA.albums.forEach(a => {
    const card = el('article', 'disc');
    const cover = el('div', 'cover');
    const img = document.createElement('img'); img.alt = a.title + ' cover'; img.loading = 'lazy'; cover.appendChild(img); setCover(img, a.src, a.cover);
    const b = el('button', 'btn solid play', 'Play'); b.type = 'button'; b.setAttribute('aria-label', 'Play ' + a.title);
    cover.appendChild(b);
    b.addEventListener('click', () => {
      const f = document.createElement('iframe'); f.src = embedSrc(a.src); f.title = a.title + ' player'; f.loading = 'lazy';
      cover.appendChild(f); b.remove();
    });
    card.appendChild(cover);
    card.appendChild(el('h3', null, esc(a.title)));
    const m = el('div', 'meta');
    m.innerHTML = `<i>${esc(a.track)}</i>${a.performer ? `<span>${esc(a.performer)}</span>` : ''}<span class="label">${esc(a.label)}</span>`;
    card.appendChild(m);
    discs.appendChild(card);
  });

  /* ---------- calendar ---------- */
  // Links on any calendar entry (Upcoming or Past):
  //   one link:    "link": "https://…"  shows just ↗  (+ optional "linkText": "Tickets" to show "Tickets ↗")
  //   several:     "links": [{"url": "https://…", "text": "Festival"}, {"url": "https://…", "text": "Tickets"}]
  // Links to other websites open in a new tab with ↗; links to "#work-…" open that work on this page.
  function ext(e){
    const list = [...(e.link ? [{url: e.link, text: e.linkText}] : []), ...(e.links || [])].filter(l => l && l.url);
    if (!list.length) return '';
    return '<span class="ext-row">' + list.map(l => {
      const inside = l.url.startsWith('#');
      const arrow = inside ? '→' : '↗';
      // no "text" given: just the arrow (with a hidden label for screen readers and a hover tooltip)
      return l.text
        ? `<a class="ext" href="${esc(l.url)}"${inside ? '' : ' target="_blank" rel="noopener"'}>${esc(l.text)} ${arrow}</a>`
        : `<a class="ext arrow" href="${esc(l.url)}"${inside ? '' : ' target="_blank" rel="noopener"'} title="More info" aria-label="More info">${arrow}</a>`;
    }).join('') + '</span>';
  }
  const fpify = h => h.replace(/\[FP\]/g, '<span class="fp">FP</span>');
  const up = document.getElementById('upcoming');
  // Dates are dd.mm.yy. Events that run over several days (residencies, festivals, workshops)
  // add "end": "29.05.26". Add "kind": "talk" / "residency" / "workshop" etc. for a small tag.
  const today0 = (() => { const n = new Date(); n.setHours(0,0,0,0); return n; })();
  function parseDate(s){
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec((s || '').trim()); if (!m) return null;
    return new Date(m[3].length === 2 ? 2000 + +m[3] : +m[3], m[2] - 1, +m[1]);
  }
  const endOf = u => parseDate(u.end) || parseDate(u.date);
  const kindTag = e => e.kind ? `<span class="kind">${esc(e.kind)}</span>` : '';
  // the small line under the date: the end of a range, otherwise the time
  const subline = u => u.end ? `until ${esc(u.end)}` : esc(u.time || 'time TBC');
  // "In 42 days" before it starts, "Now on" during a range, nothing once it is over
  function countdown(u){
    const s = parseDate(u.date); if (!s) return '';
    const n = Math.round((s - today0) / 86400000);
    if (n < 0) return endOf(u) >= today0 ? 'Now on' : '';
    return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
  }
  // Upcoming entries drop off once their (end) date has passed; "date TBC" entries stay.
  const UPCOMING = (DATA.upcoming || []).filter(u => { const d = endOf(u); return !d || d >= today0; })
    .sort((a, b) => (parseDate(a.date) || Infinity) - (parseDate(b.date) || Infinity));  // soonest first, TBC last
  if (!UPCOMING.length) up.appendChild(el('div', 'none', 'No upcoming events'));
  UPCOMING.forEach(u => {
    const r = el('div', 'up');
    r.innerHTML = `<div><div class="date">${esc(u.date)}</div><div class="time">${subline(u)}</div></div><div>${u.concert ? `<div class="concert">${kindTag(u)}${esc(u.concert)}</div>` : ''}<div class="what">${u.concert ? '' : kindTag(u)}${u.work || ''}${u.premiere ? ' <span class="fp">FP</span>' : ''}</div><div class="where">${[u.ensemble, u.venue].filter(Boolean).join(' · ')}${ext(u)}</div></div><div class="when">${countdown(u)}</div>`;
    up.appendChild(r);
  });
  const heroUp = document.getElementById('heroUp');
  if (!UPCOMING.length) heroUp.appendChild(el('li', 'none', 'No upcoming events'));
  UPCOMING.forEach(u => {
    const venue = (u.venue || '').replace(/\s*·\s*composer.*$/i, '');
    heroUp.appendChild(el('li', null, `<span class="d">${esc(u.date)}<span class="time">${subline(u)}</span></span><span>${kindTag(u)}${u.concert ? `<span class="concert">${esc(u.concert)}</span>` : ''}${u.work || ''}${u.premiere ? ' <span class="fp">FP</span>' : ''}${venue ? `<span class="where"> — ${esc(venue)}</span>` : ''}${ext(u)}</span><span class="when">${countdown(u)}</span>`));
  });
  // Upcoming entries whose (end) date has passed move into Past automatically, written as
  // "piece" — performer @ concert, venue | role   (or: concert/event name @ venue | role)
  // Turns an entry written in the Upcoming style (work / concert / ensemble / venue) into one Past line:
  // "piece" — performer @ concert, venue | role   (or: event name @ venue | role)
  function pastLine(u){
    const work = !u.work ? '' : u.work.includes('</a>') ? u.work.replace(/>([^<]*)<\/a>/, '>"$1"</a>') : `"${esc(u.work)}"`;
    const head = work || (u.concert ? esc(u.concert) : '');
    const parts = (u.venue || '').split(/\s*·\s*/).filter(Boolean);
    const role = parts.length > 1 ? parts.pop() : '';
    const where = [work && u.concert ? esc(u.concert) : '', esc(parts.join(' · '))].filter(Boolean).join(', ');
    return `${head}${u.premiere ? ' [FP]' : ''}${u.ensemble ? ` — <i>${esc(u.ensemble)}</i>` : ''}${where ? `${head ? ' @ ' : ''}${where}` : ''}${role ? ` | ${esc(role)}` : ''}`;
  }
  // Upcoming entries whose (end) date has passed move into Past automatically.
  (DATA.upcoming || []).filter(u => { const d = endOf(u); return d && d < today0; }).forEach(u => {
    const html = pastLine(u);
    const year = String(parseDate(u.date).getFullYear());
    let blk = DATA.past.find(y => y.year === year);
    if (!blk) { blk = {year, entries: []}; DATA.past.push(blk); DATA.past.sort((a, b) => parseInt(b.year) - parseInt(a.year)); }
    blk.entries.push({date: u.date, end: u.end, kind: u.kind, html, link: u.link, linkText: u.linkText, links: u.links});
    blk.entries.sort((a, b) => (parseDate(b.date) || 0) - (parseDate(a.date) || 0));
  });
  const years = document.getElementById('years'), more = document.getElementById('readMore');
  const VISIBLE = 2;
  // Past entries can be written with "html", or in the same style as Upcoming (work, concert, ensemble, venue).
  // Each year is kept newest-first, so new entries can go anywhere in their year.
  DATA.past.forEach(y => y.entries.sort((a, b) => (parseDate(b.date) || 0) - (parseDate(a.date) || 0)));
  DATA.past.forEach((y, i) => {
    const blk = el('div', 'yr-block'); if (i >= VISIBLE) { blk.hidden = true; blk.dataset.extra = '1'; }
    blk.appendChild(el('h3', null, esc(y.year)));
    const ul = el('ul', 'events');
    y.entries.forEach(e => ul.appendChild(el('li', null, `${e.end ? `<span class="d range" tabindex="0" aria-label="${esc(e.date)} to ${esc(e.end)}">${esc(e.date)}<span class="to" aria-hidden="true">–${esc(e.end)}</span></span>` : `<span class="d">${esc(e.date)}</span>`}<span>${kindTag(e)}${fpify(e.html || pastLine(e))}${ext(e)}</span>`)));
    blk.appendChild(ul); years.appendChild(blk);
  });
  if (DATA.past.length <= VISIBLE) more.hidden = true;
  more.addEventListener('click', () => {
    const open = more.getAttribute('aria-expanded') !== 'true';
    years.querySelectorAll('[data-extra]').forEach(b => b.hidden = !open);
    more.setAttribute('aria-expanded', String(open)); more.textContent = open ? 'Read less' : 'Read more';
  });

  /* ---------- ensemble & performer links ----------
     Edit the "links" list at the top of the data block: "Name as it appears": "https://…".
     Every matching name in Work and Calendar becomes a link (case doesn't matter). */
  const LINKS = Object.entries(DATA.links || {}).filter(([k, v]) => k && v).sort((a, b) => b[0].length - a[0].length);
  // the search pattern and name→address list are made once and reused for every section
  const LINK_RE = LINKS.length ? new RegExp('(' + LINKS.map(([k]) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi') : null;
  const LINK_URL = new Map(LINKS.map(([k, v]) => [k.toLowerCase(), v]));
  const urlFor = s => LINK_URL.get(s.toLowerCase());
  function linkNames(root){
    if (!LINK_RE) return;
    const re = LINK_RE;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => n.parentElement.closest('a, button, .w-btn') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(n => {
      re.lastIndex = 0; if (!re.test(n.nodeValue)) return;
      const frag = document.createDocumentFragment(); let last = 0; re.lastIndex = 0; let m;
      while ((m = re.exec(n.nodeValue))){
        frag.append(n.nodeValue.slice(last, m.index));
        const a = document.createElement('a'); a.className = 'who'; a.href = urlFor(m[0]); a.target = '_blank'; a.rel = 'noopener';
        a.textContent = m[0]; frag.append(a); last = re.lastIndex;
      }
      frag.append(n.nodeValue.slice(last)); n.replaceWith(frag);
    });
  }
  /* ---------- cv ----------
     "cv" in the data block: optional "pdf" link, and "sections", each with a title and
     entries {date, text, note}. Give entries in the same year the same date; it prints once.
     Wrap work titles in *asterisks*. */
  const CV = DATA.cv || {sections: []};
  if (CV.pdf) { const a = el('a', 'cv-pdf', 'Download CV (PDF) ↗'); a.href = CV.pdf; a.target = '_blank'; a.rel = 'noopener'; document.getElementById('cvPdf').appendChild(a); }
  const cvGroups = document.getElementById('cvGroups');
  const workByTitle = new Map(DATA.works.map(w => [w.title.toLowerCase(), w.id]));
  CV.sections.forEach(s => {
    const g = el('div', 'cv-group'); g.appendChild(el('h3', null, esc(s.title)));
    const ul = el('ul', 'cv-list');
    // the year is printed once; following entries with the same year leave the column blank
    let prev = null;
    s.entries.forEach(e => {
      const same = e.date && e.date === prev; prev = e.date;
      ul.appendChild(el('li', same ? null : 'new', `<span class="d">${same ? '' : esc(e.date || '')}</span><span>${rich(e.text)}${e.note ? `<span class="note">${rich(e.note)}</span>` : ''}</span>`));
    });
    g.appendChild(ul); cvGroups.appendChild(g);
  });
  // work titles in the CV link to the work
  cvGroups.querySelectorAll('i').forEach(i => {
    const id = workByTitle.get(i.textContent.trim().toLowerCase()); if (!id) return;
    const a = document.createElement('a'); a.href = '#' + id; i.replaceWith(a); a.appendChild(i);
  });

  ['upcoming', 'heroUp', 'years', 'cvGroups', 'vGrid'].forEach(id => linkNames(document.getElementById(id)));

  /* links to works open them */
  function openWork(id, scroll){
    const li = rows.get(id); if (!li) return false;
    if (li.hidden) document.getElementById('filter-all').click();
    closeOthers(li); setOpen(li, true);
    if (scroll) li.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'start'});
    li.classList.add('flash'); setTimeout(() => li.classList.remove('flash'), 1400);
    return true;
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#work-"]'); if (!a) return;
    if (openWork(a.getAttribute('href').slice(1), true)) e.preventDefault();
  });
  if (location.hash.startsWith('#work-')) openWork(location.hash.slice(1), true);

  /* nav state */
  const navLinks = [...document.querySelectorAll('nav a')];
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) navLinks.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id));
  }), {rootMargin: '-40% 0px -55% 0px'});
  ['about','work','listen','calendar','cv','contact'].forEach(id => io.observe(document.getElementById(id)));

  /* "Score available on request" scrolls to Contact, then the footer flashes green */
  document.addEventListener('click', e => {
    if (!e.target.closest('a.req')) return;
    const foot = document.getElementById('contact');
    let fired = false;
    const flash = () => { if (fired) return; fired = true; foot.classList.remove('flash'); foot.offsetWidth; foot.classList.add('flash'); setTimeout(() => foot.classList.remove('flash'), 1600); };
    if ('onscrollend' in window && !reduce) { addEventListener('scrollend', flash, {once: true}); setTimeout(flash, 1200); }
    else setTimeout(flash, reduce ? 0 : 600);
  });

  /* contact */
  document.getElementById('yr').textContent = new Date().getFullYear();
  document.getElementById('copy').addEventListener('click', e => {
    const btn = e.currentTarget, addr = ['james-layton', 'outlook.com'].join('@');
    const done = m => { btn.textContent = m; setTimeout(() => btn.textContent = 'Copy address', 1800); };
    const fallback = () => { const em = document.getElementById('email'); em.textContent = addr;
      const r = document.createRange(); r.selectNodeContents(em); const s = getSelection(); s.removeAllRanges(); s.addRange(r); done('Selected'); };
    try { navigator.clipboard.writeText(addr).then(() => done('Copied'), fallback); } catch (err) { fallback(); }
  });
}
