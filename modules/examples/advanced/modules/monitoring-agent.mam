---
# MAM Metadata
id: monitoring-agent
name: System Monitoring Agent
version: 2.0.0
type: system

author: MAM Team

description: >
  Deterministic monitoring agent that collects in-memory metrics, computes
  rolling statistics, detects statistical anomalies, applies configurable
  threshold rules, deduplicates and escalates alerts, and produces health
  reports. Includes AlertManager and MetricsCollector tool modules.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - agent
  - monitoring
  - alerting
  - metrics
  - advanced

dependencies:
  - name: data-pipeline
    version: ">=1.0.0"

capabilities:
  - collect
  - detect-anomalies
  - send-alert

permissions:
  filesystem:
    - read
  network:
    - outbound
  python:
    - sandbox
---

# System Monitoring Agent

## Purpose

An autonomous monitoring agent that collects metric observations into bounded
rolling windows, computes deterministic summary statistics, detects anomalies
using z-scores, applies configurable warning and critical threshold rules, and
dispatches structured alerts through an AlertManager with deduplication and
repeat escalation. The agent keeps all state in memory, performs no real
network or filesystem operations, and produces deterministic health reports.
The MonitoringPolicy allows read-only observation while preventing destructive
actions.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| metric_name | string | Yes | Metric identifier such as `cpu_percent` or `memory_percent` |
| value | float | Yes | Finite numeric metric observation |
| unit | string | No | Optional display unit such as `%` or `ms` |
| thresholds | object | No | Optional warning and critical threshold configuration |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| summary | object | Per-observation metric, alert, anomaly, and severity summary |
| alerts | list | Alert dispatch records with action, alert, and notifications |
| statistics | object | Rolling count, mean, standard deviation, min, max, and latest |
| health | object | Aggregate health report from `MonitoringAgent.health_report()` |

## Capabilities

### collect

Validate and record one metric observation into the collector's bounded rolling
history, rejecting non-finite values, booleans, and malformed metric names.

### detect-anomalies

Compute rolling mean and population standard deviation, score the latest
observation with a z-score, and report high or low anomalies above threshold.

### send-alert

Create, deduplicate, and escalate structured alerts, classify severity from
thresholds, and fan out deterministic notification payloads to configured
channels without performing real network calls.

## Rules

- Observe metrics without modifying external system state.
- Accept only finite numeric metric values; reject booleans, NaN, and infinity.
- Keep rolling histories bounded by a configurable maximum sample count.
- Deduplicate repeated alerts with the same metric and severity within the window.
- Escalate repeated warning alerts once the repeat threshold is reached.
- Classify threshold breaches as `ok`, `warning`, or `critical` deterministically.
- Record anomaly severity only when a statistical anomaly meets z-score criteria.
- Never perform real network, filesystem, or process operations.
- Export deterministic JSON-serializable structures with sorted keys where relevant.
- Report invalid observations as structured diagnostics instead of crashing.

## System Definition

module MonitoringSystem

type:
    system

modules:
    - MonitorAgent
    - AlertManager
    - MetricsCollector

edges:
    MonitorAgent -> MetricsCollector
    MonitorAgent -> AlertManager

memory:
    shared: MonitorMemory

policy:
    MonitoringPolicy

## Module: MonitorAgent

module MonitorAgent

type:
    agent

role:
    Monitor

goal:
    Continuously observe system metrics, detect anomalies early, and trigger alerts before incidents escalate

permissions:
    network: outbound
    filesystem: read

tools:
    - Python

handoff:
    - AlertManager

capabilities:
    - collect
    - detect-anomalies
    - health-report

## Module: AlertManager

module AlertManager

type:
    tool

provider:
    python

role:
    Alerting

goal:
    Dispatch structured alerts to configured channels (email, webhook, log) with severity classification and deduplication

permissions:
    network: outbound
    filesystem: write

capabilities:
    - send-alert
    - deduplicate
    - classify-severity

## Module: MetricsCollector

module MetricsCollector

type:
    tool

provider:
    python

role:
    Collection

goal:
    Gather system metrics including CPU usage, memory consumption, disk I/O, and network throughput at configurable intervals

permissions:
    filesystem: read
    exec: true

capabilities:
    - collect-cpu
    - collect-memory
    - collect-disk
    - collect-network

## Memory: MonitorMemory

module MonitorMemory

type:
    memory

format:
    key-value

backend:
    in-memory

scope:
    workspace

ttl:
    1h

## Policy: MonitoringPolicy

module MonitoringPolicy

type:
    policy

allow:
    - python
    - metrics-read
    - alert-send
    - filesystem.read

deny:
    - shell.rm
    - filesystem.write
    - network.internal
    - process.kill

permissions:
    filesystem: read
    network: outbound
    python: sandbox

## Workflow

```mermaid
flowchart TD
    Metrics[Metric Source] --> Collector[Metrics Collector]
    Collector --> Validate{Observation valid?}
    Validate -->|No| Diagnostic[Structured diagnostic]
    Validate -->|Yes| Stats[Rolling statistics]
    Stats --> Anomaly{Statistical anomaly?}
    Stats --> Threshold{Threshold severity}
    Anomaly --> Agent[Monitor Agent merge severity]
    Threshold --> Agent
    Agent --> Manager{Alert required?}
    Manager -->|No| Health[Update health state]
    Manager -->|Yes| Alert[Alert Manager create or dedup]
    Alert --> Escalate{Escalation reached?}
    Escalate -->|Yes| Channels[Dispatch escalation notifications]
    Escalate -->|No| Suppress[Suppress duplicate]
    Channels --> Health
    Suppress --> Health
```

