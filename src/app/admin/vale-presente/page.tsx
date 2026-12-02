import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import ValePresenteAdmin from "./ValePresenteAdmin";

export const dynamic = "force-dynamic";

export default async function Page() {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin") redirect("/");
  return <ValePresenteAdmin />;
}
