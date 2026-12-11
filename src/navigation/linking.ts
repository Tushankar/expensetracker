import { getPathFromState, type LinkingOptions } from '@react-navigation/native';
import * as Linking from 'expo-linking';

import { WEB_APP_URL } from '@/config/web';

import type { RootStackParamList } from './types';

/**
 * URLs for every screen.
 *
 * On the web this is what puts a real path in the address bar, makes the
 * browser's back button and a reload land where you were, and lets a link such
 * as https://app.tushankar.online/transactions/abc123 open that transaction.
 * In the native apps the same table handles `paisa://` links.
 *
 * Signed-out visitors only have the Auth screen mounted (see RootNavigator), so
 * a link to a signed-in screen shows sign-in instead and never reveals anything.
 */
export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [Linking.createURL('/'), 'paisa://', WEB_APP_URL],
  config: {
    // A link straight to a pushed screen (/transactions/abc, /settings) still
    // gets the tabs underneath it, so its back button and "go back after
    // delete" have somewhere to go.
    initialRouteName: 'Tabs',
    screens: {
      Auth: 'signin',
      Onboarding: 'welcome',
      Tabs: {
        screens: {
          Home: '',
          Transactions: 'activity',
          Insights: 'insights',
          Budgets: 'budgets',
        },
      },
      TransactionDetail: 'transactions/:id',
      Accounts: 'accounts',
      AccountForm: 'accounts/edit/:id?',
      Recurring: 'recurring',
      RecurringForm: 'recurring/edit/:id?',
      Notifications: 'alerts',
      Settings: 'settings',
      AiChat: 'assistant',
      DesignSystem: 'design-system',
      People: 'people',
      PersonDetail: 'people/:id',
    },
  },
  // Paths only, never query strings. The one screen with non-path params is
  // Activity, whose filter carries a period object and a one-off request id:
  // serialised into the URL they would read as `?period=[object Object]` and
  // come back broken on reload. Dropping them reopens Activity unfiltered.
  getPathFromState(state, options) {
    return getPathFromState(state, options).split('?')[0] ?? '/';
  },
};

/** Browser tab title: "Activity · Paisa", or just "Paisa" on Home and sign-in. */
export const documentTitle = {
  formatter: (options: { title?: string } | undefined, route: { name: string } | undefined) => {
    const title = options?.title;
    if (!title || route?.name === 'Home' || route?.name === 'Auth') return 'Paisa';
    return `${title} · Paisa`;
  },
};
