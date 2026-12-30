import { DataType, SidataRecord, formFields, getDetailFields, typeLabels } from '@/lib/sidata-config';
import { getAppIdentity, getResolvedLogo } from '@/lib/app-identity';
import {
  buildFileDirectUrl,
  buildFileOpenRedirectUrl,
  escapeHtmlAttribute,
  escapeHtmlText,
  getCleanStorageFileName,
  isImageFileUrl,
} from '@/lib/file-link-utils';
import { showSidataToast } from '@/components/sidata/Toast';

export interface ReportColumn {
  id: string;
  label: string;
  isFile: boolean;
  isDate?: boolean;
}

export function formatReportDate(v: unknown): string {
  if (v === null || v === undefined || v === '') return '-';
  const str = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (m) return `${Number(m[3])}/${Number(m[2])}/${m[1]}`;
  return str;
}

export function buildClickableFileLinksHtml(val: unknown): string {
  if (!val) return '-';
  const arr = Array.isArray(val) ? val : [val];
  const links = arr
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => {
      if (v.startsWith('data:image')) {
        return `<span class="file-inline">🖼️ Lampiran Foto</span>`;
      }
      const directUrl = buildFileDirectUrl(v);
      if (directUrl) {
        const displayName = getCleanStorageFileName(directUrl);
        const openUrl = buildFileOpenRedirectUrl(directUrl);
        const icon = isImageFileUrl(directUrl) ? '🖼️' : '📄';
        return `<a href="${escapeHtmlAttribute(openUrl)}" target="_blank" rel="noopener noreferrer" class="file-link">${icon} ${escapeHtmlText(displayName)}</a>`;
      }
      return `<span>${escapeHtmlText(v)}</span>`;
    });
  return links.length > 0 ? `<div class="file-list">${links.join('')}</div>` : '-';
}

export function buildLetterheadHtml(): string {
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

export function buildBaseReportStyles(orientation: 'landscape' | 'portrait', colCount = 8): string {
  // Adaptive typography matching the Print sheet proportions cleanly on A4
  const isDense = colCount >= 11;
  const isMedium = colCount >= 8 && colCount < 11;
  const thSize = isDense ? 8.5 : isMedium ? 9 : 9.5;
  const tdSize = isDense ? 8.8 : isMedium ? 9.5 : 10;
  const cellPad = isDense ? '5px 5px' : isMedium ? '5px 6px' : '6px 7px';

  return `
    @page { size: A4 ${orientation}; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-size: 10.5px;
      line-height: 1.42;
    }
    .letterhead {
      display: flex;
      align-items: center;
      gap: 11px;
      padding-bottom: 9px;
      margin-bottom: 12px;
      border-bottom: 2px solid #0b4a2f;
    }
    .letterhead .logo {
      width: 40px;
      height: 40px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .lh-app {
      font-size: 13.5px;
      font-weight: 800;
      color: #0b4a2f;
      letter-spacing: 0.01em;
    }
    .lh-inst {
      font-size: 11px;
      font-weight: 600;
      color: #475569;
      margin-top: 1px;
    }
    .doc-title {
      font-size: 14.5px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 4px;
    }
    .meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      font-size: 10px;
      color: #475569;
      margin-bottom: 10px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: auto;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th {
      background: #0b4a2f;
      color: #ffffff;
      font-weight: 700;
      text-align: left;
      padding: ${cellPad};
      border: 1px solid #0b4a2f;
      font-size: ${thSize}px;
      text-transform: uppercase;
      letter-spacing: 0.025em;
      vertical-align: middle;
    }
    td {
      padding: ${cellPad};
      border: 1px solid #cbd5e1;
      vertical-align: top;
      word-break: normal;
      overflow-wrap: break-word;
      font-size: ${tdSize}px;
      color: #0f172a;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .num {
      text-align: center;
      width: 28px;
      white-space: nowrap;
    }
    .col-date {
      white-space: nowrap;
    }
    .col-file {
      min-width: 112px;
    }
    .file-list {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .file-link {
      color: #0b4a2f;
      text-decoration: underline;
      font-weight: 600;
      word-break: break-all;
      display: inline-block;
    }
    .file-inline {
      color: #0b4a2f;
      font-weight: 600;
    }
    .detail-table th {
      width: 210px;
      background: #f1f5f9;
      color: #334155;
      border-color: #cbd5e1;
      text-transform: none;
      font-size: 10.5px;
    }
    .detail-table td { font-size: 10.5px; }
    .footer {
      margin-top: 16px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #64748b;
    }
  `;
}

export function buildReportBodyHtml(options: {
  title: string;
  columns: ReportColumn[];
  items: SidataRecord[];
  metaEntries: Array<{ label: string; value: string }>;
}): string {
  const identity = getAppIdentity();
  const { title, columns, items, metaEntries } = options;

  const headerCells = columns
    .map((c) => {
      const cls = c.isDate ? ' class="col-date"' : c.isFile ? ' class="col-file"' : '';
      return `<th${cls}>${escapeHtmlText(c.label)}</th>`;
    })
    .join('');

  const bodyRows = items
    .map((item, idx) => {
      const cells = columns
        .map((c) => {
          const val = item[c.id];
          if (c.isFile) {
            return `<td class="col-file">${buildClickableFileLinksHtml(val)}</td>`;
          }
          if (c.isDate) {
            return `<td class="col-date">${escapeHtmlText(formatReportDate(val))}</td>`;
          }
          const hasVal = val !== null && val !== undefined && String(val).trim() !== '';
          return `<td>${hasVal ? escapeHtmlText(String(val)) : '-'}</td>`;
        })
        .join('');
      return `<tr><td class="num">${idx + 1}</td>${cells}</tr>`;
    })
    .join('');

  const metaHtml = metaEntries
    .map(
      (m) => `<span><strong>${escapeHtmlText(m.label)}:</strong> ${escapeHtmlText(m.value)}</span>`
    )
    .join('');

  return `
    ${buildLetterheadHtml()}
    <div class="doc-title">${escapeHtmlText(title)}</div>
    <div class="meta-row">${metaHtml}</div>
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
  `;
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

    setTimeout(doPrint, 220);
    return true;
  } catch (err) {
    console.error('Print iframe error:', err);
    cleanup();
    return false;
  }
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
  const columns: ReportColumn[] = fields.map((f) => ({
    id: f.id,
    label: f.label,
    isFile: f.type === 'file',
    isDate: f.type === 'date',
  }));

  const printDate = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const metaEntries: Array<{ label: string; value: string }> = [
    { label: 'Tanggal Cetak', value: printDate },
    { label: 'Total Data', value: `${items.length} baris` },
  ];
  if (filterSummary) {
    metaEntries.push({ label: 'Filter', value: filterSummary });
  }

  const body = buildReportBodyHtml({
    title: `Laporan ${typeLabels[type]}`,
    columns,
    items,
    metaEntries,
  });

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Laporan ${escapeHtmlText(typeLabels[type])} - ${escapeHtmlText(identity.appName)}</title>
  <style>${buildBaseReportStyles('landscape', columns.length + 1)}</style>
</head>
<body>${body}</body>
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
      return `<tr><th>${escapeHtmlText(f.label)}</th><td>${buildClickableFileLinksHtml(val)}</td></tr>`;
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
  <style>${buildBaseReportStyles('portrait', 2)}</style>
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
          .map(
            (m) =>
              `<span><strong>${escapeHtmlText(m.label)}:</strong> ${escapeHtmlText(String(m.value))}</span>`
          )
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
  <style>${buildBaseReportStyles('portrait', 3)}</style>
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
