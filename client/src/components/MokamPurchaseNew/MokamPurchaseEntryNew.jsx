
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  Package,
  X,
  Save,
  Pencil,
  CreditCard,
} from "lucide-react";
import toast from "react-hot-toast";
import MokamHandwritingPad from "./MokamHandwritingPad";

const KG_PER_MON = 40;
const DRAFT_API = "/mokam-purchase-new/draft";
const MASTER_INVOICE_API = "/mokam-master-invoices";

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
  masterInvoiceId: "",
  mokamName: "",
  mokamMobile: "",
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

  const weightLines = weightIndex >= 0 ? lines.slice(weightIndex + 1) : [];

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

export default function MokamPurchaseEntryNew({
  apiRequest,
  editPurchase,
  onEditComplete,
}) {
  const [purchase, setPurchase] = useState(emptyPurchase());
  const [mokamNameSuggestions, setMokamNameSuggestions] = useState(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("mokamNameSuggestions") || "[]"
      );
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [products, setProducts] = useState([]);
  const [otherCosts, setOtherCosts] = useState([]);
  const [expenseCategories, setExpenseCategories] = useState([]);
  const [draftProduct, setDraftProduct] = useState(emptyProduct());

  const [masterInvoices, setMasterInvoices] = useState([]);
  const [loadingMasterInvoices, setLoadingMasterInvoices] = useState(true);

  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPaymentProduct, setSelectedPaymentProduct] = useState(null);

  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    date: new Date().toISOString().slice(0, 10),
    method: "CASH",
    note: "",
  });

  const [farmerSuggestions, setFarmerSuggestions] = useState([]);
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [productSuggestions, setProductSuggestions] = useState([]);

  const [loadingDraft, setLoadingDraft] = useState(true);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savingFinalPurchase, setSavingFinalPurchase] = useState(false);

  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [editingPurchaseId, setEditingPurchaseId] = useState(null);

  const finalizingRef = useRef(false);
  const [draftError, setDraftError] = useState("");
  const saveTimer = useRef(null);

  // Master Mokam Invoice list load
  useEffect(() => {
    let active = true;

    async function loadMasterInvoices() {
      try {
        const result = await apiRequest(MASTER_INVOICE_API);

        if (!active) return;

        const invoices =
          result.invoices ||
          result.data?.invoices ||
          result.data ||
          [];
console.log(
  "MASTER INVOICE CHECK:",
  invoices.map((item) => ({
    invoiceNumber: item.invoiceNumber,
    id: item._id,
    challanCreated: item.challanCreated,
  }))
);
        setMasterInvoices(Array.isArray(invoices) ? invoices : []);
      } catch (error) {
        console.error("Master Invoice load error:", error);

        if (active) {
          toast.error(error.message || "Master Invoice লোড করা যায়নি");
        }
      } finally {
        if (active) setLoadingMasterInvoices(false);
      }
    }

    loadMasterInvoices();

    return () => {
      active = false;
    };
  }, [apiRequest]);

  // Purchase history load
  async function loadPurchaseHistory() {
    try {
      setLoadingHistory(true);

      const result = await apiRequest("/mokam-purchase");

      setPurchaseHistory(
        result.purchases ||
        result.data?.purchases ||
        []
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

  // Load Expense Categories for Other Costs suggestions
  useEffect(() => {
    let active = true;

    async function loadExpenseCategories() {
      try {
        const result = await apiRequest("/mokam-account-categories");
        const categories = Array.isArray(result)
          ? result
          : result.categories || result.data?.categories || [];

        if (active) {
          setExpenseCategories(
            categories.filter((category) => category.categoryType === "EXPENSE")
          );
        }
      } catch (error) {
        console.error("Expense Categories Load Error:", error);
      }
    }

    loadExpenseCategories();
    return () => {
      active = false;
    };
  }, [apiRequest]);

  // Selected Master Invoice
  const selectedMasterInvoice = useMemo(
    () =>
      masterInvoices.find(
        (invoice) =>
          String(invoice._id) === String(purchase.masterInvoiceId)
      ) || null,
    [masterInvoices, purchase.masterInvoiceId]
  );

  function selectMasterInvoice(invoiceId) {
    setPurchase((previous) => ({
      ...previous,
      masterInvoiceId: invoiceId,
    }));
  }

  // Load saved draft from MongoDB
  useEffect(() => {
    let active = true;

    async function loadDraft() {
      if (editPurchase?._id) {
        setLoadingDraft(false);
        setDraftLoaded(true);
        return;
      }

      try {
        const result = await apiRequest(DRAFT_API);

        if (!active) return;

        if (result.draft) {
          const draft = result.draft;

          setPurchase({
            ...emptyPurchase(),
            purchaseDate: draft.purchaseDate
              ? String(draft.purchaseDate).slice(0, 10)
              : emptyPurchase().purchaseDate,
            masterInvoiceId:
              typeof draft.masterInvoiceId === "object"
                ? draft.masterInvoiceId?._id || ""
                : draft.masterInvoiceId || "",
            mokamName: draft.mokamName || "",
            mokamMobile: draft.mokamMobile || "",
          });

          setProducts(
            (draft.products || []).map((product, index) => ({
              ...product,
              localId: product.localId || `loaded-${index}-${Date.now()}`,
              totalWeight: Number(
                product.totalWeight ??
                  (product.bagWeights || []).reduce(
                    (sum, weight) => sum + Number(weight || 0),
                    0
                  )
              ),
              amount: Number(
                product.amount ??
                  (((product.bagWeights || []).reduce(
                    (sum, weight) => sum + Number(weight || 0),
                    0
                  ) / KG_PER_MON) *
                    Number(product.ratePerMon || 0))
              ),
            }))
          );

          setOtherCosts(draft.otherCosts || []);

          setDraftProduct({
            ...emptyProduct(),
            ...(draft.draftProduct || {}),
          });
        }
      } catch (error) {
        console.error("Mokam draft load error:", error);

        if (active) {
          setDraftError("Draft লোড করা যায়নি");
          toast.error(error.message || "Draft লোড করা যায়নি");
        }
      } finally {
        if (active) {
          setLoadingDraft(false);
          setDraftLoaded(true);
        }
      }
    }

    loadDraft();

    return () => {
      active = false;
    };
  }, [apiRequest, editPurchase]);

  useEffect(() => {
    if (!loadingDraft && editPurchase?._id) {
      openEditPurchase(editPurchase);
    }
  }, [loadingDraft, editPurchase]);

  // Automatically save all form data to MongoDB
  useEffect(() => {
    if (
      !draftLoaded ||
      loadingDraft ||
      finalizingRef.current ||
      editingPurchaseId
    ) {
      return;
    }

    if (saveTimer.current) clearTimeout(saveTimer.current);

    saveTimer.current = setTimeout(async () => {
      try {
        setSavingDraft(true);
        setDraftError("");

        await apiRequest(DRAFT_API, {
          method: "PUT",
          body: JSON.stringify({
            ...purchase,
            products,
            otherCosts,
            draftProduct,
          }),
        });
      } catch (error) {
        console.error("Mokam draft auto-save error:", error);
        setDraftError("Draft সংরক্ষণ হয়নি");
      } finally {
        setSavingDraft(false);
      }
    }, 800);

    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [
    purchase,
    products,
    otherCosts,
    draftProduct,
    draftLoaded,
    loadingDraft,
    apiRequest,
    editingPurchaseId,
  ]);

  function openEditPurchase(purchaseItem) {
    setEditingPurchaseId(purchaseItem._id);

    const masterInvoiceId =
      typeof purchaseItem.masterInvoiceId === "object"
        ? purchaseItem.masterInvoiceId?._id || ""
        : purchaseItem.masterInvoiceId || "";

    setPurchase({
      purchaseDate: purchaseItem.purchaseDate
        ? String(purchaseItem.purchaseDate).slice(0, 10)
        : emptyPurchase().purchaseDate,
      masterInvoiceId,
      mokamName: purchaseItem.mokamName || "",
      mokamMobile: purchaseItem.mokamMobile || "",
    });

    setProducts(
      (purchaseItem.products || []).map((product, index) => ({
        ...product,
        localId: product.localId || `edit-${index}-${Date.now()}`,
        totalWeight: Number(
          product.totalWeight ||
            (product.bagWeights || []).reduce(
              (sum, weight) => sum + Number(weight || 0),
              0
            )
        ),
        amount: Number(product.amount || 0),
        payments: Array.isArray(product.payments) ? product.payments : [],
      }))
    );

    setOtherCosts(purchaseItem.otherCosts || []);

    toast.success("Purchase Edit Mode চালু হয়েছে");
  }

  async function saveFinalPurchase() {
    if (savingFinalPurchase) return;

    if (!purchase.purchaseDate) {
      toast.error("Purchase Date নির্বাচন করুন");
      return;
    }

    if (!purchase.mokamName?.trim()) {
      toast.error("Mokam Name দিতে হবে");
      return;
    }

    // নতুন Purchase-এ Master Invoice নির্বাচন বাধ্যতামূলক।
    // পুরোনো Edit record-এ Master Invoice না থাকলেও Edit করা যাবে।
    if (!editingPurchaseId && !purchase.masterInvoiceId) {
      toast.error("আগে Master Mokam Invoice নির্বাচন করুন");
      return;
    }

    if (products.length === 0) {
      toast.error("কমপক্ষে একটি Product যোগ করুন");
      return;
    }

    const invalidPayment = products.some((product) => {
      const amount = Number(product.amount || 0);
      const paid = getProductPaid(product);
      return amount < 0 || paid > amount;
    });

    if (invalidPayment) {
      toast.error("Product Amount এবং Paid Amount যাচাই করুন");
      return;
    }

    try {
      setSavingFinalPurchase(true);
      finalizingRef.current = true;

      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }

      const payload = {
        ...purchase,
        products,
        otherCosts,
      };

      if (editingPurchaseId) {
        await apiRequest(`/mokam-purchase/${editingPurchaseId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });

        toast.success("Purchase Updated Successfully");
        onEditComplete?.();
      } else {
        await apiRequest("/mokam-purchase", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        await apiRequest(DRAFT_API, {
          method: "DELETE",
        });

        toast.success("Final Purchase Saved Successfully");
      }

      await loadPurchaseHistory();

      setEditingPurchaseId(null);
      setPurchase(emptyPurchase());
      setProducts([]);
      setOtherCosts([]);
      setDraftProduct(emptyProduct());
      setDraftError("");
    } catch (error) {
      console.error("Final Purchase Save Error:", error);
      toast.error(error.message || "Final Purchase Save Failed");
    } finally {
      finalizingRef.current = false;
      setSavingFinalPurchase(false);
    }
  }

  function updatePurchase(name, value) {
    setPurchase((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function updateDraft(name, value) {
    setDraftProduct((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function searchFarmers(value, target = "name") {
    if (!value.trim()) {
      if (target === "address") setAddressSuggestions([]);
      else setFarmerSuggestions([]);
      return;
    }

    try {
      const result = await apiRequest(
        `/mokam-farmers?search=${encodeURIComponent(value.trim())}`
      );

      const farmers = result.farmers || [];

      if (target === "address") setAddressSuggestions(farmers);
      else setFarmerSuggestions(farmers);
    } catch (error) {
      console.error("Farmer search error:", error);
    }
  }

  async function searchProducts(value) {
    if (!value.trim()) {
      setProductSuggestions([]);
      return;
    }

    try {
      const result = await apiRequest(
        `/mokam-purchase-new/products/search?search=${encodeURIComponent(
          value.trim()
        )}`
      );

      setProductSuggestions(result.products || []);
    } catch (error) {
      console.error("Product search error:", error);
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
    setAddressSuggestions([]);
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
      toast.error(
        "লেখা থেকে তথ্য পাওয়া যায়নি। নির্দিষ্ট ফরম্যাটে লিখে আবার চেষ্টা করুন।"
      );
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

    return {
      weights,
      totalWeight,
      bags,
      amount,
    };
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

    if (
      !Number.isInteger(Number(product.bags)) ||
      Number(product.bags) < 1
    ) {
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
      totalWeight: calculation.totalWeight,
      amount: calculation.amount,
    };
  }

  function openEditProduct(product) {
    setEditingProductId(product.localId);

    setDraftProduct({
      inputMode: "text",
      productName: product.productName || "",
      farmerName: product.farmerName || "",
      farmerAddress: product.farmerAddress || "",
      farmerMobile: product.farmerMobile || "",
      bags: String(product.bags || ""),
      weightsText: (product.bagWeights || []).join("\n"),
      ratePerMon: String(product.ratePerMon || ""),
    });

    setFarmerSuggestions([]);
    setAddressSuggestions([]);
    setProductSuggestions([]);
    setShowProductModal(true);
  }

  function saveDraftProduct(closeAfterSave) {
    let cleanProduct;

    try {
      cleanProduct = validateDraftProduct();
    } catch (error) {
      toast.error(error.message);
      return;
    }

    if (editingProductId) {
      const existingProduct = products.find(
        (product) => product.localId === editingProductId
      );

      const payments = existingProduct?.payments || [];
      const totalPaid = payments.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      );

      if (totalPaid > Number(cleanProduct.amount || 0)) {
        toast.error(
          "Product Amount আগের Paid Amount-এর চেয়ে কম হতে পারবে না"
        );
        return;
      }

      setProducts((previous) =>
        previous.map((product) =>
          product.localId === editingProductId
            ? {
                ...cleanProduct,
                localId: editingProductId,
                payments,
              }
            : product
        )
      );

      setEditingProductId(null);
      toast.success("Product Updated Successfully");
    } else {
      setProducts((previous) => [
        ...previous,
        {
          ...cleanProduct,
          localId: `${Date.now()}-${Math.random()}`,
          payments: [],
        },
      ]);

      toast.success("Product Added Successfully");
    }

    setDraftProduct(emptyProduct());
    setFarmerSuggestions([]);
    setAddressSuggestions([]);
    setProductSuggestions([]);

    if (closeAfterSave) {
      setShowProductModal(false);
      setEditingProductId(null);
    }
  }

  function openProductModal() {
    setEditingProductId(null);
    setDraftProduct(emptyProduct());
    setFarmerSuggestions([]);
    setAddressSuggestions([]);
    setProductSuggestions([]);
    setShowProductModal(true);
  }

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

  function openPaymentModal(product) {
    setSelectedPaymentProduct(product);

    setPaymentForm({
      amount: "",
      date: new Date().toISOString().slice(0, 10),
      method: "CASH",
      note: "",
    });

    setShowPaymentModal(true);
  }

  function saveProductPayment() {
    if (!selectedPaymentProduct) return;

    const amount = Number(paymentForm.amount);
    const due = getProductDue(selectedPaymentProduct);

    if (!paymentForm.amount || !Number.isFinite(amount) || amount <= 0) {
      toast.error("সঠিক Payment Amount লিখুন");
      return;
    }

    if (amount > due) {
      toast.error(`সর্বোচ্চ Due Amount ${money(due)} টাকা`);
      return;
    }

    if (!paymentForm.date) {
      toast.error("Payment Date নির্বাচন করুন");
      return;
    }

    if (!paymentForm.method) {
      toast.error("Payment Method নির্বাচন করুন");
      return;
    }

    const newPayment = {
      amount,
      date: paymentForm.date,
      method: paymentForm.method,
      note: paymentForm.note || "",
    };

    setProducts((previous) =>
      previous.map((product) =>
        product.localId === selectedPaymentProduct.localId
          ? {
              ...product,
              payments: [...(product.payments || []), newPayment],
            }
          : product
      )
    );

    setShowPaymentModal(false);
    setSelectedPaymentProduct(null);
    toast.success("Payment Saved Successfully");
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
    setOtherCosts((previous) =>
      previous.filter((_, i) => i !== index)
    );
  }

  const totals = useMemo(() => {
    const totalBags = products.reduce(
      (sum, product) => sum + Number(product.bags || 0),
      0
    );

    const totalWeight = products.reduce(
      (sum, product) => sum + Number(product.totalWeight || 0),
      0
    );

    const productAmount = products.reduce(
      (sum, product) => sum + Number(product.amount || 0),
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

  // Group saved Other Costs by Master Invoice
  const otherCostTransactions = useMemo(() => {
    const groups = new Map();

    purchaseHistory.forEach((item) => {
      // Purchase API-তে Master Invoice populated object অথবা শুধু ID হতে পারে।
      const masterInvoice = item.masterInvoiceId || item.masterInvoice || null;
      const masterInvoiceId =
        typeof masterInvoice === "object"
          ? masterInvoice?._id || masterInvoice?.id || ""
          : masterInvoice || "";

      // শুধু ID থাকলে Master Invoice list থেকে invoice number বের করি।
      const matchedInvoice = masterInvoices.find(
        (invoice) => String(invoice._id || invoice.id) === String(masterInvoiceId)
      );
      const invoiceNumber =
        (typeof masterInvoice === "object" &&
          (masterInvoice?.invoiceNumber || masterInvoice?.masterInvoiceNumber)) ||
        item.masterInvoiceNumber ||
        matchedInvoice?.invoiceNumber ||
        matchedInvoice?.masterInvoiceNumber ||
        (masterInvoiceId ? `Invoice ID: ${masterInvoiceId}` : "No Master Invoice");

      const groupKey = masterInvoiceId || `purchase-${item._id}`;
      const costs = Array.isArray(item.otherCosts) ? item.otherCosts : [];

      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          id: groupKey,
          invoiceNumber,
          mokamName: item.mokamName || "—",
          purchases: [],
          costs: [],
          total: 0,
        });
      }

      const group = groups.get(groupKey);
      group.purchases.push(item);
      costs.forEach((cost) => {
        const amount = Number(cost.amount || 0);
        group.costs.push({
          ...cost,
          purchaseId: item._id,
          purchaseDate: item.purchaseDate,
          mokamName: item.mokamName || "—",
        });
        group.total += Number.isFinite(amount) ? amount : 0;
      });
    });

    return Array.from(groups.values())
      .filter((group) => group.costs.length > 0)
      .sort((a, b) => String(b.invoiceNumber).localeCompare(String(a.invoiceNumber)));
  }, [purchaseHistory, masterInvoices]);

  if (loadingDraft) {
    return (
      <div style={{ padding: 30, textAlign: "center", color: "#64748b" }}>
        Purchase Draft লোড হচ্ছে...
      </div>
    );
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
            নতুন মোকাম ক্রয়, পণ্যের ওজন ও ক্রয়ের তথ্য
          </p>
        </div>

        <div
          style={{
            padding: "9px 13px",
            borderRadius: 8,
            background: draftError
              ? "#fef2f2"
              : savingDraft
                ? "#fff7ed"
                : "#f0fdf4",
            color: draftError
              ? "#dc2626"
              : savingDraft
                ? "#c2410c"
                : "#15803d",
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          {draftError
            ? draftError
            : savingDraft
              ? "Draft সংরক্ষণ হচ্ছে..."
              : "Draft Auto-save চালু"}
        </div>
      </div>

      {/* Purchase Information */}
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
              onChange={(e) =>
                updatePurchase("purchaseDate", e.target.value)
              }
              required
            />
          </div>

          <div>
            <label style={labelStyle}>মোকামের নাম *</label>
            <input
              style={inputStyle}
              list="mokam-name-suggestions"
              value={purchase.mokamName}
              onChange={(e) => updatePurchase("mokamName", e.target.value)}
              onBlur={() => {
                const name = String(purchase.mokamName || "").trim();
                if (!name) return;

                setMokamNameSuggestions((previous) => {
                  const updated = [
                    name,
                    ...previous.filter(
                      (item) =>
                        String(item).toLowerCase() !== name.toLowerCase()
                    ),
                  ];
                  localStorage.setItem(
                    "mokamNameSuggestions",
                    JSON.stringify(updated)
                  );
                  return updated;
                });
              }}
              placeholder="মোকামের নাম লিখুন বা নির্বাচন করুন"
              autoComplete="off"
            />
            <datalist id="mokam-name-suggestions">
              {mokamNameSuggestions.map((name, index) => (
                <option key={`${name}-${index}`} value={name} />
              ))}
            </datalist>
          </div>

          <div>
            <label style={labelStyle}>মোকামের মোবাইল</label>
         <input
  type="tel"
  inputMode="numeric"
  style={inputStyle}
  value={purchase.mokamMobile}
  maxLength={11}
  onChange={(e) => {
    const englishValue = e.target.value
      .replace(/[০-৯]/g, (digit) =>
        "০১২৩৪৫৬৭৮৯".indexOf(digit)
      )
      .replace(/[^0-9]/g, "")
      .slice(0, 11);

    updatePurchase("mokamMobile", englishValue);
  }}
  placeholder="মোবাইল নম্বর (১১ ডিজিট)"
/>
          </div>
        </div>

        {/* Master Invoice Selector */}
        <div
          style={{
            padding: 14,
            border: "1px solid #fed7aa",
            background: "#fff7ed",
            borderRadius: 10,
            marginTop: 16,
          }}
        >
          <label style={labelStyle}>Master Mokam Invoice *</label>

         <select
  style={inputStyle}
  value={purchase.masterInvoiceId}
  onChange={(e) => selectMasterInvoice(e.target.value)}
  disabled={loadingMasterInvoices}
>
  <option value="">
    {loadingMasterInvoices
      ? "Master Invoice লোড হচ্ছে..."
      : "-- Master Invoice নির্বাচন করুন --"}
  </option>

  {masterInvoices
    .filter(
      (invoice) =>
        !invoice.challanCreated ||
        String(invoice._id) === String(purchase.masterInvoiceId)
    )
    .map((invoice) => (
      <option key={invoice._id} value={invoice._id}>
        {invoice.invoiceNumber || "Invoice"} —{" "}
        {invoice.supplierName || "Supplier"} —{" "}
        {invoice.challanSerial || "No Challan"}
      </option>
    ))}
</select>

          {selectedMasterInvoice && (
            <div
              style={{
                marginTop: 12,
                padding: 12,
                background: "#fff",
                border: "1px solid #fed7aa",
                borderRadius: 8,
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
                gap: 10,
                fontSize: 13,
              }}
            >
              <div>
                <span style={{ color: "#64748b" }}>Invoice Number</span>
                <strong style={{ display: "block", color: "#172554" }}>
                  {selectedMasterInvoice.invoiceNumber || "—"}
                </strong>
              </div>

              <div>
                <span style={{ color: "#64748b" }}>Supplier Name</span>
                <strong style={{ display: "block", color: "#172554" }}>
                  {selectedMasterInvoice.supplierName || "—"}
                </strong>
              </div>

              <div>
                <span style={{ color: "#64748b" }}>Supplier Mobile</span>
                <strong style={{ display: "block", color: "#172554" }}>
                  {selectedMasterInvoice.supplierMobile || "—"}
                </strong>
              </div>

              <div>
                <span style={{ color: "#64748b" }}>Challan Serial</span>
                <strong style={{ display: "block", color: "#172554" }}>
                  {selectedMasterInvoice.challanSerial || "—"}
                </strong>
              </div>

              <div>
                <span style={{ color: "#64748b" }}>Invoice Date</span>
                <strong style={{ display: "block", color: "#172554" }}>
                  {selectedMasterInvoice.invoiceDate
                    ? String(selectedMasterInvoice.invoiceDate).slice(0, 10)
                    : "—"}
                </strong>
              </div>
            </div>
          )}

          {!loadingMasterInvoices && masterInvoices.length === 0 && (
            <p style={{ margin: "8px 0 0", color: "#b45309", fontSize: 12 }}>
              কোনো Master Invoice পাওয়া যায়নি। আগে Master Mokam Invoice তৈরি করুন।
            </p>
          )}
        </div>
      </section>

      {/* Product List */}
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
  disabled={!purchase.masterInvoiceId}
  style={{
    display: "inline-flex",
    alignItems: "center",
    gap: 7,
    padding: "11px 16px",
    border: "none",
    borderRadius: 8,
    color: "#fff",
    background: purchase.masterInvoiceId ? "#f47b20" : "#94a3b8",
    fontWeight: 700,
    cursor: purchase.masterInvoiceId ? "pointer" : "not-allowed",
    opacity: purchase.masterInvoiceId ? 1 : 0.65,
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
          <div style={{ marginTop: 16, overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                minWidth: 650,
                borderCollapse: "collapse",
                fontSize: 13,
              }}
            >
              <thead>
                <tr style={{ background: "#f1f5f9" }}>
                  {[
                    "পণ্য",
                    "কৃষক",
                    "ঠিকানা",
                    "বস্তা",
                    "ওজন KG",
                    "দর / মণ",
                    "টাকার পরিমাণ",
                    "Action",
                  ].map((heading) => (
                    <th
                      key={heading}
                      style={{
                        padding: 11,
                        textAlign: "left",
                        borderBottom: "1px solid #e2e8f0",
                        color: "#334155",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {products.map((product) => (
                  <tr key={product.localId}>
                    <td style={{ padding: 11, borderBottom: "1px solid #eee" }}>
                      {product.productName}
                    </td>
                    <td style={{ padding: 11, borderBottom: "1px solid #eee" }}>
                      {product.farmerName}
                    </td>
                    <td style={{ padding: 11, borderBottom: "1px solid #eee" }}>
                      {product.farmerAddress}
                    </td>
                    <td style={{ padding: 11, borderBottom: "1px solid #eee" }}>
                      {product.bags}
                    </td>
                    <td style={{ padding: 11, borderBottom: "1px solid #eee" }}>
                      {money(product.totalWeight)}
                    </td>
                    <td style={{ padding: 11, borderBottom: "1px solid #eee" }}>
                      ৳{money(product.ratePerMon)}
                    </td>
                    <td
                      style={{
                        padding: 11,
                        borderBottom: "1px solid #eee",
                        color: "#15803d",
                        fontWeight: 700,
                      }}
                    >
                      ৳{money(product.amount)}
                    </td>
                    <td
                      style={{
                        padding: 11,
                        borderBottom: "1px solid #eee",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => openEditProduct(product)}
                          title="Edit Product"
                          style={{
                            padding: 8,
                            border: "1px solid #bfdbfe",
                            borderRadius: 8,
                            background: "#eff6ff",
                            color: "#2563eb",
                            cursor: "pointer",
                          }}
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          type="button"
                          onClick={() => openPaymentModal(product)}
                          title="Paid"
                          style={{
                            padding: 8,
                            border: "1px solid #bbf7d0",
                            borderRadius: 8,
                            background: "#f0fdf4",
                            color: "#15803d",
                            cursor: "pointer",
                          }}
                        >
                          <CreditCard size={16} />
                        </button>

                        <button
                          type="button"
                          onClick={() => removeProduct(product.localId)}
                          title="Delete Product"
                          style={{
                            padding: 8,
                            border: "1px solid #fecaca",
                            borderRadius: 8,
                            background: "#fff",
                            color: "#dc2626",
                            cursor: "pointer",
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Other Costs */}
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
                list="mokam-expense-category-list"
                value={cost.description}
                onChange={(e) =>
                  updateOtherCost(index, "description", e.target.value)
                }
                placeholder="খরচের Category নির্বাচন বা লিখুন"
                autoComplete="off"
              />
            </div>

            <div>
              <label style={labelStyle}>টাকার পরিমাণ</label>
          <input
  type="text"
  inputMode="decimal"
  style={inputStyle}
  value={cost.amount}
  onChange={(e) => {
    const englishValue = e.target.value.replace(
      /[০-৯]/g,
      (digit) => "০১২৩৪৫৬৭৮৯".indexOf(digit)
    );

    updateOtherCost(index, "amount", englishValue);
  }}
  placeholder="টাকা"
/>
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

        <datalist id="mokam-expense-category-list">
          {expenseCategories.map((category) => (
            <option key={category._id} value={category.categoryName} />
          ))}
        </datalist>
      </section>

      {/* Purchase Summary */}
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

        <button
          type="button"
          onClick={saveFinalPurchase}
          disabled={savingFinalPurchase || products.length === 0}
          style={{
            width: "100%",
            marginTop: 18,
            padding: "14px 18px",
            border: "none",
            borderRadius: 9,
            background: savingFinalPurchase ? "#94a3b8" : "#15803d",
            color: "#fff",
            fontSize: 15,
            fontWeight: 700,
            cursor: savingFinalPurchase ? "not-allowed" : "pointer",
          }}
        >
          {savingFinalPurchase
            ? editingPurchaseId
              ? "Purchase Updating..."
              : "Final Purchase Saving..."
            : editingPurchaseId
              ? "Update Purchase"
              : "Final Purchase Save"}
        </button>
      </section>

      {/* Purchase History */}
      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-800">
            Purchase History
          </h3>
          <span className="text-sm text-gray-500">
            Total: {purchaseHistory.length}
          </span>
        </div>

        {loadingHistory ? (
          <p className="py-6 text-center text-gray-500">
            Purchase History Loading...
          </p>
        ) : purchaseHistory.length === 0 ? (
          <p className="py-6 text-center text-gray-500">
            কোনো Purchase পাওয়া যায়নি
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-sm">
              <thead>
                <tr className="border-b bg-gray-50 text-left text-gray-600">
                  <th className="p-3">Lot No</th>
                  <th className="p-3">Master Invoice</th>
                  <th className="p-3">Mokam Name</th>
                  <th className="p-3 text-right">Total Bags</th>
                  <th className="p-3 text-right">Total KG</th>
                  <th className="p-3 text-right">Total Amount</th>
                  <th className="p-3 text-right">Paid</th>
                  <th className="p-3 text-right">Due</th>
                  <th className="p-3 text-center">Action</th>
                </tr>
              </thead>

              <tbody>
                {purchaseHistory.map((item) => {
                  const itemProducts = item.products || [];

                  const totalBags = itemProducts.reduce(
                    (sum, product) => sum + Number(product.bags || 0),
                    0
                  );

                  const totalKg = itemProducts.reduce(
                    (sum, product) =>
                      sum +
                      Number(
                        product.totalWeight ||
                          (product.bagWeights || []).reduce(
                            (weightSum, weight) =>
                              weightSum + Number(weight || 0),
                            0
                          )
                      ),
                    0
                  );

                  const totalAmount = Number(
                    item.totalProductAmount ||
                      itemProducts.reduce(
                        (sum, product) =>
                          sum + Number(product.amount || 0),
                        0
                      )
                  );

                  const invoiceNumber =
                    item.masterInvoiceId?.invoiceNumber ||
                    item.masterInvoiceNumber ||
                    "—";

                  return (
                    <tr
                      key={item._id}
                      className="border-b hover:bg-orange-50"
                    >
                      <td className="p-3 font-semibold text-orange-600">
                        {item.lotNo || itemProducts[0]?.lotNo || "—"}
                      </td>

                      <td className="p-3 font-medium text-blue-700">
                        {invoiceNumber}
                      </td>

                      <td className="p-3">{item.mokamName || "—"}</td>

                      <td className="p-3 text-right">{totalBags}</td>

                      <td className="p-3 text-right">{money(totalKg)}</td>

                      <td className="p-3 text-right">
                        {money(totalAmount)}
                      </td>

                      <td className="p-3 text-right text-green-600">
                        {money(item.totalPaid || 0)}
                      </td>

                      <td className="p-3 text-right text-red-600">
                        {money(item.totalDue || 0)}
                      </td>

                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => openEditPurchase(item)}
                          className="rounded-lg bg-orange-500 px-3 py-1.5 font-medium text-white hover:bg-orange-600"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Other Cost Transaction List - grouped by Master Invoice */}
      <section style={cardStyle}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 style={{ margin: 0, color: "#172554", fontSize: 16 }}>
              Other Cost Transaction List
            </h3>
            <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 12 }}>
              একই Master Invoice-এর সব Purchase-এর খরচ একসঙ্গে দেখানো হয়েছে।
            </p>
          </div>
          <strong style={{ color: "#b45309", fontSize: 14 }}>
            মোট Invoice: {otherCostTransactions.length}
          </strong>
        </div>

        {loadingHistory ? (
          <p style={{ padding: 18, textAlign: "center", color: "#64748b" }}>
            Transaction লোড হচ্ছে...
          </p>
        ) : otherCostTransactions.length === 0 ? (
          <p style={{ padding: 18, textAlign: "center", color: "#64748b" }}>
            এখনো কোনো Other Cost Transaction পাওয়া যায়নি।
          </p>
        ) : (
          <div style={{ display: "grid", gap: 14 }}>
            {otherCostTransactions.map((group) => (
              <div
                key={group.id}
                style={{
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                    padding: "12px 14px",
                    background: "#f8fafc",
                  }}
                >
                  <div>
                    <strong style={{ color: "#172554" }}>
                      Invoice: {group.invoiceNumber}
                    </strong>
                    <div style={{ marginTop: 3, color: "#64748b", fontSize: 12 }}>
                      Mokam: {group.mokamName} · Purchase: {group.purchases.length}
                    </div>
                  </div>
                  <strong style={{ color: "#b45309" }}>
                    মোট খরচ: ৳{money(group.total)}
                  </strong>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", minWidth: 520, borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: "#fff", color: "#64748b", textAlign: "left" }}>
                        <th style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>তারিখ</th>
                        <th style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>মোকাম</th>
                        <th style={{ padding: 10, borderBottom: "1px solid #e2e8f0" }}>খরচের বিবরণ</th>
                        <th style={{ padding: 10, borderBottom: "1px solid #e2e8f0", textAlign: "right" }}>টাকা</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.costs.map((cost, index) => (
                        <tr key={`${cost.purchaseId}-${index}`}>
                          <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9", whiteSpace: "nowrap" }}>
                            {cost.purchaseDate ? String(cost.purchaseDate).slice(0, 10) : "—"}
                          </td>
                          <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9" }}>{cost.mokamName}</td>
                          <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9" }}>{cost.description || "—"}</td>
                          <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9", textAlign: "right", fontWeight: 600 }}>
                            ৳{money(cost.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: "#fffbeb" }}>
                        <td colSpan={3} style={{ padding: 11, textAlign: "right", fontWeight: 700, color: "#92400e" }}>
                          Invoice-এর মোট Other Costs
                        </td>
                        <td style={{ padding: 11, textAlign: "right", fontWeight: 700, color: "#92400e" }}>
                          ৳{money(group.total)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Draft Notice */}
      <div
        style={{
          padding: 14,
          border: "1px solid #fed7aa",
          borderRadius: 9,
          background: "#fff7ed",
          color: "#9a3412",
          fontSize: 13,
          lineHeight: 1.7,
        }}
      >
        <strong>Draft Auto-save:</strong> আপনার Purchase-এর তথ্য স্বয়ংক্রিয়ভাবে
        MongoDB-তে সংরক্ষিত হচ্ছে। Final Purchase Save করলে Purchase API-তে
        তথ্য পাঠানো হবে।
      </div>

      {/* Product Modal */}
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
                  {editingProductId ? "Edit Product" : "Product Entry"}
                </h3>
                <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 12 }}>
                  পণ্যের তথ্য পূরণ করে তালিকায় যোগ করুন
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowProductModal(false);
                  setEditingProductId(null);
                }}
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
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  marginBottom: 16,
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  onClick={() => updateDraft("inputMode", "handwriting")}
                  style={{
                    padding: "10px 14px",
                    borderRadius: 8,
                    border:
                      draftProduct.inputMode === "handwriting"
                        ? "1px solid #172554"
                        : "1px solid #cbd5e1",
                    background:
                      draftProduct.inputMode === "handwriting"
                        ? "#172554"
                        : "#fff",
                    color:
                      draftProduct.inputMode === "handwriting"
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
                    border:
                      draftProduct.inputMode === "text"
                        ? "1px solid #172554"
                        : "1px solid #cbd5e1",
                    background:
                      draftProduct.inputMode === "text"
                        ? "#172554"
                        : "#fff",
                    color:
                      draftProduct.inputMode === "text"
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
                    {/* Product Name */}
                   
<div>
  <label style={labelStyle}>পণ্যের নাম *</label>
  <input
    style={inputStyle}
    list="mokam-product-list"
    value={draftProduct.productName}
    onChange={(e) =>
      updateDraft("productName", e.target.value)
    }
    placeholder="পণ্যের নাম লিখুন বা নির্বাচন করুন"
  />

  <datalist id="mokam-product-list">
    <option value="দেশাল_পেঁয়াজ" />
    <option value="মুড়িকাটা_পেঁয়াজ" />
    <option value="সুখসাগর_পেঁয়াজ" />
    <option value="হাইব্রিড_পেঁয়াজ" />
    <option value="ডংগা_পেঁয়াজ" />
    <option value="বীজ_পেঁয়াজ" />
  </datalist>
</div>


                    {/* Farmer Name */}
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

                    {/* Farmer Address */}
                    <div style={{ position: "relative" }}>
                      <label style={labelStyle}>কৃষকের ঠিকানা *</label>
                      <input
                        style={inputStyle}
                        value={draftProduct.farmerAddress}
                        autoComplete="off"
                        onChange={(e) => {
                          updateDraft("farmerAddress", e.target.value);
                          searchFarmers(e.target.value, "address");
                        }}
                        placeholder="গ্রাম, ইউনিয়ন, উপজেলা"
                      />

                      {addressSuggestions.length > 0 && (
                        <div
                          style={{
                            position: "absolute",
                            top: "100%",
                            left: 0,
                            right: 0,
                            zIndex: 30,
                            background: "#fff",
                            border: "1px solid #ddd",
                            borderRadius: 8,
                            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
                            maxHeight: 180,
                            overflowY: "auto",
                          }}
                        >
                          {addressSuggestions.map((farmer) => (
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
                        <strong>{farmer.address}</strong>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label style={labelStyle}>কৃষকের মোবাইল</label>
                      <input
                        style={inputStyle}
                        value={draftProduct.farmerMobile}
                        onChange={(e) =>
                          updateDraft("farmerMobile", e.target.value)
                        }
                        placeholder="মোবাইল নম্বর"
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>মোট বস্তা *</label>
                  <input
  type="text"
  inputMode="numeric"
  min="1"
  step="1"
  style={inputStyle}
  value={draftProduct.bags}
  onChange={(e) => {
    const englishValue = e.target.value.replace(
      /[০-৯]/g,
      (digit) => "০১২৩৪৫৬৭৮৯".indexOf(digit)
    );

    updateDraft("bags", englishValue);
  }}
  placeholder="বস্তার সংখ্যা"
/>
                    </div>

                    <div>
                      <label style={labelStyle}>দর (টাকা / মণ) *</label>
    <input
  type="text"
  inputMode="decimal"
  style={inputStyle}
  value={draftProduct.ratePerMon}
  onChange={(e) => {
    const englishValue = e.target.value.replace(
      /[০-৯]/g,
      (digit) => "০১২৩৪৫৬৭৮৯".indexOf(digit)
    );

    updateDraft("ratePerMon", englishValue);
  }}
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
                    onChange={(e) =>
  updateDraft(
    "weightsText",
    e.target.value.replace(/[০-৯]/g, (digit) =>
      "০১২৩৪৫৬৭৮৯".indexOf(digit)
    )
  )
}
                      placeholder={"50\n52\n48\n51"}
                    />

                    <p
                      style={{
                        margin: "6px 0 0",
                        color: "#64748b",
                        fontSize: 12,
                      }}
                    >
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
              {!editingProductId && (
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
              )}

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
                {editingProductId
                  ? "Update Product"
                  : "Save Product & Done"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Payment Modal */}
      {showPaymentModal && selectedPaymentProduct && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 15,
            zIndex: 9999,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 480,
              background: "#fff",
              borderRadius: 12,
              padding: 20,
              maxHeight: "90vh",
              overflowY: "auto",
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
              <h3 style={{ margin: 0, color: "#172554" }}>
                Product Payment
              </h3>

              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                style={{
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                }}
              >
                <X size={22} />
              </button>
            </div>

            <div
              style={{
                padding: 14,
                background: "#f8fafc",
                borderRadius: 9,
                marginBottom: 16,
                lineHeight: 2,
              }}
            >
              <div>
                Product: <strong>{selectedPaymentProduct.productName}</strong>
              </div>

              <div>
                Farmer: <strong>{selectedPaymentProduct.farmerName}</strong>
              </div>

              <div>
                Product Amount:{" "}
                <strong>৳{money(selectedPaymentProduct.amount)}</strong>
              </div>

              <div>
                Total Paid:{" "}
                <strong style={{ color: "#15803d" }}>
                  ৳{money(getProductPaid(selectedPaymentProduct))}
                </strong>
              </div>

              <div>
                Remaining Due:{" "}
                <strong style={{ color: "#dc2626" }}>
                  ৳{money(getProductDue(selectedPaymentProduct))}
                </strong>
              </div>
            </div>

            <div style={{ marginBottom: 13 }}>
              <label style={labelStyle}>Payment Amount *</label>
              <input
                type="number"
                min="0.01"
                max={getProductDue(selectedPaymentProduct)}
                step="0.01"
                style={inputStyle}
                value={paymentForm.amount}
                onChange={(e) =>
                  setPaymentForm((previous) => ({
                    ...previous,
                    amount: e.target.value,
                  }))
                }
                placeholder="টাকার পরিমাণ লিখুন"
              />
            </div>

            <div style={{ marginBottom: 13 }}>
              <label style={labelStyle}>Payment Date *</label>
              <input
                type="date"
                style={inputStyle}
                value={paymentForm.date}
                onChange={(e) =>
                  setPaymentForm((previous) => ({
                    ...previous,
                    date: e.target.value,
                  }))
                }
              />
            </div>

            <div style={{ marginBottom: 13 }}>
              <label style={labelStyle}>Payment Method *</label>
              <select
                style={inputStyle}
                value={paymentForm.method}
                onChange={(e) =>
                  setPaymentForm((previous) => ({
                    ...previous,
                    method: e.target.value,
                  }))
                }
              >
                <option value="CASH">Cash</option>
                <option value="BANK">Bank</option>
                <option value="BKASH">bKash</option>
                <option value="NAGAD">Nagad</option>
                <option value="ROCKET">Rocket</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={labelStyle}>Note (Optional)</label>
              <input
                style={inputStyle}
                value={paymentForm.note}
                onChange={(e) =>
                  setPaymentForm((previous) => ({
                    ...previous,
                    note: e.target.value,
                  }))
                }
                placeholder="Payment সম্পর্কে নোট"
              />
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
              }}
            >
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                style={{
                  padding: "11px 16px",
                  border: "1px solid #cbd5e1",
                  borderRadius: 8,
                  background: "#fff",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={saveProductPayment}
                style={{
                  padding: "11px 18px",
                  border: "none",
                  borderRadius: 8,
                  background: "#15803d",
                  color: "#fff",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Save Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
