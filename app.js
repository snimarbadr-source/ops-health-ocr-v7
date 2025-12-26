/* ========= بيانات ========= */
const LOCS = ["لوس", "ساندي", "بوليتو", "خارج الخدمة"];

let rows = [];
let editingId = null;
let isRunning = false;

const $ = (id) => document.getElementById(id);

/* ========= عناصر ========= */
const rowsTbody = $("rowsTbody");
const finalText = $("finalText");

const receiverName = $("receiverName");
const receiverCode = $("receiverCode");
const deputyName = $("deputyName");
const deputyCode = $("deputyCode");
const notesEl = $("notes");

const imageInput = $("imageInput");
const dropzone = $("dropzone");
const pickBtn = $("pickBtn");

const progressWrap = $("progressWrap");
const progressText = $("progressText");
const progressFill = $("progressFill");

const intro = $("intro");
const introLogo = $("introLogo");
const brandLeft = $("brandLeft");
const brandRight = $("brandRight");

const modalOverlay = $("modalOverlay");
const modalTitle = $("modalTitle");
const modalClose = $("modalClose");
const modalSave = $("modalSave");
const modalDelete = $("modalDelete");
const mCode = $("mCode");
const mName = $("mName");
const mLoc = $("mLoc");

const addRowBtn = $("addRowBtn");
const copyBtn = $("copyBtn");
const clearAllBtn = $("clearAllBtn");

/* ========= أدوات ========= */
const uid = () => Math.random().toString(36).slice(2, 10);

