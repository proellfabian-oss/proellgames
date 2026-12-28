/** Brettmitte: Pöstlingberg, Riesenrad, Steffl, Donauturm, Reichsbrücke, Kebabstand und Bim. Nur Zierde. */
export function Scene() {
  const cabins = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <svg className="mk-scene" viewBox="0 0 240 110" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="196" cy="20" r="9" fill="#f6c453" />
      <g fill="#fff" className="mk-cloud"><ellipse cx="70" cy="16" rx="13" ry="4" /><ellipse cx="78" cy="13" rx="8" ry="4.5" /></g>
      <path d="M0 90V62Q18 40 34 39h14Q62 46 80 90z" fill="#5f9a63" /><path d="M0 90V74Q22 58 40 62t34 28z" fill="#4b8551" />
      <path d="M28 40V29h26v11z" fill="#f3dfa6" /><path d="M36 29v-3a5 5 0 0 1 10 0v3z" fill="#7f8f8a" />
      <path d="M26 40V19h6v21zM50 40V19h6v21z" fill="#f9ecc4" /><path d="M25.5 19q0-4 2.5-5l1-5 1 5q2.5 1 2.5 5zM49.5 19q0-4 2.5-5l1-5 1 5q2.5 1 2.5 5z" fill="#55706b" />
      <path d="M28 23h2v4h-2zM52 23h2v4h-2zM39 34h4v6h-4z" fill="#6b5a3c" />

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
      <g><path d="M176 82l2-52h3l2 52z" fill="#c9cfd3" /><path d="M171 31h17l-3 5h-11z" fill="#8a969e" /><path d="M173 27h13l2 4h-17z" fill="#dfe5e8" /><path d="M179.5 27V8" stroke="#c8202f" strokeWidth="1.4" /></g>
      <path d="M160 73h80v4h-80z" fill="#aab4ba" /><path d="M196 77h5v12h-5zM226 77h5v12h-5z" fill="#8a969e" /><path d="M160 72h80" stroke="#6c7a86" strokeWidth="0.8" />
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
