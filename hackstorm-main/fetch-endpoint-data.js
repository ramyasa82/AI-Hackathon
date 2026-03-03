#!/usr/bin/env node
/**
 * ThousandEyes Endpoint Data by IP and Time Range → JSON
 *
 * Fetches endpoint agent data (device, local network, wifi) for agents matching
 * a local IP, optionally with time-series metrics, and writes the result to a JSON file.
 *
 * Requires THOUSANDEYES_API_TOKEN in the environment (no hardcoded credentials).
 */

const BASE = 'https://api.thousandeyes.com/v7';
const os = require('os');

function usage() {
  console.error(`
Usage: node fetch-endpoint-data.js <localIp> [options]

  <localIp>     Optional local IP address to match (endpoint agent interface IP).
                If omitted, script auto-detects an active local IPv4 address.

Time range (one of):
  --window <w>           Relative window: e.g. 1h, 24h, 7d (used for metrics).
  --start <ISO8601>       Start time (UTC). Use with --end.
  --end <ISO8601>         End time (UTC). Use with --start.

Output:
  --output <name>         Optional base name. File is always created under EndpointData/ and includes local IP.

Example:
  THOUSANDEYES_API_TOKEN=your_token node fetch-endpoint-data.js 192.168.1.100 --window 24h
  THOUSANDEYES_API_TOKEN=your_token node fetch-endpoint-data.js --window 24h
  THOUSANDEYES_API_TOKEN=your_token node fetch-endpoint-data.js 10.0.0.5 --start 2025-03-01T00:00:00Z --end 2025-03-03T23:59:59Z --output out.json
`);
}

function parseArgs() {
  const args = process.argv.slice(2);
  if (args[0] === '--help' || args[0] === '-h') {
    usage();
    process.exit(0);
  }

  let localIp = null;
  let startIndex = 0;
  if (args[0] && !args[0].startsWith('--')) {
    localIp = args[0];
    startIndex = 1;
  }
  const options = { localIp, output: null, window: null, startDate: null, endDate: null };

  for (let i = startIndex; i < args.length; i++) {
    if (args[i] === '--window' && args[i + 1]) {
      options.window = args[++i];
    } else if (args[i] === '--start' && args[i + 1]) {
      options.startDate = args[++i];
    } else if (args[i] === '--end' && args[i + 1]) {
      options.endDate = args[++i];
    } else if (args[i] === '--output' && args[i + 1]) {
      options.output = args[++i];
    }
  }

  if (options.startDate && !options.endDate) {
    console.error('Error: --start requires --end.');
    process.exit(1);
  }
  if (options.endDate && !options.startDate) {
    console.error('Error: --end requires --start.');
    process.exit(1);
  }
  if (options.window && (options.startDate || options.endDate)) {
    console.error('Error: use either --window or --start/--end, not both.');
    process.exit(1);
  }

  return options;
}

function isPrivateIPv4(ip) {
  return /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip);
}

function detectLocalIPv4() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    for (const addr of (addrs || [])) {
      const family = typeof addr.family === 'string' ? addr.family : String(addr.family);
      if (family !== 'IPv4') continue;
      if (!addr.address || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;

      let score = 0;
      if (isPrivateIPv4(addr.address)) score += 100;
      if (/^(en|eth|wlan|wi-?fi)/i.test(name)) score += 20;
      if (/^(utun|tun|tap|vbox|docker|bridge|lo)/i.test(name)) score -= 50;

      candidates.push({ name, address: addr.address, score });
    }
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].address;
}

function normalizeIp(ip) {
  if (!ip || typeof ip !== 'string') return '';
  return ip.trim().toLowerCase();
}

function sanitizeIpForFile(ip) {
  return String(ip || '').replace(/[.:]/g, '_');
}

function ensureIpInFileName(baseName, ipToken) {
  const trimmed = String(baseName || '').trim();
  const withoutExt = trimmed.toLowerCase().endsWith('.json') ? trimmed.slice(0, -5) : trimmed;
  return withoutExt.includes(ipToken) ? `${withoutExt}.json` : `${withoutExt}_${ipToken}.json`;
}

