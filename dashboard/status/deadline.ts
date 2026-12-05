/** Bounds a UI wait; a timed-out remote operation may still finish on the server. */
export function withDeadline<T>(call: Promise<T>, ms = 15_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('The request timed out. Check your connection and try again.')),
      ms,
    );
    call.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
