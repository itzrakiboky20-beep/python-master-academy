// Python Master Academy — Lesson renderer
// Reads data/lessons/<id>.json and fills #lessonRoot.
// Each lesson JSON has: eyebrow, title, lead, body (HTML), next (id or null).
// Adding a new lesson = adding a new JSON file + setting "next" on the
// previous one. index.html never needs to change for new lesson content.

async function loadLesson(id) {
  const root = document.getElementById("lessonRoot");
  if (!root) return;

  root.innerHTML = '<p class="small">পাঠ লোড হচ্ছে...</p>';

  try {
    const res = await fetch("data/lessons/" + id + ".json");
    if (!res.ok) throw new Error("HTTP " + res.status);
    const d = await res.json();

    let html = '<span class="eyebrow">' + d.eyebrow + "</span>";
    html += "<h2>" + d.title + "</h2>";
    if (d.lead) html += '<p class="lead">' + d.lead + "</p>";
    html += d.body;

    if (d.next) {
      html +=
        '<button class="btn" onclick="loadLesson(\'' + d.next + '\')">পরবর্তী পাঠ →</button>';
    } else {
      html +=
        '<button class="btn" onclick="show(\'practice\')">অনুশীলনের পরিচিতি দেখো →</button>';
    }

    root.innerHTML = html;
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (e) {
    root.innerHTML =
      '<p class="small">পাঠ লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করো।</p>';
  }
}

// Show Lesson 1 by default when the app loads.
loadLesson("l01");
