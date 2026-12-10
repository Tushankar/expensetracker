import { Text as RNText, type StyleProp, type TextStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { Paise } from '@/types/models';
import { RUPEE, formatAmountInput, formatCompactINR, formatINR, groupIndian } from '@/utils/currency';

import { Text } from './Text';

/**
 * `entry` is the amount being typed on the entry sheet; `entryCompact` is the
 * same on a short screen, where every point of height goes to the keypad, and
 * `entryTiny` the same again on the shortest phones still in use.
 */
export type AmountDisplaySize = 'hero' | 'display' | 'entry' | 'entryCompact' | 'entryTiny';

type Scale = {
  /** The figure itself. */
  figure: number;
  /** The rupee mark in front of it. */
  mark: number;
  /** Paise, or the fraction still being typed. */
  minor: number;
  /**
   * Characters that fit at full size on a 360dp phone. Past this the whole
   * figure steps down before `adjustsFontSizeToFit` has to rescue it, so a
   * seven-figure total arrives already at a size that fits rather than flashing
   * large and shrinking.
   */
  comfortable: number;
};

const SCALES: Record<AmountDisplaySize, Scale> = {
  // `comfortable` is the length a figure can run before it steps down. Host
  // Grotesk's figures are wide and tabular, so these sit lower than a narrow
  // face would need.
  hero: { figure: 56, mark: 26, minor: 26, comfortable: 9 },
  display: { figure: 38, mark: 20, minor: 20, comfortable: 7 },
  entry: { figure: 72, mark: 32, minor: 36, comfortable: 7 },
  entryCompact: { figure: 56, mark: 26, minor: 28, comfortable: 8 },
  entryTiny: { figure: 46, mark: 22, minor: 24, comfortable: 8 },
};

/** Floor for the length-based step-down; `adjustsFontSizeToFit` goes further if needed. */
const MIN_STEP = 0.55;

export type AmountDisplayProps = {
  /** Integer paise. Pass this or `raw`, not both. */
  value?: Paise;
  /** The keypad's raw string — "1240", "1240.", "1240.5" — rendered as typed. */
  raw?: string;
  size?: AmountDisplaySize;
  /** Lakh and crore short forms ("₹12.5L"). For a figure in a tight space. */
  compact?: boolean;
  /** Show paise when they are zero. Off drops ".00" but keeps real paise. */
  showPaise?: boolean;
  /** Everything quiet — an amount nobody has typed yet. */
  muted?: boolean;
  /** Replaces the figure with dots, for a hidden balance. */
  masked?: boolean;
  align?: 'left' | 'center' | 'right';
  /**
   * Width in dp the whole figure must fit. The size is capped from an estimate of
   * the figure's width, which holds on the web too, where `adjustsFontSizeToFit`
   * does nothing and a long figure would otherwise be cut off with an ellipsis.
   */
  fit?: number;
  /** Overrides the figure's colour. The mark and paise stay quiet. */
  color?: string;
  accessibilityLabel?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
};

type Parts = { sign: string; whole: string; minor: string | null; suffix: string };

/**
 * A money figure set as a headline: the rupee mark small and quiet, the rupees in
 * the display weight, the paise stepped down beside them.
 *
 * It is one `Text` with nested spans rather than a row of three, so the three
 * sizes share a real typographic baseline and `adjustsFontSizeToFit` can shrink
 * the whole figure as one when a long amount meets a narrow screen. A figure
 * that clips is worse than one that is a size smaller.
 */
export function AmountDisplay({
  value,
  raw,
  size = 'hero',
  compact = false,
  showPaise = true,
  muted = false,
  masked = false,
  align = 'left',
  fit,
  color,
  accessibilityLabel,
  style,
  testID,
}: AmountDisplayProps) {
  const theme = useTheme();
  const scale = SCALES[size];

  const parts = split({ value, raw, compact, showPaise, masked });

  const length =
    parts.sign.length +
    parts.whole.length +
    parts.suffix.length +
    (parts.minor === null ? 0 : parts.minor.length + 1);
  const lengthStep =
    length > scale.comfortable ? Math.max(MIN_STEP, scale.comfortable / length) : 1;
  // Host Grotesk's figures are 0.65em wide; the mark and its gap add about one
  // more figure at the mark's size. Only ever shrinks.
  const estimate = scale.figure * lengthStep * (length * 0.65) + scale.mark * lengthStep * 1.1;
  const step = fit && estimate > fit ? lengthStep * (fit / estimate) : lengthStep;

  const figureSize = Math.round(scale.figure * step);
  const quiet = muted ? theme.colors.textTertiary : theme.colors.textSecondary;
  const figureColor = color ?? (muted ? theme.colors.textTertiary : theme.colors.textPrimary);

  const label =
    accessibilityLabel ??
    (masked
      ? 'Amount hidden'
      : raw !== undefined
        ? `${formatAmountInput(raw)} rupees`
        : formatINR(value ?? 0, { showPaise: parts.minor !== null }));

  return (
    <Text
      testID={testID}
      variant="amountHero"
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.4}
      accessibilityLabel={label}
      style={[
        {
          fontSize: figureSize,
          lineHeight: Math.round(figureSize * 1.16),
          color: figureColor,
          textAlign: align,
        },
        style,
      ]}
    >
      <RNText
        style={{
          fontFamily: theme.fontFamily.regular,
          fontSize: Math.round(scale.mark * step),
          letterSpacing: 0,
          color: quiet,
        }}
      >
        {`${parts.sign}${RUPEE}`}
        {/* A narrow gap after the mark: an ordinary space set small. */}
        <RNText style={{ fontSize: Math.max(6, Math.round(scale.mark * step * 0.4)) }}> </RNText>
      </RNText>
      {parts.whole}
      {parts.suffix ? parts.suffix : null}
      {parts.minor !== null ? (
        <RNText style={{ fontSize: Math.round(scale.minor * step), color: quiet }}>
          {`.${parts.minor}`}
        </RNText>
      ) : null}
    </Text>
  );
}

/**
 * Splits an amount into what each span draws.
 *
 * `raw` comes straight off the keypad and is shown exactly as typed: a trailing
 * point stays visible, and a half-typed ".5" is not padded to ".50" — padding it
 * would show a digit the person has not pressed.
 */
function split({
  value,
  raw,
  compact,
  showPaise,
  masked,
}: {
  value?: Paise;
  raw?: string;
  compact: boolean;
  showPaise: boolean;
  masked: boolean;
}): Parts {
  if (masked) return { sign: '', whole: '••••••', minor: null, suffix: '' };

  if (raw !== undefined) {
    const [whole = '0', fraction] = formatAmountInput(raw).split('.');
    return { sign: '', whole, minor: fraction ?? null, suffix: '' };
  }

  const amount = value ?? 0;
  const sign = amount < 0 ? '−' : '';

  if (compact) {
    // "₹12.5L" → whole "12.5", suffix "L". The mark is drawn separately.
    const short = formatCompactINR(Math.abs(amount)).replace(RUPEE, '');
    const match = /^([\d.,]+)(.*)$/.exec(short);
    return {
      sign,
      whole: match?.[1] ?? short,
      minor: null,
      suffix: match?.[2] ?? '',
    };
  }

  const absolute = Math.abs(amount);
  const paise = absolute % 100;
  const minor = showPaise || paise !== 0 ? String(paise).padStart(2, '0') : null;

  return { sign, whole: groupIndian(Math.floor(absolute / 100)), minor, suffix: '' };
}
