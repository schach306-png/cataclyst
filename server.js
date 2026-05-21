/**
 * server.js
 * Main entry point for the Twilio-powered Wildlife Emergency Voice Agent.
 * Exposes Webhook endpoints that process active phone calls,
 * translates voice/keypad inputs, and generates TwiML speech responses.
 */

require('dotenv').config();
const express = require('express');
const twilio = require('twilio');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const rules = require('./rules');

const app = express();
const PORT = process.env.PORT || 8000;

// Twilio webhook requests are URL-encoded
app.use(express.urlencoded({ extended: false }));

// Helpers to map language codes to Twilio languages and voices
const getTwilioConfig = (lang) => {
  switch (lang) {
    case 'hi':
      return { locale: 'hi-IN', voice: 'Polly.Aditi' };
    case 'bn':
      return { locale: 'bn-IN', voice: 'Polly.Zeina' }; // Polly Zeina or standard voice
    case 'en':
    default:
      return { locale: 'en-IN', voice: 'Polly.Raveena' };
  }
};

const getLangName = (lang) => {
  if (lang === 'hi') return 'Hindi';
  if (lang === 'bn') return 'Bengali';
  return 'English';
};

/**
 * 1. Root Route
 * Renders a developer console explaining how to hook up Twilio
 */
app.get('/', (req, res) => {
  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const host = req.headers.host;
  const baseUrl = `${protocol}://${host}`;
  const hasGeminiKey = !!process.env.GEMINI_API_KEY;

  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Coexist Voice Agent Gateway</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background-color: #0f172a; color: #f8fafc; padding: 2rem; max-width: 800px; margin: 0 auto; line-height: 1.6; }
        h1 { color: #10b981; border-bottom: 2px solid #334155; padding-bottom: 0.5rem; }
        .card { background-color: #1e293b; border-radius: 12px; padding: 1.5rem; margin-bottom: 1.5rem; border: 1px solid #334155; }
        .status { display: inline-flex; align-items: center; gap: 0.5rem; font-weight: bold; background: rgba(16, 185, 129, 0.1); color: #10b981; padding: 0.25rem 0.75rem; border-radius: 20px; font-size: 0.85rem; }
        .status.inactive { background: rgba(239, 68, 68, 0.1); color: #f87171; }
        code { font-family: monospace; background: #020617; padding: 0.2rem 0.4rem; border-radius: 4px; color: #93c5fd; }
        pre { background: #020617; padding: 1rem; border-radius: 8px; overflow-x: auto; color: #93c5fd; font-family: monospace; border: 1px solid #334155; }
        ol { padding-left: 1.25rem; }
        li { margin-bottom: 0.5rem; }
      </style>
    </head>
    <body>
      <h1>Coexist Wildlife Operator Gateway</h1>
      <div class="card">
        <h3>Server Status: <span class="status">ONLINE</span></h3>
        <p>Your emergency voice agent server is up and listening. Use the details below to link it to your real phone number.</p>
        <p><strong>Gemini AI Status:</strong> 
          ${hasGeminiKey ? '<span class="status">ENABLED (Gemini 1.5 Flash)</span>' : '<span class="status inactive">LOCAL MODE (Offline Scripts Only)</span>'}
        </p>
      </div>

      <div class="card">
        <h3>🔗 Twilio Webhook Configuration</h3>
        <p>Configure your Twilio phone number to route calls to this server:</p>
        <ol>
          <li>Log in to your <strong>Twilio Console</strong>.</li>
          <li>Go to <strong>Phone Numbers</strong> &gt; <strong>Active Numbers</strong> and click your number.</li>
          <li>Scroll down to the <strong>Voice &amp; Fax</strong> section.</li>
          <li>Under <strong>A CALL COMES IN</strong>, set the dropdown to <strong>Webhook</strong>.</li>
          <li>Paste this URL in the text field:
            <br><br>
            <code>${baseUrl}/voice/incoming</code>
          </li>
          <li>Ensure the method next to it is set to <strong>HTTP POST</strong>.</li>
          <li>Click <strong>Save</strong>.</li>
        </ol>
      </div>

      <div class="card">
        <h3>📞 Incident Webhook URLs</h3>
        <ul>
          <li>Incoming Webhook: <code>POST ${baseUrl}/voice/incoming</code></li>
          <li>Language selection parsing: <code>POST ${baseUrl}/voice/language-selected</code></li>
          <li>Response generation engine: <code>POST ${baseUrl}/voice/respond</code></li>
        </ul>
      </div>
    </body>
    </html>
  `);
});

/**
 * 2. Incoming Call Webhook
 * Rings, answers, and gathers preferred language selection
 */
app.post('/voice/incoming', (req, res) => {
  const response = new twilio.twiml.VoiceResponse();

  // Create a gather object supporting speech recognition and keypad DTMF press
  const gather = response.gather({
    numDigits: '1',
    input: 'dtmf speech',
    action: '/voice/language-selected',
    timeout: 5,
    language: 'en-IN', // Defaults listening profile to Indian English
    hints: 'English, Hindi, Bengali, Bangla, हिंदी, বাংলা'
  });

  // Prompt the caller in all 3 languages
  gather.say({ language: 'en-IN', voice: 'Polly.Raveena' }, 
    "Welcome to the Wildlife Emergency Hotline. For English, press 1 or say English."
  );
  gather.say({ language: 'hi-IN', voice: 'Polly.Aditi' }, 
    "वन्यजीव आपातकालीन हॉटलाइन में आपका स्वागत है। हिंदी के लिए, 2 दबाएं या हिंदी कहें।"
  );
  gather.say({ language: 'bn-IN', voice: 'Polly.Zeina' }, 
    "বন্যপ্রাণী জরুরি হটলাইনে আপনাকে স্বাগত। বাংলায় কথা বলতে, 3 টিপুন বা বাংলা বলুন।"
  );

  // If gather times out or user stays silent, loop the menu
  response.redirect('/voice/incoming');

  res.type('text/xml');
  res.send(response.toString());
});

/**
 * 3. Language Confirmation Webhook
 * Processes the DTMF digit or Speech Result to confirm the language selection
 */
app.post('/voice/language-selected', (req, res) => {
  const response = new twilio.twiml.VoiceResponse();
  const digits = req.body.Digits;
  const speech = req.body.SpeechResult ? req.body.SpeechResult.toLowerCase() : '';

  let selectedLang = null;

  // Process Dialpad key input
  if (digits === '1') selectedLang = 'en';
  else if (digits === '2') selectedLang = 'hi';
  else if (digits === '3') selectedLang = 'bn';
  // Process Spoken Speech recognition input
  else if (speech.includes('english') || speech.includes('one') || speech.includes('1')) {
    selectedLang = 'en';
  } else if (speech.includes('hindi') || speech.includes('हिंदी') || speech.includes('two') || speech.includes('2')) {
    selectedLang = 'hi';
  } else if (speech.includes('bengali') || speech.includes('bangla') || speech.includes('বাংলা') || speech.includes('three') || speech.includes('3')) {
    selectedLang = 'bn';
  }

  // Fallback if language is unrecognized
  if (!selectedLang) {
    response.say({ language: 'en-IN', voice: 'Polly.Raveena' }, "Option not recognized. Let's try again.");
    response.redirect('/voice/incoming');
  } else {
    // Redirect to greeting route with language parameter
    response.redirect(`/voice/greeting?lang=${selectedLang}`);
  }

  res.type('text/xml');
  res.send(response.toString());
});

/**
 * 4. Welcome Greeting Webhook
 * Reassures the caller that officials are on their way, and requests incident details
 */
app.get('/voice/greeting', (req, res) => {
  // Support POST requests forwarded as GET from Twilio redirect
  handleGreeting(req, res);
});
app.post('/voice/greeting', (req, res) => {
  handleGreeting(req, res);
});

function handleGreeting(req, res) {
  const response = new twilio.twiml.VoiceResponse();
  const lang = req.query.lang || 'en';
  const config = getTwilioConfig(lang);

  const welcomeText = rules[lang].welcome;

  // Gather details verbally
  const gather = response.gather({
    input: 'speech',
    action: `/voice/respond?lang=${lang}`,
    timeout: 6,
    language: config.locale
  });
  gather.say({ language: config.locale, voice: config.voice }, welcomeText);

  // If silent, route to fallback
  response.redirect(`/voice/fallback?lang=${lang}`);

  res.type('text/xml');
  res.send(response.toString());
}

/**
 * 5. Main Conversation Response Webhook
 * Processes what the user said and generates the AI voice instruction
 */
app.post('/voice/respond', async (req, res) => {
  const response = new twilio.twiml.VoiceResponse();
  const lang = req.query.lang || 'en';
  const userSpeech = req.body.SpeechResult;
  const config = getTwilioConfig(lang);

  if (!userSpeech || userSpeech.trim() === '') {
    response.redirect(`/voice/fallback?lang=${lang}`);
    res.type('text/xml');
    res.send(response.toString());
    return;
  }

  console.log(`[User Speech - ${lang}]: ${userSpeech}`);

  let aiReply = '';
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      // Initialize Gemini SDK
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

      const langName = getLangName(lang);
      const systemDirective = `You are a real-time Emergency Wildlife Voice Operator representing 'Coexist Rescue Center'.
Taking an urgent emergency phone call from a caller experiencing a wildlife threat.
The caller's preferred language is ${langName}. You MUST respond exclusively in ${langName}. Do not speak in English unless the language is English.
Reassure them that forest department emergency units and rescue vehicles have already been dispatched and are on their way.
Offer short, precise, life-saving survival instructions (maximum 2 sentences, 40 words) based on the animal (e.g. elephant, leopard, tiger, snake, bear). Keep responses brief so it sounds natural when synthesized.
Do NOT use formatting like bullet points or bold asterisks. Return plain, spoken conversational text.
User query: "${userSpeech}"`;

      const result = await model.generateContent(systemDirective);
      aiReply = result.response.text().trim();
    } catch (err) {
      console.error('Gemini API Error:', err.message);
      aiReply = getLocalRuleResponse(userSpeech, lang);
    }
  } else {
    // API key not configured, run local matching engine
    aiReply = getLocalRuleResponse(userSpeech, lang);
  }

  console.log(`[AI Response - ${lang}]: ${aiReply}`);

  // Play response to user and gather their next answer to continue the loop
  const gather = response.gather({
    input: 'speech',
    action: `/voice/respond?lang=${lang}`,
    timeout: 6,
    language: config.locale
  });
  gather.say({ language: config.locale, voice: config.voice }, aiReply);

  // If user goes silent
  response.redirect(`/voice/fallback?lang=${lang}`);

  res.type('text/xml');
  res.send(response.toString());
});

/**
 * 6. Fallback Webhook (Silence Timeout)
 * Re-prompts the caller if they stay silent
 */
app.get('/voice/fallback', (req, res) => {
  handleFallback(req, res);
});
app.post('/voice/fallback', (req, res) => {
  handleFallback(req, res);
});

function handleFallback(req, res) {
  const response = new twilio.twiml.VoiceResponse();
  const lang = req.query.lang || 'en';
  const config = getTwilioConfig(lang);

  const fallbackText = lang === 'hi' ? 
    "क्या आप वहां हैं? कृपया सुरक्षित रहें। जब आप सुरक्षित महसूस करें, तो मुझसे बात करें।" :
    lang === 'bn' ? 
    "আপনি কি ওখানে আছেন? দয়া করে নিরাপদ স্থানে থাকুন। নিরাপদ বোধ করলে আমার সাথে কথা বলুন।" :
    "Are you still there? Please remain in a secure location. Speak to me when it is safe.";

  const gather = response.gather({
    input: 'speech',
    action: `/voice/respond?lang=${lang}`,
    timeout: 6,
    language: config.locale
  });
  gather.say({ language: config.locale, voice: config.voice }, fallbackText);

  // Loop back if still silent
  response.redirect(`/voice/fallback?lang=${lang}`);

  res.type('text/xml');
  res.send(response.toString());
}

/**
 * Helper to match local safety script keywords if Gemini is inactive
 */
function getLocalRuleResponse(text, lang) {
  const raw = text.toLowerCase();
  const scripts = rules[lang];

  // Elephant
  if (raw.match(/(elephant|elephants|हाथी|হাতি)/)) {
    return scripts.elephant;
  }
  // Leopard/Tiger
  else if (raw.match(/(leopard|leopards|tiger|tigers|तेंदुआ|तेदुआ|चीता|बाघ|বাঘ|চিতা)/)) {
    return scripts.leopard;
  }
  // Snake
  else if (raw.match(/(snake|snakes|cobra|सांप|साँप|সাপ)/)) {
    return scripts.snake;
  }
  // Bear
  else if (raw.match(/(bear|bears|भालू|ভালুক)/)) {
    return scripts.bear;
  }
  
  // General reassurance fallback
  return scripts.reassure;
}

// Start Server
app.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(`  COEXIST WILDLIFE EMERGENCY SERVER LISTENING      `);
  console.log(`  Local URL: http://localhost:${PORT}               `);
  console.log(`===================================================`);
});
