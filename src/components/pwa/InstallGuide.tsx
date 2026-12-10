import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { LOGO_GLYPH } from '@/components/brand/LogoMark';
import { BottomSheet, Button, decorativeSvgProps, Icon, Text } from '@/components/ui';
import { WEB_APP_HOST } from '@/config/web';
import { getInstallContext, promptInstall } from '@/services/pwa';
import { useInstallStore } from '@/store/installStore';
import { useUiStore } from '@/store/uiStore';
import { useTheme, withAlpha } from '@/theme';

/** Long enough for the first screen to settle before anything slides over it. */
const AUTO_OPEN_DELAY_MS = 2200;

/**
 * "Add Paisa to your Home Screen", for phones using the web app in a browser.
 *
 * - iPhone and iPad: iOS has no install prompt a page can trigger, so this is
 *   honest step-by-step instructions for Safari's share sheet.
 * - Android: when Chrome (or Edge, Samsung Internet) has offered to install,
 *   the button opens that real install dialog. Otherwise, manual steps.
 * - Never shown in an installed (standalone) launch, never in the native apps
 *   (`getInstallContext` returns null for both), and never on the desktop page.
 *
 * Opens by itself once, on a first visit. Closing it counts as dismissing it;
 * Settings → "Add to Home Screen" brings it back.
 */
export function InstallGuide() {
  const theme = useTheme();
  const [context] = useState(getInstallContext);
  const guideOpen = useInstallStore((s) => s.guideOpen);
  const dismissed = useInstallStore((s) => s.dismissed);
  const hydrated = useInstallStore((s) => s.hydrated);
  const installed = useInstallStore((s) => s.installed);
  const canPrompt = useInstallStore((s) => s.canPrompt);
  const restore = useInstallStore((s) => s.restore);
  const closeGuide = useInstallStore((s) => s.closeGuide);
  const markInstalled = useInstallStore((s) => s.markInstalled);
  const showToast = useUiStore((s) => s.showToast);

  useEffect(() => {
    void restore();
  }, [restore]);

  useEffect(() => {
    if (!context || !hydrated || dismissed || installed) return;
    const timer = setTimeout(() => useInstallStore.getState().openGuide(), AUTO_OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [context, hydrated, dismissed, installed]);

  // The browser reports a finished install (the dialog, or its own menu). The
  // baseline is taken once storage is restored, so an install remembered from
  // an earlier visit does not announce itself again.
  const wasInstalled = useRef<boolean | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    if (wasInstalled.current === false && installed) {
      showToast({ message: 'Paisa installed', detail: 'Open it from your home screen' });
    }
    wasInstalled.current = installed;
  }, [installed, hydrated, showToast]);

  if (!context) return null;

  async function install() {
    const outcome = await promptInstall();
    if (outcome === 'accepted') markInstalled();
    // 'dismissed' leaves the sheet open; 'unavailable' re-renders with the
    // manual steps, because `canPrompt` is now false.
  }

  const isIOS = context.platform === 'ios';
  const title = isIOS ? 'Add Paisa to your Home Screen' : 'Install Paisa';

  let body: ReactNode;
  let footer: ReactNode;

  if (installed && !isIOS) {
    body = (
      <Notice icon="checkCircle">
        Paisa is installed. Open it from your home screen or app drawer for the full-screen app.
      </Notice>
    );
    footer = <Button label="Done" variant="secondary" fullWidth onPress={closeGuide} />;
  } else if (isIOS) {
    body = (
      <>
        {!context.inSafari ? (
          <Notice icon="info">
            Open {WEB_APP_HOST} in Safari to add it. Other browsers on iPhone may not offer this.
          </Notice>
        ) : null}
        <Step n={1} art={<ShareArt />} title="Tap the Share icon in Safari">
          The square with an arrow, in the toolbar at the bottom of the screen.
        </Step>
        <Step n={2} art={<AddSquareArt />} title="Select Add to Home Screen">
          Scroll down the list of actions if you don’t see it straight away.
        </Step>
        <Step n={3} art={<PillArt label="Add" />} title="Tap Add">
          Paisa appears on your Home Screen. Open it from there and sign in.
        </Step>
      </>
    );
    footer = <Button label="Got it" variant="secondary" fullWidth onPress={closeGuide} />;
  } else if (canPrompt) {
    body = (
      <View style={{ gap: theme.spacing.md }}>
        <Benefit icon="smartphone">Full screen, without the browser around it</Benefit>
        <Benefit icon="home">On your home screen, one tap away</Benefit>
        <Benefit icon="refresh">Always the latest version, no updates to download</Benefit>
      </View>
    );
    footer = (
      <View style={{ gap: theme.spacing.sm }}>
        <Button label="Install Paisa" variant="brand" fullWidth leftIcon="plus" onPress={() => void install()} />
        <Button label="Not now" variant="ghost" fullWidth onPress={closeGuide} />
      </View>
    );
  } else {
    body = (
      <>
        <Step n={1} art={<MenuArt />} title="Open the browser menu">
          The ⋮ button in Chrome’s top-right corner.
        </Step>
        <Step n={2} art={<AddSquareArt />} title="Tap Install app or Add to Home screen">
          The wording depends on your browser.
        </Step>
        <Step n={3} art={<PillArt label="Install" />} title="Confirm">
          Paisa appears with your other apps and opens full screen.
        </Step>
      </>
    );
    footer = <Button label="Got it" variant="secondary" fullWidth onPress={closeGuide} />;
  }

  return (
    <BottomSheet visible={guideOpen} onClose={closeGuide} title={title} footer={footer}>
      <View style={{ gap: theme.spacing.lg, paddingBottom: theme.spacing.sm }}>
        <HomeScreenArt />
        <Text variant="body" tone="secondary">
          {isIOS
            ? 'Paisa opens full screen from your Home Screen, like any other app. No App Store needed.'
            : 'Paisa installs straight from the browser and opens full screen, like any other app.'}
        </Text>
        {body}
      </View>
    </BottomSheet>
  );
}

