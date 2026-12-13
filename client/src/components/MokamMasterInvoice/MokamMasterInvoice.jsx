
import React, { useEffect, useState } from "react";
import { Plus, Search, Edit, X, RefreshCw, FileText } from "lucide-react";
import toast from "react-hot-toast";

export default function MokamMasterInvoice({ apiRequest }) {
  const today = new Date().toISOString().slice(0, 10);

  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);

  const emptyForm = {
    invoiceDate: today,
  challanSerial: "প্রথম",
    supplierName: "",
    supplierMobile: "",
    notes: "",
  };

  const [form, setForm] = useState(emptyForm);


async function loadInvoices() {
  try {
    setLoading(true);

    const result = await apiRequest(
      `/mokam-master-invoices?search=${encodeURIComponent(search)}`
    );

    setInvoices(result.invoices || []);

    // Backend থেকে পরবর্তী বাংলা Challan Serial
    if (result.nextChallanSerial) {
      setForm((prev) => ({
        ...prev,
        challanSerial: result.nextChallanSerial,
      }));
    }

  } catch (error) {
    toast.error(error.message || "Invoice লোড করা যায়নি");
  } finally {
    setLoading(false);
  }
}


  useEffect(() => {
    loadInvoices();
  }, [search]);

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

async function handleSubmit(e) {
  e.preventDefault();

  if (!form.supplierName.trim()) {
    toast.error("Supplier Name লিখুন");
    return;
  }

  try {
    setSaving(true);

    const url = editingId
      ? `/mokam-master-invoices/${editingId}`
      : "/mokam-master-invoices";

    const result = await apiRequest(url, {
      method: editingId ? "PUT" : "POST",
      body: JSON.stringify({
        ...form,
        challanSerial: form.challanSerial,
      }),
    });

    toast.success(
      result.message ||
        (editingId ? "Invoice আপডেট হয়েছে" : "Invoice তৈরি হয়েছে")
    );

    resetForm();
    await loadInvoices();
  } catch (error) {
    toast.error(error.message || "সংরক্ষণ করা যায়নি");
  } finally {
    setSaving(false);
  }
}

  function handleEdit(invoice) {
    setEditingId(invoice._id);

    setForm({
      invoiceDate: invoice.invoiceDate
        ? new Date(invoice.invoiceDate).toISOString().slice(0, 10)
        : today,
      challanSerial: String(invoice.challanSerial || 1),
      supplierName: invoice.supplierName || "",
      supplierMobile: invoice.supplierMobile || "",
      notes: invoice.notes || "",
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const moneyDate = (date) =>
    date
      ? new Date(date).toLocaleDateString("en-GB")
      : "-";

  return (
    <div className="mmi-page">
      <div className="mmi-header">
        <div>
          <h2>Masters Mokam Invoice</h2>
          <p>মোকামের মূল Invoice তৈরি ও Supplier পরিচালনা</p>
        </div>

        <button
          type="button"
          className="mmi-refresh"
          onClick={loadInvoices}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <form className="mmi-form-card" onSubmit={handleSubmit}>
        <div className="mmi-card-title">
          <div className="mmi-title-icon">
            <FileText size={20} />
          </div>

          <div>
            <h3>{editingId ? "Edit Master Invoice" : "Create Master Invoice"}</h3>
            <p>
              {editingId
                ? "Supplier ও Invoice তথ্য পরিবর্তন করুন"
                : "নতুন মোকাম Invoice তৈরি করুন"}
            </p>
          </div>
        </div>

        <div className="mmi-form-grid">
          <div className="mmi-field">
            <label>Invoice Date *</label>
            <input
              type="date"
              value={form.invoiceDate}
              onChange={(e) => updateField("invoiceDate", e.target.value)}
              required
            />
          </div>

          <div className="mmi-field">
            <label>Challan Serial *</label>
<input
  type="text"
  value={form.challanSerial || ""}
  readOnly
  required
  style={{
    width: "100%",
    padding: "10px 12px",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    background: "#f1f5f9",
    color: "#172554",
    fontWeight: 800,
    fontSize: "14px",
    boxSizing: "border-box",
    cursor: "not-allowed",
  }}
/>
          </div>

          <div className="mmi-field">
            <label>Supplier Name *</label>
            <input
              type="text"
              placeholder="Supplier name"
              value={form.supplierName}
              onChange={(e) => updateField("supplierName", e.target.value)}
              required
            />
          </div>

          <div className="mmi-field">
            <label>Supplier Mobile</label>
            <input
              type="tel"
              placeholder="01XXXXXXXXX"
              value={form.supplierMobile}
              onChange={(e) => updateField("supplierMobile", e.target.value)}
            />
          </div>

          <div className="mmi-field mmi-full">
            <label>Notes</label>
            <textarea
              rows="2"
              placeholder="Optional notes..."
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
            />
          </div>
        </div>

        <div className="mmi-form-actions">
          {editingId && (
            <button
              type="button"
              className="mmi-cancel"
              onClick={resetForm}
            >
              <X size={16} />
              Cancel Edit
            </button>
          )}

          <button
            type="submit"
            className="mmi-save"
            disabled={saving}
          >
            <Plus size={17} />
            {saving
              ? "Saving..."
              : editingId
              ? "Update Invoice"
              : "Create Invoice"}
          </button>
        </div>
      </form>

      <div className="mmi-list-card">
        <div className="mmi-list-header">
          <div>
            <h3>Master Invoice List</h3>
            <p>সকল Master Invoice-এর তালিকা</p>
          </div>

          <div className="mmi-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Invoice / Supplier খুঁজুন..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="mmi-empty">Loading invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="mmi-empty">
            এখনো কোনো Master Invoice তৈরি হয়নি।
          </div>
        ) : (
          <div className="mmi-table-wrap">
            <table className="mmi-table">
              <thead>
                <tr>
                  <th>Invoice No.</th>
                  <th>Date</th>
                  <th>Challan Serial</th>
                  <th>Supplier</th>
                  <th>Mobile</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice._id}>
                    <td className="mmi-invoice-number">
                      {invoice.invoiceNumber}
                    </td>
                    <td>{moneyDate(invoice.invoiceDate)}</td>
                    <td>#{invoice.challanSerial}</td>
                    <td>{invoice.supplierName}</td>
                    <td>{invoice.supplierMobile || "-"}</td>
                    <td>
                      <span className={`mmi-status ${String(invoice.status || "ACTIVE").toLowerCase()}`}>
                        {invoice.status || "ACTIVE"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="mmi-edit"
                        onClick={() => handleEdit(invoice)}
                      >
                        <Edit size={15} />
                        Edit
                      </button>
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
