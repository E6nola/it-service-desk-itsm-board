# ITIL v4 Service Desk, Incident SLA & Change Request Portal

![it-service-desk-itsm-board preview](assets/preview.png)


**Live Demo:** [https://e6nola.github.io/it-service-desk-itsm-board/](https://e6nola.github.io/it-service-desk-itsm-board/)

An interactive IT Service Management (ITSM) governance workbench built around ITIL v4 practices for Incident Management, SLA Compliance Monitoring, Change Enablement (CAB Risk Scoring), and Problem Root-Cause Tracking.

## Compare two incident priorities

1. In **Incidents & Requests**, filter the queue to P1 and note the response and resolution targets. Repeat with P3.
2. Compare the targets. A P1 incident has a 15-minute response target and a 4-hour resolution target. P3 allows 2 hours and 24 hours respectively.
3. Choose an open sample ticket and click **Move to Investigating**, then **Move to Resolved**. Check the updated status and priority breakdown.
4. Use **Export CSV** to compare the ticket record with the queue. A resolved ticket can still have missed its deadline.

## Key Capabilities

- **Incident & Service Request Queue (`P1` to `P4`)**: Priority stamps, dynamic SLA response/resolution targets (`15m/4h`, `30m/8h`, `2h/24h`, `4h/72h`), live burn bars with remaining/overdue windows, and single-click workflow progression (`Open -> Investigating -> Resolved -> Closed`).
- **Swiss Proportional SLA Composition & P1-P4 Matrix**: Proportional SLA portfolio tape and priority compliance breakdown recalculated live on every ticket creation or transition.
- **Live Operations Stream & Inline Dispatch**: Noir operations rail displaying real-time triage events, SLA reference windows, inline ticket/problem dispatch composer, and an anchored Tri-Band SLA posture summary.
- **CAB Change Risk Score Calculator**: Weighted ITIL v4 risk assessment across blast radius, rollback complexity, expected downtime, security exposure, and test coverage, classifying changes into Standard, Normal, or Emergency CAB queues.
- **Problem & Known Error Database**: Tracks recurring incident clusters, workarounds, and root-cause resolution stages.
- **Persistence, Print & Export**: Automatic `localStorage` persistence with Reset Demo, printable broadsheet view, and one-click CSV export.

## Information Systems Domain Context

Designed to demonstrate enterprise IT operations governance: aligning operational incident response with measurable Service Level Objectives (SLOs), formalizing change advisory risk thresholds before production deployment, and separating reactive incident restoration from proactive problem root-cause elimination.

## Tech Stack

- Vanilla HTML5, CSS3, ES6+ JavaScript (zero external runtime dependencies)
- Editorial Swiss Broadsheet & Noir Operations Rail (`Bodoni Moda` + `Jost`, `#FFFFFF` / `#0A0A0A` / `#F8D028` / `#DFE1DD`)

## Author

**Muhammad Sultan Hafidz Herawan**
S1 Sistem Informasi · Fakultas Teknologi Cerdas (FTC) · Universitas Dian Nuswantoro (UDINUS)
