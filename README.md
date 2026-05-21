# Twilio Wildlife Emergency Voice Operator Server

A Node.js Express server integrated with **Twilio Voice** and the **Google Gemini 1.5 Flash API**. This backend acts as a real-time IVR (Interactive Voice Response) system, receiving real telephone calls, confirming language preference (English, Hindi, Bengali), and delivering life-saving animal survival advice over the telephone network.

---

## 🛠️ Requirements & Setup

### 1. Twilio Account Configuration
To receive phone calls, you need a Twilio phone number:
1. Register a free developer account at [Twilio.com](https://www.twilio.com).
2. Go to your Twilio Console and click **Get a trial phone number**.
3. Under the **Phone Numbers > Active Numbers** section, click your phone number.
4. Locate the **Voice & Fax** config panel.
5. In the **A CALL COMES IN** fields:
   - Select **Webhook** in the dropdown.
   - Paste your cloud server URL: `https://your-app-name.onrender.com/voice/incoming` (or your ngrok URL for local tests).
   - Set the method to **HTTP POST**.
   - Click **Save**.

### 2. Environment Variables Configuration
Create a `.env` file in the project root folder:
```bash
PORT=8000
GEMINI_API_KEY=your_google_gemini_api_key
```
> [!NOTE]
> - A Google Gemini API key is optional but highly recommended. You can get a free-tier key on [Google AI Studio](https://aistudio.google.com).
> - If `GEMINI_API_KEY` is blank, the server automatically defaults to the robust local parser (`rules.js`) matching keywords (e.g. elephant, snake, leopard) in 3 languages.

---

## ☁️ Cloud Deployment (No Localhost Required)

To make calls work 24/7 without needing your local computer running, deploy this project to **Render** (free tier):

### One-Click Deploy via GitHub:
1. Initialize a Git repository in this directory:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   ```
2. Push the code to a private or public repository on your **GitHub** account.
3. Log in to [Render.com](https://render.com) and create a free account.
4. Click **New +** > **Web Service**.
5. Connect your GitHub repository.
6. Select the following settings:
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
7. Click **Advanced** and add your environment variables:
   - Key: `GEMINI_API_KEY`, Value: `[Your Gemini Key]`
8. Click **Deploy Web Service**.
9. Once deployed, Render will provide a URL (e.g. `https://coexist-rescue.onrender.com`). Paste `https://coexist-rescue.onrender.com/voice/incoming` into your Twilio Console.

---

## 💻 Local Testing & Tunneling (Optional)

If you wish to test the server locally before uploading it to the cloud:
1. Run `npm install` to install dependencies.
2. Run `npm start` to run the server locally on port 8000.
3. Use a tunneling tool like **ngrok** to temporarily expose your localhost to the internet:
   ```bash
   ngrok http 8000
   ```
4. Copy the secure forwarding URL provided by ngrok (e.g. `https://abcd-12-34.ngrok-free.app`).
5. Paste `https://abcd-12-34.ngrok-free.app/voice/incoming` as the Webhook URL in your Twilio Console.

---

## 📂 File Summary
- [`server.js`](file:///c:/Users/USER/OneDrive/Desktop/cataclyst/server.js): Express backend that handles Webhooks, Speech-to-Text (`SpeechResult`), and builds TwiML.
- [`rules.js`](file:///c:/Users/USER/OneDrive/Desktop/cataclyst/rules.js): Contains structured emergency dialog scripts.
- [`package.json`](file:///c:/Users/USER/OneDrive/Desktop/cataclyst/package.json): Handles dependencies.
