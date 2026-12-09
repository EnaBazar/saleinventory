
import React, { useEffect, useMemo, useState } from "react";
import {
  Plus, Trash2, Save, Package, X
} from "lucide-react";
import toast from "react-hot-toast";
import MokamHandwritingPad from "./MokamHandwritingPad";

const KG_PER_MON = 40;

const emptyProduct = () => ({
  inputMode: "text",
  productName: "",
  farmerName: "",
  farmerAddress: "",
  farmerMobile: "",
  bags: "",
  weightsText: "",
  ratePerMon: "",
});

const emptyPurchase = () => ({
  purchaseDate: new Date().toISOString().slice(0, 10),
  mokamName: "",
  mokamMobile: "",
  senderName: "",
  senderMobile: "",
  notes: "",
});

const inputStyle = {
  width: "100%",
  padding: "11px 12px",
  border: "1px solid #dbe2ea",
  borderRadius: 8,
  fontSize: 14,
  outline: "none",
  boxSizing: "border-box",
  background: "#fff",
};

const labelStyle = {
  display: "block",
  marginBottom: 6,
  fontSize: 13,
  fontWeight: 600,
  color: "#334155",
};

const cardStyle = {
  background: "#fff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  padding: 18,
  marginBottom: 16,
};

function money(value) {
  return Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function normalizeDigits(value) {
  const banglaDigits = "০১২৩৪৫৬৭৮৯";
  return String(value || "").replace(/[০-৯]/g, (digit) =>
    String(banglaDigits.indexOf(digit))
  );
}

function parseWeights(text) {
  return normalizeDigits(text)
    .split(/[\n,;]+/)
    .map((value) => value.trim())
    .filter(Boolean)
    .map(Number);
}

function parseHandwriting(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => normalizeDigits(line).trim())
    .filter(Boolean);

  const findValue = (pattern) => {
    const line = lines.find((item) => pattern.test(item));
    return line ? line.replace(pattern, "").trim() : "";
  };

  const weightIndex = lines.findIndex((line) =>
    /^(ওজন|প্রতি বস্তার ওজন|weights?|bag weights?)\s*[:：-]?\s*$/i.test(line)
  );

  const weightLines = weightIndex >= 0
    ? lines.slice(weightIndex + 1)
    : [];

  const weights = weightLines
    .map((line) => line.replace(/[^\d.]/g, ""))
    .filter(Boolean);

  return {
    productName: findValue(/^(পণ্যের নাম|পণ্য|product\s*name)\s*[:：-]?\s*/i),
    farmerName: findValue(/^(কৃষকের নাম|কৃষক|farmer\s*name)\s*[:：-]?\s*/i),
    farmerMobile: findValue(/^(মোবাইল|মোবাইল নম্বর|ফোন|mobile|phone)\s*[:：-]?\s*/i),
    bags: findValue(/^(মোট বস্তা|বস্তার সংখ্যা|বস্তা|bags?)\s*[:：-]?\s*/i),
    ratePerMon: findValue(/^(দর|মণ দর|দর প্রতি মণ|rate)\s*[:：-]?\s*/i),
    weightsText: weights.join("\n"),
  };
}

