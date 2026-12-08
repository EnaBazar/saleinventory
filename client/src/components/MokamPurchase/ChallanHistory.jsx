
import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

function money(value) {
  return Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function number(value) {
  return Number(value || 0).toLocaleString("en-BD", {
    maximumFractionDigits: 2,
  });
}

function getLocalDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getChallanDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  return isNaN(date.getTime()) ? "-" : date.toLocaleDateString("en-GB");
}

const inputStyle = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #dbe2ea",
  borderRadius: 8,
  fontSize: 14,
  boxSizing: "border-box",
  background: "#fff",
  color: "#334155",
};

const labelStyle = {
  display: "block",
  marginBottom: 6,
  fontSize: 12,
  fontWeight: 700,
  color: "#475569",
};

const buttonStyle = {
  padding: "8px 13px",
  border: "none",
  borderRadius: 7,
  fontWeight: 600,
  cursor: "pointer",
  fontSize: 13,
};

const summaryColors = [
  { bg: "#eff6ff", color: "#1d4ed8", icon: "▤" },
  { bg: "#fff7ed", color: "#c2410c", icon: "▣" },
  { bg: "#f0fdfa", color: "#0f766e", icon: "⚖" },
  { bg: "#f5f3ff", color: "#6d28d9", icon: "৳" },
  { bg: "#fef2f2", color: "#b91c1c", icon: "↗" },
  { bg: "#ecfdf5", color: "#047857", icon: "৳" },
];

