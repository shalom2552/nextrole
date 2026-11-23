import { dayOf } from "@nextrole/shared";
import { useEffect, useState } from "react";

export function useToday(): string {
  const [today, setToday] = useState(() => dayOf(new Date()));
  useEffect(() => {
    const check = () => {
      const day = dayOf(new Date());
      if (day !== today) setToday(day);
    };
    const timer = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [today]);
  return today;
}
