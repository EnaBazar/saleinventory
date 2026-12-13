
import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

function money(value) {
  return Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const inputStyle = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #dbe2ea",
  borderRadius: 8,
  fontSize: 14,
  boxSizing: "border-box",
  background: "#fff",
};

const buttonStyle = {
  padding: "7px 13px",
  border: "none",
  borderRadius: 7,
  fontWeight: 600,
  cursor: "pointer",
};

const labelStyle = {
  display: "block",
  marginBottom: 6,
  fontSize: 13,
  fontWeight: 600,
  color: "#334155",
};

function getPurchaseBags(item) {
  return (item.products || []).reduce(
    (sum, product) => sum + Number(product.bags || 0),
    0
  );
}

function getPurchaseKg(item) {
  return (item.products || []).reduce((sum, product) => {
    const kg =
      product.totalWeight ??
      (product.bagWeights || []).reduce(
        (total, weight) => total + Number(weight || 0),
        0
      );

    return sum + Number(kg || 0);
  }, 0);
}

function getPurchaseAmount(item) {
  const productAmount = Number(
    item.totalProductAmount ??
      (item.products || []).reduce(
        (sum, product) => sum + Number(product.amount || 0),
        0
      )
  );

  const otherCosts = (item.otherCosts || []).reduce(
    (sum, cost) => sum + Number(cost.amount || 0),
    0
  );

  return productAmount + otherCosts;
}

function dateText(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-GB");
}

const toEnglishDigits = (value) => {
  return String(value ?? "").replace(/[০-৯]/g, (digit) =>
    "০১২৩৪৫৬৭৮৯".indexOf(digit)
  );
};



export default function MokamPurchaseHistory({ apiRequest, onEdit }) {
  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [masterInvoices, setMasterInvoices] = useState([]);
  const [selectedMasterInvoice, setSelectedMasterInvoice] = useState("");
  const [expandedGroups, setExpandedGroups] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [viewPurchase, setViewPurchase] = useState(null);
const [challanBagsBySource, setChallanBagsBySource] = useState({});

  // Challan states
  const [purchaseLots, setPurchaseLots] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [locations, setLocations] = useState([]);
  const [showChalanForm, setShowChalanForm] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState([]);
const [challanInputValues, setChallanInputValues] = useState({});
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    locationId: "",
    chalanDate: new Date().toISOString().slice(0, 10),
    vehicleNumber: "",
    driverName: "",
    driverMobile: "",
    transportCost: "",
    commission: "",
    labour: "",
    previousCash: "",
    otherCostDescription: "",
    otherCostAmount: "",
    notes: "",
  });

  function getMasterInvoiceId(item) {
    const invoiceId = item?.masterInvoiceId;

    if (invoiceId && typeof invoiceId === "object") {
      return String(invoiceId._id || "");
    }

    return String(invoiceId || "");
  }

  function getMasterInvoiceNumber(invoice) {
    return (
      invoice?.invoiceNo ||
      invoice?.invoiceNumber ||
      invoice?.masterInvoiceNo ||
      invoice?.invoiceCode ||
      invoice?.challanNo ||
      invoice?.referenceNo ||
      ""
    );
  }

  function getMasterInvoice(invoiceId) {
    if (!invoiceId) return null;

    return masterInvoices.find(
      (invoice) => String(invoice._id) === String(invoiceId)
    );
  }

  function getPurchaseInvoiceNumber(item) {
    const invoiceId = getMasterInvoiceId(item);
    const invoice = getMasterInvoice(invoiceId);

    if (invoice) {
      return (
        getMasterInvoiceNumber(invoice) ||
        `Invoice-${String(invoice._id).slice(-6)}`
      );
    }

    if (
      item?.masterInvoiceId &&
      typeof item.masterInvoiceId === "object"
    ) {
      return (
        getMasterInvoiceNumber(item.masterInvoiceId) ||
        `Invoice-${String(item.masterInvoiceId._id || "").slice(-6)}`
      );
    }

    return (
      item?.masterInvoiceNo ||
      item?.invoiceNo ||
      "Without Invoice"
    );
  }

  function getPurchaseSupplierName(item) {
    const invoice = getMasterInvoice(getMasterInvoiceId(item));

    return (
      item?.supplierName ||
      invoice?.supplierName ||
      item?.masterInvoiceId?.supplierName ||
      item?.mokamName ||
      "—"
    );
  }

