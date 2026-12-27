
import React from "react";
import { Download, Printer, X } from "lucide-react";
import { jsPDF } from "jspdf";
import "./POSInvoice.css";

const formatCurrency = (value) => `₹${Number(value || 0).toFixed(2)}`;

export const amountToWords = (number) => {
  const ones = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

  const underThousand = (value) => {
    if (value < 20) return ones[value];
    if (value < 100) return `${tens[Math.floor(value / 10)]}${value % 10 ? ` ${ones[value % 10]}` : ""}`;
    return `${ones[Math.floor(value / 100)]} hundred${value % 100 ? ` ${underThousand(value % 100)}` : ""}`;
  };

  const whole = Math.floor(Number(number) || 0);
  const parts = [];
  let remaining = whole;
  [[10000000, "crore"], [100000, "lakh"], [1000, "thousand"], [1, ""]].forEach(([size, label]) => {
    const count = Math.floor(remaining / size);
    if (count) {
      parts.push(`${underThousand(count)}${label ? ` ${label}` : ""}`);
      remaining %= size;
    }
  });

  const paise = Math.round(((Number(number) || 0) - whole) * 100);
  return `${parts.join(" ") || "zero"} rupees${paise ? ` and ${underThousand(paise)} paise` : ""} only`;
};

const loadLogo = (url) => new Promise((resolve) => {
  if (!url) return resolve(null);
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.onload = () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d").drawImage(image, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    } catch (error) {
      resolve(null);
    }
  };
  image.onerror = () => resolve(null);
  image.src = url;
});

