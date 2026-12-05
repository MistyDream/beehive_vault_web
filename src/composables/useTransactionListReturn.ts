import type { HouseholdId } from '~/types/household';
import type { OperationPage } from '~/types/operation';

interface TransactionListVisit {
  householdId: HouseholdId;
  listPath: string;
  detailPath: string;
  position: number;
  page: OperationPage;
}

export function useTransactionListReturn() {
  const router = useRouter();
  const visit = useState<TransactionListVisit | null>(
    'transaction-list-visit',
    () => null,
  );
  const history = router.options.history;

  function remember(
    householdId: HouseholdId,
    listPath: string,
    detailPath: string,
    page: OperationPage,
  ) {
    const { position } = history.state;
    if (typeof position === 'number') {
      visit.value = { householdId, listPath, detailPath, position, page };
    }
  }

  function restore(householdId: HouseholdId, listPath: string) {
    const saved = visit.value;
    if (
      saved?.householdId === householdId &&
      saved.listPath === listPath &&
      saved.position === history.state.position
    ) {
      return saved.page;
    }
  }

  function goBack(
    event: MouseEvent,
    householdId: HouseholdId,
    detailPath: string,
  ) {
    if (!isPlainNavigationClick(event)) return;
    const saved = visit.value;
    if (
      saved?.householdId === householdId &&
      saved.detailPath === detailPath &&
      history.state.back === saved.listPath &&
      history.state.position === saved.position + 1
    ) {
      // Pop the original entry so Nuxt can restore its saved scroll position.
      event.preventDefault();
      router.back();
    }
  }

  return { remember, restore, goBack };
}

export function isPlainNavigationClick(event: MouseEvent) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  );
}