function isPurchaseEditLocked(item) {
  const products = item.products || [];

  // যেসব Product-এর Bag Weight আছে
  const trackableProducts = products
    .map((product, index) => ({ product, index }))
    .filter(
      ({ product }) =>
        Array.isArray(product.bagWeights) &&
        product.bagWeights.length > 0
    );

  if (!trackableProducts.length) return false;

  // কোনো Product-এর Purchase Source আর Available না থাকলে
  // Purchase Edit বন্ধ থাকবে
  return trackableProducts.some(({ index }) => {
    return !purchaseLots.some(
      (lot) =>
        String(lot.purchaseId) === String(item._id) &&
        Number(lot.purchaseProductIndex) === index
    );
  });
}


  async function loadPurchaseHistory() {
    try {
      setLoadingHistory(true);

      const [
        purchaseResult,
        masterInvoiceResult,
        sourceResult,
        locationResult,
      ] = await Promise.all([
        apiRequest("/mokam-purchase"),
        apiRequest("/mokam-master-invoices"),
        apiRequest("/mokam-challans/sources"),
        apiRequest("/mokam-purchase/locations"),
      ]);

      setPurchaseHistory(purchaseResult.purchases || []);

      setMasterInvoices(
        masterInvoiceResult.masterInvoices ||
          masterInvoiceResult.invoices ||
          []
      );

      setPurchaseLots(sourceResult.purchaseLots || []);
      setStocks(sourceResult.stocks || []);

      setLocations(
        (locationResult.locations || []).filter(
          (location) => location.isActive !== false
        )
      );
    } catch (error) {
      console.error("Purchase History Load Error:", error);
      toast.error(error.message || "Purchase History লোড করা যায়নি");
    } finally {
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    loadPurchaseHistory();
  }, [apiRequest]);

  // Purchase এবং Location Stock-এর সব Source
  const allSources = useMemo(() => {
    const getInvoiceNumber = (purchaseId) => {
      const purchase = purchaseHistory.find(
        (item) => String(item._id) === String(purchaseId)
      );

      return purchase
        ? getPurchaseInvoiceNumber(purchase)
        : "Invoice Not Found";
    };

    const purchaseItems = purchaseLots.map((lot) => ({
      ...lot,
      sourceType: "PURCHASE",
      sourceKey: `P_${lot.purchaseId}_${lot.purchaseProductIndex}`,
      masterInvoiceNumber: getInvoiceNumber(lot.purchaseId),
    }));

    const stockItems = stocks.map((stock) => ({
      ...stock,
      sourceType: "LOCATION",
      sourceKey: `S_${stock.stockId}`,
      masterInvoiceNumber: getInvoiceNumber(stock.purchaseId),
    }));

    return [...purchaseItems, ...stockItems];
  }, [purchaseLots, stocks, purchaseHistory, masterInvoices]);

  // Master Invoice + Product অনুযায়ী Challan Source Group
  const groupedSources = useMemo(() => {
    const groups = {};

    allSources.forEach((source) => {
      const invoice = source.masterInvoiceNumber || "Invoice Not Found";
      const product = (source.productName || "Product").trim();
     const key =
  source.sourceType === "LOCATION"
    ? `STOCK_${source.stockId}`
    : `${invoice}__${product.toLowerCase()}`;
      if (!groups[key]) {
        groups[key] = {
          masterInvoiceNumber: invoice,
          productName: product,
          sources: [],
          totalBags: 0,
          totalKg: 0,
        };
      }

      groups[key].sources.push(source);
      groups[key].totalBags += Number(source.bags || 0);
      groups[key].totalKg += Number(source.weightKg || 0);
    });

    return Object.values(groups);
  }, [allSources]);

  const selectedSources = useMemo(
    () =>
      allSources.filter((source) =>
        selectedKeys.includes(source.sourceKey)
      ),
    [allSources, selectedKeys]
  );

  const selectedTotalBags = selectedSources.reduce(
    (sum, source) => sum + Number(source.bags || 0),
    0
  );

  const selectedTotalKg = selectedSources.reduce(
    (sum, source) => sum + Number(source.weightKg || 0),
    0
  );

const selectedChallanBags = selectedSources.reduce(
  (sum, source) => {
    const bags = Math.max(
      0,
      Math.min(
        Math.floor(Number(challanBagsBySource[source.sourceKey] || 0)),
        Number(source.bags || 0)
      )
    );

    return sum + bags;
  },
  0
);

  // নির্বাচিত Source অনুযায়ী প্রকৃত Bag Weight Preview
// নির্বাচিত Source অনুযায়ী Bag Weight ও Cost Preview
const allocationPreview = useMemo(() => {
  return selectedSources.map((source) => {
    const weights = (source.bagWeights || []).map(Number);

    const requestedBags = Math.max(
      0,
      Math.floor(
        Number(challanBagsBySource[source.sourceKey] || 0)
      )
    );

    const sentBags = Math.min(
      requestedBags,
      weights.length
    );

    const sentWeights = weights.slice(0, sentBags);
    const remainingWeights = weights.slice(sentBags);

    const sentKg = sentWeights.reduce(
      (sum, weight) => sum + weight,
      0
    );

    const remainingKg = remainingWeights.reduce(
      (sum, weight) => sum + weight,
      0
    );

    const purchaseRatePerKg = Number(
      source.purchaseRatePerKg || 0
    );

    const challanAmount =
      sentKg * purchaseRatePerKg;

    const remainingAmount =
      remainingKg * purchaseRatePerKg;

    return {
      ...source,
      sentBags,
      sentKg,
      remainingBags: remainingWeights.length,
      remainingKg,
      purchaseRatePerKg,
      challanAmount,
      remainingAmount,
    };
  });
}, [selectedSources, challanBagsBySource]);


const groupedAllocationPreview = useMemo(() => {
  const groups = new Map();

  allocationPreview.forEach((item) => {
    const productName = String(
      item.productName || "Product"
    ).trim().toLowerCase();

   const groupKey =
  item.sourceType === "LOCATION"
    ? `STOCK_${item.stockId || item.sourceKey}`
    : item.purchaseId
      ? `PURCHASE_${item.purchaseId}_${productName}`
      : item.sourceKey;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        ...item,
        sentBags: 0,
        sentKg: 0,
        challanAmount: 0,
        remainingBags: 0,
        remainingKg: 0,
        remainingAmount: 0,
      });
    }

    const group = groups.get(groupKey);

    group.sentBags += item.sentBags;
    group.sentKg += item.sentKg;
    group.challanAmount += item.challanAmount;
    group.remainingBags += item.remainingBags;
    group.remainingKg += item.remainingKg;
    group.remainingAmount += item.remainingAmount;

    group.purchaseRatePerKg =
      group.sentKg > 0
        ? group.challanAmount / group.sentKg
        : 0;
  });

  return Array.from(groups.values());
}, [allocationPreview]);

