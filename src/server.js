import express from 'express';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cleanData } from './cleanData.js';

const source = new URL('../service-usage.json', import.meta.url);
const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));
const dataset = cleanData(await readFile(source, 'utf8'));
const app = express();

app.get('/api/usage', (req, res) => {
  const { service } = req.query;
  if (service === undefined) return res.json(dataset);
  if (typeof service !== 'string' || !dataset.services.includes(service)) {
    return res.status(400).json({ error: 'Choose a service from the API service list.' });
  }
  return res.json({ ...dataset, rows: dataset.rows.filter(row => row.service === service) });
});
app.use(express.static(publicDirectory));

const port = process.env.PORT || 8000;
app.listen(Number(port), '127.0.0.1', () => {
  console.log('Morning triage: http://127.0.0.1:' + port);
  const { inputRows, outputRows, droppedRows, fixedRows } = dataset.dataQualityReport;
  console.log({ inputRows, outputRows, droppedRows, fixedRows });
});
