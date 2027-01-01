export type VaultStage = 'splash' | 'opening' | 'revealed';

interface ArchiveVaultAnimationProps {
  stage?: VaultStage;
  compact?: boolean;
  appName?: string;
}

interface GoldenSpark {
  id: number;
  cx: number;
  cy: number;
  r: number;
  delay: string;
  duration: string;
  color: string;
}

// 28 partikel debu emas (golden sparks) naik & berkelap-kelip 60fps ringan
const GOLDEN_SPARKS: GoldenSpark[] = [
  { id: 1, cx: 48, cy: 184, r: 1.9, delay: '0s', duration: '3.5s', color: '#fde68a' },
  { id: 2, cx: 66, cy: 148, r: 1.6, delay: '-0.8s', duration: '4.0s', color: '#fffbeb' },
  { id: 3, cx: 82, cy: 108, r: 2.3, delay: '-1.6s', duration: '3.3s', color: '#fbbf24' },
  { id: 4, cx: 98, cy: 72, r: 1.7, delay: '-2.4s', duration: '3.8s', color: '#fef08a' },
  { id: 5, cx: 118, cy: 40, r: 2.1, delay: '-0.5s', duration: '3.4s', color: '#fde68a' },
  { id: 6, cx: 146, cy: 24, r: 1.5, delay: '-1.3s', duration: '4.1s', color: '#fffbeb' },
  { id: 7, cx: 178, cy: 18, r: 2.1, delay: '-2.1s', duration: '3.6s', color: '#fbbf24' },
  { id: 8, cx: 214, cy: 22, r: 1.7, delay: '-0.3s', duration: '3.9s', color: '#fef08a' },
  { id: 9, cx: 244, cy: 36, r: 2.4, delay: '-1.9s', duration: '3.2s', color: '#fde68a' },
  { id: 10, cx: 270, cy: 56, r: 2.0, delay: '-2.8s', duration: '3.7s', color: '#fffbeb' },
  { id: 11, cx: 292, cy: 86, r: 2.3, delay: '-0.7s', duration: '3.5s', color: '#fbbf24' },
  { id: 12, cx: 312, cy: 120, r: 1.7, delay: '-1.5s', duration: '4.2s', color: '#fde68a' },
  { id: 13, cx: 322, cy: 66, r: 2.1, delay: '-2.5s', duration: '3.4s', color: '#fffbeb' },
  { id: 14, cx: 296, cy: 42, r: 2.5, delay: '-1.1s', duration: '3.3s', color: '#fef08a' },
  { id: 15, cx: 334, cy: 96, r: 1.6, delay: '-0.4s', duration: '3.9s', color: '#fde68a' },
  { id: 16, cx: 282, cy: 148, r: 1.9, delay: '-2.0s', duration: '3.6s', color: '#fbbf24' },
  { id: 17, cx: 300, cy: 178, r: 1.7, delay: '-0.9s', duration: '4.0s', color: '#fffbeb' },
  { id: 18, cx: 108, cy: 196, r: 1.6, delay: '-1.7s', duration: '3.8s', color: '#fde68a' },
  { id: 19, cx: 152, cy: 206, r: 1.5, delay: '-2.7s', duration: '4.1s', color: '#fef3c7' },
  { id: 20, cx: 238, cy: 204, r: 1.8, delay: '-0.6s', duration: '3.7s', color: '#fbbf24' },
  { id: 21, cx: 58, cy: 84, r: 1.6, delay: '-2.2s', duration: '3.9s', color: '#fef08a' },
  { id: 22, cx: 88, cy: 50, r: 1.9, delay: '-1.2s', duration: '3.5s', color: '#fffbeb' },
  { id: 23, cx: 262, cy: 24, r: 1.8, delay: '-0.2s', duration: '3.8s', color: '#fde68a' },
  { id: 24, cx: 318, cy: 36, r: 2.2, delay: '-1.8s', duration: '3.4s', color: '#fbbf24' },
  { id: 25, cx: 196, cy: 34, r: 1.5, delay: '-2.6s', duration: '4.0s', color: '#ffffff' },
  { id: 26, cx: 74, cy: 174, r: 1.7, delay: '-1.0s', duration: '3.6s', color: '#fde68a' },
  { id: 27, cx: 280, cy: 70, r: 2.1, delay: '-1.4s', duration: '3.5s', color: '#fffbeb' },
  { id: 28, cx: 304, cy: 108, r: 1.8, delay: '-2.3s', duration: '3.8s', color: '#fef08a' },
];

