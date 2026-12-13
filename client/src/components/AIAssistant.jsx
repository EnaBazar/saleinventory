
import React, { useState, useEffect, useRef } from "react";

export default function AIAssistant() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
 
 
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "আসসালামু আলাইকুম! আমি আপনার SaleInventory AI Assistant। কীভাবে সাহায্য করতে পারি?"
    }
  ]);
const [isListening, setIsListening] = useState(false);
const [voiceLanguage, setVoiceLanguage] = useState("bn-BD");
const recognitionRef = useRef(null);

useEffect(() => {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    console.warn("Speech Recognition is not supported in this browser.");
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = voiceLanguage;
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onstart = () => {
    setIsListening(true);
  };

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    setMessage((prev) => prev ? `${prev} ${transcript}` : transcript);
  };

  recognition.onerror = () => {
    setIsListening(false);
  };

  recognition.onend = () => {
    setIsListening(false);
  };

  recognitionRef.current = recognition;

  return () => {
    recognition.stop();
    recognitionRef.current = null;
  };
}, [voiceLanguage]);



const toggleVoiceInput = () => {
  if (!recognitionRef.current) {
    alert("আপনার Browser Voice Input Support করছে না। Chrome বা Edge ব্যবহার করুন।");
    return;
  }

  if (isListening) {
    recognitionRef.current.stop();
  } else {
    recognitionRef.current.start();
  }
};

  const sendMessage = async () => {
    const text = message.trim();

    if (!text || loading) return;

    setMessages((prev) => [...prev, { role: "user", text }]);
    setMessage("");
    setLoading(true);

    try {
      const response = await fetch(
        "http://localhost:5000/api/ai-agent/chat",
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ message: text })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Request failed");
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.reply || "কোনো উত্তর পাওয়া যায়নি।"
        }
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `দুঃখিত, সমস্যা হয়েছে: ${error.message}`
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      maxWidth: 850,
      margin: "30px auto",
      padding: 20,
      background: "#fff",
      borderRadius: 16,
      boxShadow: "0 4px 20px rgba(0,0,0,0.08)"
    }}>
      <div style={{
        background: "#172554",
        color: "#fff",
        padding: 20,
        borderRadius: 12,
        marginBottom: 20
      }}>
        <h2 style={{ margin: 0 }}>SaleInventory AI Assistant</h2>
        <p style={{ margin: "7px 0 0", color: "#cbd5e1" }}>
          Online · Demo Mode
        </p>
      </div>

      <div style={{
        minHeight: 350,
        maxHeight: 450,
        overflowY: "auto",
        padding: 10
      }}>
        {messages.map((item, index) => (
          <div
            key={index}
            style={{
              display: "flex",
              justifyContent:
                item.role === "user" ? "flex-end" : "flex-start",
              marginBottom: 14
            }}
          >
            <div style={{
              maxWidth: "80%",
              padding: "12px 16px",
              borderRadius: 14,
              background:
                item.role === "user" ? "#f47b20" : "#f1f5f9",
              color: item.role === "user" ? "#fff" : "#172554",
              lineHeight: 1.6,
              overflowWrap: "anywhere"
            }}>
              {item.text}
            </div>
          </div>
        ))}

        {loading && (
          <p style={{ color: "#64748b" }}>AI উত্তর তৈরি করছে...</p>
        )}
      </div>

      <div style={{
        display: "flex",
        gap: 10,
        marginTop: 15
      }}>
<select
  value={voiceLanguage}
  onChange={(e) => setVoiceLanguage(e.target.value)}
  style={{
    width: 105,
    border: "1px solid #cbd5e1",
    borderRadius: 10,
    padding: "8px",
    background: "#fff",
    fontSize: 13
  }}
>
  <option value="bn-BD">বাংলা</option>
  <option value="en-US">English</option>
</select>

        <button
  type="button"
  onClick={toggleVoiceInput}
  style={{
    width: 48,
    minWidth: 48,
    border: "none",
    borderRadius: 10,
    background: isListening ? "#dc2626" : "#172554",
    color: "#fff",
    fontSize: 20,
    cursor: "pointer"
  }}
  title={isListening ? "Stop Listening" : "Start Voice Input"}
>
  {isListening ? "⏹" : "🎤"}
</button>
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") sendMessage();
          }}
          placeholder="আপনার কথা লিখুন..."
          style={{
            flex: 1,
            minWidth: 0,
            padding: 14,
            border: "1px solid #cbd5e1",
            borderRadius: 10,
            fontSize: 15
          }}
        />

        <button
          onClick={sendMessage}
          disabled={loading || !message.trim()}
          style={{
            padding: "0 22px",
            background: "#f47b20",
            color: "#fff",
            border: "none",
            borderRadius: 10,
            fontWeight: 700,
            cursor: "pointer"
          }}
        >
          {loading ? "..." : "Send"}
        </button>
      </div>
    </div>
  );
}
