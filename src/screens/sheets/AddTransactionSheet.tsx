import * as ImagePicker from 'expo-image-picker';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';

import {
  errorMessage,
  useAccounts,
  useAttachReceipt,
  useCategories,
  useCreateTransaction,
  useCreateMoneyOwed,
  useDeleteReceipt,
  useExtractReceipt,
  useParseQuickEntry,
  useReceiptStatus,
  useSuggestCategory,
  useTransactionList,
  useUpdateTransaction,
  useUploadReceipt,
  type Account,
  type Category,
  type CreateTransactionInput,
  type PaymentMethod,
  type QuickEntryProposal,
  type Receipt,
  type TransactionType,
} from '@/api';
import { PAYMENT_METHOD_LABEL, isPaymentMethod } from '@/api/types';
import { toIconName } from '@/components/icons/registry';
import {
  CategoryTile,
  AmountDisplay,
  Badge,
  BottomSheet,
  Button,
  ChoiceChip,
  Divider,
  GlassSurface,
  Icon,
  IconButton,
  IconTile,
  Input,
  Keypad,
  LoadingState,
  SegmentedControl,
  Spinner,
  Text,
  type IconName,
  type SegmentOption,
} from '@/components/ui';
import { BalanceCorrection } from '@/components/accounts/BalanceCorrection';
import { ProposalPreview, QuickEntryPanel, ReceiptPanel } from '@/components/entry';
import { AccountPicker, CategoryPicker, DatePicker, MethodPicker } from '@/screens/sheets/pickers';
import { useUiStore, type EntrySheetState } from '@/store/uiStore';
import { useTheme } from '@/theme';
import {
  RUPEE,
  applyAmountKey,
  formatAmountInput,
  formatINR,
  paiseToRupeeInput,
  rupeesToPaise,
} from '@/utils/currency';
import { frequentCategoryIds, rankCategoryChips, recentCategoryIds } from '@/utils/categoryChips';
import { defaultAccount, fitMethod, methodsFor } from '@/utils/paymentMethods';
import { formatDayLabel } from '@/utils/date';
import { showAlert } from '@/utils/alert';
import { errorFeedback, mediumFeedback, successFeedback, tapFeedback } from '@/utils/haptics';

const KIND_OPTIONS: readonly SegmentOption<TransactionType>[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
];

/**
 * Both bodies use the same height, so swapping to a picker does not resize the
 * sheet under the user's finger.
 */
const SHEET_HEIGHT_RATIO = 0.92;

/**
 * The form has four heights, so the amount, the chips, all twelve keys and Save
 * are on screen without scrolling on every phone down to a 320×568 iPhone SE:
 *
 *   - roomy (900dp and up): the full layout, with a label over the figure.
 *   - regular (800–900dp, a 6.1" iPhone): no label; 50dp keys.
 *   - compact (below 800dp, most 360dp Androids once the system bars are out):
 *     a smaller figure, the note folded into "More", no category heading.
 *   - tiny (below 700dp, SE-class): "More" joins the date and account row, the
 *     figure steps down again and the sheet takes 96% of the screen.
 *
 * Keys stay 48dp everywhere but the very shortest screens, where they are 44dp
 * — the guideline minimum, and never less. The layout around the keypad gives
 * way first. Measured with the bottom safe area included.
 */
const ROOMY_HEIGHT = 900;
const COMPACT_HEIGHT = 800;
const TINY_HEIGHT = 700;

/**
 * Recent transactions read for the category chips and the "Your categories"
 * section of the picker. A month or two of a typical ledger.
 */
const CHIP_HISTORY = 100;

/**
 * Which panel the sheet is showing. `form` is the amount pad — the default, and
 * the one the whole design is tuned for.
 *
 * `quick`, `preview` and `receipt` are alternative ways *in*, reached from two
 * icons in the header rather than from anything in the body. That placement is
 * the point: three input methods should cost the fast path nothing, and a row of
 * mode switches above the keypad would cost it a glance every single time.
 */
type Step =
  | 'form'
  | 'category'
  | 'account'
  | 'destination'
  | 'method'
  | 'date'
  | 'quick'
  | 'preview'
  | 'receipt'
  | 'shortfall';

const STEP_TITLE: Record<Exclude<Step, 'form'>, string> = {
  category: 'Choose a category',
  account: 'Paid with',
  destination: 'Transfer to',
  method: 'How did you pay?',
  date: 'When was this?',
  quick: 'Type it out',
  preview: 'Does this look right?',
  receipt: 'Scan a bill',
  shortfall: 'Not enough money',
};

/**
 * Accounts that hold real money and so cannot go below zero by accident. A
 * credit card is a debt that is meant to grow, and "other" could be anything.
 */
const HOLDS_MONEY = new Set(['cash', 'bank', 'savings', 'wallet']);

/** A save that was stopped because the account did not have enough in it. */
type Shortfall = {
  accountId: string;
  /** What the entry needs, in paise. */
  amount: number;
  /** What the account can give, counting the entry's own old amount when editing it. */
  available: number;
  /** Runs the stopped save again on this account, without checking funds. */
  retry: (accountId: string) => void;
  backTo: Step;
};

type SaveOverride = { accountId?: string; skipFunds?: boolean };

/**
 * The add / edit transaction sheet.
 *
 * Remounted on every open via the store's session counter, so the form starts
 * clean without a dozen `setState` calls in an effect — and because the counter
 * only moves on the way in, the exit animation still plays over the filled form.
 */
export function AddTransactionSheet() {
  const sheet = useUiStore((state) => state.entrySheet);
  const session = useUiStore((state) => state.entrySession);

  return <EntrySheet key={session} sheet={sheet} />;
}

/**
 * The form itself.
 *
 * The whole design serves one number: how many gestures it takes to record a ₹40
 * chai. Open, type, save — three, because the amount pad is already on screen and
 * the category, account and method fall back to whatever was used last. The
 * pickers are one tap away for the times it is something else, and everything
 * optional (merchant, note, date) is a row you can ignore forever.
 *
 * Pickers swap the sheet's body rather than opening a second sheet; see the note
 * in `pickers.tsx` for why.
 */
