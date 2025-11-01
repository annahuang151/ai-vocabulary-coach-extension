import { getWords } from '../utils/storage.js';
import { validateWord } from '../utils/vocabulary.js';

// DOM elements
let elements = {};

// Load popup when DOM is ready
document.addEventListener('DOMContentLoaded', async () => {
  initializeElements();
  await loadStats();
  await loadRecentWords();
  setupEventListeners();
  await checkApiConfiguration();
});

function initializeElements() {
  elements = {
    totalWords: document.getElementById('totalWords'),
    wordsToReview: document.getElementById('wordsToReview'),
    wordInput: document.getElementById('wordInput'),
    addBtn: document.getElementById('addBtn'),
    startPracticeBtn: document.getElementById('startPracticeBtn'),
    openSidePanelBtn: document.getElementById('openSidePanelBtn'),
    recentList: document.getElementById('recentList'),
    settingsBtn: document.getElementById('settingsBtn'),
    settingsModal: document.getElementById('settingsModal'),
    closeSettings: document.getElementById('closeSettings'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    saveApiKey: document.getElementById('saveApiKey'),
    testApiKey: document.getElementById('testApiKey'),
    testTranslation: document.getElementById('testTranslation'),
    apiStatus: document.getElementById('apiStatus'),
    generateChineseBtn: document.getElementById('generateChineseBtn'),
    chineseStatus: document.getElementById('chineseStatus')
  };
}

function setupEventListeners() {
  // Add word button
  elements.addBtn.addEventListener('click', handleAddWord);
  
  // Enter key in input
  elements.wordInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleAddWord();
  });
  
  // Input validation
  elements.wordInput.addEventListener('input', validateInput);
  
  // Action buttons
  elements.startPracticeBtn.addEventListener('click', startPractice);
  elements.openSidePanelBtn.addEventListener('click', openSidePanel);
  
  // Settings modal
  elements.settingsBtn.addEventListener('click', openSettings);
  elements.closeSettings.addEventListener('click', closeSettings);
  elements.saveApiKey.addEventListener('click', saveApiKey);
  elements.testApiKey.addEventListener('click', testApiKey);
  elements.testTranslation.addEventListener('click', testTranslation);
  elements.generateChineseBtn.addEventListener('click', generateChineseDefinitions);
  
  // Close modal when clicking outside
  elements.settingsModal.addEventListener('click', (e) => {
    if (e.target === elements.settingsModal) {
      closeSettings();
    }
  });
}

// Load and display statistics
async function loadStats() {
  try {
    const words = await getWords();
    
    // Update total words count
    elements.totalWords.textContent = words.length;
    
    // Calculate words due for review
    const wordsToReview = calculateWordsToReview(words);
    elements.wordsToReview.textContent = wordsToReview;
    
  } catch (error) {
    showMessage('Failed to load statistics', 'error');
  }
}

// Calculate words that need review based on spaced repetition
function calculateWordsToReview(words) {
  const now = Date.now();
  const msPerDay = 1000 * 60 * 60 * 24;
  
  return words.filter(word => {
    if (!word.lastReviewed) return true; // Never reviewed
    
    const daysSinceReview = (now - word.lastReviewed) / msPerDay;
    const intervals = [1, 3, 7, 14, 30, 60]; // days
    const level = Math.min(word.correctCount || 0, intervals.length - 1);
    const dueInterval = intervals[level];
    
    return daysSinceReview >= dueInterval;
  }).length;
}

// Load and display recent words
async function loadRecentWords() {
  try {
    const words = await getWords({ 
      sortBy: 'newest', 
      limit: 5 
    });
    
    if (words.length === 0) {
      elements.recentList.innerHTML = `
        <p class="empty-state">
          No words yet. Select text on any webpage to start!
        </p>
      `;
      return;
    }
    
    elements.recentList.innerHTML = words.map(word => `
      <div class="word-item">
        <span class="word-text">${escapeHtml(word.word)}</span>
        <span class="word-count">${formatTimeAgo(word.timestamp)}</span>
      </div>
    `).join('');
    
  } catch (error) {
    elements.recentList.innerHTML = `
      <p class="empty-state error">
        Failed to load recent words
      </p>
    `;
  }
}

