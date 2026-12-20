import React from 'react';
import { LAKE_RADIUS_X, LAKE_RADIUS_Z, OASIS_RADIUS_X, OASIS_RADIUS_Z } from '../game/terrain';
import { MapId } from '../game/types';

interface MinimapProps {
  mapId?: MapId;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  targetX: number | null;
  targetZ: number | null;
  rivals: { x: number; z: number }[];
}

const SIZE = 104;
const SCALE = 0.5; // world meters -> px

export const Minimap: React.FC<MinimapProps> = ({
  mapId = 'snow',
  playerX,
  playerZ,
  playerHeading,
  targetX,
  targetZ,
  rivals,
}) => {
  const toMapX = (wx: number) => SIZE / 2 + wx * SCALE;
  const toMapY = (wz: number) => SIZE / 2 - wz * SCALE;

  const px = Math.max(8, Math.min(SIZE - 8, toMapX(playerX)));
  const py = Math.max(8, Math.min(SIZE - 8, toMapY(playerZ)));
  const rotDeg = (playerHeading * 180) / Math.PI;
  const isDesert = mapId === 'desert';

  return (
    <div
      className={`relative overflow-hidden rounded-full border shadow-lg ${
        isDesert ? 'border-amber-300/35 bg-[#24160e]/85' : 'border-white/25 bg-[#0c1a2b]/80'
      }`}
      style={{ width: SIZE, height: SIZE }}
      aria-label="Xəritə"
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full">
        {isDesert ? (
          <>
            {/* Desert rally dune loop */}
            <ellipse
              cx={SIZE / 2}
              cy={SIZE / 2 + 2}
              rx={27}
              ry={18}
              fill="none"
              stroke="#eab308"
              strokeWidth="2.4"
              strokeOpacity="0.65"
            />
            {/* Red-rock canyon arc */}
            <path
              d={`M ${toMapX(-58)} ${toMapY(24)} Q ${toMapX(-48)} ${toMapY(-48)} ${toMapX(32)} ${toMapY(-50)} T ${toMapX(60)} ${toMapY(26)}`}
              fill="none"
              stroke="#c2410c"
              strokeWidth="2.2"
              strokeOpacity="0.7"
              strokeDasharray="3 2"
            />
            {/* Central turquoise oasis */}
            <ellipse
              cx={toMapX(4)}
              cy={toMapY(2)}
              rx={OASIS_RADIUS_X * SCALE}
              ry={OASIS_RADIUS_Z * SCALE}
              fill="#0ea5e9"
              fillOpacity="0.65"
              stroke="#fde68a"
              strokeWidth="1"
            />
          </>
        ) : (
          <>
            {/* Frozen lake ellipse */}
            <ellipse
              cx={SIZE / 2}
              cy={SIZE / 2}
              rx={LAKE_RADIUS_X * SCALE}
              ry={LAKE_RADIUS_Z * SCALE}
              fill="#6ba9cf"
              fillOpacity="0.45"
              stroke="#cfe8f7"
              strokeWidth="1"
              strokeOpacity="0.55"
            />
            {/* Forest mud trail indicator */}
            <path
              d={`M ${toMapX(-34)} ${toMapY(14)} Q ${toMapX(-62)} ${toMapY(-12)} ${toMapX(-38)} ${toMapY(-50)} T ${toMapX(4)} ${toMapY(-42)}`}
              fill="none"
              stroke="#a88b6d"
              strokeWidth="2.5"
              strokeOpacity="0.65"
              strokeLinecap="round"
            />
            {/* Mountain ridge trail indicator */}
            <path
              d={`M ${toMapX(40)} ${toMapY(16)} Q ${toMapX(74)} ${toMapY(-8)} ${toMapX(44)} ${toMapY(-52)} L ${toMapX(24)} ${toMapY(-38)}`}
              fill="none"
              stroke="#e2ecf5"
              strokeWidth="2.2"
              strokeOpacity="0.6"
              strokeDasharray="3 2"
            />
          </>
        )}
        {/* Target checkpoint */}
        {targetX !== null && targetZ !== null && (
          <circle
            cx={Math.max(8, Math.min(SIZE - 8, toMapX(targetX)))}
            cy={Math.max(8, Math.min(SIZE - 8, toMapY(targetZ)))}
            r="4.6"
            fill="#fbbf24"
            stroke="#0f172a"
            strokeWidth="1.2"
          />
        )}
        {/* Rival racers */}
        {rivals.map((r, i) => (
          <circle
            key={i}
            cx={Math.max(8, Math.min(SIZE - 8, toMapX(r.x)))}
            cy={Math.max(8, Math.min(SIZE - 8, toMapY(r.z)))}
            r="3.2"
            fill="#ef4444"
            stroke="#ffffff"
            strokeWidth="0.9"
          />
        ))}
        {/* Player arrow */}
        <g transform={`translate(${px}, ${py}) rotate(${rotDeg})`}>
          <polygon points="0,-5.5 4.2,4.5 0,2.2 -4.2,4.5" fill="#ffffff" stroke="#0c1a2b" strokeWidth="1" />
        </g>
      </svg>
    </div>
  );
};
