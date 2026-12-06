import type { HouseholdId } from '~/types/household';
import type { OperationPage } from '~/types/operation';

interface TransactionListVisit {
  id: string;
  householdId: HouseholdId;
  listPath: string;
  page: OperationPage;
}

export function useTransactionListReturn() {
  const router = useRouter();
  const visits = useState<Partial<Record<number, TransactionListVisit>>>(
    'transaction-list-visits',
    () => ({}),
  );
  const history = router.options.history;

  function openDetail(
    event: MouseEvent,
    householdId: HouseholdId,
    listPath: string,
    detailPath: string,
    page: OperationPage,
  ) {
    const { position } = history.state;
    if (!isPlainNavigationClick(event) || typeof position !== 'number') return;

    // A new navigation can reuse a position. Mark both entries so only this pair can restore the snapshot.
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
    const state = { transactionListVisitId: id };
    const { path, query, hash } = router.resolve(detailPath);
    history.replace(history.location, state);
    visits.value[position] = { id, householdId, listPath, page };
    event.preventDefault();
    return router.push({ path, query, hash, state });
  }

  function restore(householdId: HouseholdId, listPath: string) {
    const { position, transactionListVisitId } = history.state;
    if (typeof position !== 'number') return;
    const saved = visits.value[position];
    if (
      saved?.householdId === householdId &&
      saved.listPath === listPath &&
      saved.id === transactionListVisitId
    ) {
      return saved.page;
    }
  }

  function goBack(event: MouseEvent, householdId: HouseholdId) {
    const { position, back, transactionListVisitId } = history.state;
    if (!isPlainNavigationClick(event) || typeof position !== 'number') return;
    const saved = visits.value[position - 1];
    if (
      saved?.householdId === householdId &&
      saved.listPath === back &&
      saved.id === transactionListVisitId
    ) {
      // Pop the original entry so Nuxt can restore its saved scroll position.
      event.preventDefault();
      router.back();
    }
  }

  return { openDetail, restore, goBack };
}

function isPlainNavigationClick(event: MouseEvent) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  );
}
