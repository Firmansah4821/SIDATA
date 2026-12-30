import html2pdf from 'html2pdf.js';
import { DataType, SidataRecord, typeLabels, formFields } from '@/lib/sidata-config';
import { showSidataToast } from '@/components/sidata/Toast';
import {
  buildBaseReportStyles,
  buildReportBodyHtml,
  type ReportColumn,
} from '@/lib/print-report';

// ─── Shared PDF export helper ───
// Menggunakan desain, kop instansi, ukuran, dan format tabel yang IDENTIK
// dengan tombol Cetak (print-report.ts), serta menjaga seluruh tautan dokumen
// (JPG, PNG, PDF, dsb.) tetap dapat diklik langsung di hasil file PDF.

export type PdfColumn = ReportColumn;

export interface ExportPDFOptions {
  /** 'submit' = single record ("Data dikirim pada"), 'total' = toolbar ("Total Data"). */
  subtitle?: 'submit' | 'total';
  /** Output file name. Defaults to "<Laporan_Menu>_<YYYY-MM-DD>.pdf". */
  fileName?: string;
}

export function buildPdfColumns(type: DataType): PdfColumn[] {
  const fields = (formFields[type] || []).filter((f) => f.type !== 'html');
  const getFieldLabel = (f: { id: string; label: string }) => {
    if (f.id === 'foto_tamu') return 'Foto Tamu';
    if (f.id === 'foto_perjalanan') return 'Foto Perjalanan';
    if (f.id === 'foto_lembur') return 'Foto Dokumentasi';
    return f.label;
  };
  return fields.map((f) => ({
    id: f.id,
    label: getFieldLabel(f),
    isFile: f.type === 'file',
    isDate: f.type === 'date',
  }));
}

const IDENTITY_FIELDS: Partial<Record<DataType, string[]>> = {
  surat_masuk: ['nomor_buku', 'nomor_surat'],
};

export function recordIdentity(item: SidataRecord): string {
  const candidates = IDENTITY_FIELDS[item.type] || [];
  for (const field of candidates) {
    const value = item[field];
    if (value !== null && value !== undefined && String(value).trim()) {
      return String(value).trim();
    }
  }
  return item.id;
}

function sanitizeFileName(value: string): string {
  return (
    value
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'record'
  );
}

export function buildRecordPdfFileName(item: SidataRecord): string {
  const menu = typeLabels[item.type].replace(/\s+/g, '-');
  return `Laporan-${menu}-${sanitizeFileName(recordIdentity(item))}.pdf`;
}

const executePdfExport = async (
  bodyHtml: string,
  stylesCss: string,
  fileName: string
) => {
  const rootWidth = 1040;
  const iframe = document.createElement('iframe');
  iframe.style.cssText = `position:fixed;left:0;top:0;width:${rootWidth + 80}px;height:100vh;opacity:0;pointer-events:none;z-index:-1;border:none;`;
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) throw new Error('Cannot access iframe document');

    iframeDoc.open();
    iframeDoc.write(`<!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="utf-8" />
        <style>
          ${stylesCss}
          #pdf-root {
            width: ${rootWidth}px;
            padding: 0;
            background: #ffffff;
          }
        </style>
      </head>
      <body>
        <div id="pdf-root">${bodyHtml}</div>
      </body>
      </html>`);
    iframeDoc.close();

    // Tunggu gambar logo dan layout selesai dimuat
    const imgs = Array.from(iframeDoc.images);
    await Promise.all(
      imgs.map(
        (img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((res) => {
                img.onload = () => res();
                img.onerror = () => res();
                setTimeout(res, 600);
              })
      )
    );
    await new Promise<void>((r) => setTimeout(r, 180));

    const root = iframeDoc.getElementById('pdf-root');
    if (!root) throw new Error('PDF root not found');

    const contentHeight = Math.max(root.scrollHeight, root.offsetHeight, 760);
    iframe.style.height = `${contentHeight + 60}px`;
    await new Promise<void>((r) => setTimeout(r, 60));

    await html2pdf()
      .set({
        margin: 10,
        filename: fileName,
        // Pastikan setiap tag <a href="..."> (JPG, PNG, PDF, dokumen) dapat diklik di PDF
        enableLinks: true,
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: {
          scale: 1.5,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          width: rootWidth,
          windowWidth: rootWidth,
          windowHeight: contentHeight + 60,
          scrollX: 0,
          scrollY: 0,
        },
        pagebreak: { mode: ['css', 'legacy'] },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
      })
      .from(root)
      .save();

    showSidataToast('Laporan PDF berhasil diunduh', 'success');
  } catch (err) {
    console.error('PDF export error:', err);
    showSidataToast('Gagal mengunduh PDF', 'error');
  } finally {
    if (iframe.parentNode) document.body.removeChild(iframe);
  }
};

/**
 * Export records to PDF — desain, proporsi, dan tautan file klikable identik dengan tombol Cetak.
 */
export async function exportPDF(
  menu: string,
  columns: PdfColumn[],
  data: SidataRecord[],
  opts: ExportPDFOptions = {}
) {
  const title = `Laporan ${menu}`;
  const printDate = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const first = data[0];
  const submitDate = first?.submitted_at
    ? new Date(first.submitted_at).toLocaleDateString('id-ID', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '-';

  const metaEntries: Array<{ label: string; value: string }> = [
    { label: 'Tanggal Cetak', value: printDate },
    opts.subtitle === 'total'
      ? { label: 'Total Data', value: `${data.length} baris` }
      : { label: 'Data Dikirim Pada', value: submitDate },
  ];

  const bodyHtml = buildReportBodyHtml({
    title,
    columns,
    items: data,
    metaEntries,
  });

  const stylesCss = buildBaseReportStyles('landscape', columns.length + 1);
  const fileName =
    opts.fileName ||
    `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;

  await executePdfExport(bodyHtml, stylesCss, fileName);
}
