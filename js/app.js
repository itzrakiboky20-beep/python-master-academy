/*
  app.js — পুরো অ্যাপের নেভিগেশন ও রেন্ডারিং ইঞ্জিন।
  একে "রাউটার" বলা যায় — কোন স্ক্রিন দেখাতে হবে তা এখানেই ঠিক হয়।
*/

const $app = document.getElementById('app');
const $top = document.getElementById('topbar-title');
const $backBtn = document.getElementById('back-btn');
const $main = document.getElementById('main');
const $progressChip = document.getElementById('progress-chip');

let viewStack = [{ view: 'home' }];
let currentLab = null; // বর্তমান পেজে খোলা থাকা PmaLab (থাকলে), পেজ বদলালে বন্ধ করে দেওয়া হয়

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function showToast(text) {
  let t = document.getElementById('pma-toast');
  if (!t) {
    t = el('div', 'toast');
    t.id = 'pma-toast';
    document.body.appendChild(t);
  }
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.remove('show'), 1800);
}

function navigate(view, data) {
  viewStack.push({ view, ...data });
  render();
}
function goBack() {
  if (viewStack.length > 1) viewStack.pop();
  render();
}
function resetToHome() {
  viewStack = [{ view: 'home' }];
  render();
}

async function render() {
  if (currentLab) { currentLab.destroy(); currentLab = null; }
  const top = viewStack[viewStack.length - 1];
  $backBtn.style.visibility = viewStack.length > 1 ? 'visible' : 'hidden';
  $main.innerHTML = '';
  updateBottomNav(top.view);

  if (top.view === 'home') return renderHome();
  if (top.view === 'chapters') return renderChapters(top.levelId);
  if (top.view === 'lesson') return renderLesson(top.chapterId);
  if (top.view === 'exam') return renderExamScreen(top.chapterId);
  if (top.view === 'progress') return renderProgress();
}

function updateBottomNav(view) {
  document.querySelectorAll('.bottomnav button').forEach((b) => {
    b.dataset.active = (b.dataset.view === view || (b.dataset.view === 'home' && (view === 'chapters' || view === 'lesson' || view === 'exam'))) ? 'true' : 'false';
  });
}

// ---------------- HOME ----------------
async function renderHome() {
  $top.textContent = 'Python Master Academy';
  const progress = await PmaDB.getProgress();

  const list = el('div', 'level-list');
  PMA_LEVELS.forEach((lvl) => {
    const item = el('div', 'level-item');
    const isOpen = lvl.chapters.length > 0;
    item.dataset.locked = isOpen ? 'false' : 'true';

    const num = el('div', 'lv-num', String(lvl.num));
    const info = el('div', 'lv-info');
    info.appendChild(el('h3', null, lvl.title));
    info.appendChild(el('span', null, lvl.subtitle));

    const doneCount = lvl.chapters.filter((c) => progress[c.id] && progress[c.id].done).length;
    const status = el('div', 'lv-status', isOpen ? `${doneCount}/${lvl.chapters.length} শেষ` : 'শীঘ্রই আসছে');

    item.appendChild(num);
    item.appendChild(info);
    item.appendChild(status);

    if (isOpen) item.addEventListener('click', () => navigate('chapters', { levelId: lvl.id }));
    list.appendChild(item);
  });

  const intro = el('div', 'card');
  intro.appendChild(el('h2', null, 'শূন্য থেকে এক্সপার্ট'));
  intro.appendChild(el('p', null, 'প্রতিটা লেভেল আগেরটার উপর ভিত্তি করে তৈরি। Level 1 থেকেই শুরু করুন — প্রতিটা চ্যাপ্টারে পড়া, নিজে কোড লেখার ল্যাব, আর পরীক্ষা আছে।'));

  $main.appendChild(intro);
  $main.appendChild(list);
  updateProgressChip(progress);
}

function updateProgressChip(progress) {
  const total = PMA_LEVELS.reduce((s, l) => s + l.chapters.length, 0);
  const done = Object.values(progress).filter((p) => p.done).length;
  $progressChip.textContent = `${done}/${total} চ্যাপ্টার`;
}