function EntrySheet({ sheet }: { sheet: EntrySheetState }) {
  const theme = useTheme();
  const close = useUiStore((state) => state.closeEntrySheet);
  const lastUsed = useUiStore((state) => state.lastUsed);
  const rememberChoice = useUiStore((state) => state.rememberChoice);
  const showToast = useUiStore((state) => state.showToast);

  const editing = sheet.mode === 'edit' ? sheet.transaction : null;
  const open = sheet.mode !== 'closed';
  const quickText = sheet.mode === 'create' ? sheet.quickText : undefined;
  const startOnReceipt = sheet.mode === 'create' && sheet.start === 'receipt';

  const { height: windowHeight } = useWindowDimensions();
  const roomy = windowHeight >= ROOMY_HEIGHT;
  const compact = windowHeight < COMPACT_HEIGHT;
  const tiny = windowHeight < TINY_HEIGHT;

  const [step, setStep] = useState<Step>(
    quickText ? 'quick' : startOnReceipt ? 'receipt' : 'form',
  );
  const [returnToPreview, setReturnToPreview] = useState(false);
  const [type, setType] = useState<TransactionType>(
    sheet.mode === 'edit' ? sheet.transaction.type : sheet.mode === 'create' ? sheet.type : 'expense',
  );
  const [amount, setAmount] = useState(editing ? paiseToRupeeInput(editing.amount) : '');
  const [date, setDate] = useState(() => (editing ? new Date(editing.date) : new Date()));
  const [merchant, setMerchant] = useState(editing?.merchant ?? '');
  const [note, setNote] = useState(editing?.description ?? '');

  // Opens "More" when an edited transaction has something in it. The date always
  // shows in the details pane, the payment method is part of the account cell,
  // and an income's "received from" is inline — none is a reason on its own.
  const [showDetails, setShowDetails] = useState(
    Boolean(
      (editing?.type !== 'income' && editing?.merchant) ||
        ((compact || editing?.type === 'income') && editing?.description),
    ),
  );
  const [error, setError] = useState<string | undefined>();

  /**
   * Explicit choices only.
   *
   * `undefined` means "whatever the default works out to", which is resolved
   * below from data that arrives asynchronously. Storing the resolved value
   * instead would need an effect to fill it in once the accounts load, and that
   * effect is exactly the cascading-render pattern React now warns about.
   */
  const [categoryPick, setCategoryPick] = useState<string | undefined>(
    editing?.categoryId ?? undefined,
  );
  const [accountPick, setAccountPick] = useState<string | undefined>(editing?.accountId);
  const [destinationPick, setDestinationPick] = useState<string | undefined>(
    editing?.destinationAccountId ?? undefined,
  );
  const [methodPick, setMethodPick] = useState<PaymentMethod | undefined>(editing?.paymentMethod);

  const accountsQuery = useAccounts();
  const categoriesQuery = useCategories(type === 'transfer' ? undefined : type);

  const createMutation = useCreateTransaction();
  const updateMutation = useUpdateTransaction();
  const suggestion = useSuggestCategory();

  // ---------------------------------------------------------- quick + receipt
  const parseQuick = useParseQuickEntry();
  const receiptStatus = useReceiptStatus();
  const uploadReceipt = useUploadReceipt();
  const extractReceipt = useExtractReceipt();
  const attachReceipt = useAttachReceipt();
  const deleteReceipt = useDeleteReceipt();

  const [proposal, setProposal] = useState<QuickEntryProposal | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const saving = createMutation.isPending || updateMutation.isPending;

  const accounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const categories = useMemo(
    () => (categoriesQuery.data?.categories ?? []).filter((entry) => entry.type === type),
    [categoriesQuery.data, type],
  );

  const remembered = lastUsed[type];

  const exists = (list: { id: string }[], id?: string) =>
    Boolean(id) && list.some((entry) => entry.id === id);

  // An explicit pick wins, then the last thing used for this type, then the bank
  // account (see `defaultAccount`). Each fallback is only consulted when the one
  // above it is not available.
  const accountId = exists(accounts, accountPick)
    ? accountPick
    : exists(accounts, remembered?.accountId)
      ? remembered?.accountId
      : defaultAccount(accounts)?.id;

  const destinationId =
    type !== 'transfer'
      ? undefined
      : exists(accounts, destinationPick) && destinationPick !== accountId
        ? destinationPick
        : exists(accounts, remembered?.destinationAccountId) &&
            remembered?.destinationAccountId !== accountId
          ? remembered?.destinationAccountId
          : accounts.find((entry) => entry.id !== accountId)?.id;

  const categoryId =
    type === 'transfer'
      ? undefined
      : exists(categories, categoryPick)
        ? categoryPick
        : exists(categories, remembered?.categoryId)
          ? remembered?.categoryId
          : categories[0]?.id;

  const account = accounts.find((entry) => entry.id === accountId);
  const destination = accounts.find((entry) => entry.id === destinationId);
  const category = categories.find((entry) => entry.id === categoryId);

  // The method follows the account: Cash is always a cash payment, a bank account
  // is UPI unless card or net banking was chosen. A pick the account cannot take
  // (Cash, after switching to the bank) simply falls through to its default.
  const accountMethods = methodsFor(account);
  const method: PaymentMethod =
    type === 'transfer'
      ? (methodPick ?? remembered?.paymentMethod ?? 'upi')
      : fitMethod(account, methodPick, remembered?.paymentMethod);
  const methodChoice = type !== 'transfer' && accountMethods.length > 1;

  /**
   * The chip row: the categories this person actually files under, most recent
   * first, then one per group, with the current choice guaranteed a place. Read
   * from the same transaction list the ledger uses — a transfer has no
   * categories, so it asks for expenses and simply never shows the row.
   */
  const historyQuery = useTransactionList({
    limit: CHIP_HISTORY,
    type: type === 'income' ? 'income' : 'expense',
  });
  const recentIds = useMemo(
    () => recentCategoryIds(historyQuery.transactions),
    [historyQuery.transactions],
  );
  // The full picker opens on the categories this person files under most.
  const frequentIds = useMemo(
    () => frequentCategoryIds(historyQuery.transactions),
    [historyQuery.transactions],
  );
  // The category the sheet opened on, pinned for the session (see
  // `rankCategoryChips`). Captured the first render it resolves, and released on
  // a type switch so the new list pins its own default.
  const [pinnedChip, setPinnedChip] = useState<string | undefined>(undefined);
  if (pinnedChip === undefined && categoryId) setPinnedChip(categoryId);
  const chipCategories = useMemo(() => {
    const byId = new Map(categories.map((entry) => [entry.id, entry]));
    return rankCategoryChips({ categories, recentIds, selectedId: categoryId, pinnedId: pinnedChip })
      .map((id) => byId.get(id))
      .filter((entry): entry is Category => entry !== undefined);
  }, [categories, recentIds, categoryId, pinnedChip]);

  /**
   * Set the moment a save starts and cleared when it settles.
   *
   * The Save button goes busy once the mutation reports pending, but that is a
   * render later — two taps inside the same frame both reach the handler. A ref
   * is read synchronously, so the second tap finds the first still running and
   * does nothing, and one tap is always one transaction.
   */
  const inFlight = useRef(false);

  /**
   * The proposal, but only while it still refers to what is on screen.
   *
   * Checked against the current merchant text and resolved against the loaded
   * category list, so a suggestion can never name a category this user does not
   * have, and never lingers after the field it was about has changed. If it
   * already matches what is selected there is nothing to offer.
   */
  const proposed =
    suggestion.data?.categoryId && suggestion.variables?.merchant === merchant.trim()
      ? categories.find((entry) => entry.id === suggestion.data?.categoryId)
      : undefined;
  const showProposal = Boolean(proposed) && proposed?.id !== categoryId;

  const handleClose = useCallback(() => {
    close();
    createMutation.reset();
    updateMutation.reset();
  }, [close, createMutation, updateMutation]);

  function handleKey(key: string) {
    setAmount((current) => applyAmountKey(current, key));
    if (error) setError(undefined);
  }

  function handleTypeChange(next: TransactionType) {
    setType(next);
    // A category belongs to one side of the ledger, so it cannot survive the
    // switch. Clearing the pick lets the default resolve against the new list.
    setCategoryPick(undefined);
    setPinnedChip(undefined);
    suggestion.reset();
    setError(undefined);
  }

  /**
   * Asks what this merchant probably is — once, when the field is finished with.
   *
   * On blur rather than on change: a request per keystroke would be eleven calls
   * to type "Indian Oil", and the answer is only useful once the name is whole.
   * It also never fires twice for the same text, so tabbing back and forth costs
   * nothing.
   *
   * The result is a proposal. Nothing is selected until the user taps Use, which
   * is the whole point — a category quietly changed underneath someone is a
   * mistake they find six weeks later in a chart.
   */
  function requestSuggestion() {
    const name = merchant.trim();
    if (type === 'transfer' || name.length < 3) return;
    if (suggestion.isPending || suggestion.variables?.merchant === name) return;

    suggestion.mutate({
      merchant: name,
      description: note.trim() || undefined,
      amount: paise > 0 ? paise : undefined,
      type: type === 'income' ? 'income' : 'expense',
    });
  }

  const paise = rupeesToPaise(amount);

  /**
   * Fills the form from a proposal, without saving it.
   *
   * Used by both alternative entry paths, and by `Edit` on the preview. Every
   * field lands in the same state the keypad writes to, so what follows is the
   * ordinary form with the ordinary Save button — there is no second write path
   * that could behave differently from the one people use every day.
   */
  function applyProposal(next: QuickEntryProposal) {
    if (next.amount !== null) setAmount(paiseToRupeeInput(next.amount));
    if (next.merchant) {
      setMerchant(next.merchant);
      setShowDetails(true);
    }
    if (next.categoryId) setCategoryPick(next.categoryId);
    if (next.accountId) setAccountPick(next.accountId);
    setMethodPick(next.paymentMethod);
    setDate(new Date(next.date));
    setError(undefined);
  }

  function handleParsed(text: string) {
    parseQuick.mutate(
      { text, type: type === 'transfer' ? 'expense' : type },
      {
        onSuccess: (result) => {
          setProposal(result);
          // Respect the parser's income intent detection
          if (result.type && result.type !== type) {
            setType(result.type);
          }
          // A parse with no amount is not a result worth previewing — it goes
          // straight to the form with whatever it did find, which is faster than
          // showing someone a confirmation card with a dash on it.
          if (result.amount === null) {
            applyProposal(result);
            setStep('form');
            errorFeedback();
            setError('No amount in that. Type it on the keypad.');
            return;
          }
          successFeedback();
          setStep('preview');
        },
      },
    );
  }

  /**
   * Saves straight from the preview.
   *
   * The proposal is applied to the form state first and then submitted, so this
   * goes through exactly the same validation and the same mutation as a manual
   * entry. A shortcut that wrote directly would be a second code path to keep
   * correct, and the one that gets it wrong is always the one used less.
   */
  const createMoneyOwed = useCreateMoneyOwed();

  async function saveProposal(override: SaveOverride = {}) {
    if (!proposal || proposal.amount === null) return;
    if (inFlight.current) return;

    const accountForSave = override.accountId ?? proposal.accountId;
    if (!accountForSave) return fail('Pick an account');

    const spending = !proposal.obligation && (proposal.type ?? type) !== 'income';
    if (
      spending &&
      !override.skipFunds &&
      !fundsGate(
        accountForSave,
        proposal.amount,
        (next) => void saveProposal({ accountId: next, skipFunds: true }),
        'preview',
      )
    ) {
      return;
    }

    inFlight.current = true;
    try {
      if (proposal.obligation) {
        // Tracked as a financial obligation without polluting expense/income analytics
        await createMoneyOwed.mutateAsync({
          personName: proposal.obligation.personName,
          direction: proposal.obligation.direction,
          type: proposal.obligation.type,
          amount: proposal.amount,
          purpose:
            proposal.obligation.type === 'loan'
              ? 'Loan'
              : proposal.obligation.type === 'paid_for'
                ? `Paid for ${proposal.obligation.personName}`
                : 'Borrowed',
          accountId: accountForSave,
          categoryId: proposal.categoryId,
        });

        successFeedback();
        showToast({
          message:
            proposal.obligation.direction === 'owed_to_me'
              ? `${proposal.obligation.personName} owes you ${formatINR(proposal.amount)}`
              : `You owe ${proposal.obligation.personName} ${formatINR(proposal.amount)}`,
          tone: 'success',
        });
        handleClose();
        return;
      }

      if (!proposal.categoryId) return;

      const createdTransaction = await createMutation.mutateAsync({
        type: proposal.type ?? (type === 'transfer' ? 'expense' : type),
        amount: proposal.amount,
        accountId: accountForSave,
        categoryId: proposal.categoryId,
        merchant: proposal.merchant,
        description: '',
        paymentMethod: proposal.paymentMethod,
        date: new Date(proposal.date).toISOString(),
      });

      if (receipt) await attachReceipt.mutateAsync({ id: receipt.id, transactionId: createdTransaction.id });

      rememberChoice(type === 'transfer' ? 'expense' : type, {
        accountId: accountForSave,
        categoryId: proposal.categoryId,
        paymentMethod: proposal.paymentMethod,
      });
      successFeedback();
      showToast({
        message: 'Saved',
        detail: [formatINR(proposal.amount), proposal.categoryName].filter(Boolean).join('  ·  '),
      });
      handleClose();
    } catch (cause) {
      errorFeedback();
      setError(errorMessage(cause));
    } finally {
      inFlight.current = false;
    }
  }

  // ------------------------------------------------------------------ receipt

  /**
   * Picks an image, uploads it, then reads it.
   *
   * Permission is requested at the moment it is needed rather than on launch,
   * which is both the platform guidance and simply more honest: an app that asks
   * for the camera before you have asked it for anything is one you say no to.
   */
  async function pickImage(source: 'camera' | 'library') {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      showAlert(
        source === 'camera' ? 'Camera access is off' : 'Photo access is off',
        'Paisa needs it to attach a bill. You can turn it on in Settings.',
      );
      return;
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: 'images', quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.7 });

    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;

    setUploadProgress(0);
    try {
      const stored = await uploadReceipt.mutateAsync({
        uri: asset.uri,
        mimeType: asset.mimeType,
        onProgress: setUploadProgress,
      });
      setReceipt(stored);
      mediumFeedback();

      if (receiptStatus.data?.reading) {
        const read = await extractReceipt.mutateAsync(stored.id);
        setReceipt(read);
        successFeedback();
      }
    } catch {
      errorFeedback();
    } finally {
      setUploadProgress(null);
    }
  }

  /**
   * Takes what the bill said into the form.
   *
   * Only fields that were actually legible, and only into the form — never into a
   * saved transaction. Anything the model could not read is left exactly as the
   * user had it, because overwriting a typed amount with a blank would be the
   * worst possible reading of "extract".
   */
  function applyReceipt() {
    const extraction = receipt?.extraction;

    if (extraction) {
      if (extraction.amount !== null) setAmount(paiseToRupeeInput(extraction.amount));
      if (extraction.merchant) {
        setMerchant(extraction.merchant);
        setShowDetails(true);
      }
      if (extraction.date) setDate(new Date(extraction.date));
      if (extraction.paymentMethod && isPaymentMethod(extraction.paymentMethod)) {
        setMethodPick(extraction.paymentMethod);
      }

      // The category is never on a receipt, so it is asked for the same way it is
      // anywhere else: from the merchant, through memory first.
      if (extraction.merchant) {
        suggestion.mutate({
          merchant: extraction.merchant,
          amount: extraction.amount ?? undefined,
          type: type === 'income' ? 'income' : 'expense',
        });
      }
    }

    tapFeedback();
    setStep('form');
  }

  async function retryExtract() {
    if (!receipt) return;
    try {
      const read = await extractReceipt.mutateAsync(receipt.id);
      setReceipt(read);
      successFeedback();
    } catch {
      errorFeedback();
    }
  }

  async function handleConfirmReceiptDirect(override: SaveOverride = {}) {
    if (inFlight.current) return;
    const extraction = receipt?.extraction;
    if (!extraction || !extraction.amount || extraction.amount <= 0) {
      fail('Cannot save receipt without an amount');
      return;
    }

    // Strict D.1.1 explicit account safety
    const accountForSave =
      override.accountId ??
      accountPick ??
      extraction.suggestedAccountId ??
      (extraction.accountStatus !== 'unresolved' ? accountId : undefined);

    if (!accountForSave) {
      setStep('account');
      fail('Please select an account for this receipt');
      return;
    }

    const categoryForSave =
      categoryPick ??
      extraction.suggestedCategoryId ??
      categoryId ??
      categories[0]?.id;

    if (!categoryForSave) {
      setStep('category');
      fail('Please select a category for this receipt');
      return;
    }

    if (
      !override.skipFunds &&
      !fundsGate(
        accountForSave,
        extraction.amount,
        (next) => void handleConfirmReceiptDirect({ accountId: next, skipFunds: true }),
        'receipt',
      )
    ) {
      return;
    }

    inFlight.current = true;
    try {
      const createdTransaction = await createMutation.mutateAsync({
        type: 'expense',
        amount: extraction.amount,
        accountId: accountForSave,
        categoryId: categoryForSave,
        merchant: extraction.merchant || merchant || 'Receipt',
        description: '',
        paymentMethod: (extraction.paymentMethod as PaymentMethod) || method || 'upi',
        date: extraction.date ? new Date(extraction.date).toISOString() : new Date().toISOString(),
      });

      if (receipt) {
        await attachReceipt.mutateAsync({ id: receipt.id, transactionId: createdTransaction.id });
      }

      rememberChoice('expense', {
        accountId: accountForSave,
        categoryId: categoryForSave,
        paymentMethod: (extraction.paymentMethod as PaymentMethod) || method,
      });

      successFeedback();
      showToast({
        message: 'Receipt saved',
        detail: [formatINR(extraction.amount), extraction.merchant].filter(Boolean).join('  ·  '),
      });
      handleClose();
    } catch (cause) {
      errorFeedback();
      setError(errorMessage(cause));
    } finally {
      inFlight.current = false;
    }
  }

  function discardReceipt() {
    const current = receipt;
    setReceipt(null);
    setStep('form');
    if (current) deleteReceipt.mutate(current.id);
  }

  function fail(message: string) {
    setError(message);
    errorFeedback();
  }

  const [shortfall, setShortfall] = useState<Shortfall | null>(null);

  /** What an account can give this entry: its balance, plus this entry's own old amount when editing it. */
  function availableIn(target: Account): number {
    const ownOld =
      editing && editing.type !== 'income' && editing.accountId === target.id ? editing.amount : 0;
    return target.balance + ownOld;
  }

  /**
   * Stops a save that would take Cash or a bank account below zero, and opens
   * the panel that offers a way through: set the real balance, take cash out of
   * the bank, or pay from an account that has enough. True when the save can go
   * ahead as it is.
   */
  function fundsGate(
    targetId: string,
    amount: number,
    retry: (accountId: string) => void,
    backTo: Step,
  ): boolean {
    const target = accounts.find((entry) => entry.id === targetId);
    if (!target || !HOLDS_MONEY.has(target.type)) return true;
    const available = availableIn(target);
    if (amount <= available) return true;
    setShortfall({ accountId: target.id, amount, available, retry, backTo });
    setError(undefined);
    tapFeedback();
    setStep('shortfall');
    return false;
  }

  async function handleSubmit(override: SaveOverride = {}) {
    if (inFlight.current) return;
    const fromId = override.accountId ?? accountId;
    const fromAccount = accounts.find((entry) => entry.id === fromId);
    if (paise <= 0) return fail('Enter an amount greater than zero');
    if (!fromId) return fail('Pick an account');
    if (type === 'transfer' && !destinationId) return fail('Pick an account to transfer into');
    if (type === 'transfer' && destinationId === fromId) {
      return fail('Transfer between two different accounts');
    }
    if (type !== 'transfer' && !categoryId) return fail('Pick a category');

    // Money going out of Cash or a bank account has to be there first.
    if (
      type !== 'income' &&
      !override.skipFunds &&
      !fundsGate(fromId, paise, (next) => void handleSubmit({ accountId: next, skipFunds: true }), 'form')
    ) {
      return;
    }

    // Switching account from the shortfall panel brings that account's method.
    const saveMethod =
      type === 'transfer' || !override.accountId
        ? method
        : fitMethod(fromAccount, methodPick, remembered?.paymentMethod);

    const base = {
      amount: paise,
      accountId: fromId,
      merchant: merchant.trim(),
      description: note.trim(),
      paymentMethod: saveMethod,
      date: date.toISOString(),
    };

    inFlight.current = true;
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          patch:
            type === 'transfer'
              ? { ...base, destinationAccountId: destinationId }
              : { ...base, categoryId },
        });
      } else {
        const input: CreateTransactionInput =
          type === 'transfer'
            ? { type, ...base, destinationAccountId: destinationId as string }
            : { type, ...base, categoryId: categoryId as string };
        const saved = await createMutation.mutateAsync(input);

        // The receipt was uploaded before the transaction existed, which is the
        // natural order at a counter. This is where the two meet.
        if (receipt) await attachReceipt.mutateAsync({ id: receipt.id, transactionId: saved.id });
      }

      rememberChoice(type, {
        accountId: fromId,
        destinationAccountId: destinationId,
        categoryId,
        paymentMethod: saveMethod,
      });
      successFeedback();
      // The sheet is about to unmount, so the confirmation is raised through the
      // store: "saved" has to outlive the screen that saved it. It names the
      // amount as well, because ₹40 and ₹4,000 look identical once the sheet has
      // gone and only one of them is worth a second look.
      showToast({
        message: type === 'transfer' ? 'Transfer recorded' : 'Saved',
        detail: [formatINR(paise), category?.name ?? merchant.trim()].filter(Boolean).join('  ·  '),
      });
      handleClose();
    } catch (cause) {
      errorFeedback();
      setError(errorMessage(cause));
    } finally {
      inFlight.current = false;
    }
  }

  const actionLabel = editing
    ? 'Save changes'
    : type === 'expense'
      ? 'Save expense'
      : type === 'income'
        ? 'Save income'
        : 'Save transfer';

  const loadingReferences = accountsQuery.isLoading || categoriesQuery.isLoading;

  // ----------------------------------------------------- the typed way in
  if (step === 'quick') {
    return (
      <BottomSheet
        visible={open}
        onClose={() => setStep('form')}
        title={STEP_TITLE.quick}
        subtitle="One line. Nothing is saved until you confirm."
        maxHeightRatio={SHEET_HEIGHT_RATIO}
      >
        <QuickEntryPanel
          onSubmit={handleParsed}
          loading={parseQuick.isPending}
          error={parseQuick.error}
          initialText={quickText}
        />
        <View style={{ height: theme.spacing.xl }} />
      </BottomSheet>
    );
  }

  if (step === 'preview' && proposal) {
    return (
      <BottomSheet
        visible={open}
        onClose={() => setStep('form')}
        title={STEP_TITLE.preview}
        maxHeightRatio={SHEET_HEIGHT_RATIO}
      >
        <ProposalPreview
          proposal={proposal}
          accountName={
            accounts.find((entry) => entry.id === proposal.accountId)?.name ??
            proposal.accountName ??
            undefined
          }
          methodLabel={PAYMENT_METHOD_LABEL[proposal.paymentMethod]}
          saving={createMutation.isPending}
          onSave={() => void saveProposal()}
          onEdit={() => {
            applyProposal(proposal);
            tapFeedback();
            setStep('form');
          }}
          onPickCategory={() => {
            tapFeedback();
            setReturnToPreview(true);
            setStep('category');
          }}
          onPickAccount={() => {
            applyProposal(proposal);
            tapFeedback();
            setStep('form');
          }}
        />
        <View style={{ height: theme.spacing.xl }} />
      </BottomSheet>
    );
  }

  // ------------------------------------------------------------ the bill
  if (step === 'receipt') {
    return (
      <BottomSheet
        visible={open}
        // Opened from "Scan bill" and closed before anything was scanned means
        // "never mind", not "take me to the keypad" — so it closes the sheet.
        onClose={() => (startOnReceipt && !receipt ? handleClose() : setStep('form'))}
        title={STEP_TITLE.receipt}
        maxHeightRatio={SHEET_HEIGHT_RATIO}
      >
        <ReceiptPanel
          receipt={receipt}
          progress={uploadProgress}
          uploading={uploadReceipt.isPending || uploadProgress !== null}
          reading={extractReceipt.isPending}
          canRead={receiptStatus.data?.reading ?? false}
          error={uploadReceipt.error ?? extractReceipt.error}
          selectedAccountId={accountPick}
          accountName={
            accounts.find(
              (a) => a.id === (accountPick ?? receipt?.extraction?.suggestedAccountId),
            )?.name ?? null
          }
          categoryName={
            categories.find(
              (c) => c.id === (categoryPick ?? receipt?.extraction?.suggestedCategoryId),
            )?.name ?? null
          }
          onPickCamera={() => void pickImage('camera')}
          onPickLibrary={() => void pickImage('library')}
          onApply={applyReceipt}
          onConfirmDirect={() => void handleConfirmReceiptDirect()}
          onRetryExtract={retryExtract}
          onPickAccount={() => setStep('account')}
          onDiscard={discardReceipt}
          saving={createMutation.isPending || attachReceipt.isPending}
        />
        <View style={{ height: theme.spacing.xl }} />
      </BottomSheet>
    );
  }

  if (step === 'shortfall' && shortfall) {
    const short = accounts.find((entry) => entry.id === shortfall.accountId);
    return (
      <BottomSheet
        visible={open}
        onClose={() => setStep(shortfall.backTo)}
        title={short ? `Not enough in ${short.name}` : STEP_TITLE.shortfall}
        subtitle={`You have ${formatINR(Math.max(0, shortfall.available))}. This needs ${formatINR(shortfall.amount)}.`}
        maxHeightRatio={SHEET_HEIGHT_RATIO}
      >
        {short ? (
          <ShortfallPanel
            account={short}
            accounts={accounts}
            shortfall={shortfall}
            availableIn={availableIn}
            busy={saving}
            error={error}
            onWithdraw={async (from, amount) => {
              try {
                await createMutation.mutateAsync({
                  type: 'transfer',
                  amount,
                  accountId: from.id,
                  destinationAccountId: short.id,
                  merchant: '',
                  description: 'Cash withdrawal',
                  paymentMethod: 'bank_transfer',
                  date: new Date().toISOString(),
                });
                shortfall.retry(short.id);
              } catch (cause) {
                errorFeedback();
                setError(errorMessage(cause));
              }
            }}
            onBalanceSaved={(saved) => {
              const available = availableIn(saved);
              if (available >= shortfall.amount) shortfall.retry(saved.id);
              else setShortfall({ ...shortfall, available });
            }}
            onPayFrom={(other) => {
              setAccountPick(other.id);
              setMethodPick(undefined);
              shortfall.retry(other.id);
            }}
            onBack={() => setStep(shortfall.backTo)}
          />
        ) : null}
        <View style={{ height: theme.spacing.xl }} />
      </BottomSheet>
    );
  }

  if (step !== 'form') {
    return (
      <BottomSheet
        visible={open}
        onClose={() => {
          if (returnToPreview) {
            setReturnToPreview(false);
            setStep('preview');
          } else {
            setStep('form');
          }
        }}
        title={step === 'account' && type === 'income' ? 'Received in' : STEP_TITLE[step]}
        subtitle={`${RUPEE}${formatAmountInput(amount)}`}
        maxHeightRatio={SHEET_HEIGHT_RATIO}
      >
        <PickerPanel
          step={step}
          accounts={accounts}
          categories={categories}
          frequentIds={frequentIds}
          categoryId={categoryId}
          accountId={accountId}
          destinationId={destinationId}
          method={method}
          methods={type === 'transfer' ? undefined : accountMethods}
          date={date}
          onPickCategory={(picked: Category) => {
            setCategoryPick(picked.id);
            if (returnToPreview && proposal) {
              setProposal({
                ...proposal,
                categoryId: picked.id,
                categoryName: picked.name,
              });
              setReturnToPreview(false);
              setStep('preview');
            } else {
              setStep('form');
            }
          }}
          onPickAccount={(picked: Account) => {
            if (step === 'destination') setDestinationPick(picked.id);
            else {
              setAccountPick(picked.id);
              // A new account brings its own way of paying: Cash means cash, the
              // bank means UPI unless card or net banking is chosen again.
              setMethodPick(undefined);
            }
            setStep('form');
          }}
          onPickMethod={(picked) => {
            setMethodPick(picked);
            setStep('form');
          }}
          onPickDate={(picked) => {
            setDate(picked);
            setStep('form');
          }}
        />
        <View style={{ height: theme.spacing.xl }} />
      </BottomSheet>
    );
  }

  const accountName = account
    ? `${account.name}${account.last4 ? ` ··${account.last4}` : ''}`
    : 'Pick account';

  // "UPI · Bank Account": how and from where, in one cell, so the two can never
  // disagree on screen. Cash and cards need no prefix — the account says it.
  const accountLabel =
    type === 'expense' && account && accountMethods.length > 1
      ? `${PAYMENT_METHOD_LABEL[method]} · ${accountName}`
      : accountName;

  // An income's most useful detail is who it came from — Papa, the office, a
  // client — so that field sits where the note does, and the note moves to More.
  const fromInline = type === 'income';

  // On a short screen the note joins the other optional fields under "More", so
  // the keypad and Save still fit without scrolling.
  const noteInline = !compact && !fromInline;

  const moreSummary = [
    type === 'expense' ? merchant.trim() || undefined : undefined,
    !noteInline && note.trim() ? 'Note' : undefined,
    receipt ? 'Receipt attached' : undefined,
  ]
    .filter(Boolean)
    .join('  ·  ');

  const receiptRow = receipt ? (
    <Pressable
      onPress={() => {
        tapFeedback();
        setStep('receipt');
      }}
      accessibilityRole="button"
      accessibilityLabel="Receipt attached. Opens the bill."
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        minHeight: 44,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radius.md,
        backgroundColor: pressed ? theme.colors.surfaceStrong : theme.colors.surfaceMuted,
      })}
    >
      <Icon name="scan" size={15} color={theme.colors.brandText} />
      <Text variant="caption" tone="secondary" style={{ flex: 1 }} numberOfLines={1}>
        Receipt attached
      </Text>
      <Icon name="chevronRight" size={14} color={theme.colors.textTertiary} />
    </Pressable>
  ) : receiptStatus.data?.storage ? (
    <Pressable
      onPress={() => {
        tapFeedback();
        setStep('receipt');
      }}
      accessibilityRole="button"
      accessibilityLabel="Attach bill or receipt"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.sm,
        minHeight: 44,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radius.md,
        backgroundColor: pressed ? theme.colors.surfaceStrong : theme.colors.surfaceMuted,
        borderWidth: theme.layout.hairline,
        borderColor: theme.colors.border,
      })}
    >
      <Icon name="camera" size={15} color={theme.colors.textSecondary} />
      <Text variant="labelSm" tone="secondary">
        Attach bill or receipt
      </Text>
    </Pressable>
  ) : null;

  // The two other ways in, set either side of the amount rather than in the
  // header: the header holds the type switch now, and the space beside a
  // centred figure is otherwise empty. Hidden while editing, as before.
  const sideSlot = <View style={{ width: 36 }} />;
  const quickButton = editing ? (
    sideSlot
  ) : (
    <IconButton
      name="assistant"
      onPress={() => {
        tapFeedback();
        parseQuick.reset();
        setStep('quick');
      }}
      accessibilityLabel="Quick add: type it out instead"
      accessibilityHint="Reads a line like Petrol 1200 into a transaction"
      variant="tonal"
      size="sm"
      color={theme.colors.brandText}
    />
  );
  const scanButton =
    !editing && receiptStatus.data?.storage ? (
      <IconButton
        name="camera"
        onPress={() => {
          tapFeedback();
          setStep('receipt');
        }}
        accessibilityLabel="Scan a bill"
        accessibilityHint="Photograph a receipt and read the amount from it"
        variant="tonal"
        size="sm"
      />
    ) : (
      sideSlot
    );

  return (
    <BottomSheet
      visible={open}
      onClose={handleClose}
      title={editing ? 'Edit transaction' : 'New transaction'}
      // The type switch takes the title's place, as the design has it — close on
      // one side, Expense / Income / Transfer across the rest. When editing, the
      // type cannot change, so the title comes back instead.
      headerContent={
        editing ? undefined : (
          <SegmentedControl
            options={KIND_OPTIONS}
            value={type}
            onChange={handleTypeChange}
            accessibilityLabel="Transaction type"
          />
        )
      }
      // On the shortest phones the sheet takes almost the whole screen: the
      // keypad needs the height more than the backdrop needs the sliver.
      maxHeightRatio={tiny ? 0.96 : SHEET_HEIGHT_RATIO}
      footer={
        <View style={{ gap: theme.spacing.sm }}>
          {error ? (
            <View
              accessibilityLiveRegion="polite"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.sm,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                borderRadius: theme.radius.md,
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
            label={actionLabel}
            onPress={() => void handleSubmit()}
            variant="brand"
            size="lg"
            rightIcon="check"
            fullWidth
            loading={saving}
            disabled={loadingReferences}
          />
        </View>
      }
    >
      {/* The amount is the subject of this screen, so it gets the display size and the
          width between the two side buttons rather than a labelled field. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.sm,
          paddingTop: roomy ? theme.spacing.lg : tiny ? theme.spacing.xs : theme.spacing.sm,
          paddingBottom: roomy ? theme.spacing.lg : tiny ? theme.spacing.xs : theme.spacing.sm,
        }}
      >
        {quickButton}
        <View style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 2 }}>
          {roomy ? (
            <Text variant="labelSm" tone="secondary">
              Amount
            </Text>
          ) : null}
          <AmountDisplay
            raw={amount}
            size={compact ? (tiny ? 'entryTiny' : 'entryCompact') : 'entry'}
            muted={amount === ''}
            align="center"
            accessibilityLabel={`Amount ${formatAmountInput(amount)} rupees`}
            style={{ alignSelf: 'stretch' }}
          />
        </View>
        {scanButton}
      </View>

      {loadingReferences ? (
        <LoadingState label="Loading your accounts" fill={false} />
      ) : type === 'transfer' ? (
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <Selector
            label="From"
            value={account?.name ?? 'Pick'}
            icon={toIconName(account?.icon)}
            onPress={() => setStep('account')}
          />
          <View style={{ justifyContent: 'center' }}>
            <Icon name="arrowRight" size={16} color={theme.colors.textTertiary} />
          </View>
          <Selector
            label="To"
            value={destination?.name ?? 'Pick'}
            icon={toIconName(destination?.icon)}
            onPress={() => setStep('destination')}
          />
        </View>
      ) : (
        <View style={{ gap: theme.spacing.sm }}>
          {/* The chips explain themselves; on a short screen the heading's line
              is worth more as keypad. */}
          {compact ? null : (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: theme.spacing.md,
              }}
            >
              <Text variant="labelSm" tone="secondary">
                Category
              </Text>
              {category ? (
                <Text variant="caption" tone="tertiary" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {category.group}
                </Text>
              ) : null}
            </View>
          )}

          {/* One scrolling row rather than a wrapping grid: two rows of chips
              would push the keypad off a short phone. The row bleeds to the
              sheet's edges so the chips scroll out of sight rather than being
              cut off at the gutter. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            accessibilityRole="radiogroup"
            accessibilityLabel="Category"
            style={{ marginHorizontal: -theme.spacing.xl }}
            contentContainerStyle={{ gap: theme.spacing.sm, paddingHorizontal: theme.spacing.xl }}
          >
            {chipCategories.map((entry) => (
              <ChoiceChip
                key={entry.id}
                label={entry.name}
                tile={{ icon: toIconName(entry.icon), hue: entry.color }}
                selected={entry.id === categoryId}
                size={compact ? 'sm' : 'md'}
                onPress={() => {
                  setCategoryPick(entry.id);
                  if (error) setError(undefined);
                }}
              />
            ))}
            <ChoiceChip
              label="All categories"
              icon="list"
              role="button"
              size={compact ? 'sm' : 'md'}
              accessibilityHint="Opens every category"
              onPress={() => setStep('category')}
            />
          </ScrollView>
        </View>
      )}

      {/* The optional details, as one pane of glass: the note, then when and from
          where, then everything else behind "More". */}
      <GlassSurface
        tone="thin"
        radius="lg"
        sheen={false}
        style={{
          marginTop: roomy ? theme.spacing.lg : tiny ? theme.spacing.sm : theme.spacing.md,
        }}
      >
        {fromInline ? (
          <>
            <NoteField
              value={merchant}
              onChange={setMerchant}
              icon="users"
              placeholder="Received from? Papa, office, client…"
              accessibilityLabel="Received from"
              maxLength={120}
            />
            <Divider />
          </>
        ) : noteInline ? (
          <>
            <NoteField value={note} onChange={setNote} />
            <Divider />
          </>
        ) : null}

        <View style={{ flexDirection: 'row' }}>
          <DetailCell
            icon="calendar"
            label="Date"
            value={formatDayLabel(date.toISOString())}
            onPress={() => setStep('date')}
          />
          <View style={{ width: theme.layout.hairline, backgroundColor: theme.colors.divider }} />
          {type === 'transfer' ? (
            <DetailCell
              icon="card"
              label="Method"
              value={PAYMENT_METHOD_LABEL[method]}
              onPress={() => setStep('method')}
            />
          ) : (
            <DetailCell
              icon={account ? toIconName(account.icon) : 'wallet'}
              label={type === 'income' ? 'Received in' : 'Paid with'}
              value={accountLabel}
              onPress={() => setStep('account')}
            />
          )}
          {/* On the shortest phones "More" joins this row instead of taking one
              of its own — the row every entry needs stays, and the keypad gets
              the height. */}
          {tiny && !showDetails ? (
            <>
              <View style={{ width: theme.layout.hairline, backgroundColor: theme.colors.divider }} />
              <DetailCell
                icon="sliders"
                label="More"
                value={moreSummary || 'Details'}
                accessibilityHint="Shows payment method, payee, note and receipt"
                onPress={() => setShowDetails(true)}
              />
            </>
          ) : null}
        </View>

        {tiny && !showDetails ? null : <Divider />}

        {tiny && !showDetails ? null : showDetails ? (
          <View style={{ padding: theme.spacing.md, gap: theme.spacing.md }}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <Text variant="overline" tone="tertiary">
                More details
              </Text>
              <Pressable
                onPress={() => {
                  tapFeedback();
                  setShowDetails(false);
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Hide extra details"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Text variant="caption" tone="tertiary">
                  Hide
                </Text>
                <Icon name="chevronUp" size={13} color={theme.colors.textTertiary} />
              </Pressable>
            </View>

            {/* Only when the account can pay more than one way — a bank by UPI,
                card or net banking. Cash and cards have nothing to choose. */}
            {methodChoice ? (
              <Selector
                label={type === 'income' ? 'Received by' : 'Paid by'}
                value={PAYMENT_METHOD_LABEL[method]}
                icon="card"
                onPress={() => setStep('method')}
              />
            ) : null}

            {/* Paid to. An income's "received from" is inline above instead. */}
            {type === 'expense' ? (
              <>
                <Input
                  label="Paid to"
                  placeholder="Swiggy, Indian Oil…"
                  value={merchant}
                  onChangeText={setMerchant}
                  onBlur={requestSuggestion}
                  returnKeyType="next"
                  maxLength={120}
                />

                {suggestion.isPending ? (
                  <View
                    style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
                    accessibilityLiveRegion="polite"
                  >
                    <Spinner />
                    <Text variant="caption" tone="tertiary">
                      Working out a category…
                    </Text>
                  </View>
                ) : showProposal && proposed ? (
                  <CategoryProposal
                    category={proposed}
                    confidence={suggestion.data?.confidence ?? 'low'}
                    source={suggestion.data?.source ?? 'none'}
                    reason={suggestion.data?.reason ?? ''}
                    onUse={() => {
                      tapFeedback();
                      setCategoryPick(proposed.id);
                      suggestion.reset();
                    }}
                    onDismiss={() => suggestion.reset()}
                  />
                ) : null}
              </>
            ) : null}

            {noteInline ? null : (
              <Input
                label="Note"
                placeholder="Optional"
                value={note}
                onChangeText={setNote}
                returnKeyType="done"
                maxLength={500}
              />
            )}

            {receiptRow}
          </View>
        ) : (
          <Pressable
            onPress={() => {
              tapFeedback();
              setShowDetails(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={`More details: payment method, payee, note and receipt${
              moreSummary ? `. ${moreSummary}` : ''
            }`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.sm,
              minHeight: 44,
              paddingHorizontal: theme.spacing.md,
              backgroundColor: pressed ? theme.glass.pressed : 'transparent',
            })}
          >
            <Icon name="sliders" size={15} color={theme.colors.textTertiary} />
            <Text variant="labelSm" tone="secondary">
              More
            </Text>
            <Text
              variant="caption"
              tone="tertiary"
              numberOfLines={1}
              style={{ flex: 1, minWidth: 0, textAlign: 'right' }}
            >
              {moreSummary}
            </Text>
            <Icon name="chevronDown" size={13} color={theme.colors.textTertiary} />
          </Pressable>
        )}
      </GlassSurface>

      <Keypad
        onKey={handleKey}
        onLongBackspace={() => setAmount('')}
        // Never below 44dp: short screens give up the layout around the keypad
        // (a merged details row, a smaller figure) before they give up the keys.
        keyHeight={roomy ? 54 : !compact ? 50 : !tiny ? 48 : windowHeight >= 620 ? 48 : 44}
        gap={tiny ? 6 : 8}
        style={{
          marginTop: roomy ? theme.spacing.lg : tiny ? theme.spacing.sm : theme.spacing.md,
        }}
      />
    </BottomSheet>
  );
}

type DetailCellProps = {
  icon: IconName;
  label: string;
  value: string;
  onPress: () => void;
  accessibilityHint?: string;
};

/**
 * One half of a row in the details pane: a glyph, a small label and the choice.
 * The whole cell is the target, and it opens the picker for that field.
 */
function DetailCell({
  icon,
  label,
  value,
  onPress,
  accessibilityHint = 'Opens the picker',
}: DetailCellProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        minHeight: 48,
        paddingHorizontal: theme.spacing.md,
        backgroundColor: pressed ? theme.glass.pressed : 'transparent',
      })}
    >
      <Icon name={icon} size={17} color={theme.colors.textSecondary} strokeWidth={1.9} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="caption" tone="tertiary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>
          {label}
        </Text>
        <Text variant="labelSm" numberOfLines={1}>
          {value}
        </Text>
      </View>
    </Pressable>
  );
}

