import { DataType, SidataRecord, formFields, getDetailFields, typeLabels } from '@/lib/sidata-config';
import { getAppIdentity, getResolvedLogo } from '@/lib/app-identity';
import {
  buildFileDirectUrl,
  escapeHtmlAttribute,
  escapeHtmlText,
  getCleanStorageFileName,
} from '@/lib/file-link-utils';
import { showSidataToast } from '@/components/sidata/Toast';

function formatDateDisplay(v: unknown): string {
  if (v === null || v === undefined || v === '') return '-';
  const str = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (m) return `${Number(m[3])}/${Number(m[2])}/${m[1]}`;
  return str;
}

function formatFileCell(val: unknown): string {
  if (!val) return '-';
  const arr = Array.isArray(val) ? val : [val];
  const names = arr
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => {
      if (v.startsWith('data:image')) return 'Lampiran Foto';
      const direct = buildFileDirectUrl(v);
      return direct ? getCleanStorageFileName(direct) : v;
    });
  return names.length > 0 ? names.map(escapeHtmlText).join('<br/>') : '-';
}

function triggerIframePrint(htmlDocument: string): boolean {
  if (typeof document === 'undefined') return false;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText =
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    const win = iframe.contentWindow;
    if (!doc || !win) {
      cleanup();
      return false;
    }

    doc.open();
    doc.write(htmlDocument);
    doc.close();

    const doPrint = () => {
      try {
        win.focus();
        win.print();
      } catch (err) {
        console.error('Print failed:', err);
        showSidataToast('Gagal membuka dialog cetak', 'error');
      } finally {
        cleanup();
      }
    };

    // Wait briefly so logo image & layout settle before opening print dialog
    setTimeout(doPrint, 220);
    return true;
  } catch (err) {
    console.error('Print iframe error:', err);
    cleanup();
    return false;
  }
}

function buildLetterheadHtml(): string {
  const identity = getAppIdentity();
  const logo = getResolvedLogo(identity);
  return `
    <div class="letterhead">
      <img src="${escapeHtmlAttribute(logo)}" alt="${escapeHtmlAttribute(identity.appName)}" class="logo" />
      <div class="lh-text">
        <div class="lh-app">${escapeHtmlText(identity.appName)} &mdash; ${escapeHtmlText(identity.appSubtitle)}</div>
        <div class="lh-inst">${escapeHtmlText(identity.institutionFull)}</div>
      </div>
    </div>
  `;
}

function buildBasePrintStyles(orientation: 'landscape' | 'portrait'): string {
  return `
    @page { size: A4 ${orientation}; margin: 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-size: 11px;
      line-height: 1.45;
    }
    .letterhead {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-bottom: 10px;
      margin-bottom: 14px;
      border-bottom: 2px solid #0b4a2f;
    }
    .letterhead .logo {
      width: 44px;
      height: 44px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .lh-app {
      font-size: 14px;
      font-weight: 800;
      color: #0b4a2f;
      letter-spacing: 0.01em;
    }
    .lh-inst {
      font-size: 11.5px;
      font-weight: 600;
      color: #475569;
      margin-top: 2px;
    }
    .doc-title {
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 4px;
    }
    .meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      font-size: 10.5px;
      color: #475569;
      margin-bottom: 12px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: auto;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th {
      background: #0b4a2f;
      color: #ffffff;
      font-weight: 700;
      text-align: left;
      padding: 6px 7px;
      border: 1px solid #0b4a2f;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    td {
      padding: 5px 7px;
      border: 1px solid #cbd5e1;
      vertical-align: top;
      word-break: break-word;
      font-size: 10px;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .num { text-align: center; width: 32px; }
    .detail-table th {
      width: 210px;
      background: #f1f5f9;
      color: #334155;
      border-color: #cbd5e1;
      text-transform: none;
      font-size: 11px;
    }
    .detail-table td { font-size: 11px; }
    .footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #64748b;
    }
  `;
}

/**
 * Cetak tabel laporan (mengikuti data yang sedang difilter) melalui iframe tersembunyi.
 */
