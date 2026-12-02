import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cleanData } from '../src/cleanData.js';

const fixture = readFileSync(new URL('../service-usage.json', import.meta.url), 'utf8');
const { rows, services, dataQualityReport } = cleanData(fixture);
const find = (date, service) => rows.find(row => row.date === date && row.service === service);

test('keeps one copy of the identical October 12 payments row', () => {
  const copies = rows.filter(row => row.date === '2026-10-12' && row.service === 'payments-api');
  assert.equal(copies.length, 1);
  assert.equal(copies[0].requests, 92895);
  assert.equal(dataQualityReport.issues.filter(issue => issue.type === 'duplicate').length, 1);
});

test('keeps canonical October 19 payments and reports the gateway gap', () => {
  assert.equal(services.length, 8);
  assert.equal(find('2026-10-19', 'payments-api').requests, 95398);
  assert.equal(find('2026-10-19', 'web-gateway'), undefined);
  assert.deepEqual(dataQualityReport.issues.filter(issue => issue.type === 'missing-service-day'), [
    { type: 'missing-service-day', date: '2026-10-19', service: 'web-gateway' }
  ]);
  assert.ok(dataQualityReport.issues.some(issue => issue.type === 'conflict' && issue.date === '2026-10-19'));
  assert.equal(dataQualityReport.droppedRows, 2);
  assert.equal(dataQualityReport.fixedRows, 0);
  assert.equal(rows.length, 239);
});

test('preserves missing latency and signed costs while sorting out-of-order rows', () => {
  assert.equal(find('2026-10-05', 'media-resize').p95_ms, null);
  assert.equal(find('2026-10-15', 'auth-api').p95_ms, null);
  assert.equal(find('2026-10-09', 'search').cost_usd, -130.28);
  assert.equal(dataQualityReport.issues.filter(issue => issue.type === 'missing-latency').length, 2);
  assert.equal(dataQualityReport.issues.filter(issue => issue.type === 'negative-cost').length, 1);
  assert.deepEqual(rows.map(row => row.date), rows.map(row => row.date).sort());
});
