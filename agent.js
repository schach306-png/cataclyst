/**
 * agent.js
 * Core logic for the Coexist Wildlife Voice Emergency Agent.
 * Manages SpeechRecognition, SpeechSynthesis, Web Audio Visualizer stream,
 * and the Emergency Dialog State Machine (Local & Gemini Modes).
 */

class EmergencyAgent {
  constructor(soundEffects) {
    this.soundEffects = soundEffects;
    this.state = 'IDLE'; // IDLE, RINGING, LANG_SELECT, CONNECTED, ENDED
    
    // Telemetry & State
    this.language = null; // 'en', 'hi', 'bn'
    this.animal = null;
    this.location = null;
    this.threatLevel = 'Low'; // Low, Medium, High, Critical
    this.safetyStatus = 'Unknown'; // Safe, Vulnerable, Danger, Unknown
    
    // Call controls
    this.isMuted = false;
    this.isSpeakerOn = true;
    this.timerInterval = null;
    this.callDurationSeconds = 0;
    
    // Web Speech API references
    this.recognition = null;
    this.speechSynthesis = window.speechSynthesis;
    this.currentUtterance = null;
    this.isAgentSpeaking = false;
    
    // Web Audio Microphone analyser
    this.micStream = null;
    this.audioContext = null;
    this.analyser = null;
    this.dataArray = null;
    this.visualizerInterval = null;
    
    // API configuration
    this.mode = 'local'; // 'local' or 'gemini'
    this.geminiApiKey = localStorage.getItem('gemini_api_key') || '';
    this.chatHistory = []; // Transcript list for LLM context
    
    // Dialog Script Fallbacks (Local Offline Engine)
    this.localDialogs = {
      en: {
        welcome: "Emergency teams and local forest officials have been dispatched to your area and are on their way. Please stay calm. Can you tell me what animal you see and where exactly you are?",
        elephant: "Keep a safe distance of at least 100 meters. Do not block the elephant's path. Do not take photos with flash or make loud noises, as this will agitate them. If you are outdoors, slowly move inside a sturdy building.",
        leopard: "Do not run, as running will trigger their chase instinct. Stand together if you are in a group. Make yourself look larger by raising your arms. Back away slowly while facing the animal. If you are inside, lock all doors and windows immediately.",
        snake: "Do not attempt to catch, touch, or kill the snake. Keep a distance of at least 10 feet. Watch the snake from a safe distance to see where it goes. Keep children and pets away. Rescue team will capture it safely.",
        bear: "Avoid eye contact and do not make sudden movements. Back away slowly and quietly. Speak in low, calm tones so the bear knows you are human. Do not climb trees, as bears are excellent climbers.",
        general: "Please remain in a secure indoor location. Do not approach the animal. Keep emergency lights off if it's a large animal, but keep yourself visible if moving. Help is on the way.",
        reassure: "I understand, please remain calm. The rescue team is actively tracking your location. Stay where you are and keep talking to me if it is safe."
      },
      hi: {
        welcome: "आपातकालीन टीम और स्थानीय वन अधिकारी आपके क्षेत्र के लिए रवाना हो चुके हैं और जल्द ही पहुँच रहे हैं। कृपया शांत रहें। क्या आप मुझे बता सकते हैं कि आपने कौन सा जानवर देखा है और आप अभी कहाँ हैं?",
        elephant: "हाथी से कम से कम 100 मीटर की सुरक्षित दूरी बनाए रखें। उनका रास्ता न रोकें। फ्लैश के साथ तस्वीरें न लें और शोर न मचाएं, क्योंकि इससे वे उत्तेजित हो सकते हैं। यदि आप बाहर हैं, तो धीरे-धीरे किसी पक्के मकान के अंदर चले जाएं।",
        leopard: "भागें नहीं, क्योंकि भागने से उनके हमला करने की प्रवृत्ति बढ़ जाती है। यदि आप समूह में हैं, तो एक साथ खड़े रहें। अपने हाथ उठाकर खुद को बड़ा दिखाएं। जानवर की ओर देखते हुए धीरे-धीरे पीछे हटें। यदि आप अंदर हैं, तो तुरंत सभी दरवाजे और खिड़कियां बंद कर लें।",
        snake: "सांप को पकड़ने, छूने या मारने की कोशिश न करें। कम से कम 10 फीट की दूरी बनाए रखें। सुरक्षित दूरी से सांप पर नजर रखें कि वह कहां जा रहा है। बच्चों और पालतू जानवरों को दूर रखें। अधिकारी इसे सुरक्षित रूप से पकड़ लेंगे।",
        bear: "आंखें मिलाने से बचें और अचानक कोई हलचल न करें। धीरे-धीरे और शांति से पीछे हटें। धीमी और शांत आवाज में बात करें ताकि भालू को पता चले कि आप इंसान हैं। पेड़ों पर न चढ़ें, क्योंकि भालू पेड़ पर चढ़ने में माहिर होते हैं।",
        general: "कृपया एक सुरक्षित घर के अंदर रहें। जानवर के पास न जाएं। यदि यह कोई बड़ा जानवर है, तो आपातकालीन लाइटें बंद रखें, लेकिन चलते समय खुद को सुरक्षित रखें। मदद रास्ते में है।",
        reassure: "मैं समझता हूँ, कृपया शांत रहें। बचाव दल सक्रिय रूप से आपकी लोकेशन को ट्रैक कर रहा है। जहां हैं वहीं रहें और यदि सुरक्षित हो तो मुझसे बात करते रहें।"
      },
      bn: {
        welcome: "জরুরি দল এবং স্থানীয় বন কর্মকর্তারা আপনার এলাকার উদ্দেশ্যে রওনা হয়েছেন এবং শীঘ্রই পৌঁছে যাবেন। দয়া করে শান্ত থাকুন। আপনি কি আমাকে বলতে পারেন আপনি কোন প্রাণীটি দেখছেন এবং আপনি ঠিক কোথায় আছেন?",
        elephant: "হাতি থেকে অন্তত ১০০ মিটার নিরাপদ দূরত্ব বজায় রাখুন। হাতির পথ বন্ধ করবেন না। ফ্ল্যাশ লাইট জ্বালিয়ে ছবি তুলবেন না বা জোরে শব্দ করবেন না, কারণ এতে তারা উত্তেজিত হতে পারে। যদি আপনি বাইরে থাকেন, তবে ধীরে ধীরে কোনো পাকা ঘরের ভেতরে চলে যান।",
        leopard: "পালাবেন না, কারণ পালালে তাদের আক্রমণ করার প্রবণতা বেড়ে যায়। যদি আপনারা দলে থাকেন, তবে একসাথে জড়ো হয়ে দাঁড়ান। আপনার হাত উপরে তুলে নিজেকে বড় দেখানোর চেষ্টা করুন। প্রাণীর দিকে মুখ রেখে ধীরে ধীরে পিছিয়ে যান। ঘরের ভেতরে থাকলে দরজা-জানালা বন্ধ করে নিন।",
        snake: "সাপটিকে ধরার, স্পর্শ করার বা মারার চেষ্টা করবেন না। অন্তত ১০ ফুট দূরত্ব বজায় রাখুন। নিরাপদ দূরত্ব থেকে সাপটির উপর নজর রাখুন যে সেটি কোথায় যাচ্ছে। শিশু ও পোষ্যদের দূরে রাখুন। কর্মকর্তারা এসে এটিকে উদ্ধার করবেন।",
        bear: "চোখাচোখি এড়িয়ে চলুন এবং হঠাৎ কোনো নড়াচড়া করবেন না। ধীরে ধীরে এবং শান্তভাবে পিছিয়ে যান। নিচু ও শান্ত গলায় কথা বলুন যাতে ভালুকটি বুঝতে পারে আপনি মানুষ। গাছে চড়বেন না, কারণ ভালুক গাছে চড়তে খুব পারদর্শী।",
        general: "দয়া করে ঘরের ভেতরে নিরাপদ স্থানে থাকুন। প্রাণীর কাছাকাছি যাবেন না। যদি এটি বড় কোনো প্রাণী হয়, তবে তীব্র আলো তার ওপর ফেলবেন না। সাহায্য দ্রুত পৌঁছে যাবে।",
        reassure: "আমি বুঝতে পারছি, দয়া করে শান্ত থাকুন। উদ্ধারকারী দল সক্রিয়ভাবে আপনার অবস্থান ট্র্যাক করছে। আপনি যেখানে আছেন সেখানেই থাকুন এবং নিরাপদ মনে হলে আমার সাথে কথা বলা চালিয়ে যান।"
      }
    };

    // Callback Hooks
    this.onStateChange = () => {};
    this.onTimerTick = () => {};
    this.onTranscriptAdd = () => {};
    this.onTelemetryUpdate = () => {};
    this.onAudioLevelChange = () => {};
  }

