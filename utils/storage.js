const STORAGE_KEYS = {
  VOCABULARY_LIST: 'vocabularyList',
  SETTINGS: 'settings',
  STATS: 'stats'
};

const DEFAULT_SETTINGS = {
  reviewFrequency: 'daily',
  wordsPerSession: 10,
  notificationsEnabled: true,
  autoAddDefinitions: true,
  theme: 'light'
};

const DEFAULT_STATS = {
  totalWords: 0,
  wordsLearned: 0,
  streakDays: 0,
  lastReviewDate: null,
  totalReviews: 0
};

function generateId() {
  return `word_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

async function getFromStorage(keys) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, (result) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        resolve(result);
      }
    });
  });
}

async function saveToStorage(data) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(data, () => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        resolve();
      }
    });
  });
}

export async function saveWord(wordData) {
  try {
    const { vocabularyList = [] } = await getFromStorage(STORAGE_KEYS.VOCABULARY_LIST);
    
    const existingIndex = vocabularyList.findIndex(
      item => item.word.toLowerCase() === wordData.word.toLowerCase()
    );
    
    if (existingIndex !== -1) {
      return vocabularyList[existingIndex];
    }
    
    const newWord = {
      id: generateId(),
      word: wordData.word,
      definition: wordData.definition || '',
      definitionChinese: wordData.definitionChinese || '',
      context: wordData.context || '',
      timestamp: Date.now(),
      reviewCount: 0,
      correctCount: 0,
      incorrectCount: 0,
      lastReviewed: null,
      difficultyLevel: 'medium',
      examples: wordData.examples || [],
      userNotes: wordData.userNotes || '',
      sourceUrl: wordData.sourceUrl || '',
      sourceTitle: wordData.sourceTitle || ''
    };
    
    vocabularyList.push(newWord);
    
    await saveToStorage({
      [STORAGE_KEYS.VOCABULARY_LIST]: vocabularyList
    });
    
    await updateStats({ totalWords: vocabularyList.length });
    
    return newWord;
    
  } catch (error) {
    throw error;
  }
}

export async function getWords(filter = {}) {
  try {
    const { vocabularyList = [] } = await getFromStorage(STORAGE_KEYS.VOCABULARY_LIST);
    
    let filtered = [...vocabularyList];
    
    if (filter.search) {
      const searchLower = filter.search.toLowerCase();
      filtered = filtered.filter(word =>
        word.word.toLowerCase().includes(searchLower) ||
        word.definition.toLowerCase().includes(searchLower)
      );
    }
    
    if (filter.difficulty) {
      filtered = filtered.filter(word => word.difficultyLevel === filter.difficulty);
    }
    
    if (filter.dueForReview) {
      const now = Date.now();
      filtered = filtered.filter(word => {
        if (!word.lastReviewed) return true;
        const daysSinceReview = (now - word.lastReviewed) / (1000 * 60 * 60 * 24);
        return daysSinceReview >= getDueInterval(word);
      });
    }
    
    if (filter.sortBy === 'newest') {
      filtered.sort((a, b) => b.timestamp - a.timestamp);
    } else if (filter.sortBy === 'oldest') {
      filtered.sort((a, b) => a.timestamp - b.timestamp);
    } else if (filter.sortBy === 'alphabetical') {
      filtered.sort((a, b) => a.word.localeCompare(b.word));
    }
    
    if (filter.limit) {
      filtered = filtered.slice(0, filter.limit);
    }
    
    return filtered;
    
  } catch (error) {
    return [];
  }
}

function getDueInterval(word) {
  const intervals = [1, 3, 7, 14, 30, 60];
  const level = Math.min(word.correctCount, intervals.length - 1);
  return intervals[level];
}

export async function updateWord(id, updates) {
  try {
    const { vocabularyList = [] } = await getFromStorage(STORAGE_KEYS.VOCABULARY_LIST);
    
    const index = vocabularyList.findIndex(word => word.id === id);
    
    if (index === -1) {
      throw new Error('Word not found');
    }
    
    vocabularyList[index] = {
      ...vocabularyList[index],
      ...updates
    };
    
    await saveToStorage({
      [STORAGE_KEYS.VOCABULARY_LIST]: vocabularyList
    });
    
    return vocabularyList[index];
    
  } catch (error) {
    throw error;
  }
}

export async function deleteWord(id) {
  try {
    const { vocabularyList = [] } = await getFromStorage(STORAGE_KEYS.VOCABULARY_LIST);
    
    const filteredList = vocabularyList.filter(word => word.id !== id);
    
    if (filteredList.length === vocabularyList.length) {
      return false;
    }
    
    await saveToStorage({
      [STORAGE_KEYS.VOCABULARY_LIST]: filteredList
    });
    
    await updateStats({ totalWords: filteredList.length });
    
    return true;
    
  } catch (error) {
    throw error;
  }
}

export async function getWordById(id) {
  try {
    const { vocabularyList = [] } = await getFromStorage(STORAGE_KEYS.VOCABULARY_LIST);
    return vocabularyList.find(word => word.id === id) || null;
  } catch (error) {
    return null;
  }
}

export async function getStats() {
  try {
    const { stats = DEFAULT_STATS } = await getFromStorage(STORAGE_KEYS.STATS);
    return stats;
  } catch (error) {
    return DEFAULT_STATS;
  }
}

export async function updateStats(updates) {
  try {
    const currentStats = await getStats();
    
    const newStats = {
      ...currentStats,
      ...updates
    };
    
    await saveToStorage({
      [STORAGE_KEYS.STATS]: newStats
    });
    
    return newStats;
    
  } catch (error) {
    throw error;
  }
}

export async function calculateStreak() {
  try {
    const stats = await getStats();
    const lastReview = stats.lastReviewDate;
    
    if (!lastReview) return 0;
    
    const now = Date.now();
    const daysSince = (now - lastReview) / (1000 * 60 * 60 * 24);
    
    if (daysSince < 2) {
      return stats.streakDays;
    } else {
      await updateStats({ streakDays: 0 });
      return 0;
    }
    
  } catch (error) {
    return 0;
  }
}

export async function incrementStreak() {
  try {
    const stats = await getStats();
    const newStreak = (stats.streakDays || 0) + 1;
    
    await updateStats({
      streakDays: newStreak,
      lastReviewDate: Date.now()
    });
    
    return newStreak;
    
  } catch (error) {
    throw error;
  }
}

export async function getSettings() {
  try {
    const { settings = DEFAULT_SETTINGS } = await getFromStorage(STORAGE_KEYS.SETTINGS);
    return settings;
  } catch (error) {
    return DEFAULT_SETTINGS;
  }
}

export async function updateSettings(updates) {
  try {
    const currentSettings = await getSettings();
    
    const newSettings = {
      ...currentSettings,
      ...updates
    };
    
    await saveToStorage({
      [STORAGE_KEYS.SETTINGS]: newSettings
    });
    
    return newSettings;
    
  } catch (error) {
    throw error;
  }
}

export async function initializeStorage() {
  try {
    const existing = await getFromStorage([
      STORAGE_KEYS.VOCABULARY_LIST,
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.STATS
    ]);
    
    const toSave = {};
    
    if (!existing[STORAGE_KEYS.VOCABULARY_LIST]) {
      toSave[STORAGE_KEYS.VOCABULARY_LIST] = [];
    }
    
    if (!existing[STORAGE_KEYS.SETTINGS]) {
      toSave[STORAGE_KEYS.SETTINGS] = DEFAULT_SETTINGS;
    }
    
    if (!existing[STORAGE_KEYS.STATS]) {
      toSave[STORAGE_KEYS.STATS] = DEFAULT_STATS;
    }
    
    if (Object.keys(toSave).length > 0) {
      await saveToStorage(toSave);
    }
    
  } catch (error) {
    throw error;
  }
}

export async function exportData() {
  try {
    const data = await getFromStorage([
      STORAGE_KEYS.VOCABULARY_LIST,
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.STATS
    ]);
    
    return JSON.stringify(data, null, 2);
    
  } catch (error) {
    throw error;
  }
}

export async function importData(jsonString) {
  try {
    const data = JSON.parse(jsonString);
    await saveToStorage(data);
    return true;
  } catch (error) {
    throw error;
  }
}

export async function clearAllData() {
  try {
    await saveToStorage({
      [STORAGE_KEYS.VOCABULARY_LIST]: [],
      [STORAGE_KEYS.SETTINGS]: DEFAULT_SETTINGS,
      [STORAGE_KEYS.STATS]: DEFAULT_STATS
    });
    return true;
  } catch (error) {
    throw error;
  }
}