## Python

```python
from __future__ import annotations

import math
import re
from collections import deque
from dataclasses import dataclass, replace
from typing import Any, Iterable, Mapping, Sequence

MONITOR_ID, MONITOR_VERSION = "monitoring-agent", "2.0.0"
DEFAULT_MAX_SAMPLES = 120
DEFAULT_Z_THRESHOLD = 2.0
DEFAULT_MIN_SAMPLES = 4
DEFAULT_DEDUP_WINDOW = 5
DEFAULT_ESCALATION_REPEAT = 3
DEFAULT_CHANNELS = ("log", "webhook", "email")
METRIC_NAME_PATTERN = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,63}$")
SEVERITY_ORDER = {"ok": 0, "warning": 1, "critical": 2}


@dataclass(frozen=True, slots=True)
class Diagnostic:
    """Machine-readable finding with a stable diagnostic code."""

    code: str
    message: str
    severity: str = "error"

    def to_dict(self) -> dict[str, Any]:
        return {"code": self.code, "message": self.message, "severity": self.severity}


@dataclass(frozen=True, slots=True)
class MetricSample:
    """Validated metric observation recorded by the collector."""

    metric_name: str
    value: float
    unit: str = ""
    sequence: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {"metric_name": self.metric_name, "value": round(self.value, 6),
                "unit": self.unit, "sequence": self.sequence}


@dataclass(frozen=True, slots=True)
class ThresholdRule:
    """Warning and critical thresholds for one metric and comparison mode."""

    metric: str
    warning: float
    critical: float
    comparison: str = "gt"

    def __post_init__(self) -> None:
        if not isinstance(self.metric, str) or not METRIC_NAME_PATTERN.fullmatch(self.metric):
            raise ValueError(f"invalid metric name: {self.metric!r}")
        if self.comparison not in {"gt", "ge", "lt", "le"}:
            raise ValueError(f"unsupported comparison: {self.comparison!r}")
        for label, number in (("warning", self.warning), ("critical", self.critical)):
            if isinstance(number, bool) or not isinstance(number, (int, float)) or not math.isfinite(float(number)):
                raise ValueError(f"{label} threshold must be a finite number")
        warning, critical = float(self.warning), float(self.critical)
        if self.comparison in {"gt", "ge"} and warning > critical:
            raise ValueError("warning must be less than or equal to critical for upper thresholds")
        if self.comparison in {"lt", "le"} and warning < critical:
            raise ValueError("warning must be greater than or equal to critical for lower thresholds")

    def evaluate(self, value: float) -> str:
        number = float(value)
        warning, critical = float(self.warning), float(self.critical)
        if self.comparison == "gt":
            return "critical" if number > critical else "warning" if number > warning else "ok"
        if self.comparison == "ge":
            return "critical" if number >= critical else "warning" if number >= warning else "ok"
        if self.comparison == "lt":
            return "critical" if number < critical else "warning" if number < warning else "ok"
        return "critical" if number <= critical else "warning" if number <= warning else "ok"

    def threshold_for(self, severity: str) -> float:
        return float(self.critical if severity == "critical" else self.warning)

    def to_dict(self) -> dict[str, Any]:
        return {"metric": self.metric, "warning": float(self.warning),
                "critical": float(self.critical), "comparison": self.comparison}


@dataclass(frozen=True, slots=True)
class Anomaly:
    """Statistical anomaly detected in the latest observation of a series."""

    metric: str
    value: float
    z_score: float
    direction: str
    severity: str
    mean: float
    stddev: float

    def to_dict(self) -> dict[str, Any]:
        return {"metric": self.metric, "value": round(self.value, 6), "z_score": round(self.z_score, 6),
                "direction": self.direction, "severity": self.severity,
                "mean": round(self.mean, 6), "stddev": round(self.stddev, 6)}


@dataclass(frozen=True, slots=True)
class Alert:
    """Structured alert with dedup count, escalation flag, and metadata."""

    alert_id: str
    metric: str
    value: float
    severity: str
    threshold: float | None
    comparison: str
    message: str
    count: int
    escalated: bool
    first_sequence: int
    last_sequence: int
    channels: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        return {"alert_id": self.alert_id, "metric": self.metric, "value": round(self.value, 6),
                "severity": self.severity, "threshold": self.threshold, "comparison": self.comparison,
                "message": self.message, "count": self.count, "escalated": self.escalated,
                "first_sequence": self.first_sequence, "last_sequence": self.last_sequence,
                "channels": list(self.channels)}


@dataclass(frozen=True, slots=True)
class AlertDispatch:
    """Result of one alert submission with action and channel payloads."""

    action: str
    alert: Alert
    notifications: tuple[dict[str, Any], ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {"action": self.action, "alert": self.alert.to_dict(),
                "notifications": [dict(item) for item in self.notifications]}


class MetricsCollector:
    """Bounded in-memory metric history with validation and helper collectors."""

    def __init__(self, max_samples: int = DEFAULT_MAX_SAMPLES) -> None:
        if isinstance(max_samples, bool) or not isinstance(max_samples, int) or max_samples < 1:
            raise ValueError("max_samples must be a positive integer")
        self.max_samples = max_samples
        self._history: dict[str, deque[float]] = {}
        self._sequence = 0

    def collect(self, metric_name: str, value: float, unit: str = "") -> MetricSample:
        if not isinstance(metric_name, str) or not METRIC_NAME_PATTERN.fullmatch(metric_name):
            raise ValueError(f"invalid metric name: {metric_name!r}")
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(float(value)):
            raise ValueError("metric value must be a finite number")
        if not isinstance(unit, str):
            raise ValueError("unit must be a string")
        window = self._history.setdefault(metric_name, deque(maxlen=self.max_samples))
        window.append(float(value))
        self._sequence += 1
        return MetricSample(metric_name, float(value), unit, self._sequence)

    def history(self, metric_name: str) -> tuple[float, ...]:
        return tuple(self._history.get(metric_name, ()))

    def names(self) -> tuple[str, ...]:
        return tuple(sorted(self._history))

    def latest(self, metric_name: str) -> float | None:
        window = self._history.get(metric_name)
        return window[-1] if window else None

    def collect_cpu(self, value: float) -> MetricSample:
        """Record CPU utilization as `cpu_percent`."""
        return self.collect("cpu_percent", value, "%")

    def collect_memory(self, value: float) -> MetricSample:
        """Record memory utilization as `memory_percent`."""
        return self.collect("memory_percent", value, "%")

    def collect_disk(self, value: float) -> MetricSample:
        """Record disk utilization as `disk_percent`."""
        return self.collect("disk_percent", value, "%")

    def collect_network(self, value: float) -> MetricSample:
        """Record network throughput as `network_mbps`."""
        return self.collect("network_mbps", value, "Mbps")

    def snapshot(self) -> dict[str, Any]:
        return {"max_samples": self.max_samples, "sequence": self._sequence,
                "metrics": {name: list(values) for name, values in sorted(self._history.items())}}


def compute_rolling_stats(values: Sequence[float]) -> dict[str, Any]:
    """Return deterministic count, mean, population stddev, min, max, latest."""
    data = [float(item) for item in values]
    count = len(data)
    if count == 0:
        return {"count": 0, "mean": 0.0, "stddev": 0.0, "min": 0.0, "max": 0.0, "latest": 0.0}
    mean = math.fsum(data) / count
    variance = math.fsum((item - mean) ** 2 for item in data) / count
    return {"count": count, "mean": round(mean, 6), "stddev": round(math.sqrt(variance), 6),
            "min": round(min(data), 6), "max": round(max(data), 6), "latest": round(data[-1], 6)}


def classify_severity(value: float, warning: float, critical: float, comparison: str = "gt") -> str:
    """Classify a value against warning and critical thresholds."""
    return ThresholdRule("metric", warning, critical, comparison).evaluate(value)


def analyze_series(metric: str, values: Sequence[float], z_threshold: float = DEFAULT_Z_THRESHOLD,
                   min_samples: int = DEFAULT_MIN_SAMPLES) -> list[Anomaly]:
    """Detect whether the latest value is a statistical outlier in the series."""
    if isinstance(z_threshold, bool) or not isinstance(z_threshold, (int, float)) or not math.isfinite(float(z_threshold)) or float(z_threshold) <= 0:
        raise ValueError("z_threshold must be a positive finite number")
    if isinstance(min_samples, bool) or not isinstance(min_samples, int) or min_samples < 2:
        raise ValueError("min_samples must be an integer of at least 2")
    data = [float(item) for item in values]
    if len(data) < min_samples or len(data) < 2:
        return []
    mean = math.fsum(data) / len(data)
    variance = math.fsum((item - mean) ** 2 for item in data) / len(data)
    stddev = math.sqrt(variance)
    if stddev <= 0:
        return []
    z_score = (data[-1] - mean) / stddev
    if abs(z_score) < float(z_threshold):
        return []
    severity = "critical" if abs(z_score) >= float(z_threshold) * 1.5 else "warning"
    anomaly = Anomaly(metric, data[-1], z_score, "high" if z_score > 0 else "low", severity, mean, stddev)
    return [anomaly]


class AlertManager:
    """Deterministic alert creation, deduplication, escalation, and fan-out."""

    def __init__(self, channels: Sequence[str] = DEFAULT_CHANNELS,
                 dedup_window: int = DEFAULT_DEDUP_WINDOW,
                 escalation_repeat: int = DEFAULT_ESCALATION_REPEAT) -> None:
        if not channels or any(not isinstance(item, str) or not item for item in channels):
            raise ValueError("channels must be non-empty strings")
        if isinstance(dedup_window, bool) or not isinstance(dedup_window, int) or dedup_window < 0:
            raise ValueError("dedup_window must be a non-negative integer")
        if isinstance(escalation_repeat, bool) or not isinstance(escalation_repeat, int) or escalation_repeat < 1:
            raise ValueError("escalation_repeat must be a positive integer")
        self.channels = tuple(dict.fromkeys(channels))
        self.dedup_window = dedup_window
        self.escalation_repeat = escalation_repeat
        self._alerts: list[Alert] = []
        self._active: dict[str, Alert] = {}
        self._last_seen: dict[str, int] = {}
        self._deliveries: list[dict[str, Any]] = []
        self._counter = 0

    def deduplicate(self, key: str, sequence: int) -> bool:
        """Return whether an alert for key is inside the dedup window."""
        last = self._last_seen.get(key)
        return last is not None and sequence - last <= self.dedup_window

    def _notify(self, alert: Alert) -> list[dict[str, Any]]:
        payloads = [{"channel": channel, "alert_id": alert.alert_id, "metric": alert.metric,
                     "severity": alert.severity, "value": round(alert.value, 6),
                     "message": alert.message} for channel in alert.channels]
        self._deliveries.extend(payloads)
        return payloads

    def send_alert(self, metric: str, value: float, severity: str, *, threshold: float | None = None,
                   comparison: str = "gt", message: str | None = None,
                   sequence: int | None = None) -> AlertDispatch:
        """Create, deduplicate, or escalate an alert for a metric-severity key."""
        if severity not in {"warning", "critical"}:
            raise ValueError(f"unsupported severity: {severity!r}")
        if isinstance(sequence, bool) or not isinstance(sequence, int) or sequence < 0:
            raise ValueError("sequence must be a non-negative integer")
        if not isinstance(metric, str) or not METRIC_NAME_PATTERN.fullmatch(metric):
            raise ValueError(f"invalid metric name: {metric!r}")
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(float(value)):
            raise ValueError("alert value must be a finite number")
        seq = self._sequence if sequence is None else sequence
        if sequence is None:
            self._sequence += 1
        key = f"{metric}:{severity}"
        existing = self._active.get(key)
        if existing is not None and self.deduplicate(key, seq):
            count = existing.count + 1
            if existing.severity == "warning" and count >= self.escalation_repeat and not existing.escalated:
                alert = replace(existing, severity="critical", escalated=True, count=count, last_sequence=seq)
                action = "escalated"
            else:
                alert = replace(existing, count=count, last_sequence=seq)
                action = "deduplicated"
            index = self._alerts.index(existing)
            self._alerts[index] = alert
            self._active[key] = alert
            self._last_seen[key] = seq
            notifications = self._notify(alert) if action == "escalated" else []
            return AlertDispatch(action, alert, tuple(notifications))
        self._counter += 1
        label = message or f"{metric} breached {severity} threshold via {comparison}."
        alert = Alert(f"alert-{self._counter:04d}", metric, float(value), severity, threshold,
                      comparison, label, 1, False, seq, seq, self.channels)
        self._alerts.append(alert)
        self._active[key] = alert
        self._last_seen[key] = seq
        return AlertDispatch("created", alert, tuple(self._notify(alert)))

    def alerts(self) -> tuple[Alert, ...]:
        return tuple(self._alerts)

    def active_alerts(self) -> tuple[Alert, ...]:
        return tuple(sorted(self._active.values(), key=lambda item: item.alert_id))

    def deliveries(self) -> tuple[dict[str, Any], ...]:
        return tuple(dict(item) for item in self._deliveries)

    def snapshot(self) -> dict[str, Any]:
        return {"channels": list(self.channels), "dedup_window": self.dedup_window,
                "escalation_repeat": self.escalation_repeat,
                "alerts": [item.to_dict() for item in self._alerts],
                "deliveries": [dict(item) for item in self._deliveries]}


DEFAULT_RULES: dict[str, ThresholdRule] = {
    "cpu_percent": ThresholdRule("cpu_percent", 80.0, 95.0, "ge"),
    "memory_percent": ThresholdRule("memory_percent", 85.0, 95.0, "ge"),
    "disk_percent": ThresholdRule("disk_percent", 80.0, 90.0, "ge"),
    "error_rate": ThresholdRule("error_rate", 5.0, 10.0, "ge"),
    "latency_ms": ThresholdRule("latency_ms", 200.0, 500.0, "ge"),
    "network_mbps": ThresholdRule("network_mbps", 800.0, 950.0, "ge"),
}


class MonitoringAgent:
    """Monitoring orchestrator combining collection, analysis, rules, and alerts."""

    def __init__(self, collector: MetricsCollector | None = None,
                 alert_manager: AlertManager | None = None,
                 rules: Mapping[str, ThresholdRule] | None = None,
                 z_threshold: float = DEFAULT_Z_THRESHOLD,
                 min_samples: int = DEFAULT_MIN_SAMPLES) -> None:
        self.collector = collector or MetricsCollector()
        self.alert_manager = alert_manager or AlertManager()
        self.rules = dict(DEFAULT_RULES if rules is None else rules)
        for name, rule in self.rules.items():
            if not isinstance(rule, ThresholdRule) or rule.metric != name:
                raise ValueError(f"rule for {name!r} must be a ThresholdRule for that metric")
        if isinstance(z_threshold, bool) or not isinstance(z_threshold, (int, float)) or not math.isfinite(float(z_threshold)) or float(z_threshold) <= 0:
            raise ValueError("z_threshold must be a positive finite number")
        if isinstance(min_samples, bool) or not isinstance(min_samples, int) or min_samples < 2:
            raise ValueError("min_samples must be an integer of at least 2")
        self.z_threshold, self.min_samples, self.sequence = float(z_threshold), min_samples, 0
        self.counters = {"observations": 0, "alerts_created": 0, "alerts_deduplicated": 0,
                         "alerts_escalated": 0, "anomalies": 0, "errors": 0}

    def configure_rule(self, rule: ThresholdRule) -> None:
        """Register or replace a threshold rule for its metric."""
        if not isinstance(rule, ThresholdRule):
            raise ValueError("rule must be a ThresholdRule")
        self.rules[rule.metric] = rule

    def observe(self, metric_name: str, value: float, unit: str = "") -> dict[str, Any]:
        """Collect one observation, detect anomalies, and dispatch alerts."""
        try:
            sample = self.collector.collect(metric_name, value, unit)
        except (TypeError, ValueError) as error:
            self.counters["errors"] += 1
            diagnostic = Diagnostic("INVALID_METRIC", str(error))
            return {"status": "error", "metric": metric_name, "value": value, "unit": unit,
                    "severity": "unknown", "alerts": [], "anomaly": None,
                    "statistics": compute_rolling_stats(()), "summary": {"total_metrics": 0, "total_alerts": 0, "severity": "unknown", "anomalies": 0},
                    "diagnostics": [diagnostic.to_dict()]}
        self.sequence += 1
        history = self.collector.history(metric_name)
        anomalies = analyze_series(metric_name, history, self.z_threshold, self.min_samples)
        anomaly = anomalies[0] if anomalies else None
        rule = self.rules.get(metric_name)
        severity = rule.evaluate(sample.value) if rule is not None else "ok"
        if anomaly is not None and SEVERITY_ORDER[anomaly.severity] > SEVERITY_ORDER[severity]:
            severity = anomaly.severity
        alerts: list[dict[str, Any]] = []
        if severity in {"warning", "critical"}:
            threshold = rule.threshold_for(severity) if rule is not None else (round(anomaly.mean + anomaly.z_score * anomaly.stddev, 6) if anomaly else None)
            comparison = rule.comparison if rule is not None else "gt"
            dispatch = self.alert_manager.send_alert(metric_name, sample.value, severity, threshold=threshold,
                                                     comparison=comparison, sequence=self.sequence)
            alerts.append(dispatch.to_dict())
            self.counters[f"alerts_{dispatch.action}"] += 1
        if anomaly is not None:
            self.counters["anomalies"] += 1
        self.counters["observations"] += 1
        summary = {"total_metrics": 1, "total_alerts": len(alerts), "severity": severity,
                   "anomalies": len(anomalies)}
        return {"status": "ok", "metric": metric_name, "value": round(sample.value, 6), "unit": unit,
                "severity": severity, "statistics": compute_rolling_stats(history),
                "anomaly": anomaly.to_dict() if anomaly else None, "alerts": alerts,
                "summary": summary, "diagnostics": []}

    def health_report(self) -> dict[str, Any]:
        """Summarize metric health, active alerts, and agent counters."""
        metrics: dict[str, Any] = {}
        severities: list[str] = []
        for name in self.collector.names():
            history = self.collector.history(name)
            latest = history[-1]
            rule = self.rules.get(name)
            severity = rule.evaluate(latest) if rule is not None else "ok"
            severities.append(severity)
            metrics[name] = {"samples": len(history), "latest": round(latest, 6),
                             "severity": severity, "statistics": compute_rolling_stats(history)}
        active = self.alert_manager.active_alerts()
        active_severities = [alert.severity for alert in active]
        if "critical" in severities or "critical" in active_severities:
            status = "critical"
        elif "warning" in severities or "warning" in active_severities:
            status = "degraded"
        else:
            status = "healthy"
        all_alerts = self.alert_manager.alerts()
        return {"status": status, "metrics": metrics,
                "alerts": {"total": len(all_alerts), "active": len(active),
                           "escalated": sum(1 for alert in all_alerts if alert.escalated),
                           "warning": sum(1 for alert in all_alerts if alert.severity == "warning"),
                           "critical": sum(1 for alert in all_alerts if alert.severity == "critical")},
                "counters": dict(sorted(self.counters.items()))}


DEFAULT_AGENT = MonitoringAgent()


def collect(metric_name: str, value: float, unit: str = "", *, agent: MonitoringAgent | None = None) -> dict[str, Any]:
    """Collect one validated metric sample into an agent's collector."""
    target = DEFAULT_AGENT if agent is None else agent
    return target.collector.collect(metric_name, value, unit).to_dict()


def detect_anomalies(metric_name: str | None = None, *, agent: MonitoringAgent | None = None,
                     collector: MetricsCollector | None = None,
                     z_threshold: float = DEFAULT_Z_THRESHOLD,
                     min_samples: int = DEFAULT_MIN_SAMPLES) -> list[dict[str, Any]]:
    """Detect anomalies across one metric or every tracked metric."""
    target_agent = DEFAULT_AGENT if agent is None else agent
    source = target_agent.collector if collector is None else collector
    names = [metric_name] if metric_name is not None else list(source.names())
    found: list[dict[str, Any]] = []
    for name in names:
        for anomaly in analyze_series(name, source.history(name), z_threshold, min_samples):
            found.append(anomaly.to_dict())
    return found


def send_alert(metric_name: str, value: float, severity: str, *, agent: MonitoringAgent | None = None,
               threshold: float | None = None, comparison: str = "gt",
               message: str | None = None) -> dict[str, Any]:
    """Send an alert through an agent's alert manager with next sequence."""
    target = DEFAULT_AGENT if agent is None else agent
    target.sequence += 1
    dispatch = target.alert_manager.send_alert(metric_name, value, severity, threshold=threshold,
                                               comparison=comparison, message=message, sequence=target.sequence)
    target.counters[f"alerts_{dispatch.action}"] += 1
    return dispatch.to_dict()


def monitor_system(metric_name: str, value: float, *, unit: str = "",
                   agent: MonitoringAgent | None = None) -> dict[str, Any]:
    """Collect a metric, assess thresholds and anomalies, and return a summary."""
    target = DEFAULT_AGENT if agent is None else agent
    return target.observe(metric_name, value, unit)
```

