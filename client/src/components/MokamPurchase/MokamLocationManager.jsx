
import React, { useEffect, useState } from "react";
import { MapPin, Plus, RefreshCw, Package } from "lucide-react";
import toast from "react-hot-toast";

const locationTypes = [
  { value: "MOKAM", label: "মোকাম" },
  { value: "GODOWN", label: "গোডাউন" },
  { value: "COLD_STORAGE", label: "কোল্ড স্টোরেজ" },
  { value: "SHOP", label: "দোকান" },
  { value: "OTHER", label: "অন্যান্য" },
];

const formatNumber = (value) =>
  Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });

const formatMoney = (value) =>
  `৳${formatNumber(value)}`;

export default function MokamLocationManager({ apiRequest }) {
  const [locations, setLocations] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    locationName: "",
    locationType: "MOKAM",
    address: "",
    mobile: "",
    notes: "",
  });

  async function loadLocations() {
    try {
      setLoading(true);

      const [locationResult, stockResult] = await Promise.all([
        apiRequest("/mokam-purchase/locations"),
        apiRequest("/mokam-challans/sources"),
      ]);

      setLocations(locationResult.locations || []);
      setStocks(stockResult.stocks || []);
    } catch (error) {
      toast.error(error.message || "লোকেশন বা স্টক লোড করা যায়নি");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLocations();
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!form.locationName.trim()) {
      toast.error("লোকেশনের নাম লিখুন");
      return;
    }

    try {
      setSaving(true);

      const result = await apiRequest("/mokam-purchase/locations", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          locationName: form.locationName.trim(),
        }),
      });

      toast.success(result.message || "লোকেশন তৈরি হয়েছে");

      setForm({
        locationName: "",
        locationType: "MOKAM",
        address: "",
        mobile: "",
        notes: "",
      });

      await loadLocations();
    } catch (error) {
      toast.error(error.message || "লোকেশন তৈরি করা যায়নি");
    } finally {
      setSaving(false);
    }
  }

  // Location অনুযায়ী Product Stock একত্র করা
  const stockByLocation = locations.map((location) => {
    const locationStocks = stocks.filter(
      (stock) =>
        String(stock.locationId) === String(location._id)
    );

    const productMap = {};

    locationStocks.forEach((stock) => {
      const productName = stock.productName || "অন্যান্য পণ্য";

      if (!productMap[productName]) {
        productMap[productName] = {
          productName,
          bags: 0,
          weightKg: 0,
          amount: 0,
          lots: [],
        };
      }

      const bags = Number(stock.bags || 0);
      const weightKg = Number(stock.weightKg || 0);
      const amount = Number(stock.remainingAmount || 0);

      productMap[productName].bags += bags;
      productMap[productName].weightKg += weightKg;
      productMap[productName].amount += amount;

      productMap[productName].lots.push({
        invoice: stock.purchaseNumber || "-",
        bags,
        weightKg,
        rate: Number(stock.purchaseRatePerKg || 0),
        amount,
      });
    });

    const products = Object.values(productMap);

    return {
      location,
      products,
      totalBags: products.reduce(
        (sum, item) => sum + item.bags,
        0
      ),
      totalWeight: products.reduce(
        (sum, item) => sum + item.weightKg,
        0
      ),
      totalAmount: products.reduce(
        (sum, item) => sum + item.amount,
        0
      ),
    };
  });

  const totalBags = stocks.reduce(
    (sum, stock) => sum + Number(stock.bags || 0),
    0
  );

  const totalWeight = stocks.reduce(
    (sum, stock) => sum + Number(stock.weightKg || 0),
    0
  );

  const totalAmount = stocks.reduce(
    (sum, stock) => sum + Number(stock.remainingAmount || 0),
    0
  );

  const styles = {
    input: {
      width: "100%",
      padding: "11px 12px",
      border: "1px solid #dbe2ea",
      borderRadius: 8,
      fontSize: 14,
      outline: "none",
      boxSizing: "border-box",
      background: "#fff",
    },
    label: {
      display: "block",
      marginBottom: 6,
      fontSize: 13,
      fontWeight: 600,
      color: "#334155",
    },
    card: {
      background: "#fff",
      border: "1px solid #e2e8f0",
      borderRadius: 12,
      overflow: "hidden",
      marginBottom: 18,
    },
    th: {
      padding: 12,
      fontSize: 12,
      color: "#64748b",
      borderBottom: "1px solid #e2e8f0",
      textAlign: "left",
      whiteSpace: "nowrap",
    },
    td: {
      padding: 12,
      borderBottom: "1px solid #f1f5f9",
      fontSize: 13,
      color: "#334155",
      verticalAlign: "top",
    },
  };

  return (
    <div style={{ padding: 20, maxWidth: 1200, margin: "0 auto" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <h2 style={{ margin: 0, color: "#172554", fontSize: 22 }}>
            Stock Location
          </h2>
          <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 13 }}>
            লোকেশন পরিচালনা ও লোকেশনভিত্তিক স্টক দেখুন
          </p>
        </div>

        <button
          type="button"
          onClick={loadLocations}
          disabled={loading}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            padding: "10px 14px",
            border: "1px solid #cbd5e1",
            borderRadius: 8,
            background: "#fff",
            cursor: loading ? "not-allowed" : "pointer",
            color: "#334155",
          }}
        >
          <RefreshCw size={16} />
          {loading ? "লোড হচ্ছে..." : "Refresh"}
        </button>
      </div>

      {/* Overall Stock Summary */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div
          style={{
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            borderRadius: 12,
            padding: 18,
          }}
        >
          <div style={{ color: "#1e40af", fontSize: 13 }}>
            মোট Available বস্তা
          </div>
          <div
            style={{
              fontSize: 26,
              fontWeight: 700,
              color: "#172554",
              marginTop: 6,
            }}
          >
            {formatNumber(totalBags)}
          </div>
        </div>

        <div
          style={{
            background: "#f0fdf4",
            border: "1px solid #bbf7d0",
            borderRadius: 12,
            padding: 18,
          }}
        >
          <div style={{ color: "#15803d", fontSize: 13 }}>
            মোট Available KG
          </div>
          <div
            style={{
              fontSize: 26,
              fontWeight: 700,
              color: "#14532d",
              marginTop: 6,
            }}
          >
            {formatNumber(totalWeight)} KG
          </div>
        </div>

        <div
          style={{
            background: "#fff7ed",
            border: "1px solid #fed7aa",
            borderRadius: 12,
            padding: 18,
          }}
        >
          <div style={{ color: "#c2410c", fontSize: 13 }}>
            মোট Available স্টকের মূল্য
          </div>
          <div
            style={{
              fontSize: 26,
              fontWeight: 700,
              color: "#9a3412",
              marginTop: 6,
            }}
          >
            {formatMoney(totalAmount)}
          </div>
        </div>
      </div>

      {/* Add Location */}
      <div
        style={{
          ...styles.card,
          padding: 20,
        }}
      >
        <h3
          style={{
            margin: "0 0 18px",
            fontSize: 16,
            color: "#172554",
          }}
        >
          <MapPin
            size={18}
            style={{
              verticalAlign: "middle",
              marginRight: 7,
            }}
          />
          নতুন লোকেশন যোগ করুন
        </h3>

        <form onSubmit={handleSubmit}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 14,
            }}
          >
            <div>
              <label style={styles.label}>লোকেশনের নাম *</label>
              <input
                style={styles.input}
                name="locationName"
                value={form.locationName}
                onChange={handleChange}
                placeholder="যেমন: প্রধান মোকাম"
                required
              />
            </div>

            <div>
              <label style={styles.label}>লোকেশনের ধরন *</label>
              <select
                style={styles.input}
                name="locationType"
                value={form.locationType}
                onChange={handleChange}
              >
                {locationTypes.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={styles.label}>মোবাইল নম্বর</label>
              <input
                style={styles.input}
                name="mobile"
                value={form.mobile}
                onChange={handleChange}
                placeholder="মোবাইল নম্বর"
              />
            </div>

            <div>
              <label style={styles.label}>ঠিকানা</label>
              <input
                style={styles.input}
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="লোকেশনের ঠিকানা"
              />
            </div>

            <div style={{ gridColumn: "1 / -1" }}>
              <label style={styles.label}>নোট</label>
              <input
                style={styles.input}
                name="notes"
                value={form.notes}
                onChange={handleChange}
                placeholder="প্রয়োজনীয় তথ্য"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            style={{
              marginTop: 16,
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "11px 18px",
              border: "none",
              borderRadius: 8,
              background: "#f47b20",
              color: "#fff",
              fontWeight: 600,
              cursor: saving ? "not-allowed" : "pointer",
              opacity: saving ? 0.7 : 1,
            }}
          >
            <Plus size={17} />
            {saving ? "সংরক্ষণ হচ্ছে..." : "লোকেশন সংরক্ষণ"}
          </button>
        </form>
      </div>

      {/* Location Stock */}
      <div style={styles.card}>
        <div
          style={{
            padding: 16,
            borderBottom: "1px solid #e2e8f0",
          }}
        >
          <h3
            style={{
              margin: 0,
              color: "#172554",
              fontSize: 17,
            }}
          >
            <Package
              size={18}
              style={{
                verticalAlign: "middle",
                marginRight: 7,
              }}
            />
            লোকেশনভিত্তিক Available Stock
          </h3>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: 12,
              color: "#64748b",
            }}
          >
            প্রতিটি লোকেশনে পণ্য, ইনভয়েস, বস্তা, KG ও টাকার মূল্য
          </p>
        </div>

        {loading ? (
          <p style={{ padding: 20, color: "#64748b" }}>
            Stock লোড হচ্ছে...
          </p>
        ) : stockByLocation.every(
            (item) => item.products.length === 0
          ) ? (
          <p
            style={{
              padding: 24,
              color: "#64748b",
              textAlign: "center",
            }}
          >
            এখনো কোনো Available Stock পাওয়া যায়নি
          </p>
        ) : (
          stockByLocation
            .filter((item) => item.products.length > 0)
            .map(({ location, products, totalBags, totalWeight, totalAmount }) => (
              <div
                key={location._id}
                style={{
                  borderBottom: "1px solid #e2e8f0",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                    padding: "14px 16px",
                    background: "#f8fafc",
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      color: "#172554",
                    }}
                  >
                    <MapPin
                      size={16}
                      style={{
                        verticalAlign: "middle",
                        marginRight: 6,
                      }}
                    />
                    {location.locationName}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: 14,
                      flexWrap: "wrap",
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ color: "#1d4ed8" }}>
                      {formatNumber(totalBags)} বস্তা
                    </span>
                    <span style={{ color: "#15803d" }}>
                      {formatNumber(totalWeight)} KG
                    </span>
                    <span style={{ color: "#c2410c" }}>
                      {formatMoney(totalAmount)}
                    </span>
                  </div>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      minWidth: 1050,
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          background: "#fff",
                          textAlign: "left",
                        }}
                      >
                        {[
                          "পণ্যের নাম",
                          "ইনভয়েস / Lot",
                          "মোট বস্তা",
                          "মোট ওজন (KG)",
                          "ক্রয় রেট (প্রতি KG)",
                          "স্টকের মূল্য (৳)",
                          "Lot সংখ্যা",
                        ].map((heading) => (
                          <th key={heading} style={styles.th}>
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {products.map((product) => (
                        <tr key={product.productName}>
                          <td
                            style={{
                              ...styles.td,
                              fontWeight: 600,
                            }}
                          >
                            {product.productName}
                          </td>

                          <td style={styles.td}>
                            {product.lots.map((lot, index) => (
                              <div
                                key={index}
                                style={{
                                  marginBottom: 8,
                                  paddingBottom: 6,
                                  borderBottom:
                                    index !== product.lots.length - 1
                                      ? "1px dashed #e2e8f0"
                                      : "none",
                                }}
                              >
                                <strong>{lot.invoice}</strong>
                                <div
                                  style={{
                                    fontSize: 12,
                                    color: "#64748b",
                                    marginTop: 3,
                                  }}
                                >
                                  {formatNumber(lot.bags)} বস্তা /{" "}
                                  {formatNumber(lot.weightKg)} KG
                                </div>
                              </div>
                            ))}
                          </td>

                          <td style={styles.td}>
                            {formatNumber(product.bags)}
                          </td>

                          <td style={styles.td}>
                            {formatNumber(product.weightKg)}
                          </td>

                          <td style={styles.td}>
                            {product.lots.map((lot, index) => (
                              <div
                                key={index}
                                style={{ marginBottom: 8 }}
                              >
                                {formatMoney(lot.rate)}
                              </div>
                            ))}
                          </td>

                          <td
                            style={{
                              ...styles.td,
                              fontWeight: 700,
                              color: "#15803d",
                            }}
                          >
                            {formatMoney(product.amount)}
                          </td>

                          <td style={styles.td}>
                            {new Set(
                              product.lots.map((lot) => lot.invoice)
                            ).size}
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

      {/* Location List */}
      <div style={styles.card}>
        <div
          style={{
            padding: 16,
            borderBottom: "1px solid #e2e8f0",
            fontWeight: 700,
            color: "#172554",
          }}
        >
          লোকেশন তালিকা ({locations.length})
        </div>

        {loading ? (
          <p style={{ padding: 20, color: "#64748b" }}>
            লোকেশন লোড হচ্ছে...
          </p>
        ) : locations.length === 0 ? (
          <p
            style={{
              padding: 20,
              color: "#64748b",
              textAlign: "center",
            }}
          >
            এখনো কোনো লোকেশন তৈরি করা হয়নি
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: 600,
              }}
            >
              <thead>
                <tr
                  style={{
                    background: "#f8fafc",
                    textAlign: "left",
                  }}
                >
                  {[
                    "লোকেশনের নাম",
                    "ধরন",
                    "মোবাইল",
                    "ঠিকানা",
                    "অবস্থা",
                  ].map((heading) => (
                    <th key={heading} style={styles.th}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {locations.map((location) => (
                  <tr key={location._id}>
                    <td
                      style={{
                        ...styles.td,
                        fontWeight: 600,
                      }}
                    >
                      {location.locationName}
                    </td>

                    <td style={styles.td}>
                      {locationTypes.find(
                        (type) =>
                          type.value === location.locationType
                      )?.label || location.locationType}
                    </td>

                    <td style={styles.td}>
                      {location.mobile || "-"}
                    </td>

                    <td style={styles.td}>
                      {location.address || "-"}
                    </td>

                    <td style={styles.td}>
                      <span
                        style={{
                          color:
                            location.isActive !== false
                              ? "#15803d"
                              : "#dc2626",
                          fontWeight: 600,
                        }}
                      >
                        {location.isActive !== false
                          ? "সক্রিয়"
                          : "নিষ্ক্রিয়"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
