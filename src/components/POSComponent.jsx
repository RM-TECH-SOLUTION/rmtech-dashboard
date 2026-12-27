import React, { useState, useEffect, useRef } from "react";
import { Search, Trash2 } from "lucide-react";
import POSInvoice, { amountToWords } from "./POSInvoice";
import { useDispatch, useSelector } from "react-redux";
import {
  getLoyaltySettings,
  fetchCMSData
} from "../redux/actions/cmsActions";



export default function POSComponent() {

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const token = localStorage.getItem("token");
  const dispatch = useDispatch();
  const merchantData = user.merchantData;
  const loyaltySettings = useSelector((state) => state.cms.loyaltySettings || []);
  const cmsData = useSelector((state) => state.cms.data || []);
  const [coupons, setCoupons] = useState([]);
  const barcodeRef = React.useRef();
  const scanLock = useRef(false);
  const scanTimeout = useRef(null);
  const [allProducts, setAllProducts] = useState([]);
  const lastScannedRef = useRef("");

  const billLogoConfig = cmsData.find(
    (item) => item.modelSlug === "billLogo"
  );
  const merchantLogo =
    merchantData?.store_logo ||
    merchantData?.storeLogo ||
    merchantData?.type_logo ||
    merchantData?.typeLogo ||
    "";
  const logo = merchantLogo || billLogoConfig?.cms?.logo?.fieldValue || "";
  const merchantName = billLogoConfig?.cms?.merchantName?.fieldValue;

  console.log("Logo:hhh", logo);
  console.log("Merchant Name:hhh", merchantName);

  const [selectedCategory, setSelectedCategory] = useState(null);
  const [search, setSearch] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerGst, setCustomerGst] = useState("");
  const [customerImei, setCustomerImei] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [customerCity, setCustomerCity] = useState("");
  const [customerState, setCustomerState] = useState("");
  const [customerStateCode, setCustomerStateCode] = useState("");
  const [customerPincode, setCustomerPincode] = useState("");
  const [gstRate, setGstRate] = useState(0);
  const [invoiceType, setInvoiceType] = useState("non-gst");

  const posStoreType = String(
    merchantData?.storeType ||
    merchantData?.store_type ||
    merchantData?.businessType ||
    merchantData?.storeCategory ||
    merchantData?.type ||
    ""
  ).trim();
  const posMerchantName = String(merchantData?.name || merchantData?.merchantName || "");
  const isMobileStore = /(mobile|electronics|computer)/i.test(
    `${posStoreType} ${posMerchantName}`
  );

  const [cart, setCart] = useState([]);
  const [selectedVariants, setSelectedVariants] = useState({});

  const [showCheckout, setShowCheckout] = useState(false);
  const [showOrderConfirmation, setShowOrderConfirmation] = useState(false);
  const [isConfirmingOrder, setIsConfirmingOrder] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [discount, setDiscount] = useState(0);
  const [lastOrder, setLastOrder] = useState(null);
  const [barcodeInput, setBarcodeInput] = useState("");

  console.log(allProducts, "selectedVariantsselectedVariants");


  /* ================= FETCH CATALOG ================= */

  useEffect(() => {
    dispatch(fetchCMSData(token));
    fetchCatalogModels();
    fetchCoupons();
    dispatch(getLoyaltySettings(token))
    fetchAllItems()

  }, []);

  const fetchCoupons = async () => {
    try {

      const res = await fetch(
        `https://api.rmtechsolution.com/get_coupons?merchantId=${token}`
      );

      const data = await res.json();

      if (data.success) {
        setCoupons(data.data || []);
      }

    } catch (err) {
      console.log("Coupon fetch error", err);
    }
  };
  const fetchAllItems = async () => {
    try {
      const res = await fetch(
        `https://api.rmtechsolution.com/getAllCatalogueItems?merchantId=${token}`
      );

      const data = await res.json();

      setAllProducts(data?.data || []);
    } catch (err) {
      console.log("All items error", err);
    }
  };

  const fetchCatalogModels = async () => {

    try {

      const res = await fetch(
        `https://api.rmtechsolution.com/getCatalogueModels?merchantId=${token}`
      );

      const data = await res.json();

      setCategories(data?.data || []);

      if (data?.data?.length > 0) {
        setSelectedCategory(data.data[0]);
        loadItems(data.data[0].id);
      }

    } catch (err) {
      console.log("Catalog error", err);
    }

  };

  /* ================= FETCH ITEMS ================= */

  const loadItems = async (catalogId) => {

    try {

      const res = await fetch(
        `https://api.rmtechsolution.com/getCatalogueItems?catalogueModelId=${catalogId}&merchantId=${token}`
      );

      const data = await res.json();

      setProducts(data?.data || []);

    } catch (err) {
      console.log("Items error", err);
    }

  };

  /* ================= ADD TO CART ================= */

