import React, { useEffect, useState } from "react";
import { Search, ChevronLeft, ChevronRight, Download, Upload, MessageCircle } from "lucide-react";
import { jsPDF } from "jspdf";
import POSInvoice, { appendInvoiceToPdf } from "../components/POSInvoice";
import { useDispatch, useSelector } from "react-redux";
import { fetchCMSData } from "../redux/actions/cmsActions";

/* ================= ORDER STATUS CONFIG ================= */

const STATUS_FLOW = {
  pending: "accepted",
  accepted: "shipped",
  shipped: "delivered",
};

const STATUS_STYLES = {
  pending: "bg-yellow-100 text-yellow-800",
  accepted: "bg-blue-100 text-blue-800",
  shipped: "bg-purple-100 text-purple-800",
  delivered: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
  refunded: "bg-red-100 text-red-800",
};

/* ================= PAYMENT STATUS CONFIG ================= */

const PAYMENT_STATUS_STYLES = {
  success: "bg-green-100 text-green-800",
  failure: "bg-red-100 text-red-800",
  pending: "bg-yellow-100 text-yellow-800",
  refunded: "bg-purple-100 text-purple-800",
};

const ITEMS_PER_PAGE = 10;

const parseJson = (value, fallback) => {
  if (typeof value !== "string") return value ?? fallback;
  try {
    return JSON.parse(value);
  } catch (error) {
    return fallback;
  }
};

const parseAmount = (value) => {
  const amount = Number(String(value ?? 0).replace(/[₹,\s]/g, ""));
  return Number.isFinite(amount) ? amount : 0;
};

const parseBoolean = (value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "gst"].includes(normalized)) return true;
    if (["false", "0", "no", "non-gst", "non gst", "none", ""].includes(normalized)) return false;
  }
  return null;
};

const parseInvoiceType = (value) => {
  const normalized = String(value || "").trim().toLowerCase().replace(/[_\s]+/g, "-");
  if (!normalized) return null;
  if (normalized.includes("non-gst") || normalized === "none") return false;
  return normalized.includes("gst") ? true : null;
};

/* ================= MAIN ================= */

