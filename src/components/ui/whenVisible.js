const callbacks = new Map();
let observer;

export function whenVisible(element, callback) {
  if (!window.IntersectionObserver) {
    callback();
    return () => {};
  }
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      const run = callbacks.get(entry.target);
      if (run && entry.isIntersecting) {
        callbacks.delete(entry.target);
        observer.unobserve(entry.target);
        run();
      }
    }
  });
  callbacks.set(element, callback);
  observer.observe(element);
  return () => {
    observer.unobserve(element);
    callbacks.delete(element);
  };
}