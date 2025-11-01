// Lazy-load vocabulary utils
let Vocab;
async function ensureVocabUtils() {
  if (Vocab) return Vocab;
  try {
    Vocab = await import(chrome.runtime.getURL("utils/vocabulary.js"));
    return Vocab;
  } catch (e) {
    const msg = String(e?.message || e);
    if (msg.includes("Extension context invalidated")) {
      showNotification("Extension reloaded. Please refresh this tab and try again. 🔄");
      throw e;
    }
    throw e;
  }
}

// Promisified sendMessage with lastError handling
function sendMessageAsync(payload) {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage(payload, (res) => {
        const err = chrome.runtime.lastError;
        if (err) return reject(err);
        resolve(res);
      });
    } catch (e) {
      reject(e);
    }
  });
}

// Listen for single-word text selection and show quick-add button
let selectionTimeout;
document.addEventListener("mouseup", (e) => {
  if (e.target && e.target.closest("#vocab-quick-add")) return;

  clearTimeout(selectionTimeout);

  const mouseX = e.pageX;
  const mouseY = e.pageY;

  selectionTimeout = setTimeout(() => {
    const selectedText = window.getSelection().toString().trim();

    if (selectedText && selectedText.split(/\s+/).length === 1) {
      showQuickAddButton(selectedText, mouseX, mouseY);
    } else {
      removeQuickAddButton();
    }
  }, 150);
});

function showQuickAddButton(word, x, y) {
  removeQuickAddButton();

  const btn = document.createElement("div");
  btn.id = "vocab-quick-add";
  btn.textContent = `📚 Add "${word}" to vocabulary`;

  Object.assign(btn.style, {
    position: "absolute",
    left: `${x}px`,
    top: `${y + 20}px`,
    background: "#4285f4",
    color: "#fff",
    padding: "8px 12px",
    borderRadius: "6px",
    cursor: "pointer",
    fontFamily: "Arial, sans-serif",
    fontSize: "14px",
    boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
    zIndex: "2147483647",
    userSelect: "none",
  });

  const stop = (e) => {
    e.stopPropagation();
  };
  btn.addEventListener("mousedown", stop);
  btn.addEventListener("mouseup", stop);
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    addWordToVocabulary(word);
    removeQuickAddButton();
  });

  document.body.appendChild(btn);

  // Auto-remove after 3 seconds
  setTimeout(removeQuickAddButton, 3000);
}

function removeQuickAddButton() {
  const existing = document.getElementById("vocab-quick-add");
  if (existing) existing.remove();
}

// Add the selected word via background -> storage.js
async function addWordToVocabulary(word) {
  try {
    const { validateWord } = await ensureVocabUtils();

    const check = validateWord(word, {
      allowHyphen: true,
      allowApostrophe: true,
      allowSpace: false,
      enforceSingleToken: true,
    });

    if (!check.valid) {
      const map = {
        empty: "Empty input.",
        "too-long": "Word is too long.",
        "too-many-words": "Please add a single English word (no spaces).",
        "non-english": "Only English words are allowed.",
        "invalid-chars": "Only letters plus optional - or '.",
      };
      showNotification(`"${word}" not added: ${map[check.reason] || "Invalid word"} ❌`);
      return;
    }

    const cleanWord = check.normalized;
    const context = { url: location.href, title: document.title, timestamp: Date.now() };

    const res = await sendMessageAsync({ action: "saveWord", word: cleanWord, context });

    if (res?.deduped) {
      showNotification(`"${cleanWord}" already added for this page. ℹ️`);
    } else if (res?.ok) {
      showNotification(`"${cleanWord}" added to vocabulary! ✅`);
    } else {
      showNotification(`Something went wrong adding "${cleanWord}". ❌`);
    }
  } catch (err) {
    const msg = String(err?.message || err);
    if (msg.includes("Extension context invalidated")) {
      showNotification("Extension was reloaded — please refresh this tab. 🔄");
    } else if (msg.includes("Receiving end does not exist")) {
      showNotification("Background is not available. Reload extension & refresh tab. ❌");
    } else {
      showNotification("Failed to add word. ❌");
    }
  }
}

// Simple toast
function showNotification(message) {
  const notification = document.createElement("div");
  notification.innerHTML = `
    <div style="
      position: fixed;
      top: 20px;
      right: 20px;
      background: #34a853;
      color: white;
      padding: 16px 20px;
      border-radius: 8px;
      font-family: Arial, sans-serif;
      font-size: 14px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      z-index: 999999;
      animation: slideIn 0.3s ease-out;
    ">
      ${message}
    </div>
  `;

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.remove();
  }, 2000);
}

// Background -> content bridge for context-menu adds
chrome.runtime.onMessage.addListener((request) => {
  if (request.action === "addWord" && request.word) {
    addWordToVocabulary(request.word);
  }
});
