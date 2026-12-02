const servicePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const regionPattern = /^[a-z]{2}(?:-[a-z]+)+-[0-9]+$/;

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function cleanData(json) {
  const input = JSON.parse(json.replace(/^\uFEFF/, ''));
  if (!Array.isArray(input)) throw new TypeError('Expected a JSON array of usage rows.');

  const report = { inputRows: input.length, outputRows: 0, droppedRows: 0, fixedRows: 0, issues: [] };
  const groups = new Map();
  const note = (type, row, details = {}) => {
    report.issues.push({ type, date: row.date, service: row.service, ...details });
  };

  for (const [index, raw] of input.entries()) {
    const sourceRow = index + 1;
    const { date, region, requests, errors, p95_ms, cost_usd } = raw ?? {};
    const service = typeof raw?.service === 'string' ? raw.service.trim().toLowerCase() : '';
    if (!isDate(date) || !servicePattern.test(service) || !regionPattern.test(region)
        || !Number.isSafeInteger(requests) || requests < 0 || !Number.isSafeInteger(errors)
        || errors < 0 || errors > requests || !Number.isFinite(cost_usd)
        || (p95_ms != null && (!Number.isFinite(p95_ms) || p95_ms < 0))) {
      report.droppedRows++;
      note('invalid-row', { date, service }, { sourceRow });
      continue;
    }
    const row = { date, service, region, requests, errors, p95_ms: p95_ms ?? null, cost_usd };
    const key = JSON.stringify([date, service, region]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ row, sourceRow, canonical: raw.service === service, missingField: p95_ms === undefined });
  }

  const rows = [];
  for (const candidates of groups.values()) {
    const unique = new Map();
    for (const candidate of candidates) {
      const signature = JSON.stringify(candidate.row);
      const previous = unique.get(signature);
      if (!previous) {
        unique.set(signature, candidate);
        continue;
      }
      const preferCandidate = candidate.canonical && !previous.canonical;
      report.droppedRows++;
      note('duplicate', candidate.row, { sourceRow: preferCandidate ? previous.sourceRow : candidate.sourceRow });
      if (preferCandidate) unique.set(signature, candidate);
    }

    const distinct = [...unique.values()];
    const canonical = distinct.filter(candidate => candidate.canonical);
    const kept = distinct.length === 1 ? distinct[0] : canonical.length === 1 ? canonical[0] : undefined;
    if (distinct.length > 1) {
      const rejected = distinct.filter(candidate => candidate !== kept);
      report.droppedRows += rejected.length;
      note('conflict', distinct[0].row, {
        keptSourceRow: kept?.sourceRow ?? null,
        droppedSourceRows: rejected.map(candidate => candidate.sourceRow)
      });
    }
    if (!kept) continue;

    const { row, sourceRow, missingField } = kept;
    if (!kept.canonical || missingField) report.fixedRows++;
    if (!kept.canonical) note('normalized-service', row, { sourceRow });
    if (row.p95_ms === null) note('missing-latency', row, { sourceRow });
    if (row.cost_usd < 0) note('negative-cost', row, { sourceRow, costUsd: row.cost_usd });
    rows.push(row);
  }

  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service) || a.region.localeCompare(b.region));
  const services = [...new Set([...groups.values()].map(([candidate]) => candidate.row.service))].sort();
  const dates = [...groups.keys()].map(key => JSON.parse(key)[0]).sort();
  const coverage = new Set(rows.map(row => JSON.stringify([row.date, row.service])));
  if (dates.length) {
    const end = new Date(dates.at(-1));
    for (const day = new Date(dates[0]); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
      const date = day.toISOString().slice(0, 10);
      for (const service of services) {
        if (!coverage.has(JSON.stringify([date, service]))) note('missing-service-day', { date, service });
      }
    }
  }
  report.outputRows = rows.length;
  return { rows, services, latestDate: dates.at(-1) ?? null, dataQualityReport: report };
}
