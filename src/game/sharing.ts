/** Передавання партії між гравцями. */
import { checkOutcome, setState, state } from './state';
import type { CountryId, GameState } from './types';

/** Стан для інших гравців: усе особисте перекладено у власну скриньку. */
export function packState(): string {
  const { me, log, peaceOffer, taxRaised, outcome, outcomeSeen, ...shared } = state;
  const inbox = { log: log.slice(-40), peaceOffer: peaceOffer ?? null, taxRaised: !!taxRaised };
  return JSON.stringify({ ...shared, inboxes: { ...state.inboxes, [me]: inbox } });
}

/** Відкриває спільний стан очима однієї країни. */
export function openStateAs(shared: GameState, country: CountryId): GameState {
  const inbox = shared.inboxes?.[country];
  setState({
    ...shared,
    me: country,
    log: inbox?.log ?? [],
    peaceOffer: inbox?.peaceOffer ?? null,
    taxRaised: !!inbox?.taxRaised,
    outcome: null,
  });
  checkOutcome();
  return state;
}
