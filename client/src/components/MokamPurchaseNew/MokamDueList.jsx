
import React, { useEffect, useState } from "react";
import {
  Wallet,
  ChevronDown,
  ChevronUp,
  CreditCard,
  RefreshCw,
  Store,
  ShoppingBag,
  CheckCircle2,
  AlertCircle,
  CalendarDays,
  UserRound,
  X,
  Banknote,
  FileText,
  ArrowUpRight,
} from "lucide-react";
import toast from "react-hot-toast";

export default function MokamDueList({ apiRequest }) {
  const [dueList, setDueList] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedMokam, setExpandedMokam] = useState(null);

  const [showPayment, setShowPayment] = useState(false);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);

  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    date: new Date().toISOString().slice(0, 10),
    method: "CASH",
    note: "",
  });

  async function loadDueList() {
    try {
      setLoading(true);

      const [dueResponse, purchaseResponse] = await Promise.all([
        apiRequest("/mokam-purchase/due-list"),
        apiRequest("/mokam-purchase"),
      ]);

      setDueList(dueResponse.dueList || []);
      setPurchases(purchaseResponse.purchases || []);
    } catch (error) {
      toast.error(error.message || "Due List load failed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDueList();
  }, []);

  function getProductPaid(product) {
    return (product.payments || []).reduce(
      (sum, payment) => sum + Number(payment.amount || 0),
      0
    );
  }

  function getProductDue(product) {
    return Math.max(
      0,
      Number(product.amount || 0) - getProductPaid(product)
    );
  }

  function openPayment(purchase, product) {
    setSelected({ purchase, product });
    setPaymentForm({
      amount: "",
      date: new Date().toISOString().slice(0, 10),
      method: "CASH",
      note: "",
    });
    setShowPayment(true);
  }

  async function savePayment() {
    if (!selected || saving) return;

    const amount = Number(paymentForm.amount);
    const due = getProductDue(selected.product);

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("সঠিক Payment Amount লিখুন");
      return;
    }

    if (amount > due) {
      toast.error(`সর্বোচ্চ বকেয়া ${due.toFixed(2)} টাকা`);
      return;
    }

    try {
      setSaving(true);

      await apiRequest(
        `/mokam-purchase/${selected.purchase._id}/products/${encodeURIComponent(
          selected.product.localId
        )}/payments`,
        {
          method: "POST",
          body: JSON.stringify(paymentForm),
        }
      );

      toast.success("Payment Saved Successfully");
      setShowPayment(false);
      setSelected(null);

      await loadDueList();
    } catch (error) {
      toast.error(error.message || "Payment Save Failed");
    } finally {
      setSaving(false);
    }
  }

  function getMokamPurchases(mokamName) {
    return purchases.filter(
      (purchase) =>
        purchase.mokamName === mokamName &&
        Number(purchase.totalDue || 0) > 0
    );
  }

  function money(value) {
    return Number(value || 0).toLocaleString("en-BD", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  const totalPurchase = dueList.reduce(
    (sum, market) => sum + Number(market.totalPurchase || 0),
    0
  );

  const totalPaid = dueList.reduce(
    (sum, market) => sum + Number(market.totalPaid || 0),
    0
  );

  const totalDue = dueList.reduce(
    (sum, market) => sum + Number(market.totalDue || 0),
    0
  );

  const totalMarkets = dueList.length;

  return (
    <div className="mokam-due-page">
      <style>{`
        .mokam-due-page {
          padding: 22px;
          color: #172554;
          min-height: 100%;
          background: #f8fafc;
        }

        .mokam-due-page * {
          box-sizing: border-box;
        }

        .mokam-due-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
          flex-wrap: wrap;
          margin-bottom: 23px;
        }

        .mokam-due-title {
          display: flex;
          align-items: center;
          gap: 13px;
        }

        .mokam-due-title-icon {
          width: 49px;
          height: 49px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #fff0e5;
          color: #f47b20;
          border-radius: 14px;
        }

        .mokam-due-title h2 {
          margin: 0;
          font-size: 23px;
          font-weight: 800;
          letter-spacing: -.5px;
          color: #172554;
        }

        .mokam-due-title p {
          margin: 5px 0 0;
          color: #64748b;
          font-size: 13px;
        }

        .mokam-refresh-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          border: 1px solid #e2e8f0;
          background: #fff;
          color: #334155;
          border-radius: 10px;
          padding: 11px 16px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: .2s;
        }

        .mokam-refresh-btn:hover {
          border-color: #f47b20;
          color: #f47b20;
          background: #fffaf6;
        }

        .mokam-summary-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 15px;
          margin-bottom: 24px;
        }

        .mokam-summary-card {
          background: #fff;
          border: 1px solid #e8edf4;
          border-radius: 14px;
          padding: 18px;
          min-width: 0;
          box-shadow: 0 2px 8px rgba(15, 23, 42, .025);
        }

        .mokam-summary-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          margin-bottom: 15px;
        }

        .mokam-summary-label {
          color: #64748b;
          font-size: 12px;
          font-weight: 700;
        }

        .mokam-summary-icon {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .mokam-summary-value {
          font-size: clamp(17px, 2vw, 23px);
          font-weight: 800;
          color: #172554;
          overflow-wrap: anywhere;
        }

        .mokam-summary-sub {
          color: #94a3b8;
          font-size: 11px;
          margin-top: 6px;
        }

        .mokam-section-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin: 0 0 13px;
        }

        .mokam-section-heading h3 {
          margin: 0;
          color: #172554;
          font-size: 16px;
          font-weight: 800;
        }

        .mokam-section-count {
          background: #fff0e5;
          color: #d9630b;
          border-radius: 20px;
          padding: 5px 10px;
          font-size: 11px;
          font-weight: 800;
        }

        .mokam-market-card {
          background: #fff;
          border: 1px solid #e5eaf1;
          border-radius: 14px;
          overflow: hidden;
          margin-bottom: 13px;
          box-shadow: 0 2px 7px rgba(15, 23, 42, .025);
          transition: border-color .2s, box-shadow .2s;
        }

        .mokam-market-card.open {
          border-color: #f4b17f;
          box-shadow: 0 5px 18px rgba(244, 123, 32, .07);
        }

        .mokam-market-toggle {
          width: 100%;
          border: none;
          background: #fff;
          padding: 17px 19px;
          cursor: pointer;
          text-align: left;
          color: inherit;
        }

        .mokam-market-toggle:hover {
          background: #fffdfa;
        }

        .mokam-market-main {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
        }

        .mokam-market-name-wrap {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }

        .mokam-market-icon {
          width: 43px;
          height: 43px;
          border-radius: 12px;
          background: #fff0e5;
          color: #f47b20;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .mokam-market-name {
          font-size: 15px;
          font-weight: 800;
          color: #172554;
          overflow-wrap: anywhere;
        }

        .mokam-market-count {
          color: #94a3b8;
          font-size: 11px;
          margin-top: 5px;
        }

        .mokam-market-due {
          text-align: right;
          flex-shrink: 0;
        }

        .mokam-market-due small {
          display: block;
          color: #94a3b8;
          font-size: 10px;
          font-weight: 700;
          margin-bottom: 4px;
        }

        .mokam-market-due strong {
          color: #dc2626;
          font-size: 19px;
          font-weight: 800;
        }

        .mokam-market-bottom {
          display: flex;
          align-items: center;
          gap: 20px;
          flex-wrap: wrap;
          padding-left: 55px;
          margin-top: 13px;
        }

        .mokam-market-stat {
          color: #64748b;
          font-size: 12px;
        }

        .mokam-market-stat strong {
          color: #334155;
          font-weight: 800;
          margin-left: 4px;
        }

        .mokam-market-stat.paid strong {
          color: #15803d;
        }

        .mokam-market-details {
          padding: 16px;
          border-top: 1px solid #edf0f5;
          background: #fbfcfe;
        }

        .mokam-purchase-block {
          background: #fff;
          border: 1px solid #e8edf4;
          border-radius: 11px;
          margin-bottom: 13px;
          overflow: hidden;
        }

        .mokam-purchase-block:last-child {
          margin-bottom: 0;
        }

        .mokam-purchase-info {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          padding: 13px 15px;
          border-bottom: 1px solid #edf0f5;
        }

        .mokam-purchase-date {
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 12px;
          color: #334155;
          font-weight: 800;
        }

        .mokam-purchase-sender {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #64748b;
          font-size: 11px;
        }

        .mokam-table-wrap {
          width: 100%;
          overflow-x: auto;
        }

        .mokam-due-table {
          width: 100%;
          min-width: 680px;
          border-collapse: collapse;
          font-size: 12px;
        }

        .mokam-due-table th {
          background: #f8fafc;
          color: #64748b;
          padding: 12px 13px;
          text-align: left;
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: .4px;
          white-space: nowrap;
        }

        .mokam-due-table td {
          padding: 12px 13px;
          border-top: 1px solid #f0f2f6;
          color: #475569;
          white-space: nowrap;
        }

        .mokam-due-table tbody tr:hover {
          background: #fffaf6;
        }

        .mokam-farmer-name {
          color: #172554 !important;
          font-weight: 800;
        }

        .mokam-product-name {
          color: #64748b;
          font-weight: 600;
        }

        .mokam-paid-amount {
          color: #15803d !important;
          font-weight: 700;
        }

        .mokam-due-amount {
          color: #dc2626 !important;
          font-weight: 800;
        }

        .mokam-paid-btn {
          border: none;
          border-radius: 7px;
          background: #15803d;
          color: #fff;
          padding: 8px 12px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 800;
          cursor: pointer;
          transition: .2s;
        }

        .mokam-paid-btn:hover {
          background: #166534;
          transform: translateY(-1px);
        }

        .mokam-empty-state {
          background: #fff;
          border: 1px dashed #cbd5e1;
          border-radius: 15px;
          padding: 48px 20px;
          text-align: center;
        }

        .mokam-empty-icon {
          width: 62px;
          height: 62px;
          border-radius: 18px;
          background: #f1f5f9;
          color: #94a3b8;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 14px;
        }

        .mokam-empty-state h3 {
          color: #334155;
          font-size: 16px;
          margin: 0 0 6px;
        }

        .mokam-empty-state p {
          color: #94a3b8;
          font-size: 12px;
          margin: 0;
        }

        .mokam-payment-overlay {
          position: fixed;
          inset: 0;
          z-index: 9999;
          background: rgba(15, 23, 42, .62);
          backdrop-filter: blur(4px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 15px;
        }

        .mokam-payment-modal {
          background: #fff;
          width: 100%;
          max-width: 470px;
          max-height: 92vh;
          overflow-y: auto;
          border-radius: 17px;
          box-shadow: 0 20px 60px rgba(0, 0, 0, .2);
          animation: mokamModalIn .2s ease-out;
        }

        @keyframes mokamModalIn {
          from { opacity: 0; transform: translateY(10px) scale(.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .mokam-modal-header {
          padding: 19px 21px;
          background: #172554;
          color: #fff;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
        }

        .mokam-modal-heading {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .mokam-modal-heading h3 {
          margin: 0;
          font-size: 16px;
          font-weight: 800;
        }

        .mokam-modal-close {
          border: none;
          background: rgba(255,255,255,.13);
          color: #fff;
          width: 32px;
          height: 32px;
          border-radius: 8px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .mokam-modal-body {
          padding: 21px;
        }

        .mokam-payment-person {
          background: #fff7ed;
          border: 1px solid #fed7aa;
          border-radius: 10px;
          padding: 12px;
          margin-bottom: 15px;
        }

        .mokam-payment-person strong {
          color: #172554;
          font-size: 13px;
        }

        .mokam-payment-person p {
          margin: 5px 0 0;
          color: #9a5a2c;
          font-size: 11px;
        }

        .mokam-payment-due-box {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          padding: 13px 14px;
          background: #fff1f2;
          border-radius: 9px;
          margin-bottom: 18px;
        }

        .mokam-payment-due-box span {
          color: #9f1239;
          font-size: 12px;
          font-weight: 700;
        }

        .mokam-payment-due-box strong {
          color: #dc2626;
          font-size: 18px;
          font-weight: 800;
        }

        .mokam-form-group {
          margin-bottom: 14px;
        }

        .mokam-form-group label {
          display: block;
          color: #334155;
          font-size: 12px;
          font-weight: 800;
          margin-bottom: 7px;
        }

        .mokam-form-control {
          width: 100%;
          border: 1px solid #dbe2ea;
          background: #fff;
          color: #172554;
          border-radius: 9px;
          padding: 11px 12px;
          font-size: 13px;
          outline: none;
          transition: .2s;
          font-family: inherit;
        }

        .mokam-form-control:focus {
          border-color: #f47b20;
          box-shadow: 0 0 0 3px rgba(244, 123, 32, .1);
        }

        .mokam-modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 9px;
          margin-top: 20px;
          padding-top: 15px;
          border-top: 1px solid #edf0f5;
        }

        .mokam-cancel-btn {
          padding: 10px 16px;
          border: 1px solid #dbe2ea;
          border-radius: 8px;
          background: #fff;
          color: #475569;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
        }

        .mokam-save-btn {
          padding: 10px 17px;
          border: none;
          border-radius: 8px;
          background: #f47b20;
          color: #fff;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
        }

        .mokam-save-btn:hover {
          background: #df6810;
        }

        .mokam-save-btn:disabled,
        .mokam-cancel-btn:disabled,
        .mokam-refresh-btn:disabled {
          opacity: .6;
          cursor: not-allowed;
        }

        @media (max-width: 1000px) {
          .mokam-summary-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 600px) {
          .mokam-due-page {
            padding: 13px;
          }

          .mokam-due-title h2 {
            font-size: 19px;
          }

          .mokam-due-title-icon {
            width: 43px;
            height: 43px;
          }

          .mokam-summary-grid {
            gap: 9px;
          }

          .mokam-summary-card {
            padding: 13px;
            border-radius: 11px;
          }

          .mokam-summary-value {
            font-size: 17px;
          }

          .mokam-market-toggle {
            padding: 13px;
          }

          .mokam-market-main {
            align-items: flex-start;
          }

          .mokam-market-due strong {
            font-size: 16px;
          }

          .mokam-market-bottom {
            padding-left: 0;
            gap: 12px;
          }

          .mokam-market-details {
            padding: 10px;
          }

          .mokam-purchase-info {
            padding: 11px;
          }

          .mokam-payment-modal {
            border-radius: 13px;
          }

          .mokam-modal-body {
            padding: 15px;
          }
        }
      `}</style>

      {/* HEADER */}
      <div className="mokam-due-header">
        <div className="mokam-due-title">
          <div className="mokam-due-title-icon">
            <Wallet size={25} />
          </div>
          <div>
            <h2>Mokam Due List</h2>
            <p>Final Purchase অনুযায়ী বাজারের বকেয়া হিসাব</p>
          </div>
        </div>

        <button
          className="mokam-refresh-btn"
          onClick={loadDueList}
          disabled={loading}
        >
          <RefreshCw size={15} />
          {loading ? "Loading..." : "Refresh Data"}
        </button>
      </div>

      {/* SUMMARY */}
      <div className="mokam-summary-grid">
        <div className="mokam-summary-card">
          <div className="mokam-summary-top">
            <span className="mokam-summary-label">Total Markets</span>
            <div
              className="mokam-summary-icon"
              style={{ background: "#eff6ff", color: "#2563eb" }}
            >
              <Store size={19} />
            </div>
          </div>
          <div className="mokam-summary-value">{totalMarkets}</div>
          <div className="mokam-summary-sub">Markets with outstanding due</div>
        </div>

        <div className="mokam-summary-card">
          <div className="mokam-summary-top">
            <span className="mokam-summary-label">Total Purchase</span>
            <div
              className="mokam-summary-icon"
              style={{ background: "#fff7ed", color: "#ea580c" }}
            >
              <ShoppingBag size={19} />
            </div>
          </div>
          <div className="mokam-summary-value">৳ {money(totalPurchase)}</div>
          <div className="mokam-summary-sub">Purchase amount of due markets</div>
        </div>

        <div className="mokam-summary-card">
          <div className="mokam-summary-top">
            <span className="mokam-summary-label">Total Paid</span>
            <div
              className="mokam-summary-icon"
              style={{ background: "#f0fdf4", color: "#16a34a" }}
            >
              <CheckCircle2 size={19} />
            </div>
          </div>
          <div className="mokam-summary-value" style={{ color: "#15803d" }}>
            ৳ {money(totalPaid)}
          </div>
          <div className="mokam-summary-sub">Payment completed so far</div>
        </div>

        <div className="mokam-summary-card">
          <div className="mokam-summary-top">
            <span className="mokam-summary-label">Total Outstanding</span>
            <div
              className="mokam-summary-icon"
              style={{ background: "#fff1f2", color: "#dc2626" }}
            >
              <AlertCircle size={19} />
            </div>
          </div>
          <div className="mokam-summary-value" style={{ color: "#dc2626" }}>
            ৳ {money(totalDue)}
          </div>
          <div className="mokam-summary-sub">Remaining amount to be paid</div>
        </div>
      </div>

      {/* MARKET LIST */}
      <div className="mokam-section-heading">
        <h3>Market Wise Outstanding</h3>
        <span className="mokam-section-count">
          {totalMarkets} Markets
        </span>
      </div>

      {loading ? (
        <div className="mokam-empty-state">
          <div className="mokam-empty-icon">
            <RefreshCw size={27} />
          </div>
          <h3>Loading Due List...</h3>
          <p>Please wait while data is loading</p>
        </div>
      ) : dueList.length === 0 ? (
        <div className="mokam-empty-state">
          <div className="mokam-empty-icon">
            <CheckCircle2 size={30} />
          </div>
          <h3>কোনো বকেয়া নেই</h3>
          <p>আপনার সব Final Purchase-এর Payment হিসাব আপডেট আছে</p>
        </div>
      ) : (
        dueList.map((market) => {
          const isOpen = expandedMokam === market.mokamName;
          const marketPurchases = getMokamPurchases(market.mokamName);

          return (
            <div
              key={market.mokamName}
              className={`mokam-market-card ${isOpen ? "open" : ""}`}
            >
              <button
                className="mokam-market-toggle"
                onClick={() =>
                  setExpandedMokam(
                    isOpen ? null : market.mokamName
                  )
                }
              >
                <div className="mokam-market-main">
                  <div className="mokam-market-name-wrap">
                    <div className="mokam-market-icon">
                      <Store size={21} />
                    </div>
                    <div>
                      <div className="mokam-market-name">
                        {market.mokamName}
                      </div>
                      <div className="mokam-market-count">
                        {market.purchaseCount} টি Final Purchase
                      </div>
                    </div>
                  </div>

                  <div className="mokam-market-due">
                    <small>OUTSTANDING DUE</small>
                    <strong>৳ {money(market.totalDue)}</strong>
                  </div>

                  <div style={{ color: "#94a3b8" }}>
                    {isOpen ? (
                      <ChevronUp size={21} />
                    ) : (
                      <ChevronDown size={21} />
                    )}
                  </div>
                </div>

                <div className="mokam-market-bottom">
                  <span className="mokam-market-stat">
                    Purchase:
                    <strong>৳ {money(market.totalPurchase)}</strong>
                  </span>
                  <span className="mokam-market-stat paid">
                    Paid:
                    <strong>৳ {money(market.totalPaid)}</strong>
                  </span>
                </div>
              </button>

              {isOpen && (
                <div className="mokam-market-details">
                  {marketPurchases.length === 0 ? (
                    <div style={{ padding: 15, color: "#64748b", fontSize: 12 }}>
                      এই Mokam-এ কোনো বকেয়া Purchase পাওয়া যায়নি।
                    </div>
                  ) : (
                    marketPurchases.map((purchase) => (
                      <div
                        key={purchase._id}
                        className="mokam-purchase-block"
                      >
                        <div className="mokam-purchase-info">
                          <div className="mokam-purchase-date">
                            <CalendarDays size={15} color="#f47b20" />
                            Purchase Date:{" "}
                            {new Date(purchase.purchaseDate).toLocaleDateString(
                              "en-GB"
                            )}
                          </div>

                          <div className="mokam-purchase-sender">
                            <UserRound size={14} />
                            Sender: {purchase.senderName || "-"}
                          </div>
                        </div>

                        <div className="mokam-table-wrap">
                          <table className="mokam-due-table">
                            <thead>
                              <tr>
                                <th>Farmer</th>
                                <th>Product</th>
                                <th>Amount</th>
                                <th>Paid</th>
                                <th>Due Amount</th>
                                <th>Action</th>
                              </tr>
                            </thead>

                            <tbody>
                              {(purchase.products || [])
                                .filter((product) => getProductDue(product) > 0)
                                .map((product, index) => (
                                  <tr key={product.localId || index}>
                                    <td className="mokam-farmer-name">
                                      {product.farmerName || "-"}
                                    </td>
                                    <td className="mokam-product-name">
                                      {product.productName || "-"}
                                    </td>
                                    <td>৳ {money(product.amount)}</td>
                                    <td className="mokam-paid-amount">
                                      ৳ {money(getProductPaid(product))}
                                    </td>
                                    <td className="mokam-due-amount">
                                      ৳ {money(getProductDue(product))}
                                    </td>
                                    <td>
                                      <button
                                        className="mokam-paid-btn"
                                        onClick={() =>
                                          openPayment(purchase, product)
                                        }
                                      >
                                        <CreditCard size={14} />
                                        Paid
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })
      )}

      {/* PAYMENT MODAL */}
      {showPayment && selected && (
        <div
          className="mokam-payment-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setShowPayment(false);
              setSelected(null);
            }
          }}
        >
          <div className="mokam-payment-modal">
            <div className="mokam-modal-header">
              <div className="mokam-modal-heading">
                <div
                  style={{
                    width: 35,
                    height: 35,
                    borderRadius: 9,
                    background: "rgba(255,255,255,.13)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Banknote size={19} />
                </div>
                <h3>Farmer Payment</h3>
              </div>

              <button
                className="mokam-modal-close"
                onClick={() => {
                  if (!saving) {
                    setShowPayment(false);
                    setSelected(null);
                  }
                }}
                disabled={saving}
              >
                <X size={18} />
              </button>
            </div>

            <div className="mokam-modal-body">
              <div className="mokam-payment-person">
                <strong>
                  {selected.product.farmerName || "Unknown Farmer"}
                </strong>
                <p>
                  Product: {selected.product.productName || "-"}
                </p>
              </div>

              <div className="mokam-payment-due-box">
                <span>Current Outstanding Due</span>
                <strong>
                  ৳ {money(getProductDue(selected.product))}
                </strong>
              </div>

              <div className="mokam-form-group">
                <label>Payment Amount (৳)</label>
                <input
                  className="mokam-form-control"
                  type="number"
                  min="0.01"
                  max={getProductDue(selected.product)}
                  step="0.01"
                  placeholder="Enter payment amount"
                  value={paymentForm.amount}
                  onChange={(event) =>
                    setPaymentForm({
                      ...paymentForm,
                      amount: event.target.value,
                    })
                  }
                />
              </div>

              <div className="mokam-form-group">
                <label>Payment Date</label>
                <input
                  className="mokam-form-control"
                  type="date"
                  value={paymentForm.date}
                  onChange={(event) =>
                    setPaymentForm({
                      ...paymentForm,
                      date: event.target.value,
                    })
                  }
                />
              </div>

              <div className="mokam-form-group">
                <label>Payment Method</label>
                <select
                  className="mokam-form-control"
                  value={paymentForm.method}
                  onChange={(event) =>
                    setPaymentForm({
                      ...paymentForm,
                      method: event.target.value,
                    })
                  }
                >
                  {["CASH", "BANK", "BKASH", "NAGAD", "ROCKET", "OTHER"].map(
                    (method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="mokam-form-group">
                <label>Note (Optional)</label>
                <textarea
                  className="mokam-form-control"
                  rows={3}
                  placeholder="Write payment note..."
                  value={paymentForm.note}
                  onChange={(event) =>
                    setPaymentForm({
                      ...paymentForm,
                      note: event.target.value,
                    })
                  }
                  style={{ resize: "vertical" }}
                />
              </div>

              <div className="mokam-modal-actions">
                <button
                  className="mokam-cancel-btn"
                  onClick={() => {
                    setShowPayment(false);
                    setSelected(null);
                  }}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  className="mokam-save-btn"
                  onClick={savePayment}
                  disabled={saving}
                >
                  <CreditCard size={15} />
                  {saving ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
