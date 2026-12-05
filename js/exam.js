/*
  exam.js — চ্যাপ্টারের শেষে পরীক্ষা দেখানো ও স্কোর করার লজিক।
  সব প্রশ্ন (MCQ, True/False, Output Prediction, Find-the-error) একই
  গঠন ব্যবহার করে: q, options[], answer (সঠিক অপশনের ইনডেক্স), explanation।
*/

function pmaRenderExam(container, lesson, onFinished) {
  const questions = lesson.exam || [];
  const answers = new Array(questions.length).fill(null);

  const wrap = document.createElement('div');

  const typeLabel = { mcq: 'বহু-নির্বাচনী', truefalse: 'সত্য/মিথ্যা', predict: 'আউটপুট কী হবে?', fix: 'ভুল খুঁজে বের করুন' };

  questions.forEach((q, qi) => {
    const qBox = document.createElement('div');
    qBox.className = 'q-box';
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = typeLabel[q.type] || 'প্রশ্ন';
    qBox.appendChild(tag);

    const qText = document.createElement('p');
    qText.className = 'q-text';
    qText.style.whiteSpace = 'pre-wrap';
    qText.textContent = `${qi + 1}. ${q.q}`;
    qBox.appendChild(qText);

    const expBox = document.createElement('div');
    expBox.className = 'q-exp';
    expBox.textContent = q.explanation;

    q.options.forEach((optText, oi) => {
      const btn = document.createElement('button');
      btn.className = 'opt';
      btn.textContent = optText;
      btn.addEventListener('click', () => {
        if (answers[qi] !== null) return; // একবার উত্তর দিলে লক
        answers[qi] = oi;
        [...qBox.querySelectorAll('.opt')].forEach((o, idx) => {
          o.disabled = true;
          if (idx === q.answer) o.dataset.state = 'correct';
          else if (idx === oi) o.dataset.state = 'wrong';
        });
        expBox.classList.add('show');
        updateSubmitState();
      });
      qBox.appendChild(btn);
    });

    qBox.appendChild(expBox);
    wrap.appendChild(qBox);
  });

  const submitBtn = document.createElement('button');
  submitBtn.className = 'btn btn-primary';
  submitBtn.style.width = '100%';
  submitBtn.textContent = 'ফলাফল দেখুন';
  submitBtn.disabled = questions.length === 0;
  wrap.appendChild(submitBtn);

  function updateSubmitState() {
    // সব প্রশ্নের উত্তর দেওয়া না হলেও জমা দেওয়া যাবে (অসমাপ্ত প্রশ্ন ভুল গণনা হবে)
    submitBtn.disabled = false;
  }

  submitBtn.addEventListener('click', async () => {
    let score = 0;
    answers.forEach((a, i) => { if (a === questions[i].answer) score++; });
    const resultBox = document.createElement('div');
    resultBox.className = 'exam-result';
    const pct = Math.round((score / questions.length) * 100);
    resultBox.innerHTML = `
      <div class="score">${score}/${questions.length}</div>
      <p>${pct}% সঠিক ${pct >= 60 ? '— চমৎকার! 🎉' : '— আরেকবার রিভিশন দিলে ভালো হবে।'}</p>
    `;
    wrap.appendChild(resultBox);
    submitBtn.remove();
    await PmaDB.saveExamResult(lesson.chapterId, score, questions.length, answers);
    if (pct >= 60) await PmaDB.markChapterDone(lesson.chapterId);
    if (onFinished) onFinished(score, questions.length);
  });

  container.innerHTML = '';
  container.appendChild(wrap);
}
