/*
  db.js — IndexedDB-ভিত্তিক স্টোরেজ লেয়ার।
  এখানে তিনটা জিনিস সেভ থাকে:
    1) progress  — কোন চ্যাপ্টার শেষ হয়েছে, কোন লেভেল আনলক
    2) savedCode — ইউজার ল্যাবে যে কোড লিখেছে (চ্যাপ্টার অনুযায়ী)
    3) examHistory — পরীক্ষার স্কোর ও সময়
  পেজ রিলোড বা অফলাইন হলেও এই ডেটা হারাবে না।
*/
const PMA_DB_NAME = 'pma-db';
const PMA_DB_VERSION = 1;

function pmaOpenDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PMA_DB_NAME, PMA_DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('progress')) {
        db.createObjectStore('progress', { keyPath: 'chapterId' });
      }
      if (!db.objectStoreNames.contains('savedCode')) {
        db.createObjectStore('savedCode', { keyPath: 'chapterId' });
      }
      if (!db.objectStoreNames.contains('examHistory')) {
        const store = db.createObjectStore('examHistory', { keyPath: 'id', autoIncrement: true });
        store.createIndex('chapterId', 'chapterId', { unique: false });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });
}

const PmaDB = {
  _dbPromise: null,
  db() {
    if (!this._dbPromise) this._dbPromise = pmaOpenDB();
    return this._dbPromise;
  },

  async tx(storeName, mode, fn) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const result = fn(store);
      tx.oncomplete = () => resolve(result && result.__pending ? result.__value : result);
      tx.onerror = () => reject(tx.error);
    });
  },

  // --- progress ---
  async markChapterDone(chapterId, meta = {}) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('progress', 'readwrite');
      tx.objectStore('progress').put({ chapterId, done: true, updatedAt: Date.now(), ...meta });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  },
  async getProgress() {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const out = {};
      const tx = db.transaction('progress', 'readonly');
      const cursorReq = tx.objectStore('progress').openCursor();
      cursorReq.onsuccess = (e) => {
        const cur = e.target.result;
        if (cur) { out[cur.value.chapterId] = cur.value; cur.continue(); }
        else resolve(out);
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  },

  // --- saved code ---
  async saveCode(chapterId, code) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('savedCode', 'readwrite');
      tx.objectStore('savedCode').put({ chapterId, code, updatedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  },
  async getCode(chapterId) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('savedCode', 'readonly');
      const req = tx.objectStore('savedCode').get(chapterId);
      req.onsuccess = () => resolve(req.result ? req.result.code : null);
      req.onerror = () => reject(req.error);
    });
  },

  // --- exam history ---
  async saveExamResult(chapterId, score, total, answers) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('examHistory', 'readwrite');
      tx.objectStore('examHistory').add({ chapterId, score, total, answers, takenAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  },
  async getBestExamResult(chapterId) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('examHistory', 'readonly');
      const idx = tx.objectStore('examHistory').index('chapterId');
      const req = idx.getAll(chapterId);
      req.onsuccess = () => {
        const rows = req.result || [];
        if (!rows.length) return resolve(null);
        resolve(rows.reduce((a, b) => (b.score / b.total > a.score / a.total ? b : a)));
      };
      req.onerror = () => reject(req.error);
    });
  }
};
