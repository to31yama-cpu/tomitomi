import { useEffect } from "react";
import { Layout } from "../components/Layout";
import { propertyIdFromPath, renderRoute } from "./routes";
import { useMarketplace } from "./useMarketplace";
import { useRouter } from "./useRouter";
import { useToast } from "./useToast";

function App() {
  const [toast, setToast] = useToast();
  const m = useMarketplace(setToast);
  const { path, search, go } = useRouter(() => setToast(""));

  const detailId = propertyIdFromPath(path);
  const detail = detailId === undefined ? undefined : m.visible.find((p) => p.id === detailId);
  useEffect(() => { if (detail) m.markViewed(detail.id); }, [detail?.id]);

  return <Layout go={go}>{renderRoute({ path, search, go, toast: setToast, m, detail })}{toast && <div className="toast" role="status">{toast}</div>}</Layout>;
}

export default App;
