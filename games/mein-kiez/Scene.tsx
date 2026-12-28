/** Das Grätzel in der Brettmitte: Alpen, Riesenrad, Steffl, Galataturm, Bosporusbrücke, Kebabstand und Bim. Nur Zierde. */
export function Scene() {
  const cabins = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <svg className="mk-scene" viewBox="0 0 240 110" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="196" cy="20" r="9" fill="#f6c453" />
      <g fill="#fff" className="mk-cloud"><ellipse cx="70" cy="16" rx="13" ry="4" /><ellipse cx="78" cy="13" rx="8" ry="4.5" /></g>
      <path d="M0 78 24 38l14 20 16-26 26 46z" fill="#8fa3ad" />
      <path d="M24 38l6 9-5-2-4 3-3-1zM54 32l8 14-6-3-4 4-5-3z" fill="#fff" />

      <g transform="translate(92 52)" fill="none" stroke="#a63a32" strokeWidth="1.5">
        <path d="M0 0-11 34M0 0l11 34" strokeWidth="2.4" />
        <g className="mk-wheel">
          <circle r="21" />
          {cabins.map((a) => <path key={a} d="M0 0V-21" strokeWidth="0.6" transform={`rotate(${a})`} />)}
          {cabins.map((a) => <rect key={a} x="-2.5" y="-24" width="5" height="4.4" rx="0.8" fill="#d9533f" stroke="none" transform={`rotate(${a})`} />)}
        </g>
      </g>

      <path d="M118 86V60l14-9 14 9v26z" fill="#d8c7a5" />
      <path d="M117 61l15-11 15 11-4 0-3-3-3 3-3-3-3 3-3-3-3 3-3-3-3 3z" fill="#2f8059" />
      <path d="M128 60V34l4-20 4 20v26z" fill="#c2ae88" /><path d="M130.5 40h3v6h-3zM130.5 50h3v5h-3zM124 86V74a4 4 0 0 1 8 0v12z" fill="#5b4a35" />

      <path d="M160 82h80v28h-80z" fill="#3b8fb5" />
      <g stroke="#6c7a86" fill="none"><path d="M168 74h72" strokeWidth="2.4" /><path d="M184 82V46M224 82V46" strokeWidth="2.6" /><path d="M164 72Q178 62 184 47q20 42 40 0 6 14 16 22" strokeWidth="1" /></g>
      <path d="M156 86V48h13v38z" fill="#cdbb99" /><path d="M154.5 49h16l-8-17z" fill="#4c6a86" /><path d="M160 54h2v4h-2zM164 54h2v4h-2zM161 64h3v5h-3z" fill="#5b4a35" />
      <g className="mk-ferry"><path d="M196 88h26l-4 6h-18z" fill="#fff" /><path d="M201 83h14v5h-14z" fill="#f4e6c6" /><path d="M207 78h4v5h-4z" fill="#d9533f" /></g>

      <path d="M0 86h172l-6 24H0z" fill="#b9a58a" />
      <path d="M0 102h240" stroke="#7a6a55" strokeWidth="1.2" />
      <g className="mk-tram"><rect x="0" y="89" width="36" height="13" rx="2.5" fill="#c8202f" /><path d="M3 91.5h7v5H3zM12 91.5h7v5h-7zM21 91.5h7v5h-7zM30 91.5h4v5h-4z" fill="#dff1f7" /><path d="M14 89l4-5 4 5" stroke="#444" fill="none" /><circle cx="8" cy="102.5" r="2" /><circle cx="28" cy="102.5" r="2" /></g>

      <g transform="translate(26 62)">
        <path d="M0 14h40v26H0z" fill="#f4e6c6" /><path d="M0 28h40v12H0z" fill="#1f7f86" />
        <path d="M-3 6h46l-3 9H0z" fill="#c8202f" /><path d="M5 6h7l-1 9H5zM19 6h7v9h-7zM33 6h6l-2 9h-5z" fill="#fff" />
        <path d="M28 16v12" stroke="#777" strokeWidth="1" />
        <g className="mk-spit"><path d="M23.5 17h9l-2.5 10h-4z" fill="#a4582b" /><path d="M24.5 19h7M25 22h6M25.7 25h4.5" stroke="#e39a5b" strokeWidth="0.9" /></g>
        <circle cx="10" cy="21" r="3" fill="#f2c9a1" /><path d="M6.5 19.5h7l-1-3h-5z" fill="#fff" /><path d="M7.8 22.3q2.2 1.4 4.4 0" stroke="#3a2a20" strokeWidth="1.1" fill="none" /><path d="M5.5 28q4.5-6 9 0z" fill="#fff" />
        <text x="20" y="36.5" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#fff">KEBAB</text>
        <g className="mk-steam" stroke="#fff" fill="none" strokeWidth="1.2" strokeLinecap="round"><path d="M26 3q-2-3 0-5t0-5" /><path d="M31 3q-2-3 0-5t0-5" /></g>
      </g>
      <g fill="#3a3330"><path d="M74 101q-1-8 4-9l5 1q2 3 1 8z" /><circle cx="75" cy="91" r="2.6" /><path d="M72.6 90l.3-3.2 2 1.6 2-1.6.4 3z" /><path className="mk-tail" d="M83 100q6 0 4-6" stroke="#3a3330" fill="none" strokeWidth="1.3" /></g>
    </svg>
  );
}
