// Exercise types
export const EXERCISE_TYPES = {
  LISTENING: "listening",
  SPEAKING: "speaking",
  READING: "reading",
  WRITING: "writing",
  MULTIPLE_CHOICE: "multiple-choice",
  FILL_BLANK: "fill-blank",
  CONTEXT_GUESS: "context-guess",
};

/**
 * Generate a practice exercise using background script
 * @param {string} exerciseType - Type of exercise to generate
 * @param {Object} word - Word object with word, definition, etc.
 * @param {string} userLanguage - User's preferred language for instructions
 * @returns {Promise<Object|null>} Exercise object or null if failed
 */
async function generateExerciseViaBackground(exerciseType, word, userLanguage) {
  try {
    console.log("Sending exercise generation request:", { exerciseType, word: word.word, userLanguage });
    
    const response = await chrome.runtime.sendMessage({
      action: "generatePracticeExercise",
      exerciseType: exerciseType,
      word: word,
      userLanguage: userLanguage,
    });

    console.log("Exercise generation response:", response);

    if (response && response.success) {
      return response.exercise;
    } else {
      console.warn("Exercise generation failed:", response?.error || "No response");
      return null;
    }
  } catch (error) {
    console.error("Exercise generation error:", error);
    return null;
  }
}

/**
 * Generate listening comprehension exercise via background script
 */
async function generateListeningExercise(word, userLanguage) {
  const exercise = await generateExerciseViaBackground(
    "listening",
    word,
    userLanguage
  );
  if (exercise) {
    return {
      ...exercise,
      audioSupported: "speechSynthesis" in window,
    };
  }
  return null;
}

/**
 * Generate speaking exercise via background script
 */
async function generateSpeakingExercise(word, userLanguage) {
  const exercise = await generateExerciseViaBackground(
    "speaking",
    word,
    userLanguage
  );
  if (exercise) {
    return {
      ...exercise,
      speechRecognitionSupported:
        "webkitSpeechRecognition" in window || "SpeechRecognition" in window,
    };
  }
  return null;
}

/**
 * Generate reading comprehension exercise via background script
 */
async function generateReadingExercise(word, userLanguage) {
  return await generateExerciseViaBackground("reading", word, userLanguage);
}

/**
 * Generate writing exercise via background script
 */
async function generateWritingExercise(word, userLanguage) {
  return await generateExerciseViaBackground("writing", word, userLanguage);
}

/**
 * Generate multiple choice exercise via background script
 */
async function generateMultipleChoiceExercise(word, userLanguage) {
  return await generateExerciseViaBackground(
    "multiple-choice",
    word,
    userLanguage
  );
}

/**
 * Generate fill-in-the-blank exercise via background script
 */
async function generateFillBlankExercise(word, userLanguage) {
  return await generateExerciseViaBackground("fill-blank", word, userLanguage);
}

/**
 * Generate context guessing exercise via background script
 */
async function generateContextGuessExercise(word, userLanguage) {
  return await generateExerciseViaBackground(
    "context-guess",
    word,
    userLanguage
  );
}

/**
 * Main exercise generation function
 * @param {Object} word - Word object
 * @param {string} exerciseType - Type of exercise
 * @param {string} userLanguage - User's language preference
 * @returns {Promise<Object|null>} Generated exercise
 */
export async function generatePracticeExercise(
  word,
  exerciseType,
  userLanguage = "en"
) {
  try {
    switch (exerciseType) {
      case EXERCISE_TYPES.LISTENING:
        return await generateListeningExercise(word, userLanguage);
      case EXERCISE_TYPES.SPEAKING:
        return await generateSpeakingExercise(word, userLanguage);
      case EXERCISE_TYPES.READING:
        return await generateReadingExercise(word, userLanguage);
      case EXERCISE_TYPES.WRITING:
        return await generateWritingExercise(word, userLanguage);
      case EXERCISE_TYPES.MULTIPLE_CHOICE:
        return await generateMultipleChoiceExercise(word, userLanguage);
      case EXERCISE_TYPES.FILL_BLANK:
        return await generateFillBlankExercise(word, userLanguage);
      case EXERCISE_TYPES.CONTEXT_GUESS:
        return await generateContextGuessExercise(word, userLanguage);
      default:
        throw new Error(`Unknown exercise type: ${exerciseType}`);
    }
  } catch (error) {
    return null;
  }
}

