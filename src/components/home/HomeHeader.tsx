import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { BudgetProgress } from '@/api/types';
import { BrandShape, FadeUp, TurningTile, useTween } from '@/components/brand/motion';
import { AnimatedAmount, Icon } from '@/components/ui';
import { useTheme, withAlpha } from '@/theme';
import type { Paise } from '@/types/models';
import { formatINR, percentChange } from '@/utils/currency';
import { greetingFor } from '@/utils/date';
import { tapFeedback } from '@/utils/haptics';

/** How far the quick-action card below rides up over the slab, in dp. */
export const HOME_HEADER_OVERLAP = 46;

export type HomeHeaderProps = {
  topInset: number;
  firstName: string;
  initials: string;
  unreadCount?: number;
  onProfilePress: () => void;
  onNotificationsPress: () => void;
  onSearchPress: () => void;
  /** The spending figure, budget and so on: `SpendingSlab`, or a loading/error state. */
  children: ReactNode;
};

/**
 * The top of Home: a slab of brand green with rounded lower corners, the same
 * one sign-in and the intro use. It carries the person, search and alerts, and
 * the month's spending in one large figure. The quick actions sit on a card that
 * overlaps its lower edge.
 */
export function HomeHeader({
  topInset,
  firstName,
  initials,
  unreadCount = 0,
  onProfilePress,
  onNotificationsPress,
  onSearchPress,
  children,
}: HomeHeaderProps) {
  const theme = useTheme();
  const ink = theme.colors.textOnAccent;
  const tone = withAlpha(ink, 0.16);
  const inkText = theme.mode === 'dark' ? theme.colors.brandText : theme.colors.brand;

  return (
    <View
      style={[
        styles.slab,
        {
          backgroundColor: theme.colors.brand,
          paddingTop: topInset + 12,
          paddingBottom: HOME_HEADER_OVERLAP + 28,
        },
      ]}
    >
      <View
        style={[styles.shape, { top: topInset + 96 }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <TurningTile delay={300} turnDelay={1800} size={168}>
          <BrandShape name="pie" size={168} color={tone} />
        </TurningTile>
      </View>

      <View style={styles.topRow}>
        <Pressable
          onPress={onProfilePress}
          accessibilityRole="button"
          accessibilityLabel={`Profile, ${firstName}`}
          accessibilityHint="Opens settings"
          hitSlop={4}
          style={({ pressed }) => [
            styles.avatar,
            { backgroundColor: ink, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <RNText
            style={{
              color: inkText,
              fontFamily: theme.fontFamily.semibold,
              fontSize: 15,
            }}
            maxFontSizeMultiplier={1.1}
          >
            {initials}
          </RNText>
        </Pressable>
        <View style={styles.hello} accessible accessibilityRole="header">
          <RNText
            numberOfLines={1}
            style={{
              color: withAlpha(ink, 0.78),
              fontFamily: theme.fontFamily.regular,
              fontSize: 13,
            }}
          >
            {greetingFor()}
          </RNText>
          <RNText
            numberOfLines={1}
            style={{
              color: ink,
              fontFamily: theme.fontFamily.semibold,
              fontSize: 18,
              letterSpacing: -0.2,
            }}
          >
            {firstName}
          </RNText>
        </View>
        <RoundButton icon="search" label="Search transactions" onPress={onSearchPress} />
        <View>
          <RoundButton
            icon="bell"
            label={unreadCount > 0 ? `Alerts, ${unreadCount} unread` : 'Alerts'}
            onPress={onNotificationsPress}
          />
          {unreadCount > 0 ? (
            <View style={[styles.badge, { backgroundColor: ink, borderColor: theme.colors.brand }]}>
              <RNText
                style={{
                  color: inkText,
                  fontFamily: theme.fontFamily.semibold,
                  fontSize: 10,
                  lineHeight: 12,
                }}
                maxFontSizeMultiplier={1.1}
              >
                {unreadCount > 9 ? '9+' : String(unreadCount)}
              </RNText>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.body}>{children}</View>
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
}: {
  icon: 'search' | 'bell';
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        {
          backgroundColor: withAlpha(theme.colors.textOnAccent, pressed ? 0.26 : 0.16),
        },
      ]}
    >
      <Icon name={icon} size={20} color={theme.colors.textOnAccent} strokeWidth={2} />
    </Pressable>
  );
}

export type SpendingSlabProps = {
  spent: Paise;
  previousSpent: Paise;
  /** "Spent in September", "Spent this week". Doubles as the period control. */
  headline: string;
  comparisonLabel: string;
  /**
   * A quieter second figure under the big one — "₹12,400 this month" while the
   * headline is today's — so the wider picture is never a tap away.
   */
  context?: { amount: Paise; label: string } | null;
  onPeriodPress: () => void;
  budget: BudgetProgress | null;
  budgetMonth?: string;
  daysLeft: number | null;
  onBudgetPress: () => void;
};

/**
 * The month on the green: the period pill, the figure, the change against the
 * period before and the budget rail. Every number is the server's, the same
 * ones the Budgets tab shows.
 */
export function SpendingSlab({
  spent,
  previousSpent,
  headline,
  comparisonLabel,
  context,
  onPeriodPress,
  budget,
  budgetMonth,
  daysLeft,
  onBudgetPress,
}: SpendingSlabProps) {
  const theme = useTheme();
  const ink = theme.colors.textOnAccent;
  const inkText = theme.mode === 'dark' ? theme.colors.brandText : theme.colors.brand;
  const muted = withAlpha(ink, 0.78);

  const delta = percentChange(spent, previousSpent);
  const under = (delta ?? 0) <= 0;
  const deltaText =
    delta === null
      ? null
      : Math.round(Math.abs(delta)) === 0
        ? `Level with ${comparisonLabel}`
        : `${Math.round(Math.abs(delta))}% ${under ? 'under' : 'over'} ${comparisonLabel}`;

  return (
    <View>
      <Pressable
        onPress={() => {
          tapFeedback();
          onPeriodPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${headline}. Change period`}
        accessibilityHint="Opens the period picker"
        hitSlop={8}
        style={({ pressed }) => [
          styles.pill,
          { backgroundColor: withAlpha(ink, pressed ? 0.26 : 0.16) },
        ]}
      >
        <RNText
          style={{
            color: ink,
            fontFamily: theme.fontFamily.medium,
            fontSize: 14,
          }}
          numberOfLines={1}
        >
          {headline}
        </RNText>
        <Icon name="chevronDown" size={14} color={ink} strokeWidth={2.4} />
      </Pressable>

      <FadeUp delay={120} style={{ marginTop: 14 }}>
        <AnimatedAmount
          value={spent}
          color={ink}
          accessibilityLabel={`${headline}, ${formatINR(spent, { showPaise: true })}`}
          style={{
            fontFamily: theme.fontFamily.regular,
            fontSize: 60,
            lineHeight: 68,
            letterSpacing: -2.4,
          }}
        />
      </FadeUp>

      {context ? (
        <FadeUp delay={190} style={{ marginTop: 2 }}>
          <RNText
            numberOfLines={1}
            accessibilityLabel={`${formatINR(context.amount, { showPaise: true })} ${context.label}`}
            style={{ fontSize: 15 }}
          >
            <RNText style={{ color: ink, fontFamily: theme.fontFamily.semibold }}>
              {formatINR(context.amount)}
            </RNText>
            <RNText style={{ color: muted, fontFamily: theme.fontFamily.regular }}>
              {` ${context.label}`}
            </RNText>
          </RNText>
        </FadeUp>
      ) : null}

      {deltaText ? (
        <FadeUp delay={260} style={styles.deltaWrap}>
          <View
            style={[styles.delta, { backgroundColor: ink }]}
            accessible
            accessibilityLabel={deltaText}
          >
            <Icon
              name={under ? 'trendingDown' : 'trendingUp'}
              size={13}
              color={inkText}
              strokeWidth={2.4}
            />
            <RNText
              style={{
                color: inkText,
                fontFamily: theme.fontFamily.medium,
                fontSize: 13,
              }}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {deltaText}
            </RNText>
          </View>
        </FadeUp>
      ) : null}

      <FadeUp delay={360} distance={0} style={{ marginTop: 22 }}>
        {budget ? (
          <BudgetRail
            budget={budget}
            budgetMonth={budgetMonth}
            daysLeft={daysLeft}
            onPress={onBudgetPress}
          />
        ) : (
          <Pressable
            onPress={() => {
              tapFeedback();
              onBudgetPress();
            }}
            accessibilityRole="button"
            accessibilityLabel="No monthly budget set. Set one"
            accessibilityHint="Opens budgets"
            style={({ pressed }) => [
              styles.noBudget,
              { backgroundColor: withAlpha(ink, pressed ? 0.26 : 0.16) },
            ]}
          >
            <Icon name="gauge" size={16} color={ink} strokeWidth={2} />
            <RNText
              numberOfLines={1}
              style={{
                flex: 1,
                color: muted,
                fontFamily: theme.fontFamily.regular,
                fontSize: 14,
              }}
            >
              {`No budget for ${budgetMonth ?? 'this month'} yet`}
            </RNText>
            <RNText
              style={{
                color: ink,
                fontFamily: theme.fontFamily.semibold,
                fontSize: 14,
              }}
            >
              Set one
            </RNText>
          </Pressable>
        )}
      </FadeUp>
    </View>
  );
}

function BudgetRail({
  budget,
  budgetMonth,
  daysLeft,
  onPress,
}: {
  budget: BudgetProgress;
  budgetMonth?: string;
  daysLeft: number | null;
  onPress: () => void;
}) {
  const theme = useTheme();
  const ink = theme.colors.textOnAccent;
  const muted = withAlpha(ink, 0.78);
  const share = budget.amount > 0 ? Math.min(1, budget.spent / budget.amount) : 0;
  const fill = useTween(share, 900);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  const over = budget.overBy > 0;
  const scope = budgetMonth ? `${budgetMonth} budget` : 'budget';
  const lead = over ? `${formatINR(budget.overBy)} over` : `${formatINR(budget.remaining)} left`;
  const days = daysLeft !== null ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go` : null;
  const percent = Math.round(budget.percent);

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${percent} percent of ${formatINR(budget.amount)} ${scope} used, ${lead}${days ? `, ${days}` : ''}`}
      accessibilityHint="Opens budgets"
      hitSlop={6}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <View style={styles.railText}>
        <RNText numberOfLines={1} style={{ flexShrink: 1, fontSize: 14 }}>
          <RNText style={{ color: ink, fontFamily: theme.fontFamily.semibold }}>{lead}</RNText>
          <RNText style={{ color: muted, fontFamily: theme.fontFamily.regular }}>
            {` of ${formatINR(budget.amount)}`}
          </RNText>
        </RNText>
        {days ? (
          <RNText
            style={{
              color: muted,
              fontFamily: theme.fontFamily.regular,
              fontSize: 14,
            }}
            numberOfLines={1}
          >
            {days}
          </RNText>
        ) : null}
      </View>
      <View style={[styles.track, { backgroundColor: withAlpha(ink, 0.16) }]}>
        <Animated.View
          style={[styles.fill, { backgroundColor: over ? theme.colors.negative : ink }, fillStyle]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slab: {
    paddingHorizontal: 24,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    overflow: 'hidden',
  },
  shape: { position: 'absolute', right: -58 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hello: { flex: 1, minWidth: 0, marginLeft: 2 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { marginTop: 28 },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingLeft: 14,
    paddingRight: 12,
    borderRadius: 17,
    maxWidth: '100%',
  },
  deltaWrap: { marginTop: 10, alignSelf: 'flex-start', maxWidth: '100%' },
  delta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingLeft: 10,
    paddingRight: 12,
    borderRadius: 15,
  },
  noBudget: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  railText: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  track: { marginTop: 10, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
});
