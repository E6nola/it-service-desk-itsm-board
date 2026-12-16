(() => {
  const STORAGE_KEY = "itsm_board_state_v1";

  const SLA_RULES = {
    P1: { responseMin: 15, resolutionMin: 240, label: "15m resp / 4h res", short: "4h res" },
    P2: { responseMin: 30, resolutionMin: 480, label: "30m resp / 8h res", short: "8h res" },
    P3: { responseMin: 120, resolutionMin: 1440, label: "2h resp / 24h res", short: "24h res" },
    P4: { responseMin: 240, resolutionMin: 4320, label: "4h resp / 72h res", short: "72h res" }
  };

  const STATUS_FLOW = ["Open", "Investigating", "Resolved", "Closed"];

  function getDefaultState() {
    return {
      activeTab: "incidents",
      nextSeq: 108,
      tickets: [
        {
          id: "INC-1041",
          type: "Incident",
          priority: "P1",
          title: "ERP General Ledger Posting Queue Timeout",
          service: "ERP Finance Core",
          requester: "Treasury Ops",
          status: "Investigating",
          elapsedMin: 145,
          notes: "Deadlock observed on batch settlement worker; failover node warming.",
          createdAt: "2026-12-08T08:15:00Z"
        },
        {
          id: "INC-1042",
          type: "Incident",
          priority: "P2",
          title: "SAML SSO Assertion Skew for Regional Branch Users",
          service: "Identity & SSO (IAM)",
          requester: "Branch Support",
          status: "Open",
          elapsedMin: 390,
          notes: "NTP drift suspected on IdP edge proxy #2.",
          createdAt: "2026-12-08T06:30:00Z"
        },
        {
          id: "REQ-1043",
          type: "Service Request",
          priority: "P3",
          title: "Provision Read-Only Warehouse Role for Audit Analyst",
          service: "Cloud Kubernetes Prod",
          requester: "Internal Audit",
          status: "Open",
          elapsedMin: 310,
          notes: "Manager approval attached; awaiting IAM RBAC bind.",
          createdAt: "2026-12-08T05:20:00Z"
        },
        {
          id: "INC-1044",
          type: "Incident",
          priority: "P1",
          title: "Payment Webhook Latency Spike > 8s",
          service: "Customer CRM Portal",
          requester: "Gateway Monitor",
          status: "Resolved",
          elapsedMin: 112,
          notes: "Connection pool saturation cleared after scaling read replicas.",
          createdAt: "2026-12-07T19:00:00Z"
        },
        {
          id: "INC-1045",
          type: "Incident",
          priority: "P2",
          title: "Split-Tunnel VPN DNS Resolution Failure",
          service: "Corporate VPN & SD-WAN",
          requester: "Field Engineering",
          status: "Resolved",
          elapsedMin: 530,
          notes: "Updated split-DNS forwarder zone; breached 8h target by 50m.",
          createdAt: "2026-12-07T14:10:00Z"
        },
        {
          id: "REQ-1046",
          type: "Service Request",
          priority: "P4",
          title: "Renew Internal TLS Wildcard Certificate (Staging)",
          service: "Cloud Kubernetes Prod",
          requester: "Platform Team",
          status: "Closed",
          elapsedMin: 640,
          notes: "Rotated via cert-manager and verified ingress endpoints.",
          createdAt: "2026-12-06T11:00:00Z"
        },
        {
          id: "INC-1047",
          type: "Incident",
          priority: "P3",
          title: "CRM Export Job Truncating UTF-8 Diacritics",
          service: "Customer CRM Portal",
          requester: "Sales Operations",
          status: "Investigating",
          elapsedMin: 420,
          notes: "Reproduced in staging; patch queued for CSV serializer.",
          createdAt: "2026-12-08T03:00:00Z"
        }
      ],
      changes: [
        {
          id: "CHG-301",
          title: "Upgrade Core IdP Signing Certificate & Rotate Keys",
          service: "Identity & SSO (IAM)",
          riskScore: 68,
          classification: "High Risk · ECAB / CAB",
          status: "CAB Review"
        },
        {
          id: "CHG-302",
          title: "Increase ERP Connection Pool Max to 250",
          service: "ERP Finance Core",
          riskScore: 34,
          classification: "Normal Change · CAB Review",
          status: "Approved"
        },
        {
          id: "CHG-303",
          title: "Apply Monthly OS Patch Set on Staging Nodes",
          service: "Cloud Kubernetes Prod",
          riskScore: 18,
          classification: "Standard Pre-Approved",
          status: "Implemented"
        }
      ],
      problems: [
        {
          id: "PRB-201",
          priority: "P1",
          title: "Recurring DB Deadlocks During End-of-Day Ledger Consolidation",
          workaround: "Serialize batch worker threads to concurrency=2 during 17:00–18:00 window.",
          linkedIncidents: ["INC-1041", "INC-0998"],
          status: "Investigating"
        },
        {
          id: "PRB-202",
          priority: "P2",
          title: "IdP Edge Proxy NTP Drift on Cold VM Restart",
          workaround: "Force chronyd sync hook in cloud-init boot sequence.",
          linkedIncidents: ["INC-1042"],
          status: "Known Error"
        }
      ]
    };
  }

  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.tickets)) return parsed;
      }
    } catch (_) {}
    return getDefaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function getSlaHealth(ticket) {
    const rule = SLA_RULES[ticket.priority] || SLA_RULES.P3;
    const ratio = ticket.elapsedMin / rule.resolutionMin;
    if (ratio > 1) {
      return { code: "breach", label: "Breached", pct: 100, ratio };
    }
    if (ratio >= 0.75 && (ticket.status === "Open" || ticket.status === "Investigating")) {
      return { code: "risk", label: "At Risk", pct: Math.round(ratio * 100), ratio };
    }
    return { code: "ok", label: "Within SLA", pct: Math.min(100, Math.round(ratio * 100)), ratio };
  }

  function formatMinutes(min) {
    if (min < 60) return `${min}m`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setDateHeader() {
    const el = document.getElementById("live-date-chip");
    if (!el) return;
    const now = new Date();
    el.textContent = now.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function renderKPIs() {
    const active = state.tickets.filter(t => t.status === "Open" || t.status === "Investigating");
    const criticalActive = active.filter(t => t.priority === "P1" || t.priority === "P2");
    const total = state.tickets.length;
    const withinSla = state.tickets.filter(t => getSlaHealth(t).code !== "breach").length;
    const slaPct = total ? Math.round((withinSla / total) * 100) : 100;

    const resolved = state.tickets.filter(t => t.status === "Resolved" || t.status === "Closed");
    const avgMin = resolved.length
      ? Math.round(resolved.reduce((acc, t) => acc + t.elapsedMin, 0) / resolved.length)
      : 0;

    document.getElementById("kpi-active-count").textContent = String(active.length);
    document.getElementById("kpi-active-sub").textContent = `${total} total logged`;
    document.getElementById("kpi-sla-rate").textContent = `${slaPct}%`;
    document.getElementById("kpi-sla-sub").textContent = `${withinSla} of ${total} on target`;
    const slaBar = document.getElementById("kpi-sla-bar");
    if (slaBar) slaBar.style.width = `${slaPct}%`;

    document.getElementById("kpi-critical-count").textContent = String(criticalActive.length);
    document.getElementById("kpi-critical-sub").textContent = criticalActive.length ? "Needs immediate triage" : "All clear";
    document.getElementById("kpi-avg-resolution").textContent = resolved.length ? formatMinutes(avgMin) : "—";

    document.getElementById("badge-incidents").textContent = String(state.tickets.length);
    document.getElementById("badge-changes").textContent = String(state.changes.length);
    document.getElementById("badge-problems").textContent = String(state.problems.length);

    // Mini activity spark bars derived from ticket counts by priority + status
    const spark = document.getElementById("queue-spark");
    if (spark) {
      const buckets = ["P1", "P2", "P3", "P4"].map(p => state.tickets.filter(t => t.priority === p).length);
      const activeBuckets = ["Open", "Investigating", "Resolved", "Closed"].map(s => state.tickets.filter(t => t.status === s).length);
      const series = [...buckets, ...activeBuckets];
      const max = Math.max(1, ...series);
      spark.innerHTML = series.map((val, idx) => {
        const h = Math.max(20, Math.round((val / max) * 100));
        return `<span class="spark-bar ${idx < 2 && val > 0 ? "is-hot" : ""}" style="height:${h}%"></span>`;
      }).join("");
    }
  }

  function renderSlaChart() {
    const container = document.getElementById("sla-chart-container");
    const priorities = ["P1", "P2", "P3", "P4"];
    const total = state.tickets.length || 1;
    const compliantCount = state.tickets.filter(t => getSlaHealth(t).code !== "breach").length;
    const overallPct = Math.round((compliantCount / total) * 100);

    const radius = 44;
    const circ = 2 * Math.PI * radius;
    const dash = (overallPct / 100) * circ;

    const rowsHtml = priorities.map(p => {
      const subset = state.tickets.filter(t => t.priority === p);
      const ok = subset.filter(t => getSlaHealth(t).code === "ok").length;
      const risk = subset.filter(t => getSlaHealth(t).code === "risk").length;
      const breach = subset.filter(t => getSlaHealth(t).code === "breach").length;
      const pTotal = subset.length;
      const pPct = pTotal ? Math.round(((ok + risk) / pTotal) * 100) : 100;

      const okPct = pTotal ? (ok / pTotal) * 100 : 100;
      const riskPct = pTotal ? (risk / pTotal) * 100 : 0;
      const breachPct = pTotal ? (breach / pTotal) * 100 : 0;

      return `
        <div class="sla-row">
          <div class="sla-row-prio">${p} <span>(${pTotal})</span></div>
          <div class="sla-row-target">${SLA_RULES[p].short}</div>
          <div class="sla-track" role="img" aria-label="${p}: ${pPct}% compliant">
            ${okPct > 0 ? `<div class="sla-seg-ok" style="width:${okPct.toFixed(1)}%"></div>` : ""}
            ${riskPct > 0 ? `<div class="sla-seg-risk" style="width:${riskPct.toFixed(1)}%"></div>` : ""}
            ${breachPct > 0 ? `<div class="sla-seg-breach" style="width:${breachPct.toFixed(1)}%"></div>` : ""}
          </div>
          <div class="sla-row-pct">${pPct}%</div>
        </div>
      `;
    }).join("");

    container.innerHTML = `
      <div class="sla-donut-wrap">
        <svg viewBox="0 0 112 112" role="img" aria-label="Overall SLA Compliance ${overallPct}%">
          <circle cx="56" cy="56" r="${radius}" fill="none" stroke="#edf0f5" stroke-width="10"/>
          <circle cx="56" cy="56" r="${radius}" fill="none" stroke="#16a34a" stroke-width="10"
            stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}"
            stroke-linecap="round" transform="rotate(-90 56 56)"/>
          <text x="56" y="54" text-anchor="middle" font-size="22" font-weight="700" font-family="Plus Jakarta Sans, sans-serif" fill="#131720">${overallPct}%</text>
          <text x="56" y="71" text-anchor="middle" font-size="10" font-weight="600" fill="#8892a4">ON TARGET</text>
        </svg>
      </div>
      <div class="sla-rows">${rowsHtml}</div>
    `;
  }

  function renderTimeline() {
    const container = document.getElementById("ops-timeline");
    if (!container) return;
    const recentTickets = state.tickets.slice(0, 3).map(t => {
      const sla = getSlaHealth(t);
      return {
        dot: `is-${sla.code}`,
        title: `${t.id} · ${t.title}`,
        meta: `${t.service} · ${formatMinutes(t.elapsedMin)} elapsed`,
        status: t.status
      };
    });
    const pendingCab = state.changes[0]
      ? [{
          dot: "is-info",
          title: `${state.changes[0].id} · ${state.changes[0].title}`,
          meta: `CAB Risk ${state.changes[0].riskScore}/100`,
          status: state.changes[0].status
        }]
      : [];

    const items = [...recentTickets, ...pendingCab];
    container.innerHTML = items.map(item => `
      <div class="timeline-item">
        <span class="tl-dot ${item.dot}" aria-hidden="true"></span>
        <div class="tl-body">
          <div class="tl-title">${escapeHtml(item.title)}</div>
          <div class="tl-meta">${escapeHtml(item.meta)}</div>
        </div>
        <span class="tl-status">${escapeHtml(item.status)}</span>
      </div>
    `).join("");
  }

  function renderIncidents() {
    const query = document.getElementById("search-input").value.trim().toLowerCase();
    const prio = document.getElementById("priority-filter").value;
    const tbody = document.getElementById("incidents-tbody");
    const emptyEl = document.getElementById("incidents-empty");

    const filtered = state.tickets.filter(t => {
      if (prio !== "ALL" && t.priority !== prio) return false;
      if (query) {
        const hay = `${t.id} ${t.title} ${t.service} ${t.requester} ${t.type}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = "";
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");
    tbody.innerHTML = filtered.map(t => {
      const sla = getSlaHealth(t);
      const rule = SLA_RULES[t.priority];
      const nextIdx = STATUS_FLOW.indexOf(t.status) + 1;
      const nextStatus = nextIdx < STATUS_FLOW.length ? STATUS_FLOW[nextIdx] : null;
      const statusClass = `status-${t.status.toLowerCase()}`;
      const barColor = sla.code === "breach" ? "#dc2626" : (sla.code === "risk" ? "#d97706" : "#16a34a");

      return `
        <tr data-ticket-id="${escapeHtml(t.id)}">
          <td>
            <div class="ticket-id">${escapeHtml(t.id)}</div>
            <div class="ticket-meta">${escapeHtml(t.type)} · ${escapeHtml(t.requester)}</div>
          </td>
          <td><span class="badge badge-${t.priority.toLowerCase()}">${escapeHtml(t.priority)}</span></td>
          <td>
            <div class="ticket-title">${escapeHtml(t.title)}</div>
            <div class="ticket-notes">${escapeHtml(t.service)} · ${escapeHtml(t.notes || "No triage notes.")}</div>
          </td>
          <td>
            <div><span class="badge badge-${sla.code}">${sla.label}</span> <span class="ticket-meta">${formatMinutes(t.elapsedMin)}</span></div>
            <div class="ticket-meta">${rule.label}</div>
            <div class="sla-bar-bg"><div class="sla-bar-fill" style="width:${sla.pct}%;background:${barColor}"></div></div>
          </td>
          <td><span class="status-pill ${statusClass}">${escapeHtml(t.status)}</span></td>
          <td>
            ${nextStatus
              ? `<button class="btn btn-soft btn-sm btn-advance" data-id="${escapeHtml(t.id)}" type="button">Move to ${nextStatus}</button>`
              : `<span class="ticket-meta">Completed</span>`
            }
          </td>
        </tr>
      `;
    }).join("");
  }

  function renderChanges() {
    const tbody = document.getElementById("changes-tbody");
    tbody.innerHTML = state.changes.map(c => {
      const badgeCls = c.riskScore >= 60 ? "badge-high" : (c.riskScore >= 30 ? "badge-medium" : "badge-low");
      const statusCls = c.status === "Implemented" || c.status === "Approved" ? "status-approved" : "status-cab-review";
      const nextAction = c.status === "CAB Review"
        ? "Approve RFC"
        : (c.status === "Approved" ? "Mark Implemented" : null);

      return `
        <tr>
          <td><span class="ticket-id">${escapeHtml(c.id)}</span></td>
          <td>
            <div class="ticket-title">${escapeHtml(c.title)}</div>
            <div class="ticket-meta">${escapeHtml(c.service)} · ${escapeHtml(c.classification)}</div>
          </td>
          <td><span class="badge ${badgeCls}">${c.riskScore} / 100</span></td>
          <td><span class="status-pill ${statusCls}">${escapeHtml(c.status)}</span></td>
          <td>
            ${nextAction
              ? `<button class="btn btn-soft btn-sm btn-change-advance" data-id="${escapeHtml(c.id)}" type="button">${nextAction}</button>`
              : `<span class="ticket-meta">Closed</span>`
            }
          </td>
        </tr>
      `;
    }).join("");
  }

  function renderProblems() {
    const tbody = document.getElementById("problems-tbody");
    tbody.innerHTML = state.problems.map(p => {
      const next = p.status === "Investigating" ? "Mark Known Error" : (p.status === "Known Error" ? "Resolve Root Cause" : null);
      const statusCls = p.status === "Root Cause Resolved" ? "status-resolved" : "status-investigating";
      return `
        <tr>
          <td><span class="ticket-id">${escapeHtml(p.id)}</span></td>
          <td><span class="badge badge-${p.priority.toLowerCase()}">${escapeHtml(p.priority)}</span></td>
          <td>
            <div class="ticket-title">${escapeHtml(p.title)}</div>
            <div class="ticket-notes">Workaround: ${escapeHtml(p.workaround)}</div>
          </td>
          <td><span class="ticket-meta">${escapeHtml(p.linkedIncidents.join(", "))}</span></td>
          <td><span class="status-pill ${statusCls}">${escapeHtml(p.status)}</span></td>
          <td>
            ${next
              ? `<button class="btn btn-soft btn-sm btn-problem-advance" data-id="${escapeHtml(p.id)}" type="button">${next}</button>`
              : `<span class="ticket-meta">Closed</span>`
            }
          </td>
        </tr>
      `;
    }).join("");
  }

  function computeCabRisk() {
    const blast = Number(document.getElementById("risk-blast").value);
    const rollback = Number(document.getElementById("risk-rollback").value);
    const downtime = Number(document.getElementById("risk-downtime").value);
    const security = Number(document.getElementById("risk-security").value);
    const testing = Number(document.getElementById("risk-testing").value);

    document.getElementById("val-blast").textContent = String(blast);
    document.getElementById("val-rollback").textContent = String(rollback);
    document.getElementById("val-downtime").textContent = String(downtime);
    document.getElementById("val-security").textContent = String(security);
    document.getElementById("val-testing").textContent = String(testing);

    const invTesting = 6 - testing;
    const raw = (blast * 5) + (rollback * 4) + (downtime * 4) + (security * 4) + (invTesting * 3);
    const score = Math.min(100, Math.max(5, raw));

    let label = "Standard Pre-Approved";
    let cls = "badge-low";
    if (score >= 65) {
      label = "High Risk · ECAB / CAB";
      cls = "badge-high";
    } else if (score >= 35) {
      label = "Normal Change · CAB Review";
      cls = "badge-medium";
    }

    document.getElementById("cab-score-val").textContent = String(score);
    const badge = document.getElementById("cab-class-badge");
    badge.className = `badge ${cls}`;
    badge.textContent = label;
    return { score, label };
  }

  function setTab(tabName) {
    state.activeTab = tabName;
    saveState();
    document.querySelectorAll(".tab-btn").forEach(btn => {
      const isMatch = btn.dataset.tab === tabName;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", isMatch ? "true" : "false");
    });
    document.getElementById("view-incidents").classList.toggle("hidden", tabName !== "incidents");
    document.getElementById("view-changes").classList.toggle("hidden", tabName !== "changes");
    document.getElementById("view-problems").classList.toggle("hidden", tabName !== "problems");
  }

  function renderAll() {
    renderKPIs();
    renderSlaChart();
    renderTimeline();
    renderIncidents();
    renderChanges();
    renderProblems();
    setTab(state.activeTab || "incidents");
  }

  function exportCsv() {
    const headers = ["ID", "Type", "Priority", "Title", "Service", "Requester", "Status", "ElapsedMin", "SLAHealth"];
    const rows = state.tickets.map(t => {
      const sla = getSlaHealth(t).label;
      return [t.id, t.type, t.priority, t.title, t.service, t.requester, t.status, t.elapsedMin, sla]
        .map(v => `"${String(v).replace(/"/g, '""')}"`).join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "itsm-service-desk-export.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function resetDemo() {
    state = getDefaultState();
    saveState();
    renderAll();
  }

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => setTab(btn.dataset.tab));
  });

  document.querySelectorAll(".prio-pill").forEach(pill => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".prio-pill").forEach(p => p.classList.remove("is-active"));
      pill.classList.add("is-active");
      document.getElementById("priority-filter").value = pill.dataset.prio;
      renderIncidents();
      if (state.activeTab !== "incidents") setTab("incidents");
    });
  });

  document.getElementById("search-input").addEventListener("input", renderIncidents);
  document.getElementById("priority-filter").addEventListener("change", renderIncidents);

  document.getElementById("incidents-tbody").addEventListener("click", e => {
    const btn = e.target.closest(".btn-advance");
    if (!btn) return;
    const ticket = state.tickets.find(t => t.id === btn.dataset.id);
    if (!ticket) return;
    const idx = STATUS_FLOW.indexOf(ticket.status);
    if (idx >= 0 && idx + 1 < STATUS_FLOW.length) {
      ticket.status = STATUS_FLOW[idx + 1];
      saveState();
      renderAll();
    }
  });

  document.getElementById("changes-tbody").addEventListener("click", e => {
    const btn = e.target.closest(".btn-change-advance");
    if (!btn) return;
    const chg = state.changes.find(c => c.id === btn.dataset.id);
    if (!chg) return;
    chg.status = chg.status === "CAB Review" ? "Approved" : "Implemented";
    saveState();
    renderAll();
  });

  document.getElementById("problems-tbody").addEventListener("click", e => {
    const btn = e.target.closest(".btn-problem-advance");
    if (!btn) return;
    const prb = state.problems.find(p => p.id === btn.dataset.id);
    if (!prb) return;
    prb.status = prb.status === "Investigating" ? "Known Error" : "Root Cause Resolved";
    saveState();
    renderAll();
  });

  const modal = document.getElementById("ticket-modal");
  document.getElementById("btn-open-modal").addEventListener("click", () => {
    modal.classList.remove("hidden");
    document.getElementById("t-title").focus();
  });
  function closeModal() {
    modal.classList.add("hidden");
  }
  document.getElementById("btn-close-modal").addEventListener("click", closeModal);
  document.getElementById("btn-cancel-modal").addEventListener("click", closeModal);
  modal.addEventListener("click", e => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeModal();
  });

  document.getElementById("ticket-form").addEventListener("submit", e => {
    e.preventDefault();
    const type = document.getElementById("t-type").value;
    const priority = document.getElementById("t-priority").value;
    const title = document.getElementById("t-title").value.trim();
    const service = document.getElementById("t-service").value;
    const requester = document.getElementById("t-requester").value.trim() || "Service Desk";
    const notes = document.getElementById("t-notes").value.trim();

    if (!title) return;
    state.nextSeq += 1;

    if (type === "Problem") {
      state.problems.unshift({
        id: `PRB-${state.nextSeq}`,
        priority,
        title,
        workaround: notes || "Investigation initiated.",
        linkedIncidents: ["New"],
        status: "Investigating"
      });
      state.activeTab = "problems";
    } else {
      const prefix = type === "Service Request" ? "REQ" : "INC";
      state.tickets.unshift({
        id: `${prefix}-1${state.nextSeq}`,
        type,
        priority,
        title,
        service,
        requester,
        status: "Open",
        elapsedMin: 12,
        notes: notes || "Logged via Service Desk portal.",
        createdAt: new Date().toISOString()
      });
      state.activeTab = "incidents";
    }

    document.getElementById("ticket-form").reset();
    closeModal();
    saveState();
    renderAll();
  });

  ["risk-blast", "risk-rollback", "risk-downtime", "risk-security", "risk-testing"].forEach(id => {
    document.getElementById(id).addEventListener("input", computeCabRisk);
  });

  document.getElementById("cab-form").addEventListener("submit", e => {
    e.preventDefault();
    const title = document.getElementById("cab-title").value.trim();
    const service = document.getElementById("cab-service").value.trim() || "Enterprise Core";
    if (!title) return;
    const { score, label } = computeCabRisk();
    state.nextSeq += 1;
    state.changes.unshift({
      id: `CHG-${300 + state.nextSeq}`,
      title,
      service,
      riskScore: score,
      classification: label,
      status: score < 35 ? "Approved" : "CAB Review"
    });
    document.getElementById("cab-title").value = "";
    saveState();
    renderAll();
  });

  document.getElementById("btn-export-csv").addEventListener("click", exportCsv);
  document.getElementById("btn-reset-demo").addEventListener("click", resetDemo);
  const expM = document.getElementById("btn-export-csv-m");
  const rstM = document.getElementById("btn-reset-demo-m");
  if (expM) expM.addEventListener("click", exportCsv);
  if (rstM) rstM.addEventListener("click", resetDemo);

  setDateHeader();
  computeCabRisk();
  renderAll();
})();
