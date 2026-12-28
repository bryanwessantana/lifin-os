import type { Metadata } from 'next';
import { AssistantChatWorkspace } from '@/components/assistant/AssistantChatWorkspace';

export const metadata: Metadata = {
  title: 'Assistente IA',
  description:
    'Chat executivo conectado aos seus dados reais de finanças, metas e rotina com prévia obrigatória e desfazer.',
};

export default function AssistentePage() {
  return <AssistantChatWorkspace />;
}
