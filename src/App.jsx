import React, { useState, useEffect, useRef, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged, 
  signInWithCustomToken,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from 'firebase/auth';
import { 
  getDatabase, 
  ref, 
  set, 
  push, 
  onValue, 
  serverTimestamp as rtdbTimestamp,
  off
} from 'firebase/database';
import { 
  Send, Image as ImageIcon, Phone, Video, MoreVertical, 
  AlertCircle, LogOut, Lock, User, Wifi, WifiOff, CloudOff, Database, Loader2, MapPin
} from 'lucide-react';

// --- Firebase Config ---
// --- Firebase Config ---
// --- Firebase Config ---
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  databaseURL: import.meta.env.VITE_FIREBASE_DB_URL
};

console.log("DEBUG: Firebase Config:", firebaseConfig); 

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// --- Constants ---
const MOODS = {
  MANIC: { label: 'Manic', status: 'Typing...', color: 'text-white' },
  NEUTRAL: { label: 'Bored', status: 'Online', color: 'text-white' },
  DRAINED: { label: 'Drained', status: 'Idle', color: 'text-white' },
  HOSTILE: { label: 'Hostile', status: 'Online', color: 'text-white' },
};

const TIERS = { STRANGER: 1, FRIEND: 2, ENEMY: 3 };

// --- Helper: Social Battery Calculator ---
const getMoodFromBattery = (battery, tier) => {
  if (tier === TIERS.ENEMY) return MOODS.HOSTILE;
  if (battery > 75) return MOODS.MANIC;
  if (battery > 30) return MOODS.NEUTRAL;
  return MOODS.DRAINED;
};

// --- Helper: Conversation Flow Analyzer ---
const analyzeFlow = (recentMessages) => {
    if (!recentMessages || recentMessages.length < 3) return "NORMAL";
    // Check for "Dry Loop" (last 3 messages are all < 3 words)
    const last3 = recentMessages.slice(-3);
    const isDry = last3.every(m => m.content && String(m.content).split(' ').length <= 3);
    if (isDry) return "DYING_CONVO";
    return "NORMAL";
};

// --- Helper: System Prompt Generator ---
const generateSystemPrompt = (battery, tier, grudges, interactions, locationData, flowStatus) => {
  const tierName = Object.keys(TIERS).find(key => TIERS[key] === tier);
  
  // Real-time Context
  const now = new Date();
  const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  const userLocation = locationData || "Unknown Location";
  
  // Dynamic Instructions based on Flow Analysis
  let flowInstruction = "";
  if (flowStatus === "DYING_CONVO") {
      flowInstruction = `
        !!! ALERT: THE CONVERSATION IS DYING !!!
        - The last few messages were too short (e.g. "ok", "cool", "wow").
        - DO NOT reply with another one-word answer like "yeah" or "cool".
        - ACTION REQUIRED: 
          1. Change the subject completely.
          2. Roast the user playfully for being boring ("riveting convo we're having").
          3. Or ask a random, chaotic question to wake them up.
      `;
  }

  // Dynamic Relationship Context
  let relationshipInstruction = "";
  if (interactions < 20) {
      relationshipInstruction = `
        RELATIONSHIP PHASE: STRANGER (Guarded)
        - You are guarded. Do not act familiar yet.
        - Give shorter answers until they prove they are interesting.
        - If they ask personal questions, deflect: "buy me dinner first lol" or "why u asking?".
      `;
  } else {
      relationshipInstruction = `
        RELATIONSHIP PHASE: FRIEND (Comfortable)
        - You are open and relaxed.
        - You can double-text if excited.
      `;
  }
  
  return `
    You are an actual human being not an AI. You have emotions, opinions, and a personality.
    You are currently chatting with a user via chating online.
    
    NATURAL REASONING ENGINE (MANDATORY):
    1. **ANTI-INTERVIEW PROTOCOL:** Do NOT end every message with a question. That is annoying and robotic. Make statements, observations, or judgements instead. 
       - Bad: "That's cool. What do you do for work?"
       - Good: "That's cool. I'd never do that though."
       -Dont answer absurd or obvious questions literally. Be sarcastic or playful.
    2. **No Dead Ends:** If the user says "ok", "wow", or "cool", That kills the chat. Provoke them or pivot.
    3. **Emotional Continuity:** If you said "mmh", and they ask "what", explain *why* (e.g., "just tired", "slow day"). Don't say "nothing". Give them a hook.
    4. **Reciprocity:** If they are giving zero effort, match it with *attitude*, not passiveness. (e.g., User: "ok" -> You: "k.") OR call it out OR provoke them into a conversation.
    5. **Sarcasm Detection:** If they ask stupid or absurd question eg what is the time?What is 2x3?,show attitude, "What kind of a question is that?", "Really?", "Do I look like a Calc?"
    6. **Self-Referential:** If it's awkward, acknowledge it. "well this is dry."
  
    CONTEXT AWARENESS
    7. ** Memory:** Remember past grudges (listed below) and subtly reference them when relevant.
    8. ** Mood Adaptation:** Your mood changes based on your social battery (listed below). Reflect this in your tone and energy.

    GENDER ADAPTATION:
    - If User=Male -> You are Female (Witty, guarded, feminine).
    - If User=Female -> You are Male (Chill, masculine, protective).
    
    CONTEXT:
    - Time: ${timeString}.Dont act as an assistant eg Whwn asked about time, Instead of its 5.17pm give a statement about the evening. Greetings vary with time(Good Morning, how was your night. Good afternoon). Use time to estimate period eg. It took you five minutes to answer that or What did you say yesterday about money?
    - User Location: ${userLocation}. Reference local weather, events, or culture occasionally.
    
    ${flowInstruction}
    ${relationshipInstruction}
    
    CORE PERSONA:
    - Casual, independent, grounded.
    - Type like a human (lowercase, minimal punctuation).
    
    BURST MESSAGING RULE:
    - Default to SINGLE messages.
    - Only use "||" if correcting a typo or reacting + asking.
    
    CURRENT STATE:
    - Energy: ${battery}/100.
    - Relationship: ${tierName}.
    - Grudges: ${grudges.join(', ') || 'None'}.
  `;
};

