import { LuHouse } from "react-icons/lu";
import { Breadcrumbs } from "../components/ui";

/** 404 などの短いお知らせページ。 */
export function SimplePage({ go, title, text }: { go: (to: string) => void; title: string; text: string }) { return <div className="wrap page-wrap narrow empty-page"><Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: title }]} /><div className="empty-state"><span><LuHouse className="icon" aria-hidden="true"/></span><h1>{title}</h1><p>{text}</p><button className="button button-dark" onClick={() => go("/")}>トップページへ</button></div></div>; }
