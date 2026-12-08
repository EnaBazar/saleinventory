
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Save,
  ChevronDown,
  ChevronUp,
  Package,
  Warehouse,
  Truck,
  FileText,
  Search,
  X,
} from "lucide-react";

const API = {
  sources: "/mokam-challans/sources",
  locations: "/mokam-purchase/locations",
  challans: "/mokam-challans",
  create: "/mokam-challans/create",
};

const money = (value) =>
  Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const number = (value) => {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
};
const sumWeights = (weights = []) =>
  weights.reduce((sum, weight) => sum + number(weight), 0);
const getId = (item) => String(item?._id || item?.id || "");

const getDate = () => new Date().toISOString().slice(0, 10);

export default function MokamChallanInvoice({ apiRequest }) {
  const [purchaseLots, setPurchaseLots] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState({});
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  const [destinationId, setDestinationId] = useState("");
  const [purchaseSelections, setPurchaseSelections] = useState({});
  const [stockSelections, setStockSelections] = useState({});

  const [form, setForm] = useState({
    chalanDate: getDate(),
    vehicleNumber: "",
    driverName: "",
    driverMobile: "",
    transportCost: "",
    commission: "",
    labour: "",
    previousCash: "",
    notes: "",
  });

  const [otherCosts, setOtherCosts] = useState([]);

  const request = useCallback(
    async (url, options = {}) => {
      if (!apiRequest) {
        throw new Error("API connection পাওয়া যায়নি।");
      }

      const result = await apiRequest(url, options);

      if (result && typeof result.json === "function") {
        const data = await result.json();

        if (!result.ok || data?.success === false) {
          throw new Error(data?.message || "Request failed.");
        }

        return data;
      }

      if (result?.success === false) {
        throw new Error(result.message || "Request failed.");
      }

      return result;
    },
    [apiRequest]
  );

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const [sourceData, locationData, historyData] = await Promise.all([
        request(API.sources),
        request(API.locations),
        request(API.challans),
      ]);

      setPurchaseLots(
        Array.isArray(sourceData?.purchaseLots)
          ? sourceData.purchaseLots
          : []
      );

      setStocks(
        Array.isArray(sourceData?.stocks) ? sourceData.stocks : []
      );

      const locationList = Array.isArray(locationData)
        ? locationData
        : locationData?.locations ||
          locationData?.data ||
          [];

      setLocations(locationList);

      setHistory(
        Array.isArray(historyData?.challans)
          ? historyData.challans
          : []
      );
    } catch (error) {
      console.error(error);
      window.alert(error.message || "Data load করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateForm = (field, value) => {
    setForm((old) => ({ ...old, [field]: value }));
  };

  const updatePurchase = (key, field, value) => {
    setPurchaseSelections((old) => ({
      ...old,
      [key]: {
        ...old[key],
        [field]: value,
      },
    }));
  };

  const updateStock = (key, value) => {
    setStockSelections((old) => ({
      ...old,
      [key]: value,
    }));
  };

  const getPurchaseKey = (lot) =>
    `${lot.purchaseId}_${lot.purchaseProductIndex}`;

  const getStockKey = (stock) => String(stock.stockId);

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (!q) return purchaseLots;

    return purchaseLots.filter((lot) =>
      [
        lot.purchaseNumber,
        lot.masterInvoiceId,
        lot.lotNo,
        lot.supplierName,
        lot.mokamName,
        lot.productName,
        lot.farmerName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [purchaseLots, search]);

  const filteredStocks = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (!q) return stocks;

    return stocks.filter((stock) =>
      [
        stock.purchaseNumber,
        stock.locationName,
        stock.productName,
        stock.farmerName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [stocks, search]);

  const selectedPurchaseSources = useMemo(() => {
    return purchaseLots
      .map((lot) => {
        const key = getPurchaseKey(lot);
        const selection = purchaseSelections[key] || {};
        const bags = Math.floor(number(selection.bags));

        if (bags <= 0) return null;

        return {
          purchaseId: lot.purchaseId,
          purchaseProductIndex: lot.purchaseProductIndex,
          locationId: selection.locationId || "",
          bags,
        };
      })
      .filter(Boolean);
  }, [purchaseLots, purchaseSelections]);

  const selectedStockSources = useMemo(() => {
    return stocks
      .map((stock) => {
        const key = getStockKey(stock);
        const bags = Math.floor(number(stockSelections[key]));

        if (bags <= 0) return null;

        return {
          stockId: stock.stockId,
          bags,
        };
      })
      .filter(Boolean);
  }, [stocks, stockSelections]);

  const selectedSummary = useMemo(() => {
    let bags = 0;
    let weight = 0;
    let amount = 0;

    for (const lot of purchaseLots) {
      const selection = purchaseSelections[getPurchaseKey(lot)] || {};
      const count = Math.floor(number(selection.bags));

      if (count <= 0) continue;

      const weights = (lot.bagWeights || []).slice(0, count);
      const selectedWeight = weights.reduce(
        (sum, item) => sum + number(item),
        0
      );

      bags += count;
      weight += selectedWeight;

      const originalWeight = number(lot.weightKg);
      if (originalWeight > 0) {
        amount += number(lot.amount) * (selectedWeight / originalWeight);
      }
    }

    for (const stock of stocks) {
      const count = Math.floor(number(stockSelections[getStockKey(stock)]));

      if (count <= 0) continue;

      const weights = (stock.bagWeights || []).slice(0, count);

      bags += count;
      weight += weights.reduce(
        (sum, item) => sum + number(item),
        0
      );
    }

    return { bags, weight, amount };
  }, [purchaseLots, stocks, purchaseSelections, stockSelections]);

  const totalOtherCosts =
    number(form.transportCost) +
    number(form.commission) +
    number(form.labour) +
    otherCosts.reduce((sum, item) => sum + number(item.amount), 0);

  const toggleExpanded = (key) => {
    setExpanded((old) => ({ ...old, [key]: !old[key] }));
  };

  const addOtherCost = () => {
    setOtherCosts((old) => [
      ...old,
      { description: "", amount: "" },
    ]);
  };

  const updateOtherCost = (index, field, value) => {
    setOtherCosts((old) =>
      old.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  };

  const removeOtherCost = (index) => {
    setOtherCosts((old) => old.filter((_, i) => i !== index));
  };

  const clearSelections = () => {
    setPurchaseSelections({});
    setStockSelections({});
  };

  const submitChallan = async (event) => {
    event.preventDefault();

    if (!destinationId) {
      window.alert("Destination Store নির্বাচন করুন।");
      return;
    }

    if (
      !selectedPurchaseSources.length &&
      !selectedStockSources.length
    ) {
      window.alert("কমপক্ষে একটি Source থেকে Bag নির্বাচন করুন।");
      return;
    }

    const invalidPurchase = selectedPurchaseSources.find(
      (source) =>
        !source.locationId ||
        !Number.isInteger(source.bags) ||
        source.bags < 1
    );

    if (invalidPurchase) {
      window.alert("প্রতিটি Purchase Lot-এর Source Store এবং Bag সংখ্যা নির্বাচন করুন।");
      return;
    }

    const invalidStock = selectedStockSources.find(
      (source) => !Number.isInteger(source.bags) || source.bags < 1
    );

    if (invalidStock) {
      window.alert("Stock-এর Bag সংখ্যা সঠিকভাবে দিন।");
      return;
    }

    const payload = {
      locationId: destinationId,
      purchaseSources: selectedPurchaseSources,
      stockSources: selectedStockSources,
      chalanDate: form.chalanDate,
      vehicleNumber: form.vehicleNumber,
      driverName: form.driverName,
      driverMobile: form.driverMobile,
      transportCost: number(form.transportCost),
      commission: number(form.commission),
      labour: number(form.labour),
      previousCash: number(form.previousCash),
      otherCosts: otherCosts
        .filter(
          (item) =>
            item.description.trim() && number(item.amount) > 0
        )
        .map((item) => ({
          description: item.description.trim(),
          amount: number(item.amount),
        })),
      notes: form.notes,
    };

    if (
      !window.confirm(
        `মোট ${selectedSummary.bags} ব্যাগ (${money(
          selectedSummary.weight
        )} KG) দিয়ে Challan তৈরি করবেন?`
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      await request(API.create, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      window.alert("Challan সফলভাবে তৈরি হয়েছে।");

      clearSelections();
      setForm({
        chalanDate: getDate(),
        vehicleNumber: "",
        driverName: "",
        driverMobile: "",
        transportCost: "",
        commission: "",
        labour: "",
        previousCash: "",
        notes: "",
      });
      setOtherCosts([]);

      await loadData();
    } catch (error) {
      console.error(error);
      window.alert(error.message || "Challan তৈরি করা যায়নি।");
    } finally {
      setSaving(false);
    }
  };

  const styles = {
    page: {
      padding: "16px",
      color: "#172554",
      background: "#f8fafc",
      minHeight: "100%",
    },
    card: {
      background: "#fff",
      border: "1px solid #e2e8f0",
      borderRadius: "12px",
      padding: "16px",
      marginBottom: "16px",
      boxShadow: "0 2px 8px rgba(15,23,42,0.04)",
    },
    title: {
      fontSize: "20px",
      fontWeight: 800,
      margin: 0,
      color: "#172554",
    },
    muted: {
      color: "#64748b",
      fontSize: "12px",
    },
    label: {
      display: "block",
      fontSize: "12px",
      fontWeight: 700,
      color: "#475569",
      marginBottom: "5px",
    },
    input: {
      width: "100%",
      minWidth: 0,
      boxSizing: "border-box",
      padding: "9px 10px",
      border: "1px solid #cbd5e1",
      borderRadius: "8px",
      outline: "none",
      background: "#fff",
      color: "#172554",
      fontSize: "13px",
    },
    primary: {
      background: "#f47b20",
      color: "#fff",
      border: 0,
      borderRadius: "8px",
      padding: "10px 15px",
      fontWeight: 700,
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "7px",
    },
    secondary: {
      background: "#fff",
      color: "#172554",
      border: "1px solid #cbd5e1",
      borderRadius: "8px",
      padding: "9px 12px",
      fontWeight: 700,
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
    },
    tableWrap: {
      width: "100%",
      overflowX: "auto",
    },
    table: {
      width: "100%",
      minWidth: "760px",
      borderCollapse: "collapse",
      fontSize: "12px",
    },
    th: {
      padding: "10px 8px",
      background: "#172554",
      color: "#fff",
      textAlign: "left",
      whiteSpace: "nowrap",
    },
    td: {
      padding: "10px 8px",
      borderBottom: "1px solid #e2e8f0",
      verticalAlign: "middle",
    },
    grid: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
      gap: "12px",
    },
    badge: {
      display: "inline-block",
      padding: "4px 8px",
      borderRadius: "20px",
      background: "#fff7ed",
      color: "#c2410c",
      fontSize: "11px",
      fontWeight: 700,
    },
  };

  const renderPurchaseLot = (lot, index) => {
    const key = getPurchaseKey(lot);
    const selection = purchaseSelections[key] || {};
    const selectedBags = Math.min(
      lot.bags,
      Math.max(0, Math.floor(number(selection.bags)))
    );
    const sentWeights = (lot.bagWeights || []).slice(0, selectedBags);
    const remainingWeights = (lot.bagWeights || []).slice(selectedBags);
    const selectedKg = sentWeights.reduce(
      (sum, weight) => sum + number(weight),
      0
    );
    const remainingKg = remainingWeights.reduce(
      (sum, weight) => sum + number(weight),
      0
    );

    return (
      <React.Fragment key={key}>
        <tr>
          <td style={styles.td}>
            <b>{lot.purchaseNumber || lot.lotNo || `Lot ${index + 1}`}</b>
            <div style={styles.muted}>
              {lot.masterInvoiceId || ""}
            </div>
          </td>
          <td style={styles.td}>
            {lot.supplierName || lot.farmerName || "-"}
          </td>
          <td style={styles.td}>{lot.mokamName || "-"}</td>
          <td style={styles.td}>{lot.productName || "-"}</td>
          <td style={styles.td}>{lot.bags}</td>
          <td style={styles.td}>{money(lot.weightKg)} KG</td>
          <td style={styles.td}>৳ {money(lot.amount)}</td>
          <td style={styles.td}>
            <button
              type="button"
              style={styles.secondary}
              onClick={() => toggleExpanded(key)}
            >
              Details
              {expanded[key] ? (
                <ChevronUp size={15} />
              ) : (
                <ChevronDown size={15} />
              )}
            </button>
          </td>
        </tr>

        {expanded[key] && (
          <tr>
            <td colSpan="8" style={{ ...styles.td, background: "#fff7ed" }}>
              <div style={styles.grid}>
                <div>
                  <label style={styles.label}>Source Store</label>
                  <select
                    style={styles.input}
                    value={selection.locationId || ""}
                    onChange={(e) =>
                      updatePurchase(key, "locationId", e.target.value)
                    }
                  >
                    <option value="">Store নির্বাচন করুন</option>
                    {locations.map((location) => (
                      <option
                        key={getId(location)}
                        value={getId(location)}
                      >
                        {location.locationName || location.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={styles.label}>
                    কত ব্যাগ পাঠাবেন (Full Bags)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={lot.bags}
                    step="1"
                    style={styles.input}
                    value={selection.bags ?? ""}
                    onChange={(e) =>
                      updatePurchase(
                        key,
                        "bags",
                        Math.min(
                          lot.bags,
                          Math.max(0, Math.floor(number(e.target.value)))
                        )
                      )
                    }
                    placeholder={`সর্বোচ্চ ${lot.bags}`}
                  />
                </div>

                <div>
                  <label style={styles.label}>Selected</label>
                  <div style={styles.badge}>
                    {selectedBags} Bags / {money(selectedKg)} KG
                  </div>
                </div>

                <div>
                  <label style={styles.label}>Remaining</label>
                  <div style={styles.badge}>
                    {remainingWeights.length} Bags / {money(remainingKg)} KG
                  </div>
                </div>
              </div>

              {selectedBags > 0 && (
                <div style={{ marginTop: "12px", fontSize: "12px" }}>
                  <b>পাঠানো ব্যাগের ওজন:</b>{" "}
                  {sentWeights.map((weight, i) => (
                    <span key={i}>
                      {i > 0 ? ", " : ""}
                      {money(weight)} KG
                    </span>
                  ))}
                </div>
              )}
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };

  const renderStock = (stock, index) => {
    const key = getStockKey(stock);
    const selectedBags = Math.min(
      stock.bags,
      Math.max(0, Math.floor(number(stockSelections[key])))
    );
    const sentWeights = (stock.bagWeights || []).slice(0, selectedBags);
    const remainingWeights = (stock.bagWeights || []).slice(selectedBags);
    const sentKg = sumWeights(sentWeights);
    const remainingKg = sumWeights(remainingWeights);

    return (
      <React.Fragment key={key}>
        <tr>
          <td style={styles.td}>
            <b>{stock.purchaseNumber || `Stock ${index + 1}`}</b>
          </td>
          <td style={styles.td}>{stock.locationName || "-"}</td>
          <td style={styles.td}>{stock.productName || "-"}</td>
          <td style={styles.td}>{stock.bags}</td>
          <td style={styles.td}>{money(stock.weightKg)} KG</td>
          <td style={styles.td}>
            <input
              type="number"
              min="0"
              max={stock.bags}
              step="1"
              value={stockSelections[key] ?? ""}
              style={{ ...styles.input, width: "100px" }}
              onChange={(e) =>
                updateStock(
                  key,
                  Math.min(
                    stock.bags,
                    Math.max(0, Math.floor(number(e.target.value)))
                  )
                )
              }
              placeholder="Bags"
            />
          </td>
          <td style={styles.td}>
            <span style={styles.badge}>
              {selectedBags} Bags / {money(sentKg)} KG
            </span>
          </td>
          <td style={styles.td}>
            {remainingWeights.length} Bags / {money(remainingKg)} KG
          </td>
        </tr>
      </React.Fragment>
    );
  };

  return (
    <div style={styles.page}>
      <style>{`
        .mokam-challan-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }
        .mokam-challan-stat {
          padding: 14px;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          background: #fff;
        }
        .mokam-challan-stat strong {
          display: block;
          font-size: 20px;
          color: #172554;
          margin-top: 5px;
        }
        .mokam-challan-form-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        @media(max-width: 700px) {
          .mokam-challan-grid {
            grid-template-columns: 1fr 1fr;
          }
          .mokam-challan-form-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
        @media(max-width: 420px) {
          .mokam-challan-form-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "16px",
        }}
      >
        <div>
          <h2 style={styles.title}>Mokam Challan Invoice</h2>
          <div style={styles.muted}>
            Store-wise stock থেকে Full Bag নির্বাচন করে Challan তৈরি করুন
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            style={styles.secondary}
            onClick={() => setShowHistory((old) => !old)}
          >
            <FileText size={16} />
            Challan History
          </button>

          <button
            type="button"
            style={styles.secondary}
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {showHistory && (
        <div style={styles.card}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "12px",
            }}
          >
            <h3 style={{ margin: 0, fontSize: "16px" }}>
              Challan History
            </h3>
            <button
              type="button"
              style={styles.secondary}
              onClick={() => setShowHistory(false)}
            >
              <X size={15} />
              Close
            </button>
          </div>

          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Challan No</th>
                  <th style={styles.th}>Date</th>
                  <th style={styles.th}>Destination</th>
                  <th style={styles.th}>Bags</th>
                  <th style={styles.th}>Weight</th>
                  <th style={styles.th}>Other Cost</th>
                  <th style={styles.th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={getId(item)}>
                    <td style={styles.td}>
                      <b>{item.chalanNumber}</b>
                    </td>
                    <td style={styles.td}>
                      {item.chalanDate
                        ? new Date(item.chalanDate).toLocaleDateString()
                        : "-"}
                    </td>
                    <td style={styles.td}>
                      {item.destinationName || "-"}
                    </td>
                    <td style={styles.td}>{item.totalBags || 0}</td>
                    <td style={styles.td}>
                      {money(item.totalWeightKg)} KG
                    </td>
                    <td style={styles.td}>
                      ৳ {money(item.totalOtherCost)}
                    </td>
                    <td style={styles.td}>{item.status || "-"}</td>
                  </tr>
                ))}
                {!history.length && (
                  <tr>
                    <td style={styles.td} colSpan="7">
                      কোনো Challan History পাওয়া যায়নি।
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mokam-challan-grid" style={{ marginBottom: "16px" }}>
        <div className="mokam-challan-stat">
          <span style={styles.muted}>Available Purchase Lots</span>
          <strong>{purchaseLots.length}</strong>
        </div>
        <div className="mokam-challan-stat">
          <span style={styles.muted}>Available Store Stocks</span>
          <strong>{stocks.length}</strong>
        </div>
      </div>

      <div style={styles.card}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
            marginBottom: "12px",
          }}
        >
          <h3 style={{ margin: 0, fontSize: "16px" }}>
            <Package
              size={17}
              style={{ verticalAlign: "middle", marginRight: "6px" }}
            />
            Purchase Master Lots
          </h3>

          <div style={{ position: "relative", width: "min(100%, 280px)" }}>
            <Search
              size={15}
              style={{
                position: "absolute",
                left: "10px",
                top: "11px",
                color: "#64748b",
              }}
            />
            <input
              style={{ ...styles.input, paddingLeft: "32px" }}
              placeholder="Invoice, supplier, product search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Lot / Master Invoice</th>
                <th style={styles.th}>Supplier</th>
                <th style={styles.th}>Mokam</th>
                <th style={styles.th}>Product</th>
                <th style={styles.th}>Bags</th>
                <th style={styles.th}>Weight</th>
                <th style={styles.th}>Amount</th>
                <th style={styles.th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredPurchases.map(renderPurchaseLot)}
              {!filteredPurchases.length && (
                <tr>
                  <td style={styles.td} colSpan="8">
                    কোনো নতুন Purchase Lot পাওয়া যায়নি।
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div style={styles.card}>
        <h3 style={{ margin: "0 0 12px", fontSize: "16px" }}>
          <Warehouse
            size={17}
            style={{ verticalAlign: "middle", marginRight: "6px" }}
          />
          Available Store Stock
        </h3>

        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Purchase / Lot</th>
                <th style={styles.th}>Source Store</th>
                <th style={styles.th}>Product</th>
                <th style={styles.th}>Available Bags</th>
                <th style={styles.th}>Available KG</th>
                <th style={styles.th}>Send Bags</th>
                <th style={styles.th}>Selected</th>
                <th style={styles.th}>Remaining</th>
              </tr>
            </thead>
            <tbody>
              {filteredStocks.map(renderStock)}
              {!filteredStocks.length && (
                <tr>
                  <td style={styles.td} colSpan="8">
                    কোনো Available Store Stock নেই।
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={submitChallan}>
        <div style={styles.card}>
          <h3 style={{ margin: "0 0 14px", fontSize: "16px" }}>
            <Truck
              size={17}
              style={{ verticalAlign: "middle", marginRight: "6px" }}
            />
            Challan Information
          </h3>

          <div className="mokam-challan-form-grid">
            <div>
              <label style={styles.label}>Destination Store *</label>
              <select
                style={styles.input}
                value={destinationId}
                onChange={(e) => setDestinationId(e.target.value)}
                required
              >
                <option value="">Destination নির্বাচন করুন</option>
                {locations.map((location) => (
                  <option
                    key={getId(location)}
                    value={getId(location)}
                  >
                    {location.locationName || location.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={styles.label}>Challan Date *</label>
              <input
                type="date"
                style={styles.input}
                value={form.chalanDate}
                onChange={(e) =>
                  updateForm("chalanDate", e.target.value)
                }
                required
              />
            </div>

            <div>
              <label style={styles.label}>Vehicle Number</label>
              <input
                style={styles.input}
                value={form.vehicleNumber}
                onChange={(e) =>
                  updateForm("vehicleNumber", e.target.value)
                }
                placeholder="Vehicle number"
              />
            </div>

            <div>
              <label style={styles.label}>Driver Name</label>
              <input
                style={styles.input}
                value={form.driverName}
                onChange={(e) =>
                  updateForm("driverName", e.target.value)
                }
                placeholder="Driver name"
              />
            </div>

            <div>
              <label style={styles.label}>Driver Mobile</label>
              <input
                style={styles.input}
                value={form.driverMobile}
                onChange={(e) =>
                  updateForm("driverMobile", e.target.value)
                }
                placeholder="Mobile number"
              />
            </div>

            <div>
              <label style={styles.label}>Transport Cost</label>
              <input
                type="number"
                min="0"
                style={styles.input}
                value={form.transportCost}
                onChange={(e) =>
                  updateForm("transportCost", e.target.value)
                }
                placeholder="0"
              />
            </div>

            <div>
              <label style={styles.label}>Commission</label>
              <input
                type="number"
                min="0"
                style={styles.input}
                value={form.commission}
                onChange={(e) =>
                  updateForm("commission", e.target.value)
                }
                placeholder="0"
              />
            </div>

            <div>
              <label style={styles.label}>Labour</label>
              <input
                type="number"
                min="0"
                style={styles.input}
                value={form.labour}
                onChange={(e) =>
                  updateForm("labour", e.target.value)
                }
                placeholder="0"
              />
            </div>

            <div>
              <label style={styles.label}>Previous Cash</label>
              <input
                type="number"
                min="0"
                style={styles.input}
                value={form.previousCash}
                onChange={(e) =>
                  updateForm("previousCash", e.target.value)
                }
                placeholder="0"
              />
            </div>
          </div>

          <div style={{ marginTop: "18px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "10px",
              }}
            >
              <b style={{ fontSize: "13px" }}>Other Costs</b>
              <button
                type="button"
                style={styles.secondary}
                onClick={addOtherCost}
              >
                + Add Cost
              </button>
            </div>

            {otherCosts.map((item, index) => (
              <div
                key={index}
                style={{
                  display: "grid",
                  gridTemplateColumns: "2fr 1fr auto",
                  gap: "8px",
                  marginBottom: "8px",
                }}
              >
                <input
                  style={styles.input}
                  placeholder="Cost description"
                  value={item.description}
                  onChange={(e) =>
                    updateOtherCost(index, "description", e.target.value)
                  }
                />
                <input
                  type="number"
                  min="0"
                  style={styles.input}
                  placeholder="Amount"
                  value={item.amount}
                  onChange={(e) =>
                    updateOtherCost(index, "amount", e.target.value)
                  }
                />
                <button
                  type="button"
                  style={styles.secondary}
                  onClick={() => removeOtherCost(index)}
                  title="Remove"
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>

          <div style={{ marginTop: "14px" }}>
            <label style={styles.label}>Notes</label>
            <textarea
              style={{ ...styles.input, minHeight: "75px", resize: "vertical" }}
              value={form.notes}
              onChange={(e) => updateForm("notes", e.target.value)}
              placeholder="Challan notes..."
            />
          </div>
        </div>

        <div style={styles.card}>
          <h3 style={{ margin: "0 0 12px", fontSize: "16px" }}>
            Selected Challan Summary
          </h3>

          <div className="mokam-challan-grid">
            <div className="mokam-challan-stat">
              <span style={styles.muted}>Selected Bags</span>
              <strong>{selectedSummary.bags}</strong>
            </div>
            <div className="mokam-challan-stat">
              <span style={styles.muted}>Selected Weight</span>
              <strong>{money(selectedSummary.weight)} KG</strong>
            </div>
            <div className="mokam-challan-stat">
              <span style={styles.muted}>Estimated Product Amount</span>
              <strong>৳ {money(selectedSummary.amount)}</strong>
            </div>
            <div className="mokam-challan-stat">
              <span style={styles.muted}>Total Other Cost</span>
              <strong>৳ {money(totalOtherCosts)}</strong>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "10px",
              flexWrap: "wrap",
              marginTop: "16px",
            }}
          >
            <button
              type="button"
              style={styles.secondary}
              onClick={clearSelections}
              disabled={saving}
            >
              Clear Selection
            </button>

            <button
              type="submit"
              style={{
                ...styles.primary,
                opacity: saving ? 0.65 : 1,
              }}
              disabled={saving || loading}
            >
              <Save size={16} />
              {saving ? "Saving..." : "Save Challan"}
            </button>
          </div>
        </div>
      </form>

      {loading && (
        <div style={{ textAlign: "center", padding: "16px", color: "#64748b" }}>
          <RefreshCw
            size={16}
            style={{ verticalAlign: "middle", marginRight: "6px" }}
          />
          Loading...
        </div>
      )}
    </div>
  );
}
