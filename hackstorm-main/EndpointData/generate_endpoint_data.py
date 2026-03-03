import json
import os
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(__file__)
meta = json.load(open(os.path.join(ROOT, "log-metadata.json")))
global_metrics = json.load(open(os.path.join(ROOT, "endpoint-metrics-global.json")))

agent = global_metrics["endpointAgent"]
aid = global_metrics["aid"]

def first_ip(ips):
    return ips[0] if ips else None

def iso_to_dt(iso):
    if not iso:
        return None
    return datetime.fromisoformat(iso.replace("Z", "+00:00"))

created = []
for item in meta:
    start_dt = iso_to_dt(item.get("meetingStartIso"))
    end_dt = iso_to_dt(item.get("meetingEndIso"))

    if start_dt and end_dt:
        query_start = (start_dt - timedelta(minutes=5)).astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        query_end = (end_dt + timedelta(minutes=5)).astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    else:
        query_start = global_metrics["metricWindow"]["start"]
        query_end = global_metrics["metricWindow"]["end"]

    local_ip = first_ip(item.get("localIps") or [])

    out = {
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "sourceLog": item.get("file"),
        "correlation": {
            "participantName": item.get("participantName"),
            "meetingCorrelationId": item.get("meetingCorrelationId"),
            "meetingStart": item.get("meetingStartIso"),
            "meetingEnd": item.get("meetingEndIso"),
            "localIpFromWebRtcLog": local_ip,
            "localIpsFound": item.get("localIps") or [],
            "endpointAgent": {
                "aid": aid,
                "id": agent.get("id"),
                "name": agent.get("name"),
                "computerName": agent.get("computerName"),
                "publicIP": agent.get("publicIP"),
                "locationName": agent.get("locationName"),
            },
            "matchStrategy": "single-endpoint-agent-in-account + local-ip-extracted-from-webrtc-log",
            "note": "Correlation generated automatically from CallLogs. Local IP is extracted from the WebRTC log; endpoint metrics are sourced from the available endpoint agent in this account.",
        },
        "queryWindow": {
            "start": query_start,
            "end": query_end,
            "aggregationType": global_metrics["metricWindow"]["aggregationType"],
            "metricSourceWindow": global_metrics["metricWindow"],
        },
        "metrics": global_metrics["metrics"],
    }

    out_name = item["fileName"].replace("webrtc-log-", "endpoint-correlation-")
    out_path = os.path.join(ROOT, out_name)
    with open(out_path, "w") as f:
        json.dump(out, f, indent=2)
    created.append(out_path)

print(f"created {len(created)} files")
for p in created:
    print(p)
