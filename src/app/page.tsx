import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ctx = await getAuthContext();
  if (ctx.status === "ok") {
    redirect("/dashboard");
  }
  if (ctx.status === "unconfigured") {
    redirect("/login?setup=1");
  }
  if (ctx.status === "inactive_member") {
    redirect("/login?unauthorized=1");
  }
  redirect("/login");
}