## Tests

### Input

```yaml
metric_name: cpu_percent
value: 95.0
```

### Expected

```yaml
summary:
  total_metrics: 1
  total_alerts: 1
  severity: critical
```

```python
def test_monitor_system() -> None:
    result = monitor_system("cpu_percent", 95.0)
    assert result["status"] == "ok" and result["summary"]["total_alerts"] == 1
    assert result["summary"]["total_metrics"] == 1
    assert result["severity"] == "critical"
    dispatch = result["alerts"][0]
    assert dispatch["action"] == "created" and dispatch["alert"]["alert_id"] == "alert-0001"
    assert [item["channel"] for item in dispatch["notifications"]] == ["log", "webhook", "email"]


def test_threshold_rule_validation_and_classification() -> None:
    rule = ThresholdRule("cpu_percent", 80.0, 95.0)
    assert [rule.evaluate(value) for value in (79.0, 80.0, 81.0, 95.0, 96.0)] == [
        "ok", "ok", "warning", "warning", "critical"]
    strict = ThresholdRule("disk_percent", 80.0, 90.0, "ge")
    assert strict.evaluate(80.0) == "warning" and strict.evaluate(90.0) == "critical"
    lower = ThresholdRule("free_percent", 20.0, 10.0, "lt")
    assert lower.evaluate(25.0) == "ok" and lower.evaluate(15.0) == "warning" and lower.evaluate(5.0) == "critical"
    assert classify_severity(11.0, 5.0, 10.0) == "critical" and classify_severity(2.0, 5.0, 10.0) == "ok"
    for bad in (ThresholdRule,):
        try:
            bad("cpu_percent", 95.0, 80.0)
        except ValueError as error:
            assert "warning" in str(error)
        else:
            raise AssertionError("inverted thresholds were accepted")
    try:
        ThresholdRule("cpu_percent", 80.0, 95.0, "between")
    except ValueError as error:
        assert "comparison" in str(error)
    else:
        raise AssertionError("unsupported comparison was accepted")


def test_collector_validation_and_bounded_history() -> None:
    collector = MetricsCollector(max_samples=3)
    for value in (10.0, 20.0, 30.0, 40.0):
        collector.collect("cpu_percent", value, "%")
    assert collector.history("cpu_percent") == (20.0, 30.0, 40.0)
    assert collector.latest("cpu_percent") == 40.0 and collector.names() == ("cpu_percent",)
    stats = compute_rolling_stats(collector.history("cpu_percent"))
    assert stats == {"count": 3, "mean": 30.0, "stddev": 8.164966, "min": 20.0, "max": 40.0, "latest": 40.0}
    collector.collect_cpu(50.0)
    collector.collect_memory(60.0)
    collector.collect_disk(70.0)
    collector.collect_network(12.5)
    assert collector.history("cpu_percent")[-1] == 50.0
    assert collector.collect_network(20.0).unit == "Mbps"
    for metric_name, bad_value in (("", 1.0), ("9bad", 1.0), ("cpu_percent", float("nan")),
                                   ("cpu_percent", float("inf")), ("cpu_percent", True)):
        try:
            collector.collect(metric_name, bad_value)
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid observation accepted: {metric_name!r} {bad_value!r}")


def test_anomaly_detection_high_low_and_thresholds() -> None:
    high = analyze_series("cpu_percent", [10.0] * 6 + [30.0], z_threshold=2.0, min_samples=4)
    assert len(high) == 1 and high[0].direction == "high" and high[0].severity == "warning"
    assert high[0].z_score > 2.0 and high[0].metric == "cpu_percent"
    low = analyze_series("cpu_percent", [50.0] * 10 + [0.0], z_threshold=2.0, min_samples=4)
    assert len(low) == 1 and low[0].direction == "low" and low[0].severity == "critical"
    assert analyze_series("cpu_percent", [10.0, 20.0, 30.0], z_threshold=2.0, min_samples=4) == []
    assert analyze_series("cpu_percent", [10.0] * 8, z_threshold=2.0, min_samples=4) == []
    assert analyze_series("cpu_percent", [10.0] * 6 + [30.0], z_threshold=5.0, min_samples=4) == []
    collector = MetricsCollector()
    for value in [10.0] * 6 + [30.0]:
        collector.collect("cpu_percent", value)
    found = detect_anomalies("cpu_percent", collector=collector)
    assert len(found) == 1 and found[0]["metric"] == "cpu_percent"
    assert detect_anomalies("missing", collector=collector) == []
    try:
        analyze_series("cpu_percent", [1.0, 2.0], z_threshold=0.0)
    except ValueError:
        pass
    else:
        raise AssertionError("invalid z_threshold accepted")


def test_alert_dedup_escalation_and_channels() -> None:
    manager = AlertManager(channels=("log", "webhook", "email"), dedup_window=5, escalation_repeat=3)
    first = manager.send_alert("memory_percent", 88.0, "warning", threshold=85.0, sequence=1)
    second = manager.send_alert("memory_percent", 89.0, "warning", threshold=85.0, sequence=2)
    third = manager.send_alert("memory_percent", 90.0, "warning", threshold=85.0, sequence=3)
    fourth = manager.send_alert("memory_percent", 91.0, "warning", threshold=85.0, sequence=4)
    assert first.action == "created" and first.alert.alert_id == "alert-0001"
    assert [item["channel"] for item in first.notifications] == ["log", "webhook", "email"]
    assert second.action == "deduplicated" and second.alert.count == 2 and second.notifications == ()
    assert third.action == "escalated" and third.alert.escalated and third.alert.severity == "critical"
    assert third.alert.count == 3 and len(third.notifications) == 3
    assert fourth.action == "deduplicated" and fourth.alert.count == 4
    assert fourth.alert.escalated and fourth.alert.severity == "critical" and fourth.notifications == ()
    assert manager.deduplicate("memory_percent:warning", 6)
    expired = AlertManager(dedup_window=2, escalation_repeat=5)
    one = expired.send_alert("disk_percent", 92.0, "critical", threshold=90.0, sequence=1)
    far = expired.send_alert("disk_percent", 93.0, "critical", threshold=90.0, sequence=5)
    assert one.action == "created" and far.action == "created"
    assert far.alert.alert_id == "alert-0002" and len(expired.alerts()) == 2


def test_agent_observe_escalation_and_error_diagnostics() -> None:
    agent = MonitoringAgent(alert_manager=AlertManager(dedup_window=5, escalation_repeat=3))
    observations = [agent.observe("memory_percent", value) for value in (86.0, 87.0, 88.0, 89.0)]
    assert [item["alerts"][0]["action"] for item in observations] == [
        "created", "deduplicated", "escalated", "deduplicated"]
    assert observations[0]["summary"]["total_alerts"] == 1 and observations[0]["severity"] == "warning"
    assert agent.counters["observations"] == 4 and agent.counters["alerts_created"] == 1
    assert agent.counters["alerts_deduplicated"] == 2 and agent.counters["alerts_escalated"] == 1
    report = agent.health_report()
    assert report["status"] == "critical"
    assert report["alerts"] == {"total": 1, "active": 1, "escalated": 1, "warning": 0, "critical": 1}
    assert report["metrics"]["memory_percent"]["samples"] == 4
    assert report["counters"]["observations"] == 4
    invalid = agent.observe("cpu_percent", float("nan"))
    assert invalid["status"] == "error" and invalid["alerts"] == []
    assert invalid["diagnostics"][0]["code"] == "INVALID_METRIC"
    assert invalid["summary"]["total_metrics"] == 0 and agent.counters["errors"] == 1
    healthy = MonitoringAgent().health_report()
    assert healthy["status"] == "healthy" and healthy["alerts"]["total"] == 0


def test_anomaly_integration_and_free_capabilities() -> None:
    agent = MonitoringAgent(z_threshold=2.0, min_samples=4)
    for value in [10.0] * 6:
        agent.observe("custom_load", value)
    result = agent.observe("custom_load", 30.0)
    assert result["severity"] == "warning" and result["anomaly"]["direction"] == "high"
    assert result["alerts"][0]["action"] == "created" and result["alerts"][0]["alert"]["threshold"] is not None
    sample = collect("latency_ms", 250.0, "ms", agent=MonitoringAgent())
    assert sample["metric_name"] == "latency_ms" and sample["unit"] == "ms"
    sender = MonitoringAgent()
    dispatch = send_alert("latency_ms", 600.0, "critical", agent=sender, threshold=500.0)
    assert dispatch["action"] == "created" and sender.counters["alerts_created"] == 1
    assert dispatch["alert"]["metric"] == "latency_ms"
    rule_agent = MonitoringAgent()
    rule_agent.configure_rule(ThresholdRule("temperature_c", 70.0, 85.0))
    hot = rule_agent.observe("temperature_c", 90.0, "C")
    assert hot["severity"] == "critical" and hot["alerts"][0]["alert"]["threshold"] == 85.0
```

