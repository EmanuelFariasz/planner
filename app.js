{
const { MES, MESES, FAT, TR, AP, p2, r2 } = Core;
const $ = s => document.querySelector(s), app = $('#app'), pop = $('#pop'), menu = $('#menu');
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const SIM = { '': 'R$', USD: 'US$', EUR: '€' }, MOEDAS = [['', 'Real (R$)'], ['USD', 'Dólar (US$)'], ['EUR', 'Euro (€)']], sb = m => SIM[m || ''] || m;
const rs = (n, m) => (n < 0 ? '-' : '') + sb(m) + ' ' + nf.format(Math.abs(n || 0)), rs0 = (n, m) => (Math.round(n) < 0 ? '-' : '') + sb(m) + ' ' + nf0.format(Math.abs(Math.round(n || 0)));
const md = k => Core.moedaDe(S.contas[k]), mdc = k => Core.moedaDe(S.cartoes[k]);
const pc = n => nf.format(n * 100).replace(/,(\d)\d$/, ',$1') + '%';
const br = d => d ? d.split('-').reverse().join('/') : '', hoje = () => { const t = new Date(); return Core.iso(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
const cl = o => JSON.parse(JSON.stringify(o));
const ls = { g(k) { try { return localStorage.getItem('pf-' + k); } catch { return null; } }, s(k, v) { try { localStorage.setItem('pf-' + k, v); } catch { } } };
const novoId = (p, i = 0) => p + Date.now().toString(36) + i.toString(36) + Math.random().toString(36).slice(2, 5);

/* ================= dados ================= */
const S = { docs: {}, lan: [], cre: [], cfg: {}, cats: {}, contas: {}, cartoes: {}, orc: {}, regras: {}, metas: {}, carteira: {}, inv: {}, div: {}, imps: {}, hist: new Map() };
let db = null, mcp = null, assets = null, downloads = null;
const pend = {}, voo = {}, existe = new Set(), falha = {}, tempo = {};
function junta(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) { if (!a[k] || typeof a[k] !== 'object' || Array.isArray(a[k])) a[k] = {}; junta(a[k], b[k]); } else a[k] = b[k]; } return a; }
const semNulo = o => { if (Array.isArray(o)) return o; if (o && typeof o === 'object') { const r = {}; for (const k in o) if (o[k] !== null && o[k] !== undefined) r[k] = semNulo(o[k]); return r; } return o; };
function W(path, patch) {
  S.docs[path] = junta(S.docs[path] || {}, cl(patch));
  pend[path] = junta(pend[path] || {}, cl(patch));
  estado(); clearTimeout(tempo[path]); tempo[path] = setTimeout(() => envia(path), 350); suja();
}
async function envia(path) {
  if (voo[path] || !pend[path] || !db) return;
  const p = voo[path] = pend[path]; delete pend[path]; estado();
  try {
    if (existe.has(path)) await db.doc(path).update(p); else { await db.doc(path).set(semNulo(S.docs[path])); existe.add(path); }
    delete voo[path]; delete falha[path]; mudou();
  } catch (x) {
    delete voo[path]; pend[path] = junta(cl(p), pend[path] || {});
    falha[path] = (falha[path] || 0) + 1;
    if (falha[path] < 6 && ['unavailable', 'resource_exhausted'].includes(x && x.code)) tempo[path] = setTimeout(() => envia(path), 800 * 2 ** falha[path] + Math.random() * 500);
    else falha[path] = 99;
  }
  estado(); if (pend[path] && falha[path] !== 99 && !falha[path]) envia(path);
}
function estado() {
  const el = $('#estado'), f = Object.values(falha).some(x => x === 99), n = Object.keys(pend).length + Object.keys(voo).length;
  el.innerHTML = f ? 'Não consegui salvar. <button class="lk" data-a="tentar" style="color:#fff">Tentar de novo</button>' : window.CEL ? CEL.texto() : n ? 'Salvando…' : db ? 'Tudo salvo' : '';
}
function deriva() {
  const D = S.docs, b = n => D['base/' + n] || {};
  const vivos = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v));
  S.cfg = { ...b('geral'), nomes: vivos(b('nomes').m) }; S.cats = vivos(b('categorias').list); S.contas = vivos(b('contas').list); S.cartoes = vivos(b('cartoes').list);
  S.regras = vivos(b('regras').m); S.metas = vivos(b('metas').list); S.carteira = vivos(b('carteira').list); S.inv = b('invmes').m || {}; S.div = vivos(b('dividas').list); S.imps = vivos(b('imports').list);
  S.orc = {}; S.lan = []; S.cre = [];
  for (const p in D) {
    if (p.startsWith('orc/')) S.orc[p.slice(4)] = D[p];
    const t = p.startsWith('lanc/') ? S.lan : p.startsWith('cred/') ? S.cre : null;
    if (t) for (const i in D[p].rows || {}) { const r = D[p].rows[i]; if (r && r.d && r.v) t.push({ ...r, _i: i, _p: p }); }
  }
  const ord = (a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : (a.o || 0) - (b.o || 0);
  S.lan.sort(ord); S.cre.sort((a, b) => a.v < b.v ? 1 : a.v > b.v ? -1 : ord(a, b));
  S.lan.forEach(r => { r._m = md(r.c); r._n = undefined; }); S.cre.forEach(r => { r._m = mdc(r.c); });
  Core.reembolsos(S); S.custo = Core.custos(S);
  S.moedas = MOEDAS.map(x => x[0]).filter(m => !m || [S.contas, S.cartoes].some(o => Object.values(o).some(c => Core.moedaDe(c) === m)) || Object.values(S.carteira).some(a => Core.moedaDe(a) === m));
  S.hist = Core.historico(S.lan, S.cre, S.regras, S.cfg); S.hist.cats = S.cats; S.hist.pistas = vivos(b('pistas').m);
}
let rq = 0; const PEQ = matchMedia('(max-width:620px)'); PEQ.addEventListener('change', () => tela());
function suja() { window.Nuvem?.marca(); if (rq) return; rq = 1; Promise.resolve().then(() => { rq = 0; deriva(); tela(); }); }
const tipoDe = r => r._p.startsWith('lanc/') ? 'lan' : 'cre';
function poeLinha(r, patch) {
  const t = r._p.split('/')[0], campo = t === 'lanc' ? 'd' : 'v', nd = (patch[campo] || r[campo]).slice(0, 7), np = t + '/' + nd;
  if (np !== r._p) { const full = {}; for (const k in r) if (k[0] !== '_') full[k] = r[k]; W(r._p, { rows: { [r._i]: null } }); W(np, { rows: { [r._i]: semNulo({ ...full, ...patch }) } }); }
  else W(r._p, { rows: { [r._i]: patch } });
}
const criaLinha = (t, r, id) => W((t === 'lan' ? 'lanc/' + r.d : 'cred/' + r.v).slice(0, 12), { rows: { [id || novoId('n')]: semNulo(r) } });
const apagaLinha = r => W(r._p, { rows: { [r._i]: null } });
const acha = (t, i) => S[t].find(r => r._i === i);
const RT = { c: '🤝 Reembolso', k: '🤝 Reembolso', n: '🤝 Reembolso', p: '↪️ Só passou por mim' };
const cat = k => S.cats[k], catN = k => k ? (k[0] === '@' ? RT[k[1]] : cat(k) ? cat(k).nome : 'Categoria removida') : 'Sem categoria';
/* '@n' e '@p' são escolhas do menu que não viram categoria: marcam o Pix como reembolso ou repasse */
const pat = (k, r) => ({ ...(k && k[0] === '@' ? { k: null, rt: k[1], rl: null, rk: null } : { k: k || null, ...(r?.rt ? { rt: null, rl: null, rk: null } : {}) }), ...vPago(k, r) });
/* pagamento de fatura no extrato leva o vencimento da fatura; se deixar de ser pagamento, volta para o dia dele */
const vPago = (k, r) => { if (!r?._p?.startsWith('lanc/') || r.p !== 'D' || !r.s) return {}; if (k === FAT) { const v = Core.vencPago(S, r); return v ? { v } : {}; } return r.k === FAT ? { v: r.d } : {}; };
const listaCat = p => Object.entries(S.cats).filter(([, c]) => c.tipo === p || c.tipo === 'N').sort((a, b) => a[1].ord - b[1].ord);
const ordena = o => Object.entries(o).sort((a, b) => (a[1].ord || 0) - (b[1].ord || 0));

/* ================= peças de tela ================= */
function toast(msg, acao, fn, seg = 7) {
  const d = document.createElement('div'); d.textContent = msg;
  if (acao) { const b = document.createElement('button'); b.textContent = acao; b.onclick = () => { d.remove(); fn(); }; d.append(b); }
  (pop.open ? pop : document.body).append($('#toast')); $('#toast').append(d); setTimeout(() => d.remove(), seg * 1000); while ($('#toast').children.length > 3) $('#toast').firstChild.remove();
}
let popFn = null;
function abre(titulo, corpo, pe, { lg, fn } = {}) {
  document.body.append($('#toast'), menu); popFn = fn || null; pop.className = lg ? 'lg' : '';
  pop.innerHTML = `<div class="ph"><h2 id="pt">${titulo}</h2><button class="ic" data-a="fecha" aria-label="Fechar">✕</button></div><div class="pb">${corpo}</div>${pe ? `<div class="pf">${pe}</div>` : ''}`;
  pop.setAttribute('aria-labelledby', 'pt'); if (!pop.open) pop.showModal(); pop.scrollTop = 0;
}
const fecha = () => { popFn = null; if (pop.open) pop.close(); };
function confirma(titulo, texto, ok, fn) { abre(titulo, `<p style="margin:0">${texto}</p>`, `<button class="bt c" data-a="fecha">Cancelar</button><button class="bt p" data-a="okc">${ok}</button>`); A.okc = () => { fecha(); fn(); }; }
function escolhe(alvo, itens, fn, { busca, extra } = {}) {
  const host = pop.open ? pop : document.body; host.append(menu);
  const desenha = q => { const f = Core.limpo(q || ''); let g = ''; return itens.filter(i => !f || Core.limpo(i.n).includes(f)).map(i => (i.g !== g && i.g ? `<small>${e(g = i.g)}</small>` : '') + `<button data-v="${e(i.v)}">${e(i.n)}</button>`).join('') + (extra ? `<small></small><button data-v="+">${extra}</button>` : ''); };
  menu.innerHTML = (busca ? '<input id="mq" placeholder="Buscar" aria-label="Buscar">' : '') + `<div>${desenha()}</div>`; menu.hidden = false;
  const r = alvo.getBoundingClientRect(), w = Math.min(270, innerWidth - 16); menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  const h = Math.min(340, menu.scrollHeight + 12); menu.style.top = (r.bottom + h > innerHeight && r.top > innerHeight - r.bottom ? Math.max(8, r.top - h - 4) : Math.min(r.bottom + 4, innerHeight - 120)) + 'px'; menu.style.maxHeight = Math.max(160, Math.min(340, innerHeight - parseFloat(menu.style.top) - 8)) + 'px';
  menu.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; some(); alvo.focus?.(); fn(b.dataset.v); };
  if (busca) { const q = $('#mq'); q.oninput = () => menu.lastElementChild.innerHTML = desenha(q.value); q.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); menu.querySelector('[data-v]')?.click(); } }; q.focus({ preventScroll: true }); } else menu.querySelector('button')?.focus({ preventScroll: true });
}
const some = () => { menu.hidden = true; menu.innerHTML = ''; };
const opts = (l, v, vazio) => (vazio !== undefined ? `<option value="">${vazio}</option>` : '') + l.map(([k, n]) => `<option value="${e(k)}"${String(k) === String(v ?? '') ? ' selected' : ''}>${e(n)}</option>`).join('');
const campo = (id, rot, attrs, cls = '') => `<label class="c ${cls}">${rot}<input id="${id}" ${attrs}></label>`;
const selec = (id, rot, o, cls = '') => `<label class="c ${cls}">${rot}<select class="cx" id="${id}">${o}</select></label>`;
const val = id => $('#' + id)?.value.trim() ?? '', din = id => Core.num(val(id));
const erro = m => { let x = pop.querySelector('.err'); if (!x) { x = document.createElement('div'); x.className = 'av err'; x.setAttribute('role', 'alert'); pop.querySelector('.pb').append(x); } x.textContent = m; x.scrollIntoView({ block: 'nearest' }); };
const cor = c => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#6b7280';
const selo = c => c ? `<span class="bk" style="background:${cor(c.cor)}">${e((c.nome || '?').slice(0, 2))}</span>` : '';

/* ================= período e navegação ================= */
const ABAS = [['home', 'Visão Mensal'], ['orcamento', 'Orçamento'], ['lancamentos', 'Lançamentos'], ['credito', 'Crédito'], ['investimentos', 'Investimentos'], ['balanco', 'Balanço'], ['calendario', 'Calendário'], ['previsao', 'Previsão'], ['cadastro', 'Cadastro'], ['dividas', 'Dívidas'], ['metas', 'Metas']];
let mes = +ls.g('mes') || 0, ano = +ls.g('ano') || 0, pronto = false, tudo = ls.g('tudo') === '1';
const V = () => tudo && S.moedas.length > 1 ? '*' : '', outras = () => S.moedas.filter(Boolean);
const aba = () => { const h = location.hash.slice(1); return ABAS.some(a => a[0] === h) ? h : 'home'; };
const anos = () => { const y = new Date().getFullYear(), s = new Set([y - 1, y, y + 1, ano || y]); S.lan.concat(S.cre).forEach(r => s.add(+r.v.slice(0, 4))); Object.keys(S.orc).forEach(k => s.add(+k)); return [...s].filter(Boolean).sort(); };
function topo() {
  const a = aba();
  $('#nav').innerHTML = ABAS.map(([h, n]) => `<a href="#${h}"${h === a ? ' aria-current="page"' : ''}>${n}</a>`).join('');
  const I = (d, h, n) => `<a href="#${h}"${h === a ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>${n}</a>`;
  $('#abas').innerHTML = I('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', 'home', 'Início') + I('<path d="M5 7h14M5 12h14M5 17h9"/>', 'lancamentos', 'Lançamentos') + '<button data-a="maisbt" aria-label="Adicionar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>' + I('<path d="M3 6h18v12H3zM3 10h18"/>', 'credito', 'Crédito') + `<button data-a="maisabas" class="${['home', 'lancamentos', 'credito'].includes(a) ? '' : 'on'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>${['home', 'lancamentos', 'credito'].includes(a) ? 'Mais' : ABAS.find(x => x[0] === a)[1]}</button>`;
  $('#sel-mes').innerHTML = opts(MES.map((m, i) => [i + 1, m]), mes); $('#sel-ano').innerHTML = opts(anos().map(y => [y, y]), ano);
  $('.periodo').style.visibility = ['home', 'credito', 'orcamento', 'calendario'].includes(a) ? '' : 'hidden';
  const h = new Date().getHours(); $('#ola').textContent = a === 'home' ? `👋 ${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}, ${S.cfg.nome || ''}`.replace(/, $/, '') : '';
  $('#topo').classList.toggle('alto', a === 'home'); app.classList.toggle('sobe', a === 'home');
}
function tela() {
  if (!pronto) return;
  const f = document.activeElement, id = f && app.contains(f) && f.id, sel = id && f.selectionStart, rol = [...app.querySelectorAll('[data-r]')].map(x => [x.dataset.r, x.scrollLeft, x.scrollTop]), y = scrollY;
  topo(); app.innerHTML = T[aba()]();
  const df = app.querySelector('.filt2'); if (df) df.ontoggle = () => fAb = df.open;
  rol.forEach(([k, l, t]) => { const x = app.querySelector(`[data-r="${k}"]`); if (x) { x.scrollLeft = l; x.scrollTop = t; } });
  if (id) { const n = document.getElementById(id); if (n) { n.focus({ preventScroll: true }); try { if (sel != null) n.setSelectionRange(sel, sel); } catch { } } }
  scrollTo(0, y); depois();
}
function depois() { if (aba() === 'orcamento' && !depois.o) { depois.o = 1; const c = app.querySelector('.orc'), t = c?.querySelector(`[data-mes="${mes}"]`); if (t) c.scrollLeft = t.offsetLeft - c.querySelector('.nm').offsetWidth; } }

