import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmAction, LoadState } from "@/components/admin/shared";
import { paymentApi } from "@/lib/api/endpoints";
import { queryKeys, useRefunds } from "@/lib/api/queries";
import { RefundStatusValue, type RefundStatusName } from "@/lib/api/types";
import { formatMoney as currency, shortId } from "@/lib/catalog";

const STATUS_CLASS: Record<RefundStatusName, string> = {
  Requested: "table-status is-pending",
  Authorized: "table-status",
  Refunded: "table-status is-good",
};

/** Refund requests from GET /payments/refunds, authorized with POST /payments/refund/{id}. */
export function RefundsPanel() {
  const queryClient = useQueryClient();
  const refundsQuery = useRefunds();
  const [filter, setFilter] = useState<RefundStatusName | "all">("Requested");
  const refunds = refundsQuery.data ?? [];
  const filtered =
    filter === "all" ? refunds : refunds.filter((row) => row.refundStatus === filter);
  const requested = refunds.filter((row) => row.refundStatus === "Requested").length;

  return (
    <section className="admin-content">
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">
            PAYMENTS · {refundsQuery.isLoading ? "…" : requested} AWAITING A DECISION
          </p>
          <h2>Refund requests</h2>
        </div>
      </div>
      <div className="admin-toolbar">
        <div className="admin-field">
          <select
            aria-label="Filter refunds by status"
            value={filter}
            onChange={(event) => setFilter(event.target.value as RefundStatusName | "all")}
          >
            <option value="all">All refunds</option>
            {(Object.keys(RefundStatusValue) as RefundStatusName[]).map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
        <span>{filtered.length} refunds</span>
      </div>
      {refundsQuery.isLoading || refundsQuery.error ? (
        <LoadState
          loading={refundsQuery.isLoading}
          error={refundsQuery.error}
          onRetry={() => void refundsQuery.refetch()}
          loadingText="Loading refund requests…"
        />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Payment</th>
                <th>Order</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Paid on</th>
                <th>Payment status</th>
                <th>Refund</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((payment) => (
                <tr key={`${payment.id}-${payment.refundStatus}`}>
                  <td>
                    <strong>{shortId(payment.id)}</strong>
                    {payment.transaction && (
                      <small className="table-subline">{payment.transaction}</small>
                    )}
                  </td>
                  <td>
                    <strong>{shortId(payment.orderID)}</strong>
                    {payment.order && (
                      <small className="table-subline">
                        {payment.order.items?.length ?? 0} line items · {payment.order.status}
                      </small>
                    )}
                  </td>
                  <td>{currency(payment.amount)}</td>
                  <td>{payment.paymentMethod ?? "—"}</td>
                  <td>{payment.date ? new Date(payment.date).toLocaleDateString() : "—"}</td>
                  <td>
                    <span className="table-status">{payment.status ?? "—"}</span>
                  </td>
                  <td>
                    <span className={STATUS_CLASS[payment.refundStatus]}>
                      {payment.refundStatus}
                    </span>
                  </td>
                  <td>
                    {payment.refundStatus === "Requested" ? (
                      <ConfirmAction
                        label="Authorize refund"
                        title={`Authorize a refund of ${currency(payment.amount)}?`}
                        description={`The payment ${shortId(payment.id)} for order ${shortId(payment.orderID)} will be refunded to the client through Paystack.`}
                        confirmLabel="Authorize refund"
                        onConfirm={async () => {
                          await paymentApi.authorizeRefund(payment.id);
                          await queryClient.invalidateQueries({ queryKey: queryKeys.refunds });
                          void queryClient.invalidateQueries({ queryKey: queryKeys.adminOrders });
                          toast.success(`Refund for ${shortId(payment.orderID)} authorized.`);
                        }}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="admin-empty">
              {filter === "Requested"
                ? "No refund requests are waiting for a decision."
                : "No refunds to show."}
            </p>
          )}
        </div>
      )}
      <p className="admin-help">
        Refunds can be authorized here. Rejecting a request isn't available in the API yet.
      </p>
    </section>
  );
}
