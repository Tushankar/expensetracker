import { useEffect } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type TextStyle } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { LOGO_GLYPH } from '@/components/brand/LogoMark';
import { decorativeSvgProps } from '@/components/ui';
import { DEVELOPER_EMAIL, DEVELOPER_NAME } from '@/config/credits';
import { WEB_APP_HOST, WEB_APP_URL } from '@/config/web';
import { setBrowserThemeColor } from '@/services/pwa';
import { useTheme } from '@/theme';

import { QrCode } from './QrCode';

/**
 * Fixed colours, independent of the app's light/dark theme: this page is the
 * same for everyone, like a printed card. Solid Ledger green on one half, a
 * quiet off-white on the other, graphite ink. No glows, gradients or
 * decorative charts (see the brand notes).
 */
const C = {
  green: '#34A97D',
  paper: '#F7F8F6',
  white: '#FFFFFF',
  ink: '#0E1013',
  body: '#2B3136',
  muted: '#5B636B',
  hairline: '#E2E5E1',
  greenText: '#1F7A57',
} as const;

const IPHONE_STEPS = ['Tap the Share icon', 'Choose Add to Home Screen', 'Tap Add'] as const;
const ANDROID_STEPS = ['Tap Install Paisa', 'Confirm Install', 'Open it from your home screen'] as const;

/**
 * What a desktop or laptop browser gets instead of the app.
 *
 * Paisa is built for a phone (one-handed entry, the camera for bills, the home
 * screen), so a desktop visit is pointed at the phone rather than shown a
 * stretched mobile UI. The QR code is generated from `WEB_APP_URL` on every
 * render, so it always opens whatever the build is configured to serve.
 *
 * Wide windows: two halves side by side. Narrow windows: the green half on
 * top, the QR half below. Either way the page scrolls when the window is too
 * short for it (the app shell itself never scrolls, so this has to).
 */