const addToCart = (product, variantFromScan = null) => {

  const selected =
    variantFromScan ||
    selectedVariants[product.id] ||
    product.variants?.[0];

  const variantId = selected?.id || "default";
  const variantName = selected?.variant_name || "";
  const price = Number(selected?.price || product.price || 0);
  const itemImei = String(
    selected?.imei || selected?.imei_number || product?.imei || product?.imei_number || ""
  ).trim();
  const itemMargin = Number(
    selected?.margin_price ?? selected?.marginPrice ?? selected?.profit_margin ??
    product?.margin_price ?? product?.marginPrice ?? product?.profit_margin ?? 0
  ) || 0;

  const exist = cart.find(
    (item) =>
      item.id === product.id &&
      item.variantId === variantId
  );

  if (exist) {
    setCart(
      cart.map((item) =>
        item.id === product.id &&
        item.variantId === variantId
          ? { ...item, qty: item.qty + 1, imei: itemImei || item.imei, marginPrice: itemMargin }
          : item
      )
    );
  } else {
    setCart([
      ...cart,
      {
        id: product.id,
        variantId,
        name: product.name,
        brand: String(product?.brand || "").trim(),
        model: String(product?.model || product?.model_name || product?.modelName || "").trim(),
        hsn: String(product?.hsn || product?.hsn_code || product?.hsnCode || "").trim(),
        variant: variantName,
        price,
        qty: 1,
        imei: itemImei,
        marginPrice: itemMargin,
        margin_price: itemMargin,
      },
    ]);
  }
};
  /* ================= UPDATE QTY ================= */

  const updateQty = (id, variantId, type) => {

    const updated = cart
      .map((item) => {

        if (item.id === id && item.variantId === variantId) {

          const qty =
            type === "inc" ? item.qty + 1 : item.qty - 1;

          return { ...item, qty };

        }

        return item;

      })
      .filter((i) => i.qty > 0);

    setCart(updated);

  };

  /* ================= REMOVE ITEM ================= */

  const removeItem = (id, variantId) => {
    setCart(
      cart.filter(
        (item) =>
          !(item.id === id && item.variantId === variantId)
      )
    );
  };
  /* ================= TOTAL ================= */

  const total = cart.reduce((sum, i) => sum + i.qty * i.price, 0);
  const discountedTotal = total - discount;

  const normalizedCustomerGst = customerGst.trim().toUpperCase();
  const merchantGst = String(
    merchantData?.gst || merchantData?.gst_number || merchantData?.gstNumber || ""
  ).trim().toUpperCase();
  const isGstInvoice = invoiceType === "gst";
  const effectiveGstRate = isGstInvoice ? Number(gstRate) : 0;
  const merchantStateCode = String(
    merchantData?.state_code ||
    merchantData?.stateCode ||
    merchantData?.gst_state_code ||
    merchantData?.gstStateCode ||
    (/^\d{2}/.test(merchantGst) ? merchantGst.slice(0, 2) : "")
  ).trim();
  const resolvedCustomerStateCode = String(
    customerStateCode || (normalizedCustomerGst.length >= 2 ? normalizedCustomerGst.slice(0, 2) : "")
  ).trim();
  const isInterState = isGstInvoice && (
    merchantStateCode && resolvedCustomerStateCode
      ? merchantStateCode !== resolvedCustomerStateCode
      : Boolean(customerState && merchantData?.state && customerState.trim().toLowerCase() !== String(merchantData.state).trim().toLowerCase())
  );
  const cgstRate = isGstInvoice && !isInterState ? effectiveGstRate / 2 : 0;
  const sgstRate = isGstInvoice && !isInterState ? effectiveGstRate / 2 : 0;
  const igstRate = isInterState ? effectiveGstRate : 0;
  const taxableAmount = Number(discountedTotal.toFixed(2));
  const cgstAmount = isGstInvoice && !isInterState
    ? Number((taxableAmount * cgstRate / 100).toFixed(2))
    : 0;
  const sgstAmount = isGstInvoice && !isInterState
    ? Number((taxableAmount * sgstRate / 100).toFixed(2))
    : 0;
  const igstAmount = isInterState
    ? Number((taxableAmount * igstRate / 100).toFixed(2))
    : 0;
  const gstAmount = Number((cgstAmount + sgstAmount + igstAmount).toFixed(2));
  const finalTotal = Number((taxableAmount + gstAmount).toFixed(2));
  const roundedTotal = Math.round(finalTotal);
  const roundOff = Number((roundedTotal - finalTotal).toFixed(2));

  const merchantAddress = String(
    merchantData?.address || merchantData?.merchantAddress || ""
  ).trim();
  const merchantCity = String(
    merchantData?.city || merchantData?.merchantCity || ""
  ).trim();
  const merchantState = String(
    merchantData?.state ||
    merchantData?.business_state ||
    merchantData?.businessState ||
    merchantData?.merchantState ||
    merchantData?.state_name ||
    merchantData?.stateName ||
    merchantData?.gst_state ||
    merchantData?.gstState ||
    ""
  ).trim();
  const merchantPincode = String(
    merchantData?.pincode || merchantData?.pin_code || merchantData?.postalCode || ""
  ).trim();

  const cartImei = cart.find((item) => String(item.imei || "").trim())?.imei || "";
  const showImeiField = isMobileStore || Boolean(cartImei);

  const spendAmount = Number(loyaltySettings?.spend_amount || 0);
  const rewardPoints = Number(loyaltySettings?.reward_points || 0);

  let earnedPoints = 0;

  if (spendAmount > 0) {
    earnedPoints = Math.floor((finalTotal / spendAmount) * rewardPoints);
  }

  console.log(earnedPoints, "earnedPointsjjjj", loyaltySettings);

  /* ================= COUPON ================= */

  const applyCoupon = () => {

    const coupon = coupons.find(
      (c) => c.code.toLowerCase() === couponCode.toLowerCase()
    );

    if (!coupon) {
      alert("Invalid Coupon");
      setDiscount(0);
      return;
    }

    if (Number(total) < Number(coupon.minOrder)) {
      alert(`Minimum order ₹${coupon.minOrder} required`);
      return;
    }

    let discountAmount = 0;

    if (coupon.type === "percentage") {
      discountAmount = (total * Number(coupon.value)) / 100;
    }

    if (coupon.type === "flat") {
      discountAmount = Number(coupon.value);
    }

    setDiscount(discountAmount);

  };

  const createOrder = async () => {

  try {

    console.log(cart, "cartcartcart")

    const items = cart.map((item) => {
      const lineGross = Number((item.qty * item.price).toFixed(2));
      const lineDiscount = total > 0 ? Number((discount * lineGross / total).toFixed(2)) : 0;
      const lineTaxable = Number((lineGross - lineDiscount).toFixed(2));
      const lineCgst = isGstInvoice && !isInterState ? Number((lineTaxable * cgstRate / 100).toFixed(2)) : 0;
      const lineSgst = isGstInvoice && !isInterState ? Number((lineTaxable * sgstRate / 100).toFixed(2)) : 0;
      const lineIgst = isInterState ? Number((lineTaxable * igstRate / 100).toFixed(2)) : 0;

      return {
        item_id: item.id,
        item_name: item.name,
        brand: item.brand || "",
        model: item.model || "",
        model_name: item.model || "",
        variant_name: item.variant,
        variantId: item.variantId || "default",
        imei: item.imei || "",
        hsn: item.hsn || "",
        margin_price: item.marginPrice || item.margin_price || 0,
        marginPrice: item.marginPrice || item.margin_price || 0,
        profit_margin: item.marginPrice || item.margin_price || 0,
        price: item.price,
        quantity: item.qty,
        discount: lineDiscount,
        taxable_amount: lineTaxable,
        cgst_amount: lineCgst,
        sgst_amount: lineSgst,
        igst_amount: lineIgst,
        invoice_total: Number((lineTaxable + lineCgst + lineSgst + lineIgst).toFixed(2)),
        total: lineGross
      };
    });

    const payload = {
      merchant_id: merchantData?.merchant_id || merchantData?.merchantId || "",
      merchant_gst: merchantGst,
      merchantGst,
      merchant_gst_number: merchantGst,
      merchantGstNumber: merchantGst,
      user_id: 0,
      phone: customerPhone || "POS",
      customer_name: customerName.trim() || "",
      customerName: customerName.trim() || "",
      customer_gst: normalizedCustomerGst,
      customerGst: normalizedCustomerGst,
      customer_address: customerAddress.trim(),
      customerAddress: customerAddress.trim(),
      customer_city: customerCity.trim(),
      customerCity: customerCity.trim(),
      customer_state: customerState.trim(),
      customerState: customerState.trim(),
      customer_pincode: customerPincode.trim(),
      customerPincode: customerPincode.trim(),
      merchant_address: merchantAddress,
      merchantAddress,
      merchant_city: merchantCity,
      merchantCity,
      merchant_state: merchantState,
      merchantState,
      merchant_state_code: merchantStateCode,
      merchantStateCode,
      merchant_pincode: merchantPincode,
      merchantPincode,
      imei: showImeiField ? customerImei.trim() || "" : "",
      customerImei: showImeiField ? customerImei.trim() || "" : "",
      items,
      invoice_type: invoiceType,
      invoiceType,
      amount: Number(roundedTotal),
      taxable_amount: taxableAmount,
      taxableAmount,
      gst_applicable: isGstInvoice,
      gstApplicable: isGstInvoice,
      gst_rate: effectiveGstRate,
      gstRate: effectiveGstRate,
      tax_mode: isGstInvoice ? (isInterState ? "igst" : "cgst_sgst") : "none",
      taxMode: isGstInvoice ? (isInterState ? "igst" : "cgst_sgst") : "none",
      gst_amount: gstAmount,
      gstAmount,
      cgst_rate: cgstRate,
      cgstRate,
      cgst_amount: cgstAmount,
      cgstAmount,
      sgst_rate: sgstRate,
      sgstRate,
      sgst_amount: sgstAmount,
      sgstAmount,
      igst_rate: igstRate,
      igstRate,
      igst_amount: igstAmount,
      igstAmount,
      round_off: roundOff,
      roundOff,
      place_of_supply: isGstInvoice ? customerState : "",
      placeOfSupply: isGstInvoice ? customerState : "",
      customer_state_code: isGstInvoice ? resolvedCustomerStateCode : "",
      customerStateCode: isGstInvoice ? resolvedCustomerStateCode : "",
      orderType: `offline[${paymentMethod}]`,
      couponDiscount: discount || 0,
      pointsDiscount: 0,
      earnedPoints: earnedPoints || 0,
      address: JSON.stringify({
        source: "POS",
        counter: "Dashboard POS",
        customer_name: customerName.trim() || "",
        customer_gst: normalizedCustomerGst,
        phone: customerPhone || "",
        address: customerAddress.trim(),
        city: customerCity.trim(),
        state: customerState.trim(),
        state_code: resolvedCustomerStateCode,
        pincode: customerPincode.trim(),
        imei: showImeiField ? (customerImei.trim() || "") : "",
        invoice_type: invoiceType,
        gst_applicable: isGstInvoice,
        gst_rate: effectiveGstRate,
        gst_amount: gstAmount,
        taxable_amount: taxableAmount,
        tax_mode: isGstInvoice ? (isInterState ? "igst" : "cgst_sgst") : "none",
        cgst_rate: cgstRate,
        cgst_amount: cgstAmount,
        sgst_rate: sgstRate,
        sgst_amount: sgstAmount,
        igst_rate: igstRate,
        igst_amount: igstAmount,
        round_off: roundOff,
        place_of_supply: isGstInvoice ? customerState : "",
        merchant_address: {
          address: merchantAddress,
          city: merchantCity,
          state: merchantState,
          state_code: merchantStateCode,
          pincode: merchantPincode
        }
      })
    };

    console.log("POS PAYLOAD:", payload);

    const res = await fetch(
      "https://api.rmtechsolution.com/create_pos_order.php",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    const text = await res.text();
    console.log("RAW RESPONSE:", text);

    const data = JSON.parse(text);
    console.log("PARSED RESPONSE:", data);

    if (!data.success) {
      alert("Order failed");
      return;
    }

    const invoiceItems = items.map((item) => ({
      ...item,
      taxable: item.taxable_amount,
      cgst: item.cgst_amount,
      sgst: item.sgst_amount,
      igst: item.igst_amount,
      total: item.invoice_total,
    }));

    const orderData = {
      type: invoiceType,
      number: String(data.order_id || data.orderId || data.data?.order_id || data.data?.id || `POS-${Date.now()}`),
      date: data.created_at || new Date().toLocaleDateString("en-IN"),
      shop: {
        name: merchantName || merchantData?.name || merchantData?.merchantName || "Mobile Shop",
        logo,
        address: [merchantAddress, merchantCity, merchantState, merchantPincode].filter(Boolean).join(", "),
        phone: merchantData?.phone || merchantData?.phone_number || "",
        email: merchantData?.email || merchantData?.email_address || "",
        gstin: merchantGst,
        state: merchantState,
        stateCode: merchantStateCode,
      },
      customer: {
        name: customerName.trim(),
        phone: customerPhone.trim(),
        address: [customerAddress.trim(), customerCity.trim(), customerState.trim(), customerPincode.trim()].filter(Boolean).join(", "),
        gstin: normalizedCustomerGst,
      },
      supply: {
        state: customerState.trim(),
        stateCode: resolvedCustomerStateCode,
      },
      taxMode: isGstInvoice ? (isInterState ? "igst" : "cgst_sgst") : "none",
      items: invoiceItems,
      subtotal: total,
      discount,
      taxableAmount,
      gstAmount,
      gstRate: effectiveGstRate,
      cgstRate,
      sgstRate,
      igstRate,
      cgstAmount,
      sgstAmount,
      igstAmount,
      roundOff,
      grandTotal: roundedTotal,
      amountWords: amountToWords(roundedTotal),
      paymentMode: paymentMethod === "upi" ? "UPI" : paymentMethod === "card" ? "Card" : "Cash",
      terms: merchantData?.invoice_terms || merchantData?.invoiceTerms || "",
      taxAmount: gstAmount,
      merchantName: merchantName || merchantData?.name || "Mobile Shop",
      logo,
      total,
      finalTotal: roundedTotal,
      paymentMethod,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerGst: normalizedCustomerGst,
      customerImei: showImeiField ? customerImei.trim() : "",
      merchantGst,
      merchantAddress,
      customerAddress: customerAddress.trim(),
      customerCity: customerCity.trim(),
      customerState: customerState.trim(),
      customerPincode: customerPincode.trim(),
    };

    console.log(orderData,"orderDatahghggjkhiu");
    
    setLastOrder(orderData);

    setCart([]);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerGst("");
    setCustomerImei("");
    setCustomerAddress("");
    setCustomerCity("");
    setCustomerState("");
    setCustomerStateCode("");
    setCustomerPincode("");
    setGstRate(0);
    setShowCheckout(false);

    // 🔥 NEW: Thermal Print
    setTimeout(async () => {
      try {
        const billText = `
${orderData.merchantName}
------------------------

${orderData.items.map(i =>
  `${i.item_name}${i.model ? ` (${i.model})` : ""} x${i.quantity}  ₹${i.price}`
).join("\n")}

------------------------
Subtotal: ₹${orderData.total}
Discount: ₹${orderData.discount}
${orderData.type === "gst" ? `${orderData.customerGst ? `Customer GSTIN: ${orderData.customerGst}\n` : ""}${orderData.taxMode === "igst" ? `IGST (${orderData.igstRate}%): ₹${orderData.igstAmount}\n` : `CGST (${orderData.cgstRate}%): ₹${orderData.cgstAmount}\nSGST (${orderData.sgstRate}%): ₹${orderData.sgstAmount}\n`}` : ""}
${orderData.customerName ? `Customer: ${orderData.customerName}\n` : ""}${orderData.customerPhone ? `Phone: ${orderData.customerPhone}\n` : ""}${orderData.customerAddress ? `Address: ${orderData.customerAddress}\n` : ""}${orderData.customerCity ? `City: ${orderData.customerCity}\n` : ""}${orderData.customerState ? `State: ${orderData.customerState}\n` : ""}${orderData.customerPincode ? `Pincode: ${orderData.customerPincode}\n` : ""}${orderData.customerImei ? `IMEI: ${orderData.customerImei}\n` : ""}
TOTAL: ₹${orderData.finalTotal}

Payment: ${orderData.paymentMethod}

Thank you!
`;

await fetch("http://localhost:5000/print", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ ...orderData, billText }),
});
      } catch (err) {
        console.error("Print error:", err);
      }

      fetchCatalogModels();
    }, 300);

  } catch (err) {
    console.error("POS ERROR:", err);
    alert("POS Order Error");
  }

};

  const openCheckout = () => {
    if (cart.length === 0) {
      alert("Cart empty");
      return;
    }

    const firstImei = cart.find((item) => String(item.imei || "").trim())?.imei;
    if (firstImei) setCustomerImei(String(firstImei).trim());
    setShowCheckout(true);
  };

  const handleCheckout = () => {

    if (cart.length === 0) {
      alert("Cart empty");
      return;
    }

    if (!customerPhone.trim()) {
      alert("Customer number is mandatory");
      return;
    }

    if (isGstInvoice && effectiveGstRate <= 0) {
      alert("Please select the GST percentage");
      return;
    }

    if (isGstInvoice && !merchantGst) {
      alert("Add the shop GSTIN in merchant details before creating a GST invoice");
      return;
    }

    if (isGstInvoice && !merchantState && !merchantStateCode) {
      alert("Add the shop state or GST state code in merchant details before creating a GST invoice");
      return;
    }

    if (!customerAddress.trim() || !customerCity.trim() || !customerState.trim() || !customerPincode.trim()) {
      alert("Customer address, city, state and pincode are mandatory");
      return;
    }

    setShowOrderConfirmation(true);

  };

  const confirmOrder = async () => {
    if (isConfirmingOrder) return;
    setIsConfirmingOrder(true);
    await createOrder();
    setIsConfirmingOrder(false);
    setShowOrderConfirmation(false);
  };

  useEffect(() => {
    const handleClick = (e) => {
      // ❌ don't focus if clicking input/select/button
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "SELECT" ||
        e.target.tagName === "BUTTON" ||
        e.target.closest("input, select, button")
      ) {
        return;
      }

      barcodeRef.current?.focus();
    };

    document.addEventListener("click", handleClick);

    return () => {
      document.removeEventListener("click", handleClick);
    };
  }, []);

