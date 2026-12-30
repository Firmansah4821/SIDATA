import html2pdf from 'html2pdf.js';
import { DataType, SidataRecord, typeLabels, formFields } from '@/lib/sidata-config';
import { getAppIdentity, getResolvedLogo } from '@/lib/app-identity';
import { showSidataToast } from '@/components/sidata/Toast';
import {
  buildBaseReportStyles,
  buildReportBodyHtml,
  type ReportColumn,
} from '@/lib/print-report';

// ─── Shared PDF export helper ───
// Menggunakan desain, kop instansi, warna header hijau, proporsi kolom 100% A4 landscape,
// dan tautan file klikable (JPG, PNG, PDF, dsb.) yang IDENTIK dengan tombol Cetak.
// Semua CSS disematkan langsung di dalam elemen root + inline style agar html2pdf.js
// tidak kehilangan gaya saat melakukan cloneNode ke container overlay.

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

/**
 * Resolves the app logo to an inline Data URL so html2canvas renders it crisply
 * at exact 40x40px without cross-origin canvas tainting.
 */
async function resolveLogoAsDataUrl(): Promise<string> {
  const logoSrc = getResolvedLogo(getAppIdentity());
  if (!logoSrc || logoSrc.startsWith('data:')) return logoSrc;
  if (typeof fetch === 'undefined' || typeof FileReader === 'undefined') return logoSrc;

  try {
    const res = await fetch(logoSrc, { mode: 'cors' });
    if (!res.ok) return logoSrc;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : logoSrc);
      reader.onerror = () => resolve(logoSrc);
      reader.readAsDataURL(blob);
    });
  } catch {
    return logoSrc;
  }
}

/**
 * Builds the detached root DOM element passed to html2pdf.
 * Exported for automated verification of styles, image sizing, and clickable links.
 */
export function buildPdfRootElement(bodyHtml: string, stylesCss: string): HTMLDivElement {
  const root = document.createElement('div');
  root.id = 'sidata-pdf-root';
  root.style.cssText =
    "width:100%;max-width:100%;box-sizing:border-box;margin:0;padding:0;background:#ffffff;color:#0f172a;font-family:'Plus Jakarta Sans','Segoe UI',Arial,sans-serif;line-height:1.4;";

  const styleEl = document.createElement('style');
  styleEl.textContent = stylesCss;
  root.appendChild(styleEl);

  const contentWrap = document.createElement('div');
  contentWrap.style.cssText = 'width:100%;box-sizing:border-box;margin:0;padding:0;background:#ffffff;';
  contentWrap.innerHTML = bodyHtml;
  root.appendChild(contentWrap);

  return root;
}

const executePdfExport = async (
  bodyHtml: string,
  stylesCss: string,
  fileName: string,
  rowCount: number
) => {
  const root = buildPdfRootElement(bodyHtml, stylesCss);
  // Skala adaptif agar laporan besar (ratusan baris) tetap tajam & aman dari batas tinggi canvas browser
  const canvasScale = rowCount > 100 ? 1.25 : rowCount > 40 ? 1.5 : 1.75;

  try {
    await html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: fileName,
        // Pastikan seluruh tautan <a href="..."> (JPG, PNG, PDF, dokumen) tetap aktif & dapat diklik di PDF
        enableLinks: true,
        image: { type: 'jpeg', quality: 0.94 },
        html2canvas: {
          scale: canvasScale,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
        },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.letterhead'] },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
      })
      .from(root)
      .save();

    showSidataToast('Laporan PDF berhasil diunduh', 'success');
  } catch (err) {
    console.error('PDF export error:', err);
    showSidataToast('Gagal mengunduh PDF', 'error');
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

  const logoDataUrl = await resolveLogoAsDataUrl();
  const bodyHtml = buildReportBodyHtml({
    title,
    columns,
    items: data,
    metaEntries,
    logoOverride: logoDataUrl,
  });

  const stylesCss = buildBaseReportStyles('landscape', columns.length + 1);
  const fileName =
    opts.fileName ||
    `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;

  await executePdfExport(bodyHtml, stylesCss, fileName, data.length);
}
