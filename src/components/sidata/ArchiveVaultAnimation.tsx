export type VaultStage = 'splash' | 'opening' | 'revealed';

interface ArchiveVaultAnimationProps {
  stage?: VaultStage;
  compact?: boolean;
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

// 22 lightweight GPU-animated golden sparks rising & twinkling smoothly (60fps mobile-safe)
const GOLDEN_SPARKS: GoldenSpark[] = [
  { id: 1, cx: 82, cy: 238, r: 2.1, delay: '0s', duration: '3.4s', color: '#fffbeb' },
  { id: 2, cx: 104, cy: 210, r: 1.6, delay: '-0.8s', duration: '3.9s', color: '#fde68a' },
  { id: 3, cx: 126, cy: 248, r: 2.4, delay: '-1.5s', duration: '3.2s', color: '#fbbf24' },
  { id: 4, cx: 148, cy: 224, r: 1.7, delay: '-2.2s', duration: '4.1s', color: '#fff7d6' },
  { id: 5, cx: 172, cy: 236, r: 2.2, delay: '-0.4s', duration: '3.5s', color: '#fde68a' },
  { id: 6, cx: 194, cy: 214, r: 1.8, delay: '-1.9s', duration: '3.7s', color: '#fffbeb' },
  { id: 7, cx: 216, cy: 242, r: 2.5, delay: '-2.8s', duration: '3.3s', color: '#fbbf24' },
  { id: 8, cx: 240, cy: 220, r: 1.6, delay: '-1.1s', duration: '4.0s', color: '#fef08a' },
  { id: 9, cx: 264, cy: 238, r: 2.0, delay: '-2.5s', duration: '3.6s', color: '#fde68a' },
  { id: 10, cx: 286, cy: 204, r: 1.5, delay: '-0.6s', duration: '3.8s', color: '#fffbeb' },
  { id: 11, cx: 96, cy: 162, r: 1.7, delay: '-1.7s', duration: '4.2s', color: '#fef3c7' },
  { id: 12, cx: 132, cy: 148, r: 2.0, delay: '-2.9s', duration: '3.5s', color: '#fde68a' },
  { id: 13, cx: 164, cy: 174, r: 1.5, delay: '-0.3s', duration: '3.9s', color: '#ffffff' },
  { id: 14, cx: 202, cy: 160, r: 2.2, delay: '-1.3s', duration: '3.4s', color: '#fbbf24' },
  { id: 15, cx: 234, cy: 178, r: 1.7, delay: '-2.1s', duration: '4.0s', color: '#fffbeb' },
  { id: 16, cx: 274, cy: 156, r: 2.0, delay: '-0.9s', duration: '3.7s', color: '#fde68a' },
  { id: 17, cx: 112, cy: 106, r: 1.6, delay: '-2.6s', duration: '4.3s', color: '#fef08a' },
  { id: 18, cx: 154, cy: 96, r: 1.9, delay: '-1.4s', duration: '3.6s', color: '#fffbeb' },
  { id: 19, cx: 196, cy: 90, r: 1.5, delay: '-0.2s', duration: '3.8s', color: '#fde68a' },
  { id: 20, cx: 244, cy: 104, r: 2.1, delay: '-2.0s', duration: '3.5s', color: '#fbbf24' },
  { id: 21, cx: 292, cy: 126, r: 1.6, delay: '-1.6s', duration: '4.1s', color: '#fef3c7' },
  { id: 22, cx: 68, cy: 194, r: 1.8, delay: '-0.7s', duration: '3.9s', color: '#a7f3d0' },
];

export default function ArchiveVaultAnimation({
  stage = 'splash',
  compact = false,
}: ArchiveVaultAnimationProps) {
  const isOpening = stage === 'opening';
  const isRevealed = stage === 'revealed';

  const shackleClass = isOpening
    ? 'vault-shackle-opening'
    : isRevealed
      ? 'vault-shackle-cycle'
      : 'vault-shackle-locked';

  const flashClass = isOpening ? 'vault-padlock-flash' : 'opacity-0';

  const wheelClass = isOpening
    ? 'vault-wheel-opening'
    : isRevealed
      ? 'vault-wheel-cycle'
      : 'vault-wheel-idle';

  const doorClass = isOpening
    ? 'vault-door-opening'
    : isRevealed
      ? 'vault-door-cycle'
      : 'vault-door-closed';

  const raysClass = isOpening
    ? 'vault-rays-opening'
    : isRevealed
      ? 'vault-rays-cycle'
      : 'vault-rays-closed';

  return (
    <div
      className={`relative w-full aspect-[360/320] select-none pointer-events-none transition-[max-width] duration-700 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${
        compact
          ? 'max-w-[144px] sm:max-w-[164px] md:max-w-[262px]'
          : 'max-w-[248px] sm:max-w-[286px] md:max-w-[318px]'
      }`}
      aria-hidden="true"
      data-vault-stage={stage}
    >
      <svg
        viewBox="0 0 360 320"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
      >
        <defs>
          {/* Ambient golden-emerald vault aura */}
          <radialGradient id="v3dAmbient" cx="50%" cy="54%" r="50%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.46" />
            <stop offset="38%" stopColor="#f59e0b" stopOpacity="0.22" />
            <stop offset="70%" stopColor="#10b981" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#042f1e" stopOpacity="0" />
          </radialGradient>

          {/* Outer metallic vault body gradients */}
          <linearGradient id="v3dBodyFront" x1="88" y1="68" x2="262" y2="266" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#135c3e" />
            <stop offset="48%" stopColor="#0a3b27" />
            <stop offset="100%" stopColor="#052116" />
          </linearGradient>

          <linearGradient id="v3dBodyTop" x1="88" y1="54" x2="282" y2="74" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2a865e" />
            <stop offset="55%" stopColor="#176143" />
            <stop offset="100%" stopColor="#6f5a1e" />
          </linearGradient>

          <linearGradient id="v3dBodySide" x1="262" y1="68" x2="286" y2="254" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0c442d" />
            <stop offset="52%" stopColor="#072c1d" />
            <stop offset="100%" stopColor="#3c300f" />
          </linearGradient>

          {/* Antique gold trim gradient */}
          <linearGradient id="v3dGoldTrim" x1="78" y1="64" x2="276" y2="268" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="34%" stopColor="#e5b84b" />
            <stop offset="68%" stopColor="#b88420" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>

          {/* Dark metallic gold wheel */}
          <linearGradient id="v3dWheelGold" x1="138" y1="126" x2="212" y2="206" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff7cc" />
            <stop offset="32%" stopColor="#f2c452" />
            <stop offset="72%" stopColor="#b47b19" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>

          {/* Vault interior luminous cavity */}
          <radialGradient id="v3dChamberGlow" cx="50%" cy="54%" r="58%">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.96" />
            <stop offset="35%" stopColor="#fcd34d" stopOpacity="0.78" />
            <stop offset="74%" stopColor="#b45309" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#07291b" stopOpacity="0.96" />
          </radialGradient>

          {/* Volumetric golden light rays radiating from open vault */}
          <linearGradient id="v3dRayMain" x1="176" y1="168" x2="340" y2="168" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.88" />
            <stop offset="36%" stopColor="#fde047" stopOpacity="0.46" />
            <stop offset="76%" stopColor="#f59e0b" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="v3dRayUp" x1="176" y1="168" x2="176" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.72" />
            <stop offset="45%" stopColor="#fde68a" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
          </linearGradient>

          {/* Vault door armored front face */}
          <linearGradient id="v3dDoorFace" x1="100" y1="84" x2="250" y2="248" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#176a48" />
            <stop offset="45%" stopColor="#0b462e" />
            <stop offset="100%" stopColor="#06291b" />
          </linearGradient>

          {/* Holographic padlock glow */}
          <radialGradient id="v3dPadlockAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.72" />
            <stop offset="52%" stopColor="#f59e0b" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </radialGradient>

          {/* Soft glow for key focal elements only (not per-spark) */}
          <filter id="v3dSoftGlow" x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Clip path matching the vault inner doorway */}
          <clipPath id="v3dChamberClip">
            <rect x="104" y="88" width="142" height="160" rx="12" />
          </clipPath>
        </defs>

        {/* ── 1. Ambient Background Pulse & Security Seal Orbit ── */}
        <ellipse
          cx="178"
          cy="172"
          rx="148"
          ry="124"
          fill="url(#v3dAmbient)"
          className="vault-ambient-pulse"
        />

        {/* Subtle geometric security seal ring behind vault */}
        <g opacity="0.52">
          <circle
            cx="176"
            cy="168"
            r="126"
            stroke="url(#v3dGoldTrim)"
            strokeWidth="1.15"
            strokeOpacity="0.44"
            strokeDasharray="6 6"
          />
          <circle
            cx="176"
            cy="168"
            r="112"
            stroke="#a7f3d0"
            strokeWidth="0.9"
            strokeOpacity="0.22"
          />
          {/* Cardinal precision ticks */}
          <g stroke="#fde68a" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round">
            <line x1="176" y1="36" x2="176" y2="46" />
            <line x1="176" y1="290" x2="176" y2="300" />
            <line x1="44" y1="168" x2="54" y2="168" />
            <line x1="298" y1="168" x2="308" y2="168" />
          </g>
        </g>

        {/* Ground contact shadow under 3D vault */}
        <ellipse cx="180" cy="276" rx="108" ry="16" fill="#02150d" fillOpacity="0.52" />

        {/* ── 2. 3D Armored Vault Chassis (Top Bevel, Sidewall, Feet & Frame) ── */}
        <g>
          {/* Sturdy armored vault feet */}
          <rect x="104" y="262" width="32" height="12" rx="4" fill="#062217" stroke="url(#v3dGoldTrim)" strokeWidth="1.1" />
          <rect x="218" y="262" width="32" height="12" rx="4" fill="#062217" stroke="url(#v3dGoldTrim)" strokeWidth="1.1" />
          <path d="M250 264 L268 253 L268 263 L250 274 Z" fill="#041911" stroke="#b88420" strokeWidth="0.9" />

          {/* 3D Top Bevel */}
          <path
            d="M96 72 L120 56 H268 C275 56 280 61 280 68 L262 72 Z"
            fill="url(#v3dBodyTop)"
            stroke="url(#v3dGoldTrim)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* 3D Right Depth Sidewall */}
          <path
            d="M262 72 L280 60 V244 C280 250 276 255 270 258 L262 264 Z"
            fill="url(#v3dBodySide)"
            stroke="url(#v3dGoldTrim)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Sidewall metallic ventilation / armor grooves */}
          <g stroke="#fde68a" strokeOpacity="0.28" strokeWidth="1.1" strokeLinecap="round">
            <line x1="268" y1="112" x2="275" y2="107" />
            <line x1="268" y1="126" x2="275" y2="121" />
            <line x1="268" y1="140" x2="275" y2="135" />
            <line x1="268" y1="154" x2="275" y2="149" />
          </g>

          {/* Vault Main Front Chassis Frame */}
          <rect
            x="88"
            y="70"
            width="174"
            height="196"
            rx="18"
            fill="url(#v3dBodyFront)"
            stroke="url(#v3dGoldTrim)"
            strokeWidth="2.1"
          />

          {/* Corner armor bolts */}
          <g fill="#f2c452" fillOpacity="0.82">
            <circle cx="99" cy="81" r="2.4" />
            <circle cx="251" cy="81" r="2.4" />
            <circle cx="99" cy="255" r="2.4" />
            <circle cx="251" cy="255" r="2.4" />
          </g>

          {/* Inner Recessed Vault Doorway Frame */}
          <rect
            x="101"
            y="85"
            width="148"
            height="166"
            rx="14"
            fill="#041c13"
            stroke="url(#v3dGoldTrim)"
            strokeWidth="1.4"
            strokeOpacity="0.85"
          />
        </g>

        {/* ── 3. Recessed Luminous Interior & Floating Archive Assets ── */}
        <g clipPath="url(#v3dChamberClip)">
          {/* Warm glowing interior vault background */}
          <rect x="104" y="88" width="142" height="160" fill="url(#v3dChamberGlow)" />

          {/* Interior digital grid shelf lines */}
          <g stroke="#fffbeb" strokeOpacity="0.22" strokeWidth="1">
            <line x1="108" y1="146" x2="242" y2="146" />
            <line x1="108" y1="202" x2="242" y2="202" />
            <line x1="116" y1="90" x2="116" y2="246" strokeOpacity="0.12" />
            <line x1="234" y1="90" x2="234" y2="246" strokeOpacity="0.12" />
          </g>

          {/* Floating Item A: Map Arsip (Archive Folder) — Left Shelf */}
          <g className="vault-doc-float-a">
            <g transform="translate(115, 162)">
              <path
                d="M2 8 C2 5 4.5 3 7.5 3 H20 L25 9 H50 C53 9 55 11 55 14 V46 C55 49 53 51 50 51 H7.5 C4.5 51 2 49 2 46 Z"
                fill="#0b4e33"
                stroke="#fde68a"
                strokeWidth="1.4"
              />
              {/* Paper edge peeking inside folder */}
              <rect x="8" y="13" width="41" height="6" rx="1.5" fill="#fffbeb" fillOpacity="0.92" />
              <line x1="12" y1="28" x2="43" y2="28" stroke="#fde68a" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.82" />
              <line x1="12" y1="36" x2="34" y2="36" stroke="#a7f3d0" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.72" />
            </g>
          </g>

          {/* Floating Item B: Sertifikat Pertanahan (Land Certificate) — Center Hero */}
          <g className="vault-doc-float-b">
            <g transform="translate(148, 102)">
              <rect
                x="0"
                y="0"
                width="54"
                height="68"
                rx="6"
                fill="#fffdf5"
                stroke="#e5b84b"
                strokeWidth="1.7"
              />
              {/* Certificate inner ornate border */}
              <rect
                x="5"
                y="5"
                width="44"
                height="58"
                rx="3"
                stroke="#d4a336"
                strokeWidth="0.9"
                strokeOpacity="0.65"
              />
              {/* Official crest / land parcel seal */}
              <circle cx="27" cy="18" r="6.5" fill="#0d5c3c" stroke="#eab308" strokeWidth="1.3" />
              <circle cx="27" cy="18" r="2.2" fill="#fde68a" />
              {/* Certificate text lines */}
              <line x1="12" y1="31" x2="42" y2="31" stroke="#0b4a2f" strokeWidth="2.1" strokeLinecap="round" />
              <line x1="12" y1="38" x2="42" y2="38" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.72" />
              <line x1="12" y1="45" x2="36" y2="45" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.58" />
              {/* Golden authenticity ribbon */}
              <circle cx="38" cy="54" r="4.5" fill="#eab308" />
              <path d="M36 58 L35 64 L38 61.5 L41 64 L40 58 Z" fill="#ca8a04" />
            </g>
          </g>

          {/* Floating Item C: Amplop Surat Resmi (Official Mail Envelope) — Right Shelf */}
          <g className="vault-doc-float-c">
            <g transform="translate(182, 174)">
              <rect
                x="0"
                y="0"
                width="54"
                height="36"
                rx="5"
                fill="#fef9e7"
                stroke="#eab308"
                strokeWidth="1.5"
              />
              <path
                d="M3 4 L27 21 L51 4"
                stroke="#b47b19"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <circle cx="27" cy="21" r="3.4" fill="#0b4a2f" stroke="#fde68a" strokeWidth="1" />
            </g>
          </g>
        </g>

        {/* ── 4. Volumetric Golden Light Rays Radiating Outward ── */}
        <g className={raysClass}>
          {/* Forward-right radiant volumetric light fan */}
          <polygon
            points="126,96 342,38 352,262 126,240"
            fill="url(#v3dRayMain)"
            opacity="0.78"
          />
          <polygon
            points="142,118 332,88 336,226 142,218"
            fill="url(#v3dRayMain)"
            opacity="0.92"
          />
          {/* Upward golden halo ray */}
          <polygon
            points="116,120 144,14 218,14 246,120"
            fill="url(#v3dRayUp)"
            opacity="0.62"
          />
          {/* Luminous threshold glare line */}
          <ellipse
            cx="176"
            cy="168"
            rx="58"
            ry="62"
            fill="#fffbeb"
            fillOpacity="0.24"
            filter="url(#v3dSoftGlow)"
          />
        </g>

        {/* ── 5. Separate 3D Hinged Vault Door + Locking Wheel ── */}
        {/* Hinged precisely along x=104 (left armored hinge edge) */}
        <g className={doorClass}>
          {/* Door slab thickness edge (visible while swinging open) */}
          <rect
            x="104"
            y="88"
            width="142"
            height="160"
            rx="12"
            fill="url(#v3dDoorFace)"
            stroke="url(#v3dGoldTrim)"
            strokeWidth="2.2"
          />

          {/* Recessed inner geometric bevel on door */}
          <rect
            x="114"
            y="98"
            width="122"
            height="140"
            rx="8"
            fill="none"
            stroke="#fde68a"
            strokeWidth="1.15"
            strokeOpacity="0.46"
          />

          {/* Heavy locking bolts on right door edge */}
          <g fill="url(#v3dWheelGold)">
            <rect x="242" y="114" width="9" height="14" rx="2.5" />
            <rect x="242" y="161" width="9" height="14" rx="2.5" />
            <rect x="242" y="208" width="9" height="14" rx="2.5" />
          </g>

          {/* Subtle engraved shield motif behind wheel */}
          <circle
            cx="175"
            cy="168"
            r="46"
            fill="#041f14"
            fillOpacity="0.58"
            stroke="url(#v3dGoldTrim)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {/* Precision Rotating 6-Spoke Vault Locking Wheel */}
          <g className={wheelClass}>
            {/* Wheel outer metallic ring */}
            <circle
              cx="175"
              cy="168"
              r="34"
              fill="none"
              stroke="url(#v3dWheelGold)"
              strokeWidth="6.5"
            />
            <circle
              cx="175"
              cy="168"
              r="34"
              fill="none"
              stroke="#fffbeb"
              strokeWidth="1.1"
              strokeOpacity="0.65"
            />
            {/* 6 Spokes */}
            <g stroke="url(#v3dWheelGold)" strokeWidth="4.2" strokeLinecap="round">
              <line x1="175" y1="134" x2="175" y2="202" />
              <line x1="145.5" y1="151" x2="204.5" y2="185" />
              <line x1="204.5" y1="151" x2="145.5" y2="185" />
            </g>
            {/* Outer grip knobs */}
            <g fill="#fff7cc" stroke="#b47b19" strokeWidth="1">
              <circle cx="175" cy="128" r="3.4" />
              <circle cx="175" cy="208" r="3.4" />
              <circle cx="140.4" cy="148" r="3.4" />
              <circle cx="209.6" cy="188" r="3.4" />
              <circle cx="209.6" cy="148" r="3.4" />
              <circle cx="140.4" cy="188" r="3.4" />
            </g>
            {/* Central locking hub */}
            <circle
              cx="175"
              cy="168"
              r="11.5"
              fill="#073120"
              stroke="url(#v3dWheelGold)"
              strokeWidth="2.8"
            />
            <circle cx="175" cy="168" r="4.2" fill="#fffbeb" />
          </g>
        </g>

        {/* Left Heavy Metallic Hinges (mounted on outer frame over door hinge seam) */}
        <g fill="url(#v3dWheelGold)" stroke="#052116" strokeWidth="1">
          <rect x="94" y="106" width="13" height="24" rx="4" />
          <rect x="94" y="206" width="13" height="24" rx="4" />
        </g>

        {/* ── 6. Holographic Padlock & Security Seal (Top-Right of Vault) ── */}
        <g transform="translate(262, 56)">
          {/* Soft holographic aura behind padlock */}
          <circle cx="22" cy="26" r="34" fill="url(#v3dPadlockAura)" />
          <circle
            cx="22"
            cy="26"
            r="26"
            fill="#05291a"
            fillOpacity="0.62"
            stroke="url(#v3dGoldTrim)"
            strokeWidth="1.4"
          />
          <circle
            cx="22"
            cy="26"
            r="22"
            fill="none"
            stroke="#fde68a"
            strokeWidth="0.9"
            strokeOpacity="0.45"
            strokeDasharray="3 3"
          />

          {/* Crisp golden flash on unlock (0.0s – 0.35s) */}
          <circle
            cx="22"
            cy="22"
            r="28"
            fill="#fffbeb"
            filter="url(#v3dSoftGlow)"
            className={flashClass}
          />

          {/* Padlock Shackle (lifts -8px on click!) */}
          <path
            d="M14.5 23 V16.5 C14.5 12.1 17.8 8.8 22 8.8 C26.2 8.8 29.5 12.1 29.5 16.5 V23"
            stroke="url(#v3dWheelGold)"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
            className={shackleClass}
          />

          {/* Padlock Body */}
          <rect
            x="11"
            y="22"
            width="22"
            height="18"
            rx="4.5"
            fill="url(#v3dWheelGold)"
            stroke="#06281a"
            strokeWidth="1.1"
          />
          {/* Keyhole */}
          <circle cx="22" cy="29.5" r="2.2" fill="#06281a" />
          <path d="M21 31 L20.4 35.2 H23.6 L23 31 Z" fill="#06281a" />
        </g>

        {/* ── 7. Lightweight Rising & Twinkling Golden Digital Sparks (22 particles) ── */}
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
        </g>
      </svg>
    </div>
  );
}
