// ===== 旅遊小幫手 朋友共用雲端（Google 試算表）=====
// 給朋友版用：每個人（或每一組一起去的人）在 App 按「開啟雲端」，手機會自己產生一個空間代碼和通行碼。
// 資料在手機上先加密（AES-GCM，鑰匙只在手機和邀請連結裡）才傳上來，這裡存的是看不懂的亂碼。
// 不用改任何設定，直接部署成網頁應用程式（執行身分：我，存取權：所有人）。

const ROWS_SHEET = 'rows';
const SPACE_SHEET = 'spaces';
const SHARE_SHEET = 'share';
const CHUNK = 45000;            // 試算表一格最多 5 萬字
const MAX_SPACES = 3000;        // 最多幾個空間
const MAX_ROWS = 400;           // 每個空間最多幾筆（一趟旅程一筆）
const MAX_ROW_CHARS = 900000;   // 每筆最多幾個字（加密後）
const MAX_SPACE_CHARS = 8000000;// 每個空間最多幾個字

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const m = String(req.key || '').match(/^FC1\.([A-Za-z0-9_-]{16,32})\.([A-Za-z0-9_-]{24,64})$/);
    if (!m) return out({ ok: false, error: '雲端代碼不對，請重新開啟雲端' });
    const sp = m[1], tok = m[2];
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      if (!auth_(sp, tok)) return out({ ok: false, error: '雲端通行碼不對，請重新加入' });
      if (req.fn === 'sync') return out({ ok: true, data: sync_(sp, Number(req.args[0]) || 0, req.args[1] || []) });
      if (req.fn === 'share') return out({ ok: true, data: share_(sp, String(req.args[0] || ''), String(req.args[1] || '')) });
      return out({ ok: false, error: '不認得的指令' });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet(e) {
  const tok = e && e.parameter && e.parameter.s;
  if (tok) {
    const row = shareFind_(String(tok));
    if (!row) return out({ ok: false, error: 'gone' });
    return out({ ok: true, data: { u: row.u, json: row.json } });
  }
  return out({ ok: true, data: '旅遊小幫手朋友雲端正常運作中' });
}

function hash_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
}

// 第一次用的空間自動建立；之後通行碼要一樣
function auth_(sp, tok) {
  const sh = sheet_(SPACE_SHEET, ['空間代碼', '通行碼雜湊', '建立時間', '最後使用', '筆數', '字數']);
  const data = sh.getDataRange().getValues();
  const h = hash_(sp + '|' + tok);
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === sp) {
      if (String(data[r][1]) !== h) return false;
      sh.getRange(r + 1, 4).setValue(new Date());
      return true;
    }
  }
  if (data.length - 1 >= MAX_SPACES) throw new Error('朋友雲端已經滿了，請跟提供 App 的人說');
  sh.appendRow([sp, h, new Date(), new Date(), 0, 0]);
  return true;
}

function sync_(sp, since, rows) {
  const sh = sheet_(ROWS_SHEET, ['空間代碼', '資料ID', '更新時間戳', '最後同步', '字數', '資料（加密）']);
  const last = sh.getLastRow();
  const meta = last > 1 ? sh.getRange(2, 1, last - 1, 5).getValues() : [];  // 只讀前 5 欄，不讀整份資料
  const index = {};
  let n = 0, chars = 0;
  for (let i = 0; i < meta.length; i++) {
    if (String(meta[i][0]) !== sp) continue;
    index[String(meta[i][1])] = { r: i + 2, u: Number(meta[i][2]), len: Number(meta[i][4]) || 0 };
    n++; chars += Number(meta[i][4]) || 0;
  }
  const wrote = {};
  rows.forEach(function (row) {
    const id = String(row.id || ''), json = String(row.json || ''), u = Number(row.u) || 0;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new Error('資料代碼不對');
    if (json.length > MAX_ROW_CHARS) throw new Error('這趟旅程太大了，存不進雲端');
    const at = index[id];
    if (at && at.u >= u) return; // 雲端比較新，不覆蓋
    if (!at && n >= MAX_ROWS) throw new Error('雲端的旅程數量到上限了');
    const add = json.length - (at ? at.len : 0);
    if (chars + add > MAX_SPACE_CHARS) throw new Error('雲端空間滿了');
    const parts = [];
    for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
    const line = [sp, id, u, new Date(), json.length].concat(parts);
    const target = at ? at.r : sh.getLastRow() + 1;
    sh.getRange(target, 1, 1, Math.max(sh.getLastColumn(), line.length)).clearContent();
    sh.getRange(target, 1, 1, line.length).setNumberFormat('@').setValues([line.map(String)]);
    index[id] = { r: target, u: u, len: json.length };
    wrote[id] = json;
    if (!at) n++;
    chars += add;
  });
  const res = [];
  const lc = sh.getLastColumn();
  Object.keys(index).forEach(function (id) {
    const x = index[id];
    if (x.u <= since) return;
    const json = wrote[id] !== undefined ? wrote[id] : sh.getRange(x.r, 6, 1, Math.max(1, lc - 5)).getValues()[0].join('');
    res.push({ id: id, u: x.u, json: json });
  });
  if (rows.length) {
    const ssp = sheet_(SPACE_SHEET, []);
    const d = ssp.getDataRange().getValues();
    for (let r = 1; r < d.length; r++) if (String(d[r][0]) === sp) { ssp.getRange(r + 1, 5, 1, 2).setValues([[n, chars]]); break; }
  }
  return { rows: res };
}