## Examples

### Observe a critical CPU sample with a fresh agent

```python
agent = MonitoringAgent()
result = agent.observe("cpu_percent", 96.0, "%")
print(result["summary"], result["alerts"][0]["action"])
```

### Detect a statistical anomaly after a stable baseline

```python
agent = MonitoringAgent(z_threshold=2.0)
for value in [10.0, 10.2, 9.8, 10.1, 9.9]:
    agent.observe("custom_metric", value)
spike = agent.observe("custom_metric", 30.0)
print(spike["severity"], spike["anomaly"]["z_score"], spike["statistics"]["mean"])
```

### Deduplicate and escalate repeated warnings

```python
agent = MonitoringAgent(alert_manager=AlertManager(escalation_repeat=3))
for value in (86.0, 87.0, 88.0):
    result = agent.observe("memory_percent", value)
    print(result["alerts"][0]["action"], result["alerts"][0]["alert"]["count"])
```

### Produce a health report

```python
agent = MonitoringAgent()
agent.observe("cpu_percent", 42.0)
agent.observe("memory_percent", 88.0)
report = agent.health_report()
print(report["status"], report["alerts"]["active"], sorted(report["metrics"]))
```

### Configure a lower-threshold rule and collect a sample

```python
agent = MonitoringAgent()
agent.configure_rule(ThresholdRule("free_percent", 20.0, 10.0, "lt"))
print(agent.observe("free_percent", 8.0)["severity"])
print(collect("disk_percent", 55.0, "%", agent=agent))
```

