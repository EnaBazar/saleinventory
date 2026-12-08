
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Wallet,
  CreditCard,
  History,
  X,
  CheckCircle2,
  Clock,
  AlertCircle,
} from "lucide-react";
import toast from "react-hot-toast";

const PAYMENT_METHODS = [
  "CASH",
  "BANK",
  "BKASH",
  "NAGAD",
  "ROCKET",
  "OTHER",
];

const money = (value) =>
  `৳${Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const dateText = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-GB");
};

const getStatus = (product) => {
  const total = Number(product.totalAmount || 0);
  const paid = Number(product.paidAmount || 0);
  const due = Math.max(0, Number(product.dueAmount ?? total - paid));

  if (due <= 0) return "PAID";
  if (paid > 0) return "PARTIAL";
  return "DUE";
};

const statusStyle = {
  PAID: "bg-green-100 text-green-700",
  PARTIAL: "bg-amber-100 text-amber-700",
  DUE: "bg-red-100 text-red-700",
};

export default function MokamPurchaseHistory({ apiRequest }) {
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
  });
  const [expandedId, setExpandedId] = useState(null);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: "CASH",
    notes: "",
  });
  const [savingPayment, setSavingPayment] = useState(false);

  const loadPurchases = useCallback(async () => {
    try {
      setLoading(true);

      const params = new URLSearchParams({
        page: String(page),
        limit: "30",
      });

      if (search.trim()) params.set("search", search.trim());
      if (fromDate) params.set("fromDate", fromDate);
      if (toDate) params.set("toDate", toDate);

      const response = await apiRequest(
        `/mokam-purchase?${params.toString()}`
      );

      setPurchases(response?.purchases || []);
      setPagination(
        response?.pagination || {
          page: 1,
          total: 0,
          totalPages: 1,
        }
      );
    } catch (error) {
      toast.error(error?.message || "Purchase history load করা যায়নি");
    } finally {
      setLoading(false);
    }
  }, [apiRequest, page, search, fromDate, toDate]);

  useEffect(() => {
    loadPurchases();
  }, [loadPurchases]);

  const summary = useMemo(() => {
    return purchases.reduce(
      (acc, purchase) => {
        (purchase.products || []).forEach((product) => {
          acc.total += Number(product.totalAmount || 0);
          acc.paid += Number(product.paidAmount || 0);
          acc.due += Number(product.dueAmount || 0);
        });
        return acc;
      },
      { total: 0, paid: 0, due: 0 }
    );
  }, [purchases]);

  const openPayment = (purchase, product) => {
    const due = Number(
      product.dueAmount ??
        Number(product.totalAmount || 0) - Number(product.paidAmount || 0)
    );

    if (due <= 0) {
      toast.error("এই পণ্যের কোনো বকেয়া নেই");
      return;
    }

    setPaymentTarget({ purchase, product, due });
    setPaymentForm({
      amount: "",
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: "CASH",
      notes: "",
    });
  };

  const submitPayment = async (event) => {
    event.preventDefault();

    const amount = Number(paymentForm.amount);

    if (!paymentTarget) return;

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("সঠিক টাকার পরিমাণ দিন");
      return;
    }

    if (amount > paymentTarget.due) {
      toast.error("বকেয়ার চেয়ে বেশি টাকা দেওয়া যাবে না");
      return;
    }

    try {
      setSavingPayment(true);

      await apiRequest(
        `/mokam-purchase/${paymentTarget.purchase._id}/products/${paymentTarget.product._id}/payments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(paymentForm),
        }
      );

      toast.success("Payment সফলভাবে সংরক্ষণ হয়েছে");
      setPaymentTarget(null);
      await loadPurchases();
    } catch (error) {
      toast.error(error?.message || "Payment সংরক্ষণ করা যায়নি");
    } finally {
      setSavingPayment(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">
            Mokam Purchase History
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Purchase list, farmer payment এবং বকেয়ার হিসাব
          </p>
        </div>

        <button
          type="button"
          onClick={loadPurchases}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SummaryCard
          title="Total Amount"
          amount={summary.total}
          icon={<Wallet size={20} />}
          color="blue"
        />
        <SummaryCard
          title="Paid Amount"
          amount={summary.paid}
          icon={<CheckCircle2 size={20} />}
          color="green"
        />
        <SummaryCard
          title="Due Amount"
          amount={summary.due}
          icon={<AlertCircle size={20} />}
          color="red"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder="Purchase, মোকাম, প্রেরক বা কৃষকের নাম..."
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-orange-400"
            />
          </div>

          <div className="relative">
            <CalendarDays
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="date"
              value={fromDate}
              onChange={(event) => {
                setPage(1);
                setFromDate(event.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-sm"
            />
          </div>

          <input
            type="date"
            value={toDate}
            onChange={(event) => {
              setPage(1);
              setToDate(event.target.value);
            }}
            className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          />
        </div>
      </div>

      <div className="space-y-3">
        {loading && purchases.length === 0 ? (
          <div className="rounded-xl border bg-white p-10 text-center text-slate-500">
            Loading...
          </div>
        ) : purchases.length === 0 ? (
          <div className="rounded-xl border bg-white p-10 text-center text-slate-500">
            কোনো Purchase পাওয়া যায়নি
          </div>
        ) : (
          purchases.map((purchase) => {
            const isExpanded = expandedId === purchase._id;

            const purchaseTotal = (purchase.products || []).reduce(
              (sum, product) => sum + Number(product.totalAmount || 0),
              0
            );

            const purchasePaid = (purchase.products || []).reduce(
              (sum, product) => sum + Number(product.paidAmount || 0),
              0
            );

            const purchaseDue = (purchase.products || []).reduce(
              (sum, product) => sum + Number(product.dueAmount || 0),
              0
            );

            return (
              <div
                key={purchase._id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedId(isExpanded ? null : purchase._id)
                  }
                  className="flex w-full flex-col gap-3 p-4 text-left hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-800">
                        {purchase.purchaseNumber || "Purchase"}
                      </span>
                      <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">
                        {purchase.products?.length || 0} Products
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      {purchase.mokamName || "-"} ·{" "}
                      {dateText(purchase.purchaseDate)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      প্রেরক: {purchase.senderName || "-"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 sm:justify-end">
                    <div>
                      <p className="text-xs text-slate-500">Total</p>
                      <p className="font-bold text-slate-800">
                        {money(purchaseTotal)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Paid</p>
                      <p className="font-bold text-green-700">
                        {money(purchasePaid)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Due</p>
                      <p className="font-bold text-red-600">
                        {money(purchaseDue)}
                      </p>
                    </div>
                    {isExpanded ? (
                      <ChevronUp size={20} />
                    ) : (
                      <ChevronDown size={20} />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50 p-3 sm:p-4">
                    <div className="space-y-3">
                      {(purchase.products || []).map((product, index) => {
                        const status = getStatus(product);
                        const total = Number(product.totalAmount || 0);
                        const paid = Number(product.paidAmount || 0);
                        const due = Number(
                          product.dueAmount ?? total - paid
                        );

                        return (
                          <div
                            key={product._id || index}
                            className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div>
                                <h3 className="font-bold text-slate-800">
                                  {product.productName || "-"}
                                </h3>
                                <p className="mt-1 text-sm text-slate-600">
                                  কৃষক: {product.farmerName || "-"}
                                </p>
                                <p className="text-xs text-slate-500">
                                  মোবাইল: {product.farmerMobile || "-"}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  বস্তা: {product.bags || 0} · ওজন:{" "}
                                  {product.totalWeightKg || 0} KG · Rate:{" "}
                                  {product.ratePerMon || 0}/মন
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyle[status]}`}
                                >
                                  {status}
                                </span>

                                {due > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openPayment(purchase, product)
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-2 text-xs font-bold text-white hover:bg-orange-600"
                                  >
                                    <CreditCard size={14} />
                                    Payment
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="mt-3 grid grid-cols-3 gap-2 border-t pt-3">
                              <Amount label="Total" value={total} />
                              <Amount label="Paid" value={paid} />
                              <Amount label="Due" value={due} />
                            </div>

                            {product.payments?.length > 0 && (
                              <div className="mt-4 border-t pt-3">
                                <div className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-700">
                                  <History size={15} />
                                  Payment History
                                </div>

                                <div className="space-y-2">
                                  {product.payments.map((payment, paymentIndex) => (
                                    <div
                                      key={payment._id || paymentIndex}
                                      className="flex flex-col gap-1 rounded-lg bg-slate-50 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                                    >
                                      <span className="font-semibold text-green-700">
                                        {money(payment.amount)}
                                      </span>
                                      <span className="text-slate-600">
                                        {dateText(payment.paymentDate)}
                                      </span>
                                      <span className="text-slate-600">
                                        {payment.paymentMethod || "CASH"}
                                      </span>
                                      <span className="text-slate-500">
                                        {payment.notes || ""}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-3">
          <p className="text-sm text-slate-500">
            মোট {pagination.total || 0} টি Purchase
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-sm font-semibold">
              {page} / {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= pagination.totalPages || loading}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {paymentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b p-4">
              <div>
                <h3 className="font-bold text-slate-800">Farmer Payment</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {paymentTarget.product.farmerName} ·{" "}
                  {paymentTarget.product.productName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                className="rounded-lg p-2 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={submitPayment} className="space-y-4 p-4">
              <div className="rounded-lg bg-red-50 p-3">
                <p className="text-xs text-red-600">বর্তমান বকেয়া</p>
                <p className="text-xl font-bold text-red-700">
                  {money(paymentTarget.due)}
                </p>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Payment Amount *
                </label>
                <input
                  type="number"
                  min="0.01"
                  max={paymentTarget.due}
                  step="0.01"
                  required
                  value={paymentForm.amount}
                  onChange={(event) =>
                    setPaymentForm((current) => ({
                      ...current,
                      amount: event.target.value,
                    }))
                  }
                  placeholder="টাকার পরিমাণ"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-orange-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentForm.paymentDate}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        paymentDate: event.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Method *
                  </label>
                  <select
                    value={paymentForm.paymentMethod}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        paymentMethod: event.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Notes
                </label>
                <textarea
                  rows="2"
                  value={paymentForm.notes}
                  onChange={(event) =>
                    setPaymentForm((current) => ({
                      ...current,
                      notes: event.target.value,
                    }))
                  }
                  placeholder="ঐচ্ছিক"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPayment}
                  className="flex-1 rounded-lg bg-orange-500 px-4 py-2.5 font-bold text-white hover:bg-orange-600 disabled:opacity-50"
                >
                  {savingPayment ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ title, amount, icon, color }) {
  const colors = {
    blue: "bg-blue-50 text-blue-700",
    green: "bg-green-50 text-green-700",
    red: "bg-red-50 text-red-700",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{title}</p>
        <span className={`rounded-lg p-2 ${colors[color]}`}>{icon}</span>
      </div>
      <p className="mt-2 text-xl font-bold text-slate-800">{money(amount)}</p>
    </div>
  );
}

function Amount({ label, value }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-bold text-slate-800">{money(value)}</p>
    </div>
  );
}


