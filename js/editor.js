/*
  editor.js — কোড ল্যাবের UI ও Worker-এর সাথে যোগাযোগ।
  প্রতিটা লেসন/প্র্যাকটিস বক্সে একটা করে PmaLab তৈরি হয়।
*/
class PmaLab {
  constructor(container, chapterId, starterCode) {
    this.container = container;
    this.chapterId = chapterId;
    this.starterCode = starterCode || '';
    this.worker = null;
    this.ctrl = null;
    this.strBuf = null;
    this.supportsSAB = (typeof SharedArrayBuffer !== 'undefined') && window.crossOriginIsolated;
    this._saveTimer = null;
    this._build();
    this._loadSavedCode();
  }

  _build() {
    this.container.innerHTML = `
      <div class="lab">
        <div class="lab-head">
          <div class="dots"><i class="dot-r"></i><i class="dot-y"></i><i class="dot-g"></i></div>
          <span>practice.py</span>
        </div>
        <textarea class="code-input" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
        <div class="lab-actions">
          <button type="button" class="btn btn-run">▶ চালাও</button>
          <button type="button" class="btn btn-stop" disabled>■ থামাও</button>
          <button type="button" class="btn btn-reset">↺ রিসেট</button>
        </div>
        <div class="console" aria-live="polite"></div>
        <div class="input-row" style="display:none;">
          <input type="text" placeholder="ইনপুট লিখে Enter চাপুন">
        </div>
      </div>
    `;
    this.$ta = this.container.querySelector('.code-input');
    this.$run = this.container.querySelector('.btn-run');
    this.$stop = this.container.querySelector('.btn-stop');
    this.$reset = this.container.querySelector('.btn-reset');
    this.$console = this.container.querySelector('.console');
    this.$inputRow = this.container.querySelector('.input-row');
    this.$input = this.$inputRow.querySelector('input');

    this.$run.addEventListener('click', () => this.run());
    this.$stop.addEventListener('click', () => this.stop());
    this.$reset.addEventListener('click', () => {
      this.$ta.value = this.starterCode;
      PmaDB.saveCode(this.chapterId, this.starterCode);
    });
    this.$ta.addEventListener('input', () => {
      clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => PmaDB.saveCode(this.chapterId, this.$ta.value), 500);
    });
    this.$input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._submitInput();
    });
  }

  async _loadSavedCode() {
    try {
      const saved = await PmaDB.getCode(this.chapterId);
      this.$ta.value = (saved !== null && saved !== undefined && saved !== '') ? saved : this.starterCode;
    } catch (e) {
      this.$ta.value = this.starterCode;
    }
  }

  _log(text, cls) {
    const span = document.createElement('span');
    if (cls) span.className = cls;
    span.textContent = text;
    this.$console.appendChild(span);
    this.$console.scrollTop = this.$console.scrollHeight;
  }

  _ensureWorker() {
    if (this.worker) return;
    this.worker = new Worker('js/pyworker.js');
    if (this.supportsSAB) {
      const controlSAB = new SharedArrayBuffer(8);
      const stringSAB = new SharedArrayBuffer(4096 * 2);
      this.ctrl = new Int32Array(controlSAB);
      this.strBuf = new Uint16Array(stringSAB);
      this.worker.postMessage({ type: 'init-buffers', controlBuffer: controlSAB, stringBuffer: stringSAB });
    }
    this.worker.onmessage = (e) => this._onWorkerMessage(e.data);
    this.worker.onerror = (e) => {
      this._log('⚠️ ওয়ার্কার লোড করতে সমস্যা হয়েছে — ইন্টারনেট সংযোগ চেক করুন।\n', 'err');
      this._finishRun();
    };
  }

  _onWorkerMessage(msg) {
    switch (msg.type) {
      case 'loading':
        this._log('⏳ পাইথন ইঞ্জিন প্রথমবার লোড হচ্ছে... (একটু সময় লাগতে পারে)\n', 'sys');
        break;
      case 'loaded':
        this._log('✅ পাইথন রেডি\n\n', 'sys');
        break;
      case 'stdout':
        this._log(msg.data + '\n');
        break;
      case 'stderr':
        this._log(msg.data + '\n', 'err');
        break;
      case 'input-request':
        if (!this.supportsSAB) {
          this._log('⚠️ এই ব্রাউজারে ইন্টারেক্টিভ ইনপুট চালু নেই। একবার পেজ রিলোড করে আবার চেষ্টা করুন।\n', 'err');
          this.stop();
          return;
        }
        this.$inputRow.style.display = 'flex';
        this.$input.value = '';
        this.$input.focus();
        break;
      case 'done':
        this._finishRun();
        break;
      case 'stopped':
        this._log('⏹ থামানো হয়েছে।\n', 'sys');
        this._finishRun();
        break;
      case 'error':
        this._log(msg.message + '\n', 'err');
        this._finishRun();
        break;
    }
  }

  _submitInput() {
    const text = this.$input.value;
    this.$inputRow.style.display = 'none';
    this._log(text + '\n', 'sys');
    const len = Math.min(text.length, this.strBuf.length);
    for (let i = 0; i < len; i++) this.strBuf[i] = text.charCodeAt(i);
    Atomics.store(this.ctrl, 1, len);
    Atomics.store(this.ctrl, 0, 1);
    Atomics.notify(this.ctrl, 0);
  }

  run() {
    this.$console.innerHTML = '';
    this.$inputRow.style.display = 'none';
    this._ensureWorker();
    this.$run.disabled = true;
    this.$stop.disabled = false;
    this.worker.postMessage({ type: 'run', code: this.$ta.value });
  }

  stop() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null; // পরেরবার চালালে নতুন ওয়ার্কার তৈরি হবে (পাইথন আবার লোড হবে)
    }
    this._log('⏹ থামানো হয়েছে।\n', 'sys');
    this._finishRun();
  }

  _finishRun() {
    this.$run.disabled = false;
    this.$stop.disabled = true;
    this.$inputRow.style.display = 'none';
  }

  destroy() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
  }
}
