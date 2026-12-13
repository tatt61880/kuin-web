(function () {
  'use strict';

  function execute(code, input, print, doc) {
    let idx = 0;
    const run = new Function('document', 'io', `${code}\nout(io);`);
    run(doc, {
      print,
      inputLetter() {
        return idx < input.length ? input.charCodeAt(idx++) : 0xffff;
      },
    });
  }

  if (typeof window === 'undefined') {
    // CUIでも生成コードの冒頭で document.getElementById("k_body") が呼ばれる。
    const doc = { getElementById: () => null };
    self.onmessage = ({ data: { code, input } }) => {
      // 同期実行中はタイマーが動かないので、出力するたびに経過時間とサイズを確認する。
      let output = '';
      let nextSendAt = 0;
      // 少数のデバッグ出力は、直後に出力のないループに入っても残す。
      let immediate = 16;
      const print = (s) => {
        if (!s) return;
        output += s;
        const now = performance.now();
        if (immediate > 0 || now >= nextSendAt || output.length >= 65536) {
          if (immediate > 0) immediate--;
          self.postMessage({ output });
          output = '';
          nextSendAt = now + 100;
        }
      };
      try {
        execute(code, input, print, doc);
        self.postMessage({ output, done: true });
      } catch (error) {
        self.postMessage({ output, done: true, error: String(error) });
      }
    };
    self.postMessage({ ready: true });
    return;
  }

  // 配信用にファイル名が変わっても、同じスクリプトをWorkerとして読み込む。
  const workerUrl = document.currentScript.src;

  window.app.createCuiWorker = (source, code) => {
    if (!window.Worker || location.protocol === 'file:') {
      return null;
    }
    // 画面・イベント・非同期処理を使うプログラムは従来どおりページ上で実行する。
    if (/\b(?:web|wnd|wndex|draw|drawex|input|file|rescache)\s*@|\bexcode\b/i.test(source)) {
      return null;
    }
    // 全プログラム共通の初期化を除き、DOM等を参照する生成コードも対象から外す。
    const body = code.replace('D_.getElementById("k_body")', '');
    if (/\b(?:window|location|D_|B_|document)\.|\b(?:Image|XMLHttpRequest|setTimeout|setInterval|alert|prompt|confirm)\(/.test(body)) {
      return null;
    }
    try {
      return new Worker(workerUrl);
    } catch {
      return null;
    }
  };

  window.app.runOnPage = (code, input) => {
    let output = '';
    const print = (s) => {
      if (output === null) {
        // タイマーやボタン操作による実行後の出力。
        window.app.elems.output.value += s;
      } else {
        output += s;
      }
    };
    try {
      execute(code, input, print, document);
    } finally {
      // 例外が発生した場合も、そこまでの標準出力をまとめて反映する。
      window.app.elems.output.value = output;
      output = null;
    }
  };
})();
