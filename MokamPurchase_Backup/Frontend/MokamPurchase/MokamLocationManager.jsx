import React, { useEffect, useState } from "react";
import { MapPin, Plus, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";

const locationTypes = [
  { value: "MOKAM", label: "মোকাম" },
  { value: "GODOWN", label: "গোডাউন" },
  { value: "COLD_STORAGE", label: "কোল্ড স্টোরেজ" },
  { value: "SHOP", label: "দোকান" },
  { value: "OTHER", label: "অন্যান্য" },
];

export default function MokamLocationManager({ apiRequest }) {
  const [locations, setLocations] = useState([]);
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
      const result = await apiRequest("/mokam-purchase/locations");
      setLocations(result.locations || []);
    } catch (error) {
      toast.error(error.message || "লোকেশন লোড করা যায়নি");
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
  };

  return (
    <div style={{ padding: 20, maxWidth: 1100, margin: "0 auto" }}>
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 12,
        marginBottom: 20,
      }}>
        <div>
          <h2 style={{ margin: 0, color: "#172554", fontSize: 22 }}>
            Stock Location
          </h2>
          <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 13 }}>
            মোকাম, গোডাউন ও কোল্ড স্টোরেজের লোকেশন পরিচালনা করুন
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
            cursor: "pointer",
            color: "#334155",
          }}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div style={{
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: 12,
        padding: 20,
        marginBottom: 20,
      }}>
        <h3 style={{
          margin: "0 0 18px",
          fontSize: 16,
          color: "#172554",
        }}>
          <MapPin size={18} style={{ verticalAlign: "middle", marginRight: 7 }} />
          নতুন লোকেশন যোগ করুন
        </h3>

        <form onSubmit={handleSubmit}>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 14,
          }}>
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

      <div style={{
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: 12,
        overflow: "hidden",
      }}>
        <div style={{
          padding: 16,
          borderBottom: "1px solid #e2e8f0",
          fontWeight: 700,
          color: "#172554",
        }}>
          লোকেশন তালিকা ({locations.length})
        </div>

        {loading ? (
          <p style={{ padding: 20, color: "#64748b" }}>
            লোকেশন লোড হচ্ছে...
          </p>
        ) : locations.length === 0 ? (
          <p style={{ padding: 20, color: "#64748b", textAlign: "center" }}>
            এখনো কোনো লোকেশন তৈরি করা হয়নি
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{
              width: "100%",
              borderCollapse: "collapse",
              minWidth: 600,
            }}>
              <thead>
                <tr style={{ background: "#f8fafc", textAlign: "left" }}>
                  {["লোকেশনের নাম", "ধরন", "মোবাইল", "ঠিকানা", "অবস্থা"].map((heading) => (
                    <th key={heading} style={{
                      padding: 12,
                      fontSize: 13,
                      color: "#475569",
                      borderBottom: "1px solid #e2e8f0",
                    }}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {locations.map((location) => (
                  <tr key={location._id}>
                    <td style={{ padding: 12, borderBottom: "1px solid #f1f5f9", fontWeight: 600 }}>
                      {location.locationName}
                    </td>
                    <td style={{ padding: 12, borderBottom: "1px solid #f1f5f9" }}>
                      {locationTypes.find((type) => type.value === location.locationType)?.label || location.locationType}
                    </td>
                    <td style={{ padding: 12, borderBottom: "1px solid #f1f5f9" }}>
                      {location.mobile || "-"}
                    </td>
                    <td style={{ padding: 12, borderBottom: "1px solid #f1f5f9" }}>
                      {location.address || "-"}
                    </td>
                    <td style={{ padding: 12, borderBottom: "1px solid #f1f5f9" }}>
                      <span style={{
                        color: location.isActive ? "#15803d" : "#dc2626",
                        fontWeight: 600,
                      }}>
                        {location.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}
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
