/**
 * Check availability of Gemini AI APIs via background script
 * @returns {Promise<Object>} Capabilities object
 */
export async function checkAIAvailability() {
  const capabilities = {
    promptAPI: false,
    summarizationAPI: false,
    error: null,
  };

  try {
    const response = await chrome.runtime.sendMessage({ action: "checkAI" });

    if (response.available) {
      capabilities.promptAPI = response.ready;

      if (response.status === "after-download") {
        capabilities.error = "AI model is downloading... please wait";
      } else if (response.status === "no") {
        capabilities.error = "AI not available on this device";
      }
    } else {
      capabilities.error = response.error || "Gemini API not configured";
    }
  } catch (error) {
    capabilities.error = error.message;
  }

  return capabilities;
}

/**
 * Generate definition for a word using Gemini AI via background script
 * @param {string} word - Word to define
 * @returns {Promise<Object|null>} Definition object or null
 */
export async function generateDefinition(word) {
  try {
    const response = await chrome.runtime.sendMessage({
      action: "generateDefinition",
      word: word,
    });

    if (response.success) {
      return response.definition;
    } else {
      return null;
    }
  } catch (error) {
    return null;
  }
}

/**
 * Generate example sentences for a word via background script
 * @param {string} word - Word to create examples for
 * @param {number} count - Number of examples to generate
 * @returns {Promise<Array>} Array of example sentences
 */
export async function generateExamples(word, count = 3) {
  try {
    const response = await chrome.runtime.sendMessage({
      action: "generateExamples",
      word: word,
      count: count,
    });

    if (response.success) {
      return response.examples;
    } else {
      return [];
    }
  } catch (error) {
    return [];
  }
}

/**
 * Get word difficulty assessment from AI via background script
 * @param {string} word - Word to assess
 * @returns {Promise<string>} Difficulty level: 'easy', 'medium', 'hard'
 */
export async function assessWordDifficulty(word) {
  try {
    const response = await chrome.runtime.sendMessage({
      action: "assessWordDifficulty",
      word: word,
    });

    if (response.success) {
      return response.difficulty;
    } else {
      // Simple fallback based on word length
      if (word.length <= 4) return "easy";
      if (word.length <= 8) return "medium";
      return "hard";
    }
  } catch (error) {
    // Simple fallback based on word length
    if (word.length <= 4) return "easy";
    if (word.length <= 8) return "medium";
    return "hard";
  }
}

/**
 * Generate a quiz question for a word via background script
 * @param {string} word - Target word
 * @param {string} definition - Word definition
 * @returns {Promise<Object|null>} Quiz question object
 */
export async function generateQuizQuestion(word, definition) {
  try {
    const response = await chrome.runtime.sendMessage({
      action: "generateQuizQuestion",
      word: word,
      definition: definition,
    });

    if (response.success) {
      return response.quiz;
    } else {
      return null;
    }
  } catch (error) {
    return null;
  }
}

/**
 * Test AI functionality with a sample word
 * @returns {Promise<Object>} Test results
 */
export async function testAI() {
  const capabilities = await checkAIAvailability();

  const results = {
    capabilities,
    tests: {},
  };

  if (capabilities.promptAPI) {
    try {
      const definition = await generateDefinition("serendipity");
      results.tests.definition = {
        success: true,
        result: definition,
      };
    } catch (error) {
      results.tests.definition = {
        success: false,
        error: error.message,
      };
    }

    try {
      const examples = await generateExamples("adventure", 2);
      results.tests.examples = {
        success: true,
        result: examples,
      };
    } catch (error) {
      results.tests.examples = {
        success: false,
        error: error.message,
      };
    }
  }

  return results;
}

/**
 * Enhanced word processing with AI
 * @param {string} word - Word to process
 * @returns {Promise<Object>} Enhanced word data
 */
export async function enhanceWordWithAI(word) {
  const enhanced = {
    word,
    definition: "",
    examples: [],
    difficulty: "medium",
    partOfSpeech: "",
    aiGenerated: false,
  };

  try {
    const capabilities = await checkAIAvailability();

    if (!capabilities.promptAPI) {
      return enhanced;
    }

    // Generate definition
    const definitionData = await generateDefinition(word);
    if (definitionData) {
      enhanced.definition = definitionData.definition;
      enhanced.partOfSpeech = definitionData.partOfSpeech;
      enhanced.aiGenerated = true;
    }

    // Generate examples
    const examples = await generateExamples(word, 2);
    if (examples.length > 0) {
      enhanced.examples = examples;
    }

    // Assess difficulty
    const difficulty = await assessWordDifficulty(word);
    enhanced.difficulty = difficulty;
  } catch (error) {
    // Silent error handling
  }

  return enhanced;
}