const handleBarcodeScan = (code) => {
  if (!code) return;

  if (lastScannedRef.current === code) return;

  lastScannedRef.current = code;

  setTimeout(() => {
    lastScannedRef.current = "";
  }, 500);

  let foundProduct = null;
  let foundVariant = null;

  for (const product of allProducts) {
    if (product.barcode === code) {
      foundProduct = product;
      break;
    }

    const variant = product.variants?.find(
      (v) => v.barcode === code
    );

    if (variant) {
      foundProduct = product;
      foundVariant = variant;
      break;
    }
  }

  if (!foundProduct) {
    alert("Product not found");
    return;
  }

  // STOCK CHECK
  if (foundVariant) {
    if (Number(foundVariant.stock || 0) <= 0) {
      alert("Variant out of stock");
      return;
    }
  } else {
    if (Number(foundProduct.stock || 0) <= 0) {
      alert("Product out of stock");
      return;
    }
  }

  // CATEGORY SWITCH
  const category = categories.find(
    (c) => c.id === foundProduct.catalogue_model_id
  );

  if (category) {
    setSelectedCategory(category);
    loadItems(category.id);
  }

  // SET SELECTED VARIANT
  if (foundVariant) {
    setSelectedVariants((prev) => ({
      ...prev,
      [foundProduct.id]: foundVariant,
    }));
  }

  // 🔥 IMPORTANT FIX
  addToCart(foundProduct, foundVariant);

  playBeep();
};

  const playBeep = () => {
    const audio = new Audio("https://actions.google.com/sounds/v1/cartoon/wood_plank_flicks.ogg");
    audio.play();
  };

  /* ================= FILTER ================= */

  const filteredProducts = products.filter((p) =>
    p.name?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-4">

      {/* HEADER */}

      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold">Point of Sale (POS)</h1>
        <p className="text-gray-600">
          Manage orders and generate bills quickly
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">

        {/* CATALOG */}

        <div className="md:col-span-2 bg-white rounded-xl shadow p-4">

          <h2 className="font-bold mb-3">Catalog</h2>

          {categories.map((cat) => (

            <button
              key={cat.id}
              onClick={() => {
                setSelectedCategory(cat);
                loadItems(cat.id);
              }}
              className={`w-full text-left px-3 py-2 rounded-lg mb-2 ${selectedCategory?.id === cat.id
                ? "bg-blue-600 text-white"
                : "bg-gray-100"
                }`}
            >
              {cat.name}
            </button>

          ))}

        </div>

        {/* PRODUCTS */}

        <div className="md:col-span-7">

          <div className="mb-4 relative">
            <Search className="absolute left-3 top-3 text-gray-400" size={18} />
            <input
              className="w-full border rounded-lg p-2 pl-10"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

            {filteredProducts.map((product) => {

              const selected =
                selectedVariants[product.id] || product.variants?.[0];

              const price = selected?.price || product.price;
              const stock =
                product.variants?.length > 0
                  ? selected?.stock ?? 0
                  : product.stock ?? 0;

              const image =
                product.images?.[0] || product.image?.[0];

              return (

                <div
                  key={product.id}
                  className="bg-white rounded-xl shadow p-4 flex flex-col"
                >

                  {image && (
                    <img
                      src={image}
                      alt={product.name}
                      className="h-24 object-cover rounded mb-3"
                    />
                  )}

                  <h3 className="font-semibold">{product.name}</h3>
                  <p className="text-sm text-gray-500">
                    Stock: {stock}
                  </p>

                  {product.variants?.length > 0 && (

                    <select
                      className="border rounded mt-2 p-1 text-sm"
                      value={selectedVariants[product.id]?.id || product.variants?.[0]?.id}
                      onChange={(e) => {

                        const variant = product.variants.find(
                          (v) => v.id.toString() === e.target.value
                        );

                        setSelectedVariants((prev) => ({
                          ...prev,
                          [product.id]: variant,
                        }));

                      }}
                    >
                      {product.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.variant_name} - ₹{v.price}
                        </option>
                      ))}
                    </select>

                  )}

                  <p className="font-bold text-blue-600 mt-2">
                    ₹{price}
                  </p>

                  <button
                    onClick={() => addToCart(product)}
                    disabled={stock <= 0}
                    className={`w-full mt-3 py-2 rounded-xl text-white ${stock <= 0
                      ? "bg-gray-400 cursor-not-allowed"
                      : "bg-gradient-to-r from-blue-600 to-purple-600"
                      }`}
                  >
                    {stock <= 0 ? "Out of Stock" : "Add"}
                  </button>

                </div>

              );

            })}

          </div>

        </div>

        {/* CART */}


        <div className="md:col-span-3 bg-white rounded-xl shadow p-4">
          <div className="mb-4">
            <input
              ref={barcodeRef}
              autoFocus
              value={barcodeInput}
              onChange={(e) => {
                setBarcodeInput(e.target.value);
              }}

              onKeyDown={(e) => {
                if (e.key === "Enter") {

                  if (scanLock.current) return; // 🚫 block duplicate

                  scanLock.current = true;

                  const code = barcodeInput.trim();

                  if (code) {
                    handleBarcodeScan(code);
                  }

                  setBarcodeInput("");

                  setTimeout(() => {
                    scanLock.current = false; // ✅ unlock after delay
                    barcodeRef.current?.focus();
                  }, 300);
                }
              }}
              placeholder="Scan barcode..."
              className="w-full border p-3 rounded-lg text-lg"
            />
          </div>

          <h2 className="font-bold border-b pb-3">Cart</h2>

          <div className="space-y-3 mt-3 max-h-[350px] overflow-auto">

            {cart.map((item) => (

              <div
                key={`${item.id}-${item.variantId}`}
                className="flex justify-between items-center border-b pb-2"
              >

                <div>
                  <p className="font-semibold">{item.name}</p>
                  {item.model && <p className="text-xs text-gray-500">Model: {item.model}</p>}
                  <p className="text-sm text-gray-500">
                    {item.variant} • ₹{item.price}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-2">

                  <div className="flex gap-2">

                    <button
                      onClick={() =>
                        updateQty(item.id, item.variantId, "dec")
                      }
                      className="w-7 h-7 bg-gray-200 rounded"
                    >
                      -
                    </button>

                    <span>{item.qty}</span>

                    <button
                      onClick={() =>
                        updateQty(item.id, item.variantId, "inc")
                      }
                      className="w-7 h-7 bg-gray-200 rounded"
                    >
                      +
                    </button>

                  </div>

                  <Trash2
                    onClick={() =>
                      removeItem(item.id, item.variantId)
                    }
                    size={16}
                    className="text-red-500 cursor-pointer"
                  />

                </div>

              </div>

            ))}

          </div>

          <div className="border-t pt-4">

            <div className="flex justify-between font-bold text-lg">
              <span>Total</span>
              <span>₹{total}</span>
            </div>

            <button
              onClick={openCheckout}
              className="w-full mt-4 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white"
            >
              Checkout
            </button>

          </div>

        </div>

      </div>

      {/* CHECKOUT POPUP */}

      {showCheckout && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 p-4">

          <div className="bg-white w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl shadow-lg p-6">

            <h2 className="text-xl font-bold mb-4">Checkout</h2>

            <div className="mb-4">
              <label className="block text-sm font-semibold mb-2">Invoice Type</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setInvoiceType("non-gst")}
                  className={`border rounded-lg px-4 py-3 text-sm font-semibold ${invoiceType === "non-gst" ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-700"}`}
                >
                  Non-GST Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceType("gst")}
                  className={`border rounded-lg px-4 py-3 text-sm font-semibold ${invoiceType === "gst" ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-700"}`}
                >
                  GST Tax Invoice
                </button>
              </div>
            </div>

            <div className="mb-4 border-b pb-3 space-y-2">
              <h3 className="font-semibold text-sm">Items</h3>
              {cart.map((item) => (
                <div key={`${item.id}-${item.variantId}-checkout`} className="flex justify-between gap-3 text-sm">
                  <span>
                    {item.name}
                    {item.brand ? ` · ${item.brand}` : ""}
                    {item.model ? ` · ${item.model}` : ""}
                    {item.variant ? ` · ${item.variant}` : ""}
                    {item.imei ? ` · IMEI ${item.imei}` : ""}
                    {` × ${item.qty}`}
                  </span>
                  <span className="whitespace-nowrap">₹{(item.qty * item.price).toFixed(2)}</span>
                </div>
              ))}
            </div>

            {/* Customer Details */}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <input
                type="text"
                placeholder="Customer Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full border rounded-lg p-2"
              />

              <input
                type="tel"
                required
                placeholder="Customer Number *"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full border rounded-lg p-2"
              />

              {isGstInvoice && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:col-span-2">
                    <input
                      type="text"
                      placeholder="Customer GSTIN (optional for B2C)"
                      value={customerGst}
                      onChange={(e) => setCustomerGst(e.target.value.toUpperCase())}
                      className="w-full border rounded-lg p-2"
                    />
                    <select
                      value={gstRate}
                      onChange={(e) => setGstRate(Number(e.target.value))}
                      className="w-full border rounded-lg p-2 bg-white"
                      aria-label="GST percentage"
                    >
                      <option value={0}>Select GST %</option>
                      <option value={2}>GST 2%</option>
                      <option value={4}>GST 4%</option>
                      <option value={5}>GST 5%</option>
                      <option value={9}>GST 9%</option>
                      <option value={12}>GST 12%</option>
                      <option value={18}>GST 18%</option>
                      <option value={28}>GST 28%</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="Customer State Code (optional if GSTIN entered)"
                    value={customerStateCode}
                    onChange={(e) => setCustomerStateCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
                    className="w-full border rounded-lg p-2 sm:col-span-2"
                  />
                </>
              )}

              {showImeiField && (
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Mobile IMEI Number"
                  value={customerImei}
                  onChange={(e) => setCustomerImei(e.target.value.replace(/[^0-9]/g, ""))}
                  className="w-full border rounded-lg p-2"
                />
              )}

              <input
                type="text"
                required
                placeholder="Customer Address *"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                className="w-full border rounded-lg p-2 sm:col-span-2"
              />

              <input
                type="text"
                required
                placeholder="City *"
                value={customerCity}
                onChange={(e) => setCustomerCity(e.target.value)}
                className="w-full border rounded-lg p-2"
              />

              <input
                type="text"
                required
                placeholder="State *"
                value={customerState}
                onChange={(e) => setCustomerState(e.target.value)}
                className="w-full border rounded-lg p-2"
              />

              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="Pincode *"
                value={customerPincode}
                onChange={(e) => setCustomerPincode(e.target.value.replace(/[^0-9]/g, ""))}
                className="w-full border rounded-lg p-2"
              />
            </div>

            {/* Coupon */}

            <div className="flex gap-2 mb-2">

              <input
                type="text"
                placeholder="Coupon Code"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                className="flex-1 border rounded-lg p-2"
              />

              <button
                onClick={applyCoupon}
                className="px-4 bg-green-600 text-white rounded-lg"
              >
                Redeem
              </button>

            </div>

            {/* Suggested Coupons */}

            <div className="flex flex-wrap gap-2 mb-4">

              {coupons.map((c) => (

                <button
                  key={c.code}
                  onClick={() => setCouponCode(c.code)}
                  className="px-3 py-1 bg-gray-100 rounded-lg text-sm hover:bg-blue-600 hover:text-white"
                >
                  {c.code}
                </button>

              ))}

            </div>

            {/* Bill Summary */}

            <div className="border-t pt-3 space-y-2">

              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>₹{total}</span>
              </div>

              {discount > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>Discount</span>
                  <span>-₹{discount}</span>
                </div>
              )}

              {isGstInvoice && (
                <>
                  <div className="flex justify-between">
                    <span>Taxable Amount</span>
                    <span>₹{taxableAmount}</span>
                  </div>
                  {isInterState ? (
                    <div className="flex justify-between">
                      <span>IGST ({igstRate}%)</span>
                      <span>₹{igstAmount}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between"><span>CGST ({cgstRate}%)</span><span>₹{cgstAmount}</span></div>
                      <div className="flex justify-between"><span>SGST ({sgstRate}%)</span><span>₹{sgstAmount}</span></div>
                    </>
                  )}
                  <div className="flex justify-between"><span>Total Tax</span><span>₹{gstAmount}</span></div>
                  <div className="flex justify-between"><span>Round Off</span><span>₹{roundOff.toFixed(2)}</span></div>
                </>
              )}

              <div className="flex justify-between font-bold text-lg">
                <span>Total</span>
                <span>₹{roundedTotal.toFixed(2)}</span>
              </div>

            </div>

            {/* Payment Method */}

            <div className="flex gap-4 mt-4">

              <button
                onClick={() => setPaymentMethod("cash")}
                className={`px-4 py-2 border rounded ${paymentMethod === "cash" ? "bg-blue-600 text-white" : ""
                  }`}
              >
                Cash
              </button>

              {[["upi", "UPI"], ["card", "Card"]].map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setPaymentMethod(value)}
                  className={`px-4 py-2 border rounded ${paymentMethod === value ? "bg-blue-600 text-white" : ""}`}
                >
                  {label}
                </button>
              ))}

            </div>

            {/* Buttons */}

            <div className="flex gap-3 mt-6">

              <button
                onClick={() => setShowCheckout(false)}
                className="flex-1 py-2 border rounded-lg"
              >
                Cancel
              </button>

              <button
                onClick={handleCheckout}
                className="flex-1 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg"
              >
                Print Bill
              </button>

            </div>

          </div>

        </div>
      )}

      {showOrderConfirmation && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-pos-order-title"
            className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl"
          >
            <h2 id="confirm-pos-order-title" className="text-lg font-bold text-slate-900">
              Confirm Order
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Review the bill details before creating and printing this order.
            </p>

            <dl className="mt-4 space-y-2 border-y py-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Invoice</dt>
                <dd className="font-medium">{isGstInvoice ? "GST Tax Invoice" : "Non-GST Invoice"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Customer</dt>
                <dd className="font-medium text-right">{customerName.trim() || "Walk-in Customer"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Mobile</dt>
                <dd className="font-medium">{customerPhone}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Items</dt>
                <dd className="font-medium">{cart.reduce((count, item) => count + Number(item.qty || 0), 0)}</dd>
              </div>
              {isGstInvoice && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Tax</dt>
                  <dd className="font-medium">
                    {isInterState ? `IGST ${igstRate}%` : `CGST ${cgstRate}% + SGST ${sgstRate}%`}
                    {` · ₹${gstAmount.toFixed(2)}`}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4 pt-1 text-base">
                <dt className="font-semibold">Grand Total</dt>
                <dd className="font-bold">₹{roundedTotal.toFixed(2)}</dd>
              </div>
            </dl>

            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setShowOrderConfirmation(false)}
                disabled={isConfirmingOrder}
                className="flex-1 rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
              >
                Back to Checkout
              </button>
              <button
                type="button"
                onClick={confirmOrder}
                disabled={isConfirmingOrder}
                className="flex-1 rounded-md bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {isConfirmingOrder ? "Processing…" : "Confirm & Print"}
              </button>
            </div>
          </div>
        </div>
      )}

      <POSInvoice invoice={lastOrder} onClose={() => setLastOrder(null)} />
    </div>
  );
}