type NoteFieldProps = {
  value: string;
  onChange: (next: string) => void;
  icon?: IconName;
  placeholder?: string;
  accessibilityLabel?: string;
  maxLength?: number;
};

/**
 * One bare line at the top of the details pane: the note for an expense, "who
 * sent it" for an income.
 *
 * A bare field rather than a labelled `Input`: the pane is already the frame, and
 * a box inside a box is how a form starts to look like paperwork.
 */
function NoteField({
  value,
  onChange,
  icon = 'pencil',
  placeholder = 'Add a note',
  accessibilityLabel = 'Note',
  maxLength = 500,
}: NoteFieldProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        minHeight: 46,
        paddingHorizontal: theme.spacing.md,
      }}
    >
      <Icon name={icon} size={16} color={theme.colors.textSecondary} strokeWidth={1.9} />
      <TextInput
        value={value}
        onChangeText={onChange}
        nativeID="transaction-note-input"
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textTertiary}
        accessibilityLabel={accessibilityLabel}
        returnKeyType="done"
        maxLength={maxLength}
        style={{
          flex: 1,
          // Native default; on the web it keeps the field above the glass.
          position: 'relative',
          minHeight: 44,
          paddingVertical: 0,
          color: theme.colors.textPrimary,
          fontFamily: theme.fontFamily.regular,
          fontSize: 15,
          textAlignVertical: 'center',
        }}
      />
    </View>
  );
}


