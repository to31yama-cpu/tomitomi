// 外部リンクのアイコン（Lucide）。各社のロゴではなく、用途がわかる一般的な形にする（サービス名は文字でも出す）。
import type { IconType } from "react-icons";
import { LuAtSign, LuBriefcase, LuCamera, LuCirclePlay, LuExternalLink, LuGlobe, LuMessageCircle, LuMusic2, LuUsers } from "react-icons/lu";

const ICONS: Record<string, IconType> = { website: LuGlobe, instagram: LuCamera, x: LuAtSign, youtube: LuCirclePlay, tiktok: LuMusic2, facebook: LuUsers, line: LuMessageCircle, linkedin: LuBriefcase, other: LuExternalLink };
export function LinkIcon({ platform }: { platform: string }) {
  const Icon = ICONS[platform] || LuExternalLink;
  return <Icon className="link-icon" size={18} aria-hidden="true"/>;
}
