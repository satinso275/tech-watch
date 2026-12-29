
const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();

app.use(cors());
app.use(express.json({ limit: "100kb" }));
app.use(express.static(__dirname));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// ZEN V8 - INTELLIGENCE CONVERSATIONNELLE

app.post("/api/ask", async (req, res) => {
  try {
    const { question } = req.body;

    const history = Array.isArray(req.body.history)
      ? req.body.history.slice(-24)
      : [];

    const memory = Array.isArray(req.body.memory)
      ? req.body.memory.slice(-30)
      : [];

    const key = process.env.GEMINI_API_KEY;

    if (!key) {
      return res.status(500).json({
        error: "Clé Gemini manquante."
      });
    }

    if (
      typeof question !== "string" ||
      !question.trim() ||
      question.length > 10000
    ) {
      return res.status(400).json({
        error: "Question invalide."
      });
    }

    // CONSTRUCTION DE L'HISTORIQUE

    const contents = [];

    function addToHistory(role, text) {
      const last = contents[contents.length - 1];

      if (last && last.role === role) {
        last.parts[0].text += "\n" + text;
      } else {
        contents.push({
          role,
          parts: [{ text }]
        });
      }
    }

    for (const message of history) {
      if (
        message &&
        ["user", "model"].includes(message.role) &&
        typeof message.text === "string" &&
        message.text.trim()
      ) {
        addToHistory(
          message.role,
          message.text.slice(0, 5000)
        );
      }
    }

    addToHistory("user", question.trim());

    // MÉMOIRE DE ZEN

    const savedMemory = memory
      .filter(item => typeof item === "string")
      .map(item => item.slice(0, 500))
      .join("\n");

    // PERSONNALITÉ DE ZEN

    const instructions = `
Tu es ZEN V8, l'assistant intelligent de TECH WATCH.

TON IDENTITÉ :
- Tu t'appelles ZEN.
- Tu réponds principalement en français.
- Tu es clair, poli, naturel et utile.
- Tu es un assistant polyvalent.

TON COMPORTEMENT :
- Comprends réellement la question avant de répondre.
- Donne des réponses complètes et bien organisées.
- Ne termine pas une réponse au milieu d'une phrase.
- Ne raccourcis pas inutilement tes explications.
- Si une question comporte plusieurs parties, réponds à chacune.
- Si tu ne connais pas une information, dis-le honnêtement.
- Ne répète pas inutilement les mêmes phrases.
- Tiens compte des messages précédents.
- Ne prétends pas avoir effectué une action que tu n'as pas faite.

MÉMOIRE :
Voici les souvenirs enregistrés par l'utilisateur :
${savedMemory || "Aucun souvenir enregistré."}

Utilise ces souvenirs uniquement lorsqu'ils sont utiles à la conversation.
`;

    // APPEL GEMINI

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=" + key,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: instructions }]
          },
          contents,
          generationConfig: {
            maxOutputTokens: 8192
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error:
          data.error?.message ||
          "Erreur lors de la communication avec Gemini."
      });
    }

    const candidate = data.candidates?.[0];

    const answer = candidate?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      throw new Error(
        "ZEN n'a pas reçu de réponse exploitable."
      );
    }

    res.json({
      answer,
      finishReason: candidate.finishReason || null
    });

  } catch (error) {
    console.error("Erreur ZEN :", error);

    res.status(500).json({
      error: error.message || "Une erreur est survenue."
    });
  }
});


// GÉNÉRATION D'IMAGES CLOUDFLARE

app.post("/api/image", async (req, res) => {
  try {
    const prompt = req.body.prompt;

    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    if (!accountId || !apiToken) {
      return res.status(503).json({
        error: "Le générateur d'images n'est pas configuré."
      });
    }

    if (
      typeof prompt !== "string" ||
      !prompt.trim() ||
      prompt.length > 2048
    ) {
      return res.status(400).json({
        error: "Description invalide."
      });
    }

    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          prompt: prompt.trim(),
          steps: 4
        })
      }
    );

    const data = await response.json();

    if (!response.ok || data.success === false) {
      throw new Error(
        data.errors?.[0]?.message ||
        "Erreur du générateur d'images."
      );
    }

    const imageData = data.result?.image || data.image;

    if (!imageData) {
      throw new Error("Aucune image reçue.");
    }

    const image = imageData.startsWith("data:")
      ? imageData
      : `data:image/jpeg;base64,${imageData}`;

    res.json({ image });

  } catch (error) {
    console.error("Erreur image :", error);

    res.status(500).json({
      error: error.message
    });
  }
});


// DÉMARRAGE DU SERVEUR

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`TECH WATCH - ZEN V8 actif sur le port ${PORT}`);
});

