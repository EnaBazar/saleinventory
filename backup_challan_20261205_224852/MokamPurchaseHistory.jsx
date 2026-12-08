
import React, { useEffect, useState } from "react";

function money(value) {
  return Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function MokamPurchaseHistory({ apiRequest, onEdit }) {
  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  async function loadPurchaseHistory() {
    try {
      setLoadingHistory(true);

      const result = await apiRequest("/mokam-purchase");

      setPurchaseHistory(result.purchases || []);
    } catch (error) {
      console.error("Purchase History Load Error:", error);
    } finally {
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    loadPurchaseHistory();
  }, [apiRequest]);

  return (
    <div style={{ padding: 20, maxWidth: 1200, margin: "0 auto" }}>
      <div
        style={{
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: 12,
          padding: 18,
          marginBottom: 16,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <h3
            style={{
              margin: 0,
              color: "#172554",
              fontSize: 18,
            }}
          >
            Purchase History
          </h3>

          <span style={{ color: "#64748b", fontSize: 13 }}>
            Total: {purchaseHistory.length}
          </span>
        </div>

        {loadingHistory ? (
          <p style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
            Purchase History Loading...
          </p>
        ) : purchaseHistory.length === 0 ? (
          <p style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
            কোনো Purchase পাওয়া যায়নি
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                minWidth: 900,
                borderCollapse: "collapse",
                fontSize: 13,
              }}
            >
              <thead>
                <tr style={{ background: "#f1f5f9", color: "#475569" }}>
                  {[
                    "Lot No",
                    "Mokam Name",
                    "Total Bags",
                    "Total KG",
                    "Total Amount",
                    "Paid",
                    "Due",
                    "Action",
                  ].map((heading, index) => (
                    <th
                      key={heading}
                      style={{
                        padding: 12,
                        textAlign:
                          index === 0 || index === 1
                            ? "left"
                            : index === 7
                              ? "center"
                              : "right",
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
                {purchaseHistory.map((item) => {
                  const itemProducts = item.products || [];

                  const totalBags = itemProducts.reduce(
                    (sum, product) =>
                      sum + Number(product.bags || 0),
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

                const productAmount = Number(
  item.totalProductAmount ??
    itemProducts.reduce(
      (sum, product) => sum + Number(product.amount || 0),
      0
    )
);

const otherCostAmount = (item.otherCosts || []).reduce(
  (sum, cost) => sum + Number(cost.amount || 0),
  0
);

const totalAmount = productAmount + otherCostAmount;

                  return (
                    <tr
                      key={item._id}
                      style={{ borderBottom: "1px solid #eee" }}
                    >
                      <td
                        style={{
                          padding: 12,
                          fontWeight: 700,
                          color: "#f47b20",
                        }}
                      >
                        {item.lotNo ||
                          itemProducts[0]?.lotNo ||
                          "—"}
                      </td>

                      <td style={{ padding: 12 }}>
                        {item.mokamName || "—"}
                      </td>

                      <td style={{ padding: 12, textAlign: "right" }}>
                        {totalBags}
                      </td>

                      <td style={{ padding: 12, textAlign: "right" }}>
                        {money(totalKg)}
                      </td>

                      <td style={{ padding: 12, textAlign: "right" }}>
                        {money(totalAmount)}
                      </td>

                      <td
                        style={{
                          padding: 12,
                          textAlign: "right",
                          color: "#15803d",
                        }}
                      >
                        {money(item.totalPaid || 0)}
                      </td>

                      <td
                        style={{
                          padding: 12,
                          textAlign: "right",
                          color: "#dc2626",
                        }}
                      >
                        {money(item.totalDue || 0)}
                      </td>

                      <td style={{ padding: 12, textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => onEdit?.(item)}
                          style={{
                            padding: "7px 14px",
                            border: "none",
                            borderRadius: 8,
                            background: "#f47b20",
                            color: "#fff",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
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
    </div>
  );
}