export default function MokamPurchaseEntry({ apiRequest }) {
  const [purchase, setPurchase] = useState(emptyPurchase());
  const [products, setProducts] = useState([]);
  const [draftProduct, setDraftProduct] = useState(emptyProduct());
  const [showProductModal, setShowProductModal] = useState(false);

  const [otherCosts, setOtherCosts] = useState([]);
  const [farmerSuggestions, setFarmerSuggestions] = useState([]);
  const [saving, setSaving] = useState(false);

  function updatePurchase(name, value) {
    setPurchase((previous) => ({ ...previous, [name]: value }));
  }

  function updateDraft(name, value) {
    setDraftProduct((previous) => ({ ...previous, [name]: value }));
  }

  async function searchFarmers(value) {
    if (!value.trim()) {
      setFarmerSuggestions([]);
      return;
    }

    try {
      const result = await apiRequest(
        `/mokam-farmers?search=${encodeURIComponent(value.trim())}`
      );
      setFarmerSuggestions(result.farmers || []);
    } catch (error) {
      console.error("Farmer search failed:", error);
    }
  }

  function selectFarmer(farmer) {
    setDraftProduct((previous) => ({
      ...previous,
      farmerName: farmer.farmerName,
      farmerAddress: farmer.address || "",
      farmerMobile: farmer.mobile || "000",
    }));
    setFarmerSuggestions([]);
  }

  function applyHandwritingText(text) {
    const parsed = parseHandwriting(text);

    if (
      !parsed.productName &&
      !parsed.farmerName &&
      !parsed.bags &&
      !parsed.ratePerMon &&
      !parsed.weightsText
    ) {
      toast.error("লেখা থেকে তথ্য পাওয়া যায়নি। নির্দিষ্ট ফরম্যাটে লিখে আবার চেষ্টা করুন।");
      return;
    }

    setDraftProduct((previous) => ({
      ...previous,
      ...parsed,
      inputMode: "text",
    }));

    toast.success("তথ্য ফর্মে বসানো হয়েছে। এবার যাচাই করুন।");
  }

  const draftCalculation = useMemo(() => {
    const weights = parseWeights(draftProduct.weightsText);
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    const bags = Number(draftProduct.bags || 0);
    const rate = Number(draftProduct.ratePerMon || 0);
    const amount = (totalWeight / KG_PER_MON) * rate;

    return { weights, totalWeight, bags, amount };
  }, [draftProduct]);

  function validateDraftProduct() {
    const product = draftProduct;
    const calculation = draftCalculation;

    if (!product.productName.trim()) {
      throw new Error("পণ্যের নাম লিখুন");
    }

    if (!product.farmerName.trim()) {
      throw new Error("কৃষকের নাম লিখুন");
    }

    if (!product.farmerAddress.trim()) {
      throw new Error("কৃষকের ঠিকানা লিখুন");
    }

    if (!Number.isInteger(Number(product.bags)) || Number(product.bags) < 1) {
      throw new Error("সঠিক বস্তার সংখ্যা লিখুন");
    }

    if (calculation.weights.length !== Number(product.bags)) {
      throw new Error(
        `${product.bags} বস্তার জন্য ${product.bags}টি ওজন দিতে হবে। বর্তমানে ${calculation.weights.length}টি দেওয়া হয়েছে।`
      );
    }

    if (
      calculation.weights.some(
        (weight) => !Number.isFinite(weight) || weight <= 0
      )
    ) {
      throw new Error("প্রতিটি বস্তার ওজন শূন্যের বেশি হতে হবে");
    }

    if (
      product.ratePerMon === "" ||
      !Number.isFinite(Number(product.ratePerMon)) ||
      Number(product.ratePerMon) < 0
    ) {
      throw new Error("প্রতি মণের সঠিক দর লিখুন");
    }

    return {
      productName: product.productName.trim(),
      farmerName: product.farmerName.trim(),
      farmerAddress: product.farmerAddress.trim(),
      farmerMobile: product.farmerMobile.trim() || "000",
      bags: Number(product.bags),
      bagWeights: calculation.weights,
      ratePerMon: Number(product.ratePerMon),
      locationAllocations: [],
    };
  }

  function saveDraftProduct(closeAfterSave) {
    let cleanProduct;

    try {
      cleanProduct = validateDraftProduct();
    } catch (error) {
      toast.error(error.message);
      return;
    }

    setProducts((previous) => [
      ...previous,
      {
        ...cleanProduct,
        localId: `${Date.now()}-${Math.random()}`,
        totalWeight: draftCalculation.totalWeight,
        amount: draftCalculation.amount,
      },
    ]);

    setDraftProduct(emptyProduct());
    setFarmerSuggestions([]);

    if (closeAfterSave) {
      setShowProductModal(false);
    }

    toast.success("Product তালিকায় যোগ হয়েছে");
  }

  function openProductModal() {
    setDraftProduct(emptyProduct());
    setFarmerSuggestions([]);
    setShowProductModal(true);
  }

  function removeProduct(localId) {
    setProducts((previous) =>
      previous.filter((product) => product.localId !== localId)
    );
  }

  function updateOtherCost(index, name, value) {
    setOtherCosts((previous) =>
      previous.map((cost, i) =>
        i === index ? { ...cost, [name]: value } : cost
      )
    );
  }

function addOtherCost() {
  setOtherCosts((previous) => [
    ...previous,
    {
      description: "",
      amount: "",
      paymentMethod: "CASH",
    },
  ]);
}

  function removeOtherCost(index) {
    setOtherCosts((previous) => previous.filter((_, i) => i !== index));
  }

  const totals = useMemo(() => {
    const totalBags = products.reduce(
      (sum, product) => sum + product.bags,
      0
    );

    const totalWeight = products.reduce(
      (sum, product) => sum + product.totalWeight,
      0
    );

    const productAmount = products.reduce(
      (sum, product) => sum + product.amount,
      0
    );

    const otherAmount = otherCosts.reduce(
      (sum, cost) => sum + Number(cost.amount || 0),
      0
    );

    return {
      totalBags,
      totalWeight,
      productAmount,
      otherAmount,
      grandTotal: productAmount + otherAmount,
    };
  }, [products, otherCosts]);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!purchase.mokamName.trim()) {
      toast.error("মোকামের নাম লিখুন");
      return;
    }

    if (!products.length) {
      toast.error("কমপক্ষে একটি Product যোগ করুন");
      return;
    }

