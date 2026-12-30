(function () {
  "use strict";

  const U = window.PocketSplitUtils;
  const STORAGE_KEY = "pocketsplit_state_v1";
  const THEME_KEY = "pocketsplit_theme_v1";

  let state = {
    activeGroupId: null,
    activeTab: "ledger",
    categoryFilter: "all",
    searchQuery: "",
    groups: []
  };

  // Expense modal working state
  let modalSplitMethod = "equal";
  let modalSplitWith = [];
  let modalSplitData = {};
  let newGroupEmoji = "🎉";
  let lastDeletedExpense = null;

  function todayISO() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function createSampleGroup() {
    const m1 = { id: "m_aarav", name: "Aarav", handle: "aarav@upi", color: U.AVATAR_COLORS[0] };
    const m2 = { id: "m_priya", name: "Priya", handle: "priya@okicici", color: U.AVATAR_COLORS[1] };
    const m3 = { id: "m_kabir", name: "Kabir", handle: "kabir@ybl", color: U.AVATAR_COLORS[2] };
    const m4 = { id: "m_meera", name: "Meera", handle: "", color: U.AVATAR_COLORS[3] };
    const allIds = [m1.id, m2.id, m3.id, m4.id];
    const today = todayISO();

    return {
      id: "grp_sample_goa",
      name: "Weekend Goa Trip",
      emoji: "🏖️",
      currency: "INR",
      isSample: true,
      members: [m1, m2, m3, m4],
      expenses: [
        {
          id: "exp_1",
          title: "Boutique Villa Stay (2 nights)",
          amount: 12000,
          paidBy: m1.id,
          category: "stay",
          date: today,
          splitMethod: "equal",
          splitWith: allIds,
          splitData: {},
          note: "Booked with breakfast included",
          isSettlement: false
        },
        {
          id: "exp_2",
          title: "Beachside Seafood Dinner",
          amount: 4600,
          paidBy: m2.id,
          category: "food",
          date: today,
          splitMethod: "equal",
          splitWith: allIds,
          splitData: {},
          note: "Thalassa table near sunset deck",
          isSettlement: false
        },
        {
          id: "exp_3",
          title: "Scooter Rentals & Fuel",
          amount: 2400,
          paidBy: m3.id,
          category: "travel",
          date: today,
          splitMethod: "equal",
          splitWith: [m1.id, m2.id, m3.id],
          splitData: {},
          note: "3 scooters (Meera took the cab)",
          isSettlement: false
        },
        {
          id: "exp_4",
          title: "Café Hopping & Groceries",
          amount: 1850,
          paidBy: m4.id,
          category: "food",
          date: today,
          splitMethod: "equal",
          splitWith: allIds,
          splitData: {},
          note: "",
          isSettlement: false
        }
      ],
      quickBill: {
        mode: "items",
        taxPct: 5,
        tipPct: 10,
        evenTotal: "2400",
        evenPeople: 4,
        items: [
          { id: "qi_1", name: "Truffle Mushroom Pizza", price: 680, assignees: [m1.id, m2.id, m3.id] },
          { id: "qi_2", name: "Grilled Fish Platter", price: 920, assignees: [m1.id, m4.id] },
          { id: "qi_3", name: "Craft Mocktails (x4)", price: 800, assignees: allIds }
        ]
      }
    };
  }

  function createEmptyGroup(name, emoji, memberNames, currency) {
    const cleanNames = memberNames
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    const finalNames = cleanNames.length > 0 ? cleanNames : ["You", "Friend"];
    const members = finalNames.map((n, idx) => ({
      id: U.uid("m"),
      name: n,
      handle: "",
      color: U.AVATAR_COLORS[idx % U.AVATAR_COLORS.length]
    }));

    return {
      id: U.uid("grp"),
      name: name || "New Split",
      emoji: emoji || "🎉",
      currency: currency || "INR",
      isSample: false,
      members,
      expenses: [],
      quickBill: {
        mode: "items",
        taxPct: 5,
        tipPct: 10,
        evenTotal: "",
        evenPeople: members.length,
        items: []
      }
    };
  }

  function getActiveGroup() {
    let g = state.groups.find((x) => x.id === state.activeGroupId);
    if (!g) {
      g = state.groups[0];
      if (g) state.activeGroupId = g.id;
    }
    return g;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        activeGroupId: state.activeGroupId,
        groups: state.groups
      }));
    } catch (err) {
      // Ignore storage quota errors
    }
  }

  function loadState() {
    try {
      const savedTheme = localStorage.getItem(THEME_KEY);
      if (savedTheme === "dark" || savedTheme === "light") {
        document.documentElement.setAttribute("data-theme", savedTheme);
      }
    } catch (err) {}

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.groups) && parsed.groups.length > 0) {
          state.groups = parsed.groups;
          state.activeGroupId = parsed.activeGroupId || parsed.groups[0].id;
        }
      }
    } catch (err) {}

    // Check URL hash for a shared split
    if (window.location.hash && window.location.hash.startsWith("#s=")) {
      try {
        const decoded = U.decodeGroupFromHash(window.location.hash.slice(3));
        if (decoded) {
          state.groups.unshift(decoded);
          state.activeGroupId = decoded.id;
          saveState();
          history.replaceState(null, "", window.location.pathname + window.location.search);
          setTimeout(() => showToast(`Opened shared split: ${decoded.name}`), 250);
        }
      } catch (err) {
        setTimeout(() => showToast("Could not read shared link — opened your workspace."), 250);
      }
    }

    if (state.groups.length === 0) {
      const sample = createSampleGroup();
      state.groups = [sample];
      state.activeGroupId = sample.id;
      saveState();
    }
  }

  /* Toast */
  function showToast(message, undoCallback) {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    toast.className = "toast";

    const span = document.createElement("span");
    span.textContent = message;
    toast.appendChild(span);

    if (typeof undoCallback === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast-undo";
      btn.textContent = "Undo";
      btn.addEventListener("click", () => {
        undoCallback();
        toast.remove();
      });
      toast.appendChild(btn);
    }

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.2s";
      setTimeout(() => toast.remove(), 220);
    }, undoCallback ? 5000 : 2800);
  }

  /* Clipboard helper */
  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg || "Copied to clipboard!");
    } catch (err) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showToast(successMsg || "Copied to clipboard!");
      } catch (e) {
        showToast("Please copy manually from the preview box.");
      }
      ta.remove();
    }
  }

  /* Rendering */
  function renderAll() {
    const group = getActiveGroup();
    if (!group) return;

    // Header
    document.getElementById("activeGroupEmoji").textContent = group.emoji || "💸";
    document.getElementById("activeGroupName").textContent = group.name;
    document.getElementById("currencySelect").value = group.currency || "INR";
    document.getElementById("sampleBanner").hidden = !group.isSample;

    const summary = U.calculateGroupSummary(group);

    // Stats strip
    document.getElementById("statTotal").textContent = U.formatMoney(summary.totalSpend, group.currency);
    document.getElementById("statExpenseCount").textContent = `${summary.regularExpenseCount} expense${summary.regularExpenseCount === 1 ? "" : "s"}`;
    document.getElementById("statAverage").textContent = U.formatMoney(summary.avgPerPerson, group.currency);
    document.getElementById("statMemberCount").textContent = `${group.members.length} ${group.members.length === 1 ? "person" : "people"}`;
    document.getElementById("statTransfers").textContent = String(summary.transfers.length);
    document.getElementById("statTransferNote").textContent = summary.transfers.length === 0 ? "All settled up!" : "Optimized minimum";

    renderGroupDropdown();
    renderMemberChips(group);
    renderExpenseList(group);
    renderTransfers(group, summary);
    renderBalances(group, summary);
    renderCategoryBars(group, summary);
    renderQuickBill(group);
  }

  function renderGroupDropdown() {
    const list = document.getElementById("groupList");
    const active = getActiveGroup();
    list.innerHTML = state.groups.map((g) => {
      const sum = U.calculateGroupSummary(g);
      return `
        <button type="button" class="group-item ${g.id === active.id ? "active" : ""}" data-group-id="${U.escapeHtml(g.id)}">
          <span class="group-item-left">
            <span>${U.escapeHtml(g.emoji || "💸")}</span>
            <span class="group-item-name">${U.escapeHtml(g.name)}</span>
          </span>
          <span class="group-item-total">${U.escapeHtml(U.formatMoney(sum.totalSpend, g.currency))}</span>
        </button>
      `;
    }).join("");

    list.querySelectorAll(".group-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeGroupId = btn.dataset.groupId;
        state.categoryFilter = "all";
        state.searchQuery = "";
        document.getElementById("expenseSearch").value = "";
        updateFilterChipUI();
        saveState();
        closeGroupDropdown();
        renderAll();
      });
    });
  }

  function renderMemberChips(group) {
    const row = document.getElementById("memberChipsRow");
    row.innerHTML = group.members.map((m) => `
      <button type="button" class="member-pill" title="Manage ${U.escapeHtml(m.name)}" data-open-members="1">
        <span class="avatar avatar-sm" style="background:${U.escapeHtml(m.color)}">${U.escapeHtml(U.initials(m.name))}</span>
        <span>${U.escapeHtml(m.name)}</span>
      </button>
    `).join("") + `
      <button type="button" class="member-pill" data-open-members="1" title="Add or edit people" style="border-style:dashed;color:var(--primary)">
        + Edit people
      </button>
    `;
    row.querySelectorAll("[data-open-members]").forEach((btn) => {
      btn.addEventListener("click", openMembersModal);
    });
  }

  function updateFilterChipUI() {
    document.querySelectorAll("#categoryFilters .chip").forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.cat === state.categoryFilter);
    });
  }

  function renderExpenseList(group) {
    const container = document.getElementById("expenseList");
    const memberMap = {};
    group.members.forEach((m) => { memberMap[m.id] = m; });

    const q = state.searchQuery.trim().toLowerCase();
    const filtered = (group.expenses || []).filter((exp) => {
      if (state.categoryFilter !== "all" && exp.category !== state.categoryFilter) return false;
      if (!q) return true;
      const payerName = memberMap[exp.paidBy] ? memberMap[exp.paidBy].name.toLowerCase() : "";
      return (exp.title || "").toLowerCase().includes(q)
        || payerName.includes(q)
        || (exp.note || "").toLowerCase().includes(q);
    });

    if (filtered.length === 0) {
      const isFiltered = state.categoryFilter !== "all" || q.length > 0;
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-emoji">${isFiltered ? "🔍" : "🧾"}</div>
          <p class="empty-title">${isFiltered ? "No matching expenses" : "No expenses yet"}</p>
          <p class="empty-desc">${isFiltered
            ? "Try clearing your search or switching category filters."
            : "Add your first bill or hop into Quick Bill & Tip to split a restaurant receipt in seconds."}</p>
          ${isFiltered
            ? `<button type="button" class="btn btn-outline btn-sm" id="clearFiltersBtn">Clear filters</button>`
            : `<button type="button" class="btn btn-primary btn-sm" id="emptyAddExpBtn">+ Add first expense</button>`}
        </div>
      `;
      const clearBtn = document.getElementById("clearFiltersBtn");
      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          state.categoryFilter = "all";
          state.searchQuery = "";
          document.getElementById("expenseSearch").value = "";
          updateFilterChipUI();
          renderExpenseList(group);
        });
      }
      const addBtn = document.getElementById("emptyAddExpBtn");
      if (addBtn) addBtn.addEventListener("click", () => openExpenseModal());
      return;
    }

    container.innerHTML = filtered.slice().reverse().map((exp) => {
      const cat = U.CATEGORIES[exp.category] || U.CATEGORIES.other;
      const payer = memberMap[exp.paidBy];
      const payerName = payer ? payer.name : "Someone";
      const shares = U.computeExpenseSharesCents(exp, group.members);
      const participants = Object.keys(shares).filter((id) => shares[id] > 0 && memberMap[id]);
      const splitLabel = exp.isSettlement
        ? `settled with ${participants.map((id) => memberMap[id].name).join(", ")}`
        : participants.length === group.members.length && exp.splitMethod === "equal"
          ? `split equally (${participants.length})`
          : `for ${participants.map((id) => memberMap[id].name).slice(0, 3).join(", ")}${participants.length > 3 ? ` +${participants.length - 3}` : ""}`;

      const methodTag = !exp.isSettlement && exp.splitMethod && exp.splitMethod !== "equal"
        ? `<span class="exp-method-tag">${U.escapeHtml(exp.splitMethod)}</span>` : "";

      return `
        <article class="expense-card ${exp.isSettlement ? "is-settlement" : ""}">
          <div class="exp-cat-icon" aria-hidden="true">${exp.isSettlement ? "✅" : cat.emoji}</div>
          <div class="exp-info">
            <div class="exp-title-row">
              <span class="exp-title">${U.escapeHtml(exp.title)}</span>
              ${methodTag}
            </div>
            <div class="exp-meta">
              <span><strong>${U.escapeHtml(payerName)}</strong> paid</span>
              <span>•</span>
              <span>${U.escapeHtml(splitLabel)}</span>
              ${exp.date ? `<span>•</span><span>${U.escapeHtml(U.formatDateShort(exp.date))}</span>` : ""}
            </div>
            ${exp.note ? `<div class="exp-note">${U.escapeHtml(exp.note)}</div>` : ""}
          </div>
          <div class="exp-right">
            <span class="exp-amount">${U.escapeHtml(U.formatMoney(exp.amount, group.currency))}</span>
            <div class="exp-actions">
              ${!exp.isSettlement ? `<button type="button" class="exp-action-btn" data-edit-exp="${U.escapeHtml(exp.id)}">Edit</button>` : ""}
              <button type="button" class="exp-action-btn delete" data-del-exp="${U.escapeHtml(exp.id)}">Delete</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    container.querySelectorAll("[data-edit-exp]").forEach((btn) => {
      btn.addEventListener("click", () => openExpenseModal(btn.dataset.editExp));
    });
    container.querySelectorAll("[data-del-exp]").forEach((btn) => {
      btn.addEventListener("click", () => deleteExpense(btn.dataset.delExp));
    });
  }

  function renderTransfers(group, summary) {
    const list = document.getElementById("transferList");
    const pill = document.getElementById("settlementStatusPill");
    const memberMap = {};
    group.members.forEach((m) => { memberMap[m.id] = m; });

    if (summary.transfers.length === 0) {
      pill.textContent = "Settled";
      pill.className = "pill-badge badge-emerald";
      list.innerHTML = `
        <div class="all-settled">
          All settled up!
          <small>Nobody owes anything right now.</small>
        </div>
      `;
      return;
    }

    pill.textContent = `${summary.transfers.length} pending`;
    pill.className = "pill-badge badge-amber";

    list.innerHTML = summary.transfers.map((t, idx) => {
      const from = memberMap[t.fromId];
      const to = memberMap[t.toId];
      return `
        <div class="transfer-item">
          <div class="transfer-people">
            <span class="avatar avatar-sm" style="background:${U.escapeHtml(from ? from.color : "#0d9488")}">${U.escapeHtml(U.initials(from ? from.name : "?"))}</span>
            <span class="transfer-text">
              <strong>${U.escapeHtml(from ? from.name : "?")}</strong> pays <strong>${U.escapeHtml(to ? to.name : "?")}</strong>
              ${to && to.handle ? `<br/><span style="font-size:0.72rem;color:var(--text-muted)">${U.escapeHtml(to.handle)}</span>` : ""}
            </span>
          </div>
          <div class="transfer-right">
            <span class="transfer-amt">${U.escapeHtml(U.formatMoney(t.amount, group.currency))}</span>
            <button type="button" class="settle-btn" data-settle-idx="${idx}">Mark settled</button>
          </div>
        </div>
      `;
    }).join("");

    list.querySelectorAll("[data-settle-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = summary.transfers[Number(btn.dataset.settleIdx)];
        if (!t) return;
        const from = memberMap[t.fromId];
        const to = memberMap[t.toId];
        group.expenses.push({
          id: U.uid("set"),
          title: `${from ? from.name : "?"} paid ${to ? to.name : "?"}`,
          amount: t.amount,
          paidBy: t.fromId,
          category: "settlement",
          date: todayISO(),
          splitMethod: "equal",
          splitWith: [t.toId],
          splitData: {},
          note: "Recorded settlement",
          isSettlement: true
        });
        saveState();
        renderAll();
        showToast(`Marked ${U.formatMoney(t.amount, group.currency)} settled!`);
      });
    });
  }

  function renderBalances(group, summary) {
    const list = document.getElementById("balanceList");
    const maxAbs = Math.max(1, ...summary.balances.map((b) => Math.abs(b.net)));

    list.innerHTML = summary.balances.map((b) => {
      const cls = b.net > 0.01 ? "pos" : b.net < -0.01 ? "neg" : "zero";
      const label = b.net > 0.01
        ? `gets back ${U.formatMoney(b.net, group.currency)}`
        : b.net < -0.01
          ? `owes ${U.formatMoney(Math.abs(b.net), group.currency)}`
          : "settled";
      const width = cls === "zero" ? 0 : Math.min(100, Math.round((Math.abs(b.net) / maxAbs) * 100));
      return `
        <div class="balance-row">
          <div class="balance-top">
            <span class="balance-person">
              <span class="avatar avatar-sm" style="background:${U.escapeHtml(b.color)}">${U.escapeHtml(U.initials(b.name))}</span>
              <span class="balance-name">${U.escapeHtml(b.name)}</span>
            </span>
            <span class="balance-val ${cls}">${U.escapeHtml(label)}</span>
          </div>
          <div class="balance-bar-track">
            <div class="balance-bar-fill ${cls === "zero" ? "pos" : cls}" style="width:${width}%"></div>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderCategoryBars(group, summary) {
    const card = document.getElementById("categoryChartCard");
    const bars = document.getElementById("categoryBars");
    if (summary.categories.length === 0) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    bars.innerHTML = summary.categories.map((c) => `
      <div class="cat-bar-row">
        <div class="cat-bar-top">
          <span>${c.emoji} ${U.escapeHtml(c.label)}</span>
          <span class="cat-bar-val">${U.escapeHtml(U.formatMoney(c.amount, group.currency))} (${c.pct}%)</span>
        </div>
        <div class="cat-bar-track">
          <div class="cat-bar-fill" style="width:${c.pct}%;background:${c.color}"></div>
        </div>
      </div>
    `).join("");
  }

  /* Quick Bill & Tip */
  function ensureQuickBill(group) {
    if (!group.quickBill) {
      group.quickBill = {
        mode: "items",
        taxPct: 5,
        tipPct: 10,
        evenTotal: "",
        evenPeople: Math.max(1, group.members.length),
        items: []
      };
    }
    return group.quickBill;
  }

  function computeQuickBillResult(group) {
    const qb = ensureQuickBill(group);
    const taxPct = Math.max(0, Number(qb.taxPct) || 0);
    const tipPct = Math.max(0, Number(qb.tipPct) || 0);

    if (qb.mode === "even") {
      const subtotalCents = U.toCents(qb.evenTotal);
      const taxCents = Math.round(subtotalCents * (taxPct / 100));
      const tipCents = Math.round(subtotalCents * (tipPct / 100));
      const totalCents = subtotalCents + taxCents + tipCents;
      const people = Math.max(1, Math.min(100, parseInt(qb.evenPeople, 10) || 1));
      const perPersonCents = Math.round(totalCents / people);
      return {
        mode: "even",
        subtotal: U.fromCents(subtotalCents),
        tax: U.fromCents(taxCents),
        tip: U.fromCents(tipCents),
        total: U.fromCents(totalCents),
        people,
        perPerson: U.fromCents(perPersonCents),
        personShares: {}
      };
    }

    // By items mode
    const memberIds = group.members.map((m) => m.id);
    const rawSub = {};
    memberIds.forEach((id) => { rawSub[id] = 0; });
    let subtotalCents = 0;

    (qb.items || []).forEach((item) => {
      const pCents = U.toCents(item.price);
      if (pCents <= 0) return;
      subtotalCents += pCents;
      const validAssignees = (item.assignees || []).filter((id) => rawSub[id] !== undefined);
      const target = validAssignees.length > 0 ? validAssignees : memberIds;
      const weights = memberIds.map((id) => (target.includes(id) ? 1 : 0));
      const alloc = U.allocateByWeights(pCents, weights);
      memberIds.forEach((id, i) => { rawSub[id] += alloc[i]; });
    });

    const taxCents = Math.round(subtotalCents * (taxPct / 100));
    const tipCents = Math.round(subtotalCents * (tipPct / 100));
    const totalCents = subtotalCents + taxCents + tipCents;
    const weights = memberIds.map((id) => rawSub[id]);
    const finalAlloc = U.allocateByWeights(totalCents, weights);
    const personShares = {};
    memberIds.forEach((id, i) => { personShares[id] = U.fromCents(finalAlloc[i]); });

    return {
      mode: "items",
      subtotal: U.fromCents(subtotalCents),
      tax: U.fromCents(taxCents),
      tip: U.fromCents(tipCents),
      total: U.fromCents(totalCents),
      personShares
    };
  }

  function renderQuickBill(group) {
    const qb = ensureQuickBill(group);
    const isItems = qb.mode !== "even";

    document.getElementById("qbModeItems").classList.toggle("active", isItems);
    document.getElementById("qbModeEven").classList.toggle("active", !isItems);
    document.getElementById("qbItemsSection").hidden = !isItems;
    document.getElementById("qbEvenSection").hidden = isItems;

    document.getElementById("qbTaxInput").value = qb.taxPct;
    document.getElementById("qbTipInput").value = qb.tipPct;
    document.getElementById("qbEvenTotal").value = qb.evenTotal;
    document.getElementById("qbEvenPeople").value = qb.evenPeople;

    document.querySelectorAll('.preset-chips[data-target="tax"] .chip').forEach((c) => {
      c.classList.toggle("active", Number(c.dataset.val) === Number(qb.taxPct));
    });
    document.querySelectorAll('.preset-chips[data-target="tip"] .chip').forEach((c) => {
      c.classList.toggle("active", Number(c.dataset.val) === Number(qb.tipPct));
    });

    // Item list
    const itemList = document.getElementById("qbItemList");
    if (!qb.items || qb.items.length === 0) {
      itemList.innerHTML = `<p class="hint-text" style="text-align:center;padding:10px 0;">Add dishes or receipt lines below and tap who shared each one.</p>`;
    } else {
      itemList.innerHTML = qb.items.map((item) => {
        const assignees = item.assignees || [];
        return `
          <div class="qb-item" data-item-id="${U.escapeHtml(item.id)}">
            <div class="qb-item-top">
              <span class="qb-item-name">${U.escapeHtml(item.name)}</span>
              <div class="qb-item-right">
                <span class="qb-item-price">${U.escapeHtml(U.formatMoney(item.price, group.currency))}</span>
                <button type="button" class="qb-remove-btn" data-remove-item="${U.escapeHtml(item.id)}" aria-label="Remove item">×</button>
              </div>
            </div>
            <div class="qb-item-assignees">
              <span class="assign-label">Shared by:</span>
              ${group.members.map((m) => `
                <button type="button" class="assign-pill ${assignees.includes(m.id) ? "active" : ""}" data-item="${U.escapeHtml(item.id)}" data-member="${U.escapeHtml(m.id)}">
                  ${U.escapeHtml(m.name)}
                </button>
              `).join("")}
            </div>
          </div>
        `;
      }).join("");

      itemList.querySelectorAll("[data-remove-item]").forEach((btn) => {
        btn.addEventListener("click", () => {
          qb.items = qb.items.filter((x) => x.id !== btn.dataset.removeItem);
          saveState();
          renderQuickBill(group);
        });
      });

      itemList.querySelectorAll(".assign-pill").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = qb.items.find((x) => x.id === btn.dataset.item);
          if (!item) return;
          const mid = btn.dataset.member;
          if (!Array.isArray(item.assignees)) item.assignees = [];
          if (item.assignees.includes(mid)) {
            if (item.assignees.length > 1) {
              item.assignees = item.assignees.filter((id) => id !== mid);
            } else {
              showToast("At least one person must share each item.");
              return;
            }
          } else {
            item.assignees.push(mid);
          }
          saveState();
          renderQuickBill(group);
        });
      });
    }

    // Summary calculation
    const res = computeQuickBillResult(group);
    document.getElementById("qbTaxAmount").textContent = U.formatMoney(res.tax, group.currency);
    document.getElementById("qbTipAmount").textContent = U.formatMoney(res.tip, group.currency);

    const sumEl = document.getElementById("qbSummary");
    if (res.mode === "even") {
      sumEl.innerHTML = `
        <div class="qb-sum-grand">
          <span>Grand Total (incl. tax &amp; tip)</span>
          <span>${U.escapeHtml(U.formatMoney(res.total, group.currency))}</span>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <span style="font-size:0.86rem;color:var(--text-secondary);">Subtotal ${U.escapeHtml(U.formatMoney(res.subtotal, group.currency))} + Tax ${U.escapeHtml(U.formatMoney(res.tax, group.currency))} + Tip ${U.escapeHtml(U.formatMoney(res.tip, group.currency))}</span>
          <span style="font-size:1.15rem;font-weight:800;color:var(--primary);">${U.escapeHtml(U.formatMoney(res.perPerson, group.currency))} / person</span>
        </div>
      `;
    } else {
      sumEl.innerHTML = `
        <div class="qb-sum-grand">
          <span>Grand Total (incl. tax &amp; tip)</span>
          <span>${U.escapeHtml(U.formatMoney(res.total, group.currency))}</span>
        </div>
        <div class="qb-sum-breakdown">
          ${group.members.map((m) => `
            <div class="qb-person-tile">
              <span class="qb-person-name">${U.escapeHtml(m.name)}</span>
              <span class="qb-person-amt">${U.escapeHtml(U.formatMoney(res.personShares[m.id] || 0, group.currency))}</span>
            </div>
          `).join("")}
        </div>
      `;
    }

    // Payer select
    const payerSel = document.getElementById("qbPayerSelect");
    const prevVal = payerSel.value;
    payerSel.innerHTML = group.members.map((m) =>
      `<option value="${U.escapeHtml(m.id)}">${U.escapeHtml(m.name)}</option>`
    ).join("");
    if (group.members.some((m) => m.id === prevVal)) payerSel.value = prevVal;
  }

  /* Expense Actions & Modal */
  function deleteExpense(id) {
    const group = getActiveGroup();
    const idx = group.expenses.findIndex((e) => e.id === id);
    if (idx === -1) return;
    lastDeletedExpense = { groupId: group.id, index: idx, expense: group.expenses[idx] };
    group.expenses.splice(idx, 1);
    saveState();
    renderAll();
    showToast("Expense removed.", () => {
      const target = state.groups.find((g) => g.id === lastDeletedExpense.groupId);
      if (target) {
        target.expenses.splice(lastDeletedExpense.index, 0, lastDeletedExpense.expense);
        saveState();
        renderAll();
      }
    });
  }

  function openModal(id) {
    document.getElementById(id).hidden = false;
  }

  function closeModal(id) {
    document.getElementById(id).hidden = true;
  }

  function openExpenseModal(editId) {
    const group = getActiveGroup();
    if (group.members.length === 0) {
      openMembersModal();
      showToast("Add at least one person first.");
      return;
    }

    const exp = editId ? group.expenses.find((e) => e.id === editId) : null;
    document.getElementById("expenseModalTitle").textContent = exp ? "Edit Expense" : "Add Expense";
    document.getElementById("expId").value = exp ? exp.id : "";
    document.getElementById("expTitle").value = exp ? exp.title : "";
    document.getElementById("expAmount").value = exp ? exp.amount : "";
    document.getElementById("expCategory").value = exp ? (exp.category || "food") : "food";
    document.getElementById("expDate").value = exp ? (exp.date || todayISO()) : todayISO();
    document.getElementById("expNote").value = exp ? (exp.note || "") : "";
    document.getElementById("expCurrencySym").textContent = U.getCurrency(group.currency).symbol.trim();

    const payerSel = document.getElementById("expPayer");
    payerSel.innerHTML = group.members.map((m) =>
      `<option value="${U.escapeHtml(m.id)}">${U.escapeHtml(m.name)}</option>`
    ).join("");
    payerSel.value = exp && group.members.some((m) => m.id === exp.paidBy)
      ? exp.paidBy
      : group.members[0].id;

    modalSplitMethod = exp ? (exp.splitMethod || "equal") : "equal";
    modalSplitWith = exp && Array.isArray(exp.splitWith)
      ? [...exp.splitWith]
      : group.members.map((m) => m.id);
    modalSplitData = exp && exp.splitData ? { ...exp.splitData } : {};

    if (modalSplitMethod === "shares") {
      group.members.forEach((m) => {
        if (modalSplitData[m.id] == null) modalSplitData[m.id] = 1;
      });
    }

    renderSplitEditor();
    openModal("expenseModal");
    setTimeout(() => document.getElementById("expTitle").focus(), 60);
  }

  function renderSplitEditor() {
    const group = getActiveGroup();
    const editor = document.getElementById("splitEditor");
    const amount = Number(document.getElementById("expAmount").value) || 0;

    document.querySelectorAll(".sm-tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.method === modalSplitMethod);
    });

    if (modalSplitMethod === "equal") {
      editor.innerHTML = group.members.map((m) => `
        <div class="split-row">
          <label class="split-row-left">
            <input type="checkbox" class="eq-check" data-mid="${U.escapeHtml(m.id)}" ${modalSplitWith.includes(m.id) ? "checked" : ""} />
            <span class="avatar avatar-sm" style="background:${U.escapeHtml(m.color)}">${U.escapeHtml(U.initials(m.name))}</span>
            <span>${U.escapeHtml(m.name)}</span>
          </label>
          <span class="split-preview-amt" data-preview="${U.escapeHtml(m.id)}"></span>
        </div>
      `).join("");

      editor.querySelectorAll(".eq-check").forEach((cb) => {
        cb.addEventListener("change", () => {
          const mid = cb.dataset.mid;
          if (cb.checked) {
            if (!modalSplitWith.includes(mid)) modalSplitWith.push(mid);
          } else {
            modalSplitWith = modalSplitWith.filter((id) => id !== mid);
          }
          updateSplitPreviews();
        });
      });
    } else {
      const unitLabel = modalSplitMethod === "percent" ? "%" : modalSplitMethod === "shares" ? "x" : U.getCurrency(group.currency).symbol.trim();
      const step = modalSplitMethod === "shares" ? "0.5" : "0.01";
      editor.innerHTML = group.members.map((m) => {
        const val = modalSplitData[m.id] != null ? modalSplitData[m.id] : (modalSplitMethod === "shares" ? 1 : "");
        return `
          <div class="split-row">
            <div class="split-row-left">
              <span class="avatar avatar-sm" style="background:${U.escapeHtml(m.color)}">${U.escapeHtml(U.initials(m.name))}</span>
              <span>${U.escapeHtml(m.name)}</span>
            </div>
            <div class="split-row-right">
              <input type="number" class="split-input" min="0" step="${step}" data-mid="${U.escapeHtml(m.id)}" value="${U.escapeHtml(val)}" placeholder="0" />
              <span style="font-size:0.78rem;color:var(--text-muted);min-width:16px;">${U.escapeHtml(unitLabel)}</span>
              <span class="split-preview-amt" data-preview="${U.escapeHtml(m.id)}"></span>
            </div>
          </div>
        `;
      }).join("");

      editor.querySelectorAll(".split-input").forEach((inp) => {
        inp.addEventListener("input", () => {
          modalSplitData[inp.dataset.mid] = inp.value === "" ? 0 : Number(inp.value);
          updateSplitPreviews();
        });
      });
    }

    updateSplitPreviews(amount);
  }

  function updateSplitPreviews() {
    const group = getActiveGroup();
    const amount = Number(document.getElementById("expAmount").value) || 0;
    const tempExp = {
      amount,
      splitMethod: modalSplitMethod,
      splitWith: modalSplitWith,
      splitData: modalSplitData
    };
    const shares = U.computeExpenseSharesCents(tempExp, group.members);
    group.members.forEach((m) => {
      const el = document.querySelector(`[data-preview="${m.id}"]`);
      if (el) el.textContent = U.formatMoney(U.fromCents(shares[m.id] || 0), group.currency);
    });

    const valEl = document.getElementById("splitValidation");
    const totalCents = U.toCents(amount);

    if (modalSplitMethod === "equal") {
      if (modalSplitWith.length === 0) {
        valEl.textContent = "Select at least one person to split with.";
        valEl.className = "split-validation err";
        return false;
      }
      valEl.textContent = `Split evenly across ${modalSplitWith.length} ${modalSplitWith.length === 1 ? "person" : "people"}.`;
      valEl.className = "split-validation ok";
      return true;
    }

    if (modalSplitMethod === "exact") {
      const sumCents = group.members.reduce((acc, m) => acc + U.toCents(modalSplitData[m.id] || 0), 0);
      const diff = totalCents - sumCents;
      if (Math.abs(diff) > 1 && amount > 0) {
        valEl.textContent = diff > 0
          ? `${U.formatMoney(U.fromCents(diff), group.currency)} remaining to assign.`
          : `${U.formatMoney(U.fromCents(-diff), group.currency)} over the total.`;
        valEl.className = "split-validation err";
        return false;
      }
      valEl.textContent = "Exact amounts match the total!";
      valEl.className = "split-validation ok";
      return true;
    }

    if (modalSplitMethod === "percent") {
      const sumPct = group.members.reduce((acc, m) => acc + (Number(modalSplitData[m.id]) || 0), 0);
      if (Math.abs(sumPct - 100) > 0.05) {
        valEl.textContent = `Percentages sum to ${sumPct.toFixed(1)}% (need 100%).`;
        valEl.className = "split-validation err";
        return false;
      }
      valEl.textContent = "Percentages add up to 100%!";
      valEl.className = "split-validation ok";
      return true;
    }

    if (modalSplitMethod === "shares") {
      const sumSh = group.members.reduce((acc, m) => acc + Math.max(0, Number(modalSplitData[m.id]) || 0), 0);
      if (sumSh <= 0) {
        valEl.textContent = "Enter at least one share greater than 0.";
        valEl.className = "split-validation err";
        return false;
      }
      valEl.textContent = `Splitting across ${sumSh} total share${sumSh === 1 ? "" : "s"}.`;
      valEl.className = "split-validation ok";
      return true;
    }
    return true;
  }

  /* Members Modal */
  function openMembersModal() {
    renderMembersManageList();
    openModal("membersModal");
  }

  function renderMembersManageList() {
    const group = getActiveGroup();
    const list = document.getElementById("membersManageList");
    list.innerHTML = group.members.map((m) => `
      <div class="member-manage-row">
        <div class="mm-left">
          <span class="avatar" style="background:${U.escapeHtml(m.color)}">${U.escapeHtml(U.initials(m.name))}</span>
          <div>
            <div class="mm-name">${U.escapeHtml(m.name)}</div>
          </div>
        </div>
        <div class="mm-right">
          <input type="text" class="input mm-handle-input" placeholder="UPI / @handle" value="${U.escapeHtml(m.handle || "")}" data-handle-mid="${U.escapeHtml(m.id)}" />
          <button type="button" class="exp-action-btn delete" data-del-mid="${U.escapeHtml(m.id)}" title="Remove ${U.escapeHtml(m.name)}">Remove</button>
        </div>
      </div>
    `).join("");

    list.querySelectorAll("[data-handle-mid]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const member = group.members.find((x) => x.id === inp.dataset.handleMid);
        if (member) {
          member.handle = inp.value.trim();
          saveState();
          renderAll();
        }
      });
    });

    list.querySelectorAll("[data-del-mid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (group.members.length <= 2) {
          showToast("Keep at least 2 people in a split group.");
          return;
        }
        const mid = btn.dataset.delMid;
        const used = group.expenses.some((e) => e.paidBy === mid || (e.splitWith || []).includes(mid));
        if (used && !confirm("This person is part of existing expenses. Remove them anyway?")) return;
        group.members = group.members.filter((m) => m.id !== mid);
        group.expenses = group.expenses.map((e) => ({
          ...e,
          paidBy: e.paidBy === mid ? group.members[0].id : e.paidBy,
          splitWith: (e.splitWith || []).filter((id) => id !== mid)
        }));
        saveState();
        renderMembersManageList();
        renderAll();
      });
    });
  }

  /* Share Modal */
  function openShareModal() {
    const group = getActiveGroup();
    const summary = U.calculateGroupSummary(group);
    const text = U.buildShareText(group, summary);
    document.getElementById("shareTextPreview").value = text;
    const canvas = document.getElementById("shareCanvas");
    U.renderShareCardCanvas(canvas, group, summary);
    openModal("shareModal");
  }

  /* Dropdown helpers */
  function closeGroupDropdown() {
    document.getElementById("groupDropdown").hidden = true;
    document.getElementById("groupSwitcherBtn").setAttribute("aria-expanded", "false");
  }

  /* Event Wiring */
  function bindEvents() {
    // Theme toggle
    document.getElementById("themeToggle").addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem(THEME_KEY, next); } catch (err) {}
    });

    // Currency switcher
    document.getElementById("currencySelect").addEventListener("change", (e) => {
      const group = getActiveGroup();
      group.currency = e.target.value;
      saveState();
      renderAll();
    });

    // Group Dropdown
    document.getElementById("groupSwitcherBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      const dd = document.getElementById("groupDropdown");
      const open = dd.hidden;
      dd.hidden = !open;
      e.currentTarget.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".group-switcher-wrap")) closeGroupDropdown();
    });

    // New Group / Duplicate / Delete
    document.getElementById("newGroupBtn").addEventListener("click", () => {
      closeGroupDropdown();
      document.getElementById("newGroupName").value = "";
      openModal("newGroupModal");
      setTimeout(() => document.getElementById("newGroupName").focus(), 60);
    });
    document.getElementById("startFreshBtn").addEventListener("click", () => {
      document.getElementById("newGroupName").value = "";
      openModal("newGroupModal");
      setTimeout(() => document.getElementById("newGroupName").focus(), 60);
    });
    document.getElementById("duplicateGroupBtn").addEventListener("click", () => {
      const g = getActiveGroup();
      const clone = JSON.parse(JSON.stringify(g));
      clone.id = U.uid("grp");
      clone.name = `${g.name} (Copy)`;
      clone.isSample = false;
      state.groups.unshift(clone);
      state.activeGroupId = clone.id;
      saveState();
      closeGroupDropdown();
      renderAll();
      showToast("Duplicated split group.");
    });
    document.getElementById("deleteGroupBtn").addEventListener("click", () => {
      if (state.groups.length <= 1) {
        showToast("Create another split before deleting the last one.");
        return;
      }
      const g = getActiveGroup();
      if (!confirm(`Delete "${g.name}" and all its expenses?`)) return;
      state.groups = state.groups.filter((x) => x.id !== g.id);
      state.activeGroupId = state.groups[0].id;
      saveState();
      closeGroupDropdown();
      renderAll();
      showToast("Split group deleted.");
    });

    // Emoji picker
    document.querySelectorAll("#emojiPicker .emoji-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        newGroupEmoji = btn.dataset.emoji;
        document.querySelectorAll("#emojiPicker .emoji-opt").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      });
    });

    // New Group Form
    document.getElementById("newGroupForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("newGroupName").value.trim();
      const peopleRaw = document.getElementById("newGroupPeople").value;
      const cur = document.getElementById("currencySelect").value;
      const newG = createEmptyGroup(name, newGroupEmoji, peopleRaw.split(","), cur);
      state.groups.unshift(newG);
      state.activeGroupId = newG.id;
      state.categoryFilter = "all";
      saveState();
      closeModal("newGroupModal");
      renderAll();
      showToast(`Created "${newG.name}"!`);
    });

    // Tabs
    document.querySelectorAll(".seg-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.tab;
        state.activeTab = target;
        document.querySelectorAll(".seg-tab").forEach((t) => {
          const active = t.dataset.tab === target;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        document.getElementById("panelLedger").hidden = target !== "ledger";
        document.getElementById("panelQuickBill").hidden = target !== "quickbill";
      });
    });

    // Search & Category Filters
    document.getElementById("expenseSearch").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderExpenseList(getActiveGroup());
    });
    document.querySelectorAll("#categoryFilters .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.categoryFilter = chip.dataset.cat;
        updateFilterChipUI();
        renderExpenseList(getActiveGroup());
      });
    });

    // Hero & sidebar triggers
    document.getElementById("addExpenseHeroBtn").addEventListener("click", () => openExpenseModal());
    document.getElementById("addMemberHeroBtn").addEventListener("click", openMembersModal);
    document.getElementById("manageMembersBtn").addEventListener("click", openMembersModal);
    document.getElementById("openShareBtn").addEventListener("click", openShareModal);
    document.getElementById("footerShareBtn").addEventListener("click", openShareModal);

    // Close modals
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll(".modal-backdrop").forEach((bd) => {
      bd.addEventListener("click", (e) => {
        if (e.target === bd) bd.hidden = true;
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop").forEach((bd) => { bd.hidden = true; });
        closeGroupDropdown();
      }
    });

    // Split method tabs inside expense modal
    document.querySelectorAll(".sm-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        modalSplitMethod = tab.dataset.method;
        const group = getActiveGroup();
        if (modalSplitMethod === "shares") {
          group.members.forEach((m) => {
            if (!modalSplitData[m.id]) modalSplitData[m.id] = 1;
          });
        }
        renderSplitEditor();
      });
    });
    document.getElementById("expAmount").addEventListener("input", updateSplitPreviews);

    // Save expense form
    document.getElementById("expenseForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!updateSplitPreviews()) return;
      const group = getActiveGroup();
      const editId = document.getElementById("expId").value;
      const payload = {
        id: editId || U.uid("exp"),
        title: document.getElementById("expTitle").value.trim(),
        amount: Number(document.getElementById("expAmount").value),
        paidBy: document.getElementById("expPayer").value,
        category: document.getElementById("expCategory").value,
        date: document.getElementById("expDate").value || todayISO(),
        splitMethod: modalSplitMethod,
        splitWith: [...modalSplitWith],
        splitData: { ...modalSplitData },
        note: document.getElementById("expNote").value.trim(),
        isSettlement: false
      };

      if (editId) {
        const idx = group.expenses.findIndex((x) => x.id === editId);
        if (idx !== -1) group.expenses[idx] = payload;
        showToast("Expense updated.");
      } else {
        group.expenses.push(payload);
        showToast("Expense added!");
      }
      saveState();
      closeModal("expenseModal");
      renderAll();
    });

    // Add member form
    document.getElementById("addMemberForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const group = getActiveGroup();
      const nameInp = document.getElementById("newMemberName");
      const handleInp = document.getElementById("newMemberHandle");
      const name = nameInp.value.trim();
      if (!name) return;
      group.members.push({
        id: U.uid("m"),
        name,
        handle: handleInp.value.trim(),
        color: U.AVATAR_COLORS[group.members.length % U.AVATAR_COLORS.length]
      });
      nameInp.value = "";
      handleInp.value = "";
      saveState();
      renderMembersManageList();
      renderAll();
      showToast(`Added ${name} to the group.`);
    });

    // Quick Bill controls
    document.querySelectorAll(".qb-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const group = getActiveGroup();
        ensureQuickBill(group).mode = btn.dataset.qbmode;
        saveState();
        renderQuickBill(group);
      });
    });

    document.getElementById("qbAddItemForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const group = getActiveGroup();
      const qb = ensureQuickBill(group);
      const name = document.getElementById("qbItemName").value.trim();
      const price = Number(document.getElementById("qbItemPrice").value);
      if (!name || price <= 0) return;
      qb.items.push({
        id: U.uid("qi"),
        name,
        price,
        assignees: group.members.map((m) => m.id)
      });
      document.getElementById("qbItemName").value = "";
      document.getElementById("qbItemPrice").value = "";
      saveState();
      renderQuickBill(group);
      document.getElementById("qbItemName").focus();
    });

    document.getElementById("qbEvenTotal").addEventListener("input", (e) => {
      const group = getActiveGroup();
      ensureQuickBill(group).evenTotal = e.target.value;
      saveState();
      renderQuickBill(group);
    });
    document.getElementById("qbEvenPeople").addEventListener("input", (e) => {
      const group = getActiveGroup();
      ensureQuickBill(group).evenPeople = Math.max(1, parseInt(e.target.value, 10) || 1);
      saveState();
      renderQuickBill(group);
    });
    document.getElementById("qbPeopleMinus").addEventListener("click", () => {
      const group = getActiveGroup();
      const qb = ensureQuickBill(group);
      qb.evenPeople = Math.max(1, (parseInt(qb.evenPeople, 10) || 1) - 1);
      saveState();
      renderQuickBill(group);
    });
    document.getElementById("qbPeoplePlus").addEventListener("click", () => {
      const group = getActiveGroup();
      const qb = ensureQuickBill(group);
      qb.evenPeople = Math.min(100, (parseInt(qb.evenPeople, 10) || 1) + 1);
      saveState();
      renderQuickBill(group);
    });

    document.querySelectorAll('.preset-chips[data-target="tax"] .chip').forEach((chip) => {
      chip.addEventListener("click", () => {
        const group = getActiveGroup();
        ensureQuickBill(group).taxPct = Number(chip.dataset.val);
        saveState();
        renderQuickBill(group);
      });
    });
    document.getElementById("qbTaxInput").addEventListener("input", (e) => {
      const group = getActiveGroup();
      ensureQuickBill(group).taxPct = Number(e.target.value) || 0;
      saveState();
      renderQuickBill(group);
    });
    document.querySelectorAll('.preset-chips[data-target="tip"] .chip').forEach((chip) => {
      chip.addEventListener("click", () => {
        const group = getActiveGroup();
        ensureQuickBill(group).tipPct = Number(chip.dataset.val);
        saveState();
        renderQuickBill(group);
      });
    });
    document.getElementById("qbTipInput").addEventListener("input", (e) => {
      const group = getActiveGroup();
      ensureQuickBill(group).tipPct = Number(e.target.value) || 0;
      saveState();
      renderQuickBill(group);
    });

    document.getElementById("qbCopyBtn").addEventListener("click", () => {
      const group = getActiveGroup();
      const res = computeQuickBillResult(group);
      const lines = [
        `🧾 *${group.name} — Bill Breakdown*`,
        `Subtotal: ${U.formatMoney(res.subtotal, group.currency)}`,
        `Tax: ${U.formatMoney(res.tax, group.currency)} | Tip: ${U.formatMoney(res.tip, group.currency)}`,
        `*Grand Total: ${U.formatMoney(res.total, group.currency)}*`,
        ""
      ];
      if (res.mode === "even") {
        lines.push(`Split ${res.people} ways: *${U.formatMoney(res.perPerson, group.currency)}* each`);
      } else {
        group.members.forEach((m) => {
          lines.push(`• ${m.name}: *${U.formatMoney(res.personShares[m.id] || 0, group.currency)}*`);
        });
      }
      copyText(lines.join("\n"), "Bill breakdown copied!");
    });

    document.getElementById("qbSaveToLedgerBtn").addEventListener("click", () => {
      const group = getActiveGroup();
      const res = computeQuickBillResult(group);
      if (res.total <= 0) {
        showToast("Enter items or a subtotal amount first.");
        return;
      }
      const paidBy = document.getElementById("qbPayerSelect").value || group.members[0].id;
      const qb = ensureQuickBill(group);
      const exp = {
        id: U.uid("exp"),
        title: res.mode === "items" ? `Restaurant Bill (${qb.items.length} items)` : "Quick Bill Split",
        amount: res.total,
        paidBy,
        category: "food",
        date: todayISO(),
        splitMethod: res.mode === "items" ? "exact" : "equal",
        splitWith: group.members.map((m) => m.id),
        splitData: res.mode === "items" ? { ...res.personShares } : {},
        note: `Incl. ${qb.taxPct}% tax & ${qb.tipPct}% tip`,
        isSettlement: false
      };
      group.expenses.push(exp);
      saveState();
      renderAll();
      document.getElementById("tabLedger").click();
      showToast("Saved bill to Group Ledger!");
    });

    // Share actions
    document.getElementById("copyWhatsAppBtn").addEventListener("click", () => {
      copyText(document.getElementById("shareTextPreview").value, "Summary copied — paste in WhatsApp or chat!");
    });
    document.getElementById("copyLinkBtn").addEventListener("click", () => {
      const group = getActiveGroup();
      const hash = U.encodeGroupToHash(group);
      const baseUrl = window.location.href.split("#")[0];
      const url = `${baseUrl}#s=${hash}`;
      copyText(url, "Shareable link copied!");
    });
    document.getElementById("downloadPngBtn").addEventListener("click", () => {
      const group = getActiveGroup();
      const canvas = document.getElementById("shareCanvas");
      const link = document.createElement("a");
      const slug = group.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "split";
      link.download = `pocketsplit-${slug}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      showToast("Receipt card downloaded!");
    });
    document.getElementById("printSummaryBtn").addEventListener("click", () => {
      closeModal("shareModal");
      setTimeout(() => window.print(), 120);
    });
  }

  // Init
  loadState();
  bindEvents();
  renderAll();

  // Register offline service worker only when served over HTTP(S)
  if ("serviceWorker" in navigator && /^https?:$/i.test(window.location.protocol)) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
