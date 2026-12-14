import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { errorMessage, useResetData } from '@/api';
import { BottomSheet, Button, Icon, Input, Text } from '@/components/ui';
import { useUiStore } from '@/store/uiStore';
import { useTheme } from '@/theme';
import { errorFeedback, successFeedback } from '@/utils/haptics';

export type ResetDataSheetProps = {
  visible: boolean;
  onClose: () => void;
};

/** What has to be typed. Checked here and again on the server. */
const CONFIRM_WORD = 'RESET';

/**
 * Starting over without leaving.
 *
 * Every entry goes and the app returns to how it looked on the first day — a
 * bank account, cash and the default categories — while the sign-in, profile
 * and settings stay. The same two obstacles as closing the account, the password
 * and a typed word, because the result is just as permanent.
 */
export function ResetDataSheet({ visible, onClose }: ResetDataSheetProps) {
  const theme = useTheme();
  const showToast = useUiStore((state) => state.showToast);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();
  const confirmRef = useRef<TextInputInstance>(null);

  const reset = useResetData();

  const ready = password.length > 0 && confirm.trim().toUpperCase() === CONFIRM_WORD;

  async function submit() {
    if (!ready || reset.isPending) return;

    try {
      await reset.mutateAsync(password);
      successFeedback();
      showToast({ message: 'All data reset', detail: 'You are starting fresh', tone: 'success' });
      setPassword('');
      setConfirm('');
      onClose();
    } catch (cause) {
      errorFeedback();
      setError(errorMessage(cause));
    }
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Reset all data?"
      subtitle="This cannot be undone."
      dismissOnBackdropPress={false}
      footer={
        <View style={{ gap: theme.spacing.sm }}>
          {error ? (
            <View
              accessibilityLiveRegion="assertive"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.sm,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                borderRadius: theme.radius.sm,
                backgroundColor: theme.colors.negativeSurface,
              }}
            >
              <Icon name="alertCircle" size={16} color={theme.colors.negative} />
              <Text variant="caption" tone="negative" style={{ flex: 1 }}>
                {error}
              </Text>
            </View>
          ) : null}

          <Button
            label="Reset everything"
            variant="destructive"
            size="lg"
            fullWidth
            disabled={!ready}
            loading={reset.isPending}
            onPress={() => void submit()}
            accessibilityHint={
              ready
                ? 'Deletes all your entries and starts fresh'
                : `Enter your password and type ${CONFIRM_WORD} above to enable this`
            }
          />
          <Button label="Keep my data" variant="secondary" size="md" fullWidth onPress={onClose} />
        </View>
      }
    >
      <View style={{ gap: theme.spacing.lg }}>
        <View
          style={{
            gap: theme.spacing.sm,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.negativeSurface,
          }}
        >
          <Text variant="labelSm" tone="negative">
            This deletes, permanently:
          </Text>
          {[
            'Every expense, income and transfer',
            'Account balances and any accounts you added',
            'Budgets and recurring payments',
            'People and money owed',
            'Receipt photos and your custom categories',
          ].map((line) => (
            <Bullet key={line} text={line} color={theme.colors.negative} />
          ))}
        </View>

        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="labelSm">You keep:</Text>
          {[
            'Your login, name and settings',
            'A fresh Bank Account and Cash, both at ₹0',
            'The default categories',
          ].map((line) => (
            <Bullet key={line} text={line} color={theme.colors.positive} />
          ))}
        </View>

        <Input
          label="Your password"
          placeholder="Enter your password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setError(undefined);
          }}
          secure
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
          submitBehavior="submit"
        />

        <Input
          ref={confirmRef}
          label={`Type ${CONFIRM_WORD} to confirm`}
          placeholder={`${CONFIRM_WORD.toLowerCase()}…`}
          value={confirm}
          onChangeText={(value) => {
            setConfirm(value);
            setError(undefined);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={CONFIRM_WORD.length + 2}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
        />
      </View>
    </BottomSheet>
  );
}

function Bullet({ text, color }: { text: string; color: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
      <View
        style={{ width: 4, height: 4, borderRadius: 2, marginHorizontal: 4, backgroundColor: color }}
      />
      <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}