const cleanOtherCosts = otherCosts.map((cost) => ({
  description: cost.description.trim(),
  amount: Number(cost.amount),
  paymentMethod: cost.paymentMethod || "CASH",
}));

    if (
      cleanOtherCosts.some(
        (cost) =>
          !cost.description ||
          !Number.isFinite(cost.amount) ||
          cost.amount < 0
      )
    ) {
      toast.error("অন্যান্য খরচের বিবরণ ও সঠিক টাকা লিখুন");
      return;
    }

    const cleanProducts = products.map(
      ({ localId, totalWeight, amount, ...product }) => product
    );

    try {
      setSaving(true);

      const result = await apiRequest("/mokam-purchase", {
        method: "POST",
        body: JSON.stringify({
          ...purchase,
          products: cleanProducts,
          otherCosts: cleanOtherCosts,
        }),
      });

      toast.success(
        `${result.message || "Purchase সংরক্ষণ হয়েছে"} ${
          result.purchase?.purchaseNumber || ""
        }`
      );

      setPurchase(emptyPurchase());
      setProducts([]);
      setOtherCosts([]);
      setShowProductModal(false);
      setDraftProduct(emptyProduct());
    } catch (error) {
      toast.error(error.message || "Purchase সংরক্ষণ করা যায়নি");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ padding: 20, maxWidth: 1200, margin: "0 auto" }}>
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
            Mokam Purchase Entry
          </h2>
          <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 13 }}>
            নতুন মোকাম ক্রয়, পণ্যের ওজন ও ক্রয়ের তথ্য সংরক্ষণ
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <section style={cardStyle}>
          <h3 style={{ margin: "0 0 16px", color: "#172554", fontSize: 16 }}>
            Purchase Information
          </h3>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
              gap: 14,
            }}
          >
            <div>
              <label style={labelStyle}>Purchase Date *</label>
              <input
                type="date"
                style={inputStyle}
                value={purchase.purchaseDate}
                onChange={(e) => updatePurchase("purchaseDate", e.target.value)}
                required
              />
            </div>

            <div>
  <label style={labelStyle}>মোকামের নাম *e</label>
  <input
    style={inputStyle}
    list="mokam-name-suggestions"
    value={purchase.mokamName}
    onChange={(e) => {
      const name = e.target.value;
      updatePurchase("mokamName", name);

      if (name.trim()) {
        const updated = [
          name.trim(),
          ...mokamNameSuggestions.filter(
            (item) => item.toLowerCase() !== name.trim().toLowerCase()
          ),
        ];

        setMokamNameSuggestions(updated);
        localStorage.setItem("mokamNameSuggestions", JSON.stringify(updated));
      }
    }}
    placeholder="মোকামের নাম লিখুন বা নির্বাচন করুন"
    autoComplete="off"
  />

  <datalist id="mokam-name-suggestions">
    {mokamNameSuggestions.map((name, index) => (
      <option key={index} value={name} />
    ))}
  </datalist>
