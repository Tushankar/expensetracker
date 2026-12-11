import type { NavigatorScreenParams } from '@react-navigation/native';

import type { PeriodSelection } from '@/utils/period';

/**
 * Opens Activity already narrowed — "Food, in September" from a tap on a chart.
 *
 * Applied once per `requestId` onto the screen's own filter state, so it arrives
 * as the same removable chips and period a person could have set by hand, and
 * clearing them behaves exactly as if they had.
 */
export type ActivityFilterParams = {
  categoryId?: string;
  period?: PeriodSelection;
  /** New for every navigation, so tapping the same category twice applies twice. */
  requestId: number;
};

/** Tabs live inside the root stack so modal-style screens can cover them. */
export type MainTabParamList = {
  Home: undefined;
  Transactions: ActivityFilterParams | undefined;
  Insights: undefined;
  Budgets: undefined;
};

export type RootStackParamList = {
  /** The signed-out half of the app. Mounted instead of `Tabs`, never beside it. */
  Auth: undefined;
  /**
   * The three-screen intro. Signed out, it comes before `Auth` until it has been
   * seen once. Signed in, Settings opens it again with `replay`, and finishing
   * goes back instead.
   */
  Onboarding: { replay?: boolean } | undefined;
  Tabs: NavigatorScreenParams<MainTabParamList>;
  TransactionDetail: { id: string };
  /** No id means "create". */
  AccountForm: { id?: string } | undefined;
  Accounts: undefined;
  Recurring: undefined;
  /** No id means "create". */
  RecurringForm: { id?: string } | undefined;
  Notifications: undefined;
  /**
   * Reached from the avatar on Home rather than a tab. Settings is opened once a
   * week; giving it a permanent quarter of the bar cost the screen people open
   * daily.
   */
  Settings: undefined;
  AiChat: undefined;
  DesignSystem: undefined;
  People: undefined;
  PersonDetail: { id: string };
};

/**
 * Makes `useNavigation()` type-safe everywhere without passing generics at each
 * call site.
 */
declare global {
  namespace ReactNavigation {
    // Module augmentation requires an empty extending interface; there is no other
    // way to register the param list with React Navigation.
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