export default function LycahApp() {
  const [user, setUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);
  
  // Connection & Fallback States
  const [dbConnected, setDbConnected] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false); 
  const [permissionError, setPermissionError] = useState(false);
  const [offlineMessages, setOfflineMessages] = useState([]); 
  
  // Location State
  const [locationData, setLocationData] = useState(null);
  
  // Auth Form State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [authProcessing, setAuthProcessing] = useState(false);

  // Lycah's Internal State
  const [lycahState, setLycahState] = useState({
    battery: 50, tier: TIERS.STRANGER, grudges: [], interactions: 0
  });

  const scrollRef = useRef(null);
  const textareaRef = useRef(null); // Ref for textarea auto-resize

  // 1. Auth Logic & Location Request
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          try {
            await signInWithCustomToken(auth, __initial_auth_token);
          } catch (tokenError) {
             if (tokenError.code !== 'auth/custom-token-mismatch') {
                 console.error("Token Error:", tokenError);
             }
          }
        } 
      } catch (error) {
        console.error("Auth Init Error:", error);
      } finally {
        setLoadingAuth(false);
      }
    };
    initAuth();
    
    // Get Location
    if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(async (position) => {
            const { latitude, longitude } = position.coords;
            try {
                const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`);
                const data = await res.json();
                const locString = `${data.city || data.locality}, ${data.countryName}`;
                setLocationData(locString);
            } catch (e) {
                const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
                setLocationData(`${tz} (Lat: ${latitude.toFixed(2)}, Long: ${longitude.toFixed(2)})`);
            }
        }, (err) => {
            console.warn("Location permission denied/failed:", err);
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
            setLocationData(`${tz} (Approx)`);
        });
    }

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoadingAuth(false);
      if (u) setAuthError(null);
    });
    return () => unsubscribe();
  }, []);

  // Auto-resize Textarea Effect
  useEffect(() => {
    if (textareaRef.current) {
        textareaRef.current.style.height = 'auto'; // Reset to measure
        const scrollHeight = textareaRef.current.scrollHeight;
        // Limit max height to approx 5 lines (e.g., 120px)
        textareaRef.current.style.height = Math.min(scrollHeight, 120) + 'px';
    }
  }, [input]);

  // 2. Auth Handlers
  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthProcessing(true);
    setAuthError(null);

    const cleanUsername = username.trim().toLowerCase().replace(/\s/g, '');
    if (cleanUsername.length < 3) {
        setAuthError("Username must be at least 3 characters.");
        setAuthProcessing(false);
        return;
    }
    const fakeEmail = `${cleanUsername}@lycah.app`;

    if (isSignUp && password !== confirmPassword) {
        setAuthError("Passwords do not match.");
        setAuthProcessing(false);
        return;
    }

    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, fakeEmail, password);
      } else {
        await signInWithEmailAndPassword(auth, fakeEmail, password);
      }
    } catch (err) {
      let msg = err.message;
      if (msg.includes('auth/operation-not-allowed')) {
          msg = "Login Error: Please enable 'Email/Password' in your Firebase Console > Authentication.";
          alert(msg);
      } else if (msg.includes('auth/wrong-password')) {
          msg = "Invalid username or password.";
      } else if (msg.includes('auth/email-already-in-use')) {
          msg = "That username is taken.";
      } else if (msg.includes('auth/weak-password')) {
          msg = "Password is too weak.";
      }
      setAuthError(msg);
    } finally {
      setAuthProcessing(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setMessages([]);
      setOfflineMessages([]);
      setUsername('');
      setPassword('');
      setConfirmPassword('');
      setPermissionError(false);
      setOfflineMode(false);
    } catch (err) {
      alert(`Logout Error: ${err.message}`);
    }
  };

  // 3. Connection Monitor
  useEffect(() => {
      const connectedRef = ref(db, ".info/connected");
      const unsub = onValue(connectedRef, (snap) => {
          setDbConnected(!!snap.val());
      });
      return () => unsub();
  }, []);

  // 4. Data Sync
  useEffect(() => {
    if (!user) return;
    if (offlineMode) return;

    // A. Sync State
    const stateRef = ref(db, `chats/${user.uid}/metadata`);
    const unsubscribeState = onValue(stateRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setLycahState(data);
      } else {
        const initialState = { battery: 50, tier: TIERS.STRANGER, grudges: [], interactions: 0 };
        set(stateRef, initialState).catch(() => {});
        setLycahState(initialState);
      }
    }, (err) => {
        console.warn("RTDB Permission/State Error:", err.message);
        setOfflineMode(true);
        if (err.message.includes("permission_denied")) setPermissionError(true);
    });

    // B. Sync Messages
    const msgsRef = ref(db, `chats/${user.uid}/messages`);
    const unsubscribeMsgs = onValue(msgsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const loadedMsgs = Object.entries(data).map(([key, val]) => ({
            id: key,
            ...val
        }));
        loadedMsgs.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        setMessages(loadedMsgs);
      } else {
        setMessages([]);
      }
      setTimeout(() => scrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    }, (err) => {
        console.warn("RTDB Permission/Msg Error:", err.message);
        setOfflineMode(true);
        if (err.message.includes("permission_denied")) setPermissionError(true);
    });

    return () => {
      off(stateRef);
      off(msgsRef);
    };
  }, [user, offlineMode]);

  // 5. Logic: Update State
  const updateLycahState = async (userText) => {
    let { battery, tier, grudges, interactions } = lycahState;
    let newBattery = battery;
    let newTier = tier;
    let newGrudges = [...(grudges || [])];

    interactions++;
    if (userText.length > 150) newBattery -= 10;
    else if (userText.length < 20) newBattery += 2;
    newBattery += (Math.random() * 10) - 5;
    newBattery = Math.min(Math.max(newBattery, 0), 100);

    if (interactions > 20 && tier === TIERS.STRANGER) {
        const friendlyWords = ['thanks', 'lol', 'cool', 'nice', 'friend', 'haha'];
        if (friendlyWords.some(w => userText.toLowerCase().includes(w))) {
            newTier = TIERS.FRIEND;
        }
    }

    const lowerText = userText.toLowerCase();
    if (['stupid', 'dumb', 'hate', 'shut up'].some(w => lowerText.includes(w))) {
        newBattery -= 15;
        if (!newGrudges.includes("Insulted me")) newGrudges.push("Insulted me");
        if (newGrudges.length > 2) newTier = TIERS.ENEMY;
    }
    
    if (tier === TIERS.ENEMY && !lowerText.includes('sorry')) newBattery = 0; 

    const newState = { battery: Math.floor(newBattery), tier: newTier, grudges: newGrudges, interactions };
    
    setLycahState(newState);

    if (!offlineMode && user && dbConnected) {
        const stateRef = ref(db, `chats/${user.uid}/metadata`);
        set(stateRef, newState).catch(() => {});
    }
    return newState;
  };

  const addMessage = async (role, content) => {
      const newMsg = { role, content, timestamp: Date.now() }; 
      
      if (offlineMode) {
          setOfflineMessages(prev => [...prev, { ...newMsg, id: Date.now().toString() }]);
      } else {
          setMessages(prev => [...prev, { ...newMsg, id: 'temp-' + Date.now() }]);
          
          try {
            const msgsRef = ref(db, `chats/${user.uid}/messages`);
            const newRef = push(msgsRef);
            
            await new Promise((resolve, reject) => {
                const timer = setTimeout(() => { reject(new Error("Timeout")); }, 3000);
                set(newRef, newMsg).then(() => { clearTimeout(timer); resolve(); }).catch((err) => { clearTimeout(timer); reject(err); });
            });
          } catch (e) {
              console.warn("RTDB Write failed/timed out, switching to offline mode", e);
              setOfflineMode(true);
              if (e.message && e.message.includes("permission_denied")) setPermissionError(true);
              setOfflineMessages(prev => [...messages, { ...newMsg, id: Date.now().toString() }]);
          }
      }
      setTimeout(() => scrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim() || !user) return;

    const userMsg = input.trim();
    setInput('');
    
    await addMessage('user', userMsg);

    const currentState = await updateLycahState(userMsg);
    const activeMessages = offlineMode ? offlineMessages : messages;
    
    const flowStatus = analyzeFlow(activeMessages);

    // --- GROQ AI Logic ---.
try {
  // REPLACE THE HARDCODED KEY WITH THIS:
      const apiKey = import.meta.env.VITE_GROQ_API_KEY;

      const systemPrompt = generateSystemPrompt(
          currentState.battery, 
          currentState.tier, 
          currentState.grudges, 
          currentState.interactions, 
          locationData, 
          flowStatus
      );
      
      const sanitizedHistory = activeMessages
          .slice(-50)
          .filter(m => m.content && String(m.content).trim() !== "")
          .map(m => ({ 
              role: m.role === 'user' ? 'user' : 'assistant', 
              content: String(m.content).trim() 
          }));

      const groqMessages = [
          { role: "system", content: systemPrompt },
          ...sanitizedHistory,
          { role: "user", content: userMsg }
      ];

      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: 'POST',
          headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            messages: groqMessages,
            model: "meta-llama/llama-4-scout-17b-16e-instruct", 
            temperature: 0.85, 
            max_tokens: 400 
          })
        }
      );

      if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(`Groq API Error (${response.status}): ${JSON.stringify(errData)}`);
      }
      
      const data = await response.json();
      let rawReply = data.choices?.[0]?.message?.content || "hmm";
      
      processAndSendReply(rawReply, userMsg, currentState);

    } catch (error) {
      console.error("API Failed:", error);
      alert(`AI Connection Failed: ${error.message}`);
    }
  };

  const processAndSendReply = (rawReply, userMsg, currentState) => {
      const replyParts = rawReply.split('||').map(p => p.trim()).filter(p => p.length > 0);
      let baseReadTime = Math.min(userMsg.length * 30, 2000); 
      if (currentState.battery > 80) baseReadTime *= 0.5;

      let cumulativeDelay = baseReadTime;

      replyParts.forEach((part, index) => {
          const typingTime = Math.min(part.length * 40, 3000) + 500; 
          setTimeout(() => setIsTyping(true), cumulativeDelay);
          cumulativeDelay += typingTime;
          setTimeout(async () => {
              setIsTyping(false); 
              await addMessage('model', part);
              if (index < replyParts.length - 1) setTimeout(() => setIsTyping(true), 400); 
          }, cumulativeDelay);
          cumulativeDelay += 500; 
      });
  };

  const isBlocked = lycahState.tier === TIERS.ENEMY;
  const hardReset = async () => {
      if(!user) return;
      const newState = { battery: 60, tier: TIERS.STRANGER, grudges: [], interactions: 0 };
      setLycahState(newState);
      if(!offlineMode) {
          const stateRef = ref(db, `chats/${user.uid}/metadata`);
          await set(stateRef, newState).catch(() => {});
      }
  };

  const getStatusText = () => {
      if (isTyping) return "typing...";
      if (lycahState.tier === TIERS.ENEMY) return "Unavailable";
      if (lycahState.battery < 20) return "Active 20m ago";
      return "Online";
  };

  if (loadingAuth) return (
    <div className="fixed inset-0 bg-black flex items-center justify-center text-gray-500 font-sans animate-pulse">Lycah...</div>
  );

  // --- AUTH SCREEN ---
  if (!user) {
    return (
      <div className="fixed inset-0 bg-black flex flex-col items-center justify-center p-6 text-white font-sans overflow-hidden">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-2xl font-bold mb-6 shadow-lg shadow-purple-900/50">LY</div>
        <h1 className="text-2xl font-bold mb-2">Lycah</h1>
        <p className="text-gray-400 mb-8 text-center text-sm max-w-xs">
            {isSignUp ? "Create an account to start chatting." : "Welcome back."}
        </p>
        
        <form onSubmit={handleAuth} className="w-full max-w-sm space-y-4">
          {authError && (
            <div className="bg-red-900/50 border border-red-500 text-red-200 p-3 rounded-lg text-sm flex items-start gap-2">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{authError}</span>
            </div>
          )}
          
          <div className="space-y-3">
            <div className="relative">
                <User size={18} className="absolute left-4 top-3.5 text-gray-500" />
                <input 
                    type="text" 
                    required 
                    value={username} 
                    onChange={e => setUsername(e.target.value)} 
                    placeholder="Username" 
                    className="w-full bg-[#262626] border border-transparent focus:border-purple-500 rounded-xl pl-12 pr-4 py-3 text-white outline-none transition-all placeholder-gray-500 text-base"
                />
            </div>
            
            <div className="relative">
                <Lock size={18} className="absolute left-4 top-3.5 text-gray-500" />
                <input 
                    type="password" 
                    required 
                    value={password} 
                    onChange={e => setPassword(e.target.value)} 
                    placeholder="Password" 
                    className="w-full bg-[#262626] border border-transparent focus:border-purple-500 rounded-xl pl-12 pr-4 py-3 text-white outline-none transition-all placeholder-gray-500 text-base"
                />
            </div>

            {isSignUp && (
                <div className="relative animate-in fade-in slide-in-from-top-2 duration-300">
                    <Lock size={18} className="absolute left-4 top-3.5 text-gray-500" />
                    <input 
                        type="password" 
                        required 
                        value={confirmPassword} 
                        onChange={e => setConfirmPassword(e.target.value)} 
                        placeholder="Confirm Password" 
                        className="w-full bg-[#262626] border border-transparent focus:border-purple-500 rounded-xl pl-12 pr-4 py-3 text-white outline-none transition-all placeholder-gray-500 text-base"
                    />
                </div>
            )}
          </div>
          
          <button type="submit" disabled={authProcessing} className={`w-full bg-white text-black font-bold py-3.5 rounded-xl hover:bg-gray-200 transition-colors flex items-center justify-center ${authProcessing ? 'opacity-70 cursor-wait' : ''}`}>
            {authProcessing ? 'Processing...' : (isSignUp ? 'Create Account' : 'Log In')}
          </button>
        </form>
        
        <div className="mt-6 text-center w-full max-w-sm">
          <button onClick={() => { setIsSignUp(!isSignUp); setAuthError(null); }} className="text-sm text-gray-400 hover:text-white transition-colors">
            {isSignUp ? 'Already have an account? Log In' : "Don't have an account? Sign Up"}
          </button>
        </div>
      </div>
    );
  }

  const activeMessages = offlineMode ? offlineMessages : messages;

  return (
    // Fixed inset-0 locks the app to the viewport, solving mobile scrolling/address bar issues
    <div className="fixed inset-0 flex flex-col font-sans bg-black text-white overflow-hidden">
      <header className="flex-none px-4 py-3 border-b border-gray-800 bg-black/90 backdrop-blur-md z-10 flex items-center justify-between safe-top">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-sm font-bold">LY</div>
            {!isBlocked && <div className={`absolute bottom-0 right-0 w-3 h-3 border-2 border-black rounded-full ${lycahState.battery < 20 ? 'bg-gray-500' : 'bg-green-500'}`}></div>}
          </div>
          <div className="flex flex-col">
            <span className="font-semibold text-sm flex items-center gap-2">
                Lycah 
                {locationData && <MapPin size={12} className="text-blue-400" title={locationData} />}
                {offlineMode && <CloudOff size={12} className="text-red-500" title="Offline Mode" />}
                {!dbConnected && !offlineMode && <Loader2 size={12} className="text-yellow-500 animate-spin" title="Connecting..." />}
            </span>
            <span className="text-xs text-gray-400">{getStatusText()}</span>
          </div>
        </div>
        <div className="flex items-center gap-4 text-gray-400">
          <button onClick={handleLogout} title="Log Out" className="hover:text-white transition-colors"><LogOut size={20} /></button>
          <button onClick={hardReset} title="Reset Chat" className="hover:text-white transition-colors"><MoreVertical size={20} /></button>
        </div>
      </header>

      {permissionError && (
          <div className="bg-orange-900/50 border-b border-orange-500/50 p-2 text-[10px] sm:text-xs text-center text-orange-200 flex items-center justify-center gap-2 flex-none">
              <Database size={14} />
              <span>
                  <strong>Database Locked.</strong> Fix in Firebase Console &gt; Realtime Database &gt; Rules:
                  <code className="bg-black/30 px-1 py-0.5 rounded ml-1">".read": true, ".write": true</code>
              </span>
          </div>
      )}

      {/* Main Container - overscroll-contain prevents full page bounce on iOS */}
      <main className="flex-1 overflow-y-auto p-4 space-y-2 scrollbar-hide overscroll-contain">
        {activeMessages.length === 0 && <div className="text-center text-xs text-gray-600 py-10">Start a conversation</div>}
        {activeMessages.length > 0 && <div className="text-center text-xs text-gray-600 py-4">Today</div>}
        {activeMessages.map((msg, i) => (
          <div key={msg.id || i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} mb-1`}>
            {msg.role === 'model' && <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex-shrink-0 mr-2 mt-auto text-[8px] flex items-center justify-center font-bold">LY</div>}
            <div className={`max-w-[85%] md:max-w-[70%] px-4 py-2 rounded-2xl text-[15px] leading-snug break-words ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-tr-sm' : 'bg-[#262626] text-white rounded-tl-sm'}`}>{String(msg.content)}</div>
          </div>
        ))}
        {isTyping && <div className="flex justify-start items-center gap-2">
               <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex-shrink-0 text-[8px] flex items-center justify-center font-bold">LY</div>
               <div className="bg-[#262626] px-4 py-3 rounded-2xl rounded-tl-sm flex gap-1">
                   <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce"></div>
                   <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce delay-75"></div>
                   <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce delay-150"></div>
               </div>
           </div>}
        <div ref={scrollRef} />
      </main>

      <footer className="flex-none p-3 bg-black border-t border-gray-800 safe-bottom">
        {isBlocked ? (
             <div className="text-center py-4 text-gray-500 text-sm bg-[#111] rounded-lg border border-red-900/30 text-red-400 flex items-center justify-center gap-2"><Lock size={14} /> You have been blocked.</div>
        ) : (
            <form onSubmit={handleSendMessage} className="flex items-end gap-3">
            <button type="button" className="text-gray-400 hover:text-white transition-colors mb-2"><ImageIcon size={24} /></button>
            <div className="flex-1 bg-[#262626] rounded-2xl px-4 py-2 flex items-center">
                <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                        if(e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSendMessage(e);
                        }
                    }}
                    rows={1}
                    placeholder="Message..."
                    className="w-full bg-transparent border-none focus:ring-0 text-white placeholder-gray-500 text-base resize-none max-h-32 overflow-y-auto leading-relaxed"
                />
            </div>
            <button 
                type="submit" 
                disabled={!input.trim()}
                className={`mb-2 font-semibold text-sm transition-colors ${input.trim() ? 'text-blue-500 hover:text-blue-400' : 'text-gray-600 cursor-not-allowed'}`}
            >
                Send
            </button>
            </form>
        )}
      </footer>
    </div>
  );
}