const groupedSelectedSources = useMemo(() => {
  const groups = new Map();

  selectedSources.forEach((source) => {
    const productName = String(
      source.productName || "Product"
    ).trim().toLowerCase();

  const groupKey =
  source.sourceType === "LOCATION"
    ? `STOCK_${source.stockId || source.sourceKey}`
    : source.purchaseId
      ? `PURCHASE_${source.purchaseId}_${productName}`
      : source.sourceKey;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        groupKey,
        productName: source.productName,
        sourceType: source.sourceType,
        sources: [],
        availableBags: 0,
        selectedBags: 0,
      });
    }

    const group = groups.get(groupKey);

    group.sources.push(source);
    group.availableBags += Number(source.bags || 0);
    group.selectedBags += Number(
      challanBagsBySource[source.sourceKey] || 0
    );
  });

  return Array.from(groups.values());
}, [selectedSources, challanBagsBySource]);


  const previewChallanKg = allocationPreview.reduce(
    (sum, item) => sum + item.sentKg,
    0
  );

  const previewRemainingBags = allocationPreview.reduce(
    (sum, item) => sum + item.remainingBags,
    0
  );

  const previewRemainingKg = allocationPreview.reduce(
    (sum, item) => sum + item.remainingKg,
    0
  );

  // Master Invoice অনুযায়ী Purchase Group
  const invoiceGroups = useMemo(() => {
    const groups = {};

    purchaseHistory.forEach((item) => {
      const invoiceId = getMasterInvoiceId(item);
      const invoiceNumber = getPurchaseInvoiceNumber(item);

      const groupKey = invoiceId
        ? `INVOICE_${invoiceId}`
        : invoiceNumber !== "Without Invoice"
          ? `NUMBER_${invoiceNumber}`
          : `PURCHASE_${item._id}`;

      if (!groups[groupKey]) {
        const invoice = getMasterInvoice(invoiceId);

        groups[groupKey] = {
          key: groupKey,
          invoiceId,
          invoiceNumber,
          supplierName:
            getPurchaseSupplierName(item) ||
            invoice?.supplierName ||
            "—",
          purchases: [],
          totalBags: 0,
          totalKg: 0,
          totalAmount: 0,
          totalPaid: 0,
          totalDue: 0,
        };
      }

      const group = groups[groupKey];

      group.purchases.push(item);
      group.totalBags += getPurchaseBags(item);
      group.totalKg += getPurchaseKg(item);
      group.totalAmount += getPurchaseAmount(item);
      group.totalPaid += Number(item.totalPaid || 0);
      group.totalDue += Number(item.totalDue || 0);
    });

    return Object.values(groups).sort((a, b) => {
      const dateA = new Date(
        b.purchases[0]?.purchaseDate ||
          b.purchases[0]?.createdAt ||
          0
      );

      const dateB = new Date(
        a.purchases[0]?.purchaseDate ||
          a.purchases[0]?.createdAt ||
          0
      );

      return dateA - dateB;
    });
  }, [purchaseHistory, masterInvoices]);

  const filteredGroups = useMemo(() => {
    if (!selectedMasterInvoice) return invoiceGroups;

    return invoiceGroups.filter(
      (group) => group.invoiceId === String(selectedMasterInvoice)
    );
  }, [invoiceGroups, selectedMasterInvoice]);

  const totals = useMemo(() => {
    return filteredGroups.reduce(
      (result, group) => ({
        bags: result.bags + group.totalBags,
        kg: result.kg + group.totalKg,
        amount: result.amount + group.totalAmount,
        paid: result.paid + group.totalPaid,
        due: result.due + group.totalDue,
      }),
      { bags: 0, kg: 0, amount: 0, paid: 0, due: 0 }
    );
  }, [filteredGroups]);

  function toggleGroup(groupKey) {
    setExpandedGroups((previous) =>
      previous.includes(groupKey)
        ? previous.filter((key) => key !== groupKey)
        : [...previous, groupKey]
    );
  }

  function expandAll() {
    setExpandedGroups(filteredGroups.map((group) => group.key));
  }

  function collapseAll() {
    setExpandedGroups([]);
  }

  // Challan Form Functions
  function resetChallanForm() {
    setForm({
      locationId: "",
      chalanDate: new Date().toISOString().slice(0, 10),
      vehicleNumber: "",
      driverName: "",
      driverMobile: "",
      transportCost: "",
      commission: "",
      labour: "",
      previousCash: "",
      otherCostDescription: "",
      otherCostAmount: "",
      notes: "",
    });
  }

  function getSourceKey(lot) {
    return `P_${lot.purchaseId}_${lot.purchaseProductIndex}`;
  }

function openChalanForm(lot = null) {
  resetChallanForm();

  if (lot) {
    const sourceKey = getSourceKey(lot);

    setSelectedKeys([sourceKey]);
    setChallanBagsBySource({
      [sourceKey]: String(lot.bags || 0),
    });
  } else {
    setSelectedKeys([]);
    setChallanBagsBySource({});
  }

  setShowChalanForm(true);
}

function openChalanFormForLots(lots = []) {
  resetChallanForm();

  const keys = lots.map(getSourceKey);
  setSelectedKeys(keys);

  const bagsBySource = {};

  lots.forEach((lot) => {
    const sourceKey = getSourceKey(lot);
    bagsBySource[sourceKey] = String(lot.bags || 0);
  });

  setChallanBagsBySource(bagsBySource);
  setShowChalanForm(true);
}

 function closeChalanForm() {
  if (saving) return;

  setShowChalanForm(false);
  setSelectedKeys([]);
  setChallanBagsBySource({});
}
function toggleSourceGroup(sources) {
  const groupKeys = sources.map((source) => source.sourceKey);

  setSelectedKeys((previous) => {
    const allSelected = groupKeys.every((key) =>
      previous.includes(key)
    );

    const next = allSelected
      ? previous.filter((key) => !groupKeys.includes(key))
      : [...new Set([...previous, ...groupKeys])];

    setChallanBagsBySource((previousBags) => {
      const updated = { ...previousBags };

      if (allSelected) {
        groupKeys.forEach((key) => delete updated[key]);
      } else {
        sources.forEach((source) => {
          updated[source.sourceKey] = String(source.bags || 0);
        });
      }

      return updated;
    });

    return next;
  });
}

  function handleFormChange(event) {
    const { name, value } = event.target;

    // সব Challan input-এ বাংলা সংখ্যা ইংরেজিতে রূপান্তর
    const englishValue = toEnglishDigits(value);

    setForm((previous) => ({
      ...previous,
      [name]: englishValue,
    }));
  }

