import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage, isApiError, type VerificationChallenge } from '@/api';
import {
  Button,
  Collapse,
  Icon,
  IconButton,
  OtpInput,
  Rise,
  Text,
  type OtpInputHandle,
} from '@/components/ui';
import { useTheme } from '@/theme';
import { errorFeedback, successFeedback, tapFeedback } from '@/utils/haptics';
import { useWebKeyboardInset } from '@/utils/useWebKeyboardInset';

export type VerifyCodeViewProps = {
  challenge: VerificationChallenge;
  /** `screen` fills the sign-in screen; `sheet` sits inside a BottomSheet. */
  variant?: 'screen' | 'sheet';
  /** Throws the API's error when the code is wrong; resolves when accepted. */
  onSubmit: (code: string) => Promise<void>;
  /** Sends a new code and resolves with the refreshed challenge. */
  onResend: () => Promise<VerificationChallenge>;
  /** "Back": returns to the form. Also bound to Android's back button on `screen`. */
  onBack?: () => void;
};

type Status = 'idle' | 'verifying' | 'error' | 'expired' | 'success';
type Notice = { tone: 'negative' | 'brand'; text: string } | null;

const COPY = {
  signup: {
    title: 'Verify your email',
    lead: 'Enter the 6-digit code we sent to',
    after: 'to finish creating your account.',
    button: 'Verify and continue',
  },
  login: {
    title: 'Two-step verification',
    lead: 'For your security, enter the code we sent to',
    after: 'to finish signing in.',
    button: 'Verify and sign in',
  },
  enable_2fa: {
    title: 'Confirm your inbox',
    lead: 'Enter the code we sent to',
    after: 'After this, every sign-in will ask for a code.',
    button: 'Turn on two-step verification',
  },
} as const;

function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * The emailed-code step: sign-up, sign-in with two-step verification, and
 * turning two-step verification on.
 *
 * The code submits itself when the last digit lands, so the button is a fallback
 * rather than the main path. A wrong code shakes, turns red and clears for the
 * next try; an expired or burnt one puts "Send a new code" first instead.
 */
