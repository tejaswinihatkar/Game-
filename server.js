import express from 'express';
import cors from 'cors';
import { generateText } from 'ai';
import { google } from '@ai-sdk/google';
import dotenv from 'dotenv';
import { resolve } from 'path';

// Load environment variables from the root directory
dotenv.config({ path: resolve(process.cwd(), '.env') });

const app = express();
app.use(cors());
app.use(express.json());

app.post('/api/ai-turn', async (req, res) => {
  try {
    const { boardState, difficulty } = req.body;

    // Build the prompt based on what the AI currently "sees"
    let systemPrompt = `You are playing a game of Fruit Match Mania against a human. 
Your goal is to pick two cards to flip over to find a matching pair of fruits.
The board has cards numbered from 0 to ${boardState.totalCards - 1}.
Here is your memory so far (cards that have been revealed at some point):
${JSON.stringify(boardState.memory)}

Here are the cards that are ALREADY matched and removed from play (DO NOT PICK THESE):
${JSON.stringify(boardState.matchedCards)}

Respond ONLY with a JSON array of two numbers representing the indices of the cards you want to flip. 
Example response: [2, 5]`;

    // Adjust AI behavior based on difficulty
    if (difficulty === 'easy') {
      systemPrompt += `\nBecause you are playing on 'easy' mode, you are very forgetful. 
      You should ignore your memory 70% of the time and just pick two random valid, unmatched cards.`;
    } else if (difficulty === 'medium') {
      systemPrompt += `\nBecause you are playing on 'medium' mode, you try to use your memory if you see a pair, but if you don't confidently know a pair, you guess a random unseen card and pair it with a card you HAVE seen.`;
    } else if (difficulty === 'hard') {
      systemPrompt += `\nBecause you are playing on 'hard' mode, you have perfect memory. If any two cards in your memory match, you MUST pick them. If you don't know a pair, you must strategically pick two completely unseen cards to gather more information.`;
    }

    const { text } = await generateText({
      model: google('gemini-2.5-pro'),
      prompt: systemPrompt,
    });

    try {
      // The AI should return something like "[1, 4]"
      // Sometimes it wraps it in markdown like ```json\n[1, 4]\n```
      const cleanedText = text.replace(/```json/g, '').replace(/```/g, '').trim();
      const choices = JSON.parse(cleanedText);
      res.json({ choices });
    } catch (parseError) {
      console.error("Failed to parse AI response:", text);
      // Fallback: pick two random valid cards if AI hallucinates
      res.status(500).json({ error: "AI gave invalid response" });
    }

  } catch (error) {
    console.error("AI API Error:", error);
    res.status(500).json({ error: 'Failed to generate AI move' });
  }
});

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`AI Backend running on http://localhost:${PORT}`);
});