// ------------------------------------------------------------------- pieces

function Step({ n, art, title, children }: { n: number; art: ReactNode; title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}
      accessible
      accessibilityLabel={`Step ${n}. ${title}. ${typeof children === 'string' ? children : ''}`}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: theme.radius.lg,
          backgroundColor: theme.colors.surfaceMuted,
          borderWidth: theme.layout.hairline,
          borderColor: theme.colors.border,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {art}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="label" tone="tertiary">
          Step {n}
        </Text>
        <Text variant="h3">{title}</Text>
        <Text variant="bodySm" tone="secondary">
          {children}
        </Text>
      </View>
    </View>
  );
}

function Benefit({ icon, children }: { icon: 'smartphone' | 'home' | 'refresh'; children: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
      <Icon name={icon} size={20} color={theme.colors.brandText} />
      <Text variant="body" style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

function Notice({ icon, children }: { icon: 'info' | 'checkCircle'; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radius.md,
        backgroundColor: withAlpha(theme.colors.brand, 0.1),
      }}
    >
      <Icon name={icon} size={18} color={theme.colors.brandText} />
      <Text variant="bodySm" style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

// ------------------------------------------------------------- illustrations

/** Safari's share glyph: a tray with an arrow leaving it. */
function ShareArt() {
  const { colors } = useTheme();
  return (
    <Svg width={30} height={30} viewBox="0 0 30 30" {...decorativeSvgProps}>
      <G fill="none" stroke={colors.brandText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M10 12H8.5a1.5 1.5 0 0 0-1.5 1.5v11A1.5 1.5 0 0 0 8.5 26h13a1.5 1.5 0 0 0 1.5-1.5v-11a1.5 1.5 0 0 0-1.5-1.5H20" />
        <Path d="M15 4v14" />
        <Path d="M10.5 8.5 15 4l4.5 4.5" />
      </G>
    </Svg>
  );
}

/** "Add to Home Screen": a rounded square with a plus. */
function AddSquareArt() {
  const { colors } = useTheme();
  return (
    <Svg width={30} height={30} viewBox="0 0 30 30" {...decorativeSvgProps}>
      <G fill="none" stroke={colors.brandText} strokeWidth={2} strokeLinecap="round">
        <Rect x={5} y={5} width={20} height={20} rx={5} />
        <Path d="M15 10v10M10 15h10" />
      </G>
    </Svg>
  );
}

/** Chrome's overflow menu. */
function MenuArt() {
  const { colors } = useTheme();
  return (
    <Svg width={30} height={30} viewBox="0 0 30 30" {...decorativeSvgProps}>
      {[8, 15, 22].map((cy) => (
        <Circle key={cy} cx={15} cy={cy} r={2.2} fill={colors.brandText} />
      ))}
    </Svg>
  );
}

/** The confirming button, as a pill with its label. */
function PillArt({ label }: { label: string }) {
  const theme = useTheme();
  const width = label.length > 3 ? 44 : 36;
  return (
    <Svg width={width} height={22} viewBox={`0 0 ${width} 22`} {...decorativeSvgProps}>
      <Rect width={width} height={22} rx={11} fill={theme.colors.brand} />
      <SvgText
        x={width / 2}
        y={15}
        fontSize={label.length > 3 ? 10 : 11}
        fontFamily={theme.fontFamily.semibold}
        fill={theme.colors.textOnAccent}
        textAnchor="middle"
      >
        {label}
      </SvgText>
    </Svg>
  );
}

/**
 * A home screen with Paisa on it: a row of quiet app tiles and the Paisa tile
 * in its place, the outcome the steps below lead to.
 */
function HomeScreenArt() {
  const theme = useTheme();
  const tile = withAlpha(theme.colors.textPrimary, theme.mode === 'dark' ? 0.08 : 0.07);
  const frame = withAlpha(theme.colors.textPrimary, 0.14);
  const W = 260;
  const H = 112;
  const size = 40;
  const gap = 16;
  const cols = 4;
  const x0 = (W - (cols * size + (cols - 1) * gap)) / 2;

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} {...decorativeSvgProps}>
        {/* The top of a phone, cut off by the sheet. */}
        <Path
          d={`M20 ${H}V22a18 18 0 0 1 18-18h${W - 76}a18 18 0 0 1 18 18v${H - 22}`}
          fill="none"
          stroke={frame}
          strokeWidth={1.5}
        />
        <Rect x={W / 2 - 22} y={12} width={44} height={10} rx={5} fill={frame} />
        {[0, 1].map((row) =>
          Array.from({ length: cols }, (_, col) => {
            const x = x0 + col * (size + gap);
            const y = 38 + row * (size + 16);
            if (row === 0 && col === 2) {
              return (
                <G key={`${row}-${col}`}>
                  <Rect x={x} y={y} width={size} height={size} rx={10} fill={theme.colors.brand} />
                  <G
                    transform={`translate(${x} ${y}) scale(${size / 64})`}
                    fill="none"
                    stroke={theme.colors.textOnAccent}
                    strokeWidth={6}
                  >
                    {LOGO_GLYPH.map((d) => (
                      <Path key={d} d={d} />
                    ))}
                  </G>
                </G>
              );
            }
            return <Rect key={`${row}-${col}`} x={x} y={y} width={size} height={size} rx={10} fill={tile} />;
          }),
        )}
      </Svg>
    </View>
  );
}
