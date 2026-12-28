import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type Native = { canPromote(): boolean; show(title: string, text: string, shortText: string, progress: number, done: boolean): void; hide(): void };
// null on iOS, and on an Android build made before the module existed: the plain push then still tells her.
const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('LiveUpdate') : null;

type Card = { title?: unknown; text?: unknown; short?: unknown; progress?: unknown; done?: unknown; end?: unknown };

/** Data push `{type:'live'}` from the server. `end` removes the notification; otherwise it is shown or replaced in place. */
export function showLive(p: Card) {
  if (!native) return;
  if (p.end) return native.hide();
  if (typeof p.title !== 'string' || typeof p.text !== 'string' || typeof p.short !== 'string' || typeof p.progress !== 'number') return;
  native.show(p.title, p.text, p.short, Math.round(p.progress), p.done === true);
}

export const canPromoteLive = () => native?.canPromote() ?? false;