// Validate input as user types
function validateInput() {
  const word = elements.wordInput.value.trim();
  const isValid = word.length > 0 && word.length <= 50;
  
  elements.addBtn.disabled = !isValid;
  
  // Show validation feedback
  if (word.length > 50) {
    showMessage('Word is too long (max 50 characters)', 'error');
  } else {
    clearMessages();
  }
}

// Handle adding a new word
async function handleAddWord() {
  const word = elements.wordInput.value.trim();
  
  if (!word) return;
  
  // Show loading state
  const originalText = elements.addBtn.textContent;
  elements.addBtn.innerHTML = '<span class="loading"></span>';
  elements.addBtn.disabled = true;
  
  try {
    // Validate word
    const validation = validateWord(word, {
      allowHyphen: true,
      allowApostrophe: true,
      allowSpace: false,
      enforceSingleToken: true
    });
    
    if (!validation.valid) {
      const errorMessages = {
        'empty': 'Please enter a word',
        'too-long': 'Word is too long',
        'too-many-words': 'Please enter a single word (no spaces)',
        'non-english': 'Only English words are allowed',
        'invalid-chars': 'Only letters, hyphens, and apostrophes allowed'
      };
      
      throw new Error(errorMessages[validation.reason] || 'Invalid word');
    }
    
    // Check if word already exists
    const existingWords = await getWords();
    const exists = existingWords.some(
      w => w.word.toLowerCase() === validation.normalized.toLowerCase()
    );
    
    if (exists) {
      showMessage(`"${validation.normalized}" is already in your vocabulary`, 'error');
      return;
    }
    
    // Save the word through background script to generate AI definition
    const response = await new Promise((resolve) => {
      chrome.runtime.sendMessage({
        action: 'saveWord',
        word: validation.normalized,
        context: {
          url: '',
          title: 'Manual Entry'
        }
      }, resolve);
    });

    if (!response.ok) {
      throw new Error(response.error || 'Failed to save word');
    }
    
    // Clear input and refresh UI
    elements.wordInput.value = '';
    showMessage(`"${validation.normalized}" added successfully!`, 'success');
    
    // Refresh stats and recent words
    await Promise.all([
      loadStats(),
      loadRecentWords()
    ]);
    
  } catch (error) {
    showMessage(error.message || 'Failed to add word', 'error');
  } finally {
    // Restore button state
    elements.addBtn.textContent = originalText;
    elements.addBtn.disabled = false;
  }
}

// Start practice session
async function startPractice() {
  try {
    // Check if there are words to practice
    const words = await getWords();
    
    if (words.length === 0) {
      showMessage('Add some words first to start practicing!', 'error');
      return;
    }
    
    const wordsToReview = calculateWordsToReview(words);
    
    if (wordsToReview === 0) {
      showMessage('No words need review right now. Great job!', 'success');
      return;
    }
    
    try {
      // Try to open side panel
      await openSidePanelSafely();
      
      // Send message to side panel to start practice mode
      setTimeout(() => {
        chrome.runtime.sendMessage({
          action: 'startPractice',
          wordsToReview: wordsToReview
        });
      }, 500); // Small delay to ensure side panel is loaded
      
      showMessage(`Starting practice with ${wordsToReview} words!`, 'success');
      
    } catch (error) {
      showMessage(`Found ${wordsToReview} words to review. Opening in new tab...`, 'info');
      
      // Open practice in new tab as fallback
      const practiceUrl = chrome.runtime.getURL('sidepanel/sidepanel.html#practice');
      await chrome.tabs.create({ url: practiceUrl });
    }
    
  } catch (error) {
    showMessage('Failed to start practice session', 'error');
  }
}

