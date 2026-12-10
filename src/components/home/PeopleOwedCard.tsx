import { Pressable, View } from 'react-native';

import type { PeopleSummary } from '@/api/types';
import { Card, Icon, SectionHeader, Text, type IconName } from '@/components/ui';
import { useTheme, withAlpha } from '@/theme';
import type { Paise } from '@/types/models';
import { formatINR } from '@/utils/currency';
import { tapFeedback } from '@/utils/haptics';

export type PeopleOwedCardProps = {
  summary: PeopleSummary;
  onPress: () => void;
};

/**
 * Who owes whom, at a glance: two panes — owed to you, and owed by you — and the
 * net underneath.
 *
 * Direction is carried three ways at once — an arrow, the words, and the colour —
 * so it never depends on telling mint from coral. The panes are quiet glass with
 * the colour kept to the glyph, the rim and the figure; full-strength borders
 * round both made the pair louder than the spending card above them.
 */
export function PeopleOwedCard({ summary, onPress }: PeopleOwedCardProps) {
  const theme = useTheme();
  const hasActive = summary.totalOwedToMe > 0 || summary.totalIOwe > 0;
  if (!hasActive) return null;

  const netPositive = summary.netBalance >= 0;

  return (
    <View>
      <SectionHeader title="People & owed" actionLabel="View all" onActionPress={onPress} />
      <Card padding="lg" radius="xl">
        <Pressable
          onPress={() => {
            tapFeedback();
            onPress();
          }}
          accessibilityRole="button"
          accessibilityLabel={`People and money owed. You are owed ${formatINR(
            summary.totalOwedToMe,
          )}. You owe ${formatINR(summary.totalIOwe)}. Net ${netPositive ? 'in your favour' : 'against you'} ${formatINR(
            Math.abs(summary.netBalance),
          )}.`}
          accessibilityHint="Opens people and money owed"
          style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
        >
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <OwedPane
              label="You are owed"
              icon="arrowDownLeft"
              amount={summary.totalOwedToMe}
              color={theme.colors.positive}
            />
            <OwedPane
              label="You owe"
              icon="arrowUpRight"
              amount={summary.totalIOwe}
              color={theme.colors.negative}
            />
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: theme.spacing.md,
              marginTop: theme.spacing.md,
              paddingTop: theme.spacing.md,
              borderTopWidth: theme.layout.hairline,
              borderTopColor: theme.colors.divider,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
              <Icon name="users" size={15} color={theme.colors.textTertiary} strokeWidth={1.9} />
              <Text variant="caption" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
                {`${summary.peopleCount} ${summary.peopleCount === 1 ? 'person' : 'people'} with open balances`}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text
                variant="labelSm"
                tone={netPositive ? 'positive' : 'negative'}
                numberOfLines={1}
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {`Net ${formatINR(summary.netBalance, { signed: true })}`}
              </Text>
              <Icon name="chevronRight" size={14} color={theme.colors.textTertiary} />
            </View>
          </View>
        </Pressable>
      </Card>
    </View>
  );
}

function OwedPane({
  label,
  icon,
  amount,
  color,
}: {
  label: string;
  icon: IconName;
  amount: Paise;
  color: string;
}) {
  const theme = useTheme();

  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        gap: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.surfaceMuted,
        borderWidth: theme.layout.hairline,
        borderColor: withAlpha(color, 0.22),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: withAlpha(color, 0.14),
          }}
        >
          <Icon name={icon} size={14} color={color} strokeWidth={2.2} />
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </Text>
      </View>
      <Text
        variant="amount"
        color={color}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {formatINR(amount)}
      </Text>
    </View>
  );
}
