import {
  getWords,
  updateWord,
  deleteWord,
  getStats,
  updateStats,
} from "../utils/storage.js";
import {
  generatePracticeExercise,
  evaluateAnswer,
  EXERCISE_TYPES,
  speakText,
  recognizeSpeech,
  checkAISetup,
} from "../utils/ai-practice.js";

// State management
let currentTab = "library";
let allWords = [];
let filteredWords = [];
let practiceSession = null;

// DOM elements - matching HTML structure
const elements = {
  // Navigation
  navTabs: document.querySelectorAll(".nav-tab"),
  contentSections: document.querySelectorAll(".content-section"),

  // Library section
  searchInput: document.getElementById("searchInput"),
  clearSearch: document.getElementById("clearSearch"),
  sortFilter: document.getElementById("sortFilter"),
  difficultyFilter: document.getElementById("difficultyFilter"),
  wordList: document.getElementById("wordList"),

  // Practice section
  progressContainer: document.getElementById("progressContainer"),
  progressText: document.getElementById("progressText"),
  progressFill: document.getElementById("progressFill"),
  practiceCard: document.getElementById("practiceCard"),
  startPracticeBtn: document.getElementById("startPracticeBtn"),

  // Statistics section
  totalWordsCount: document.getElementById("totalWordsCount"),
  wordsLearnedCount: document.getElementById("wordsLearnedCount"),
  streakDaysCount: document.getElementById("streakDaysCount"),
  accuracyRate: document.getElementById("accuracyRate"),
  recentActivity: document.getElementById("recentActivity"),
};

// Initialize
document.addEventListener("DOMContentLoaded", async () => {
  setupTabNavigation();
  setupLibraryControls();
  setupEventDelegation();
  await loadWords();
  await loadStatistics();

  // Setup practice button
  if (elements.startPracticeBtn) {
    elements.startPracticeBtn.addEventListener("click", startPracticeFlow);
  }
});

// Event delegation for dynamically created buttons
function setupEventDelegation() {
  document.addEventListener("click", (event) => {
    const target = event.target;
    const action = target.dataset.action;

    if (!action) return;

    switch (action) {
      case "clear-search":
        clearSearch();
        break;
      case "delete-word":
        deleteWordConfirm(target.dataset.wordId);
        break;
    }
  });
}

function clearSearch() {
  if (elements.searchInput) {
    elements.searchInput.value = "";
    filterAndRenderWords();
  }
}

// Tab Navigation
function setupTabNavigation() {
  elements.navTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const tabName = tab.dataset.tab;
      switchTab(tabName);
    });
  });
}

function switchTab(tabName) {
  currentTab = tabName;

  // Update tab buttons
  elements.navTabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.tab === tabName);
  });

  // Update content sections
  elements.contentSections.forEach((section) => {
    section.classList.toggle("active", section.id === `${tabName}-section`);
  });

  // Load tab-specific content
  if (tabName === "practice") {
    setupPracticeSection();
  } else if (tabName === "stats") {
    loadStatistics();
  }
}

// Library Controls
function setupLibraryControls() {
  // Search input
  if (elements.searchInput) {
    elements.searchInput.addEventListener("input", filterAndRenderWords);
  }

  // Clear search button
  if (elements.clearSearch) {
    elements.clearSearch.addEventListener("click", () => {
      elements.searchInput.value = "";
      filterAndRenderWords();
    });
  }

  // Sort filter
  if (elements.sortFilter) {
    elements.sortFilter.addEventListener("change", filterAndRenderWords);
  }

  // Difficulty filter
  if (elements.difficultyFilter) {
    elements.difficultyFilter.addEventListener("change", filterAndRenderWords);
  }
}

function filterAndRenderWords() {
  const searchTerm = elements.searchInput?.value.toLowerCase() || "";
  const sortBy = elements.sortFilter?.value || "newest";
  const difficultyFilter = elements.difficultyFilter?.value || "all";

  // Filter words
  filteredWords = allWords.filter((word) => {
    // Search filter
    const matchesSearch =
      !searchTerm ||
      word.word.toLowerCase().includes(searchTerm) ||
      (word.definition && word.definition.toLowerCase().includes(searchTerm)) ||
      (word.context && word.context.toLowerCase().includes(searchTerm));

    // Difficulty filter
    let matchesDifficulty = true;
    if (difficultyFilter !== "all") {
      const difficulty = getWordDifficulty(word);
      matchesDifficulty = difficulty === difficultyFilter;
    }

    return matchesSearch && matchesDifficulty;
  });

  // Sort words
  filteredWords.sort((a, b) => {
    switch (sortBy) {
      case "oldest":
        const aDate = a.dateAdded || a.timestamp || 0;
        const bDate = b.dateAdded || b.timestamp || 0;
        return aDate - bDate;
      case "alphabetical":
        return a.word.localeCompare(b.word);
      case "review":
        const aReviewScore = getReviewPriority(a);
        const bReviewScore = getReviewPriority(b);
        return bReviewScore - aReviewScore;
      case "newest":
      default:
        const aDateNew = a.dateAdded || a.timestamp || 0;
        const bDateNew = b.dateAdded || b.timestamp || 0;
        return bDateNew - aDateNew;
    }
  });

  renderWords();
}

