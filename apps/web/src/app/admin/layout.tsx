import type { Metadata } from "next";
import AdminGuard from "./admin-guard";

export const metadata: Metadata = {
  title: "Admin workspace | Reevizit",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AdminGuard>{children}</AdminGuard>;
}