async function handleChalanSubmit(event) {
  event.preventDefault();

  if (!selectedSources.length) {
    toast.error("কমপক্ষে একটি Purchase Lot অথবা Location Stock নির্বাচন করুন");
    return;
  }

  if (!form.locationId) {
    toast.error("Destination Location নির্বাচন করুন");
    return;
  }

  if (
    !locations.some(
      (location) => String(location._id) === String(form.locationId)
    )
  ) {
    toast.error("সঠিক Location নির্বাচন করুন");
    return;
  }


const sourcePayload = selectedSources.map((source) => {
  const bags = Number(
    challanBagsBySource[source.sourceKey] || 0
  );

  return {
    ...source,
    challanBags: bags,
  };
});

const invalidSource = sourcePayload.find(
  (source) =>
    !Number.isInteger(source.challanBags) ||
    source.challanBags < 0 ||
    source.challanBags > Number(source.bags || 0)
);

if (invalidSource) {
  toast.error("Source-এর Bag সংখ্যা সঠিকভাবে দিন");
  return;
}

// ০ Bag থাকা Source বাদ যাবে
const activeSources = sourcePayload.filter(
  (source) => source.challanBags > 0
);

if (!activeSources.length) {
  toast.error("কমপক্ষে একটি Source-এর Bag নির্বাচন করুন");
  return;
}

const purchaseSources = activeSources
  .filter((source) => source.sourceType === "PURCHASE")
  .map((source) => ({
    purchaseId: source.purchaseId,
    purchaseProductIndex: source.purchaseProductIndex,
    locationId: form.locationId,
    bags: source.challanBags,
  }));

const stockSources = activeSources
  .filter((source) => source.sourceType === "LOCATION")
  .map((source) => ({
    stockId: source.stockId,
    bags: source.challanBags,
  }));


  const otherCostAmount = Number(form.otherCostAmount || 0);

  if (!Number.isFinite(otherCostAmount) || otherCostAmount < 0) {
    toast.error("Other Cost সঠিকভাবে দিন");
    return;
  }

  const finalNotes = [
    form.notes.trim(),
    form.otherCostDescription.trim()
      ? `Other Cost: ${form.otherCostDescription.trim()}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    setSaving(true);

    const result = await apiRequest("/mokam-challans/create", {
      method: "POST",
      body: JSON.stringify({
        locationId: form.locationId,
        purchaseSources,
        stockSources,
        chalanDate: form.chalanDate,
        vehicleNumber: form.vehicleNumber,
        driverName: form.driverName,
        driverMobile: form.driverMobile,
        transportCost: Number(form.transportCost || 0),
        commission: Number(form.commission || 0),
        labour: Number(form.labour || 0),
        previousCash: Number(form.previousCash || 0),
        otherCosts: otherCostAmount,
        notes: finalNotes,
      }),
    });

    toast.success(result.message || "Challan সফলভাবে তৈরি হয়েছে");

    setShowChalanForm(false);
    setSelectedKeys([]);
    setChallanBagsBySource({});

    await loadPurchaseHistory();
  } catch (error) {
    console.error("Challan Save Error:", error);
    toast.error(error.message || "Challan তৈরি করা যায়নি");
  } finally {
    setSaving(false);
  }
}

  function renderPurchaseDetails(item) {
    return (
      <div
        style={{
          padding: 14,
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: 9,
          marginTop: 10,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div>
            <strong style={{ color: "#172554" }}>
              Lot: {item.lotNo || item.products?.[0]?.lotNo || "—"}
            </strong>

            <div style={{ color: "#64748b", fontSize: 12, marginTop: 4 }}>
              Purchase Date: {dateText(item.purchaseDate)}
              {" · "}
              Mokam: {item.mokamName || "—"}
            </div>
          </div>

          <div style={{ display: "flex", gap: 7 }}>
            <button
              type="button"
              onClick={() => setViewPurchase(item)}
              style={{
                ...buttonStyle,
                background: "#2563eb",
                color: "#fff",
              }}
            >
              View
            </button>

{isPurchaseEditLocked(item) ? (
  <span
    style={{
      background: "#dcfce7",
      color: "#15803d",
      padding: "7px 12px",
      borderRadius: "6px",
      fontSize: "13px",
      fontWeight: 600,
    }}
  >
    Challan Complete
  </span>
) : (
  <button
    type="button"
    onClick={() => onEdit?.(item)}
    style={{
      ...buttonStyle,
      background: "#f47b20",
      color: "#fff",
    }}
  >
    Edit
  </button>
)}
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              minWidth: 650,
              borderCollapse: "collapse",
              fontSize: 12,
            }}
          >
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                {[
                  "Product",
                  "Farmer",
                  "Mobile",
                  "Bags",
                  "KG",
                  "Rate / Mon",
                  "Amount",
                ].map((heading) => (
                  <th
                    key={heading}
                    style={{
                      padding: 9,
                      textAlign: "left",
                      borderBottom: "1px solid #e2e8f0",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {(item.products || []).map((product, index) => {
                const kg =
                  product.totalWeight ??
                  (product.bagWeights || []).reduce(
                    (sum, weight) => sum + Number(weight || 0),
                    0
                  );

                return (
                  <tr key={index}>
                    <td style={{ padding: 9, fontWeight: 700 }}>
                      {product.productName || "Product"}
                    </td>
                    <td style={{ padding: 9 }}>
                      {product.farmerName || "—"}
                    </td>
                    <td style={{ padding: 9 }}>
                      {product.farmerMobile || "—"}
                    </td>
                    <td style={{ padding: 9 }}>
                      {Number(product.bags || 0)}
                    </td>
                    <td style={{ padding: 9 }}>
                      {money(kg)}
                    </td>
                    <td style={{ padding: 9 }}>
                      {money(product.ratePerMon)}
                    </td>
                    <td style={{ padding: 9, fontWeight: 700 }}>
                      {money(product.amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 18,
            marginTop: 12,
            paddingTop: 10,
            borderTop: "1px solid #e2e8f0",
            fontSize: 12,
          }}
        >
          <span>
            Bags: <strong>{getPurchaseBags(item)}</strong>
          </span>
          <span>
            KG: <strong>{money(getPurchaseKg(item))}</strong>
          </span>
          <span>
            Amount: <strong>{money(getPurchaseAmount(item))}</strong>
          </span>
          <span style={{ color: "#15803d" }}>
            Paid: <strong>{money(item.totalPaid)}</strong>
          </span>
          <span style={{ color: "#dc2626" }}>
            Due: <strong>{money(item.totalDue)}</strong>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: 20, maxWidth: 1350, margin: "0 auto" }}>
      <div
        style={{
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: 12,
          padding: 18,
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div>
            <h3 style={{ margin: 0, color: "#172554", fontSize: 19 }}>
              Purchase History
            </h3>
            <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 12 }}>
              Master Invoice অনুযায়ী Purchase Group
            </p>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => openChalanForm()}
              disabled={!allSources.length}
              style={{
                ...buttonStyle,
                padding: "9px 15px",
                background: "#f47b20",
                color: "#fff",
                opacity: allSources.length ? 1 : 0.5,
              }}
            >
              + Create Challan
            </button>

            <button
              type="button"
              onClick={expandAll}
              style={{
                ...buttonStyle,
                background: "#e0f2fe",
                color: "#075985",
              }}
            >
              Expand All
            </button>

            <button
              type="button"
              onClick={collapseAll}
              style={{
                ...buttonStyle,
                background: "#f1f5f9",
                color: "#334155",
              }}
            >
              Collapse All
            </button>

            <button
              type="button"
              onClick={loadPurchaseHistory}
              disabled={loadingHistory}
              style={{
                ...buttonStyle,
                background: "#172554",
                color: "#fff",
                opacity: loadingHistory ? 0.6 : 1,
              }}
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Filter */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: 12,
            padding: 13,
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: 9,
            marginBottom: 16,
          }}
        >
          <div>
            <label style={labelStyle}>Master Invoice Filter</label>

            <select
              value={selectedMasterInvoice}
              onChange={(event) =>
                setSelectedMasterInvoice(event.target.value)
              }
              style={inputStyle}
            >
              <option value="">All Master Invoices</option>

              {masterInvoices.map((invoice) => (
                <option key={invoice._id} value={invoice._id}>
                  {getMasterInvoiceNumber(invoice) ||
                    `Invoice-${String(invoice._id).slice(-6)}`}
                  {" - "}
                  {invoice.supplierName || "No Supplier"}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button
              type="button"
              onClick={() => setSelectedMasterInvoice("")}
              disabled={!selectedMasterInvoice}
              style={{
                ...buttonStyle,
                padding: "10px 15px",
                border: "1px solid #cbd5e1",
                background: "#fff",
                color: "#334155",
                opacity: selectedMasterInvoice ? 1 : 0.5,
              }}
            >
              Clear Filter
            </button>
          </div>
        </div>

        {/* Summary */}
        {!loadingHistory && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
              gap: 10,
              marginBottom: 18,
            }}
          >
            {[
              ["Invoice Groups", filteredGroups.length, "#172554"],
              ["Total Bags", totals.bags, "#172554"],
              ["Total KG", money(totals.kg), "#172554"],
              ["Total Amount", money(totals.amount), "#172554"],
              ["Total Paid", money(totals.paid), "#15803d"],
              ["Total Due", money(totals.due), "#dc2626"],
            ].map(([label, value, color]) => (
              <div
                key={label}
                style={{
                  padding: 13,
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 9,
                }}
              >
                <div style={{ color: "#64748b", fontSize: 12 }}>
                  {label}
                </div>
                <strong
                  style={{
                    display: "block",
                    color,
                    fontSize: 17,
                    marginTop: 6,
                  }}
                >
                  {value}
                </strong>
              </div>
            ))}
          </div>
        )}

        {loadingHistory ? (
          <p style={{ padding: 25, textAlign: "center", color: "#64748b" }}>
            Purchase History Loading...
          </p>
        ) : filteredGroups.length === 0 ? (
          <p style={{ padding: 25, textAlign: "center", color: "#64748b" }}>
            কোনো Purchase পাওয়া যায়নি
          </p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {filteredGroups.map((group) => {
              const expanded = expandedGroups.includes(group.key);

              return (
                <div
                  key={group.key}
                  style={{
                    border: "1px solid #dbe2ea",
                    borderRadius: 10,
                    overflow: "hidden",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    style={{
                      display: "block",
                      width: "100%",
                      padding: 15,
                      border: "none",
                      textAlign: "left",
                      background: expanded ? "#fff7ed" : "#f8fafc",
                      cursor: "pointer",
                    }}
                  >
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
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 9,
                          }}
                        >
                          <strong style={{ color: "#172554", fontSize: 16 }}>
                            {group.invoiceNumber}
                          </strong>

                          <span
                            style={{
                              padding: "3px 8px",
                              borderRadius: 20,
                              background: "#dbeafe",
                              color: "#1d4ed8",
                              fontSize: 11,
                              fontWeight: 700,
                            }}
                          >
                            {group.purchases.length} Purchase
                            {group.purchases.length > 1 ? "s" : ""}
                          </span>
                        </div>

                        <div
                          style={{
                            color: "#64748b",
                            fontSize: 12,
                            marginTop: 5,
                          }}
                        >
                          Supplier: {group.supplierName}
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 18,
                          flexWrap: "wrap",
                        }}
                      >
                        <div>
                          <div style={{ color: "#64748b", fontSize: 11 }}>
                            Bags / KG
                          </div>
                          <strong style={{ color: "#172554" }}>
                            {group.totalBags} / {money(group.totalKg)}
                          </strong>
                        </div>

                        <div>
                          <div style={{ color: "#64748b", fontSize: 11 }}>
                            Total Amount
                          </div>
                          <strong style={{ color: "#172554" }}>
                            {money(group.totalAmount)}
                          </strong>
                        </div>

                        <div>
                          <div style={{ color: "#64748b", fontSize: 11 }}>
                            Paid / Due
                          </div>
                          <strong>
                            <span style={{ color: "#15803d" }}>
                              {money(group.totalPaid)}
                            </span>
                            {" / "}
                            <span style={{ color: "#dc2626" }}>
                              {money(group.totalDue)}
                            </span>
                          </strong>
                        </div>

                        <span
                          style={{
                            fontSize: 20,
                            color: "#f47b20",
                            fontWeight: 700,
                          }}
                        >
                          {expanded ? "−" : "+"}
                        </span>
                      </div>
                    </div>
                  </button>

                  {expanded && (
                    <div
                      style={{
                        padding: 14,
                        background: "#fff",
                        borderTop: "1px solid #e2e8f0",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 8,
                          marginBottom: 12,
                        }}
                      >
                        <strong style={{ color: "#172554" }}>
                          এই Invoice-এর Purchase Details
                        </strong>

                        <span style={{ color: "#64748b", fontSize: 12 }}>
                          {group.purchases.length}টি Purchase Entry
                        </span>
                      </div>

                      {group.purchases.map((item, purchaseIndex) => (
                        <div key={item._id || purchaseIndex}>
                          {renderPurchaseDetails(item)}
                        </div>
                      ))}

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fit, minmax(130px, 1fr))",
                          gap: 10,
                          marginTop: 14,
                          padding: 14,
                          borderRadius: 9,
                          background: "#f1f5f9",
                        }}
                      >
                        {[
                          ["Invoice Bags", group.totalBags],
                          ["Invoice KG", money(group.totalKg)],
                          ["Invoice Amount", money(group.totalAmount)],
                          ["Invoice Paid", money(group.totalPaid)],
                          ["Invoice Due", money(group.totalDue)],
                        ].map(([label, value]) => (
                          <div key={label}>
                            <div style={{ color: "#64748b", fontSize: 11 }}>
                              {label}
                            </div>
                            <strong
                              style={{
                                display: "block",
                                marginTop: 5,
                                color:
                                  label === "Invoice Due"
                                    ? "#dc2626"
                                    : label === "Invoice Paid"
                                      ? "#15803d"
                                      : "#172554",
                              }}
                            >
                              {value}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Challan Popup */}
      {showChalanForm && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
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
    maxWidth: 1300,
    maxHeight: "96vh",
    overflowY: "auto",
    background: "#f8fafc",
    borderRadius: 18,
    padding: 24,
    boxSizing: "border-box",
    boxShadow: "0 25px 70px rgba(15,23,42,0.25)",
    border: "1px solid #e2e8f0",
  }}
>
          
<div
  style={{
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    padding: "4px 4px 20px",
    marginBottom: 22,
    borderBottom: "1px solid #e2e8f0",
  }}
>
  <div>
    <h2
      style={{
        margin: 0,
        fontSize: 25,
        fontWeight: 800,
        color: "#172554",
        letterSpacing: "-0.5px",
      }}
    >
      Create Challan
    </h2>

    <p
      style={{
        margin: "7px 0 0",
        fontSize: 13,
        color: "#64748b",
      }}
    >
      Master Invoice অনুযায়ী Product নির্বাচন করুন
    </p>
  </div>

  <button
    type="button"
    onClick={closeChalanForm}
    style={{
      width: 40,
      height: 40,
      border: "1px solid #e2e8f0",
      borderRadius: 12,
      background: "#fff",
      color: "#64748b",
      fontSize: 24,
      fontWeight: 400,
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    ×
  </button>
</div>
            {/* Source Selection */}
            <div
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: 10,
                overflow: "hidden",
                marginBottom: 18,
              }}
            >
              <div
                style={{
                  padding: 12,
                  background: "#f1f5f9",
                  fontWeight: 700,
                  color: "#172554",
                }}
              >
                Available Sources
              </div>

              {!allSources.length ? (
                <p style={{ padding: 18, color: "#64748b", margin: 0 }}>
                  কোনো Available Purchase Lot বা Location Stock নেই।
                </p>
              ) : (
                <div style={{ maxHeight: 300, overflowY: "auto" }}>
                  {groupedSources.map((group, index) => {
                    const groupKeys = group.sources.map(
                      (source) => source.sourceKey
                    );

                    const checked = groupKeys.every((key) =>
                      selectedKeys.includes(key)
                    );

                    return (
                      <label
                        key={`${group.masterInvoiceNumber}-${group.productName}-${index}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: 14,
                          borderBottom: "1px solid #edf2f7",
                          background: checked ? "#fff7ed" : "#fff",
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSourceGroup(group.sources)}
                          style={{
                            width: 18,
                            height: 18,
                            accentColor: "#f47b20",
                            flexShrink: 0,
                          }}
                        />

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 700,
                              color: "#f47b20",
                              marginBottom: 5,
                            }}
                          >
                            Master Invoice: {group.masterInvoiceNumber}
                          </div>

                          <div
                            style={{
                              fontWeight: 700,
                              color: "#172554",
                              fontSize: 14,
                            }}
                          >
                            {group.productName}
                          </div>

                          <div
                            style={{
                              color: "#64748b",
                              fontSize: 12,
                              marginTop: 5,
                            }}
                          >
                            {group.sources.length} Sources
                          </div>
                        </div>

                        <div
                          style={{
                            textAlign: "right",
                            whiteSpace: "nowrap",
                            fontSize: 13,
                          }}
                        >
                          <strong>{group.totalBags} Bags</strong>

                          <div style={{ color: "#64748b", marginTop: 4 }}>
                            {money(group.totalKg)} KG
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selection Summary */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                gap: 10,
                padding: 13,
                borderRadius: 9,
                background: "#f8fafc",
                marginBottom: 18,
              }}
            >
              <div>
                <div style={{ color: "#64748b", fontSize: 12 }}>
                  Selected Sources
                </div>
                <strong>{selectedSources.length}</strong>
              </div>

              <div>
                <div style={{ color: "#64748b", fontSize: 12 }}>
                  Available Bags
                </div>
                <strong>{selectedTotalBags}</strong>
              </div>

              <div>
                <div style={{ color: "#64748b", fontSize: 12 }}>
                  Available KG
                </div>
                <strong>{money(selectedTotalKg)}</strong>
              </div>

              <div>
                <div style={{ color: "#64748b", fontSize: 12 }}>
                  Challan KG
                </div>
                <strong style={{ color: "#15803d" }}>
                  {money(previewChallanKg)}
                </strong>
              </div>

              <div>
                <div style={{ color: "#64748b", fontSize: 12 }}>
                  Remaining Bags
                </div>
                <strong>{previewRemainingBags}</strong>
              </div>

              <div>
                <div style={{ color: "#64748b", fontSize: 12 }}>
                  Remaining KG
                </div>
                <strong>{money(previewRemainingKg)}</strong>
              </div>
            </div>


