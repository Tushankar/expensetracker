import { useEffect, useState } from 'react';
import { View } from 'react-native';

import {
  errorMessage,
  isApiError,
  useDisableTwoFactor,
  useEnableTwoFactor,
  useResendCode,
  useStartTwoFactor,
  type VerificationChallenge,
} from '@/api';
import { VerifyCodeView } from '@/components/auth/VerifyCodeView';
import { BottomSheet, Button, Icon, Input, LoadingState, Text } from '@/components/ui';
import { useUiStore } from '@/store/uiStore';
import { useTheme } from '@/theme';
import { errorFeedback, successFeedback } from '@/utils/haptics';

export type TwoFactorSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** What the toggle is asking for: turn it on, or turn it off. */
  mode: 'enable' | 'disable';
};

/**
 * Turns two-step verification on or off.
 *
 * On: a code goes to the account's email first and must come back. That proves
 * the inbox works before every future sign-in depends on it. A typo in an
 * address that was never checked would otherwise lock the account.
 *
 * Off: the password, so a phone left unlocked is not enough to remove it.
 *
 * The caller passes a `key` that changes on each open, which resets everything
 * here, including the request for a fresh code.
 */
export function TwoFactorSheet({ visible, onClose, mode }: TwoFactorSheetProps) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={mode === 'enable' ? 'Turn on two-step verification' : 'Turn off two-step verification'}
      subtitle={
        mode === 'enable'
          ? 'A code by email at every sign-in, after your password'
          : 'Sign-in will need only your password again'
      }
    >
      {mode === 'enable' ? <EnableBody visible={visible} onClose={onClose} /> : <DisableBody onClose={onClose} />}
      <View style={{ height: 16 }} />
    </BottomSheet>
  );
}

function EnableBody({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const start = useStartTwoFactor();
  const enable = useEnableTwoFactor();
  const resend = useResendCode();
  const showToast = useUiStore((state) => state.showToast);

  const [challenge, setChallenge] = useState<VerificationChallenge | null>(null);
  const [startError, setStartError] = useState<string>();

  async function requestCode() {
    setStartError(undefined);
    try {
      const { verification } = await start.mutateAsync();
      setChallenge(verification);
    } catch (error) {
      errorFeedback();
      setStartError(errorMessage(error));
    }
  }

  // The code is sent when the sheet opens, not when the toggle is tapped, so a
  // sheet dismissed straight away has at most sent one email.
  // State is only set from the request's callbacks. A development double-mount
  // asks twice inside the resend cooldown, which the server answers with the
  // same code under a new id, so it still sends one email.
  useEffect(() => {
    if (!visible) return;
    let live = true;
    start.mutateAsync().then(
      ({ verification }) => {
        if (live) setChallenge(verification);
      },
      (error: unknown) => {
        if (!live) return;
        errorFeedback();
        setStartError(errorMessage(error));
      },
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!challenge) {
    if (startError) {
      return (
        <View style={{ gap: theme.spacing.lg }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.sm,
              padding: theme.spacing.md,
              borderRadius: theme.radius.md,
              backgroundColor: theme.colors.negativeSurface,
            }}
          >
            <Icon name="alertCircle" size={17} color={theme.colors.negative} />
            <Text variant="caption" tone="negative" style={{ flex: 1 }}>
              {startError}
            </Text>
          </View>
          <Button
            label="Try again"
            onPress={() => void requestCode()}
            variant="brand"
            size="lg"
            fullWidth
            loading={start.isPending}
          />
        </View>
      );
    }
    return <LoadingState label="Sending a code to your email" fill={false} style={{ paddingVertical: 48 }} />;
  }

  return (
    <VerifyCodeView
      variant="sheet"
      challenge={challenge}
      onSubmit={async (code) => {
        await enable.mutateAsync({ challengeId: challenge.challengeId, code });
        showToast({
          message: 'Two-step verification is on',
          detail: 'Every sign-in will ask for a code from your email',
          tone: 'success',
        });
        // A beat to see the cells turn green before the sheet leaves.
        setTimeout(onClose, 500);
      }}
      onResend={async () => {
        const { verification } = await resend.mutateAsync(challenge.challengeId);
        setChallenge(verification);
        return verification;
      }}
    />
  );
}

function DisableBody({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const disable = useDisableTwoFactor();
  const showToast = useUiStore((state) => state.showToast);

  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();

  async function handleDisable() {
    setError(undefined);
    if (password.length === 0) {
      setError('Enter your password');
      return;
    }
    try {
      await disable.mutateAsync(password);
      successFeedback();
      showToast({
        message: 'Two-step verification is off',
        detail: 'Sign-in needs only your password',
        tone: 'neutral',
      });
      onClose();
    } catch (cause) {
      errorFeedback();
      setError(isApiError(cause) ? (cause.issueFor('password') ?? cause.message) : errorMessage(cause));
    }
  }

  return (
    <View style={{ gap: theme.spacing.xl }}>
      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing.sm,
          padding: theme.spacing.md,
          borderRadius: theme.radius.md,
          backgroundColor: theme.colors.warningSurface,
        }}
      >
        <Icon name="alertTriangle" size={17} color={theme.colors.warning} />
        <Text variant="caption" color={theme.colors.warning} style={{ flex: 1 }}>
          Anyone who learns your password will be able to sign in without access to your email.
        </Text>
      </View>
      <Input
        label="Password"
        placeholder="Your password"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          if (error) setError(undefined);
        }}
        error={error}
        leftIcon="lock"
        secure
        autoFocus
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={() => void handleDisable()}
      />
      <Button
        label="Turn off"
        onPress={() => void handleDisable()}
        variant="destructive"
        size="lg"
        fullWidth
        loading={disable.isPending}
      />
    </View>
  );
}