// ===== 家人分享連結（只能看，給家人看的人自己決定要分享）=====
function shareFind_(tok) {
  if (!/^[A-Za-z0-9_-]{12,40}$/.test(tok)) return null;
  const all = sheet_(SHARE_SHEET, ['分享代碼', '空間代碼', '更新時間戳', '最後更新', '行程（JSON）']).getDataRange().getValues();
  for (let r = 1; r < all.length; r++) if (String(all[r][0]) === tok) return { r: r + 1, sp: String(all[r][1]), u: Number(all[r][2]), json: all[r].slice(4).join('') };
  return null;
}
function share_(sp, tok, json) {
  if (!/^[A-Za-z0-9_-]{12,40}$/.test(tok)) throw new Error('分享代碼不對');
  if (json.length > MAX_ROW_CHARS) throw new Error('行程太大了');
  const sh = sheet_(SHARE_SHEET, ['分享代碼', '空間代碼', '更新時間戳', '最後更新', '行程（JSON）']);
  const row = shareFind_(tok);
  if (row && row.sp !== sp) throw new Error('這個分享不是你的');
  if (!json) { if (row) sh.deleteRow(row.r); return { gone: true }; }
  const u = Date.now();
  const parts = [];
  for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
  const line = [tok, sp, u, new Date()].concat(parts);
  const target = row ? row.r : sh.getLastRow() + 1;
  sh.getRange(target, 1, 1, Math.max(sh.getLastColumn(), line.length)).clearContent();
  sh.getRange(target, 1, 1, line.length).setNumberFormat('@').setValues([line.map(String)]);
  return { u: u };
}

// 這個程式是獨立的 Apps Script 專案：第一次執行會自己建一個試算表，ID 存在指令碼屬性裡
let SS_ = null;
function ss_() {
  if (SS_) return SS_;
  const p = PropertiesService.getScriptProperties();
  let id = p.getProperty('SHEET_ID');
  if (id) { try { SS_ = SpreadsheetApp.openById(id); return SS_; } catch (e) {} }
  const ss = SpreadsheetApp.create('旅遊小幫手朋友雲端（資料已加密，請勿手動修改）');
  p.setProperty('SHEET_ID', ss.getId());
  SS_ = ss;
  return ss;
}
function sheet_(name, head) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (head.length) { sh.getRange(1, 1, 1, head.length).setValues([head]); sh.setFrozenRows(1); }
    const def = ss.getSheetByName('工作表1') || ss.getSheetByName('Sheet1');
    if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  }
  return sh;
}

// 部署前可以在編輯器按「執行」跑一次，授權並建立試算表
function setup() { sheet_(SPACE_SHEET, ['空間代碼', '通行碼雜湊', '建立時間', '最後使用', '筆數', '字數']); sheet_(ROWS_SHEET, ['空間代碼', '資料ID', '更新時間戳', '最後同步', '字數', '資料（加密）']); sheet_(SHARE_SHEET, ['分享代碼', '空間代碼', '更新時間戳', '最後更新', '行程（JSON）']); }

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
