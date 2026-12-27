/* the time, read again when the tab comes back and when the year turns in Maine */
export function clock() {
  let now = $state.raw(new Date());
  $effect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const read = () => {
      const d = new Date();
      now = d;
      const year = +d.toLocaleDateString('en-US', { year: 'numeric', timeZone: 'America/New_York' });
      clearTimeout(timer);
      /* midnight there in January is 05:00 UTC; a timer cannot wait more than 24 days */
      timer = setTimeout(read, Math.min(Date.UTC(year + 1, 0, 1, 5) - +d, 2 ** 31 - 1));
    };
    read();
    document.addEventListener('visibilitychange', read);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', read); };
  });
  return () => now;
}
