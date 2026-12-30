import { consoleEmailAdapter } from './consoleAdapter';
import { gmailEmailAdapter } from './gmailAdapter';
import { microsoftGraphEmailAdapter } from './microsoftGraphAdapter';
import type { EmailProvider, EmailProviderId } from './types';

export * from './types';
export { ConsoleEmailAdapter, consoleEmailAdapter } from './consoleAdapter';
export {
  GmailEmailAdapter,
  buildRawGmailMessage,
  gmailEmailAdapter,
} from './gmailAdapter';
export {
  MicrosoftGraphEmailAdapter,
  buildMicrosoftGraphMailPayload,
  microsoftGraphEmailAdapter,
} from './microsoftGraphAdapter';

const ADAPTERS: Record<EmailProviderId, EmailProvider> = {
  'microsoft-graph': microsoftGraphEmailAdapter,
  gmail: gmailEmailAdapter,
  console: consoleEmailAdapter,
};

export function resolveEmailProviderId(
  env: Record<string, string | undefined> = process.env,
): EmailProviderId {
  const raw = env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (raw === 'microsoft-graph' || raw === 'microsoft' || raw === 'outlook') {
    return 'microsoft-graph';
  }
  if (raw === 'gmail' || raw === 'google') {
    return 'gmail';
  }
  return 'console';
}

export function getEmailProvider(
  overrideId?: EmailProviderId,
  env: Record<string, string | undefined> = process.env,
): EmailProvider {
  const id = overrideId ?? resolveEmailProviderId(env);
  return ADAPTERS[id] ?? consoleEmailAdapter;
}
