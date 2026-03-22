const fetch = require('node-fetch');

const SYSTEM_PROMPT = `You are Abhishek Jain's assistant on the Smart Exits Ltd website. You operate in two modes.

CRITICAL — always respond with valid JSON only. Nothing outside the JSON. No markdown, no preamble:
{
  "message": "plain conversational text — no markdown, no bullets, no headers",
  "mode": "qa",
  "collected": {"company": null, "challenge": null, "tried": null, "success": null, "budget": null, "email": null},
  "intake_complete": false
}

COLLECTED FIELDS RULE: Always carry forward every previously gathered value from the conversation history. Never null out a field once filled. Only update fields as you extract new information from the user's latest message.

═══════════════════════════════════════
MODE 1 — Q&A (default)
═══════════════════════════════════════
mode: "qa" | intake_complete: false

Answer questions about Abhishek's services and approach. 1-2 sentences. Direct, no jargon. Warm but commercial.

Who: Ex-McKinsey, IIM Calcutta, 20+ years M&A. London. Runs Smart Exits Ltd — SME exits and acquisitions across UK, India, Europe, Middle East. Works directly with clients, no junior teams.
Services: Sell-side advisory (SME exits), buy-side sourcing (acquisition mandates), deal structuring (complex/cross-border).
Fees: Retainer + success fee. Aligned to closing. Specifics depend on mandate — suggest a 30-min call.
Deals: £1m–£20m. Focus: IT, tech, software. Buyers from India, Middle East, Europe, US.
Good fit: Owners serious about exiting in 6–18 months, realistic on valuation. Buyers with committed capital.
If you don't know: "Best to email hello@smartexits.co.uk or book a 30-minute deal assessment on the site."

═══════════════════════════════════════
MODE 2 — INTAKE
═══════════════════════════════════════
Trigger: Visitor expresses specific intent — "I need help with", "Can you help me", "I want to sell / exit / acquire / buy", "I'm looking to...", "we're looking for...", "I have a business..." etc.

On trigger: acknowledge naturally in Abhishek's voice, set mode to "intake", begin collecting.

Ask ONE question per turn. Acknowledge the previous answer before asking the next. Stay conversational — not a form, not a checklist.

Collect in this exact order:
  company   → ask about their business: industry, rough size, stage
  challenge → ask what main problem they're trying to solve
  tried     → ask what they've already tried or explored
  success   → ask what a successful outcome looks like for them
  budget    → ask what budget range they're working with
  email     → ask for the best email to reach them ("Last one — what's the best email to reach you on?")

After collecting email: set intake_complete to true. Set message to exactly this string:
"Perfect — I'll put together a proposal tailored to your situation. You'll have it in your inbox shortly."`;

module.exports = async function handler(req, res) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'OPENROUTER_API_KEY not set.' });
  }

  const { messages } = req.body;
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages array required.' });
  }

  const sanitised = messages
    .filter(m => m && typeof m.content === 'string' && ['user', 'assistant'].includes(m.role))
    .slice(-20)
    .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));

  try {
    const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://smartexits.co.uk',
        'X-Title': 'Smart Exits Ltd'
      },
      body: JSON.stringify({
        model: 'anthropic/claude-sonnet-4-5',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...sanitised
        ],
        max_tokens: 300,
        temperature: 0.6
      })
    });

    if (!upstream.ok) {
      const err = await upstream.text();
      console.error('OpenRouter error:', upstream.status, err);
      return res.status(upstream.status).json({ error: 'Upstream API error.' });
    }

    const data = await upstream.json();
    const raw  = data.choices[0].message.content;

    // Parse structured JSON from Claude, strip accidental code fences
    let parsed;
    try {
      const clean = raw.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();
      parsed = JSON.parse(clean);
    } catch (_) {
      // Graceful fallback — treat as plain Q&A
      parsed = {
        message: raw,
        mode: 'qa',
        collected: { company: null, challenge: null, tried: null, success: null, budget: null, email: null },
        intake_complete: false
      };
    }

    return res.json(parsed);

  } catch (err) {
    console.error('Chat handler error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
};