// Open vocabulary library
async function openSidePanel() {
  try {
    await openSidePanelSafely();
    showMessage('Opening vocabulary library...', 'success');
  } catch (error) {
    showMessage('Failed to open vocabulary library', 'error');
  }
}

// Safe side panel opening with multiple fallback methods
async function openSidePanelSafely() {
  // Check if side panel API is available
  if (!chrome.sidePanel || !chrome.sidePanel.open) {
    // Fallback: Open in new tab
    const sidePanelUrl = chrome.runtime.getURL('sidepanel/sidepanel.html');
    await chrome.tabs.create({ url: sidePanelUrl });
    return;
  }

  try {
    // Method 1: Try with current tab ID
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) {
      await chrome.sidePanel.open({ tabId: tab.id });
      return;
    }
  } catch (error) {
    // Silent fallback to method 2
  }
  
  try {
    // Method 2: Try with window ID
    const [window] = await chrome.windows.getCurrent();
    if (window && window.id) {
      await chrome.sidePanel.open({ windowId: window.id });
      return;
    }
  } catch (error) {
    // Silent fallback to method 3
  }
  
  try {
    // Method 3: Try without parameters (Chrome 116+)
    await chrome.sidePanel.open();
    return;
  } catch (error) {
    // Silent fallback
  }
  
  try {
    // Fallback: Open in new tab
    const sidePanelUrl = chrome.runtime.getURL('sidepanel/sidepanel.html');
    await chrome.tabs.create({ url: sidePanelUrl });
    return;
  } catch (error) {
    // All methods failed
  }
  
  // If all methods fail, provide user guidance
  throw new Error('Unable to open vocabulary library. Try right-clicking the extension icon and selecting "Open side panel"');
}

// Utility functions
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatTimeAgo(timestamp) {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / (1000 * 60));
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  
  return new Date(timestamp).toLocaleDateString();
}

function showMessage(text, type = 'info') {
  clearMessages();
  
  const messageDiv = document.createElement('div');
  messageDiv.className = `${type}-message`;
  messageDiv.textContent = text;
  
  // Insert after the quick-add section
  const quickAdd = document.querySelector('.quick-add');
  quickAdd.parentNode.insertBefore(messageDiv, quickAdd.nextSibling);
  
  // Auto-remove after 3 seconds
  setTimeout(clearMessages, 3000);
}

function clearMessages() {
  const messages = document.querySelectorAll('.error-message, .success-message, .info-message');
  messages.forEach(msg => msg.remove());
}

// Settings functions
async function openSettings() {
  try {
    // Load current API key
    const response = await chrome.runtime.sendMessage({ action: 'getApiKey' });
    if (response.success) {
      elements.apiKeyInput.value = response.apiKey || '';
      updateApiStatus(response.configured);
    }
    
    elements.settingsModal.style.display = 'flex';
  } catch (error) {
    showMessage('Failed to load settings', 'error');
  }
}

function closeSettings() {
  elements.settingsModal.style.display = 'none';
  elements.apiStatus.textContent = '';
  elements.apiStatus.className = 'status-message';
}

async function saveApiKey() {
  const apiKey = elements.apiKeyInput.value.trim();
  
  if (!apiKey) {
    showApiStatus('Please enter an API key', 'error');
    return;
  }
  
  try {
    const response = await chrome.runtime.sendMessage({ 
      action: 'setApiKey', 
      apiKey: apiKey 
    });
    
    if (response.success) {
      showApiStatus('API key saved successfully!', 'success');
      updateApiStatus(true);
    } else {
      showApiStatus('Failed to save API key', 'error');
    }
  } catch (error) {
    showApiStatus('Failed to save API key', 'error');
  }
}

