import Link from "next/link";
export default function NotFound() {
  return <main className="wrap narrow stack" style={{ paddingTop: 80 }}><h1>We can&apos;t find that page</h1><p>The link may be old. Ask the planner for a new one.</p><p><Link href="/">Go to the home page</Link></p></main>;
}