// ---------------- CHAPTERS ----------------
async function renderChapters(levelId) {
  const lvl = PMA_LEVELS.find((l) => l.id === levelId);
  $top.textContent = lvl.title;
  const progress = await PmaDB.getProgress();

  const head = el('div', 'card');
  head.appendChild(el('h2', null, lvl.title));
  head.appendChild(el('p', null, lvl.subtitle));
  $main.appendChild(head);

  const box = el('div', 'card');
  lvl.chapters.forEach((ch, idx) => {
    const item = el('div', 'chapter-item');
    const ready = ch.status === 'ready';
    item.dataset.locked = ready ? 'false' : 'true';
    item.dataset.done = (progress[ch.id] && progress[ch.id].done) ? 'true' : 'false';

    const check = el('div', 'ch-check', (progress[ch.id] && progress[ch.id].done) ? '✓' : String(idx + 1));
    const titleWrap = el('div', null);
    const t = el('div', 'ch-title', ch.title);
    const s = el('div', 'ch-sub', ready ? ch.sub : 'শীঘ্রই আসছে');
    titleWrap.appendChild(t);
    titleWrap.appendChild(s);

    item.appendChild(check);
    item.appendChild(titleWrap);
    if (ready) item.addEventListener('click', () => navigate('lesson', { chapterId: ch.id }));
    box.appendChild(item);
  });
  $main.appendChild(box);
}

// ---------------- LESSON ----------------
function addSection(parent, tagText, builderFn) {
  const sec = el('div', 'lesson-sec');
  sec.appendChild(el('span', 'tag', tagText));
  builderFn(sec);
  parent.appendChild(sec);
}