/* ================= gráficos ================= */
function rosca(p, vazio) { const r = 56, c = 2 * Math.PI * r, q = Math.min(1, Math.max(0, p)); return `<svg class="ros" viewBox="0 0 140 140" role="img" aria-label="${vazio ? 'Sem orçamento' : pc(p) + ' do orçamento gasto'}"><circle cx="70" cy="70" r="${r}" fill="none" stroke="#e8eefb" stroke-width="14"/>${vazio ? '' : `<circle cx="70" cy="70" r="${r}" fill="none" stroke="#4285f4" stroke-width="14" stroke-dasharray="${q * c} ${c}" transform="rotate(-90 70 70)"/>`}<text x="70" y="78" text-anchor="middle" font-size="${vazio ? 15 : 22}" font-weight="700" fill="${vazio ? '#888' : '#4285f4'}">${vazio ? 'sem orçamento' : pc(p)}</text></svg>`; }
function area(a) {
  const L = innerWidth < 620 ? 350 : 560, H = 210, b = 24, t = 26, ult = a.reduce((m, q, i) => q.r || q.d ? i : m, -1), pri = a.findIndex(q => q.r || q.d);
  if (ult < 0) return '<p class="vazio">Sem lançamentos neste ano.</p>';
  const mx = Math.max(...a.map(q => Math.max(q.r, q.d))) * 1.08, n = Math.max(ult - pri, 1), X = i => 34 + (i - pri) * (L - 68) / n, Y = v => H - b - v / mx * (H - b - t);
  const pt = k => a.slice(pri, ult + 1).map((q, i) => [X(i + pri), Y(q[k])]);
  const cam = P => P.map((p, i) => { if (!i) return `M${p}`; const o = P[i - 1], m = (o[0] + p[0]) / 2; return `C${m},${o[1]} ${m},${p[1]} ${p}`; }).join('');
  const fa = (P, c, o) => `<path d="${cam(P)}L${P.at(-1)[0]},${H - b}L${P[0][0]},${H - b}Z" fill="${c}" opacity="${o}"/><path d="${cam(P)}" fill="none" stroke="${c}" stroke-width="1.6"/>` + P.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="${c}"/>`).join('');
  const R = pt('r'), D = pt('d');
  return `<svg viewBox="0 0 ${L} ${H}" role="img" aria-label="Receitas e despesas por mês">${fa(D, '#ea4335', .22)}${fa(R, '#4285f4', .28)}` + a.slice(pri, ult + 1).map((q, i) => { const cima = R[i][1] <= D[i][1], perto = Math.abs(R[i][1] - D[i][1]) < 12; return `<text x="${R[i][0]}" y="${R[i][1] + (cima ? -7 : 14 + (perto ? 4 : 0))}" text-anchor="middle" font-size="10.5" fill="#2a66d1">${nf0.format(q.r)}</text><text x="${D[i][0]}" y="${D[i][1] + (cima ? 14 + (perto ? 4 : 0) : -7)}" text-anchor="middle" font-size="10.5" fill="#c5392c">${nf0.format(q.d)}</text><text x="${R[i][0]}" y="${H - 7}" text-anchor="middle" font-size="11" fill="#777">${MES[i + pri]}</text>`; }).join('') + '</svg>';
}
function colunas(l) {
  if (!l.length) return '<p class="vazio">Sem receitas neste mês.</p>';
  const H = 150, mx = Math.max(...l.map(x => x[1]), 1), Z = innerWidth < 620 ? 350 : 560, w = (Z - 20) / l.length, corte = Math.max(8, Math.floor(w / 6.6));
  return `<svg viewBox="0 0 ${Z} ${H + 34}" role="img" aria-label="Receitas por categoria">` + l.map(([n, v], i) => { const h = Math.max(1, v / mx * (H - 22)), bw = Math.min(140, w * .78), x = 10 + w * i + w / 2; return `<rect x="${x - bw / 2}" y="${H - h}" width="${bw}" height="${h}" fill="#4285f4"/><text x="${x}" y="${h > 40 ? H - h + 18 : H - h - 6}" text-anchor="middle" font-size="12.5" fill="${h > 40 ? '#fff' : '#2a66d1'}">${rs(v)}</text><text x="${x}" y="${H + 18}" text-anchor="middle" font-size="${l.length > 4 ? 10 : 12}" fill="#666">${e(n.length > corte ? n.slice(0, corte - 1) + '…' : n)}</text>`; }).join('') + '</svg>';
}

/* ================= abas ================= */
const investido = (m = '') => { const c = Object.values(S.carteira).filter(a => Core.moedaDe(a) === m), algum = Object.keys(S.carteira).length; const q = { 'Reserva': 0, 'Renda Fixa': 0, 'Renda Variável': 0 }; if (c.length) { c.forEach(a => q[a.tipo] = r2((q[a.tipo] || 0) + (a.valor || 0))); } else if (!m && !algum) Object.values(S.inv).forEach(m => { if (!m) return; q['Reserva'] += (m.re || 0) - (m.rs || 0); q['Renda Fixa'] += (m.fe || 0) - (m.fs || 0); q['Renda Variável'] += (m.ve || 0) - (m.vs || 0); }); return { q, t: r2(Object.values(q).reduce((a, b) => a + b, 0)), cart: c.length > 0 }; };
const saldoTotal = (m = '') => r2(Object.keys(S.contas).filter(k => md(k) === m).reduce((s, k) => s + Core.saldo(S, k), 0));
const T = {};
/* valores em outras moedas, com o mesmo peso em todas as abas: o real manda e o resto vem embaixo */
const mini = (f, cls = '') => { const l = outras().map(m => [m, f(m)]).filter(x => Math.abs(x[1]) > .004); return l.length ? `<small class="om ${cls}">${l.map(([m, x]) => rs(x, m)).join(' · ')}</small>` : ''; };
const emReais = f => r2(f('') + outras().reduce((s, m) => s + f(m) * (S.custo(m) || 0), 0));
const cotas = () => outras().map(m => [m, S.custo(m)]).filter(x => x[1]).map(([m, q]) => `${sb(m)} 1 = ${rs(q)}`).join(' e ');
const chave2 = () => S.moedas.length > 1 ? `<label class="lin"><input type="checkbox" id="tudo" data-ch="tudo2"${tudo ? ' checked' : ''}> Somar tudo em reais</label>` : '';
T.home = () => {
  const vv = V(), o = Core.mes(S, ano, mes, true, vv), inv = vv ? emReais(m => investido(m).t) : investido().t, sal = vv ? emReais(saldoTotal) : saldoTotal(), A12 = Core.ano(S, ano, true, vv);
  const OM = outras().map(m => [m, Core.mes(S, ano, mes, true, m)]), om = f => vv ? '' : mini(m => f(OM.find(x => x[0] === m)[1])), rcb = aReceber();
  const gc = Object.entries(o.cat).filter(([k, v]) => k && v > 0).sort((a, b) => b[1] - a[1]), tg = gc.reduce((s, x) => s + x[1], 0), sem = o.cat[''] || 0;
  const ks = [...new Set([...gc.map(x => x[0]), ...Object.keys(o.orc)])].map(k => [k, o.orc[k] || 0, o.cat[k] || 0]).sort((a, b) => b[2] - a[2] || b[1] - a[1]);
  const top = gc.slice(0, 3).map(x => catN(x[0])), cs = Object.entries(o.cartoes).filter(([, q]) => q.fatura || q.pago), tf = m => cs.reduce((s, x) => s + (mdc(x[0]) === m ? x[1].fatura : 0), 0);
  const mb = tg ? Math.max(...gc.map(x => x[1])) : 1;
  const ultD = S.lan.reduce((m, r) => r.d > m ? r.d : m, ''), velho = ultD && ultD < Core.somaMes(hoje(), -1);
  const nada = !o.L.length && !o.C.length;
  return `${nada ? `<div class="av" style="position:relative">Nenhum lançamento em ${MESES[mes - 1].toLowerCase()} de ${ano}. <button class="lk" data-a="imp" data-t="ext">Importar extrato</button><button class="lk" data-a="imp" data-t="fat">Importar fatura</button></div>` : ''}
<div class="casa"><div>
<div class="tres">
<section class="cd k"><h2>Patrimônio Total <span>📈</span></h2><b>${rs(r2(inv + sal))}</b>${vv ? '' : mini(m => r2(investido(m).t + saldoTotal(m)))}<dl><dt>Investido</dt><dd class="g">${rs(inv)}</dd><dt>Saldo nas contas</dt><dd class="a">${rs(sal)}</dd></dl>${velho ? `<p class="nota" style="margin:6px 0 0">Extratos só até ${br(ultD)}. O saldo de hoje é outro.</p>` : ''}</section>
<section class="cd k"><h2>Total de Receitas <span>💰</span></h2><b class="g">${rs(o.receitas)}</b>${om(q => q.receitas)}<dl><dt>Receitas previstas</dt><dd>${rs(o.recPrev)}</dd><div class="ln"><dt>Saldo do mês:</dt><dd class="a">${rs(r2(o.receitas - o.despesas))}</dd></div></dl></section>
<section class="cd k"><h2>Total de Despesas <span>💸</span></h2><b class="r">${rs(o.despesas)}</b>${om(q => q.despesas)}<dl><dt>Despesas previstas</dt><dd>${rs(o.desPrev)}</dd><div class="ln"><dt>Orçado:</dt><dd>${rs(o.orcado)}</dd></div></dl>${o.voltou > 0 ? `<p class="nota" style="margin:6px 0 0">🤝 Já descontei ${rs(o.voltou)} que voltaram para você.</p>` : ''}</section>
</div>
${rcb.length ? `<div class="av" style="margin:0">🤝 Falta receber ${somaMoeda(rcb)} de contas divididas. Enquanto não chega, conta como gasto seu. <button class="lk" data-a="areceber">Ver</button></div>` : ''}
<section class="cd"><h2>📈 Receitas e Despesas de ${ano} <span class="leg"><span><i style="background:#4285f4"></i>Receitas</span><span><i style="background:#ea4335"></i>Despesas</span></span></h2>${area(A12)}</section>
<section class="cd"><h2>💳 Gastos com Cartões de Crédito</h2>${cs.length ? `<div class="rola"><table class="lim"><tr><th>Cartão</th><th>Limite</th><th>Fatura</th><th>Valor pago</th><th>Representatividade</th></tr>${cs.map(([k, q]) => `<tr><td>${selo(S.cartoes[k])}${e(S.cartoes[k]?.nome || k)}</td><td>${rs(S.cartoes[k]?.limite || 0, mdc(k))}</td><td>${rs(q.fatura, mdc(k))}</td><td>${q.pago >= q.fatura - .01 ? '✅ ' : ''}${rs(q.pago, mdc(k))}</td><td><div class="bar"><i style="width:${tf(mdc(k)) ? q.fatura / tf(mdc(k)) * 100 : 0}%"></i></div></td></tr>`).join('')}</table></div>` : '<p class="vazio">Nenhuma fatura vencendo neste mês.</p>'}</section>
${OM.length ? `<section class="cd"><h2>🌎 Outras moedas ${chave2()}</h2><div class="rola"><table class="lim"><tr><th>Moeda</th><th>Saldo</th><th>Entrou</th><th>Saiu</th><th>Custo médio</th></tr>${OM.map(([m, q]) => `<tr><td>${m === 'USD' ? '🇺🇸 Dólar' : '🇪🇺 Euro'}</td><td><b>${rs(saldoTotal(m), m)}</b></td><td>${rs(q.receitas, m)}</td><td class="r">${rs(q.despesas, m)}</td><td>${S.custo(m) ? rs(S.custo(m)) : '—'}</td></tr>`).join('')}</table></div>
${OM.map(([m, q]) => { const l = Object.entries(q.cat).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); return l.length ? `<p style="margin:10px 0 0"><b>Gastos em ${m === 'USD' ? 'dólar' : 'euro'}:</b> ${l.slice(0, 8).map(([k, x]) => `${e(catN(k))} ${rs(x, m)}`).join(' · ')}</p>` : ''; }).join('')}
<p class="nota" style="margin:10px 0 0">${vv ? `Os valores desta aba já somam as outras moedas, pelo que elas custaram a você em cada época. Hoje: ${cotas()}.${o.semCusto ? ` ${o.semCusto} itens ficaram de fora por falta desse custo.` : ''}` : 'O resto desta aba está só em reais. O custo médio é quanto você pagou por cada dólar ou euro, sem as tarifas.'}</p></section>` : ''}
<section class="cd"><h2>💸 Distribuição de Receitas</h2>${colunas(Object.entries(o.recCat).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => [k ? catN(k) : 'Sem categoria', v]))}</section>
</div><div>
<section class="cd"><h2>📊 Análise de Gastos por Categorias</h2><div class="anal"><div>${rosca(o.orcado ? o.despesas / o.orcado : 0, !o.orcado)}
${o.orcado ? `<p>Sobra do orçamento: <b style="color:var(--bl);white-space:nowrap">${rs(r2(o.orcado - o.despesas))}</b></p>` : `<p><button class="lk" data-a="copiaorc">Definir o orçamento de ${MES[mes - 1]}</button></p>`}
<div class="dica">💡 ${top.length ? (top.length > 1 ? `Os ${top.length} maiores gastos foram com ${e(top.slice(0, -1).join(', '))} e ${e(top.at(-1))}.` : `O maior gasto foi com ${e(top[0])}.`) : 'Assim que houver gastos com categoria, o resumo aparece aqui.'}</div></div>
<div class="hb">${gc.slice(0, 13).map(([k, v]) => { const w = v / mb * 100; return `<span>${e(catN(k))}</span><div><i class="${w < 22 ? 'f' : ''}" style="width:${w}%">${w < 22 ? `<u>${pc(v / tg)}</u>` : pc(v / tg)}</i></div>`; }).join('')}</div></div>
${(x => x.length ? `<div class="av" style="margin:12px 0 0;background:#fdecea;border-color:#f1c0bb">⚠️ Acima do orçamento: ${x.slice(0, 5).map(q => `${e(catN(q[0]))} (${rs0(q[2] - q[1])} a mais)`).join(', ')}${x.length > 5 ? ` e mais ${x.length - 5}` : ''}.</div>` : '')(ks.filter(q => q[1] && q[2] > q[1] + .5))}
${sem > 0 ? `<div class="av" style="margin:12px 0 0">${rs(sem)} em gastos deste mês ainda sem categoria. <button class="lk" data-a="lote">Categorizar</button></div>` : ''}
${o.fora > 0 ? `<p class="nota" style="margin:10px 0 0">${rs(o.fora)} em transferências entre suas contas e aplicações ficaram fora das receitas e despesas. <button class="lk" data-a="vertr">Ver</button></p>` : ''}</section>
<section class="cd"><h2>💰 Orçado vs Realizado</h2>${ks.length ? `<div class="rola"><table class="lim"><tr><th>🏷️ Categoria</th><th>Orçamento</th><th>Gasto</th><th colspan="2">Percentual gasto</th></tr>${ks.map(([k, b, g]) => `<tr><td class="q">${e(catN(k))}</td><td><b>${rs0(b)}</b></td><td class="r">${rs0(g)}</td><td>${b ? nf0.format(g / b * 100) + '%' : '—'}</td><td style="width:26%"><div class="bar"><i style="width:${b ? Math.min(100, g / b * 100) : g ? 100 : 0}%"></i></div></td></tr>`).join('')}</table></div>` : '<p class="vazio">Nada orçado nem gasto por categoria neste mês.</p>'}</section>
</div></div>`;
};
const GRUPOS = ['Essencial', 'Estilo de Vida', 'Investimentos e Dívidas'];
T.orcamento = () => {
  const o = S.orc[ano] || {}, M = MES.map((_, i) => Core.mes(S, ano, i + 1, true)), MT = outras().length ? MES.map((_, i) => Core.mes(S, ano, i + 1, true, '*')) : M, ME = outras().map(m => [m, MES.map((_, i) => Core.mes(S, ano, i + 1, true, m))]), rec = m => o.rec?.[m] || 0, nt = o.notas || {};
  const v = (k, m) => o.cat?.[k]?.[m] || 0, g = (k, m) => MT[m - 1].cat[k] || 0, gr = (k, m) => M[m - 1].cat[k] || 0, ex = (l, m) => { const t = ME.map(([z, a]) => [z, r2(l.reduce((s, [k]) => s + (a[m - 1].cat[k] || 0), 0))]).filter(x => Math.abs(x[1]) > .004); return t.length ? `<small class="om">+ ${t.map(([z, x]) => rs(x, z)).join(' + ')}</small>` : ''; }, C = GRUPOS.map(n => [n, Object.entries(S.cats).filter(([, c]) => c.tipo === 'D' && (c.grupo || 'Estilo de Vida') === n).sort((a, b) => a[1].ord - b[1].ord)]);
  const lin = (P, G, m, l) => `<td>${rs(P)}</td><td>${rs(tot(l, m, gr))}${ex(l, m)}</td><td>${P ? pc(G / P) : '—'}</td><td class="fim">${rec(m) ? pc(P / rec(m)) : '—'}</td>`, tot = (l, m, f) => l.reduce((s, [k]) => s + f(k, m), 0), todas = C.flatMap(x => x[1]), X = [...Array(12).keys()].map(i => i + 1);
  return `<div class="tit"><h1>💰 Orçamento de ${ano}</h1><button class="bt c" data-a="copiaorc">Copiar de outro mês</button><button class="bt" data-a="cat" data-p="D">Nova categoria</button></div>
<p class="nota">Preencha as células amarelas. O realizado vem dos lançamentos pagos e das compras no cartão de cada mês, já sem o que voltou de contas divididas.${outras().length ? ' O que você gastou em dólar ou euro aparece embaixo do valor em reais. O atingimento soma tudo, pelo que essas moedas custaram a você.' : ''}</p>
<div class="fx orc" data-r="orc"><table><thead><tr><th class="nm"></th>${X.map(m => `<th colspan="4" class="fim" data-mes="${m}">${MESES[m - 1]}</th>`).join('')}</tr><tr><th class="nm">Categoria</th>${X.map(() => '<th>🎯 Planejado</th><th>✔️ Realizado</th><th>📈 Atingimento</th><th class="fim">📊 % da receita</th>').join('')}</tr></thead><tbody>
<tr class="g"><th class="nm">💸 Receitas</th>${X.map(m => { const q = nt['rec-' + m]; return `<td class="e${q ? ' nt' : ''}"${q ? ` title="${e(q)}"` : ''}><input id="or-${m}" data-ch="orec" data-m="${m}" inputmode="decimal" aria-label="Receita planejada de ${MES[m - 1]}" value="${rec(m) ? nf.format(rec(m)) : ''}"></td><td>${rs(M[m - 1].receitas)}${mini(z => ME.find(x => x[0] === z)[1][m - 1].receitas)}</td><td>${rec(m) ? pc(MT[m - 1].receitas / rec(m)) : '—'}</td><td class="fim"></td>`; }).join('')}</tr>
${C.map(([n, l]) => `<tr class="g"><th class="nm">${n}</th>${X.map(m => lin(tot(l, m, v), tot(l, m, g), m, l)).join('')}</tr>` + l.map(([k, c]) => `<tr><th class="nm" title="${e(c.nome)}">${e(c.nome)}</th>${X.map(m => { const P = v(k, m), G = g(k, m), q = nt[k + '-' + m]; return `<td class="e${q ? ' nt' : ''}"${q ? ` title="${e(q)}"` : ''}><input id="o-${k}-${m}" data-ch="orc" data-k="${k}" data-m="${m}" inputmode="decimal" aria-label="${e(c.nome)}, ${MES[m - 1]}" value="${P ? nf.format(P) : ''}"></td><td>${rs(gr(k, m))}${ex([[k]], m)}</td><td class="${P && G > P ? 'neg' : ''}">${P ? pc(G / P) : '—'}</td><td class="fim">${rec(m) ? pc(P / rec(m)) : '—'}</td>`; }).join('')}</tr>`).join('')).join('')}
<tr class="tt"><th class="nm">Total</th>${X.map(m => lin(tot(todas, m, v), tot(todas, m, g), m, todas)).join('')}</tr>
<tr class="tt"><th class="nm">Sobra Mensal</th>${X.map(m => { const a = rec(m) - tot(todas, m, v), b = MT[m - 1].receitas - tot(todas, m, g); return `<td class="${a < 0 ? 'neg' : ''}">${rs(a)}</td><td class="${b < 0 ? 'neg' : ''}">${rs(b)}</td><td></td><td class="fim"></td>`; }).join('')}</tr>
</tbody></table></div>`;
};
/* ---- lançamentos e crédito ---- */
const F0 = { q: '', mes: '', c: '', k: '', p: '', s: '', m: '' }, F = { lan: { ...F0 }, cre: { ...F0 } }, pg = { lan: 0, cre: 0 }, sel = { lan: new Set(), cre: new Set() }, PP = 80;
function filtra(t) {
  const f = F[t], q = Core.limpo(f.q);
  return S[t].filter(r => (f.s === 'dup' ? r.dup : !r.dup) && (!f.mes || (t === 'lan' ? r.d : r.v).startsWith(f.mes)) && (!f.c || r.c === f.c) && (!f.m || (r._m || 'BRL') === f.m) && (!f.k || (f.k === '-' ? !r.k && !r.rt : r.k === f.k || r.rt === 'k' && r.rk === f.k)) && (!f.p || (t === 'lan' ? r.p === f.p : f.p === 'R' ? r.x < 0 : r.x > 0))
    && (!f.s || f.s === 'dup' || f.s === 'sem' && !r.k && !r.rt && !r.an && !(t === 'lan' && Core.neutro(r, S.cfg)) || f.s === 'pen' && !r.s || f.s === 'fix' && r.f || f.s === 'neu' && Core.neutro(r, S.cfg) || f.s === 'reb' && (r.rt || r._re) || f.s === 'rec' && r.dv && !r.dx && faltaDe(r) > .01) && (!q || Core.limpo(r.t).includes(q) || Core.limpo(catN(r.k)).includes(q) || String(r.x).replace('.', ',').includes(f.q.trim())));
}
let fAb = false;
function filtros(t) {
  const f = F[t], ms = [...new Set(S[t].map(r => (t === 'lan' ? r.d : r.v).slice(0, 7)))].sort().reverse(), o = t === 'lan' ? S.contas : S.cartoes;
  return `<div class="filt"><input id="f-q" data-f="q" type="search" placeholder="Buscar nome, categoria ou valor" aria-label="Buscar" value="${e(f.q)}">${PEQ.matches ? `<details class="filt2"${fAb ? ' open' : ''}><summary>Filtros${['mes', 'c', 'k', 'p', 's', 'm'].filter(k => f[k]).length ? ` (${['mes', 'c', 'k', 'p', 's', 'm'].filter(k => f[k]).length})` : ''}</summary><div>` : ''}
<select class="cx" id="f-mes" data-f="mes" aria-label="Mês">${opts(ms.map(m => [m, MES[+m.slice(5) - 1] + '/' + m.slice(0, 4)]), f.mes, t === 'lan' ? 'Todos os meses' : 'Todas as faturas')}</select>
<select class="cx" id="f-c" data-f="c" aria-label="Conta">${opts(ordena(o).map(([k, c]) => [k, c.nome]), f.c, t === 'lan' ? 'Todas as contas' : 'Todos os cartões')}</select>
<select class="cx" id="f-k" data-f="k" aria-label="Categoria">${opts([['-', 'Sem categoria'], ...Object.entries(S.cats).sort((a, b) => a[1].ord - b[1].ord).map(([k, c]) => [k, c.nome])], f.k, 'Todas as categorias')}</select>
<select class="cx" id="f-p" data-f="p" aria-label="Tipo">${opts(t === 'lan' ? [['D', 'Despesas'], ['R', 'Receitas']] : [['D', 'Compras'], ['R', 'Pagamentos e estornos']], f.p, 'Entradas e saídas')}</select>
<select class="cx" id="f-s" data-f="s" aria-label="Situação">${opts(t === 'lan' ? [['sem', 'Para categorizar'], ['pen', 'Pendentes'], ['fix', 'Fixas'], ['neu', 'Transferências e aplicações'], ['reb', 'Reembolsos e repasses'], ['rec', 'Falta receber'], ['dup', 'Duplicados removidos']] : [['sem', 'Para categorizar'], ['reb', 'Contas divididas'], ['rec', 'Falta receber']], f.s, 'Qualquer situação')}</select>${S.moedas.length > 1 ? `<select class="cx" id="f-m" data-f="m" aria-label="Moeda">${opts(MOEDAS.filter(x => S.moedas.includes(x[0])).map(([m, n]) => [m || 'BRL', n]), f.m, 'Todas as moedas')}</select>` : ''}${PEQ.matches ? `<button class="lk" data-a="limpaf" data-t="${t}">Limpar filtros</button></div></details>` : ''}</div>`;
}
const chCat = (t, r) => r.an ? `<button class="ch" data-a="anul" data-i="${r._i}" title="O banco devolveu esta compra e cobrou em parcelas">↩️ Anulada</button>` : r.rt ? `<button class="ch" data-a="${r.p === 'R' ? 'reemb' : 'divide'}" data-t="${t}" data-i="${r._i}" title="${e(r.rt === 'k' ? catN(r.rk) : r.rt === 'c' ? Object.keys(r.rl || {}).filter(i => r.rl[i]).map(i => (acha('lan', i) || acha('cre', i))?.t).filter(Boolean).join(', ') : '')}">${RT[r.rt]}${r.rt === 'k' ? ': ' + e(catN(r.rk)) : ''}</button>` : `<button class="ch${r.k ? '' : ' v'}" data-a="ccat" data-t="${t}" data-i="${r._i}" title="${e(catN(r.k))}">${e(r.k ? catN(r.k) : t === 'lan' && Core.neutro(r, S.cfg) ? (r._n === 'proprio' ? 'Entre contas' : 'Aplicação') : '+ categoria')}</button>`;
/* embaixo do valor: o que já voltou e o que falta; ao lado da categoria: o botão de dividir */
const volta = r => (r._re ? `<small class="om g">🤝 voltou ${rs(r._re, r._m)}</small>` : '') + (r.dv && !r.dx && faltaDe(r) > .01 ? `<small class="om r">falta ${rs(faltaDe(r), r._m)}</small>` : '') + (r._ru && r._ru < r.x ? `<small class="om">${rs(r._ru, r._m)} é reembolso</small>` : '');
const bDiv = (t, r) => r.an || r.dup || r.x <= 0 || pDe(t, r) !== 'D' || r.rt || r.k === FAT || t === 'lan' && Core.neutro(r, S.cfg) ? '' : `<button class="ic div${r._re || r.dv ? ' on' : ''}" data-a="divide" data-t="${t}" data-i="${r._i}" title="Dividir esta conta" aria-label="Dividir esta conta">🤝</button>`;
/* no celular, cada lançamento vira um item de lista, separado por dia */
function itens(t, P) {
  let d = ''; return P.map(r => { const o = t === 'lan' ? S.contas[r.c] : S.cartoes[r.c], sai = pDe(t, r) === 'D', q = r.d !== d ? `<h3>${new Date(r.d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '')}</h3>` : ''; d = r.d;
    return `${q}<div class="it${r.dup ? ' dup' : t === 'lan' && !r.s ? ' pend' : ''}"><button class="nm" data-a="${t === 'lan' ? 'edlan' : 'edcre'}" data-i="${r._i}">${selo(o)}<span>${e(curto(r))}<small>${e(o?.nome || r.c)}${r.n && r.n !== '1/1' ? ' · parcela ' + e(r.n) : ''}${t === 'cre' ? ' · vence ' + br(r.v).slice(0, 5) : ''}${t === 'lan' && !r.s ? ' · pendente' : ''}</small></span></button><div class="vl"><b class="${sai ? 'r' : 'g'}">${sai ? '-' : '+'}${rs(Math.abs(r.x), r._m)}</b>${volta(r)}</div><div class="cc">${chCat(t, r)}${bDiv(t, r)}${r.dup ? `<button class="lk" data-a="volta" data-i="${r._i}">Restaurar</button>` : ''}</div></div>`; }).join('');
}
function tabela(t) {
  const l = filtra(t), n = Math.max(1, Math.ceil(l.length / PP)); pg[t] = Math.min(pg[t], n - 1); const P = l.slice(pg[t] * PP, pg[t] * PP + PP), s = sel[t]; [...s].forEach(i => { if (!acha(t, i)) s.delete(i); });
  const val = r => t === 'lan' ? !Core.neutro(r, S.cfg) : r.an !== 1, somas = f => S.moedas.map(m => [m, Core.soma(l.filter(r => (r._m || '') === m && val(r) && f(r)), r => Math.abs(r.x) - (r._re || 0) - (r._ru || 0))]).filter((x, i) => !i && l.some(r => !r._m) || x[1] || !i && !l.length).map(([m, x]) => rs(x, m)).join(' · ') || rs(0), D = somas(r => t === 'lan' ? r.p === 'D' : r.x > 0), R = somas(r => t === 'lan' ? r.p === 'R' : r.x < 0), temR = l.some(r => r._re || r._ru);
  const tudo = P.length && P.every(r => s.has(r._i)), linha = t === 'lan' ? r => `<tr class="${r.dup ? 'dup' : r.s ? '' : 'pend'}"><td class="m"><input type="checkbox" data-ch="sel" data-t="lan" data-i="${r._i}" id="s-${r._i}" aria-label="Selecionar"${s.has(r._i) ? ' checked' : ''}></td><td class="m">${br(r.d)}</td><td class="m">${br(r.v)}</td><td class="t"><button data-a="edlan" data-i="${r._i}" title="${e(r.t)}">${e(r.t)}</button></td><td class="m"><input type="checkbox" data-ch="fixa" data-i="${r._i}" id="x-${r._i}" aria-label="Fixa"${r.f ? ' checked' : ''}></td><td>${selo(S.contas[r.c])}${e(S.contas[r.c]?.nome || r.c)}</td><td class="cc">${chCat('lan', r)}${bDiv('lan', r)}</td><td class="m"><button class="ch ${r.p}" data-a="tipo" data-i="${r._i}">${r.p === 'R' ? 'Receita' : 'Despesa'}</button></td><td class="n">${rs(r.x, r._m)}${volta(r)}</td><td class="m">${r.dup ? `<button class="bt c" style="min-height:28px;padding:0 10px" data-a="volta" data-i="${r._i}">Restaurar</button>` : `<button class="ch ${r.s ? 'ok' : 'no'}" data-a="status" data-i="${r._i}">${r.s ? '✅ Pago' : 'Pendente'}</button>`}</td></tr>`
    : r => `<tr class="${r.dup ? 'dup' : ''}"><td class="m"><input type="checkbox" data-ch="sel" data-t="cre" data-i="${r._i}" id="s-${r._i}" aria-label="Selecionar"${s.has(r._i) ? ' checked' : ''}></td><td class="m">${br(r.d)}</td><td class="m"><span class="pil" style="background:${cor(S.cartoes[r.c]?.cor)}">${e(S.cartoes[r.c]?.nome || r.c)}</span></td><td class="t"><button data-a="edcre" data-i="${r._i}" title="${e(r.t)}">${e(r.t)}</button></td><td class="cc">${chCat('cre', r)}${bDiv('cre', r)}</td><td class="n">${rs(r.n && r.x > 0 ? r2(r.x * +r.n.split('/')[1]) : r.x, r._m)}</td><td class="n">${rs(r.x, r._m)}${volta(r)}</td><td class="m">${e(r.n || '1/1')}</td><td class="m">${br(r.v)}</td></tr>`;
  const cab = t === 'lan' ? ['📅 Data', '📅 Vencimento', 'Descrição', '📍 Fixa', '🏦 Conta', 'Categoria', 'Lançamento', '💸 Valor', 'Status'] : ['📅 Compra', '💳 Cartão', 'Descrição da Compra', 'Categoria', '💸 Valor Total', '💸 Valor Parcela', 'Parcela', '📅 Vencimento'];
  return `${filtros(t)}<div class="res">${s.size ? `<b>${s.size} selecionado${s.size > 1 ? 's' : ''}</b><button class="bt c" data-a="selcat" data-t="${t}">Categorizar</button>${F[t].s === 'dup' ? '' : `<button class="bt p" data-a="seldel" data-t="${t}">Excluir</button>`}<button class="lk" data-a="sellimpa" data-t="${t}">Limpar seleção</button>` : `<span>${nf0.format(l.length)} ${l.length === 1 ? 'item' : 'itens'}</span><span>${t === 'lan' ? 'Receitas' : 'Pagamentos e estornos'}: <b style="color:var(--fv)">${R}</b></span><span>${t === 'lan' ? 'Despesas' : 'Compras'}: <b style="color:var(--fm)">${D}</b></span>${t === 'lan' && F.lan.s !== 'neu' ? `<span class="nota">sem contar transferências e aplicações${temR ? ', já descontado o que voltou' : ''}</span>` : temR ? '<span class="nota">já descontado o que voltou</span>' : ''}`}</div>