## Conformance

- `monitor_system(metric_name, value)` remains compatible and returns `summary` and `alerts`.
- The result includes `status`, `severity`, `statistics`, `anomaly`, and `diagnostics` keys.
- Metric names must match the identifier pattern; values must be finite non-boolean numbers.
- Collector histories are bounded by `max_samples` and preserve insertion order.
- Rolling statistics report count, mean, population standard deviation, min, max, and latest.
- Anomaly detection requires `min_samples`, non-zero spread, and `abs(z_score) >= z_threshold`.
- Threshold rules support `gt`, `ge`, `lt`, and `le` with validated threshold ordering.
- Threshold breaches and anomalies merge to the highest severity without duplication.
- Alerts are created with deterministic sequential ids and channel notification payloads.
- Repeated alerts within the dedup window increment count; warnings escalate at the repeat threshold.
- Health reports classify overall status as `healthy`, `degraded`, or `critical`.
- Every Python test in this module compiles and passes against the reference implementation.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| Empty or malformed metric name | `INVALID_METRIC` / `ValueError` | Use a letter-prefixed metric name up to 64 characters |
| NaN, infinity, or boolean value | `INVALID_METRIC` / `ValueError` | Pass a finite numeric observation |
| Invalid threshold ordering | `ValueError` | Order warning below critical for upper rules, or reverse for lower rules |
| Unsupported comparison operator | `ValueError` | Use `gt`, `ge`, `lt`, or `le` |
| Invalid z-score threshold | `ValueError` | Use a positive finite `z_threshold` |
| Too few samples for anomaly analysis | Empty anomaly list | Collect at least `min_samples` observations |
| Zero variance history | Empty anomaly list | Continue collecting varying samples |
| Repeated warning inside dedup window | `deduplicated` action | Increase `dedup_window` gap or wait for escalation |
| Repeated warning at escalation count | `escalated` action | Review the metric and raise the warning threshold if expected |
| Invalid alert manager configuration | `ValueError` | Provide non-empty channels and non-negative windows |
| Duplicate channel names | Deduplicated channel tuple | Provide distinct channel names |

