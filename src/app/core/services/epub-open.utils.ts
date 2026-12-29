/**
 * Convierte en rechazo de promesa los errores que epub.js deja sueltos
 * (throws síncronos dentro de sus callbacks internos de render), que de
 * otro modo solo aparecen en consola sin que open() se entere.
 */
export function watchEpubErrors(): { failure: Promise<never>; stop: () => void } {
  let stop = () => { };

  const failure = new Promise<never>((_, reject) => {
    const check = (message: string | undefined, event: Event) => {
      if (!isEpubJsError(message)) return;
      event.preventDefault();
      reject(new Error('EPUB_CORRUPTO'));
    };
    const onError = (e: ErrorEvent) => check(e.message, e);
    const onRejection = (e: PromiseRejectionEvent) => check(e.reason?.message, e);

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    stop = () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  });

  return { failure, stop: () => stop() };
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('EPUB_TIMEOUT')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function isEpubJsError(message?: string): boolean {
  return !!message && (message.includes('pathString is undefined') || message.includes('indexOf'));
}