type CategoryProposalProps = {
  category: Category;
  confidence: 'high' | 'medium' | 'low';
  /** Where the suggestion came from, which is what the badge announces. */
  source: 'memory' | 'merchant' | 'model' | 'none';
  reason: string;
  onUse: () => void;
  onDismiss: () => void;
};

/**
 * A suggested category, offered rather than applied.
 *
 * It states what it thinks, how sure it is and why, and then waits. Nothing is
 * filed until "Use" is tapped, and the reason is on screen so a wrong guess is
 * obvious before it is accepted instead of after. Low confidence is labelled as
 * such rather than hidden — an assistant that sounds equally certain about
 * "Swiggy" and "NEFT/Ref 88213" teaches people to stop reading it.
 */
function CategoryProposal({
  category,
  confidence,
  source,
  reason,
  onUse,
  onDismiss,
}: CategoryProposalProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radius.md,
        borderWidth: theme.layout.hairline,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surfaceMuted,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Icon name="assistant" size={15} color={theme.colors.brandText} strokeWidth={2} />
        <Text variant="caption" tone="tertiary" style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>
          Suggested category
        </Text>
        {/* Where it came from, said plainly. "You filed this here before" earns a
            different amount of trust from "a model thinks so", and the user is
            the one who should be deciding how much. */}
        {source === 'memory' ? (
          <Badge label="From your history" tone="positive" />
        ) : confidence === 'low' ? (
          <Badge label="Not sure" tone="warning" />
        ) : null}
        <Pressable
          onPress={onDismiss}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Dismiss suggestion"
        >
          <Icon name="close" size={15} color={theme.colors.textTertiary} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <CategoryTile icon={toIconName(category.icon)} hue={category.color} size="sm" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="labelSm" numberOfLines={1}>
            {category.name}
          </Text>
          {reason ? (
            <Text variant="caption" tone="tertiary" numberOfLines={2}>
              {reason}
            </Text>
          ) : null}
        </View>
        <Button label="Use" variant="tonal" size="sm" onPress={onUse} haptic={false} />
      </View>
    </View>
  );
}

