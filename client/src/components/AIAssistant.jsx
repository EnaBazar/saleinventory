
import React, { useState, useEffect, useRef } from "react";
import {
  Bot,
  User,
  Send,
  Mic,
  MicOff,
  Sparkles,
  CircleCheck,
  Wallet,
  ShoppingCart,
  RotateCcw,
  TrendingUp,
  MapPin,
  Phone,
  Clock,
  ShieldCheck,
  X,
  Check,
  LoaderCircle,
  MessageCircle,
} from "lucide-react";

export default function AIAssistant() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingCustomer, setPendingCustomer] = useState(null);
  const [confirmingCustomer, setConfirmingCustomer] = useState(false);
const [pendingCustomerUpdate, setPendingCustomerUpdate] = useState(null);
const [confirmingCustomerUpdate, setConfirmingCustomerUpdate] = useState(false);
  const [pendingCustomerPayment, setPendingCustomerPayment] = useState(null);
const [confirmingCustomerPayment, setConfirmingCustomerPayment] = useState(false);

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
  const inputRef = useRef(null);

useEffect(() => {
  chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
}, [messages, loading, pendingCustomer, pendingCustomerUpdate]);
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
      setMessage((prev) =>
        prev ? `${prev} ${transcript}` : transcript
      );
    };

    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;

    return () => {
      recognition.stop();
      recognitionRef.current = null;
    };
  }, [voiceLanguage]);

  const addAssistantMessage = (text, extra = {}) => {
    setMessages((prev) => [
      ...prev,
      { role: "assistant", text, ...extra },
    ]);
  };

  const toggleVoiceInput = () => {
    if (!recognitionRef.current) {
      alert(
        "আপনার Browser Voice Input Support করছে না। Chrome বা Edge ব্যবহার করুন।"
      );
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
      } catch (error) {
        console.error("Voice input error:", error);
      }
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

      addAssistantMessage(
        data.message || "Customer সফলভাবে তৈরি হয়েছে।"
      );

      setPendingCustomer(null);
    } catch (error) {
      addAssistantMessage(
        `Customer Save করতে সমস্যা হয়েছে: ${error.message}`
      );
    } finally {
      setConfirmingCustomer(false);
    }
  };

  const cancelCustomer = () => {
    setPendingCustomer(null);
    addAssistantMessage("Customer তৈরি বাতিল করা হয়েছে।");
  };

