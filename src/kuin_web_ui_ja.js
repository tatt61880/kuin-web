(function () {
  'use strict';

  const PARAM_NAME = {
    SRC: 'src',
    INPUT: 'input',
  };
  const STORAGE_KEY = 'kuin-web:saved-code';
  const app = window.app;
  const header = document.querySelector('h1');
  let logTypeId = '';
  let editor;
  let isButtonEnable = false;
  let stopExecution = null;
  let sharedRevision = 0;
  let outputUrl = null;
  let versionOfKuin = '';
  const errorMarkers = [];
  let logPositionsValid = true;

  document.addEventListener('DOMContentLoaded', async function () {
    app.elems.init();
    initHeader();
    updateShareButtons(null, null);
    document.querySelectorAll('button').forEach(addTouchPressFeedback);
    removeLog();
    app.elems.output.value = '';
    app.elems.output.addEventListener('focus', function () {
      app.elems.output.select();
    });
    app.elems.log.addEventListener('click', selectLog);

    app.elems.button.execute.addEventListener('click', onClick);
    // Ace の取得中に入力した内容や、ブラウザが既に復元した内容を上書きしない。
    const input = app.elems.input;
    let inputEdited = false;
    const markEdited = () => {
      inputEdited = true;
    };
    input.addEventListener('input', markEdited, { once: true });
    const ace = await window.loadKuinAce?.();
    input.removeEventListener('input', markEdited);
    if (!ace) {
      addLog('エディタを読み込めませんでした。ページを再読み込みしてください。');
      return;
    }
    init(ace, inputEdited || input.value !== input.defaultValue);
    enableButton();
  });

  return;

  function initHeader() {
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
    }).observe(header);

    const title = header.querySelector('.page-title');
    function updateTitleLink() {
      title.toggleAttribute('href', window.scrollY > 0);
    }
    updateTitleLink();
    window.addEventListener('scroll', updateTitleLink);
    window.addEventListener('pageshow', updateTitleLink);
    title.addEventListener('click', (event) => {
      if (!title.hasAttribute('href') || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      // 編集中のコードや共有URLのフラグメントを保ったまま先頭に戻る。
      event.preventDefault();
      window.scrollTo({ top: 0 });
    });
  }

  function addTouchPressFeedback(button) {
    const touches = new Set();
    button.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') {
        touches.add(event.pointerId);
        button.classList.add('touch-pressed');
      }
    });

    const release = (event) => {
      if (touches.delete(event.pointerId) && touches.size === 0) {
        button.classList.remove('touch-pressed');
      }
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }

  function clearResults() {
    app.invalidatePageRun();
    removeLog();
    app.elems.kBody.textContent = '';
    app.elems.output.value = '';
  }

  async function onClick() {
    if (stopExecution) {
      stopExecution();
      return;
    }
    if (!isButtonEnable) {
      return;
    }
    disableButton();
    clearResults();
    const revision = sharedRevision;
    try {
      // 初回の読み込み中に編集されても、実行と共有には同じ内容を使う。
      const source = editor.getValue();
      const input = app.elems.input.value;
      const platform = app.elems.platform.value;
      updateShareButtons(source, input);
      await loadCompiler(revision);

      // 処理を続ける前に現時点までのメッセージを画面に反映させる。
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (revision !== sharedRevision) return;
      const code = compile(source, platform);
      if (platform === 'run') {
        if (code !== '') {
          await runProgram(source, code, input, revision);
        }
      } else {
        app.elems.output.value = code;
      }
    } catch (error) {
      if (revision !== sharedRevision) return;
      console.error(error);
      addLog(`処理に失敗しました。\n${error.message ?? error}`);
    } finally {
      enableButton();
    }
  }

  async function loadCompiler(revision) {
    if (typeof window.kuin !== 'function') {
      const scriptName = 'kuin_ja.js';
      addLog(scriptName + ' のロード中。');
      const script = document.createElement('script');
      script.src = 'lib/' + scriptName + '?2021-09-17';
      await new Promise((resolve, reject) => {
        const fail = () => {
          script.remove();
          reject(new Error(scriptName + ' を読み込めませんでした。もう一度「処理開始」を押してください。'));
        };
        script.onerror = fail;
        script.onload = () => {
          if (typeof window.kuin === 'function') {
            resolve();
          } else {
            fail();
          }
        };
        document.head.appendChild(script);
      });
      if (revision !== sharedRevision) return;
      addLog(scriptName + ' のロード完了。');
    }

    if (versionOfKuin === '') {
      window.kuin({ cmdLine: ['-v'], print: addLog });
    } else {
      addLog('Kuin Programming Language ' + versionOfKuin);
    }
  }

  function compile(source, platform) {
    const target = platform === 'cpp' ? 'cpp' : 'web';
    const mode = platform === 'run' ? 'static' : 'merge';
    let code = '';
    window.kuin({
      cmdLine: ['-i', 'main.kn', '-s', 'res/sys/', '-e', target, '-x', mode],
      readFile(p) {
        return p === './main.kn' ? toUtf8(source) : null;
      },
      writeFile(p, s) {
        if (platform === 'run' && p !== './out.js') {
          return;
        }
        if (platform === 'cpp') {
          const langName = `Kuin Programming Language ${versionOfKuin}`;
          // #if 0 の中でも原文の /* などはC++の字句解析に影響する。
          code += `// ${langName}\n`;
          code += `// ${source.replace(/\r\n?|\n/g, '\n// ')}\n\n`;
          code += '// C++ code below is\n';
          code += '//   transpiled from Kuin code above\n';
          code += `//   by ${langName}\n`;
        }
        code += fromUtf8(s);
      },
      print: addLog,
    });
    return code;
  }

  async function runProgram(source, code, input, revision) {
    const reportError = (error) => addLog(`実行時エラー: ${error}`);
    const worker = app.createCuiWorker(source, code);
    if (!worker) {
      app.runOnPage(code, input, reportError);
      return;
    }

    // 大量出力のたびに全文を再描画すると停止操作が遅れるため、実行中は先頭だけを表示する。
    const previewLimit = 65536;
    const displayLimit = 1024 * 1024;
    const outputLimit = 16 * 1024 * 1024;
    const trailingHighSurrogate = /[\uD800-\uDBFF]$/;
    const chunks = [];
    let length = 0;
    let limited = false;
    let timer = null;
    const showPreview = () => {
      app.elems.output.value = chunks[0].slice(0, previewLimit).replace(trailingHighSurrogate, '');
      timer = null;
    };

    const button = app.elems.button.execute;
    button.textContent = '停止';
    button.classList.add('stoppable');
    const onKeyDown = (event) => {
      if (event.key !== 'Escape' || event.isComposing || event.repeat) return;
      event.preventDefault();
      // 検索欄からエディタにフォーカスが戻っていても、最初の Esc では検索だけを閉じる。
      if (editor.searchBox?.active) {
        event.stopPropagation();
        editor.searchBox.hide();
        return;
      }
      stopExecution();
    };
    document.addEventListener('keydown', onKeyDown, true);
    let result;
    try {
      result = await new Promise((resolve, reject) => {
        stopExecution = () => resolve(null);
        // 読み込みに失敗したときだけページ上で実行する。開始済みの処理は二重に実行しない。
        let started = false;
        worker.onmessage = ({ data }) => {
          if (data.ready) {
            started = true;
            worker.postMessage({ code, input, previewLimit, outputLimit });
            return;
          }
          if (data.runtimeError) reportError(data.runtimeError);
          if (data.output) {
            // 細かい出力をまとめる。Blobは各要素を別々にUTF-8化するので、
            // サロゲートペアの途中では区切らない。
            const last = chunks.length - 1;
            if (last >= 0 && (chunks[last].length < previewLimit || trailingHighSurrogate.test(chunks[last]))) {
              chunks[last] += data.output;
            } else {
              chunks.push(data.output);
            }
            if (length < previewLimit) {
              timer ??= setTimeout(showPreview, 100);
            }
            length += data.output.length;
          }
          if (data.limited) {
            limited = true;
            const last = chunks.length - 1;
            chunks[last] = chunks[last].replace(trailingHighSurrogate, '');
            addLog(
              `標準出力が保存上限の${outputLimit.toLocaleString('ja-JP')}文字を超えたため、以降の出力を省略します。絵文字など、一部の文字は2文字として数えます。`,
            );
          }
          if (data.done) {
            resolve(data);
          }
        };
        worker.onerror = (event) => {
          event.preventDefault();
          if (started) {
            reject(new Error('プログラムを実行できませんでした。'));
          } else {
            resolve({ fallback: true });
          }
        };
      });
    } finally {
      worker.onmessage = null;
      worker.terminate();
      stopExecution = null;
      document.removeEventListener('keydown', onKeyDown, true);
      button.classList.remove('stoppable');
      if (timer !== null) {
        clearTimeout(timer);
        if (revision === sharedRevision) showPreview();
      }
    }

    if (revision !== sharedRevision) return;
    if (result === null) {
      addLog('実行を停止しました。');
    } else if (result.fallback) {
      app.runOnPage(code, input, reportError);
      return;
    } else if (result.error) {
      reportError(result.error);
    }

    if (length <= previewLimit) return;
    if (result !== null && length <= displayLimit) {
      app.elems.output.value = chunks.join('');
      return;
    }

    const link = document.createElement('a');
    outputUrl = URL.createObjectURL(new Blob(chunks, { type: 'text/plain;charset=utf-8' }));
    link.href = outputUrl;
    link.download = 'stdout.txt';
    link.textContent = limited ? '上限までの標準出力を保存' : '受信した標準出力をすべて保存';
    addLog('出力が多いため先頭のみ表示しています。');
    app.elems.log.lastElementChild.append(' ', link);
  }

  function toUtf8(s) {
    // KuinのWebコンパイラに合わせ、サロゲートペアもUTF-16のコード単位ごとに符号化する。
    const bytes = new Uint8Array(s.length * 3);
    let pos = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c < 0x80) {
        bytes[pos++] = c;
      } else {
        if (c < 0x800) {
          bytes[pos++] = 0xc0 | (c >> 6);
        } else {
          bytes[pos++] = 0xe0 | (c >> 12);
          bytes[pos++] = 0x80 | ((c >> 6) & 0x3f);
        }
        bytes[pos++] = 0x80 | (c & 0x3f);
      }
    }
    return bytes.subarray(0, pos);
  }

  function fromUtf8(s) {
    let r = '';
    let len;
    for (let i = 0; i < s.length; i++) {
      let c = s[i];
      if ((c & 0xc0) === 0x80) {
        continue;
      }
      if ((c & 0x80) === 0x00) {
        len = 0;
      } else if ((c & 0xe0) === 0xc0) {
        len = 1;
        c &= 0x1f;
      } else if ((c & 0xf0) === 0xe0) {
        len = 2;
        c &= 0x0f;
      } else if ((c & 0xf8) === 0xf0) {
        len = 3;
        c &= 0x07;
      } else if ((c & 0xfc) === 0xf8) {
        len = 4;
        c &= 0x03;
      } else if ((c & 0xfe) === 0xfc) {
        len = 5;
        c &= 0x01;
      }
      let u = c;
      for (let j = 0; j < len && i < s.length; j++, i++) {
        c = s[i];
        u = (u << 6) | (c & 0x3f);
      }
      r += String.fromCharCode(u);
    }
    return r;
  }

  function removeLog() {
    if (outputUrl !== null) {
      URL.revokeObjectURL(outputUrl);
      outputUrl = null;
    }
    logTypeId = '';
    clearErrorHighlights();
    logPositionsValid = true;
    while (app.elems.log.firstChild) {
      app.elems.log.removeChild(app.elems.log.firstChild);
    }
  }

  function clearErrorHighlights() {
    for (const marker of errorMarkers) {
      editor.session.removeMarker(marker);
    }
    errorMarkers.length = 0;
  }

  function addErrorHighlight(row, col) {
    // Ace の getTokenAt はトークンの境界で左側を返す。
    const token = editor.session.getTokenAt(row, col + 1);
    if (token) {
      const range = new window.ace.Range(row, token.start, row, token.start + token.value.length);
      errorMarkers.push(editor.session.addMarker(range, 'ace_error', 'text', true));
    }
  }

  function addLog(str) {
    if (versionOfKuin === '') {
      const match = str.match(/^Kuin Programming Language (v.*)\s*$/);
      if (match) {
        versionOfKuin = match[1];
      }
    }
    if (str.match(/^0x[\dA-F]{8}: /)) {
      logTypeId = str;
    } else if (str.match(/^\[.*\]$/)) {
      logTypeId += str;
    } else {
      const li = document.createElement('li');
      li.textContent = logTypeId + str;
      if (logTypeId.match(/^0x0003/)) {
        if (logTypeId.match(/^0x00030001/)) {
          li.style.backgroundColor = '#aaffaa';
        } else if (logTypeId.match(/^0x00030002/)) {
          li.style.backgroundColor = '#db5671';
          li.style.color = '#ffffff';
        } else {
          li.style.backgroundColor = '#f5f5f5';
        }
      } else {
        if (logTypeId.match(/^0x000[12]/)) {
          li.style.backgroundColor = '#ffeff7';
          li.style.color = '#db5671';
        } else {
          li.style.backgroundColor = '#ffddff';
        }
        const match = logTypeId.match(/^0x[\dA-F]+: \[\\main: (\d+), (\d+)\]/);
        if (logPositionsValid && match) {
          const row = match[1] - 1;
          const col = match[2] - 1;
          li.setAttribute('data-pos', `{"row": ${row}, "col": ${col}}`);
          addErrorHighlight(row, col);
        }
      }
      app.elems.log.appendChild(li);
      logTypeId = '';
    }
  }

  function selectLog(e) {
    const data = e.target.getAttribute('data-pos');
    if (logPositionsValid && data !== null) {
      const pos = JSON.parse(data);
      editor.gotoLine(pos.row + 1, pos.col);
      editor.renderer.scrollCursorIntoView();
      editor.focus();
      // Ace 内で移動した後、エディタ自体が画面からはみ出している場合も行全体を見せる。
      requestAnimationFrame(() => {
        if (!editor.isFocused() || !logPositionsValid || editor.getCursorPosition().row !== pos.row) return;
        const { renderer } = editor;
        // Ace の pageY は getBoundingClientRect() と同じく画面左上を基準とする。
        const { pageY: lineTop } = renderer.textToScreenCoordinates(pos.row, pos.col);
        const viewportTop = window.visualViewport?.offsetTop ?? 0;
        const top = Math.max(viewportTop, header.getBoundingClientRect().bottom);
        const bottom = viewportTop + (window.visualViewport?.height ?? window.innerHeight);
        if (lineTop < top) {
          window.scrollBy(0, Math.floor(lineTop - top) - 4);
        } else if (lineTop + renderer.lineHeight > bottom) {
          window.scrollBy(0, Math.ceil(lineTop + renderer.lineHeight - bottom) + 4);
        }
      });
    }
  }

  function encodeShareValue(value) {
    // X で main() の空の括弧や末尾の記号がリンクから外れないようにする。
    return encodeURIComponent(value).replace(/[!'()*.~]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  }

  function updateShareButtons(source, input) {
    // 長いコードを含めてもサーバーへのリクエストが長くならないよう、フラグメントに入れる。
    const url = new URL(location.href);
    url.search = '';
    url.hash = source === null ? '' : `${PARAM_NAME.SRC}=${encodeShareValue(source)}`;
    if (input) {
      url.hash += `&${PARAM_NAME.INPUT}=${encodeShareValue(input)}`;
    }

    const copyButton = document.getElementById('copy-url-button');
    copyButton.disabled = source === null;
    copyButton.textContent = 'URLをコピー';
    copyButton.onclick = async function copyUrl() {
      try {
        await navigator.clipboard.writeText(url.href);
        if (copyButton.onclick !== copyUrl) return;
        copyButton.textContent = 'コピーしました';
        setTimeout(() => {
          if (copyButton.onclick === copyUrl) copyButton.textContent = 'URLをコピー';
        }, 1000);
      } catch {
        if (copyButton.onclick !== copyUrl) return;
        window.prompt('URLを手動でコピーしてください。', url.href);
      }
    };

    // 投稿画面に渡す共有URLは「URLをコピー」と同じものを使う。
    const post = new URL(app.elems.button.tweet.href);
    post.searchParams.set('text', `"kuin-web"\n#KuinWeb\n${url.href}`);
    app.elems.button.tweet.href = post.href;
  }

  function initSharedCode(inputEdited) {
    const { input } = app.elems;
    const defaultSource = editor.getValue();
    // 従来の ?src= 形式では、エンコードされていない + も文字として扱う。
    const query = new URLSearchParams(location.search.replaceAll('+', '%2B'));
    const drafts = new Map();

    // 同じ共有URLを新たに開いた場合と、履歴で戻った場合を区別する。
    // 履歴には再読み込み後も重複しない識別子だけを付け、編集内容はページ内で保持する。
    function sharedEntryId() {
      try {
        if (history.state?.kuinEntryId) return history.state.kuinEntryId;
        const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
        history.replaceState({ ...history.state, kuinEntryId: id }, '');
        return id;
      } catch {
        // 履歴を変更できない場合も、共有URLごとに復元する。
        return location.hash;
      }
    }

    function readPage() {
      const fragment = new URLSearchParams(location.hash.slice(1));
      const shared = fragment.has(PARAM_NAME.SRC);
      const params = shared ? fragment : query;
      return {
        key: shared ? sharedEntryId() : null,
        source: params.get(PARAM_NAME.SRC) ?? defaultSource,
        input: params.get(PARAM_NAME.INPUT) ?? input.defaultValue,
      };
    }

    let current = readPage();
    if (current.source !== defaultSource) editor.setValue(current.source, -1);
    if (!inputEdited) input.value = current.input;
    window.addEventListener('hashchange', () => {
      const next = readPage();
      if (next.key === current.key) return;

      const source = editor.getValue();
      if (source !== current.source || input.value !== current.input) {
        drafts.set(current.key, { source, input: input.value });
      }
      current = next;
      sharedRevision++;
      stopExecution?.();
      clearResults();
      updateShareButtons(null, null);
      const draft = drafts.get(next.key) ?? next;
      drafts.delete(next.key);
      editor.setValue(draft.source, -1);
      input.value = draft.input;
      editor.session.getUndoManager().reset();
    });
  }

  function initStorage() {
    const saveButton = document.getElementById('save-button');
    const loadButton = document.getElementById('load-button');
    const deleteButton = document.getElementById('delete-saved-button');
    const statusElem = document.getElementById('storage-status');
    const feedbackTimers = new WeakMap();

    function getLocalStorage() {
      try {
        return window.localStorage;
      } catch {
        return null;
      }
    }

    function canAccessStorage() {
      const storage = getLocalStorage();
      if (!storage) return false;
      try {
        storage.getItem(STORAGE_KEY);
        return true;
      } catch {
        return false;
      }
    }

    function readSavedCode() {
      const storage = getLocalStorage();
      if (!storage) return null;
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (raw === null) return null;
        const data = JSON.parse(raw);
        if (data === null || typeof data !== 'object' || typeof data.source !== 'string') {
          return null;
        }
        return {
          source: data.source,
          input: typeof data.input === 'string' ? data.input : '',
          savedAt: typeof data.savedAt === 'number' && Number.isFinite(data.savedAt) ? data.savedAt : null,
        };
      } catch {
        return null;
      }
    }

    function showButtonFeedback(button, defaultLabel, feedbackLabel) {
      clearTimeout(feedbackTimers.get(button));
      button.textContent = feedbackLabel;
      const timerId = setTimeout(() => {
        button.textContent = defaultLabel;
        feedbackTimers.delete(button);
      }, 1000);
      feedbackTimers.set(button, timerId);
    }

    function updateStorageUi(message) {
      if (!canAccessStorage()) {
        saveButton.disabled = true;
        loadButton.disabled = true;
        deleteButton.disabled = true;
        statusElem.textContent = message ?? 'ブラウザの保存領域（localStorage）を利用できません。';
        return;
      }

      saveButton.disabled = false;
      const saved = readSavedCode();
      const hasSaved = saved !== null;
      loadButton.disabled = !hasSaved;
      deleteButton.disabled = !hasSaved;

      if (message) {
        statusElem.textContent = message;
      } else if (hasSaved) {
        statusElem.textContent =
          saved.savedAt !== null
            ? `このブラウザに保存済み（${new Date(saved.savedAt).toLocaleString('ja-JP')}）`
            : 'このブラウザに保存済みです。';
      } else {
        statusElem.textContent = 'このブラウザにコードと標準入力を保存できます（未保存）。';
      }
    }

    saveButton.addEventListener('click', () => {
      const storage = getLocalStorage();
      if (!storage) {
        updateStorageUi();
        return;
      }
      const payload = {
        source: editor.getValue(),
        input: app.elems.input.value,
        savedAt: Date.now(),
      };
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch (error) {
        console.error(error);
        updateStorageUi('保存に失敗しました。容量上限やブラウザの設定を確認してください。');
        return;
      }
      updateStorageUi();
      showButtonFeedback(saveButton, '保存', '保存完了');
    });

    loadButton.addEventListener('click', () => {
      const saved = readSavedCode();
      if (saved === null) {
        updateStorageUi('保存データが見つかりません。');
        return;
      }
      sharedRevision++;
      stopExecution?.();
      clearResults();
      updateShareButtons(null, null);
      editor.setValue(saved.source, -1);
      app.elems.input.value = saved.input;
      updateStorageUi();
      showButtonFeedback(loadButton, '読込', '読込完了');
    });

    deleteButton.addEventListener('click', () => {
      const storage = getLocalStorage();
      if (storage) {
        try {
          storage.removeItem(STORAGE_KEY);
        } catch (error) {
          console.error(error);
          updateStorageUi('保存データの削除に失敗しました。');
          return;
        }
      }
      if (document.activeElement === deleteButton) {
        saveButton.focus();
      }
      updateStorageUi('保存データを削除しました。');
    });

    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        updateStorageUi();
      }
    });

    updateStorageUi();
  }

  function updateUndoRedoButtons() {
    const undoManager = editor.session.getUndoManager();

    app.elems.button.undo.disabled = !undoManager.hasUndo();
    app.elems.button.redo.disabled = !undoManager.hasRedo();
  }

  function addRepeatAction(button, action, options = {}) {
    const firstDelay = options.firstDelay ?? 350;
    const interval = options.interval ?? 80;

    let timeoutId = null;
    let intervalId = null;
    let pointerId = null;
    let repeated = false;

    const clearTimers = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
      pointerId = null;
    };

    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || pointerId !== null) {
        return;
      }

      if (button.disabled) {
        return;
      }

      event.preventDefault();

      pointerId = event.pointerId;
      repeated = false;
      button.setPointerCapture(pointerId);

      timeoutId = setTimeout(() => {
        repeated = true;
        action();

        intervalId = setInterval(() => {
          if (button.disabled) {
            clearTimers();
            return;
          }

          action();
        }, interval);
      }, firstDelay);
    });

    // ポインターキャプチャ中はボタン外でもイベントが届くため、Del は座標で離脱を判定する。
    const isInside = (event) => {
      if (!options.cancelOnLeave) return true;
      const rect = button.getBoundingClientRect();
      return event.clientX >= rect.left && event.clientX < rect.right && event.clientY >= rect.top && event.clientY < rect.bottom;
    };
    button.addEventListener('pointermove', (event) => {
      if (event.pointerId === pointerId && !isInside(event)) {
        clearTimers();
        button.releasePointerCapture(event.pointerId);
      }
    });
    button.addEventListener('pointerup', (event) => {
      if (event.pointerId !== pointerId) {
        return;
      }

      clearTimers();

      if (!repeated && !button.disabled && isInside(event)) {
        action();
      }
    });

    // タッチでも detail が 0 の場合がある。ポインターは pointerup で処理済み。
    button.addEventListener('click', (event) => {
      if (event.detail === 0 && !event.pointerType) {
        action();
      }
    });

    const cancel = (event) => {
      if (event.pointerId === pointerId) clearTimers();
    };
    button.addEventListener('pointercancel', cancel);
    button.addEventListener('lostpointercapture', cancel);
    window.addEventListener('blur', clearTimers);
  }

  function enableEditorTabExit() {
    const field = editor.textInput.getElement();
    field.setAttribute('aria-describedby', 'editor-tab-help');
    let escaped = false;
    const reset = () => {
      escaped = false;
    };
    field.addEventListener('blur', reset);
    app.elems.src.addEventListener('pointerdown', reset, true);
    // 通常の Tab は字下げ。Esc 直後だけ Ace に渡さず、ブラウザのフォーカス移動を使う。
    app.elems.src.addEventListener(
      'keydown',
      (event) => {
        if (event.target !== field || event.key === 'Shift') return;
        const afterEscape = escaped;
        reset();
        if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'Escape' && !event.repeat && !editor.searchBox?.active && !editor.completer?.activated) {
          escaped = true;
        } else if (afterEscape && event.key === 'Tab') {
          event.stopPropagation();
        }
      },
      true,
    );
  }

  function init(ace, inputEdited) {
    editor = ace.edit(app.elems.src);
    editor.setShowInvisibles(true);
    enableEditorTabExit();

    addRepeatAction(app.elems.button.undo, () => {
      editor.undo();
      editor.focus();
    });

    addRepeatAction(app.elems.button.redo, () => {
      editor.redo();
      editor.focus();
    });

    updateUndoRedoButtons();

    const editorKeys = [
      ['key-left', () => editor.navigateLeft()],
      ['key-right', () => editor.navigateRight()],
      ['key-up', () => editor.navigateUp()],
      ['key-down', () => editor.navigateDown()],
      ['key-backspace', () => editor.execCommand('backspace')],
      ['key-del', () => editor.execCommand('del')],
      ['key-tab', () => editor.execCommand('indent')],
    ];

    for (const [buttonId, action] of editorKeys) {
      const button = document.getElementById(buttonId);

      if (button === null) {
        continue;
      }

      addRepeatAction(
        button,
        () => {
          action();
          editor.focus();
        },
        { cancelOnLeave: buttonId === 'key-del' },
      );
    }

    const copyAllButton = document.getElementById('copy-all-button');

    copyAllButton.addEventListener('click', async () => {
      const focusAtClick = document.activeElement;
      try {
        await navigator.clipboard.writeText(editor.getValue());

        copyAllButton.textContent = 'コピーしました';

        setTimeout(() => {
          copyAllButton.textContent = '全コピー';
        }, 1000);

        if (document.activeElement === focusAtClick && (focusAtClick === copyAllButton || focusAtClick === document.body)) {
          editor.focus();
        }
      } catch (error) {
        console.error(error);
        alert('コピーに失敗しました。');
      }
    });

    editor.setOptions({
      theme: 'ace/theme/kuin',
      mode: 'ace/mode/kuin',
      useSoftTabs: false,
      enableBasicAutocompletion: true,
      enableSnippets: true,
      enableLiveAutocompletion: true,
      copyWithEmptySelection: true,
      fontSize: '16px',
      minLines: 10,
      maxLines: 35,
    });

    editor.on('change', function () {
      // コンパイラを読み込んでいる間に編集された場合も、古い位置を表示しない。
      logPositionsValid = false;
      clearErrorHighlights();
      // Ace は change の通知後に Undo・Redo の履歴を更新する。
      queueMicrotask(updateUndoRedoButtons);
    });

    initSharedCode(inputEdited);
    initStorage();
    editor.session.getUndoManager().reset();
  }

  function enableButton() {
    isButtonEnable = true;
    app.elems.button.execute.innerHTML = '処理開始' + '<img src="./images/kuin.png?2023.01.09" width="28" height="28" />';
    app.elems.button.execute.classList.remove('init');
    app.elems.button.execute.classList.remove('disable');
    app.elems.button.execute.classList.add('enable');
  }

  function disableButton() {
    isButtonEnable = false;
    app.elems.button.execute.innerHTML = '処理中...';
    app.elems.button.execute.classList.remove('enable');
    app.elems.button.execute.classList.add('disable');
  }
})();