## Quick Reference

| Function or Method | Purpose |
|--------------------|---------|
| `monitor_system(metric_name, value, ...)` | Observe one metric and return summary, alerts, and statistics |
| `collect(metric_name, value, unit, ...)` | Collect a validated sample into an agent's collector |
| `detect_anomalies(metric_name, ...)` | Detect latest-value anomalies across tracked metrics |
| `send_alert(metric_name, value, severity, ...)` | Dispatch an alert through an agent's alert manager |
| `ThresholdRule(metric, warning, critical, comparison)` | Configure severity classification thresholds |
| `MetricsCollector.collect(metric_name, value, unit)` | Validate and store one observation |
| `AlertManager.send_alert(metric, value, severity, ...)` | Create, deduplicate, or escalate a structured alert |
| `MonitoringAgent.observe(metric_name, value, unit)` | Run collection, anomaly detection, rule checks, and alerting |
| `MonitoringAgent.health_report()` | Summarize metrics, alerts, and agent counters |
| `compute_rolling_stats(values)` | Compute count, mean, stddev, min, max, and latest |
| `analyze_series(metric, values, ...)` | Detect high or low z-score anomalies |
| `classify_severity(value, warning, critical, ...)` | Classify a value against thresholds |

| Constant | Value |
|----------|-------|
| Monitoring agent id | `monitoring-agent` |
| Monitoring agent version | `2.0.0` |
| Default max samples | `120` per metric |
| Default z-score threshold | `2.0` |
| Default minimum samples | `4` |
| Default dedup window | `5` sequences |
| Default escalation repeat | `3` occurrences |
| Default channels | `log`, `webhook`, `email` |

## Related Modules

- `data-pipeline` — upstream batch data module declared as a dependency
- `api-gateway` — consumes monitoring metrics hooks for request health visibility
- `content-pipeline` — workflow dependency transitively required by `data-pipeline`
- `system` — advanced composition entry that wires this module into the demo system

## References

- MAM documentation — module structure, sections, and metadata conventions
- `plan-doc/full-mam.md` — canonical MAM source format and examples
- `spec/SPEC.md` — MAM v2 specification and section contracts
- `spec/grammar/grammar-v3.bnf` — declaration grammar used by the DSL sections
- `spec/sections/python.md` — Python section contract
- `spec/sections/tests.md` — Tests section contract
