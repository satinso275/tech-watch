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

// DISCUSSION AVEC GEMINI

app.post("/api/ask", async (req, res) => {
  try {
    const question = req.body.question;

    const history = Array.isArray(req.body.history)
      ? req.body.history.slice(-12)
      : [];

    const memory = Array.isArray(req.body.memory)
      ? req.body.memory.slice(0, 30)
      : [];

    const key = process.env.GEMINI_API_KEY;

    if (!key) {
      return res.status(500).json({
        error: "Clé Gemini manquante"
      });
    }

    if (!question || typeof question !== "string") {
      return res.status(400).json({
        error: "Question invalide"
      });
    }

    const contents = [];

    for (const message of history) {
      if (
        message &&
        ["user", "model"].includes(message.role) &&
        typeof message.text === "string"
      ) {
        contents.push({
          role: message.role,
          parts: [{ text: message.text.slice(0, 3000) }]
        });
      }
    }

    contents.push({
      role: "user",
      parts: [{ text: question }]
    });

    const savedMemory = memory
      .filter(item => typeof item === "string")
      .map(item => item.slice(0, 500))
      .join("\n");

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + key,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text:
                "Tu es ZEN, l'assistant intelligent de TECH WATCH. " +
                "Tu réponds en français, clairement et utilement. " +
                "Tu tiens compte de l'historique et des souvenirs importants. " +
                "Voici les souvenirs enregistrés :\n" +
                (savedMemory || "Aucun souvenir enregistré.")
            }]
          },
          contents
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(500).json({
        error: data.error?.message || "Erreur Gemini"
      });
    }

    const answer =
      data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!answer) {
      throw new Error("Gemini n'a pas envoyé de réponse.");
    }

    res.json({ answer });

  } catch (error) {
    res.status(500).json({
      error: error.message
    });
  }
});

// GENERATION D'IMAGES AVEC CLOUDFLARE

app.post("/api/image", async (req, res) => {
  try {
    const prompt = req.body.prompt;

    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    if (!accountId || !apiToken) {
      return res.status(503).json({
        error: "Le générateur d'images n'est pas encore configuré."
      });
    }

    if (
      typeof prompt !== "string" ||
      !prompt.trim() ||
      prompt.length > 2048
    ) {
      return res.status(400).json({
        error: "Description invalide. Maximum 2048 caractères."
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
      const message =
        data.errors?.[0]?.message ||
        "Le service de génération d'images a rencontré une erreur.";

      return res.status(502).json({
        error: message
      });
    }

    const imageData = data.result?.image || data.image;

    if (!imageData) {
      throw new Error("Aucune image n'a été reçue.");
    }

    const image =
      imageData.startsWith("data:")
        ? imageData
        : `data:image/jpeg;base64,${imageData}`;

    res.json({ image });

  } catch (error) {
    res.status(500).json({
      error: error.message
    });
  }
});

app.listen(process.env.PORT || 3000);
