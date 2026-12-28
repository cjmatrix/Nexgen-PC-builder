import React, { useState } from "react";
import { Copy, Check, FlaskConical } from "lucide-react";

const DEMO_SANDBOX_EMAIL =
  import.meta.env.VITE_PAYPAL_DEMO_EMAIL ||
  "sb-lb4bh48489928@personal.example.com";
const DEMO_SANDBOX_PASSWORD =
  import.meta.env.VITE_PAYPAL_DEMO_PASSWORD || "6L;jb=tH";

const PayPalSandboxInfo = () => {
  const [copiedField, setCopiedField] = useState(null);

  const handleCopy = async (value, field) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  return (
    <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
      <div className="flex items-center gap-1.5 font-semibold mb-1.5">
        <FlaskConical className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span>PayPal Sandbox — Demo Buyer Account</span>
      </div>
      <p className="text-[11px] text-amber-800/90 mb-2">
        No real money is charged. Copy these test credentials into the PayPal popup:
      </p>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 bg-white/80 border border-amber-200/80 rounded px-2 py-1.5">
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-wider text-amber-700 font-semibold block">
              Email
            </span>
            <code className="text-[11px] text-gray-800 break-all">
              {DEMO_SANDBOX_EMAIL}
            </code>
          </div>
          <button
            type="button"
            onClick={() => handleCopy(DEMO_SANDBOX_EMAIL, "email")}
            className="shrink-0 p-1.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 transition-colors cursor-pointer"
            title="Copy email"
          >
            {copiedField === "email" ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 bg-white/80 border border-amber-200/80 rounded px-2 py-1.5">
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-wider text-amber-700 font-semibold block">
              Password
            </span>
            <code className="text-[11px] text-gray-800 break-all">
              {DEMO_SANDBOX_PASSWORD}
            </code>
          </div>
          <button
            type="button"
            onClick={() => handleCopy(DEMO_SANDBOX_PASSWORD, "password")}
            className="shrink-0 p-1.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 transition-colors cursor-pointer"
            title="Copy password"
          >
            {copiedField === "password" ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PayPalSandboxInfo;