const OrdersList = () => {
  const [orders, setOrders] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [gstFilter, setGstFilter] = useState("all");
  const [importedPdfName, setImportedPdfName] = useState("");
  const [importedPdfUrl, setImportedPdfUrl] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [invoicePreview, setInvoicePreview] = useState(null);

  const token = localStorage.getItem("token");
  const dispatch = useDispatch();
  const cmsData = useSelector((state) => state.cms.data || []);
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const merchantData = user.merchantData;
  const merchantName = merchantData?.name || merchantData?.merchantName || "ZZZ Mobile";
  const billLogoConfig = cmsData.find((item) => item.modelSlug === "billLogo");
  const merchantLogo =
    merchantData?.store_logo ||
    merchantData?.storeLogo ||
    merchantData?.type_logo ||
    merchantData?.typeLogo ||
    merchantData?.logo_url ||
    merchantData?.logoUrl ||
    merchantData?.logo ||
    billLogoConfig?.cms?.logo?.fieldValue ||
    "";

  console.log(user, "user");
  console.log(merchantData, "merchantData");


  /* ================= FETCH ================= */

  useEffect(() => {
    fetchOrders();
    dispatch(fetchCMSData(token));
  }, [dispatch, token]);

  const fetchOrders = async () => {
    try {
      const res = await fetch(
        `https://api.rmtechsolution.com/getPaymentTransactions.php?merchantId=${token}`
      );
      const data = await res.json();

      if (data.success) {
        setOrders(
          data.data.map((item) => {
            let parsedAddress = item.address;
            if (typeof parsedAddress === "string") {
              try { parsedAddress = JSON.parse(parsedAddress); } catch (e) { parsedAddress = null; }
            }
            const parsedItems = parseJson(item.items, []);
            const invoiceType = item.invoice_type || item.invoiceType || parsedAddress?.invoice_type || parsedAddress?.invoiceType || "";
            const taxMode = item.tax_mode || item.taxMode || parsedAddress?.tax_mode || parsedAddress?.taxMode || "";
            const explicitGstType = parseInvoiceType(invoiceType);
            const rawGstFlag = item.gst_applicable ?? item.gstApplicable ?? parsedAddress?.gst_applicable ?? parsedAddress?.gstApplicable;
            const hasItemTaxes = Array.isArray(parsedItems) && parsedItems.some((line) =>
              parseAmount(line.cgst_amount ?? line.cgst) > 0 ||
              parseAmount(line.sgst_amount ?? line.sgst) > 0 ||
              parseAmount(line.igst_amount ?? line.igst) > 0
            );
            const hasStoredTax =
              parseAmount(item.gst_amount ?? item.gstAmount ?? parsedAddress?.gst_amount) > 0 ||
              parseAmount(item.cgst_amount ?? item.cgstAmount ?? parsedAddress?.cgst_amount) > 0 ||
              parseAmount(item.sgst_amount ?? item.sgstAmount ?? parsedAddress?.sgst_amount) > 0 ||
              parseAmount(item.igst_amount ?? item.igstAmount ?? parsedAddress?.igst_amount) > 0 ||
              String(taxMode).toLowerCase() === "igst" ||
              String(taxMode).toLowerCase() === "cgst_sgst" ||
              hasItemTaxes;
            const gstApplicable = explicitGstType ?? (
              hasStoredTax ||
              parseBoolean(rawGstFlag) ||
              Boolean(item.customer_gst || item.customerGst || parsedAddress?.customer_gst)
            );

            return {
            id: String(item.order_id || item.id || ""),
            customer: item.customer_name || item.customerName || parsedAddress?.customer_name || item.user_id || "N/A",
            customer_name: item.customer_name || item.customerName || parsedAddress?.customer_name || "",
            customerName: item.customer_name || item.customerName || parsedAddress?.customer_name || "",
            phone: item.phone || "-",
            date: item.created_at
              ? item.created_at.split(" ")[0]
              : "-",
            amount: `₹${item.amount}`,
            amountNumber: parseAmount(item.amount),
            createdAt: item.created_at || "",
            orderType: item.orderType,
            payment_method: item.payment_method || item.paymentMethod || "",
            discount: `₹${item.discount}`,
            discountNumber: parseAmount(item.discount ?? item.couponDiscount),
            items: parsedItems,
            address: parsedAddress,
            invoice_type: invoiceType,
            tax_mode: taxMode,
            customer_gst: item.customer_gst || item.customerGst || "",
            merchant_gst: item.merchant_gst || item.merchantGst || item.merchant_gst_number || "",
            customer_address: item.customer_address || item.customerAddress || parsedAddress?.address || "",
            customer_city: item.customer_city || item.customerCity || parsedAddress?.city || "",
            customer_state: item.customer_state || item.customerState || parsedAddress?.state || "",
            customer_pincode: item.customer_pincode || item.customerPincode || parsedAddress?.pincode || "",
            merchant_address: item.merchant_address || parsedAddress?.merchant_address || "",
            merchant_city: item.merchant_city || item.merchantCity || "",
            merchant_state: item.merchant_state || item.merchantState || "",
            merchant_pincode: item.merchant_pincode || item.merchantPincode || "",
            gst_applicable: gstApplicable,
            gst_rate: parseAmount(item.gst_rate ?? item.gstRate ?? parsedAddress?.gst_rate ?? parsedAddress?.gstRate),
            gst_amount: parseAmount(item.gst_amount ?? item.gstAmount ?? parsedAddress?.gst_amount ?? parsedAddress?.gstAmount),
            cgst_rate: parseAmount(item.cgst_rate ?? item.cgstRate ?? parsedAddress?.cgst_rate ?? parsedAddress?.cgstRate),
            cgst_amount: parseAmount(item.cgst_amount ?? item.cgstAmount ?? parsedAddress?.cgst_amount ?? parsedAddress?.cgstAmount),
            sgst_rate: parseAmount(item.sgst_rate ?? item.sgstRate ?? parsedAddress?.sgst_rate ?? parsedAddress?.sgstRate),
            sgst_amount: parseAmount(item.sgst_amount ?? item.sgstAmount ?? parsedAddress?.sgst_amount ?? parsedAddress?.sgstAmount),
            igst_rate: parseAmount(item.igst_rate ?? item.igstRate ?? parsedAddress?.igst_rate ?? parsedAddress?.igstRate),
            igst_amount: parseAmount(item.igst_amount ?? item.igstAmount ?? parsedAddress?.igst_amount ?? parsedAddress?.igstAmount),
            round_off: parseAmount(item.round_off ?? item.roundOff ?? parsedAddress?.round_off ?? parsedAddress?.roundOff),
            taxable_amount: parseAmount(item.taxable_amount ?? item.taxableAmount ?? parsedAddress?.taxable_amount ?? parsedAddress?.taxableAmount ?? item.amount),
            place_of_supply: item.place_of_supply || item.placeOfSupply || parsedAddress?.place_of_supply || parsedAddress?.placeOfSupply || parsedAddress?.state || "",
            customer_state_code: item.customer_state_code || item.customerStateCode || parsedAddress?.state_code || "",
            merchant_state_code: item.merchant_state_code || item.merchantStateCode || parsedAddress?.merchant_address?.state_code || "",
            imei: item.imei || item.customer_imei || item.customerImei || parsedAddress?.imei || parsedAddress?.customerImei || "",
            order_status: item.order_status ?? "pending",
            payment_status: item.payment_status ?? "pending",
            payment_id: item.payment_id,
          };
          })
        );
      }
    } catch (e) {
      console.error(e);
    }
  };

  /* ================= FILTER ================= */

  const filteredOrders = orders.filter((o) => {
    const matchSearch =
      o.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.customer.toLowerCase().includes(searchTerm.toLowerCase());

    const matchStatus =
      statusFilter === "all" || o.order_status === statusFilter;

    const matchGst =
      gstFilter === "all" ||
      (gstFilter === "gst" && Boolean(o.gst_applicable)) ||
      (gstFilter === "non-gst" && !o.gst_applicable);

    const matchFromDate =
      !dateFrom || o.date === "-" || o.date >= dateFrom;

    const matchToDate =
      !dateTo || o.date === "-" || o.date <= dateTo;

    return matchSearch && matchStatus && matchGst && matchFromDate && matchToDate;
  });

  const totalAmount = filteredOrders.reduce(
    (sum, o) => sum + (Number(o.amountNumber) || 0),
    0
  );

  /* ================= PAGINATION ================= */

  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedOrders = filteredOrders.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE
  );

  /* ================= REFUND ================= */

  const handleRefund = async (order) => {
    if (order.payment_status !== "success") {
      alert("Only successful payments can be refunded");
      return;
    }

    if (!window.confirm("Are you sure to refund this payment?")) return;

    try {
      const res = await fetch(
        "https://api.rmtechsolution.com/refund_payment.php",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payment_id: order.payment_id,
            keyId: merchantData?.key_id,
            keySecret: merchantData?.key_secret
          }),
        }
      );

      const data = await res.json();

      if (data.success) {
        alert("Refund successful");

        setOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? {
                ...o,
                order_status: "refunded",
                payment_status: "refunded",
              }
              : o
          )
        );
      } else {
        alert("Refund failed");
      }
    } catch (e) {
      alert("Server error");
    }
  };

  /* ================= UPDATE ORDER STATUS ================= */

  const updateOrderStatusLocally = (orderId, status) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, order_status: status } : o
      )
    );

    setSelectedOrder((prev) =>
      prev && prev.id === orderId
        ? { ...prev, order_status: status }
        : prev
    );
  };

  const updateOrderStatusApi = async (orderId, status) => {
    await fetch("https://api.rmtechsolution.com/updateOrderStatus", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId,
        order_status: status,
        merchantId: token,
        reject: status === "rejected" ? 1 : 0,
      }),
    });
  };

  const handleStatusUpdate = async (order) => {
    if (order.order_status === "refunded" || order.order_status === "rejected") return;

    const nextStatus = STATUS_FLOW[order.order_status];
    if (!nextStatus) return;

    updateOrderStatusLocally(order.id, nextStatus);

    await updateOrderStatusApi(order.id, nextStatus);
  };

  const handleImportPdf = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/pdf") {
      alert("Please select a PDF file");
      event.target.value = "";
      return;
    }

    if (importedPdfUrl) URL.revokeObjectURL(importedPdfUrl);
    setImportedPdfName(file.name);
    setImportedPdfUrl(URL.createObjectURL(file));
  };

  const addPdfLine = (doc, label, value, y, x = 18) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`${label}: ${value}`, x, y);
    return y + 7;
  };

  const generateOrderPdf = (order, download = true) => {
    const doc = new jsPDF();
    let y = 18;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(merchantName, 105, y, { align: "center" });
    y += 8;
    doc.setFontSize(12);
    doc.text("Order Bill", 105, y, { align: "center" });
    y += 12;

    doc.setFontSize(11);
    y = addPdfLine(doc, "Order ID", order.id, y);
    y = addPdfLine(doc, "Date", order.date, y);
    y = addPdfLine(doc, "Customer", order.customer, y);
    y = addPdfLine(doc, "Phone", order.phone, y);

    if (order.customer_gst) y = addPdfLine(doc, "Customer GST", order.customer_gst, y);
    if (order.merchant_gst) y = addPdfLine(doc, "Merchant GST", order.merchant_gst, y);

    const address = [
      order.customer_address,
      order.customer_city,
      order.customer_state,
      order.customer_pincode,
    ].filter(Boolean).join(", ");
    if (address) y = addPdfLine(doc, "Customer Address", address, y);

    y += 3;
    doc.setFont("helvetica", "bold");
    doc.text("Items", 18, y);
    y += 7;

    doc.setFont("helvetica", "normal");
    if (Array.isArray(order.items)) {
      order.items.forEach((item) => {
        const line = `${item.item_name || "Item"} ${item.variant_name ? `(${item.variant_name})` : ""} x${item.quantity || 1} - Rs ${item.total ?? item.price ?? 0}`;
        const lines = doc.splitTextToSize(line, 174);
        doc.text(lines, 18, y);
        y += lines.length * 5 + 3;
      });
    }

    y += 3;
    y = addPdfLine(doc, "Taxable Amount", `Rs ${Number(order.taxable_amount || 0).toFixed(2)}`, y);
    if (order.gst_applicable) {
      y = addPdfLine(doc, `CGST (${order.cgst_rate || 9}%)`, `Rs ${order.cgst_amount.toFixed(2)}`, y);
      y = addPdfLine(doc, `SGST (${order.sgst_rate || 9}%)`, `Rs ${order.sgst_amount.toFixed(2)}`, y);
      y = addPdfLine(doc, "GST Amount", `Rs ${order.gst_amount.toFixed(2)}`, y);
    }
    y = addPdfLine(doc, "Total", `Rs ${order.amountNumber.toFixed(2)}`, y);

    const fileName = `Bill-${order.id}.pdf`;
    if (download) {
      doc.save(fileName);
    }
    return {
      blob: doc.output("blob"),
      fileName,
    };
  };

  const exportFilteredOrdersPdf = async () => {
    if (filteredOrders.length === 0) {
      alert("No orders available for the current filters");
      return;
    }

    try {
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      for (let index = 0; index < filteredOrders.length; index += 1) {
        if (index > 0) doc.addPage("a4", "portrait");
        await appendInvoiceToPdf(doc, toInvoiceData(filteredOrders[index]));
      }
      doc.save("Orders-Invoices.pdf");
    } catch (error) {
      console.error("Invoice export failed:", error);
      alert("Could not export the filtered invoices. Please try again.");
    }
  };

  const sendBillOnWhatsApp = async (order) => {
    if (!order.phone || order.phone === "-") {
      alert("Customer phone number is not available");
      return;
    }

    const customerName = order.customer_name || order.customerName || order.customer;

    const message = [
      `Namaste ${customerName},`,
      `Thank you for shopping with ${merchantName}.`,
      `Your bill for order ${order.id} is ready.`,
      `Amount: Rs ${order.amountNumber.toFixed(2)}`,
      order.gst_applicable ? `GST: Rs ${order.gst_amount.toFixed(2)} (CGST Rs ${order.cgst_amount.toFixed(2)}, SGST Rs ${order.sgst_amount.toFixed(2)})` : "GST: Non-GST invoice",
      "I am sharing the bill PDF with this message.",
      `Warm regards, ${merchantName}`,
    ].join("\n");

    generateOrderPdf(order, true);

    let phone = String(order.phone).replace(/[^0-9]/g, "");
    if (phone.length === 10) {
      phone = `91${phone}`;
    }

    window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  const toInvoiceData = (order) => {
    const items = Array.isArray(order.items) ? order.items : [];
    const address = typeof order.address === "object" ? order.address : parseJson(order.address, {});
    const merchantAddress = typeof order.merchant_address === "object"
      ? order.merchant_address
      : parseJson(order.merchant_address, {});
    const discount = parseAmount(order.discountNumber ?? order.discount);
    const subtotal = items.reduce(
      (sum, item) => sum + (parseAmount(item.total) || parseAmount(item.price) * parseAmount(item.quantity ?? item.qty ?? 1)),
      0
    );
    const invoiceType = order.invoice_type || order.invoiceType || address.invoice_type || address.invoiceType;
    const sumItemTax = (snakeCase, camelCase) => items.reduce(
      (sum, item) => sum + parseAmount(item[snakeCase] ?? item[camelCase]),
      0
    );
    const itemTaxableAmount = items.reduce(
      (sum, item) => sum + parseAmount(item.taxable_amount ?? item.taxable),
      0
    );
    const taxableAmount = parseAmount(order.taxable_amount) || itemTaxableAmount || Math.max(0, subtotal - discount);
    const cgstAmount = parseAmount(order.cgst_amount) || sumItemTax("cgst_amount", "cgst");
    const sgstAmount = parseAmount(order.sgst_amount) || sumItemTax("sgst_amount", "sgst");
    const igstAmount = parseAmount(order.igst_amount) || sumItemTax("igst_amount", "igst");
    const gstAmount = parseAmount(order.gst_amount) || cgstAmount + sgstAmount + igstAmount;
    const taxMode = order.tax_mode || order.taxMode || address.tax_mode || address.taxMode || (igstAmount > 0 ? "igst" : "cgst_sgst");
    const explicitInvoiceType = parseInvoiceType(invoiceType);
    const isGstInvoice = explicitInvoiceType ?? (
      parseBoolean(order.gst_applicable) === true ||
      gstAmount > 0 ||
      igstAmount > 0 ||
      Boolean(order.customer_gst)
    );
    const gstRate = parseAmount(order.gst_rate ?? order.gstRate ?? address.gst_rate ?? address.gstRate) ||
      (taxableAmount > 0 ? Number((gstAmount / taxableAmount * 100).toFixed(2)) : 0);

    const invoiceItems = items.map((item) => {
      const quantity = parseAmount(item.quantity ?? item.qty ?? 1);
      const price = parseAmount(item.price);
      const lineGross = parseAmount(item.total) || price * quantity;
      const lineDiscount = parseAmount(item.discount) || (subtotal ? discount * lineGross / subtotal : 0);
      const taxable = parseAmount(item.taxable_amount ?? item.taxable) || Math.max(0, lineGross - lineDiscount);
      const cgst = parseAmount(item.cgst_amount ?? item.cgst) || (subtotal ? cgstAmount * taxable / (taxableAmount || subtotal) : 0);
      const sgst = parseAmount(item.sgst_amount ?? item.sgst) || (subtotal ? sgstAmount * taxable / (taxableAmount || subtotal) : 0);
      const igst = parseAmount(item.igst_amount ?? item.igst) || (subtotal ? igstAmount * taxable / (taxableAmount || subtotal) : 0);

      return {
        ...item,
        quantity,
        price,
        discount: Number(lineDiscount.toFixed(2)),
        taxable: Number(taxable.toFixed(2)),
        cgst: Number(cgst.toFixed(2)),
        sgst: Number(sgst.toFixed(2)),
        igst: Number(igst.toFixed(2)),
        total: parseAmount(item.invoice_total) || (isGstInvoice ? taxable + cgst + sgst + igst : lineGross),
      };
    });

    const customerAddress = [
      order.customer_address || address.address,
      order.customer_city || address.city,
      order.customer_state || address.state,
      order.customer_pincode || address.pincode,
    ].filter(Boolean).join(", ");

    return {
      type: isGstInvoice ? "gst" : "non-gst",
      number: String(order.invoice_number || order.invoiceNumber || order.id),
      date: order.createdAt || order.date,
      shop: {
        name: merchantName,
        logo: merchantLogo,
        address: [
          typeof merchantAddress === "string" ? merchantAddress : merchantAddress.address || order.merchant_address,
          order.merchant_city || merchantAddress.city,
          order.merchant_state || merchantAddress.state,
          order.merchant_pincode || merchantAddress.pincode,
        ].filter(Boolean).join(", "),
        phone: merchantData?.phone || merchantData?.phone_number || "",
        email: merchantData?.email || merchantData?.email_address || "",
        gstin: order.merchant_gst || merchantData?.gst || merchantData?.gst_number || "",
        state: order.merchant_state || merchantAddress.state || merchantData?.state || merchantData?.business_state || "",
        stateCode: order.merchant_state_code || order.merchantStateCode || merchantData?.state_code || merchantData?.stateCode || "",
      },
      customer: {
        name: order.customer_name || order.customerName || address.customer_name || order.customer,
        phone: order.phone,
        address: customerAddress,
        gstin: order.customer_gst,
        imei: order.imei || address.imei || address.customerImei || "",
      },
      supply: {
        state: order.place_of_supply || order.placeOfSupply || order.customer_state || address.state || "",
        stateCode: order.customer_state_code || order.customerStateCode || address.state_code || "",
      },
      taxMode,
      items: invoiceItems,
      subtotal,
      discount,
      taxableAmount,
      gstRate,
      taxAmount: gstAmount,
      gstAmount,
      cgstRate: parseAmount(order.cgst_rate ?? order.cgstRate ?? address.cgst_rate ?? address.cgstRate) || (taxMode === "igst" ? 0 : gstRate / 2),
      cgstAmount,
      sgstRate: parseAmount(order.sgst_rate ?? order.sgstRate ?? address.sgst_rate ?? address.sgstRate) || (taxMode === "igst" ? 0 : gstRate / 2),
      sgstAmount,
      igstRate: parseAmount(order.igst_rate ?? order.igstRate ?? address.igst_rate ?? address.igstRate) || (taxMode === "igst" ? gstRate : 0),
      igstAmount,
      roundOff: parseAmount(order.round_off),
      grandTotal: parseAmount(order.amountNumber),
      paymentMode: order.payment_method || order.orderType?.match(/offline\[(.*?)\]/)?.[1]?.toUpperCase() || "Cash",
      terms: merchantData?.invoice_terms || merchantData?.invoiceTerms || "",
    };
  };

  const handleRejectOrder = async (order) => {
    if (
      order.order_status === "refunded" ||
      order.order_status === "rejected" ||
      order.order_status === "delivered"
    ) {
      return;
    }

    updateOrderStatusLocally(order.id, "rejected");

    await updateOrderStatusApi(order.id, "rejected");
  };

  return (
    <div className="space-y-4 sm:space-y-6 md:space-y-8 px-2 sm:px-4 md:px-6">

      {/* HEADER */}
      <div className="px-2 sm:px-0">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold">Order Status</h1>
        <p className="text-xs sm:text-sm md:text-base text-gray-600">Manage all your orders</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500">Total Amount</p>
          <p className="mt-2 text-3xl font-bold">₹{totalAmount.toFixed(2)}</p>
          <p className="text-xs text-gray-500 mt-1">Based on filtered orders</p>
        </div>

        <div className="bg-white rounded-xl border p-4">
          <label className="block text-xs font-medium text-gray-600 mb-2">From</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          />
        </div>

        <div className="bg-white rounded-xl border p-4">
          <label className="block text-xs font-medium text-gray-600 mb-2">To</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          />
        </div>
      </div>

      {/* SEARCH AND FILTERS */}
      <div className="bg-white p-2 sm:p-4 rounded-xl border flex gap-2 sm:gap-4 flex-col sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            size={18}
          />
          <input
            className="w-full pl-10 pr-3 sm:pr-4 py-2 border rounded-lg text-sm sm:text-base"
            placeholder="Search by order id or user..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>

        <select
          value={gstFilter}
          onChange={(e) => {
            setGstFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="px-3 py-2 border rounded-lg text-sm bg-white"
        >
          <option value="all">All Orders</option>
          <option value="gst">GST Orders</option>
          <option value="non-gst">Non-GST Orders</option>
        </select>

        <label className="px-3 py-2 border rounded-lg text-sm bg-white cursor-pointer flex items-center gap-2">
          <Upload size={16} />
          Import PDF
          <input type="file" accept="application/pdf" className="hidden" onChange={handleImportPdf} />
        </label>

        <button
          onClick={exportFilteredOrdersPdf}
          className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm flex items-center gap-2"
        >
          <Download size={16} />
          Export PDF
        </button>
      </div>

      {importedPdfName && (
        <div className="text-xs text-green-700">
          Imported PDF: {importedPdfName}
          {importedPdfUrl && (
            <a href={importedPdfUrl} target="_blank" rel="noreferrer" className="ml-2 underline">
              Open
            </a>
          )}
        </div>
      )}

      {/* TABLE */}
      <div className="bg-white border rounded-xl overflow-hidden overflow-x-auto">
        <table className="w-full divide-y">
          <thead className="bg-gray-50 sticky top-0">
            <tr>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold">Order ID</th>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold hidden sm:table-cell">Customer</th>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold">Date</th>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold hidden md:table-cell">Type</th>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold">Amount</th>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold">Payment</th>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold hidden lg:table-cell">Status</th>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold">Action</th>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold">Reject</th>
              <th className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-left text-xs sm:text-sm font-bold">Refund</th>
            </tr>
          </thead>

          <tbody>
            {paginatedOrders.map((order) => (
              <tr key={order.id} className="hover:bg-gray-50">
                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3">
                  <button
                    onClick={() => setSelectedOrder(order)}
                    className="text-blue-600 hover:underline font-medium text-xs sm:text-sm break-all"
                  >
                    {order.id}
                  </button>
                </td>

                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 hidden sm:table-cell text-xs sm:text-sm">{order.customer}</td>
                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 text-xs sm:text-sm">{order.date}</td>
                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 hidden md:table-cell text-xs sm:text-sm">{order.orderType || "-"}</td>
                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 font-semibold text-xs sm:text-sm">{order.amount}</td>

                {/* PAYMENT STATUS */}
                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3">
                  <span
                    className={`inline-block px-1.5 sm:px-2 py-0.5 text-xs rounded-full ${PAYMENT_STATUS_STYLES[order.payment_status]}`}
                  >
                    {order.payment_status}
                  </span>
                </td>

                {/* ORDER STATUS */}
                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3 hidden lg:table-cell">
                  <span
                    className={`inline-block px-1.5 sm:px-2 py-0.5 text-xs rounded-full ${STATUS_STYLES[order.order_status]}`}
                  >
                    {order.order_status}
                  </span>
                </td>

                {/* ACTION */}
                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3">
                  <button
                    onClick={() => handleStatusUpdate(order)}
                    disabled={
                      !(
                        order.payment_status === "pending" ||
                        order.payment_status === "success"
                      ) ||
                      order.order_status === "rejected" ||
                      order.order_status === "refunded"
                    }
                    className={`px-1.5 sm:px-3 py-1 text-xs rounded transition whitespace-nowrap font-medium
 ${(order.payment_status === "pending" ||
                        order.payment_status === "success") &&
                        order.order_status !== "rejected" &&
                        order.order_status !== "refunded"
                        ? "bg-blue-600 text-white hover:bg-blue-700"
                        : "bg-gray-300 text-gray-600 cursor-not-allowed"
                      }
 `}
                  >
                    <span className="hidden sm:inline">Next</span><span className="sm:hidden">→</span>
                  </button>
                </td>

                {/* REJECT */}
                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3">
                  <button
                    disabled={
                      order.order_status === "rejected" ||
                      order.order_status === "refunded" ||
                      order.order_status === "delivered"
                    }
                    onClick={() => handleRejectOrder(order)}
                    className={`px-2 sm:px-3 py-1 text-xs rounded whitespace-nowrap font-medium
 ${order.order_status === "rejected" ||
                        order.order_status === "refunded" ||
                        order.order_status === "delivered"
                        ? "bg-gray-300 text-gray-600 cursor-not-allowed"
                        : "bg-orange-600 text-white hover:bg-orange-700"
                      }
 `}
                  >
                    Reject
                  </button>
                </td>

                {/* REFUND */}
                <td className="px-2 sm:px-3 lg:px-6 py-2 sm:py-3">
                  <button
                    disabled={
                      order.payment_status !== "success" ||
                      order.payment_status === "refunded"
                    }
                    onClick={() => handleRefund(order)}
                    className={`px-2 sm:px-3 py-1 text-xs rounded whitespace-nowrap font-medium
 ${order.payment_status !== "success" ||
                        order.payment_status === "refunded"
                        ? "bg-gray-300 text-gray-600 cursor-not-allowed"
                        : "bg-red-600 text-white hover:bg-red-700"
                      }
 `}
                  >
                    <span className="hidden sm:inline">Refund</span><span className="sm:hidden">RF</span>
                  </button>
                </td>
              </tr>

            ))}
          </tbody>
        </table>
      </div>

      {/* PAGINATION */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 sm:gap-0">
        <span className="text-xs sm:text-sm text-gray-600">
          Showing {startIndex + 1}–
          {Math.min(startIndex + ITEMS_PER_PAGE, filteredOrders.length)} of{" "}
          {filteredOrders.length}
        </span>

        <div className="flex gap-2">
          <button
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            className="px-2 sm:px-3 py-1 border rounded disabled:opacity-50 text-sm"
          >
            <ChevronLeft size={16} />
          </button>

          <span className="px-3 py-1 border rounded text-sm">{currentPage}</span>

          <button
            disabled={currentPage === totalPages || totalPages === 0}
            onClick={() => setCurrentPage((p) => p + 1)}
            className="px-2 sm:px-3 py-1 border rounded disabled:opacity-50 text-sm"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      {selectedOrder && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 p-4">

          <div className="bg-white max-w-3xl w-full p-3 sm:p-6 rounded-xl relative max-h-[90vh] overflow-y-auto">

            {/* Close */}
            <button
              onClick={() => setSelectedOrder(null)}
              className="absolute top-3 right-4 text-xl font-bold text-gray-500 hover:text-black"
            >
              ✕
            </button>

            <h2 className="text-lg sm:text-xl font-bold mb-4 sm:mb-6 text-center">
              Order Details
            </h2>

            {/* ================= ORDER INFO ================= */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-4 sm:mb-6">

              <div>
                <p className="text-xs sm:text-sm text-gray-500">Order ID</p>
                <p className="font-semibold text-sm sm:text-base break-all">{selectedOrder.id}</p>
              </div>

              <div>
                <p className="text-xs sm:text-sm text-gray-500">Order Type</p>
                <p className="font-semibold text-sm sm:text-base">{selectedOrder.orderType}</p>
              </div>

              <div>
                <p className="text-xs sm:text-sm text-gray-500">Amount</p>
                <p className="font-semibold text-sm sm:text-base">{selectedOrder.amount}</p>
              </div>

              <div>
                <p className="text-xs sm:text-sm text-gray-500">Date</p>
                <p className="font-semibold text-sm sm:text-base">{selectedOrder.date}</p>
              </div>

            </div>

            {/* ================= CUSTOMER INFO ================= */}
            <div className="border-t pt-3 sm:pt-4 mb-4 sm:mb-6">

              <h3 className="font-semibold text-sm sm:text-base mb-3">Customer Info</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">

                <div>
                  <p className="text-xs sm:text-sm text-gray-500">Customer ID</p>
                  <p className="text-sm sm:text-base">{selectedOrder.customer}</p>
                </div>

                <div>
                  <p className="text-xs sm:text-sm text-gray-500">Phone</p>
                  <p className="text-sm sm:text-base break-all">{selectedOrder.phone}</p>
                </div>

              </div>

            </div>

            {/* ================= PAYMENT & ORDER STATUS ================= */}
            <div className="border-t pt-3 sm:pt-4 mb-4 sm:mb-6">

              <h3 className="font-semibold text-sm sm:text-base mb-3">Status Info</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">

                <div>
                  <p className="text-xs sm:text-sm text-gray-500">Payment Status</p>
                  <span className={`inline-block px-2 py-1 text-xs rounded-full ${PAYMENT_STATUS_STYLES[selectedOrder.payment_status]}`}>
                    {selectedOrder.payment_status}
                  </span>
                </div>

                <div>
                  <p className="text-xs sm:text-sm text-gray-500">Order Status</p>
                  <span className={`inline-block px-2 py-1 text-xs rounded-full ${STATUS_STYLES[selectedOrder.order_status]}`}>
                    {selectedOrder.order_status}
                  </span>
                </div>

                <div>
                  <p className="text-xs sm:text-sm text-gray-500">Payment ID</p>
                  <p className="text-xs sm:text-sm break-all">{selectedOrder.payment_id || "-"}</p>
                </div>

              </div>

            </div>

            {/* ================= GST DETAILS ================= */}
            <div className="border-t pt-3 sm:pt-4 mb-4 sm:mb-6">
              <h3 className="font-semibold text-sm sm:text-base mb-3">GST Details</h3>

              {selectedOrder.gst_applicable ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div><p className="text-xs sm:text-sm text-gray-500">Customer GST</p><p className="text-sm sm:text-base">{selectedOrder.customer_gst || "-"}</p></div>
                  <div><p className="text-xs sm:text-sm text-gray-500">Merchant GST</p><p className="text-sm sm:text-base">{selectedOrder.merchant_gst || "-"}</p></div>
                  <div><p className="text-xs sm:text-sm text-gray-500">Taxable Amount</p><p className="text-sm sm:text-base">₹{selectedOrder.taxable_amount.toFixed(2)}</p></div>
                  <div><p className="text-xs sm:text-sm text-gray-500">GST Amount</p><p className="text-sm sm:text-base">₹{selectedOrder.gst_amount.toFixed(2)}</p></div>
                  <div><p className="text-xs sm:text-sm text-gray-500">CGST ({selectedOrder.cgst_rate || 9}%)</p><p className="text-sm sm:text-base">₹{selectedOrder.cgst_amount.toFixed(2)}</p></div>
                  <div><p className="text-xs sm:text-sm text-gray-500">SGST ({selectedOrder.sgst_rate || 9}%)</p><p className="text-sm sm:text-base">₹{selectedOrder.sgst_amount.toFixed(2)}</p></div>
                </div>
              ) : (
                <p className="text-sm text-gray-600">Non-GST Order</p>
              )}
            </div>

            {/* ================= REFUND DETAILS ================= */}
            {selectedOrder.payment_status === "refunded" && (
              <div className="border-t pt-3 sm:pt-4 mb-4 sm:mb-6 bg-red-50 p-3 sm:p-4 rounded-lg">

                <h3 className="font-semibold text-sm sm:text-base mb-2 text-red-800">Refund Details</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">

                  <div>
                    <p className="text-xs sm:text-sm text-red-700">Refund Status</p>
                    <p className="font-semibold text-sm sm:text-base text-red-900">Refunded</p>
                  </div>

                  <div>
                    <p className="text-xs sm:text-sm text-red-700">Refund Amount</p>
                    <p className="font-semibold text-sm sm:text-base text-red-900">{selectedOrder.amount}</p>
                  </div>

                </div>

              </div>
            )}

            {/* ================= ITEMS ================= */}
            <div className="border-t pt-3 sm:pt-4 mb-4 sm:mb-6">

              <h3 className="font-semibold text-sm sm:text-base mb-3">Items</h3>

              {Array.isArray(selectedOrder.items) ? (
                <div className="overflow-x-auto">
                  <table className="w-full border text-xs sm:text-sm">

                    <thead className="bg-gray-100">
                      <tr>
                        <th className="p-2 border">Item ID</th>
                        <th className="p-2 border">Name</th>
                        <th className="p-2 border">Varient</th>
                        <th className="p-2 border">Price</th>
                        <th className="p-2 border">Qty</th>
                        <th className="p-2 border">Total</th>
                      </tr>
                    </thead>

                    <tbody>
                      {selectedOrder.items.map((i, idx) => (
                        <tr key={idx}>
                          <td className="p-2 border text-center">{i.item_id}</td>
                          <td className="p-2 border text-center text-xs">{i.item_name}</td>
                          <td className="p-2 border text-center text-xs">{i.variant_name}</td>
                          <td className="p-2 border text-center">₹{i.price}</td>
                          <td className="p-2 border text-center">{i.quantity}</td>
                          <td className="p-2 border text-center">₹{i.total}</td>
                        </tr>
                      ))}
                    </tbody>

                  </table>
                </div>
              ) : (
                <p className="text-sm">No items</p>
              )}

            </div>

            {/* ================= ADDRESS ================= */}

            {console.log(selectedOrder, "selectedOrderhh")}

            {(selectedOrder?.address || selectedOrder.customer_address) && (
              <div className="border-t pt-3 sm:pt-4 mb-4 sm:mb-6">

                <h3 className="font-semibold text-sm sm:text-base mb-3">
                  Delivery Address
                </h3>

                {selectedOrder.customer_address && (
                  <p className="text-sm sm:text-base font-medium">
                    {selectedOrder.customer_address}
                  </p>
                )}

                {(selectedOrder.customer_city || selectedOrder.customer_state || selectedOrder.customer_pincode) && (
                  <p className="text-sm sm:text-base">
                    {selectedOrder.customer_city}
                    {selectedOrder.customer_city && selectedOrder.customer_state ? " - " : ""}
                    {selectedOrder.customer_state}
                    {selectedOrder.customer_pincode ? ` - ${selectedOrder.customer_pincode}` : ""}
                  </p>
                )}

                {selectedOrder.address?.building && (
                  <p className="text-sm sm:text-base font-medium">
                    {selectedOrder.address.building}
                  </p>
                )}

                {(selectedOrder.address?.doorNo || selectedOrder.address?.street) && (
                  <p className="text-sm sm:text-base">
                    {selectedOrder.address?.doorNo && `${selectedOrder.address.doorNo}, `}
                    {selectedOrder.address?.street}
                  </p>
                )}

                {selectedOrder.address?.landmark && (
                  <p className="text-sm sm:text-base">
                    {selectedOrder.address.landmark}
                  </p>
                )}

                {(selectedOrder.address?.city ||
                  selectedOrder.address?.pincode ||
                  selectedOrder.address?.state) && (
                    <p className="text-sm sm:text-base">
                      {selectedOrder.address?.city}
                      {selectedOrder.address?.city && " - "}
                      {selectedOrder.address?.pincode}
                      {selectedOrder.address?.pincode && " - "}
                      {selectedOrder.address?.state}
                    </p>
                  )}

                {(selectedOrder.merchant_address || selectedOrder.merchant_city || selectedOrder.merchant_state || selectedOrder.merchant_pincode) && (
                  <div className="mt-3">
                    <p className="text-xs text-gray-500">Merchant Address</p>
                    {typeof selectedOrder.merchant_address === "object" ? (
                      <p className="text-sm sm:text-base">
                        {selectedOrder.merchant_address.address}
                        {selectedOrder.merchant_address.city ? `, ${selectedOrder.merchant_address.city}` : ""}
                        {selectedOrder.merchant_address.state ? `, ${selectedOrder.merchant_address.state}` : ""}
                        {selectedOrder.merchant_address.pincode ? ` - ${selectedOrder.merchant_address.pincode}` : ""}
                      </p>
                    ) : (
                      <p className="text-sm sm:text-base">
                        {selectedOrder.merchant_address}
                        {selectedOrder.merchant_city ? `, ${selectedOrder.merchant_city}` : ""}
                        {selectedOrder.merchant_state ? `, ${selectedOrder.merchant_state}` : ""}
                        {selectedOrder.merchant_pincode ? ` - ${selectedOrder.merchant_pincode}` : ""}
                      </p>
                    )}
                  </div>
                )}

              </div>
            )}

            {/* ================= ACTION BUTTONS ================= */}
            <div className="border-t pt-4 flex flex-col sm:flex-row gap-3 sm:gap-4">
              <button
                onClick={() => setInvoicePreview(toInvoiceData(selectedOrder))}
                className="flex-1 px-4 sm:px-6 py-2 text-sm sm:text-base rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-medium flex items-center justify-center gap-2"
              >
                <Download size={17} /> View / Download Invoice
              </button>

              <button
                onClick={() => sendBillOnWhatsApp(selectedOrder)}
                className="flex-1 px-4 sm:px-6 py-2 text-sm sm:text-base rounded-lg bg-green-600 text-white hover:bg-green-700 font-medium flex items-center justify-center gap-2"
              >
                <MessageCircle size={17} /> Send on WhatsApp
              </button>
            </div>

            {/* <div className="border-t pt-4 flex flex-col sm:flex-row gap-3 sm:gap-4">
 <button
 onClick={() => handleStatusUpdate(selectedOrder)}
 disabled={
 !(
 selectedOrder.payment_status === "pending" ||
 selectedOrder.payment_status === "success"
 )
 }
 className={`flex-1 px-4 sm:px-6 py-2 text-sm sm:text-base rounded transition font-medium
 ${
 selectedOrder.payment_status === "pending" ||
 selectedOrder.payment_status === "success"
 ? "bg-blue-600 text-white hover:bg-blue-700"
 : "bg-gray-300 text-gray-600 cursor-not-allowed"
 }
 `}
 >
 Mark {STATUS_FLOW[selectedOrder.order_status]}
 </button>

 <button
 disabled={
 selectedOrder.payment_status !== "success" ||
 selectedOrder.payment_status === "refunded"
 }
 onClick={() => {
 handleRefund(selectedOrder);
 setSelectedOrder(null);
 }}
 className={`flex-1 px-4 sm:px-6 py-2 text-sm sm:text-base rounded transition font-medium
 ${
 selectedOrder.payment_status !== "success" ||
 selectedOrder.payment_status === "refunded"
 ? "bg-gray-300 text-gray-600 cursor-not-allowed"
 : "bg-red-600 text-white hover:bg-red-700"
 }
 `}
 >
 Refund Payment
 </button>
 </div> */}

          </div>
        </div>
      )}

      <POSInvoice invoice={invoicePreview} onClose={() => setInvoicePreview(null)} />

    </div>
  );
};


export default OrdersList;