async function testApiKey() {
  const apiKey = elements.apiKeyInput.value.trim();
  
  if (!apiKey) {
    showApiStatus('Please enter an API key first', 'error');
    return;
  }
  
  // Save the key first
  try {
    await chrome.runtime.sendMessage({ 
      action: 'setApiKey', 
      apiKey: apiKey 
    });
  } catch (error) {
    showApiStatus('Failed to save API key', 'error');
    return;
  }
  
  // Test the connection
  showApiStatus('Testing connection...', 'info');
  
  try {
    const response = await chrome.runtime.sendMessage({ 
      action: 'generateDefinition', 
      word: 'test' 
    });
    
    if (response.success) {
      showApiStatus('✅ Connection successful! API key is working.', 'success');
      updateApiStatus(true);
    } else {
      showApiStatus(`❌ Connection failed: ${response.error}`, 'error');
      updateApiStatus(false);
    }
  } catch (error) {
    showApiStatus('❌ Connection test failed', 'error');
    updateApiStatus(false);
  }
}

function showApiStatus(message, type) {
  elements.apiStatus.textContent = message;
  elements.apiStatus.className = `status-message ${type}`;
}

function updateApiStatus(configured) {
  // Update button text based on configuration
  if (configured) {
    elements.startPracticeBtn.textContent = '🎯 Start Practice';
    elements.startPracticeBtn.disabled = false;
  } else {
    elements.startPracticeBtn.textContent = '⚙️ Configure API Key';
    elements.startPracticeBtn.disabled = false; // Allow clicking to open settings
  }
}

// Check API configuration on load
async function checkApiConfiguration() {
  try {
    const response = await chrome.runtime.sendMessage({ action: 'checkAI' });
    const isConfigured = response.available && response.ready;
    
    updateApiStatus(isConfigured);
    

    
    if (!isConfigured) {
      // Modify start practice button to open settings
      elements.startPracticeBtn.removeEventListener('click', startPractice);
      elements.startPracticeBtn.addEventListener('click', () => {
        showMessage('Please configure your Gemini API key first', 'error');
        openSettings();
      });
    }
  } catch (error) {
    updateApiStatus(false);
  }
}

// Generate Chinese definitions for existing words
async function generateChineseDefinitions() {
  try {
    elements.generateChineseBtn.disabled = true;
    elements.generateChineseBtn.textContent = 'Generating...';
    elements.chineseStatus.textContent = 'Generating Chinese definitions for existing words...';
    elements.chineseStatus.className = 'status-message info';
    
    const response = await new Promise((resolve) => {
      chrome.runtime.sendMessage({
        action: 'generateChineseDefinitions'
      }, resolve);
    });
    
    if (response && response.success) {
      elements.chineseStatus.textContent = response.message;
      elements.chineseStatus.className = 'status-message success';
    } else {
      elements.chineseStatus.textContent = response?.error || 'Failed to generate Chinese definitions';
      elements.chineseStatus.className = 'status-message error';
    }
  } catch (error) {
    elements.chineseStatus.textContent = 'Error: ' + error.message;
    elements.chineseStatus.className = 'status-message error';
  } finally {
    elements.generateChineseBtn.disabled = false;
    elements.generateChineseBtn.textContent = 'Generate Chinese Definitions';
  }
}

// Test translation functionality
async function testTranslation() {
  try {
    elements.testTranslation.disabled = true;
    elements.testTranslation.textContent = 'Testing...';
    elements.apiStatus.textContent = 'Testing translation functionality...';
    elements.apiStatus.className = 'status-message info';
    
    const response = await new Promise((resolve) => {
      chrome.runtime.sendMessage({
        action: 'saveWord',
        word: 'test',
        context: {
          url: '',
          title: 'Translation Test'
        }
      }, resolve);
    });
    
    if (response && response.ok) {
      elements.apiStatus.textContent = '✅ Translation test successful! Check console for details.';
      elements.apiStatus.className = 'status-message success';
    } else {
      elements.apiStatus.textContent = '❌ Translation test failed: ' + (response?.error || 'Unknown error');
      elements.apiStatus.className = 'status-message error';
    }
  } catch (error) {
    elements.apiStatus.textContent = '❌ Translation test error: ' + error.message;
    elements.apiStatus.className = 'status-message error';
  } finally {
    elements.testTranslation.disabled = false;
    elements.testTranslation.textContent = 'Test Translation';
  }
}