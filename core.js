/* Regras do planner sem tela: leitura de arquivos, nomes, duplicados e cálculos. */
const Core = (() => {
  const MES = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const FAT = 'c43', TR = 'c44', AP = 'c45';
  const p2 = n => String(n).padStart(2, '0');
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const iso = (y, m, d) => `${y}-${p2(m)}-${p2(d)}`;
  const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const limpo = s => semAcento(s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v ?? '').replace(/[\u2212\u2013]/g, '-').replace(/R\$|\s|\u00a0|"/g, '');
    if (!s || !/\d/.test(s)) return null;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    const suf = s.match(/([DC])$/i); if (suf) { if (/d/i.test(suf[1])) neg = true; s = s.slice(0, -1); }
    if (/-$/.test(s)) { neg = true; s = s.slice(0, -1); }
    if (/^[-+]/.test(s)) { if (s[0] === '-') neg = true; s = s.slice(1); }
    if (!/^[\d.,]+$/.test(s)) return null;
    const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
    if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (c >= 0) s = (s.match(/,/g).length > 1) ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s);
    return isNaN(n) ? null : (neg ? -n : n);
  }

  const okData = (y, m, d) => y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate() ? iso(y, m, d) : null;
  function data(v, anoRef) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return isNaN(v) ? null : okData(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
    if (typeof v === 'number') {
      if (v < 30000 || v > 70000) return null;
      const t = new Date(Math.round((Math.floor(v) - 25569) * 864e5));
      return okData(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
    }
    const s = String(v).trim();
    let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return okData(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{6}|$|\[|\.)/))) return okData(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})(?!\d)/))) return okData(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
    if ((m = semAcento(s).toLowerCase().match(/^(\d{1,2})\s*(?:de\s+|\/|-|\s)\s*([a-z]{3})[a-z]*\.?(?:\s*(?:de\s+|\/|-|\s)\s*(\d{4}|\d{2}))?/))) {
      const i = MES.findIndex(x => x.toLowerCase() === m[2]);
      if (i >= 0) return okData(m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : (anoRef || new Date().getFullYear()), i + 1, +m[1]);
    }
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})$/))) return okData(anoRef || new Date().getFullYear(), +m[2], +m[1]);
    return null;
  }

  /* ---------- nomes: "Compra no debito: No estabelecimento LANCHONETE MARIA JOAO PESSOA BRA" e "Lanchonete Maria" viram o mesmo nome ---------- */
  const CIDADES = ['JOAO PESSOA','SAO PAULO','OLINDA','RECIFE','CABEDELO','PAULISTA','OSASCO','CURITIBA','BELO HORIZONTE','RIO DE JANEIRO','PORTO ALEGRE','CAMPINA GRANDE','BARUERI','GUARULHOS','FRANCA','JABOATAO DOS','JABOATAO','IGARASSU','ABREU E LIMA','BRASILIA','FORTALEZA','NATAL','CAMPINAS','SAO JOSE DO'];
  function nomeBase(desc, cfg) {
    let s = semAcento(desc).toUpperCase();
    const own = cfg && ehProprio(desc, cfg);
    const cheio = limpo(desc);
    s = s.split(/\s-\s(?=[•*\d])/)[0];
    s = s.replace(/\bPARCELA\s*\d+\s*(\/|DE)\s*\d+/g, ' ').replace(/\s\d{1,2}\/\d{1,2}\s*$/, ' ');
    const dev = /DEVOLVID/.test(s) ? 'DEVOLVIDO ' : '';
    s = s.replace(/COMPRA (NO|A|COM) (DEBITO|CREDITO)( VIRTUAL)?|NO ESTABELECIMENTO|(PIX|TRANSFERENCIA) (ENVIAD[OA]|RECEBID[OA])( DEVOLVID[OA])?( PELO PIX)?|TRANSF PIX|PIX QR CODE/g, ' ');
    s = s.replace(/[^A-Z0-9]+/g, ' ').replace(/\bCP\b/g, ' ').replace(/\b99( ?(APP|POP|TAXI))?\b/g, ' 99APP ').replace(/\bNUPAY\b/g, ' ').replace(/\b\d{1,2}(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\b|\b\d{1,2}H\d{2}(MIN)?\b/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
    s = s.replace(/\b(\w+)( \1\b)+/g, '$1').replace(/^(PIX|COMPRA|DEBITO|CREDITO) (?=\S)/, '').replace(/\s(BRA|BR)$/, '').trim();
    for (const c of CIDADES) if (s.endsWith(' ' + c)) { s = s.slice(0, -c.length).trim(); break; }
    s = s.replace(/\s(PB|PE|SP|RJ|MG)$/, '').trim();
    if (own) for (const x of cfg.excecoes || []) if (cheio.includes(limpo(x))) s += ' ' + limpo(x);
    return (dev + (s || cheio)).trim().slice(0, 70);
  }
  const GENERICO = /^(DEVOLVIDO )?(PIX|TRANSFERENCIA|COMPRA|DEBITO|CREDITO)( (ENVIAD[OA]|RECEBID[OA]|PELO|PIX|NO|DEBITO|CREDITO|EM CONTA))*$/;
  const semNome = c => c[0] === 'X';
  const chave = (desc, p, cfg) => { const n = nomeBase(desc, cfg); return (GENERICO.test(n) ? 'X' : '') + (p === 'R' ? 'R_' : 'D_') + n.replace(/ /g, '_'); };

  function ehProprio(desc, cfg) { const s = limpo(desc); return (cfg.proprios || []).some(x => limpo(x) && s.includes(limpo(x))); }
  /* dinheiro que só mudou de lugar: entre as próprias contas, aplicação e resgate */
  function neutro(r, cfg) {
    if (r.k === TR || r.k === AP || r.rt === 'p') return true;
    if (r.rt) return false;
    if (r.k) return false;
    if (r._n === undefined) {
      const s = ' ' + limpo(r.t) + ' ';
      const exc = (cfg.excecoes || []).some(x => limpo(x) && s.includes(limpo(x)));
      r._n = !exc && (ehProprio(r.t, cfg) ? 'proprio' : (cfg.invest || []).some(x => limpo(x) && s.includes(' ' + limpo(x) + ' ')) ? 'invest' : false);
    }
    return !!r._n;
  }

  /* Pix para pessoa: o mesmo amigo pode ser lanche hoje e serviço amanhã, então o nome não define a categoria.
     Vale, nesta ordem: o que está marcado em cfg.nomes, o CPF ou CNPJ do extrato e, por fim, o jeito do nome. */
  const EMPRESA = /\b(LTDA|S A(?=$)|SA(?=$)|ME(?=$)|MEI(?=$)|EPP|EIRELI|CIA|COMPANHIA|COMERCIO|COMERCIAL|SERVICOS?|SOLUCOES|TECNOLOGIAS?|PAGAMENTOS?|PAG|PAY|BANCO|FINANCEIRA|INSTITUICAO|ASSOCIACAO|SOCIEDADE|IGREJA|PAROQUIA|SINDICATO|SIND|PREFEITURA|GOVERNO|RECEITA|MINISTERIO|SECRETARIA|FEDERAL|ESCOLA|COLEGIO|FACULDADE|UNIVERSIDADE|CURSOS?|CLINICA|HOSPITAL|FARMACIA|DROGARIA|MERCAD\w*|SUPERMERCADOS?|MINI ?MERCADO|HORTIFRUTI|PADARIA|PANIFICADORA|CONFEITARIA|DOCERIA|RESTAURANTE|LANCHONETE|LANCHES|PIZZA\w*|BURG\w+|HAMBURG\w+|CAFE|CAFETERIA|BAR|ACAI|SORVET\w+|GELATERIA|CHURRASC\w+|ESPET\w+|FOOD|DELIVERY|POSTO|COMBUSTIV\w+|AUTO|OFICINA|MOTOS?|CAR|ESTACIONAMENTO|TRANSPORTES?|VIAGENS|TURISMO|HOTEL|POUSADA|LOJAS?|MODAS?|CALCADOS|ROUPAS|BOUTIQUE|PAPELARIA|PRESENTES|MAGAZINE|SHOP\w*|STORE|CELL|CELULARES|INFORMATICA|GRAFICA|CONSTRUCOES|MATERIAIS|MOVEIS|DISTRIBUI\w+|INDUSTRIA|FABRICACAO|BARBEIRO|BARBEARIA|SALAO|BEAUTY|ESTETICA|ACADEMIA|FIT|GYM|EVENTOS|PRODU\w+|STUDIO|ESTUDIO|DIGITAL|DIGITAIS|ONLINE|INTERNET|TELECOM\w*|BRASIL|GAMING|BET|CONVENIENCIA|ALIMENTOS|BEBIDAS|IMOBILIARIA|CONDOMINIO|ADVOCACIA|ADVOGADOS|SEGUROS|CORRETORA|GATEWAY|TRADE|COM|COMBR|IFOOD|UBER|99APP|AMAZON|SHOPEE)\b/;
  const NOMES = new Set('ADRIANA ADRIANO AELSON ALAN ALANA ALBERTO ALBERIO ALESSANDRA ALESSANDRO ALEX ALEXANDRA ALEXANDRE ALICE ALINE ALISSON ALLYSSON ALMIR ALYSSON AMANDA ANA ANDERSON ANDRE ANDREA ANDREIA ANDRESSA ANGELA ANNA ANTONIA ANTONIO ARIANE ARLAN ARTHUR ARTUR ASAF ASAFE AUGUSTO AURELIO BARBARA BEATRIZ BERNARDO BIANCA BRENDA BRENO BRUNA BRUNO CAIO CAMILA CAMILLA CAMMYLA CARLA CARLOS CAROLINA CAROLINE CASSIO CATARINA CECILIA CELIA CELSO CESAR CHARLES CIBELLE CICERA CICERO CINTIA CLARA CLAUDIA CLAUDIO CLEIDE CLEITON CLEYTON CRISTIANE CRISTIANO CRISTINA CYNTHIA DAIANE DALVA DAMIANA DAMIAO DANIEL DANIELA DANIELE DANIELLE DANILO DANYLLO DAVI DAVID DEBORA DEISE DENILSON DENISE DIANA DIEGO DIOGENES DIOGO DOUGLAS EDER EDILEUZA EDILSON EDINALDA EDINALDO EDMILSON EDNA EDSON EDUARDA EDUARDO EDVALDO EDVANIA ELAINE ELENILDA ELIANE ELIAS ELIEL ELIELSON ELISA ELISANGELA ELIZABETE ELIZABETH EMANUEL EMANUELA EMANUELE EMERSON EMILIA EMILLY EMMANUELA ERIC ERICA ERICK ERICLES ERIKA ERIVALDO ESTER EUNICE EVELLIN EVELLY EVELYN EVERTON EWERTON FABIANA FABIANE FABIANO FABIO FABRICIO FATIMA FAUSTO FELIPE FELIPPE FERNANDA FERNANDO FILIPE FLAVIA FLAVIO FRANCIELE FRANCILVAM FRANCISCA FRANCISCO GABRIEL GABRIELA GABRIELLA GABRIELLE GALVANI GENI GERLANE GERSON GILBERTO GILVAN GIOVANA GIOVANNA GISELE GISLAINE GLEYBSON GRAZIELA GUILHERME GUSTAVO HEITOR HELENA HELIO HELLEN HENRIQUE HERBERT HERICK HERMES HIGOR HUGO IAGO IAN IGOR INGRID IRENE ISAAC ISABEL ISABELA ISABELLA ISABELLE ISADORA ISMAEL ISRAEL ITALO IURI IVAN IVALDO IVONE JACKSON JACQUELINE JADSON JAIME JAIR JAMILLY JANAINA JANDRE JANINE JAQUELINE JEAN JEFFERSON JENNIFER JESSICA JOANA JOAO JOAQUIM JOEL JONAS JONATAS JONATHAN JORGE JOSE JOSEFA JOSELIO JOSENILDO JOSIANE JOYCE JUAN JULIA JULIANA JULIANE JULIO JUSSARA KAILANE KAMILA KAMILLY KAMYLLA KARINA KARINNA KARINE KARLA KATIA KEILA KELLY KEVIN LAIS LARISSA LARYSSA LAURA LAYANE LEANDRO LEILA LEONARDO LETICIA LEVI LIBNA LIDIA LILIAN LINO LIVIA LORENA LUANA LUCAS LUCIA LUCIANA LUCIANO LUCIENE LUDMILA LUIS LUISA LUIZ LUIZA LUZIA MANOEL MANUEL MANUELA MARCELA MARCELO MARCIA MARCIO MARCO MARCOS MARCULINO MARIA MARIANA MARILENE MARINA MARIO MARLENE MARTA MATEUS MATHEUS MAURICIO MAURO MAX MAYARA MICAEL MICHELE MICHELLE MIGUEL MILENA MILTON MIRELLA MIRIAM MOISES MONICA MURILO NAARA NADIA NATALIA NATAN NATANAEL NATHALIA NAYARA NELSON NICOLAS NICOLE NILTON OLIVIA OSCAR OTAVIO PALOMA PAMELA PATRICIA PAULA PAULO PEDRO PRISCILA PRISCILLA RAFAEL RAFAELA RAFAELLA RAIANE RAISSA RALF RAMON RAQUEL RAUL RAYANE RAYANNY REBECA REGINA REGINALDO REINALDO RENAN RENATA RENATO RENNAN RICARDO RITA ROBENILSON ROBERINO ROBERTA ROBERTO ROBSON RODRIGO ROGERIO ROMULO RONALDO RONYEDSON ROSANA ROSANGELA ROSICLEIDE RUAN RUTE RUTH SABRINA SAMARA SAMUEL SANDRA SANDRO SANTIAGO SARA SARAH SAULO SEBASTIAO SERGIO SEVERINA SEVERINO SHEILA SILVANA SILVANIA SILVIA SILVIO SIMONE SOFIA SOLANGE SONIA SOPHIA STEFANY STEPHANIE SUELEN SUELI SUELLEN SUZANA TACITO TAINA TAIS TAISE TALITA TAMIRES TARCISIO TATIANA TATIANE TEREZA THAIS THALITA THAYS THIAGO THOMAS TIAGO URSULA VALERIA VALTER VANDERLEI VANESSA VERA VERONICA VICENTE VICTOR VICTORIA VINICIUS VITOR VITORIA VIVIAN VIVIANE WAGNER WALDIR WALFREDO WALLACE WALTER WANDERSON WASHINGTON WELLINGTON WESLEY WILLIAM WILLIAN WILSON YAGO YAN YASMIN YOHANA YURI ZELIA'.split(' '));
  const SOBRENOME = /\b(DA SILVA|DOS SANTOS|DO NASCIMENTO|DE (SOUZA|SOUSA|OLIVEIRA|LIMA|MELO|ALMEIDA|ARAUJO|ANDRADE|MORAIS|CARVALHO|FARIAS|BRITO|MIRANDA|MEDEIROS)|FERREIRA|PEREIRA|RODRIGUES|GOMES|ALVES|BARBOSA|SILVA|SANTOS|SOUZA|SOUSA|OLIVEIRA|LIMA|COSTA|SANTANA|NASCIMENTO|CAVALCANTI|CAVALCANTE|DANTAS|DINIZ|BARROS|ARAUJO|MOURA|RIBEIRO|MARTINS|VIEIRA|ROCHA|DIAS|MOREIRA|TEIXEIRA|CARDOSO|NUNES|MARQUES|FILHO|JUNIOR|NETO)\b/;
  const semDev = n => n.replace(/^(DEVOLVIDO\s+|PIX (ENVIADO|RECEBIDO) (DEVOLVIDO )?)+/, '').trim();
  const ehPix = desc => /\b(PIX|TRANSF|TRANSFERENCIA|TED)\b/.test(limpo(desc));
  function ehPessoa(desc, cfg) {
    if (!ehPix(desc) || cfg && ehProprio(desc, cfg)) return false;
    const n = semDev(nomeBase(desc, cfg)), m = cfg && cfg.nomes && cfg.nomes[n]; if (m) return m === 'p';
    if (/\d{2}\.?\d{3}\.?\d{3}\/\d{4}/.test(desc)) return false;
    if (/[•*]{2,}\.\d{3}\.\d{3}-[•*]{2}|\d{3}\.\d{3}\.\d{3}-\d{2}/.test(desc)) return true;
    const w = n.split(' '); if (w.length < 2 || /\d/.test(n) || EMPRESA.test(n)) return false;
    return NOMES.has(w[0]) || SOBRENOME.test(n);
  }

  /* categoria que cada nome já recebeu antes; escolha feita à mão vence, depois a mais usada, depois a mais recente */
  function historico(lan, cre, regras, cfg) {
    const h = new Map(), ult = new Map();
    const soma = (r, p) => {
      if (!r.k || r.dup) return;
      const c = chave(r.t, p, cfg); if (semNome(c)) return;
      if (ehPessoa(r.t, cfg)) { const a = ult.get(c); if (!a || r.d >= a.d) ult.set(c, { k: r.k, d: r.d }); return; } let o = h.get(c); if (!o) h.set(c, o = {});
      const q = o[r.k] || (o[r.k] = { n: 0, d: '' }); q.n++; if (r.d > q.d) q.d = r.d;
    };
    lan.forEach(r => soma(r, r.p)); cre.forEach(r => soma(r, r.x < 0 ? 'R' : 'D'));
    const out = new Map();
    for (const [c, o] of h) out.set(c, Object.entries(o).sort((a, b) => b[1].n - a[1].n || (a[1].d < b[1].d ? 1 : -1))[0][0]);
    out.fixo = new Set(); out.ult = ult;
    for (const [c, v] of Object.entries(regras || {})) if (v && v.k) { out.set(c, v.k); if (v.fixo) out.fixo.add(c); }
    return out;
  }
  /* o nome da loja já diz o que ela vende: [expressão, categoria, R quando é entrada]; a primeira que casar vale */
  const PISTAS = [
[/\b(FARMACIAS?|DROGARIA|DROGASIL|DROGA RAIA|RAIADROGASIL|PAGUE MENOS)\b/,'c11'],
[/\b(SPOTIFY|NETFLIX|GOOGLE ONE|APPLE COM BILL|ICLOUD|ADOBE|CANVA|OPENAI|CHATGPT|ANTHROPIC|CLAUDE AI|AMAZONPRIMEBR|DISNEY PLUS|HBO|DUOGOURMET)\b/,'c19'],
[/\b(BRISANET)\b/,'c08'],[/\b(VIVO CONTROLE|INTER ?CEL)\b/,'c09'],[/\bRECEITA FEDERAL\b/,'c35'],
[/^AZUL LINHAS|\b(LATAM|GOL LINHAS|TAP WEB|GOTOGATE\d*|BOOKING|HOSTELWORLD|HOSTEL|HOTEL|POUSADA|AIRBNB|DECOLAR|FLIXBUS|BLABLACAR|TAXA DE EMBARQUE)\b|^FLIX\b/,'c26'],
[/\b(SYMPLA|INGRESSO|CINEMA|CINEMARK|CINEPOLIS|KINOPLEX|OUTGO|YUZER|TEMBICI|WHOOSH|LETSGOPATINETES)\b|^ZIG\b/,'c18'],
[/^IFD .*(SUPERMERCADO|MERCADINHO|DISTRIBUICAO)|\b(SUPERMERCADOS?|MERCADINHO|MERCEARIA|HORTIFRUTI|SACOLAO|QUITANDA|VAREJAO|ATACADAO|ATACADISTA|ASSAI|PAO DE ACUCAR|COMPANHIA BRASILEIRA DE DISTRIBUICAO|CARREFOUR|SMART MARKET|PADARIA|PANIFICADORA\w*|A GRANEL)\b/,'c05'],
[/^(IFD|99FOOD)\b|CONVENIE?NC|\b(\w*BURGU?ER\w*|\w*BURGUERIA|HAMBURGUERIA|\w*ESPETINHO\w*|ESPETOS|PIZZA|PIZZARIA|SUBWAY|MCDONALDS\w*|BOBS|HABIBS|ACAI|SORVETES?|GELATERIA|GELATO|GELAD|PALETOS|BACIO DI LATTE|CAFE|CAFFE|CAFETERIA|LANCHONETE\w*|LANCHES|\w*LANCHES|PASTEL|TAPIOCARIA|ESFIHARIA|DOCERIA|PAST[E]?LARIA|CANTINA|CHURRASCARIA|BAR|CARDAPIOWEB|ZAMP|OFNER)\b/,'c27'],
[/\b(RESTAURANTE|COMEDORIA|GALETERIA)\b/,'c29'],
[/\b(CALCADOS|ROUPAS|RENNER|RIACHUELO|TORRA|HERING\w*|HERINGSTOREML|C E A|MODAS|MORMAII)\b/,'c21'],
[/\b(ENXOVAIS)\b/,'c22'],
[/^POSTO |\b(SHELL BOX|PETROLEO|COMBUSTIVEIS|ESTACIONAMENTO|CONCESSIONARIA ROTA|PEDAGIO|SEM PARAR)\b/,'c03'],
[/^UBER TRIP/,'c03'],
[/\b(LAVANDERIA)\b/,'c12'],[/^CASAR PRE/,'c32'],[/^(HUBLA|HOTMART|KIWIFY|UDEMY)\b/,'c31'],
[/^CASHBACK\b/,'c42','R'],[/^EVENTO B3\b/,'c39','R']];
  /* hist.pistas são as anotações particulares (base/pistas): { nome: { k, o: 'o que é' } }; sem k, a loja é variada e fica para olhar depois */
  function pista(desc, p, hist, cfg) {
    const n = semDev(nomeBase(desc, cfg)), P = hist.pistas || {}, a = Object.keys(P).filter(x => (' ' + n + ' ').includes(' ' + x + ' ') || n.startsWith(x)).sort((x, y) => y.length - x.length)[0];
    if (a && P[a] && p === 'D') return { k: P[a].k || '', de: P[a].o ? 'pesq' : 'nome', o: P[a].o || '' };
    const r = PISTAS.find(x => (x[2] || 'D') === p && x[0].test(n)); return r ? { k: r[1], de: 'nome' } : null;
  }
  function sugere(desc, p, hist, cfg, cartao) {
    const s = sugereBase(desc, p, hist, cfg, cartao); if (s || ehPessoa(desc, cfg)) return s;
    const q = pista(desc, p, hist, cfg); return q && q.k && (!hist.cats || hist.cats[q.k]) ? q : null;
  }
  function sugereBase(desc, p, hist, cfg, cartao) {
    const ch = chave(desc, p, cfg), c = hist.get(ch); if (c && (hist.fixo?.has(ch) || !ehPessoa(desc, cfg))) return { k: c, de: 'hist' };
    if (cartao) { if (p === 'R' && /PAGAMENTO|PAGTO/.test(limpo(desc))) return { k: FAT, de: 'regra' }; return null; }
    if (p === 'D' && /(PAGAMENTO|PAGTO|DEBITO AUTOMATICO).*FATURA/.test(limpo(desc))) return { k: FAT, de: 'regra' };
    const t = { t: desc }; if (neutro(t, cfg)) return { k: t._n === 'proprio' ? TR : AP, de: 'regra' };
    return null;
  }

  /* ---------- arquivos ---------- */
  function texto(buf) {
    const b = new Uint8Array(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\ufeff/, ''); }
    catch { return new TextDecoder('windows-1252').decode(b); }
  }
  function csv(t) {
    const linhas = t.split(/\r?\n/).filter(x => x.trim()).slice(0, 40);
    const conta = d => { const f = {}; linhas.forEach(l => { const n = l.replace(/"[^"]*"/g, '').split(d).length; if (n > 1) f[n] = (f[n] || 0) + 1; }); return Math.max(0, ...Object.entries(f).map(([n, q]) => q * Math.min(+n, 12))); };
    const d = [';', '\t', ',', '|'].map(x => [x, conta(x)]).sort((a, b) => b[1] - a[1])[0][0];
    const out = []; let row = [], c = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
      else if (ch === '"' && c.trim() === '') { q = true; c = ''; }
      else if (ch === d) { row.push(c.trim()); c = ''; }
      else if (ch === '\n') { row.push(c.trim()); if (row.some(x => x)) out.push(row); row = []; c = ''; }
      else if (ch !== '\r') c += ch;
    }
    row.push(c.trim()); if (row.some(x => x)) out.push(row);
    return out;
  }
  const ent = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
  function ofx(t) {
    const cartao = /<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(t);
    const venc = null;
    const rows = t.split(/<STMTTRN>/i).slice(1).map(b => {
      b = b.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0];
      const g = n => { const m = b.match(new RegExp('<' + n + '>([^<\\r\\n]*)', 'i')); return m ? ent(m[1].trim()) : ''; };
      const a = g('NAME'), m = g('MEMO');
      return { d: data(g('DTPOSTED')), t: (m && a && !limpo(m).includes(limpo(a)) && !limpo(a).includes(limpo(m)) ? a + ' - ' + m : (m.length >= a.length ? m : a)) || 'Sem descrição', x: num(g('TRNAMT')), fid: g('FITID') || undefined };
    }).filter(r => r.d && r.x !== null && r.x !== 0);
    return { cartao, venc, rows };
  }
  /* extrato da Wise (CSV): cada moeda tem o seu arquivo, as tarifas vêm em linhas próprias e o câmbio traz a cotação */
  const ehWise = g => g && g[0] && g[0].includes('TransferWise ID');
  function wise(g) {
    const H = g[0], c = (r, n) => r[H.indexOf(n)] ?? '', n2 = v => String(v).trim() === '' ? null : parseFloat(v), SIM = { BRL: 'R$', USD: 'US$', EUR: '€', CAD: 'CA$', GBP: '£' }, f = (m, x) => (SIM[m] || m) + ' ' + r2(x).toFixed(2).replace('.', ',');
    const M = c(g[1] || [], 'Currency'), rows = [];
    g.slice(1).forEach(r => {
      const x = r2(n2(c(r, 'Amount')) || 0), d = data(c(r, 'Date')), id = c(r, 'TransferWise ID'), tp = c(r, 'Transaction Details Type'), desc = c(r, 'Description'); if (!d || !x) return;
      const de = c(r, 'Exchange From'), para = c(r, 'Exchange To'), q = n2(c(r, 'Exchange Rate')), chegou = n2(c(r, 'Exchange To Amount')), o = { d, x, fid: id };
      if (/^FEE-/.test(id) || tp === 'ACCRUAL_CHARGE') { o.t = tp === 'ACCRUAL_CHARGE' ? 'Tarifa dos investimentos Wise' : 'Tarifa Wise'; o.k = 'c35'; }
      else if (tp === 'CONVERSION' || tp === 'MONEY_ADDED' && de && de !== para) { const sai = x < 0 ? -x : r2(chegou / q), vem = x > 0 ? x : r2(chegou || -x * q); o.t = `Câmbio: ${f(de, sai)} para ${f(para, vem)}`; o.k = TR; if (x > 0) o.cx = { m: de, x: sai }; }
      else if (tp === 'CARD') { o.t = (x > 0 ? 'Estorno: ' : '') + (c(r, 'Merchant') || desc).replace(/\s+/g, ' '); if (x > 0) o.rt = 'n'; }
      else if (tp === 'INVESTMENT_TRADE_ORDER') { o.t = 'Rendimento Wise'; if (x > 0) o.k = 'c39'; }
      else if (x > 0) { const q1 = c(r, 'Payer Name'); o.t = 'Transferência recebida: ' + (q1 || desc); if (/^INTERCO/i.test(q1 || c(r, 'Payment Reference'))) { o.t = 'Transferência recebida: Inter Conta Global'; o.k = TR; } }
      else o.t = 'Transferência enviada: ' + (c(r, 'Payee Name') || desc);
      rows.push(o);
    });
    return { moeda: M === 'BRL' ? '' : M, rows };
  }
  const PAL = { data: /^(data|date|dt)\b|data lanc|data da compra|data mov/, nome: /descri|histor|titulo|title|estabelec|memo|nome|detalhe|^lancamento$|identificador/, valor: /^valor|amount|^quantia|valor \(|^montante/, entrada: /entrada|credito \(|^credito$|creditos/, saida: /saida|debito \(|^debito$|debitos/, parcela: /parcela/, tipo: /^tipo$|natureza|^d\/c$|^c\/d$/ };
  function cabecalho(g) {
    let melhor = -1, pt = 0;
    g.slice(0, 40).forEach((r, i) => {
      const c = r.map(x => semAcento(x ?? '').toLowerCase().trim());
      const n = Object.values(PAL).filter(p => c.some(x => x && x.length < 40 && p.test(x))).length;
      if (n > pt && n >= 2) { pt = n; melhor = i; }
    });
    return melhor;
  }
  function papeis(g, h) {
    const larg = Math.max(...g.slice(0, 60).map(r => r.length)), corpo = g.slice(h + 1, h + 40), out = Array(larg).fill('');
    const uso = new Set(), cab = h >= 0 ? g[h].map(x => semAcento(x ?? '').toLowerCase().trim()) : [];
    const taxa = (i, f) => { const v = corpo.map(r => r[i]).filter(x => x != null && x !== ''); return v.length ? v.filter(f).length / v.length : 0; };
    const ehD = i => taxa(i, x => data(x)) > .7, ehN = i => taxa(i, x => num(x) !== null && !(typeof x === 'string' && data(x))) > .7;
    const poe = (i, p) => { if (i >= 0 && !uso.has(p) && !out[i]) { out[i] = p; uso.add(p); } };
    for (const p of ['data', 'valor', 'entrada', 'saida', 'nome', 'parcela', 'tipo'])
      for (let i = 0; i < larg; i++) if (cab[i] && PAL[p].test(cab[i]) && !uso.has(p) && !out[i]) {
        if (p === 'data' && !ehD(i)) continue;
        if (['valor', 'entrada', 'saida'].includes(p) && !ehN(i)) continue;
        if (p === 'nome' && (ehD(i) || ehN(i) || /identificador/.test(cab[i]) && cab.some((x, j) => j !== i && /descri|titulo|title|histor/.test(x)))) continue;
        poe(i, p);
      }
    if (!uso.has('data')) poe([...out.keys()].find(i => ehD(i)) ?? -1, 'data');
    if (!uso.has('valor') && !uso.has('entrada') && !uso.has('saida')) poe([...out.keys()].find(i => !out[i] && ehN(i) && !/saldo/.test(cab[i] || '')) ?? -1, 'valor');
    if (!uso.has('nome')) {
      const tam = [...out.keys()].filter(i => !out[i] && !ehN(i) && !ehD(i)).map(i => [i, corpo.reduce((s, r) => s + String(r[i] ?? '').length, 0)]).sort((a, b) => b[1] - a[1]);
      if (tam.length && tam[0][1]) poe(tam[0][0], 'nome');
    }
    if (uso.has('valor')) out.forEach((p, i) => { if (p === 'entrada' || p === 'saida') out[i] = ''; });
    return out;
  }
  function linhas(g, h, pap, anoRef) {
    const ix = p => pap.indexOf(p), D = ix('data'), N = ix('nome'), V = ix('valor'), E = ix('entrada'), S = ix('saida'), P = ix('parcela'), T = ix('tipo');
    const nomes = pap.map((p, i) => p === 'nome' ? i : -1).filter(i => i >= 0);
    const out = []; let fora = 0;
    g.slice(h + 1).forEach(r => {
      const d = data(r[D], anoRef);
      let x = null;
      if (V >= 0) x = num(r[V]);
      else { const e = num(r[E]), s = num(r[S]); if (e) x = Math.abs(e); else if (s) x = -Math.abs(s); }
      if (x !== null && T >= 0) { const t = limpo(r[T]); if (/^(D|DEB|SAID|DESP|PAG)/.test(t)) x = -Math.abs(x); else if (/^(C|CRE|ENTR|RECE)/.test(t) && !/^COMP/.test(t)) x = Math.abs(x); }
      if (!d || x === null || x === 0) { if (r.some(c => c !== '' && c != null)) fora++; return; }
      const o = { d, t: nomes.map(i => String(r[i] ?? '').trim()).filter(Boolean).join(' - ') || 'Sem descrição', x: r2(x) };
      const pc = String(P >= 0 ? r[P] ?? '' : '').match(/(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/i); if (pc) o.n = +pc[1] + '/' + +pc[2];
      out.push(o);
    });
    return { rows: out, fora };
  }
  /* fatura em PDF: cada compra é uma linha "data  nome  valor" */
  function pdfLinhas(linhas, anoRef, vencRef) {
    const out = [], D = /^(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}\s+(?:de\s+)?(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s+(?:de\s+)?\d{4})?)(?=\s)/i, V = /([-+\u2212]?\s*(?:R\$)?\s*[-\u2212]?\s*\d{1,3}(?:\.\d{3})*,\d{2}\s*[-+]?)$/;
    for (const l0 of linhas) {
      const l = l0.replace(/\s+/g, ' ').trim(), a = l.match(D); if (!a) continue;
      const b = l.slice(a[0].length).trim(), c = b.match(V); if (!c) continue;
      let t = b.slice(0, -c[0].length).replace(/^[\s•·*.-]+(?=\S)|[\s-]+$/g, '').replace(/^\d{4}\s(?=[A-Za-z])/, '').trim(); if (!t || !/[A-Za-z]/.test(t) || /^(total|saldo|limite|vencimento|subtotal|fatura (anterior|atual)|de |a |at[eé] )/i.test(t)) continue;
      let d = data(a[1], anoRef), x = num(c[1].replace(/\s|\+/g, '')); if (!d || !x) continue;
      if (vencRef && !/\d{4}/.test(a[1]) && d > vencRef) d = (+d.slice(0, 4) - 1) + d.slice(4);
      if (x > 0 && /^(pagamento|pagto|estorno|cr[eé]dito de|desconto)/i.test(t)) x = -x;
      out.push({ d, t, x: r2(x) });
    }
    return out;
  }
  const dias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  const somaDia = (d, n) => { const t = new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5); return t.toISOString().slice(0, 10); };
  function faturas(S) {
    const m = {}; S.cre.forEach(r => { if (r.dup || r.an === 1) return; const k = r.c + '|' + r.v.slice(0, 7), q = m[k] || (m[k] = { c: r.c, ym: r.v.slice(0, 7), v: r.v, f: 0, p: 0, n: 0 }); if (r.x > 0) { q.f = r2(q.f + r.x); q.v = r.v; q.n++; } else q.p = r2(q.p - r.x); });
    return Object.values(m).filter(q => q.f > 0).map(q => ({ ...q, falta: r2(Math.max(0, q.f - q.p)) })).sort((a, b) => a.v < b.v ? 1 : a.v > b.v ? -1 : 0);
  }
  /* o pagamento que vem numa fatura quita a anterior: preenche primeiro o que falta nas faturas mais antigas e só o resto fica na própria */
  function alocaPagamento(fats, c, venc, valor) {
    const ym = venc.slice(0, 7), de = somaMes(ym + '-01', -2).slice(0, 7), out = []; let resta = r2(Math.abs(valor));
    fats.filter(f => f.c === c && f.falta > .05 && f.ym >= de && f.ym < ym).sort((a, b) => a.ym < b.ym ? -1 : 1).forEach(f => { if (resta <= 0) return; const x = Math.min(resta, f.falta); f.falta = r2(f.falta - x); resta = r2(resta - x); out.push({ v: f.v, x: r2(x) }); });
    if (resta > 0 && resta <= .05 && out.length) { out.at(-1).x = r2(out.at(-1).x + resta); resta = 0; }
    if (resta > 0) { const f = fats.find(q => q.c === c && q.ym === ym); if (f) f.falta = r2(Math.max(0, f.falta - resta)); out.push({ v: f ? f.v : venc, x: resta }); }
    return out;
  }
  /* vencimento da fatura que um pagamento do extrato quitou: pelo pagamento já lançado no cartão, pelo valor da fatura ou, por fim, pelo dia de vencimento do cartão do mesmo banco */
  function vencPago(S, r) {
    const perto = (a, b, n) => Math.abs(dias(a, b)) <= n, x = r.x, mesma = c => moedaDe(S.cartoes[c]) === (r._m || ''), por = l => l.sort((a, b) => (b.c === r.c) - (a.c === r.c) || Math.abs(dias(a.v, r.d)) - Math.abs(dias(b.v, r.d)))[0]?.v;
    const P = S.cre.filter(q => q.x < 0 && !q.dup && (q.k === FAT || ehPagamento(q.t)) && mesma(q.c) && perto(q.d, r.d, 5));
    const a = por(P.filter(q => Math.abs(-q.x - x) < .02)); if (a) return a;
    const dia = P.filter(q => q.c === r.c && perto(q.d, r.d, 3)); if (dia.length > 1 && Math.abs(dia.reduce((s, q) => s - q.x, 0) - x) < .02) return dia.sort((q, z) => q.v < z.v ? 1 : -1)[0].v;
    const b = por(faturas(S).filter(f => mesma(f.c) && dias(r.d, f.v) >= -10 && dias(r.d, f.v) <= 35 && Math.abs(f.f - x) < .05)); if (b) return b;
    const c = S.cartoes[r.c]; if (!c || !c.vence || !/FATURA/.test(limpo(r.t))) return null;
    for (let i = 0; i < 2; i++) { const m = somaMes(r.d.slice(0, 7) + '-01', i), v = iso(+m.slice(0, 4), +m.slice(5, 7), Math.min(c.vence, new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate())); if (dias(r.d, v) >= -7) return v; }
    return null;
  }
  const ehPagamento = t => /PAGAMENTO|PAGTO/.test(limpo(t));
  /* saldo dia a dia: saldo de hoje + pendentes + faturas em aberto + parcelas de dívidas */
  function previsao(S, de, n, extra, moeda = '') {
    const ate = somaDia(de, n), ev = []; const poe = (d, t, x, sim) => { if (d >= de && d <= ate) ev.push({ d, t, x, sim }); };
    S.lan.forEach(r => { if (!r.s && !r.dup && (r._m || '') === moeda) poe(r.v, r.t, r.p === 'R' ? r.x : -r.x); });
    faturas(S).forEach(q => { if (q.falta > .01 && moedaDe(S.cartoes[q.c]) === moeda) poe(q.v, 'Fatura ' + (S.cartoes[q.c]?.nome || ''), -q.falta); });
    Object.values(S.div || {}).forEach(d => { if (!d.venc || d.status === 'Finalizado' || moedaDe(d) !== moeda) return; for (let i = d.pagas || 0; i < (d.parc || 1); i++) poe(somaMes(d.venc, i), `${d.nome} ${i + 1}/${d.parc || 1}`, -(d.vparc || d.ini || 0)); });
    (extra || []).forEach(q => poe(q.d, q.t, q.x, true)); ev.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
    let s = r2(Object.keys(S.contas).filter(k => moedaDe(S.contas[k]) === moeda).reduce((t, k) => t + saldo(S, k), 0)); const ini = s, l = []; let i = 0;
    for (let j = 0; j <= n; j++) { const d = somaDia(de, j); while (i < ev.length && ev[i].d === d) s = r2(s + ev[i++].x); l.push({ d, s }); }
    return { ini, l, ev, min: l.reduce((a, b) => b.s < a.s ? b : a, l[0]) };
  }
  /* extrato novo que quita um lançamento que estava pendente */
  function quita(novos, pend) { const u = new Set(); novos.forEach(r => { if (r.ja) return; const q = pend.filter(x => !u.has(x._i) && x.p === r.p && Math.abs(x.x - r.x) < .01 && Math.abs(dias(x.v, r.d)) <= 7).sort((a, b) => Math.abs(dias(a.v, r.d)) - Math.abs(dias(b.v, r.d)))[0]; if (q) { u.add(q._i); r.pen = q; } }); }
  const parcelaDe = t => { const m = String(t).match(/(?:parcela\s*)(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/i) || String(t).match(/\s(\d{1,2})\/(\d{1,2})\s*$/); return m && +m[1] <= +m[2] && +m[2] > 1 ? +m[1] + '/' + +m[2] : undefined; };

  /* marca o que já está no planner; conta repetições, então duas compras iguais no mesmo dia continuam valendo */
  function duplicados(novos, atuais, chaveDe, frouxaDe) {
    const tem = new Map(), fro = new Map(), fid = new Set();
    atuais.forEach(r => { const a = chaveDe(r), b = frouxaDe(r); tem.set(a, (tem.get(a) || 0) + 1); fro.set(b, (fro.get(b) || 0) + 1); if (r.fid) fid.add(r.fid + '|' + b); });
    novos.forEach(r => {
      const a = chaveDe(r), b = frouxaDe(r);
      if (r.fid && fid.has(r.fid + '|' + b) || tem.get(a) > 0) { r.ja = 'igual'; tem.set(a, (tem.get(a) || 1) - 1); fro.set(b, (fro.get(b) || 1) - 1); }
    });
    novos.forEach(r => { if (r.ja) return; const b = frouxaDe(r); if (fro.get(b) > 0) { r.ja = 'parecido'; fro.set(b, fro.get(b) - 1); } });
  }

  /* compra à vista que o banco transformou em parcelas: a compra e a devolução se anulam (an) e as parcelas herdam o nome e a categoria dela.
     an 1 = as duas na mesma fatura; an 2 = em faturas diferentes, então continuam no total de cada uma. pc guarda o nome que o banco usa */
  const PARC = /^(PARC PARCELAMEN|PARCELAMENTO DE COMPRA)/, DEVP = /^COMPRA PARCELADA/, JURP = /^(IOF|JUROS)\b.*PARCELADO/;
  function parcelou(R, juros) {
    const M = new Map(), g = (r, k) => M.get(r) && k in M.get(r) ? M.get(r)[k] : r[k], poe = (r, o) => M.set(r, { ...M.get(r), ...o }), T = r => limpo(r.t);
    const num = r => (r.n || '').split('/').map(Number), livre = r => PARC.test(T(r)) && !g(r, 'pc'), nome = (r, o) => o.t.replace(/\s+\d{1,2}\/\d{1,2}\s*$/, '') + ' ' + r.n;
    const veste = (r, o, k) => poe(r, { pc: r.t, t: nome(r, o), ...(k && (!r.k || r.k === 'c34') ? { k } : r.k === 'c34' ? { k: '' } : {}) });
    const pend = [];
    R.filter(r => r.x < 0 && DEVP.test(T(r)) && !r.an).forEach(d => {
      const o = R.filter(r => r.x > 0 && r.c === d.c && Math.abs(r.x + d.x) < .005 && r.d <= d.d && dias(r.d, d.d) <= 60 && !g(r, 'an') && !r.n && !PARC.test(T(r))).sort((a, b) => a.d < b.d ? 1 : -1)[0];
      if (!o) return; const an = o.v.slice(0, 7) === d.v.slice(0, 7) ? 1 : 2, k = o.k; poe(o, { an, k: '' }); poe(d, { an, k: '' }); pend.push({ d, o, k });
    });
    const serie = (d, N, de) => R.filter(r => r.c === d.c && r.d === d.d && livre(r) && num(r)[1] === N && de(r));
    for (const firme of [true, false]) pend.filter(q => !q.ok).forEach(q => {
      const P = R.filter(r => r.c === q.d.c && r.d === q.d.d && livre(r) && r.n), tot = -q.d.x;
      let a = P.find(r => Math.abs(r.x * num(r)[1] - tot) <= .05 * num(r)[1]);
      if (!a && !firme && pend.filter(z => !z.ok && z.d.d === q.d.d).length === 1 && new Set(P.map(r => num(r)[1])).size === 1) a = P[0];
      if (!a) return; q.ok = 1; const N = num(a)[1], pos = new Set();
      serie(q.d, N, r => !firme || Math.abs(r.x - a.x) <= .05).forEach(r => { if (!pos.has(num(r)[0])) { pos.add(num(r)[0]); veste(r, q.o, q.k); } });
    });
    R.filter(r => livre(r) && r.n).forEach(r => {
      const I = R.filter(z => z !== r && z.c === r.c && z.d === r.d && g(z, 'pc') && num(z)[1] === num(r)[1] && num(z)[0] !== num(r)[0]), per = I.find(z => Math.abs(z.x - r.x) <= .05), nomes = new Set(I.map(z => g(z, 't').replace(/\s+\d{1,2}\/\d{1,2}$/, '')));
      const z = per || (nomes.size === 1 ? I[0] : null); if (z) veste(r, { t: g(z, 't') }, g(z, 'k'));
    });
    if (juros) R.filter(r => r.x > 0 && JURP.test(T(r)) && (!r.k || r.k === 'c34')).forEach(r => poe(r, { k: juros }));
    return M;
  }

  function vencFatura(card, d) {
    let [y, m, dia] = d.split('-').map(Number);
    if (dia >= card.fecha) m++;
    if (card.vence <= card.fecha) m++;
    while (m > 12) { m -= 12; y++; }
    return iso(y, m, Math.min(card.vence, new Date(y, m, 0).getDate()));
  }
  function somaMes(d, n) { let [y, m, dia] = d.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return iso(y, m, Math.min(dia, new Date(y, m, 0).getDate())); }

  /* ---------- cálculos, com as mesmas regras das fórmulas da planilha ---------- */
  const soma = (a, f) => r2(a.reduce((s, r) => s + (f ? f(r) : r.x), 0));
  const moedaDe = o => { const m = o && o.m || ''; return m === 'BRL' ? '' : m; };
  /* dinheiro que voltou de uma conta dividida. No Pix recebido: rt 'c' = de compras certas, com o valor de cada uma em rl; 'k' = de uma categoria (rk);
     'n' = não se sabe de quê; 'p' = só passou por ele. O gasto só diminui quando o dinheiro chega: o que falta receber continua contando como despesa.
     _ru = quanto deste Pix é reembolso (o resto é entrada) · _re = quanto desta compra já voltou */
  function reembolsos(S) {
    const id = new Map(); S.lan.concat(S.cre).forEach(r => { r._re = 0; r._ru = 0; id.set(r._i, r); }); S.reemb = [];
    S.lan.forEach(r => {
      if (r.p !== 'R' || r.dup || !r.rt || r.rt === 'p') return;
      if (!r.s) { r._ru = r.x; return; }
      if (r.rt !== 'c') { r._ru = r.x; S.reemb.push({ ym: r.v.slice(0, 7), d: r.d, _m: r._m, k: r.rt === 'k' ? r.rk || '' : null, x: r.x }); return; }
      for (const [i, v] of Object.entries(r.rl || {})) { const o = id.get(i); if (!v || !o || o.dup || o._m !== r._m) continue; const x = r2(Math.min(v, r.x - r._ru, o.x - o._re)); if (x > 0) { o._re = r2(o._re + x); r._ru = r2(r._ru + x); } }
    });
  }
  /* quanto cada dólar ou euro custou, em média, até cada dia. Só entram as compras de moeda com o valor pago conhecido (cx = { m, x }) */
  function custos(S) {
    const t = {}, h = {};
    S.lan.filter(r => r._m && r.p === 'R' && !r.dup && r.s && r.cx && r.cx.x > 0).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : !!moedaDe(a.cx) - !!moedaDe(b.cx)).forEach(r => {
      const de = moedaDe(r.cx), u = de ? h[de]?.at(-1)?.q : 1; if (!u) return;
      const q = t[r._m] || (t[r._m] = { x: 0, b: 0 }); q.x += r.x; q.b += r.cx.x * u; (h[r._m] ||= []).push({ d: r.d, q: q.b / q.x });
    });
    return (m, d) => { const l = h[m]; if (!l) return null; let q = l[0].q; if (d) for (const z of l) { if (z.d > d) break; q = z.q; } else q = l.at(-1).q; return q; };
  }
  /* moeda: '' real, 'USD', 'EUR' ou '*' = tudo em reais, pelo custo médio */
  function mes(S, y, m, real, moeda = '') {
    const ym = `${y}-${p2(m)}`, quer = r => moeda === '*' || (r._m || '') === moeda, semQ = [], T = S.cre.filter(r => !r.dup && r.v.startsWith(ym));
    const z = (r, x) => { if (moeda !== '*' || !r._m) return x; const q = S.custo?.(r._m, r.d); if (!q) { semQ.push(r); return 0; } return r2(x * q); };
    const L = S.lan.filter(r => !r.dup && r.v.startsWith(ym) && quer(r)), C = T.filter(quer), liq = r => z(r, r2(r.x - (r.p === 'R' ? r._ru || 0 : r._re || 0)));
    const vale = r => real ? !neutro(r, S.cfg) : r.k !== TR;
    const rec = L.filter(r => r.p === 'R' && vale(r) && r2(r.x - (r._ru || 0)) > 0), des = L.filter(r => r.p === 'D' && vale(r)), volta = (S.reemb || []).filter(q => q.ym === ym && quer(q));
    const o = { L, C, receitas: soma(rec.filter(r => r.s), liq), recPrev: soma(rec, liq), despesas: soma(des.filter(r => r.s), liq), fora: soma(L.filter(r => r.k !== TR && neutro(r, S.cfg) && r.p === 'D'), r => z(r, r.x)) };
    const cc = C.filter(r => r.k !== FAT && r.k !== TR && !r.an), semK = soma(volta, q => z(q, q.x)), noCartao = Math.min(soma(cc, r => z(r, r._re || 0)), soma(des.filter(r => r.s && r.k === FAT), liq));
    o.desPrev = r2(soma(des.filter(r => r.k !== FAT), liq) + soma(cc, liq) - semK);
    o.despesas = r2(o.despesas - noCartao - semK); o.voltou = r2(semK + noCartao + soma(des.filter(r => r.s), r => z(r, r._re || 0)));
    const cat = {}; const poe = (k, x) => cat[k] = r2((cat[k] || 0) + x);
    des.filter(r => r.s && r.k !== FAT).forEach(r => poe(r.k || '', liq(r)));
    cc.filter(r => r.k || r.x > 0 || real && !ehPagamento(r.t)).forEach(r => poe(r.k || '', liq(r)));
    volta.forEach(q => q.k && poe(q.k, -z(q, q.x)));
    o.cat = cat; o.semCusto = [...new Set(semQ)].length;
    const rc = {}; rec.forEach(r => rc[r.k || ''] = r2((rc[r.k || ''] || 0) + liq(r))); o.recCat = rc;
    const orc = (S.orc[y] || {}).cat || {}; o.orc = {}; Object.keys(orc).forEach(k => { const v = orc[k] && orc[k][m]; if (v) o.orc[k] = v; });
    o.orcado = r2(Object.values(o.orc).reduce((a, b) => a + b, 0));
    o.cartoes = {}; T.forEach(r => { if (r.an === 1) return; const q = o.cartoes[r.c] || (o.cartoes[r.c] = { fatura: 0, pago: 0 }); if (r.x > 0) q.fatura = r2(q.fatura + r.x); else q.pago = r2(q.pago - r.x); });
    return o;
  }
  const ano = (S, y, real, moeda = '') => MES.map((_, i) => { const o = mes(S, y, i + 1, real, moeda); return { r: o.receitas, d: o.despesas, semCusto: o.semCusto }; });
  function saldo(S, conta) { return r2((S.contas[conta]?.ini || 0) + S.lan.reduce((s, r) => s + (r.c === conta && !r.dup && r.s ? (r.p === 'R' ? r.x : -r.x) : 0), 0)); }

  return { MES, MESES, FAT, TR, AP, p2, r2, iso, limpo, semAcento, num, data, nomeBase, chave, semNome, neutro, ehProprio, ehPix, ehPessoa, semDev, historico, sugere, pista, texto, csv, ofx, cabecalho, papeis, linhas, parcelaDe, duplicados, parcelou, ehParc: t => PARC.test(limpo(t)), vencFatura, vencPago, alocaPagamento, ehPagamento, somaMes, mes, ano, saldo, soma, moedaDe, reembolsos, custos, ehWise, wise, pdfLinhas, dias, somaDia, faturas, previsao, quita };
})();
if (typeof module !== 'undefined') module.exports = Core;
