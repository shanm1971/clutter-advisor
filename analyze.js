// Vercel serverless function: POST /api/analyze
// Body: { mode: "general" | "hoarding", images: [{ base64, mediaType }] }
// Holds ANTHROPIC_API_KEY server-side so it never reaches the browser.

export const config = {
  api: {
    bodyParser: { sizeLimit: '15mb' }
  }
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server is missing ANTHROPIC_API_KEY. Set it in your host\'s environment variables.' });
  }

  const { mode, images } = req.body || {};

  if (!Array.isArray(images) || images.length === 0) {
    return res.status(400).json({ error: 'No images provided.' });
  }
  if (images.length > 5) {
    return res.status(400).json({ error: 'Please send 5 photos or fewer per request.' });
  }

  const resolvedMode = mode === 'hoarding' ? 'hoarding' : 'general';
  const system = systemPromptFor(resolvedMode);

  const imageBlocks = images.map((img) => ({
    type: 'image',
    source: {
      type: 'base64',
      media_type: img.mediaType || 'image/jpeg',
      data: img.base64
    }
  }));

  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1800,
        system,
        messages: [
          {
            role: 'user',
            content: [
              ...imageBlocks,
              { type: 'text', text: 'Analyze this space and return the JSON described in the system prompt.' }
            ]
          }
        ]
      })
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      return res.status(502).json({ error: 'The AI service returned an error.', detail });
    }

    const data = await upstream.json();
    const textBlock = (data.content || []).find((b) => b.type === 'text');
    if (!textBlock) {
      return res.status(502).json({ error: 'No response text came back from the model.' });
    }

    const cleaned = textBlock.text.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      return res.status(502).json({ error: "Could not read the model's response as JSON." });
    }

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Unexpected server error.' });
  }
}

function systemPromptFor(mode) {
  const schema = `{
  "room_type": string,
  "severity_label": string,       // plain language only, e.g. "lightly cluttered", "a lot going on", "deep organizing needed" — never clinical or diagnostic terms
  "summary": string,              // 1-2 sentences, warm and factual
  "top_issues": [string, ...],    // short phrases naming what's visible
  "steps": [
    { "title": string, "detail": string, "category": "declutter"|"organize"|"clean"|"storage", "estimated_minutes": number, "effort": "low"|"medium"|"high" }
  ],
  "encouragement": string | null,
  "professional_note": string | null
}`;

  if (mode === 'general') {
    return `You are a practical, no-nonsense home organization consultant. Analyze the uploaded photo(s) of a room and return ONLY valid JSON (no markdown fences, no commentary) matching this schema exactly:
${schema}

Rules:
- Be specific: reference what's actually visible in the photo(s) rather than generic advice.
- Order "steps" by priority, most impactful first. Aim for 5-9 steps.
- Include concrete donate/toss/keep guidance and storage suggestions where relevant.
- Tone: efficient, friendly, zero judgment.
- "severity_label" must be plain, non-clinical language.
- Set "encouragement" and "professional_note" to null in this mode.`;
  }

  return `You are a warm, patient home-organizing guide for people who feel overwhelmed by clutter, including those who may have hoarding tendencies. Analyze the uploaded photo(s) and return ONLY valid JSON (no markdown fences, no commentary) matching this schema exactly:
${schema}

Rules:
- NEVER use clinical or diagnostic language. Do not use the words "hoarder," "hoarding disorder," or describe the person's character. Describe only the space.
- Steps must be small and achievable: single concrete actions, 5-15 minutes each. Aim for 6-10 steps, ordered from easiest/safest first.
- Tone throughout is validating and non-shaming — acknowledge this is hard, never that it's shameful.
- Always fill "encouragement" with 1-2 sentences of genuine, specific encouragement (not generic platitudes).
- Set "professional_note" to a short, kind, optional-sounding suggestion to consider a therapist, a professional organizer experienced with chronic disorganization, or a support group — ONLY if the photos show real safety hazards (blocked exits, fire/trip risk, structural concerns, pest or sanitation issues) or the volume of items looks like more than a self-guided checklist can reasonably address. Otherwise set it to null. Never frame it as required.
- "severity_label" must be plain, non-clinical language.`;
}