/**
 * Evaluate user's answer via background script
 * @param {Object} exercise - The exercise object
 * @param {string} userAnswer - User's answer
 * @param {string} exerciseType - Type of exercise
 * @returns {Promise<Object>} Evaluation result
 */
export async function evaluateAnswer(exercise, userAnswer, exerciseType) {
  try {
    const response = await chrome.runtime.sendMessage({
      action: "evaluateAnswer",
      exercise: exercise,
      userAnswer: userAnswer,
      exerciseType: exerciseType,
    });

    if (response.success) {
      return response.evaluation;
    } else {
      return {
        correct: false,
        score: 0,
        feedback: "Unable to evaluate answer at this time.",
        suggestions: "Please try again later.",
      };
    }
  } catch (error) {
    return {
      correct: false,
      score: 0,
      feedback: "Unable to evaluate answer at this time.",
      suggestions: "Please try again later.",
    };
  }
}

/**
 * Generate personalized practice recommendations via background script
 * @param {Array} userHistory - User's practice history
 * @param {Array} vocabulary - User's vocabulary list
 * @returns {Promise<Object>} Recommendations object
 */
export async function generatePracticeRecommendations(userHistory, vocabulary) {
  try {
    const response = await chrome.runtime.sendMessage({
      action: "generatePracticeRecommendations",
      userHistory: userHistory,
      vocabulary: vocabulary,
    });

    if (response.success) {
      return response.recommendations;
    } else {
      return {
        strengths: [],
        improvements: [],
        recommendedExercises: [],
        focusWords: [],
      };
    }
  } catch (error) {
    return {
      strengths: [],
      improvements: [],
      recommendedExercises: [],
      focusWords: [],
    };
  }
}

/**
 * Check AI setup and availability via background script
 * @returns {Promise<Object>} Setup status and instructions
 */
export async function checkAISetup() {
  const setup = {
    available: false,
    chromeVersion: null,
    flagsEnabled: false,
    modelReady: false,
    instructions: [],
  };

  try {
    const userAgent = navigator.userAgent;
    const chromeMatch = userAgent.match(/Chrome\/(\d+)/);
    setup.chromeVersion = chromeMatch ? parseInt(chromeMatch[1]) : null;

    if (!setup.chromeVersion || setup.chromeVersion < 127) {
      setup.instructions.push("Update Chrome to version 127 or higher");
      return setup;
    }

    // Check AI availability via background script
    try {
      const response = await chrome.runtime.sendMessage({ action: "checkAI" });

      if (response.available) {
        setup.flagsEnabled = true;

        if (response.ready) {
          setup.modelReady = true;
          setup.available = true;
          setup.instructions.push("✅ AI Model is ready to use!");
        } else if (response.status === "after-download") {
          setup.instructions.push(
            "⏳ AI model is downloading (this may take a few minutes). Please wait and try again later."
          );
        } else if (response.status === "after-restart") {
          setup.instructions.push(
            "🔄 AI model installed. Please **restart Chrome** to activate it."
          );
        } else {
          setup.instructions.push(
            `AI model status: ${response.status}. Check Chrome settings/flags.`
          );
        }
      } else {
        setup.instructions.push("🔑 Get your free Gemini API key from Google AI Studio");
        setup.instructions.push(
          '1. Visit <a href="https://aistudio.google.com/app/apikey" target="_blank">Google AI Studio</a>'
        );
        setup.instructions.push(
          '2. Sign in with your Google account'
        );
        setup.instructions.push(
          '3. Click "Create API Key" and copy it'
        );
        setup.instructions.push(
          '4. Click the ⚙️ Settings button in the extension popup'
        );
        setup.instructions.push(
          '5. Paste your API key and click "Save"'
        );
      }
    } catch (messageError) {
      setup.instructions.push(
        "Error checking AI availability. Please try reloading the extension."
      );
    }
  } catch (error) {
    setup.instructions.push(
      `❌ Fatal error checking AI setup: ${error.message}.`
    );
  }

  return setup;
}