export function VerifyCodeView({
  challenge,
  variant = 'screen',
  onSubmit,
  onResend,
  onBack,
}: VerifyCodeViewProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const webKeyboardInset = useWebKeyboardInset();
  const otpRef = useRef<OtpInputHandle>(null);

  const [code, setCode] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [notice, setNotice] = useState<Notice>(null);
  const [resending, setResending] = useState(false);
  const [resendAt, setResendAt] = useState(() => Date.now() + challenge.resendIn * 1000);
  const [expiresAt, setExpiresAt] = useState(() => Date.now() + challenge.expiresIn * 1000);
  const [now, setNow] = useState(() => Date.now());

  const copy = COPY[challenge.purpose];
  const length = challenge.codeLength;
  const resendIn = Math.max(0, (resendAt - now) / 1000);
  const timedOut = now >= expiresAt;
  const busy = status === 'verifying' || status === 'success';
  /** Spent, burnt or simply too old: the next step is a new code, not another try. */
  const expired = status === 'expired' || (timedOut && status !== 'success');
  const shownNotice: Notice =
    notice ?? (expired ? { tone: 'negative', text: 'This code has expired. Send a new one.' } : null);

  // One tick a second drives both countdowns.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (variant !== 'screen' || !onBack) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack, variant]);

  const submit = useCallback(
    async (value: string) => {
      if (value.length !== length || busy || expired) return;
      setStatus('verifying');
      setNotice(null);

      try {
        await onSubmit(value);
        setStatus('success');
        successFeedback();
      } catch (error) {
        errorFeedback();

        if (isApiError(error) && error.code === 'INVALID_CODE') {
          setStatus('error');
          setNotice({ tone: 'negative', text: error.message });
          // Long enough to see the red digits and the shake, then a clean slate.
          setTimeout(() => {
            setCode('');
            setStatus((current) => (current === 'error' ? 'idle' : current));
            otpRef.current?.focus();
          }, 650);
          return;
        }

        if (isApiError(error) && error.code === 'CODE_EXPIRED') {
          setStatus('expired');
          setCode('');
          setNotice({ tone: 'negative', text: error.message });
          return;
        }

        if (isApiError(error) && error.code === 'VALIDATION_ERROR') {
          setStatus('error');
          setNotice({ tone: 'negative', text: error.issues[0]?.message ?? error.message });
          return;
        }

        setStatus('idle');
        setNotice({ tone: 'negative', text: errorMessage(error) });
      }
    },
    [busy, expired, length, onSubmit],
  );

  async function resend() {
    if (resendIn > 0 || resending || status === 'success') return;
    tapFeedback();
    setResending(true);
    setNotice(null);

    try {
      const next = await onResend();
      const at = Date.now();
      setResendAt(at + next.resendIn * 1000);
      setExpiresAt(at + next.expiresIn * 1000);
      setNow(at);
      setCode('');
      setStatus('idle');
      setNotice({ tone: 'brand', text: `A new code is on its way to ${next.email}.` });
      otpRef.current?.focus();
    } catch (error) {
      errorFeedback();
      if (isApiError(error) && typeof error.meta.retryAfter === 'number') {
        setResendAt(Date.now() + error.meta.retryAfter * 1000);
      }
      setNotice({ tone: 'negative', text: errorMessage(error) });
    } finally {
      setResending(false);
    }
  }

  const otp = (
    <OtpInput
      ref={otpRef}
      value={code}
      length={length}
      onChangeText={(value) => {
        setCode(value);
        if (status === 'error') {
          setStatus('idle');
          setNotice(null);
        }
      }}
      onComplete={(value) => void submit(value)}
      error={status === 'error'}
      success={status === 'success'}
      editable={!busy && !expired}
      autoFocus
    />
  );

  const noticeLine = (
    <Collapse open={Boolean(shownNotice)}>
      <View
        accessibilityLiveRegion={shownNotice?.tone === 'negative' ? 'assertive' : 'polite'}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.spacing.sm,
          paddingTop: theme.spacing.lg,
        }}
      >
        <Icon
          name={shownNotice?.tone === 'brand' ? 'checkCircle' : 'alertCircle'}
          size={16}
          color={shownNotice?.tone === 'brand' ? theme.colors.brandText : theme.colors.negative}
        />
        <Text
          variant="caption"
          align="center"
          color={shownNotice?.tone === 'brand' ? theme.colors.brandText : theme.colors.negative}
          style={{ flexShrink: 1 }}
        >
          {shownNotice?.text}
        </Text>
      </View>
    </Collapse>
  );

  const primary = expired ? (
    <Button
      label={resendIn > 0 ? `Send a new code in ${clock(resendIn)}` : 'Send a new code'}
      onPress={() => void resend()}
      variant="brand"
      size="lg"
      fullWidth
      loading={resending}
      disabled={resendIn > 0}
    />
  ) : (
    <Button
      label={status === 'success' ? 'Verified' : copy.button}
      leftIcon={status === 'success' ? 'check' : undefined}
      onPress={() => void submit(code)}
      variant="brand"
      size="lg"
      fullWidth
      loading={status === 'verifying'}
      disabled={code.length !== length || status === 'success'}
    />
  );

  const resendRow = expired ? null : (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        flexWrap: 'wrap',
        marginTop: theme.spacing.lg,
        minHeight: 44,
      }}
    >
      <Text variant="bodySm" tone="secondary">
        Didn’t get it?{' '}
      </Text>
      {resendIn > 0 ? (
        <Text variant="bodySm" tone="tertiary" style={{ fontVariant: ['tabular-nums'] }}>
          Resend in {clock(resendIn)}
        </Text>
      ) : (
        <Pressable
          onPress={() => void resend()}
          disabled={resending || busy}
          accessibilityRole="button"
          accessibilityLabel="Resend the code"
          hitSlop={12}
        >
          <Text variant="labelSm" tone="brand">
            {resending ? 'Sending…' : 'Resend code'}
          </Text>
        </Pressable>
      )}
    </View>
  );

  const lead = (
    <Text variant={variant === 'screen' ? 'body' : 'bodySm'} tone="secondary" align={variant === 'screen' ? 'left' : 'center'}>
      {copy.lead}{' '}
      <Text variant={variant === 'screen' ? 'body' : 'bodySm'} style={{ fontFamily: theme.type.label.fontFamily }}>
        {challenge.email}
      </Text>
      {challenge.purpose === 'enable_2fa' ? '. ' : ' '}
      {copy.after}
    </Text>
  );

  const devHint = challenge.devCode ? (
    <Text variant="caption" tone="tertiary" align="center" style={{ marginTop: theme.spacing.sm }}>
      Development server code: {challenge.devCode}
    </Text>
  ) : null;

  if (variant === 'sheet') {
    return (
      <View>
        {lead}
        <View style={{ marginTop: theme.spacing.xl }}>{otp}</View>
        {noticeLine}
        <View style={{ marginTop: theme.spacing.xl }}>{primary}</View>
        {resendRow}
        {devHint}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + theme.spacing.md,
          paddingBottom: Math.max(insets.bottom, theme.spacing.xxl) + webKeyboardInset,
          paddingHorizontal: theme.layout.screenGutter,
          maxWidth: theme.layout.maxContentWidth,
          width: '100%',
          alignSelf: 'center',
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {onBack ? (
          <View style={{ marginLeft: -theme.spacing.sm }}>
            <IconButton
              name="arrowLeft"
              accessibilityLabel={challenge.purpose === 'signup' ? 'Back, change details' : 'Back to sign in'}
              onPress={onBack}
              disabled={status === 'success'}
            />
          </View>
        ) : null}

        <Rise order={0} style={{ marginTop: theme.spacing.xl }}>
          {/* The one bold shape on the screen: a solid Ledger-green tile. */}
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.colors.brand,
            }}
          >
            <Icon name={challenge.purpose === 'login' ? 'shieldCheck' : 'mail'} size={30} color={theme.colors.textOnAccent} />
          </View>
        </Rise>

        <Rise order={1} style={{ marginTop: theme.spacing.xl }}>
          <Text variant="displayLg" accessibilityRole="header">
            {copy.title}
          </Text>
          <View style={{ marginTop: theme.spacing.md }}>{lead}</View>
        </Rise>

        <Rise order={2} style={{ marginTop: theme.spacing.xxxl }}>
          {otp}
          {noticeLine}
          {devHint}
        </Rise>

        <Rise order={3} style={{ marginTop: theme.spacing.xxl }}>
          {primary}
          {resendRow}
        </Rise>

        <View style={{ flex: 1, minHeight: theme.spacing.xxl }} />

        <Rise order={4}>
          <View
            style={{
              flexDirection: 'row',
              gap: theme.spacing.sm,
              padding: theme.spacing.md,
              borderRadius: theme.radius.md,
              backgroundColor: theme.colors.surfaceMuted,
            }}
          >
            <Icon name="info" size={16} color={theme.colors.textTertiary} />
            <Text variant="caption" tone="tertiary" style={{ flex: 1 }}>
              {timedOut
                ? 'Codes last 10 minutes and work once. Send a new one to try again.'
                : `The code expires in ${clock((expiresAt - now) / 1000)}. Can’t find it? Check Spam or Promotions.`}
            </Text>
          </View>
        </Rise>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
