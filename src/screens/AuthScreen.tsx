import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Pressable,
  ScrollView,
  View,
  type TextInputInstance,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  errorMessage,
  isApiError,
  needsVerification,
  useLogin,
  useRegister,
  useResendCode,
  useVerifyCode,
  type VerificationChallenge,
} from '@/api';
import { VerifyCodeView } from '@/components/auth/VerifyCodeView';
import { LogoMark } from '@/components/brand/LogoMark';
import {
  AmbientField,
  Button,
  Collapse,
  Icon,
  Input,
  Rise,
  SegmentedControl,
  Text,
  webMotion,
  type SegmentOption,
} from '@/components/ui';
import { DEVELOPER_EMAIL, DEVELOPER_NAME } from '@/config/credits';
import { useWebKeyboardInset } from '@/utils/useWebKeyboardInset';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme';
import { errorFeedback, successFeedback } from '@/utils/haptics';

type Mode = 'signIn' | 'signUp';

const MODES: readonly SegmentOption<Mode>[] = [
  { value: 'signIn', label: 'Sign in' },
  { value: 'signUp', label: 'Create account' },
];

/**
 * The sign-in / register screen.
 *
 * One screen with a segmented control rather than two routes: the fields overlap
 * almost entirely, and someone who taps "sign in" and discovers they never
 * registered should not have to go back and start over.
 *
 * Field-level errors come from the server's `issues` array, so "Use at least 8
 * characters" appears under the password rather than in a banner at the top that
 * makes you hunt for which input it meant.
 */
