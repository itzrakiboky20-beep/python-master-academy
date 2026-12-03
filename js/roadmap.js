// Python Master Academy — Roadmap renderer
// Reads data/curriculum.json and fills #roadmapList.
// This is the first step of moving lesson/curriculum content
// out of index.html and into data files, so adding new levels
// later means editing a JSON file, not the main HTML file.

async function renderRoadmap() {
  const box = document.getElementById("roadmapList");
  if (!box) return;

  try {
    const res = await fetch("data/curriculum.json");
    if (!res.ok) throw new Error("HTTP " + res.status);
    const levels = await res.json();

    box.innerHTML = levels.map(function (lvl) {
      return (
        '<div class="phase">' +
          '<div class="num">' + lvl.num + '</div>' +
          '<div>' +
            '<h4>' + lvl.title + '</h4>' +
            '<p>' + lvl.desc + '</p>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  } catch (e) {
    box.innerHTML =
      '<p class="small">রোডম্যাপ লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করো।</p>';
  }
}

renderRoadmap();