async function renderLesson(chapterId) {
  const meta = pmaGetChapterMeta(chapterId);
  const lesson = PMA_LESSONS[chapterId];
  $top.textContent = meta.chapter.title;

  if (!lesson) {
    $main.appendChild(el('div', 'empty-state', 'এই চ্যাপ্টারের কনটেন্ট এখনো যোগ করা হয়নি।'));
    return;
  }

  const head = el('div', 'card');
  head.appendChild(el('h2', null, lesson.title));
  $main.appendChild(head);

  const body = el('div', 'card');

  addSection(body, 'এটা কী?', (s) => s.appendChild(el('p', null, lesson.what)));

  addSection(body, 'কেন শিখব?', (s) => {
    const ul = el('ul');
    lesson.why.forEach((w) => ul.appendChild(el('li', null, w)));
    s.appendChild(ul);
  });

  addSection(body, 'কখন ব্যবহার হয়?', (s) => s.appendChild(el('p', null, lesson.when)));

  addSection(body, 'অন্য উপায় / তুলনা', (s) => s.appendChild(el('p', null, lesson.alternatives)));

  addSection(body, 'সিনট্যাক্স ভেঙে বোঝা', (s) => {
    s.appendChild(el('p', null, lesson.syntax.intro));
    const box = el('div', 'code-block');
    lesson.syntax.breakdown.forEach((b) => {
      const line = el('span', 'code-line');
      line.appendChild(document.createTextNode(b.part));
      const note = el('span', 'ln-note', '↳ ' + b.note);
      line.appendChild(note);
      box.appendChild(line);
    });
    s.appendChild(box);
  });

  addSection(body, 'লাইন বাই লাইন উদাহরণ', (s) => {
    const box = el('div', 'code-block');
    lesson.example.lines.forEach((ln) => {
      const line = el('span', 'code-line');
      line.appendChild(document.createTextNode(ln.code));
      const note = el('span', 'ln-note', '↳ ' + ln.note);
      line.appendChild(note);
      box.appendChild(line);
    });
    s.appendChild(box);
  });

  addSection(body, 'বাস্তব জীবনে ব্যবহার', (s) => {
    const ul = el('ul');
    lesson.realWorld.forEach((r) => ul.appendChild(el('li', null, r)));
    s.appendChild(ul);
  });

  addSection(body, 'সাধারণ ভুল', (s) => {
    lesson.mistakes.forEach((m) => {
      const box = el('div', 'mistake-box');
      const p1 = el('p', null, '');
      const b = el('b', null, 'ভুল: ');
      p1.appendChild(b);
      p1.appendChild(document.createTextNode(m.wrong));
      const p2 = el('p', null, m.why);
      p2.style.margin = '6px 0 0';
      box.appendChild(p1);
      box.appendChild(p2);
      s.appendChild(box);
    });
  });

  addSection(body, 'সারাংশ', (s) => {
    const ul = el('ul');
    lesson.summary.forEach((x) => ul.appendChild(el('li', null, x)));
    s.appendChild(ul);
  });

  $main.appendChild(body);

  // --- Lab ---
  const labCard = el('div', 'card');
  labCard.appendChild(el('h3', null, '🧪 নিজে চেষ্টা করুন'));
  labCard.appendChild(el('p', null, 'উপরের উদাহরণটা নিজে চালিয়ে দেখুন, বা নিচের প্র্যাকটিস থেকে একটা বেছে নিন।'));
  const labMount = el('div');
  labCard.appendChild(labMount);
  $main.appendChild(labCard);

  const exampleCode = lesson.example.lines.map((l) => l.code).join('\n');
  currentLab = new PmaLab(labMount, chapterId, exampleCode);

  // --- Practice tasks ---
  const practiceCard = el('div', 'card');
  practiceCard.appendChild(el('h3', null, '✍️ প্র্যাকটিস টাস্ক'));
  lesson.practice.forEach((p, i) => {
    const row = el('div');
    row.style.marginBottom = '10px';
    row.appendChild(el('p', null, `${i + 1}. ${p.title}`));
    const btn = el('button', 'btn btn-secondary', 'ল্যাবে চেষ্টা করুন');
    btn.addEventListener('click', () => {
      currentLab.$ta.value = p.starter;
      labMount.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    row.appendChild(btn);
    practiceCard.appendChild(row);
  });
  $main.appendChild(practiceCard);

  // --- Go to exam ---
  const examCard = el('div', 'card');
  examCard.appendChild(el('h3', null, '📝 চ্যাপ্টার পরীক্ষা'));
  examCard.appendChild(el('p', null, 'পড়া শেষ হলে পরীক্ষা দিয়ে নিজেকে যাচাই করুন।'));
  const examBtn = el('button', 'btn btn-primary', 'পরীক্ষা শুরু করুন');
  examBtn.style.width = '100%';
  examBtn.addEventListener('click', () => navigate('exam', { chapterId }));
  examCard.appendChild(examBtn);
  $main.appendChild(examCard);
}

// ---------------- EXAM ----------------
async function renderExamScreen(chapterId) {
  const meta = pmaGetChapterMeta(chapterId);
  const lesson = PMA_LESSONS[chapterId];
  $top.textContent = 'পরীক্ষা: ' + meta.chapter.title;

  const card = el('div', 'card');
  $main.appendChild(card);
  pmaRenderExam(card, lesson, (score, total) => {
    showToast(`স্কোর সেভ হয়েছে: ${score}/${total}`);
  });
}

// ---------------- PROGRESS ----------------
async function renderProgress() {
  $top.textContent = 'আমার অগ্রগতি';
  const progress = await PmaDB.getProgress();
  const card = el('div', 'card');
  let any = false;
  PMA_LEVELS.forEach((lvl) => {
    lvl.chapters.forEach((ch) => {
      any = true;
      const row = el('div', 'chapter-item');
      row.dataset.done = (progress[ch.id] && progress[ch.id].done) ? 'true' : 'false';
      const check = el('div', 'ch-check', (progress[ch.id] && progress[ch.id].done) ? '✓' : '—');
      const info = el('div');
      info.appendChild(el('div', 'ch-title', ch.title));
      info.appendChild(el('div', 'ch-sub', lvl.title));
      row.appendChild(check);
      row.appendChild(info);
      if (ch.status === 'ready') row.addEventListener('click', () => navigate('lesson', { chapterId: ch.id }));
      card.appendChild(row);
    });
  });
  if (!any) card.appendChild(el('div', 'empty-state', 'এখনো কোনো চ্যাপ্টার শুরু হয়নি।'));
  $main.appendChild(card);
  updateProgressChip(progress);
}

// ---------------- INIT ----------------
document.getElementById('back-btn').addEventListener('click', goBack);
document.querySelectorAll('.bottomnav button').forEach((b) => {
  b.addEventListener('click', () => {
    const v = b.dataset.view;
    if (v === 'home') resetToHome();
    else navigate(v, {});
  });
});

render();