export default function ArchiveVaultAnimation({
  stage = 'splash',
  compact = false,
  appName = 'SIDATA',
}: ArchiveVaultAnimationProps) {
  const isOpening = stage === 'opening';
  const isRevealed = stage === 'revealed';

  const wheelClass = isOpening
    ? 'vault-wheel-opening'
    : isRevealed
      ? 'vault-wheel-cycle'
      : 'vault-wheel-idle';

  const wheelFlashClass = isOpening ? 'vault-wheel-flash-opening' : 'opacity-0';

  const doorClass = isOpening
    ? 'vault-door-opening'
    : isRevealed
      ? 'vault-door-cycle'
      : 'vault-door-closed';

  const doorGlowClass = isOpening
    ? 'vault-door-innerglow-opening'
    : isRevealed
      ? 'vault-door-innerglow-cycle'
      : 'opacity-0';

  const raysClass = isOpening
    ? 'vault-rays-opening'
    : isRevealed
      ? 'vault-rays-cycle'
      : 'vault-rays-closed';

  const flareClass = isOpening
    ? 'vault-flare-opening'
    : isRevealed
      ? 'vault-flare-cycle'
      : 'opacity-0';

  const docClass = isOpening
    ? 'vault-doc-opening'
    : isRevealed
      ? 'vault-doc-cycle'
      : 'vault-doc-closed';

  const ribbonLabel = appName.trim().slice(0, 12).toUpperCase() || 'SIDATA';

  return (
    <div
      className={`relative w-full aspect-[380/244] select-none pointer-events-none transition-[max-width] duration-700 vault-split-ease ${
        compact
          ? 'max-w-[206px] sm:max-w-[248px] md:max-w-[376px]'
          : 'max-w-[300px] sm:max-w-[348px] md:max-w-[366px]'
      }`}
      aria-hidden="true"
      data-vault-stage={stage}
    >
      <svg
        viewBox="0 0 380 244"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
      >
        <defs>
          {/* Overhead volumetric golden god rays bursting from open vault */}
          <linearGradient id="vGodRayDiag" x1="190" y1="146" x2="190" y2="-48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.94" />
            <stop offset="40%" stopColor="#facc15" stopOpacity="0.48" />
            <stop offset="80%" stopColor="#d97706" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0" />
          </linearGradient>

          {/* Golden starburst floor reflection */}
          <radialGradient id="vFloorGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.72" />
            <stop offset="34%" stopColor="#e59a1a" stopOpacity="0.34" />
            <stop offset="70%" stopColor="#10b981" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#042f1e" stopOpacity="0" />
          </radialGradient>

          {/* Floor starburst rays */}
          <linearGradient id="vFloorBeam" x1="190" y1="210" x2="340" y2="226" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </linearGradient>

          {/* 3D Metallic Emerald Vault Chassis (persis Gambar 1 & 2) */}
          <linearGradient id="vChassisTop" x1="118" y1="36" x2="282" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#89b59d" />
            <stop offset="45%" stopColor="#347659" />
            <stop offset="100%" stopColor="#587440" />
          </linearGradient>
          <linearGradient id="vChassisSide" x1="258" y1="50" x2="286" y2="210" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#246649" />
            <stop offset="50%" stopColor="#0e3e29" />
            <stop offset="100%" stopColor="#062317" />
          </linearGradient>
          <linearGradient id="vChassisFront" x1="116" y1="50" x2="264" y2="212" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#277050" />
            <stop offset="48%" stopColor="#114b32" />
            <stop offset="100%" stopColor="#072c1c" />
          </linearGradient>

          {/* Antique brushed gold metal */}
          <linearGradient id="vGoldMetal" x1="116" y1="62" x2="248" y2="202" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff9d6" />
            <stop offset="28%" stopColor="#ecc358" />
            <stop offset="68%" stopColor="#b07c20" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>

          {/* Door brushed emerald front surface */}
          <linearGradient id="vDoorEmerald" x1="126" y1="58" x2="254" y2="204" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#32805e" />
            <stop offset="42%" stopColor="#145439" />
            <stop offset="100%" stopColor="#083220" />
          </linearGradient>

          {/* Warm golden inner-side door surface (illuminated like Gambar 2 when opened left) */}
          <linearGradient id="vDoorOpenGold" x1="126" y1="58" x2="254" y2="204" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff3b0" stopOpacity="0.95" />
            <stop offset="44%" stopColor="#dbb044" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#7a6825" stopOpacity="0.9" />
          </linearGradient>

          {/* Luminous vault interior chamber */}
          <radialGradient id="vInteriorLight" cx="50%" cy="54%" r="60%">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.98" />
            <stop offset="40%" stopColor="#fde68a" stopOpacity="0.78" />
            <stop offset="78%" stopColor="#0d5437" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#052316" stopOpacity="0.98" />
          </radialGradient>

          {/* White folded document sheet */}
          <linearGradient id="vDocPaper" x1="142" y1="68" x2="240" y2="196" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="74%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>

          {/* Emerald satin ribbon wrap for SIDATA */}
          <linearGradient id="vRibbonGreen" x1="128" y1="142" x2="256" y2="162" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#053b23" />
            <stop offset="26%" stopColor="#0f6c42" />
            <stop offset="56%" stopColor="#178552" />
            <stop offset="82%" stopColor="#0a5232" />
            <stop offset="100%" stopColor="#04301d" />
          </linearGradient>

          {/* Shimmer light sweep across SIDATA ribbon */}
          <linearGradient id="vRibbonShimmer" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="50%" stopColor="#fffbeb" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          {/* Lens flare radial burst */}
          <radialGradient id="vLensFlare" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
            <stop offset="30%" stopColor="#fef08a" stopOpacity="0.7" />
            <stop offset="68%" stopColor="#f59e0b" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>

          {/* Focal soft glow (never applied to individual sparks) */}
          <filter id="vSoftGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Clip path for ribbon shimmer */}
          <clipPath id="vRibbonClip">
            <path d="M130 138 C162 153, 218 153, 254 134 V166 C218 185, 162 185, 130 170 Z" />
          </clipPath>
        </defs>

        {/* ── 1. Golden Floor Starburst & Contact Shadow (persis Gambar 1 & 2) ── */}
        <ellipse
          cx="190"
          cy="214"
          rx="162"
          ry="30"
          fill="url(#vFloorGlow)"
          className="vault-ambient-pulse"
        />
        {/* Crisp floor starburst rays */}
        <g opacity="0.52">
          <polygon points="190,210 342,196 346,214 190,215" fill="url(#vFloorBeam)" />
          <polygon points="190,210 38,196 34,214 190,215" fill="url(#vFloorBeam)" opacity="0.65" />
          <polygon points="190,212 318,236 296,242 190,216" fill="url(#vFloorBeam)" opacity="0.55" />
          <polygon points="190,212 62,236 84,242 190,216" fill="url(#vFloorBeam)" opacity="0.55" />
        </g>
        <ellipse cx="190" cy="214" rx="96" ry="13.5" fill="#02140c" fillOpacity="0.52" />

        {/* ── 2. Volumetric God Rays Burst (Memancar Terang Saat Pintu Terbuka, Sinkron Siklus 7s) ── */}
        <g className={raysClass}>
          <polygon points="130,158 148,-52 232,-52 250,158" fill="url(#vGodRayDiag)" opacity="0.94" />
          <polygon points="134,152 12,-52 94,-52 178,142" fill="url(#vGodRayDiag)" opacity="0.74" />
          <polygon points="246,152 368,-52 286,-52 202,142" fill="url(#vGodRayDiag)" opacity="0.74" />
          <polygon points="146,154 58,10 132,-8 192,146" fill="url(#vGodRayDiag)" opacity="0.46" />
          <polygon points="234,154 322,10 248,-8 188,146" fill="url(#vGodRayDiag)" opacity="0.46" />
        </g>

        {/* ── 3. 3D Armored Emerald-Gold Vault Chassis ── */}
        <g>
          {/* 3D Top Bevel Roof */}
          <path
            d="M124 52 L145 38 C149 35.5 154 34.5 160 34.5 H266 C275 34.5 282 40.5 282 49 L264 60 Z"
            fill="url(#vChassisTop)"
            stroke="url(#vGoldMetal)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* 3D Right Depth Sidewall */}
          <path
            d="M264 60 L282 48 V194 C282 201 277 207 270 210 L258 216 Z"
            fill="url(#vChassisSide)"
            stroke="url(#vGoldMetal)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Right sidewall seam & gold circuit traces */}
          <line x1="272" y1="64" x2="272" y2="194" stroke="#fde68a" strokeWidth="0.85" strokeOpacity="0.34" />
          <g stroke="#fde68a" strokeWidth="1" strokeOpacity="0.54" strokeLinecap="round">
            <path d="M267 78 H275 V92" />
            <circle cx="275" cy="94" r="1.4" fill="#fde68a" />
            <path d="M267 176 H275 V188" />
            <circle cx="275" cy="190" r="1.4" fill="#fde68a" />
          </g>

          {/* Main Front Chassis Body */}
          <rect
            x="116"
            y="50"
            width="148"
            height="166"
            rx="18"
            fill="url(#vChassisFront)"
            stroke="url(#vGoldMetal)"
            strokeWidth="2.1"
          />

          {/* Recessed Doorway Outer Bezel */}
          <rect
            x="126"
            y="60"
            width="128"
            height="146"
            rx="13"
            fill="#041e14"
            stroke="url(#vGoldMetal)"
            strokeWidth="1.5"
          />
        </g>

        {/* ── 4. Vault Interior: Dokumen Putih Berlipat & Pita Hijau-Emas 'SIDATA' (Persis Gambar 2) ── */}
        <g>
          {/* Glowing emerald-gold vault cavity */}
          <rect
            x="128"
            y="62"
            width="124"
            height="142"
            rx="11"
            fill="url(#vInteriorLight)"
          />

          {/* Interior upper-right gold circuit ornament (persis Gambar 2) */}
          <g stroke="#fde68a" strokeWidth="1.2" strokeOpacity="0.78" strokeLinecap="round" fill="none">
            <path d="M214 68 H236 L245 77 V106" />
            <path d="M222 72 H234 L240 78 V96" />
            <circle cx="212" cy="68" r="1.6" fill="#fde68a" />
            <circle cx="245" cy="108" r="1.6" fill="#fde68a" />
          </g>

          {/* Floating SIDATA Document with Emerald-Gold Ribbon */}
          <g className={docClass}>
            {/* Two tiny glowing document slips drifting near left doorway gap (persis Gambar 2) */}
            <g className="vault-slip-float-1" opacity="0.94">
              <g transform="translate(111, 110) rotate(-14)">
                <rect x="0" y="0" width="15" height="19" rx="2" fill="#fffef7" stroke="#fde68a" strokeWidth="1" />
                <line x1="3" y1="6.5" x2="12" y2="6.5" stroke="#94a3b8" strokeWidth="1.2" strokeLinecap="round" />
                <line x1="3" y1="10.5" x2="9.5" y2="10.5" stroke="#cbd5e1" strokeWidth="1.1" strokeLinecap="round" />
              </g>
            </g>
            <g className="vault-slip-float-2" opacity="0.88">
              <g transform="translate(128, 128) rotate(12)">
                <rect x="0" y="0" width="12" height="15" rx="1.8" fill="#fffef7" stroke="#fde68a" strokeWidth="0.9" />
                <line x1="2.5" y1="5.5" x2="9.5" y2="5.5" stroke="#94a3b8" strokeWidth="1" strokeLinecap="round" />
              </g>
            </g>

            {/* Back ribbon shadow tails wrapping behind document */}
            <path d="M130 138 C130 129, 141 126, 150 128 V144 L130 148 Z" fill="#042919" stroke="#d4a438" strokeWidth="0.95" />
            <path d="M254 134 C254 125, 243 123, 234 126 V142 L254 146 Z" fill="#042919" stroke="#d4a438" strokeWidth="0.95" />

            {/* Large Crisp White Folded-Corner Document Sheet */}
            <path
              d="M153 70 H214 L238 94 V191 C238 195.8 234.2 199.5 229.5 199.5 H153 C148.2 199.5 144.5 195.8 144.5 191 V78.5 C144.5 73.8 148.2 70 153 70 Z"
              fill="url(#vDocPaper)"
              stroke="#e2e8f0"
              strokeWidth="1.2"
            />
            {/* Top-right dog-ear fold */}
            <path
              d="M214 70 V87 C214 91 217 94 221 94 H238 Z"
              fill="#cbd5e1"
              fillOpacity="0.65"
            />
            <path
              d="M214 70 L238 94 H220 C216.8 94 214 91.2 214 88 Z"
              fill="#f1f5f9"
              stroke="#cbd5e1"
              strokeWidth="0.95"
            />

            {/* Gold & Emerald header highlight bars on document (persis Gambar 2) */}
            <rect x="157" y="87" width="31" height="4.6" rx="2.3" fill="#c99a2e" />
            <rect x="157" y="96" width="21" height="4.6" rx="2.3" fill="#147a4c" />

            {/* Crisp document content lines */}
            <g stroke="#cbd5e1" strokeWidth="2.6" strokeLinecap="round">
              <line x1="157" y1="112" x2="225" y2="112" />
              <line x1="157" y1="120.5" x2="225" y2="120.5" />
              <line x1="157" y1="129" x2="219" y2="129" />
              <line x1="157" y1="137.5" x2="208" y2="137.5" />
            </g>

            {/* Front Curved Emerald-Gold Ribbon Sash reading 'SIDATA' */}
            <path
              d="M130 138 C162 153, 218 153, 254 134 V166 C218 185, 162 185, 130 170 Z"
              fill="url(#vRibbonGreen)"
              stroke="url(#vGoldMetal)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Inner subtle golden edge stitch */}
            <path
              d="M132 142 C163 156, 217 156, 252 138"
              stroke="#fef08a"
              strokeWidth="0.85"
              strokeOpacity="0.7"
              fill="none"
            />
            <path
              d="M132 166 C163 180, 217 180, 252 162"
              stroke="#fef08a"
              strokeWidth="0.85"
              strokeOpacity="0.7"
              fill="none"
            />

            {/* Animated Shimmer Sweep Gliding Across Ribbon Surface */}
            <g clipPath="url(#vRibbonClip)">
              <rect
                x="106"
                y="124"
                width="44"
                height="76"
                fill="url(#vRibbonShimmer)"
                transform="skewX(-22)"
                className="vault-ribbon-shimmer"
              />
            </g>

            {/* Crisp Bold White 'SIDATA' Text Centered on Ribbon */}
            <text
              x="192"
              y="164"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="21.5"
              fontWeight="800"
              letterSpacing="1.8"
              style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
            >
              {ribbonLabel}
            </text>
          </g>
        </g>

        {/* ── 5. Separate 3D Left-Hinged Vault Door (Engsel Kiri x=126, Berayun Lebar ke Kiri Depan) ── */}
        <g className={doorClass}>
          {/* Brushed Emerald Armored Door Face */}
          <rect
            x="126"
            y="60"
            width="128"
            height="146"
            rx="12"
            fill="url(#vDoorEmerald)"
            stroke="url(#vGoldMetal)"
            strokeWidth="2.2"
          />

          {/* Diagonal subtle glass sheen across upper door */}
          <path
            d="M136 62 H242 C248 62 252 66 252 72 V112 L130 162 V72 C130 66 133 62 136 62 Z"
            fill="#ffffff"
            fillOpacity="0.065"
          />

          {/* Recessed inner gold bezel */}
          <rect
            x="134"
            y="68"
            width="112"
            height="130"
            rx="8"
            fill="none"
            stroke="url(#vGoldMetal)"
            strokeWidth="1.25"
            strokeOpacity="0.74"
          />

          {/* Golden metallic circuit etchings on door corners (persis Gambar 1) */}
          <g stroke="#facc15" strokeWidth="1.15" strokeOpacity="0.82" strokeLinecap="round" fill="none">
            <path d="M212 71 H228 L236 79 V98" />
            <path d="M220 75 H226 L232 81 V92" />
            <path d="M240 74 V104" />
            <circle cx="210" cy="71" r="1.6" fill="#fef08a" />
            <circle cx="236" cy="100" r="1.6" fill="#fef08a" />
            <circle cx="240" cy="106" r="1.4" fill="#fef08a" />
            <path d="M208 195 H226 L236 185 V168" />
            <path d="M218 191 H226 L232 185 V174" />
            <circle cx="206" cy="195" r="1.6" fill="#fef08a" />
            <circle cx="236" cy="166" r="1.6" fill="#fef08a" />
          </g>

          {/* Vertical Antique-Gold Handle Bar on Right Side of Door (persis Gambar 1) */}
          <g>
            <rect x="234" y="112" width="6.5" height="44" rx="3.2" fill="url(#vGoldMetal)" stroke="#06281a" strokeWidth="0.9" />
            <circle cx="237.2" cy="115" r="4.3" fill="url(#vGoldMetal)" stroke="#06281a" strokeWidth="0.8" />
            <circle cx="237.2" cy="153" r="4.3" fill="url(#vGoldMetal)" stroke="#06281a" strokeWidth="0.8" />
          </g>

          {/* Warm golden luminous inner-door face + lock medallion (appears when door swings open left, persis Gambar 2) */}
          <g className={doorGlowClass}>
            <rect
              x="126"
              y="60"
              width="128"
              height="146"
              rx="12"
              fill="url(#vDoorOpenGold)"
              stroke="#fef08a"
              strokeWidth="2.2"
            />
            <rect
              x="136"
              y="70"
              width="108"
              height="126"
              rx="8"
              fill="none"
              stroke="#fffbeb"
              strokeWidth="1.2"
              strokeOpacity="0.65"
            />
            {/* Inner golden lock core */}
            <circle cx="190" cy="133" r="17" fill="#b07c20" fillOpacity="0.55" stroke="#fffbeb" strokeWidth="1.5" />
            <circle cx="190" cy="133" r="7" fill="#fffbeb" fillOpacity="0.85" />
            {/* Wheel rim peeking past outer door edge when open */}
            <ellipse cx="258" cy="133" rx="10" ry="20" fill="url(#vGoldMetal)" stroke="#7c5612" strokeWidth="1.3" />
          </g>

          {/* Central Sculpted Gold Vault Locking Wheel (berputar tegas 360deg searah jarum jam!) */}
          <g>
            <circle cx="190" cy="133" r="34" fill="#052116" fillOpacity="0.62" stroke="url(#vGoldMetal)" strokeWidth="2.2" />

            {/* Mechanical flash burst during spin (0.0s - 0.55s) */}
            <circle
              cx="190"
              cy="133"
              r="38"
              fill="#fffbeb"
              filter="url(#vSoftGlow)"
              className={wheelFlashClass}
            />

            {/* Spinning 3-Spoke Circular Vault Wheel (persis Gambar 1) */}
            <g className={wheelClass}>
              <circle cx="190" cy="133" r="25" fill="none" stroke="url(#vGoldMetal)" strokeWidth="6.4" />
              <circle cx="190" cy="133" r="25" fill="none" stroke="#fffbeb" strokeWidth="1.1" strokeOpacity="0.74" />
              <g stroke="url(#vGoldMetal)" strokeWidth="4.8" strokeLinecap="round">
                <line x1="190" y1="133" x2="190" y2="108" />
                <line x1="190" y1="133" x2="211.6" y2="145.5" />
                <line x1="190" y1="133" x2="168.4" y2="145.5" />
              </g>
              <circle cx="190" cy="133" r="10.8" fill="#093824" stroke="url(#vGoldMetal)" strokeWidth="3.2" />
              <circle cx="190" cy="133" r="4.6" fill="url(#vGoldMetal)" />
              <circle cx="188.5" cy="131.5" r="1.4" fill="#fffbeb" />
            </g>
          </g>
        </g>

        {/* ── 6. Two Heavy Antique-Gold Hinges on Left Edge (Persis Gambar 1) ── */}
        <g fill="url(#vGoldMetal)" stroke="#062417" strokeWidth="1">
          <rect x="112" y="75" width="9.5" height="25" rx="3.2" />
          <rect x="120" y="80" width="23" height="14.5" rx="2.5" />
          <circle cx="127" cy="87.2" r="1.6" fill="#062417" />
          <circle cx="137" cy="87.2" r="1.6" fill="#062417" />
          <rect x="112" y="162" width="9.5" height="25" rx="3.2" />
          <rect x="120" y="167" width="23" height="14.5" rx="2.5" />
          <circle cx="127" cy="174.2" r="1.6" fill="#062417" />
          <circle cx="137" cy="174.2" r="1.6" fill="#062417" />
        </g>

        {/* ── 7. Lens Flare Burst at Open Doorway Threshold (0.7s - 1.5s & Siklus 7s) ── */}
        <g className={flareClass}>
          <circle cx="132" cy="130" r="24" fill="url(#vLensFlare)" />
          <path
            d="M132 110 L134.4 127.2 L152 130 L134.4 132.8 L132 150 L129.6 132.8 L112 130 L129.6 127.2 Z"
            fill="#fffbeb"
            opacity="0.92"
          />
        </g>

        {/* ── 8. Golden Sparks & Twinkling Stars (28 GPU Particles) ── */}
        <g>
          {GOLDEN_SPARKS.map((spark) => (
            <circle
              key={spark.id}
              cx={spark.cx}
              cy={spark.cy}
              r={spark.r}
              fill={spark.color}
              className="vault-spark-particle"
              style={{
                animationDelay: spark.delay,
                animationDuration: spark.duration,
              }}
            />
          ))}

          {/* Crisp 4-point golden star sparkles */}
          <path
            d="M 296 58 L 297.6 62.8 L 302.4 64.4 L 297.6 66 L 296 70.8 L 294.4 66 L 289.6 64.4 L 294.4 62.8 Z"
            fill="#fffbeb"
            className="vault-star-twinkle"
          />
          <path
            d="M 84 88 L 85.4 92.2 L 89.6 93.6 L 85.4 95 L 84 99.2 L 82.6 95 L 78.4 93.6 L 82.6 92.2 Z"
            fill="#fde68a"
            className="vault-star-twinkle-delay"
          />
          <path
            d="M 272 34 L 273.2 37.8 L 277 39 L 273.2 40.2 L 272 44 L 270.8 40.2 L 267 39 L 270.8 37.8 Z"
            fill="#fef08a"
            className="vault-star-twinkle"
          />
        </g>
      </svg>
    </div>
  );
}