export function printReportTable(
  type: DataType,
  items: SidataRecord[],
  filterSummary?: string
): boolean {
  if (!items || items.length === 0) {
    showSidataToast(`Tidak ada data ${typeLabels[type]} untuk dicetak`, 'error');
    return false;
  }

  const identity = getAppIdentity();
  const fields = (formFields[type] || []).filter((f) => f.type !== 'html');
  const printDate = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const headerCells = fields
    .map((f) => `<th>${escapeHtmlText(f.label)}</th>`)
    .join('');

  const bodyRows = items
    .map((item, idx) => {
      const cells = fields
        .map((f) => {
          const val = item[f.id];
          if (f.type === 'file') {
            return `<td>${formatFileCell(val)}</td>`;
          }
          if (f.type === 'date') {
            return `<td>${escapeHtmlText(formatDateDisplay(val))}</td>`;
          }
          const hasVal = val !== null && val !== undefined && String(val).trim() !== '';
          return `<td>${hasVal ? escapeHtmlText(String(val)) : '-'}</td>`;
        })
        .join('');
      return `<tr><td class="num">${idx + 1}</td>${cells}</tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Laporan ${escapeHtmlText(typeLabels[type])} - ${escapeHtmlText(identity.appName)}</title>
  <style>${buildBasePrintStyles('landscape')}</style>
</head>
<body>
  ${buildLetterheadHtml()}
  <div class="doc-title">Laporan ${escapeHtmlText(typeLabels[type])}</div>
  <div class="meta-row">
    <span><strong>Tanggal Cetak:</strong> ${escapeHtmlText(printDate)}</span>
    <span><strong>Total Data:</strong> ${items.length} baris</span>
    ${filterSummary ? `<span><strong>Filter:</strong> ${escapeHtmlText(filterSummary)}</span>` : ''}
  </div>
  <table>
    <thead>
      <tr>
        <th class="num">No</th>
        ${headerCells}
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="footer">
    <span>${escapeHtmlText(identity.appName)} &bull; ${escapeHtmlText(identity.institutionFull)}</span>
    <span>Dicetak pada ${escapeHtmlText(new Date().toLocaleString('id-ID'))}</span>
  </div>
</body>
</html>`;

  return triggerIframePrint(html);
}

/**
 * Cetak satu data (Detail Data) dalam format lembar ringkasan A4 portrait.
 */
export function printSingleRecord(record: SidataRecord): boolean {
  const identity = getAppIdentity();
  const detailFields = getDetailFields(record);
  const fileFields = (formFields[record.type] || []).filter((f) => f.type === 'file');

  const rows = detailFields
    .map(
      (f) => `<tr><th>${escapeHtmlText(f.label)}</th><td>${escapeHtmlText(f.value)}</td></tr>`
    )
    .join('');

  const fileRows = fileFields
    .map((f) => {
      const val = record[f.id];
      if (!val) return '';
      return `<tr><th>${escapeHtmlText(f.label)}</th><td>${formatFileCell(val)}</td></tr>`;
    })
    .join('');

  const submittedText = record.submitted_at
    ? new Date(record.submitted_at).toLocaleString('id-ID')
    : '-';

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Detail ${escapeHtmlText(typeLabels[record.type])} - ${escapeHtmlText(identity.appName)}</title>
  <style>${buildBasePrintStyles('portrait')}</style>
</head>
<body>
  ${buildLetterheadHtml()}
  <div class="doc-title">Detail Data ${escapeHtmlText(typeLabels[record.type])}</div>
  <div class="meta-row">
    <span><strong>Dikirim:</strong> ${escapeHtmlText(submittedText)}</span>
    <span><strong>Dicetak:</strong> ${escapeHtmlText(new Date().toLocaleString('id-ID'))}</span>
  </div>
  <table class="detail-table">
    <tbody>
      ${rows}
      ${fileRows}
    </tbody>
  </table>
  <div class="footer">
    <span>${escapeHtmlText(identity.appName)} &bull; ${escapeHtmlText(identity.institutionFull)}</span>
    <span>&copy; ${new Date().getFullYear()} ${escapeHtmlText(identity.institutionFull)}</span>
  </div>
</body>
</html>`;

  return triggerIframePrint(html);
}

/**
 * Cetak ringkasan statistik/frekuensi (untuk Dashboard Modul / Statistik).
 */
export function printSummaryReport(
  title: string,
  subtitle: string,
  headers: [string, string],
  rows: Array<{ label: string; value: string | number }>,
  metrics?: Array<{ label: string; value: string | number }>
): boolean {
  const identity = getAppIdentity();
  const printDate = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const metricHtml =
    metrics && metrics.length > 0
      ? `<div class="meta-row">${metrics
          .map((m) => `<span><strong>${escapeHtmlText(m.label)}:</strong> ${escapeHtmlText(String(m.value))}</span>`)
          .join('')}</div>`
      : '';

  const tableRows = rows
    .map(
      (r, idx) =>
        `<tr><td class="num">${idx + 1}</td><td>${escapeHtmlText(r.label)}</td><td style="text-align:right;font-weight:700;">${escapeHtmlText(String(r.value))}</td></tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtmlText(title)} - ${escapeHtmlText(identity.appName)}</title>
  <style>${buildBasePrintStyles('portrait')}</style>
</head>
<body>
  ${buildLetterheadHtml()}
  <div class="doc-title">${escapeHtmlText(title)}</div>
  <div class="meta-row">
    <span>${escapeHtmlText(subtitle)}</span>
    <span><strong>Tanggal Cetak:</strong> ${escapeHtmlText(printDate)}</span>
  </div>
  ${metricHtml}
  <table>
    <thead>
      <tr>
        <th class="num">No</th>
        <th>${escapeHtmlText(headers[0])}</th>
        <th style="text-align:right;width:120px;">${escapeHtmlText(headers[1])}</th>
      </tr>
    </thead>
    <tbody>${tableRows || '<tr><td colspan="3" style="text-align:center;">Tidak ada data</td></tr>'}</tbody>
  </table>
  <div class="footer">
    <span>${escapeHtmlText(identity.appName)} &bull; ${escapeHtmlText(identity.institutionFull)}</span>
    <span>Dicetak pada ${escapeHtmlText(new Date().toLocaleString('id-ID'))}</span>
  </div>
</body>
</html>`;

  return triggerIframePrint(html);
}
