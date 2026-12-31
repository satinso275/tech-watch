const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();

app.set("trust proxy", 1);
app.use(cors());
app.use(express.json({ limit: "500kb" }));

// Accueil TECH WATCH
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Limitation des requêtes
const requests = new Map();

app.use("/api", (req, res, next) => {
  const ip = req.ip;
  const now = Date.now();
  const data = requests.get(ip) || { count: 0, start: now };

  if (now - data.start > 60000) {
    data.count = 0;
    data.start = now;
  }

  data.count++;
  requests.set(ip, data);

  if (data.count > 15) {
    return res.status(429).json({
      error: "Trop de demandes. Réessaie dans une minute."
    });
  }

  next();
});

// ASSISTANT ZEN
app.post("/api/ask", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "La clé Gemini est absente."
      });
    }

    const { message, history = [], memory = [] } = req.body;

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "Message invalide."
      });
    }

    const systemInstruction = `
Tu es ZEN, l'assistant intelligent de TECH WATCH.
Tu parles principalement français.
Tu es sympathique, intelligent, patient et parfois humoristique.
Tu réponds clairement et naturellement.
Tu aides l'utilisateur dans ses projets, ses questions,
ses apprentissages et ses idées.
Tu ne prétends pas avoir réalisé une action que tu n'as pas faite.
`;

    const contents = [];

    if (Array.isArray(history)) {
      history.slice(-24).forEach(item => {
        if (
          item &&
          typeof item.content === "string" &&
          ["user", "assistant"].includes(item.role)
        ) {
          contents.push({
            role: item.role === "assistant" ? "model" : "user",
            parts: [{ text: item.content.slice(0, 5000) }]
          });
        }
      });
    }

    let finalMessage = message;

    if (Array.isArray(memory) && memory.length > 0) {
      finalMessage =
        "Mémoire de ZEN : " +
        memory.slice(-100).join("\n") +
        "\n\nMessage actuel : " +
        message;
    }

    contents.push({
      role: "user",
      parts: [{ text: finalMessage }]
    });

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents,
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error("Erreur Gemini :", result);
      return res.status(response.status).json({
        error: result.error?.message || "Erreur Gemini."
      });
    }

    const answer =
      result.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

    if (!answer) {
      return res.status(500).json({
        error: "ZEN n'a pas reçu de réponse."
      });
    }

    res.json({
      answer,
      finishReason: result.candidates?.[0]?.finishReason || null
    });

  } catch (error) {
    console.error("Erreur ZEN :", error);
    res.status(500).json({
      error: "Impossible de contacter ZEN."
    });
  }
});

// GENERATION D'IMAGES
app.post("/api/image", async (req, res) => {
  try {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const token = process.env.CLOUDFLARE_API_TOKEN;

    if (!accountId || !token) {
      return res.status(500).json({
        error: "La configuration Cloudflare est incomplète."
      });
    }

    const { prompt } = req.body;

    if (!prompt || typeof prompt !== "string" || prompt.length > 2048) {
      return res.status(400).json({
        error: "Description d'image invalide."
      });
    }

    const url =
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt,
        steps: 4
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Erreur Cloudflare :", errorText);

      return res.status(response.status).json({
        error: "La génération d'image a échoué."
      });
    }

    const imageBuffer = Buffer.from(await response.arrayBuffer());

    res.json({
      image: imageBuffer.toString("base64"),
      mimeType: response.headers.get("content-type") || "image/png"
    });

  } catch (error) {
    console.error("Erreur image :", error);

    res.status(500).json({
      error: "Impossible de créer l'image."
    });
  }
});

// Démarrage du serveur
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("TECH WATCH - ZEN V8 actif sur le port " + PORT);
});
