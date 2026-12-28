import { useState, useEffect } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import api from "../../../../api/axios";
import { getErrorMessage } from "../../../../utils/getErrorMessage";
import {
  FaIndianRupeeSign,
  FaFilePdf,
  FaFileExcel,
  FaFileCsv,
  FaTags,
  FaRotateLeft,
} from "react-icons/fa6";
import { FaShoppingCart, FaChartLine, FaBoxOpen } from "react-icons/fa";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const formatINR = (value) =>
  `₹${(Number(value) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatPdfINR = (value) =>
  `Rs. ${(Number(value) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatISTDateTime = (dateValue) => {
  if (!dateValue) return "";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
};

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

const escapeCsvValue = (val) => {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const StatsCard = ({
  title,
  value,
  subtitle,
  trendPct,
  icon,
  color,
  isCurrency = false,
}) => {
  useGSAP(() => {
    gsap.fromTo(
      ".stats-card",
      { y: 20, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, stagger: 0.08 },
    );
  }, []);

  const colorClasses = {
    purple: "bg-purple-100 text-purple-600",
    pink: "bg-pink-100 text-pink-600",
    blue: "bg-blue-100 text-blue-600",
    green: "bg-green-100 text-green-600",
    amber: "bg-amber-100 text-amber-600",
    red: "bg-red-100 text-red-600",
  };

  return (
    <div className="stats-card bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-5 flex items-center gap-3 md:gap-4 transition-all hover:shadow-md">
      <div
        className={`p-2 md:p-3 rounded-lg ${
          colorClasses[color] || "bg-gray-100 text-gray-600"
        } text-[clamp(1.15rem,1.8vw,1.6rem)] shrink-0`}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-gray-500 text-[clamp(0.65rem,0.9vw,0.78rem)] font-semibold uppercase tracking-wider truncate mb-0.5">
          {title}
        </p>
        <h3 className="text-[clamp(1.05rem,1.4vw,1.4rem)] font-bold text-gray-800 whitespace-nowrap leading-tight">
          {isCurrency ? formatINR(value) : value}
        </h3>
        {(subtitle || trendPct !== undefined) && (
          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
            {trendPct !== undefined && (
              <span
                className={`font-semibold px-1.5 py-0.5 rounded ${
                  trendPct >= 0
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {trendPct >= 0 ? "+" : ""}
                {trendPct}%
              </span>
            )}
            {subtitle && (
              <span className="text-gray-400 truncate">{subtitle}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const row = payload[0]?.payload;
    return (
      <div className="bg-white border border-gray-100 p-3 rounded-lg shadow-lg text-xs space-y-1">
        <p className="text-gray-700 font-semibold border-b border-gray-100 pb-1">
          {label}
        </p>
        {payload.map((entry, index) => (
          <p key={index} className="font-bold" style={{ color: entry.color }}>
            {entry.name}:{" "}
            {entry.name.includes("Revenue") || entry.name.includes("Sales")
              ? formatINR(entry.value)
              : entry.value}
          </p>
        ))}
        {row && row.type && (
          <p className="text-gray-500">Type: {row.type}</p>
        )}
        {row && typeof row.revenue === "number" && (
          <p className="text-gray-600">Net Revenue: {formatINR(row.revenue)}</p>
        )}
        {row && typeof row.dailyOrders === "number" && (
          <>
            <p className="text-gray-500">Active Orders: {row.dailyOrders}</p>
            {row.grossSales > 0 && (
              <p className="text-gray-500">
                Gross: {formatINR(row.grossSales)}
              </p>
            )}
            {row.discounts > 0 && (
              <p className="text-amber-600">
                Discounts: -{formatINR(row.discounts)}
              </p>
            )}
            {row.refunds > 0 && (
              <p className="text-red-600">
                Refunds: -{formatINR(row.refunds)}
              </p>
            )}
          </>
        )}
      </div>
    );
  }
  return null;
};

const fetchSalesReport = async ({ queryKey }) => {
  const [_, { startDate, endDate, interval }] = queryKey;
  const params = new URLSearchParams();
  if (startDate) params.append("startDate", startDate);
  if (endDate) params.append("endDate", endDate);
  if (interval) params.append("interval", interval);

  const { data } = await api.get(`/admin/sales-report?${params.toString()}`);
  return data;
};

const fetchSalesInsights = async (reportData) => {
  const { data } = await api.post("/admin/sales-insights", reportData);
  return data.insights;
};

const SalesReport = () => {
  const [dateRange, setDateRange] = useState({ startDate: "", endDate: "" });
  const [interval, setInterval] = useState("daily");

  const {
    data,
    isLoading: loading,
    isError,
    error: reportError,
  } = useQuery({
    queryKey: ["salesReport", { ...dateRange, interval }],
    queryFn: fetchSalesReport,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  const queryClient = useQueryClient();

  useEffect(() => {
    const baseURL = import.meta.env.VITE_API_URL;
    const eventSource = new EventSource(`${baseURL}/admin/sales-updates`, {
      withCredentials: true,
    });

    eventSource.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === "NEW_ORDER" || message.type === "STATUS_UPDATE") {
          queryClient.invalidateQueries({ queryKey: ["salesReport"] });
        }
      } catch (err) {
        console.error("Failed to parse live sales update:", err);
      }
    };

    eventSource.onerror = () => {
      console.warn("Live sales update stream disconnected.");
    };

    return () => {
      eventSource.close();
    };
  }, [queryClient]);

  const getPeriodMeta = () => {
    const start = data?.meta?.startDate || dateRange.startDate || "N/A";
    const end = data?.meta?.endDate || dateRange.endDate || "N/A";
    const tz = data?.meta?.timezone || "Asia/Kolkata";
    const fileSlug = `${start}_to_${end}`.replace(/[^a-zA-Z0-9_-]/g, "_");
    return {
      start,
      end,
      tz,
      label: `${start} to ${end} (${tz})`,
      fileSlug,
    };
  };

  const handleDownloadPDF = () => {
    if (!data) return;
    const {
      stats,
      salesOverTime = [],
      topProducts = [],
      topCategories = [],
      paymentMethodBreakdown = [],
      couponStats = [],
      orderStatusStats = [],
      comparison = {},
    } = data;
    const period = getPeriodMeta();
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageHeight = doc.internal.pageSize.getHeight();
    const pageWidth = doc.internal.pageSize.getWidth();

    const ensureSpace = (currentY, neededHeight = 30) => {
      if (currentY + neededHeight > pageHeight - 16) {
        doc.addPage();
        return 18;
      }
      return currentY;
    };

    const drawSectionTitle = (title, y, color = [30, 41, 59]) => {
      const safeY = ensureSpace(y, 26);
      doc.setFontSize(12);
      doc.setTextColor(...color);
      doc.text(title, 14, safeY);
      return safeY + 4;
    };

    // Header
    doc.setFontSize(20);
    doc.setTextColor(30, 41, 59);
    doc.text("NexGen PC Builder", 14, 18);

    doc.setFontSize(13);
    doc.setTextColor(99, 102, 241);
    doc.text("Sales & Financial Reconciliation Report", 14, 26);

    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Period: ${period.label}`, 14, 33);
    doc.text(
      `Interval: ${interval.charAt(0).toUpperCase() + interval.slice(1)}  |  Generated: ${formatISTDateTime(data.meta?.generatedAt || new Date())} IST`,
      14,
      38,
    );

    // 1. Financial Reconciliation Waterfall
    let y = drawSectionTitle("Financial Reconciliation Summary", 48);
    autoTable(doc, {
      startY: y,
      head: [["Line Item", "Amount (INR)"]],
      body: [
        ["Gross Sales (Pre-discount, Non-cancelled)", formatPdfINR(stats.grossSales)],
        ["Less: Product / Offer Discounts", `- ${formatPdfINR(stats.productDiscount)}`],
        ["Less: Coupon Discounts", `- ${formatPdfINR(stats.couponDiscount)}`],
        ["Less: Returns & Refunds", `- ${formatPdfINR(stats.totalRefundedAmount)}`],
        ["Net Product Sales", formatPdfINR(stats.netProductSales)],
        ["Add: Shipping Charges", formatPdfINR(stats.shippingCharges)],
        ["Add: Tax / GST", formatPdfINR(stats.taxAmount)],
        ["Total Net Revenue (Collected)", formatPdfINR(stats.netRevenue)],
      ],
      theme: "grid",
      headStyles: { fillColor: [79, 70, 229], fontSize: 9 },
      styles: { fontSize: 9, cellPadding: 2.5 },
      columnStyles: {
        0: { cellWidth: 115 },
        1: { halign: "right" },
      },
      didParseCell: (hookData) => {
        if (
          hookData.section === "body" &&
          (hookData.row.index === 4 || hookData.row.index === 7)
        ) {
          hookData.cell.styles.fontStyle = "bold";
          hookData.cell.styles.fillColor =
            hookData.row.index === 7 ? [238, 242, 255] : [248, 250, 252];
        }
      },
    });

    // 2. Key Performance Indicators
    y = drawSectionTitle("Key Performance Indicators", doc.lastAutoTable.finalY + 10);
    autoTable(doc, {
      startY: y,
      head: [["Metric", "Value", "Metric", "Value"]],
      body: [
        [
          "Active Paid Orders",
          String(stats.totalOrders ?? 0),
          "Total Orders (All Statuses)",
          String(stats.totalAllOrders ?? 0),
        ],
        [
          "Total Paid Orders",
          String(stats.totalPaidOrders ?? 0),
          "Unique Customers",
          String(stats.uniqueCustomers ?? 0),
        ],
        [
          "Avg. Order Value (Net)",
          formatPdfINR(stats.avgOrderValue),
          "Avg. Items / Order",
          String(stats.avgItemsPerOrder ?? 0),
        ],
        [
          "Products Sold (Kept)",
          String(stats.totalProductsSold ?? 0),
          "Net Revenue vs Prev Period",
          `${comparison.revenueChangePct >= 0 ? "+" : ""}${comparison.revenueChangePct ?? 0}%`,
        ],
        [
          "Refunded Orders / Rate",
          `${stats.totalRefundedOrders ?? 0} (${stats.returnRate ?? 0}%)`,
          "Cancelled Orders / Rate",
          `${stats.cancelledOrders ?? 0} (${stats.cancellationRate ?? 0}%)`,
        ],
        [
          "Refunded Amount",
          formatPdfINR(stats.totalRefundedAmount),
          "Cancelled Order Value",
          formatPdfINR(stats.cancelledAmount),
        ],
      ],
      theme: "striped",
      headStyles: { fillColor: [51, 65, 85], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 2.2 },
    });

    // 3. Payment Method Breakdown
    y = drawSectionTitle("Payment Method Breakdown", doc.lastAutoTable.finalY + 10);
    autoTable(doc, {
      startY: y,
      head: [["Method", "Total Orders", "Paid", "Unpaid", "Collected (INR)", "Pending (INR)"]],
      body: [
        ...paymentMethodBreakdown.map((p) => [
          p.method,
          p.totalOrders,
          p.paidOrders,
          p.unpaidOrders,
          formatPdfINR(p.collectedRevenue),
          formatPdfINR(p.pendingAmount),
        ]),
        [
          "TOTAL",
          paymentMethodBreakdown.reduce((s, p) => s + p.totalOrders, 0),
          paymentMethodBreakdown.reduce((s, p) => s + p.paidOrders, 0),
          paymentMethodBreakdown.reduce((s, p) => s + p.unpaidOrders, 0),
          formatPdfINR(
            paymentMethodBreakdown.reduce((s, p) => s + p.collectedRevenue, 0),
          ),
          formatPdfINR(
            paymentMethodBreakdown.reduce((s, p) => s + p.pendingAmount, 0),
          ),
        ],
      ],
      theme: "grid",
      headStyles: { fillColor: [16, 185, 129], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 2.2 },
      didParseCell: (hookData) => {
        if (
          hookData.section === "body" &&
          hookData.row.index === paymentMethodBreakdown.length
        ) {
          hookData.cell.styles.fontStyle = "bold";
          hookData.cell.styles.fillColor = [236, 253, 245];
        }
      },
    });

    // 4. Order Status Distribution
    y = drawSectionTitle("Order Status Distribution (All Orders)", doc.lastAutoTable.finalY + 10);
    autoTable(doc, {
      startY: y,
      head: [["Order Status", "Order Count", "Share (%)"]],
      body: [
        ...orderStatusStats.map((s) => [
          s._id,
          s.count,
          stats.totalAllOrders > 0
            ? `${((s.count / stats.totalAllOrders) * 100).toFixed(1)}%`
            : "0.0%",
        ]),
        ["TOTAL", stats.totalAllOrders ?? 0, "100.0%"],
      ],
      theme: "striped",
      headStyles: { fillColor: [59, 130, 246], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 2.2 },
    });

    // 5. Sales Trend Breakdown
    y = drawSectionTitle("Sales Over Time Breakdown", doc.lastAutoTable.finalY + 10);
    autoTable(doc, {
      startY: y,
      head: [["Period", "Orders", "Gross", "Discounts", "Refunds", "Ship+Tax", "Net Revenue"]],
      body: [
        ...salesOverTime.map((item) => [
          item._id,
          item.dailyOrders,
          formatPdfINR(item.grossSales),
          formatPdfINR(item.discounts),
          formatPdfINR(item.refunds),
          formatPdfINR((item.shipping || 0) + (item.tax || 0)),
          formatPdfINR(item.dailyRevenue),
        ]),
        [
          "TOTAL",
          salesOverTime.reduce((s, i) => s + i.dailyOrders, 0),
          formatPdfINR(salesOverTime.reduce((s, i) => s + (i.grossSales || 0), 0)),
          formatPdfINR(salesOverTime.reduce((s, i) => s + (i.discounts || 0), 0)),
          formatPdfINR(salesOverTime.reduce((s, i) => s + (i.refunds || 0), 0)),
          formatPdfINR(
            salesOverTime.reduce((s, i) => s + (i.shipping || 0) + (i.tax || 0), 0),
          ),
          formatPdfINR(salesOverTime.reduce((s, i) => s + i.dailyRevenue, 0)),
        ],
      ],
      theme: "grid",
      headStyles: { fillColor: [139, 92, 246], fontSize: 7.5 },
      styles: { fontSize: 7.5, cellPadding: 1.8 },
      didParseCell: (hookData) => {
        if (
          hookData.section === "body" &&
          hookData.row.index === salesOverTime.length
        ) {
          hookData.cell.styles.fontStyle = "bold";
          hookData.cell.styles.fillColor = [245, 243, 255];
        }
      },
    });

    // 6. Top Selling Products & Builds
    y = drawSectionTitle("Top Selling Products & Builds", doc.lastAutoTable.finalY + 10);
    autoTable(doc, {
      startY: y,
      head: [["Product / Build", "Type", "Qty Sold", "Net Revenue (INR)"]],
      body: topProducts.length
        ? [
            ...topProducts.map((item) => [
              item.name,
              item.type || "Catalog Product",
              item.totalSold,
              formatPdfINR(item.revenue),
            ]),
            [
              "TOTAL (Top 10 Shown)",
              "",
              topProducts.reduce((s, p) => s + p.totalSold, 0),
              formatPdfINR(topProducts.reduce((s, p) => s + p.revenue, 0)),
            ],
          ]
        : [["No sales in selected period", "", 0, formatPdfINR(0)]],
      theme: "striped",
      headStyles: { fillColor: [236, 72, 153], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 2.2 },
    });

    // 7. Top Categories & Builds
    y = drawSectionTitle("Top Categories & Build Types", doc.lastAutoTable.finalY + 10);
    autoTable(doc, {
      startY: y,
      head: [["Category", "Qty Sold", "Net Revenue (INR)"]],
      body: topCategories.length
        ? topCategories.map((c) => [c._id, c.totalSold, formatPdfINR(c.revenue)])
        : [["No category sales", 0, formatPdfINR(0)]],
      theme: "striped",
      headStyles: { fillColor: [14, 165, 233], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 2.2 },
    });

    // 8. Coupon Performance (if used)
    if (couponStats.length > 0) {
      y = drawSectionTitle("Coupon Performance", doc.lastAutoTable.finalY + 10);
      autoTable(doc, {
        startY: y,
        head: [["Coupon Code", "Uses", "Total Discount (INR)", "Net Order Revenue (INR)"]],
        body: couponStats.map((c) => [
          c.code,
          c.usageCount,
          formatPdfINR(c.totalDiscount),
          formatPdfINR(c.orderRevenue),
        ]),
        theme: "grid",
        headStyles: { fillColor: [245, 158, 11], fontSize: 8.5 },
        styles: { fontSize: 8.5, cellPadding: 2.2 },
      });
    }

    // Footer with page numbers
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `NexGen PC Builder — Confidential Sales Report  |  Page ${i} of ${totalPages}`,
        pageWidth / 2,
        pageHeight - 8,
        { align: "center" },
      );
    }

    doc.save(`NexGen_Sales_Report_${period.fileSlug}.pdf`);
  };

  const handleDownloadExcel = () => {
    if (!data) return;
    const {
      stats,
      salesOverTime = [],
      topProducts = [],
      topCategories = [],
      topComponents = [],
      productTypeBreakdown = [],
      paymentMethodBreakdown = [],
      couponStats = [],
      orderStatusStats = [],
      orders = [],
      comparison = {},
    } = data;
    const period = getPeriodMeta();
    const wb = XLSX.utils.book_new();

    const setSheetWidths = (ws, widths) => {
      ws["!cols"] = widths.map((wch) => ({ wch }));
    };

    const applyCurrencyFormat = (ws, colIndices, startRow = 1) => {
      const range = XLSX.utils.decode_range(ws["!ref"] || "A1");
      for (let r = startRow; r <= range.e.r; r++) {
        for (const c of colIndices) {
          const cellAddr = XLSX.utils.encode_cell({ r, c });
          if (ws[cellAddr] && typeof ws[cellAddr].v === "number") {
            ws[cellAddr].z = "#,##0.00";
          }
        }
      }
    };

    // 1. Summary & Reconciliation Sheet
    const summaryWs = XLSX.utils.json_to_sheet([
      { Metric: "Report Period", Value: `${period.start} to ${period.end}` },
      { Metric: "Interval", Value: interval },
      { Metric: "Timezone", Value: period.tz },
      { Metric: "Generated At (IST)", Value: formatISTDateTime(data.meta?.generatedAt || new Date()) },
      { Metric: "", Value: "" },
      { Metric: "FINANCIAL RECONCILIATION (INR)", Value: "" },
      { Metric: "Gross Sales (Pre-discount, Non-cancelled)", Value: round2(stats.grossSales) },
      { Metric: "Less: Product / Offer Discounts", Value: -round2(stats.productDiscount) },
      { Metric: "Less: Coupon Discounts", Value: -round2(stats.couponDiscount) },
      { Metric: "Less: Returns & Refunds", Value: -round2(stats.totalRefundedAmount) },
      { Metric: "Net Product Sales", Value: round2(stats.netProductSales) },
      { Metric: "Add: Shipping Charges", Value: round2(stats.shippingCharges) },
      { Metric: "Add: Tax / GST", Value: round2(stats.taxAmount) },
      { Metric: "Total Net Revenue (Collected)", Value: round2(stats.netRevenue) },
      { Metric: "", Value: "" },
      { Metric: "KEY PERFORMANCE INDICATORS", Value: "" },
      { Metric: "Total Orders (All Statuses)", Value: stats.totalAllOrders ?? 0 },
      { Metric: "Total Paid Orders", Value: stats.totalPaidOrders ?? 0 },
      { Metric: "Active Paid Orders (Kept Items)", Value: stats.totalOrders ?? 0 },
      { Metric: "Unique Customers", Value: stats.uniqueCustomers ?? 0 },
      { Metric: "Products Sold (Kept Qty)", Value: stats.totalProductsSold ?? 0 },
      { Metric: "Average Order Value (INR)", Value: round2(stats.avgOrderValue) },
      { Metric: "Average Items per Order", Value: round2(stats.avgItemsPerOrder) },
      { Metric: "Total Discounts Combined (INR)", Value: round2(stats.totalDiscount) },
      { Metric: "Total Refunded Orders", Value: stats.totalRefundedOrders ?? 0 },
      { Metric: "Return Rate (%)", Value: round2(stats.returnRate) },
      { Metric: "Cancelled Orders", Value: stats.cancelledOrders ?? 0 },
      { Metric: "Cancelled Amount (INR)", Value: round2(stats.cancelledAmount) },
      { Metric: "Cancellation Rate (%)", Value: round2(stats.cancellationRate) },
      { Metric: "", Value: "" },
      { Metric: "PERIOD-OVER-PERIOD COMPARISON", Value: "" },
      { Metric: "Previous Period Net Revenue (INR)", Value: round2(comparison.prevNetRevenue) },
      { Metric: "Net Revenue Change (%)", Value: round2(comparison.revenueChangePct) },
      { Metric: "Previous Period Active Paid Orders", Value: comparison.prevTotalOrders ?? 0 },
      { Metric: "Orders Change (%)", Value: round2(comparison.ordersChangePct) },
      { Metric: "Previous Period AOV (INR)", Value: round2(comparison.prevAvgOrderValue) },
      { Metric: "AOV Change (%)", Value: round2(comparison.aovChangePct) },
    ]);
    setSheetWidths(summaryWs, [42, 26]);
    XLSX.utils.book_append_sheet(wb, summaryWs, "Summary");

    // 2. Sales Trend Sheet (with TOTAL row)
    const salesRows = salesOverTime.map((item) => ({
      Period: item._id,
      "Active Orders": item.dailyOrders,
      "Gross Sales": round2(item.grossSales),
      Discounts: round2(item.discounts),
      Refunds: round2(item.refunds),
      Shipping: round2(item.shipping),
      "Tax / GST": round2(item.tax),
      "Net Revenue": round2(item.dailyRevenue),
    }));
    salesRows.push({
      Period: "TOTAL",
      "Active Orders": salesOverTime.reduce((s, i) => s + i.dailyOrders, 0),
      "Gross Sales": round2(salesOverTime.reduce((s, i) => s + (i.grossSales || 0), 0)),
      Discounts: round2(salesOverTime.reduce((s, i) => s + (i.discounts || 0), 0)),
      Refunds: round2(salesOverTime.reduce((s, i) => s + (i.refunds || 0), 0)),
      Shipping: round2(salesOverTime.reduce((s, i) => s + (i.shipping || 0), 0)),
      "Tax / GST": round2(salesOverTime.reduce((s, i) => s + (i.tax || 0), 0)),
      "Net Revenue": round2(salesOverTime.reduce((s, i) => s + i.dailyRevenue, 0)),
    });
    const salesWs = XLSX.utils.json_to_sheet(salesRows);
    setSheetWidths(salesWs, [14, 14, 15, 14, 14, 12, 12, 16]);
    applyCurrencyFormat(salesWs, [2, 3, 4, 5, 6, 7]);
    XLSX.utils.book_append_sheet(wb, salesWs, "Sales Trend");

    // 3. Transaction / Order-Level Detail Sheet
    const orderDetailRows = orders.map((o) => ({
      "Order ID": o.orderId,
      "Order Date (IST)": formatISTDateTime(o.createdAt),
      "Paid Date (IST)": formatISTDateTime(o.paidAt),
      Customer: o.customerName,
      Email: o.customerEmail,
      "Payment Method": o.paymentMethod,
      "Payment Status": o.isPaid ? "Paid" : "Unpaid",
      "Order Status": o.status,
      "Items Qty": o.itemsQty,
      "Kept Qty": o.keptQty,
      "Gross Amount": round2(o.grossAmount),
      "Product Discount": round2(o.productDiscount),
      "Coupon Code": o.couponCode,
      "Coupon Discount": round2(o.couponDiscount),
      Shipping: round2(o.shippingAmount),
      "Tax / GST": round2(o.taxAmount),
      "Refund Amount": round2(o.refundAmount),
      "Cancelled Amount": round2(o.cancelledAmount),
      "Net Revenue": round2(o.netAmount),
      "Order Total": round2(o.orderTotal),
      "Transaction ID": o.transactionId,
    }));
    const ordersWs = XLSX.utils.json_to_sheet(
      orderDetailRows.length
        ? orderDetailRows
        : [{ "Order ID": "No orders in selected period" }],
    );
    setSheetWidths(ordersWs, [
      18, 18, 18, 20, 26, 15, 14, 16, 10, 10, 14, 15, 14, 15, 12, 12, 14, 15,
      14, 14, 22,
    ]);
    if (orderDetailRows.length) {
      applyCurrencyFormat(ordersWs, [10, 11, 13, 14, 15, 16, 17, 18, 19]);
    }
    XLSX.utils.book_append_sheet(wb, ordersWs, "Orders Detail");

    // 4. Top Products & Builds Sheet
    const productsWs = XLSX.utils.json_to_sheet(
      topProducts.length
        ? topProducts.map((item) => ({
            Product: item.name,
            Type: item.type || "Catalog Product",
            "Units Sold": item.totalSold,
            "Gross Revenue": round2(item.grossRevenue),
            "Net Revenue": round2(item.revenue),
          }))
        : [{ Product: "No sales in selected period" }],
    );
    setSheetWidths(productsWs, [34, 18, 12, 15, 15]);
    if (topProducts.length) applyCurrencyFormat(productsWs, [3, 4]);
    XLSX.utils.book_append_sheet(wb, productsWs, "Top Products");

    // 5. Categories Sheet
    const categoriesWs = XLSX.utils.json_to_sheet(
      topCategories.length
        ? topCategories.map((c) => ({
            Category: c._id,
            "Units Sold": c.totalSold,
            "Net Revenue": round2(c.revenue),
          }))
        : [{ Category: "No sales in selected period" }],
    );
    setSheetWidths(categoriesWs, [26, 12, 16]);
    if (topCategories.length) applyCurrencyFormat(categoriesWs, [2]);
    XLSX.utils.book_append_sheet(wb, categoriesWs, "Categories");

    // 6. Product Types Sheet
    const typeWs = XLSX.utils.json_to_sheet(
      productTypeBreakdown.map((t) => ({
        "Product Type": t.type,
        "Units Sold": t.totalSold,
        "Net Revenue": round2(t.revenue),
        "Share (%)": round2(t.sharePct),
      })),
    );
    setSheetWidths(typeWs, [20, 12, 16, 12]);
    applyCurrencyFormat(typeWs, [2]);
    XLSX.utils.book_append_sheet(wb, typeWs, "Product Types");

    // 7. Top Components Sheet
    const componentsWs = XLSX.utils.json_to_sheet(
      topComponents.length
        ? topComponents.map((c) => ({
            Component: c._id,
            Category: c.category || "",
            "Units Sold": c.totalSold,
          }))
        : [{ Component: "No component data" }],
    );
    setSheetWidths(componentsWs, [34, 16, 12]);
    XLSX.utils.book_append_sheet(wb, componentsWs, "Top Components");

    // 8. Payment Methods Sheet
    const paymentWs = XLSX.utils.json_to_sheet(
      paymentMethodBreakdown.length
        ? paymentMethodBreakdown.map((p) => ({
            "Payment Method": p.method,
            "Total Orders": p.totalOrders,
            "Paid Orders": p.paidOrders,
            "Unpaid Orders": p.unpaidOrders,
            "Collected Revenue": round2(p.collectedRevenue),
            "Pending Amount": round2(p.pendingAmount),
          }))
        : [{ "Payment Method": "No orders in selected period" }],
    );
    setSheetWidths(paymentWs, [18, 13, 12, 14, 18, 16]);
    if (paymentMethodBreakdown.length) applyCurrencyFormat(paymentWs, [4, 5]);
    XLSX.utils.book_append_sheet(wb, paymentWs, "Payment Methods");

    // 9. Coupons Sheet
    const couponsWs = XLSX.utils.json_to_sheet(
      couponStats.length
        ? couponStats.map((c) => ({
            "Coupon Code": c.code,
            "Usage Count": c.usageCount,
            "Total Discount": round2(c.totalDiscount),
            "Net Order Revenue": round2(c.orderRevenue),
          }))
        : [{ "Coupon Code": "No coupons used in period" }],
    );
    setSheetWidths(couponsWs, [20, 14, 16, 18]);
    if (couponStats.length) applyCurrencyFormat(couponsWs, [2, 3]);
    XLSX.utils.book_append_sheet(wb, couponsWs, "Coupons");

    // 10. Order Statuses Sheet
    const statusWs = XLSX.utils.json_to_sheet(
      orderStatusStats.map((item) => ({
        Status: item._id,
        Count: item.count,
        "Share (%)":
          stats.totalAllOrders > 0
            ? round2((item.count / stats.totalAllOrders) * 100)
            : 0,
      })),
    );
    setSheetWidths(statusWs, [22, 10, 12]);
    XLSX.utils.book_append_sheet(wb, statusWs, "Order Statuses");

    const excelBuffer = XLSX.write(wb, {
      bookType: "xlsx",
      type: "array",
    });
    const blob = new Blob([excelBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    saveAs(blob, `NexGen_Sales_Report_${period.fileSlug}.xlsx`);
  };

  const handleDownloadCSV = () => {
    if (!data) return;
    const { orders = [] } = data;
    const period = getPeriodMeta();
    const headers = [
      "Order ID",
      "Order Date (IST)",
      "Paid Date (IST)",
      "Customer",
      "Email",
      "Payment Method",
      "Payment Status",
      "Order Status",
      "Items Qty",
      "Kept Qty",
      "Gross Amount (INR)",
      "Product Discount (INR)",
      "Coupon Code",
      "Coupon Discount (INR)",
      "Shipping (INR)",
      "Tax/GST (INR)",
      "Refund Amount (INR)",
      "Cancelled Amount (INR)",
      "Net Revenue (INR)",
      "Order Total (INR)",
      "Transaction ID",
    ];

    const rows = orders.map((o) =>
      [
        o.orderId,
        formatISTDateTime(o.createdAt),
        formatISTDateTime(o.paidAt),
        o.customerName,
        o.customerEmail,
        o.paymentMethod,
        o.isPaid ? "Paid" : "Unpaid",
        o.status,
        o.itemsQty,
        o.keptQty,
        round2(o.grossAmount).toFixed(2),
        round2(o.productDiscount).toFixed(2),
        o.couponCode,
        round2(o.couponDiscount).toFixed(2),
        round2(o.shippingAmount).toFixed(2),
        round2(o.taxAmount).toFixed(2),
        round2(o.refundAmount).toFixed(2),
        round2(o.cancelledAmount).toFixed(2),
        round2(o.netAmount).toFixed(2),
        round2(o.orderTotal).toFixed(2),
        o.transactionId,
      ]
        .map(escapeCsvValue)
        .join(","),
    );

    // UTF-8 BOM ensures Excel/Sheets detect encoding properly
    const csvContent = "\uFEFF" + [headers.map(escapeCsvValue).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    saveAs(blob, `NexGen_Orders_Report_${period.fileSlug}.csv`);
  };

  const {
    data: insights,
    isLoading: insightsLoading,
    isFetching: insightsFetching,
    isError: insightsError,
    refetch: refetchInsights,
  } = useQuery({
    queryKey: ["salesInsights", data],
    queryFn: () => fetchSalesInsights(data),
    enabled: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  useGSAP(() => {
    if (!loading && data) {
      gsap.fromTo(
        ".chart-container",
        { y: 30, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7, stagger: 0.12, ease: "power3.out" },
      );
    }
  }, [loading, data]);

  if (loading)
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-600"></div>
      </div>
    );

  if (isError || !data)
    return (
      <div className="text-red-600 bg-red-50 border border-red-200 rounded-xl p-6 text-center mt-20 max-w-lg mx-auto">
        {getErrorMessage(
          reportError,
          "Failed to load sales report. Please try refreshing the page.",
        )}
      </div>
    );

  const {
    stats,
    salesOverTime = [],
    topProducts = [],
    topCategories = [],
    topComponents = [],
    paymentMethodBreakdown = [],
    couponStats = [],
    orderStatusStats = [],
    comparison = {},
  } = data;

  const STATUS_COLORS = {
    Pending: "#f59e0b",
    Processing: "#3b82f6",
    Shipped: "#8b5cf6",
    "Out for Delivery": "#a855f7",
    Delivered: "#10b981",
    Cancelled: "#ef4444",
    "Return Requested": "#f97316",
    "Return Approved": "#06b6d4",
    "Return Rejected": "#94a3b8",
  };

  const COLORS = ["#8b5cf6", "#ec4899", "#3b82f6", "#10b981", "#f59e0b"];

  const getChartSubtitle = () => {
    if (data.meta?.startDate && data.meta?.endDate) {
      return `(${data.meta.startDate} to ${data.meta.endDate} · IST)`;
    }
    return `(${interval})`;
  };

  return (
    <div className="animate-fade-up font-sans">
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-6 md:mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-1 md:mb-2">
            Sales Intelligence
          </h1>
          <p className="text-gray-500 text-[clamp(0.75rem,1.5vw,1rem)]">
            Reconciled financial analytics {getChartSubtitle()}
          </p>
        </div>

        <div className="w-full xl:w-auto flex flex-wrap gap-2 md:gap-3 items-center">
          <select
            value={interval}
            onChange={(e) => setInterval(e.target.value)}
            className="flex-1 sm:flex-none p-2 border rounded-lg text-sm bg-white"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>

          <div className="flex items-center gap-2 bg-white p-1 border rounded-lg overflow-x-auto max-w-full">
            <input
              type="date"
              value={dateRange.startDate}
              onChange={(e) =>
                setDateRange({ ...dateRange, startDate: e.target.value })
              }
              className="text-sm p-1 outline-none w-28 sm:w-auto"
            />
            <span className="text-gray-400">-</span>
            <input
              type="date"
              value={dateRange.endDate}
              onChange={(e) =>
                setDateRange({ ...dateRange, endDate: e.target.value })
              }
              className="text-sm p-1 outline-none w-28 sm:w-auto"
            />
          </div>

          <button
            onClick={handleDownloadPDF}
            className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors flex items-center gap-1.5 text-sm font-medium"
            title="Download PDF"
          >
            <FaFilePdf />
            <span className="hidden sm:inline">PDF</span>
          </button>
          <button
            onClick={handleDownloadExcel}
            className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition-colors flex items-center gap-1.5 text-sm font-medium"
            title="Download Excel"
          >
            <FaFileExcel />
            <span className="hidden sm:inline">Excel</span>
          </button>
          <button
            onClick={handleDownloadCSV}
            className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors flex items-center gap-1.5 text-sm font-medium"
            title="Download Orders CSV"
          >
            <FaFileCsv />
            <span className="hidden sm:inline">CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4 mb-6 md:mb-8">
        <StatsCard
          title="Net Revenue"
          value={stats.netRevenue}
          isCurrency
          trendPct={comparison.revenueChangePct}
          subtitle="vs prev"
          icon={<FaIndianRupeeSign />}
          color="purple"
        />
        <StatsCard
          title="Paid Orders"
          value={stats.totalOrders}
          trendPct={comparison.ordersChangePct}
          subtitle={`of ${stats.totalAllOrders} all`}
          icon={<FaShoppingCart />}
          color="pink"
        />
        <StatsCard
          title="Avg Order Value"
          value={stats.avgOrderValue}
          isCurrency
          trendPct={comparison.aovChangePct}
          subtitle={`${stats.avgItemsPerOrder} items/ord`}
          icon={<FaChartLine />}
          color="blue"
        />
        <StatsCard
          title="Products Sold"
          value={stats.totalProductsSold}
          subtitle={`${stats.uniqueCustomers} customers`}
          icon={<FaBoxOpen />}
          color="green"
        />
        <StatsCard
          title="Total Discounts"
          value={stats.totalDiscount}
          isCurrency
          subtitle={`Coupon: ${formatINR(stats.couponDiscount)}`}
          icon={<FaTags />}
          color="amber"
        />
        <StatsCard
          title="Refunds"
          value={stats.totalRefundedAmount}
          isCurrency
          subtitle={`${stats.totalRefundedOrders} ord (${stats.returnRate}%)`}
          icon={<FaRotateLeft />}
          color="red"
        />
      </div>

      {/* Financial Reconciliation Waterfall */}
      <div className="chart-container bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-6 mb-6 md:mb-8">
        <h2 className="text-[clamp(1rem,1.5vw,1.2rem)] font-bold text-gray-800 mb-4 flex items-center gap-2">
          <span className="w-1 h-6 bg-indigo-500 rounded-full"></span>
          Revenue Reconciliation Waterfall
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3 text-sm">
          <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
            <p className="text-xs text-gray-500">Gross Sales</p>
            <p className="font-bold text-gray-900 mt-1">{formatINR(stats.grossSales)}</p>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-100">
            <p className="text-xs text-amber-700">− Offer Disc</p>
            <p className="font-bold text-amber-800 mt-1">{formatINR(stats.productDiscount)}</p>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-100">
            <p className="text-xs text-amber-700">− Coupon Disc</p>
            <p className="font-bold text-amber-800 mt-1">{formatINR(stats.couponDiscount)}</p>
          </div>
          <div className="p-3 rounded-lg bg-red-50 border border-red-100">
            <p className="text-xs text-red-700">− Refunds</p>
            <p className="font-bold text-red-800 mt-1">{formatINR(stats.totalRefundedAmount)}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-100 border border-slate-200">
            <p className="text-xs text-slate-600">= Net Product</p>
            <p className="font-bold text-slate-900 mt-1">{formatINR(stats.netProductSales)}</p>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
            <p className="text-xs text-emerald-700">+ Shipping</p>
            <p className="font-bold text-emerald-800 mt-1">{formatINR(stats.shippingCharges)}</p>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
            <p className="text-xs text-emerald-700">+ Tax / GST</p>
            <p className="font-bold text-emerald-800 mt-1">{formatINR(stats.taxAmount)}</p>
          </div>
          <div className="p-3 rounded-lg bg-indigo-600 text-white">
            <p className="text-xs text-indigo-100">= Net Revenue</p>
            <p className="font-bold mt-1">{formatINR(stats.netRevenue)}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-500">
          <span>
            Cancelled Orders: <strong className="text-gray-800">{stats.cancelledOrders}</strong> ({stats.cancellationRate}%) — Value:{" "}
            <strong className="text-gray-800">{formatINR(stats.cancelledAmount)}</strong>
          </span>
          <span>
            Unique Customers: <strong className="text-gray-800">{stats.uniqueCustomers}</strong>
          </span>
          <span>
            Prev Period Net Revenue: <strong className="text-gray-800">{formatINR(comparison.prevNetRevenue)}</strong>
          </span>
        </div>
      </div>

      {/* Main Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8 mb-6 md:mb-8">
        <div className="chart-container lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-6">
          <h2 className="text-[clamp(1rem,1.5vw,1.25rem)] font-bold text-gray-800 mb-4 md:mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-purple-500 rounded-full"></span>
            Net Revenue Trend {getChartSubtitle()}
          </h2>
          <div className="h-[300px] md:h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={salesOverTime}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#f1f5f9"
                  vertical={false}
                />
                <XAxis
                  dataKey="_id"
                  stroke="#94a3b8"
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  dy={10}
                />
                <YAxis
                  stroke="#94a3b8"
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) =>
                    value >= 1000 ? `₹${(value / 1000).toFixed(0)}k` : `₹${value}`
                  }
                  dx={-6}
                />
                <Tooltip
                  content={<CustomTooltip />}
                  cursor={{ stroke: "#e2e8f0" }}
                />
                <Area
                  type="monotone"
                  dataKey="dailyRevenue"
                  name="Net Revenue"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorRevenue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="chart-container bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-6">
          <h2 className="text-[clamp(1rem,1.5vw,1.25rem)] font-bold text-gray-800 mb-4 md:mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-pink-500 rounded-full"></span>
            Top Products & Builds
          </h2>
          {topProducts.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-20">
              No product sales in this period.
            </p>
          ) : (
            <div
              style={{
                height: `${Math.max(300, topProducts.length * 42)}px`,
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topProducts}
                  layout="vertical"
                  margin={{ left: 0, right: 10 }}
                  barSize={14}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#f1f5f9"
                    horizontal={true}
                    vertical={false}
                  />
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={100}
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "#f8fafc" }}
                    content={<CustomTooltip />}
                  />
                  <Bar
                    dataKey="totalSold"
                    name="Units Sold"
                    radius={[0, 4, 4, 0]}
                  >
                    {topProducts.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Payment Methods & Categories / Components */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8 mb-6 md:mb-8">
        <div className="chart-container bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-6">
          <h2 className="text-[clamp(1rem,1.4vw,1.15rem)] font-bold text-gray-800 mb-4 flex items-center gap-2">
            <span className="w-1 h-5 bg-emerald-500 rounded-full"></span>
            Payment Methods
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-gray-500 border-b border-gray-100">
                  <th className="py-2">Method</th>
                  <th className="py-2 text-right">Paid / All</th>
                  <th className="py-2 text-right">Collected</th>
                  <th className="py-2 text-right">Pending</th>
                </tr>
              </thead>
              <tbody>
                {paymentMethodBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-gray-400">
                      No orders
                    </td>
                  </tr>
                ) : (
                  paymentMethodBreakdown.map((p) => (
                    <tr key={p.method} className="border-b border-gray-50">
                      <td className="py-2.5 font-medium text-gray-800">
                        {p.method}
                      </td>
                      <td className="py-2.5 text-right text-gray-600">
                        {p.paidOrders}/{p.totalOrders}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-emerald-700">
                        {formatINR(p.collectedRevenue)}
                      </td>
                      <td className="py-2.5 text-right text-amber-600">
                        {formatINR(p.pendingAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="chart-container bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-6">
          <h2 className="text-[clamp(1rem,1.4vw,1.15rem)] font-bold text-gray-800 mb-4 flex items-center gap-2">
            <span className="w-1 h-5 bg-sky-500 rounded-full"></span>
            Top Categories & Builds
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-gray-500 border-b border-gray-100">
                  <th className="py-2">Category</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Net Revenue</th>
                </tr>
              </thead>
              <tbody>
                {topCategories.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-gray-400">
                      No category sales
                    </td>
                  </tr>
                ) : (
                  topCategories.map((c) => (
                    <tr key={c._id} className="border-b border-gray-50">
                      <td className="py-2.5 font-medium text-gray-800">
                        {c._id}
                      </td>
                      <td className="py-2.5 text-right text-gray-600">
                        {c.totalSold}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-gray-900">
                        {formatINR(c.revenue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="chart-container bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-6">
          <h2 className="text-[clamp(1rem,1.4vw,1.15rem)] font-bold text-gray-800 mb-4 flex items-center gap-2">
            <span className="w-1 h-5 bg-amber-500 rounded-full"></span>
            {couponStats.length > 0 ? "Coupon Performance" : "Top Components"}
          </h2>
          <div className="overflow-x-auto">
            {couponStats.length > 0 ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-gray-500 border-b border-gray-100">
                    <th className="py-2">Code</th>
                    <th className="py-2 text-right">Uses</th>
                    <th className="py-2 text-right">Discount</th>
                    <th className="py-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {couponStats.map((c) => (
                    <tr key={c.code} className="border-b border-gray-50">
                      <td className="py-2.5 font-semibold text-indigo-700">
                        {c.code}
                      </td>
                      <td className="py-2.5 text-right text-gray-600">
                        {c.usageCount}
                      </td>
                      <td className="py-2.5 text-right text-amber-700">
                        {formatINR(c.totalDiscount)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-gray-900">
                        {formatINR(c.orderRevenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-gray-500 border-b border-gray-100">
                    <th className="py-2">Component</th>
                    <th className="py-2 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {topComponents.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="py-6 text-center text-gray-400">
                        No component sales
                      </td>
                    </tr>
                  ) : (
                    topComponents.slice(0, 6).map((c) => (
                      <tr key={c._id} className="border-b border-gray-50">
                        <td className="py-2 font-medium text-gray-800 truncate max-w-[180px]">
                          {c._id}
                        </td>
                        <td className="py-2 text-right text-gray-600">
                          {c.totalSold}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Order Status Distribution & AI Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
        <div className="chart-container bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-6">
          <h2 className="text-[clamp(1rem,1.5vw,1.25rem)] font-bold text-gray-800 mb-4 md:mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-blue-500 rounded-full"></span>
            Order Status Distribution (All Orders)
          </h2>
          {orderStatusStats.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-20">
              No orders in this period.
            </p>
          ) : (
            <div className="h-[400px] md:h-[350px] flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={orderStatusStats}
                    cx="50%"
                    cy="45%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="count"
                    nameKey="_id"
                    stroke="#fff"
                    strokeWidth={2}
                  >
                    {orderStatusStats.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          STATUS_COLORS[entry._id] ||
                          COLORS[index % COLORS.length]
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                  <Legend
                    verticalAlign="bottom"
                    align="center"
                    layout="horizontal"
                    iconType="circle"
                    wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="chart-container bg-linear-to-br from-indigo-900 to-slate-900 rounded-xl p-4 md:p-6 text-white relative overflow-hidden shadow-lg">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 blur-[80px] rounded-full pointer-events-none"></div>
          <h2 className="text-[clamp(1rem,1.5vw,1.25rem)] font-bold mb-4 flex items-center gap-2">
            ✨ AI Insights
          </h2>

          {insightsLoading ? (
            <div className="flex flex-col gap-2 animate-pulse">
              <div className="h-4 bg-white/20 rounded w-3/4"></div>
              <div className="h-4 bg-white/20 rounded w-full"></div>
              <div className="h-4 bg-white/20 rounded w-5/6"></div>
            </div>
          ) : insightsError ? (
            <p className="text-red-300">Failed to load insights.</p>
          ) : (
            <div className="text-gray-200 leading-relaxed mb-6 font-light space-y-2">
              {insights ? (
                <ul className="list-disc pl-5 space-y-2">
                  {insights
                    .split("\n")
                    .map(
                      (insight, i) =>
                        insight.trim() && (
                          <li key={i}>{insight.replace(/^[-•*]\s*/, "")}</li>
                        ),
                    )}
                </ul>
              ) : (
                <p>No insights generated yet.</p>
              )}
            </div>
          )}

          <button
            onClick={() => refetchInsights()}
            disabled={insightsFetching}
            className="mt-6 px-5 py-2.5 bg-white text-indigo-900 font-semibold rounded-lg hover:bg-gray-100 transition-colors shadow-sm text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {insightsFetching ? "Analyzing..." : "Refresh Insights"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SalesReport;