export const appendInvoiceToPdf = async (doc, invoice) => {
  const gstInvoice = invoice.type === "gst";
  const invoiceDate = invoice.date || new Date().toLocaleDateString("en-IN");
    const left = 14;
    const right = 196;
    const pageBottom = 282;
    const logoData = await loadLogo(invoice.shop.logo);
    let y = 16;

    if (logoData) {
      try { doc.addImage(logoData, "PNG", left, y, 24, 18, undefined, "FAST"); } catch (error) { /* Keep the text invoice if the logo format is unsupported. */ }
    }

    const titleX = logoData ? 43 : left;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(invoice.shop.name || "Mobile Shop", titleX, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    const headerTextWidth = logoData ? 100 : 132;
    const addressLines = doc.splitTextToSize(invoice.shop.address || "", headerTextWidth);
    doc.text(addressLines, titleX, y + 12);
    const contactLines = doc.splitTextToSize(
      [invoice.shop.phone, invoice.shop.email].filter(Boolean).join("  |  "),
      headerTextWidth
    );
    const contactY = y + 12 + addressLines.length * 4 + 2;
    doc.text(contactLines, titleX, contactY);
    const gstY = contactY + contactLines.length * 4 + 2;
    if (gstInvoice) {
      const gstLines = doc.splitTextToSize(
        `GSTIN: ${invoice.shop.gstin || "-"}    State: ${invoice.shop.state || "-"} (${invoice.shop.stateCode || "-"})`,
        headerTextWidth
      );
      doc.text(gstLines, titleX, gstY);
    }

    const headerBottom = gstInvoice ? gstY + 4 : contactY + contactLines.length * 4;
    y += Math.max(gstInvoice ? 37 : 31, headerBottom - y + 7);
    doc.setDrawColor(180, 188, 198);
    doc.line(left, y, right, y);
    y += 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(gstInvoice ? "GST TAX INVOICE" : "RETAIL INVOICE", left, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Invoice No: ${invoice.number}`, right, y, { align: "right" });
    y += 6;
    doc.text(`Invoice Date: ${invoiceDate}`, right, y, { align: "right" });
    y += 8;

    doc.setFillColor(245, 247, 249);
    doc.rect(left, y, right - left, invoice.customer.imei ? 30 : 24, "F");
    doc.setFont("helvetica", "bold");
    doc.text("BILL TO", left + 3, y + 5);
    doc.setFont("helvetica", "normal");
    doc.text(`Customer: ${invoice.customer.name || "Walk-in Customer"}`, left + 3, y + 11);
    doc.text(`Mobile: ${invoice.customer.phone || "-"}`, left + 3, y + 17);
    if (invoice.customer.imei) doc.text(`IMEI: ${invoice.customer.imei}`, left + 3, y + 22);
    doc.text(doc.splitTextToSize(`Address: ${invoice.customer.address || "-"}`, 112), left + 3, y + (invoice.customer.imei ? 27 : 22));
    if (gstInvoice) {
      doc.text(`Customer GSTIN: ${invoice.customer.gstin || "B2C"}`, 125, y + 11);
      doc.text(`Place of Supply: ${invoice.supply.state || "-"}`, 125, y + 17);
      doc.text(`State Code: ${invoice.supply.stateCode || "-"}`, 125, y + 22);
    }
    y += invoice.customer.imei ? 37 : 31;

    const tableWidth = right - left;
    const columnWidths = gstInvoice
      ? invoice.taxMode === "igst"
        ? [30, 7, 5, 10, 8, 11, 7, 11, 11]
        : [28, 7, 5, 9, 8, 10, 6, 9, 9, 9]
      : [43, 8, 17, 14, 18];
    const columns = [left];
    columnWidths.forEach((width, index) => {
      columns.push(index === columnWidths.length - 1
        ? right
        : columns[index] + tableWidth * width / 100);
    });
    const headers = gstInvoice
      ? ["Description", "HSN", "Qty", "Unit", "Disc.", "Taxable", "Rate", invoice.taxMode === "igst" ? "IGST" : "CGST", invoice.taxMode === "igst" ? "" : "SGST", "Total"]
      : ["Description", "Qty", "Unit Price", "Discount", "Amount"];
    const drawTableHeader = () => {
      doc.setFillColor(235, 239, 243);
      doc.rect(left, y, tableWidth, 9, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(gstInvoice ? 6.5 : 8);
      headers.forEach((header, index) => {
        if (header) {
          const headerWidth = columns[index + 1] - columns[index] - 2;
          doc.text(doc.splitTextToSize(header, headerWidth), columns[index] + 1, y + 5);
        }
      });
      columns.forEach((column) => doc.line(column, y, column, y + 9));
      doc.line(left, y + 9, right, y + 9);
    };
    drawTableHeader();
    y += 9;
    doc.setFont("helvetica", "normal");

    invoice.items.forEach((item) => {
      const description = [item.item_name, item.brand, item.model, item.variant_name, item.imei ? `IMEI ${item.imei}` : ""]
        .filter(Boolean).join(" / ");
      const descriptionWidth = Math.max(20, columns[1] - columns[0] - 3);
      const descriptionLines = doc.splitTextToSize(description, descriptionWidth);
      const values = gstInvoice
        ? [null, item.hsn || "-", String(item.quantity), formatCurrency(item.price), formatCurrency(item.discount), formatCurrency(item.taxable), `${invoice.gstRate}%`, formatCurrency(invoice.taxMode === "igst" ? item.igst : item.cgst), invoice.taxMode === "igst" ? "" : formatCurrency(item.sgst), formatCurrency(item.total)]
        : [null, String(item.quantity), formatCurrency(item.price), formatCurrency(item.discount), formatCurrency(item.total)];
      const valueLines = values.map((value, index) => value === null || value === ""
        ? []
        : doc.splitTextToSize(String(value), Math.max(8, columns[index + 1] - columns[index] - 2)));
      const rowLineCount = Math.max(descriptionLines.length, ...valueLines.map((lines) => lines.length));
      const rowHeight = Math.max(10, rowLineCount * (gstInvoice ? 3.2 : 4) + 5);

      if (y + rowHeight > pageBottom - 34) {
        doc.addPage();
        y = 18;
        drawTableHeader();
        y += 9;
      }
      doc.setDrawColor(215, 220, 226);
      doc.line(left, y + rowHeight, right, y + rowHeight);
      columns.forEach((column) => doc.line(column, y, column, y + rowHeight));
      doc.setFontSize(gstInvoice ? 6.2 : 8);
      doc.text(descriptionLines, columns[0] + 1, y + 5);
      values.forEach((value, index) => {
        if (value !== null && value !== "") doc.text(valueLines[index], columns[index] + 1, y + 5);
      });
      y += rowHeight;
    });

    y += 7;
    if (y > pageBottom - 42) {
      doc.addPage();
      y = 18;
    }
    const totalsX = 126;
    const addTotal = (label, amount, bold = false) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(9);
      doc.text(label, totalsX, y);
      doc.text(formatCurrency(amount), right, y, { align: "right" });
      y += 6;
    };
    addTotal("Subtotal", invoice.subtotal);
    if (invoice.discount) addTotal("Discount", -invoice.discount);
    if (gstInvoice) {
      addTotal("Taxable Amount", invoice.taxableAmount);
      if (invoice.taxMode === "igst") addTotal(`IGST (${invoice.gstRate}%)`, invoice.igstAmount);
      else {
        addTotal(`CGST (${invoice.gstRate / 2}%)`, invoice.cgstAmount);
        addTotal(`SGST (${invoice.gstRate / 2}%)`, invoice.sgstAmount);
      }
      addTotal("Total Tax", invoice.taxAmount);
      addTotal("Round Off", invoice.roundOff);
    }
    doc.setDrawColor(30, 41, 59);
    doc.line(totalsX, y - 2, right, y - 2);
    addTotal("GRAND TOTAL", invoice.grandTotal, true);

    y += 2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(doc.splitTextToSize(`Amount in words: ${invoice.amountWords || amountToWords(invoice.grandTotal)}`, 180), left, y);
    y += 11;
    doc.text(`Payment Mode: ${invoice.paymentMode}`, left, y);
    y += 6;
    doc.text(doc.splitTextToSize(`Terms & Conditions: ${invoice.terms || "Goods once sold cannot be returned without original invoice."}`, 180), left, y);
    y = Math.min(pageBottom - 8, Math.max(y + 20, 260));
    doc.line(145, y, right, y);
    doc.text("Authorized Signature", 145, y + 5);
    return doc;
};

export default function POSInvoice({ invoice, onClose }) {
  if (!invoice) return null;
  const gstInvoice = invoice.type === "gst";
  const invoiceDate = invoice.date || new Date().toLocaleDateString("en-IN");

  const downloadPdf = async () => {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    await appendInvoiceToPdf(doc, invoice);
    doc.save(`Invoice-${invoice.number}.pdf`);
  };

  return (
    <div className="invoice-overlay no-print">
      <div className="invoice-toolbar">
        <div className="invoice-toolbar-title">Invoice preview</div>
        <div className="invoice-toolbar-actions">
          <button type="button" onClick={() => window.print()}><Printer size={16} /> Print invoice</button>
          <button type="button" onClick={downloadPdf}><Download size={16} /> Download PDF</button>
          <button type="button" className="invoice-close" onClick={onClose} aria-label="Close invoice"><X size={18} /></button>
        </div>
      </div>

      <article className={`invoice-paper ${gstInvoice ? "invoice-gst" : "invoice-non-gst"} invoice-print-area`}>
        <header className="invoice-header">
          {invoice.shop.logo ? <img className="invoice-logo" src={invoice.shop.logo} alt="Shop logo" /> : <div className="invoice-logo-placeholder">{invoice.shop.name?.slice(0, 2) || "MS"}</div>}
          <div className="invoice-shop-details">
            <h1>{invoice.shop.name || "Mobile Shop"}</h1>
            <p>{invoice.shop.address}</p>
            <p>{[invoice.shop.phone, invoice.shop.email].filter(Boolean).join("  ·  ")}</p>
            {gstInvoice && <p className="invoice-gstin">GSTIN: {invoice.shop.gstin || "-"}</p>}
          </div>
          <div className="invoice-kind">
            <span>{gstInvoice ? "GST TAX INVOICE" : "RETAIL INVOICE"}</span>
            {gstInvoice && <small>{invoice.shop.state || ""}{invoice.shop.stateCode ? ` · ${invoice.shop.stateCode}` : ""}</small>}
          </div>
        </header>

        <section className="invoice-meta">
          <div><span>Invoice Number</span><strong>{invoice.number}</strong></div>
          <div><span>Invoice Date</span><strong>{invoiceDate}</strong></div>
          <div><span>Payment Mode</span><strong>{invoice.paymentMode}</strong></div>
          {gstInvoice && <div><span>Place of Supply</span><strong>{invoice.supply.state || "-"}{invoice.supply.stateCode ? ` (${invoice.supply.stateCode})` : ""}</strong></div>}
        </section>

        <section className="invoice-customer">
          <div className="invoice-section-label">BILL TO</div>
          <div className="invoice-customer-grid">
            <div><span>Customer</span><strong>{invoice.customer.name || "Walk-in Customer"}</strong></div>
            <div><span>Mobile</span><strong>{invoice.customer.phone || "-"}</strong></div>
            {invoice.customer.imei && <div><span>IMEI Number</span><strong>{invoice.customer.imei}</strong></div>}
            <div className="customer-address"><span>Address</span><strong>{invoice.customer.address || "-"}</strong></div>
            {gstInvoice && <div><span>Customer GSTIN</span><strong>{invoice.customer.gstin || "B2C Customer"}</strong></div>}
          </div>
        </section>

        <table className={`invoice-items-table ${gstInvoice ? "invoice-items-gst" : "invoice-items-retail"} ${gstInvoice && invoice.taxMode === "igst" ? "invoice-items-igst" : ""}`}>
          <thead>
            {gstInvoice ? (
              <tr><th>Item description</th><th>HSN</th><th>Qty</th><th>Unit price</th><th>Discount</th><th>Taxable</th><th>Rate</th><th>{invoice.taxMode === "igst" ? "IGST" : "CGST"}</th>{invoice.taxMode !== "igst" && <th>SGST</th>}<th>Amount</th></tr>
            ) : (
              <tr><th>Item description</th><th>Qty</th><th>Unit price</th><th>Discount</th><th>Final amount</th></tr>
            )}
          </thead>
          <tbody>
            {invoice.items.map((item, index) => (
              <tr key={`${item.item_id || item.item_name}-${index}`}>
                <td>
                  <strong>{item.item_name}</strong>
                  {(item.brand || item.model) && <small>{[item.brand, item.model].filter(Boolean).join(" · ")}</small>}
                  {item.variant_name && <small>{item.variant_name}</small>}
                  {item.imei && <small>IMEI: {item.imei}</small>}
                </td>
                {gstInvoice && <td>{item.hsn || "-"}</td>}
                <td>{item.quantity}</td>
                <td>{formatCurrency(item.price)}</td>
                <td>{formatCurrency(item.discount)}</td>
                {gstInvoice && <><td>{formatCurrency(item.taxable)}</td><td>{invoice.gstRate}%</td><td>{formatCurrency(invoice.taxMode === "igst" ? item.igst : item.cgst)}</td>{invoice.taxMode !== "igst" && <td>{formatCurrency(item.sgst)}</td>}</>}
                <td>{formatCurrency(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <footer className="invoice-footer">
          <div className="invoice-terms">
            <div className="invoice-section-label">TERMS &amp; CONDITIONS</div>
            <p>{invoice.terms || "Goods once sold cannot be returned without the original invoice. Please retain this invoice for warranty claims."}</p>
            <div className="invoice-amount-words"><span>Amount in words</span><strong>{invoice.amountWords || amountToWords(invoice.grandTotal)}</strong></div>
          </div>
          <div className="invoice-totals">
            <div><span>Subtotal</span><strong>{formatCurrency(invoice.subtotal)}</strong></div>
            {invoice.discount > 0 && <div><span>Discount</span><strong>-{formatCurrency(invoice.discount)}</strong></div>}
            {gstInvoice && <>
              <div><span>Taxable Amount</span><strong>{formatCurrency(invoice.taxableAmount)}</strong></div>
              {invoice.taxMode === "igst" ? <div><span>IGST ({invoice.gstRate}%)</span><strong>{formatCurrency(invoice.igstAmount)}</strong></div> : <>
                <div><span>CGST ({invoice.gstRate / 2}%)</span><strong>{formatCurrency(invoice.cgstAmount)}</strong></div>
                <div><span>SGST ({invoice.gstRate / 2}%)</span><strong>{formatCurrency(invoice.sgstAmount)}</strong></div>
              </>}
              <div><span>Total Tax</span><strong>{formatCurrency(invoice.taxAmount)}</strong></div>
              <div><span>Round Off</span><strong>{formatCurrency(invoice.roundOff)}</strong></div>
            </>}
            <div className="invoice-grand-total"><span>Grand Total</span><strong>{formatCurrency(invoice.grandTotal)}</strong></div>
          </div>
        </footer>

        <div className="invoice-signature"><span>Authorized Signature</span></div>
        <div className="invoice-thank-you">Thank you for your business.</div>
      </article>
    </div>
  );
}