type SelectorProps = {
  label: string;
  value: string;
  icon: ReturnType<typeof toIconName>;
  onPress: () => void;
};

/** One tappable slot on the entry form: a glyph, a label and the choice. */
function Selector({ label, value, icon, onPress }: SelectorProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityHint="Opens the picker"
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        minHeight: 56,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radius.md,
        backgroundColor: pressed ? theme.colors.surfaceStrong : theme.colors.surfaceMuted,
      })}
    >
      <IconTile name={icon} size="sm" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {label}
        </Text>
        <Text variant="labelSm" numberOfLines={1}>
          {value}
        </Text>
      </View>
      <Icon name="chevronDown" size={14} color={theme.colors.textTertiary} />
    </Pressable>
  );
}

type ShortfallPanelProps = {
  account: Account;
  accounts: Account[];
  shortfall: Shortfall;
  availableIn: (account: Account) => number;
  busy: boolean;
  error?: string;
  onWithdraw: (from: Account, amount: number) => void;
  onBalanceSaved: (account: Account) => void;
  onPayFrom: (account: Account) => void;
  onBack: () => void;
};

/**
 * What to do when an expense is bigger than what is in the account.
 *
 * The usual reason is that Paisa never knew the real balance — every account
 * starts at ₹0 — so setting it comes first. Then the two things that happen in
 * life: you took cash out of the bank, or you actually paid from somewhere else.
 * Nothing is saved until one of them is chosen.
 */
