(function (global) {
  "use strict";

  const CURRENCIES = {
    INR: { symbol: "₹", locale: "en-IN", decimals: 2, label: "INR" },
    USD: { symbol: "$", locale: "en-US", decimals: 2, label: "USD" },
    EUR: { symbol: "€", locale: "en-IE", decimals: 2, label: "EUR" },
    GBP: { symbol: "£", locale: "en-GB", decimals: 2, label: "GBP" },
    AED: { symbol: "AED ", locale: "en-AE", decimals: 2, label: "AED" },
    SGD: { symbol: "S$", locale: "en-SG", decimals: 2, label: "SGD" },
    AUD: { symbol: "A$", locale: "en-AU", decimals: 2, label: "AUD" },
    CAD: { symbol: "C$", locale: "en-CA", decimals: 2, label: "CAD" },
    JPY: { symbol: "¥", locale: "ja-JP", decimals: 0, label: "JPY" }
  };

  const CATEGORIES = {
    food: { label: "Food & Drinks", emoji: "🍽️", color: "#0d9488" },
    stay: { label: "Stay & Rent", emoji: "🏨", color: "#2563eb" },
    travel: { label: "Travel & Fuel", emoji: "🚗", color: "#d97706" },
    shopping: { label: "Shopping", emoji: "🛍️", color: "#db2777" },
    bills: { label: "Bills & Utilities", emoji: "⚡", color: "#7c3aed" },
    other: { label: "Other", emoji: "✨", color: "#475569" },
    settlement: { label: "Settlement", emoji: "✅", color: "#059669" }
  };

  const AVATAR_COLORS = [
    "#0d9488", "#2563eb", "#7c3aed", "#db2777",
    "#ea580c", "#059669", "#0284c7", "#ca8a04"
  ];

  function uid(prefix) {
    return (prefix || "id") + "_" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getCurrency(code) {
    return CURRENCIES[code] || CURRENCIES.INR;
  }

  function formatMoney(amount, currencyCode) {
    const cur = getCurrency(currencyCode);
    const num = Number(amount) || 0;
    const isWhole = Math.abs(num - Math.round(num)) < 0.005;
    const decimals = cur.decimals === 0 ? 0 : (isWhole ? 0 : 2);
    const absVal = Math.abs(num);
    const formatted = absVal.toLocaleString(cur.locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
    return (num < -0.004 ? "-" : "") + cur.symbol + formatted;
  }

  function toCents(amount) {
    return Math.round((Number(amount) || 0) * 100);
  }

  function fromCents(cents) {
    return Math.round(cents) / 100;
  }

  /**
   * Distributes totalCents proportionally by weights array, ensuring exact sum.
   */
  function allocateByWeights(totalCents, weights) {
    const n = weights.length;
    if (n === 0) return [];
    const safeWeights = weights.map((w) => Math.max(0, Number(w) || 0));
    const sumW = safeWeights.reduce((a, b) => a + b, 0);
    if (sumW <= 0) return new Array(n).fill(0);

    const exact = safeWeights.map((w) => (totalCents * w) / sumW);
    const floored = exact.map((x) => Math.floor(x));
    let remainder = totalCents - floored.reduce((a, b) => a + b, 0);

    const order = exact
      .map((x, i) => ({ i, frac: x - floored[i], w: safeWeights[i] }))
      .filter((o) => o.w > 0)
      .sort((a, b) => b.frac - a.frac || a.i - b.i);

    for (let k = 0; k < remainder && order.length > 0; k++) {
      floored[order[k % order.length].i] += 1;
    }
    return floored;
  }

  /**
   * Computes per-member share map (in cents) for a single expense.
   */
  function computeExpenseSharesCents(expense, members) {
    const totalCents = toCents(expense.amount);
    const memberIds = members.map((m) => m.id);
    const shares = {};
    memberIds.forEach((id) => { shares[id] = 0; });

    if (expense.isSettlement) {
      if (expense.splitWith && expense.splitWith[0] && shares[expense.splitWith[0]] !== undefined) {
        shares[expense.splitWith[0]] = totalCents;
      }
      return shares;
    }

    const method = expense.splitMethod || "equal";
    if (method === "exact" && expense.splitData) {
      memberIds.forEach((id) => {
        shares[id] = toCents(expense.splitData[id] || 0);
      });
      return shares;
    }

    if (method === "percent" && expense.splitData) {
      const weights = memberIds.map((id) => Number(expense.splitData[id] || 0));
      const alloc = allocateByWeights(totalCents, weights);
      memberIds.forEach((id, i) => { shares[id] = alloc[i]; });
      return shares;
    }

    if (method === "shares" && expense.splitData) {
      const weights = memberIds.map((id) => Number(expense.splitData[id] || 0));
      const alloc = allocateByWeights(totalCents, weights);
      memberIds.forEach((id, i) => { shares[id] = alloc[i]; });
      return shares;
    }

    // Equal split among selected participants
    const selected = Array.isArray(expense.splitWith) && expense.splitWith.length > 0
      ? expense.splitWith.filter((id) => shares[id] !== undefined)
      : memberIds;
    const weights = memberIds.map((id) => (selected.includes(id) ? 1 : 0));
    const alloc = allocateByWeights(totalCents, weights);
    memberIds.forEach((id, i) => { shares[id] = alloc[i]; });
    return shares;
  }

  /**
   * Computes group totals, net balances per member, category totals,
   * and minimum-transfer settlement list.
   */
  function calculateGroupSummary(group) {
    const members = group.members || [];
    const expenses = group.expenses || [];
    const netCents = {};
    const paidCents = {};
    const owedCents = {};
    const catTotalsCents = {};

    members.forEach((m) => {
      netCents[m.id] = 0;
      paidCents[m.id] = 0;
      owedCents[m.id] = 0;
    });

    let totalSpendCents = 0;
    let regularExpenseCount = 0;

    expenses.forEach((exp) => {
      const amtCents = toCents(exp.amount);
      if (amtCents <= 0) return;

      if (!exp.isSettlement) {
        totalSpendCents += amtCents;
        regularExpenseCount += 1;
        const cat = CATEGORIES[exp.category] ? exp.category : "other";
        catTotalsCents[cat] = (catTotalsCents[cat] || 0) + amtCents;
      }

      if (netCents[exp.paidBy] !== undefined) {
        netCents[exp.paidBy] += amtCents;
        if (!exp.isSettlement) paidCents[exp.paidBy] += amtCents;
      }

      const shares = computeExpenseSharesCents(exp, members);
      Object.keys(shares).forEach((id) => {
        if (netCents[id] !== undefined) {
          netCents[id] -= shares[id];
          if (!exp.isSettlement) owedCents[id] += shares[id];
        }
      });
    });

    // Greedy minimum-cash-flow settlement
    const debtors = [];
    const creditors = [];
    members.forEach((m) => {
      const bal = netCents[m.id] || 0;
      if (bal < -1) debtors.push({ id: m.id, name: m.name, amt: -bal });
      else if (bal > 1) creditors.push({ id: m.id, name: m.name, amt: bal });
    });

    debtors.sort((a, b) => b.amt - a.amt);
    creditors.sort((a, b) => b.amt - a.amt);

    const transfers = [];
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const d = debtors[i];
      const c = creditors[j];
      const pay = Math.min(d.amt, c.amt);
      if (pay > 1) {
        transfers.push({
          fromId: d.id,
          toId: c.id,
          amount: fromCents(pay)
        });
      }
      d.amt -= pay;
      c.amt -= pay;
      if (d.amt <= 1) i += 1;
      if (c.amt <= 1) j += 1;
    }

    const balances = members.map((m) => ({
      id: m.id,
      name: m.name,
      handle: m.handle || "",
      color: m.color || AVATAR_COLORS[0],
      paid: fromCents(paidCents[m.id] || 0),
      owed: fromCents(owedCents[m.id] || 0),
      net: fromCents(netCents[m.id] || 0)
    }));

    const categories = Object.keys(catTotalsCents)
      .map((key) => ({
        key,
        label: CATEGORIES[key].label,
        emoji: CATEGORIES[key].emoji,
        color: CATEGORIES[key].color,
        amount: fromCents(catTotalsCents[key]),
        pct: totalSpendCents > 0 ? Math.round((catTotalsCents[key] / totalSpendCents) * 100) : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    const totalSpend = fromCents(totalSpendCents);
    const avgPerPerson = members.length > 0 ? fromCents(Math.round(totalSpendCents / members.length)) : 0;

    return {
      totalSpend,
      avgPerPerson,
      regularExpenseCount,
      balances,
      transfers,
      categories
    };
  }

  function buildShareText(group, summary) {
    const memberMap = {};
    group.members.forEach((m) => { memberMap[m.id] = m; });

    const lines = [];
    lines.push(`${group.emoji || "💸"} *${group.name}* — PocketSplit Summary`);
    lines.push(`Total spent: ${formatMoney(summary.totalSpend, group.currency)} (${summary.regularExpenseCount} expenses)`);
    lines.push(`Average/person: ${formatMoney(summary.avgPerPerson, group.currency)}`);
    lines.push("");

    if (summary.transfers.length === 0) {
      lines.push("✅ Everyone is all settled up!");
    } else {
      lines.push("*Who pays whom (minimum transfers):*");
      summary.transfers.forEach((t) => {
        const from = memberMap[t.fromId];
        const to = memberMap[t.toId];
        const handleNote = to && to.handle ? ` (${to.handle})` : "";
        lines.push(`• ${from ? from.name : "?"} → ${to ? to.name : "?"}: *${formatMoney(t.amount, group.currency)}*${handleNote}`);
      });
    }

    lines.push("");
    lines.push("Split with PocketSplit");
    return lines.join("\n");
  }

  function encodeGroupToHash(group) {
    const clean = {
      name: group.name,
      emoji: group.emoji,
      currency: group.currency,
      members: group.members.map((m) => ({ id: m.id, name: m.name, handle: m.handle || "", color: m.color })),
      expenses: group.expenses
    };
    const json = JSON.stringify(clean);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeGroupFromHash(hashStr) {
    if (!hashStr) return null;
    const raw = hashStr.replace(/-/g, "+").replace(/_/g, "/");
    const padded = raw + "===".slice((raw.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || !parsed.name || !Array.isArray(parsed.members) || !Array.isArray(parsed.expenses)) {
      return null;
    }
    return {
      id: uid("grp"),
      name: String(parsed.name).slice(0, 50),
      emoji: String(parsed.emoji || "💸").slice(0, 4),
      currency: CURRENCIES[parsed.currency] ? parsed.currency : "INR",
      isSample: false,
      members: parsed.members,
      expenses: parsed.expenses,
      quickBill: {
        mode: "items",
        taxPct: 5,
        tipPct: 10,
        evenTotal: "",
        evenPeople: Math.max(1, parsed.members.length),
        items: []
      }
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function renderShareCardCanvas(canvas, group, summary) {
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    const memberMap = {};
    group.members.forEach((m) => { memberMap[m.id] = m; });

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0b221e");
    bg.addColorStop(0.55, "#0f3831");
    bg.addColorStop(1, "#0d594e");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle decorative circles
    ctx.fillStyle = "rgba(45, 212, 191, 0.12)";
    ctx.beginPath();
    ctx.arc(W - 80, 60, 140, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(253, 230, 138, 0.08)";
    ctx.beginPath();
    ctx.arc(70, H - 30, 110, 0, Math.PI * 2);
    ctx.fill();

    // Brand header
    ctx.fillStyle = "#5eead4";
    ctx.font = "700 16px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("POCKETSPLIT SUMMARY", 42, 48);

    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = "500 14px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(new Date().toLocaleDateString(undefined, { dateStyle: "medium" }), W - 42, 48);
    ctx.textAlign = "left";

    // Group Title
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 32px 'Plus Jakarta Sans', system-ui, sans-serif";
    const title = `${group.emoji || "💸"} ${group.name}`;
    ctx.fillText(title.length > 34 ? title.slice(0, 33) + "…" : title, 42, 98);

    // KPI tiles
    const kpis = [
      { label: "TOTAL SPENT", val: formatMoney(summary.totalSpend, group.currency) },
      { label: "AVG / PERSON", val: formatMoney(summary.avgPerPerson, group.currency) },
      { label: "TRANSFERS", val: String(summary.transfers.length) }
    ];
    const tileW = (W - 84 - 28) / 3;
    kpis.forEach((k, idx) => {
      const tx = 42 + idx * (tileW + 14);
      ctx.fillStyle = "rgba(255,255,255,0.09)";
      roundRect(ctx, tx, 122, tileW, 74, 14);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.62)";
      ctx.font = "700 11px 'Plus Jakarta Sans', system-ui, sans-serif";
      ctx.fillText(k.label, tx + 16, 146);

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 24px 'Plus Jakarta Sans', system-ui, sans-serif";
      ctx.fillText(k.val, tx + 16, 178);
    });

    // Settlement Box
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    roundRect(ctx, 42, 218, W - 84, 192, 16);
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 16px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Settle-Up Plan", 64, 250);

    ctx.fillStyle = "#64748b";
    ctx.font = "500 12px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("Minimum transfers", W - 64, 250);
    ctx.textAlign = "left";

    if (summary.transfers.length === 0) {
      ctx.fillStyle = "#059669";
      ctx.font = "800 22px 'Plus Jakarta Sans', system-ui, sans-serif";
      ctx.fillText("All settled up! No payments owed.", 64, 326);
    } else {
      const visible = summary.transfers.slice(0, 4);
      visible.forEach((t, idx) => {
        const ry = 282 + idx * 30;
        const from = memberMap[t.fromId];
        const to = memberMap[t.toId];
        ctx.fillStyle = "#1e293b";
        ctx.font = "600 15px 'Plus Jakarta Sans', system-ui, sans-serif";
        ctx.fillText(`${from ? from.name : "?"}  →  ${to ? to.name : "?"}`, 64, ry);

        ctx.fillStyle = "#0d9488";
        ctx.font = "800 16px 'Plus Jakarta Sans', system-ui, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(formatMoney(t.amount, group.currency), W - 64, ry);
        ctx.textAlign = "left";
      });
      if (summary.transfers.length > 4) {
        ctx.fillStyle = "#64748b";
        ctx.font = "600 13px 'Plus Jakarta Sans', system-ui, sans-serif";
        ctx.fillText(`+ ${summary.transfers.length - 4} more transfer(s)`, 64, 396);
      }
    }

    // Footer
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.font = "600 12px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("PocketSplit", 42, H - 20);
  }

  function formatDateShort(dateStr) {
    if (!dateStr) return "";
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function initials(name) {
    const clean = String(name || "?").trim();
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }

  global.PocketSplitUtils = {
    CURRENCIES,
    CATEGORIES,
    AVATAR_COLORS,
    uid,
    escapeHtml,
    getCurrency,
    formatMoney,
    toCents,
    fromCents,
    allocateByWeights,
    computeExpenseSharesCents,
    calculateGroupSummary,
    buildShareText,
    encodeGroupToHash,
    decodeGroupFromHash,
    renderShareCardCanvas,
    formatDateShort,
    initials
  };
})(window);