${PEQ.matches ? `<div class="its">${itens(t, P) || `<p class="vazio">Nada encontrado com esses filtros. <button class="lk" data-a="limpaf" data-t="${t}">Limpar filtros</button></p>`}</div>` : `<div class="fx rola gr" data-r="tab"><table><thead><tr><th><input type="checkbox" id="s-tudo" data-ch="tudo" data-t="${t}" aria-label="Selecionar a página"${tudo ? ' checked' : ''}></th>${cab.map(c => `<th class="${/💸/.test(c) ? 'n' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${P.map(linha).join('') || `<tr><td colspan="10" class="vazio">Nada encontrado com esses filtros. <button class="lk" data-a="limpaf" data-t="${t}">Limpar filtros</button></td></tr>`}</tbody></table></div>`}
${n > 1 ? `<div class="pag"><button class="bt c" data-a="pag" data-t="${t}" data-d="-1"${pg[t] ? '' : ' disabled'}>Anterior</button><span>${pg[t] + 1} de ${n}</span><button class="bt c" data-a="pag" data-t="${t}" data-d="1"${pg[t] < n - 1 ? '' : ' disabled'}>Próxima</button></div>` : ''}`;
}
const semCat = () => ({ l: S.lan.filter(r => !r.k && !r.rt && !r.dup), c: S.cre.filter(r => !r.k && !r.dup && !r.an) });
T.lancamentos = () => { const q = S.lan.filter(r => !r.k && !r.rt && !r.dup && !Core.neutro(r, S.cfg)).length, rcb = aReceber(); return `<div class="tit"><h1>💴 Controle de Despesas e Receitas</h1><button class="bt" data-a="imp" data-t="ext">🏦 Importar Extrato</button><button class="bt c" data-a="novolan">Novo lançamento</button><button class="bt c" data-a="transf">Transferência</button></div>${q ? `<div class="av">${q} lançamentos sem categoria. <button class="lk" data-a="lote">Categorizar em lote</button></div>` : ''}${rcb.length ? `<div class="av">🤝 Falta receber ${somaMoeda(rcb)} de contas divididas. <button class="lk" data-a="areceber">Ver</button></div>` : ''}${tabela('lan')}`; };
T.credito = () => {
  const o = Core.mes(S, ano, mes, true), q = S.cre.filter(r => !r.k && !r.dup && !r.an).length, cs = ordena(S.cartoes);
  return `<div class="tit"><h1>💳 Controle Cartão de Crédito</h1><button class="bt" data-a="imp" data-t="fat">🧾 Importar Fatura</button><button class="bt c" data-a="compra">Adicionar Compra</button><button class="bt c" data-a="fats">Todas as faturas</button></div>
<h2 style="margin-bottom:10px">Faturas de ${MESES[mes - 1].toLowerCase()} de ${ano}: ${S.moedas.map(m => [m, r2(Object.entries(o.cartoes).reduce((s, [k, x]) => s + (mdc(k) === m ? x.fatura : 0), 0))]).filter((x, i) => !i || x[1]).map(([m, x]) => rs(x, m)).join(' · ')}</h2>
<div class="fats">${cs.map(([k, c]) => { const f = o.cartoes[k] || { fatura: 0, pago: 0 }, ok = f.fatura && f.pago >= f.fatura - .01; return `<div class="cx4">${selo(c)}${e(c.nome)}<b>${rs(f.fatura, mdc(k))}</b><span class="nota">vence dia ${c.vence} · limite ${rs0(c.limite || 0, mdc(k))}</span><div style="margin-top:4px">${!f.fatura ? '<span class="nota">Sem fatura neste mês</span>' : ok ? '✅ Paga' : `<button class="lk" data-a="pagaf" data-c="${k}">Marcar como paga</button>`}</div></div>`; }).join('')}</div>
${q ? `<div class="av">${q} compras sem categoria. <button class="lk" data-a="lote">Categorizar em lote</button></div>` : ''}${tabela('cre')}`;
};
let iy = 0;
T.investimentos = () => {
  const v = investido(), ys = [...new Set([...Object.keys(S.inv).map(k => +k.slice(0, 4)), ...Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i)])].sort(); iy = iy || new Date().getFullYear();
  const K = ['re', 'rs', 'fe', 'fs', 've', 'vs'], som = (y, k) => MES.reduce((s, _, i) => s + (S.inv[`${y}-${p2(i + 1)}`]?.[k] || 0), 0), tr = (g, cel) => { const [a, b, c, d, f, h] = K.map(g); return `${cel(0, a)}${cel(1, b)}<td>${rs0(a - b)}</td>${cel(2, c)}${cel(3, d)}<td>${rs0(c - d)}</td>${cel(4, f)}${cel(5, h)}<td>${rs0(f - h)}</td><td>${rs0(a + c + f)}</td><td>${rs0(b + d + h)}</td><td><b>${rs0(a + c + f - b - d - h)}</b></td>`; };
  return `<div class="tit"><h1>📈 Investimentos e Reserva</h1><button class="bt" data-a="ativo">Adicionar investimento</button></div>
<div class="res4">${Object.entries(v.q).map(([n, x]) => `<div class="cx4">${n}<b>${rs(x)}</b>${mini(m => investido(m).q[n] || 0)}</div>`).join('')}<div class="cx4">💰 Total Investido<b style="color:var(--fv)">${rs(v.t)}</b>${mini(m => investido(m).t)}</div></div>
<h2 style="margin-bottom:8px">Carteira</h2><div class="fx rola gr" style="margin-bottom:6px"><table><thead><tr><th>Investimento</th><th>Tipo</th><th class="n">Quantidade</th><th class="n">💸 Valor atual</th><th>Atualizado em</th><th></th></tr></thead><tbody>${ordena(S.carteira).map(([k, a]) => `<tr><td>${e(a.nome)}</td><td>${e(a.tipo)}</td><td class="n">${a.qtd ? nf0.format(a.qtd) : ''}</td><td class="n">${rs(a.valor || 0, Core.moedaDe(a))}</td><td>${br(a.em)}${a.fonte ? ' · ' + e(a.fonte) : ''}</td><td class="m"><button class="lk" data-a="ativo" data-i="${k}">Editar</button></td></tr>`).join('') || '<tr><td colspan="6" class="vazio">Nenhum investimento na carteira.</td></tr>'}</tbody></table></div>
<p class="nota">${v.cart ? 'Com a carteira preenchida, ela define o Total Investido. A tabela abaixo serve para registrar quanto você colocou e tirou por mês.' : 'Sem carteira, o Total Investido vem da tabela de entradas e saídas abaixo.'}</p>
<div class="tit" style="margin-top:22px"><h2 style="flex:1">Entradas e saídas por mês</h2><select class="cx" id="iy" data-ch="iy" aria-label="Ano" style="width:110px">${opts(ys.map(y => [y, y]), iy)}</select></div>
<div class="fx rola gr inv" data-r="inv"><table><thead><tr><th rowspan="2">📅 Mês</th><th colspan="3">Reserva de Emergência 🚨</th><th colspan="3">Renda Fixa 📌</th><th colspan="3">Renda Variável 📈</th><th colspan="3">Totais 💰</th></tr><tr>${Array(4).fill('<th class="n">Entrada</th><th class="n">Saída</th><th class="n">Balanço</th>').join('')}</tr></thead><tbody>
${MES.map((_, i) => { const m = `${iy}-${p2(i + 1)}`, q = S.inv[m] || {}; return `<tr><td class="nm">${MESES[i]}</td>${tr(k => q[k] || 0, (j, x) => `<td class="${j % 2 ? 's' : 'e'}"><input id="v-${m}-${K[j]}" data-ch="inv" data-m="${m}" data-k="${K[j]}" inputmode="decimal" aria-label="${MESES[i]}, ${['reserva entrada', 'reserva saída', 'renda fixa entrada', 'renda fixa saída', 'renda variável entrada', 'renda variável saída'][j]}" value="${x ? nf.format(x) : ''}"></td>`)}</tr>`; }).join('')}
${ys.map(y => `<tr class="y"><td class="nm">${y}</td>${tr(k => som(y, k), (_, x) => `<td>${rs0(x)}</td>`)}</tr>`).join('')}</tbody></table></div>`;
};
T.balanco = () => {
  const cc = x => Math.round(x) > 0 ? 'up' : Math.round(x) < 0 ? 'dw' : '', vv = V();
  const tab = (m, l) => { const ys = [...new Set(l.map(r => +r.v.slice(0, 4)).concat(m && m !== '*' ? [] : new Date().getFullYear()))].sort(), z = m === '*' ? '' : m; return `<div class="fx rola gr bal" data-r="bal${m}"><table><thead><tr><th>Ano</th><th>#</th>${MES.map(q => `<th class="n">${q}</th>`).join('')}<th class="n">Balanço Total</th></tr></thead><tbody>${ys.map(y => { const a = Core.ano(S, y, true, m), R = a.reduce((s, q) => s + q.r, 0), D = a.reduce((s, q) => s + q.d, 0); return `<tr><td class="y" rowspan="3">${y}</td><td class="l">Receitas</td>${a.map(q => `<td>${rs0(q.r, z)}</td>`).join('')}<td><b>${rs0(R, z)}</b></td></tr><tr><td class="l">Despesas</td>${a.map(q => `<td>${rs0(q.d, z)}</td>`).join('')}<td><b>${rs0(D, z)}</b></td></tr><tr class="b"><td class="l">Balanço</td>${a.map(q => `<td class="${cc(q.r - q.d)}">${rs0(q.r - q.d, z)}</td>`).join('')}<td class="${cc(R - D)}"><b>${rs0(R - D, z)}</b></td></tr>`; }).join('')}</tbody></table></div>`; };
  return `<div class="tit"><h1>📈 Balanço Financeiro</h1>${chave2()}</div>${tab(vv, vv ? S.lan : S.lan.filter(r => !r._m))}<p class="nota">Conta só o que já foi pago ou recebido. Transferências entre suas contas, aplicações, resgates, duplicados e o que voltou de contas divididas não entram.${vv ? ` Dólar e euro entram pelo que custaram a você. Hoje: ${cotas()}.` : ''}</p>${vv ? '' : outras().map(m => { const l = S.lan.filter(r => r._m === m); return l.length ? `<h2 style="margin:22px 0 8px">${m === 'USD' ? 'Em dólar' : 'Em euro'}</h2>${tab(m, l)}` : ''; }).join('')}`;
};
T.calendario = () => {
  const ev = Array.from({ length: 12 }, () => []), Y = String(ano), fat = {};
  S.lan.forEach(r => { if (!r.s && !r.dup && r.v.startsWith(Y)) ev[+r.v.slice(5, 7) - 1].push([r.v, (r.p === 'R' ? '💰 ' : '🔻 ') + r.t, r.x, 0, r._m]); });
  S.cre.forEach(r => { if (!r.dup && r.an !== 1 && r.v.startsWith(Y)) { const k = r.v + '|' + r.c, q = fat[k] || (fat[k] = { f: 0, p: 0 }); r.x > 0 ? q.f += r.x : q.p -= r.x; } });
  Object.entries(fat).forEach(([k, q]) => { const [v, c] = k.split('|'), ok = q.p >= q.f - .01; if (q.f) ev[+v.slice(5, 7) - 1].push([v, '💳 Fatura ' + (S.cartoes[c]?.nome || c) + (ok ? ' ✅' : ''), q.f, ok, mdc(c)]); });
  Object.values(S.div).forEach(d => { if (!d.venc || d.status === 'Finalizado') return; for (let i = d.pagas || 0; i < (d.parc || 1); i++) { const v = Core.somaMes(d.venc, i); if (v.startsWith(Y)) ev[+v.slice(5, 7) - 1].push([v, `📋 ${d.nome} ${i + 1}/${d.parc || 1}`, d.vparc || d.ini || 0, 0, Core.moedaDe(d)]); } });
  return `<div class="tit"><h1>📅 Calendário de Compromissos de ${ano}</h1></div><p class="nota">Lançamentos pendentes, faturas de cartão e parcelas de dívidas, por mês de vencimento.</p><div class="fx rola gr cal" data-r="cal"><table><thead><tr>${MESES.map(m => `<th>${m}</th>`).join('')}</tr></thead><tbody><tr>${ev.map(l => `<td>${l.sort((a, b) => a[0] < b[0] ? -1 : 1).map(([d, n, x, ok, m]) => `<div class="${ok ? 'ok' : ''}"><b>${br(d).slice(0, 5)}</b> ${e(n)}<br>${rs(x, m)}</div>`).join('') || '<span class="nota">—</span>'}</td>`).join('')}</tr></tbody></table></div>`;
};
let sim = null, prazo = 60, pm = '';
T.previsao = () => {
  if (!S.moedas.includes(pm)) pm = ''; const h = hoje(), ex = [], rs = n => (n < 0 ? '-' : '') + sb(pm) + ' ' + nf.format(Math.abs(n || 0)); if (sim) { const c = S.cartoes[sim.c], b = r2(sim.x / sim.n); for (let j = 0; j < sim.n; j++) ex.push({ d: Core.somaMes(c ? Core.vencFatura(c, h) : h, j), t: sim.t + (sim.n > 1 ? ` ${j + 1}/${sim.n}` : ''), x: -b }); }
  const a = Core.previsao(S, h, prazo, null, pm), b = sim ? Core.previsao(S, h, prazo, ex, pm) : null, P = b || a, todos = a.l.concat(b ? b.l : []).map(q => q.s), mx = Math.max(...todos, 0), mn = Math.min(...todos, 0), L = innerWidth < 620 ? 350 : 1000, H = 250, X = i => 58 + i * (L - 76) / prazo, Y = v => 16 + (mx - v) / ((mx - mn) || 1) * (H - 46);
  const ln = (l, c, w, d) => `<path d="${l.map((q, i) => i ? `H${X(i)}V${Y(q.s)}` : `M${X(0)},${Y(q.s)}`).join('')}" fill="none" stroke="${c}" stroke-width="${w}"${d ? ' stroke-dasharray="5 4"' : ''}/>`, marca = [0, .25, .5, .75, 1].map(z => Math.round(z * prazo)), ultD = S.lan.reduce((m, r) => r.d > m && r.s && (r._m || '') === pm ? r.d : m, '');
  const ok = P.min.s >= 0, ate = sim && ex.at(-1).d > Core.somaDia(h, prazo);
  return `<div class="tit"><h1>🔮 Previsão de saldo</h1>${S.moedas.length > 1 ? `<select class="cx" id="pm" data-ch="pmoeda" aria-label="Moeda" style="width:140px">${opts(MOEDAS.filter(x => S.moedas.includes(x[0])), pm)}</select>` : ''}<select class="cx" id="pz" data-ch="prazo" aria-label="Período" style="width:170px">${opts([[30, 'Próximos 30 dias'], [60, 'Próximos 60 dias'], [90, 'Próximos 90 dias'], [180, 'Próximos 6 meses'], [365, 'Próximo ano']], prazo)}</select></div>
${ultD < Core.somaDia(h, -15) ? `<div class="av">Seus extratos vão só até ${br(ultD)}, então o saldo de partida está desatualizado. <button class="lk" data-a="imp" data-t="ext">Importar extrato</button></div>` : ''}
<div class="res4"><div class="cx4">Saldo hoje<b>${rs(a.ini)}</b></div><div class="cx4">Menor saldo<b style="color:${ok ? 'var(--fv)' : 'var(--fm)'}">${rs(P.min.s)}</b><span class="nota">em ${br(P.min.d)}</span></div><div class="cx4">Saldo no fim<b>${rs(P.l.at(-1).s)}</b><span class="nota">em ${br(P.l.at(-1).d)}</span></div></div>
<section class="cd" style="margin-bottom:18px"><h2>Saldo dia a dia ${sim ? '<span class="leg"><span><i style="background:#9db7e8"></i>Sem a compra</span><span><i style="background:#4285f4"></i>Com a compra</span></span>' : ''}</h2><svg viewBox="0 0 ${L} ${H}" role="img" aria-label="Previsão do saldo por dia"><line x1="58" x2="${L - 18}" y1="${Y(0)}" y2="${Y(0)}" stroke="#ea4335" stroke-width="1" opacity=".6"/><text x="52" y="${Y(0) + 4}" text-anchor="end" font-size="11" fill="#777">0</text>${mx > 0 ? `<text x="52" y="${Y(mx) + 4}" text-anchor="end" font-size="11" fill="#777">${nf0.format(mx)}</text>` : ''}${mn < 0 ? `<text x="52" y="${Y(mn) + 4}" text-anchor="end" font-size="11" fill="#777">${nf0.format(mn)}</text>` : ''}${b ? ln(a.l, '#9db7e8', 1.8, 1) + ln(b.l, '#4285f4', 2.4) : ln(a.l, '#4285f4', 2.4)}${marca.map(i => `<text x="${X(i)}" y="${H - 6}" text-anchor="${i === prazo ? 'end' : 'middle'}" font-size="11" fill="#777">${br(P.l[i].d).slice(0, 5)}</text>`).join('')}</svg></section>
<div class="cads"><section><header><h2>🛒 Simular uma compra</h2></header><div class="in"><div class="frm">${campo('sm-t', 'O que é', `value="${e(sim?.t || '')}" placeholder="Celular novo"`)}${campo('sm-x', 'Valor total', `inputmode="decimal" placeholder="0,00" value="${sim ? nf.format(sim.x) : ''}"`)}${selec('sm-c', 'Como vai pagar', opts([['', 'À vista, hoje'], ...ordena(S.cartoes).filter(([k]) => mdc(k) === pm).map(([k, c]) => [k, 'Cartão ' + c.nome])], sim?.c || ''))}${campo('sm-n', 'Parcelas', `type="number" min="1" max="48" value="${sim?.n || 1}"`)}</div><div class="lin" style="margin-top:12px"><button class="bt" data-a="simula">Simular</button>${sim ? '<button class="lk" data-a="simlimpa">Limpar</button>' : ''}</div>${sim ? `<div class="av" style="margin:12px 0 0;background:${ok ? '#e8f5ec' : '#fdecea'};border-color:${ok ? '#b9dfc5' : '#f1c0bb'}">${ok ? `✅ Cabe. O menor saldo do período fica em ${rs(P.min.s)}, no dia ${br(P.min.d)}.` : `⚠️ Não cabe. O saldo fica negativo em ${br(P.l.find(q => q.s < 0).d)} e chega a ${rs(P.min.s)}.${a.min.s < 0 ? ' Mesmo sem a compra, ele já ficaria negativo.' : ''}`}${ate ? ' Há parcelas depois deste período.' : ''}</div>` : ''}</div></section>
<section><header><h2>O que entra na conta</h2></header><div class="rola" style="max-height:330px;overflow:auto"><table>${P.ev.map(q => `<tr${q.sim ? ' style="background:#eef4ff"' : ''}><td>${br(q.d).slice(0, 5)}</td><td>${e(q.t)}</td><td class="n" style="color:${q.x < 0 ? 'var(--fm)' : 'var(--fv)'}">${rs(q.x)}</td></tr>`).join('') || '<tr><td class="vazio">Nada previsto neste período. Cadastre seu salário e suas contas em Novo lançamento, com a opção Repetir.</td></tr>'}</table></div></section></div>
<p class="nota">Soma ao saldo das contas os lançamentos pendentes, as faturas em aberto e as parcelas de dívidas. Gastos do dia a dia que você ainda não lançou não aparecem aqui.</p>`;
};
const saldoDiv = d => Math.max(0, r2((d.ini || 0) - (d.vparc || 0) * (d.pagas || 0)));
T.dividas = () => {
  const l = ordena(S.div), s = (f, m = '') => r2(l.filter(x => Core.moedaDe(x[1]) === m).reduce((a, x) => a + f(x[1]), 0)), n = st => l.filter(x => x[1].status === st).length, fi = d => d.ini || 0, ini = s(fi), dev = s(saldoDiv);
  return `<div class="tit"><h1>📋 Rastreador de Dívidas</h1><button class="bt" data-a="divida">Adicionar dívida</button></div>
<div class="res4"><div class="cx4">Total de Dívidas<b style="color:var(--fm)">${rs(ini)}</b>${mini(m => s(fi, m))}</div><div class="cx4">Saldo Devedor<b style="color:var(--fm)">${rs(dev)}</b>${mini(m => s(saldoDiv, m))}</div><div class="cx4">Saldo Pago<b style="color:var(--fv)">${rs(r2(ini - dev))}</b>${mini(m => r2(s(fi, m) - s(saldoDiv, m)))}</div><div class="cx4" style="background:var(--vm)">Sem Negociação<b>${n('Sem Negociação')}</b></div><div class="cx4" style="background:var(--am)">Em aberto<b>${n('Em aberto')}</b></div><div class="cx4" style="background:var(--vd)">Finalizadas<b>${n('Finalizado')}</b></div></div>
<div class="fx rola gr"><table><thead><tr><th>Descrição</th><th>🏦 Credor</th><th class="n">💸 Valor Inicial</th><th class="n">💸 Saldo Devedor</th><th>📅 1º vencimento</th><th>Parcelas</th><th class="n">💸 Valor da Parcela</th><th>Livre em</th><th>Status</th><th></th></tr></thead><tbody>${l.map(([k, d]) => `<tr><td>${e(d.nome)}</td><td>${e(d.credor || '')}</td><td class="n">${rs(d.ini || 0, Core.moedaDe(d))}</td><td class="n" style="background:var(--am2)">${rs(saldoDiv(d), Core.moedaDe(d))}</td><td class="m">${br(d.venc)}</td><td class="m">${d.pagas || 0} de ${d.parc || 1} pagas</td><td class="n">${rs(d.vparc || 0, Core.moedaDe(d))}</td><td class="m">${d.status === 'Finalizado' ? '✅' : d.venc ? (x => MES[+x.slice(5, 7) - 1] + '/' + x.slice(0, 4))(Core.somaMes(d.venc, (d.parc || 1) - 1)) : '—'}</td><td class="m">${e(d.status)}</td><td class="m"><button class="lk" data-a="divida" data-i="${k}">Editar</button></td></tr>`).join('') || '<tr><td colspan="10" class="vazio">Nenhuma dívida cadastrada.</td></tr>'}</tbody></table></div>`;
};
T.metas = () => {
  const l = ordena(S.metas), g = l.reduce((s, x) => s + (Core.moedaDe(x[1]) ? 0 : x[1].guard || 0), 0), pt = r2(investido().t + saldoTotal());
  return `<div class="tit"><h1>🎯 Metas</h1><button class="bt" data-a="meta">Nova meta</button></div><p>💰 Com um patrimônio total de <b>${rs(pt)}</b><br>➡️ ${pt > 0 ? pc(g / pt) : '0,0%'} está guardado para as metas, totalizando <b>${rs(g)}</b>${mini(z => l.reduce((s, x) => s + (Core.moedaDe(x[1]) === z ? x[1].guard || 0 : 0), 0))}</p>
<div class="metas">${l.map(([k, m]) => { const p = m.meta ? Math.min(1, (m.guard || 0) / m.meta) : 0, f = Math.max(0, (m.meta || 0) - (m.guard || 0)); return `<article class="meta"><h2>${e(m.nome)}</h2><div class="im"${/^[\w-]+$/.test(m.img || '') && !window.CEL ? ` style="background-image:url('/_blob/${m.img}')"` : ''}>${m.img && !window.CEL ? '' : e(m.emoji || '🎯')}</div><div class="pg">${pc(p)}<div class="bar"><i style="width:${p * 100}%"></i></div></div><dl><dt><b>🎯 Meta</b></dt><dd><b>${rs0(m.meta || 0, Core.moedaDe(m))}</b></dd><dt>Guardar no mês</dt><dd>${rs0(m.mes || 0, Core.moedaDe(m))}</dd><dt>Total guardado</dt><dd>${rs0(m.guard || 0, Core.moedaDe(m))}</dd><dt>Falta</dt><dd>${rs0(f, Core.moedaDe(m))}</dd><dt>Meses restantes</dt><dd>${f ? m.mes ? Math.ceil(f / m.mes) : '—' : 0}</dd></dl><div class="ac"><button class="lk" data-a="guarda" data-i="${k}">Guardar valor</button><button class="lk" data-a="meta" data-i="${k}">Editar</button></div></article>`; }).join('')}</div>`;
};
T.cadastro = () => {
  const tc = (p, tit, sub) => `<section><header><h2>${tit}</h2><button class="bt" data-a="cat" data-p="${p}">Adicionar</button></header><div class="rola" style="max-height:420px;overflow:auto"><table><tr><th>Categoria</th><th>${sub}</th><th></th></tr>${Object.entries(S.cats).filter(x => x[1].tipo === p).sort((a, b) => a[1].ord - b[1].ord).map(([k, c]) => `<tr><td>${e(c.nome)}</td><td class="nota">${e(p === 'D' ? c.grupo : c.desc || '')}</td><td class="n"><button class="lk" data-a="cat" data-i="${k}">Editar</button></td></tr>`).join('')}</table></div></section>`;
  const D = S.cfg.drive || {}, rg = Object.entries(S.regras).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
  return `<div class="tit"><h1>⚙️ Cadastro</h1></div><div class="cads">
${tc('D', '🕹️ Categorias de gastos', 'Grupo')}${tc('R', '💰 Categorias de entradas', 'Descrição')}
<section><header><h2>🏦 Contas Bancárias</h2><button class="bt" data-a="conta">Adicionar</button></header><div class="rola"><table><tr><th>Conta</th><th class="n">Saldo inicial</th><th class="n">Saldo hoje</th><th></th></tr>${ordena(S.contas).map(([k, c]) => `<tr><td>${selo(c)}${e(c.nome)}</td><td class="n">${rs(c.ini || 0, md(k))}</td><td class="n amar">${rs(Core.saldo(S, k), md(k))}</td><td class="n"><button class="lk" data-a="ajusta" data-i="${k}">Ajustar saldo</button><button class="lk" data-a="conta" data-i="${k}">Editar</button></td></tr>`).join('')}</table></div></section>
<section><header><h2>💳 Cartões de Crédito</h2><button class="bt" data-a="cartao">Adicionar</button></header><div class="rola"><table><tr><th>Cartão</th><th>Fecha</th><th>Vence</th><th class="n">Limite</th><th></th></tr>${ordena(S.cartoes).map(([k, c]) => `<tr><td>${selo(c)}${e(c.nome)}</td><td>${c.fecha}</td><td>${c.vence}</td><td class="n">${rs(c.limite || 0, mdc(k))}</td><td class="n"><button class="lk" data-a="cartao" data-i="${k}">Editar</button></td></tr>`).join('')}</table></div></section>
${window.CEL ? `<section class="pri"><header><h2>☁️ Dados neste aparelho</h2></header><div class="in"><p style="margin-top:0">Uma cópia completa fica guardada aqui, por isso o planner abre sem internet. O que você muda vai para a planilha privada do seu Drive e entra no planner do Claude na próxima vez que ele for aberto.</p>
<p><b>${e(CEL.texto() || 'Ainda não atualizou')}</b>${CEL.erro() ? `<br>${e(CEL.erro())}` : ''}</p><div class="lin"><button class="bt" data-a="atualiza">Atualizar agora</button><button class="bt c" data-a="baixa">Baixar backup</button><button class="bt c" data-a="excel">Baixar em Excel</button></div>
<p style="margin-bottom:0"><button class="lk" data-a="desliga">Desconectar este aparelho e apagar os dados daqui</button></p></div></section>` : `<section><header><h2>☁️ Dados e backup</h2></header><div class="in"><p style="margin-top:0">Tudo que você muda fica salvo na internet, dentro deste artefato, e aparece em qualquer aparelho com a sua conta. O backup no Drive é uma cópia extra, que continua lá mesmo se o artefato for apagado.</p>
<p>${D.on ? `✅ Backup automático no Google Drive ligado. Último: <b>${D.ult ? new Date(D.ult).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'ainda não feito'}</b>` : 'Backup automático no Google Drive desligado.'}</p>
<div class="lin"><button class="bt" data-a="drive">${D.on ? 'Fazer backup agora' : 'Ligar backup no Drive'}</button>${D.on ? '<button class="lk" data-a="driveoff">Desligar</button>' : ''}</div>
<div class="lin" style="margin-top:12px"><button class="bt c" data-a="baixa">Baixar backup</button><button class="bt c" data-a="excel">Baixar em Excel</button><button class="bt c" data-a="restaura">Restaurar backup</button></div></div></section>
${window.Nuvem ? `<section><header><h2>📱 iPhone, site e Mac</h2></header><div class="in"><p style="margin-top:0"><b>iPhone e site:</b> ${Nuvem.est.s === 'erro' ? `⚠️ ${e(Nuvem.est.msg)}` : Nuvem.est.s === 'anda' ? 'sincronizando com a planilha do Drive…' : Nuvem.est.ult ? `✅ sincronizado às ${new Date(Nuvem.est.ult).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'aguardando'}. <button class="lk" data-a="sinc">Sincronizar agora</button></p>
<div class="lin"><button class="bt" data-a="qr">Conectar iPhone</button><button class="bt c" data-a="abresite">Abrir no computador</button></div>
<p style="margin-bottom:0"><b>Mac:</b> ${instEst === 'available' ? '<button class="bt c" data-a="instmac">Instalar como app</button>' : instEst === 'installed' ? 'já instalado. <button class="lk" data-a="instmac">Abrir</button>' : 'abra este planner no app do Claude para Mac, clique no nome dele no topo e escolha <b>Install as app</b>.'}</p></div></section>` : ''}`}
<section><header><h2>👉 Configurações gerais</h2></header><div class="in frm">${campo('g-nome', 'Seu nome', `data-ch="gnome" value="${e(S.cfg.nome || '')}"`, 't2')}
${campo('g-pro', 'Como seu nome aparece nos extratos', `data-ch="glista" data-k="proprios" value="${e((S.cfg.proprios || []).join(', '))}"`, 't2')}${campo('g-exc', 'Mas conta como ganho ou gasto se tiver no nome', `data-ch="glista" data-k="excecoes" value="${e((S.cfg.excecoes || []).join(', '))}"`, 't2')}${campo('g-inv', 'Palavras de aplicação e resgate', `data-ch="glista" data-k="invest" value="${e((S.cfg.invest || []).join(', '))}"`, 't2')}
<p class="nota t2" style="margin:0">Um Pix com o seu nome é transferência entre as suas contas: não entra como ganho nem gasto. O campo acima é para os casos em que o seu nome aparece, mas o dinheiro entrou ou saiu de verdade. Por exemplo, o nome da sua empresa ou de uma carteira que paga contas por você.</p></div></section>
<section class="lar"><header><h2>🧠 Nomes que o planner aprendeu</h2><span class="nota">${S.hist.size} nomes com categoria</span></header><div class="in"><p style="margin-top:0">Quando você dá uma categoria a um lançamento, os próximos com o mesmo nome entram com ela. Pix para pessoas é a exceção: eu só mostro a categoria da última vez, e você decide. ${rg.length ? 'Escolhas mais recentes:' : 'Por enquanto, vale o histórico que veio da planilha.'}</p>${rg.length ? `<div class="rola" style="max-height:300px;overflow:auto"><table><tr><th>Nome</th><th>Categoria</th><th></th></tr>${rg.slice(0, 200).map(([c, r]) => `<tr><td>${e(r.n)}${r.fixo ? ' <span class="tag">👤 sempre</span>' : ''}</td><td>${e(catN(r.k))}</td><td class="n"><button class="lk" data-a="esquece" data-i="${e(c)}">Esquecer</button></td></tr>`).join('')}</table></div>` : ''}</div></section></div>`;
};

/* ================= categorias e aprendizado ================= */
const pDe = (t, r) => t === 'lan' ? r.p : r.x < 0 ? 'R' : 'D';
const pessoa = r => Core.ehPessoa(r.t, S.cfg), ultima = (r, p) => pessoa(r) ? S.hist.ult.get(Core.chave(r.t, p, S.cfg))?.k : '';
const aprende = (t, r, k) => { const c = Core.chave(r.t, pDe(t, r), S.cfg); if (Core.semNome(c) || pessoa(r)) return null; W('base/regras', { m: { [c]: k ? { k, n: Core.nomeBase(r.t, S.cfg), t: Date.now() } : null } }); return c; };
function menuCat(alvo, p, fn, semVazio, ult, reb) { escolhe(alvo, [...(reb && p === 'R' ? [{ v: '@n', n: '🤝 Reembolso de conta dividida', g: 'Não é renda' }, { v: '@p', n: '↪️ Só passou por mim', g: 'Não é renda' }] : reb && p === 'D' ? [{ v: '@p', n: '↪️ Só passou por mim', g: 'Não é gasto meu' }] : []), ...(ult ? [{ v: ult, n: catN(ult), g: 'Da última vez' }] : []), ...(semVazio ? [] : [{ v: '', n: 'Sem categoria', g: ult || reb ? 'Todas' : '' }]), ...listaCat(p).map(([k, c]) => ({ v: k, n: c.nome, g: c.tipo === 'N' ? 'Não conta como ganho ou gasto por categoria' : c.grupo }))], v => v === '+' ? formCat({ p, depois: fn, alvo }) : fn(v), { busca: true, extra: '+ Nova categoria' }); }
function categoriza(t, i, k) {
  const r = acha(t, i); if (!r) return; const p = pDe(t, r), ant = ultima(r, p), ch = Core.chave(r.t, p, S.cfg); if (k === '@n') return formReemb(i); poeLinha(r, pat(k, r)); if (k[0] === '@') return toast('Marcado como repasse: não conta como entrada nem como gasto.');
  if (pessoa(r)) { if (k && k === ant && !S.hist.fixo.has(ch) && !Core.semNome(ch)) toast(`De novo ${catN(k)} para esta pessoa.`, 'Usar sempre', () => { W('base/regras', { m: { [ch]: { k, n: Core.nomeBase(r.t, S.cfg), t: Date.now(), fixo: 1 } } }); toast('Pronto. Os próximos Pix para esta pessoa já entram com essa categoria.'); }, 10); return; }
  const c = aprende(t, r, k); if (!k || !c) return;
  const ig = [['lan', S.lan], ['cre', S.cre]].flatMap(([u, l]) => l.filter(x => x._i !== i && !x.k && !x.dup && !x.an && Core.chave(x.t, pDe(u, x), S.cfg) === c));
  if (ig.length) toast(`${ig.length} ${ig.length > 1 ? 'outros iguais ainda estão' : 'outro igual ainda está'} sem categoria.`, 'Aplicar ' + (ig.length > 1 ? 'a todos' : 'também'), () => { ig.forEach(x => poeLinha(x, { k })); toast('Pronto, categoria aplicada.'); }, 12);
}
function formCat({ i, p, depois, alvo } = {}) {
  const c = i ? cat(i) : { nome: '', tipo: p, grupo: p === 'D' ? 'Estilo de Vida' : 'Receitas' }, volta = pop.open && depois ? [...pop.childNodes] : null, cls = pop.className, vf = popFn;
  const usos = i ? S.lan.concat(S.cre).filter(r => r.k === i).length : 0;
  if (volta) pop.replaceChildren();
  const sai = () => { if (volta) { pop.replaceChildren(...volta); pop.className = cls; popFn = vf; } else fecha(); };
  abre(i ? 'Editar categoria' : c.tipo === 'D' ? 'Nova categoria de gasto' : 'Nova categoria de entrada', `<div class="frm">${campo('c-nome', 'Nome (pode começar com um emoji)', `value="${e(c.nome)}" maxlength="50" placeholder="${c.tipo === 'D' ? '🐶 Pet' : '🎤 Palestras'}"`, 't2')}<div class="lin t2" style="gap:2px">${(c.tipo === 'D' ? '🏠🚗🛒💡🌐📞💊🐶👶🎓🎮🎬✈️🍔☕👕🎁💪🧾🔧' : '💰🤑💼📈🎤🏷️🎁💸🏠🪙').match(/\p{Extended_Pictographic}\uFE0F?/gu).map(x => `<button class="ic" style="font-size:19px" data-a="emo" data-v="${x}" aria-label="Usar ${x}">${x}</button>`).join('')}</div>${c.tipo === 'D' ? selec('c-gr', 'Grupo no orçamento', opts(GRUPOS.map(x => [x, x]), c.grupo), 't2') : campo('c-desc', 'Descrição', `value="${e(c.desc || '')}"`, 't2')}</div>${usos ? `<p class="nota" style="margin:0">Usada em ${usos} lançamentos. Mudar o nome atualiza todos.</p>` : ''}`,
    `${i ? '<button class="bt p esq" data-a="delc">Excluir</button>' : ''}<button class="bt c" data-a="saic">Cancelar</button><button class="bt" data-a="okc">Salvar</button>`, { fn: 'okc' });
  $('#c-nome').focus(); A.saic = sai; A.emo = b => { const i = $('#c-nome'); i.value = b.dataset.v + ' ' + i.value.replace(/^[^\p{L}\p{N}]+/u, ''); i.focus(); };
  A.okc = () => { const nome = val('c-nome'); if (!nome) return erro('Dê um nome para a categoria.'); if (Object.entries(S.cats).some(([k, x]) => k !== i && x.tipo === c.tipo && Core.limpo(x.nome) === Core.limpo(nome))) return erro('Já existe uma categoria com esse nome.'); const id = i || novoId('c'); W('base/categorias', { list: { [id]: { nome, tipo: c.tipo, grupo: c.tipo === 'D' ? val('c-gr') : 'Receitas', ord: c.ord || Date.now(), ...(c.tipo === 'R' ? { desc: val('c-desc') } : {}) } } }); sai(); deriva(); if (depois) depois(id); };
  A.delc = () => { const vai = () => { S.lan.concat(S.cre).filter(r => r.k === i).forEach(r => poeLinha(r, { k: null })); Object.entries(S.regras).filter(x => x[1].k === i).forEach(([k]) => W('base/regras', { m: { [k]: null } })); W('base/categorias', { list: { [i]: null } }); toast('Categoria excluída.'); }; confirma('Excluir categoria', `Excluir ${e(c.nome)}?${usos ? ` Os ${usos} lançamentos dela ficam sem categoria.` : ''}`, 'Excluir', vai); };
}
/* categorizar em lote: um nome por linha */
function lote(mant) {
  mant = mant instanceof Map ? mant : null;
  const g = new Map(), { l, c } = semCat();
  [['lan', l], ['cre', c]].forEach(([t, x]) => x.forEach(r => { const p = pDe(t, r), pes = pessoa(r), ch = Core.chave(r.t, p, S.cfg) + (pes ? '|' + r._i : '') + (r._m ? '|' + r._m : ''); let q = g.get(ch); if (!q) g.set(ch, q = { ch, pes, pix: Core.ehPix(r.t) && !Core.ehProprio(r.t, S.cfg), u: ultima(r, p), d: r.d, n: Core.semDev(Core.nomeBase(r.t, S.cfg)), p, m: r._m, x: 0, r: [], ex: r.t, s: Core.sugere(r.t, p, S.hist, S.cfg, t === 'cre'), o: pes ? '' : Core.pista(r.t, p, S.hist, S.cfg)?.o || '', c: r.c, cr: t === 'cre' }); if (r.d > q.d) { q.d = r.d; q.c = r.c; q.cr = t === 'cre'; } q.x += Math.abs(r.x); q.r.push(r); }));
  const L = [...g.values()].sort((a, b) => !!b.s - !!a.s || !!a.pes - !!b.pes || (a.pes ? (a.n < b.n ? -1 : a.n > b.n ? 1 : a.d < b.d ? 1 : -1) : b.r.length - a.r.length || b.x - a.x)); L.forEach(q => q.k = mant?.get(q.ch) ?? q.s?.k ?? ''); if (mant) L.forEach(q => { if (mant.has(q.ch)) q.mao = 1; });
  const ab = q => q.pes ? 2 : q.s ? 0 : 1, conta = () => [0, 1, 2].map(i => L.filter(q => !q.ok && ab(q) === i).length); let N = conta(), lim = 120, aba = N[lote.aba || 0] ? lote.aba || 0 : Math.max(0, N.findIndex(x => x));
  const daAba = () => L.filter(q => !q.ok && ab(q) === aba), des = () => { N = conta(); if (!N[aba]) { aba = N.findIndex(x => x); if (aba < 0) { fecha(); return toast('Tudo categorizado.'); } } const n = daAba().filter(q => q.k).reduce((s, q) => s + q.r.length, 0); const y = pop.querySelector('.pv')?.scrollTop || 0;
    abre('Categorizar em lote', `<p style="margin:0">${['A categoria já vem preenchida: pelo que você escolheu antes, pelo nome da loja ou pelo que pesquisei. Clique em <b>Aplicar</b> só nas linhas com que concordar. As outras continuam sem categoria.', 'Lojas variadas ou com nome que não diz o que vendem. Escolha a categoria das que lembrar e clique em <b>Aplicar</b>. As outras continuam sem categoria.', 'Pix para pessoas aparece um por um, porque o nome não diz o que você pagou. Escolha a categoria e clique em <b>Aplicar</b> só nos que quiser.'][aba]} Se eu errar quem é pessoa e quem é loja, clique na etiqueta para trocar.</p><div class="lin">${[['Com sugestão', 0], ['Para você olhar', 1], ['👤 Pix com pessoas', 2]].filter(x => N[x[1]]).map(([n, v]) => `<button class="bt${aba === v ? '' : ' c'}" data-a="laba" data-v="${v}">${n} (${N[v]})</button>`).join('')}</div><div class="pv lote" style="max-height:52vh"><table><tr><th>Nome</th><th>Itens</th><th>Total</th><th>Tipo</th><th>Categoria</th></tr>${L.map((q, j) => [q, j]).filter(([q]) => !q.ok && ab(q) === aba).slice(0, lim).map(([q, j]) => `<tr><td title="${e(q.ex)}">${e(q.n)}${q.pix ? ` <button class="tag" data-a="ltipo" data-j="${j}" title="Trocar">${q.pes ? '👤 pessoa' : '🏪 loja'}</button>` : ''}${q.o ? `<br><span class="nota">${e(q.o)}</span>` : ''}${aba ? `<br><span class="nota">${q.r.length > 1 ? 'última em ' : ''}${br(q.d)} · ${e((q.cr ? S.cartoes : S.contas)[q.c]?.nome || '')}${q.cr ? ' crédito' : ''}</span>` : ''}</td><td class="n">${q.r.length}</td><td class="n">${rs(q.x, q.m)}</td><td>${q.p === 'R' ? 'Entrada' : 'Saída'}</td><td><div class="apl"><span><button class="ch${q.k ? '' : ' v'}" data-a="lcat" data-j="${j}">${e(q.k ? catN(q.k) : '+ categoria')}</button>${q.s && q.k === q.s.k ? ` <span class="tag h">${{ hist: 'histórico', nome: 'pelo nome', pesq: 'pesquisei' }[q.s.de] || 'automático'}</span>` : ''}${q.pes && q.u && !q.k ? ` <button class="lk" data-a="lult" data-j="${j}">Última: ${e(catN(q.u))}</button>` : ''}</span>${q.k ? `<button class="bt" data-a="lum" data-j="${j}" aria-label="Aplicar ${e(catN(q.k))} em ${e(q.n)}">Aplicar</button>` : ''}</div></td></tr>`).join('')}</table></div>${N[aba] > lim ? `<button class="lk" data-a="lmais">Mostrar mais ${Math.min(120, N[aba] - lim)}</button>` : ''}`,
      `${n ? `<button class="lk esq" data-a="lok">Aplicar todas desta aba (${n} ${n === 1 ? 'item' : 'itens'})</button>` : ''}<button class="bt c" data-a="fecha">Fechar</button>`, { lg: 1 }); pop.querySelector('.pv').scrollTop = y; };
  A.lcat = b => menuCat(b, L[b.dataset.j].p, k => { const q = L[b.dataset.j]; q.k = k; q.mao = 1; des(); }, false, L[b.dataset.j].u, L[b.dataset.j].r.every(r => r._p.startsWith('lanc/')));
  A.laba = b => { aba = lote.aba = +b.dataset.v; lim = 120; pop.querySelector('.pv').scrollTop = 0; des(); };
  A.lult = b => { const q = L[b.dataset.j]; q.k = q.u; q.mao = 1; des(); };
  A.ltipo = b => { const q = L[b.dataset.j], m = new Map(L.filter(z => z.mao && z !== q).map(z => [z.ch, z.k])), y = pop.querySelector('.pv').scrollTop; W('base/nomes', { m: { [q.n]: q.pes ? 'e' : 'p' } }); deriva(); lote(m); pop.querySelector('.pv').scrollTop = y; };
  A.lmais = () => { lim += 120; des(); };
  /* grava só as linhas pedidas e guarda como estavam, para o Desfazer */
  const aplica = Q => {
    const volta = [], R = {}, RV = {}; let n = 0;
    Q.forEach(q => { q.ok = 1; q.r.forEach(r => { const a = pat(q.k, r); volta.push([r, Object.fromEntries(Object.keys(a).map(z => [z, r[z] ?? null]))]); poeLinha(r, a); n++; }); const ch = q.ch.split('|')[0]; if (q.mao && q.k[0] !== '@' && !q.pes && !Core.semNome(q.ch)) { RV[ch] = S.regras[ch] || null; R[ch] = { k: q.k, n: q.n, t: Date.now() }; } });
    if (Object.keys(R).length) W('base/regras', { m: R }); des();
    toast(Q.length === 1 ? `${Q[0].n.slice(0, 40)}: ${catN(Q[0].k)}${n > 1 ? `, em ${n} itens` : ''}.` : `${n} itens categorizados.`, 'Desfazer', () => { volta.forEach(([r, a]) => poeLinha(r, a)); if (Object.keys(RV).length) W('base/regras', { m: RV }); Q.forEach(q => q.ok = 0); if (pop.open && pop.querySelector('.pv.lote')) des(); });
  };
  A.lum = b => aplica([L[b.dataset.j]]); A.lok = () => aplica(daAba().filter(q => q.k));
  des();
}

/* ================= importar extrato e fatura ================= */
let I = null;
function xlsx() { return window.XLSX ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/xlsx.full.min.js'; s.onload = ok; s.onerror = () => no(new Error('Não consegui carregar o leitor de Excel. Tente de novo ou use CSV ou OFX.')); document.head.append(s); }); }
const carrega = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => no(new Error('Não consegui carregar o leitor de PDF. Tente de novo ou use CSV.')); document.head.append(s); });
async function lePdf(buf) {
  const U = 'lib/'; if (!window.pdfjsLib) { await carrega(U + 'pdf.min.js'); await carrega(U + 'pdf.worker.min.js'); }
  let d; try { d = await pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise; } catch (x) { throw new Error(x?.name === 'PasswordException' ? 'Este PDF tem senha. Salve uma cópia sem senha ou use CSV.' : 'Não consegui abrir este PDF.'); }
  const out = [];
  for (let p = 1; p <= d.numPages; p++) {
    const it = (await (await d.getPage(p)).getTextContent()).items.filter(i => i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width })), L = [];
    it.sort((a, b) => b.y - a.y || a.x - b.x).forEach(i => { const l = L.find(q => Math.abs(q.y - i.y) < 2.5); l ? l.i.push(i) : L.push({ y: i.y, i: [i] }); });
    L.forEach(l => { l.i.sort((a, b) => a.x - b.x); let cur = '', partes = []; l.i.forEach((i, j) => { const o = l.i[j - 1], v = o ? i.x - (o.x + o.w) : 0; if (o && v > 1.2) cur += ' '; if (o && /,\d{2}\s*-?$/.test(cur.trim()) && /^\d{1,2}([\/ ]|$)/.test(i.s.trim())) { partes.push(cur); cur = ''; } cur += i.s; }); partes.push(cur); out.push(...partes); });
  }
  return out;
}
const PAPEL = [['', 'Ignorar'], ['data', '📅 Data'], ['nome', '🏷️ Nome'], ['valor', '💸 Valor'], ['entrada', 'Valor de entrada'], ['saida', 'Valor de saída'], ['parcela', 'Parcela'], ['tipo', 'Tipo (C/D)']];
function importar(t) { const o = t === 'ext' ? S.contas : S.cartoes, u = ls.g('ult-' + t); I = { t, passo: 1, c: o[u] ? u : ordena(o)[0]?.[0] || '', venc: '' }; if (t === 'fat') vencPadrao(); passo1(); }
function vencPadrao() { const c = S.cartoes[I.c]; if (c) I.venc = Core.vencFatura({ fecha: c.fecha, vence: c.vence }, Core.somaMes(hoje(), -1)); }
const passos = n => `<div class="passo">${['Arquivo', 'Colunas', 'Conferir'].map((x, i) => i + 1 === n ? `<b>${i + 1}. ${x}</b>` : `<span>${i + 1}. ${x}</span>`).join('<span>›</span>')}</div>`;
function passo1() {
  const ex = I.t === 'ext', o = ex ? S.contas : S.cartoes, im = Object.entries(S.imps).filter(x => x[1].tipo === I.t).sort((a, b) => b[1].em - a[1].em).slice(0, 4);
  abre(ex ? '🏦 Importar Extrato' : '🧾 Importar Fatura', `${passos(1)}<div class="frm">${selec('i-c', ex ? 'De qual conta é o extrato?' : 'De qual cartão é a fatura?', opts(ordena(o).map(([k, c]) => [k, c.nome]), I.c), ex ? 't2' : '')}${ex ? '' : campo('i-v', 'Vencimento da fatura', `type="date" value="${I.venc}"`)}</div>
<label class="solta" id="solta"><input type="file" id="i-arq" accept=".ofx,.csv,.xlsx,.xls,.txt${ex ? '' : ',.pdf'}"><b>Escolher arquivo</b><span class="nota">ou arraste para cá · OFX, CSV${ex ? ' ou Excel' : ', Excel ou PDF'}</span></label>
${im.length ? `<div><b>Últimas importações</b>${im.map(([k, x]) => `<div class="lin" style="justify-content:space-between"><span class="nota">${new Date(x.em).toLocaleDateString('pt-BR')} · ${e(o[x.c]?.nome || '')} · ${e(x.arq)} · ${x.n} ${x.n === 1 ? 'item' : 'itens'}</span><button class="lk" data-a="desfaz" data-i="${k}">Desfazer</button></div>`).join('')}</div>` : ''}`, `<button class="bt c" data-a="fecha">Cancelar</button>`);
  const z = $('#solta'); ['dragenter', 'dragover'].forEach(n => z.addEventListener(n, v => { v.preventDefault(); z.classList.add('on'); })); ['dragleave', 'drop'].forEach(n => z.addEventListener(n, v => { v.preventDefault(); z.classList.remove('on'); })); z.addEventListener('drop', v => v.dataTransfer.files[0] && leArquivo(v.dataTransfer.files[0]));
}
async function leArquivo(f) {
  I.c = val('i-c'); if (I.t === 'fat') { I.venc = val('i-v'); if (!I.venc) return erro('Informe o vencimento da fatura antes de escolher o arquivo.'); }
  if (!I.c) return erro('Cadastre uma conta ou cartão primeiro, na aba Cadastro.');
  I.arq = f.name; const ext = f.name.split('.').pop().toLowerCase(); I.inv = null; I.ano = I.t === 'fat' ? +I.venc.slice(0, 4) : undefined;
  try {
    const buf = await f.arrayBuffer(); let g;
    if (ext === 'pdf') {
      if (I.t === 'ext') throw new Error('PDF funciona só para fatura. Para o extrato, exporte em OFX, CSV ou Excel no app do banco.');
      const r = Core.pdfLinhas(await lePdf(buf), I.ano, I.venc); if (!r.length) throw new Error('Não consegui reconhecer as compras deste PDF. Tente a fatura em CSV, OFX ou Excel.');
      I.g = null; I.fora = 0; I.aviso = 'Li as compras do PDF. Compare o total com o da fatura antes de importar, porque cada banco monta o PDF de um jeito.'; return prepara(r);
    }
    if (['xlsx', 'xls', 'xlsm'].includes(ext)) { await xlsx(); const wb = XLSX.read(buf, { type: 'array' }); g = wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '', blankrows: false })).sort((a, b) => b.length - a.length)[0]; }
    else { const tx = Core.texto(buf); if (ext === 'ofx' || /<OFX>|OFXHEADER/i.test(tx.slice(0, 2000))) { const o = Core.ofx(tx); if (!o.rows.length) throw new Error('Não achei nenhuma transação neste OFX.'); I.g = null; I.aviso = o.cartao && I.t === 'ext' ? 'Este arquivo parece ser de cartão de crédito. Se for, volte e use Importar Fatura.' : ''; I.fora = 0; return prepara(o.rows); } g = Core.csv(tx); if (Core.ehWise(g)) { const w = Core.wise(g), q = I.t === 'ext' ? md(I.c) : mdc(I.c); if (I.t === 'fat') throw new Error('Este arquivo é um extrato da Wise. Volte e use Importar Extrato.'); if (w.moeda !== q) throw new Error(`Este extrato da Wise está em ${sb(w.moeda)}. Escolha uma conta nessa moeda. Se ainda não tiver, crie em Cadastro.`); if (!w.rows.length) throw new Error('Este extrato da Wise não tem movimentações.'); I.g = null; I.fora = 0; I.aviso = ''; return prepara(w.rows); } }
    if (!g || !g.length) throw new Error('O arquivo está vazio.');
    I.g = g.map(r => [...r]); I.h = Core.cabecalho(I.g); I.p = Core.papeis(I.g, I.h); I.sig = assina(); const m = S.cfg.mapas?.[I.sig]; if (m && m.length === I.p.length) I.p = [...m]; passo2();
  } catch (x) { erro(x.message || 'Não consegui ler este arquivo.'); }
}
const assina = () => 'm' + (I.h >= 0 ? I.g[I.h] : [I.g[0].length]).map(x => Core.limpo(x)).join('_').replace(/ /g, '-').slice(0, 120);
function passo2() {
  const L = I.p.length, ini = Math.max(0, I.h - 1), mostra = v => typeof v === 'number' ? (v > 30000 && v < 70000 && Core.data(v) && Number.isInteger(v) ? br(Core.data(v)) : nf.format(v)) : v, r = Core.linhas(I.g, I.h, I.p, I.ano);
  abre(I.t === 'ext' ? '🏦 Importar Extrato' : '🧾 Importar Fatura', `${passos(2)}<p style="margin:0">Confirme o que é cada coluna. Preciso saber qual é a <b>data</b>, qual é o <b>nome</b> e qual é o <b>valor</b>.</p>
<div class="pv"><table><tr>${I.p.map((p, i) => `<th><select class="cx" id="pp-${i}" data-ch="papel" data-j="${i}" aria-label="Coluna ${i + 1}">${opts(PAPEL, p)}</select></th>`).join('')}</tr>${I.g.slice(ini, ini + 9).map((x, j) => `<tr class="${ini + j === I.h ? 'cab' : ini + j < I.h ? 'fora' : ''}">${Array.from({ length: L }, (_, i) => `<td class="${I.p[i] && ini + j > I.h ? 'sel' : ''}">${e(mostra(x[i] ?? ''))}</td>`).join('')}</tr>`).join('')}</table></div>
<div class="lin"><label class="lin">Os títulos estão na linha <input id="i-h" data-ch="linhah" type="number" min="0" max="${Math.min(60, I.g.length)}" value="${I.h + 1}" style="width:80px"></label><span class="nota">0 se o arquivo não tiver títulos</span></div>
<p class="nota" style="margin:0">${r.rows.length} transações reconhecidas${r.fora ? `, ${r.fora} linhas sem data ou valor ficam de fora` : ''}.</p>`, `<button class="bt c" data-a="ivolta">Voltar</button><button class="bt" data-a="iprox"${r.rows.length ? '' : ' disabled'}>Continuar</button>`, { lg: 1 });
}
const A_iprox = () => { const f = k => I.p.includes(k); if (!f('data')) return erro('Escolha a coluna da data.'); if (!f('nome')) return erro('Escolha a coluna do nome.'); if (!f('valor') && !f('entrada') && !f('saida')) return erro('Escolha a coluna do valor.'); W('base/geral', { mapas: { [I.sig]: I.p } }); const r = Core.linhas(I.g, I.h, I.p, I.ano); I.fora = r.fora; I.aviso = ''; prepara(r.rows); };
function prepara(rows) {
  const fat = I.t === 'fat'; if (I.inv === null) I.inv = fat && rows.filter(r => r.x < 0).length > rows.filter(r => r.x > 0).length;
  I.bruto = rows;
  I.r = rows.map(r => { const x = I.inv ? -r.x : r.x, p = fat ? (x < 0 ? 'R' : 'D') : x > 0 ? 'R' : 'D', s = r.rt ? { k: '@' + r.rt, de: 'regra' } : r.k ? { k: r.k, de: 'regra' } : Core.sugere(r.t, p, S.hist, S.cfg, fat); return { ...r, x: fat ? r2(x) : r2(Math.abs(x)), p, c: I.c, v: fat ? I.venc : r.d, n: fat ? r.n || Core.parcelaDe(r.t) : undefined, k: s?.k || '', de: s?.de, on: 1 }; });
  const nb = r => r._b ??= (Core.ehParc(r.pc || r.t) ? 'PARCELAMENTO' : Core.nomeBase(r.t, S.cfg)), at = (fat ? S.cre : S.lan).filter(r => r.c === I.c && !r.dup);
  fat ? Core.duplicados(I.r, at, r => [r.v.slice(0, 7), r.d, r.x, nb(r)].join('|'), r => [r.v.slice(0, 7), r.d, r.x].join('|')) : Core.duplicados(I.r, at, r => [r.d, r.p, r.x, nb(r)].join('|'), r => [r.d, r.p, r.x].join('|'));
  if (!fat) { Core.quita(I.r, at.filter(r => !r.s)); I.r.forEach(r => { if (r.pen && r.pen.k && !r.k) r.k = r.pen.k; }); }
  I.r.forEach(r => { if (r.ja === 'igual') r.on = 0; if (!fat && /^SALDO( DO DIA| ANTERIOR| FINAL|$)/.test(Core.limpo(r.t))) { r.on = 0; r.ja = 'saldo'; } });
  if (fat) pagamentos(at);
  if (fat) { const nv = I.r.filter(r => r.ja !== 'igual'), vv = new Set(nv); I.an = []; Core.parcelou([...nv, ...at], S.cats.c35 ? 'c35' : '').forEach((o, r) => { if (vv.has(r)) { Object.assign(r, o); if (o.k) r.de = 'regra'; } else if (o.an) I.an.push([r, o]); }); }
  I.r.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0); passo3();
}
/* toda fatura traz o pagamento da anterior: ele vai para o vencimento da fatura que quitou, e não para o desta */
function pagamentos(at) {
  const pg = r => r.p === 'R' && Core.ehPagamento(r.t), jaPg = at.filter(r => r.x < 0 && (r.k === FAT || Core.ehPagamento(r.t))), dia = 864e5, usado = new Set();
  const F = Core.faturas(S).map(f => ({ ...f })); if (!F.some(f => f.c === I.c && f.ym === I.venc.slice(0, 7))) F.push({ c: I.c, ym: I.venc.slice(0, 7), v: I.venc, falta: 0 });
  const novas = [];
  I.r.filter(pg).sort((a, b) => a.d < b.d ? -1 : 1).forEach(r => {
    r.k ||= FAT; if (r.ja === 'igual') return;
    const perto = jaPg.filter(q => !usado.has(q) && Math.abs(Date.parse(q.d) - Date.parse(r.d)) <= 12 * dia), um = perto.find(q => Math.abs(q.x - r.x) < .01), mesmo = perto.filter(q => q.d === r.d);
    const tem = um ? [um] : mesmo.length > 1 && Math.abs(mesmo.reduce((s, q) => s + q.x, 0) - r.x) < .01 ? mesmo : null;
    if (tem) { tem.forEach(q => usado.add(q)); r.ja = 'igual'; r.on = 0; r.v = tem[0].v; return; }
    if (r.ja) delete r.ja;
    const ps = Core.alocaPagamento(F, I.c, I.venc, r.x); ps.forEach((q, j) => { if (!j) { r.v = q.v; r.x = -q.x; } else novas.push({ ...r, v: q.v, x: -q.x }); });
  });
  I.r.push(...novas);
}
function passo3() {
  const fat = I.t === 'fat', on = I.r.filter(r => r.on), ja = I.r.filter(r => r.ja === 'igual').length, par = I.r.filter(r => r.ja === 'parecido').length, au = on.filter(r => r.k && !r.mao).length, mo = fat ? mdc(I.c) : md(I.c), sm = p => r2(on.filter(r => r.p === p && !(r.k === TR || r.k === AP || r.k?.[0] === '@')).reduce((s, r) => s + Math.abs(r.x), 0)), y = pop.querySelector('.pv.rev')?.scrollTop || 0;
  abre(fat ? '🧾 Importar Fatura' : '🏦 Importar Extrato', `${passos(3)}${I.aviso ? `<div class="av">${e(I.aviso)}</div>` : ''}<div class="lin" style="gap:6px 16px"><b>${on.length} para importar</b>${ja ? `<span><span class="tag">já existe</span> ${ja} que você já tinha, desmarcados</span>` : ''}${par ? `<span><span class="tag a">parecido</span> ${par} com mesma data e valor de outro item, confira</span>` : ''}${au ? `<span><span class="tag h">automático</span> ${au} já com categoria</span>` : ''}</div>
<div class="lin" style="gap:6px 16px"><span>${fat ? 'Compras' : 'Saídas'}: <b style="color:var(--fm)">${rs(sm('D'), mo)}</b></span><span>${fat ? 'Pagamentos e estornos' : 'Entradas'}: <b style="color:var(--fv)">${rs(sm('R'), mo)}</b></span>${fat ? `<span>Vencimento: <b>${br(I.venc)}</b></span>` : '<span class="nota">sem contar transferências</span>'}<label class="lin"><input type="checkbox" id="i-inv" data-ch="inverte"${I.inv ? ' checked' : ''}> ${fat ? 'Trocar compra por pagamento' : 'Trocar entrada por saída'}</label></div>
<div class="pv rev" style="max-height:50vh"><table><tr><th><input type="checkbox" id="i-tudo" data-ch="itudo" aria-label="Marcar todos"${on.length === I.r.length ? ' checked' : ''}></th><th>Data</th><th>Nome</th><th>Valor</th><th>Tipo</th><th>Categoria</th><th></th></tr>${I.r.map((r, j) => `<tr class="${r.on ? '' : 'fora'}"><td><input type="checkbox" id="ir-${j}" data-ch="ion" data-j="${j}" aria-label="Importar"${r.on ? ' checked' : ''}></td><td>${br(r.d)}</td><td title="${e(r.t)}">${e(r.t)}</td><td class="n">${rs(r.x, mo)}</td><td><span class="ch ${r.p}">${fat ? (r.p === 'D' ? 'Compra' : 'Pagamento') : r.p === 'D' ? 'Despesa' : 'Receita'}</span></td><td><button class="ch${r.k ? '' : ' v'}" data-a="icat" data-j="${j}"${r.an ? ' disabled' : ''}>${e(r.an ? '↩️ Anulada' : r.k ? catN(r.k) : '+ categoria')}</button></td><td>${fat && r.v.slice(0, 7) !== I.venc.slice(0, 7) ? `<span class="tag h">paga a de ${br(r.v).slice(3)}</span> ` : ''}${r.ja ? `<span class="tag${r.ja === 'parecido' ? ' a' : ''}">${{ igual: 'já existe', parecido: 'parecido', saldo: 'saldo' }[r.ja]}</span>` : r.pen ? '<span class="tag h">quita pendente</span>' : r.k && !r.mao ? '<span class="tag h">automático</span>' : ''}</td></tr>`).join('')}</table></div>`,
    `<button class="bt c" data-a="ivolta">Voltar</button><button class="bt" data-a="iok"${on.length ? '' : ' disabled'}>Importar ${on.length} ${on.length === 1 ? 'item' : 'itens'}</button>`, { lg: 1 });
  pop.querySelector('.pv').scrollTop = y;
}
function importa() {
  const fat = I.t === 'fat', on = I.r.filter(r => r.on), b = novoId('b'), por = {};
  on.forEach((r, j) => { const o = { d: r.d, v: r.v, t: r.t, c: r.c, x: r.x, o: j, b }; if (r.k) { if (r.k[0] === '@') o.rt = r.k[1]; else o.k = r.k; } if (r.cx) o.cx = r.cx; if (r.fid) o.fid = r.fid; if (r.pen) { o.f = r.pen.f; o.g = r.pen.g; for (const z of ['f', 'g']) if (o[z] == null) delete o[z]; } if (fat) { for (const z of ['n', 'an', 'pc']) if (r[z]) o[z] = r[z]; } else { o.p = r.p; o.s = 1; if (o.k === FAT && r.p === 'D') o.v = Core.vencPago(S, { ...r, _m: md(r.c) }) || r.v; } const p = fat ? 'cred/' + r.v.slice(0, 7) : 'lanc/' + r.d.slice(0, 7); (por[p] ||= {})[b + j.toString(36)] = o; });
  on.forEach(r => { if (r.pen && acha('lan', r.pen._i)) apagaLinha(r.pen); });
  Object.entries(por).forEach(([p, rows]) => W(p, { rows }));
  if (fat) (I.an || []).forEach(([r, o]) => { if (acha('cre', r._i)) poeLinha(r, { an: o.an, anb: b, ank: r.k || null, k: null }); });
  const R = {}; I.r.filter(r => r.mao && r.k?.[0] !== '@' && !pessoa(r) && !Core.semNome(Core.chave(r.t, r.p, S.cfg))).forEach(r => R[Core.chave(r.t, r.p, S.cfg)] = r.k ? { k: r.k, n: Core.nomeBase(r.t, S.cfg), t: Date.now() } : null); if (Object.keys(R).length) W('base/regras', { m: R });
  W('base/imports', { list: { [b]: { tipo: I.t, c: I.c, arq: I.arq, n: on.length, em: Date.now() } } }); ls.s('ult-' + I.t, I.c);
  const ds = on.map(r => r.v).sort(), u = ds.at(-1); if (u) { mes = +u.slice(5, 7); ano = +u.slice(0, 4); ls.s('mes', mes); ls.s('ano', ano); }
  const t = fat ? 'cre' : 'lan'; Object.assign(F[t], F0, { c: I.c }); pg[t] = 0; fecha(); location.hash = fat ? 'credito' : 'lancamentos';
  const falta = on.filter(r => !r.k && !r.an).length; toast(`${on.length === 1 ? '1 item importado' : on.length + ' itens importados'}.${falta ? ` ${falta} ainda sem categoria.` : ''}`, 'Desfazer', () => desfaz(b), 14); I = null;
}
function desfaz(b) { let n = 0; S.cre.filter(r => r.anb === b && r.b !== b).forEach(r => poeLinha(r, { an: null, anb: null, k: r.ank || null, ank: null })); S.lan.concat(S.cre).filter(r => r.b === b).forEach(r => { apagaLinha(r); n++; }); W('base/imports', { list: { [b]: null } }); toast(`Importação desfeita: ${n === 1 ? '1 item removido' : n + ' itens removidos'}.`); }

/* ================= backup ================= */
const pacote = () => { const d = {}; Object.keys(S.docs).forEach(p => d[p] = semNulo(S.docs[p])); return JSON.stringify({ app: 'planner-financeiro', versao: 1, em: new Date().toISOString(), docs: d }); };
const nomeBk = x => `planner-backup-${hoje()}.${x}`;
async function salva(nome, dado) { if (!downloads) return toast('O download só funciona com o artefato aberto no Claude.'); try { await downloads.save({ filename: nome, data: dado }); toast('Arquivo salvo.'); } catch (x) { if (x?.code !== 'declined') toast('Não consegui baixar o arquivo agora.'); } }
let bkAnda = false;
async function noDrive(mao) {
  if (bkAnda) return; if (!mcp) { if (mao) toast('O Google Drive só responde com o artefato aberto no Claude.'); return; }
  bkAnda = true; if (mao) toast('Enviando o backup para o Drive…');
  const f = (parentId) => mcp.callTool('Google Drive', 'create_file', { title: nomeBk('json'), textContent: pacote(), contentMimeType: 'application/json', disableConversionToGoogleType: true, ...(parentId ? { parentId } : {}) });
  try {
    const pasta = S.cfg.drive?.pasta;
    try { await f(pasta); } catch (x) { if (x?.code === 'tool_error' && pasta) await f(); else throw x; }
    bkMud = false; W('base/geral', { drive: { on: true, ult: Date.now() } }); if (mao) toast('Backup salvo no seu Google Drive.');
  } catch (x) {
    const m = { server_not_connected: 'O Google Drive não está conectado ao Claude.', needs_reauth: 'O Google Drive pede uma nova conexão nas configurações do Claude.', approval_required: 'O backup precisa da sua autorização.', not_in_manifest: 'O acesso ao Google Drive está desligado para este artefato.', selection_required: 'Escolha qual conta do Google Drive usar e tente de novo.' }[x?.code] || 'Não consegui salvar no Drive agora.';
    if (mao) toast(m + ' Você também pode usar Baixar backup.', null, null, 10); else { semAuto = true; toast('O backup automático no Drive não funcionou. ' + m, 'Tentar', () => noDrive(true), 12); }
  } finally { bkAnda = false; }
}
let bkT = 0, bkMud = false, semAuto = false;
function mudou() { bkMud = true; clearTimeout(bkT); bkT = setTimeout(() => { const d = S.cfg.drive; if (bkMud && !semAuto && d?.on && Date.now() - (d.ult || 0) > 20 * 36e5) noDrive(false); }, 45000); }
function restaura() {
  abre('Restaurar backup', `<p style="margin:0">Escolha um arquivo <b>planner-backup</b> (.json). Ele substitui <b>tudo</b> que está no planner agora.</p><label class="solta"><input type="file" id="r-arq" accept=".json"><b>Escolher backup</b></label>`, '<button class="bt c" data-a="fecha">Cancelar</button>');
  $('#r-arq').onchange = async v => {
    try {
      const j = JSON.parse(await v.target.files[0].text()); if (j.app !== 'planner-financeiro' || !j.docs) throw 0; const n = Object.entries(j.docs).filter(([p]) => /^(lanc|cred)\//.test(p)).reduce((s, [, d]) => s + Object.keys(d.rows || {}).length, 0);
      confirma('Restaurar backup', `Backup de ${new Date(j.em).toLocaleString('pt-BR')}, com ${n} lançamentos e compras. Substituir os dados atuais?`, 'Substituir', async () => {
        toast('Restaurando…'); try { for (const p in j.docs) if (/^(lanc|cred|base|orc)\/[\w-]+$/.test(p)) { await db.doc(p).set(j.docs[p]); existe.add(p); S.docs[p] = cl(j.docs[p]); } for (const p of Object.keys(S.docs)) if (!j.docs[p]) { await db.doc(p).delete(); existe.delete(p); delete S.docs[p]; } suja(); toast('Backup restaurado.'); } catch { toast('A restauração parou no meio. Tente de novo com o mesmo arquivo.', null, null, 12); }
      });
    } catch { erro('Este arquivo não é um backup do planner.'); }
  };
}
async function excel() {
  try { await xlsx(); } catch (x) { return toast(x.message); }
  const wb = XLSX.utils.book_new(), dt = d => br(d), ad = (n, l) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(l), n);
  ad('Lançamentos', S.lan.filter(r => !r.dup).map(r => ({ Data: dt(r.d), Vencimento: dt(r.v), Descrição: r.t, Fixa: r.f ? 'Sim' : '', Conta: S.contas[r.c]?.nome, Categoria: r.rt ? RT[r.rt].slice(3) + (r.rt === 'k' ? ': ' + catN(r.rk) : '') : r.k ? catN(r.k) : '', Lançamento: r.p === 'R' ? 'Receita' : 'Despesa', Moeda: r._m || 'BRL', Valor: r.x, 'Voltou ou é reembolso': r._re || r._ru || '', Status: r.s ? 'Pago' : 'Pendente' })));
  ad('Crédito', S.cre.filter(r => !r.dup).map(r => ({ Compra: dt(r.d), Cartão: S.cartoes[r.c]?.nome, Descrição: r.t, Categoria: r.an ? 'Anulada (virou parcelada)' : r.k ? catN(r.k) : '', Moeda: r._m || 'BRL', Valor: r.x, 'Voltou': r._re || '', Parcela: r.n || '1/1', Vencimento: dt(r.v) })));
  ad('Investimentos', Object.values(S.carteira).map(a => ({ Investimento: a.nome, Tipo: a.tipo, Moeda: Core.moedaDe(a) || 'BRL', Valor: a.valor, Atualizado: dt(a.em) })));
  salva(nomeBk('xlsx'), new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })]));
}

/* ================= formulários ================= */
function formLan(i) {
  const r = i ? acha('lan', i) : { d: hoje(), v: hoje(), t: '', c: ordena(S.contas)[0]?.[0], p: 'D', s: 1, x: '' }; let k = r.k || '';
  abre(i ? 'Editar lançamento' : 'Novo lançamento', `<div class="frm">${campo('l-t', 'Descrição', `value="${e(r.t)}" maxlength="300"`, 't2')}${selec('l-p', 'Lançamento', opts([['D', 'Despesa'], ['R', 'Receita']], r.p))}${campo('l-x', 'Valor', `inputmode="decimal" value="${r.x ? nf.format(r.x) : ''}" placeholder="0,00"`)}${campo('l-d', 'Data', `type="date" value="${r.d}"`)}${campo('l-v', 'Vencimento', `type="date" value="${r.v}"`)}${selec('l-c', 'Conta', opts(ordena(S.contas).map(([a, c]) => [a, c.nome + (Core.moedaDe(c) ? ` (${sb(Core.moedaDe(c))})` : '')]), r.c))}<div class="c"><span class="nota">Categoria</span><br><button class="ch${k || r.rt ? '' : ' v'}" id="l-k" data-a="lk">${e(k ? catN(k) : r.rt ? RT[r.rt] : '+ categoria')}</button></div><div id="l-qb" class="t2" hidden>${campo('l-q', 'Quanto custou em reais (se foi compra de moeda)', `inputmode="decimal" placeholder="0,00" value="${r.cx && !Core.moedaDe(r.cx) ? nf.format(r.cx.x) : ''}"`)}</div><label class="lin"><input type="checkbox" id="l-s"${r.s ? ' checked' : ''}> Já pago ou recebido</label><label class="lin"><input type="checkbox" id="l-f"${r.f ? ' checked' : ''}> Conta fixa</label>${i ? '' : `${selec('l-r', 'Repetir', opts([['1', 'Não repete'], ['m', 'Todo mês'], ['a', 'Todo ano']], '1'))}${campo('l-n', 'Quantas vezes', 'type="number" min="2" max="60" value="12"')}`}</div>${r.g ? '<p class="nota" style="margin:0">Este lançamento faz parte de uma conta recorrente.</p>' : ''}`,
    `${i ? '<button class="bt p esq" data-a="ldel">Excluir</button>' : ''}<button class="bt c" data-a="fecha">Cancelar</button><button class="bt" data-a="lsal">Salvar</button>`, { fn: 'lsal' });
  const poe = v => { k = v; const b = $('#l-k'); b.textContent = v ? catN(v) : '+ categoria'; b.classList.toggle('v', !v); };
  A.lk = b => menuCat(b, val('l-p'), v => { poe(v); mudou = true; });
  let mudou = false; const vq = () => $('#l-qb').hidden = !(md(val('l-c')) && val('l-p') === 'R'); vq(); $('#l-c').onchange = $('#l-p').onchange = vq;
  if (!i) $('#l-t').onchange = () => { const s = !k && Core.sugere(val('l-t'), val('l-p'), S.hist, S.cfg); if (s) poe(s.k); };
  A.lsal = () => { const x = din('l-x'), o = { t: val('l-t'), p: val('l-p'), x: r2(Math.abs(x || 0)), d: val('l-d'), v: val('l-v') || val('l-d'), c: val('l-c'), k: k || null, s: $('#l-s').checked ? 1 : 0, f: $('#l-f').checked ? 1 : null, ...(mudou && r.rt ? { rt: null, rl: null, rk: null } : {}), ...($('#l-qb').hidden || !(din('l-q') > 0) ? {} : { cx: { m: 'BRL', x: r2(din('l-q')) } }) }; if (!o.t) return erro('Escreva uma descrição.'); if (!o.x) return erro('Informe o valor.'); if (!o.d) return erro('Informe a data.'); if (i) poeLinha(r, o); else { const rep = val('l-r'), n = rep === '1' ? 1 : Math.max(2, Math.min(60, +val('l-n') || 12)), g = n > 1 ? novoId('g') : null; for (let j = 0; j < n; j++) { const z = j * (rep === 'a' ? 12 : 1); criaLinha('lan', { ...o, g, ...(n > 1 ? { f: 1 } : {}), ...(j ? { d: Core.somaMes(o.v, z), v: Core.somaMes(o.v, z), s: 0 } : {}) }, novoId('n', j)); } if (n > 1) toast(`${n} lançamentos criados. Os próximos ficam como pendentes.`); } if (k && k !== r.k) aprende('lan', o, k); fecha(); };
  const prox = r.g ? S.lan.filter(x => x.g === r.g && x.v >= r.v && !x.s) : [];
  A.ldel = () => prox.length > 1 ? (abre('Excluir conta recorrente', `<p style="margin:0">Excluir só "${e(r.t)}" de ${br(r.v)}, ou também as ${prox.filter(x => x !== r).length} próximas que ainda não foram pagas?</p>`, '<button class="bt c" data-a="fecha">Cancelar</button><button class="bt p" data-a="lum">Só esta</button><button class="bt p" data-a="ltd">Esta e as próximas</button>'), A.lum = () => { apagaLinha(r); fecha(); }, A.ltd = () => { new Set([r, ...prox]).forEach(apagaLinha); fecha(); toast('Recorrência excluída.'); }) : confirma('Excluir lançamento', `Excluir "${e(r.t)}", de ${rs(r.x, r._m)}?`, 'Excluir', () => { const c = {}; for (const q in r) if (q[0] !== '_') c[q] = r[q]; apagaLinha(r); toast('Lançamento excluído.', 'Desfazer', () => W(r._p, { rows: { [r._i]: c } })); });
}
function formCre(i) {
  const r = i ? acha('cre', i) : { d: hoje(), c: ordena(S.cartoes)[0]?.[0], t: '', x: '' }; let k = r.k || '';
  const vp = () => { const c = S.cartoes[val('r-c')]; return c && val('r-d') ? Core.vencFatura(c, val('r-d')) : ''; };
  abre(i ? 'Editar compra' : 'Adicionar Compra', `<div class="frm">${campo('r-t', 'Descrição da compra', `value="${e(r.t)}" maxlength="300"`, 't2')}${selec('r-c', 'Cartão', opts(ordena(S.cartoes).map(([a, c]) => [a, c.nome]), r.c))}${campo('r-d', 'Data da compra', `type="date" value="${r.d}"`)}${campo('r-x', i ? 'Valor da parcela' : 'Valor total', `inputmode="decimal" value="${r.x ? nf.format(r.x) : ''}" placeholder="0,00"`)}${i ? campo('r-n', 'Parcela', `value="${e(r.n || '1/1')}"`) : campo('r-n', 'Número de parcelas', 'type="number" min="1" max="48" value="1"')}${campo('r-v', i ? 'Vencimento da fatura' : 'Vencimento da 1ª fatura', `type="date" value="${r.v || ''}"`)}<div class="c"><span class="nota">Categoria</span><br><button class="ch${k ? '' : ' v'}" id="r-k" data-a="rk">${e(k ? catN(k) : '+ categoria')}</button></div></div><p class="nota" id="r-res" style="margin:0"></p>`,
    `${i ? '<button class="bt p esq" data-a="rdel">Excluir</button>' : ''}<button class="bt c" data-a="fecha">Cancelar</button><button class="bt" data-a="rsal">Salvar</button>`, { fn: 'rsal' });
  const poe = v => { k = v; const b = $('#r-k'); b.textContent = v ? catN(v) : '+ categoria'; b.classList.toggle('v', !v); }; A.rk = b => menuCat(b, 'D', poe);
  if (!i) { let mao = false; const res = () => { const n = +val('r-n') || 1, x = din('r-x'); $('#r-res').textContent = x && n > 1 ? `${n} parcelas de ${rs(r2(x / n), mdc(val('r-c')))}, uma em cada fatura.` : ''; }, vv = () => { if (!mao) $('#r-v').value = vp(); }; vv(); $('#r-v').oninput = () => mao = true; $('#r-c').onchange = $('#r-d').onchange = vv; $('#r-x').oninput = $('#r-n').oninput = res; $('#r-t').onchange = () => { const s = !k && Core.sugere(val('r-t'), 'D', S.hist, S.cfg, true); if (s) poe(s.k); }; }
  A.rsal = () => { const x = din('r-x'), o = { t: val('r-t'), c: val('r-c'), d: val('r-d'), v: val('r-v'), k: k || null }; if (!o.t) return erro('Escreva uma descrição.'); if (!x) return erro('Informe o valor.'); if (!o.d || !o.v) return erro('Informe a data da compra e o vencimento.');
    if (i) poeLinha(r, { ...o, x: r2(x), n: /^\d+\/\d+$/.test(val('r-n')) ? val('r-n') : null }); else { const n = Math.max(1, Math.min(48, +val('r-n') || 1)), b = r2(Math.floor(x / n * 100) / 100); for (let j = 0; j < n; j++) criaLinha('cre', { ...o, x: j === n - 1 ? r2(x - b * (n - 1)) : b, n: `${j + 1}/${n}`, v: Core.somaMes(o.v, j), o: j }, novoId('n', j)); }
    if (k && k !== r.k) aprende('cre', { ...o, x }, k); fecha(); };
  A.rdel = () => confirma('Excluir compra', `Excluir "${e(r.t)}", de ${rs(r.x, r._m)}?`, 'Excluir', () => { const c = {}; for (const q in r) if (q[0] !== '_') c[q] = r[q]; apagaLinha(r); toast('Compra excluída.', 'Desfazer', () => W(r._p, { rows: { [r._i]: c } })); });
}
function todasFaturas() {
  let so = true; const m = new Set();
  const des = () => { const l = Core.faturas(S).filter(f => !so || f.falta > .01), tt = S.moedas.map(z => [z, r2(l.filter(f => mdc(f.c) === z && m.has(f.c + '|' + f.ym)).reduce((s, f) => s + f.falta, 0))]).filter(x => x[1]), t = tt.length;
    abre('💳 Todas as faturas', `<label class="lin"><input type="checkbox" id="ft-so" data-ch="ftso"${so ? ' checked' : ''}> Mostrar só as que estão em aberto</label><div class="pv" style="max-height:52vh"><table><tr><th></th><th>Cartão</th><th>Vencimento</th><th>Compras</th><th>Fatura</th><th>Pago</th><th>Falta</th></tr>${l.map(f => { const k = f.c + '|' + f.ym, ab = f.falta > .01; return `<tr><td>${ab ? `<input type="checkbox" id="ft-${k}" data-ch="ftm" data-k="${k}" aria-label="Selecionar fatura"${m.has(k) ? ' checked' : ''}>` : '✅'}</td><td>${selo(S.cartoes[f.c])}${e(S.cartoes[f.c]?.nome || f.c)}</td><td>${br(f.v)}</td><td class="n">${f.n}</td><td class="n">${rs(f.f, mdc(f.c))}</td><td class="n">${rs(f.p, mdc(f.c))}</td><td class="n"><b>${ab ? rs(f.falta, mdc(f.c)) : ''}</b></td></tr>`; }).join('') || '<tr><td colspan="7" class="vazio">Nenhuma fatura em aberto.</td></tr>'}</table></div>`, `<button class="bt c" data-a="fecha">Fechar</button><button class="bt" data-a="ftok"${t ? '' : ' disabled'}>Marcar ${m.size || ''} como pagas${t ? ' · ' + tt.map(([z, x]) => rs(x, z)).join(' + ') : ''}</button>`, { lg: 1 }); };
  CH.ftso = x => { so = x.checked; des(); }; CH.ftm = x => { x.checked ? m.add(x.dataset.k) : m.delete(x.dataset.k); des(); };
  A.ftok = () => { const l = Core.faturas(S).filter(f => m.has(f.c + '|' + f.ym)); l.forEach((f, j) => criaLinha('cre', { d: f.v, v: f.v, t: 'Pagamento de fatura', c: f.c, k: FAT, x: -f.falta }, novoId('n', j))); fecha(); toast(l.length === 1 ? '1 fatura marcada como paga.' : `${l.length} faturas marcadas como pagas.`); }; des();
}
function formTransf() {
  const o = ordena(S.contas).map(([k, c]) => [k, c.nome + (Core.moedaDe(c) ? ` (${sb(Core.moedaDe(c))})` : '')]);
  abre('Transferência entre contas', `<div class="frm">${selec('t-a', 'Sai de', opts(o, o[0]?.[0]))}${selec('t-b', 'Vai para', opts(o, o[1]?.[0]))}${campo('t-x', 'Valor que saiu', 'inputmode="decimal" placeholder="0,00"')}${campo('t-d', 'Data', `type="date" value="${hoje()}"`)}<div id="t-qb" hidden>${campo('t-y', 'Valor que chegou', 'inputmode="decimal" placeholder="0,00"')}</div><div id="t-fb" hidden>${campo('t-f', 'IOF e tarifas, fora do valor acima', 'inputmode="decimal" placeholder="0,00"')}</div></div><p class="nota" id="t-n" style="margin:0"></p>`, '<button class="bt c" data-a="fecha">Cancelar</button><button class="bt" data-a="tsal">Salvar</button>', { fn: 'tsal' });
  const dif = () => md(val('t-a')) !== md(val('t-b')), v = () => { $('#t-qb').hidden = $('#t-fb').hidden = !dif(); $('#t-n').textContent = dif() ? 'Câmbio também é transferência: não conta como ganho nem como gasto. Só o IOF e as tarifas contam, em Impostos e multas.' : 'Muda o saldo das duas contas, sem contar como ganho nem como gasto.'; }; v(); $('#t-a').onchange = $('#t-b').onchange = v;
  A.tsal = () => {
    const a = val('t-a'), b = val('t-b'), x = Math.abs(din('t-x') || 0), y = dif() ? Math.abs(din('t-y') || 0) : x, tx = dif() ? Math.abs(din('t-f') || 0) : 0, d = val('t-d'); if (!a || !b || a === b) return erro('Escolha duas contas diferentes.'); if (!x || !d) return erro('Informe o valor e a data.'); if (!y) return erro('Informe quanto chegou na outra moeda.');
    const z = { d, v: d, k: TR, s: 1 }; criaLinha('lan', { ...z, x: r2(x), t: 'Transferência para ' + S.contas[b].nome, c: a, p: 'D' }, novoId('n', 1)); criaLinha('lan', { ...z, x: r2(y), t: 'Transferência de ' + S.contas[a].nome, c: b, p: 'R', ...(dif() && md(b) ? { cx: { m: md(a) || 'BRL', x: r2(x) } } : {}) }, novoId('n', 2));
    if (tx) criaLinha('lan', { ...z, x: r2(tx), t: 'IOF e tarifas de câmbio', c: a, p: 'D', k: S.cats.c35 ? 'c35' : null }, novoId('n', 3)); fecha(); toast('Transferência registrada.');
  };
}
/* ================= contas divididas ================= */
/* parcelas da mesma compra dividem o reembolso entre si */
const semN = t => t.replace(/\s+\d{1,2}\/\d{1,2}\s*$/, '');
function irmas(r) {
  if (!r._p.startsWith('cred/') || !r.n || +r.n.split('/')[1] < 2) return [r];
  const N = r.n.split('/')[1], u = new Map(); S.cre.filter(x => x.c === r.c && x.d === r.d && x.x > 0 && !x.dup && !x.an && x.n && x.n.split('/')[1] === N && semN(x.t) === semN(r.t) && Math.abs(x.x - r.x) < .1).forEach(x => { if (!u.has(x.n) || x === r) u.set(x.n, x); });
  return [...u.values()].sort((a, b) => parseInt(a.n) - parseInt(b.n));
}
const totC = P => r2(P.reduce((s, x) => s + x.x, 0)), voltouC = P => r2(P.reduce((s, x) => s + x._re, 0));
const faltaDe = r => r2(Math.max(0, (r.dv || 0) - voltouC(irmas(r))));
const aReceber = () => S.lan.concat(S.cre).filter(r => r.dv && !r.dx && !r.dup && faltaDe(r) > .01);
const somaMoeda = l => S.moedas.map(m => [m, r2(l.filter(r => (r._m || '') === m).reduce((s, r) => s + faltaDe(r), 0))]).filter(x => x[1]).map(([m, x]) => rs(x, m)).join(' + ');
const curto = r => { const n = Core.semDev(Core.nomeBase(r.t, S.cfg)); return n.length > 2 ? n.toLowerCase().replace(/(^|\s)\p{L}/gu, c => c.toUpperCase()) : r.t; };
/* o valor bate com a metade, um terço ou um quarto da conta? */
const fracao = (x, tot) => { if (Math.abs(x - tot) < .011) return 'o valor todo'; for (const [n, t] of [[2, 'metade'], [3, 'um terço'], [4, 'um quarto'], [5, 'um quinto']]) if (Math.abs(x - tot / n) <= .06) return t; return ''; };
const fixo = q => /^EVENTO B3|^CREDITO EVENTO/.test(Core.limpo(q.t)) || (S.cfg.excecoes || []).some(x => Core.limpo(x) && Core.limpo(q.t).includes(Core.limpo(x)));
function formDivide(t, i) {
  const r = acha(t, i), P = irmas(r), dono = P.find(x => x.dv) || P[0], tot = totC(P), m = r._m, id = new Set(P.map(x => x._i));
  const daqui = q => q.rt === 'c' ? r2(P.reduce((s, x) => s + (q.rl?.[x._i] || 0), 0)) : 0, livre = q => r2(q.x - (q.rt === 'c' ? Object.entries(q.rl || {}).reduce((s, [k, v]) => s + (id.has(k) || !v || !(acha('lan', k) || acha('cre', k)) ? 0 : v), 0) : 0));
  const antes = S.lan.filter(q => q.p === 'R' && !q.dup && daqui(q) > 0), sel = new Set(antes.map(q => q._i)); let dias = 30, minha = dono.dv ? nf.format(r2(tot - dono.dv)) : '', n = '', rep = r.rt === 'p', mais = 12;
  const des = () => {
    const y = pop.querySelector('.pv')?.scrollTop || 0, cand = S.lan.filter(q => q.p === 'R' && !q.dup && q.s && q._m === m && (sel.has(q._i) || (q.rt ? q.rt === 'n' || q.rt === 'c' && livre(q) > .01 : q.k !== 'c36' && !fixo(q) && !Core.neutro(q, S.cfg)) && Core.dias(r.d, q.d) >= -3 && Core.dias(r.d, q.d) <= dias))
      .map(q => ({ q, f: fracao(q.x, tot), z: Math.abs(Core.dias(r.d, q.d)) })).sort((a, b) => sel.has(b.q._i) - sel.has(a.q._i) || !!b.f - !!a.f || pessoa(b.q) - pessoa(a.q) || a.z - b.z);
    const mi = Core.num(minha), esp = mi === null ? 0 : r2(Math.max(0, tot - mi)), veio = r2(cand.filter(c => sel.has(c.q._i)).reduce((s, c) => s + livre(c.q), 0)), rec = Math.min(mi === null ? tot : esp, veio), fal = r2(Math.max(0, esp - rec));
    abre('🤝 Dividir conta', `<p style="margin:0"><b>${e(curto(r))}</b>, ${br(r.d)}: <b>${rs(tot, m)}</b>${P.length > 1 ? ` em ${P.length} parcelas` : ''}</p>${t === 'lan' ? `<label class="lin"><input type="checkbox" id="d-rep" data-ch="drep"${rep ? ' checked' : ''}> Este gasto não é meu: o dinheiro só passou por mim</label>` : ''}${rep ? '<p class="nota" style="margin:0">Não vai contar como gasto. Marque também o Pix que você recebeu para pagar esta conta como "Só passou por mim".</p>' : `<div class="frm">${selec('d-n', 'Dividiu em quantas pessoas?', opts([2, 3, 4, 5, 6, 7, 8, 9, 10].map(x => [x, `${x}, contando você`]), n, 'Escolher'))}${campo('d-m', 'Sua parte', `inputmode="decimal" placeholder="Opcional" data-ch="dminha" value="${e(minha)}"`)}</div>
<div><b>Quais Pix são desta conta?</b><div class="pv" style="max-height:34vh;margin-top:6px"><table>${cand.slice(0, mais).map(({ q, f }) => `<tr><td><input type="checkbox" id="dp-${q._i}" data-ch="dpix" data-i="${q._i}"${sel.has(q._i) ? ' checked' : ''}></td><td><label for="dp-${q._i}">${e(curto(q))}</label>${f ? ` <span class="tag h">${f}</span>` : ''}</td><td>${br(q.d)}</td><td class="n">${rs(livre(q), m)}</td></tr>`).join('') || `<tr><td class="vazio">Nenhum Pix recebido em ${dias} dias.</td></tr>`}</table></div>${cand.length > mais ? '<button class="lk" data-a="dmais">Mostrar mais</button>' : dias < 365 ? `<button class="lk" data-a="ddias">Procurar até ${dias === 30 ? '90 dias' : '1 ano'} depois</button>` : ''}</div>
<div class="av" style="margin:0;display:block">Voltou <b>${rs(rec, m)}</b>. Conta como gasto seu: <b>${rs(r2(tot - rec), m)}</b>.${fal > .01 ? ` Falta receber <b>${rs(fal, m)}</b>, que segue como gasto até chegar.` : ''}${veio - rec > .01 ? ` Os outros ${rs(r2(veio - rec), m)} desse Pix continuam como entrada.` : ''}</div>`}`,
      `${antes.length || dono.dv || r.rt ? '<button class="bt p esq" data-a="dtira">Desfazer divisão</button>' : ''}<button class="bt c" data-a="fecha">Cancelar</button><button class="bt" data-a="dok">Salvar</button>`, { fn: 'dok' });
    const v = pop.querySelector('.pv'); if (v) v.scrollTop = y; const dn = $('#d-n'); if (dn) dn.onchange = () => { n = dn.value; if (n) minha = nf.format(r2(tot - r2(Math.floor(tot / n * 100) / 100) * (n - 1))); des(); };
  };
  CH.dminha = x => { minha = x.value; n = ''; des(); }; CH.dpix = x => { x.checked ? sel.add(x.dataset.i) : sel.delete(x.dataset.i); des(); }; CH.drep = x => { rep = x.checked; des(); };
  A.dmais = () => { mais += 20; des(); }; A.ddias = () => { dias = dias === 30 ? 90 : 365; des(); };
  const solta = q => { const rl = {}; P.forEach(x => rl[x._i] = null); const fica = Object.entries(q.rl || {}).some(([k, v]) => v && !id.has(k)); poeLinha(q, fica ? { rl } : { rt: null, rl: null }); };
  A.dtira = () => { antes.forEach(solta); P.forEach(x => (x.dv || x.dx) && poeLinha(x, { dv: null, dx: null })); if (r.rt) poeLinha(r, { rt: null }); fecha(); toast('Divisão desfeita. O valor inteiro voltou a contar.'); };
  A.dok = () => {
    if (rep) { antes.forEach(solta); poeLinha(r, { rt: 'p', k: null, dv: null, dx: null }); fecha(); return toast('Este gasto não conta mais como seu.'); }
    minha = val('d-m'); const mi = Core.num(minha); if (minha && (mi === null || mi < 0 || mi > tot)) return erro(`Sua parte precisa ficar entre zero e ${rs(tot, m)}.`);
    antes.filter(q => !sel.has(q._i)).forEach(solta);
    const cabe = P.map(x => x.x); let resta = mi === null ? tot : r2(tot - mi), aberto = tot;
    [...sel].map(k => acha('lan', k)).filter(Boolean).sort((a, b) => a.d < b.d ? -1 : 1).forEach(q => {
      const y = r2(Math.min(livre(q), resta)), rl = {}; let z = y; const base = aberto; aberto = r2(aberto - y); resta = r2(resta - y);
      P.forEach((x, j) => { const v = j === P.length - 1 ? Math.min(z, cabe[j]) : Math.min(z, r2(y * cabe[j] / (base || 1))); rl[x._i] = v > 0 ? r2(v) : null; cabe[j] = r2(cabe[j] - v); z = r2(z - v); });
      if (z > 0) P.forEach((x, j) => { const v = Math.min(z, cabe[j]); if (v > 0) { rl[x._i] = r2((rl[x._i] || 0) + v); cabe[j] = r2(cabe[j] - v); z = r2(z - v); } });
      poeLinha(q, { rt: 'c', rl, rk: null, k: null });
    });
    if (r.rt) poeLinha(r, { rt: null });
    P.forEach(x => { if (x === dono) poeLinha(x, { dv: mi !== null && tot - mi > .004 ? r2(tot - mi) : null, dx: null }); }); fecha(); toast('Conta dividida.');
  };
  des();
}
/* um Pix que chegou: de que ele é? */
function formReemb(i) {
  const r = acha('lan', i); let rt = r.rt || 'c', k = r.rk || '', q = '', mais = 12; const sel = new Set(Object.keys(r.rl || {}).filter(x => r.rl[x]));
  const comp = S.lan.filter(x => x.p === 'D' && !x.rt && x.k !== FAT && !Core.neutro(x, S.cfg)).concat(S.cre.filter(x => x.x > 0 && !x.an && x.k !== FAT)).filter(x => !x.dup && x._m === r._m && (!x.n || parseInt(x.n) === 1 || sel.has(x._i)));
  const P = x => irmas(x), livre = x => r2(totC(P(x)) - P(x).reduce((s, z) => s + (z._re || 0) - (r.rt === 'c' && r.rl?.[z._i] || 0), 0)), topo = x => P(x)[0]._i; if (r.rt === 'c') [...sel].forEach(s => { const x = acha('lan', s) || acha('cre', s); if (x && topo(x) !== s) { sel.delete(s); sel.add(topo(x)); } });
  const des = () => {
    const y = pop.querySelector('.pv')?.scrollTop || 0, b = Core.limpo(q), l = comp.filter(x => sel.has(x._i) || (b ? Core.limpo(x.t).includes(b) || String(x.x).replace('.', ',').includes(q.trim()) : Core.dias(x.d, r.d) >= -5 && Core.dias(x.d, r.d) <= 45)).map(x => ({ x, f: fracao(r.x, totC(P(x))), z: Math.abs(Core.dias(x.d, r.d)) })).filter(c => sel.has(c.x._i) || livre(c.x) > .01).sort((a, c) => sel.has(c.x._i) - sel.has(a.x._i) || !!c.f - !!a.f || a.z - c.z), usa = Math.min(r.x, r2(l.filter(c => sel.has(c.x._i)).reduce((s, c) => s + livre(c.x), 0)));
    abre('🤝 De que é este dinheiro?', `<p style="margin:0"><b>${e(curto(r))}</b>, ${br(r.d)}: <b>${rs(r.x, r._m)}</b></p><div class="lin" style="gap:8px">${[['c', 'De uma compra'], ['k', 'De uma categoria'], ['n', 'Não lembro de quê'], ['p', 'Só passou por mim']].map(([v, n]) => `<button class="bt${rt === v ? '' : ' c'}" data-a="retipo" data-v="${v}">${n}</button>`).join('')}</div>
${rt === 'c' ? `<input id="re-q" type="search" placeholder="Buscar compra por nome ou valor" aria-label="Buscar compra" value="${e(q)}"><div class="pv" style="max-height:36vh"><table>${l.slice(0, mais).map(({ x, f }) => `<tr><td><input type="checkbox" id="rc-${x._i}" data-ch="recomp" data-i="${x._i}"${sel.has(x._i) ? ' checked' : ''}></td><td><label for="rc-${x._i}">${e(curto(x))}</label>${f ? ` <span class="tag h">${f}</span>` : ''}<br><span class="nota">${x._p.startsWith('cred/') ? '💳 ' + e(S.cartoes[x.c]?.nome || '') : e(S.contas[x.c]?.nome || '')}${x.k ? ' · ' + e(catN(x.k)) : ''}</span></td><td>${br(x.d)}</td><td class="n">${rs(totC(P(x)), r._m)}</td></tr>`).join('') || '<tr><td class="vazio">Nenhuma compra perto dessa data. Busque pelo nome.</td></tr>'}</table></div>${l.length > mais ? '<button class="lk" data-a="remais">Mostrar mais</button>' : ''}<div class="av" style="margin:0;display:block">${sel.size ? `Desconta <b>${rs(usa, r._m)}</b> ${sel.size > 1 ? 'das compras marcadas' : 'da compra marcada'}.${r.x - usa > .01 ? ` Os outros ${rs(r2(r.x - usa), r._m)} continuam como entrada.` : ''}` : 'Marque uma ou mais compras.'}</div>`
      : rt === 'k' ? `<div class="lin">Desconta de: <button class="ch${k ? '' : ' v'}" id="re-k" data-a="recat">${e(k ? catN(k) : '+ categoria')}</button></div><p class="nota" style="margin:0">Diminui o gasto desta categoria no mês em que o dinheiro chegou.</p>` : `<p class="nota" style="margin:0">${rt === 'n' ? 'Diminui o total de despesas do mês em que o dinheiro chegou, sem mexer em nenhuma categoria. Não conta como entrada.' : 'Não conta como entrada. Se você usou esse dinheiro para pagar a conta de outra pessoa, abra o pagamento, clique em 🤝 e marque que ele também só passou por você.'}</p>`}`,
      `${r.rt ? '<button class="bt p esq" data-a="retira">É renda mesmo</button>' : ''}<button class="bt c" data-a="fecha">Cancelar</button><button class="bt" data-a="reok">Salvar</button>`);
    const v = pop.querySelector('.pv'); if (v) v.scrollTop = y; const b2 = $('#re-q'); if (b2) { b2.oninput = () => { q = b2.value; mais = 12; const p = b2.selectionStart; des(); const n = $('#re-q'); n.focus(); n.setSelectionRange(p, p); }; }
  };
  A.retipo = b => { rt = b.dataset.v; des(); }; A.remais = () => { mais += 20; des(); }; CH.recomp = x => { x.checked ? sel.add(x.dataset.i) : sel.delete(x.dataset.i); des(); }; A.recat = b => menuCat(b, 'D', v => { k = v; des(); }, true);
  A.retira = () => { poeLinha(r, { rt: null, rl: null, rk: null }); fecha(); toast('Voltou a contar como entrada.'); };
  A.reok = () => {
    if (rt === 'k' && !k) return erro('Escolha a categoria.'); if (rt === 'c' && !sel.size) return erro('Marque a compra. Se não souber qual foi, escolha "Não lembro de quê".');
    const rl = {}; Object.keys(r.rl || {}).forEach(x => rl[x] = null);
    if (rt === 'c') { let z = r.x; comp.filter(x => sel.has(x._i)).sort((a, b) => a.d < b.d ? -1 : 1).forEach(x => { const l = P(x), y = Math.min(z, livre(x)), t = totC(l); let w = y; l.forEach((p, j) => { const v = j === l.length - 1 ? w : Math.min(w, r2(y * p.x / t)); if (v > 0) rl[p._i] = r2(v); w = r2(w - v); }); z = r2(z - y); }); }
    poeLinha(r, { rt, rl: Object.keys(rl).length ? rl : null, rk: rt === 'k' ? k : null, k: null }); fecha(); toast(rt === 'p' ? 'Marcado como repasse.' : 'Reembolso registrado. Não conta mais como entrada.');
  };
  des();
}
function listaReceber() {
  const l = aReceber().sort((a, b) => a.d < b.d ? -1 : 1);
  abre('🤝 Falta receber', l.length ? `<p style="margin:0">Total: <b>${somaMoeda(l)}</b>. Enquanto não chega, conta como gasto seu. Se a pessoa não vai pagar, tire da lista: o gasto continua igual.</p><div class="pv" style="max-height:52vh"><table><tr><th>Conta</th><th>Data</th><th>Total</th><th>Voltou</th><th>Falta</th><th></th></tr>${l.map(r => { const t = r._p.startsWith('cred/') ? 'cre' : 'lan', P = irmas(r); return `<tr><td>${e(curto(r))}</td><td>${br(r.d)}<br><span class="nota">há ${Core.dias(r.d, hoje())} dias</span></td><td class="n">${rs(totC(P), r._m)}</td><td class="n">${rs(voltouC(P), r._m)}</td><td class="n"><b>${rs(faltaDe(r), r._m)}</b></td><td><button class="lk" data-a="divide" data-t="${t}" data-i="${r._i}">Chegou um Pix</button><button class="lk" data-a="naovolta" data-t="${t}" data-i="${r._i}">Não vai voltar</button></td></tr>`; }).join('')}</table></div>` : '<p class="vazio">Ninguém está devendo nada para você.</p>', '<button class="bt" data-a="fecha">Fechar</button>', { lg: 1 });
  A.naovolta = b => { const r = acha(b.dataset.t, b.dataset.i); poeLinha(r, { dx: 1 }); setTimeout(listaReceber, 0); toast('Saiu da lista. O valor continua como gasto seu.', 'Desfazer', () => poeLinha(r, { dx: null })); };
}
const CMOEDA = { k: 'm', r: 'Moeda', op: MOEDAS };
/* formulário simples para contas, cartões, metas, dívidas e carteira */
function formBase(doc, i, titulo, campos, { padrao = {}, antes, pode } = {}) {
  const o = i ? (S.docs['base/' + doc].list[i]) : padrao;
  abre(titulo, `<div class="frm">${campos.map(c => c.op ? selec('b-' + c.k, c.r, opts(c.op.map(x => Array.isArray(x) ? x : [x, x]), o[c.k] ?? (Array.isArray(c.op[0]) ? '' : c.op[0])), c.t2 ? 't2' : '') : campo('b-' + c.k, c.r, c.tp === 'din' ? `inputmode="decimal" placeholder="0,00" value="${o[c.k] ? nf.format(o[c.k]) : ''}"` : `type="${c.tp || 'text'}" value="${e(o[c.k] ?? '')}" ${c.at || ''}`, c.t2 ? 't2' : '')).join('')}</div><div id="b-ex"></div>`, `${i ? '<button class="bt p esq" data-a="bdel">Excluir</button>' : ''}<button class="bt c" data-a="fecha">Cancelar</button><button class="bt" data-a="bsal">Salvar</button>`, { fn: 'bsal' });
  A.bsal = () => { const n = { ord: o.ord || Date.now() }; for (const c of campos) { const v = val('b-' + c.k); n[c.k] = c.tp === 'din' ? r2(Core.num(v) || 0) : c.tp === 'number' ? (v === '' ? null : +v) : v || null; if (c.ob && !n[c.k]) return erro(`Preencha: ${c.r}.`); } if (antes) { const m = antes(n); if (m) return erro(m); } W('base/' + doc, { list: { [i || novoId('x')]: n } }); fecha(); };
  A.bdel = () => { const m = pode?.(); if (m) return erro(m); confirma('Excluir', `Excluir ${e(o.nome)}?`, 'Excluir', () => W('base/' + doc, { list: { [i]: null } })); };
}
const uso = (t, i) => { const n = S[t].filter(r => r.c === i).length; return n ? `Há ${n} lançamentos aqui. Exclua ou mude esses lançamentos antes.` : ''; };

/* ================= ações ================= */
const A = {
  fecha, tentar() { Object.keys(falha).forEach(p => { delete falha[p]; envia(p); }); estado(); },
  imp: b => importar(b.dataset.t), novolan: () => formLan(), edlan: b => formLan(b.dataset.i), compra: () => formCre(), edcre: b => formCre(b.dataset.i), transf: formTransf, divide: b => formDivide(b.dataset.t, b.dataset.i), reemb: b => formReemb(b.dataset.i), areceber: listaReceber, lote, fats: todasFaturas,
  ccat: b => { const { t, i } = b.dataset, r = acha(t, i); menuCat(b, pDe(t, r), k => categoriza(t, i, k), false, ultima(r, pDe(t, r)), t === 'lan'); },
  tipo: b => { const r = acha('lan', b.dataset.i); escolhe(b, [{ v: 'D', n: 'Despesa' }, { v: 'R', n: 'Receita' }], p => p !== r.p && poeLinha(r, { p })); },
  anul: b => { const r = acha('cre', b.dataset.i); toast('O banco devolveu esta compra e cobrou em parcelas. Ela fica na fatura, mas não conta como gasto.', 'Contar de novo', () => { poeLinha(r, { an: null }); toast('Pronto, voltou a contar.'); }, 12); },
  status: b => { const r = acha('lan', b.dataset.i); poeLinha(r, { s: r.s ? 0 : 1 }); }, volta: b => { poeLinha(acha('lan', b.dataset.i), { dup: null }); toast('Lançamento restaurado.'); },
  pag: b => { pg[b.dataset.t] += +b.dataset.d; tela(); app.scrollIntoView(); }, limpaf: b => { Object.assign(F[b.dataset.t], F0); tela(); }, sellimpa: b => { sel[b.dataset.t].clear(); tela(); },
  selcat: b => { const t = b.dataset.t, l = [...sel[t]].map(i => acha(t, i)).filter(Boolean); menuCat(b, pDe(t, l[0]), k => { l.forEach(r => { poeLinha(r, pat(k, r)); if (k[0] !== '@') aprende(t, r, k); }); sel[t].clear(); toast(l.length === 1 ? '1 item categorizado.' : `${l.length} itens categorizados.`); }, false, '', t === 'lan'); },
  seldel: b => { const t = b.dataset.t, l = [...sel[t]].map(i => acha(t, i)).filter(Boolean); confirma('Excluir itens', l.length === 1 ? 'Excluir o item selecionado?' : `Excluir ${l.length} itens selecionados?`, 'Excluir', () => { const cp = l.map(r => { const c = {}; for (const q in r) if (q[0] !== '_') c[q] = r[q]; return [r._p, r._i, c]; }); l.forEach(apagaLinha); sel[t].clear(); toast(l.length === 1 ? '1 item excluído.' : `${l.length} itens excluídos.`, 'Desfazer', () => cp.forEach(([p, i, c]) => W(p, { rows: { [i]: c } })), 12); }); },
  vertr: () => { Object.assign(F.lan, F0, { mes: `${ano}-${p2(mes)}`, s: 'neu' }); location.hash = 'lancamentos'; },
  pagaf: b => { const c = b.dataset.c, l = S.cre.filter(r => r.c === c && !r.dup && r.v.startsWith(`${ano}-${p2(mes)}`)), f = r2(l.reduce((s, r) => s + r.x, 0)), v = l[0].v; criaLinha('cre', { d: v, v, t: 'Pagamento de fatura', c, k: FAT, x: -f }); toast(`Fatura de ${rs(f, mdc(c))} marcada como paga.`); },
  icat: b => { const r = I.r[b.dataset.j]; menuCat(b, r.p, k => { const c = Core.chave(r.t, r.p, S.cfg); if (pessoa(r)) { r.k = k; r.mao = 1; } else I.r.forEach(x => { if (Core.chave(x.t, x.p, S.cfg) === c) { x.k = k; x.mao = 1; } }); passo3(); }, false, ultima(r, r.p), I.t === 'ext'); },
  ivolta: () => { if (I.r && I.g) { I.r = null; passo2(); } else { I.r = null; passo1(); } }, iprox: () => A_iprox(), iok: importa, desfaz: b => { const i = b.dataset.i, x = S.imps[i]; confirma('Desfazer importação', x.n === 1 ? `Remover o item de ${e(x.arq)}?` : `Remover os ${x.n} itens de ${e(x.arq)}?`, 'Remover', () => desfaz(i)); },
  cat: b => formCat({ i: b.dataset.i, p: b.dataset.p }), esquece: b => W('base/regras', { m: { [b.dataset.i]: null } }),
  conta: b => { const i = b.dataset.i; formBase('contas', i, i ? 'Editar conta' : 'Nova conta', [{ k: 'nome', r: 'Nome do banco', ob: 1, t2: 1 }, CMOEDA, { k: 'ini', r: 'Saldo inicial', tp: 'din' }, { k: 'cor', r: 'Cor', tp: 'color' }], { padrao: { cor: '#4285f4' }, pode: () => uso('lan', i) }); },
  ajusta: b => { const i = b.dataset.i, c = S.contas[i], s = Core.saldo(S, i); abre('Ajustar saldo', `<p style="margin:0">O planner calcula <b>${rs(s, md(i))}</b> para ${e(c.nome)}. Se o saldo no app do banco for outro, informe aqui e eu corrijo o saldo inicial.</p>${campo('aj', 'Saldo real de hoje', 'inputmode="decimal" placeholder="0,00"')}<p class="nota" style="margin:0">Faça isso com os extratos em dia. Senão, a diferença volta quando você importar o que falta.</p>`, '<button class="bt c" data-a="fecha">Cancelar</button><button class="bt" data-a="ajok">Ajustar</button>', { fn: 'ajok' }); A.ajok = () => { const v = din('aj'); if (v === null) return erro('Informe o saldo.'); W('base/contas', { list: { [i]: { ini: r2((c.ini || 0) + v - s) } } }); fecha(); toast('Saldo ajustado.'); }; },
  cartao: b => { const i = b.dataset.i; formBase('cartoes', i, i ? 'Editar cartão' : 'Novo cartão', [{ k: 'nome', r: 'Nome do cartão', ob: 1, t2: 1 }, { k: 'fecha', r: 'Dia do fechamento', tp: 'number', at: 'min="1" max="31"', ob: 1 }, { k: 'vence', r: 'Dia do vencimento', tp: 'number', at: 'min="1" max="31"', ob: 1 }, { k: 'limite', r: 'Limite total', tp: 'din' }, CMOEDA, { k: 'cor', r: 'Cor', tp: 'color' }], { padrao: { cor: '#4285f4' }, antes: n => [n.fecha, n.vence].some(d => d < 1 || d > 31) ? 'Use dias entre 1 e 31.' : '', pode: () => uso('cre', i) }); },
  ativo: b => { const i = b.dataset.i; formBase('carteira', i, i ? 'Editar investimento' : 'Novo investimento', [{ k: 'nome', r: 'Nome', ob: 1, t2: 1 }, { k: 'tipo', r: 'Tipo', op: ['Reserva', 'Renda Fixa', 'Renda Variável'] }, { k: 'qtd', r: 'Quantidade (opcional)', tp: 'number', at: 'step="any"' }, { k: 'valor', r: 'Valor atual', tp: 'din' }, CMOEDA], { antes: n => { n.em = hoje(); n.fonte = null; } }); },
  divida: b => { const i = b.dataset.i; formBase('dividas', i, i ? 'Editar dívida' : 'Nova dívida', [{ k: 'nome', r: 'Descrição', ob: 1 }, { k: 'credor', r: 'Credor' }, { k: 'ini', r: 'Valor inicial', tp: 'din', ob: 1 }, { k: 'vparc', r: 'Valor da parcela', tp: 'din' }, { k: 'inicio', r: 'Data de início', tp: 'date' }, { k: 'venc', r: 'Primeiro vencimento', tp: 'date' }, { k: 'parc', r: 'Número de parcelas', tp: 'number', at: 'min="1" max="480"' }, { k: 'pagas', r: 'Parcelas pagas', tp: 'number', at: 'min="0"' }, { k: 'juros', r: 'Taxa de juros' }, { k: 'status', r: 'Status', op: ['Em aberto', 'Sem Negociação', 'Finalizado'] }, CMOEDA, { k: 'obs', r: 'Observações', t2: 1 }]); },
  meta: b => { const i = b.dataset.i, m = S.metas[i]; let img = m?.img || null; formBase('metas', i, i ? 'Editar meta' : 'Nova meta', [{ k: 'nome', r: 'Nome', ob: 1 }, { k: 'emoji', r: 'Emoji', at: 'maxlength="8"' }, { k: 'meta', r: 'Quanto quer juntar', tp: 'din' }, { k: 'mes', r: 'Guardar por mês', tp: 'din' }, { k: 'guard', r: 'Já guardado', tp: 'din' }, CMOEDA], { antes: n => { n.img = img; } });
    if (assets) { $('#b-ex').innerHTML = `<label class="lin"><span>Imagem (opcional)</span><input type="file" id="m-img" accept="image/*"></label><span class="nota" id="m-ok">${img ? 'Já tem uma imagem.' : ''}</span>`; $('#m-img').onchange = async v => { $('#m-ok').textContent = 'Enviando…'; try { const bm = await createImageBitmap(v.target.files[0]), z = Math.min(1, 700 / bm.width), c = document.createElement('canvas'); c.width = bm.width * z; c.height = bm.height * z; c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); img = (await assets.upload(bl)).id; $('#m-ok').textContent = 'Imagem pronta. Salve a meta.'; } catch { $('#m-ok').textContent = 'Não consegui enviar esta imagem.'; } }; } },
  guarda: b => { const i = b.dataset.i, m = S.metas[i]; abre('Guardar para ' + e(m.nome), campo('gv', 'Valor (use sinal de menos para retirar)', `inputmode="text" placeholder="0,00" value="${m.mes ? nf.format(m.mes) : ''}"`), '<button class="bt c" data-a="fecha">Cancelar</button><button class="bt" data-a="gok">Salvar</button>', { fn: 'gok' }); A.gok = () => { const v = din('gv'); if (!v) return erro('Informe o valor.'); W('base/metas', { list: { [i]: { guard: Math.max(0, r2((m.guard || 0) + v)) } } }); fecha(); }; },
  copiaorc: () => {
    const cheios = Object.entries(S.orc).flatMap(([y, o]) => MES.map((n, i) => [`${y}-${i + 1}`, `${n}/${y}`, Object.values(o.cat || {}).some(c => c?.[i + 1])])).filter(x => x[2]).reverse(); if (!cheios.length) { location.hash = 'orcamento'; return toast('Preencha as células amarelas do mês.'); }
    abre('Copiar orçamento', `<div class="frm">${selec('co-a', 'Copiar de', opts(cheios, cheios[0][0]), 't2')}${selec('co-m', 'Para', opts([['1', `Só ${MESES[mes - 1].toLowerCase()} de ${ano}`], ['2', `De ${MESES[mes - 1].toLowerCase()} a dezembro de ${ano}`], ['3', `O ano de ${ano} inteiro`]], '1'), 't2')}</div><p class="nota" style="margin:0">Substitui os valores planejados desses meses.</p>`, '<button class="bt c" data-a="fecha">Cancelar</button><button class="bt" data-a="cook">Copiar</button>');
    A.cook = () => { const [y, m] = val('co-a').split('-'), o = S.orc[y], t = val('co-m'), ms = MES.map((_, i) => i + 1).filter(x => t === '3' || (t === '1' ? x === mes : x >= mes)), c = {}, rec = {}; Object.keys(S.cats).filter(k => cat(k).tipo === 'D').forEach(k => { c[k] = {}; ms.forEach(x => c[k][x] = o.cat?.[k]?.[m] ?? null); }); ms.forEach(x => rec[x] = o.rec?.[m] ?? null); W('orc/' + ano, { cat: c, rec }); fecha(); toast('Orçamento copiado.'); };
  },
  simula: () => { const x = din('sm-x'); if (!x || x <= 0) return toast('Informe o valor da compra.'); sim = { t: val('sm-t') || 'Compra simulada', x: r2(x), c: val('sm-c'), n: Math.max(1, Math.min(48, +val('sm-n') || 1)) }; tela(); }, simlimpa: () => { sim = null; tela(); },
  maisbt: () => { const l = [['novolan', '💴 Novo lançamento'], ['transf', '🔁 Transferência'], ['compra', '💳 Compra no cartão'], ['imp', '🏦 Importar extrato', 'ext'], ['imp', '🧾 Importar fatura', 'fat']]; abre('Adicionar', `<div class="folha">${l.map(([a, n, t]) => `<button data-a="${a}"${t ? ` data-t="${t}"` : ''}>${n}</button>`).join('')}</div>`, ''); },
  maisabas: () => abre('Mais', `<div class="folha">${ABAS.filter(x => !['home', 'lancamentos', 'credito'].includes(x[0])).map(([h, n]) => `<button data-a="vai" data-h="${h}">${n}</button>`).join('')}</div>`, ''),
  vai: b => { fecha(); location.hash = b.dataset.h; },
  atualiza: async () => { if (navigator.onLine === false) return toast('Sem internet agora. Os dados guardados continuam aqui.'); toast(await CEL.sincroniza() ? 'Atualizado.' : CEL.erro() || 'Não consegui atualizar agora. Tente de novo em instantes.'); },
  desliga: () => confirma('Desconectar este aparelho', CEL.fila() ? `Ainda há ${CEL.fila()} mudanças que não foram enviadas. Elas serão perdidas.` : 'A cópia dos dados sai deste aparelho. O planner no Claude e a planilha continuam iguais.', 'Desconectar', () => CEL.sai()),
  sinc: () => { Nuvem.sincroniza(true); }, qr: () => conecta(false), abresite: () => conecta(true), instmac: async () => { try { if (instEst === 'installed') await desktop.install.open?.(); else { await desktop.install.request(); instEst = await desktop.install.state(); tela(); } } catch { toast('Não consegui instalar por aqui. Use o menu com o nome do planner, no app do Claude.'); } },
  drive: () => noDrive(true), driveoff: () => W('base/geral', { drive: { on: false } }), baixa: () => salva(nomeBk('json'), pacote()), excel, restaura
};
const CH = {
  sel: x => { const s = sel[x.dataset.t]; x.checked ? s.add(x.dataset.i) : s.delete(x.dataset.i); tela(); }, tudo: x => { const t = x.dataset.t; filtra(t).slice(pg[t] * PP, pg[t] * PP + PP).forEach(r => x.checked ? sel[t].add(r._i) : sel[t].delete(r._i)); tela(); },
  fixa: x => poeLinha(acha('lan', x.dataset.i), { f: x.checked ? 1 : null }),
  orc: x => { const v = Core.num(x.value); W('orc/' + ano, { cat: { [x.dataset.k]: { [x.dataset.m]: v ? r2(v) : null } } }); }, orec: x => { const v = Core.num(x.value); W('orc/' + ano, { rec: { [x.dataset.m]: v ? r2(v) : null } }); },
  inv: x => { const v = Core.num(x.value); W('base/invmes', { m: { [x.dataset.m]: { [x.dataset.k]: v ? r2(Math.abs(v)) : null } } }); }, iy: x => { iy = +x.value; tela(); }, prazo: x => { prazo = +x.value; tela(); }, pmoeda: x => { pm = x.value; sim = null; tela(); }, tudo2: x => { tudo = x.checked; ls.s('tudo', tudo ? '1' : '0'); tela(); },
  gnome: x => W('base/geral', { nome: x.value.trim() }), glista: x => W('base/geral', { [x.dataset.k]: x.value.split(',').map(s => s.trim()).filter(Boolean) }),
  papel: x => { const p = x.value, j = +x.dataset.j; if (p && p !== 'nome') I.p = I.p.map((q, i) => q === p && i !== j ? '' : q); if (p === 'valor') I.p = I.p.map(q => q === 'entrada' || q === 'saida' ? '' : q); if (p === 'entrada' || p === 'saida') I.p = I.p.map(q => q === 'valor' ? '' : q); I.p[j] = p; passo2(); }, linhah: x => { I.h = Math.max(-1, Math.min(I.g.length - 2, (+x.value || 0) - 1)); I.p = Core.papeis(I.g, I.h); I.sig = assina(); passo2(); },
  ion: x => { I.r[x.dataset.j].on = x.checked ? 1 : 0; passo3(); }, itudo: x => { I.r.forEach(r => r.on = x.checked ? 1 : 0); passo3(); }, inverte: x => { I.inv = x.checked; prepara(I.bruto); }
};
document.addEventListener('click', v => { const b = v.target.closest('[data-a]'); if (!menu.hidden && !menu.contains(v.target) && !b) some(); if (b && !b.disabled) { v.preventDefault(); some(); A[b.dataset.a]?.(b); } });
document.addEventListener('change', v => { const x = v.target; if (x.id === 'i-arq' && x.files[0]) return leArquivo(x.files[0]); if (x.dataset.ch) CH[x.dataset.ch]?.(x); else if (x.dataset.f && x.tagName === 'SELECT') { const t = aba() === 'credito' ? 'cre' : 'lan'; F[t][x.dataset.f] = x.value; pg[t] = 0; tela(); } else if (x.id === 'sel-mes' || x.id === 'sel-ano') { mes = +$('#sel-mes').value; ano = +$('#sel-ano').value; ls.s('mes', mes); ls.s('ano', ano); depois.o = 0; tela(); } });
let bt = 0; document.addEventListener('input', v => { const x = v.target; if (x.id === 'f-q') { const t = aba() === 'credito' ? 'cre' : 'lan'; F[t].q = x.value; pg[t] = 0; clearTimeout(bt); bt = setTimeout(tela, 220); } });
document.addEventListener('keydown', v => { if (v.key === 'Escape' && !menu.hidden) { v.preventDefault(); some(); return; } if (v.key === 'Enter' && pop.open && popFn && v.target.tagName === 'INPUT' && v.target.type !== 'checkbox' && menu.hidden) { v.preventDefault(); A[popFn]?.(); } if (v.key === 'Enter' && v.target.matches?.('.orc input,.inv input')) v.target.blur(); });
pop.addEventListener('cancel', v => { if (!menu.hidden) { v.preventDefault(); some(); } }); pop.addEventListener('close', () => { document.body.append(menu, $('#toast')); some(); });
addEventListener('hashchange', () => { depois.o = 0; fecha(); tela(); scrollTo(0, 0); }); addEventListener('resize', some);
addEventListener('beforeunload', v => { if (Object.keys(pend).length + Object.keys(voo).length) v.preventDefault(); });

/* ================= iPhone, site e Mac ================= */
const SITE = 'https://emanuelfariasz.github.io/planner/'; let desktop = null, instEst = '';
async function conecta(comp) {
  let u = null; try { u = await Nuvem.link(SITE); } catch (x) { return toast('Não consegui ler o código na planilha. Tente Sincronizar agora.'); } if (!u) return toast('A ligação com a planilha ainda não foi concluída.');
  if (comp) return abre('Abrir no computador', `<p style="margin:0">Use este link uma vez em cada navegador. Ele já leva o código que liga o site aos seus dados, então não mande para ninguém.</p><input id="lk-u" readonly value="${e(u)}" aria-label="Link de conexão">`, `<a class="bt" href="${e(u)}" target="_blank" rel="noopener">Abrir o site</a>`);
  const q = qrcode(0, 'M'); q.addData(u); q.make(); abre('Conectar iPhone', `<ol style="margin:0;padding-left:20px;line-height:1.7"><li>Aponte a câmera do iPhone para o código e abra no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> e em <b>Adicionar à Tela de Início</b>.</li><li>Abra pelo ícone novo, com internet, para baixar os dados.</li></ol><div class="qr">${q.createSvgTag({ cellSize: 4, margin: 8, scalable: true })}</div><p class="nota" style="margin:0">Este código dá acesso aos seus dados. Não mande a imagem para ninguém.</p>`, '<button class="bt" data-a="fecha">Pronto</button>');
}
const guia = () => `<div class="guia"><h1>Quase lá</h1><p><b>Conectado.</b> Agora deixe o planner na sua Tela de Início:</p><ol><li>Toque em <b>Compartilhar</b>, na barra do Safari.</li><li>Escolha <b>Adicionar à Tela de Início</b>.</li><li>Deixe <b>Abrir como app</b> ligado e toque em <b>Adicionar</b>.</li></ol><p class="nota">Faça isso nesta mesma página. Depois, abra pelo ícone uma vez com internet para baixar os dados.</p><button class="bt c" data-a="usaaqui">Usar aqui no navegador</button></div>`;

/* ================= começo ================= */
(async () => {
  const usa = async n => { try { return await window.claude?.use(n) ?? null; } catch { return null; } };
  usa('mcp').then(x => { mcp = x; window.Nuvem?.marca(1500); }); usa('desktop').then(async x => { desktop = x; try { instEst = await x?.install?.state?.() || ''; } catch { } if (pronto && instEst) tela(); }); usa('assets').then(x => assets = x); usa('downloads').then(x => downloads = x);
  const lento = setTimeout(() => { if (!pronto) app.innerHTML = '<p class="vazio">Os dados estão demorando para chegar. Continuo tentando; confira sua conexão.</p>'; }, 10000);
  if (window.CEL) {
    CEL.mudou = () => { estado(); if (pronto && aba() === 'cadastro' && !pop.open) tela(); };
    if (CEL.codigo === 'ok' && !CEL.standalone() && /iPhone|iPad|iPod/.test(navigator.userAgent)) { clearTimeout(lento); app.innerHTML = guia(); await new Promise(ok => A.usaaqui = ok); app.innerHTML = '<p class="vazio">Abrindo seus dados…</p>'; }
    if (!CEL.par()) { clearTimeout(lento); app.innerHTML = `<div class="guia"><h1>Conectar o planner</h1><p>${CEL.codigo === 'ruim' ? 'Este código de conexão não é válido. ' : ''}Este aparelho ainda não está ligado aos seus dados. No planner do Claude, abra <b>Cadastro</b> e use <b>Conectar iPhone</b> ou <b>Abrir no computador</b>.</p><input id="cod" autocomplete="off" placeholder="Ou cole o link de conexão aqui" aria-label="Link de conexão"><button class="bt" data-a="colar">Conectar</button></div>`; A.colar = () => { if (CEL.pareia($('#cod').value)) { location.hash = ''; location.reload(); } else toast('Este link não é válido. Copie de novo, inteiro.'); }; return; }
    if (location.hash.startsWith('#parear-')) history.replaceState(null, '', location.pathname);
  }
  db = await usa('db'); if (!db) { clearTimeout(lento); app.innerHTML = '<p class="vazio">Abra este planner no Claude, com a sua conta, para ver seus dados.</p>'; return; }
  const cols = ['base', 'lanc', 'cred', 'orc'], ok = new Set();
  cols.forEach(c => db.collection(c).onSnapshot(q => {
    const vi = new Set(); q.docs.forEach(d => { const p = c + '/' + d.id; vi.add(p); existe.add(p); const b = cl(d.data() || {}); if (voo[p]) junta(b, cl(voo[p])); if (pend[p]) junta(b, cl(pend[p])); S.docs[p] = b; });
    if (!q.metadata.fromCache) { Object.keys(S.docs).forEach(p => { if (p.startsWith(c + '/') && !vi.has(p) && !pend[p] && !voo[p]) { delete S.docs[p]; existe.delete(p); } }); ok.add(c); }
    if (ok.size === cols.length && !pronto) { deriva(); clearTimeout(lento); pronto = true; if (!mes || !ano) { const u = S.lan.reduce((m, r) => r.v > m ? r.v : m, ''), t = u || hoje(); mes = +t.slice(5, 7); ano = +t.slice(0, 4); } estado(); tela(); if (window.CEL?.vazio()) toast(CEL.erro() || 'Conecte à internet uma vez para baixar seus dados.', null, null, 12);
      if (!window.CEL) window.Nuvem?.liga({ mcp: () => mcp, pronto: () => pronto && !Object.values(falha).some(x => x === 99), docs: () => { const o = {}; for (const p in S.docs) o[p] = semNulo(S.docs[p]); return o; }, aplica: (p, d) => W(p, d), mudou: () => { if (aba() === 'cadastro' && !pop.open && !/INPUT|SELECT/.test(document.activeElement?.tagName)) tela(); }, avisa: n => toast(n === 1 ? '1 mudança feita no iPhone ou no site entrou aqui.' : `${n} mudanças feitas no iPhone ou no site entraram aqui.`),
        salvou: async () => { for (let i = 0; i < 120; i++) { if (!Object.keys(pend).length && !Object.keys(voo).length) return true; await new Promise(r => setTimeout(r, 250)); } return false; } }); }
    else if (pronto) { const f = document.activeElement; if (f && app.contains(f) && /INPUT|SELECT/.test(f.tagName) && f.type !== 'checkbox' && !Object.keys(pend).length && !f.dataset.f) { f.addEventListener('blur', suja, { once: true }); } else suja(); }
  }, () => { clearTimeout(lento); if (!pronto) app.innerHTML = '<p class="vazio">Não consegui abrir seus dados. Recarregue a página.</p>'; else toast('A conexão com os dados caiu. Recarregue a página antes de continuar.', null, null, 20); }));
})();
}
