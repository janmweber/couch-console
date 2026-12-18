// Kleine Revolvertrommel: abgefeuerte Kammern dunkel, die nächste markiert. Die Kugel ist nie zu sehen.
// Kugelpoker (`loaded`): Der Einsatz ist öffentlich – so viele Kammern zeigen eine Kugel, der Rest ist leer.
export function Drum({ pulls, dead = false, loaded }: { pulls: number; dead?: boolean; loaded?: number }) {
  return (
    <svg
      className="drum"
      viewBox="-20 -20 40 40"
      role="img"
      aria-label={
        loaded !== undefined
          ? loaded + (loaded === 1 ? " Kugel" : " Kugeln") + " geladen"
          : dead
            ? "Revolver abgefeuert"
            : "Kammer " + Math.min(6, pulls + 1) + " von 6"
      }
    >
      <circle r="18" fill="#3b3631" stroke="#8d7b5f" strokeWidth="2" />
      <circle r="4" fill="#1d1a17" />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * 11,
          y = Math.sin(a) * 11;
        if (loaded !== undefined) {
          const bullet = i < loaded && !dead;
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="4.4" fill="#111" stroke="#1d1a17" strokeWidth="1" />
              {bullet && <circle cx={x} cy={y} r="3.3" fill="#d8a94f" stroke="#7a5620" strokeWidth="1" />}
              {bullet && <circle cx={x} cy={y} r="1.2" fill="#8a6326" />}
            </g>
          );
        }
        const fired = i < pulls;
        const next = i === pulls && !dead;
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r="4.4"
            fill={fired ? "#111" : "#c9a45c"}
            stroke={next ? "#ff5a4a" : "#1d1a17"}
            strokeWidth={next ? 2.2 : 1}
          />
        );
      })}
    </svg>
  );
}

export function odds(pulls: number) {
  const left = Math.max(1, 6 - pulls);
  return left === 1 ? "sicherer Tod" : "1 zu " + left;
}
