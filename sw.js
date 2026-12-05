/*
  sw.js — এই একটা ফাইল দুটো কাজ করে:

  ১) Cross-Origin Isolation চালু করা।
     কোড ল্যাবে আসল input() আর সাথে সাথে থামার ফিচার কাজ করাতে
     SharedArrayBuffer লাগে, আর সেটার জন্য ব্রাউজারের লাগে
     Cross-Origin-Opener-Policy ও Cross-Origin-Embedder-Policy হেডার।
     GitHub Pages স্ট্যাটিক হোস্টিং, তাই নিজে থেকে এই হেডার পাঠাতে পারে না —
     তাই এই সার্ভিস ওয়ার্কার প্রতিটা একই-অরিজিন রেসপন্সে হেডার দুটো
     নিজে বসিয়ে দেয়।

  ২) অ্যাপ শেল (HTML/CSS/JS) ক্যাশ করে অফলাইনে চালানো।
*/

const CACHE_NAME = 'pma-shell-v1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/app.js',
  './js/db.js',
  './js/lessons.js',
  './js/editor.js',
  './js/exam.js',
  './js/pyworker.js',
  './icons/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()) // প্রথমবার অফলাইনে থাকলেও যেন SW আটকে না থাকে
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function withIsolationHeaders(response) {
  if (!response || response.status === 0 || response.type === 'opaque') return response;
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  // 'credentialless' ব্যবহার করা হয়েছে 'require-corp'-এর বদলে, কারণ এতে
  // Google Fonts-এর মতো থার্ড-পার্টি রিসোর্স (যেগুলো নিজে থেকে বিশেষ হেডার
  // পাঠায় না) ভাঙে না, আবার SharedArrayBuffer ঠিকই চালু হয়।
  headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) {
        // ক্যাশ থেকে সাথে সাথে দেখানো হচ্ছে, সাথে ব্যাকগ্রাউন্ডে আপডেট করার চেষ্টা
        event.waitUntil(
          fetch(req).then((res) => {
            if (res && res.ok) return caches.open(CACHE_NAME).then((c) => c.put(req, res.clone()));
          }).catch(() => {})
        );
        return withIsolationHeaders(cached);
      }
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(req, res.clone())));
        }
        return withIsolationHeaders(res);
      } catch (e) {
        return new Response('অফলাইন — এই পেজটা এখনো ক্যাশে নেই।', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // বাইরের রিসোর্স (Pyodide CDN, ফন্ট) — সরাসরি নেটওয়ার্ক, ব্যর্থ হলে
  // ব্রাউজারের নিজস্ব HTTP ক্যাশে যা আছে তা ব্যবহারের চেষ্টা।
  event.respondWith(
    fetch(req).catch(() => caches.match(req).then((c) => c || Response.error()))
  );
});