function agentHasLocalIp(agent, localIp) {
  const want = normalizeIp(localIp);
  if (!want) return false;
  const profiles = agent.networkInterfaceProfiles || [];
  for (const p of profiles) {
    const addrs = p.addressProfiles || [];
    for (const a of addrs) {
      if (a.ipAddress && normalizeIp(a.ipAddress) === want) return true;
    }
  }
  return false;
}

async function teFetch(token, path, options = {}) {
  const url = path.startsWith('http') ? path : `${BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Accept': 'application/hal+json, application/json',
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...options.headers,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ThousandEyes API ${res.status}: ${text}`);
  }
  return res.json();
}

async function listEndpointAgents(token, aid = null) {
  const agents = [];
  let path = '/endpoint/agents?expand=networkInterfaceProfiles,vpnProfiles&max=100';
  if (aid) path += `&aid=${encodeURIComponent(aid)}`;

  while (path) {
    const url = path.startsWith('http') ? path : `${BASE}${path}`;
    const data = await teFetch(token, url);
    const list = data.agents || [];
    agents.push(...list);
    const next = data._links?.next?.href;
    path = next || null;
  }
  return agents;
}

async function listAccountGroups(token) {
  const groups = [];
  let path = '/account-groups?max=100';

  while (path) {
    const url = path.startsWith('http') ? path : `${BASE}${path}`;
    const data = await teFetch(token, url);
    const list = data.accountGroups || data.account_groups || data.groups || [];
    groups.push(...list);
    const next = data._links?.next?.href;
    path = next || null;
  }

  return groups;
}

async function listDynamicTests(token, aid = null) {
  let path = '/endpoint/tests/dynamic-tests/agent-to-server';
  if (aid) path += `?aid=${encodeURIComponent(aid)}`;
  const data = await teFetch(token, path);
  return data.tests || [];
}

