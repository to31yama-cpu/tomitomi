import { useEffect, useState } from "react";

/** 画面下に3秒だけ出す短いお知らせ。 */
export function useToast() {
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return [toast, setToast] as const;
}
