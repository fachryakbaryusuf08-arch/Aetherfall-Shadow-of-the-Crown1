import { projectToMinimapRadar } from '../game/combatMath';
import type { ClassType } from '../types/game';

interface MinimapRadarProps {
  arenaRadius: number;
  player: { x: number; z: number; rotY: number };
  allies: { username: string; x: number; z: number; classType: ClassType }[];
  enemies: { x: number; z: number; isBoss: boolean; isMiniBoss?: boolean }[];
  size?: number;
  shape?: 'circle' | 'square';
}

export function MinimapRadar({
  arenaRadius,
  player,
  allies,
  enemies,
  size = 90,
  shape = 'circle',
}: MinimapRadarProps) {
  const half = size / 2;
  const radiusPx = half - 8;

  const pBlip = projectToMinimapRadar(player.x, player.z, player.x, player.z, arenaRadius, false);
  const px = half + pBlip.nx * radiusPx;
  const py = half + pBlip.ny * radiusPx;
  const noseX = px + Math.sin(player.rotY) * 7.5;
  const noseY = py + Math.cos(player.rotY) * 7.5;

  const isSquare = shape === 'square';

  return (
    <div
      style={{ width: size, height: size }}
      className={`df-frame relative shrink-0 flex items-center justify-center overflow-hidden ${
        isSquare ? 'rounded-sm' : 'rounded-full'
      }`}
      title="Minimap Radar Arena"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
        {isSquare ? (
          <>
            <rect
              x="2"
              y="2"
              width={size - 4}
              height={size - 4}
              rx="3"
              fill="rgba(10, 12, 18, 0.85)"
              stroke="rgba(200, 169, 110, 0.72)"
              strokeWidth="1.4"
            />
            <rect
              x="7"
              y="7"
              width={size - 14}
              height={size - 14}
              fill="rgba(18, 22, 32, 0.35)"
              stroke="rgba(200, 169, 110, 0.22)"
              strokeWidth="0.9"
              strokeDasharray="3 3"
            />
            {/* Architectural stone corridor crosslines matching dark-fantasy square radar */}
            <line x1={half} y1="6" x2={half} y2={size - 6} stroke="rgba(200, 169, 110, 0.16)" strokeWidth="0.8" />
            <line x1="6" y1={half} x2={size - 6} y2={half} stroke="rgba(200, 169, 110, 0.16)" strokeWidth="0.8" />
            <circle cx={half} cy={half} r={radiusPx * 0.55} fill="none" stroke="rgba(200, 169, 110, 0.14)" strokeWidth="0.8" />
            {/* Corner ornaments */}
            <path d={`M 2 9 V 2 H 9`} stroke="#f0d48f" strokeWidth="1.5" fill="none" />
            <path d={`M ${size - 9} 2 H ${size - 2} V 9`} stroke="#f0d48f" strokeWidth="1.5" fill="none" />
            <path d={`M 2 ${size - 9} V ${size - 2} H 9`} stroke="#f0d48f" strokeWidth="1.5" fill="none" />
            <path d={`M ${size - 9} ${size - 2} H ${size - 2} V ${size - 9}`} stroke="#f0d48f" strokeWidth="1.5" fill="none" />
          </>
        ) : (
          <>
            <circle
              cx={half}
              cy={half}
              r={half - 3}
              fill="rgba(8, 10, 16, 0.55)"
              stroke="rgba(200, 169, 110, 0.55)"
              strokeWidth="1.25"
            />
            <circle
              cx={half}
              cy={half}
              r={radiusPx}
              fill="none"
              stroke="rgba(200, 169, 110, 0.2)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={half}
              cy={half}
              r={radiusPx * 0.5}
              fill="none"
              stroke="rgba(200, 169, 110, 0.12)"
              strokeWidth="0.75"
            />
            <line x1={half} y1={2} x2={half} y2={6} stroke="#C8A96E" strokeWidth="1.2" />
            <line x1={half} y1={size - 6} x2={half} y2={size - 2} stroke="rgba(200, 169, 110, 0.4)" strokeWidth="1" />
            <line x1={2} y1={half} x2={6} y2={half} stroke="rgba(200, 169, 110, 0.4)" strokeWidth="1" />
            <line x1={size - 6} y1={half} x2={size - 2} y2={half} stroke="rgba(200, 169, 110, 0.4)" strokeWidth="1" />
          </>
        )}

        {/* Enemies (Red dots; Boss diamond) */}
        {enemies.map((en, i) => {
          const b = projectToMinimapRadar(en.x, en.z, player.x, player.z, arenaRadius, false);
          const ex = half + b.nx * radiusPx;
          const ey = half + b.ny * radiusPx;
          if (en.isBoss) {
            return (
              <g key={`eb_${i}`} transform={`translate(${ex}, ${ey})`}>
                <polygon
                  points="0,-5 5,0 0,5 -5,0"
                  fill="#ef4444"
                  stroke="#fde047"
                  strokeWidth="1"
                />
              </g>
            );
          }
          return (
            <circle
              key={`em_${i}`}
              cx={ex}
              cy={ey}
              r={en.isMiniBoss ? 3.5 : 2.3}
              fill={en.isMiniBoss ? '#fb923c' : '#ef4444'}
              stroke="rgba(0,0,0,0.65)"
              strokeWidth="0.6"
            />
          );
        })}

        {/* Allies (Cyan-Blue dots) */}
        {allies.map((al) => {
          const b = projectToMinimapRadar(al.x, al.z, player.x, player.z, arenaRadius, false);
          const ax = half + b.nx * radiusPx;
          const ay = half + b.ny * radiusPx;
          return (
            <circle
              key={al.username}
              cx={ax}
              cy={ay}
              r={3}
              fill="#22d3ee"
              stroke="#083344"
              strokeWidth="0.8"
            />
          );
        })}

        {/* Local Player (Blue dot + facing vector) */}
        <line x1={px} y1={py} x2={noseX} y2={noseY} stroke="#93c5fd" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx={px} cy={py} r={3.6} fill="#3b82f6" stroke="#eff6ff" strokeWidth="1.2" />
      </svg>
    </div>
  );
}
