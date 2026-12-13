import { useEffect } from "react";
import { Layout } from "../components/Layout";
import { propertyIdFromPath, renderRoute } from "./routes";
import { useMarketplace } from "./useMarketplace";
import { useRouter } from "./useRouter";
import { useToast } from "./useToast";
import { useAuth } from "./useAuth";

function App() {
  const [toast, setToast] = useToast();
  const m = useMarketplace(setToast);
  const { path, search, go } = useRouter(() => setToast(""));
  const auth = useAuth(m.favorites, m.setFavorites);

  const detailId = propertyIdFromPath(path);
  const detail = detailId === undefined ? undefined : m.listed.find((p) => p.id === detailId);
  useEffect(() => { if (detail && !detail.summaryOnly && detail.status === "public") m.markViewed(detail.id); }, [detail?.id]);

  return <Layout go={go} favoritesCount={m.favorites.length} unread={auth.unread} loggedIn={Boolean(auth.user)}>{renderRoute({ path, search, go, toast: setToast, m, detail, auth })}{toast && <div className="toast" role="status">{toast}</div>}</Layout>;
}

export default App;
