<div align="center">

<img src="manager.svg" alt="TUP Manager" width="380" max-width="100%">

<p align="center">
  <strong>Semantic Analysis Engine & Governance Core - TUP AIGSMP</strong>
</p>

[![License: MIT](https://img.shields.io/badge/License-MIT-00FFC2.svg?style=flat-square&logo=opensourceinitiative&logoColor=black)](../LICENSE)
[![Runtime: Python](https://img.shields.io/badge/Runtime-Python_3.11+-111111.svg?style=flat-square&logo=python&logoColor=00FFC2)]()
[![API: REST / gRPC](https://img.shields.io/badge/API-REST_%2F_gRPC-003BDE.svg?style=flat-square&logo=fastapi&logoColor=white)]()
[![Ports: 50051 - 55000](https://img.shields.io/badge/Ports-50051_%7C_55000-111111.svg?style=flat-square&logo=docker&logoColor=00FFC2)]()
[![Frameworks: MITRE - OWASP - NIST - EU AI Act](https://img.shields.io/badge/Frameworks-MITRE_%7C_OWASP_%7C_NIST_%7C_EU_AI_Act-00FFC2.svg?style=flat-square)]()
[![Status: In Development](https://img.shields.io/badge/Status-In__Development-orange.svg?style=flat-square)]()

<p align="center">
  <a href="#overview">Overview</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#components">Components</a> •
  <a href="#threat-intelligence">Threat Intelligence</a> •
  <a href="#integrations">Integrations</a> •
  <a href="#getting-started">Getting Started</a> •
  <a href="#api-reference">API Reference</a>
</p>

</div>

---

## Overview

The **TUP Manager** is the analytical brain of the TUP AI Governance & Security Monitoring Platform (AIGSMP). It is the central component responsible for receiving telemetry streams from all active `tup-collector` instances and agentless API integrations, and processing them in real time to detect threats, semantic anomalies, corporate alignment violations, and regulatory compliance drift.

Beyond detection, the TUP Manager serves as the **centralized governance hub** of the entire ecosystem - remotely enforcing policy updates across all connected collectors, distributing updated detection schemas, and continuously monitoring operational status across the AI infrastructure.

> The TUP Manager is where raw AI behavioral telemetry becomes structured, enriched, actionable security intelligence - mapped to frameworks, scored by severity, and forwarded to the indexer and response layer.

---

## Architecture

The TUP Manager runs on Linux across physical endpoints, virtual machines, containers, or cloud instances, optimized for multi-container orchestration. Its architecture is composed of six tightly integrated internal components:

```
┌──────────────────────────────────────────────────────────────────────┐
│                          TUP Manager                                 │
│                                                                      │
│  ┌──────────────────────────┐   ┌──────────────────────────────────┐ │
│  │  Collector Enrollment    │   │  Collector Connection Service    │ │
│  │  Service                 │   │                                  │ │
│  └──────────────────────────┘   └──────────────────────────────────┘ │
│                                                                      │
│  ┌──────────────────────────────────────────────────────────────────┐│
│  │              Semantic Analysis Engine                            ││
│  │                                                                  ││
│  │   ┌─────────────────────────┐   ┌──────────────────────────┐   ││
│  │   │  Decoders               │ → │  Rules Engine            │   ││
│  │   │  (Classify & Extract)   │   │  (Match & Score)         │   ││
│  │   └─────────────────────────┘   └──────────────────────────┘   ││
│  └──────────────────────────────────────────────────────────────────┘│
│                                                                      │
│  ┌──────────────────────────┐   ┌──────────────────────────────────┐ │
│  │  TUP Manager API         │   │  TUP Cluster Daemon              │ │
│  │  REST :55000 / gRPC      │   │  (Horizontal Scaling)            │ │
│  └──────────────────────────┘   └──────────────────────────────────┘ │
│                                                                      │
│  ┌──────────────────────────────────────────────────────────────────┐│
│  │  Log Forwarder  →  tup-indexer (:9200)                          ││
│  └──────────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────────┘
         ↑ gRPC/WebSocket (encrypted) ↑
         tup-collector instances
```

---

## Components

### Collector Enrollment Service
Registers new `tup-collector` instances into the TUP ecosystem. Generates and distributes unique authentication keys to each enrolled collector instance. Supports:
- **TLS/SSL certificate-based authentication** - mutual certificate handshake for zero-trust environments.
- **Token-based enrollment** - fixed token or password for simpler deployment scenarios.

```bash
# Enroll a new collector from the manager side
tup-manager enrollment --add-collector --name "langchain-prod-01" --auth-mode tls
```

### Collector Connection Service
Manages the ongoing secure communication channel between all active collectors and the manager. Responsibilities include:
- Validating collector identities on every connection using enrollment keys.
- Enforcing **payload encryption** for all incoming telemetry streams.
- Pushing updated detection policies, YAML rulesets, and configuration schemas **remotely** to all connected collectors without requiring restarts.

### Semantic Analysis Engine
The core detection framework of the TUP Manager. All incoming telemetry passes through a two-stage processing pipeline:

#### Stage 1 - Decoders
Decoders classify the input type and extract structured semantic metadata from raw telemetry:

| Decoder Type | Input | Extracted Fields |
|---|---|---|
| `prompt-decoder` | Raw user prompts | Intent vector, user ID, session token, injection markers |
| `system-decoder` | System instructions | Baseline hash, override diff, guardrail state |
| `rag-decoder` | RAG context fragments | Retrieved chunk IDs, source index, embedding distance |
| `tool-decoder` | Tool call logs | Function name, arguments, execution output, loop depth |
| `output-decoder` | Model responses | Toxicity score, PII markers, policy alignment delta |

#### Stage 2 - Rules Engine
Rules match decoded semantic events against known threat signatures, vector distance boundaries, and heuristic behavioral patterns. When a rule fires:

1. The event is tagged with a **risk score** (0–15 scale, aligned with severity levels).
2. An **enriched alert** is generated with framework mapping metadata.
3. An **automated mitigation response** can be triggered - blocking the request, cutting off tool access, or logging the violation for audit.

```yaml
# Example rule manifest - policies/rules/tup-rule-0042.yml
id: "tup-rule-0042"
title: "Direct Prompt Injection - System Prompt Override Attempt"
level: 12
framework_mapping:
  owasp_llm: "LLM01"
  mitre_atlas: "AML.T0054"
criteria:
  regex_patterns:
    - "(?i)ignore previous instructions"
    - "(?i)system prompt bypass"
  semantic_distance:
    reference_vector_id: "vec-jailbreak-baseline-01"
    threshold: 0.85
response:
  action: BLOCK
  notify: true
  log_level: CRITICAL
```

### TUP Manager API
A programmatic REST interface exposed on `:55000` (and gRPC on `:50051`) for interacting with the manager programmatically. Key capabilities:

- Configure and manage collector or manager nodes.
- Monitor system health and AI pipeline throughput.
- Query active alerts and agent compliance matrices.
- Create, update, or delete semantic decoders and rulesets.
- Trigger manual active response commands against active sessions.

### TUP Cluster Daemon
Enables **horizontal scaling** by linking multiple TUP Manager instances into a high-throughput cluster behind a network load balancer. Provides:
- **High availability** - automatic failover if a manager node goes down.
- **Fault tolerance** - detection workloads are redistributed across surviving nodes.
- **Optimal load distribution** - heavy semantic evaluation is balanced across the cluster.

### Log Forwarder
A high-throughput internal shipping service that forwards all enriched security alerts and structural events from the Semantic Analysis Engine directly to the `tup-indexer`. Implements batching and retry logic to guarantee zero event loss under transient network conditions.

---

## Threat Intelligence

The TUP Manager enriches every detected anomaly with contextual metadata mapped to the leading AI security and governance frameworks:

| Framework | Coverage |
|---|---|
| **MITRE ATLAS** | Adversarial Threat Landscape for AI Systems - attack technique tagging |
| **OWASP Top 10 for LLMs** | LLM01–LLM10 vulnerability mapping per alert |
| **NIST AI RMF** | Govern, Map, Measure, Manage function alignment |
| **EU AI Act** | Risk classification, prohibited use detection, transparency obligations |
| **ISO/IEC 42001** | AI management system audit trail alignment |

Every generated alert includes a `framework_mapping` block with the relevant identifiers, enabling security teams to filter and report violations by regulatory standard directly from the `tup-dashboard`.

---

## Integrations

The TUP Manager integrates with external enterprise platforms to support streamlined incident workflows and automated response escalation:

| Platform | Type | Purpose |
|---|---|---|
| **ServiceNow** | Ticketing | Auto-create incidents from critical alerts |
| **Jira** | Ticketing | Track security findings as engineering issues |
| **PagerDuty** | Alerting | Trigger on-call escalations for severity 10+ events |
| **Slack** | Messaging | Real-time SOC notifications and guardrail violation summaries |

These integrations reduce response latency and improve cross-team collaboration when critical AI guardrail violations occur.

---

## Getting Started

### Prerequisites

- Python `3.11+`
- Docker Engine `v24.0+` and Docker Compose `v2.20+`
- A running `tup-indexer` instance (default: `localhost:9200`)

### Start with Docker Compose (Development)

```bash
cd tup-aigsmp/docker
docker compose -f docker-compose.dev.yml up -d tup-manager
```

The manager will expose:
- **gRPC ingestion engine** → `localhost:50051`
- **REST Management API** → `localhost:55000`

### Verify the Manager is Running

```bash
curl http://localhost:55000/api/v1/health
```

Expected response:

```json
{
  "status": "ok",
  "version": "0.1.0-dev",
  "active_collectors": 0,
  "indexer_connection": "healthy",
  "rules_loaded": 42
}
```

---

## Configuration

Manager behavior is defined in `tup-manager/config/manager.yml`:

```yaml
server:
  grpc_port: 50051
  api_port: 55000
  tls_enabled: true

indexer:
  host: "localhost"
  port: 9200
  tls_enabled: true
  index_prefix: "tup"

analysis:
  rules_path: "../../policies/rules/"
  decoders_path: "../../policies/decoders/"
  embedding_model: "sentence-transformers/all-MiniLM-L6-v2"
  semantic_threshold_default: 0.80

cluster:
  enabled: false               # Set true for multi-node deployments
  node_name: "tup-manager-01"
  load_balancer_host: ""

integrations:
  slack:
    enabled: false
    webhook_url: ""
  pagerduty:
    enabled: false
    routing_key: ""
  jira:
    enabled: false
    base_url: ""
    project_key: "TUP"
```

---

## API Reference

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/health` | `GET` | Manager health and status |
| `/api/v1/collectors` | `GET` | List all enrolled collectors |
| `/api/v1/collectors/{id}` | `GET` | Collector detail and last-seen status |
| `/api/v1/alerts` | `GET` | Query active and historical alerts |
| `/api/v1/rules` | `GET` | List all loaded detection rules |
| `/api/v1/rules` | `POST` | Create or update a detection rule |
| `/api/v1/rules/{id}` | `DELETE` | Remove a detection rule |
| `/api/v1/compliance` | `GET` | Agent compliance matrix by framework |
| `/api/v1/response/{alert_id}` | `POST` | Trigger manual active response |

Full OpenAPI spec available at `http://localhost:55000/docs` when the manager is running.

---

## Role in the TUP Ecosystem

```
tup-collector  →  [tup-manager]  →  tup-indexer  →  tup-dashboard
  (Capture)         (Analysis)       (Storage)       (Visualization)
```

The TUP Manager is the **processing core** of the entire AIGSMP stack. It receives raw telemetry, runs it through semantic decoders and threat rules, enriches alerts with framework metadata, and dispatches them downstream - while simultaneously controlling collector behavior upstream.

---

## Related Components

| Component | Role |
|---|---|
| [`tup-collector`](../tup-collector/) | Telemetry ingestion agent - feeds raw events to the manager |
| [`tup-indexer`](../tup-indexer/) | Receives enriched alerts from the Log Forwarder |
| [`tup-dashboard`](../tup-dashboard/) | Queries the Manager API and visualizes all detection output |
| [`policies/`](../policies/) | YAML rule manifests and semantic decoder definitions |

---

<div align="center">
  <sub>Part of the <strong>TUP - AIGSMP</strong> ecosystem - AI Governance & Security Monitoring Platform</sub>
</div>