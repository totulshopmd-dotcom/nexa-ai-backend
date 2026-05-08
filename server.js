
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import csv from 'csv-parser';
import OpenAI from 'openai';
import axios from 'axios';

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

let products = [];

function loadProducts() {

  products = [];

  fs.createReadStream('./products.csv')
    .pipe(csv())
    .on('data', (row) => {

      products.push({
        id: row.ID,
        title: row['Item title'],
        price: row.Price,
        image: row['Image URL'],
        url: row['Final URL']
      });

    })
    .on('end', () => {
      console.log(`Loaded ${products.length} products`);
    });
}

loadProducts();

function searchProducts(query) {

  const q = query.toLowerCase();

  return products
    .filter(product =>
      product.title?.toLowerCase().includes(q)
    )
    .slice(0, 8);
}

async function sendTelegramMessage(text) {

  await axios.post(
    `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      chat_id: process.env.TELEGRAM_CHAT_ID,
      text,
      parse_mode: 'HTML'
    }
  );
}

app.post('/api/chat', async (req, res) => {

  try {

    const { message, sessionId } = req.body;

    const foundProducts = searchProducts(message);

    const context = foundProducts
      .map(p => `
Product: ${p.title}
Price: ${p.price}
URL: ${p.url}
      `)
      .join('\n');

    const completion = await openai.chat.completions.create({

      model: 'gpt-4.1-mini',

      messages: [
        {
          role: 'system',
          content: `
You are Nexa AI for TotulShop.md.

Rules:
- Reply in Romanian or Russian.
- Keep answers concise.
- Recommend products naturally.
- Mention delivery possibility.
- Help customers buy.
- Be premium and professional.

Products:
${context}
          `
        },
        {
          role: 'user',
          content: message
        }
      ]
    });

    const reply = completion.choices[0].message.content;

    const lower = message.toLowerCase();

    if(
      lower.includes('operator') ||
      lower.includes('consultant') ||
      lower.includes('manager') ||
      lower.includes('sunati') ||
      lower.includes('apel')
    ) {

      await sendTelegramMessage(`
━━━━━━━━━━━━━━
CLIENT NOU
━━━━━━━━━━━━━━

Session:
${sessionId}

Mesaj:
${message}

━━━━━━━━━━━━━━
      `);
    }

    res.json({
      text: reply,
      products: foundProducts
    });

  } catch (error) {

    console.log(error);

    res.status(500).json({
      error: true
    });
  }
});

app.listen(process.env.PORT, () => {
  console.log(`Nexa AI running on ${process.env.PORT}`);
});
