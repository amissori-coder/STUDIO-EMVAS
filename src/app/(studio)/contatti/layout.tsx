import { requireStaff } from "@/lib/auth/guards";

export default async function ContattiLayout({ children }: LayoutProps<"/contatti">) {
  await requireStaff();
  return children;
}