function getWordDifficulty(word) {
  const correctCount = word.correctCount || 0;
  const incorrectCount = word.incorrectCount || 0;
  const totalReviews = correctCount + incorrectCount;

  if (totalReviews === 0) return "medium";

  const accuracy = correctCount / totalReviews;
  if (accuracy >= 0.8) return "easy";
  if (accuracy >= 0.5) return "medium";
  return "hard";
}

function getReviewPriority(word) {
  const now = Date.now();
  const lastReviewed = word.lastReviewed || 0;
  const daysSinceReview = (now - lastReviewed) / (1000 * 60 * 60 * 24);
  const incorrectCount = word.incorrectCount || 0;

  return daysSinceReview + incorrectCount * 2;
}

// Words Management
async function loadWords() {
  try {
    // Show loading state
    if (elements.wordList) {
      elements.wordList.innerHTML = `
        <div class="loading-container">
          <div class="spinner"></div>
          <p>Loading your vocabulary...</p>
        </div>
      `;
    }

    allWords = await getWords();
    filteredWords = [...allWords];

    filterAndRenderWords();

    // Update practice button state
    updatePracticeButtonState();
  } catch (error) {
    if (elements.wordList) {
      elements.wordList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">❌</div>
          <div class="empty-state-title">Error Loading Words</div>
          <div class="empty-state-text">
            There was an error loading your vocabulary. Please try refreshing the page.
          </div>
        </div>
      `;
    }
  }
}

function renderWords() {
  if (!elements.wordList) return;

  if (filteredWords.length === 0) {
    const hasSearchTerm = elements.searchInput?.value.trim();
    elements.wordList.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${hasSearchTerm ? "🔍" : "📚"}</div>
        <div class="empty-state-title">${
          hasSearchTerm ? "No words found" : "No words yet"
        }</div>
        <div class="empty-state-text">
          ${
            hasSearchTerm
              ? "Try adjusting your search or filters."
              : "Start adding words to build your vocabulary! Visit any webpage and select text to add words."
          }
        </div>
        ${
          hasSearchTerm
            ? `<button class="btn-small btn-edit" data-action="clear-search">Clear Search</button>`
            : ""
        }
      </div>
    `;
    return;
  }

  elements.wordList.innerHTML = filteredWords
    .map((word) => createWordItemHTML(word))
    .join("");
}

function createWordItemHTML(word) {
  const difficulty = getWordDifficulty(word);
  const difficultyColor = {
    easy: "#4caf50",
    medium: "#ff9800",
    hard: "#f44336",
  }[difficulty];

  const reviewCount = word.reviewCount || 0;
  const correctCount = word.correctCount || 0;
  const accuracy =
    reviewCount > 0 ? Math.round((correctCount / reviewCount) * 100) : 0;

  return `
    <div class="word-item" data-id="${word.id}">
      <div class="word-header">
        <div class="word-title-section">
          <h3 class="word-title">${escapeHtml(word.word)}</h3>
          <div class="word-badges">
            <span class="difficulty-badge" style="background-color: ${difficultyColor}">
              ${difficulty}
            </span>
            ${
              reviewCount > 0
                ? `<span class="accuracy-badge">${accuracy}%</span>`
                : `<span class="accuracy-badge">New</span>`
            }
          </div>
        </div>
        <div class="word-actions">
          <button class="btn-small btn-delete" data-action="delete-word" data-word-id="${
            word.id
          }">
            🗑️
          </button>
        </div>
      </div>
      
      <div class="word-content">
        <p class="word-definition">${escapeHtml(
          word.definition || "Loading definition..."
        )}</p>
        ${
          word.definitionChinese &&
          !word.definitionChinese.includes("請在設定中配置") &&
          !word.definitionChinese.includes("API 錯誤") &&
          !word.definitionChinese.includes("無法生成") &&
          !word.definitionChinese.includes("翻譯生成失敗") &&
          !word.definitionChinese.includes("因英文定義生成失敗") &&
          !word.definitionChinese.includes("中文翻譯將稍後生成")
            ? `<p class="word-definition-chinese">${escapeHtml(
                word.definitionChinese
              )}</p>`
            : ""
        }
      </div>
    </div>
  `;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function updatePracticeButtonState() {
  if (elements.startPracticeBtn) {
    if (allWords.length === 0) {
      elements.startPracticeBtn.textContent = "Add words to start practicing";
      elements.startPracticeBtn.disabled = true;
    } else {
      elements.startPracticeBtn.textContent = `Start Practice Session (${allWords.length} words)`;
      elements.startPracticeBtn.disabled = false;
    }
  }
}

// Practice Section
function setupPracticeSection() {
  if (allWords.length === 0) {
    elements.practiceCard.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📚</div>
        <div class="empty-state-title">No Words to Practice</div>
        <div class="empty-state-text">
          Add some words to your vocabulary first! Visit any webpage and select text to add words.
        </div>
      </div>
    `;
    return;
  }

  // Skip "Ready to Practice?" and go directly to mode selection
  showPracticeModeSelection();
}

// Setup practice tab (alias for startPracticeFlow)
async function setupPracticeTab() {
  await startPracticeFlow();
}

async function startPracticeFlow() {
  if (!allWords || allWords.length === 0) {
    await loadWords();
  }

  // Show loading
  elements.practiceCard.innerHTML = `
    <div class="loading-container">
      <div class="spinner"></div>
      <h3>🤖 Checking AI Setup...</h3>
      <p>Preparing your personalized practice session</p>
    </div>
  `;

  try {
    // Check AI setup
    const aiSetup = await checkAISetup();

    if (!aiSetup.available) {
      showAISetupInstructions(aiSetup);
      return;
    }

    // Show practice mode selection (skip "Ready to Practice?" page)
    showPracticeModeSelection();
  } catch (error) {
    elements.practiceCard.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">❌</div>
        <div class="empty-state-title">Error Starting Practice</div>
        <div class="empty-state-text">
          There was an error setting up the practice session. Please try again.
        </div>
        <button class="btn-practice btn-easy" data-action="start-practice">
          Try Again
        </button>
      </div>
    `;
  }
}

function showAISetupInstructions(aiSetup) {
  elements.practiceCard.innerHTML = `
    <div class="ai-setup-card">
      <h3>🔑 Gemini API Setup</h3>
      <p>Configure your free Gemini API key for AI-powered vocabulary practice!</p>
      
      <div class="setup-steps">
        ${aiSetup.instructions
          .map(
            (instruction) => `
          <div class="setup-step">
            <span class="step-icon">•</span>
            <span class="step-text">${instruction}</span>
          </div>
        `
          )
          .join("")}
      </div>
      
      <div class="setup-actions">
        <button class="btn-primary" id="openSettingsBtn">
          ⚙️ Open Settings
        </button>
        <button class="retry-btn" id="checkAgainBtn">
          Check Again
        </button>
      </div>
    </div>
  `;

  // Add event listeners for the new buttons
  const openSettingsBtn = document.getElementById("openSettingsBtn");
  const checkAgainBtn = document.getElementById("checkAgainBtn");

  if (openSettingsBtn) {
    openSettingsBtn.addEventListener("click", openExtensionSettings);
  }

  if (checkAgainBtn) {
    checkAgainBtn.addEventListener("click", setupPracticeTab);
  }
}

function showPracticeModeSelection() {
  // Ensure allWords is an array
  if (!Array.isArray(allWords)) {
    allWords = [];
  }

  let wordsToReview = allWords.filter(
    (word) => word && word.word && word.word.trim()
  );

  // Check if we have words to practice
  if (wordsToReview.length === 0) {
    // Add some demo words for testing
    const demoWords = [
      {
        id: "demo1",
        word: "serendipity",
        definition: "The occurrence of events by chance in a happy way",
        timestamp: Date.now(),
      },
      {
        id: "demo2",
        word: "ephemeral",
        definition: "Lasting for a very short time",
        timestamp: Date.now(),
      },
      {
        id: "demo3",
        word: "resilience",
        definition: "The ability to recover quickly from difficulties",
        timestamp: Date.now(),
      },
      {
        id: "demo4",
        word: "innovation",
        definition: "The action of making changes in something established",
        timestamp: Date.now(),
      },
      {
        id: "demo5",
        word: "perseverance",
        definition: "Persistence in doing something despite difficulty",
        timestamp: Date.now(),
      },
    ];

    allWords.push(...demoWords);

    // Recalculate wordsToReview after adding demo words
    wordsToReview = allWords.filter(
      (word) => word && word.word && word.word.trim()
    );

    // Show message about demo words
    showUserMessage(
      "Using demo words for testing. Add your own words in the Library tab!",
      "info"
    );
  }

  elements.practiceCard.innerHTML = `
    <div class="practice-setup">
      <h3>🎯 Choose Practice Mode</h3>
      <p class="practice-subtitle">Select how you'd like to practice your ${
        wordsToReview.length
      } words</p>
      
      <div class="practice-modes">
        <div class="mode-card" data-mode="multiple-choice">
          <div class="mode-icon">🎯</div>
          <h4>Multiple Choice</h4>
          <p>Test your knowledge with questions</p>
          <span class="mode-badge recommended">Recommended</span>
        </div>
      </div>
      
      <div class="practice-options">
        <div class="option-group">
          <label class="checkbox-label">
            <input type="checkbox" id="mandarinSupport">
            <span class="checkmark"></span>
            Use Mandarin explanations
          </label>
        </div>
        
        <div class="option-group">
          <label for="practiceLength">Practice Length:</label>
          <select id="practiceLength">
            <option value="5">Quick (5 words)</option>
            <option value="10" selected>Standard (10 words)</option>
            <option value="15">Extended (15 words)</option>
            <option value="all">All words (${wordsToReview.length})</option>
          </select>
        </div>
      </div>
      
      <div class="practice-stats">
        <div class="stat-item">
          <span class="stat-label">Words ready:</span>
          <span class="stat-value">${wordsToReview.length}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">Due for review:</span>
          <span class="stat-value">${getWordsNeedingReview().length}</span>
        </div>
      </div>
    </div>
  `;

  setupPracticeModeListeners(wordsToReview);
}

function getWordsNeedingReview() {
  const now = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;

  return allWords.filter((word) => {
    const lastReviewed = word.lastReviewed || 0;
    const daysSinceReview = (now - lastReviewed) / oneDayMs;
    const incorrectCount = word.incorrectCount || 0;

    // Words need review if:
    // - Never reviewed
    // - Not reviewed in 3+ days
    // - Have incorrect answers and not reviewed in 1+ day
    return (
      !lastReviewed ||
      daysSinceReview >= 3 ||
      (incorrectCount > 0 && daysSinceReview >= 1)
    );
  });
}

function setupPracticeModeListeners(wordsToReview) {
  const modeCards = document.querySelectorAll(".mode-card");
  modeCards.forEach((card) => {
    card.addEventListener("click", () => {
      const mode = card.dataset.mode;
      const useMandarinSupport =
        document.getElementById("mandarinSupport")?.checked || false;

      startAIPracticeSession(wordsToReview, mode, useMandarinSupport);
    });
  });
}

async function startAIPracticeSession(wordsToReview, mode, useMandarinSupport) {
  // Ensure wordsToReview is an array
  if (!Array.isArray(wordsToReview)) {
    showUserMessage("Error: Invalid words data for practice", "error");
    return;
  }

  if (wordsToReview.length === 0) {
    showUserMessage("No words available for practice", "error");
    return;
  }

  practiceSession = {
    words: shuffleArray([...wordsToReview]).slice(0, 8),
    currentIndex: 0,
    correct: 0,
    total: 0,
    mode: mode,
    useMandarinSupport: useMandarinSupport,
    exercises: [],
    currentExercise: null,
  };

  elements.progressContainer.style.display = "block";

  elements.practiceCard.innerHTML = `
    <div class="loading-exercise">
      <div class="loading-spinner"></div>
      <h3>🤖 AI is preparing your exercise<span class="loading-dots"></span></h3>
      <div class="ai-thinking">
        <div class="thinking-dot"></div>
        <div class="thinking-dot"></div>
        <div class="thinking-dot"></div>
      </div>
      <p>Generating ${mode} practice for "<strong>${practiceSession.words[0]?.word}</strong>"</p>
      <div class="loading-progress">
        <div class="loading-progress-bar"></div>
      </div>
    </div>
  `;

  await showNextAIExercise();
}

async function showNextAIExercise() {
  if (
    !practiceSession ||
    practiceSession.currentIndex >= practiceSession.words.length
  ) {
    finishAIPracticeSession();
    return;
  }

  const word = practiceSession.words[practiceSession.currentIndex];
  const progress =
    ((practiceSession.currentIndex + 1) / practiceSession.words.length) * 100;

  // Update progress
  if (elements.progressBar) {
    elements.progressBar.style.width = `${progress}%`;
  }
  if (elements.progressText) {
    elements.progressText.textContent = `${
      practiceSession.currentIndex + 1
    } / ${practiceSession.words.length}`;
  }

  // Use multiple-choice as the exercise type
  let exerciseType = "multiple-choice";

  // Show loading while generating exercise
  const loadingMessages = [
    `Analyzing "<strong>${word.word}</strong>" and crafting the perfect challenge...`,
    `Thinking of creative ways to test "<strong>${word.word}</strong>"...`,
    `Generating smart questions for "<strong>${word.word}</strong>"...`,
    `Creating personalized practice for "<strong>${word.word}</strong>"...`,
    `Designing the perfect ${exerciseType} exercise...`,
    `AI is working its magic on "<strong>${word.word}</strong>"...`,
  ];

  const randomMessage =
    loadingMessages[Math.floor(Math.random() * loadingMessages.length)];

  elements.practiceCard.innerHTML = `
    <div class="loading-exercise">
      <div class="loading-spinner"></div>
      <h3>🤖 AI is creating your ${exerciseType} exercise<span class="loading-dots"></span></h3>
      <div class="ai-thinking">
        <div class="thinking-dot"></div>
        <div class="thinking-dot"></div>
        <div class="thinking-dot"></div>
      </div>
      <p>${randomMessage}</p>
      <div class="loading-progress">
        <div class="loading-progress-bar"></div>
      </div>
    </div>
  `;

  // Generate AI exercise
  const userLanguage = practiceSession.useMandarinSupport ? "zh-CN" : "en-US";

  let exercise;
  try {
    exercise = await generatePracticeExercise(word, exerciseType, userLanguage);

    if (!exercise) {
      console.warn("Exercise generation returned null for word:", word.word);
      exercise = null;
    } else {
      console.log("Exercise generated successfully for word:", word.word, exercise);
    }
  } catch (exerciseError) {
    console.error("Exercise generation failed for word:", word.word, exerciseError);
    exercise = null;
  }

  // Create fallback exercise if generation failed
  if (!exercise) {
    exercise = {
      type: "simple_review",
      word: word.word,
      definition: word.definition || "No definition available",
      question:
        userLanguage === "zh-CN"
          ? "你对这个词的掌握程度如何？"
          : "How well do you know this word?",
      options:
        userLanguage === "zh-CN"
          ? ["很好", "一般", "不太好"]
          : ["Very well", "Somewhat", "Not well"],
      correctIndex: 0,
      aiGenerated: false,
    };
  }

  practiceSession.currentExercise = exercise;

  // Render exercise
  try {
    await renderAIExercise(exercise);
  } catch (renderError) {
    showFallbackExercise(word);
  }
}

async function renderAIExercise(exercise) {
  if (!exercise || !exercise.type) {
    showFallbackExercise({
      word: "unknown",
      definition: "Exercise generation failed",
    });
    return;
  }

  let exerciseHTML = "";

  switch (exercise.type) {
    case EXERCISE_TYPES.MULTIPLE_CHOICE:
    case "simple_review":
      exerciseHTML = renderMultipleChoiceExercise(exercise);
      break;

    default:
      exerciseHTML = renderFallbackExercise(exercise);
  }

  elements.practiceCard.innerHTML = exerciseHTML;
  setupExerciseListeners(exercise);
}

function renderMultipleChoiceExercise(exercise) {
  return `
    <div class="ai-exercise multiple-choice">
      <div class="exercise-header">
        <h3>🎯 Multiple Choice</h3>
        <div class="word-focus">${exercise.word}</div>
      </div>
      
      <div class="question">
        <p>${exercise.question || `What does "${exercise.word}" mean?`}</p>
      </div>
      
      <div class="options">
        ${exercise.options
          .map(
            (option, index) => `
          <label class="option">
            <input type="radio" name="answer" value="${index}">
            <span class="option-text">${option}</span>
          </label>
        `
          )
          .join("")}
      </div>
      
      <button class="submit-btn" id="submitAnswer">Submit Answer</button>
    </div>
  `;
}

function renderFallbackExercise(exercise) {
  return `
    <div class="ai-exercise fallback-exercise">
      <div class="exercise-header">
        <h3>📚 Word Review</h3>
        <div class="word-focus">${exercise.word}</div>
      </div>
      
      <div class="word-info">
        <p><strong>Definition:</strong> ${exercise.definition}</p>
      </div>
      
      <div class="question">
        <p>How well do you know this word?</p>
      </div>
      
      <div class="options">
        <label class="option">
          <input type="radio" name="answer" value="0">
          <span class="option-text">Very well</span>
        </label>
        <label class="option">
          <input type="radio" name="answer" value="1">
          <span class="option-text">Somewhat</span>
        </label>
        <label class="option">
          <input type="radio" name="answer" value="2">
          <span class="option-text">Not well</span>
        </label>
      </div>
      
      <button class="submit-btn" id="submitAnswer">Continue</button>
    </div>
  `;
}

function setupExerciseListeners(exercise) {
  if (!exercise || !exercise.type) {
    return;
  }

  // Common submit handlers
  const submitBtn = document.getElementById("submitAnswer");

  if (submitBtn) {
    submitBtn.addEventListener("click", () => handleExerciseSubmit(exercise));
  }
}

async function handleExerciseSubmit(exercise) {
  const selectedAnswer = document.querySelector('input[name="answer"]:checked');
  if (!selectedAnswer) {
    showUserMessage("Please select an answer before submitting.", "warning");
    return;
  }

  const userAnswerIndex = parseInt(selectedAnswer.value);
  const isCorrect = userAnswerIndex === (exercise.correctIndex || 0);
  const userAnswerText = exercise.options
    ? exercise.options[userAnswerIndex]
    : "Selected";

  await processExerciseResult(exercise, isCorrect, userAnswerText);
}

async function processExerciseResult(
  exercise,
  isCorrect,
  userAnswer,
  evaluation = null
) {
  // Update practice session stats
  practiceSession.total++;
  if (isCorrect) practiceSession.correct++;

  // Update word statistics
  const word = practiceSession.words[practiceSession.currentIndex];
  try {
    await updateWord(word.id, {
      reviewCount: (word.reviewCount || 0) + 1,
      correctCount: isCorrect
        ? (word.correctCount || 0) + 1
        : word.correctCount || 0,
      incorrectCount: !isCorrect
        ? (word.incorrectCount || 0) + 1
        : word.incorrectCount || 0,
      lastReviewed: Date.now(),
      difficultyLevel: isCorrect ? "easy" : "hard",
    });
  } catch (error) {
    // Silent error handling
  }

  // Show result feedback
  showExerciseResult(exercise, isCorrect, userAnswer, evaluation);
}

function showExerciseResult(exercise, isCorrect, userAnswer, evaluation) {
  // Get the current word data
  const currentWord = practiceSession.words[practiceSession.currentIndex];

  // Choose definition based on language preference
  let displayDefinition = "No definition available";
  let showOriginal = false;

  if (practiceSession && practiceSession.useMandarinSupport) {
    // Mandarin mode: try to show Chinese definition
    if (currentWord && currentWord.definitionChinese) {
      // Check if it's a real translation or an error message
      if (
        !currentWord.definitionChinese.includes("請在設定中配置") &&
        !currentWord.definitionChinese.includes("API 錯誤") &&
        !currentWord.definitionChinese.includes("無法生成") &&
        !currentWord.definitionChinese.includes("翻譯生成失敗") &&
        !currentWord.definitionChinese.includes("因英文定義生成失敗")
      ) {
        displayDefinition = currentWord.definitionChinese;
        showOriginal = true;
      } else {
        // Show error message and suggest action
        displayDefinition = currentWord.definitionChinese;
        showOriginal = true;
      }
    } else {
      // No Chinese definition available, fallback to English
      displayDefinition =
        currentWord?.definition ||
        exercise.definition ||
        "No definition available";
      if (displayDefinition !== "No definition available") {
        displayDefinition += " (中文翻譯不可用，請在設定中生成中文定義)";
      }
      showOriginal = false;
    }
  } else {
    // English mode: show English definition
    displayDefinition =
      currentWord?.definition ||
      exercise.definition ||
      "No definition available";
    showOriginal = false;
  }

  const resultHTML = `
    <div class="exercise-result ${isCorrect ? "correct" : "incorrect"}">
      <div class="result-header">
        <div class="result-icon">${isCorrect ? "✅" : "❌"}</div>
        <h3>${isCorrect ? "Excellent!" : "Keep Learning!"}</h3>
        ${
          evaluation && evaluation.score
            ? `<div class="score-badge">Score: ${evaluation.score}/100</div>`
            : ""
        }
      </div>
      
      <div class="result-details">
        <div class="answer-section">
          <p><strong>Your answer:</strong> <span class="user-answer">${userAnswer}</span></p>
          ${
            exercise.correctIndex !== undefined && exercise.options
              ? `<p><strong>Correct answer:</strong> <span class="correct-answer">${
                  exercise.options[exercise.correctIndex]
                }</span></p>`
              : ""
          }
        </div>
        
        ${
          evaluation && evaluation.feedback
            ? `<div class="ai-evaluation">
              <h4>🤖 AI Feedback:</h4>
              <p class="feedback-text">${evaluation.feedback}</p>
            </div>`
            : ""
        }
        
        <div class="word-info">
          <h4>📚 About "${exercise.word}":</h4>
          <p class="word-definition">${displayDefinition}</p>
          ${
            showOriginal && exercise.definition
              ? `<p class="original-definition"><small><strong>Original:</strong> ${exercise.definition}</small></p>`
              : ""
          }
        </div>
      </div>
      
      <button class="continue-btn" id="continueBtn">
        Continue to Next Word →
      </button>
    </div>
  `;

  elements.practiceCard.innerHTML = resultHTML;

  // Add continue listener
  const continueBtn = document.getElementById("continueBtn");
  if (continueBtn) {
    continueBtn.addEventListener("click", () => {
      practiceSession.currentIndex++;
      setTimeout(showNextAIExercise, 300);
    });
  }
}

function finishAIPracticeSession() {
  if (!practiceSession) return;

  const accuracy =
    practiceSession.total > 0
      ? Math.round((practiceSession.correct / practiceSession.total) * 100)
      : 0;

  const performanceLevel =
    accuracy >= 80 ? "Excellent" : accuracy >= 60 ? "Good" : "Needs Practice";
  const performanceEmoji = accuracy >= 80 ? "🌟" : accuracy >= 60 ? "👍" : "💪";

  elements.practiceCard.innerHTML = `
    <div class="practice-complete">
      <div class="completion-header">
        <div class="completion-icon">${performanceEmoji}</div>
        <h2>AI Practice Complete!</h2>
        <p class="performance-level">${performanceLevel} Performance</p>
      </div>
      
      <div class="results-summary">
        <div class="result-stat">
          <span class="stat-number">${practiceSession.correct}</span>
          <span class="stat-label">Correct</span>
        </div>
        <div class="result-stat">
          <span class="stat-number">${practiceSession.total}</span>
          <span class="stat-label">Total</span>
        </div>
        <div class="result-stat">
          <span class="stat-number">${accuracy}%</span>
          <span class="stat-label">Accuracy</span>
        </div>
      </div>
      
      <div class="practice-actions">
        <button class="btn-primary" id="viewWordsBtn">📖 View Words</button>
      </div>
    </div>
  `;

  elements.progressContainer.style.display = "none";
  practiceSession = null;

  // Add event listener for View Words button
  const viewWordsBtn = document.getElementById("viewWordsBtn");
  if (viewWordsBtn) {
    viewWordsBtn.addEventListener("click", () => {
      switchTab("library");
    });
  }
}

function showFallbackExercise(word) {
  elements.practiceCard.innerHTML = `
    <div class="fallback-exercise">
      <h3>📚 Word Review</h3>
      <div class="word-display">
        <h2>${word.word}</h2>
        <p>${word.definition || "No definition available"}</p>
      </div>
      <button class="continue-btn" data-action="continue-next">Continue</button>
    </div>
  `;
}

// Utility functions
function showUserMessage(message, type = "info") {
  const existingMessage = document.querySelector(".user-message");
  if (existingMessage) {
    existingMessage.remove();
  }

  const messageDiv = document.createElement("div");
  messageDiv.className = `user-message ${type}`;
  messageDiv.innerHTML = `
    <div class="message-content">
      <span class="message-icon">${
        type === "warning" ? "⚠️" : type === "error" ? "❌" : "ℹ️"
      }</span>
      <span class="message-text">${message}</span>
    </div>
  `;

  const practiceCard = elements.practiceCard;
  practiceCard.insertBefore(messageDiv, practiceCard.firstChild);

  setTimeout(() => {
    if (messageDiv.parentNode) {
      messageDiv.remove();
    }
  }, 3000);
}

function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function getRandomExerciseType() {
  const types = [EXERCISE_TYPES.MULTIPLE_CHOICE, EXERCISE_TYPES.READING];
  return types[Math.floor(Math.random() * types.length)];
}

function continueToNext() {
  if (practiceSession) {
    practiceSession.currentIndex++;
    showNextAIExercise();
  }
}

function openExtensionSettings() {
  // Show instructions to open settings
  showUserMessage(
    "Click the extension icon in the toolbar, then click ⚙️ Settings to configure your API key",
    "info"
  );
}

// Global functions for compatibility
window.editWord = function (wordId) {
  showUserMessage("Edit functionality coming soon!", "info");
};

window.deleteWordConfirm = async function (wordId) {
  if (confirm("Are you sure you want to delete this word?")) {
    try {
      await deleteWord(wordId);
      await loadWords();
      await loadStatistics();
      showUserMessage("Word deleted successfully", "success");
    } catch (error) {
      showUserMessage("Error deleting word", "error");
    }
  }
};

window.clearSearch = function () {
  if (elements.searchInput) {
    elements.searchInput.value = "";
    filterAndRenderWords();
  }
};

window.startPracticeFlow = startPracticeFlow;
window.switchTab = switchTab;
window.continueToNext = continueToNext;

// Statistics Functions
async function loadStatistics() {
  try {
    const [words, stats] = await Promise.all([getWords(), getStats()]);

    // Calculate statistics
    const totalWords = words.length;
    const reviewedWords = words.filter((w) => (w.reviewCount || 0) > 0).length;
    const masteredWords = words.filter((w) => {
      const correct = w.correctCount || 0;
      const incorrect = w.incorrectCount || 0;
      const total = correct + incorrect;
      return total > 0 && correct / total >= 0.8;
    }).length;

    // Calculate accuracy rate
    const totalReviews = words.reduce(
      (sum, w) => sum + (w.reviewCount || 0),
      0
    );
    const totalCorrect = words.reduce(
      (sum, w) => sum + (w.correctCount || 0),
      0
    );
    const accuracyRate =
      totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 0;

    // Calculate streak (simplified - days with any practice)
    const streakDays = calculateStreakDays(words);

    // Update stats display
    if (elements.totalWordsCount) {
      elements.totalWordsCount.textContent = totalWords;
    }
    if (elements.wordsLearnedCount) {
      elements.wordsLearnedCount.textContent = masteredWords;
    }
    if (elements.streakDaysCount) {
      elements.streakDaysCount.textContent = streakDays;
    }
    if (elements.accuracyRate) {
      elements.accuracyRate.textContent = `${accuracyRate}%`;
    }

    // Update recent activity
    updateRecentActivity(words);
  } catch (error) {
    // Show error state in stats
    if (elements.totalWordsCount) elements.totalWordsCount.textContent = "—";
    if (elements.wordsLearnedCount)
      elements.wordsLearnedCount.textContent = "—";
    if (elements.streakDaysCount) elements.streakDaysCount.textContent = "—";
    if (elements.accuracyRate) elements.accuracyRate.textContent = "—";
  }
}

function calculateStreakDays(words) {
  // Get all unique review dates
  const reviewDates = new Set();
  words.forEach((word) => {
    if (word.lastReviewed) {
      const date = new Date(word.lastReviewed).toDateString();
      reviewDates.add(date);
    }
  });

  if (reviewDates.size === 0) return 0;

  // Sort dates
  const sortedDates = Array.from(reviewDates)
    .map((dateStr) => new Date(dateStr))
    .sort((a, b) => b - a);

  // Calculate consecutive days from today
  let streak = 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 0; i < sortedDates.length; i++) {
    const reviewDate = new Date(sortedDates[i]);
    reviewDate.setHours(0, 0, 0, 0);

    const expectedDate = new Date(today);
    expectedDate.setDate(today.getDate() - i);

    if (reviewDate.getTime() === expectedDate.getTime()) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}

function updateRecentActivity(words) {
  if (!elements.recentActivity) return;

  // Get recent activities (last 10 reviewed words)
  const recentWords = words
    .filter((w) => w.lastReviewed)
    .sort((a, b) => (b.lastReviewed || 0) - (a.lastReviewed || 0))
    .slice(0, 10);

  if (recentWords.length === 0) {
    elements.recentActivity.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📊</div>
        <div class="empty-state-title">No Activity Yet</div>
        <div class="empty-state-text">
          Start practicing to see your learning progress here.
        </div>
      </div>
    `;
    return;
  }

  elements.recentActivity.innerHTML = recentWords
    .map((word) => {
      const accuracy =
        word.reviewCount > 0
          ? Math.round(((word.correctCount || 0) / word.reviewCount) * 100)
          : 0;

      const timeAgo = getTimeAgo(word.lastReviewed);

      return `
        <div class="activity-item">
          <div class="activity-word">
            <span class="word-text">${escapeHtml(word.word)}</span>
            <span class="activity-time">${timeAgo}</span>
          </div>
          <div class="activity-stats">
            <span class="accuracy-badge ${
              accuracy >= 80 ? "high" : accuracy >= 60 ? "medium" : "low"
            }">
              ${accuracy}%
            </span>
            <span class="review-count">${word.reviewCount || 0} reviews</span>
          </div>
        </div>
      `;
    })
    .join("");
}

function getTimeAgo(timestamp) {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / (1000 * 60));
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return "Just now";
}