</div>

            <div>
              <label style={labelStyle}>মোকামের মোবাইল</label>
              <input
                style={inputStyle}
                value={purchase.mokamMobile}
                onChange={(e) => updatePurchase("mokamMobile", e.target.value)}
                placeholder="মোবাইল নম্বর"
              />
            </div>

            <div>
              <label style={labelStyle}>প্রেরকের নাম</label>
              <input
                style={inputStyle}
                value={purchase.senderName}
                onChange={(e) => updatePurchase("senderName", e.target.value)}
                placeholder="প্রেরকের নাম"
              />
            </div>

            <div>
              <label style={labelStyle}>প্রেরকের মোবাইল</label>
              <input
                style={inputStyle}
                value={purchase.senderMobile}
                onChange={(e) => updatePurchase("senderMobile", e.target.value)}
                placeholder="মোবাইল নম্বর"
              />
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <label style={labelStyle}>নোট</label>
            <textarea
              style={{ ...inputStyle, minHeight: 70, resize: "vertical" }}
              value={purchase.notes}
              onChange={(e) => updatePurchase("notes", e.target.value)}
              placeholder="অতিরিক্ত তথ্য"
            />
          </div>
        </section>

        <section style={cardStyle}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <h3 style={{ margin: 0, color: "#172554", fontSize: 16 }}>
                Product List ({products.length})
              </h3>
              <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 12 }}>
                প্রতিটি পণ্য আলাদাভাবে যোগ করুন
              </p>
            </div>

            <button
              type="button"
              onClick={openProductModal}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "11px 16px",
                border: "none",
                borderRadius: 8,
                color: "#fff",
                background: "#f47b20",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              <Plus size={17} />
              Add Product
            </button>
          </div>

          {products.length === 0 ? (
            <div
              style={{
                marginTop: 16,
                padding: 30,
                textAlign: "center",
                border: "1px dashed #cbd5e1",
                borderRadius: 10,
                color: "#64748b",
              }}
            >
              <Package size={30} style={{ marginBottom: 8 }} />
              <p style={{ margin: 0 }}>এখনো কোনো Product যোগ করা হয়নি</p>
              <p style={{ margin: "5px 0 0", fontSize: 12 }}>
                Add Product বাটনে চাপ দিয়ে পণ্য যোগ করুন
              </p>
            </div>
          ) : (
            <div style={{ marginTop: 16 }}>
              {products.map((product, index) => (
                <div
                  key={product.localId}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                    padding: 14,
                    marginBottom: 10,
                    border: "1px solid #e2e8f0",
                    borderRadius: 9,
                    background: "#f8fafc",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <strong style={{ color: "#172554" }}>
                      {index + 1}. {product.productName}
                    </strong>
                    <div style={{ marginTop: 5, color: "#64748b", fontSize: 12 }}>
                      কৃষক: {product.farmerName} | বস্তা: {product.bags} টি
                    </div>
                    <div style={{ marginTop: 4, color: "#64748b", fontSize: 12 }}>
                      ওজন: {money(product.totalWeight)} KG
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <strong style={{ color: "#15803d" }}>
                      ৳{money(product.amount)}
                    </strong>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeProduct(product.localId)}
                    title="Remove Product"
                    style={{
                      padding: 9,
                      border: "1px solid #fecaca",
                      borderRadius: 8,
                      background: "#fff",
                      color: "#dc2626",
                      cursor: "pointer",
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section style={cardStyle}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <h3 style={{ margin: 0, color: "#172554", fontSize: 16 }}>
              Other Costs
            </h3>

            <button
              type="button"
              onClick={addOtherCost}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "9px 12px",
                border: "1px solid #cbd5e1",
                borderRadius: 8,
                background: "#fff",
                cursor: "pointer",
              }}
            >
              <Plus size={16} />
              খরচ যোগ করুন
            </button>
          </div>
{otherCosts.map((cost, index) => (
  <div
    key={index}
    style={{
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
      gap: 10,
      marginTop: 12,
      alignItems: "end",
    }}
  >
    <div>
      <label style={labelStyle}>খরচের বিবরণ</label>
      <input
        style={inputStyle}
        value={cost.description}
        onChange={(e) =>
          updateOtherCost(index, "description", e.target.value)
        }
        placeholder="যেমন: পরিবহন"
      />
    </div>

    <div>
      <label style={labelStyle}>টাকার পরিমাণ</label>
      <input
        type="number"
        min="0"
        step="any"
        style={inputStyle}
        value={cost.amount}
        onChange={(e) =>
          updateOtherCost(index, "amount", e.target.value)
        }
        placeholder="টাকা"
      />
    </div>

    <div>
      <label style={labelStyle}>Payment Method *</label>
      <select
        style={inputStyle}
        value={cost.paymentMethod || "CASH"}
        onChange={(e) =>
          updateOtherCost(index, "paymentMethod", e.target.value)
        }
      >
        <option value="CASH">CASH</option>
        <option value="BANK">BANK</option>
        <option value="BKASH">BKASH</option>
        <option value="NAGAD">NAGAD</option>
        <option value="ROCKET">ROCKET</option>
        <option value="OTHER">OTHER</option>
      </select>
    </div>

    <button
      type="button"
      onClick={() => removeOtherCost(index)}
      style={{
        padding: 11,
        border: "1px solid #fecaca",
        borderRadius: 8,
        background: "#fff",
        color: "#dc2626",
        cursor: "pointer",
      }}
    >
      <Trash2 size={17} />
    </button>
  </div>
))}
        </section>

        <section style={{ ...cardStyle, background: "#f8fafc" }}>
          <h3 style={{ margin: "0 0 14px", color: "#172554", fontSize: 16 }}>
            Purchase Summary
          </h3>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))",
              gap: 12,
            }}
          >
            {[
              ["মোট বস্তা", `${totals.totalBags} টি`],
              ["মোট ওজন", `${money(totals.totalWeight)} KG`],
              ["Product Amount", `৳${money(totals.productAmount)}`],
              ["Other Costs", `৳${money(totals.otherAmount)}`],
            ].map(([title, value]) => (
              <div
                key={title}
                style={{
                  background: "#fff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 9,
                  padding: 13,
                }}
              >
                <div style={{ color: "#64748b", fontSize: 12 }}>{title}</div>
                <strong
                  style={{
                    display: "block",
                    marginTop: 5,
                    color: "#172554",
                    fontSize: 17,
                  }}
                >
                  {value}
                </strong>
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
              marginTop: 16,
              padding: 16,
              borderRadius: 9,
              background: "#172554",
              color: "#fff",
            }}
          >
            <strong>Grand Total</strong>
            <strong style={{ fontSize: 21 }}>
              ৳{money(totals.grandTotal)}
            </strong>
          </div>
        </section>

        <button
          type="submit"
          disabled={saving || products.length === 0}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            width: "100%",
            padding: 14,
            border: "none",
            borderRadius: 9,
            background: "#f47b20",
            color: "#fff",
            fontSize: 15,
            fontWeight: 700,
            cursor: saving ? "not-allowed" : "pointer",
            opacity: saving || products.length === 0 ? 0.65 : 1,
          }}
        >
          <Save size={18} />
          {saving ? "Purchase সংরক্ষণ হচ্ছে..." : "Purchase সংরক্ষণ করুন"}
        </button>
      </form>

      {showProductModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowProductModal(false);
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(15,23,42,0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 900,
              maxHeight: "94vh",
              overflowY: "auto",
              background: "#f8fafc",
              borderRadius: 14,
              padding: 18,
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                marginBottom: 18,
              }}
            >
              <div>
                <h3 style={{ margin: 0, color: "#172554", fontSize: 19 }}>
                  <Package
                    size={20}
                    style={{ verticalAlign: "middle", marginRight: 7 }}
                  />
                  Product Entry
                </h3>
                <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 12 }}>
                  পণ্যের তথ্য পূরণ করে তালিকায় যোগ করুন
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                style={{
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  borderRadius: 8,
                  padding: 8,
                  cursor: "pointer",
                }}
              >
                <X size={20} />
              </button>
            </div>

            <section style={cardStyle}>
              <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => updateDraft("inputMode", "handwriting")}
                  style={{
                    padding: "10px 14px",
                    borderRadius: 8,
                    border: draftProduct.inputMode === "handwriting"
                      ? "1px solid #172554"
                      : "1px solid #cbd5e1",
                    background: draftProduct.inputMode === "handwriting"
                      ? "#172554"
                      : "#fff",
                    color: draftProduct.inputMode === "handwriting"
                      ? "#fff"
                      : "#334155",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  ✍️ হাতে লিখুন
                </button>

                <button
                  type="button"
                  onClick={() => updateDraft("inputMode", "text")}
                  style={{
                    padding: "10px 14px",
                    borderRadius: 8,
                    border: draftProduct.inputMode === "text"
                      ? "1px solid #172554"
                      : "1px solid #cbd5e1",
                    background: draftProduct.inputMode === "text"
                      ? "#172554"
                      : "#fff",
                    color: draftProduct.inputMode === "text"
                      ? "#fff"
                      : "#334155",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Text Input
                </button>
              </div>

              {draftProduct.inputMode === "handwriting" ? (
                <MokamHandwritingPad onApply={applyHandwritingText} />
              ) : (
                <>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))",
                      gap: 14,
                    }}
                  >
                    

<div style={{ position: "relative" }}>
  <label style={labelStyle}>পণ্যের নাম *</label>

  <input
    style={inputStyle}
    list="mokam-product-suggestions"
    value={draftProduct.productName}
    onChange={(e) => updateDraft("productName", e.target.value)}
    placeholder="পণ্যের নাম লিখুন বা নির্বাচন করুন"
    autoComplete="off"
  />

  <datalist id="mokam-product-suggestions">
    {mokamProductSuggestions.map((name, index) => (
      <option key={index} value={name} />
    ))}
  </datalist>
</div>



                    <div style={{ position: "relative" }}>
                      <label style={labelStyle}>কৃষকের নাম *</label>
                      <input
                        style={inputStyle}
                        value={draftProduct.farmerName}
                        autoComplete="off"
                        onChange={(e) => {
                          updateDraft("farmerName", e.target.value);
                          searchFarmers(e.target.value);
                        }}
                        placeholder="কৃষকের নাম লিখুন"
                      />

                      {farmerSuggestions.length > 0 && (
                        <div
                          style={{
                            position: "absolute",
                            top: "100%",
                            left: 0,
                            right: 0,
                            zIndex: 20,
                            background: "#fff",
                            border: "1px solid #ddd",
                            borderRadius: 8,
                            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
                            maxHeight: 180,
                            overflowY: "auto",
                          }}
                        >
                          {farmerSuggestions.map((farmer) => (
                            <button
                              key={farmer._id}
                              type="button"
                              onClick={() => selectFarmer(farmer)}
                              style={{
                                display: "block",
                                width: "100%",
                                padding: 10,
                                textAlign: "left",
                                border: "none",
                                borderBottom: "1px solid #eee",
                                background: "#fff",
                                cursor: "pointer",
                              }}
                            >
                              <strong>{farmer.farmerName}</strong>
                              <div style={{ fontSize: 12, color: "#666" }}>
                                {farmer.address}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label style={labelStyle}>কৃষকের ঠিকানা *</label>
                      <input
                        style={inputStyle}
                        value={draftProduct.farmerAddress}
                        onChange={(e) => updateDraft("farmerAddress", e.target.value)}
                        placeholder="গ্রাম, ইউনিয়ন, উপজেলা"
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>কৃষকের মোবাইল</label>
                      <input
                        style={inputStyle}
                        value={draftProduct.farmerMobile}
                        onChange={(e) => updateDraft("farmerMobile", e.target.value)}
                        placeholder="মোবাইল নম্বর"
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>মোট বস্তা *</label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        style={inputStyle}
                        value={draftProduct.bags}
                        onChange={(e) => updateDraft("bags", e.target.value)}
                        placeholder="বস্তার সংখ্যা"
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>দর (টাকা / মণ) *</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        style={inputStyle}
                        value={draftProduct.ratePerMon}
                        onChange={(e) => updateDraft("ratePerMon", e.target.value)}
                        placeholder="যেমন: 1600"
                      />
                    </div>
                  </div>

                  <div style={{ marginTop: 16 }}>
                    <label style={labelStyle}>
                      প্রতিটি বস্তার ওজন (KG) — প্রতি লাইনে একটি ওজন *
                    </label>
                    <textarea
                      style={{
                        ...inputStyle,
                        minHeight: 140,
                        resize: "vertical",
                        lineHeight: 1.8,
                        fontFamily: "monospace",
                      }}
                      value={draftProduct.weightsText}
                      onChange={(e) => updateDraft("weightsText", e.target.value)}
                      placeholder={"50\n52\n48\n51"}
                    />
                    <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 12 }}>
                      মোট বস্তা: {draftProduct.bags || 0} | দেওয়া ওজন:{" "}
                      {draftCalculation.weights.length}টি | মোট ওজন:{" "}
                      {money(draftCalculation.totalWeight)} KG
                    </p>
                  </div>
                </>
              )}

              <div
                style={{
                  marginTop: 14,
                  padding: 13,
                  borderRadius: 9,
                  background: "#fff7ed",
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <span style={{ color: "#9a3412", fontSize: 13 }}>
                  ১ মণ = ৪০ KG | প্রতি KG দর:{" "}
                  {money(Number(draftProduct.ratePerMon || 0) / KG_PER_MON)} টাকা
                </span>
                <strong style={{ color: "#9a3412" }}>
                  Product Amount: ৳{money(draftCalculation.amount)}
                </strong>
              </div>
            </section>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                flexWrap: "wrap",
                gap: 10,
                paddingBottom: 5,
              }}
            >
              <button
                type="button"
                onClick={() => saveDraftProduct(false)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 7,
                  padding: "12px 16px",
                  border: "1px solid #f47b20",
                  borderRadius: 8,
                  color: "#c2410c",
                  background: "#fff7ed",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <Plus size={17} />
                Save & Add Another
              </button>

              <button
                type="button"
                onClick={() => saveDraftProduct(true)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 7,
                  padding: "12px 16px",
                  border: "none",
                  borderRadius: 8,
                  color: "#fff",
                  background: "#172554",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <Save size={17} />
                Save Product & Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
