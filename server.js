require("dotenv").config();
const express = require("express");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

const PROVIDERS = {
  openai: { key: "OPENAI_API_KEY", url: "https://api.openai.com/v1/chat/completions" },
  openrouter: { key: "OPENROUTER_API_KEY", url: "https://openrouter.ai/api/v1/chat/completions" },
  anthropic: { key: "ANTHROPIC_API_KEY" },
  gemini: { key: "GEMINI_API_KEY" }
};

app.get("/api/status", (_req, res) => {
  res.json({
    ok: true,
    providers: Object.fromEntries(
      Object.entries(PROVIDERS).map(([name, cfg]) => [name, Boolean(process.env[cfg.key])])
    )
  });
});

function safeMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("Send at least one message.");
  }
  return messages.slice(-30).map((m) => {
    if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string") {
      throw new Error("Invalid message format.");
    }
    return { role: m.role, content: m.content.slice(0, 20000) };
  });
}

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.error?.message || data.message || response.statusText;
    throw new Error("Provider error (" + response.status + "): " + detail);
  }
  return data;
}

async function chatOpenAI(provider, model, messages) {
  const cfg = PROVIDERS[provider];
  const key = process.env[cfg.key];
  if (!key) throw new Error("Missing " + cfg.key + " in server .env");
  const response = await fetch(cfg.url, {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + key,
      "Content-Type": "application/json",
      ...(provider === "openrouter" ? { "HTTP-Referer": process.env.APP_URL || "http://localhost:" + PORT, "X-Title": "NOVA AI" } : {})
    },
    body: JSON.stringify({ model, messages, temperature: 0.7 })
  });
  const data = await readJson(response);
  return data.choices?.[0]?.message?.content || "The provider returned an empty response.";
}

async function chatAnthropic(model, messages) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("Missing ANTHROPIC_API_KEY in server .env");
  const system = messages.filter(m => m.role === "system").map(m => m.content).join("\n");
  const conversation = messages.filter(m => m.role !== "system");
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      ...(system ? { system } : {}),
      messages: conversation
    })
  });
  const data = await readJson(response);
  return (data.content || []).filter(x => x.type === "text").map(x => x.text).join("\n") || "The provider returned an empty response.";
}

async function chatGemini(model, messages) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Missing GEMINI_API_KEY in server .env");
  const contents = messages.filter(m => m.role !== "system").map(m => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }]
  }));
  const system = messages.filter(m => m.role === "system").map(m => m.content).join("\n");
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents,
      generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
    })
  });
  const data = await readJson(response);
  return data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "The provider returned an empty response.";
}

app.post("/api/chat", async (req, res) => {
  try {
    const { model } = req.body || {};
    if (!model || !["openai", "openrouter", "anthropic", "gemini"].includes(model.provider)) {
      return res.status(400).json({ error: "Choose a supported provider model in settings." });
    }
    if (typeof model.modelId !== "string" || !model.modelId.trim() || model.modelId.length > 200) {
      return res.status(400).json({ error: "A valid model ID is required." });
    }
    const messages = safeMessages(req.body.messages);
    let reply;
    if (model.provider === "anthropic") reply = await chatAnthropic(model.modelId, messages);
    else if (model.provider === "gemini") reply = await chatGemini(model.modelId, messages);
    else reply = await chatOpenAI(model.provider, model.modelId, messages);
    res.json({ reply });
  } catch (error) {
    console.error("[NOVA]", error.message);
    res.status(500).json({ error: error.message || "Unexpected server error." });
  }
});

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("NOVA AI running on http://localhost:" + PORT);
});