function sanitizeArabicName(s) {
  return (s || "")
    .replace(/[^\u0600-\u06FF\sـ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCodeChars(s){
  return (s || "")
    .replace(/[|]/g, "I")
    .replace(/[l]/g, "I")
    .replace(/[oO]/g, "0")
    .replace(/[س]/g, "S") // أحياناً OCR يلخبطها داخل كود
    .trim();
}

function sanitizeCode(s) {
  return normalizeCodeChars(s)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-/g, "")
    .trim();
}

function removeJunkSymbols(s) {
  return (s || "").replace(/[#!@\$%\^&\*\(\)\[\]\{\}_=+\\|;:'",.<>\/\?~`]+/g, " ");
}


function bestCodeFromString(s){
  // ندعم وجود "-" داخل الكود (مثل N-4) أو شرطة طويلة
  const raw = (s || "").toString();
  const t = sanitizeCode(raw.replace(/\s+/g,"").replace(/–/g,"-").replace(/—/g,"-"));

  // ترتيب الأطول أولاً حتى لا يلتقط D قبل DA/DS
  const patterns = [
    /\bDS-?\d{1,3}\b/,
    /\bDA-?\d{1,3}\b/,
    /\bAD-?\d{1,3}\b/,
    /\bD-?\d{1,3}\b/,
    /\bN-?\d{1,3}\b/,
    /\bC-?\d{1,3}\b/,
    /\bT-?\d{1,3}\b/,
    /\bV-?\d{1,3}\b/,
    /\bA-?\d{1,3}\b/,
  ];

  for (const p of patterns) {
    const m = t.match(p);
    if (m) return m[0].replace("-", "");
  }
  return "";
}


function extractCodeAndNameFromText(text) {
  let clean = removeJunkSymbols(text)
    .replace(/\u200f|\u200e/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return null;

  const codeMatch = clean.match(/([A-Za-z]{1,6}\s*-\s*\d{1,3}|[A-Za-z]{1,6}\s*\d{1,3})/);
  let code = codeMatch ? sanitizeCode(codeMatch[0]) : "";

  if (!code) {
    const toks = clean.split(" ");
    for (const tok of toks) {
      if (/\d/.test(tok)) {
        const cand = bestCodeFromString(tok);
        if (cand) { code = cand; break; }
      }
    }
  }
  if (!code) return null;

  let namePart = clean;
  if (codeMatch) namePart = clean.replace(codeMatch[0], " ");
  else namePart = clean.replace(new RegExp(code, "i"), " ");

  let name = sanitizeArabicName(namePart);
  if (!name) {
    const arabicChunks = clean.match(/[\u0600-\u06FF\sـ]{2,}/g);
    if (arabicChunks) name = sanitizeArabicName(arabicChunks.join(" "));
  }

  if (!code || !name) return null;
  return { code, name };
}

function autoSplitToModalFields(text) {
  const item = extractCodeAndNameFromText(text);
  if (!item) return false;
  mCode.value = item.code;
  mName.value = item.name;
  return true;
}

/* ========= رندر ========= */
function escapeHtml(s){
  return String(s || "")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

function renderRows() {
  rowsTbody.innerHTML = rows.map(r => {
    const locPill = `<span class="pill">${escapeHtml(r.loc)}</span>`;
    return `
      <tr data-id="${r.id}">
        <td>${escapeHtml(r.code)}</td>
        <td>${escapeHtml(r.name)}</td>
        <td>${locPill}</td>
        <td>
          <div class="t-actions">
            <button class="btn small btn-secondary" data-action="edit">تعديل</button>
            <button class="btn small btn-ghost" data-action="dup">نسخ</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
  rebuildFinalText();
}

/* ========= النص النهائي ========= */
function formatGroup(arr){
  if (!arr || arr.length === 0) return "—";
  return arr.map(x => `${x.name} | ${x.code}`).join("\n");
}

function rebuildFinalText() {
  const rName = sanitizeArabicName(receiverName.value);
  const rCode = sanitizeCode(receiverCode.value);
  const dName = sanitizeArabicName(deputyName.value);
  const dCode = sanitizeCode(deputyCode.value);
  const notes = (notesEl.value || "تحديث").trim() || "تحديث";

  const groups = { "لوس": [], "ساندي": [], "بوليتو": [], "خارج الخدمة": [] };
  for (const r of rows) (groups[r.loc] ||= []).push(r);

  let inFieldCount = 0;
  if (dName && dCode) inFieldCount += 1;
  for (const loc of ["لوس", "ساندي", "بوليتو"]) inFieldCount += (groups[loc]?.length || 0);
  const offCount = (groups["خارج الخدمة"]?.length || 0);

  const lines = [];
  lines.push("استلام العمليات");
  lines.push("");
  lines.push(`المستلم : ${rName || "—"}${rCode ? " | " + rCode : ""}`);
  lines.push("");
  lines.push(`النائب : ${dName || "—"}${dCode ? " | " + dCode : ""}`);
  lines.push("");
  lines.push(`عدد و اسماء الوحدات الاسعافيه في الميدان :{${inFieldCount}}`);
  lines.push("");
  lines.push("مستشفى لوس");
  lines.push(formatGroup(groups["لوس"]));
  lines.push("");
  lines.push("مستشفى ساندي");
  lines.push(formatGroup(groups["ساندي"]));
  lines.push("");
  lines.push("مستشفى بوليتو");
  lines.push(formatGroup(groups["بوليتو"]));
  lines.push("");
  lines.push(`خارج الخدمة : (${offCount})`);
  if (offCount > 0) lines.push(formatGroup(groups["خارج الخدمة"]));
  lines.push("");
  lines.push("تم استلام العمليات و جاهزون للتعامل مع البلاغات");
  lines.push("");
  lines.push(`الملاحظات : ${notes}`);

  finalText.value = lines.join("\n");
}

/* ========= مودال ========= */
function openModal(mode, row) {
  modalOverlay.classList.remove("hidden");
  if (mode === "add") {
    editingId = null;
    modalTitle.textContent = "إضافة سطر";
    modalDelete.classList.add("hidden");
    mCode.value = "";
    mName.value = "";
    mLoc.value = "لوس";
    mCode.focus();
  } else {
    editingId = row.id;
    modalTitle.textContent = "تعديل السطر";
    modalDelete.classList.remove("hidden");
    mCode.value = row.code;
    mName.value = row.name;
    mLoc.value = row.loc;
    mName.focus();
  }
}
function closeModal() { modalOverlay.classList.add("hidden"); editingId = null; }

function saveModal() {
  autoSplitToModalFields(mCode.value);
  autoSplitToModalFields(mName.value);

  const code = sanitizeCode(mCode.value);
  const name = sanitizeArabicName(mName.value);
  const loc = LOCS.includes(mLoc.value) ? mLoc.value : "لوس";

  if (!code || !name) { alert("لازم الكود + الاسم."); return; }

  if (editingId) {
    const idx = rows.findIndex(r => r.id === editingId);
    if (idx !== -1) rows[idx] = { ...rows[idx], code, name, loc };
  } else {
    rows.unshift({ id: uid(), code, name, loc });
  }
  closeModal();
  renderRows();
}

function deleteModal() {
  if (!editingId) return;
  rows = rows.filter(r => r.id !== editingId);
  closeModal();
  renderRows();
}

["paste","input"].forEach(evt=>{
  mCode.addEventListener(evt, ()=> queueMicrotask(()=> autoSplitToModalFields(mCode.value)));
  mName.addEventListener(evt, ()=> queueMicrotask(()=> autoSplitToModalFields(mName.value)));
});

/* ========= إدخال صورة ========= */
let selectedImageFile = null;

function setSelectedFile(file){
  selectedImageFile = file;
  if (file) {
    dropzone.querySelector(".dz-sub").textContent = "تم التقاط الصورة — جاري الاستخراج...";
    runPipeline();
  } else {
    dropzone.querySelector(".dz-sub").textContent = "أو اسحب صورة هنا — سيتم الاستخراج تلقائيًا بدون زر تشغيل.";
  }
}

pickBtn.addEventListener("click", ()=> imageInput.click());
dropzone.addEventListener("click", ()=> { dropzone.focus(); imageInput.click(); });

imageInput.addEventListener("change", (e) => setSelectedFile(e.target.files?.[0] || null));

dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("dragover"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  setSelectedFile(e.dataTransfer.files?.[0] || null);
});

function handlePaste(e){
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const it of items) {
    if (it.type?.startsWith("image/")) {
      const blob = it.getAsFile();
      if (blob) {
        setSelectedFile(blob);
        e.preventDefault();
        break;
      }
    }
  }
}
document.addEventListener("paste", handlePaste);
dropzone.addEventListener("paste", handlePaste);

/* ========= تحسين الصورة ========= */
function convolve(ctx, w, h, kernel){
  const src = ctx.getImageData(0,0,w,h);
  const dst = ctx.createImageData(w,h);
  const s = src.data, d = dst.data;
  for (let y=1;y<h-1;y++){
    for (let x=1;x<w-1;x++){
      const idx = (y*w + x)*4;
      let sum =
        s[idx-w*4-4]*kernel[0] + s[idx-w*4]*kernel[1] + s[idx-w*4+4]*kernel[2] +
        s[idx-4]*kernel[3]     + s[idx]*kernel[4]     + s[idx+4]*kernel[5] +
        s[idx+w*4-4]*kernel[6] + s[idx+w*4]*kernel[7] + s[idx+w*4+4]*kernel[8];
      sum = Math.max(0, Math.min(255, sum));
      d[idx]=d[idx+1]=d[idx+2]=sum;
      d[idx+3]=255;
    }
  }
  ctx.putImageData(dst,0,0);
}

async function preprocessVariant(file, opts){
  const img = new Image();
  img.decoding = "async";
  const url = URL.createObjectURL(file);
  try {
    await new Promise((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("Image load failed"));
      img.src = url;
    });

    const scale = opts.scale ?? 4;
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(img.width * scale);
    canvas.height = Math.floor(img.height * scale);
    const ctx = canvas.getContext("2d", { willReadFrequently:true });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;

    let sum = 0;
    const step = 24;
    for (let i=0;i<d.length;i+=4*step){
      sum += (0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]);
    }
    const avg = sum / (d.length/(4*step));
    const darkBg = (opts.forceInvert === true) ? true : (opts.forceInvert === false ? false : (avg < 130));

    const contrast = opts.contrast ?? 1.9;
    for (let i=0;i<d.length;i+=4){
      let v = (0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]);
      v = (v - 128) * contrast + 128;
      if (darkBg) v = 255 - v;
      v = Math.max(0, Math.min(255, v));
      d[i]=d[i+1]=d[i+2]=v;
      d[i+3]=255;
    }
    ctx.putImageData(imgData,0,0);

    if (opts.sharpen){
      convolve(ctx, canvas.width, canvas.height, [0,-1,0,-1,5,-1,0,-1,0]);
    }

    const imgData2 = ctx.getImageData(0,0,canvas.width,canvas.height);
    const d2 = imgData2.data;
    const thr = opts.thresh ?? 150;
    for (let i=0;i<d2.length;i+=4){
      const v = d2[i];
      const t = v > thr ? 255 : 0;
      d2[i]=d2[i+1]=d2[i+2]=t;
      d2[i+3]=255;
    }
    ctx.putImageData(imgData2,0,0);

    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* Progress */
function setProgress(pct) {
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  progressWrap.setAttribute("aria-hidden", "false");
  progressText.textContent = v + "%";
  progressFill.style.width = v + "%";
}
function resetProgress() {
  progressWrap.setAttribute("aria-hidden", "true");
  progressText.textContent = "0%";
  progressFill.style.width = "0%";
}

/* ========= استخراج أفضل لجدول: استخدم lines ثم عمود الكود/الاسم ========= */
function extractFromLines(lines){
  if (!Array.isArray(lines) || !lines.length) return [];

  const out = [];
  for (const ln of lines) {
    // lines have words: ln.words
    const words = ln.words || [];
    if (!words.length) continue;

    // Split words by x (RTL table: code is right side, name more left)
    // We'll pick code as word(s) with digits and mostly latin, near max x.
    let codeCand = "";
    let codeX = -Infinity;

    for (const w of words) {
      const t = (w.text || "").trim();
      if (!t) continue;
      if (!/\d/.test(t)) continue;
      const c = bestCodeFromString(t);
      if (!c) continue;
      const x = (w.bbox?.x0 ?? 0);
      if (x > codeX) { codeX = x; codeCand = c; }
    }

    // Name: collect Arabic-ish words excluding code-ish ones
    const nameParts = [];
    for (const w of words) {
      const t0 = (w.text || "").trim();
      if (!t0) continue;
      const t = removeJunkSymbols(t0).trim();
      if (!t) continue;

      const maybeCode = bestCodeFromString(t);
      if (maybeCode && maybeCode === codeCand) continue;
      // keep arabic segments
      const ar = sanitizeArabicName(t);
      if (ar) nameParts.push(ar);
    }

    const name = sanitizeArabicName(nameParts.join(" "));
    const code = sanitizeCode(codeCand);

    if (code && name) out.push({ code, name });
    else {
      // fallback parse full line text
      const full = (ln.text || words.map(w=>w.text).join(" ")).trim();
      const parsed = extractCodeAndNameFromText(full);
      if (parsed) out.push(parsed);
    }
  }

  // unique
  const seen = new Set();
  const unique = [];
  for (const it of out) {
    const k = it.code + "::" + it.name;
    if (!seen.has(k)) { seen.add(k); unique.push(it); }
  }
  return unique;
}

function extractFromWords(words) {
  if (!Array.isArray(words) || !words.length) return [];
  // old fallback
  const out = [];
  const byLine = {};
  const tol = 16;

  for (const w of words) {
    const t0 = (w.text || "").trim();
    if (!t0) continue;
    const t = removeJunkSymbols(t0).trim();
    if (!t) continue;
    const y = (w.bbox?.y0 ?? 0);
    const key = Math.round(y / tol);
    (byLine[key] ||= []).push({ text:t, x:(w.bbox?.x0 ?? 0) });
  }

  const keys = Object.keys(byLine).map(Number).sort((a,b)=>a-b);
  for (const k of keys) {
    const items = byLine[k].sort((a,b)=>a.x-b.x);
    const full = items.map(x=>x.text).join(" ");
    const parsed = extractCodeAndNameFromText(full);
    if (parsed) out.push(parsed);
  }

  const seen = new Set();
  const unique = [];
  for (const it of out) {
    const kk = it.code + "::" + it.name;
    if (!seen.has(kk)) { seen.add(kk); unique.push(it); }
  }
  return unique;
}

function extractFromText(text){
  const lines = (text || "").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const out = [];
  for (const line of lines) {
    const item = extractCodeAndNameFromText(line);
    if (item) out.push(item);
  }
  return out;
}

function addExtractedRows(extracted) {
  if (!extracted.length) return;
  const newRows = extracted.map(x => ({ id: uid(), code: x.code, name: x.name, loc: "لوس" }));
  const seen = new Set(rows.map(r => `${r.code}::${r.name}`));
  for (const r of newRows) {
    const k = `${r.code}::${r.name}`;
    if (!seen.has(k)) { rows.push(r); seen.add(k); }
  }
}

async function recognizeWith(canvas, psm, onProgress){
  // Whitelist helps codes
  return await Tesseract.recognize(canvas, "ara+eng", {
    logger: onProgress,
    tessedit_pageseg_mode: psm,
    preserve_interword_spaces: 1,
    tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-اأإآبتثجحخدذرزسشصضطظعغفقكلمنهويىةءؤئ " 
  });
}

async function runPipeline(){
  if (!selectedImageFile || isRunning) return;
  isRunning = true;
  setProgress(0);

  try{
    const variants = [
      {scale:4, contrast:1.95, sharpen:true, thresh:150, forceInvert:null, psm:4},
      {scale:4, contrast:1.90, sharpen:true, thresh:145, forceInvert:null, psm:6},
      {scale:4, contrast:1.95, sharpen:true, thresh:160, forceInvert:true, psm:4},
      {scale:4, contrast:1.95, sharpen:true, thresh:160, forceInvert:false, psm:4},
      {scale:4, contrast:1.85, sharpen:false, thresh:150, forceInvert:null, psm:11},
    ];

    let extracted = [];

    for (let vi=0; vi<variants.length; vi++){
      const v = variants[vi];
      const canvas = await preprocessVariant(selectedImageFile, v);

      const result = await recognizeWith(canvas, v.psm, (m)=>{
        if (m?.status === "recognizing text" && typeof m.progress === "number") {
          const base = (vi/variants.length)*100;
          const span = (1/variants.length)*100;
          setProgress(base + m.progress*span);
        }
      });

      const data = result?.data || {};
      const text = (data.text || "").trim();

      // Prefer table-friendly lines
      extracted = extractFromLines(data.lines || []);
      if (!extracted.length) extracted = extractFromWords(data.words || []);
      if (!extracted.length) extracted = extractFromText(text);

      // Filter junk: must have arabic name length >=2
      extracted = extracted.filter(x => x.code && x.name && x.name.length >= 2);

      if (extracted.length >= 4) break; // enough rows
      // if got 1-2 only, keep trying other variants
    }

    addExtractedRows(extracted);
    renderRows();
    setProgress(100);

    if (!extracted.length){
      alert("ما قدرنا نطلع كل السطور. جرّب قص القائمة فقط (بدون العنوان والأزرار).");
    }
  } catch(err){
    console.error(err);
    alert("صار خطأ أثناء المعالجة.");
  } finally{
    setTimeout(()=> resetProgress(), 1200);
    dropzone.querySelector(".dz-sub").textContent = "أو اسحب صورة هنا — سيتم الاستخراج تلقائيًا بدون زر تشغيل.";
    isRunning = false;
  }
}

/* ========= أحداث عامة ========= */
addRowBtn.addEventListener("click", () => openModal("add"));
modalClose.addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => { if (e.target === modalOverlay) closeModal(); });
modalSave.addEventListener("click", saveModal);
modalDelete.addEventListener("click", deleteModal);

rowsTbody.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const tr = e.target.closest("tr");
  if (!tr) return;

  const id = tr.getAttribute("data-id");
  const row = rows.find(r => r.id === id);
  if (!row) return;

  const action = btn.getAttribute("data-action");
  if (action === "edit") openModal("edit", row);
  else if (action === "dup") { rows.unshift({ ...row, id: uid() }); renderRows(); }
});

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(finalText.value || "");
    copyBtn.textContent = "تم النسخ ✅";
    setTimeout(() => (copyBtn.textContent = "نسخ للحافظة"), 900);
  } catch {
    alert("ما قدرت أنسخ.");
  }
});

clearAllBtn.addEventListener("click", () => {
  if (!confirm("متأكد تبغى مسح كل البيانات؟")) return;
  rows = [];
  receiverName.value = "";
  receiverCode.value = "";
  deputyName.value = "";
  deputyCode.value = "";
  notesEl.value = "تحديث";
  renderRows();
});

[receiverName, receiverCode, deputyName, deputyCode].forEach(el => {
  el.addEventListener("input", () => rebuildFinalText());
});
notesEl.addEventListener("input", () => {
  if (!notesEl.value.trim()) notesEl.value = "تحديث";
  rebuildFinalText();
});

/* ========= Intro + logo placement ========= */
function placeOneLogo() {
  const logos = ["./assets/logo-left.png", "./assets/logo-right.png"];
  const chosen = logos[Math.floor(Math.random()*logos.length)];
  const side = Math.random() < 0.5 ? "left" : "right";

  introLogo.src = chosen;

  const img = document.createElement("img");
  img.className = "logo";
  img.src = chosen;
  img.alt = "Logo";

  brandLeft.innerHTML = "";
  brandRight.innerHTML = "";
  if (side === "left") brandLeft.appendChild(img);
  else brandRight.appendChild(img);
}

function playIntro() {
  setTimeout(()=> {
    intro.classList.add("hide");
    setTimeout(()=> intro.remove(), 700);
  }, 1800);
}

/* ========= تشغيل أولي ========= */
if (!notesEl.value.trim()) notesEl.value = "تحديث";
resetProgress();
placeOneLogo();
renderRows();
playIntro();

// مهم: اجعل منطقة اللصق جاهزة للفوكس
setTimeout(()=> dropzone.focus(), 50);