export function DesktopLanding() {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const wide = width >= 960;
  const pad = wide ? 64 : 32;

  useEffect(() => {
    setBrowserThemeColor(C.green);
    if (typeof document !== 'undefined') {
      document.title = 'Paisa · Open it on your phone';
      document.documentElement.style.backgroundColor = C.paper;
    }
  }, []);

  const font = (weight: 'regular' | 'medium' | 'semibold' | 'bold'): TextStyle => ({
    fontFamily: theme.fontFamily[weight],
  });

  const half = [
    styles.half,
    wide ? { flexBasis: 0, flexGrow: 1 } : null,
    { paddingHorizontal: pad, paddingVertical: wide ? 48 : 40 },
  ];

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={{ flexGrow: 1, minHeight: height, flexDirection: wide ? 'row' : 'column' }}
    >
      {/* Green half: brand, the message, the note. */}
      <View style={[half, { backgroundColor: C.green, gap: wide ? 48 : 40 }]}>
        <View style={styles.brand}>
          <Svg width={38} height={38} viewBox="0 0 64 64" {...decorativeSvgProps}>
            <Rect width={64} height={64} rx={15} fill={C.ink} />
            <G fill="none" stroke={C.white} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
              {LOGO_GLYPH.map((d) => (
                <Path key={d} d={d} />
              ))}
            </G>
          </Svg>
          <Text style={[font('bold'), styles.wordmark]}>Paisa</Text>
        </View>

        <View style={styles.message}>
          <Text
            accessibilityRole="header"
            aria-level={1}
            style={[font('bold'), styles.heading, wide ? styles.headingWide : styles.headingNarrow]}
          >
            Your finances belong in your pocket.
          </Text>
          <Text style={[font('regular'), styles.lead]}>
            Open Paisa on your smartphone for the complete personal finance experience.
          </Text>
        </View>

        <Text style={[font('medium'), styles.note]}>Paisa is designed for smartphones.</Text>
      </View>

      {/* Light half: the QR, how to install, the credit. */}
      <View style={[half, { backgroundColor: C.paper, gap: 40 }]}>
        {wide ? (
          <Text style={[font('regular'), styles.host, { alignSelf: 'flex-end' }]}>{WEB_APP_HOST}</Text>
        ) : null}

        <View style={styles.scan}>
          <View style={[styles.qrRow, wide ? null : { flexDirection: 'column', alignItems: 'flex-start' }]}>
            <View style={styles.qrCard}>
              <QrCode
                value={WEB_APP_URL}
                size={176}
                color={C.ink}
                background={C.white}
                logo={{ tile: C.green, glyph: C.white }}
                accessibilityLabel={`QR code that opens ${WEB_APP_HOST}`}
              />
            </View>
            <View style={styles.scanText}>
              <Text accessibilityRole="header" aria-level={2} style={[font('bold'), styles.scanHeading]}>
                Scan this QR code using your phone camera.
              </Text>
              <Text style={[font('regular'), styles.host]} selectable>
                Or type {WEB_APP_HOST} on your phone.
              </Text>
            </View>
          </View>

          <View style={[styles.platforms, wide ? null : { flexDirection: 'column', gap: 28 }]}>
            <Steps title="iPhone · Safari" steps={IPHONE_STEPS} font={font} />
            <Steps title="Android · Chrome" steps={ANDROID_STEPS} font={font} />
          </View>
        </View>

        <View style={styles.credit}>
          <Text style={[font('regular'), styles.creditText]}>Designed & developed by {DEVELOPER_NAME} · </Text>
          <Pressable
            onPress={() => void Linking.openURL(`mailto:${DEVELOPER_EMAIL}`).catch(() => {})}
            accessibilityRole="link"
            accessibilityLabel={`Email the developer at ${DEVELOPER_EMAIL}`}
          >
            <Text style={[font('medium'), styles.creditText, styles.creditLink]}>{DEVELOPER_EMAIL}</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

function Steps({
  title,
  steps,
  font,
}: {
  title: string;
  steps: readonly string[];
  font: (weight: 'regular' | 'medium' | 'semibold' | 'bold') => TextStyle;
}) {
  return (
    <View style={styles.stepsColumn}>
      <Text style={[font('semibold'), styles.stepsTitle]}>{title.toUpperCase()}</Text>
      <View style={styles.stepList} accessibilityRole="list">
        {steps.map((step, i) => (
          <View key={step} style={styles.step} accessibilityRole="listitem">
            <Text style={[font('medium'), styles.stepNumber]}>{i + 1}.</Text>
            <Text style={[font('regular'), styles.stepText]}>{step}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.paper },
  half: { flexShrink: 0, justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wordmark: { color: C.ink, fontSize: 23, letterSpacing: -0.5 },
  message: { gap: 28, maxWidth: 540 },
  heading: { color: C.ink },
  headingWide: { fontSize: 72, lineHeight: 72, letterSpacing: -2.9 },
  headingNarrow: { fontSize: 48, lineHeight: 50, letterSpacing: -1.9 },
  lead: { color: C.ink, fontSize: 20, lineHeight: 30, maxWidth: 440 },
  note: { color: C.ink, fontSize: 15 },
  host: { color: C.muted, fontSize: 15, lineHeight: 22 },
  scan: { gap: 32, maxWidth: 520, width: '100%' },
  qrRow: { flexDirection: 'row', alignItems: 'center', gap: 28 },
  qrCard: {
    padding: 11,
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.hairline,
  },
  scanText: { flex: 1, gap: 10, minWidth: 220 },
  scanHeading: { color: C.ink, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  platforms: {
    flexDirection: 'row',
    gap: 32,
    paddingTop: 28,
    borderTopWidth: 1,
    borderTopColor: C.hairline,
  },
  stepsColumn: { flex: 1, gap: 12 },
  stepsTitle: { color: C.greenText, fontSize: 13, letterSpacing: 1 },
  stepList: { gap: 8 },
  step: { flexDirection: 'row', gap: 8 },
  stepNumber: { color: C.muted, fontSize: 15, lineHeight: 22, minWidth: 16 },
  stepText: { color: C.body, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  credit: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  creditText: { color: C.muted, fontSize: 14, lineHeight: 22 },
  creditLink: { color: C.greenText },
});
