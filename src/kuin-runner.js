(function () {
  'use strict';

  function execute(code, input, print, doc, reportError) {
    let idx = 0;
    // Kuin が内部で捕捉した例外は console.log だけに出る。生成コードのスコープだけで拾う。
    const logger = Object.create(console);
    logger.log = (...args) => {
      console.log(...args);
      if (typeof args[0] !== 'string') return;
      // 同梱版は Uint32Array の上位・下位ワードを「0x0,1234」のように10進で出力する。
      const match = /^An error occurred: 0x(?:0,(\d{1,10})|([0-9a-f]{1,8}))$/i.exec(args[0]);
      if (match) {
        const value = match[1] === undefined ? parseInt(match[2], 16) : Number(match[1]);
        reportError(`0x${value.toString(16).toUpperCase().padStart(8, '0')} (${value})`);
      }
    };
    const run = new Function('document', 'io', 'console', `${code}\nout(io);`);
    run(
      doc,
      {
        print,
        inputLetter() {
          return idx < input.length ? input.charCodeAt(idx++) : 0xffff;
        },
      },
      logger,
    );
  }

  if (typeof window === 'undefined') {
    // CUIでも生成コードの冒頭で document.getElementById("k_body") が呼ばれる。
    const doc = { getElementById: () => null };
    self.onmessage = ({ data: { code, input, previewLimit, outputLimit } }) => {
      let output = '';
      let length = 0;
      let nextSendAt = 0;
      let limited = false;
      const print = (s) => {
        if (limited || !s) return;
        // ページへの送信待ちも含めて出力量を制限する。プログラム自体は続行する。
        if (s.length > outputLimit - length) {
          limited = true;
          self.postMessage({ output: output + s.slice(0, outputLimit - length), limited: true });
          output = '';
          return;
        }
        // 同期実行中はタイマーが動かない。直後に無出力のループに入っても表示できるよう、
        // プレビューの範囲内はその都度送り、それ以降はまとめて送る。
        const immediate = length < previewLimit;
        length += s.length;
        output += s;
        const now = performance.now();
        // 強制停止時に失う未送信分を抑える。保存上限に達したら端数もすぐに送る。
        if (immediate || now >= nextSendAt || output.length >= 1024 || length === outputLimit) {
          self.postMessage({ output });
          output = '';
          nextSendAt = now + 100;
        }
      };
      try {
        execute(code, input, print, doc, (runtimeError) => self.postMessage({ runtimeError }));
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

  // Kuin の入れ子のコメントと引用符を区別し、文字列内の \{式} は判定に残す。
  function kuinStatements(source) {
    const stack = [];
    let comments = 0;
    let result = '';
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      const current = stack.at(-1);
      if (current === '"' || current === "'") {
        if (c === '\\') {
          if (source[++i] === '{' && current === '"') stack.push('expression');
        } else if (c === current) {
          stack.pop();
        }
      } else if (c === ';') {
        while (i < source.length && source[i] !== '\n' && source[i] !== '\r') i++;
        result += ' ';
      } else if (c === '"' || c === "'" || c === '{') {
        if (c === '{') comments++;
        stack.push(c);
        result += ' ';
      } else if (c === '}') {
        if (stack.pop() === '{') comments--;
        result += ' ';
      } else if (comments === 0) {
        result += c;
      }
    }
    return result;
  }

  window.app.createCuiWorker = (source, code) => {
    if (!window.Worker || location.protocol === 'file:') {
      return null;
    }
    // 画面・イベント・非同期処理を使うプログラムは従来どおりページ上で実行する。
    if (/\b(?:web|wnd|wndex|draw|drawex|input|file|rescache)\s*@|\bexcode\b/i.test(kuinStatements(source))) {
      return null;
    }
    // 全プログラム共通の初期化を除き、DOM等を参照する生成コードも対象から外す。
    const body = code
      .replace('D_.getElementById("k_body")', '')
      .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g, ' ');
    if (/\b(?:window|location|D_|B_|document)\.|\b(?:Image|XMLHttpRequest|setTimeout|setInterval|alert|prompt|confirm)\(/.test(body)) {
      return null;
    }
    try {
      return new Worker(workerUrl);
    } catch {
      return null;
    }
  };

  // コンパイル失敗時やWorkerへの切り替え時にも、前のタイマーからの出力を止める。
  let pageRun = 0;
  window.app.invalidatePageRun = () => {
    pageRun++;
  };

  window.app.runOnPage = (code, input, reportError) => {
    const run = ++pageRun;
    let output = '';
    const print = (s) => {
      if (run !== pageRun) return;
      if (output === null) {
        // タイマーやボタン操作による実行後の出力。
        window.app.elems.output.value += s;
      } else {
        output += s;
      }
    };
    try {
      execute(code, input, print, document, (error) => {
        if (run === pageRun) reportError(error);
      });
    } finally {
      // 例外が発生した場合も、そこまでの標準出力をまとめて反映する。
      window.app.elems.output.value = output;
      output = null;
    }
  };
})();