async function getDynamicTestNetworkResults(token, testId, { window, startDate, endDate, agentId }, aid = null) {
  const params = new URLSearchParams();
  if (window) params.set('window', window);
  else if (startDate && endDate) {
    params.set('startDate', startDate);
    params.set('endDate', endDate);
  }
  if (aid) params.set('aid', aid);

  const body = agentId ? { searchFilters: { agentId: [agentId] } } : {};

  const results = [];
  let cursor = null;
  do {
    const q = new URLSearchParams(params);
    if (cursor) q.set('cursor', cursor);
    const path = `/endpoint/test-results/dynamic-tests/${testId}/network/filter?${q.toString()}`;
    const data = await teFetch(token, path, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const list = data.results || [];
    results.push(...list);
    const nextHref = data._links?.next?.href;
    cursor = nextHref ? new URL(nextHref).searchParams.get('cursor') : null;
  } while (cursor);
  return results;
}

function buildAgentPayload(agent) {
  const device = {
    id: agent.id,
    name: agent.name,
    computerName: agent.computerName,
    osVersion: agent.osVersion,
    platform: agent.platform,
    manufacturer: agent.manufacturer,
    model: agent.model,
    version: agent.version,
    publicIP: agent.publicIP,
    location: agent.location,
    lastSeen: agent.lastSeen,
    status: agent.status,
    aid: agent.aid,
  };
  const localNetwork = {
    networkInterfaceProfiles: agent.networkInterfaceProfiles || [],
  };
  const wifi = [];
  (agent.networkInterfaceProfiles || []).forEach((p) => {
    if (p.wirelessProfile) {
      wifi.push({
        interfaceName: p.interfaceName,
        ...p.wirelessProfile,
      });
    }
  });
  return {
    id: agent.id,
    device,
    localNetwork,
    wifi: wifi.length ? wifi : undefined,
    vpnProfiles: agent.vpnProfiles,
  };
}

async function main() {
  const opts = parseArgs();
  if (!opts.localIp) {
    const detectedIp = detectLocalIPv4();
    if (!detectedIp) {
      console.error('Error: could not auto-detect a local IPv4 address. Provide one explicitly as the first argument.');
      process.exit(1);
    }
    opts.localIp = detectedIp;
    console.error(`Auto-detected local IPv4: ${opts.localIp}`);
  }

  const token = process.env.THOUSANDEYES_API_TOKEN;
  if (!token) {
    console.error('Error: THOUSANDEYES_API_TOKEN environment variable is required.');
    process.exit(1);
  }

  const query = {
    localIp: opts.localIp,
    startDate: opts.startDate || null,
    endDate: opts.endDate || null,
    window: opts.window || null,
    accountGroupsScanned: [],
  };

  console.error('Fetching account groups...');
  let aids = [];
  try {
    const groups = await listAccountGroups(token);
    aids = groups
      .map((g) => g?.aid ?? g?.accountGroupId ?? g?.id)
      .filter((v) => v != null)
      .map((v) => String(v));
  } catch (e) {
    console.error(`Warning: could not list account groups (${e.message}). Falling back to current/default account group.`);
  }
  if (!aids.length) aids = [null];
  query.accountGroupsScanned = aids.filter((v) => v != null);

  console.error(`Fetching endpoint agents across ${aids.length} account group(s)...`);
  const allAgents = [];
  const seenAgentKeys = new Set();
  for (const aid of aids) {
    try {
      const agents = await listEndpointAgents(token, aid);
      for (const agent of agents) {
        const key = `${agent?.aid ?? aid ?? 'default'}:${agent?.id ?? ''}`;
        if (!agent?.id || seenAgentKeys.has(key)) continue;
        seenAgentKeys.add(key);
        allAgents.push(agent);
      }
    } catch (e) {
      console.error(`  Warning: could not fetch endpoint agents for aid ${aid ?? 'default'}: ${e.message}`);
    }
  }

  const matching = allAgents.filter((a) => agentHasLocalIp(a, opts.localIp));
  console.error(`Found ${matching.length} agent(s) with local IP ${opts.localIp}.`);

  const endpointAgents = matching.map(buildAgentPayload);
  let metrics = [];

  if (matching.length > 0 && (opts.window || (opts.startDate && opts.endDate))) {
    console.error('Fetching dynamic tests and metrics...');
    const testsByAid = new Map();
    const timeOpts = opts.window
      ? { window: opts.window }
      : { startDate: opts.startDate, endDate: opts.endDate };

    for (const agent of matching) {
      const agentAid = agent?.aid != null ? String(agent.aid) : null;
      if (!testsByAid.has(agentAid)) {
        try {
          const tests = await listDynamicTests(token, agentAid);
          testsByAid.set(agentAid, tests);
        } catch (e) {
          console.error(`  Warning: could not fetch dynamic tests for aid ${agentAid ?? 'default'}: ${e.message}`);
          testsByAid.set(agentAid, []);
        }
      }

      const tests = testsByAid.get(agentAid) || [];
      for (const test of tests) {
        const testId = test.testId;
        if (!testId) continue;
        try {
          const results = await getDynamicTestNetworkResults(token, testId, {
            ...timeOpts,
            agentId: agent.id,
          }, agentAid);
          if (results.length) {
            metrics.push({
              testId,
              testName: test.testName,
              agentId: agent.id,
              aid: agentAid,
              results,
            });
          }
        } catch (e) {
          console.error(`  Warning: could not fetch results for test ${testId} (aid ${agentAid ?? 'default'}): ${e.message}`);
        }
      }
    }
  }

  const output = {
    query,
    endpointAgents,
    metrics,
  };

  const fs = await import('fs');
  const path = await import('path');
  const outputDir = 'EndpointData';
  const ipToken = sanitizeIpForFile(opts.localIp);
  const timestampToken = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  let outFileName;
  if (opts.output) {
    outFileName = ensureIpInFileName(path.basename(opts.output), ipToken);
  } else {
    outFileName = `endpoint_data_${ipToken}_${timestampToken}.json`;
  }

  fs.mkdirSync(outputDir, { recursive: true });
  const outPath = path.join(outputDir, outFileName);
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), 'utf8');
  console.error(`Written to ${outPath}`);
  console.log(outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
