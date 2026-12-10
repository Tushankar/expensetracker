import { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type TextStyle } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { LogoMark } from '@/components/brand/LogoMark';
import { decorativeSvgProps, Icon } from '@/components/ui';
import { WEB_APP_HOST, WEB_APP_URL } from '@/config/web';
import { setBrowserThemeColor } from '@/services/pwa';
import { useTheme } from '@/theme';

import { QrCode } from './QrCode';

/**
 * Fixed colours, independent of the app's light/dark theme: this page is the
 * same for everyone, like a printed card. Deep navy ground, the app's Ledger
 * green as the only accent, no glows or gradients (see the brand notes).
 */
const C = {
  ground: '#0A1124',
  rule: 'rgba(214, 224, 255, 0.045)',
  hairline: 'rgba(214, 224, 255, 0.10)',
  ink: '#EEF1F8',
  muted: '#A3ACC2',
  faint: '#6E7893',
  accent: '#34A97D',
  accentText: '#4FC496',
  onAccent: '#04130D',
  card: '#F7F8FB',
  qr: '#0A1124',
  chip: 'rgba(214, 224, 255, 0.06)',
} as const;

/**
 * What a desktop or laptop browser gets instead of the app.
 *
 * Paisa is built for a phone (one-handed entry, the camera for bills, the home
 * screen), so a desktop visit is pointed at the phone rather than shown a
 * stretched mobile UI. The QR code is generated from `WEB_APP_URL` on every
 * render, so it always opens whatever the build is configured to serve.
 */
export function DesktopLanding() {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const wide = width >= 960;
  const qrSize = wide ? 248 : 216;

  useEffect(() => {
    setBrowserThemeColor(C.ground);
    if (typeof document !== 'undefined') {
      document.title = 'Paisa · Open it on your phone';
      document.documentElement.style.backgroundColor = C.ground;
    }
  }, []);

  const font = (weight: 'regular' | 'medium' | 'semibold' | 'bold'): TextStyle => ({
    fontFamily: theme.fontFamily[weight],
  });

  return (
    <View style={[styles.page, { minHeight: height }]}>
      <Backdrop width={width} height={height} />

      {/* Top bar */}
      <View style={[styles.topBar, { paddingHorizontal: wide ? 56 : 28 }]}>
        <View style={styles.brand}>
          <LogoMark size={36} />
          <Text style={[font('semibold'), styles.wordmark]}>Paisa</Text>
        </View>
        <Text style={[font('medium'), styles.host]}>{WEB_APP_HOST}</Text>
      </View>

      {/* Content */}
      <View style={[styles.main, wide ? styles.mainWide : styles.mainNarrow]}>
        <View style={[styles.copy, wide ? { maxWidth: 520 } : { alignItems: 'center', maxWidth: 560 }]}>
          <Text style={[font('semibold'), styles.eyebrow]}>PERSONAL FINANCE, ON YOUR PHONE</Text>
          <Text
            accessibilityRole="header"
            style={[
              font('semibold'),
              styles.heading,
              wide ? { fontSize: 56, lineHeight: 62 } : { fontSize: 40, lineHeight: 46, textAlign: 'center' },
            ]}
          >
            Your finances belong in your pocket.
          </Text>
          <Text style={[font('regular'), styles.lead, wide ? null : { textAlign: 'center' }]}>
            Open Paisa on your smartphone for the complete personal finance experience.
          </Text>

          <View style={[styles.devices, wide ? null : { justifyContent: 'center' }]}>
            <DeviceChip label="iPhone" detail="Safari" font={font} />
            <DeviceChip label="Android" detail="Chrome" font={font} />
          </View>
        </View>

        <View style={styles.qrColumn}>
          <View style={styles.qrCard}>
            <QrCode
              value={WEB_APP_URL}
              size={qrSize}
              color={C.qr}
              background={C.card}
              logo={{ tile: C.accent, glyph: C.onAccent }}
              accessibilityLabel={`QR code for ${WEB_APP_URL}`}
            />
          </View>
          <View style={styles.instruction}>
            <Icon name="scan" size={18} color={C.accentText} />
            <Text style={[font('medium'), styles.instructionText]}>Scan this QR code using your phone camera.</Text>
          </View>
          <Text style={[font('regular'), styles.url]} selectable>
            or visit <Text style={[font('medium'), { color: C.ink }]}>{WEB_APP_HOST}</Text> on your phone
          </Text>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.footerRule} />
        <Text style={[font('regular'), styles.note]}>Paisa is designed for smartphones.</Text>
      </View>
    </View>
  );
}

