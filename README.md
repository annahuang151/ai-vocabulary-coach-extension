# AI Vocabulary Coach

A Chrome extension that helps you learn vocabulary while browsing the web. Powered by Google's Gemini AI with English and Chinese support.

Demo Video: https://www.youtube.com/watch?v=tDRfQvjrVd0

## What it does

This extension makes vocabulary learning effortless. When you encounter an unknown word while reading online, just select it and add it to your personal vocabulary collection. The extension automatically generates definitions in English and Chinese, then helps you practice with interactive exercises.

## Key Features

**Smart word collection**
- Select any word on any webpage to add it instantly
- Right-click context menu for quick access
- Automatic definition generation using AI
- Chinese translations included

**Practice system**
- Multiple choice questions based on your vocabulary
- Choose between English or Chinese explanations
- Track your progress and accuracy
- Focus on words you need to review

**Vocabulary library**
- Browse all your collected words
- See both English definitions and Chinese translations
- Search and filter by difficulty or date
- Monitor your learning statistics

**Flexible settings**
- Use your own Gemini API key
- Generate Chinese translations for existing words
- Export and backup your vocabulary data

## Getting started

### Install the extension

1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Turn on "Developer mode" (toggle in top right)
4. Click "Load unpacked" and select the extension folder
5. You'll see the AI Vocabulary Coach icon in your toolbar

### Set up your API key

1. Get a free API key from [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Sign in with your Google account and create a new key
3. Click the extension icon → Settings
4. Paste your API key and save
5. Test the connection to make sure it works

### Start learning

**Adding words**
- Select text on any webpage → Right-click → "Add to Vocabulary"
- Or click the extension icon → Type a word → Click "Add"
- Or use the keyboard shortcut `Ctrl+Shift+V`

**Practicing**
- Click the extension icon → Practice tab
- Choose your language preference (English or Chinese)
- Answer multiple choice questions about your words
- Review results with definitions in your chosen language

**Managing your library**
- Click the extension icon → Library tab
- Browse your words with both English and Chinese definitions
- Use search and filters to find specific words
- Check your progress and accuracy stats

## How it works

The extension stores all your vocabulary data locally in Chrome. When you add a word, it sends the word to Google's Gemini AI to generate an English definition and Chinese translation. These are saved to your local storage.

During practice sessions, the AI creates multiple choice questions based on your vocabulary. You can choose to see explanations in English or Chinese.

Your data never leaves your device except for the AI API calls, and you control your own API key.

## File structure

```
├── manifest.json              # Extension settings
├── background.js              # Handles AI requests
├── content/
│   ├── content.js            # Runs on web pages
│   └── content.css           # Styling for web page elements
├── sidepanel/
│   ├── sidepanel.html        # Main interface
│   ├── sidepanel.js          # Main functionality
│   └── sidepanel.css         # Main styling
├── popup/
│   ├── popup.html            # Quick access popup
│   ├── popup.js              # Popup functionality
│   └── popup.css             # Popup styling
├── utils/
│   ├── storage.js            # Data management
│   ├── gemini-api.js         # AI integration
│   ├── ai-practice.js        # Exercise creation
│   └── vocabulary.js         # Word validation
└── tests/                     # Test files
```

## Privacy and data

**What's stored locally**
- Your vocabulary words and definitions
- Practice statistics and progress
- Extension settings and preferences

**What's sent to Google**
- Only the words you add (to generate definitions)
- Practice exercise requests (to create questions)
- Uses your personal API key

**What we don't collect**
- No user analytics or tracking
- No personal information
- No browsing history

## Troubleshooting

**"API key not configured"**
Make sure you've entered a valid Gemini API key in the settings and tested the connection.

**Words not saving**
Check that you're selecting single words (not phrases) and that they contain only letters, hyphens, or apostrophes.

**Practice not working**
Ensure you have words in your vocabulary and that your API key is working properly.

**Translations missing**
Use the "Generate Chinese Definitions" button in settings to create translations for existing words.

## Development

### Running tests
Open the HTML files in the `tests/` folder directly in your browser to run the test suites.

### Contributing
Feel free to submit issues or pull requests. The codebase uses modern JavaScript with ES6 modules.

## Technical notes

Built with Chrome Extension Manifest V3, using the latest Chrome APIs including Side Panel and Context Menus. The AI integration uses Google's Gemini API for natural language processing.

No build process required - this is pure JavaScript that runs directly in Chrome.

## License

Open source - modify and distribute as needed.

---

Made for language learners who want to build vocabulary naturally while browsing the web.
