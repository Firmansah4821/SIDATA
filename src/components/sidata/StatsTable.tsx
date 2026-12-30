import { DataType, typeLabels } from '@/lib/sidata-config';
import {
  Mail,
  MailOpen,
  Users,
  Archive,
  FileText,
  Car,
  CalendarDays,
  Timer,
} from 'lucide-react';
import RecentActivityCard from './RecentActivityCard';

interface StatsTableProps {
  stats: Record<DataType, number>;
  isAdmin?: boolean;
  onSelectType?: (type: DataType) => void;
  onViewAllLogs?: () => void;
  activityRefreshKey?: number;
}

const ORDERED_TYPES: DataType[] = [
  'surat_masuk',
  'surat_keluar',
  'buku_tamu',
  'inventaris_dokumen',
  'pengajuan_bpn',
  'perjalanan_dinas',
  'agenda_rapat',
  'lembur',
];

const typeIconMap: Record<DataType, React.ReactNode> = {
  surat_masuk: <Mail className="w-[16px] h-[16px] stroke-[1.75]" />,
  surat_keluar: <MailOpen className="w-[16px] h-[16px] stroke-[1.75]" />,
  buku_tamu: <Users className="w-[16px] h-[16px] stroke-[1.75]" />,
  inventaris_dokumen: <Archive className="w-[16px] h-[16px] stroke-[1.75]" />,
  pengajuan_bpn: <FileText className="w-[16px] h-[16px] stroke-[1.75]" />,
  perjalanan_dinas: <Car className="w-[16px] h-[16px] stroke-[1.75]" />,
  agenda_rapat: <CalendarDays className="w-[16px] h-[16px] stroke-[1.75]" />,
  lembur: <Timer className="w-[16px] h-[16px] stroke-[1.75]" />,
};

export default function StatsTable({
  stats,
  isAdmin = false,
  onSelectType,
  onViewAllLogs,
  activityRefreshKey = 0,
}: StatsTableProps) {
  const total = ORDERED_TYPES.reduce((sum, type) => sum + (Number(stats[type]) || 0), 0);

  return (
    <div className="space-y-5">
      {/* 1. Hero Banner Eksekutif */}
      <section
        aria-label="Rekapitulasi Arsip dan Data Pertanahan"
        className="executive-hero-banner relative overflow-hidden rounded-2xl px-6 sm:px-8 py-5 sm:py-6 shadow-[0_12px_30px_-14px_rgba(4,40,26,0.55)]"
      >
        {/* Topographic land-contour decorative vector lines */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.22]"
        >
          <g fill="none" stroke="#f2d680" strokeWidth="1.1">
            <path d="M-40,145 C120,105 240,165 410,120 C560,82 690,155 880,108 C1020,74 1110,120 1240,86" />
            <path d="M-30,112 C150,62 290,136 460,92 C630,48 740,128 920,74 C1045,38 1130,82 1250,48" />
            <path d="M260,-20 C340,42 465,24 555,88 C655,158 790,94 900,146 C995,190 1110,140 1240,160" />
            <path d="M510,-25 C615,25 695,-6 785,48 C875,102 995,38 1125,92 C1175,112 1215,104 1255,95" />
            <path d="M720,195 C800,132 885,155 965,104 C1035,60 1120,92 1230,28" />
            <path d="M10,185 C135,148 220,192 335,156 C445,122 525,175 635,142" />
          </g>
        </svg>

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <h2 className="text-[22px] sm:text-[26px] lg:text-[28px] font-extrabold tracking-tight text-white leading-snug text-balance">
            Rekapitulasi Arsip &amp; Data Pertanahan
          </h2>

          {/* Glassmorphism Total Data Box (tanpa ikon di dalamnya) */}
          <div className="self-start sm:self-auto min-w-[168px] rounded-xl bg-white/[0.16] backdrop-blur-md border border-white/25 px-6 py-3.5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
            <p className="text-[30px] sm:text-[34px] font-extrabold leading-none tracking-tight text-white tabular-nums">
              {total.toLocaleString('id-ID')}
            </p>
            <p className="mt-1.5 text-[11.5px] font-medium text-white/90 whitespace-nowrap">
              Total Data Terarsip
            </p>
          </div>
        </div>
      </section>

      {/* 2. 8 Kartu Statistik Grid 4x2 Model "Header Strip Mini" */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {ORDERED_TYPES.map((type) => {
          const count = Number(stats[type]) || 0;
          return (
            <button
              key={type}
              type="button"
              onClick={() => onSelectType?.(type)}
              className="stat-card rounded-xl border border-[#e5dfd2] dark:border-border/80 hover:border-[#0f4a31]/45 hover:shadow-[0_8px_22px_-12px_rgba(8,52,33,0.28)] transition-all duration-200 group text-left cursor-pointer flex flex-col"
            >
              {/* Bagian Atas: Header Strip Mini */}
              <div className="w-full px-3.5 py-2.5 bg-[#f6f2e9] dark:bg-muted/35 border-b border-[#eae4d8] dark:border-border/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[#4a5450] dark:text-muted-foreground group-hover:text-[#0f4a31] dark:group-hover:text-emerald-400 transition-colors shrink-0">
                    {typeIconMap[type]}
                  </span>
                  <span className="text-[13px] font-semibold text-[#1d2622] dark:text-foreground truncate">
                    {typeLabels[type]}
                  </span>
                </div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-[#ddd5c6] dark:border-border bg-white/85 dark:bg-card text-[10.5px] font-semibold text-[#555f5a] dark:text-muted-foreground group-hover:border-[#0f4a31]/50 group-hover:text-[#0f4a31] dark:group-hover:text-emerald-400 group-hover:bg-white transition-colors whitespace-nowrap shrink-0">
                  Klik Grafik
                </span>
              </div>

              {/* Bagian Bawah: Body Angka */}
              <div className="px-4 py-3.5">
                <p className="text-[26px] leading-none font-extrabold text-[#121a16] dark:text-foreground tabular-nums tracking-tight">
                  {count.toLocaleString('id-ID')}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* 3. Bagian Bawah: Tabel Log Aktivitas Terbaru (5 baris, Lihat Semua muncul bila > 5 baris) */}
      <RecentActivityCard
        isAdmin={isAdmin}
        onViewAll={onViewAllLogs}
        refreshKey={total + activityRefreshKey}
        limit={5}
      />
    </div>
  );
}