const confirmCustomerUpdate = async () => {
  if (!pendingCustomerUpdate || confirmingCustomerUpdate) return;

  setConfirmingCustomerUpdate(true);

  try {
    const response = await fetch(
      "/api/ai-agent/customer/update/confirm",
      {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          confirmed: true,
          customerId: pendingCustomerUpdate.customerId,
          updates: pendingCustomerUpdate.updates,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Customer update failed");
    }

    addAssistantMessage(
      data.message || "কাস্টমারের তথ্য সফলভাবে পরিবর্তন হয়েছে।"
    );

    setPendingCustomerUpdate(null);
  } catch (error) {
    addAssistantMessage(
      `Customer Update করতে সমস্যা হয়েছে: ${error.message}`
    );
  } finally {
    setConfirmingCustomerUpdate(false);
  }
};

const confirmCustomerPayment = async () => {
  if (!pendingCustomerPayment?.token) return;

  setConfirmingCustomerPayment(true);

  try {
    const response = await fetch(
      "/api/ai-agent/customer/payment/confirm",
      {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          confirmed: true,
          token: pendingCustomerPayment.token,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Payment failed");
    }

    addAssistantMessage(data.message || "পেমেন্ট সফলভাবে জমা হয়েছে।");
    setPendingCustomerPayment(null);
  } catch (error) {
    addAssistantMessage(`পেমেন্ট জমা হয়নি: ${error.message}`);
  } finally {
    setConfirmingCustomerPayment(false);
  }
};

const cancelCustomerPayment = () => {
  setPendingCustomerPayment(null);
  addAssistantMessage("পেমেন্ট বাতিল করা হয়েছে। কোনো টাকা জমা হয়নি।");
};

const cancelCustomerUpdate = () => {
  setPendingCustomerUpdate(null);
  addAssistantMessage("কাস্টমারের তথ্য পরিবর্তন বাতিল করা হয়েছে।");
};


 const sendMessage = async () => {
  const text = message.trim();

  if (
    !text ||
    loading ||
    confirmingCustomer ||
    confirmingCustomerUpdate
  ) return;

  setMessages((prev) => [
    ...prev,
    { role: "user", text },
  ]);

  setMessage("");

  // Customer Update Confirmation
  if (
    pendingCustomerUpdate &&
    /^(yes|হ্যাঁ|জি|ঠিক আছে|confirm|save)$/i.test(text)
  ) {
    await confirmCustomerUpdate();
    return;
  }

  if (
    pendingCustomerUpdate &&
    /^(no|না|cancel|বাতিল)$/i.test(text)
  ) {
    cancelCustomerUpdate();
    return;
  }

  // Customer Creation Confirmation
  if (
    pendingCustomer &&
    /^(yes|হ্যাঁ|জি|ঠিক আছে|confirm|save)$/i.test(text)
  ) {
    await confirmCustomer();
    return;
  }

  if (
    pendingCustomer &&
    /^(no|না|cancel|বাতিল)$/i.test(text)
  ) {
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

    if (data.action === "UPDATE_CUSTOMER" && data.needsConfirmation) {
      setPendingCustomerUpdate({
        customerId: data.customerId,
        customerName: data.customerName,
        updates: data.updates,
        oldValues: data.oldValues,
      });
    }
if (data.action === "CUSTOMER_PAYMENT_PREVIEW" && data.needsConfirmation) {
  setPendingCustomerPayment(data.data);
}
    addAssistantMessage(
      data.reply || "কোনো উত্তর পাওয়া যায়নি।",
      data.action === "CUSTOMER_STATEMENT"
        ? { statement: data.data }
        : {}
    );

  } catch (error) {
    addAssistantMessage(
      `সমস্যা হয়েছে: ${error.message}`
    );
  } finally {
    setLoading(false);
  }
};

  const money = (value) =>
    Number(value || 0).toLocaleString("en-US", {
      maximumFractionDigits: 2,
    });

  const formatDate = (date) => {
    if (!date) return "-";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return "-";

    return parsed.toLocaleDateString("en-GB");
  };

  const renderStatement = (statement) => {
    if (!statement?.customer || !statement?.summary) return null;

    const { customer, summary, transactions = [] } = statement;

    const cards = [
      {
        label: "মোট বিক্রি",
        value: summary.totalSales,
        icon: ShoppingCart,
        color: "#2563eb",
        bg: "#eff6ff",
      },
      {
        label: "মোট জমা",
        value: summary.totalPayments,
        icon: Wallet,
        color: "#059669",
        bg: "#ecfdf5",
      },
      {
        label: "Sales Return",
        value: summary.totalSalesReturn,
        icon: RotateCcw,
        color: "#d97706",
        bg: "#fffbeb",
      },
      {
        label: "বর্তমান বকেয়া",
        value: summary.closingBalance,
        icon: TrendingUp,
        color: "#dc2626",
        bg: "#fef2f2",
      },
    ];

    return (
      <div className="ai-statement">
        <div className="ai-customer-info">
          <div className="ai-customer-avatar">
            <User size={24} />
          </div>

          <div className="ai-customer-details">
            <div className="ai-customer-name">
              {customer.customerName}
            </div>

            <div className="ai-customer-meta">
              {customer.mobile && (
                <span>
                  <Phone size={13} />
                  {customer.mobile}
                </span>
              )}

              {customer.address && (
                <span>
                  <MapPin size={13} />
                  {customer.address}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="ai-summary-grid">
          {cards.map((card) => {
            const Icon = card.icon;

            return (
              <div className="ai-summary-card" key={card.label}>
                <div
                  className="ai-summary-icon"
                  style={{
                    background: card.bg,
                    color: card.color,
                  }}
                >
                  <Icon size={19} />
                </div>

                <div className="ai-summary-label">
                  {card.label}
                </div>

                <div className="ai-summary-value">
                  {money(card.value)}
                  <small>৳</small>
                </div>
              </div>
            );
          })}
        </div>

        <div className="ai-extra-summary">
          <div>
            <span>Opening Balance</span>
            <strong>{money(summary.openingBalance)} ৳</strong>
          </div>

          <div>
            <span>Adjustment</span>
            <strong>{money(summary.totalAdjustments)} ৳</strong>
          </div>

          <div>
            <span>মোট দেনা</span>
            <strong>{money(summary.totalDebit)} ৳</strong>
          </div>

          <div>
            <span>মোট জমা ও ক্রেডিট</span>
            <strong>{money(summary.totalCredit)} ৳</strong>
          </div>
        </div>

        <div className="ai-transaction-section">
          <div className="ai-transaction-heading">
            <div>
              <h4>সর্বশেষ লেনদেন</h4>
              <p>Customer transaction history</p>
            </div>

            <span className="ai-transaction-count">
              {transactions.length} টি
            </span>
          </div>

          {transactions.length > 0 ? (
            <div className="ai-table-wrap">
              <table className="ai-transaction-table">
                <thead>
                  <tr>
                    <th>তারিখ</th>
                    <th>ধরন</th>
                    <th>জমা</th>
                    <th>দেনা</th>
                    <th>ব্যালেন্স</th>
                  </tr>
                </thead>

                <tbody>
                  {transactions
                    .slice(-10)
                    .reverse()
                    .map((item, index) => (
                      <tr key={index}>
                        <td>{formatDate(item.date)}</td>

                        <td>
                          <span
                            className={`ai-type-badge ${
                              item.type === "PAYMENT"
                                ? "payment"
                                : item.type === "SALE_RETURN"
                                ? "return"
                                : "sale"
                            }`}
                          >
                            {item.type}
                          </span>
                        </td>

                        <td className="ai-credit">
                          {money(item.credit)}
                        </td>

                        <td className="ai-debit">
                          {money(item.debit)}
                        </td>

                        <td className="ai-balance">
                          {money(item.balanceAfter)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="ai-empty-transactions">
              কোনো লেনদেন পাওয়া যায়নি।
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="ai-page">
      <style>{`
        .ai-page {
          max-width: 1100px;
          margin: 24px auto;
          padding: 0 18px 25px;
          color: #172554;
          font-family: Arial, sans-serif;
        }

        .ai-card {
          background: #fff;
          border: 1px solid #e5eaf1;
          border-radius: 20px;
          overflow: hidden;
          box-shadow: 0 10px 35px rgba(15,23,42,.07);
        }

        .ai-header {
          background: linear-gradient(115deg,#172554,#1e3a70);
          color: white;
          padding: 23px 26px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
          flex-wrap: wrap;
          border-bottom: 4px solid #f47b20;
        }

        .ai-brand {
          display: flex;
          align-items: center;
          gap: 13px;
        }

        .ai-brand-icon {
          width: 48px;
          height: 48px;
          border-radius: 15px;
          display: grid;
          place-items: center;
          background: rgba(255,255,255,.13);
          color: #fff;
        }

        .ai-header h2 {
          margin: 0;
          font-size: 20px;
          font-weight: 750;
        }

        .ai-header p {
          margin: 6px 0 0;
          font-size: 12px;
          color: #cbd5e1;
        }

        .ai-online {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 9px 13px;
          border-radius: 30px;
          background: rgba(255,255,255,.11);
          font-size: 12px;
          color: #e2e8f0;
        }

        .ai-online-dot {
          width: 8px;
          height: 8px;
          background: #4ade80;
          border-radius: 50%;
          box-shadow: 0 0 0 4px rgba(74,222,128,.13);
        }

        .ai-welcome {
          padding: 14px 22px;
          display: flex;
          align-items: center;
          gap: 10px;
          background: #fffaf4;
          border-bottom: 1px solid #f1e7dc;
          color: #854d0e;
          font-size: 13px;
        }

        .ai-chat {
          height: 490px;
          overflow-y: auto;
          padding: 24px;
          background: #f7f9fc;
          scroll-behavior: smooth;
        }

        .ai-message-row {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin-bottom: 23px;
        }

        .ai-message-row.user {
          justify-content: flex-end;
        }

        .ai-message-avatar {
          flex-shrink: 0;
          width: 34px;
          height: 34px;
          border-radius: 11px;
          display: grid;
          place-items: center;
          background: #e8eefb;
          color: #1e3a70;
        }

        .ai-message-row.user .ai-message-avatar {
          background: #fff0e4;
          color: #ea580c;
          order: 2;
        }

        .ai-message-content {
          max-width: 88%;
          min-width: 0;
        }

        .ai-message-name {
          font-size: 11px;
          color: #64748b;
          margin: 0 0 6px 3px;
          font-weight: 700;
        }

        .ai-message-row.user .ai-message-name {
          text-align: right;
        }

        .ai-bubble {
          padding: 13px 16px;
          border-radius: 15px 15px 15px 3px;
          background: #fff;
          border: 1px solid #e5eaf1;
          color: #24334d;
          line-height: 1.75;
          font-size: 14px;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          box-shadow: 0 2px 7px rgba(15,23,42,.025);
        }

        .ai-message-row.user .ai-bubble {
          background: #172554;
          color: #fff;
          border: none;
          border-radius: 15px 15px 3px 15px;
        }

        .ai-statement {
          margin-top: 13px;
          width: 100%;
          max-width: 760px;
          background: #fff;
          border: 1px solid #e5eaf1;
          border-radius: 15px;
          overflow: hidden;
        }

        .ai-customer-info {
          padding: 17px;
          display: flex;
          align-items: center;
          gap: 13px;
          border-bottom: 1px solid #edf0f5;
        }

        .ai-customer-avatar {
          width: 44px;
          height: 44px;
          display: grid;
          place-items: center;
          flex-shrink: 0;
          border-radius: 13px;
          color: #1d4ed8;
          background: #eff6ff;
        }

        .ai-customer-name {
          font-size: 16px;
          font-weight: 750;
          color: #172554;
        }

        .ai-customer-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 8px 14px;
          margin-top: 7px;
          font-size: 12px;
          color: #64748b;
        }

        .ai-customer-meta span {
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .ai-summary-grid {
          display: grid;
          grid-template-columns: repeat(2,minmax(0,1fr));
          gap: 10px;
          padding: 15px;
        }

        .ai-summary-card {
          padding: 14px;
          border: 1px solid #edf0f5;
          border-radius: 12px;
          background: #fff;
          min-width: 0;
        }

        .ai-summary-icon {
          width: 34px;
          height: 34px;
          display: grid;
          place-items: center;
          border-radius: 10px;
          margin-bottom: 10px;
        }

        .ai-summary-label {
          font-size: 12px;
          color: #64748b;
        }

        .ai-summary-value {
          margin-top: 6px;
          font-size: 19px;
          font-weight: 800;
          color: #172554;
          overflow-wrap: anywhere;
        }

        .ai-summary-value small {
          font-size: 12px;
          margin-left: 4px;
          color: #64748b;
        }

        .ai-extra-summary {
          display: grid;
          grid-template-columns: repeat(2,minmax(0,1fr));
          gap: 12px;
          padding: 0 15px 16px;
        }

        .ai-extra-summary div {
          padding: 11px 12px;
          background: #f8fafc;
          border-radius: 9px;
          display: flex;
          justify-content: space-between;
          gap: 8px;
          font-size: 12px;
        }

        .ai-extra-summary span {
          color: #64748b;
        }

        .ai-extra-summary strong {
          color: #172554;
          text-align: right;
        }

        .ai-transaction-section {
          border-top: 1px solid #edf0f5;
          padding: 17px 15px;
        }

        .ai-transaction-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin-bottom: 13px;
        }

        .ai-transaction-heading h4 {
          margin: 0;
          font-size: 14px;
          color: #172554;
        }

        .ai-transaction-heading p {
          margin: 5px 0 0;
          font-size: 11px;
          color: #94a3b8;
        }

        .ai-transaction-count {
          background: #eff6ff;
          color: #1d4ed8;
          padding: 6px 10px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
        }

        .ai-table-wrap {
          width: 100%;
          overflow-x: auto;
        }

        .ai-transaction-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
          white-space: nowrap;
        }

        .ai-transaction-table th {
          padding: 11px 10px;
          text-align: left;
          background: #f8fafc;
          color: #64748b;
          font-weight: 700;
        }

        .ai-transaction-table td {
          padding: 12px 10px;
          border-bottom: 1px solid #edf0f5;
          color: #334155;
        }

        .ai-type-badge {
          display: inline-block;
          padding: 5px 8px;
          border-radius: 6px;
          font-size: 10px;
          font-weight: 700;
        }

        .ai-type-badge.payment {
          background: #dcfce7;
          color: #15803d;
        }

        .ai-type-badge.sale {
          background: #dbeafe;
          color: #1d4ed8;
        }

        .ai-type-badge.return {
          background: #fef3c7;
          color: #b45309;
        }

        .ai-credit {
          color: #059669 !important;
          font-weight: 700;
        }

        .ai-debit {
          color: #dc2626 !important;
          font-weight: 700;
        }

        .ai-balance {
          font-weight: 750;
          color: #172554 !important;
        }

        .ai-empty-transactions {
          text-align: center;
          color: #94a3b8;
          padding: 22px;
          font-size: 13px;
        }

        .ai-typing {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #64748b;
          font-size: 12px;
          margin: 8px 0 15px 45px;
        }

        .ai-typing svg {
          animation: ai-spin 1s linear infinite;
        }

        @keyframes ai-spin {
          to { transform: rotate(360deg); }
        }

        .ai-preview {
          margin: 18px;
          padding: 19px;
          border: 1px solid #fed7aa;
          background: #fffaf4;
          border-radius: 14px;
        }

        .ai-preview h3 {
          margin: 0;
          font-size: 16px;
          color: #9a3412;
        }

        .ai-preview-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit,minmax(170px,1fr));
          gap: 10px;
          margin-top: 15px;
        }

        .ai-preview-item {
          padding: 12px;
          background: #fff;
          border: 1px solid #f1e7dc;
          border-radius: 9px;
          min-width: 0;
        }

        .ai-preview-item span {
          font-size: 11px;
          color: #64748b;
        }

        .ai-preview-item strong {
          display: block;
          margin-top: 5px;
          font-size: 13px;
          overflow-wrap: anywhere;
        }

        .ai-preview-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          margin-top: 17px;
        }

        .ai-action-btn {
          border: none;
          border-radius: 9px;
          padding: 11px 16px;
          display: flex;
          align-items: center;
          gap: 7px;
          font-weight: 700;
          cursor: pointer;
        }

        .ai-confirm {
          background: #16a34a;
          color: #fff;
        }

        .ai-cancel {
          background: #e2e8f0;
          color: #334155;
        }

        .ai-input-area {
          padding: 15px 18px;
          background: #fff;
          border-top: 1px solid #e5eaf1;
        }

        .ai-input-tools {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .ai-language {
          height: 43px;
          padding: 0 10px;
          border: 1px solid #dbe2ea;
          border-radius: 10px;
          background: #fff;
          color: #172554;
          outline: none;
          font-size: 12px;
        }

        .ai-icon-btn {
          width: 43px;
          height: 43px;
          flex-shrink: 0;
          border: 1px solid #dbe2ea;
          border-radius: 10px;
          background: #fff;
          color: #172554;
          display: grid;
          place-items: center;
          cursor: pointer;
        }

        .ai-icon-btn.listening {
          color: #fff;
          background: #dc2626;
          border-color: #dc2626;
          animation: ai-pulse 1.3s infinite;
        }

        @keyframes ai-pulse {
          50% { box-shadow: 0 0 0 6px rgba(220,38,38,.12); }
        }

        .ai-input {
          flex: 1;
          min-width: 0;
          height: 43px;
          padding: 0 14px;
          border: 1px solid #dbe2ea;
          border-radius: 10px;
          outline: none;
          font-size: 14px;
          color: #172554;
        }

        .ai-input:focus {
          border-color: #f47b20;
          box-shadow: 0 0 0 3px rgba(244,123,32,.10);
        }

        .ai-send-btn {
          height: 43px;
          padding: 0 19px;
          display: flex;
          align-items: center;
          gap: 8px;
          background: #f47b20;
          color: white;
          border: none;
          border-radius: 10px;
          font-weight: 750;
          cursor: pointer;
        }

        .ai-send-btn:disabled {
          opacity: .55;
          cursor: not-allowed;
        }

        .ai-footer {
          padding: 11px 15px;
          text-align: center;
          color: #94a3b8;
          background: #fff;
          border-top: 1px solid #f1f5f9;
          font-size: 11px;
        }

        @media (min-width: 700px) {
          .ai-summary-grid {
            grid-template-columns: repeat(4,minmax(0,1fr));
          }
        }

        @media (max-width: 600px) {
          .ai-page {
            margin: 12px auto;
            padding: 0 8px 15px;
          }

          .ai-card {
            border-radius: 14px;
          }

          .ai-header {
            padding: 17px 14px;
          }

          .ai-header h2 {
            font-size: 16px;
          }

          .ai-brand-icon {
            width: 42px;
            height: 42px;
          }

          .ai-chat {
            height: 440px;
            padding: 15px 10px;
          }

          .ai-message-content {
            max-width: 91%;
          }

          .ai-bubble {
            font-size: 13px;
            padding: 11px 12px;
          }

          .ai-customer-meta {
            flex-direction: column;
          }

          .ai-summary-grid {
            gap: 8px;
            padding: 10px;
          }

          .ai-summary-card {
            padding: 11px;
          }

          .ai-summary-value {
            font-size: 16px;
          }

          .ai-extra-summary {
            padding: 0 10px 12px;
            gap: 7px;
          }

          .ai-extra-summary div {
            flex-direction: column;
            gap: 5px;
          }

          .ai-extra-summary strong {
            text-align: left;
          }

          .ai-input-area {
            padding: 11px;
          }

          .ai-input-tools {
            gap: 6px;
          }

          .ai-language {
            width: 82px;
            padding: 0 5px;
          }

          .ai-icon-btn {
            width: 39px;
            height: 43px;
          }

          .ai-send-btn {
            padding: 0 12px;
          }

          .ai-send-btn span {
            display: none;
          }

          .ai-preview {
            margin: 10px;
            padding: 13px;
          }
        }
      `}</style>

      <div className="ai-card">
        {/* Professional Header */}
        <div className="ai-header">
          <div className="ai-brand">
            <div className="ai-brand-icon">
              <Bot size={27} />
            </div>

            <div>
              <h2>SaleInventory AI Assistant</h2>
              <p>Your Intelligent Business Assistant</p>
            </div>
          </div>

          <div className="ai-online">
            <span className="ai-online-dot" />
            Online · Local Agent
          </div>
        </div>

        <div className="ai-welcome">
          <Sparkles size={16} />
          আপনার ব্যবসার হিসাব, কাস্টমার ও বিক্রির তথ্য জানতে লিখুন অথবা কথা বলুন।
        </div>

        {/* Chat */}
        <div className="ai-chat">
          {messages.map((item, index) => (
            <div
              key={index}
              className={`ai-message-row ${
                item.role === "user" ? "user" : ""
              }`}
            >
              <div className="ai-message-avatar">
                {item.role === "user" ? (
                  <User size={18} />
                ) : (
                  <Bot size={19} />
                )}
              </div>

              <div className="ai-message-content">
                <div className="ai-message-name">
                  {item.role === "user" ? "আপনি" : "SaleInventory AI"}
                </div>

                <div className="ai-bubble">{item.text}</div>

                {item.statement && renderStatement(item.statement)}
              </div>
            </div>
          ))}

          {loading && (
            <div className="ai-typing">
              <LoaderCircle size={17} />
              Assistant উত্তর তৈরি করছে...
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Customer Preview */}
        {pendingCustomer && (
          <div className="ai-preview">
            <h3>
              <ShieldCheck
                size={17}
                style={{ verticalAlign: "middle", marginRight: 6 }}
              />
              Customer Preview
            </h3>

            <p style={{ color: "#64748b", fontSize: 12 }}>
              সংরক্ষণের আগে কাস্টমারের তথ্যগুলো যাচাই করুন।
            </p>

            <div className="ai-preview-grid">
              {[
                ["কাস্টমারের নাম", pendingCustomer.customerName],
                ["মোবাইল", pendingCustomer.mobile || "নেই"],
                ["ঠিকানা", pendingCustomer.address || "নেই"],
                ["ধরন", pendingCustomer.customerType],
                [
                  "Opening Balance",
                  `${money(pendingCustomer.openingBalance)} টাকা`,
                ],
              ].map(([label, value]) => (
                <div className="ai-preview-item" key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>

            <div className="ai-preview-actions">
              <button
                type="button"
                className="ai-action-btn ai-confirm"
                onClick={confirmCustomer}
                disabled={confirmingCustomer}
              >
                {confirmingCustomer ? (
                  <LoaderCircle size={17} />
                ) : (
                  <Check size={17} />
                )}
                {confirmingCustomer ? "Saving..." : "Confirm & Save"}
              </button>

              <button
                type="button"
                className="ai-action-btn ai-cancel"
                onClick={cancelCustomer}
                disabled={confirmingCustomer}
              >
                <X size={17} />
                Cancel
              </button>
            </div>
          </div>
        )}

{/* Customer Update Preview */}
{pendingCustomerUpdate && (
  <div className="ai-preview">
    <h3>
      <ShieldCheck
        size={17}
        style={{ verticalAlign: "middle", marginRight: 6 }}
      />
      Customer Update Preview
    </h3>

    <p style={{ color: "#64748b", fontSize: 12 }}>
      সংরক্ষণের আগে পুরোনো ও নতুন তথ্য যাচাই করুন।
    </p>

    <div className="ai-preview-grid">
      <div className="ai-preview-item">
        <span>কাস্টমারের নাম</span>
        <strong>{pendingCustomerUpdate.customerName}</strong>
      </div>

      {Object.entries(pendingCustomerUpdate.updates).map(
        ([field, newValue]) => {
          const labels = {
            customerName: "কাস্টমারের নাম",
            mobile: "মোবাইল নম্বর",
            alternateMobile: "বিকল্প মোবাইল",
            address: "ঠিকানা",
            companyName: "কোম্পানির নাম",
            contactPerson: "Contact Person",
            customerType: "কাস্টমারের ধরন",
            notes: "নোট",
            isActive: "Active Status",
          };

          return (
            <div className="ai-preview-item" key={field}>
              <span>{labels[field] || field}</span>
              <div>
                <div>
                  <small>আগের তথ্য:</small>
                  <strong>
                    {pendingCustomerUpdate.oldValues[field] || "নেই"}
                  </strong>
                </div>

                <div style={{ marginTop: 8 }}>
                  <small>নতুন তথ্য:</small>
                  <strong>{String(newValue)}</strong>
                </div>
              </div>
            </div>
          );
        }
      )}
    </div>

    <div className="ai-preview-actions">
      <button
        type="button"
        className="ai-action-btn ai-confirm"
        onClick={confirmCustomerUpdate}
        disabled={confirmingCustomerUpdate}
      >
        {confirmingCustomerUpdate ? (
          <LoaderCircle size={17} />
        ) : (
          <Check size={17} />
        )}
        {confirmingCustomerUpdate ? "Saving..." : "Confirm Update"}
      </button>

      <button
        type="button"
        className="ai-action-btn ai-cancel"
        onClick={cancelCustomerUpdate}
        disabled={confirmingCustomerUpdate}
      >
        <X size={17} />
        Cancel
      </button>
    </div>
  </div>
)}


{/* Customer Payment Preview */}
{pendingCustomerPayment && (
  <div className="ai-preview">
    <h3>
      <ShieldCheck
        size={17}
        style={{ verticalAlign: "middle", marginRight: 6 }}
      />
      Customer Payment Preview
    </h3>

    <p style={{ color: "#64748b", fontSize: 12 }}>
      টাকা জমা দেওয়ার আগে তথ্যগুলো যাচাই করুন।
    </p>

    <div className="ai-preview-grid">
      <div className="ai-preview-item">
        <span>কাস্টমারের নাম</span>
        <strong>{pendingCustomerPayment.customerName}</strong>
      </div>

      <div className="ai-preview-item">
        <span>জমার পরিমাণ</span>
        <strong>
          ৳{Number(pendingCustomerPayment.amount || 0).toLocaleString("en-US")}
        </strong>
      </div>

      <div className="ai-preview-item">
        <span>পেমেন্ট পদ্ধতি</span>
        <strong>{pendingCustomerPayment.paymentMethod}</strong>
      </div>

      <div className="ai-preview-item">
        <span>অ্যাকাউন্ট</span>
        <strong>
          {pendingCustomerPayment.accountName || "প্রযোজ্য নয়"}
        </strong>
      </div>
    </div>

    <div className="ai-preview-actions">
      <button
        type="button"
        className="ai-action-btn ai-confirm"
        onClick={confirmCustomerPayment}
        disabled={confirmingCustomerPayment}
      >
        {confirmingCustomerPayment ? (
          <LoaderCircle size={17} />
        ) : (
          <Check size={17} />
        )}
        {confirmingCustomerPayment ? "Saving..." : "Confirm Payment"}
      </button>

      <button
        type="button"
        className="ai-action-btn ai-cancel"
        onClick={cancelCustomerPayment}
        disabled={confirmingCustomerPayment}
      >
        <X size={17} />
        Cancel
      </button>
    </div>
  </div>
)}

        {/* Input Area */}
        <div className="ai-input-area">
          <div className="ai-input-tools">
            <select
              className="ai-language"
              value={voiceLanguage}
              onChange={(e) => setVoiceLanguage(e.target.value)}
              aria-label="Voice language"
            >
              <option value="bn-BD">বাংলা</option>
              <option value="en-US">English</option>
            </select>

            <button
              type="button"
              className={`ai-icon-btn ${
                isListening ? "listening" : ""
              }`}
              onClick={toggleVoiceInput}
              title={isListening ? "Stop Listening" : "Voice Input"}
            >
              {isListening ? <MicOff size={19} /> : <Mic size={19} />}
            </button>

            <input
              ref={inputRef}
              className="ai-input"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") sendMessage();
              }}
              placeholder="আপনার কথা লিখুন..."
              disabled={loading || confirmingCustomer || confirmingCustomerUpdate}
            />

            <button
              type="button"
              className="ai-send-btn"
              onClick={sendMessage}
              disabled={
                loading || confirmingCustomer || !message.trim()
              }
            >
              {loading || confirmingCustomer ? (
                <LoaderCircle size={18} />
              ) : (
                <Send size={17} />
              )}
              <span>Send</span>
            </button>
          </div>
        </div>

        <div className="ai-footer">
          <MessageCircle
            size={12}
            style={{ verticalAlign: "middle", marginRight: 5 }}
          />
          © 2026 SaleInventory ERP · Smart Business Assistant
        </div>
      </div>
    </div>
  );
}
