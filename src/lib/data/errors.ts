/** Error categories so the UI can show a clear, specific message. */
export type DataErrorKind =
  | 'no-key'        // the user hasn't added an API key for this provider
  | 'bad-key'       // the key was rejected
  | 'rate-limited'  // too many requests — wait and retry
  | 'quota'         // daily allowance used up
  | 'premium'       // endpoint needs a paid plan
  | 'cors'          // the browser blocked the request (provider doesn't allow web apps) or network down
  | 'not-found'     // symbol/series doesn't exist at this provider
  | 'unsupported'   // the provider can't do this
  | 'parse'
  | 'network';

export class DataError extends Error {
  constructor(public kind: DataErrorKind, public provider: string, message: string) {
    super(message);
  }
}

export const ERROR_HELP: Record<DataErrorKind, string> = {
  'no-key': 'No API key set. Add a free key in Settings (type SET).',
  'bad-key': 'The provider rejected the API key. Check it in Settings.',
  'rate-limited': 'Rate limited by the provider. Retrying with backoff; cached data is shown when available.',
  quota: 'The free daily quota for this provider is used up. It resets daily; cached data is shown when available.',
  premium: 'This data needs a paid plan at this provider.',
  cors: 'The browser could not reach this provider (blocked cross-origin request or network issue). A CORS proxy can be set in Settings.',
  'not-found': 'Not found at this provider.',
  unsupported: 'Not offered by this provider.',
  parse: 'The provider returned data in an unexpected format.',
  network: 'No connection to this data source. If you are offline: screens you opened before (or saved with “Save for offline”) still work from the copy kept on this device.',
};