function ShortfallPanel({
  account,
  accounts,
  shortfall,
  availableIn,
  busy,
  error,
  onWithdraw,
  onBalanceSaved,
  onPayFrom,
  onBack,
}: ShortfallPanelProps) {
  const theme = useTheme();
  const missing = shortfall.amount - Math.max(0, shortfall.available);

  // Cash usually comes out of the bank, so offer that withdrawal when one can cover it.
  const bank =
    account.type === 'cash'
      ? accounts.find(
          (entry) =>
            entry.id !== account.id &&
            (entry.type === 'bank' || entry.type === 'savings') &&
            entry.balance >= missing,
        )
      : undefined;

  // Anywhere else that can pay the whole amount; a credit card always can.
  const others = accounts.filter(
    (entry) =>
      entry.id !== account.id &&
      (entry.type === 'credit_card' || availableIn(entry) >= shortfall.amount),
  );

  return (
    <View style={{ gap: theme.spacing.lg }}>
      <Text variant="bodySm" tone="secondary">
        {`Saving this would take ${account.name} below ₹0. Paisa may just not know your real balance yet.`}
      </Text>

      {error ? (
        <Text variant="caption" tone="negative">
          {error}
        </Text>
      ) : null}

      <GlassSurface tone="thin" radius="lg" sheen={false} style={{ padding: theme.spacing.lg }}>
        <BalanceCorrection
          account={account}
          label={`How much is in ${account.name} right now?`}
          submitLabel="Save and continue"
          onSaved={onBalanceSaved}
        />
      </GlassSurface>

      {bank ? (
        <Button
          label={`Took ${formatINR(missing)} out of ${bank.name}`}
          leftIcon="cash"
          variant="secondary"
          size="md"
          fullWidth
          loading={busy}
          onPress={() => onWithdraw(bank, missing)}
          accessibilityHint={`Records a cash withdrawal from ${bank.name}, then saves this expense`}
        />
      ) : null}

      {others.length > 0 ? (
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="overline" tone="tertiary">
            Or pay from
          </Text>
          {others.map((other) => (
            <Pressable
              key={other.id}
              disabled={busy}
              onPress={() => {
                tapFeedback();
                onPayFrom(other);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Pay from ${other.name}, ${formatINR(other.balance)}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.md,
                minHeight: 56,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radius.md,
                backgroundColor: pressed ? theme.colors.surfaceStrong : theme.colors.surfaceMuted,
              })}
            >
              <IconTile name={toIconName(other.icon)} size="sm" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="labelSm" numberOfLines={1}>
                  {other.name}
                </Text>
                <Text variant="caption" tone="tertiary" numberOfLines={1}>
                  {other.type === 'credit_card' ? 'Card payment' : `${formatINR(other.balance)} available`}
                </Text>
              </View>
              <Icon name="chevronRight" size={16} color={theme.colors.textTertiary} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <Button label="Go back" variant="ghost" size="md" fullWidth onPress={onBack} />
    </View>
  );
}

type PickerPanelProps = {
  step: Exclude<Step, 'form'>;
  accounts: Account[];
  categories: Category[];
  frequentIds: string[];
  categoryId?: string;
  accountId?: string;
  destinationId?: string;
  method: PaymentMethod;
  /** The methods the chosen account can take. Every method when absent. */
  methods?: readonly PaymentMethod[];
  date: Date;
  onPickCategory: (category: Category) => void;
  onPickAccount: (account: Account) => void;
  onPickMethod: (method: PaymentMethod) => void;
  onPickDate: (date: Date) => void;
};

function PickerPanel(props: PickerPanelProps) {
  switch (props.step) {
    case 'category':
      return (
        <CategoryPicker
          categories={props.categories}
          frequentIds={props.frequentIds}
          selectedId={props.categoryId}
          onSelect={props.onPickCategory}
        />
      );
    case 'account':
      return (
        <AccountPicker
          accounts={props.accounts}
          selectedId={props.accountId}
          excludeId={props.destinationId}
          onSelect={props.onPickAccount}
        />
      );
    case 'destination':
      return (
        <AccountPicker
          accounts={props.accounts}
          selectedId={props.destinationId}
          excludeId={props.accountId}
          onSelect={props.onPickAccount}
        />
      );
    case 'method':
      return (
        <MethodPicker selected={props.method} methods={props.methods} onSelect={props.onPickMethod} />
      );
    case 'date':
      return <DatePicker value={props.date} onSelect={props.onPickDate} />;
  }
}
