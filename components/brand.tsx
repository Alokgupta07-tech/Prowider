import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
export function Brand() {
  return (
    <Link className="brand" href="/">
      <svg width="31" height="31" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#175cd3" />
        <path
          fill="white"
          fillRule="evenodd"
          d="M7 27V6h11a8 8 0 0 1 0 16h-4l4-5a3 3 0 0 0 0-6h-5v10z"
        />
      </svg>
      Prowider
    </Link>
  );
}
export function Header() {
  return (
    <header className="public">
      <Brand />
      <Link href="/dashboard">
        Provider dashboard <ArrowUpRight size={16} />
      </Link>
    </header>
  );
}
