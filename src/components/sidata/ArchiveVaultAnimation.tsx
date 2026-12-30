export default function ArchiveVaultAnimation() {
  return (
    <div
      className="relative w-full max-w-[330px] aspect-[340/380] select-none pointer-events-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 340 380"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
      >
        <defs>
          {/* Ambient golden-emerald vault aura */}
          <radialGradient id="vaultAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff3b8" stopOpacity="0.88" />
            <stop offset="28%" stopColor="#fbbf24" stopOpacity="0.48" />
            <stop offset="60%" stopColor="#34d399" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#064e3b" stopOpacity="0" />
          </radialGradient>

          {/* Vertical breathing light beam */}
          <linearGradient id="vaultBeam" x1="170" y1="242" x2="170" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.88" />
            <stop offset="30%" stopColor="#fde68a" stopOpacity="0.42" />
            <stop offset="68%" stopColor="#6ee7b7" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0" />
          </linearGradient>

          {/* Curved stream gradients */}
          <linearGradient id="streamLeft" x1="88" y1="110" x2="152" y2="232" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.06" />
            <stop offset="55%" stopColor="#6ee7b7" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#fef08a" stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id="streamCenter" x1="170" y1="92" x2="170" y2="234" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ecfdf5" stopOpacity="0.08" />
            <stop offset="55%" stopColor="#fef08a" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#fffbeb" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="streamRight" x1="252" y1="112" x2="188" y2="232" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.06" />
            <stop offset="55%" stopColor="#fbbf24" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#fff7cc" stopOpacity="0.88" />
          </linearGradient>

          {/* Glass vault box fills */}
          <linearGradient id="vaultBackLeft" x1="100" y1="186" x2="170" y2="246" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id="vaultBackRight" x1="240" y1="186" x2="170" y2="246" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.32" />
          </linearGradient>
          <linearGradient id="vaultFrontLeft" x1="100" y1="220" x2="170" y2="328" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
            <stop offset="55%" stopColor="#d1fae5" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0.24" />
          </linearGradient>
          <linearGradient id="vaultFrontRight" x1="240" y1="220" x2="170" y2="328" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.36" />
            <stop offset="52%" stopColor="#fcd34d" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id="vaultRimStroke" x1="98" y1="186" x2="242" y2="330" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ecfdf5" stopOpacity="0.88" />
            <stop offset="50%" stopColor="#fef3c7" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#fcd34d" stopOpacity="0.72" />
          </linearGradient>

          {/* Translucent glass document card fill */}
          <linearGradient id="docGlassFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#e2f7ec" stopOpacity="0.13" />
          </linearGradient>
          <linearGradient id="docGlassWarm" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.36" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0.14" />
          </linearGradient>

          {/* Orbit ring gradient */}
          <linearGradient id="orbitStroke" x1="-130" y1="0" x2="130" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.18" />
            <stop offset="35%" stopColor="#fffbeb" stopOpacity="0.85" />
            <stop offset="70%" stopColor="#f59e0b" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#a7f3d0" stopOpacity="0.25" />
          </linearGradient>

          {/* Soft glow filter */}
          <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="strongGlow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="9" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* ── 1. Back Ambient Aura ── */}
        <ellipse cx="170" cy="242" rx="132" ry="92" fill="url(#vaultAura)" className="vault-core-pulse" />

        {/* ── 2. Back Orbital Ring Layer (passes behind vault) ── */}
        <g transform="translate(170, 268) rotate(-14) scale(1, 0.42)">
          <circle cx="0" cy="0" r="126" stroke="url(#orbitStroke)" strokeWidth="1.5" strokeOpacity="0.45" />
          <circle cx="0" cy="0" r="102" stroke="#fde68a" strokeWidth="1" strokeOpacity="0.28" strokeDasharray="5 7" />
        </g>

        {/* ── 3. Breathing Vertical Light Beam ── */}
        <g className="vault-beam-breath">
          <polygon
            points="114,224 142,74 198,74 226,224"
            fill="url(#vaultBeam)"
            opacity="0.75"
          />
          <polygon
            points="136,232 156,96 184,96 204,232"
            fill="url(#vaultBeam)"
            opacity="0.88"
          />
        </g>

        {/* ── 4. Curved Light Streams Flowing Down into Vault ── */}
        <g>
          {/* Soft ribbon paths */}
          <path
            d="M 86 112 C 118 136, 140 172, 154 228"
            stroke="url(#streamLeft)"
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.48"
          />
          <path
            d="M 170 96 C 170 144, 170 184, 170 232"
            stroke="url(#streamCenter)"
            strokeWidth="14"
            strokeLinecap="round"
            opacity="0.52"
          />
          <path
            d="M 254 114 C 222 138, 200 174, 186 228"
            stroke="url(#streamRight)"
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.5"
          />

          {/* Animated flowing energy lines */}
          <path
            d="M 86 112 C 118 136, 140 172, 154 228"
            stroke="#d1fae5"
            strokeWidth="2.2"
            strokeLinecap="round"
            filter="url(#softGlow)"
            className="vault-stream-dash"
          />
          <path
            d="M 170 96 C 170 144, 170 184, 170 232"
            stroke="#fffbeb"
            strokeWidth="2.4"
            strokeLinecap="round"
            filter="url(#softGlow)"
            className="vault-stream-dash-2"
          />
          <path
            d="M 254 114 C 222 138, 200 174, 186 228"
            stroke="#fde68a"
            strokeWidth="2.2"
            strokeLinecap="round"
            filter="url(#softGlow)"
            className="vault-stream-dash-3"
          />
        </g>

        {/* ── 5. Back Inner Walls of Isometric Glass Vault ── */}
        <g>
          {/* Back-left inner wall */}
          <polygon
            points="170,180 100,220 100,286 170,248"
            fill="url(#vaultBackLeft)"
            stroke="url(#vaultRimStroke)"
            strokeWidth="1.2"
            strokeOpacity="0.55"
          />
          {/* Back-right inner wall */}
          <polygon
            points="170,180 240,220 240,286 170,248"
            fill="url(#vaultBackRight)"
            stroke="url(#vaultRimStroke)"
            strokeWidth="1.2"
            strokeOpacity="0.55"
          />
          {/* Inner core bright glow inside box opening */}
          <ellipse
            cx="170"
            cy="238"
            rx="46"
            ry="22"
            fill="#fffbeb"
            opacity="0.92"
            filter="url(#strongGlow)"
            className="vault-core-pulse"
          />
        </g>

        {/* ── 6. Three Staggered Glass Document Icons Sliding into Vault ── */}
        {/* Left: Amplop Surat Masuk */}
        <g transform="translate(52, 86)">
          <g className="vault-doc-left">
            <rect
              x="0"
              y="0"
              width="58"
              height="40"
              rx="6"
              fill="url(#docGlassFill)"
              stroke="#ecfdf5"
              strokeWidth="1.5"
              strokeOpacity="0.82"
            />
            <path
              d="M 3 5 L 29 23 L 55 5"
              stroke="#ffffff"
              strokeWidth="1.5"
              strokeOpacity="0.82"
              strokeLinejoin="round"
            />
            <path
              d="M 4 36 L 21 20 M 54 36 L 37 20"
              stroke="#ecfdf5"
              strokeWidth="1"
              strokeOpacity="0.4"
            />
          </g>
        </g>

        {/* Center: Lembaran Surat Keluar */}
        <g transform="translate(143, 38)">
          <g className="vault-doc-center">
            <path
              d="M 6 0 H 38 L 54 16 V 64 A 6 6 0 0 1 48 70 H 6 A 6 6 0 0 1 0 64 V 6 A 6 6 0 0 1 6 0 Z"
              fill="url(#docGlassFill)"
              stroke="#f8fafc"
              strokeWidth="1.6"
              strokeOpacity="0.86"
            />
            {/* Dog-ear fold */}
            <path
              d="M 38 0 V 12 A 4 4 0 0 0 42 16 H 54"
              stroke="#ffffff"
              strokeWidth="1.4"
              strokeOpacity="0.72"
            />
            {/* Text lines */}
            <line x1="11" y1="24" x2="36" y2="24" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.72" />
            <line x1="11" y1="33" x2="43" y2="33" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.62" />
            <line x1="11" y1="42" x2="43" y2="42" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.56" />
            <line x1="11" y1="51" x2="34" y2="51" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.48" />
          </g>
        </g>

        {/* Right: Kartu Arsip Inventaris */}
        <g transform="translate(226, 86)">
          <g className="vault-doc-right">
            <rect
              x="0"
              y="0"
              width="62"
              height="42"
              rx="6"
              fill="url(#docGlassWarm)"
              stroke="#fef3c7"
              strokeWidth="1.5"
              strokeOpacity="0.86"
            />
            {/* Avatar / arsip badge */}
            <circle cx="17" cy="16" r="5" fill="#fffbeb" fillOpacity="0.78" />
            <path
              d="M 9 31 C 9 25.5, 25 25.5, 25 31"
              fill="#fffbeb"
              fillOpacity="0.68"
            />
            {/* Metadata lines */}
            <line x1="31" y1="15" x2="53" y2="15" stroke="#fffbeb" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.78" />
            <line x1="31" y1="23" x2="50" y2="23" stroke="#fffbeb" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.6" />
            <line x1="31" y1="31" x2="44" y2="31" stroke="#fffbeb" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.48" />
          </g>
        </g>

        {/* ── 7. Front Isometric Glass Vault Faces (overlaps incoming docs) ── */}
        <g>
          {/* Front-left face */}
          <polygon
            points="100,220 170,260 170,334 100,294"
            fill="url(#vaultFrontLeft)"
            stroke="url(#vaultRimStroke)"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          {/* Front-right face */}
          <polygon
            points="240,220 170,260 170,334 240,294"
            fill="url(#vaultFrontRight)"
            stroke="url(#vaultRimStroke)"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          {/* Crisp top opening bevel rim */}
          <polyline
            points="100,220 170,260 240,220"
            stroke="#fffbeb"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#softGlow)"
          />
          {/* Recessed archive handle slot on front-left face */}
          <path
            d="M 122 254 L 146 268 L 146 277 L 122 263 Z"
            fill="#063d26"
            fillOpacity="0.34"
            stroke="#fffbeb"
            strokeWidth="1.2"
            strokeOpacity="0.72"
            strokeLinejoin="round"
          />
          {/* Glass specular sheen lines */}
          <line x1="170" y1="260" x2="170" y2="333" stroke="#fffbeb" strokeWidth="1.6" strokeOpacity="0.88" />
          <line x1="112" y1="234" x2="112" y2="288" stroke="#ffffff" strokeWidth="1.2" strokeOpacity="0.22" />
          <line x1="226" y1="236" x2="226" y2="286" stroke="#fffbeb" strokeWidth="1.2" strokeOpacity="0.24" />
        </g>

        {/* ── 8. Rotating 360° Orbital Rings + Orbiting Light Nodes ── */}
        <g transform="translate(170, 270) rotate(-14) scale(1, 0.42)">
          {/* Outer slow-spinning 360° orbit with light nodes */}
          <g className="vault-orbit-outer">
            <circle cx="0" cy="0" r="136" stroke="transparent" strokeWidth="1" fill="none" />
            <circle
              cx="0"
              cy="0"
              r="128"
              stroke="url(#orbitStroke)"
              strokeWidth="2"
              strokeDasharray="170 46 95 40"
              strokeLinecap="round"
              filter="url(#softGlow)"
            />
            {/* Glowing orb particles locked to the spinning ring */}
            <circle cx="128" cy="0" r="6" fill="#fffbeb" filter="url(#softGlow)" />
            <circle cx="-112" cy="62" r="5" fill="#fde68a" filter="url(#softGlow)" />
            <circle cx="24" cy="-126" r="4.2" fill="#a7f3d0" filter="url(#softGlow)" />
            <circle cx="-48" cy="118" r="3.6" fill="#ffffff" />
          </g>

          {/* Inner counter-rotating orbit with warm gold nodes */}
          <g className="vault-orbit-inner">
            <circle cx="0" cy="0" r="110" stroke="transparent" strokeWidth="1" fill="none" />
            <circle
              cx="0"
              cy="0"
              r="102"
              stroke="#fde68a"
              strokeWidth="1.4"
              strokeOpacity="0.62"
              strokeDasharray="110 55 80 45"
              strokeLinecap="round"
            />
            <circle cx="-102" cy="0" r="4.8" fill="#fffbeb" filter="url(#softGlow)" />
            <circle cx="72" cy="72" r="4.4" fill="#fbbf24" filter="url(#softGlow)" />
          </g>
        </g>

        {/* ── 9. Twinkling Four-Point Stars & Floating Dust Particles ── */}
        <g fill="#fffbeb">
          {/* Star 1 (top-left near envelope) */}
          <path
            d="M 118 68 L 120 74 L 126 76 L 120 78 L 118 84 L 116 78 L 110 76 L 116 74 Z"
            filter="url(#softGlow)"
            className="vault-twinkle-1"
          />
          {/* Star 2 (top-right near card) */}
          <path
            d="M 218 60 L 219.8 65 L 225 66.8 L 219.8 68.6 L 218 73.6 L 216.2 68.6 L 211 66.8 L 216.2 65 Z"
            filter="url(#softGlow)"
            className="vault-twinkle-2"
          />
          {/* Star 3 (bottom-left orbit sparkle) */}
          <path
            d="M 90 310 L 92 316 L 98 318 L 92 320 L 90 326 L 88 320 L 82 318 L 88 316 Z"
            filter="url(#softGlow)"
            className="vault-twinkle-3"
          />
          {/* Star 4 (right orbit sparkle) */}
          <path
            d="M 262 246 L 263.6 250.5 L 268 252 L 263.6 253.5 L 262 258 L 260.4 253.5 L 256 252 L 260.4 250.5 Z"
            filter="url(#softGlow)"
            className="vault-twinkle-1"
          />
          {/* Subtle glowing dots */}
          <circle cx="72" cy="182" r="2.2" fill="#a7f3d0" className="vault-twinkle-2" />
          <circle cx="278" cy="166" r="2" fill="#fde68a" className="vault-twinkle-3" />
          <circle cx="236" cy="322" r="2.2" fill="#fef08a" className="vault-twinkle-1" />
          <circle cx="132" cy="164" r="1.8" fill="#ffffff" className="vault-twinkle-2" />
        </g>
      </svg>
    </div>
  );
}
