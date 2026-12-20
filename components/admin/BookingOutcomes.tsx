import { attributionReport } from "@/lib/attribution-report";

export async function BookingOutcomes() {
  const report = await attributionReport().catch(() => null);
  if (!report) return <p>Booking attribution unavailable. Check the reporting migration and database connection.</p>;
  const unknown = report.rows.reduce((n,r) => n + (r.source === "Unknown" ? r.paid : 0), 0);
  const paid = report.rows.reduce((n,r) => n + r.paid, 0);
  return <details style={{ padding: "1.25rem", borderBottom: "1px solid currentColor" }}>
    <summary style={{ cursor: "pointer" }}>Booking outcomes · Last 60 days · {paid} paid · {unknown} without a known source</summary>
    {process.env.PAID_TRACKING_ENABLED !== "true" && <p>Automatic payment reporting is off.</p>}
    {report.failed > 0 && <p role="alert">{report.failed} payment deliveries overdue. Check the reporting job.</p>}
    <p>Grouped by creation date and latest tagged campaign. Clicks and form enquiries are separate records and may overlap bookings.
    Net receipts include refunds. Manual amounts have no stored currency. Add the HTH reference to manual booking notes to link an enquiry.</p>
    <div style={{overflowX:"auto",maxHeight:"28rem"}}>
      <table style={{whiteSpace:"nowrap",borderSpacing:"1rem .5rem",textAlign:"left",fontVariantNumeric:"tabular-nums"}}>
        <thead><tr>{["Channel","Source","Campaign","Term","Country","Device","First source","Last source","Records","Paid","Cancelled","Currency","Booked","Net receipts","Adults","Children"].map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{report.rows.map((r,i) => <tr key={i}>
          {[r.kind,r.source,r.campaign,r.keyword,r.country,r.device,r.first,r.last,r.records,r.paid,r.cancelled,r.currency,
            (r.booked/100).toFixed(2),(r.collected/100).toFixed(2),r.adults,r.children].map((v,j) => <td key={j}>{v ?? "—"}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <a href="/api/admin/analytics/offline" download>Download opted-in first payments for Google Ads Data Manager (hashed contacts)</a>
  </details>;
}
