import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const formatCurrency = (val) =>
  '₹' + parseFloat(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ─── CUSTOMER STATEMENT PDF ───────────────────────────────────────────────────
export async function exportCustomerStatementPDF(customer, transactions) {
  const typeLabel = (t) => {
    if (t.type === 'DUE_ADDED') return 'Dues Added';
    if (t.type === 'PARTIAL_PAYMENT') return 'Partial Payment';
    if (t.type === 'FULL_PAYMENT') return 'Full Payment';
    if (t.type === 'ADJUSTMENT') return 'Adjustment';
    return t.type;
  };

  const rows = transactions.map((tx, i) => {
    const isDue = tx.type === 'DUE_ADDED' || tx.type === 'ADJUSTMENT';
    const color = isDue ? '#DC2626' : '#16A34A';
    
    // Parse payment mode from notes if it exists in [brackets]
    let payMode = '-';
    let cleanNotes = tx.notes || '-';
    if (tx.notes) {
      const match = tx.notes.match(/\[(Cash|GPay|Bank)\]/i);
      if (match) {
        payMode = match[1].toUpperCase();
        cleanNotes = tx.notes.replace(/\[(Cash|GPay|Bank)\]/i, '').trim();
        if (!cleanNotes) cleanNotes = 'Payment Received';
      } else if (tx.type === 'PARTIAL_PAYMENT' || tx.type === 'FULL_PAYMENT') {
        payMode = 'CASH'; // fallback default
      }
    }

    return `
      <tr style="background:${i % 2 === 0 ? '#F9FAFB' : '#FFFFFF'}">
        <td>${i + 1}</td>
        <td>${tx.date || '-'}</td>
        <td style="color:${color};font-weight:700">${typeLabel(tx)}</td>
        <td style="color:${color};font-weight:700;text-align:right">${isDue ? '+' : '-'}${formatCurrency(tx.amount)}</td>
        <td>${cleanNotes}</td>
        <td style="font-weight:700;color:#1E40AF">${payMode}</td>
        <td>${tx.addedBy || '-'}</td>
      </tr>`;
  }).join('');

  const now = new Date().toLocaleString('en-IN');

  const html = `<!DOCTYPE html><html><head>
    <meta charset="utf-8"/>
    <style>
      body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
      .header { text-align: center; margin-bottom: 24px; }
      .header h1 { margin: 0; font-size: 22px; color: #1E40AF; }
      .header p { margin: 4px 0; color: #555; font-size: 12px; }
      .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 20px; background: #F0F4FF; border-radius: 8px; padding: 14px; }
      .info-grid div { font-size: 12px; } .info-grid span { font-weight: 700; }
      .summary { display: flex; gap: 16px; margin-bottom: 20px; }
      .summary-box { flex: 1; border-radius: 8px; padding: 12px; text-align: center; }
      .summary-box .label { font-size: 11px; color: #666; }
      .summary-box .val { font-size: 18px; font-weight: 800; margin-top: 4px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th { background: #1E40AF; color: white; padding: 8px 10px; text-align: left; font-size: 11px; }
      td { padding: 7px 10px; border-bottom: 1px solid #E5E7EB; }
      .footer { margin-top: 24px; text-align: center; color: #888; font-size: 11px; }
    </style>
  </head><body>
    <div class="header">
      <h1>JK Traders</h1>
      <p>Customer Ledger Statement</p>
      <p>Generated: ${now}</p>
    </div>
    <div class="info-grid">
      <div>Customer Name: <span>${customer.name}</span></div>
      <div>Phone: <span>${customer.phone || 'N/A'}</span></div>
      <div>Address: <span>${customer.address || 'N/A'}</span></div>
      <div>Member Since: <span>${customer.createdDate || 'N/A'}</span></div>
    </div>
    <div class="summary">
      <div class="summary-box" style="background:#FEF3C7">
        <div class="label">Total Pending</div>
        <div class="val" style="color:#D97706">${formatCurrency(customer.pendingAmount)}</div>
      </div>
      <div class="summary-box" style="background:#DCFCE7">
        <div class="label">Total Transactions</div>
        <div class="val" style="color:#16A34A">${transactions.length}</div>
      </div>
    </div>
    <table>
      <thead><tr><th>#</th><th>Date</th><th>Type</th><th style="text-align:right">Amount</th><th>Notes / Bill</th><th>Payment Mode</th><th>By</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="7" style="text-align:center;color:#888">No transactions</td></tr>'}</tbody>
    </table>
    <div class="footer">JK Traders · Shop Ledger AI · Statement for ${customer.name} · ${now}</div>
  </body></html>`;

  try {
    const { uri } = await Print.printToFileAsync({ html, base64: false });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Statement – ${customer.name}`,
        UTI: 'com.adobe.pdf',
      });
    }
    return true;
  } catch (err) {
    console.error('PDF export error:', err);
    throw err;
  }
}

// ─── SUPPLIER STATEMENT PDF ───────────────────────────────────────────────────
export async function exportSupplierStatementPDF(supplier, transactions) {
  const typeLabel = (t) => {
    if (t.type === 'BILL_ADDED') return 'Bill Received';
    if (t.type === 'PAYMENT') return 'Payment Made';
    if (t.type === 'ADJUSTMENT') return 'Adjustment';
    return t.type;
  };

  const rows = transactions.map((tx, i) => {
    const isBill = tx.type === 'BILL_ADDED' || tx.type === 'ADJUSTMENT';
    const color = isBill ? '#D97706' : '#16A34A';
    
    // Parse payment mode from notes if it exists in [brackets]
    let payMode = '-';
    let cleanNotes = tx.notes || '-';
    if (tx.notes) {
      const match = tx.notes.match(/\[(Cash|GPay|Bank)\]/i);
      if (match) {
        payMode = match[1].toUpperCase();
        cleanNotes = tx.notes.replace(/\[(Cash|GPay|Bank)\]/i, '').trim();
      } else if (tx.type === 'PAYMENT') {
        payMode = 'CASH'; // fallback default for payments
      }
    }

    return `
      <tr style="background:${i % 2 === 0 ? '#F9FAFB' : '#FFFFFF'}">
        <td>${i + 1}</td>
        <td>${tx.date || '-'}</td>
        <td style="color:${color};font-weight:700">${typeLabel(tx)}</td>
        <td style="color:${color};font-weight:700;text-align:right">${isBill ? '+' : '-'}${formatCurrency(tx.amount)}</td>
        <td>${cleanNotes}</td>
        <td style="font-weight:700;color:#1E40AF">${payMode}</td>
        <td>${tx.addedBy || '-'}</td>
      </tr>`;
  }).join('');

  const now = new Date().toLocaleString('en-IN');

  const html = `<!DOCTYPE html><html><head>
    <meta charset="utf-8"/>
    <style>
      body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
      .header { text-align: center; margin-bottom: 24px; }
      .header h1 { margin: 0; font-size: 22px; color: #1E40AF; }
      .header p { margin: 4px 0; color: #555; font-size: 12px; }
      .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 20px; background: #FFF7ED; border-radius: 8px; padding: 14px; }
      .info-grid div { font-size: 12px; } .info-grid span { font-weight: 700; }
      .summary { display: flex; gap: 16px; margin-bottom: 20px; }
      .summary-box { flex: 1; border-radius: 8px; padding: 12px; text-align: center; }
      .summary-box .label { font-size: 11px; color: #666; }
      .summary-box .val { font-size: 18px; font-weight: 800; margin-top: 4px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th { background: #92400E; color: white; padding: 8px 10px; text-align: left; font-size: 11px; }
      td { padding: 7px 10px; border-bottom: 1px solid #E5E7EB; }
      .footer { margin-top: 24px; text-align: center; color: #888; font-size: 11px; }
    </style>
  </head><body>
    <div class="header">
      <h1>JK Traders</h1>
      <p>Supplier Ledger Statement</p>
      <p>Generated: ${now}</p>
    </div>
    <div class="info-grid">
      <div>Supplier Name: <span>${supplier.name}</span></div>
      <div>Phone: <span>${supplier.phone || 'N/A'}</span></div>
      <div>Address: <span>${supplier.address || 'N/A'}</span></div>
      <div>Weekly Due Day: <span>${supplier.weeklyDueDay || 'N/A'}</span></div>
    </div>
    <div class="summary">
      <div class="summary-box" style="background:#FEF3C7">
        <div class="label">Total Payable</div>
        <div class="val" style="color:#D97706">${formatCurrency(supplier.payableAmount)}</div>
      </div>
      <div class="summary-box" style="background:#DCFCE7">
        <div class="label">Total Entries</div>
        <div class="val" style="color:#16A34A">${transactions.length}</div>
      </div>
    </div>
    <table>
      <thead><tr><th>#</th><th>Date</th><th>Type</th><th style="text-align:right">Amount</th><th>Notes / Bill</th><th>Payment Mode</th><th>By</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="7" style="text-align:center;color:#888">No transactions</td></tr>'}</tbody>
    </table>
    <div class="footer">JK Traders · Shop Ledger AI · Statement for ${supplier.name} · ${now}</div>
  </body></html>`;

  try {
    const { uri } = await Print.printToFileAsync({ html, base64: false });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Statement – ${supplier.name}`,
        UTI: 'com.adobe.pdf',
      });
    }
    return true;
  } catch (err) {
    console.error('Supplier PDF export error:', err);
    throw err;
  }
}

// ─── ALL CUSTOMERS PENDING REPORT PDF ────────────────────────────────────────
export async function exportAllCustomersPendingPDF(customers, startDate, endDate, transactions) {
  const now = new Date().toLocaleString('en-IN');

  // For each customer, pick last due transaction in date range
  let filteredRows = [];

  for (const customer of customers) {
    if (customer.pendingAmount <= 0) continue;

    // Get their transactions in range
    const custTxs = (transactions[customer.id] || []).filter(tx => {
      if (tx.type !== 'DUE_ADDED') return false;
      if (startDate && tx.date < startDate) return false;
      if (endDate && tx.date > endDate) return false;
      return true;
    });

    if (custTxs.length === 0 && startDate) continue; // strict filter when date range given

    const lastDue = custTxs.length > 0 ? custTxs[0] : null; // sorted desc

    filteredRows.push({
      name: customer.name,
      phone: customer.phone || 'N/A',
      pendingAmount: customer.pendingAmount,
      lastBillDate: lastDue ? lastDue.date : customer.lastActivityDate || 'N/A',
      notes: lastDue ? lastDue.notes : '-',
    });
  }

  // Sort by pending amount desc
  filteredRows.sort((a, b) => b.pendingAmount - a.pendingAmount);

  const totalPending = filteredRows.reduce((s, r) => s + r.pendingAmount, 0);

  const rows = filteredRows.map((r, i) => `
    <tr style="background:${i % 2 === 0 ? '#F9FAFB' : '#FFFFFF'}">
      <td>${i + 1}</td>
      <td style="font-weight:700">${r.name}</td>
      <td>${r.phone}</td>
      <td>${r.lastBillDate}</td>
      <td>${r.notes}</td>
      <td style="color:#DC2626;font-weight:800;text-align:right">${formatCurrency(r.pendingAmount)}</td>
    </tr>`).join('');

  const dateRange = startDate && endDate
    ? `${startDate} to ${endDate}`
    : startDate ? `From ${startDate}` : endDate ? `Up to ${endDate}` : 'All Time';

  const html = `<!DOCTYPE html><html><head>
    <meta charset="utf-8"/>
    <style>
      body { font-family: Arial, sans-serif; padding: 32px; color: #111; font-size: 13px; }
      .header { text-align: center; margin-bottom: 24px; }
      .header h1 { margin: 0; font-size: 22px; color: #1E40AF; }
      .header p { margin: 4px 0; color: #555; font-size: 12px; }
      .summary { display: flex; gap: 16px; margin-bottom: 20px; }
      .summary-box { flex: 1; border-radius: 8px; padding: 12px; text-align: center; }
      .summary-box .label { font-size: 11px; color: #666; }
      .summary-box .val { font-size: 18px; font-weight: 800; margin-top: 4px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th { background: #1E40AF; color: white; padding: 8px 10px; text-align: left; font-size: 11px; }
      td { padding: 7px 10px; border-bottom: 1px solid #E5E7EB; }
      tfoot td { font-weight: 800; background: #EFF6FF; }
      .footer { margin-top: 24px; text-align: center; color: #888; font-size: 11px; }
    </style>
  </head><body>
    <div class="header">
      <h1>JK Traders</h1>
      <p>All Customer Pending Report</p>
      <p>Date Range: ${dateRange}</p>
      <p>Generated: ${now}</p>
    </div>
    <div class="summary">
      <div class="summary-box" style="background:#FEF3C7">
        <div class="label">Total Pending Customers</div>
        <div class="val" style="color:#D97706">${filteredRows.length}</div>
      </div>
      <div class="summary-box" style="background:#FEE2E2">
        <div class="label">Total Amount Pending</div>
        <div class="val" style="color:#DC2626">${formatCurrency(totalPending)}</div>
      </div>
    </div>
    <table>
      <thead><tr><th>#</th><th>Customer Name</th><th>Phone</th><th>Last Bill Date</th><th>Bill Notes</th><th style="text-align:right">Pending Amount</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6" style="text-align:center;color:#888">No pending customers in this range</td></tr>'}</tbody>
      <tfoot><tr>
        <td colspan="5">TOTAL OUTSTANDING</td>
        <td style="text-align:right;color:#DC2626">${formatCurrency(totalPending)}</td>
      </tr></tfoot>
    </table>
    <div class="footer">JK Traders · Shop Ledger AI · Customer Pending Report · ${dateRange} · ${now}</div>
  </body></html>`;

  try {
    const { uri } = await Print.printToFileAsync({ html, base64: false });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Customer Pending Report',
        UTI: 'com.adobe.pdf',
      });
    }
    return true;
  } catch (err) {
    console.error('All customers PDF export error:', err);
    throw err;
  }
}
