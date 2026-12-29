/* Planner fora do Claude (iPhone e site): guarda tudo no aparelho, abre sem internet e troca mudanças com a planilha quando há conexão. */
if (!window.claude) (() => {
  const BD = 'planner', ls = { g(k, p) { try { const v = localStorage.getItem('cel-' + k); return v == null ? p : JSON.parse(v); } catch { return p; } }, s(k, v) { try { localStorage.setItem('cel-' + k, JSON.stringify(v)); return true; } catch { return false; } } };
  let base = {}, srv = [], fila = [], D = {}, bd = null, anda = false, denovo = false, t = 0, carregou = false, erro = '', ult = ls.g('ult', 0); const subs = [];
  const junta = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) { if (!a[k] || typeof a[k] !== 'object' || Array.isArray(a[k])) a[k] = {}; junta(a[k], b[k]); } else a[k] = b[k]; } return a; };
  const cl = o => JSON.parse(JSON.stringify(o));
  const abre = () => new Promise((ok, no) => { const r = indexedDB.open(BD, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const le = k => new Promise((ok, no) => { const r = bd.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const grava = o => new Promise((ok, no) => { const x = bd.transaction('kv', 'readwrite'), s = x.objectStore('kv'); for (const k in o) s.put(o[k], k); x.oncomplete = ok; x.onerror = x.onabort = () => no(x.error); });
  const monta = () => { D = {}; for (const p in base) if (base[p].d) D[p] = cl(base[p].d); for (const o of srv.concat(fila)) D[o.p] = junta(D[o.p] || {}, cl(o.d)); };
  const foto = c => ({ docs: Object.keys(D).filter(p => p.startsWith(c + '/')).map(p => ({ id: p.split('/')[1], exists: true, data: () => D[p] })), metadata: { fromCache: false } });
  const avisa = c => setTimeout(() => subs.filter(s => !c || s.c === c).forEach(s => s.n(foto(s.c))), 0);
  const par = () => ls.g('par', null), id = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  // uma célula da planilha guarda até 50 mil letras: mudanças grandes vão em pedaços
  function pedacos(p, d) { if (JSON.stringify(d).length < 4e4 || !d.rows) return [d]; const r = [], { rows, ...resto } = d; let a = {}, n = 0; if (Object.keys(resto).length) r.push(resto); for (const k in rows) { const z = JSON.stringify(rows[k]).length + 40; if (n + z > 38000) { r.push({ rows: a }); a = {}; n = 0; } a[k] = rows[k]; n += z; } if (Object.keys(a).length) r.push({ rows: a }); return r; }
  async function muda(p, d) { for (const x of pedacos(p, cl(d))) fila.push({ id: id(), p, d: x, em: Date.now() }); await grava({ fila }); D[p] = junta(D[p] || {}, cl(d)); avisa(p.split('/')[0]); marca(1500); }
  const db = { doc: p => ({ set: d => muda(p, d), update: d => muda(p, d), async delete() { throw { code: 'unsupported' }; } }), collection: c => ({ onSnapshot(n) { subs.push({ c, n }); if (carregou) setTimeout(() => n(foto(c)), 0); } }) };
  const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const downloads = { async save({ filename, data }) { const b = data instanceof Blob ? data : new Blob([data], { type: 'application/json' }), f = new File([b], filename, { type: b.type || 'application/octet-stream' }); if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (x) { throw { code: x.name === 'AbortError' ? 'declined' : 'erro' }; } } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); } };
  async function sincroniza() {
    const P = par(); if (!P || !carregou) return false; if (anda) { denovo = true; return false; } clearTimeout(t); if (navigator.onLine === false) { pinta(); return false; }
    anda = true; pinta(); const vai = fila.slice(0, 40), vers = Object.fromEntries(Object.entries(base).map(([p, q]) => [p, q.v])); let ok = false;
    try {
      const c = new AbortController(), lim = setTimeout(() => c.abort(), 45000), r = await fetch(P.u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ chave: P.c, vers, ops: vai }), redirect: 'follow', signal: c.signal }), j = await r.json(); clearTimeout(lim); if (j.erro) throw { message: j.erro };
      const nb = { ...base }; for (const x of j.docs || []) nb[x.p] = { v: x.v, d: JSON.parse(x.j) }; if (j.todos) for (const p in nb) if (!j.todos.includes(p)) delete nb[p];
      const foi = new Set(vai.map(o => o.id)), antes = JSON.stringify([srv, vai.length]); base = nb; srv = j.ops || []; fila = fila.filter(o => !foi.has(o.id)); ult = Date.now(); erro = ''; ls.s('ult', ult); await grava({ base, srv, fila }); if ((j.docs || []).length || antes !== JSON.stringify([srv, 0])) { monta(); avisa(); } ok = true;
    } catch (x) { erro = navigator.onLine === false ? '' : x?.name === 'AbortError' ? 'A planilha demorou para responder.' : x instanceof TypeError ? '' : x?.message || 'Não consegui atualizar.'; }
    anda = false; pinta(); if (denovo || ok && fila.length) { denovo = false; marca(1500); } return ok;
  }
  function marca(ms) { clearTimeout(t); t = setTimeout(sincroniza, ms); }
  const quando = () => { if (!ult) return 'nunca'; const d = new Date(ult), h = new Date(), hr = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === h.toDateString() ? 'às ' + hr : 'em ' + d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ', ' + hr; };
  const texto = () => { const n = fila.length, p = n ? ` · ${n} para enviar` : ''; if (anda) return 'Atualizando…'; if (erro) return 'Sem atualizar' + p; if (navigator.onLine === false) return `Sem internet · dados ${ult ? 'de ' + quando().replace(/^às /, 'hoje, ').replace(/^em /, '') : ''}${p}`; return ult ? `Atualizado ${quando()}${p}` : ''; };
  const pinta = () => window.CEL.mudou?.();
  function pareia(h) { try { const j = JSON.parse(atob(h.trim().replace(/^.*parear-/, '').replace(/-/g, '+').replace(/_/g, '/'))); if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(j.u) || !j.c) return false; const a = par(); if (a?.u !== j.u || a?.c !== j.c) ls.s('par', { u: j.u, c: j.c }); return true; } catch { return false; } }
  async function sai() { base = {}; srv = []; fila = []; D = {}; try { await grava({ base, srv, fila }); } catch { } ['par', 'ult'].forEach(k => { try { localStorage.removeItem('cel-' + k); } catch { } }); location.hash = ''; location.reload(); }
  window.CEL = { texto, pareia, par, sincroniza, sai, standalone, erro: () => erro, fila: () => fila.length, ult: () => ult, vazio: () => !Object.keys(base).length };
  window.claude = { use: async n => n === 'db' ? (await pronto, par() ? db : null) : n === 'downloads' ? downloads : null };
  if (location.hash.startsWith('#parear-')) window.CEL.codigo = pareia(location.hash) ? 'ok' : 'ruim';
  const pronto = (async () => { try { bd = await abre(); base = await le('base') || {}; srv = await le('srv') || []; fila = await le('fila') || []; } catch { erro = 'Este navegador não deixa guardar os dados no aparelho.'; } monta(); if (par() && !Object.keys(base).length) { carregou = true; await sincroniza(); } carregou = true; avisa(); if (par()) marca(200); })();
  addEventListener('online', () => marca(200)); addEventListener('offline', pinta); document.addEventListener('visibilitychange', () => { if (!document.hidden) marca(300); else if (fila.length) sincroniza(); }); setInterval(() => { if (!document.hidden) marca(0); }, 180000);
  try { navigator.storage?.persist?.(); } catch { }
  /* versão nova do app: procura ao abrir e ao voltar para ele, e troca sozinha quando ninguém está digitando */
  if ('serviceWorker' in navigator && isSecureContext) {
    const sw = navigator.serviceWorker, tinha = !!sw.controller; let nova = false, ult = Date.now();
    const troca = () => { if (nova && !document.querySelector('dialog[open]') && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) { nova = false; location.reload(); } };
    sw.addEventListener('controllerchange', () => { if (tinha) { nova = true; troca(); setInterval(troca, 4000); } });
    sw.register('sw.js', { updateViaCache: 'none' }).then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ult > 6e4) { ult = Date.now(); r.update().catch(() => { }); } })).catch(() => { });
  }
})();
