import qrcode from 'qrcode-generator';
import { memo, useMemo } from 'react';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { LOGO_GLYPH } from '@/components/brand/LogoMark';

export type QrCodeProps = {
  /** What the code encodes. Generated here, never a pre-made image. */
  value: string;
  size: number;
  color: string;
  background: string;
  /** Paisa mark in the middle. The code uses the highest error correction (H) so it still scans. */
  logo?: { tile: string; glyph: string };
  accessibilityLabel?: string;
};

/** White border around the code, in modules. The QR spec asks for four. */
const QUIET_ZONE = 4;

/**
 * A QR code drawn as one SVG path.
 *
 * `qrcode-generator` only does the maths (which modules are dark); drawing it
 * with react-native-svg keeps it crisp at any size and in the app's own colours.
 * Each row's runs of dark modules are merged into a single rectangle, which
 * keeps the path short and avoids hairline seams between neighbouring squares.
 */
export const QrCode = memo(function QrCode({ value, size, color, background, logo, accessibilityLabel }: QrCodeProps) {
  const { path, count } = useMemo(() => {
    const qr = qrcode(0, 'H');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let row = 0; row < n; row++) {
      let col = 0;
      while (col < n) {
        if (!qr.isDark(row, col)) {
          col++;
          continue;
        }
        const start = col;
        while (col < n && qr.isDark(row, col)) col++;
        d += `M${start + QUIET_ZONE} ${row + QUIET_ZONE}h${col - start}v1h-${col - start}z`;
      }
    }
    return { path: d, count: n };
  }, [value]);

  const total = count + QUIET_ZONE * 2;
  // The mark covers about 4.5% of the symbol; level H tolerates 30% damage.
  const logoSize = Math.round(count * 0.22);
  const logoAt = (total - logoSize) / 2;

  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <Rect width={total} height={total} fill={background} />
      <Path d={path} fill={color} shapeRendering="crispEdges" />
      {logo ? (
        <G>
          <Rect
            x={logoAt - 1}
            y={logoAt - 1}
            width={logoSize + 2}
            height={logoSize + 2}
            rx={(logoSize + 2) * 0.24}
            fill={background}
          />
          <Rect x={logoAt} y={logoAt} width={logoSize} height={logoSize} rx={logoSize * 0.234} fill={logo.tile} />
          <G
            transform={`translate(${logoAt} ${logoAt}) scale(${logoSize / 64})`}
            fill="none"
            stroke={logo.glyph}
            strokeWidth={6}
            strokeLinecap="butt"
            strokeLinejoin="miter"
          >
            {LOGO_GLYPH.map((d) => (
              <Path key={d} d={d} />
            ))}
          </G>
        </G>
      ) : null}
    </Svg>
  );
});
