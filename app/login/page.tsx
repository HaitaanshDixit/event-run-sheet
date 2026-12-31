import { redirect } from "next/navigation";
import { AuthForm } from "@/components/forms";
import { Bar } from "@/components/ui";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "Log in" };

export default async function Login() {
  if (await currentUser()) redirect("/app");
  return <div className="wrap"><Bar /><main className="narrow"><AuthForm /></main></div>;
}
