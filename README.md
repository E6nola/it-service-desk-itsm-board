# ITIL v4 Service Desk, Incident SLA & Change Request Portal

**Live Demo:** [https://e6nola.github.io/it-service-desk-itsm-board/](https://e6nola.github.io/it-service-desk-itsm-board/)

An interactive IT Service Management (ITSM) governance workbench built around ITIL v4 practices for Incident Management, SLA Compliance Monitoring, Change Enablement (CAB Risk Scoring), and Problem Root-Cause Tracking.

## Compare two incident priorities

1. In **Incidents & Requests**, filter the queue to P1 and note the response and resolution targets. Repeat with P3.
2. Compare the targets. A P1 incident has a 15-minute response target and a 4-hour resolution target. P3 allows 2 hours and 24 hours respectively.
3. Choose an open sample ticket and click **Move to Investigating**, then **Move to Resolved**. Check the updated status and priority breakdown.
4. Use **Export CSV** to compare the ticket record with the queue. A resolved ticket can still have missed its deadline.

## Key Capabilities

- **Incident & Service Request Queue (`P1`–`P4`)**: Priority badges, dynamic SLA response/resolution targets (`15m/4h`, `30m/8h`, `2h/24h`, `4h/72h`), and single-click status progression (`Open -> Investigating -> Resolved -> Closed`).
- **Live SLA Compliance SVG Analytics**: Dynamic compliance ring and P1–P4 breakdown bars recalculated on every ticket creation or status transition.
- **CAB Change Risk Score Calculator**: Weighted ITIL v4 risk assessment across blast radius, rollback complexity, expected downtime, security exposure, and test coverage, classifying changes into Standard, Normal, or Emergency CAB queues.
- **Problem & Known Error Database**: Tracks recurring incident clusters, workarounds, and root-cause resolution stages.
- **Persistence & Export**: Automatic `localStorage` persistence with Reset Demo and one-click CSV export.

## Information Systems Domain Context

Designed to demonstrate enterprise IT operations governance: aligning operational incident response with measurable Service Level Objectives (SLOs), formalizing change advisory risk thresholds before production deployment, and separating reactive incident restoration from proactive problem root-cause elimination.

## Tech Stack

- Vanilla HTML5, CSS3, ES6+ JavaScript (zero external dependencies)
- Inline SVG charts & responsive editorial light theme (`#FAF8F5` / `#12263A` / `#16587B`)

## Author

**Muhammad Sultan Hafidz Herawan (E6nola)**
