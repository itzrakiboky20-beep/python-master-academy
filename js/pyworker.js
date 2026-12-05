/*
  pyworker.js — এই ফাইলটা একটা "Web Worker" হিসেবে আলাদা থ্রেডে চলে।
  মানে: পাইথন কোড চালানোর সময় মূল স্ক্রিন/UI কখনও ফ্রিজ হবে না, আর
  ইউজার যখন input() দিয়ে কিছু টাইপ করবে, সেটাও বাস্তবে "থেমে থেকে
  অপেক্ষা করা"র মতো কাজ করবে — ঠিক যেমন Pydroid বা VS Code-এ হয়।

  কারিগরি কৌশল: SharedArrayBuffer + Atomics.wait() — Pyodide নিজেই
  এই পদ্ধতি অফিসিয়ালি সাজেস্ট করে ব্লকিং input()-এর জন্য। এটা কাজ
  করতে ব্রাউজারের "cross-origin isolation" লাগে, যা sw.js সার্ভিস
  ওয়ার্কার সেট করে দেয়।
*/

const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.27.0/full/pyodide.js';

let pyodide = null;
let ctrl = null;     // Int32Array(2): [0]=সিগন্যাল (0=অপেক্ষা, 1=ডেটা রেডি, 2=থামাও), [1]=স্ট্রিং-এর দৈর্ঘ্য
let strBuf = null;   // Uint16Array: ইনপুট টেক্সট (UTF-16 কোড ইউনিট আকারে)

function blockingReadLine() {
  // "থামাও" বাটনে worker.terminate() কল হয় (editor.js দেখুন) — তাই এখানে
  // আলাদা করে স্টপ-সিগন্যাল হ্যান্ডল করার দরকার নেই, থামালে পুরো থ্রেডটাই
  // সাথে সাথে বন্ধ হয়ে যায়, এমনকি এই Atomics.wait()-এ আটকে থাকলেও।
  postMessage({ type: 'input-request' });
  Atomics.wait(ctrl, 0, 0); // মূল থ্রেড থেকে উত্তর না আসা পর্যন্ত এই থ্রেড থেমে থাকবে
  Atomics.store(ctrl, 0, 0);
  const len = Atomics.load(ctrl, 1);
  let s = '';
  for (let i = 0; i < len; i++) s += String.fromCharCode(strBuf[i]);
  return s;
}

async function ensurePyodide() {
  if (pyodide) return;
  importScripts(PYODIDE_CDN);
  pyodide = await loadPyodide();
  pyodide.setStdout({ batched: (msg) => postMessage({ type: 'stdout', data: msg }) });
  pyodide.setStderr({ batched: (msg) => postMessage({ type: 'stderr', data: msg }) });
}

self.onmessage = async (e) => {
  const msg = e.data;

  if (msg.type === 'init-buffers') {
    ctrl = new Int32Array(msg.controlBuffer);
    strBuf = new Uint16Array(msg.stringBuffer);
    return;
  }

  if (msg.type === 'load') {
    try {
      postMessage({ type: 'loading' });
      await ensurePyodide();
      postMessage({ type: 'loaded' });
    } catch (err) {
      postMessage({ type: 'load-error', message: String(err && err.message ? err.message : err) });
    }
    return;
  }

  if (msg.type === 'run') {
    try {
      if (!pyodide) {
        postMessage({ type: 'loading' });
        await ensurePyodide();
        postMessage({ type: 'loaded' });
      }
      pyodide.setStdin({ stdin: blockingReadLine });
      await pyodide.runPythonAsync(msg.code);
      postMessage({ type: 'done' });
    } catch (err) {
      postMessage({ type: 'error', message: cleanPyError(String(err && err.message ? err.message : err)) });
    }
  }
};

function cleanPyError(text) {
  // Pyodide সাধারণত পুরো পাইথন ট্রেসব্যাক দেয়; শেষ লাইনটা (আসল এরর) সবচেয়ে কাজের,
  // কিন্তু শুরুর অংশও রাখা হলো যাতে লাইন নম্বর/কারণ বোঝা যায়।
  return text;
}
