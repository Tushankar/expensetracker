import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import Animated, {
  FadeIn,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme';

import { Text } from './Text';

export type OtpInputHandle = {
  focus: () => void;
  blur: () => void;
};

export type OtpInputProps = {
  value: string;
  onChangeText: (value: string) => void;
  /** Fired once when the last digit lands, with the full code. */
  onComplete?: (code: string) => void;
  length?: number;
  /** Red cells. A change from false to true shakes the row. */
  error?: boolean;
  /** Green cells, once the code has been accepted. */
  success?: boolean;
  editable?: boolean;
  autoFocus?: boolean;
  accessibilityLabel?: string;
};

/**
 * A one-time-code field: one cell per digit, split 3 · 3 the way the code is
 * printed in the email, with a quiet dot in each empty cell.
 *
 * One real TextInput sits invisibly over the cells, and the cells only draw its
 * value. That is what keeps the platform features working: SMS/email autofill
 * (`oneTimeCode` on iOS, `sms-otp` on Android, `one-time-code` on the web),
 * pasting a whole code at once, and backspace that steps back through digits.
 * Six separate inputs need focus juggling to fake each of those, and usually
 * lose paste on one platform.
 */
export const OtpInput = forwardRef<OtpInputHandle, OtpInputProps>(function OtpInput(
  {
    value,
    onChangeText,
    onComplete,
    length = 6,
    error = false,
    success = false,
    editable = true,
    autoFocus = true,
    accessibilityLabel,
  },
  ref,
) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const inputRef = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
    blur: () => inputRef.current?.blur(),
  }));

  // ----------------------------------------------------------- shake on error
  const shake = useSharedValue(0);
  useEffect(() => {
    if (!error || reduceMotion) return;
    shake.value = withSequence(
      withTiming(-8, { duration: 45 }),
      withTiming(8, { duration: 70 }),
      withTiming(-5, { duration: 65 }),
      withTiming(3, { duration: 60 }),
      withTiming(0, { duration: 55 }),
    );
  }, [error, reduceMotion, shake]);
  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  // ------------------------------------------------------------ caret blink
  const caret = useSharedValue(1);
  useEffect(() => {
    if (!focused || reduceMotion) {
      cancelAnimation(caret);
      caret.value = 1;
      return;
    }
    caret.value = 1;
    caret.value = withRepeat(
      withSequence(
        withDelay(450, withTiming(0, { duration: 120 })),
        withDelay(330, withTiming(1, { duration: 120 })),
      ),
      -1,
    );
  }, [caret, focused, reduceMotion, value.length]);
  const caretStyle = useAnimatedStyle(() => ({ opacity: caret.value }));

  function handleChange(raw: string) {
    // Pasted "123 456", "123-456" or a whole sentence from the email: keep digits.
    const digits = raw.replace(/\D/g, '').slice(0, length);
    onChangeText(digits);
    if (digits.length === length && digits !== value) onComplete?.(digits);
  }

  const half = Math.ceil(length / 2);
  const activeIndex = Math.min(value.length, length - 1);

  function cell(index: number) {
    const digit = value[index];
    const isActive = focused && editable && index === activeIndex && value.length < length;

    const borderColor = error
      ? theme.colors.negative
      : success
        ? theme.colors.brand
        : isActive
          ? theme.colors.brand
          : digit
            ? theme.colors.borderStrong
            : theme.colors.border;

    const backgroundColor = success
      ? theme.colors.brandSurface
      : error
        ? theme.colors.negativeSurface
        : theme.colors.surface;

    return (
      <View
        key={index}
        style={[
          styles.cell,
          {
            borderRadius: 16,
            borderColor,
            borderWidth: isActive || error || success ? 1.5 : theme.layout.hairline,
            backgroundColor,
          },
        ]}
      >
        {digit ? (
          <Animated.View
            // Keyed on the digit so typing over a cell pops the new one in.
            key={`${index}-${digit}`}
            entering={reduceMotion ? FadeIn.duration(120) : ZoomIn.duration(160)}
          >
            <Text
              variant="amountDisplay"
              maxFontSizeMultiplier={1.2}
              style={{ fontSize: 28, lineHeight: 34 }}
              color={
                error
                  ? theme.colors.negative
                  : success
                    ? theme.colors.brandText
                    : theme.colors.textPrimary
              }
            >
              {digit}
            </Text>
          </Animated.View>
        ) : isActive ? (
          <Animated.View
            style={[
              { width: 2, height: 26, borderRadius: 1, backgroundColor: theme.colors.brand },
              caretStyle,
            ]}
          />
        ) : (
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 3.5,
              backgroundColor: error ? theme.colors.negative : theme.colors.textTertiary,
              opacity: error ? 0.55 : 0.45,
            }}
          />
        )}
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      accessible={false}
      style={{ width: '100%', alignItems: 'center' }}
    >
      <Animated.View
        style={[styles.row, { gap: theme.spacing.sm }, rowStyle]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {Array.from({ length: half }, (_, index) => cell(index))}
        {/* The split, as in the email: "482 913". */}
        <View
          style={{
            width: 10,
            height: 2,
            borderRadius: 1,
            marginHorizontal: theme.spacing.xs,
            backgroundColor: theme.colors.textTertiary,
            opacity: 0.5,
          }}
        />
        {Array.from({ length: length - half }, (_, index) => cell(half + index))}
      </Animated.View>

      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        // No maxLength: a pasted "123 456" is seven characters, and the cap would
        // drop the last digit before handleChange could strip the space.
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete={Platform.select({ android: 'sms-otp', default: 'one-time-code' })}
        autoFocus={autoFocus}
        editable={editable}
        caretHidden
        contextMenuHidden={false}
        // The cursor always stays at the end: tapping a middle cell must not
        // start inserting digits in the middle of the code.
        selection={{ start: value.length, end: value.length }}
        accessibilityLabel={accessibilityLabel ?? `Verification code, ${length} digits`}
        accessibilityHint="Type or paste the code from the email"
        style={[StyleSheet.absoluteFill, styles.hiddenInput]}
        testID="otp-input"
      />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  cell: {
    flex: 1,
    maxWidth: 58,
    aspectRatio: 0.86,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenInput: {
    // Not 0: iOS will not offer the paste/autofill bar on a fully transparent field.
    opacity: 0.012,
    color: 'transparent',
    fontSize: 16,
    textAlign: 'center',
  },
});