  // Set mode: 'local' or 'gemini'
  setMode(mode) {
    this.mode = mode;
  }

  // Save and set Gemini API Key
  setApiKey(key) {
    this.geminiApiKey = key;
    localStorage.setItem('gemini_api_key', key);
  }

  // Initialize Speech Recognition
  initRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn("Speech recognition not supported in this browser.");
      return false;
    }
    
    this.recognition = new SpeechRecognition();
    this.recognition.continuous = false; // Capture phrases
    this.recognition.interimResults = false;
    
    this.recognition.onstart = () => {
      this.soundEffects.playMicBeep();
      this.onTranscriptAdd('System', 'Listening...', true);
    };

    this.recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1][0].transcript;
      this.handleUserInput(result);
    };

    this.recognition.onerror = (event) => {
      console.error("Speech Recognition Error:", event.error);
      if (event.error === 'no-speech') {
        // Silent timeout: restart recognition if still connected and not speaking
        this.restartListeningIfReady();
      }
    };

    this.recognition.onend = () => {
      this.restartListeningIfReady();
    };

    return true;
  }

  /**
   * Starts microphone stream for real-time visualizer amplitude feedback.
   */
  async startMicrophoneAnalyser() {
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const source = this.audioContext.createMediaStreamSource(this.micStream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 64;
      
      const bufferLength = this.analyser.frequencyBinCount;
      this.dataArray = new Uint8Array(bufferLength);
      source.connect(this.analyser);

      this.visualizerInterval = setInterval(() => {
        if (this.analyser && !this.isMuted) {
          this.analyser.getByteFrequencyData(this.dataArray);
          // Calculate average volume level
          let total = 0;
          for (let i = 0; i < this.dataArray.length; i++) {
            total += this.dataArray[i];
          }
          const average = total / this.dataArray.length;
          
          if (this.state === 'CONNECTED' && !this.isAgentSpeaking) {
            // User speaking
            this.onAudioLevelChange(average, true);
          } else {
            this.onAudioLevelChange(0, true);
          }
        }
      }, 50);
    } catch (e) {
      console.warn("Could not access microphone for visualization:", e);
    }
  }

  stopMicrophoneAnalyser() {
    if (this.visualizerInterval) {
      clearInterval(this.visualizerInterval);
      this.visualizerInterval = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach(track => track.stop());
      this.micStream = null;
    }
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    this.analyser = null;
    this.dataArray = null;
  }

  // Change Mute state
  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      if (this.recognition) {
        this.recognition.abort();
      }
      this.onTranscriptAdd('System', 'Microphone Muted', true);
    } else {
      this.restartListeningIfReady();
      this.onTranscriptAdd('System', 'Microphone Active', true);
    }
    return this.isMuted;
  }

  // Change Speaker state
  toggleSpeaker() {
    this.isSpeakerOn = !this.isSpeakerOn;
    if (!this.isSpeakerOn) {
      this.speechSynthesis.cancel();
      this.isAgentSpeaking = false;
      this.onTranscriptAdd('System', 'Audio Output Silenced', true);
    } else {
      this.onTranscriptAdd('System', 'Audio Output Speaker Enabled', true);
    }
    return this.isSpeakerOn;
  }

  // Begin call sequence
  startCall() {
    if (this.state !== 'IDLE') return;
    
    this.soundEffects.init();
    this.state = 'RINGING';
    this.onStateChange(this.state);
    
    this.language = null;
    this.animal = null;
    this.location = null;
    this.threatLevel = 'Low';
    this.safetyStatus = 'Unknown';
    this.chatHistory = [];
    this.callDurationSeconds = 0;
    
    this.onTelemetryUpdate('language', 'Waiting...');
    this.onTelemetryUpdate('animal', 'None');
    this.onTelemetryUpdate('location', 'Tracking...');
    this.onTelemetryUpdate('threat', 'Low');
    this.onTelemetryUpdate('safety', 'Unknown');
    
    this.onTranscriptAdd('System', 'Calling emergency line...', true);
    
    // Start ring sound
    this.soundEffects.startRinging();
    
    // Simulate pickup after 2.5 seconds (representing network connection)
    setTimeout(() => {
      if (this.state === 'RINGING') {
        this.soundEffects.stopRinging();
        this.soundEffects.playConnect();
        this.connectCall();
      }
    }, 2800);
  }

  // Connected state: Prompt for language
  connectCall() {
    this.state = 'LANG_SELECT';
    this.onStateChange(this.state);
    this.onTranscriptAdd('System', 'Call Connected', true);
    
    // Start timer ticking
    this.callDurationSeconds = 0;
    this.timerInterval = setInterval(() => {
      this.callDurationSeconds++;
      const mins = String(Math.floor(this.callDurationSeconds / 60)).padStart(2, '0');
      const secs = String(this.callDurationSeconds % 60).padStart(2, '0');
      this.onTimerTick(`${mins}:${secs}`);
    }, 1000);

    // Initialize Speech systems
    this.initRecognition();
    this.startMicrophoneAnalyser();

    // Play language selection audio (TTS prompt)
    // We concatenate languages to prompt user
    const langSelectPrompt = "Welcome to the Wildlife Emergency Hotline. For English, press 1 or say English. वन्यजीव आपातकालीन हॉटलाइन में आपका स्वागत है। हिंदी के लिए, 2 दबाएं या हिंदी कहें। বন্যপ্রাণী জরুরি হটলাইনে আপনাকে স্বাগত। বাংলায় কথা বলতে, 3 টিপুন বা বাংলা বলুন।";
    
    this.speak(langSelectPrompt, 'en'); // Speak initial selector prompt in default English
  }

  // Dialpad digit entry (handles 1, 2, 3)
  pressDialpad(digit) {
    if (this.state !== 'LANG_SELECT') {
      // Just play touch tone sound in other states
      this.soundEffects.playDTMF(digit);
      return;
    }

    this.soundEffects.playDTMF(digit);
    
    if (digit === '1') {
      this.selectLanguage('en');
    } else if (digit === '2') {
      this.selectLanguage('hi');
    } else if (digit === '3') {
      this.selectLanguage('bn');
    }
  }

  // Confirms the language
  selectLanguage(lang) {
    this.language = lang;
    this.state = 'CONNECTED';
    this.onStateChange(this.state);
    
    let langName = "English";
    if (lang === 'hi') langName = "Hindi (हिंदी)";
    if (lang === 'bn') langName = "Bengali (বাংলা)";
    
    this.onTelemetryUpdate('language', langName);
    this.onTranscriptAdd('System', `Language set to ${langName}`, true);

    // Trigger greeting
    const welcomeSpeech = this.localDialogs[this.language].welcome;
    this.speak(welcomeSpeech, this.language);
  }

  // End active call
  endCall() {
    if (this.state === 'IDLE') return;

    this.speechSynthesis.cancel();
    this.isAgentSpeaking = false;
    
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch (e) {}
      this.recognition = null;
    }
    
    this.stopMicrophoneAnalyser();
    
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    
    this.soundEffects.stopRinging();
    this.soundEffects.playDisconnect();
    
    this.state = 'IDLE';
    this.onStateChange(this.state);
    this.onTranscriptAdd('System', 'Call Ended', true);
  }

  /**
   * TTS engine that speaks output text
   */
  speak(text, langCode) {
    if (!this.isSpeakerOn) {
      console.log(`Speaker Off, skipped: ${text}`);
      return;
    }

    // Stop recognition while speaking to prevent echo
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch (e) {}
    }

    this.isAgentSpeaking = true;
    this.onTranscriptAdd('Agent', text);

    const utterance = new SpeechSynthesisUtterance(text);
    
    // Choose appropriate voice
    const voices = this.speechSynthesis.getVoices();
    let matchingVoice = null;
    
    if (langCode === 'hi') {
      // Find Hindi voice
      matchingVoice = voices.find(v => v.lang.startsWith('hi'));
      utterance.lang = 'hi-IN';
    } else if (langCode === 'bn') {
      // Find Bengali voice
      matchingVoice = voices.find(v => v.lang.startsWith('bn'));
      utterance.lang = 'bn-IN';
    } else {
      // Find English Indian voice if available, else standard US/UK
      matchingVoice = voices.find(v => v.lang.startsWith('en-IN')) || voices.find(v => v.lang.startsWith('en'));
      utterance.lang = 'en-IN';
    }

    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }
    
    utterance.rate = 0.95; // Slightly slower for emergency clarity
    utterance.pitch = 1.0;

    // Simulate Agent Visualizer pulsing while speaking
    let animFrame;
    const animateAgentWave = () => {
      if (this.isAgentSpeaking) {
        // Generate pseudo-random wave levels for speaking visualizer
        const rms = 30 + Math.sin(Date.now() / 80) * 15 + Math.random() * 8;
        this.onAudioLevelChange(rms, false);
        animFrame = requestAnimationFrame(animateAgentWave);
      } else {
        this.onAudioLevelChange(0, false);
      }
    };

    utterance.onstart = () => {
      this.isAgentSpeaking = true;
      animateAgentWave();
    };

    utterance.onend = () => {
      this.isAgentSpeaking = false;
      cancelAnimationFrame(animFrame);
      this.onAudioLevelChange(0, false);
      // Restart listening once agent is done speaking
      this.restartListeningIfReady();
    };

    utterance.onerror = () => {
      this.isAgentSpeaking = false;
      cancelAnimationFrame(animFrame);
      this.onAudioLevelChange(0, false);
      this.restartListeningIfReady();
    };

    this.currentUtterance = utterance;
    this.speechSynthesis.speak(utterance);
  }

  /**
   * Restarts microphone transcription if conditions are met.
   */
  restartListeningIfReady() {
    if (this.state !== 'IDLE' && !this.isAgentSpeaking && !this.isMuted && this.recognition) {
      try {
        // Set recognition language dynamically
        if (this.language === 'hi') {
          this.recognition.lang = 'hi-IN';
        } else if (this.language === 'bn') {
          this.recognition.lang = 'bn-IN';
        } else {
          // Await 'en' or support multilocale language selection prompt
          this.recognition.lang = this.language ? this.recognition.lang = (this.language === 'en' ? 'en-IN' : 'en-US') : 'en-US';
        }
        
        this.recognition.start();
      } catch (e) {
        // Recognition is already active or in transition, safe to ignore
      }
    }
  }

  /**
   * Processes speech transcript captured from the user.
   */
  handleUserInput(text) {
    if (!text || text.trim() === "") return;
    
    this.onTranscriptAdd('You', text);
    
    // 1. Language select phase
    if (this.state === 'LANG_SELECT') {
      const lowerText = text.toLowerCase();
      if (lowerText.includes('english') || lowerText.includes('one') || lowerText.includes('1')) {
        this.selectLanguage('en');
      } else if (lowerText.includes('hindi') || lowerText.includes('हिंदी') || lowerText.includes('two') || lowerText.includes('2')) {
        this.selectLanguage('hi');
      } else if (lowerText.includes('bengali') || lowerText.includes('bangla') || lowerText.includes('বাংলা') || lowerText.includes('three') || lowerText.includes('3')) {
        this.selectLanguage('bn');
      } else {
        // Prompt language again
        this.speak("I didn't catch that. Say English, हिंदी, or বাংলা, or dial 1, 2, or 3.", 'en');
      }
      return;
    }

    // 2. Active Call Conversation Phase
    // Run local telemetry extractor on the user input text to update dashboard
    this.extractTelemetry(text);

    if (this.mode === 'gemini' && this.geminiApiKey) {
      this.getGeminiResponse(text);
    } else {
      this.getLocalScriptResponse(text);
    }
  }

  /**
   * Rule-based local parser to extract animal, threat level, safety and location keywords.
   */
  extractTelemetry(text) {
    const raw = text.toLowerCase();
    
    // ANIMAL EXTRACTION
    let detectedAnimal = null;
    let newThreat = this.threatLevel;
    let newSafety = this.safetyStatus;

    if (raw.includes('elephant') || raw.includes('elephants') || raw.includes('हाथी') || raw.includes('হাতি')) {
      detectedAnimal = 'Elephant';
      newThreat = 'High';
    } else if (raw.includes('leopard') || raw.includes('leopards') || raw.includes('tendu') || raw.includes('तेंदुआ') || raw.includes('चीता') || raw.includes('বাঘ') || raw.includes('চিতা') || raw.includes('tiger') || raw.includes('tigers')) {
      detectedAnimal = 'Leopard/Tiger';
      newThreat = 'Critical';
    } else if (raw.includes('snake') || raw.includes('snakes') || raw.includes('cobra') || raw.includes('सपेरा') || raw.includes('सांप') || raw.includes('साँप') || raw.includes('सप') || raw.includes('সাপ')) {
      detectedAnimal = 'Snake';
      newThreat = 'Medium';
    } else if (raw.includes('bear') || raw.includes('bears') || raw.includes('भालू') || raw.includes('ভালুক')) {
      detectedAnimal = 'Bear';
      newThreat = 'High';
    } else if (raw.includes('boar') || raw.includes('सूअर') || raw.includes('বরাহ')) {
      detectedAnimal = 'Wild Boar';
      newThreat = 'Medium';
    }

    if (detectedAnimal) {
      this.animal = detectedAnimal;
      this.onTelemetryUpdate('animal', detectedAnimal);
    }

    // THREAT & SAFETY STATE EXTRACTION
    // Danger states
    if (raw.match(/(help|danger|bite|chasing|run|trapped|injured|hurt|आक्रमण|काट|खतरा|घायल|বাঁচাও|কামড়|আঘাত|আক্রমণ|পালা)/)) {
      newSafety = 'Danger';
      if (newThreat === 'Low' || newThreat === 'Medium') newThreat = 'High';
    }
    // Safe states
    else if (raw.match(/(safe|inside|house|room|roof|locked|सुरक्षित|घर|कमरे|बंद|নিরাপদ|ঘরে|বন্ধ)/)) {
      newSafety = 'Safe';
      if (newThreat === 'Critical') newThreat = 'High';
      else if (newThreat === 'High') newThreat = 'Medium';
    }
    // Vulnerable outdoor states
    else if (raw.match(/(outside|field|road|farm|open|खेत|सड़क|खुले|বাইরে|খামার|রাস্তা)/)) {
      newSafety = 'Vulnerable';
      if (newThreat === 'Medium') newThreat = 'High';
    }

    if (newThreat !== this.threatLevel) {
      this.threatLevel = newThreat;
      this.onTelemetryUpdate('threat', newThreat);
    }
    if (newSafety !== this.safetyStatus) {
      this.safetyStatus = newSafety;
      this.onTelemetryUpdate('safety', newSafety);
    }

    // LOCATION EXTRACTION
    // Common landmarks or locations
    const locationKeywords = {
      en: ['farm', 'field', 'house', 'room', 'forest', 'road', 'village', 'school', 'backyard', 'well'],
      hi: ['खेत', 'घर', 'कमरा', 'जंगल', 'सड़क', 'गाँव', 'गाँव', 'स्कूल', 'आँगन', 'कुआं'],
      bn: ['খামার', 'বাড়ি', 'ঘর', 'জঙ্গল', 'রাস্তা', 'গ্রাম', 'স্কুল', 'উঠান', 'কূয়ো']
    };

    let foundLoc = [];
    const allKeywords = [...locationKeywords.en, ...locationKeywords.hi, ...locationKeywords.bn];
    allKeywords.forEach(word => {
      if (raw.includes(word)) {
        foundLoc.push(word);
      }
    });

    if (foundLoc.length > 0) {
      this.location = foundLoc.join(', ');
      this.onTelemetryUpdate('location', this.location);
    }
  }

  /**
   * Offline Rule Engine Response Flow
   */
  getLocalScriptResponse(text) {
    const raw = text.toLowerCase();
    let response = "";
    const scripts = this.localDialogs[this.language];

    // Elephant
    if (raw.includes('elephant') || raw.includes('elephants') || raw.includes('हाथी') || raw.includes('危害') || raw.includes('হাতি')) {
      response = scripts.elephant;
    }
    // Leopard/Tiger
    else if (raw.includes('leopard') || raw.includes('leopards') || raw.includes('tendu') || raw.includes('तेंदुआ') || raw.includes('चीता') || raw.includes('বাঘ') || raw.includes('চিতা') || raw.includes('tiger') || raw.includes('tigers')) {
      response = scripts.leopard;
    }
    // Snake
    else if (raw.includes('snake') || raw.includes('snakes') || raw.includes('cobra') || raw.includes('सांप') || raw.includes('साँप') || raw.includes('সাপ')) {
      response = scripts.snake;
    }
    // Bear
    else if (raw.includes('bear') || raw.includes('bears') || raw.includes('भालू') || raw.includes('ভালুক')) {
      response = scripts.bear;
    }
    // Location details given
    else if (this.location && raw.match(/(here|location|live|in|at|यहाँ|यहाँ|यहाँ|এখানে|এখানে)/)) {
      response = (this.language === 'en') ? 
        `Coordinates registered at ${this.location}. Forest protection services have been routed. Maintain a safe indoor distance.` :
        (this.language === 'hi') ?
        `लोकेशन ${this.location} दर्ज कर ली गई है। वन सुरक्षा विभाग रवाना हो चुका है। कृपया दूरी बनाए रखें और सुरक्षित रहें।` :
        `অবস্থান ${this.location} নথিভুক্ত করা হয়েছে। বনরক্ষা বাহিনী পাঠানো হয়েছে। দয়া করে দূরত্ব বজায় রাখুন এবং নিরাপদে থাকুন।`;
    }
    // General reassurance
    else {
      response = scripts.reassure;
    }

    // Speak response
    setTimeout(() => {
      this.speak(response, this.language);
    }, 500);
  }

  /**
   * Gemini 1.5 Flash API Dynamic Response Flow (Free API tier)
   */
  async getGeminiResponse(text) {
    if (!this.geminiApiKey) {
      this.onTranscriptAdd('System', 'Error: Gemini API Key missing. Falling back to local mode.', true);
      this.getLocalScriptResponse(text);
      return;
    }

    let langName = "English";
    if (this.language === 'hi') langName = "Hindi";
    if (this.language === 'bn') langName = "Bengali";

    // System prompt instructing the model to act as our voice assistant
    const systemPrompt = `You are a real-time Emergency Wildlife Voice Operator representing 'Coexist Rescue Center'.
Taking an urgent phone call from a person encountering a wild animal (${this.animal || 'wild animal'}) in their area.
The caller's preferred language is ${langName}. You MUST respond exclusively in ${langName}. Do not translate to English.
Reassure them that emergency forest department units and rescue vehicles have already been dispatched and are on their way.
Offer short, precise, life-saving instructions (maximum 2 sentences, 40 words) based on the animal. Keep responses short for voice synthesis.
Do NOT use formatting like bullet points or bold asterisks. Use clean conversational spoken text.
Caller state: Animal: ${this.animal || 'Unknown'}, Location: ${this.location || 'Unknown'}, Safety: ${this.safetyStatus || 'Unknown'}.`;

    // Maintain chat history for contextual conversation
    this.chatHistory.push({ role: 'user', parts: [{ text: text }] });

    // Request payload to Gemini API
    const requestData = {
      contents: [
        {
          role: 'user',
          parts: [{ text: `SYSTEM DIRECTIVE: ${systemPrompt}` }]
        },
        ...this.chatHistory.map(item => ({
          role: item.role,
          parts: item.parts
        }))
      ]
    };

    try {
      this.onTranscriptAdd('System', 'Thinking...', true);
      
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${this.geminiApiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestData)
      });

      if (!response.ok) {
        throw new Error(`Gemini API returned status ${response.status}`);
      }

      const data = await response.json();
      
      // Remove the "Thinking..." transcript
      this.chatHistory = this.chatHistory.filter(h => h.parts[0].text !== 'Thinking...');
      
      const aiReply = data.candidates[0].content.parts[0].text.trim();
      
      // Record answer to history
      this.chatHistory.push({ role: 'model', parts: [{ text: aiReply }] });
      
      // Keep chat history lightweight
      if (this.chatHistory.length > 8) {
        this.chatHistory.shift();
        this.chatHistory.shift();
      }

      this.speak(aiReply, this.language);

    } catch (e) {
      console.error("Gemini API Error:", e);
      this.onTranscriptAdd('System', 'API Error. Switching to local assistant.', true);
      this.getLocalScriptResponse(text);
    }
  }
}

// Export class or make it global
window.EmergencyAgent = EmergencyAgent;
