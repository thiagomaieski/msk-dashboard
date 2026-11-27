import { useEffect, useState } from 'react';
import { outreachDay } from '../utils/crmAnalyticsUtils';

export function useOutreachDay() {
  const [day, setDay] = useState(() => outreachDay(new Date()));
  useEffect(() => {
    let timer;
    function refresh() {
      const now = new Date();
      setDay(outreachDay(now));
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      clearTimeout(timer);
      timer = setTimeout(refresh, midnight - now);
    }
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return day;
}
