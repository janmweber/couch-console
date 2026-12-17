// Kleine Revolvertrommel: abgefeuerte Kammern dunkel, die nächste markiert. Die Kugel ist nie zu sehen.
export function Drum({ pulls, dead = false }: { pulls: number; dead?: boolean }) {
  return (
    <svg
      className="drum"
      viewBox="-20 -20 40 40"
      role="img"
      aria-label={dead ? "Revolver abgefeuert" : "Kammer " + Math.min(6, pulls + 1) + " von 6"}
    >
      <circle r="18" fill="#3b3631" stroke="#8d7b5f" strokeWidth="2" />
      <circle r="4" fill="#1d1a17" />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const fired = i < pulls;
        const next = i === pulls && !dead;
        return (
          <circle
            key={i}
            cx={Math.cos(a) * 11}
            cy={Math.sin(a) * 11}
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
