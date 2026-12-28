#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error('Usage: node scripts/build-medicine-catalog-sql.mjs <pmd-export.csv> <output.sql>');
  process.exit(2);
}

function detectDelimiter(source) {
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (let i = 0; i < firstLine.length; i += 1) {
    const char = firstLine[i];
    if (char === '"' && firstLine[i + 1] === '"' && quoted) { i += 1; continue; }
    if (char === '"') quoted = !quoted;
    else if (!quoted && char in counts) counts[char] += 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ',';
}

function parseCsv(source, delimiter) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) { row.push(field); field = ''; }
    else if (char === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += char;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row); }
  if (quoted) throw new Error('CSV файлд хаагдаагүй хашилт байна.');
  return rows;
}

const normalizeHeader = (value) => String(value ?? '').trim().toLowerCase().replace(/[\s\-./()№]+/g, '_').replace(/[^\p{L}\p{N}_]/gu, '').replace(/^_+|_+$/g, '');
const headerMap = {
  external_id: ['external_id','id','record_id','бүртгэлийн_id','эмийн_id','мэдээллийн_id'],
  trade_name: ['trade_name','trade','brand','худалдааны_нэр','худалдааны_нэр_trade_name','trade_name_худалдааны_нэр','эмийн_худалдааны_нэр','эмийн_нэр','бүтээгдэхүүний_нэр','худалдааны_нэр_марк'],
  inn: ['inn','international_name','generic_name','олон_улсын_нэршил','олон_улсын_нэршил_inn','inn_олон_улсын_нэршил','олон_улсын_нэр','олон_улсын_ерөнхий_нэршил','найрлага','найрлага_inn','идэвхт_бодис'],
  strength: ['strength','dose','тун','тун_хэмжээ','агууламж'],
  dosage_form: ['dosage_form','form','эмийн_хэлбэр','эмийн_хэлбэр_dosage_form','хэлбэр'],
  package_description: ['package_description','package','pack','савлалт','савлагаа','савлалтын_хэмжээ','хэмжээ_савлалт'],
  manufacturer: ['manufacturer','үйлдвэрлэгч','үйлдвэрлэгч_manufacturer','үйлдвэрлэгчийн_нэр','байгууллагын_нэр'],
  country: ['country','улс','үйлдвэрлэгч_улс','гарал_үүслийн_улс'],
  registration_no: ['registration_no','registration_number','бүртгэлийн_дугаар','улсын_бүртгэлийн_дугаар','улсын_бүртгэлийн_дугаар_registration_no','зөвшөөрлийн_дугаар','гэрчилгээний_дугаар'],
  aliases: ['aliases','alias','синоним','нэрийн_хувилбар','өөр_нэршил'],
  source_updated_at: ['source_updated_at','updated_at','шинэчилсэн_огноо','мэдээллийн_огноо','огноо'],
};
const resolveHeaders = (headers) => {
  const normalized = headers.map(normalizeHeader);
  const resolved = {};
  for (const [target, aliases] of Object.entries(headerMap)) {
    const index = normalized.findIndex((value) => aliases.includes(value));
    if (index >= 0) resolved[target] = index;
  }
  if (resolved.registration_no === undefined && resolved.external_id !== undefined) resolved.registration_no = resolved.external_id;
  if (resolved.external_id === undefined && resolved.registration_no !== undefined) resolved.external_id = resolved.registration_no;
  if (resolved.strength === undefined && resolved.package_description !== undefined) resolved.strength = resolved.package_description;
  return resolved;
};
const latinize = (value) => {
  const map = { 'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'j','з':'z','и':'i','й':'i','к':'k','л':'l','м':'m','н':'n','о':'o','ө':'oe','п':'p','р':'r','с':'s','т':'t','у':'u','ү':'ue','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ы':'y','э':'e','ю':'yu','я':'ya','ъ':'','ь':'' };
  return [...value.toLowerCase()].map((char) => map[char] ?? char).join('');
};
const sqlValue = (value) => `'${String(value ?? '').replace(/\0/g, '').replace(/'/g, "''").trim()}'`;
const source = readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, '');
const delimiter = detectDelimiter(source);
const rows = parseCsv(source, delimiter);
if (rows.length < 2) throw new Error('CSV файлд header болон дор хаяж нэг эмийн мөр байх шаардлагатай.');
const headers = rows[0];
const map = resolveHeaders(headers);
if (map.trade_name === undefined) throw new Error(`Худалдааны нэрийн багана олдсонгүй. Олдсон баганууд: ${headers.join(', ')}`);
const allowed = ['external_id','trade_name','inn','strength','dosage_form','package_description','manufacturer','country','registration_no','aliases','source_updated_at'];
const items = rows.slice(1).filter((row) => row.some((value) => String(value ?? '').trim())).map((row, index) => {
  const item = Object.fromEntries(allowed.map((key) => [key, map[key] === undefined ? '' : String(row[map[key]] ?? '').trim()]));
  if (!item.trade_name) throw new Error(`CSV-ийн ${index + 2}-р мөрөнд худалдааны нэр хоосон байна.`);
  const generatedAliases = [item.trade_name.toLowerCase(), item.inn.toLowerCase(), latinize(item.trade_name), latinize(item.inn)];
  item.aliases = [...new Set([item.aliases, ...generatedAliases].filter(Boolean))].join('; ');
  if (!item.external_id && item.registration_no) item.external_id = item.registration_no;
  return item;
});
if (!items.length) throw new Error('Импортлох эмийн мөр олдсонгүй.');
const statements = items.map((item) => {
  const fields = ['id', ...allowed, 'source_url','is_active','created_at','updated_at'];
  const values = [randomUUID(), ...allowed.map((key) => item[key]), 'https://pmd.hdc.gov.mn/search', 1, 'CURRENT_TIMESTAMP', 'CURRENT_TIMESTAMP'];
  const valueSql = values.map((value, i) => i >= fields.length - 3 ? value : sqlValue(value)).join(', ');
  const updateFields = 'external_id = excluded.external_id, trade_name = excluded.trade_name, inn = excluded.inn, strength = excluded.strength, dosage_form = excluded.dosage_form, package_description = excluded.package_description, manufacturer = excluded.manufacturer, country = excluded.country, registration_no = excluded.registration_no, aliases = excluded.aliases, source_url = excluded.source_url, source_updated_at = excluded.source_updated_at, is_active = 1, updated_at = CURRENT_TIMESTAMP';
  return `INSERT INTO medicine_catalog (${fields.join(', ')}) VALUES (${valueSql})\nON CONFLICT(external_id) WHERE external_id IS NOT NULL AND external_id <> '' DO UPDATE SET\n  ${updateFields}\nON CONFLICT(trade_name, inn, strength, dosage_form, manufacturer) DO UPDATE SET\n  ${updateFields};`;
});
const sql = `-- PMD open registry normalized import from ${inputPath}; ${items.length} rows.\nBEGIN TRANSACTION;\n${statements.join('\n\n')}\nCOMMIT;\n`;
writeFileSync(outputPath, sql, 'utf8');
console.log(`Generated ${items.length} medicine catalog upserts (CSV delimiter ${delimiter === '\t' ? 'TAB' : delimiter}): ${outputPath}`);
