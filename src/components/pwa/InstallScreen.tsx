import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { LOGO_GLYPH, LogoMark } from '@/components/brand/LogoMark';
import { Button, decorativeSvgProps, Icon, Text } from '@/components/ui';
import { DEVELOPER_EMAIL, DEVELOPER_NAME } from '@/config/credits';
import { WEB_APP_HOST } from '@/config/web';
import { getInstallContext, promptInstall } from '@/services/pwa';
import { useInstallStore } from '@/store/installStore';
import { useTheme, withAlpha } from '@/theme';

/**
 * What a phone or tablet gets in a browser tab: how to install Paisa, and
 * nothing else. Paisa is an app, so signing in and everything after it happen
 * only in the installed copy, launched from the home screen.
 *
 * - iPhone and iPad: iOS has no install prompt a page can trigger, so this is
 *   honest step-by-step instructions for Safari's share sheet.
 * - Android: when Chrome (or Edge, Samsung Internet) has offered to install,
 *   the button opens that real install dialog. Otherwise, the menu steps.
 */
export function InstallScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [context] = useState(getInstallContext);
  const installed = useInstallStore((s) => s.installed);
  const canPrompt = useInstallStore((s) => s.canPrompt);
  const restore = useInstallStore((s) => s.restore);
  const markInstalled = useInstallStore((s) => s.markInstalled);

  useEffect(() => {
    void restore();
    if (typeof document !== 'undefined') document.title = 'Install Paisa';
  }, [restore]);

  const isIOS = context?.platform !== 'android';

  async function install() {
    const outcome = await promptInstall();
    if (outcome === 'accepted') markInstalled();
    // 'dismissed' keeps the button; 'unavailable' re-renders with the menu
    // steps, because `canPrompt` is now false.
  }

  let body: ReactNode;
  if (isIOS) {
    body = (
      <>
        {context && !context.inSafari ? (
          <Notice icon="info">Open {WEB_APP_HOST} in Safari to add it. Other browsers on iPhone may not offer this.</Notice>
        ) : null}
        <Step n={1} art={<ShareArt />} title="Tap the Share icon in Safari">
          The square with an arrow, in the toolbar at the bottom of the screen.
        </Step>
        <Step n={2} art={<AddSquareArt />} title="Select Add to Home Screen">
          Scroll down the list of actions if you don’t see it straight away.
        </Step>
        <Step n={3} art={<PillArt label="Add" />} title="Tap Add">
          Then open Paisa from your Home Screen and sign in there.
        </Step>
      </>
    );
  } else if (installed) {
    body = (
      <Notice icon="checkCircle">
        Paisa is installed. Open it from your home screen or app drawer and sign in there.
      </Notice>
    );
  } else if (canPrompt) {
    body = (
      <View style={{ gap: theme.spacing.sm }}>
        <Button label="Install Paisa" variant="brand" fullWidth leftIcon="plus" onPress={() => void install()} />
        <Text variant="bodySm" tone="tertiary" align="center">
          Your browser asks you to confirm. Then open Paisa from your home screen.
        </Text>
      </View>
    );
  } else {
    body = (
      <>
        <Step n={1} art={<MenuArt />} title="Open the browser menu">
          The ⋮ button in Chrome’s top-right corner.
        </Step>
        <Step n={2} art={<AddSquareArt />} title="Tap Install app or Add to Home screen">
          The wording depends on your browser. Not there? Open {WEB_APP_HOST} in Chrome.
        </Step>
        <Step n={3} art={<PillArt label="Install" />} title="Confirm">
          Then open Paisa from your home screen and sign in there.
        </Step>
      </>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        flexGrow: 1,
        width: '100%',
        maxWidth: 480,
        alignSelf: 'center',
        paddingTop: insets.top + theme.spacing.xxl,
        paddingBottom: Math.max(insets.bottom, theme.spacing.lg) + theme.spacing.lg,
        paddingHorizontal: theme.spacing.xl,
        gap: theme.spacing.xl,
      }}
    >
      <View style={{ alignItems: 'center', gap: theme.spacing.lg }}>
        <LogoMark size={64} />
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="titleDisplay" align="center" accessibilityRole="header">
            {isIOS ? 'Add Paisa to your Home Screen' : 'Install Paisa'}
          </Text>
          <Text variant="bodyLg" tone="secondary" align="center">
            Paisa is an app, not a website. Install it on this phone, then sign in from your home screen.
          </Text>
        </View>
      </View>

      <HomeScreenArt />

      <View style={{ gap: theme.spacing.lg }}>{body}</View>

      <View style={{ flexGrow: 1 }} />

      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text variant="caption" tone="tertiary" align="center">
          Designed & developed by {DEVELOPER_NAME}
        </Text>
        <Pressable
          onPress={() => void Linking.openURL(`mailto:${DEVELOPER_EMAIL}`).catch(() => {})}
          accessibilityRole="link"
          accessibilityLabel={`Email the developer at ${DEVELOPER_EMAIL}`}
          hitSlop={8}
        >
          <Text variant="caption" tone="secondary" align="center">
            {DEVELOPER_EMAIL}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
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
        {/* The top of a phone. */}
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
