
import React, { useState, useEffect, useRef } from "react";

export default function AIAssistant() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingCustomer, setPendingCustomer] = useState(null);
  const [confirmingCustomer, setConfirmingCustomer] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "আসসালামু আলাইকুম! আমি আপনার SaleInventory AI Assistant। কীভাবে সাহায্য করতে পারি?",
    },
  ]);

  const [isListening, setIsListening] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState("bn-BD");
  const recognitionRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = voiceLanguage;
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setMessage((prev) => prev ? `${prev} ${transcript}` : transcript);
    };

    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;

    return () => {
      recognition.stop();
      recognitionRef.current = null;
    };
  }, [voiceLanguage]);

  const addAssistantMessage = (text) => {
    setMessages((prev) => [...prev, { role: "assistant", text }]);
  };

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

  const confirmCustomer = async () => {
    if (!pendingCustomer || confirmingCustomer) return;

    setConfirmingCustomer(true);

    try {
      const response = await fetch("/api/ai-agent/customer/confirm", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          confirmed: true,
          customer: pendingCustomer,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Customer save failed");
      }

      addAssistantMessage(data.message || "Customer সফলভাবে তৈরি হয়েছে।");
      setPendingCustomer(null);
    } catch (error) {
      addAssistantMessage(`Customer Save করতে সমস্যা হয়েছে: ${error.message}`);
    } finally {
      setConfirmingCustomer(false);
    }
  };

  const cancelCustomer = () => {
    setPendingCustomer(null);
    addAssistantMessage("Customer তৈরি বাতিল করা হয়েছে।");
  };

  const sendMessage = async () => {
    const text = message.trim();

    if (!text || loading || confirmingCustomer) return;

    setMessages((prev) => [...prev, { role: "user", text }]);
    setMessage("");

    // Preview থাকা অবস্থায় yes বললে Confirm হবে।
    if (pendingCustomer && /^(yes|হ্যাঁ|জি|ঠিক আছে|confirm|save)$/i.test(text)) {
      await confirmCustomer();
      return;
    }

    // Preview থাকা অবস্থায় Cancel বললে বাতিল হবে।
    if (pendingCustomer && /^(no|না|cancel|বাতিল)$/i.test(text)) {
      cancelCustomer();
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/ai-agent/chat", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message: text }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Request failed");
      }

      if (data.action === "CREATE_CUSTOMER" && data.needsConfirmation) {
        setPendingCustomer(data.customer);
      }

      addAssistantMessage(data.reply || "কোনো উত্তর পাওয়া যায়নি।");
    } catch (error) {
      addAssistantMessage(`দুঃখিত, সমস্যা হয়েছে: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const styles = {
    page: {
      maxWidth: 900,
      margin: "25px auto",
      padding: "0 15px",
      fontFamily: "Arial, sans-serif",
      color: "#172554",
    },
    card: {
      background: "#fff",
      borderRadius: 18,
      boxShadow: "0 8px 30px rgba(15,23,42,0.08)",
      overflow: "hidden",
      border: "1px solid #e2e8f0",
    },
    header: {
      background: "#172554",
      color: "#fff",
      padding: "22px 24px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      flexWrap: "wrap",
    },
    chat: {
      height: 400,
      overflowY: "auto",
      padding: 20,
      background: "#f8fafc",
    },
    bubble: (isUser) => ({
      maxWidth: "80%",
      padding: "12px 16px",
      borderRadius: isUser ? "16px 16px 3px 16px" : "16px 16px 16px 3px",
      background: isUser ? "#f47b20" : "#fff",
      color: isUser ? "#fff" : "#172554",
      lineHeight: 1.7,
      overflowWrap: "anywhere",
      whiteSpace: "pre-wrap",
      border: isUser ? "none" : "1px solid #e2e8f0",
      boxShadow: "0 2px 5px rgba(0,0,0,0.03)",
    }),
    preview: {
      margin: 18,
      padding: 20,
      background: "#fffaf4",
      border: "1px solid #fed7aa",
      borderRadius: 14,
    },
    inputArea: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: 16,
      borderTop: "1px solid #e2e8f0",
      background: "#fff",
      flexWrap: "wrap",
    },
  };

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        {/* Header */}
        <div style={styles.header}>
          <div>
            <h2 style={{ margin: 0, fontSize: 21 }}>
              SaleInventory AI Assistant
            </h2>
            <p style={{ margin: "7px 0 0", color: "#cbd5e1", fontSize: 13 }}>
              Your Smart Business Assistant
            </p>
          </div>

          <div style={{
            background: "#ffffff18",
            padding: "8px 13px",
            borderRadius: 20,
            fontSize: 12,
          }}>
            <span style={{ color: "#4ade80" }}>●</span> Online · Local Agent
          </div>
        </div>

        {/* Chat */}
        <div style={styles.chat}>
          {messages.map((item, index) => (
            <div
              key={index}
              style={{
                display: "flex",
                justifyContent:
                  item.role === "user" ? "flex-end" : "flex-start",
                marginBottom: 16,
              }}
            >
              <div style={styles.bubble(item.role === "user")}>
                {item.text}
              </div>
            </div>
          ))}

          {loading && (
            <div style={{ color: "#64748b", fontSize: 14 }}>
              Assistant উত্তর তৈরি করছে...
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Customer Preview - Chat এর বাইরে */}
        {pendingCustomer && (
          <div style={styles.preview}>
            <h3 style={{ margin: "0 0 5px", fontSize: 18 }}>
              Customer Preview
            </h3>
            <p style={{ color: "#64748b", fontSize: 13, marginTop: 0 }}>
              সংরক্ষণের আগে তথ্যগুলো যাচাই করুন।
            </p>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 12,
              marginTop: 18,
            }}>
              {[
                ["কাস্টমারের নাম", pendingCustomer.customerName],
                ["মোবাইল", pendingCustomer.mobile || "নেই"],
                ["ঠিকানা", pendingCustomer.address || "নেই"],
                ["ধরন", pendingCustomer.customerType],
                ["Opening Balance", `${pendingCustomer.openingBalance} টাকা`],
              ].map(([label, value]) => (
                <div key={label} style={{
                  padding: 12,
                  background: "#fff",
                  borderRadius: 9,
                  border: "1px solid #e2e8f0",
                }}>
                  <div style={{ color: "#64748b", fontSize: 12 }}>
                    {label}
                  </div>
                  <strong style={{
                    display: "block",
                    marginTop: 5,
                    overflowWrap: "anywhere",
                  }}>
                    {value}
                  </strong>
                </div>
              ))}
            </div>

            <div style={{
              display: "flex",
              gap: 10,
              marginTop: 18,
              flexWrap: "wrap",
            }}>
              <button
                type="button"
                onClick={confirmCustomer}
                disabled={confirmingCustomer}
                style={{
                  padding: "12px 20px",
                  background: "#16a34a",
                  color: "#fff",
                  border: "none",
                  borderRadius: 9,
                  fontWeight: 700,
                  cursor: confirmingCustomer ? "wait" : "pointer",
                }}
              >
                {confirmingCustomer ? "Saving..." : "✓ Confirm & Save"}
              </button>

              <button
                type="button"
                onClick={cancelCustomer}
                disabled={confirmingCustomer}
                style={{
                  padding: "12px 20px",
                  background: "#e2e8f0",
                  color: "#334155",
                  border: "none",
                  borderRadius: 9,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Input */}
        <div style={styles.inputArea}>
          <select
            value={voiceLanguage}
            onChange={(e) => setVoiceLanguage(e.target.value)}
            style={{
              padding: 11,
              border: "1px solid #cbd5e1",
              borderRadius: 9,
              background: "#fff",
              color: "#172554",
            }}
          >
            <option value="bn-BD">বাংলা</option>
            <option value="en-US">English</option>
          </select>

          <button
            type="button"
            onClick={toggleVoiceInput}
            style={{
              width: 44,
              height: 44,
              border: "none",
              borderRadius: 10,
              background: isListening ? "#dc2626" : "#172554",
              color: "#fff",
              fontSize: 19,
              cursor: "pointer",
            }}
            title={isListening ? "Stop Listening" : "Start Voice Input"}
          >
            {isListening ? "■" : "🎤"}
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
              minWidth: 120,
              padding: 13,
              border: "1px solid #cbd5e1",
              borderRadius: 9,
              outline: "none",
              fontSize: 14,
            }}
          />

          <button
            type="button"
            onClick={sendMessage}
            disabled={loading || confirmingCustomer || !message.trim()}
            style={{
              padding: "0 22px",
              height: 44,
              background: "#f47b20",
              color: "#fff",
              border: "none",
              borderRadius: 9,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {loading || confirmingCustomer ? "..." : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}