export default function ChallanHistory({ apiRequest }) {
  const [challans, setChallans] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editChallan, setEditChallan] = useState(null);
  const [saving, setSaving] = useState(false);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [editForm, setEditForm] = useState({
    locationId: "",
    chalanDate: "",
    vehicleNumber: "",
    driverName: "",
    driverMobile: "",
    challanBags: "",
    transportCost: "",
    commission: "",
    labour: "",
    previousCash: "",
    otherCostAmount: "",
    notes: "",
  });

  async function loadChallans() {
    try {
      setLoading(true);

      const [challanResult, locationResult] = await Promise.all([
        apiRequest("/mokam-challans"),
        apiRequest("/mokam-purchase/locations"),
      ]);

      setChallans(challanResult.challans || []);
      setLocations(
        (locationResult.locations || []).filter(
          (location) => location.isActive !== false
        )
      );
    } catch (error) {
      console.error("Challan History Load Error:", error);
      toast.error(error.message || "Challan History load করা যায়নি");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadChallans();
  }, [apiRequest]);

  const filteredChallans = useMemo(() => {
    return challans.filter((challan) => {
      const date = getLocalDate(challan.chalanDate);

      if (!date) return false;
      if (fromDate && date < fromDate) return false;
      if (toDate && date > toDate) return false;

      return true;
    });
  }, [challans, fromDate, toDate]);

  const summary = useMemo(() => {
    return filteredChallans.reduce(
      (result, challan) => {
        result.totalChallan += 1;
        result.totalBags += Number(challan.totalBags || 0);
        result.totalKg += Number(challan.totalWeightKg || 0);
        result.productAmount += Number(challan.productAmount || 0);
        result.totalCost += Number(challan.totalCost || 0);
        result.totalAmount += Number(challan.totalAmount || 0);
        return result;
      },
      {
        totalChallan: 0,
        totalBags: 0,
        totalKg: 0,
        productAmount: 0,
        totalCost: 0,
        totalAmount: 0,
      }
    );
  }, [filteredChallans]);

  function openEditChallan(challan) {
    if (challan.status === "CANCELLED") {
      toast.error("Cancelled Challan Edit করা যাবে না");
      return;
    }

    setEditChallan(challan);

    setEditForm({
      locationId: challan.destinationLocationId || "",
      chalanDate: challan.chalanDate
        ? new Date(challan.chalanDate).toISOString().slice(0, 10)
        : "",
      vehicleNumber: challan.vehicleNumber || "",
      driverName: challan.driverName || "",
      driverMobile: challan.driverMobile || "",
      challanBags: String(challan.totalBags || 0),
      transportCost: String(challan.transportCost || 0),
      commission: String(challan.commission || 0),
      labour: String(challan.labour || 0),
      previousCash: String(challan.previousCash || 0),
      otherCostAmount: String(challan.totalOtherCost || 0),
      notes: challan.notes || "",
    });
  }

  const editMaximumBags = editChallan
    ? (editChallan.items || []).reduce(
        (sum, item) => sum + Number(item.bags || 0),
        0
      )
    : 0;

  async function handleEditSubmit(event) {
    event.preventDefault();

    if (!editChallan) return;

    const bags = Number(editForm.challanBags);

    if (!Number.isInteger(bags) || bags < 1 || bags > editMaximumBags) {
      toast.error(`Bag সংখ্যা 1 থেকে ${editMaximumBags} এর মধ্যে দিন`);
      return;
    }

    if (!editForm.locationId) {
      toast.error("Destination Location নির্বাচন করুন");
      return;
    }

    const items = editChallan.items || [];

    const purchaseSources = items
      .filter((item) => item.sourceType === "PURCHASE")
      .map((item) => ({
        purchaseId: item.purchaseId,
        purchaseProductIndex: item.purchaseProductIndex,
      }));

    const stockSources = items
      .filter((item) => item.sourceType === "LOCATION")
      .map((item) => ({
        stockId: item.stockId,
      }));

    try {
      setSaving(true);

      const result = await apiRequest(
        `/mokam-challans/${editChallan._id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            locationId: editForm.locationId,
            purchaseSources,
            stockSources,
            challanBags: bags,
            chalanDate: editForm.chalanDate,
            vehicleNumber: editForm.vehicleNumber,
            driverName: editForm.driverName,
            driverMobile: editForm.driverMobile,
            transportCost: Number(editForm.transportCost || 0),
            commission: Number(editForm.commission || 0),
            labour: Number(editForm.labour || 0),
            previousCash: Number(editForm.previousCash || 0),
            otherCosts: Number(editForm.otherCostAmount || 0),
            notes: editForm.notes,
          }),
        }
      );

      toast.success(result.message || "Challan আপডেট হয়েছে");
      setEditChallan(null);
      await loadChallans();
    } catch (error) {
      console.error("Challan Edit Error:", error);
      toast.error(error.message || "Challan Edit করা যায়নি");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(challan) {
    if (challan.status === "CANCELLED") {
      toast.error("Cancelled Challan delete করা যাবে না");
      return;
    }

    const confirmed = window.confirm(
      `আপনি কি ${challan.chalanNumber || "এই Challan"} delete করতে চান?`
    );

    if (!confirmed) return;

    try {
      await apiRequest(`/mokam-challans/${challan._id}`, {
        method: "DELETE",
      });

      toast.success("Challan successfully deleted");
      await loadChallans();
    } catch (error) {
      console.error("Challan Delete Error:", error);
      toast.error(error.message || "Challan delete করা যায়নি");
    }
  }

  function updateEditField(name, value) {
    setEditForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  const summaryCards = [
    { title: "Total Challan", value: number(summary.totalChallan), suffix: "টি" },
    { title: "Total Bags", value: number(summary.totalBags), suffix: "Bags" },
    { title: "Total Weight", value: number(summary.totalKg), suffix: "KG" },
    { title: "Product Amount", value: `৳ ${money(summary.productAmount)}` },
    { title: "Total Cost", value: `৳ ${money(summary.totalCost)}` },
    { title: "Grand Total", value: `৳ ${money(summary.totalAmount)}` },
  ];

  return (
    <div style={{ padding: 20, maxWidth: 1600, margin: "0 auto" }}>
      <style>{`
        .challan-summary-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
        }
        .challan-summary-card {
          min-width: 0;
          padding: 17px;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          background: #fff;
          box-shadow: 0 2px 8px rgba(15,23,42,.035);
        }
        .challan-table th {
          padding: 12px 11px;
          text-align: left;
          white-space: nowrap;
          color: #475569;
          background: #f1f5f9;
          border-bottom: 1px solid #e2e8f0;
          font-size: 12px;
        }
        .challan-table td {
          padding: 12px 11px;
          border-bottom: 1px solid #eef2f7;
          color: #334155;
          font-size: 13px;
        }
        .challan-table tbody tr:hover {
          background: #f8fafc;
        }
        @media (max-width: 900px) {
          .challan-summary-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 520px) {
          .challan-summary-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div>
          <h2 style={{ margin: 0, color: "#172554", fontSize: 23 }}>
            Challan History
          </h2>
          <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 13 }}>
            Challan records, date-wise summary and financial overview
          </p>
        </div>

        <button
          type="button"
          onClick={loadChallans}
          disabled={loading}
          style={{
            ...buttonStyle,
            padding: "10px 17px",
            background: "#172554",
            color: "#fff",
            opacity: loading ? 0.65 : 1,
          }}
        >
          {loading ? "Loading..." : "↻ Refresh"}
        </button>
      </div>

      {/* Date Filter */}
      <div
        style={{
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: 12,
          padding: 17,
          marginBottom: 18,
          display: "flex",
          alignItems: "end",
          flexWrap: "wrap",
          gap: 13,
        }}
      >
        <div style={{ flex: "1 1 180px" }}>
          <label style={labelStyle}>From Date</label>
          <input
            type="date"
            value={fromDate}
            max={toDate || undefined}
            onChange={(e) => setFromDate(e.target.value)}
            style={inputStyle}
          />
        </div>

        <div style={{ flex: "1 1 180px" }}>
          <label style={labelStyle}>To Date</label>
          <input
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={(e) => setToDate(e.target.value)}
            style={inputStyle}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setFromDate("");
            setToDate("");
          }}
          style={{
            ...buttonStyle,
            padding: "11px 18px",
            background: "#f1f5f9",
            color: "#334155",
            border: "1px solid #cbd5e1",
          }}
        >
          Reset Filter
        </button>

        <div style={{ color: "#64748b", fontSize: 12, paddingBottom: 9 }}>
          Showing <strong style={{ color: "#172554" }}>{filteredChallans.length}</strong> of {challans.length} Challans
        </div>
      </div>

      {/* Summary Cards */}
      <div className="challan-summary-grid" style={{ marginBottom: 20 }}>
        {summaryCards.map((card, index) => (
          <div className="challan-summary-card" key={card.title}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                marginBottom: 13,
              }}
            >
              <span style={{ color: "#64748b", fontSize: 12, fontWeight: 700 }}>
                {card.title}
              </span>
              <span
                style={{
                  width: 34,
                  height: 34,
                  display: "grid",
                  placeItems: "center",
                  borderRadius: 9,
                  background: summaryColors[index].bg,
                  color: summaryColors[index].color,
                  fontWeight: 800,
                  fontSize: 17,
                }}
              >
                {summaryColors[index].icon}
              </span>
            </div>

            <div
              style={{
                color: summaryColors[index].color,
                fontSize: 20,
                fontWeight: 800,
                overflowWrap: "anywhere",
              }}
            >
              {card.value}
            </div>
            {card.suffix && (
              <div style={{ marginTop: 4, color: "#94a3b8", fontSize: 11 }}>
                {card.suffix}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* History Table */}
      <div
        style={{
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: 12,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "16px 18px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 16, color: "#172554" }}>
              Challan Records
            </h3>
            <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 12 }}>
              Filtered challan transaction details
            </p>
          </div>
          <span
            style={{
              background: "#eff6ff",
              color: "#1d4ed8",
              borderRadius: 20,
              padding: "6px 11px",
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {filteredChallans.length} Records
          </span>
        </div>

        {loading ? (
          <p style={{ padding: 35, textAlign: "center", color: "#64748b" }}>
            Challan History Loading...
          </p>
        ) : filteredChallans.length === 0 ? (
          <div style={{ padding: 45, textAlign: "center" }}>
            <div style={{ fontSize: 32, marginBottom: 9 }}>▤</div>
            <strong style={{ color: "#334155" }}>No Challan Found</strong>
            <p style={{ color: "#94a3b8", fontSize: 13, marginBottom: 0 }}>
              নির্বাচিত Date Range-এ কোনো Challan পাওয়া যায়নি।
            </p>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              className="challan-table"
              style={{
                width: "100%",
                minWidth: 1250,
                borderCollapse: "collapse",
              }}
            >
              <thead>
                <tr>
                  {[
                    "Challan No",
                    "Date",
                    "Destination",
                    "Vehicle",
                    "Products",
                    "Total Bags",
                    "Total KG",
                    "Product Amount",
                    "Total Cost",
                    "Total Amount",
                    "Status",
                    "Action",
                  ].map((heading) => (
                    <th key={heading}>{heading}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredChallans.map((challan) => (
                  <tr key={challan._id}>
                    <td style={{ fontWeight: 800, color: "#f47b20", whiteSpace: "nowrap" }}>
                      {challan.chalanNumber || "-"}
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {getChallanDate(challan.chalanDate)}
                    </td>

                    <td>{challan.destinationName || "-"}</td>

                    <td>{challan.vehicleNumber || "-"}</td>

                    <td style={{ minWidth: 150 }}>
                      {[...new Set(
                        (challan.items || []).map((item) => item.productName)
                      )]
                        .filter(Boolean)
                        .join(", ") || "-"}
                    </td>

                    <td>{number(challan.totalBags)}</td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {number(challan.totalWeightKg)}
                    </td>

                    <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>
                      ৳ {money(challan.productAmount)}
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      ৳ {money(challan.totalCost)}
                    </td>

                    <td style={{ whiteSpace: "nowrap", fontWeight: 800, color: "#047857" }}>
                      ৳ {money(challan.totalAmount)}
                    </td>

                    <td>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "5px 9px",
                          borderRadius: 20,
                          background:
                            challan.status === "CANCELLED" ? "#fee2e2" : "#dcfce7",
                          color:
                            challan.status === "CANCELLED" ? "#b91c1c" : "#166534",
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        {challan.status || "COMPLETED"}
                      </span>
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {challan.status !== "CANCELLED" ? (
                        <div style={{ display: "flex", gap: 7 }}>
                          <button
                            type="button"
                            onClick={() => openEditChallan(challan)}
                            style={{
                              ...buttonStyle,
                              background: "#2563eb",
                              color: "#fff",
                            }}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(challan)}
                            style={{
                              ...buttonStyle,
                              background: "#fef2f2",
                              color: "#b91c1c",
                              border: "1px solid #fecaca",
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr style={{ background: "#f8fafc", fontWeight: 800 }}>
                  <td colSpan={5} style={{ padding: 13, color: "#172554" }}>
                    FILTERED TOTAL
                  </td>
                  <td style={{ padding: 13 }}>{number(summary.totalBags)}</td>
                  <td style={{ padding: 13 }}>{number(summary.totalKg)}</td>
                  <td style={{ padding: 13, whiteSpace: "nowrap" }}>
                    ৳ {money(summary.productAmount)}
                  </td>
                  <td style={{ padding: 13, whiteSpace: "nowrap" }}>
                    ৳ {money(summary.totalCost)}
                  </td>
                  <td style={{ padding: 13, whiteSpace: "nowrap", color: "#047857" }}>
                    ৳ {money(summary.totalAmount)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Edit Challan Modal */}
      {editChallan && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10001,
            background: "rgba(15,23,42,0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
            overflowY: "auto",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 850,
              maxHeight: "95vh",
              overflowY: "auto",
              background: "#fff",
              borderRadius: 14,
              padding: 22,
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 18,
              }}
            >
              <div>
                <h3 style={{ margin: 0, color: "#172554" }}>Edit Challan</h3>
                <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 13 }}>
                  {editChallan.chalanNumber}
                </p>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => setEditChallan(null)}
                style={{
                  border: "none",
                  background: "#f1f5f9",
                  borderRadius: 8,
                  padding: "8px 12px",
                  cursor: "pointer",
                  fontSize: 18,
                }}
              >
                ×
              </button>
            </div>

            <div
              style={{
                padding: 12,
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: 9,
                marginBottom: 18,
              }}
            >
              <strong style={{ color: "#172554", fontSize: 13 }}>
                Original Challan Products
              </strong>

              <div style={{ marginTop: 9, display: "grid", gap: 7 }}>
                {(editChallan.items || []).map((item, index) => (
                  <div
                    key={index}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 10,
                      fontSize: 13,
                      color: "#475569",
                    }}
                  >
                    <span>{item.productName || "Product"}</span>
                    <strong>
                      {number(item.bags)} Bags · {money(item.weightKg)} KG
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleEditSubmit}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: 14,
                }}
              >
                <div>
                  <label style={labelStyle}>Challan Date *</label>
                  <input
                    type="date"
                    value={editForm.chalanDate}
                    onChange={(e) => updateEditField("chalanDate", e.target.value)}
                    required
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Destination Location *</label>
                  <select
                    value={editForm.locationId}
                    onChange={(e) => updateEditField("locationId", e.target.value)}
                    required
                    style={inputStyle}
                  >
                    <option value="">Select Location</option>
                    {locations.map((location) => (
                      <option key={location._id} value={location._id}>
                        {location.locationName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Total Bags *</label>
                  <input
                    type="number"
                    min="1"
                    max={editMaximumBags}
                    step="1"
                    value={editForm.challanBags}
                    onChange={(e) => updateEditField("challanBags", e.target.value)}
                    required
                    style={inputStyle}
                  />
                  <small style={{ color: "#64748b" }}>
                    সর্বোচ্চ {editMaximumBags} Bags
                  </small>
                </div>

                {[
                  ["vehicleNumber", "Vehicle Number", "text"],
                  ["driverName", "Driver Name", "text"],
                  ["driverMobile", "Driver Mobile", "text"],
                  ["transportCost", "Transport Cost", "number"],
                  ["commission", "Commission", "number"],
                  ["labour", "Labour", "number"],
                  ["previousCash", "Previous Cash", "number"],
                  ["otherCostAmount", "Other Cost", "number"],
                ].map(([name, label, type]) => (
                  <div key={name}>
                    <label style={labelStyle}>{label}</label>
                    <input
                      type={type}
                      min={type === "number" ? "0" : undefined}
                      value={editForm[name]}
                      onChange={(e) => updateEditField(name, e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                ))}

                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>Notes</label>
                  <textarea
                    rows={3}
                    value={editForm.notes}
                    onChange={(e) => updateEditField("notes", e.target.value)}
                    style={{ ...inputStyle, resize: "vertical" }}
                  />
                </div>
              </div>

              <div
                style={{
                  marginTop: 16,
                  padding: 12,
                  background: "#fff7ed",
                  border: "1px solid #fed7aa",
                  borderRadius: 8,
                  fontSize: 13,
                  color: "#9a3412",
                }}
              >
                এই Edit-এ আগের Product Source অপরিবর্তিত থাকবে। Bag সংখ্যা কমানো যাবে,
                তবে মূল Challan-এর মোট Bag-এর বেশি দেওয়া যাবে না।
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                  marginTop: 20,
                }}
              >
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditChallan(null)}
                  style={{
                    padding: "10px 18px",
                    border: "1px solid #cbd5e1",
                    borderRadius: 8,
                    background: "#fff",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    padding: "10px 20px",
                    border: "none",
                    borderRadius: 8,
                    background: "#2563eb",
                    color: "#fff",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {saving ? "Updating..." : "Update Challan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