export function AuthScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const expiredReason = useAuthStore((state) => state.expiredReason);
  const clearExpiredReason = useAuthStore((state) => state.clearExpiredReason);

  const [mode, setMode] = useState<Mode>('signIn');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | undefined>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  /** Set when the server emailed a code: sign-up always, sign-in with 2FA on. */
  const [pending, setPending] = useState<VerificationChallenge | null>(null);
  const verify = useVerifyCode();
  const resend = useResendCode();

  const webKeyboardInset = useWebKeyboardInset();
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const login = useLogin();
  const register = useRegister();
  const busy = login.isPending || register.isPending;

  // The banner explains why the app returned here. It is worth showing once, not
  // every time someone mistypes a password afterwards.
  useEffect(() => () => clearExpiredReason(), [clearExpiredReason]);

  function switchMode(next: Mode) {
    setMode(next);
    setFormError(undefined);
    setFieldErrors({});
  }

  async function handleSubmit() {
    setFormError(undefined);
    setFieldErrors({});
    clearExpiredReason();

    const trimmedEmail = email.trim().toLowerCase();

    if (mode === 'signUp' && name.trim().length === 0) {
      setFieldErrors({ name: 'Tell us your name' });
      return;
    }
    if (trimmedEmail.length === 0) {
      setFieldErrors({ email: 'Enter your email address' });
      return;
    }
    if (password.length === 0) {
      setFieldErrors({ password: 'Enter your password' });
      return;
    }

    try {
      const outcome =
        mode === 'signIn'
          ? await login.mutateAsync({ email: trimmedEmail, password })
          : await register.mutateAsync({ name: name.trim(), email: trimmedEmail, password });
      if (needsVerification(outcome)) {
        // A code is on its way. The form keeps its values for "Back".
        setPending(outcome.verification);
        return;
      }
      successFeedback();
      // No navigation call: the root navigator swaps on auth status, so there is
      // exactly one place that decides which half of the app is mounted.
    } catch (error) {
      errorFeedback();

      if (isApiError(error) && error.issues.length > 0) {
        const mapped: Record<string, string> = {};
        for (const issue of error.issues) mapped[issue.field] = issue.message;
        setFieldErrors(mapped);
        // A message that only repeats what is already under the field is noise.
        if (Object.keys(mapped).length === 0) setFormError(error.message);
        return;
      }

      setFormError(errorMessage(error));
    }
  }

  if (pending) {
    return (
      <AmbientField>
        <VerifyCodeView
          key={pending.purpose + pending.email}
          variant="screen"
          challenge={pending}
          onSubmit={async (code) => {
            await verify.mutateAsync({ challengeId: pending.challengeId, code });
            // The root navigator swaps to the app once the session is stored.
          }}
          onResend={async () => {
            const { verification } = await resend.mutateAsync(pending.challengeId);
            setPending(verification);
            return verification;
          }}
          onBack={() => setPending(null)}
        />
      </AmbientField>
    );
  }

  return (
    <AmbientField>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        // Both platforms: Android draws edge-to-edge, so its window no longer
        // shrinks for the keyboard and the screen has to make room itself.
        behavior="padding"
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingTop: insets.top + theme.spacing.xxl,
            // Web: room to scroll the lower fields above the on-screen keyboard.
            paddingBottom: Math.max(insets.bottom, theme.spacing.xxl) + webKeyboardInset,
            paddingHorizontal: theme.layout.screenGutter,
            maxWidth: theme.layout.maxContentWidth,
            width: '100%',
            alignSelf: 'center',
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Rise order={0} style={{ alignItems: 'center' }}>
            <LogoMark size={56} />
          </Rise>

          <Rise order={1} style={{ alignItems: 'center' }}>
            <Text variant="displayLg" align="center" style={{ marginTop: theme.spacing.xl }}>
              Paisa
            </Text>
            {/* Keyed on the mode, so switching cross-fades the line instead of
                swapping its words in place. Both lines are one line on a
                phone, so nothing below moves. */}
            <Animated.View
              key={mode}
              entering={FadeIn.duration(theme.duration.base)}
              {...webMotion('appear')}
              style={{ marginTop: theme.spacing.sm, maxWidth: 340, minHeight: 24 }}
            >
              <Text variant="body" tone="secondary" align="center">
                {mode === 'signIn'
                  ? 'Welcome back. Pick up where you left off.'
                  : 'Track every rupee, from Swiggy to SIPs.'}
              </Text>
            </Animated.View>
          </Rise>

          {expiredReason ? (
            <View
              accessibilityLiveRegion="polite"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.sm,
                marginTop: theme.spacing.xxl,
                padding: theme.spacing.md,
                borderRadius: theme.radius.md,
                backgroundColor: theme.colors.warningSurface,
              }}
            >
              <Icon name="info" size={17} color={theme.colors.warning} />
              <Text variant="caption" color={theme.colors.warning} style={{ flex: 1 }}>
                {expiredReason}
              </Text>
            </View>
          ) : null}

          <Rise order={2} style={{ marginTop: theme.spacing.xxxl }}>
            <SegmentedControl
              options={MODES}
              value={mode}
              onChange={switchMode}
              accessibilityLabel="Sign in or create an account"
            />
          </Rise>

          <Rise order={3} style={{ marginTop: theme.spacing.xl }}>
            {/* Opens and closes in place, so the fields below slide down to make
                room rather than jumping a whole row. */}
            <Collapse open={mode === 'signUp'}>
              <View style={{ paddingBottom: theme.spacing.lg }}>
                <Input
                  label="Name"
                  placeholder="Aarav Sharma"
                  value={name}
                  onChangeText={setName}
                  error={fieldErrors.name}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  returnKeyType="next"
                  onSubmitEditing={() => emailRef.current?.focus()}
                  editable={!busy}
                />
              </View>
            </Collapse>

            <View style={{ gap: theme.spacing.lg }}>
              <Input
                ref={emailRef}
                label="Email"
                placeholder="you@example.com"
                value={email}
                onChangeText={setEmail}
                error={fieldErrors.email}
                leftIcon="user"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                editable={!busy}
              />

              <Input
                ref={passwordRef}
                label="Password"
                placeholder={mode === 'signUp' ? 'At least 8 characters' : 'Your password'}
                value={password}
                onChangeText={setPassword}
                error={fieldErrors.password}
                helperText={
                  mode === 'signUp' && !fieldErrors.password
                    ? 'Eight characters or more. Length beats symbols.'
                    : undefined
                }
                leftIcon="lock"
                secure
                autoCapitalize="none"
                autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
                textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
                returnKeyType="go"
                onSubmitEditing={() => void handleSubmit()}
                editable={!busy}
              />
            </View>
          </Rise>

          <Collapse open={Boolean(formError)}>
            <View style={{ paddingTop: theme.spacing.lg }}>
              <View
                accessibilityLiveRegion="assertive"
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
                  {formError}
                </Text>
              </View>
            </View>
          </Collapse>

          <Rise order={4} style={{ marginTop: theme.spacing.xxl }}>
            <Button
              label={mode === 'signIn' ? 'Sign in' : 'Create account'}
              onPress={() => void handleSubmit()}
              variant="brand"
              size="lg"
              fullWidth
              loading={busy}
            />
          </Rise>

          <View style={{ flex: 1, minHeight: theme.spacing.xxl }} />

          <Rise order={5}>
            <Pressable
              onPress={() => switchMode(mode === 'signIn' ? 'signUp' : 'signIn')}
              accessibilityRole="button"
              accessibilityLabel={
                mode === 'signIn' ? 'Create an account instead' : 'Sign in instead'
              }
              hitSlop={12}
              style={{ alignItems: 'center', minHeight: 44, justifyContent: 'center' }}
            >
              <Text variant="bodySm" tone="secondary">
                {mode === 'signIn' ? 'New here? ' : 'Already have an account? '}
                <Text variant="labelSm" tone="brand">
                  {mode === 'signIn' ? 'Create an account' : 'Sign in'}
                </Text>
              </Text>
            </Pressable>

            <View style={{ alignItems: 'center', marginTop: theme.spacing.lg }}>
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
          </Rise>
        </ScrollView>
      </KeyboardAvoidingView>
    </AmbientField>
  );
}
