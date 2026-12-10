import { Alert, Platform, type AlertButton } from 'react-native';

/**
 * `Alert.alert`, but one that also works in a browser.
 *
 * react-native-web ships `Alert.alert` as an empty function, so on the web
 * every confirmation in the app ("Sign out?", "Delete transaction?") would
 * silently do nothing: the button press goes nowhere and the action never runs.
 *
 * Same signature as `Alert.alert`, so call sites do not change. iOS and Android
 * still get the native dialog. The web gets the browser's own dialogs, which iOS
 * Safari draws natively and which work in an installed home-screen app:
 *
 *   - one action plus a cancel button → `window.confirm`
 *   - nothing but an acknowledgement → `window.alert`
 *
 * Every alert in the app is one of those two shapes. A dialog with several
 * non-cancel actions would only offer the first of them on the web.
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }

  const text = message ? `${title}\n\n${message}` : title;
  const cancel = buttons?.find((button) => button.style === 'cancel');
  const action = buttons?.find((button) => button.style !== 'cancel');

  if (!action) {
    globalThis.alert?.(text);
    cancel?.onPress?.();
    return;
  }

  if (!cancel && buttons?.length === 1) {
    globalThis.alert?.(text);
    action.onPress?.();
    return;
  }

  const confirmed = globalThis.confirm?.(text) ?? false;
  if (confirmed) action.onPress?.();
  else cancel?.onPress?.();
}
