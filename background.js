import {
  initializeStorage,
  getWords,
  saveWord as saveWordToStorage,
  updateWord,
} from "./utils/storage.js";
import { callGeminiAPI, isApiKeyConfigured } from "./utils/gemini-api.js";

chrome.runtime.onInstalled.addListener(async () => {
  try {
    await initializeStorage();
  } catch (e) {
    // Silent error handling
  }

  try {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: "addToVocabulary",
        title: 'Add "%s" to Vocabulary',
        contexts: ["selection"],
      });
    });
  } catch (e) {
    // Silent error handling
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "addToVocabulary" && info.selectionText) {
    const word = info.selectionText.trim();
    if (tab && tab.id != null) {
      chrome.tabs.sendMessage(tab.id, {
        action: "addWord",
        word,
      });
    }
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  (async () => {
    if (request.action === "saveWord") {
      const { word, context } = request;
      const url = context?.url || "";
      const title = context?.title || "";

      try {
        const all = await getWords();
        const exists = all.some(
          (item) =>
            item.word?.toLowerCase() === word.toLowerCase() &&
            (item.sourceUrl || item.url || "") === url
        );

        if (exists) {
          sendResponse({ ok: true, deduped: true });
          return;
        }

        let definition = "";
        let definitionChinese = "";
        
        // Check if API key is configured first
        const apiKeyConfigured = await isApiKeyConfigured();
        
        if (!apiKeyConfigured) {
          definition = `Word: "${word}". Please configure your Gemini API key in settings to generate definitions.`;
          definitionChinese = `單字：「${word}」。請在設定中配置您的 Gemini API 金鑰以生成定義。`;
        } else {
          // Try to generate English definition
          try {
            const englishPrompt = `Define the English word "${word}" in a clear, concise way. Provide only the definition in 1-2 sentences. Do not include examples or additional information.`;
            definition = await callGeminiAPI(englishPrompt, 0.3);
            definition = definition.trim().replace(/^["']|["']$/g, '');
            
            // If English definition was successful, generate Chinese translation
            if (definition && !definition.includes("API error")) {
              try {
                // Simplified Chinese translation prompt
                const chinesePrompt = `請將以下英文定義翻譯成繁體中文：

英文單字：${word}
英文定義：${definition}

請提供準確且自然的繁體中文翻譯，只需要翻譯內容，不要其他說明。`;
                
                definitionChinese = await callGeminiAPI(chinesePrompt, 0.2);
                definitionChinese = definitionChinese.trim().replace(/^["']|["']$/g, '');
                
                // Validate the translation
                if (!definitionChinese || definitionChinese.length < 3) {
                  throw new Error("Translation too short or empty");
                }
                
              } catch (chineseError) {
                // If Chinese translation fails, try a simpler approach
                try {
                  const simplePrompt = `Translate to Chinese: ${definition}`;
                  definitionChinese = await callGeminiAPI(simplePrompt, 0.1);
                  definitionChinese = definitionChinese.trim().replace(/^["']|["']$/g, '');
                } catch (secondError) {
                  // If both attempts fail, use a fallback
                  definitionChinese = `${definition} (中文翻譯將稍後生成)`;
                }
              }
            } else {
              definitionChinese = `單字：「${word}」。因英文定義生成失敗，無法生成中文翻譯。`;
            }
          } catch (error) {
            definition = `Word: "${word}". API error: ${error.message}. Please check your API key or try again later.`;
            definitionChinese = `單字：「${word}」。API 錯誤：${error.message}。請檢查您的 API 金鑰或稍後再試。`;
          }
        }

        const saved = await saveWordToStorage({
          word,
          definition: definition,
          definitionChinese: definitionChinese,
          context: title,
          sourceUrl: url,
          sourceTitle: title,
        });

        sendResponse({ ok: true, saved: true, item: saved, aiGenerated: !!definition });
        return;
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
        return;
      }
    }

    if (request.action === "checkAI") {
      try {
        const configured = await isApiKeyConfigured();
        sendResponse({ 
          available: configured, 
          status: configured ? "available" : "not-configured",
          ready: configured,
          provider: "Gemini API"
        });
      } catch (error) {
        sendResponse({ 
          available: false, 
          error: error.message 
        });
      }
      return;
    }

    if (request.action === "generateDefinition") {
      try {
        const prompt = `Define the English word "${request.word}" in a clear, concise way. Provide:
1. A simple definition (1-2 sentences)
2. Part of speech (noun, verb, adjective, etc.)
3. One example sentence using the word

Format your response as JSON with these exact keys: "definition", "partOfSpeech", "example"

Word: ${request.word}`;

        const result = await callGeminiAPI(prompt, 0.3);

        try {
          const parsed = JSON.parse(result);
          sendResponse({
            success: true,
            definition: {
              definition: parsed.definition || "",
              partOfSpeech: parsed.partOfSpeech || "",
              example: parsed.example || "",
              source: "Gemini API",
            }
          });
        } catch (parseError) {
          sendResponse({
            success: true,
            definition: {
              definition: result.trim(),
              partOfSpeech: "",
              example: "",
              source: "Gemini API",
            }
          });
        }
      } catch (error) {
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      }
      return;
    }

    if (request.action === "generateExamples") {
      try {
        const count = request.count || 3;
        const prompt = `Create ${count} different example sentences using the word "${request.word}". 
Make them varied in context and difficulty level. 
Return only the sentences, one per line, without numbering.

Word: ${request.word}`;

        const result = await callGeminiAPI(prompt, 0.5);
        const examples = result
          .split("\n")
          .map((line) => line.trim())
          .filter(
            (line) =>
              line.length > 0 && line.toLowerCase().includes(request.word.toLowerCase())
          )
          .slice(0, count);

        sendResponse({
          success: true,
          examples: examples
        });
      } catch (error) {
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      }
      return;
    }

    if (request.action === "assessWordDifficulty") {
      try {
        const prompt = `Assess the difficulty level of the English word "${request.word}" for an average English learner.
Consider factors like:
- Common usage frequency
- Syllable count
- Spelling complexity
- Meaning abstractness

Respond with only one word: "easy", "medium", or "hard"

Word: ${request.word}`;

        const result = await callGeminiAPI(prompt, 0.1);
        const difficulty = result.trim().toLowerCase();

        if (["easy", "medium", "hard"].includes(difficulty)) {
          sendResponse({
            success: true,
            difficulty: difficulty
          });
        } else {
          let fallbackDifficulty = "medium";
          if (request.word.length <= 4) fallbackDifficulty = "easy";
          else if (request.word.length <= 8) fallbackDifficulty = "medium";
          else fallbackDifficulty = "hard";
          
          sendResponse({
            success: true,
            difficulty: fallbackDifficulty
          });
        }
      } catch (error) {
        let fallbackDifficulty = "medium";
        if (request.word.length <= 4) fallbackDifficulty = "easy";
        else if (request.word.length <= 8) fallbackDifficulty = "medium";
        else fallbackDifficulty = "hard";
        
        sendResponse({
          success: true,
          difficulty: fallbackDifficulty
        });
      }
      return;
    }

    if (request.action === "generateQuizQuestion") {
      try {
        const prompt = `Create a multiple choice question to test knowledge of the word "${request.word}".
Definition: ${request.definition}

Generate:
1. A question that tests understanding of the word
2. Four answer choices (A, B, C, D) where one is correct
3. Make the incorrect options plausible but clearly wrong

Format as JSON with keys: "question", "options" (array of 4 strings), "correctIndex" (0-3)

Word: ${request.word}`;

        const result = await callGeminiAPI(prompt, 0.4);

        try {
          const parsed = JSON.parse(result);
          sendResponse({
            success: true,
            quiz: {
              question: parsed.question || "",
              options: parsed.options || [],
              correctIndex: parsed.correctIndex || 0,
              word: request.word,
            }
          });
        } catch (parseError) {
          sendResponse({
            success: false,
            error: "Failed to parse quiz question"
          });
        }
      } catch (error) {
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      }
      return;
    }

    if (request.action === "generatePracticeExercise") {
      try {
        const { exerciseType, word, userLanguage } = request;
        let temperature = 0.4;
        let prompt = "";

        switch (exerciseType) {
          case "reading":
            temperature = 0.7;
            prompt = `Create a STORY-BASED reading comprehension exercise for the word "${word.word}".

CRITICAL RULES:
1. Write a SHORT STORY (4-5 sentences) that naturally includes "${word.word}"
2. Ask about STORY EVENTS, not word meanings
3. All answers must be about WHAT HAPPENED in the story

FORBIDDEN:
- Do NOT ask "What does [word] mean?"
- Do NOT provide definition-based answer choices
- Do NOT make it a vocabulary quiz

REQUIRED STORY ELEMENTS:
- Characters doing something
- A situation or problem
- Actions and consequences
- Use "${word.word}" naturally in the story

QUESTION TYPES (choose one):
- "What did [character] do?"
- "Why did [event] happen?"
- "What was the result of [action]?"
- "How did [character] solve the problem?"

EXAMPLE:
Story: "Maria needed examples for her science project. She visited the library and found several books about animals. After reading for two hours, she discovered perfect specimens to illustrate her research. Her teacher was impressed with her thorough preparation."
Question: "How did Maria prepare for her project?"
Options: ["She visited the library and researched for hours", "She asked her teacher for help", "She copied from other students", "She used online resources only"]

Format as JSON: {"passage": "story text", "question": "story question", "options": ["option1", "option2", "option3", "option4"], "correctIndex": 0}

Word: ${word.word}`;
            break;

          case "multiple-choice":
            temperature = 0.3;
            prompt = `Create a multiple choice question for the English word "${word.word}".

IMPORTANT: Return ONLY valid JSON, no explanations or markdown.

Generate a JSON object with:
- "question": A clear question testing the word's meaning
- "options": Array of 4 answer choices where one is correct
- "correctIndex": Number (0-3) indicating the correct answer

Make incorrect options plausible but clearly wrong.

Word: ${word.word}
Definition: ${word.definition}

Return only the JSON object:`;
            break;

          case "fill-blank":
            temperature = 0.4;
            prompt = `Create a fill-in-the-blank exercise for the English word "${word.word}".

Generate:
1. A sentence with the word replaced by a blank
2. Four word choices where one is correct
3. Make the sentence contextually clear

Instructions in ${userLanguage}:
- Create a sentence that clearly indicates the missing word
- Provide plausible alternatives
- Make context helpful for understanding

Format as JSON with keys: "sentence", "options" (array), "correctIndex" (0-3)

Word: ${word.word}
Definition: ${word.definition}`;
            break;

          case "context-guess":
            temperature = 0.5;
            prompt = `Create a context guessing exercise for the English word "${word.word}".

Generate:
1. A paragraph that uses the word naturally
2. A question asking about the word's meaning in context
3. Four meaning choices where one is correct

Instructions in ${userLanguage}:
- Provide rich context clues
- Make the word's meaning deducible from context
- Test contextual understanding

Format as JSON with keys: "paragraph", "question", "options" (array), "correctIndex" (0-3)

Word: ${word.word}
Definition: ${word.definition}`;
            break;

          default:
            sendResponse({
              success: false,
              error: "Unknown exercise type",
            });
            return;
        }

        const result = await callGeminiAPI(prompt, temperature);

        try {
          let cleanedResult = result.trim();
          const jsonMatch = cleanedResult.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            cleanedResult = jsonMatch[0];
          }
          cleanedResult = cleanedResult.replace(/```json\s*/g, '').replace(/```\s*/g, '');
          
          const parsed = JSON.parse(cleanedResult);
          sendResponse({
            success: true,
            exercise: {
              type: exerciseType,
              word: word.word,
              ...parsed,
            },
          });
        } catch (parseError) {
          const fallbackExercise = createFallbackExercise(exerciseType, word);
          sendResponse({
            success: true,
            exercise: fallbackExercise,
            warning: "Used fallback exercise due to parsing error"
          });
        }
      } catch (error) {
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      }
      return;
    }

    if (request.action === "evaluateAnswer") {
      try {
        const { exercise, userAnswer, exerciseType } = request;
        const prompt = `Evaluate this vocabulary exercise answer:

Exercise Type: ${exerciseType}
Word: ${exercise.word}
User Answer: "${userAnswer}"

Please evaluate:
1. Is the answer correct?
2. Provide feedback (encouraging and constructive)
3. Give a score from 0-100
4. Suggest improvements if needed

Format as JSON with keys: "correct" (boolean), "score" (0-100), "feedback", "suggestions"`;

        const result = await callGeminiAPI(prompt, 0.2);

        try {
          const parsed = JSON.parse(result);
          sendResponse({
            success: true,
            evaluation: {
              correct: parsed.correct || false,
              score: parsed.score || 0,
              feedback: parsed.feedback || "",
              suggestions: parsed.suggestions || "",
            }
          });
        } catch (parseError) {
          sendResponse({
            success: false,
            error: "Failed to parse evaluation"
          });
        }
      } catch (error) {
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      }
      return;
    }

    if (request.action === "generatePracticeRecommendations") {
      try {
        const { userHistory, vocabulary } = request;
        const prompt = `Based on this user's vocabulary learning history, generate personalized practice recommendations:

User History: ${JSON.stringify(userHistory)}
Vocabulary Size: ${vocabulary.length} words

Analyze:
1. Learning patterns and strengths
2. Areas needing improvement
3. Recommended exercise types
4. Suggested focus words

Format as JSON with keys: "strengths" (array), "improvements" (array), "recommendedExercises" (array), "focusWords" (array)`;

        const result = await callGeminiAPI(prompt, 0.3);

        try {
          const parsed = JSON.parse(result);
          sendResponse({
            success: true,
            recommendations: {
              strengths: parsed.strengths || [],
              improvements: parsed.improvements || [],
              recommendedExercises: parsed.recommendedExercises || [],
              focusWords: parsed.focusWords || [],
            }
          });
        } catch (parseError) {
          sendResponse({
            success: false,
            error: "Failed to parse recommendations"
          });
        }
      } catch (error) {
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      }
      return;
    }

    if (request.action === "setApiKey") {
      try {
        const { apiKey } = request;
        await chrome.storage.sync.set({ geminiApiKey: apiKey });
        sendResponse({ success: true });
      } catch (error) {
        sendResponse({ success: false, error: error.message });
      }
      return;
    }

    if (request.action === "getApiKey") {
      try {
        const result = await chrome.storage.sync.get(['geminiApiKey']);
        sendResponse({ 
          success: true, 
          apiKey: result.geminiApiKey || "",
          configured: !!result.geminiApiKey
        });
      } catch (error) {
        sendResponse({ success: false, error: error.message });
      }
      return;
    }



    if (request.action === "generateChineseDefinitions") {
      try {
        const words = await getWords();
        let updatedCount = 0;
        
        for (const word of words) {
          if (word.definition && !word.definitionChinese) {
            try {
              // Use the same simplified prompt as in word saving
              const chinesePrompt = `請將以下英文定義翻譯成繁體中文：

英文單字：${word.word}
英文定義：${word.definition}

請提供準確且自然的繁體中文翻譯，只需要翻譯內容，不要其他說明。`;
              
              let definitionChinese = await callGeminiAPI(chinesePrompt, 0.2);
              definitionChinese = definitionChinese.trim().replace(/^["']|["']$/g, '');
              
              // Validate the translation
              if (!definitionChinese || definitionChinese.length < 3) {
                // Try simpler approach
                const simplePrompt = `Translate to Chinese: ${word.definition}`;
                definitionChinese = await callGeminiAPI(simplePrompt, 0.1);
                definitionChinese = definitionChinese.trim().replace(/^["']|["']$/g, '');
              }
              
              // Update the word with Chinese definition
              await updateWord(word.id, {
                definitionChinese: definitionChinese
              });
              
              updatedCount++;
            } catch (error) {
              // If translation fails, set a fallback
              try {
                await updateWord(word.id, {
                  definitionChinese: `${word.definition} (中文翻譯將稍後生成)`
                });
              } catch (updateError) {
                // Skip this word if even the fallback fails
                continue;
              }
            }
          }
        }
        
        sendResponse({ 
          success: true, 
          message: `Updated ${updatedCount} words with Chinese definitions` 
        });
      } catch (error) {
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      }
      return;
    }

    sendResponse({ ok: false, error: "Unknown action" });
  })();

  return true;
});

function createFallbackExercise(exerciseType, word) {
  const baseExercise = {
    type: exerciseType,
    word: word.word
  };

  switch (exerciseType) {
    case "multiple-choice":
      return {
        ...baseExercise,
        question: `What does the word "${word.word}" mean?`,
        options: [
          word.definition || "The correct definition",
          "An incorrect option A",
          "An incorrect option B", 
          "An incorrect option C"
        ],
        correctIndex: 0
      };

    case "fill-blank":
      return {
        ...baseExercise,
        sentence: `The _____ was very important in this context.`,
        options: [word.word, "different", "another", "various"],
        correctIndex: 0
      };

    case "reading":
      return {
        ...baseExercise,
        passage: `Here is a sentence using the word ${word.word}. ${word.definition || "This word has a specific meaning."} Understanding this word helps in comprehension.`,
        question: `What does "${word.word}" mean in this context?`,
        options: [
          word.definition || "The correct definition",
          "An incorrect meaning A",
          "An incorrect meaning B",
          "An incorrect meaning C"
        ],
        correctIndex: 0
      };

    default:
      return {
        ...baseExercise,
        question: `Practice with the word: ${word.word}`,
        options: ["Option A", "Option B", "Option C", "Option D"],
        correctIndex: 0
      };
  }
}