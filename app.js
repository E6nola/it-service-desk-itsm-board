(() => {
  const STORAGE_KEY = "itsm_board_state_v1";

  const SLA_RULES = {
    P1: { responseMin: 15, resolutionMin: 240, label: "15m resp / 4h res", short: "4h target" },
    P2: { responseMin: 30, resolutionMin: 480, label: "30m resp / 8h res", short: "8h target" },
    P3: { responseMin: 120, resolutionMin: 1440, label: "2h resp / 24h res", short: "24h target" },
    P4: { responseMin: 240, resolutionMin: 4320, label: "4h resp / 72h res", short: "72h target" }
  };

  const STATUS_FLOW = ["Open", "Investigating", "Resolved", "Closed"];

  let activePriority = "ALL";
  let railMode = "stream";
  let feedbackTimer = null;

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
          workaround: "Serialize batch worker threads to concurrency=2 during 17:00-18:00 window.",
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
        if (parsed && Array.isArray(parsed.tickets) && Array.isArray(parsed.changes) && Array.isArray(parsed.problems)) {
          return parsed;
        }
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
    const diffMin = rule.resolutionMin - ticket.elapsedMin;

    if (ratio > 1) {
      return {
        code: "breach",
        label: "Breached",
        pct: 100,
        ratio,
        remainingText: `${formatMinutes(Math.abs(diffMin))} overdue`
      };
    }

    const isOpen = ticket.status === "Open" || ticket.status === "Investigating";
    if (ratio >= 0.75 && isOpen) {
      return {
        code: "risk",
        label: "At Risk",
        pct: Math.round(ratio * 100),
        ratio,
        remainingText: `${formatMinutes(diffMin)} left`
      };
    }

    return {
      code: "ok",
      label: "Within SLA",
      pct: Math.min(100, Math.round(ratio * 100)),
      ratio,
      remainingText: isOpen ? `${formatMinutes(diffMin)} left` : "Met target"
    };
  }

  function formatMinutes(min) {
    const safe = Math.max(0, Math.round(min));
    if (safe < 60) return `${safe}m`;
    const h = Math.floor(safe / 60);
    const m = safe % 60;
    return m ? `${h}h ${String(m).padStart(2, "0")}m` : `${h}h`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function announce(message) {
    const bar = document.getElementById("live-feedback");
    if (!bar) return;
    bar.textContent = message;
    bar.classList.add("is-visible");
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      bar.classList.remove("is-visible");
    }, 2800);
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
    const total = state.tickets.length;
    const active = state.tickets.filter(t => t.status === "Open" || t.status === "Investigating");
    const criticalActive = active.filter(t => t.priority === "P1" || t.priority === "P2");
    const withinSla = state.tickets.filter(t => getSlaHealth(t).code !== "breach").length;
    const atRiskCount = state.tickets.filter(t => getSlaHealth(t).code === "risk").length;
    const breachCount = total - withinSla;
    const slaPct = total ? Math.round((withinSla / total) * 100) : 100;

    const resolved = state.tickets.filter(t => t.status === "Resolved" || t.status === "Closed");
    const avgMin = resolved.length
      ? Math.round(resolved.reduce((acc, t) => acc + t.elapsedMin, 0) / resolved.length)
      : 0;

    const pendingCab = state.changes.filter(c => c.status === "CAB Review").length;

    const slaRateEl = document.getElementById("kpi-sla-rate");
    const slaTagEl = document.getElementById("kpi-sla-tag");
    const slaSubEl = document.getElementById("kpi-sla-sub");

    slaRateEl.textContent = `${slaPct}%`;
    slaSubEl.textContent = `${withinSla} of ${total} tickets within resolution target`;

    if (slaPct < 80) {
      slaTagEl.textContent = "BREACH ALERT";
      slaTagEl.classList.add("is-breach");
    } else if (atRiskCount > 0 || breachCount > 0) {
      slaTagEl.textContent = "SLA WATCH";
      slaTagEl.classList.remove("is-breach");
    } else {
      slaTagEl.textContent = "SLA HEALTHY";
      slaTagEl.classList.remove("is-breach");
    }

    document.getElementById("kpi-critical-count").textContent = String(criticalActive.length);
    document.getElementById("kpi-critical-sub").textContent = criticalActive.length
      ? "Immediate 15m to 30m triage"
      : "No active P1 or P2 tickets";

    document.getElementById("kpi-avg-resolution").textContent = resolved.length ? formatMinutes(avgMin) : "0m";
    document.getElementById("kpi-avg-sub").textContent = resolved.length
      ? `${resolved.length} resolved · ${active.length} active`
      : "No resolved records yet";

    document.getElementById("kpi-cab-count").textContent = String(pendingCab);
    document.getElementById("kpi-active-sub").textContent = `${state.changes.length} RFCs · ${active.length} open tickets`;

    document.getElementById("badge-incidents").textContent = String(total);
    document.getElementById("badge-changes").textContent = String(state.changes.length);
    document.getElementById("badge-problems").textContent = String(state.problems.length);

    // Sync Tri-Band Noir Posture Slab
    document.getElementById("slab-within").textContent = `${withinSla} / ${total}`;
    document.getElementById("slab-alerts").textContent = `${atRiskCount} Risk · ${breachCount} Breach`;
    document.getElementById("slab-open").textContent = `${active.length} Open · ${pendingCab} CAB`;
    document.getElementById("slab-sla-pct").textContent = `${slaPct}%`;
  }

  function renderProportionalTapeAndMatrix() {
    const tapeEl = document.getElementById("sla-proportional-tape");
    const summaryEl = document.getElementById("sla-tape-summary");
    const matrixEl = document.getElementById("prio-sla-matrix");

    const total = state.tickets.length;
    let breached = 0;
    let activeEscalated = 0;
    let queued = 0;
    let resolvedClean = 0;

    state.tickets.forEach(t => {
      const sla = getSlaHealth(t);
      if (sla.code === "breach") {
        breached += 1;
      } else if (t.status === "Resolved" || t.status === "Closed") {
        resolvedClean += 1;
      } else if (t.status === "Investigating" || sla.code === "risk") {
        activeEscalated += 1;
      } else {
        queued += 1;
      }
    });

    const segments = [
      { key: "resolved", label: "Resolved", count: resolvedClean, cls: "tape-seg-resolved" },
      { key: "active", label: "Active", count: activeEscalated, cls: "tape-seg-active" },
      { key: "queued", label: "Queued", count: queued, cls: "tape-seg-queued" },
      { key: "breach", label: "Breach", count: breached, cls: "tape-seg-breach" }
    ].filter(s => s.count > 0);

    if (!total) {
      tapeEl.innerHTML = `<div class="tape-seg tape-seg-queued" style="width:100%">No active records</div>`;
      tapeEl.setAttribute("aria-label", "No tickets logged");
      summaryEl.textContent = "No tickets currently logged.";
    } else {
      tapeEl.innerHTML = segments.map(seg => {
        const pct = Math.round((seg.count / total) * 100);
        const exactWidth = (seg.count / total) * 100;
        const caption = exactWidth >= 18 ? `${seg.label} ${pct}%` : `${pct}%`;
        return `<div class="tape-seg ${seg.cls}" style="width:${exactWidth.toFixed(2)}%" title="${seg.label}: ${seg.count} (${pct}%)">${caption}</div>`;
      }).join("");

      const summaryText = segments
        .map(seg => `${seg.label}: ${seg.count} (${Math.round((seg.count / total) * 100)}%)`)
        .join(", ");
      tapeEl.setAttribute("aria-label", `SLA portfolio composition: ${summaryText}`);
      summaryEl.textContent = `SLA portfolio breakdown across ${total} records: ${summaryText}.`;
    }

    const priorities = ["P1", "P2", "P3", "P4"];
    matrixEl.innerHTML = priorities.map(p => {
      const subset = state.tickets.filter(t => t.priority === p);
      const count = subset.length;
      const ok = subset.filter(t => getSlaHealth(t).code === "ok").length;
      const risk = subset.filter(t => getSlaHealth(t).code === "risk").length;
      const breach = subset.filter(t => getSlaHealth(t).code === "breach").length;
      const compliantPct = count ? Math.round(((ok + risk) / count) * 100) : 100;

      const okW = count ? (ok / count) * 100 : 100;
      const riskW = count ? (risk / count) * 100 : 0;
      const breachW = count ? (breach / count) * 100 : 0;

      return `
        <div class="prio-sla-cell">
          <div class="prio-cell-head">
            <span class="prio-code">${p}</span>
            <span class="prio-pct">${compliantPct}%</span>
          </div>
          <div class="prio-bar-track" role="img" aria-label="${p} compliance ${compliantPct} percent across ${count} records">
            ${okW > 0 ? `<div class="prio-bar-ok" style="width:${okW.toFixed(1)}%"></div>` : ""}
            ${riskW > 0 ? `<div class="prio-bar-risk" style="width:${riskW.toFixed(1)}%"></div>` : ""}
            ${breachW > 0 ? `<div class="prio-bar-breach" style="width:${breachW.toFixed(1)}%"></div>` : ""}
          </div>
          <div class="prio-meta-line">
            <span>${SLA_RULES[p].short}</span>
            <span>${count} ${count === 1 ? "ticket" : "tickets"}</span>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderTimeline() {
    const container = document.getElementById("ops-timeline");
    if (!container) return;

    const recentTickets = state.tickets.slice(0, 3).map(t => {
      const sla = getSlaHealth(t);
      const isRisk = sla.code === "risk";
      const isBreach = sla.code === "breach";
      return {
        targetTab: "incidents",
        dot: `is-${sla.code}`,
        title: `${t.id} · ${t.title}`,
        meta: `${t.priority} · ${t.service} · ${formatMinutes(t.elapsedMin)} elapsed`,
        status: isBreach ? "Breached" : (isRisk ? "At Risk" : t.status),
        statusTone: isBreach ? "is-breach" : (isRisk ? "is-solar" : "")
      };
    });

    const pendingChanges = state.changes
      .filter(c => c.status !== "Implemented")
      .slice(0, 1)
      .map(c => ({
        targetTab: "changes",
        dot: "is-cab",
        title: `${c.id} · ${c.title}`,
        meta: `CAB Risk ${c.riskScore}/100 · ${c.service}`,
        status: c.status,
        statusTone: c.status === "CAB Review" ? "is-solar" : ""
      }));

    const items = [...recentTickets, ...pendingChanges];

    if (!items.length) {
      container.innerHTML = `<p class="tl-meta">No live operations events recorded.</p>`;
      return;
    }

    container.innerHTML = items.map(item => `
      <button type="button" class="timeline-row" data-jump-tab="${item.targetTab}">
        <span class="tl-dot ${item.dot}" aria-hidden="true"></span>
        <span>
          <span class="tl-title" style="display:block">${escapeHtml(item.title)}</span>
          <span class="tl-meta" style="display:block">${escapeHtml(item.meta)}</span>
        </span>
        <span class="tl-status ${item.statusTone}">${escapeHtml(item.status)}</span>
      </button>
    `).join("");
  }

  function renderIncidents() {
    const query = (document.getElementById("search-input").value || "").trim().toLowerCase();
    const tbody = document.getElementById("incidents-tbody");
    const emptyEl = document.getElementById("incidents-empty");
    const countLabel = document.getElementById("incidents-count-label");

    const filtered = state.tickets.filter(t => {
      if (activePriority !== "ALL" && activePriority !== "CAB" && t.priority !== activePriority) {
        return false;
      }
      if (query) {
        const hay = `${t.id} ${t.title} ${t.service} ${t.requester} ${t.type} ${t.notes || ""}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (countLabel) {
      countLabel.textContent = `${filtered.length} of ${state.tickets.length} records`;
    }

    if (!filtered.length) {
      tbody.innerHTML = "";
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");
    tbody.innerHTML = filtered.map((t, index) => {
      const sla = getSlaHealth(t);
      const rule = SLA_RULES[t.priority] || SLA_RULES.P3;
      const nextIdx = STATUS_FLOW.indexOf(t.status) + 1;
      const nextStatus = nextIdx < STATUS_FLOW.length ? STATUS_FLOW[nextIdx] : null;
      const rowNum = String(index + 1).padStart(2, "0");

      const isAttention = sla.code === "risk" || sla.code === "breach";
      const dotClass = sla.code === "breach"
        ? "dot-breach"
        : (sla.code === "risk" ? "dot-active" : "dot-nominal");

      const statusDot = t.status === "Investigating"
        ? "dot-active"
        : (t.status === "Open" ? "dot-queued" : "dot-nominal");

      return `
        <tr class="${isAttention ? "is-attention" : ""}" data-ticket-id="${escapeHtml(t.id)}">
          <td class="col-record" data-label="Record">
            <div class="row-index-cell">
              <span class="row-num">${rowNum}</span>
              <span class="ticket-id">${escapeHtml(t.id)}</span>
              <span class="sn-stamp stamp-${t.priority.toLowerCase()}">${escapeHtml(t.priority)}</span>
            </div>
            <div class="ticket-meta">${escapeHtml(t.type)} · ${escapeHtml(t.requester)}</div>
          </td>
          <td class="col-summary" data-label="Summary">
            <div class="ticket-title">${escapeHtml(t.title)}</div>
            <div class="ticket-notes">${escapeHtml(t.service)} · ${escapeHtml(t.notes || "No triage notes logged.")}</div>
          </td>
          <td class="col-sla" data-label="SLA Health">
            <div class="status-inline ${sla.code === "breach" ? "is-breach" : ""}">
              <span class="status-dot ${dotClass}" aria-hidden="true"></span>
              <span>${sla.label}</span>
            </div>
            <div class="sla-window-line">${formatMinutes(t.elapsedMin)} · ${sla.remainingText}</div>
            <div class="sla-window-line">${rule.label}</div>
            <div class="sla-burn-track" aria-hidden="true">
              <div class="sla-burn-fill burn-${sla.code}" style="width:${sla.pct}%"></div>
            </div>
          </td>
          <td class="col-workflow" data-label="Workflow">
            <div class="workflow-stack">
              <div class="status-inline">
                <span class="status-dot ${statusDot}" aria-hidden="true"></span>
                <span>${escapeHtml(t.status)}</span>
              </div>
              ${nextStatus
                ? `<button class="btn-hairline btn-advance" data-id="${escapeHtml(t.id)}" type="button">Move to ${nextStatus}</button>`
                : `<span class="ticket-meta">Completed</span>`
              }
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function renderChanges() {
    const tbody = document.getElementById("changes-tbody");
    const countLabel = document.getElementById("changes-count-label");
    if (countLabel) {
      countLabel.textContent = `${state.changes.length} ${state.changes.length === 1 ? "RFC" : "RFCs"}`;
    }

    tbody.innerHTML = state.changes.map((c, index) => {
      const rowNum = String(index + 1).padStart(2, "0");
      const stampCls = c.riskScore >= 60 ? "stamp-high" : (c.riskScore >= 30 ? "stamp-medium" : "stamp-low");
      const statusDot = c.status === "CAB Review" ? "dot-active" : "dot-nominal";
      const nextAction = c.status === "CAB Review"
        ? "Approve RFC"
        : (c.status === "Approved" ? "Mark Implemented" : null);

      return `
        <tr class="${c.status === "CAB Review" ? "is-attention" : ""}">
          <td class="col-record" data-label="RFC">
            <div class="row-index-cell">
              <span class="row-num">${rowNum}</span>
              <span class="ticket-id">${escapeHtml(c.id)}</span>
            </div>
          </td>
          <td class="col-summary" data-label="Change">
            <div class="ticket-title">${escapeHtml(c.title)}</div>
            <div class="ticket-notes">${escapeHtml(c.service)} · ${escapeHtml(c.classification)}</div>
          </td>
          <td class="col-risk" data-label="Risk">
            <span class="sn-stamp ${stampCls}">${c.riskScore} / 100</span>
          </td>
          <td class="col-workflow" data-label="Governance">
            <div class="workflow-stack">
              <div class="status-inline">
                <span class="status-dot ${statusDot}" aria-hidden="true"></span>
                <span>${escapeHtml(c.status)}</span>
              </div>
              ${nextAction
                ? `<button class="btn-hairline btn-change-advance" data-id="${escapeHtml(c.id)}" type="button">${nextAction}</button>`
                : `<span class="ticket-meta">Closed</span>`
              }
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function renderProblems() {
    const tbody = document.getElementById("problems-tbody");
    const emptyEl = document.getElementById("problems-empty");
    const countLabel = document.getElementById("problems-count-label");
    if (countLabel) {
      countLabel.textContent = `${state.problems.length} ${state.problems.length === 1 ? "record" : "records"}`;
    }

    if (!state.problems.length) {
      tbody.innerHTML = "";
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");
    tbody.innerHTML = state.problems.map((p, index) => {
      const rowNum = String(index + 1).padStart(2, "0");
      const next = p.status === "Investigating"
        ? "Mark Known Error"
        : (p.status === "Known Error" ? "Resolve Root Cause" : null);
      const statusDot = p.status === "Root Cause Resolved" ? "dot-nominal" : "dot-active";

      return `
        <tr class="${p.status !== "Root Cause Resolved" ? "is-attention" : ""}">
          <td class="col-record" data-label="Problem">
            <div class="row-index-cell">
              <span class="row-num">${rowNum}</span>
              <span class="ticket-id">${escapeHtml(p.id)}</span>
              <span class="sn-stamp stamp-${p.priority.toLowerCase()}">${escapeHtml(p.priority)}</span>
            </div>
          </td>
          <td class="col-summary" data-label="Root Cause">
            <div class="ticket-title">${escapeHtml(p.title)}</div>
            <div class="ticket-notes">Workaround: ${escapeHtml(p.workaround)}</div>
          </td>
          <td class="col-linked" data-label="Linked">
            <span class="ticket-meta">${escapeHtml(p.linkedIncidents.join(", "))}</span>
          </td>
          <td class="col-workflow" data-label="Workflow">
            <div class="workflow-stack">
              <div class="status-inline">
                <span class="status-dot ${statusDot}" aria-hidden="true"></span>
                <span>${escapeHtml(p.status)}</span>
              </div>
              ${next
                ? `<button class="btn-hairline btn-problem-advance" data-id="${escapeHtml(p.id)}" type="button">${next}</button>`
                : `<span class="ticket-meta">Closed</span>`
              }
            </div>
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
    let cls = "stamp-low";
    if (score >= 65) {
      label = "High Risk · ECAB / CAB";
      cls = "stamp-high";
    } else if (score >= 35) {
      label = "Normal Change · CAB Review";
      cls = "stamp-medium";
    }

    document.getElementById("cab-score-val").textContent = String(score);
    const badge = document.getElementById("cab-class-badge");
    badge.className = `sn-stamp ${cls}`;
    badge.textContent = label;
    return { score, label };
  }

  function syncDiscStates() {
    document.querySelectorAll(".prio-disc").forEach(disc => {
      const val = disc.dataset.prio;
      const isSelected = state.activeTab === "changes"
        ? val === "CAB"
        : (state.activeTab === "incidents" && val === activePriority);
      disc.classList.toggle("is-active", isSelected);
      disc.setAttribute("aria-pressed", isSelected ? "true" : "false");
    });
  }

  function setTab(tabName) {
    state.activeTab = tabName;
    if (tabName === "incidents" && activePriority === "CAB") {
      activePriority = "ALL";
    }
    saveState();

    document.querySelectorAll(".tab-btn").forEach(btn => {
      const isMatch = btn.dataset.tab === tabName;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", isMatch ? "true" : "false");
    });

    document.getElementById("view-incidents").classList.toggle("hidden", tabName !== "incidents");
    document.getElementById("view-changes").classList.toggle("hidden", tabName !== "changes");
    document.getElementById("view-problems").classList.toggle("hidden", tabName !== "problems");

    syncDiscStates();
  }

  function setRailMode(mode, focusInput) {
    railMode = mode;
    const isDispatch = mode === "dispatch";
    document.getElementById("rail-stream-panel").classList.toggle("hidden", isDispatch);
    document.getElementById("rail-dispatch-panel").classList.toggle("hidden", !isDispatch);

    const streamBtn = document.getElementById("btn-rail-stream");
    const dispatchBtn = document.getElementById("btn-rail-dispatch");
    streamBtn.classList.toggle("is-active", !isDispatch);
    streamBtn.setAttribute("aria-pressed", !isDispatch ? "true" : "false");
    dispatchBtn.classList.toggle("is-active", isDispatch);
    dispatchBtn.setAttribute("aria-pressed", isDispatch ? "true" : "false");

    const ctaLabel = document.getElementById("tri-band-cta-label");
    if (ctaLabel) {
      ctaLabel.textContent = isDispatch ? "Submit Record Now" : "Log New Incident";
    }

    if (isDispatch && focusInput) {
      const titleInput = document.getElementById("t-title");
      if (titleInput) titleInput.focus();
    }
  }

  function renderAll() {
    renderKPIs();
    renderProportionalTapeAndMatrix();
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
    announce(`Exported ${state.tickets.length} ticket records to CSV`);
  }

  function resetDemo() {
    state = getDefaultState();
    activePriority = "ALL";
    document.getElementById("search-input").value = "";
    document.getElementById("ticket-error").classList.add("hidden");
    document.getElementById("cab-error").classList.add("hidden");
    setRailMode("stream", false);
    saveState();
    renderAll();
    announce("Demo dataset restored to initial ITIL baseline");
  }

  // Workspace Tab Navigation
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => setTab(btn.dataset.tab));
  });

  // Circular Priority & CAB View Discs
  document.querySelectorAll(".prio-disc").forEach(disc => {
    disc.addEventListener("click", () => {
      const val = disc.dataset.prio;
      if (val === "CAB") {
        setTab("changes");
        return;
      }
      activePriority = val;
      if (state.activeTab !== "incidents") {
        setTab("incidents");
      } else {
        syncDiscStates();
      }
      renderIncidents();
    });
  });

  document.getElementById("search-input").addEventListener("input", () => {
    if (state.activeTab !== "incidents") setTab("incidents");
    renderIncidents();
  });

  document.getElementById("btn-clear-filters").addEventListener("click", () => {
    activePriority = "ALL";
    document.getElementById("search-input").value = "";
    syncDiscStates();
    renderIncidents();
    announce("Queue filters cleared");
  });

  // Workflow Transitions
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
      announce(`${ticket.id} moved to ${ticket.status}`);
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
    announce(`${chg.id} updated to ${chg.status}`);
  });

  document.getElementById("problems-tbody").addEventListener("click", e => {
    const btn = e.target.closest(".btn-problem-advance");
    if (!btn) return;
    const prb = state.problems.find(p => p.id === btn.dataset.id);
    if (!prb) return;
    prb.status = prb.status === "Investigating" ? "Known Error" : "Root Cause Resolved";
    saveState();
    renderAll();
    announce(`${prb.id} updated to ${prb.status}`);
  });

  // Live Operations Timeline Click Jump
  document.getElementById("ops-timeline").addEventListener("click", e => {
    const row = e.target.closest(".timeline-row");
    if (!row) return;
    const target = row.dataset.jumpTab;
    if (target) setTab(target);
  });

  // Noir Rail Stream / Inline Dispatch Controls
  document.getElementById("btn-rail-stream").addEventListener("click", () => setRailMode("stream", false));
  document.getElementById("btn-rail-dispatch").addEventListener("click", () => setRailMode("dispatch", true));
  document.getElementById("btn-cancel-dispatch").addEventListener("click", () => {
    document.getElementById("ticket-error").classList.add("hidden");
    setRailMode("stream", false);
  });

  document.getElementById("btn-open-dispatch").addEventListener("click", () => {
    if (railMode === "dispatch") {
      document.getElementById("ticket-form").requestSubmit();
    } else {
      setRailMode("dispatch", true);
    }
  });

  document.getElementById("btn-mobile-dispatch").addEventListener("click", () => {
    setRailMode("dispatch", false);
    const rail = document.getElementById("noir-rail");
    if (rail) rail.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => {
      const titleInput = document.getElementById("t-title");
      if (titleInput) titleInput.focus();
    }, 280);
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && railMode === "dispatch") {
      setRailMode("stream", false);
    }
  });

  // Inline Incident / Service Request / Problem Form Submit
  document.getElementById("ticket-form").addEventListener("submit", e => {
    e.preventDefault();
    const errorEl = document.getElementById("ticket-error");
    const type = document.getElementById("t-type").value;
    const priority = document.getElementById("t-priority").value;
    const title = document.getElementById("t-title").value.trim();
    const service = document.getElementById("t-service").value;
    const requester = document.getElementById("t-requester").value.trim();
    const notes = document.getElementById("t-notes").value.trim();

    if (!title || !requester) {
      errorEl.textContent = !title
        ? "Enter a concise ticket summary before creating the record."
        : "Specify a requester or reporting team before submitting.";
      errorEl.classList.remove("hidden");
      errorEl.focus();
      return;
    }

    errorEl.classList.add("hidden");
    state.nextSeq += 1;

    if (type === "Problem") {
      const prbId = `PRB-${state.nextSeq}`;
      state.problems.unshift({
        id: prbId,
        priority,
        title,
        workaround: notes || "Root-cause investigation initiated.",
        linkedIncidents: ["New"],
        status: "Investigating"
      });
      state.activeTab = "problems";
      announce(`Logged problem record ${prbId}`);
    } else {
      const prefix = type === "Service Request" ? "REQ" : "INC";
      const recId = `${prefix}-1${state.nextSeq}`;
      state.tickets.unshift({
        id: recId,
        type,
        priority,
        title,
        service,
        requester,
        status: "Open",
        elapsedMin: 12,
        notes: notes || "Logged via DeskPulse operations dispatch.",
        createdAt: new Date().toISOString()
      });
      activePriority = "ALL";
      state.activeTab = "incidents";
      announce(`Dispatched ${recId} (${priority}) to queue`);
    }

    document.getElementById("ticket-form").reset();
    document.getElementById("t-requester").value = "Ops Monitoring";
    setRailMode("stream", false);
    saveState();
    renderAll();
  });

  // CAB Risk Calculator & Submit
  ["risk-blast", "risk-rollback", "risk-downtime", "risk-security", "risk-testing"].forEach(id => {
    document.getElementById(id).addEventListener("input", computeCabRisk);
  });

  document.getElementById("cab-form").addEventListener("submit", e => {
    e.preventDefault();
    const errorEl = document.getElementById("cab-error");
    const title = document.getElementById("cab-title").value.trim();
    const service = document.getElementById("cab-service").value.trim();

    if (!title || !service) {
      errorEl.textContent = !title
        ? "Provide a Change Title before submitting the RFC to CAB."
        : "Specify the Target CI or Service for this change request.";
      errorEl.classList.remove("hidden");
      errorEl.focus();
      return;
    }

    errorEl.classList.add("hidden");
    const { score, label } = computeCabRisk();
    state.nextSeq += 1;
    const chgId = `CHG-${300 + state.nextSeq}`;
    state.changes.unshift({
      id: chgId,
      title,
      service,
      riskScore: score,
      classification: label,
      status: score < 35 ? "Approved" : "CAB Review"
    });
    document.getElementById("cab-title").value = "";
    saveState();
    renderAll();
    announce(`Submitted ${chgId} with risk score ${score}/100`);
  });

  // Utilities: Export CSV, Print Sheet, Reset Demo
  document.getElementById("btn-export-csv").addEventListener("click", exportCsv);
  document.getElementById("btn-print-sheet").addEventListener("click", () => {
    announce("Opening print view");
    window.print();
  });
  document.getElementById("btn-reset-demo").addEventListener("click", resetDemo);

  setDateHeader();
  computeCabRisk();
  renderAll();
})();
