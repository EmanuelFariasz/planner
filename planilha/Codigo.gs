// Planner financeiro: liga o app do iPhone e o site à planilha. Roda na conta do dono da planilha.
// "dados" é a cópia que o planner do Claude publica; "entrada" recebe as mudanças feitas fora do Claude até ele incluir; "feitos" lista as já incluídas.
const prop = () => PropertiesService.getScriptProperties();
const aba = n => SpreadsheetApp.getActive().getSheetByName(n);
const sai = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

/** Rode uma vez: cria o código de conexão. */
function instalar() {
  if (!prop().getProperty('chave')) prop().setProperty('chave', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  aba('iPhone').getRange('A2').setValue(prop().getProperty('chave'));
}
/** Troca o código de conexão. Os aparelhos ligados param de atualizar até ler o QR code de novo. */
function novoCodigo() { prop().deleteProperty('chave'); instalar(); }

function doGet() { return ContentService.createTextOutput('Planner financeiro: serviço no ar.'); }
function doPost(ev) {
  try {
    const p = JSON.parse(ev.postData.contents), k = prop().getProperty('chave');
    if (!k || p.chave !== k) return sai({ erro: 'Código de conexão inválido. Leia o QR code de novo.' });
    return sai(troca(p.ops || [], p.vers || {}));
  } catch (x) { return sai({ erro: 'A planilha não respondeu: ' + String(x.message || x).slice(0, 120) }); }
}

function troca(ops, vers) {
  const trava = LockService.getScriptLock(); trava.waitLock(25000);
  try {
    const E = aba('entrada'), F = aba('feitos'), nf = F.getLastRow() - 1; let uF = JSON.parse(prop().getProperty('feitos') || '[]');
    // tira da entrada o que o planner já incluiu
    if (nf > 0) {
      const L = new Set(F.getRange(2, 1, nf, 1).getValues().map(l => String(l[0])).filter(Boolean)), ne = E.getLastRow() - 1;
      if (ne > 0) { const l = E.getRange(2, 1, ne, 3).getValues(), fica = l.filter(x => x[0] && !L.has(String(x[0]))); if (fica.length < ne) { E.getRange(2, 1, ne, 3).clearContent(); if (fica.length) E.getRange(2, 1, fica.length, 3).setValues(fica); } }
      F.deleteRows(2, nf); if (F.getMaxRows() < 200) F.insertRowsAfter(F.getMaxRows(), 800);
      uF = uF.concat([...L]).slice(-250); prop().setProperty('feitos', JSON.stringify(uF));
    }
    const n = E.getLastRow() - 1, tem = n > 0 ? E.getRange(2, 1, n, 3).getValues().filter(l => l[0]) : [], ids = new Set(tem.map(l => String(l[0])).concat(uF)), novas = [];
    for (const o of ops) {
      if (!o || !/^m[a-z0-9]{8,30}$/.test(o.id) || ids.has(o.id) || !/^(lanc|cred|base|orc)\/[\w-]{1,40}$/.test(o.p) || !o.d || typeof o.d !== 'object') continue;
      const j = '~' + JSON.stringify({ p: o.p, d: o.d }); if (j.length > 49000) continue; ids.add(o.id); novas.push([o.id, String(o.em || Date.now()), j]);
    }
    if (novas.length) { const i = E.getLastRow() + 1; if (E.getMaxRows() < i + novas.length) E.insertRowsAfter(E.getMaxRows(), 500); E.getRange(i, 1, novas.length, 3).setValues(novas); }
    // manda só os documentos que mudaram desde a última vez deste aparelho
    const S = aba('dados'), m = S.getLastRow() - 1, docs = [], todos = [];
    if (m > 0) S.getRange(2, 1, m, 4).getValues().forEach((l, i) => {
      const p = String(l[0]), v = String(l[1]); if (!p || v === 'x' || !v) return; todos.push(p); if (vers[p] === v) return;
      docs.push({ p, v, j: S.getRange(i + 2, 5, 1, +l[3]).getValues()[0].map(c => String(c).slice(1)).join('') });
    });
    return { docs, todos, ops: tem.concat(novas).map(l => { try { return { id: String(l[0]), ...JSON.parse(String(l[2]).slice(1)) }; } catch (x) { return null; } }).filter(Boolean) };
  } finally { SpreadsheetApp.flush(); trava.releaseLock(); }
}