function DeviceChip({
  label,
  detail,
  font,
}: {
  label: string;
  detail: string;
  font: (weight: 'regular' | 'medium' | 'semibold' | 'bold') => TextStyle;
}) {
  return (
    <View style={styles.chip}>
      <Icon name="smartphone" size={16} color={C.muted} />
      <Text style={[font('medium'), styles.chipLabel]}>{label}</Text>
      <View style={styles.chipDot} />
      <Text style={[font('regular'), styles.chipDetail]}>{detail}</Text>
    </View>
  );
}

/**
 * Quiet finance motifs, all hairline strokes at low opacity: ledger rules, a
 * month's spending line, a budget ring and a few daily bars. Flat, no glow.
 */
function Backdrop({ width, height }: { width: number; height: number }) {
  const rules = [];
  for (let y = 96; y < height; y += 56) rules.push(y);

  // A gentle cumulative-spend curve along the bottom third.
  const baseY = height * 0.86;
  const points = [0, 0.08, 0.05, 0.16, 0.13, 0.24, 0.22, 0.31, 0.38, 0.35, 0.46, 0.52];
  const step = width / (points.length - 1);
  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)} ${(baseY - p * height * 0.32).toFixed(1)}`)
    .join(' ');
  const area = `${line} L${width} ${height} L0 ${height} Z`;

  const ringX = width - 150;
  const ringY = 190;
  const r = 92;
  const circumference = 2 * Math.PI * r;

  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} {...decorativeSvgProps} pointerEvents="none">
      {rules.map((y) => (
        <Line key={y} x1={0} x2={width} y1={y} y2={y} stroke={C.rule} strokeWidth={1} />
      ))}
      <Path d={area} fill={C.accent} fillOpacity={0.035} />
      <Path d={line} stroke={C.accent} strokeOpacity={0.28} strokeWidth={1.5} fill="none" />
      {points.map((p, i) =>
        i % 3 === 2 ? (
          <Circle
            key={i}
            cx={i * step}
            cy={baseY - p * height * 0.32}
            r={3}
            fill={C.ground}
            stroke={C.accent}
            strokeOpacity={0.4}
            strokeWidth={1.5}
          />
        ) : null,
      )}
      {/* Budget ring: 68% spent. Wide layouts only: in a narrow window the
          centred headline runs underneath it. */}
      {width >= 960 ? (
        <>
          <Circle cx={ringX} cy={ringY} r={r} stroke={C.hairline} strokeWidth={10} fill="none" />
          <Circle
            cx={ringX}
            cy={ringY}
            r={r}
            stroke={C.accent}
            strokeOpacity={0.22}
            strokeWidth={10}
            fill="none"
            strokeDasharray={`${circumference * 0.68} ${circumference}`}
            transform={`rotate(-90 ${ringX} ${ringY})`}
          />
        </>
      ) : null}
      {/* Daily bars, bottom right. */}
      {[0.35, 0.6, 0.42, 0.8, 0.5, 0.66, 0.3].map((h, i) => (
        <Line
          key={i}
          x1={width - 260 + i * 22}
          x2={width - 260 + i * 22}
          y1={height - 40}
          y2={height - 40 - h * 90}
          stroke={C.hairline}
          strokeWidth={8}
          strokeLinecap="round"
        />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.ground, overflow: 'hidden' },
  topBar: {
    height: 88,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wordmark: { color: C.ink, fontSize: 22, letterSpacing: -0.4 },
  host: { color: C.faint, fontSize: 14 },
  main: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 1120, paddingHorizontal: 28 },
  mainWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 64, paddingHorizontal: 56 },
  mainNarrow: { alignItems: 'center', justifyContent: 'center', gap: 48, paddingVertical: 32 },
  copy: { gap: 22, flexShrink: 1 },
  eyebrow: { color: C.accentText, fontSize: 13, letterSpacing: 1.6 },
  heading: { color: C.ink, letterSpacing: -1.6 },
  lead: { color: C.muted, fontSize: 19, lineHeight: 29, maxWidth: 480 },
  devices: { flexDirection: 'row', gap: 10, marginTop: 6, flexWrap: 'wrap' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 10,
    backgroundColor: C.chip,
    borderWidth: 1,
    borderColor: C.hairline,
  },
  chipLabel: { color: C.ink, fontSize: 14 },
  chipDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: C.faint },
  chipDetail: { color: C.muted, fontSize: 14 },
  qrColumn: { alignItems: 'center', gap: 18 },
  qrCard: {
    padding: 22,
    borderRadius: 24,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
  },
  instruction: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  instructionText: { color: C.ink, fontSize: 16 },
  url: { color: C.faint, fontSize: 14 },
  footer: { alignItems: 'center', paddingBottom: 28, gap: 16 },
  footerRule: { width: 40, height: 1, backgroundColor: C.hairline },
  note: { color: C.faint, fontSize: 13, letterSpacing: 0.2 },
});