{/* Per Source Cost Preview */}
{allocationPreview.length > 0 && (
  <div
    style={{
      marginBottom: 18,
      padding: 14,
      border: "1px solid #fed7aa",
      borderRadius: 10,
      background: "#fff7ed",
    }}
  >
    <h4 style={{ margin: "0 0 12px", color: "#9a3412" }}>
      Challan Cost Preview
    </h4>

    <div style={{ overflowX: "auto" }}>
      <table
        style={{
          width: "100%",
          minWidth: 750,
          borderCollapse: "collapse",
          fontSize: 12,
          background: "#fff",
        }}
      >
        <thead>
          <tr style={{ background: "#ffedd5" }}>
            {[
              "Product / Source",
              "Challan Bag / KG",
              "Purchase Rate / KG",
              "Challan Amount",
              "Remaining Bag / KG",
              "Remaining Amount",
            ].map((heading) => (
              <th
                key={heading}
                style={{
                  padding: 10,
                  textAlign: "left",
                  whiteSpace: "nowrap",
                  borderBottom: "1px solid #fed7aa",
                }}
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
        {groupedAllocationPreview.map((item) => (
<tr
key={
  item.sourceType === "LOCATION"
    ? `STOCK_${item.stockId || item.sourceKey}`
    : item.purchaseId
      ? `PURCHASE_${item.purchaseId}_${String(item.productName || "Product").trim().toLowerCase()}`
      : item.sourceKey
}
>
              <td style={{ padding: 10 }}>
                <strong>{item.productName || "Product"}</strong>
                <div style={{ color: "#64748b", marginTop: 3 }}>
                  {item.sourceType === "PURCHASE"
                    ? "Purchase Lot"
                    : "Location Stock"}
                </div>
              </td>

              <td style={{ padding: 10, whiteSpace: "nowrap" }}>
                {item.sentBags} Bag / {money(item.sentKg)} KG
              </td>

              <td style={{ padding: 10 }}>
                ৳{money(item.purchaseRatePerKg)}
              </td>

              <td style={{ padding: 10, fontWeight: 700, color: "#15803d" }}>
                ৳{money(item.challanAmount)}
              </td>

              <td style={{ padding: 10, whiteSpace: "nowrap" }}>
                {item.remainingBags} Bag / {money(item.remainingKg)} KG
              </td>

              <td style={{ padding: 10, fontWeight: 700 }}>
                ৳{money(item.remainingAmount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
)}
            {/* Challan Form */}
            <form onSubmit={handleChalanSubmit}>


              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: 14,
                }}
              >
 
<div style={{ gridColumn: "1 / -1" }}>
  <label style={labelStyle}>
    Product অনুযায়ী Challan Bag নির্বাচন করুন *
  </label>

  <div style={{ display: "grid", gap: 12, marginTop: 10 }}>
    {groupedSelectedSources.map((group) => (
      <div
        key={group.groupKey}
        style={{
          padding: 12,
          border: "1px solid #e2e8f0",
          borderRadius: 10,
          background: "#fff",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 8,
          }}
        >
          <strong style={{ color: "#172554" }}>
            {group.productName || "Product"}
          </strong>

          <small style={{ color: "#64748b" }}>
            {group.sources.length}টি Source Group
          </small>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(140px, 1fr))",
            gap: 10,
            alignItems: "end",
          }}
        >
          <div>
            <label style={labelStyle}>Available Bag</label>
            <input
              type="number"
              value={group.availableBags}
              readOnly
              style={{
                ...inputStyle,
                background: "#f1f5f9",
              }}
            />
          </div>

          <div>
            <label style={labelStyle}>Challan Bag *</label>

<input
  type="text"
  inputMode="numeric"
  onFocus={(event) => event.target.select()}
  onChange={(event) => {
    const rawValue = toEnglishDigits(event.target.value).replace(/[^0-9]/g, "");

    const requested = Math.min(
      rawValue === "" ? 0 : Number(rawValue),
      Number(group.availableBags || 0)
    );

    setChallanBagsBySource((previous) => {
      const updated = { ...previous };
      let remaining = requested;

      group.sources.forEach((source) => {
        const sourceBags = Number(source.bags || 0);
        const allocated = Math.min(remaining, sourceBags);

        updated[source.sourceKey] = String(allocated);
        remaining -= allocated;
      });

      return updated;
    });
  }}
  placeholder="Challan Bag লিখুন"
  style={{
    ...inputStyle,
    width: "100%",
    color: "#172554",
    background: "#ffffff",
    cursor: "text",
    caretColor: "#f47b20",
  }}
/>

          </div>
        </div>
      </div>
    ))}
  </div>

  <small
    style={{
      color: "#64748b",
      display: "block",
      marginTop: 8,
    }}
  >
    মোট নির্বাচিত Challan Bag: {selectedChallanBags} Bag
  </small>
</div>


                <div>
                  <label style={labelStyle}>Destination Location *</label>
                  <select
                    name="locationId"
                    value={form.locationId}
                    onChange={handleFormChange}
                    required
                    style={inputStyle}
                  >
                    <option value="">Location নির্বাচন করুন</option>
                    {locations.map((location) => (
                      <option key={location._id} value={location._id}>
                        {location.locationName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Challan Date</label>
                  <input
                    type="date"
                    name="chalanDate"
                    value={form.chalanDate}
                    onChange={handleFormChange}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Vehicle Number</label>
                  <input
                    name="vehicleNumber"
                    value={form.vehicleNumber}
                    onChange={handleFormChange}
                    placeholder="গাড়ির নম্বর"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Driver Name</label>
                  <input
                    name="driverName"
                    value={form.driverName}
                    onChange={handleFormChange}
                    placeholder="ড্রাইভারের নাম"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Driver Mobile</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    name="driverMobile"
                    value={form.driverMobile}
                    onChange={handleFormChange}
                    placeholder="মোবাইল নম্বর"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Vehicle Rent / Transport</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    name="transportCost"
                    value={form.transportCost}
                    onChange={handleFormChange}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Commission</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    name="commission"
                    value={form.commission}
                    onChange={handleFormChange}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Labour</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    name="labour"
                    value={form.labour}
                    onChange={handleFormChange}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Previous Cash</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    name="previousCash"
                    value={form.previousCash}
                    onChange={handleFormChange}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Other Cost Description</label>
                  <input
                    name="otherCostDescription"
                    value={form.otherCostDescription}
                    onChange={handleFormChange}
                    placeholder="খরচের বিবরণ"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Other Cost Amount</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    name="otherCostAmount"
                    value={form.otherCostAmount}
                    onChange={handleFormChange}
                    style={inputStyle}
                  />
                </div>

                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>Notes</label>
                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={handleFormChange}
                    rows={3}
                    style={{ ...inputStyle, resize: "vertical" }}
                    placeholder="প্রয়োজনীয় নোট"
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
                নির্বাচিত Source-এর ক্রমানুসারে ব্যাগ Challan-এ যাবে।
                প্রতিটি ব্যাগের সংরক্ষিত প্রকৃত ওজন অনুযায়ী KG হিসাব হবে।
                বাকি ব্যাগগুলো নির্বাচিত Destination Location-এ Stock হবে।
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                  marginTop: 20,
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  onClick={closeChalanForm}
                  disabled={saving}
                  style={{
                    padding: "10px 17px",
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
disabled={
  saving ||
  !selectedSources.length ||
  !form.locationId ||
  !allocationPreview.some((item) => item.sentBags > 0) ||
  allocationPreview.some(
    (item) =>
      item.sentBags < 0 ||
      item.sentBags > Number(item.bags || 0)
  )
}
                  style={{
                    padding: "10px 20px",
                    border: "none",
                    borderRadius: 8,
                    background: "#f47b20",
                    color: "#fff",
                    fontWeight: 700,
                    cursor: saving ? "not-allowed" : "pointer",
                opacity:
  saving ||
  !selectedSources.length ||
  !form.locationId ||
  !allocationPreview.some((item) => item.sentBags > 0) ||
  allocationPreview.some(
    (item) =>
      item.sentBags > Number(item.bags || 0)
  )
    ? 0.6
    : 1,
                  }}
                >
                  {saving ? "Saving..." : "Save Challan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Purchase View Modal */}
      {viewPurchase && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            background: "rgba(15,23,42,0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 10,
            overflowY: "auto",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 1200,
              maxHeight: "95vh",
              overflowY: "auto",
              background: "#fff",
              borderRadius: 14,
              padding: 20,
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                marginBottom: 18,
              }}
            >
              <div>
                <h3 style={{ margin: 0, color: "#172554" }}>
                  Purchase Entry Details
                </h3>
                <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 12 }}>
                  {getPurchaseInvoiceNumber(viewPurchase)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setViewPurchase(null)}
                style={{
                  border: "none",
                  background: "#f1f5f9",
                  borderRadius: 8,
                  padding: "8px 13px",
                  cursor: "pointer",
                  fontSize: 20,
                }}
              >
                ×
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                gap: 10,
                marginBottom: 20,
              }}
            >
              {[
                ["Purchase Date", dateText(viewPurchase.purchaseDate)],
                ["Master Invoice", getPurchaseInvoiceNumber(viewPurchase)],
                ["Supplier", getPurchaseSupplierName(viewPurchase)],
                ["Mokam Name", viewPurchase.mokamName || "—"],
                ["Lot No", viewPurchase.lotNo || "—"],
                ["Mobile", viewPurchase.mobile || "—"],
                ["Total Bags", getPurchaseBags(viewPurchase)],
                ["Total KG", money(getPurchaseKg(viewPurchase))],
                ["Total Amount", money(getPurchaseAmount(viewPurchase))],
                ["Total Paid", money(viewPurchase.totalPaid)],
                ["Total Due", money(viewPurchase.totalDue)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  style={{
                    padding: 12,
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: "#64748b",
                      marginBottom: 5,
                    }}
                  >
                    {label}
                  </div>
                  <strong style={{ color: "#172554", fontSize: 14 }}>
                    {value}
                  </strong>
                </div>
              ))}
            </div>

            <h4 style={{ color: "#172554" }}>Product Details</h4>

            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  minWidth: 850,
                  borderCollapse: "collapse",
                  fontSize: 13,
                }}
              >
                <thead>
                  <tr style={{ background: "#f1f5f9" }}>
                    {[
                      "Product",
                      "Farmer Name",
                      "Mobile",
                      "Address",
                      "Bags",
                      "Total Weight",
                      "Rate / Mon",
                      "Amount",
                    ].map((heading) => (
                      <th
                        key={heading}
                        style={{
                          padding: 11,
                          textAlign: "left",
                          whiteSpace: "nowrap",
                          borderBottom: "1px solid #e2e8f0",
                        }}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {(viewPurchase.products || []).map((product, index) => {
                    const weights = product.bagWeights || [];
                    const kg =
                      product.totalWeight ??
                      weights.reduce(
                        (sum, weight) => sum + Number(weight || 0),
                        0
                      );

                    return (
                      <React.Fragment key={index}>
                        <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                          <td style={{ padding: 11, fontWeight: 700 }}>
                            {product.productName || "Product"}
                          </td>
                          <td style={{ padding: 11 }}>
                            {product.farmerName || "—"}
                          </td>
                          <td style={{ padding: 11 }}>
                            {product.farmerMobile || "—"}
                          </td>
                          <td style={{ padding: 11 }}>
                            {product.farmerAddress || "—"}
                          </td>
                          <td style={{ padding: 11 }}>
                            {Number(product.bags || 0)}
                          </td>
                          <td style={{ padding: 11 }}>
                            {money(kg)} KG
                          </td>
                          <td style={{ padding: 11 }}>
                            {money(product.ratePerMon)}
                          </td>
                          <td style={{ padding: 11, fontWeight: 700 }}>
                            {money(product.amount)}
                          </td>
                        </tr>

                        {weights.length > 0 && (
                          <tr style={{ background: "#f8fafc" }}>
                            <td
                              colSpan={8}
                              style={{
                                padding: 10,
                                borderBottom: "1px solid #e2e8f0",
                              }}
                            >
                              <strong style={{ marginRight: 10 }}>
                                Bag Weights:
                              </strong>

                              <span
                                style={{
                                  display: "inline-flex",
                                  flexWrap: "wrap",
                                  gap: 6,
                                }}
                              >
                                {weights.map((weight, weightIndex) => (
                                  <span
                                    key={weightIndex}
                                    style={{
                                      padding: "4px 8px",
                                      background: "#e2e8f0",
                                      borderRadius: 5,
                                      fontSize: 11,
                                    }}
                                  >
                                    {weightIndex + 1}: {money(weight)} KG
                                  </span>
                                ))}
                              </span>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div
              style={{
                marginTop: 18,
                padding: 13,
                background: "#f8fafc",
                borderRadius: 8,
                border: "1px solid #e2e8f0",
              }}
            >
              <strong style={{ color: "#172554" }}>Notes</strong>
              <p style={{ marginBottom: 0, color: "#475569", fontSize: 13 }}>
                {viewPurchase.notes || "No notes"}
              </p>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                marginTop: 18,
              }}
            >
              <button
                type="button"
                onClick={() => setViewPurchase(null)}
                style={{
                  ...buttonStyle,
                  padding: "9px 22px",
                  background: "#172554",
                  color: "#fff",
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
