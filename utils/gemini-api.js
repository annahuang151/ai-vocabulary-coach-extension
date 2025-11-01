const GEMINI_API_BASE =
  "https://generativelanguage.googleapis.com/v1beta/models";
const MODEL_NAME = "gemini-2.5-flash";

async function getApiKey() {
  try {
    const result = await chrome.storage.sync.get(["geminiApiKey"]);
    return result.geminiApiKey || null;
  } catch (error) {
    return null;
  }
}

async function setApiKey(apiKey) {
  try {
    await chrome.storage.sync.set({ geminiApiKey: apiKey });
    return true;
  } catch (error) {
    return false;
  }
}

async function callGeminiAPI(prompt, temperature = 0.3) {
  const apiKey = await getApiKey();
  
  if (!apiKey) {
    throw new Error("Gemini API key not configured. Please set your API key in the extension settings.");
  }
  
  const url = `${GEMINI_API_BASE}/${MODEL_NAME}:generateContent?key=${apiKey}`;

  const requestBody = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: temperature,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 1024,
    },
  };



  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(
      `Gemini API error: ${errorData.error?.message || response.statusText}`
    );
  }

  const data = await response.json();
  const candidate = data.candidates?.[0];

  if (!candidate) {
    throw new Error("No candidates in API response");
  }

  if (!candidate.content) {
    throw new Error("No content in candidate");
  }

  let text = null;

  // Try different possible response structures
  if (candidate.content.parts?.[0]?.text) {
    text = candidate.content.parts[0].text;
  } else if (candidate.content.text) {
    text = candidate.content.text;
  } else if (typeof candidate.content === "string") {
    text = candidate.content;
  } else if (candidate.text) {
    text = candidate.text;
  } else if (typeof candidate === "string") {
    text = candidate;
  }

  if (!text) {
    throw new Error("No text content found in API response");
  }

  return text;
}

async function isApiKeyConfigured() {
  const apiKey = await getApiKey();
  return !!apiKey;
}

export { callGeminiAPI, getApiKey, setApiKey, isApiKeyConfigured };