/**
 * Get random exercise type for variety
 * @returns {string} Random exercise type
 */
export function getRandomExerciseType() {
  const types = Object.values(EXERCISE_TYPES);
  return types[Math.floor(Math.random() * types.length)];
}

/**
 * Get exercise difficulty based on word characteristics
 * @param {Object} word - Word object
 * @returns {string} Difficulty level: 'easy', 'medium', 'hard'
 */
export function getExerciseDifficulty(word) {
  // Simple heuristic based on word length and complexity
  const wordLength = word.word.length;
  const hasComplexDefinition = word.definition && word.definition.length > 100;

  if (wordLength <= 4 && !hasComplexDefinition) return "easy";
  if (wordLength <= 8 && !hasComplexDefinition) return "medium";
  return "hard";
}

/**
 * Create a practice session with multiple exercises
 * @param {Array} words - Array of word objects
 * @param {number} exerciseCount - Number of exercises to generate
 * @param {string} userLanguage - User's language preference
 * @returns {Promise<Array>} Array of exercises
 */
export async function createPracticeSession(
  words,
  exerciseCount = 5,
  userLanguage = "en"
) {
  const exercises = [];
  const exerciseTypes = Object.values(EXERCISE_TYPES);

  for (let i = 0; i < Math.min(exerciseCount, words.length); i++) {
    const word = words[i];
    const exerciseType = exerciseTypes[i % exerciseTypes.length]; // Rotate through types

    const exercise = await generatePracticeExercise(
      word,
      exerciseType,
      userLanguage
    );
    if (exercise) {
      exercises.push(exercise);
    }
  }

  return exercises;
}

/**
 * Text-to-speech function
 * @param {string} text - Text to speak
 * @param {string} lang - Language code (default: 'en-US')
 * @returns {Promise<void>}
 */
export async function speakText(text, lang = "en-US") {
  return new Promise((resolve, reject) => {
    if (!("speechSynthesis" in window)) {
      reject(new Error("Speech synthesis not supported"));
      return;
    }

    // Cancel any ongoing speech
    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.8; // Slightly slower for learning
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    utterance.onend = () => resolve();
    utterance.onerror = (event) =>
      reject(new Error(`Speech synthesis error: ${event.error}`));

    speechSynthesis.speak(utterance);
  });
}

/**
 * Speech recognition function
 * @param {string} lang - Language code (default: 'en-US')
 * @param {number} timeout - Timeout in milliseconds (default: 10000)
 * @returns {Promise<string>} Recognized text
 */
export async function recognizeSpeech(lang = "en-US", timeout = 10000) {
  return new Promise((resolve, reject) => {
    // Check for speech recognition support
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      reject(new Error("Speech recognition not supported"));
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    // Set timeout
    const timeoutId = setTimeout(() => {
      recognition.stop();
      reject(new Error("Speech recognition timeout"));
    }, timeout);

    recognition.onresult = (event) => {
      clearTimeout(timeoutId);
      const transcript = event.results[0][0].transcript;
      resolve(transcript);
    };

    recognition.onerror = (event) => {
      clearTimeout(timeoutId);
      reject(new Error(`Speech recognition error: ${event.error}`));
    };

    recognition.onend = () => {
      clearTimeout(timeoutId);
    };

    try {
      recognition.start();
    } catch (error) {
      clearTimeout(timeoutId);
      reject(error);
    }
  });
}
